// Raises the opening. The page loads this file before anything else, so the flag flies while the desk is still on its way.
import { play } from "./opening.js";

const still = matchMedia("(prefers-reduced-motion: reduce)");
export const size = () => {
  const width = innerWidth, height = innerHeight;
  return { width, height, ratio: Math.min(devicePixelRatio || 1, 2, Math.sqrt(4.4e6 / (width * height))) };
};
/** The drawing runs in a worker where the browser allows it. Loading the map blocks the page, and must not stop the flag. */
export function raise(quick) {
  const canvas = document.createElement("canvas"), first = { ...size(), quick }, begun = performance.now();
  canvas.setAttribute("aria-hidden", "true");
  let done, tell;
  const over = new Promise((r) => (done = r));
  if (canvas.transferControlToOffscreen && globalThis.Worker) {
    const surface = canvas.transferControlToOffscreen(), worker = new Worker("/pehara/opening-worker.js", { type: "module" });
    worker.onmessage = () => { worker.terminate(); done(); };
    worker.onerror = (error) => { console.warn("Opening: " + error.message); worker.terminate(); done(); };
    worker.postMessage({ canvas: surface, ...first }, [surface]);
    tell = (message) => worker.postMessage(message);
  } else tell = play(canvas, (w, h) => Object.assign(document.createElement("canvas"), { width: w, height: h }), first, done);
  return { canvas, tell, over, begun };
}
let ready = null;
const root = document.getElementById("loader");
if (root && !still.matches) { ready = raise(false); root.append(ready.canvas); }
/** The opening that already runs since the page began, once. */
export const taken = () => { const it = ready; ready = null; return it; };
