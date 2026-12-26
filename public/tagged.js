// Lets somebody try a tagged post without an account. The desk handles it exactly like a real one.
import { h } from "./dom.js";
const $ = (id) => document.getElementById(id), DESK = "KavachDesk";
const session = crypto.randomUUID().replaceAll("-", "");
const examples = [
  ["No place given", "ravi_hyd", "@KavachDesk please help, water has entered our house and we are stuck upstairs"],
  ["Everything given", "sana_m", "@KavachDesk 5 people stuck on the first floor near Chaderghat, water is chest deep"],
  ["In Telugu", "lakshmi_t", "@KavachDesk మలక్‌పేటలో వరద నీరు ఇంట్లోకి వచ్చింది. 4 మంది చిక్కుకున్నాం, సహాయం చేయండి"],
  ["Tagged for somebody else", "arjun_k", "@KavachDesk please look at this", "Earthquake damage at Malakpet, 3 people trapped on the second floor"],
  ["Not an emergency", "movie_fan", "@KavachDesk good morning"],
];
let thread = null; // set while somebody answers the desk

function fill(author, text, under = "") {
  thread = null;
  $("author").value = author; $("text").value = text; $("under").value = under;
  count(); $("text").focus();
}
const count = () => { $("left").textContent = 280 - $("text").value.length; };
$("text").addEventListener("input", count);
$("examples").append(...examples.map(([name, ...post]) => h("button", { type: "button", onclick: () => fill(...post) }, name)));
fill(...examples[0].slice(1));

const post = (kind, name, text) => h("div", { class: "post " + kind }, h("strong", {}, "@" + name), h("p", { dir: "auto" }, text));
const fates = { report: "A new report is on the desk", update: "Added to the same report", ignored: "No report was made" };
$("write").addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = event.target.querySelector(".send"), author = $("author").value.trim(), text = $("text").value.trim(), under = $("under").value.trim(), open = thread;
  button.disabled = true;
  try {
    const response = await fetch("/api/practice/tag", { method: "POST", headers: { "content-type": "application/json", "x-session-id": session },
      body: JSON.stringify({ author, text, ...(under ? { under } : {}), ...(open ? { thread: open.id } : {}) }) });
    const got = await response.json();
    if (!response.ok) throw Error(got.error);
    $("posts").querySelector(".empty")?.remove();
    const box = open?.box ?? h("article", { class: "thread" });
    box.querySelector(".fate")?.remove();
    if (under) box.append(post("quoted", "somebody_else", under));
    box.append(post("", author, text));
    if (got.reply) box.append(post("desk", DESK, got.reply));
    box.append(h("p", { class: "fate" }, h("span", {}, fates[got.did] + (got.reply ? "" : ", and no answer was sent")),
      got.reply && h("button", { type: "button", onclick: () => { fill(author, "@" + DESK + " "); thread = { id: got.thread, box }; } }, "Answer as @" + author)));
    $("posts").prepend(box);
    thread = null; $("text").value = $("under").value = ""; count();
  } catch (error) {
    $("posts").prepend(h("p", { class: "bad" }, error.message || "The desk did not answer. Try again."));
  } finally { button.disabled = false; }
});
