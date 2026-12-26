// The desks of the control room and the resident page.
import { kavachs as original } from "./hazards.js";

const ground = (hazard, name, steps) => ({ ...original.bhu, hazard, prefix: name, danger: name,
  layers: ["crews", "grounds", "closures"],
  map: { ...original.bhu.map, name: name + " map", key: "Impact", layer: "Reported impact", steps } });
export const desks = { jal: original.jal, bhu: original.bhu,
  cyclone: ground("cyclone", "Cyclone", ["Debris", "Trees down", "Road blocked", "Roof damage"]),
  landslide: ground("landslide", "Landslide", ["Cracks", "Movement", "Road blocked", "Trapped"]) };
/** The four selectable hazards shared by resident reporting and the control room. */
export const carded = ["jal", "bhu", "cyclone", "landslide"];
export const residentKey = (...choices) => choices.find(k => carded.includes(k)) ?? "jal";
export const commandKey = key => carded.includes(key) ? key : "all";
export const keyFor = (hazard) => Object.keys(desks).find((k) => desks[k].hazard === hazard) ?? "other";
/** The shield, colours and moving map layer. Floods and earthquakes have their own. */
export const artOf = (key) => key === "all" ? "kavach" : original[key] ? key : "bhu";
