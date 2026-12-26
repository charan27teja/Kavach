import { depthFigure, h, s } from "./dom.js";
import { kavachs, priorities } from "./hazards.js";

export const calm = matchMedia("(prefers-reduced-motion: reduce)");
export const ease = "cubic-bezier(.22,1,.36,1)";

// Icons come from the JalKavach set. The rescue vehicles, fires and earthquakes are our own additions.
const added = new Set(["boat", "engine", "truck", "ambulance", "digger", "station", "ground", "stairs", "wall", "grid", "cities", "cone", "later", "again", "cube", "signal", "apartment", "crack", "help", "hazard", "hourglass", "alarm", "mobile", "plane", "radio", "follow", "wheel", "staff"]);
export function icon(name, size = 20) {
  if (name === "nopin") return s("svg", {class:"i",width:size,height:size,viewBox:"0 0 24 24","aria-hidden":"true"}, missingPin());
  return s("svg", { class: "i", width: size, height: size, viewBox: "0 0 256 256", fill: "currentColor", "aria-hidden": "true" },
    s("use", { href: (added.has(name) ? "/kavach/glyphs.svg#" : "/icons.svg#") + name }));
}
export const picture = (name, large) => h("img", { src: "/kavach/models/" + (large ? "large/" : "") + name + ".webp", alt: "", decoding: "async", draggable: "false" });
/** The sign of a report, the same on the map, in the numbers and on its page: a colour and an icon for each level. */
export const ping = (level, size = 20) => h("span", { class: "ping " + level }, icon(level === "safe" ? "check" : priorities[level].icon, size));
export const portrait = (id) => s("svg", { class: "portrait", viewBox: "0 0 120 100", "aria-hidden": "true" },
  s("use", { href: (drawn.has(id) ? "/cities.svg#" : "/kavach/cities/portraits.svg#") + id }));
const drawn = new Set(["hyderabad", "mumbai", "bengaluru", "chennai", "kolkata", "delhi"]); // already in the JalKavach set

/** The same open question inside a pin at list and illustration sizes. */
function missingPin() {
  return s("g",{stroke:"currentColor","stroke-width":1.9,fill:"none","stroke-linecap":"round","stroke-linejoin":"round"},
    s("path",{d:"M20 10c0 5-5.6 10-8 12-2.4-2-8-7-8-12a8 8 0 1 1 16 0Z"}),
    s("path",{d:"M9.6 8.3a2.45 2.45 0 1 1 3.6 2.2Q12 11 12 12"}),
    s("circle",{cx:12,cy:15,r:1.05,stroke:"none",fill:"currentColor"}));
}

export function missingLocation(size=76) {
  return s("svg",{class:"gauge missing-location",width:size,height:size,viewBox:"0 0 64 64","aria-hidden":"true"},
    s("rect",{width:64,height:64,rx:14,fill:"#f2f5f8"}),
    s("g",{"stroke-linejoin":"round",stroke:"#8199ae","stroke-width":1.6},
      s("path",{d:"M12 37l14-4 13 4 13-4 5 19-15 4-18-4-17 4Z",fill:"#e0e9f1"}),
      s("path",{d:"M26 33l-2 19 18 4-3-19Z",fill:"#c4d4e2"})),
    s("path",{d:"M14 49q1-7 8-6l7 2q10 4 19-3",fill:"none",stroke:"#587086","stroke-width":2,"stroke-linecap":"round","stroke-dasharray":"2 4"}),
    s("g",{transform:"translate(12.2 4) scale(1.65)",color:"#405d78"},
      s("circle",{cx:12,cy:10,r:8,fill:"#fff"}),s("path",{d:"M5 12h14l-7 10Z",fill:"#fff"}),missingPin()));
}

