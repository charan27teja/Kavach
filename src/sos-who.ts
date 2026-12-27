// Who calls for help, for the rescuers: a name, an age and what somebody has to know. The SOS itself has no room left, so this travels
// beside it in up to four small packets, and other phones pass them on in the same way. The app has the same code in Who.kt.
//
//  0 "K"   1 0x12   2-5 ID of the SOS   6 edition (4 bits), number of this part (2), parts minus one (2)   7-17 the text   18-19 checksum
// The text of all parts together: one byte of needs, one byte for the age (0 unknown), then the name in UTF-8.
// Bluetooth can be heard by anybody nearby. That is why a phone number is never in here: it goes to the desk over the internet only.
import { checksum } from "./sos-packet.ts";

export const needsOf = ["walk", "medicine", "pregnant", "child", "senses"] as const;
export type Need = (typeof needsOf)[number];
export type Who = { name: string | null; age: number | null; needs: Need[] };
const MARK = 0x4b, KIND = 0x12, ROOM = 11, MOST = 4;

/** A name as people write it: letters of any script, no digits, links or signs that could pretend to be something else. */
export function cleanName(text: string): string | null {
  const name = text.normalize("NFC").replace(/[^\p{L}\p{M}\p{Zs}.'’-]/gu, "").replace(/\s+/g, " ").trim();
  return /\p{L}/u.test(name) ? [...name].slice(0, 30).join("").trim() : null;
}
/** Whole letters only, as many as fit. */
function fitting(name: string, room: number) { let out = ""; for (const c of name) { if (Buffer.byteLength(out + c) > room) break; out += c; } return out.trim(); }

export function encodeWho(id: number, who: Who, edition = 0): Uint8Array[] {
  const needs = who.needs.reduce((b, n) => b | (1 << needsOf.indexOf(n)), 0), text = Buffer.concat([Buffer.from([needs, who.age ?? 0]), Buffer.from(fitting(who.name ?? "", ROOM * MOST - 2))]);
  if (!needs && text.length === 2 && !who.age) return [];
  const total = Math.ceil(text.length / ROOM);
  return Array.from({ length: total }, (_, n) => {
    const b = new Uint8Array(20), v = new DataView(b.buffer);
    b[0] = MARK; b[1] = KIND; v.setUint32(2, id); b[6] = ((edition & 15) << 4) | (n << 2) | (total - 1);
    b.set(text.subarray(n * ROOM, (n + 1) * ROOM), 7);
    v.setUint16(18, checksum(b, 18, false));
    return b;
  });
}
export type WhoPart = { id: number; edition: number; index: number; total: number; text: Uint8Array };
export function decodeWhoPart(b: Uint8Array): WhoPart | null {
  if (b.length !== 20 || b[0] !== MARK || b[1] !== KIND) return null;
  const v = new DataView(b.buffer, b.byteOffset, 20), index = (b[6] >> 2) & 3, total = (b[6] & 3) + 1;
  if (v.getUint16(18) !== checksum(b, 18, false) || !v.getUint32(2) || index >= total) return null;
  return { id: v.getUint32(2), edition: b[6] >> 4, index, total, text: b.slice(7, 18) };
}
/** Null when nothing useful is in it. */
export function readWho(parts: Uint8Array[]): Who | null {
  const all = Buffer.concat(parts), end = all.indexOf(0, 2), name = cleanName(new TextDecoder().decode(all.subarray(2, end < 0 ? all.length : end))), age = all[1] >= 1 && all[1] <= 120 ? all[1] : null, needs = needsOf.filter((_, n) => all[0] & (1 << n));
  return name || age || needs.length ? { name, age, needs } : null;
}
/** The end of the app's text message: "name Ravi Kumar (34)". */
export function whoOfSms(text: string): Who | null {
  const m = /, name ([^,\n(]{1,60}?)(?: \((\d{1,3})\))?\s*$/.exec(text), name = m && cleanName(m[1]), age = Number(m?.[2] ?? 0);
  return name ? { name, age: age >= 1 && age <= 120 ? age : null, needs: [] } : null;
}
