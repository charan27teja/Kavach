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

const LEVELS = [
  ["chest", /\b(?:chest|neck|shoulders?|throat|(?:over|above|up to|till|until) (?:my|our|the|his|her|their) heads?|head (?:level|deep|high|height)|chh?aa?th?i|gala|gontu)\b|छाती|सीने|गर्दन|गले|कंधे|सिर (?:तक|के ऊपर)|ఛాతీ|ఛాతి|గొంతు|మెడ|భుజ|తల (?:వరకు|దాకా|పైకి)/giu],
  ["waist", /\b(?:waist|hips?|stomach|belly|kamar|nadumu)\b|कमर|पेट तक|నడుము|నడుం|పొట్ట/giu],
  ["knee", /\b(?:knees?|thighs?|ghutn\w*|moka\w*)\b|घुटन|जांघ|మోకా|తొడ/giu],
  ["ankle", /\b(?:ankles?|takhn\w*|cheelamanda)\b|टखन|చీలమండ/giu],
];
const HURT = /\b(?:pain|hurt\w*|injur\w*|broken?|fractur\w*|sprain\w*|twisted|bleeding)\b[^.,;!?]{0,20}\b(?:chest|neck|shoulders?|knees?|ankles?|hips?|stomach)\b|\b(?:chest|neck|shoulder|knee|ankle|hip|stomach)\s+(?:is |was )?(?:pain|ache|hurt|injur|brok|fractur|bleed)\w*/gi;
const COUNT = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
/** How high the water stands, from the caller's own words. The last one said counts. Nothing is guessed: without a word about water it stays empty. */
export function waterDepth(text) {
  if (!/\b(?:water|flood\w*|deep|depth|paa?ni|nee?ru|neellu)\b|पानी|बाढ़|గहर|गहरा|నీరు|నీళ్|వరద|లోతు/iu.test(text)) return "";
  const words = text.replace(HURT, " "), found = LEVELS.flatMap(([level, sign]) => [...words.matchAll(sign)].map((m) => [m.index, level]));
  for (const m of words.matchAll(/(\d{1,2}(?:\.\d)?|\b(?:one|two|three|four|five|six|seven|eight|nine|ten))\s*-?\s*(feet|foot|ft\b|फु[टी]|फीट|అడుగు|met(?:re|er)s?\b|मीटर|మీటర)(?!\s*(?:away|from|road|wide|long))/giu)) {
    const feet = (COUNT[m[1].toLowerCase()] ?? Number(m[1])) * (/^m|मी|మీ/i.test(m[2]) ? 3.3 : 1);
    if (feet > 0 && feet <= 30) found.push([m.index, feet <= 1 ? "ankle" : feet <= 2 ? "knee" : feet <= 3.5 ? "waist" : "chest"]);
  }
  return found.sort((a, b) => a[0] - b[0]).at(-1)?.[1] ?? "";
}

export function readiness(facts, at) {
  const missing = [];
  if (!facts.hazard) missing.push("hazard");
  if (!at) missing.push("place or landmark");
  if (!facts.people && !facts.unknown && facts.danger !== "standard") missing.push("people");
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

const DESKS = ["flood", "earthquake", "cyclone", "landslide"];
/** A finished conversation as a report for the resident desk. A place that was only named gets a pin that an officer confirms. */
export function spokenReport(facts, at, region, clientReportId) {
  const hazard = DESKS.includes(facts.hazard) ? facts.hazard : "other", rescue = facts.people > 0 || facts.danger !== "standard", landmark = (at?.name || facts.place || "").trim().slice(0, 160);
  return { spoken: true, ...(at?.approx ? { approx: true } : {}), grade: hazard === "flood" ? ["ankle", "knee", "waist", "chest"].indexOf(facts.depth) + 1 : 0, report: {
    clientReportId, region, hazard, channel: "voice", priority: facts.danger ?? (rescue ? "urgent" : "standard"), people: facts.people || null, details: facts.what?.trim() || hazardName(hazard),
    ...(landmark ? { landmark } : {}), ...(at?.point ? { point: { lat: at.point.lat, lng: at.point.lng } } : {}), ...(hazard === "flood" && facts.depth ? { depth: facts.depth } : {}) } };
}
