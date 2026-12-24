// "Choose your city". The scene on the left follows the city under the pointer. Every city opens with the disaster that
// killed most people there, and any other Kavach can be put on instead.
import { h } from "./dom.js";
import { calm, ease, face, icon, picture, portrait } from "./command-art.js";
import { cities, cityOf } from "./command-cities.js";
import { kavachs, shields } from "./hazards.js";

/** A place for one thing at a time. The old one leaves before the new one comes, however quickly it changes. */
function slot(cls, away) {
  const node = h("div", { class: "slot " + cls });
  let shown = null, want = null, going = false;
  async function run() {
    if (going) return;
    going = true;
    while (want.key !== shown) {
      if (shown !== null && !calm.matches) {
        const now = getComputedStyle(node), from = { opacity: now.opacity, transform: now.transform };
        await node.animate([from, { opacity: 0, transform: away }], { duration: 120, easing: "ease-in", fill: "forwards" }).finished.catch(() => {});
      }
      const next = want;
      node.replaceChildren(...[next.build()].flat());
      for (const a of node.getAnimations()) a.cancel();
      const first = shown === null;
      shown = next.key;
      if (!calm.matches) node.animate([{ opacity: 0, transform: away }, { opacity: 1, transform: "none" }], { duration: first ? 700 : 460, easing: ease });
    }
    going = false;
  }
  return { node, set(key, build) { want = { key, build }; void run(); } };
}

/** The search box and the list, used here and in the map's city menu. */
export function finder({ wears, open, look, current }) {
  let words = "", only = "";
  const input = h("input", { type: "search", placeholder: "Search " + cities.length + " cities", "aria-label": "Search cities", autocomplete: "off", spellcheck: "false" });
  const list = h("div", { class: "city-rows" }), none = h("p", { class: "nomatch", hidden: true }, "No city matches.");
  const chips = shields.map((k) => h("button", { type: "button", "data-kavach": k, "aria-pressed": "false", title: "Cities that open with " + kavachs[k].prefix + "Kavach", onclick: () => { only = only === k ? "" : k; filter(); } }, h("img", { src: face(k), alt: "" }), h("span", {}, kavachs[k].danger)));
  const rows = cities.map((c) => h("button", { type: "button", class: "city-row", "data-city": c.id, "aria-current": String(c.id === current),
      onmouseenter: () => look?.(c.id, true), onmouseleave: () => look?.(""), onfocus: () => look?.(c.id), onclick: () => open(c.id) },
    portrait(c.id), h("span", { class: "city-name" }, h("strong", {}, c.name), h("small", {}, c.state)), h("img", { class: "seal", alt: "" })));
  list.append(...rows);
  function dress(id) { for (const row of rows) if (!id || row.dataset.city === id) { const k = wears(row.dataset.city); row.dataset.kavach = k; row.lastChild.src = face(k); row.lastChild.alt = kavachs[k].prefix + "Kavach"; } }
  function filter() {
    const text = words.trim().toLowerCase();
    let n = 0;
    for (const row of rows) { const c = cityOf(row.dataset.city), ok = (!text || (c.name + " " + c.also + " " + c.state).toLowerCase().includes(text)) && (!only || wears(c.id) === only); row.hidden = !ok; n += ok; }
    none.hidden = !!n;
    for (const chip of chips) chip.setAttribute("aria-pressed", String(chip.dataset.kavach === only));
    list.scrollTop = 0;
  }
  input.oninput = () => { words = input.value; filter(); };
  input.onkeydown = (e) => {
    const visible = rows.filter((r) => !r.hidden);
    if (e.key === "Enter" && visible.length) visible[0].click();
    if (e.key === "ArrowDown") { e.preventDefault(); visible[0]?.focus(); }
  };
  list.onkeydown = (e) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key], visible = rows.filter((r) => !r.hidden), at = visible.indexOf(document.activeElement);
    if (!step || at < 0) return;
    e.preventDefault();
    (visible[at + step] ?? (step < 0 ? input : visible[at])).focus();
  };
  dress();
  return { node: h("div", { class: "finder" }, h("div", { class: "seek" }, h("label", { class: "find" }, icon("search", 19), input), h("div", { class: "chips", role: "group", "aria-label": "Show only" }, chips)), none, list), rows, dress, focus: () => matchMedia("(hover:hover)").matches && input.focus({ preventScroll: true }) };
}

export function directory(first, { wears, wearing, open }) {
  let shown = "", hand;
  const skies = shields.map((k) => h("div", { class: "sky", "data-kavach": k }));
  const intro = slot("intro", "translateY(10px)"), landmark = slot("landmark", "translateY(7%)"), ride = slot("ride", "translate(26%,-9%) scale(.92)");
  const choice = h("div", { class: "choice", role: "group", "aria-label": "Kavach for this city" }, shields.map((k) => h("button", { type: "button", "data-kavach": k, onclick: () => { wearing(shown, k); list.dress(shown); paint(); } }, h("img", { src: face(k), alt: "" }), h("span", {}, kavachs[k].prefix))));
  const enter = h("button", { type: "button", class: "go", onclick: () => open(shown) }, h("span"), icon("next", 18));
  const art = h("div", { class: "city-art" }, skies, intro.node, landmark.node, ride.node, h("div", { class: "wear" }, choice, enter));
  function paint() {
    const c = cityOf(shown), k = wears(shown);
    art.dataset.kavach = document.body.dataset.kavach = k;
    for (const s of skies) s.classList.toggle("on", s.dataset.kavach === k);
    for (const b of choice.children) b.setAttribute("aria-pressed", String(b.dataset.kavach === k));
    for (const r of list.rows) r.classList.toggle("on", r.dataset.city === shown);
    enter.firstChild.textContent = "Open " + (c.name.length > 14 ? "desk" : c.name);
    intro.set(c.id, () => [h("h1", { class: c.name.length > 13 ? "long" : "" }, c.name), h("p", {}, c.why)]);
    landmark.set(c.id, () => portrait(c.id));
    ride.set(k, () => picture(kavachs[k].ride, true));
  }
  /** Passing over a row is not a choice, so a pointer has to rest for a moment. */
  function look(id, hover) {
    clearTimeout(hand);
    if (!id || id === shown) return;
    if (hover) return void (hand = setTimeout(look, 110, id));
    shown = id;
    paint();
  }
  const list = finder({ wears, open, look });
  look(first);
  queueMicrotask(() => list.rows.find((r) => r.dataset.city === first)?.scrollIntoView({ block: "nearest" }));
  return h("div", { class: "directory" }, art, h("div", { class: "city-list" }, h("h2", {}, "Choose your city"), list.node));
}
