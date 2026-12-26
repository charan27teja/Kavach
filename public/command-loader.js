import { h } from "./dom.js";
import { calm } from "./command-art.js";
import { WIDTH, HEIGHT, times } from "./pehara/opening.js";
import { raise, size, taken } from "./pehara/curtain.js";

const root = document.getElementById("loader"), body = document.body;
let opened = false;

/** Waits until the page draws evenly again. The first full picture of the map takes a moment, and the last wave should not stand still in it. */
const calmed = (most) => new Promise((done) => {
  const end = performance.now() + most;
  let last = 0, even = 0;
  requestAnimationFrame(function look(now) {
    even = last && now - last < 34 ? even + 1 : 0;
    last = now;
    if (even >= 7 || now > end) done(); else requestAnimationFrame(look);
  });
  setTimeout(done, most + 200); // a hidden tab draws nothing
});
/** Where the logo stands in the header, so that the one on the screen can go there. */
function goal() {
  const box = document.querySelector("#top .brand img")?.getBoundingClientRect(), width = box ? Math.min(box.width, box.height * WIDTH / HEIGHT) : 0;
  return width ? { x: box.left + (box.width - width) / 2, y: box.top + (box.height - width * HEIGHT / WIDTH) / 2, width } : { x: -400, y: -200, width: 100 };
}

/** Shows the opening until `ready` is done. The first one plays to the end of the name, a click or a key skips that. */
export async function load({ ready, text }) {
  const label = h("p", {}, text), first = !opened, scene = calm.matches ? null : taken() ?? raise(!first);
  opened = true;
  root.className = "";
  root.replaceChildren(scene?.canvas ?? h("img", { src: "/pehara/wordmark.svg", alt: "", width: 300, height: 84 }), label);
  root.hidden = false;
  body.classList.remove("arriving", "waiting");
  let skip;
  const fit = () => scene?.tell(size()), pass = new Promise((r) => (skip = r));
  addEventListener("resize", fit);
  addEventListener("pointerdown", skip, { once: true }); addEventListener("keydown", skip, { once: true });
  try {
    await ready((next) => { label.textContent = next; });
    if (scene) {
      body.classList.add("waiting");
      if (first) await Promise.race([scene.named, pass, new Promise((r) => setTimeout(r, 5000))]);
      await calmed(2200);
      await globalThis.peharaCover?.(); // the start screen of Pehara.exe hands over here
      root.classList.add("leaving");
      body.classList.replace("waiting", "arriving");
      scene.tell({ leave: goal() });
      await Promise.race([scene.over, new Promise((r) => setTimeout(r, times.leave * 1000 + 2500))]); // a hidden tab never ends by itself
    } else await root.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160 }).finished.catch(() => {});
    root.hidden = true;
    root.replaceChildren();
    body.classList.remove("arriving");
  } catch (error) {
    console.error(error);
    void globalThis.peharaCover?.();
    root.classList.add("failed");
    label.textContent = "The control room is unavailable. Check your connection and reload.";
    label.after(h("button", { type: "button", onclick: () => location.reload() }, "Reload"));
  } finally {
    removeEventListener("resize", fit); removeEventListener("pointerdown", skip); removeEventListener("keydown", skip);
  }
}
