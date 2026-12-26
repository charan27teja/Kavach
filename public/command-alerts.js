// The pop-up for every report that comes in, as in JalPehara: one card at a time, the most urgent first.
import { h } from "./dom.js";

const SHOWN_MS = 9000, urgency = ["critical", "urgent", "standard"];

/** What is new since the last look. A real person always comes before a made-up report, then the most urgent. */
export function newReports(incidents, known, madeUp) {
  return incidents.filter((i) => !known.has(i.id)).sort((a, b) => !!madeUp(a) - !!madeUp(b) || urgency.indexOf(a.report.priority) - urgency.indexOf(b.report.priority) || (a.receivedAt ?? "").localeCompare(b.receivedAt ?? ""));
}

/** `icon` draws the signs of this desk. `describe(id)` gives the words of a report, or nothing once it has left the desk. `open(id)` shows it. */
export function reportPopups({ icon, describe, open }) {
  const region = h("aside", { class: "report-alerts", "aria-label": "Incoming reports", "aria-live": "polite" });
  document.body.append(region);
  let queue = [], current = null, timer;

  function next() {
    clearTimeout(timer);
    region.replaceChildren();
    current = null;
    for (let id; !current && (id = queue.shift());) { const words = describe(id); if (words) show(id, words); }
  }
  function more() { if (current) current.count.textContent = queue.length ? "+" + queue.length + " more" : ""; }
  function show(id, { priority, sign, label, kind, title, meta, detail, held }) {
    const count = h("span", { class: "alert-count" });
    const card = h("div", { class: "report-alert " + priority },
      h("div", { class: "alert-header" }, h("span", { class: "alert-priority" }, icon(sign, 16), label), h("span", {}, kind), count,
        h("button", { type: "button", class: "alert-dismiss", "aria-label": "Dismiss report notification", onclick: next }, "×")),
      h("strong", { dir: "auto" }, title), h("span", { class: "alert-meta" }, meta.filter(Boolean).join(" · ")), detail && h("p", { dir: "auto" }, detail),
      h("button", { type: "button", class: "alert-open", onclick: () => { next(); open(id); } }, "View report", icon("next", 15)));
    current = { id, count };
    // A critical report of a real person stays until somebody deals with it, unless another one is waiting.
    const pause = () => clearTimeout(timer), resume = () => { pause(); if (!card.matches(":hover, :focus-within") && (!held || queue.length)) timer = setTimeout(next, SHOWN_MS); };
    card.addEventListener("mouseenter", pause);
    card.addEventListener("mouseleave", resume);
    card.addEventListener("focusin", pause);
    card.addEventListener("focusout", () => queueMicrotask(() => { if (card.isConnected) resume(); }));
    card.addEventListener("keydown", (e) => { if (e.key === "Escape") next(); });
    current.resume = resume;
    region.append(card);
    more();
    resume();
  }
  return {
    /** Adds what is new and drops what has left the desk. */
    update(fresh) {
      queue = [...queue.filter((id) => !fresh.includes(id)), ...fresh].filter((id) => describe(id));
      if (!current || !describe(current.id)) next();
      else { more(); current.resume(); }
    },
    /** Another city, or a desk that was cleared. */
    reset() { queue = []; next(); },
    /** Somebody opened the report another way, so it needs no card. */
    seen(id) { queue = queue.filter((x) => x !== id); if (current?.id === id) next(); else more(); },
  };
}
