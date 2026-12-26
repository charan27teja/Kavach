import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { lines } from "../src/phone-lines.ts";
import { say, type Line } from "../src/replies.ts";

// Decided on 26 December 2026: nothing people see or hear calls itself a simulation, practice, drill or exercise.
const word = /\b(simulat\w*|practi[cs]e|drills?|exercises?|fictional|synthetic)\b|अभ्यास|ప్రాక్టీస్/i;
const at = (path: string) => new URL("../public/" + path, import.meta.url);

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
