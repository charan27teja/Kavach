// Turns the control room's icons into Android drawables: node android/icons.mjs
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
const out = new URL("./app/src/main/res/drawable/", import.meta.url), root = new URL("../public/", import.meta.url);
const want = {
  "icons.svg": ["people", "water", "care", "pin", "sms", "call", "check", "close", "prev", "next", "house", "reports", "microphone", "map-flood"],
  "pehara/glyphs.svg": ["help", "signal", "follow", "crack", "mobile"],
};
const attr = (tag, name) => new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(tag)?.[1];
const circle = (x, y, r) => `M${x - r},${y}a${r},${r} 0 1,0 ${2 * r},0a${r},${r} 0 1,0 ${-2 * r},0Z`;
// The pictograms have four colours. Each becomes a colour of the app, so they change with day and night.
const inks = { "#102C49": "@color/figure", "#4AA3E8": "@color/water", "#BF0D30": "@color/red", "#FFFFFF": "@color/figure_cut" };
const ink = (c) => inks[c?.toUpperCase()] ?? "#FF000000";
const box4 = (x, y, w, h, r) => r ? `M${x + r},${y}h${w - 2 * r}a${r},${r} 0 0,1 ${r},${r}v${h - 2 * r}a${r},${r} 0 0,1 ${-r},${r}h${2 * r - w}a${r},${r} 0 0,1 ${-r},${-r}v${2 * r - h}a${r},${r} 0 0,1 ${r},${-r}Z` : `M${x},${y}h${w}v${h}h${-w}Z`;
function drawable(box, body, base = {}) {
  const [, , w, h] = box.split(" ").map(Number), stack = [base], paths = [];
  for (const [tag, close, name] of body.matchAll(/<(\/?)(\w+)[^>]*>/g)) {
    if (name === "g") { if (close) stack.pop(); else stack.push({ ...stack.at(-1), ...pick(tag) }); continue; }
    if (close || !["path", "circle", "rect"].includes(name)) continue;
    const s = { ...stack.at(-1), ...pick(tag) }, n = (k) => Number(attr(tag, k) ?? 0), d = name === "circle" ? circle(n("cx"), n("cy"), n("r")) : name === "rect" ? box4(n("x"), n("y"), n("width"), n("height"), n("rx")) : attr(tag, "d");
    paths.push(`    <path android:pathData="${d.replace(/\s+/g, " ")}"` + (s.fill !== "none" ? ` android:fillColor="${ink(s.fill)}"` + (s["fill-opacity"] ? ` android:fillAlpha="${Number(s["fill-opacity"])}"` : "") + (s["fill-rule"] === "evenodd" ? ` android:fillType="evenOdd"` : "") : "")
      + (s.stroke && s.stroke !== "none" ? ` android:strokeColor="${ink(s.stroke)}" android:strokeWidth="${s["stroke-width"] ?? 1}" android:strokeLineCap="${s["stroke-linecap"] ?? "butt"}" android:strokeLineJoin="${s["stroke-linejoin"] ?? "miter"}"` : "") + " />");
  }
  return `<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="24dp" android:height="24dp" android:viewportWidth="${w}" android:viewportHeight="${h}">\n${paths.join("\n")}\n</vector>\n`;
}
const pick = (tag) => Object.fromEntries(["fill", "fill-rule", "fill-opacity", "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin"].map((n) => [n, attr(tag, n)]).filter(([, v]) => v !== undefined));
for (const [file, ids] of Object.entries(want)) {
  const all = readFileSync(new URL(file, root), "utf8");
  for (const id of ids) {
    const m = new RegExp(`<symbol id="${id}"[^>]*viewBox="([^"]+)"[^>]*>([\\s\\S]*?)</symbol>`).exec(all);
    if (!m) throw Error("No icon " + id);
    writeFileSync(new URL("i_" + id.replace(/^map-/, "").replaceAll("-", "_") + ".xml", out), drawable(m[1], m[2]));
  }
}
writeFileSync(new URL("i_gear.xml", out), drawable("0 0 24 24", `<g fill="none" stroke="x" stroke-width="2" stroke-linecap="round"><path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.6"/><circle cx="8" cy="17" r="2.6"/></g>`));
const line = (d) => `<g fill="none" stroke="x" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></g>`;
writeFileSync(new URL("i_wind.xml", out), drawable("0 0 24 24", line("M3 9h11.500a3 3 0 1 0-2.900-3.800M3 13h16a2.800 2.800 0 1 1-2.700 3.500M3 17h8.500a2.300 2.300 0 1 1-2.200 2.900")));
writeFileSync(new URL("i_slope.xml", out), drawable("0 0 24 24", line("M2.500 20.500h19M2.500 20.500 9 8l4 5.500M13 13.500l3 3M10 3.500h.01M16 7h3v3h-3ZM17.500 14.500h3v3h-3Z")));
for (const f of readdirSync(new URL("./pictograms/", import.meta.url))) {
  const all = readFileSync(new URL("./pictograms/" + f, import.meta.url), "utf8"), head = /<svg[^>]*>/.exec(all)[0];
  writeFileSync(new URL("p_" + f.replace(".svg", "").replaceAll("-", "_") + ".xml", out), drawable(attr(head, "viewBox"), all.replace(head, ""), pick(head)));
}
// The person of the control room's water picture.
writeFileSync(new URL("figure.xml", out), drawable("0 0 32 32", `<circle cx="16" cy="4.2" r="3.3"/><path d="M12.6 8.700h6.800q3 0 3 3v6.500q0 2.400-2.200 1V13h-.6v16.500q0 2.400-3 1V20.500h-1.200v10q-3 1.400-3-1V13h-.6v6.200q-2.200 1.400-2.200-1v-6.500q0-3 3-3Z"/>`));
// The logo. Its groups only move and scale, so they become groups of the drawable. Dark letters follow day and night.
const brand = { "#075273": "@color/logo_sea", "#00A79D": "@color/logo_flag", "#0C213D": "@color/ink" };
function logo(name, file, { inks = brand, place, only } = {}) {
  const all = readFileSync(new URL("pehara/" + file, root), "utf8"), [, , w, h] = attr(/<svg[^>]*>/.exec(all)[0], "viewBox").split(" ").map(Number);
  let body = "";
  for (const [tag, close, kind] of all.matchAll(/<(\/?)(g|path)\b[^>]*>/g)) {
    if (kind === "g") { const [x, y, s] = close ? [] : /translate\(([-\d.]+) ([-\d.]+)\) scale\(([\d.]+)\)/.exec(tag).slice(1); body += close ? "</group>" : `<group android:translateX="${x}" android:translateY="${y}" android:scaleX="${s}" android:scaleY="${s}">`; continue; }
    body += `<path android:pathData="${attr(tag, "d")}" android:fillColor="${typeof inks === "string" ? inks : inks[attr(tag, "fill").toUpperCase()]}"${attr(tag, "fill-rule") ? ' android:fillType="evenOdd"' : ""}/>`;
  }
  const [vw, vh, s] = place ? [108, 108, place / w] : [w, h, 1];
  if (place) body = `<group android:translateX="${(108 - w * s) / 2}" android:translateY="${(108 - h * s) / 2}" android:scaleX="${s}" android:scaleY="${s}">${body}</group>`;
  const dp = place ? [108, 108] : [w / h * 32, 32];
  writeFileSync(new URL(name + ".xml", out), `<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="${dp[0].toFixed(1)}dp" android:height="${dp[1]}dp" android:viewportWidth="${vw}" android:viewportHeight="${vh}">\n${body}\n</vector>\n`);
}
logo("logo", "flag.svg"); logo("logo_white", "flag.svg", { inks: "#FFFFFFFF" }); logo("wordmark", "wordmark.svg");
logo("ic_front", "flag.svg", { place: 58 }); logo("ic_mono", "flag.svg", { place: 58, inks: "#FFFFFFFF" }); // the launcher shows the middle 72 of 108
