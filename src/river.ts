// The measured height of the Musi. The river model only gives a flow. Two public services measure what matters:
//   the gauge of the Central Water Commission at Valigonda, the first one below Hyderabad, in metres above its zero
//   the daily report of the Hyderabad water board (HMWSSB) on Osman Sagar and Himayat Sagar, the two lakes above the city
// Neither needs a key. Only the station and a date are ever sent.
import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { z } from "zod";

const minute = 60_000, hour = 60 * minute, day = 24 * hour, IST = 5.5 * hour;
export const STATION = { code: "040-LKDHYD", name: "Valigonda", lat: 17.3656, lng: 79.0322, km: 58 } as const; // kilometres from the middle of Hyderabad
const CWC = "https://ffs.india-water.gov.in/iam/api/new-entry-data/specification/sorted?", BOARD = "https://bms.hyderabadwater.gov.in/wlrreport/showreport1.aspx";
const EVERY = { gauge: hour, lakes: 6 * hour }, AGAIN = 15 * minute, SPAN = 7 * day, LOOK_BACK = 7;

const local = (t: number) => new Date(t + IST).toISOString().slice(0, 19) + ".000"; // the service writes Indian time without a zone
const one = (fieldName: string, operator: string, value: string) => ({ expression: { valueIsRelationField: false, fieldName, operator, value } });
export function gaugeUrl(now: number) {
  const where = { where: { where: { where: one("id.stationCode", "eq", STATION.code), and: one("id.datatypeCode", "eq", "HZS") }, and: one("dataValue", "null", "false") }, and: one("id.dataTime", "btn", local(now - SPAN) + "," + local(now)) };
  return CWC + new URLSearchParams({ "sort-criteria": JSON.stringify({ sortOrderDtos: [{ sortDirection: "ASC", field: "id.dataTime" }] }), specification: JSON.stringify(where) });
}
const rows = z.array(z.object({ id: z.object({ stationCode: z.literal(STATION.code), datatypeCode: z.literal("HZS"), dataTime: z.string().regex(/^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d)?$/) }), dataValue: z.number().min(0).max(25) }));
export type Reading = { at: number; m: number };
/** Oldest first. Null when the answer is not what the gauge can say. */
export function readGauge(input: unknown, now: number): Reading[] | null {
  const read = rows.safeParse(input);
  if (!read.success || !read.data.length) return null;
  const list = read.data.map(({ id, dataValue }) => ({ at: Date.parse(id.dataTime + "Z") - IST, m: dataValue })).sort((a, b) => a.at - b.at);
  return list.every((r) => r.at <= now + 10 * minute) ? list : null;
}

export type Lake = { name: string; fullFt: number; levelFt: number; beforeFt: number | null; fullTmc: number; tmc: number; inflowTmc: number };
const words = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&nbsp;|&#160;/g, " ").replace(/\s+/g, " ").trim();
const number = (text: string | undefined) => { const v = Number((text ?? "").replace(/,/g, "")); return text?.trim() && Number.isFinite(v) ? v : null; };
/** Both lakes from the page of one day, or null. The board leaves the page empty on holidays and before the morning reading. */
export function readLakes(html: string): Lake[] | null {
  const cells = [...html.matchAll(/<tr[\s\S]*?<\/tr>/gi)].map((r) => [...r[0].matchAll(/<t[dh][\s\S]*?<\/t[dh]>/gi)].map((c) => words(c[0])));
  const head = cells.find((c) => /^Reservoir$/i.test(c[1] ?? ""));
  if (!head || !/Full Reservoir Level.*Feet/i.test(head[2]) || !/FTL in TMC/i.test(head[3]) || !/previous day in Feet/i.test(head[4]) || !/Today.s Level in Feet/i.test(head[5]) || !/Today.s Capacity/i.test(head[6]) || !/Inflows? in TMC/i.test(head[8])) return null;
  const lakes = ([["Osman Sagar", /^osman\s*sagar/i], ["Himayat Sagar", /^himaya?th?\s*sagar/i]] as const).map(([name, is]) => {
    const c = cells.find((x) => is.test(x[1] ?? "")), [fullFt, fullTmc, beforeFt, levelFt, tmc, , inflowTmc] = (c ?? []).slice(2).map(number);
    return fullFt && fullTmc && levelFt && tmc !== null && tmc !== undefined && inflowTmc !== null && inflowTmc !== undefined && fullFt > 1700 && fullFt < 1800 && levelFt > fullFt - 60 && levelFt < fullFt + 6
      ? { name, fullFt, levelFt, beforeFt: beforeFt ?? null, fullTmc, tmc, inflowTmc } : null;
  });
  return lakes.every((l) => l !== null) ? lakes as Lake[] : null;
}

