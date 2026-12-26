// Made-up emergencies on real streets, for any city and any Pehara. The same city and Pehara always give the same
// scene, so the server that puts it on the desk and the page that shows it agree without sending it twice.
// Real: the names and places (OpenStreetMap). Made up: every person, message, crew and number.
import { peharas } from "./hazards.js";

function dice(text) {
  let a = 2166136261;
  for (const c of text) a = Math.imul(a ^ c.charCodeAt(0), 16777619);
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function uuid(text) {
  const roll = dice("id:" + text), hex = Array.from({ length: 32 }, () => Math.floor(roll() * 16).toString(16));
  hex[12] = "4"; hex[16] = "89ab"[parseInt(hex[16], 16) % 4];
  return hex.join("").replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
}
const far = (a, b) => Math.hypot((a.lat - b.lat) * 110574, (a.lng - b.lng) * 111320 * Math.cos((a.lat * Math.PI) / 180));
const hindi = new Set(["Delhi", "Uttar Pradesh", "Madhya Pradesh", "Bihar", "Rajasthan", "Haryana", "Jharkhand", "Chhattisgarh", "Uttarakhand", "Chandigarh"]);

// grade, priority, people from and to, channel, facts, message, the same in Hindi. {n} is the number of people.
const tales = {
  jal: {
    worst: [
      [4, "critical", 6, 9, "voice", [["Where they are", "First floor"], ["Boat can reach", "Yes"]], "The ground floor is under water. {n} of us are upstairs and it is still rising.", "नीचे का पूरा घर पानी में है। हम {n} लोग ऊपर हैं और पानी बढ़ रहा है।"],
      [4, "critical", 5, 8, "app", [["Where they are", "Roof"], ["Boat can reach", "Yes"]], "We climbed to the roof, {n} people. My grandmother cannot stand for long.", "हम {n} लोग छत पर हैं। दादी ज़्यादा देर खड़ी नहीं रह सकतीं।"],
    ],
    twin: ["I can see {n} people upstairs in that house. The water is up to the windows.", "The family next door is stuck upstairs, {n} people. They are waving a cloth."],
    more: [
      [3, "urgent", 3, 7, "sms", [["Where they are", "Roof"], ["Boat can reach", "Yes"]], "Water is up to my waist in the lane. {n} people on the roof.", "गली में कमर तक पानी है। छत पर {n} लोग हैं।"],
      [3, "urgent", 6, 10, "voice", [["Where they are", "First floor"], ["Boat can reach", "Narrow lane"]], "We are {n} in the house, one baby. The lane is very narrow.", "घर में {n} लोग हैं, एक छोटा बच्चा है। गली बहुत तंग है।"],
      [2, "standard", 9, 12, "field", [["Where they are", "Bus shelter"]], "{n} people waiting on a raised platform. Water is at the knee around it.", "{n} लोग ऊँचे चबूतरे पर रुके हैं। चारों तरफ़ घुटने तक पानी है।"],
      [2, "urgent", 2, 5, "telegram", [["Where they are", "Ground floor"], ["Boat can reach", "Yes"]], "Water came into the shop. {n} of us, the shutter will not open.", "दुकान में पानी आ गया। हम {n} लोग हैं, शटर नहीं खुल रहा।"],
      [1, "standard", 3, 8, "app", [["Where they are", "Street"]], "The drain is overflowing. {n} old people here need help to leave.", "नाला उफ़न रहा है। यहाँ {n} बुज़ुर्गों को निकलने में मदद चाहिए।"],
    ],
    lost: [[0, "urgent", 4, 8, "sms", [], "Please send a boat. We are {n}. The phone is about to die.", "नाव भेजिए। हम {n} लोग हैं। फ़ोन बंद होने वाला है।"]],
    shut: "Water over the road", crew: "Boat",
  },
  agni: {
    worst: [
      [4, "critical", 6, 9, "voice", [["Floor", "3rd"], ["Way out", "Stairs on fire"]], "The staircase is burning. {n} of us are on the third floor, we cannot come down.", "सीढ़ी पर आग है। हम {n} लोग तीसरी मंज़िल पर फँसे हैं।"],
      [4, "critical", 5, 8, "app", [["Floor", "4th"], ["Way out", "Stairs full of smoke"]], "Fire below us and smoke everywhere. {n} people at the front windows, fourth floor.", "नीचे आग है और हर तरफ़ धुआँ। चौथी मंज़िल की खिड़की पर {n} लोग हैं।"],
    ],
    twin: ["There is a big fire. I can count {n} people at the upper windows.", "The building across the road is burning. {n} people are calling from upstairs."],
    more: [
      [3, "urgent", 3, 6, "sms", [["Floor", "2nd"], ["Way out", "Back stairs"]], "The whole floor is burning. {n} people went to the back stairs.", "पूरी मंज़िल जल रही है। {n} लोग पीछे की सीढ़ी पर हैं।"],
      [2, "urgent", 2, 4, "voice", [["Floor", "Basement"], ["Way out", "Smoke on stairs"]], "The store room caught fire. {n} of us are in the basement.", "गोदाम में आग लगी है। हम {n} लोग बेसमेंट में हैं।"],
      [2, "urgent", 4, 7, "telegram", [["Floor", "1st"], ["Way out", "Front door"]], "The kitchen is on fire. {n} people are still inside.", "रसोई में आग लगी है। {n} लोग अभी अंदर हैं।"],
      [1, "standard", null, null, "app", [["Floor", "Street"]], "Smoke is coming out of the electric box in the lane.", "गली के बिजली के डिब्बे से धुआँ निकल रहा है।"],
      [1, "standard", 6, 9, "field", [["Floor", "Ground"], ["Way out", "Clear"]], "Smoke in the hall. {n} people are outside, one door is locked.", "हॉल में धुआँ है। {n} लोग बाहर हैं, एक दरवाज़ा बंद है।"],
    ],
    lost: [[0, "urgent", 3, 6, "sms", [], "Fire in our building, we are {n}. Come fast.", "हमारी बिल्डिंग में आग है, हम {n} लोग हैं। जल्दी आइए।"]],
    shut: "Too narrow for an engine", crew: "Engine",
  },
  bhu: {
    worst: [
      [4, "critical", 5, 7, "voice", [["Missing", "Up to {n}"], ["Road", "Rubble, on foot"]], "Our building came down. {n} people were inside. I can hear knocking.", "हमारी बिल्डिंग गिर गई। अंदर {n} लोग थे। खटखटाने की आवाज़ आ रही है।"],
      [4, "critical", 4, 6, "app", [["Missing", "{n}"], ["Road", "Open"]], "The parking floor is crushed. {n} people from the first floor are missing.", "नीचे की मंज़िल दब गई है। पहली मंज़िल के {n} लोग नहीं मिल रहे।"],
    ],
    twin: ["That building has collapsed. Neighbours say {n} people are under it.", "I am outside the fallen building. {n} people have not come out."],
    more: [
      [3, "urgent", 2, 5, "sms", [["Missing", "{n}"], ["Road", "Open"]], "One side of the house fell. {n} people are behind the wall.", "घर का एक हिस्सा गिर गया। दीवार के पीछे {n} लोग हैं।"],
      [3, "urgent", 3, 6, "voice", [["Missing", "None"], ["Road", "Rubble, on foot"]], "The stairs have broken. {n} of us are stuck on the second floor.", "सीढ़ी टूट गई है। हम {n} लोग दूसरी मंज़िल पर फँसे हैं।"],
      [2, "urgent", 4, 8, "telegram", [["Missing", "None"], ["Road", "Open"]], "A wall fell on the door. {n} people inside, nobody is badly hurt.", "दरवाज़े पर दीवार गिर गई। अंदर {n} लोग हैं।"],
      [1, "standard", 6, 10, "app", [["Missing", "None"], ["Road", "Open"]], "There are big cracks in every room. {n} of us are afraid to stay.", "हर कमरे में दरारें हैं। हम {n} लोग अंदर नहीं रह सकते।"],
      [2, "standard", null, null, "field", [["Road", "Blocked"]], "A boundary wall is lying across the road. We are checking the parked cars.", "सड़क पर दीवार गिरी है। हम खड़ी गाड़ियाँ देख रहे हैं।"],
    ],
    lost: [[0, "critical", 2, 5, "sms", [], "We are trapped, {n} people. It is dark. Please find us.", "हम {n} लोग दबे हुए हैं। अँधेरा है। हमें ढूँढिए।"]],
    shut: "Rubble on the road", crew: "Rescue",
  },
};

const memo = new Map();
/** Reports, crews, places and closed roads for one city under one Pehara. `file` is /pehara/places.json, `written` the scenes made by hand. */
export function scene(city, key, file, written) {
  const id = city.id + ":" + key;
  if ((key === "cyclone" || key === "landslide") && !memo.has(id)) {
    // Reuse the city's ground team roster and neighbourhood coordinates, never its quake reports.
    const base = scene(city, "bhu", file, written);
    const descriptions = key === "cyclone"
      ? ["Strong winds have damaged the roof. People are stranded.", "Trees across the road. Access is blocked.", "Windows broken by wind. Need assistance."]
      : ["Debris has trapped residents near the slope.", "Mud has blocked the access road.", "New cracks reported along the slope."];
    const reports = file[city.id].hoods.slice(0, 5).map(([landmark, lat, lng], n) => ({
      grade: [4, 3, 2, 2, 1][n], facts: [], later: n > 2,
      report: { clientReportId: uuid(id + n), region: city.id, hazard: key, channel: "app",
        priority: n === 0 ? "critical" : n === 1 ? "urgent" : "standard", people: n + 2,
        details: descriptions[n % 3], landmark, point: { lat, lng } },
    }));
    memo.set(id, { crews: base.crews, places: base.places, reports, quakes: [], closures: [] });
  }
  if (!memo.has(id)) memo.set(id, make(city, key, file[city.id], written[city.id]?.pehara === key ? written[city.id] : null));
  return memo.get(id);
}
function make(city, key, real, hand) {
  const id = city.id + ":" + key, roll = dice(id), tale = tales[key], pick = (list) => list[Math.floor(roll() * list.length)], between = (a, b) => a + Math.floor(roll() * (b - a + 1));
  const shuffle = (list) => list.map((x) => [roll(), x]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  const point = ([, lat, lng]) => ({ lat, lng }), near = (list) => [...list].sort((a, b) => far(point(a), city.center) - far(point(b), city.center));
  const hospitals = near(real.hosp).slice(0, 3).map((p, n) => ({ id: id + ":h" + n, kind: "hospital", name: p[0], point: point(p) }));
  if (hand) return { ...hand, places: [...hand.places, ...hospitals] };

  // Spots at least a kilometre apart where the city allows it. Floods start with the streets beside water.
  const pool = shuffle(real.hoods);
  if (key === "jal") pool.sort((a, b) => !!b[4] - !!a[4]);
  const spots = [];
  for (const gap of [1400, 900, 500, 200]) for (const s of pool) if (spots.length < 14 && !spots.includes(s) && spots.every((o) => far(point(o), point(s)) > gap)) spots.push(s);
  const name = ([hood, , , street]) => street && street.length + hood.length < 36 && !street.includes(hood) ? street + ", " + hood : hood;
  const say = (text, n) => text.replaceAll("{n}", String(n)), reports = [];
  function report([grade, priority, low, high, channel, facts, english, local], spot, more = {}) {
    const n = more.people ?? (low === null ? null : between(low, high)), own = !more.text && hindi.has(city.state) && roll() < 0.5;
    const { text, people, away = 0, ...rest } = more;
    reports.push({ grade, facts: facts.map(([k, v]) => [k, say(v, n)]), ...rest, report: {
      clientReportId: uuid(id + reports.length), region: city.id, hazard: peharas[key].hazard, channel: more.channel ?? channel, details: say(text ?? (own ? local : english), n), people: n, priority,
      ...(spot ? { landmark: name(spot), point: { lat: +(spot[1] + away).toFixed(6), lng: +(spot[2] + away).toFixed(6) } } : {}) } });
    delete reports.at(-1).channel;
    return n;
  }
  const worst = pick(tale.worst), others = shuffle(tale.more), at = (n) => spots[n % spots.length];
  const same = report(worst, at(0));
  report([worst[0], "critical", 0, 0, "telegram", worst[5].slice(0, 1), "", ""], at(0), { people: same, text: pick(tale.twin), away: 0.00012 });
  others.slice(0, 3).forEach((x, n) => report(x, at(n + 1), n === 0 ? { blocked: true } : {}));
  report(tale.lost[0], null);
  others.slice(3).forEach((x, n) => report(x, at(n + 4), { later: true }));
  report(tale.worst.find((x) => x !== worst), at(6), { later: true });

  const parks = near(real.park).slice(0, 14), halls = near(real.hall).slice(0, 14), room = () => { const capacity = between(4, 18) * 20; return { capacity, taken: Math.round(capacity * (0.15 + roll() * 0.72)) }; };
  const base = { jal: spots.slice(7), agni: [...near(real.fire).slice(0, 5), ...spots.slice(7)], bhu: [...shuffle(parks).slice(0, 4), ...spots.slice(7)] }[key];
  const numbers = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]).slice(0, 4).sort(), size = shuffle([6, 8, 10, 12]);
  const starts = base.length ? base : spots;
  const crews = numbers.map((n, i) => ({ name: city.name + " " + tale.crew + " " + n, kind: key === "jal" ? "boat" : "team", equipment: peharas[key].crew, capacity: size[i], point: point(starts[i % starts.length]) }));
  const nearest = (p) => near(real.hoods).sort((a, b) => far(point(a), point(p)) - far(point(b), point(p)))[0]?.[0];
  const places = [
    ...(key === "jal" ? shuffle(halls).slice(0, 4).map((p, n) => ({ id: id + ":s" + n, kind: "shelter", name: p[0], point: point(p), ...room() })) : []),
    ...(key === "agni" ? near(real.fire).slice(0, 5).map((p, n) => ({ id: id + ":f" + n, kind: "station", name: p[0] || "Fire station near " + nearest(p), point: point(p) })) : []),
    ...(key !== "jal" ? shuffle(parks).slice(0, key === "bhu" ? 4 : 3).map((p, n) => ({ id: id + ":g" + n, kind: "ground", name: p[0], point: point(p), ...room() })) : []),
    ...hospitals,
  ];
  const closures = [at(1), at(3)].map((s, n) => ({ id: id + ":c" + n, name: s[3] || s[0], why: tale.shut, point: { lat: s[1] + 0.0011, lng: s[2] + 0.0009 } }));
  const turn = roll() * Math.PI * 2, off = 0.035 + roll() * 0.03;
  const quakes = key === "bhu" ? [{ id: id + ":q", name: "Practice earthquake", magnitude: +(5.7 + roll() * 0.9).toFixed(1), depthKm: between(9, 24), point: { lat: city.center.lat + Math.sin(turn) * off, lng: city.center.lng + Math.cos(turn) * off } }] : [];
  return { reports, crews, places, closures, quakes };
}
