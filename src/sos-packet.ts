// An SOS in 20 bytes, so that it fits into one Bluetooth broadcast that every phone can send and hear without a connection.
// The app has the same code in android/app/src/main/java/in/kavach/sos/Packet.kt. Both are checked against data/sos-vectors.txt.
//
//  0     "K"                                 8-10  latitude   (all ones in both: no location)
//  1     kind and version: 0x11 SOS          11-13 longitude
//  2-5   ID chosen by the phone              14    people (7 bits, 0 unknown), somebody cannot move alone (1)
//  6-7   when it was written, in minutes     15    hazard (3), depth of the water (3), update (upper 2)
//  16    where they are (3), safe now (1), number of the update (lower 4)
//  17    phones it passed (4), accuracy of the location as a power of two in metres (4)
//  18-19 checksum of everything except the number of phones
//
// An answer from the desk has 20 bytes too: "K", 0x21, four times 2 bits of status, four IDs, checksum.
export const hazardsOf = ["flood", "earthquake", "cyclone", "landslide", "fire", "other"] as const;
export const prioritiesOf = ["standard", "urgent", "critical"] as const;
export const depthsOf = ["unknown", "ankle", "knee", "waist", "chest"] as const;
export const wheresOf = ["unknown", "roof", "upstairs", "ground", "street", "vehicle", "tree"] as const;
/** What the desk says about an SOS: it has it, a crew is on the way, everybody is safe. */
export const answersOf = ["none", "received", "sent", "safe"] as const;
export type Answer = (typeof answersOf)[number];
export type Sos = {
  id: number; writtenAt: number; point: { lat: number; lng: number } | null; accuracy: number | null; people: number | null; vulnerable: boolean;
  hazard: (typeof hazardsOf)[number]; priority: (typeof prioritiesOf)[number]; depth: (typeof depthsOf)[number]; where: (typeof wheresOf)[number];
  safe: boolean; update: number; hops: number;
};
/** The number of the last update. It says that everybody is safe and nothing comes after it. */
export const LAST = 63;
/** How urgent it is follows from the facts, so it needs no room of its own. Not knowing counts as danger. */
export const urgency = (s: Pick<Sos, "depth" | "vulnerable">): Sos["priority"] => s.vulnerable || s.depth === "chest" || s.depth === "unknown" ? "critical" : s.depth === "ankle" ? "standard" : "urgent";
const MARK = 0x4b, SOS = 0x11, ANSWER = 0x21, FULL = 0xffffff, MINUTE = 60_000;

/** CRC-16/CCITT-FALSE. The number of phones changes on the way, so it does not count. */
export function checksum(b: Uint8Array, end: number, skipHops: boolean) {
  let crc = 0xffff;
  for (let i = 0; i < end; i++) {
    crc ^= (skipHops && i === 17 ? b[i] & 0x0f : b[i]) << 8;
    for (let k = 0; k < 8; k++) crc = (crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1) & 0xffff;
  }
  return crc;
}
const nibble = (metres: number | null) => metres === null ? 0 : Math.min(15, Math.max(1, Math.ceil(Math.log2(Math.max(2, metres)))));

