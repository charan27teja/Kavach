// The desk picks the crews, the assistant explains why and the officer sends them.
import { assistantName } from "./assistant.js";
import { h, icon } from "./dom.js";
import { picture } from "./command-art.js";
import { kit } from "./hazards.js";
import { listed } from "./crew-plan.js";

const SHOWN = 3;
/** Only an active connection gets a live badge. */
export function origin(a, list) {
  if (a.on && !a.down) return [assistantName+" suggests", a.pending ? "Thinking" : "Live", assistantName];
  return list.length && list.every((s) => s.source !== "rules") ? [assistantName+" suggests", "", assistantName] : ["Suggested next", "", "Rules"];
}
export function advicePanel(a, list, { report, unit, place, short, sure, send, sendAll, inspect, all, showAll, folded, fold }) {
  const [title, state, by] = origin(a, list), ready = list.filter((s) => sure(report(s.incident)));
  const names = (s) => listed(s.crews.map((c) => short(unit(c.unit))));
  return h("details", { class: "advice", open: !folded, ontoggle: (e) => fold(!e.currentTarget.open) },
    h("summary", {}, icon("chip", 20), h("strong", {}, "Dispatch suggestions" + (list.length ? " (" + list.length + ")" : "")), h("small", {}, by), icon("down", 16)),
    h("section", { "aria-label": "Suggested next moves" },
      h("div", { class: "title" }, h("h2", {}, title), state && h("small", { class: state === "Live" ? "on" : "" }, state)),
      !list.length && h("p", {}, a.pending ? "Reading the reports." : "No crew to suggest right now."),
      (all ? list : list.slice(0, SHOWN)).map((s) => {
        const i = report(s.incident), far = Math.max(...s.crews.map((c) => c.km));
        return h("article", { class: "move", "data-id": "move-" + s.id },
          h("button", { type: "button", class: "about", onclick: () => inspect(i.id) }, h("span", { class: "fleet" }, s.crews.slice(0, 3).map((c) => picture(kit[unit(c.unit).equipment].model))),
            h("span", {}, h("strong", {}, names(s) + " to " + place(i)), h("small", {}, [s.people === null ? "Number not known" : s.people + (s.people === 1 ? " person" : " people"), far.toFixed(1) + " km"].join(", ") + (s.relief ? ", then " + s.relief : "")))),
          s.unverified && h("span", { class: "mini doubt" }, icon("ask", 15), "Unverified, verify first"),
          h("p", {}, s.unverified ? s.reason.replace(/^Unverified: verify first\. /, "") : s.reason),
          h("button", { type: "button", class: "go wide", "data-k": "send-" + s.id, onclick: () => send(s) }, icon(sure(i) ? "send" : "pin", 18), sure(i) ? "Send " + names(s) : "Confirm the place and send"));
      }),
      list.length > SHOWN && h("button", { type: "button", class: "link", onclick: showAll }, all ? "Show fewer" : "Show all " + list.length),
      ready.length > 1 && h("button", { type: "button", class: "soft", "data-k": "send-all", onclick: () => sendAll(ready) }, icon("check", 18), "Send all " + ready.length),
      a.checks.filter((c) => report(c.incident)).slice(0, 2).map((c) => h("button", { type: "button", class: "check", onclick: () => inspect(c.incident) }, icon("ask", 20), h("span", {}, h("strong", {}, "Check first"), h("small", {}, c.question)), icon("next", 16)))));
}
