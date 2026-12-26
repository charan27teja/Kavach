import { readiness, saveFacts } from "./voice-report.js";

// Correct known speech transcriptions, without widening fuzzy matching for other places.
export function spokenPlace(text, city) {
  const name = typeof text === "string" ? text.trim().slice(0, 200) : "";
  return city === "hyderabad"
    ? name.replace(/\b(?:sh[ae]ikh?|shake|shayk)\s*pet?\b|(?<![\p{L}\p{M}])(?:शे[खक]पेट|शैकपेट|షేక్[\s\u200c]*పేట్?)(?![\p{L}\p{M}])/giu, "Shaikpet")
    : name;
}

const placeholder = /^(?:(?:a |the )?(?:custom|different|other|current|my|your|shared|same|unknown)(?: location| place| pin)?|gps|here|the location I shared|location not given)$/i;
const shared = /^(?:please\s+)?use (?:the location (?:that )?I(?:'ve| have)? (?:already )?shared|my shared (?:location|pin)|the shared (?:location|pin))\b[,.!\s]*(?:like\s+)?/i;
const usePin = /^(?:please\s+)?use (?:my |the )?(?:(?:current|live|phone|device) )?(?:location|GPS|map pin|pin)[.! ]*$/i;

// Use only a caller's location statement as a fallback when the tool omitted the place.
// Do not search the entire conversation for something that might be a destination.
function statedLocation(text) {
  const start = text.trim().replace(shared, "");
  if (/\b(?:not|don't|instead of|from|between|or)\b/i.test(start)) return "";
  const match = start.match(/^(?:(?:i am|i['’]m|we are|we['’]re)\s+(?:stuck |trapped )?(?:in|at|near)|(?:my |our )?(?:location|area) is|(?:flooding|flood|water rising|earthquake|landslide) (?:in|at|near))\s+([^,.!?;\n]+)/i);
  if (match) return match[1].split(/\s+(?:and|where|there|with|we|i)\b/i)[0].trim();
  // A place given by itself or before the first comma must match a known name.
  const first = start.split(/[,;.!?\n]/)[0].trim();
  return /^[\p{L}\p{M}\u200c-]+(?:\s+[\p{L}\p{M}\u200c-]+){0,2}$/u.test(first) ? first : "";
}

export function voiceLocation(facts, point, near, spot) {
  if (facts.somewhere_else === false && point) return { point, name: near || "Shared location" };
  return spot;
}

/** One call's named location and the phone pin are separate. Only a lookup may create a named pin. */
export function callLocations(facts, { where, city, lookup }) {
  let spot = null, revision = 0;
  const placed = near => voiceLocation(facts, where(), near, spot);
  async function save(args, heard = "", near = null) {
    const clean = text => {
      const value = spokenPlace(text, city());
      return placeholder.test(value) ? "" : value;
    };
    const input = heard.trim(), reuse = shared.test(input);
    let place = clean(args.place), area = clean(args.area);
    let choice = args.somewhere_else;
    // A reference to a saved location is not a new landmark. An explicit GPS request can
    // switch away from a previously named place, even if the tool repeats the old name.
    if (usePin.test(input) || (reuse && !input.replace(shared, "").trim())) {
      choice = reuse && !!facts.place;
      place = area = "";
    }
    if (!place && area) {
      if (facts.place && (!spot || area === facts.area)) place = facts.place;
      else { place = area; area = ""; }
    }
    const fallback = !place && (reuse || (!facts.place && choice !== false && facts.somewhere_else !== false))
      ? clean(statedLocation(input || (typeof args.what === "string" ? args.what : ""))) : "";
    if (place || (reuse && fallback)) choice = true;
    if (typeof choice === "boolean" && choice !== facts.somewhere_else) {
      spot = null;
      revision++;
    }
    saveFacts(facts, { ...args, somewhere_else: choice });
    if (place === facts.place && !area) area = facts.area;
    if (place && (place !== facts.place || area !== facts.area)) {
      spot = null;
      Object.assign(facts, { place, area });
    }
    if ((!spot && place) || fallback) {
      const id = ++revision;
      const found = await lookup({ place: place || fallback, ...(area ? { area } : {}) }).catch(() => null);
      if (id === revision && found?.point && (!fallback || found.name.toLowerCase() === fallback.toLowerCase())) {
        facts.somewhere_else = true;
        if (fallback) Object.assign(facts, { place: found.name, area: "" });
        spot = { ...found, approx: true };
      }
    }
    const at = placed(near);
    return { ...readiness(facts, at), hazard: facts.hazard, place: at?.name ?? "",
      custom_pending: facts.somewhere_else === true && !at, pin_available: !!where(),
      location_instruction: at ? "Location saved. Do not ask for it again." :
        facts.place ? "Keep the named place and ask only for a nearby landmark to narrow it down." : "Location is missing." };
  }
  return { placed, save };
}
