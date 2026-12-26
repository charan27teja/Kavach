// "Warn all phones": the monitoring page notices a danger, an officer decides, and every phone with the app is told.
// The bar over the map says what is waiting for a decision, which warnings are out and how many phones have them.
import { h, mount } from "./dom.js";
import { icon } from "./command-art.js";
import { hazardSign, signs } from "./hazard-signs.js";
import { hazardOf, keyOf, kmText, levelWords, ring, steps, strength, untilText } from "./danger.js";

const HOURS = [[1, "1 hour"], [3, "3 hours"], [6, "6 hours"], [12, "12 hours"], [24, "1 day"], [48, "2 days"]];
const people = (n, word) => n + " " + word + (n === 1 ? "" : "s");
export const reachedText = ({ online, nearby }) => !online && !nearby ? "Sending now" : [online && people(online, "phone") + " by internet", nearby && (online ? "phones pass it on by Bluetooth" : "Phones pass it on by Bluetooth")].filter(Boolean).join(", ");

/** The slider of the area is finer for small ones: 0 to 100 becomes 0.3 to 300 km. */
export const kmOf = (n) => { const km = 0.3 * 1000 ** (n / 100); return km < 10 ? Math.round(km * 10) / 10 : Math.round(km); };
export const stepOf = (km) => Math.round(Math.log(Math.max(0.3, Math.min(300, km)) / 0.3) / Math.log(1000) * 100);