// ---------- The name: one shield and one word that change together ----------
export const face = (key) => "/kavach/marks/" + key + ".svg";
export function brand(key = "kavach") {
  return h("div", { class: "brand", "data-key": key }, h("span", { class: "crest" }, h("img", { src: face(key), alt: "" })),
    h("span", { class: "word" }, h("span", { class: "prefix" }, kavachs[key]?.prefix ?? ""), "Kavach"));
}
/** Changes the shield and the first half of the name. The old ones fade out first, then the new ones bop in. */
export function wear(node, key) {
  if (node.dataset.key === key) return;
  node.dataset.key = key;
  const img = node.querySelector(".crest img"), prefix = node.querySelector(".prefix"), text = kavachs[key]?.prefix ?? "";
  if (calm.matches || !node.offsetWidth) { img.src = face(key); prefix.replaceChildren(text); return; }
  const out = { duration: 150, easing: "ease-in", fill: "forwards" }, bop = (x) => [
    { transform: x, opacity: 0, easing: "cubic-bezier(.2,.7,.3,1)" }, { transform: "scale(1.09)", opacity: 1, offset: 0.5, easing: "ease-in-out" }, { transform: "none", opacity: 1 }];
  const leaving = img.animate([{ transform: "none", opacity: 1 }, { transform: "scale(.72)", opacity: 0 }], out);
  leaving.finished.then(() => { img.src = face(node.dataset.key); img.animate(bop("scale(.6)"), { duration: 420 }); leaving.cancel(); }, () => {});
  const from = prefix.getBoundingClientRect().width / scaleOf(prefix), old = h("span", { class: "gone" }, prefix.textContent), next = h("span", {}, text);
  prefix.getAnimations({ subtree: true }).forEach((a) => a.cancel());
  prefix.replaceChildren(next, old);
  const to = next.offsetWidth;
  prefix.animate([{ width: from + "px" }, { width: to + "px" }], { duration: 260, delay: 140, easing: "cubic-bezier(.5,0,.2,1)", fill: "backwards" });
  // The word waits until its room is there, and hops upward only, so it never touches the word beside it.
  next.animate([{ transform: "translateY(38%)", opacity: 0, easing: "cubic-bezier(.2,.7,.3,1)" }, { transform: "translateY(-9%)", opacity: 1, offset: 0.55, easing: "ease-in-out" }, { transform: "none", opacity: 1 }], { duration: 380, delay: 310, fill: "backwards" });
  old.animate([{ opacity: 1 }, { opacity: 0 }], out).finished.then(() => old.remove(), () => old.remove());
}
const scaleOf = (node) => node.offsetWidth ? node.getBoundingClientRect().width / node.offsetWidth || 1 : 1;

