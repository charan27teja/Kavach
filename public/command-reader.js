// What our own text model understood from each report, next to the original words. It only reads: the officer decides.
import { h } from "./dom.js";
import { readerName } from "./assistant.js";
import { icon } from "./command-art.js";
import { priorities } from "./hazards.js";

const kinds = { rescue: "Call for rescue", safe: "People are safe", question: "Question", other: "Information" };
const waiting = ["pending", "running", "retry"];
const why = { "reader-failed": "did not answer.", "permission-required": "is not allowed to read this text yet.", "case-changed": "was still reading when the report changed.", "existing-report": "has not read this one." };

export function modelReader({ request, changed, say }) {
  let all = new Map(), model = null, last = "", asking = false;
  const name = () => readerName(model ?? {}, "Our model");
  async function sync() {
    if (asking) return;
    asking = true;
    try {
      const { reader, readings } = await request("command/intake"), now = JSON.stringify([reader, readings]);
      if (now === last) return;
      last = now;
      model = reader;
      all = new Map(readings.map((r) => [r.incident, r]));
      changed();
    } catch { /* The desk itself says when it is offline. */ } finally { asking = false; }
  }
  const row = (term, value, cls = "") => value === null || value === undefined || value === "" ? null : [h("dt", {}, term), h("dd", { class: cls }, String(value))];
  return {
    sync,
    clear() { all = new Map(); model = null; last = ""; },
    /** Changes whenever the card or the badge would look different. */
    key: (id) => JSON.stringify([model, id ? all.get(id) : [...all.values()].filter((r) => r.reading).length]),
    of: (id) => all.get(id)?.reading ?? null,
    badge() {
      if (!model) return null;
      const done = [...all.values()].filter((r) => r.reading?.by === "local").length, off = model.online === false || !model.allowed;
      return h("span", { class: "reader" + (off ? " off" : ""), title: "Reads the text of every report" }, h("i"), h("strong", {}, name()), off ? (model.allowed ? "offline" : "not allowed") : done + " read");
    },
    card(i) {
      const job = all.get(i.id), r = job?.reading;
      if (!job || (!model && !r)) return null;
      if (!r) {
        if (waiting.includes(job.status)) return h("div", { class: "reading wait", role: "status" }, h("i"), name() + " is reading…");
        return h("div", { class: "reading none" }, h("span", {}, name() + " " + (why[job.reason] ?? "could not read this one.") + " The original is above."),
          model?.allowed && i.status !== "rescued" && h("button", { type: "button", class: "link", onclick: async (e) => {
            e.currentTarget.disabled = true;
            try { await request("command/intake/" + i.id + "/retry", { revision: i.revision }); } catch (error) { say(error.message, true); }
            last = "";
            void sync();
          } }, icon("again", 17), "Read it now"));
      }
      return h("section", { class: "reading" },
        h("header", {}, h("strong", {}, "What " + readerName(r) + " understood"), h("small", {}, r.seconds.toFixed(1) + " s")),
        !/^english$/i.test(r.language) && h("p", {}, r.english),
        h("dl", {}, row("Kind", kinds[r.about]), row("People", r.people ?? "Not given"), row("Place", r.place ?? "Not given"), row("Level", priorities[r.priority].label, r.priority), row("Language", r.language)),
        r.doubts.length > 0 && h("ul", {}, r.doubts.map((d) => h("li", {}, icon("warning", 16), d))));
    },
  };
}