export function encodeSos(s: Omit<Sos, "priority">): Uint8Array {
  const b = new Uint8Array(20), v = new DataView(b.buffer);
  b[0] = MARK; b[1] = SOS;
  v.setUint32(2, s.id);
  v.setUint16(6, Math.floor(s.writtenAt / MINUTE) & 0xffff);
  const lat = s.point ? Math.min(FULL - 1, Math.round(((s.point.lat + 90) / 180) * FULL)) : FULL, lng = s.point ? Math.min(FULL - 1, Math.round(((s.point.lng + 180) / 360) * FULL)) : FULL;
  v.setUint8(8, lat >> 16); v.setUint16(9, lat & 0xffff); v.setUint8(11, lng >> 16); v.setUint16(12, lng & 0xffff);
  b[14] = (Math.min(127, s.people ?? 0) << 1) | (s.vulnerable ? 1 : 0);
  b[15] = (hazardsOf.indexOf(s.hazard) << 5) | (depthsOf.indexOf(s.depth) << 2) | ((s.update >> 4) & 3);
  b[16] = (wheresOf.indexOf(s.where) << 5) | (s.safe ? 16 : 0) | (s.update & 15);
  b[17] = (Math.min(15, s.hops) << 4) | (s.point ? nibble(s.accuracy) : 0);
  v.setUint16(18, checksum(b, 18, true));
  return b;
}
/** Null for anything that is not a complete Pehara SOS. Other apps may use the same test number. */
export function decodeSos(b: Uint8Array, now = Date.now()): Sos | null {
  if (b.length !== 20 || b[0] !== MARK || b[1] !== SOS) return null;
  const v = new DataView(b.buffer, b.byteOffset, 20);
  if (v.getUint16(18) !== checksum(b, 18, true)) return null;
  const hazard = hazardsOf[b[15] >> 5], depth = depthsOf[(b[15] >> 2) & 7], where = wheresOf[b[16] >> 5], vulnerable = !!(b[14] & 1);
  if (!hazard || !depth || !where || !v.getUint32(2)) return null;
  const lat = (b[8] << 16) | v.getUint16(9), lng = (b[11] << 16) | v.getUint16(12);
  // Only the last 16 bits of the minute travel, which is 45 days. A clock that runs up to an hour ahead is still "now".
  const minute = Math.floor(now / MINUTE), back = (minute + 60 - v.getUint16(6)) & 0xffff;
  return {
    id: v.getUint32(2), writtenAt: Math.min(now, (minute + 60 - back) * MINUTE), point: lat === FULL && lng === FULL ? null : { lat: round((lat / FULL) * 180 - 90), lng: round((lng / FULL) * 360 - 180) },
    accuracy: b[17] & 15 ? 2 ** (b[17] & 15) : null, people: b[14] >> 1 || null, vulnerable, hazard, priority: urgency({ depth, vulnerable }), depth, where,
    safe: !!(b[16] & 16), update: ((b[15] & 3) << 4) | (b[16] & 15), hops: b[17] >> 4,
  };
}
const round = (n: number) => Math.round(n * 1e5) / 1e5; // about one metre, which is all that travels