/** Both services answer only addresses in India. A server elsewhere asks through relay/api/relay.mjs, which stands in Mumbai. */
export function through(relay: string | undefined, get: typeof fetch = fetch): typeof fetch {
  if (!relay) return get;
  if (!/^https:\/\//.test(relay)) throw Error("PEHARA_RIVER_RELAY needs an https:// address.");
  return (url, init) => get(relay, { method: "POST", redirect: "error", signal: init?.signal, headers: { "content-type": "application/json" }, body: JSON.stringify({ url: String(url), method: init?.method ?? "GET", ...(init?.body ? { body: String(init.body) } : {}) }) });
}

type Saved = { gauge: { received: number; values: Reading[] } | null; lakes: { received: number; day: number; list: Lake[] } | null };
export function riverMonitor(get = fetch, clock = Date.now, file?: string) {
  let saved: Saved = { gauge: null, lakes: null }, tried = { gauge: 0, lakes: 0 }, timer: NodeJS.Timeout | undefined, running = false, busy = false;
  if (file) try { const old = JSON.parse(readFileSync(file, "utf8")) as Saved; saved = { gauge: old.gauge ?? null, lakes: old.lakes ?? null }; } catch { /* The first start has no file. */ }
  const keep = () => { if (file) try { writeFileSync(file + ".new", JSON.stringify(saved)); renameSync(file + ".new", file); } catch (error) { console.warn("The river heights were not saved. " + (error as Error).message); } };
  async function gauge() {
    const response = await get(gaugeUrl(clock()), { headers: { "class-name": "NewEntryDataDto" }, signal: AbortSignal.timeout(30_000), redirect: "error" });
    const values = response.ok ? readGauge(await response.json(), clock()) : null;
    if (values) { saved.gauge = { received: clock(), values }; keep(); }
  }
  /** Asks for today and then goes back day by day, but never past the day it already has. */
  async function lakes() {
    const page = async (init?: RequestInit) => { const r = await get(BOARD, { ...init, signal: AbortSignal.timeout(20_000), redirect: "error" }); if (!r.ok) throw Error("HTTP " + r.status); return r.text(); };
    const form = await page(), hidden = [...form.matchAll(/<input[^>]*type="hidden"[^>]*>/gi)].flatMap(([tag]) => { const n = /name="([^"]+)"/.exec(tag), v = /value="([^"]*)"/.exec(tag); return n ? [[n[1], v?.[1] ?? ""]] : []; });
    const midnight = Math.floor((clock() + IST) / day) * day - IST;
    for (let back = 0; back < LOOK_BACK; back++) {
      const at = midnight - back * day, local = new Date(at + IST), text = String(local.getUTCDate()).padStart(2, "0") + "-" + ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][local.getUTCMonth()] + "-" + local.getUTCFullYear();
      if (saved.lakes && at < saved.lakes.day) return;
      const list = readLakes(await page({ method: "POST", body: new URLSearchParams([...hidden, ["txtdate", text], ["btnPrint", "Print"]]) }));
      if (list) { saved.lakes = { received: clock(), day: at, list }; keep(); return; }
    }
  }
  async function look() {
    if (busy) return;
    busy = true;
    try {
      const now = clock(), due = (k: "gauge" | "lakes") => now - Math.max(saved[k]?.received ?? 0, 0) >= EVERY[k] && now - tried[k] >= AGAIN;
      const wait = [due("gauge") && (tried.gauge = now, gauge()), due("lakes") && (now - tried.lakes >= EVERY.lakes || !saved.lakes) && (tried.lakes = now, lakes())].filter((p) => !!p);
      await Promise.allSettled(wait);
    } finally { busy = false; }
  }
  async function turn() { await look(); if (running) timer = setTimeout(() => void turn(), AGAIN).unref(); }
  return {
    look,
    start() { if (!running) { running = true; void turn(); } },
    stop() { running = false; clearTimeout(timer); },
    /** When each service answered last. */
    seen: () => ({ gauge: saved.gauge?.received ?? null, lakes: saved.lakes?.received ?? null }),
    /** What was measured and when. The page decides what is too old to be called current. */
    snapshot: () => ({ station: STATION, gauge: saved.gauge?.values ?? null, lakes: saved.lakes ? { day: saved.lakes.day, list: saved.lakes.list } : null }),
  };
}
export type River = ReturnType<typeof riverMonitor>;
