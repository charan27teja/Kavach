import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { lines } from "../src/phone-lines.ts";
import { say, type Line } from "../src/replies.ts";

// Decided on 26 December 2026: nothing people see or hear calls itself a simulation, practice, drill or exercise.
const word = /\b(simulat\w*|practi[cs]e|drills?|exercises?|fictional|synthetic)\b|अभ्यास|ప్రాక్టీస్/i;
const at = (path: string) => new URL("../public/" + path, import.meta.url);

test("the resident offers Speak to report and connects to the Pehara desk", () => {
  assert.match(readFileSync(at("resident.js"), "utf8"), /class: "speak"[^]*?h\("span", \{\}, "Speak to report"/);
  const voice = readFileSync(at("voice.js"), "utf8");
  assert.match(voice, /id: "voice-title" \}, "Speak to report"/);
  assert.match(voice, /id: "voice-title" \}, name \+ " desk · "/);
  assert.doesNotMatch(voice, /assistantName|\bgemma\b/i);
});

test("no label claims a model that did not do the work, and local reader names stay", async t => {
  Object.assign(globalThis, { matchMedia: () => ({ matches: false }) });
  t.after(() => Reflect.deleteProperty(globalThis, "matchMedia"));
  const { assistantName, readerName } = await import(at("assistant.js").href);
  const { origin } = await import(at("command-advice.js").href);
  assert.equal(assistantName, "AI");
  assert.equal(readerName({ by: "gemini" }), assistantName);
  assert.equal(readerName({ model: "models/gemini-live-1" }), assistantName);
  assert.equal(readerName({ by: "local", model: "Local reader" }), "Local reader");
  assert.equal(readerName({ by: "rules" }, "Local review"), "Local review");
  assert.deepEqual(origin({ on: true }, []), ["Suggested next", "Live", "AI"]);
  assert.equal(origin({ on: false }, [{ source: "rules" }])[2], "Rules");
  for (const file of readdirSync(at("")).filter(f => /\.(html|webmanifest|js|css)$/.test(f))) {
    const code = readFileSync(at(file), "utf8");
    // The internal service keys are still required for API compatibility.
    if (file !== "assistant.js") assert.doesNotMatch(code.replaceAll(".gemini.", "."), /\bgemini\b/i, file);
  }
});

test("no page says simulation or practice", () => {
  const found: string[] = [];
  for (const file of readdirSync(at("")).filter((f) => /\.(html|webmanifest)$/.test(f))) {
    const seen = readFileSync(at(file), "utf8").replace(/<!--[^]*?-->/g, "").replace(/<(script|style)\b[^]*?<\/\1>/g, "");
    const texts = [...seen.matchAll(/>([^<>]+)</g), ...seen.matchAll(/(?:aria-label|title|placeholder|alt|content)="([^"]*)"/g), ...(file.endsWith("webmanifest") ? seen.matchAll(/"(?:name|short_name)": "([^"]*)"/g) : [])].map((m) => m[1]);
    for (const text of texts) assert.doesNotMatch(text, word, file + ": " + text.trim());
  }
  for (const file of readdirSync(at("")).filter((f) => f.endsWith(".js"))) {
    const code = readFileSync(at(file), "utf8").replace(/\/\*[^]*?\*\//g, "").replace(/(^|\s)\/\/.*$/gm, "");
    // Sentences only: a capital letter or a space makes a text. Names inside the code, such as "practice/open", stay.
    for (const [, text] of code.matchAll(/"((?:[^"\\\n]|\\.)*)"/g)) if (word.test(text) && (/\s/.test(text) || /^[A-Z]/.test(text)) && !/^[\w./-]+$/.test(text.trim().replace(/^[A-Z]\w+$/, " "))) found.push(file + ": " + text);
  }
  for (const file of readdirSync(at("")).filter((f) => f.endsWith(".css"))) for (const [, text] of readFileSync(at(file), "utf8").matchAll(/content:\s*"([^"]+)"/g)) assert.doesNotMatch(text, word, file);
  assert.deepEqual(found, []);
});

test("no message and no call says it, and every first answer names 112", () => {
  for (const lang of ["en", "hi", "te"] as const) {
    for (const line of ["hello", "where", "closer", "got", "noted", "exactly", "standing", "person", "sent", "arrived", "landed", "outside"] as Line[]) {
      const text = say(line, lang, { place: "Uppal", crew: "Boat 1", demo: true })!;
      assert.doesNotMatch(text, word, lang + " " + line);
      assert.match(text, /112/, lang + " " + line);
    }
    for (const texts of Object.values(lines)) assert.doesNotMatch(texts[lang], word);
  }
});