/** `signals()` lists what the readings or a test show now, the worst first. `zones(list)` draws areas on the desk's map. */
export function warnPhones({ request, say, signals, zones, look }) {
  const bar = h("section", { id: "warnbar", hidden: true, "aria-label": "Warnings for all phones" }), box = h("dialog", { id: "warn-compose", "aria-labelledby": "warn-title" });
  let out = [], draft = null, later = new Set(), painted = "", busy = false;
  const idOf = (s) => s.key + (s.test ? "/test/" : "/") + s.level;
  const covers = (s) => out.some((w) => w.level >= s.level && keyOf[w.hazard] === s.key && w.test === s.test);
  function paint() {
    const list = [...out.filter((w) => w.level > 0).map((w) => ({ ring: ring(w.center, w.km), level: w.level })), ...(draft ? [{ ring: ring(draft.center, draft.km), level: draft.level }] : [])], now = JSON.stringify(list);
    if (now !== painted) { painted = now; zones(list); }
  }
  function update() {
    const seen = signals(), known = new Set(seen.map(idOf));
    later = new Set([...later].filter((id) => known.has(id))); // when the danger has passed, the next one is suggested again
    const waiting = seen.filter((s) => !covers(s) && !later.has(idOf(s))), running = out.filter((w) => w.level > 0);
    bar.hidden = !!draft || !waiting.length && !running.length;
    mount(bar, JSON.stringify([waiting, running, busy]), () => [
      ...waiting.slice(0, 2).map((s) => h("div", { class: "warn-row l" + s.level }, h("i", { class: "warn-sign" }, hazardSign(s.key, 24)),
        h("span", {}, h("strong", {}, signs[s.key].name + (s.level === 2 ? " danger" : " expected") + (s.test ? " (test)" : "")), h("small", {}, [strength({ hazard: hazardOf[s.key], value: s.value }), "Nobody is warned yet"].filter(Boolean).join(". "))),
        h("button", { type: "button", class: "warn-later", onclick: () => { later.add(idOf(s)); update(); } }, "Not now"),
        h("button", { type: "button", class: "warn-go", onclick: () => compose(s) }, icon("mobile", 19), "Warn all phones"))),
      ...running.map((w) => h("div", { class: "warn-row out" }, h("i", { class: "warn-sign" }, hazardSign(keyOf[w.hazard], 24)),
        h("span", {}, h("strong", {}, signs[keyOf[w.hazard]].name + " warning is out" + (w.test ? " (test)" : "")), h("small", {}, reachedText(w.phones) + ". " + untilText(w.until).replace(/^u/, "U") + ".")),
        h("button", { type: "button", class: "warn-later", onclick: () => compose({ ...w, key: keyOf[w.hazard] }) }, "Change"),
        h("button", { type: "button", class: "warn-end", disabled: busy, onclick: () => void end(w) }, "It is over")))]);
    paint();
  }
  async function sync() {
    const answer = await request("command/warnings").catch(() => null);
    if (answer) { out = answer.warnings; update(); }
  }
  async function end(w) {
    if (busy) return;
    busy = true; update();
    for (const level of [1, 2]) later.add(keyOf[w.hazard] + (w.test ? "/test/" : "/") + level); // the officer has just decided, so nothing suggests it again at once
    try { await request("command/warnings/" + w.id + "/end", {}); say("All phones hear that it is over."); } catch (error) { say(error.message, true); }
    busy = false; await sync();
  }
  /** One small form beside the map. The area is drawn on the map while it changes. */
  function compose(s) {
    draft = { key: s.key, hazard: hazardOf[s.key], level: s.level || 1, center: s.center, km: s.km, place: s.place, value: s.value ?? null, test: !!s.test, hours: 6 };
    const area = h("output", {}), list = h("ol", {}), send = h("button", { type: "button", class: "warn-go wide" }, icon("mobile", 20), "Send to all phones"), err = h("p", { role: "alert" });
    const levels = [1, 2].map((level) => h("button", { type: "button", onclick: () => { draft.level = level; show(); } }, levelWords[level]));
    const range = h("input", { type: "range", min: 0, max: 100, value: stepOf(s.km), "aria-label": "Size of the area", oninput: () => { draft.km = kmOf(Number(range.value)); show(); } });
    const place = h("input", { type: "text", maxlength: 80, value: s.place, "aria-label": "Name of the area", oninput: () => { draft.place = place.value; } });
    const hours = h("select", { "aria-label": "How long", onchange: () => { draft.hours = Number(hours.value); } }, HOURS.map(([n, text]) => h("option", { value: n, selected: n === 6 }, text)));
    function show() {
      levels.forEach((b, i) => b.setAttribute("aria-pressed", String(draft.level === i + 1)));
      area.textContent = kmText(draft.km) + " around";
      list.replaceChildren(...steps[draft.hazard][draft.level].map((t) => h("li", {}, t)));
      box.className = "l" + draft.level;
      paint();
    }
    send.onclick = async () => {
      if (!draft.place.trim()) { err.textContent = "Name the area first."; return place.focus(); }
      send.disabled = true; err.textContent = "";
      const { key, ...warning } = draft;
      try { await request("command/warnings", { ...warning, place: warning.place.trim() }); box.close(); say("The warning is on its way to all phones."); await sync(); }
      catch (error) { err.textContent = error.message; send.disabled = false; }
    };
    box.replaceChildren(
      h("header", {}, h("i", { class: "warn-sign" }, hazardSign(s.key, 26)), h("div", {}, h("h2", { id: "warn-title" }, "Warn all phones"), h("small", {}, [signs[s.key].name, strength(draft)].filter(Boolean).join(". "))),
        h("button", { type: "button", class: "warn-close", "aria-label": "Close", onclick: () => box.close() }, icon("close", 20))),
      draft.test && h("p", { class: "warn-test" }, "This comes from a test of the desk. The phones show the word Test with it."),
      h("div", { class: "warn-levels", role: "group", "aria-label": "How serious" }, levels),
      h("label", {}, "Area", place), h("div", { class: "warn-size" }, range, area), h("label", {}, "For how long", hours),
      h("div", { class: "warn-steps" }, h("strong", {}, "The phones tell people"), list), err, send);
    show();
    if (!box.open) box.show();
    look?.(ring(draft.center, draft.km * 1.15, 8));
    update();
  }
  box.addEventListener("close", () => { draft = null; update(); });
  box.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.stopPropagation(); box.close(); } });
  return { bar, box, update, sync, compose, redraw() { painted = ""; paint(); } };
}
