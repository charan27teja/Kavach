// Which reports are probably about the same people, whatever the language or the channel. The desk suggests, an officer decides.
import { h } from "./dom.js";
import { icon } from "./command-art.js";

export function kin({ request, changed, quote, inspect, act, report }) {
  let now = null, asked = "", asking = false;
  const of = (id) => now?.suggestions.find((s) => s.reports.includes(id)) ?? null;
  /** Reports the desk still shows, open and not joined yet. The page can be a moment ahead of the suggestions. */
  const fresh = (s) => s && s.reports.map(report).filter(Boolean);
  const list = () => (now?.suggestions ?? []).filter((s) => fresh(s).length > 1);
  const stamped = (all) => all.map((i) => ({ id: i.id, revision: i.revision }));
  return {
    async sync(city, hazard, version) {
      const key = [city, hazard, version].join();
      if (asking || key === asked) return;
      asking = true;
      try { const next = await request("command/families?" + new URLSearchParams({ city, hazard })), same = JSON.stringify(next) === JSON.stringify(now); now = next; asked = key; if (!same) changed(); }
      catch { /* The desk itself says when it is offline. */ } finally { asking = false; }
    },
    clear() { now = null; asked = ""; },
    /** Until the suggestions are there, the desk only compares the written places. */
    ready: () => !!now,
    /** The other reports that may be the same people. */
    others: (id) => fresh(of(id))?.filter((i) => i.id !== id) ?? [],
    key: () => JSON.stringify([now?.reports, now?.families, now?.suggestions, now?.late]),
    /** How many families are behind the open reports, once that differs from the number of reports. */
    behind: () => now && now.families < now.reports ? now.families : null,
    strip() {
      const n = list();
      return n.length ? h("button", { type: "button", class: "kin-strip", "data-k": "kin", onclick: () => inspect(n[0].lead) }, h("i", {}, icon("merge", 20)),
        h("span", {}, h("strong", {}, now.reports + " reports, about " + now.families + " families"), h("small", {}, n.length === 1 ? "1 group to check" : n.length + " groups to check")), icon("next", 18)) : null;
    },
    /** Shown on a call that looks like people who are already safe, or like somebody who was left behind. */
    late(i) {
      const l = now?.late?.find((x) => x.report === i.id);
      if (!l || i.sos?.again) return null;
      return h("div", { class: "alarm-note " + (l.again ? "" : "wait") }, icon(l.again ? "alarm" : "ask", 20), h("span", {}, h("strong", {}, l.again ? "The same phone calls again after the rescue" : "These people may already be safe"),
        h("small", {}, l.again ? "Somebody may have been left behind." : (l.good.length ? l.good.join(". ") + ". " : "") + "Call back before you send a crew.")), h("button", { type: "button", class: "link", "data-k": "late", onclick: () => inspect(l.safe) }, "Show rescue"));
    },
    /** The question on a report. Null when nothing looks alike. */
    ask(i) {
      const s = of(i.id), all = fresh(s) ?? [], others = all.filter((x) => x.id !== i.id);
      if (!others.length) return null;
      const first = all.find((x) => x.id === s.lead) ?? all[0], rest = all.filter((x) => x !== first), two = others.length === 1;
      const apart = (id, from) => act(() => request("command/families/apart", { id, others: from }), "Kept apart. You won't be asked again.");
      return h("div", { class: "match" }, h("strong", {}, icon("merge", 18), "Are these the same people?"),
        h("ul", { class: "why" }, s.good.map((t) => h("li", { class: "yes" }, icon("check", 15), t)), s.bad.map((t) => h("li", { class: "but" }, icon("ask", 15), t))),
        others.map((x) => h("div", { class: "kin" }, quote(x), !two && button(() => apart(x.id, all.filter((y) => y.id !== x.id).map((y) => y.id)), x.id))),
        h("div", { class: "pair" },
          h("button", { type: "button", class: "go", "data-k": "join", onclick: async () => { if (await act(() => request("command/families/join", { reports: stamped([first, ...rest]) }), "Joined. They are counted once.")) inspect(first.id); } }, two ? "Yes, join them" : "Yes, join all " + all.length),
          h("button", { type: "button", class: "soft", "data-k": "apart", onclick: () => apart(i.id, others.map((x) => x.id)) }, two ? "No" : "None of them")));
    },
  };
  function button(onclick, id) { return h("button", { type: "button", class: "link", "data-k": "not-" + id, onclick }, "Not these people"); }
}