// ---------- How bad it is, as a small picture: water on a person, fire in a building, cracks in a house ----------
let made = 0;
/** A common facade makes cracked walls, partial damage and collapse comparable. */
function quakeGauge(grade,size) {
  const ink="#48465f", slate="#71688e", paper="#fcfbff", stone="#bbb8cc";
  const shape=(d,fill="none",stroke=ink,width=2)=>s("path",{d,fill,stroke,"stroke-width":width,"stroke-linejoin":"round","stroke-linecap":"round"});
  const windowAt=(x,y)=>s("rect",{x,y,width:7,height:8,rx:1,fill:slate});
  const house=grade===4 ? [
    shape("M9 48V33l13-8 11 7 4 15Z",paper),
    shape("M6 33 22 21l14 9-3 5-11-8-13 10Z",slate),
    windowAt(16,34),
    shape("m27 47 5-14 19 4 3 11Z",stone),
    shape("m27 32 22-9 9 10-27 5Z",slate),
    shape("m38 34 4-6 4 5", "none",paper,1.6),
    shape("M10 50l8-7 8 3 5-8 9 5 6-3 11 10Z",stone),
    shape("M25 46l3 4m12-7-4 7", "none",ink,1.6)
  ] : [
    shape(grade===3?"M12 50V28l20-15-1 15-6 7 6 4-3 11Z":"M12 50V28l20-15 20 15v22Z",paper),
    shape(grade===3?"M7 28 32 9l-1 8-21 16Z":"M7 28 32 9l25 19-3 5-22-16-22 16Z",slate),
    windowAt(17,32),
    grade<2 && windowAt(40,32),
    grade===1 && shape("m34 20-5 10 6 4-6 8 4 8"),
    grade===2 && shape("M32 50l4-7-3-6 9-9 10 5v17Z",stone),
    grade===3 && shape("m32 39 18-11 7 6-22 10Z",slate),
    grade>=2 && shape("M28 50l8-8 5 3 6-6 10 11Z",stone),
    grade>=2 && shape("m41 45-3 5")
  ];
  return s("svg",{class:"gauge bhu",width:size,height:size,viewBox:"0 0 64 64","aria-hidden":"true"},
    s("rect",{width:64,height:64,rx:14,fill:"#f2f1f7"}),
    ...house,shape("M5 50h21l5 3-2 5 8-8h22","none",ink,2.2),
    !grade && s("text",{x:51,y:19,"text-anchor":"middle"},"?"));
}
export function gauge(kavach, grade, size = 76) {
  if (kavach === "jal") return depthFigure(grade || null, size);
  if (kavach === "bhu") return quakeGauge(grade,size);
  const id = "gauge" + ++made, known = grade > 0, kids = [];
  const p = (d, cls) => s("path", { d, class: cls });
  if (kavach === "agni") {
    kids.push(p("M17 21h30v43H17z", "wall"));
    for (let floor = 0; floor < 4; floor++) for (let room = 0; room < 3; room++) {
      const hot = known && (grade === 1 ? false : grade === 2 ? floor === 1 && room === 2 : grade === 3 ? floor === 1 : floor <= 2);
      kids.push(s("rect", { x: 21.5 + room * 8, y: 25.5 + floor * 9.6, width: 5, height: 5.8, rx: 0.8, class: hot ? "hot" : "pane" }));
    }
    if (grade === 1) kids.push(p("M44 30q7-2 5-8t5-8", "smoke"));
    if (grade === 2) kids.push(p("M42 42q-4-5 1-10 0 4 3 5 1-3-1-6 8 5 4 11Z", "flame"));
    if (grade === 3) kids.push(p("M14 42q-4-6 2-11 0 4 3 5 1-4-1-7 8 6 4 13Zm28 0q-4-6 2-11 0 4 3 5 1-4-1-7 8 6 4 13Z", "flame"));
    if (grade === 4) kids.push(p("M19 23q-8-9 3-18 0 7 5 8 3-6 0-11 13 7 10 14 3-1 3-5 8 6 3 12Z", "flame"), p("M27 23q-3-5 2-9 1 4 4 4 1-2 1-4 5 5 1 9Z", "core"));
  } else {
    kids.push(p("M0 53h64v11H0z", "soil"));
    if (grade < 3) kids.push(p("M15 30 32 15l17 15v23H15z", "wall"), p("M11 32 32 13l21 19-3 3-18-16-18 16z", "roof"));
    if (known && grade === 1) kids.push(p("M36 20l-4 8 6 5-6 8 4 12", "split"));
    if (grade === 2) kids.push(p("M38 53V37l5-4 7 2v18z", "gap"), p("M38 53l3-6 5 2 3-5 6 9z", "rubble"), p("M30 19l-3 8 5 5-4 8", "split"));
    if (grade === 3) kids.push(p("M13 30 30 15l1 10-5 9 5 7-3 12H13z", "wall"), p("M9 32 30 13l1 6-19 16z", "roof"), p("M27 53l5-9 6 3 4-7 7 6 6 7z", "rubble"), p("M35 38l14-4 5 6-15 3z", "roof"));
    if (grade === 4) kids.push(p("M8 53l7-9 7 3 6-8 8 5 7-4 6 6 8 7z", "rubble"), p("M16 40l18-7 13 7-18 6z", "roof"), p("M6 53l6-5 4 5zm40 0 5-5 6 5z", "wall"));
  }
  return s("svg", { class: "gauge " + kavach + (known ? "" : " is-unknown"), width: size, height: size, viewBox: "0 0 64 64", "aria-hidden": "true" },
    s("clipPath", { id }, s("rect", { width: 64, height: 64, rx: 15 })), s("g", { "clip-path": `url(#${id})` }, s("rect", { width: 64, height: 64, class: "sky" }), ...kids),
    !known && s("text", { x: 53, y: 20, "text-anchor": "middle" }, "?"));
}

/** Rebuilds a list. Rows that stay glide to their new place, new ones rise in. */
export function relist(box, rows, scroller = box) {
  const before = new Map([...box.children].map((n) => [n.dataset.id, n.getBoundingClientRect()]));
  const held = box.contains(document.activeElement) ? document.activeElement.dataset.id : null, scroll = scroller.scrollTop;
  box.replaceChildren(...rows);
  scroller.scrollTop = scroll;
  if (held) [...box.children].find((n) => n.dataset.id === held)?.focus({ preventScroll: true });
  if (calm.matches) return;
  let fresh = 0;
  for (const n of box.children) {
    const was = before.get(n.dataset.id);
    if (!was) { n.animate([{ opacity: 0, transform: "translateY(14px)" }, { opacity: 1, transform: "none" }], { duration: 480, delay: Math.min(fresh++, 7) * 40, easing: ease, fill: "backwards" }); continue; }
    const now = n.getBoundingClientRect(), x = was.left - now.left, y = was.top - now.top;
    if (Math.abs(x) + Math.abs(y) > 1) n.animate([{ transform: `translate(${x}px,${y}px)` }, { transform: "none" }], { duration: 460, easing: ease });
  }
}
