// A warning for everybody in 20 bytes, so that it fits into one Bluetooth broadcast like an SOS (src/sos-packet.ts).
// The app has the same code in android/app/src/main/java/org/kavach/sos/Warning.kt. Both are checked against data/alert-vectors.txt.
//
//  0     "K"                                  14    how far it reaches: up to 100 in steps of 100 m, above that in steps of 2 km
//  1     kind and version: 0x41 warning       15    hazard (3), level (2), a test of the desk (1), free (2)
//  2-5   ID chosen by the desk                16    strength: km/h of wind, tenths of a metre of water, mg of shaking, tenths of mm/h of a slope
//  6-7   until when, in minutes               17    phones it passed (4), number of the update (4)
//  8-10  latitude  11-13 longitude            18-19 checksum of everything except the number of phones
import { checksum } from "./sos-packet.ts";

export const dangers = ["flood", "earthquake", "cyclone", "landslide"] as const;
export type Danger = (typeof dangers)[number];
/** 0: it is over. 1: be ready. 2: danger, act now. */
export type Level = 0 | 1 | 2;
export type Warning = { id: number; until: number; center: { lat: number; lng: number }; km: number; hazard: Danger; level: Level; test: boolean; value: number | null; hops: number; update: number };
const MARK = 0x4b, KIND = 0x41, FULL = 0xffffff, MINUTE = 60_000;
/** How many parts of the unit one step of byte 16 is. */
const parts: Record<Danger, number> = { flood: 10, earthquake: 1, cyclone: 1, landslide: 10 };

export const reachByte = (km: number) => km <= 10 ? Math.max(1, Math.round(km * 10)) : Math.min(255, 100 + Math.max(1, Math.round((km - 10) / 2)));
const reachOf = (b: number) => b <= 100 ? b / 10 : 10 + (b - 100) * 2;
const round = (n: number) => Math.round(n * 1e5) / 1e5;

export function encodeWarning(w: Warning): Uint8Array {
  const b = new Uint8Array(20), v = new DataView(b.buffer);
  const lat = Math.min(FULL - 1, Math.round(((w.center.lat + 90) / 180) * FULL)), lng = Math.min(FULL - 1, Math.round(((w.center.lng + 180) / 360) * FULL));
  b[0] = MARK; b[1] = KIND;
  v.setUint32(2, w.id);
  v.setUint16(6, Math.floor(w.until / MINUTE) & 0xffff);
  v.setUint8(8, lat >> 16); v.setUint16(9, lat & 0xffff); v.setUint8(11, lng >> 16); v.setUint16(12, lng & 0xffff);
  b[14] = reachByte(w.km);
  b[15] = (dangers.indexOf(w.hazard) << 5) | (w.level << 3) | (w.test ? 4 : 0);
  b[16] = Math.max(0, Math.min(255, Math.round((w.value ?? 0) * parts[w.hazard])));
  b[17] = (Math.min(15, w.hops) << 4) | (w.update & 15);
  v.setUint16(18, checksum(b, 18, true));
  return b;
}
/** Null for anything that is not a complete warning. Only 16 bits of the minute travel, so "until" is read as the time nearest to now. */
export function decodeWarning(b: Uint8Array, now = Date.now()): Warning | null {
  if (b.length !== 20 || b[0] !== MARK || b[1] !== KIND) return null;
  const v = new DataView(b.buffer, b.byteOffset, 20), hazard = dangers[b[15] >> 5], level = (b[15] >> 3) & 3;
  if (v.getUint16(18) !== checksum(b, 18, true) || !hazard || level > 2 || !v.getUint32(2) || !b[14]) return null;
  const minute = Math.floor(now / MINUTE), ahead = ((v.getUint16(6) - minute + 0x8000) & 0xffff) - 0x8000;
  return { id: v.getUint32(2), until: (minute + ahead) * MINUTE, center: { lat: round((((b[8] << 16) | v.getUint16(9)) / FULL) * 180 - 90), lng: round((((b[11] << 16) | v.getUint16(12)) / FULL) * 360 - 180) },
    km: reachOf(b[14]), hazard, level: level as Level, test: !!(b[15] & 4), value: b[16] ? b[16] / parts[hazard] : null, hops: b[17] >> 4, update: b[17] & 15 };
}
