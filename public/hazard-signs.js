import { s } from "./dom.js";

/** One name, colour and sign for each hazard, the same on the cards, the map and the reports. */
export const signs = {
  jal: { name: "Flood", hue: "#0872cd", path: "M2 8q2.5-3 5 0t5 0t5 0t5 0M2 13q2.5-3 5 0t5 0t5 0t5 0M2 18q2.5-3 5 0t5 0t5 0t5 0" },
  bhu: { name: "Earthquake", hue: "#70569b", path: "M2 11 12 3l10 8M5 10v10h4m10-10v10h-5M13 9l-3 5h4l-3 7" },
  cyclone: { name: "Cyclone", hue: "#078579", path: "M20 4C7 2 3 12 8 16c5 4 12-1 9-6S6 7 6 13s6 9 14 6M12 12h.1" },
  landslide: { name: "Landslide", hue: "#b86920", path: "M2 20 10 4l5 10 3-5 5 11ZM7 10l3 2 2-3" },
  agni: { name: "Fire", hue: "#b9460b", path: "M12 2c1 4 7 7 7 13a7 7 0 0 1-14 0c0-3 2-5 3-7 1 1 2 2 2 4 2-2 3-6 2-10Z" },
  other: { name: "Other", hue: "#5a6b7a", path: "M12 3a9 9 0 1 0 .1 0M12 8v5M12 16.500h.1" },
  all: { name: "All disasters", hue: "#24465f", path: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z" },
};
export const hazardSign = (key, size = 20) => s("svg", { class: "hazard-sign", width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor",
  "stroke-width": 2, "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" }, s("path", { d: signs[key].path }));
