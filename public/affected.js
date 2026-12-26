// Which places a disaster reaches, beside the large map: first the way to the city, then the city itself.
import { h } from "./dom.js";

/** `go(point)` moves the map to one place, `look(inside)` to the whole city or back to the wide picture. */
export function affectedCard({ go, look }) {
  const node = h("aside", { id: "affected", hidden: true, "aria-label": "Affected areas" });
  let last = "", folded = false;
  function show(reached) {
    node.hidden = !reached;
    const now = JSON.stringify([reached, folded]);
    if (!reached || now === last) return;
    last = now;
    const used = Math.max(...reached.groups.flatMap((g) => g.rows.map((r) => r.value)));
    node.replaceChildren(
      h("button", { type: "button", class: "head", "aria-expanded": String(!folded), onclick: () => { folded = !folded; show(reached); } }, h("strong", {}, "Affected areas"), reached.test && h("span", {}, "Test")),
      h("ol", { class: "bands" }, reached.scale.filter((c) => c.from <= used * 1.6).map((c, i) => h("li", { style: { "--c": c.color }, title: c.name }, reached.format(c.from).replace(".0 ", " ").replace(i ? /\s.*$/ : / or.*$/, "")))),
      ...(folded ? [] : [
        ...reached.groups.map((g) => h("section", {},
          h("div", { class: "group" }, h("h3", {}, g.title), g.inside && reached.groups.length > 1 && h("button", { type: "button", onclick: () => look(true) }, "Show")),
          g.count && h("small", {}, g.count),
          h("ul", {}, g.rows.map((r) => h("li", {}, h("button", { type: "button", onclick: () => go(r.point, !!g.inside) }, h("i", { style: { "--c": r.color } }), h("span", {}, r.name), h("b", {}, r.text))))))),
        h("p", {}, reached.note),
      ].filter(Boolean)));
  }
  return { node, show };
}
