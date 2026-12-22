// Keep this order aligned with shared/contracts.ts. Tested for all three languages.
export const names = {
  flood: ["Flood", "बाढ़", "వరద"],
  fire: ["Fire", "आग", "అగ్ని ప్రమాదం"],
  earthquake: ["Earthquake", "भूकंप", "భూకంపం"],
  tsunami: ["Tsunami", "सुनामी", "సునామీ"],
  cyclone: ["Cyclone", "चक्रवात", "తుపాను"],
  landslide: ["Landslide", "भूस्खलन", "కొండచరియలు"],
  heatwave: ["Heatwave", "लू", "వడగాలి"],
  industrial_accident: ["Industrial accident", "औद्योगिक दुर्घटना", "పారిశ్రామిక ప్రమాదం"],
  other: ["Other", "अन्य", "ఇతర"],
};
export const hazardName = (id = "flood", lang = "en") =>
  names[Object.hasOwn(names, id) ? id : "other"][{ en: 0, hi: 1, te: 2 }[lang] ?? 0];

export function saveFacts(facts, args) {
  const { hazard, people, people_unknown, depth, danger, what } = args;
  if (typeof args.somewhere_else === "boolean" && args.somewhere_else !== facts.somewhere_else) {
    facts.somewhere_else = args.somewhere_else;
    delete facts.place;
    delete facts.area;
  }
  if (typeof hazard === "string" && Object.hasOwn(names, hazard)) facts.hazard = hazard;
  if (people_unknown === true) {
    delete facts.people;
    facts.unknown = true;
  } else if (Number.isInteger(people) && people > 0 && people < 1000) {
    facts.people = people;
    delete facts.unknown;
  }
  if (facts.hazard !== "flood") delete facts.depth;
  else if (["ankle", "knee", "waist", "chest"].includes(depth)) facts.depth = depth;
  if (["critical", "urgent", "standard"].includes(danger)) facts.danger = danger;
  if (typeof what === "string" && what.trim()) facts.what = what.trim().slice(0, 400);
}

export function readiness(facts, at) {
  const missing = [];
  if (!facts.hazard) missing.push("hazard");
  if (facts.somewhere_else === undefined) missing.push("current or different location");
  else if (!at) missing.push("place or landmark");
  if (!facts.people && !facts.unknown && !["standard", "critical"].includes(facts.danger)) missing.push("people");
  if (facts.hazard === "other" && !facts.what) missing.push("what happened");
  return { missing, ready: !missing.length };
}

export function voiceReport(facts, at, city) {
  const hazard = facts.hazard || "other";
  const rescue = facts.people > 0 || facts.danger !== "standard";
  const { lat, lng, accuracy } = at?.point ?? {};
  return {
    hazard, via: "voice", phone: "",
    ...(at ? { point: { lat, lng, ...(accuracy ? { accuracy } : {}) } } : { city }),
    place: (at?.name || facts.place || "Location not given").slice(0, 80),
    ...(at?.approx ? { approx: true } : {}),
    details: facts.what || hazardName(hazard),
    priority: facts.danger ?? (rescue ? "urgent" : "standard"),
    ...(hazard === "flood" ? { depth: facts.depth ?? "unknown" } : {}),
    // The original desk uses one reserved slot plus atLeast for unknown counts.
    people: facts.people || (rescue ? 1 : 0),
    ...(rescue && !facts.people ? { atLeast: true } : {}),
  };
}
