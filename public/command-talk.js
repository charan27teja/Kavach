// The talk with people who wrote or called, and the lines they can use. The desk answers by itself with fixed sentences;
// an officer can add their own words. Phone numbers and account names stay on the server.
import { h } from "./dom.js";
import { icon } from "./command-art.js";

const signs = { telegram: "plane", sms: "sms", call: "call", phone: "call", whatsapp: "sms", bluesky: "sms" };
const words = { on: "Online", wait: "Connecting", down: "Not reachable", off: "Not set up" };
const time = (at) => new Date(at).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

/** An automatic answer without the line about practice, which stands in every first answer. Advice folds away. */
function automatic(text) {
  if (/\n1\. /.test(text)) return h("details", {}, h("summary", {}, icon("house", 16), "Safety advice"), text);
  const parts = text.split("\n\n");
  return h("p", {}, (parts.length > 1 && parts.at(-1).includes("112") ? parts.slice(0, -1) : parts).join("\n"));
}

export function talks({ request, changed, say }) {
  let lines = [], all = {}, waiting = [], last = "", asking = false, open = "", busy = "";
  const drafts = new Map();
  async function sync() {
    if (asking) return;
    asking = true;
    try {
      const next = await request("command/messages"), now = JSON.stringify(next);
      if (now === last) return;
      last = now;
      ({ lines, talks: all, waiting } = next);
      changed();
    } catch { /* The desk itself says when it is offline. */ } finally { asking = false; }
  }
  async function send(to) {
    const text = drafts.get(to)?.trim();
    if (!text || busy) return;
    busy = to;
    changed();
    try { await request("command/messages", { to, text }); drafts.delete(to); say("Sent."); }
    catch (error) { say(error.message, true); }
    finally { busy = ""; last = ""; await sync(); changed(); }
  }
  /** The desk rings the demo phone. Whoever answers talks, and the call becomes a report. */
  async function ring() {
    try { await request("command/messages/ring", {}); say("Ringing the demo phone."); } catch (error) { say(error.message, true); }
  }
  const write = (to, label) => h("form", { class: "write", onsubmit: (e) => { e.preventDefault(); void send(to); } },
    h("input", { type: "text", maxlength: 500, "data-k": "write-" + to, value: drafts.get(to) ?? "", placeholder: label, "aria-label": label, autocomplete: "off", oninput: (e) => drafts.set(to, e.target.value) }),
    h("button", { type: "submit", class: "send", "data-k": "send-" + to, "aria-label": "Send", disabled: busy === to }, icon("send", 19)));
  return {
    sync,
    clear() { lines = []; all = {}; waiting = []; last = ""; drafts.clear(); },
    has: (id) => !!all[id],
    first: (id) => all[id]?.[0]?.text ?? null,
    /** What the first message says in English, when it was written in another language. */
    english: (id) => all[id]?.[0]?.english ?? null,
    /** Changes whenever something here would look different. */
    key: (id) => JSON.stringify(id ? [all[id]?.length, busy === id] : [lines.map(({ qr, ...l }) => l), open, waiting.map((w) => w.id), busy]),
    /** Everything after the first message, because that one already stands above. */
    card(id) {
      const list = all[id];
      if (!list) return null;
      return h("section", { class: "talk" },
        h("ol", {}, list.slice(1).map((m) => h("li", { class: m.who }, m.kind === "pin" ? h("p", { class: "pinned" }, icon("pin", 16), "Location") : m.who === "pehara" ? automatic(m.text) : h("p", {}, m.text, m.english && h("i", {}, m.english)), h("small", {}, (m.who === "pehara" ? "Automatic · " : m.who === "officer" ? "Officer · " : "") + time(m.at))))),
        list[0].via === "call" ? null : write(id, "Write to them"));
    },
    /** How people reach this desk. A line with a code opens it, large enough to scan from a few steps away. */
    lines() {
      // A line without its keys is no use to an officer. `npm run connect` names it.
      const ready = lines.filter((l) => l.state !== "off"), chosen = ready.find((l) => l.id === open && l.qr);
      return ready.length > 0 && h("div", { class: "lines" },
        h("div", { class: "row-of-lines", role: "group", "aria-label": "How people reach the desk" }, ready.map((l) => h("button", { type: "button", class: "line-in " + l.state, "data-k": "line-" + l.id, disabled: !l.qr && !(l.ring && l.state === "on"), "aria-expanded": l.qr ? String(chosen === l) : null, title: l.note || words[l.state], onclick: () => { if (l.ring) return void ring(); open = open === l.id ? "" : l.id; changed(); } },
          h("i", {}, icon(signs[l.id] ?? "sms", 19)), h("span", {}, h("strong", {}, l.name), h("small", {}, l.state === "on" ? l.address ?? words.on : words[l.state])), h("b", { "aria-hidden": "true" })))),
        chosen && h("figure", { class: "code" }, h("img", { src: chosen.qr, alt: "Code that opens " + chosen.name, width: 190, height: 190 }), h("figcaption", {}, h("strong", {}, "Scan to write to Pehara"), h("span", {}, chosen.address))));
    },
    /** Questions and calls that did not become a report. */
    waiting() {
      return waiting.length > 0 && h("section", { class: "asks" }, h("h2", {}, "Waiting for an answer"), waiting.map((w) => h("div", { class: "ask-one" },
        h("i", {}, icon(signs[w.via] ?? "sms", 18)), h("div", {}, h("q", {}, w.text), h("small", {}, time(w.at)), w.via === "call" ? null : write(w.id, "Answer")))));
    },
  };
}
