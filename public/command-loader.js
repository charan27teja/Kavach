// The loading screen. One scene at a time bops in, and the shield and the name change with it.
// Nothing new arrives before the old one is gone, so two pictures or two words never overlap.
import { h, s } from "./dom.js";
import { brand, calm, ease, face, picture, wear } from "./command-art.js";
import { kavachs } from "./hazards.js";

const STEP = 1050, OUT = 190;
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const root = document.getElementById("loader");
const plate = h("i", { class: "plate" }), waves = [h("i", { class: "wave" }), h("i", { class: "wave" })];
const show = h("div", { class: "show", "aria-hidden": "true" }, plate, waves);
const label = h("span", { class: "label" });
const spinner = s("svg", { class: "spinner", viewBox: "0 0 40 40", "aria-hidden": "true" }, s("circle", { cx: 20, cy: 20, r: 16 }), s("circle", { class: "arc", cx: 20, cy: 20, r: 16, pathLength: 100 }));
const name = brand();
// One background per Kavach. They cross-fade, which the graphics card does alone while the map starts up.
const middle = h("div", { class: "middle" }, show, name, label, spinner);
root.replaceChildren(h("div", { class: "backdrop" }, ["kavach", ...Object.keys(kavachs)].map((k) => h("div", { class: "haze", "data-kavach": k }))), middle);

/** Puts one scene, or several side by side, on the plate. */
function put(models) {
  const old = [...show.querySelectorAll(".model")], many = models.length > 1;
  const nodes = models.map((m, i) => h("div", { class: "model " + m, style: { "--at": i - (models.length - 1) / 2 } }, h("div", { class: "idle" }, picture(m, true))));
  show.append(...nodes);
  show.classList.toggle("many", many);
  if (calm.matches) return old.forEach((n) => n.remove());
  for (const n of old) n.animate([{ transform: "none", opacity: 1, easing: "ease-out" }, { transform: "translateY(-5px) scale(1.04)", opacity: 1, offset: 0.35, easing: "ease-in" }, { transform: "translateY(16px) scale(.72)", opacity: 0 }], { duration: OUT, fill: "forwards" }).finished.then(() => n.remove(), () => n.remove());
  const start = old.length ? OUT + 10 : 60;
  nodes.forEach((n, i) => n.animate([
    { transform: "translateY(30px) scale(.55)", opacity: 0, easing: "cubic-bezier(.2,.7,.3,1)" },
    { opacity: 1, offset: 0.26 },
    { transform: "translateY(-15px) scale(1.07,1.09)", offset: 0.42, easing: "cubic-bezier(.5,0,.7,.6)" },
    { transform: "translateY(3px) scale(1.05,.94)", offset: 0.64, easing: "ease-out" },
    { transform: "translateY(-3px) scale(.985,1.015)", offset: 0.82, easing: "ease-in-out" },
    { transform: "none", opacity: 1 },
  ], { duration: 640, delay: start + i * 120, fill: "backwards" }));
  const land = start + 390 + (models.length - 1) * 120;
  plate.animate([{ scale: 1 }, { scale: 1.07, offset: 0.3 }, { scale: 1 }], { duration: 520, delay: land, easing: "ease-out" });
  waves.forEach((w, i) => w.animate([{ scale: 0.8, opacity: 0 }, { opacity: 0.95, offset: 0.12 }, { scale: 1.55, opacity: 0 }], { duration: 900, delay: land + i * 150, easing: "cubic-bezier(.2,.6,.4,1)" }));
}

/** Plays `tale` ([Kavach, model] pairs) until `ready` settles, at least once through, then hands over to the page. */
export async function load({ tale, ready, text, last, target, begin }) {
  if (calm.matches) tale = [[last ?? tale[0][0], tale[0][1]]];
  root.hidden = false;
  root.className = "";
  label.textContent = text;
  show.querySelectorAll(".model").forEach((n) => n.remove());
  const first = begin ?? name.dataset.key;
  name.dataset.key = first;
  name.querySelector("img").src = face(first);
  name.querySelector(".prefix").replaceChildren(kavachs[first]?.prefix ?? "");
  const fade = calm.matches ? null : (begin ? root : middle).animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: "ease-out" }).finished.catch(() => {});
  const files = [...tale.flatMap(([k, m]) => [face(k), "/kavach/models/large/" + m + ".webp"]), face(last ?? first)];
  await Promise.all([fade, ...[...new Set(files)].map((src) => Object.assign(new Image(), { src }).decode().catch(() => {}))]);
  let done = false, wrong = null;
  Promise.resolve().then(ready).catch((error) => (wrong = error)).finally(() => (done = true));
  for (let i = 0; i < tale.length || !done; i++) {
    const [key, model] = tale[i % tale.length];
    root.dataset.kavach = key;
    wear(name, key);
    if (!calm.matches || !i) put([model]);
    await wait(calm.matches ? 300 : STEP);
  }
  if (wrong) {
    console.error(wrong);
    root.classList.add("failed");
    label.textContent = "The control room is not answering. Start it again, then reload this page.";
    return;
  }
  if (last === "kavach" && !calm.matches) { // all three, side by side, under one shield
    root.dataset.kavach = last;
    wear(name, last);
    put(tale.map(([, m]) => m));
    await wait(980);
  }
  root.classList.add("full"); // the ring closes
  await wait(calm.matches ? 0 : 360);
  await leave(target);
}
/** The pictures fade, the name travels to its place in the header, and only then does the page appear behind it. */
async function leave(target) {
  if (!target || calm.matches) { root.hidden = true; return; }
  const a = name.getBoundingClientRect(), b = target.getBoundingClientRect(), k = b.height / a.height;
  target.style.visibility = "hidden";
  root.classList.add("leaving");
  await name.animate([{ transform: "none" }, { transform: `translate(${b.left - a.left}px,${b.top - a.top}px) scale(${k})` }], { duration: 640, delay: 130, easing: "cubic-bezier(.6,0,.15,1)", fill: "both" }).finished.catch(() => {});
  await wait(60);
  target.style.visibility = "";
  root.hidden = true;
  name.getAnimations().forEach((x) => x.cancel());
}