export function encodeAnswers(list: { id: number; answer: Answer }[]): Uint8Array {
  if (list.length > 4) throw Error("An answer holds four reports.");
  const b = new Uint8Array(20), v = new DataView(b.buffer);
  b[0] = MARK; b[1] = ANSWER;
  list.forEach(({ id, answer }, i) => { b[2] |= answersOf.indexOf(answer) << (6 - 2 * i); v.setUint32(3 + 4 * i, id); });
  b[19] = checksum(b, 19, false) & 0xff;
  return b;
}
export function decodeAnswers(b: Uint8Array): { id: number; answer: Answer }[] | null {
  if (b.length !== 20 || b[0] !== MARK || b[1] !== ANSWER || b[19] !== (checksum(b, 19, false) & 0xff)) return null;
  const v = new DataView(b.buffer, b.byteOffset, 20);
  return [0, 1, 2, 3].map((i) => ({ id: v.getUint32(3 + 4 * i), answer: answersOf[(b[2] >> (6 - 2 * i)) & 3] })).filter((x) => x.id);
}
// A voice message is far too long for a broadcast. The phone only says that it has one: "K", 0x32, ID of the SOS, which recording,
// how many pieces. Then the desk connects for a few seconds (src/sos-radio.cs) and gets the pieces one after the other:
//  0 "K"   1 0x31   2-5 ID of the SOS   6 which recording   7 how many pieces   8 number of this piece   9- the sound   last two: checksum
// The desk's "I have it" has 20 bytes: "K", 0x22, three times ID and recording, checksum in the last two.
const VOICE = 0x31, HEARD = 0x22;
export type Piece = { id: number; take: number; total: number; index: number; sound: Uint8Array };
export function encodePiece(p: Piece): Uint8Array {
  const b = new Uint8Array(11 + p.sound.length), v = new DataView(b.buffer);
  b[0] = MARK; b[1] = VOICE; v.setUint32(2, p.id); b[6] = p.take; b[7] = p.total; b[8] = p.index; b.set(p.sound, 9);
  v.setUint16(b.length - 2, checksum(b, b.length - 2, false));
  return b;
}
export function decodePiece(b: Uint8Array): Piece | null {
  if (b.length < 12 || b.length > 250 || b[0] !== MARK || b[1] !== VOICE) return null;
  const v = new DataView(b.buffer, b.byteOffset, b.length);
  if (v.getUint16(b.length - 2) !== checksum(b, b.length - 2, false) || !v.getUint32(2) || !b[7] || b[8] >= b[7]) return null;
  return { id: v.getUint32(2), take: b[6], total: b[7], index: b[8], sound: b.slice(9, -2) };
}
/** "Please call me": "K", 0x33, a number for this wish, checksum in the last two of 20 bytes. */
export function decodeWish(b: Uint8Array): number | null {
  if (b.length !== 20 || b[0] !== MARK || b[1] !== 0x33) return null;
  const v = new DataView(b.buffer, b.byteOffset, 20);
  return v.getUint16(18) === checksum(b, 18, false) ? v.getUint32(2) || null : null;
}
export function encodeHeard(list: { id: number; take: number }[]): Uint8Array {
  const b = new Uint8Array(20), v = new DataView(b.buffer);
  b[0] = MARK; b[1] = HEARD;
  list.slice(0, 3).forEach(({ id, take }, i) => { v.setUint32(2 + 5 * i, id); b[6 + 5 * i] = take; });
  v.setUint16(18, checksum(b, 18, false));
  return b;
}
export const toHex = (b: Uint8Array) => Buffer.from(b).toString("hex");
export const fromHex = (hex: string) => /^(?:[0-9a-f]{2}){1,250}$/i.test(hex) ? new Uint8Array(Buffer.from(hex, "hex")) : new Uint8Array();
/** The desk's answer by text message. The app reads the code, a person reads the rest. */
export const answerSms = (id: number, a: Answer, word = "PEHARA") => word + " OK " + id.toString(16).padStart(8, "0").toUpperCase() + " " + answersOf.indexOf(a) + ". " +
  (a === "sent" ? "A crew is on the way." : a === "safe" ? "The desk has noted that you are safe." : "The desk has your SOS.");
/** Four signs that the caller sees on the phone and the officer on the desk. */
export const codeOf = (id: number) => id.toString(16).padStart(8, "0").slice(-4).toUpperCase();

/** The text message for a phone with signal but no internet. A person can read it, and the desk reads the code in it. */
export function smsOf(s: Omit<Sos, "priority">) {
  const facts = [s.people && s.people + (s.people === 1 ? " person" : " people"), s.where !== "unknown" && s.where, s.depth !== "unknown" && "water " + s.depth, s.point && s.point.lat + "," + s.point.lng].filter(Boolean).join(", ");
  return "PEHARA SOS " + Buffer.from(encodeSos(s)).toString("base64url") + " " + facts;
}
/** Phones with the first version of the app write the old name, and understand only an answer with it. */
export const sosInSms = /\b(?:PEHARA|KAVACH) SOS ([\w-]{27})(?![\w-])/; // the second is the old name
export const wordOf = (text: string) => /\bKAVACH SOS /.test(text) ? "KAVACH" : "PEHARA"; // old name
export function sosOfSms(text: string, now = Date.now()) {
  const code = sosInSms.exec(text)?.[1];
  return code ? decodeSos(new Uint8Array(Buffer.from(code, "base64url")), now) : null;
}
