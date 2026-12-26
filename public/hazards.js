// One place for everything that differs between the three Peharas. Any city can wear any of them.
// Layout, words for actions and priority colours are the same for all of them.
export const peharas = {
  jal: {
    prefix: "Jal", hazard: "flood", danger: "Floods", room: "Flood control room",
    crew: "boat", fleet: "Boats", tale: ["boat", "shelter"], ride: "boat", follows: "agni",
    map: {
      name: "Flood map", icon: "map-flood", key: "Depth", layer: "Water depth",
      steps: ["Ankle", "Knee", "Waist", "Chest+"],
      stepIcons: ["map-ankle", "map-knee", "map-waist", "map-chest"],
    },
    layers: ["crews", "shelters", "hospitals", "closures"],
  },
  agni: {
    prefix: "Agni", hazard: "fire", danger: "Fires", room: "Fire control room",
    crew: "ladder", fleet: "Engines", tale: ["fire", "engine", "station"], ride: "engine",
    map: {
      name: "Fire map", icon: "map-fire", key: "Fire", layer: "Fire spread",
      steps: ["Smoke", "One room", "One floor", "Spreading"],
      stepIcons: ["map-smoke", "map-room", "map-floor", "map-spreading"],
    },
    layers: ["crews", "stations", "grounds", "hospitals", "closures"],
  },
  bhu: {
    prefix: "Bhu", hazard: "earthquake", danger: "Earthquakes", room: "Earthquake control room",
    crew: "ground", fleet: "Rescue teams", tale: ["quake", "truck", "ground"], ride: "truck", follows: "agni",
    map: {
      name: "Damage map", icon: "map-damage", key: "Damage", layer: "Damage",
      steps: ["Cracked", "Wall down", "Part down", "Collapsed"],
      stepIcons: ["map-cracked", "map-wall-down", "map-part-down", "map-collapsed"],
    },
    layers: ["crews", "grounds", "hospitals", "closures", "quakes"],
  },
};
export const shields = Object.keys(peharas);
/** The Pehara that looks after a kind of report. Landslides and industrial accidents have no desk here yet. */
export const shieldFor = (hazard) => shields.find((k) => peharas[k].hazard === hazard);

export const layers = {
  shelters: { label: "Relief points", icon: "map-shelter", kind: "shelter" },
  stations: { label: "Fire stations", icon: "map-station", kind: "station" },
  grounds: { label: "Safe open ground", icon: "map-ground", kind: "ground" },
  hospitals: { label: "Hospitals", icon: "map-hospital", kind: "hospital" },
  closures: { label: "Closed roads", icon: "map-barrier" },
  quakes: { label: "Epicentre", icon: "map-epicentre" },
};
export const priorities = {
  critical: { label: "Critical", icon: "help" }, // both arms raised: "we need help"
  urgent: { label: "High", icon: "hazard" },
  standard: { label: "Moderate", icon: "hourglass" },
};
/** How a report reached the desk. The keys are the channels of the report contract. */
export const sources = {
  voice: { label: "Phone call", by: "by phone call", icon: "call" },
  sms: { label: "SMS", by: "by SMS", icon: "sms" },
  telegram: { label: "Telegram", by: "on Telegram", icon: "plane" },
  app: { label: "App", by: "in the app", icon: "mobile" },
  field: { label: "Field radio", by: "by field radio", icon: "radio" },
  relay: { label: "Offline SOS", by: "from a phone without internet", icon: "signal" },
};
export const kit = {
  boat: { label: "Rescue boat", model: "boat", icon: "boat" },
  ladder: { label: "Fire engine with ladder", model: "engine", icon: "engine" },
  ground: { label: "Rescue truck and team", model: "truck", icon: "truck" },
};
/** Where the middle of each marker's ground sits in its picture. That point is put on the map position. */
export const feet = {
  boat: [0.48, 0.67], closure: [0.5, 0.69], engine: [0.52, 0.81], epicentre: [0.5, 0.49], truck: [0.5, 0.83],
  ambulance: [0.48, 0.81], shelter: [0.5, 0.81], station: [0.5, 0.79], ground: [0.5, 0.72],
};
/** The picture of a fixed place. An ambulance is what people look for at a hospital. */
export const placeModel = (kind) => (kind === "hospital" ? "ambulance" : kind);

/** Why a crew cannot take this report. Mirrors the server, which checks again on approval. */
export function unfit(report, outstanding, crew, busy) {
  if (busy) return "Already out";
  if (crew.paused) return "Paused";
  if (report.hazard === "fire" && crew.equipment !== "ladder") return "Needs a ladder";
  if (report.hazard === "flood" && crew.kind !== "boat") return "Needs a boat";
  if (report.hazard !== "flood" && crew.kind === "boat") return "Needs a ground crew";
  if (outstanding !== null && outstanding > crew.capacity) return "Only " + crew.capacity + " places";
  return "";
}
