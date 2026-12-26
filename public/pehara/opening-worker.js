import { play } from "./opening.js";

let tell;
onmessage = ({ data }) => {
  if (data.canvas) tell = play(data.canvas, (w, h) => new OffscreenCanvas(w, h), data, () => postMessage("done"));
  else tell?.(data);
};
