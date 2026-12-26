import { h } from "./dom.js";

// Never make operators wait for an animation to finish.
export async function load({ ready, text }) {
  const root = document.getElementById("loader");
  const label = h("p", {}, text);
  root.replaceChildren(h("div", {class:"pehara-loader"},
    h("img", {src:"/pehara/wordmark.svg",alt:"Pehara",width:185,height:52}),label));
  root.hidden = false;
  try {
    await ready();
    root.hidden = true;
  } catch (error) {
    console.error(error);
    root.classList.add("failed");
    label.textContent = "The control room is unavailable. Check your connection and reload.";
    root.firstChild.append(h("button", {type:"button", onclick:()=>location.reload()}, "Reload"));
  }
}
