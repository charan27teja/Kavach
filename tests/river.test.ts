import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gaugeUrl, readGauge, readLakes, riverMonitor, STATION, through } from "../src/river.ts";
// @ts-expect-error A Vercel function without a type file.
import relay from "../relay/api/relay.mjs";
// @ts-expect-error Browser code has no type file.
import { gaugeNow, lakesNow, riverHeight, when } from "../public/river-height.js";

const minute = 60_000, hour = 60 * minute, day = 24 * hour;
/** Indian time to a moment. */
const ist = (text: string) => Date.parse(text + ":00+05:30");
const reading = (time: string, m: number) => ({ "@class": "x", id: { stationCode: STATION.code, datatypeCode: "HZS", dataTime: time + ":00" }, dataValue: m });
// The night of 26 to 27 September 2025 as the gauge measured it.
const night = [["2025-09-25T23:00", 2.88], ["2025-09-26T07:00", 3.03], ["2025-09-26T17:00", 3.13], ["2025-09-26T22:00", 3.28], ["2025-09-27T03:00", 4.58], ["2025-09-27T07:00", 5.29]] as [string, number][];
const cell = (c: string | number) => "<td align='center'><span>" + c + "</span></td>";
const page = (rows: (string | number)[][]) => `<form><input type="hidden" name="__VIEWSTATE" value="abc+/=" /><input name="txtdate" type="text" /><input type="submit" name="btnPrint" value="Print" /></form><table><tr>${["Sl. No.", "Reservoir", "Full Reservoir Level(FTL) in Feet/m", "Storage Capacity at FTL in TMC", "Level on previous day in Feet", "Today's Level in Feet", "Today's Capacity in TMC", "Today's Drawl in MLD", "Today's Inflows in TMC", "Last year Level in Feet on same date"].map((c) => "<th>" + c + "</th>").join("")}</tr>${rows.map((r) => "<tr>" + r.map(cell).join("") + "</tr>").join("") || "<tr><td>No Records Found</td></tr>"}</table>`;
const eve = [[1, "OsmanSagar", "1790.000", "3.900", "1789.200", "1789.200", "3.716", "113.000", "0.026", "1790.00"], [2, "HimayathSagar", "1763.500", "2.967", "1762.750", "1762.900", "2.772", "56.000", "0.052", "1763.500"], [7, "Srisailam", "885.000", "215.807", "882.000", "882.200", "200.190", "0.000", "20.899", "875.800"]];
const flood = [[1, "OsmanSagar", "1790.000", "3.900", "1789.200", "1788.950", "3.659", "114.000", "1.071", "1790.00"], [2, "HimayathSagar", "1763.500", "2.967", "1762.900", "1762.750", "2.744", "52.000", "1.426", "1763.500"]];

test("the gauge is read in Indian time and only its own height counts", () => {
  const now = ist("2025-09-27T08:00"), list = readGauge([...night].reverse().map(([t, m]) => reading(t, m)), now)!;
  assert.deepEqual([list.length, list[0].m, list.at(-1)!.m, list.at(-1)!.at], [6, 2.88, 5.29, ist("2025-09-27T07:00")]);
  assert.equal(readGauge([], now), null);
  assert.equal(readGauge([{ ...reading("2025-09-27T07:00", 5), id: { stationCode: "other", datatypeCode: "HZS", dataTime: "2025-09-27T07:00:00" } }], now), null);
  assert.equal(readGauge([reading("2025-09-27T07:00", 302.8)], now), null, "a height above the sea is not a height at the gauge");
  assert.equal(readGauge([reading("2025-09-27T11:00", 5)], now), null, "a reading from the future");
  const url = decodeURIComponent(gaugeUrl(now)).replace(/\+/g, " ");
  assert.match(url, /040-LKDHYD.*HZS.*2025-09-20T08:00:00\.000,2025-09-27T08:00:00\.000/);
  assert.doesNotMatch(url, /hyderabad|key|token/i);
});

test("the report of the lakes is read by its headings, and an empty or changed page gives nothing", () => {
  const lakes = readLakes(page(eve))!;
  assert.deepEqual(lakes.map((l) => [l.name, l.fullFt, l.levelFt, l.tmc, l.inflowTmc]), [["Osman Sagar", 1790, 1789.2, 3.716, 0.026], ["Himayat Sagar", 1763.5, 1762.9, 2.772, 0.052]]);
  assert.equal(readLakes(page([])), null);
  assert.equal(readLakes(page(eve.slice(0, 1))), null, "one lake alone is not a report");
  assert.equal(readLakes(page(eve).replace("Today's Level in Feet", "Something else")), null);
  assert.equal(readLakes(page([[1, "OsmanSagar", "1790", "3.9", "1789", "", "3.7", "1", "0", "1"], eve[1]])), null, "a missing level is never filled in");
});

test("one look asks the gauge once and goes back to the last filled report, and a restart remembers both", async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "pehara-river-")), file = join(folder, "river.json"), asked: string[] = [];
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  let now = ist("2026-12-27T04:00");
  const get = (async (url: string, init?: RequestInit) => {
    if (/india-water/.test(url)) { asked.push("gauge"); return new Response(JSON.stringify([reading("2026-12-26T08:00", 1.25), reading("2026-12-26T13:00", 1.22)])); }
    if (!init?.body) { asked.push("form"); return new Response(page([])); }
    const body = init.body as URLSearchParams, date = body.get("txtdate")!;
    assert.equal(body.get("__VIEWSTATE"), "abc+/=");
    asked.push(date);
    return new Response(page(date === "24-Dec-2026" ? eve : []));
  }) as unknown as typeof fetch;
  const river = riverMonitor(get, () => now, file);
  assert.deepEqual([river.snapshot().gauge, river.snapshot().lakes], [null, null]);
  await river.look();
  assert.deepEqual(asked, ["gauge", "form", "27-Dec-2026", "26-Dec-2026", "25-Dec-2026", "24-Dec-2026"]);
  assert.equal(river.snapshot().gauge!.at(-1)!.m, 1.22);
  assert.equal(river.snapshot().lakes!.day, ist("2026-12-24T00:00"));
  now += 5 * minute;
  await river.look();
  assert.equal(asked.length, 6, "nothing is asked again within the hour");
  const again = riverMonitor(get, () => now, file);
  assert.equal(again.snapshot().lakes!.list.length, 2);
  await again.look();
  assert.equal(asked.length, 6, "a restart asks for nothing it has");
  now += 7 * hour;
  await again.look();
  assert.deepEqual(asked.slice(6), ["gauge", "form", "27-Dec-2026", "26-Dec-2026", "25-Dec-2026", "24-Dec-2026"], "never past the day it already has");
});

test("services that do not answer leave the last heights, and nothing at all at the start", async () => {
  let calls = 0;
  const river = riverMonitor((async () => { calls++; throw Error("offline"); }) as unknown as typeof fetch, () => ist("2026-12-27T04:00"));
  await river.look();
  assert.deepEqual([river.snapshot().gauge, river.snapshot().lakes, calls], [null, null, 2]);
  assert.equal(riverHeight(river.snapshot()), null);
});

test("the evening before the flood of 2025 is a watch, the night itself is danger", () => {
  const gauge = (until: string) => night.map(([t, m]) => ({ at: ist(t), m })).filter((r) => r.at <= ist(until)), lakes = (rows: (string | number)[][], date: string) => ({ day: ist(date + "T00:00"), list: readLakes(page(rows)) });
  const evening = riverHeight({ gauge: gauge("2025-09-26T18:00"), lakes: lakes(eve, "2025-09-26") }, ist("2025-09-26T18:00"));
  assert.deepEqual([evening.value, evening.level, evening.text], ["3.13 m", 1, "Osman Sagar is nearly full"]);
  assert.deepEqual(evening.lakes.list.map((l: { room: number }) => l.room), [0.24, 0.18]);
  const early = riverHeight({ gauge: gauge("2025-09-27T03:00"), lakes: lakes(eve, "2025-09-26") }, ist("2025-09-27T03:30"));
  assert.deepEqual([early.level, early.text], [2, "The Musi is rising fast"], "the gauge sees it four hours before the top");
  assert.deepEqual([riverHeight({ gauge: null, lakes: lakes(flood, "2025-09-27") }, ist("2025-09-27T10:00")).level], [2]);
});

test("a calm river is calm, an old reading says that it is old, and missing is not calm", () => {
  const now = ist("2026-12-27T04:00"), list = [["2026-12-25T13:00", 1.22], ["2026-12-26T08:00", 1.25], ["2026-12-26T13:00", 1.22]].map(([t, m]) => ({ at: ist(t as string), m: m as number }));
  const empty = [[1, "OsmanSagar", "1790.000", "3.900", "1780", "1779.95", "2.1", "113", "0.000", "1"], [2, "HimayathSagar", "1763.500", "2.967", "1758.9", "1758.90", "1.9", "56", "0.000", "1"]], day24 = { day: ist("2026-12-24T00:00"), list: readLakes(page(empty)) };
  const calm = riverHeight({ gauge: list, lakes: day24 }, now);
  assert.deepEqual([calm.value, calm.level, calm.text], ["1.22 m", 0, "Musi steady, both lakes have room"]);
  assert.deepEqual(calm.lakes.list.map((l: { room: number }) => l.room), [3.1, 1.4]);
  const late = now + 3 * day;
  assert.deepEqual([gaugeNow({ gauge: list }, late).level, riverHeight({ gauge: list }, late).text], [null, "No fresh reading of the river"]);
  assert.equal(lakesNow({ lakes: day24 }, now + 10 * day).list[0].level, null);
  assert.equal(riverHeight({ gauge: null, lakes: null }), null);
  assert.equal(when(ist("2026-12-26T13:00")), "26 Dec, 1 pm");
});

test("the relay in India passes on these two pages and nothing else", async (t) => {
  const asked: { url: string; method?: string; headers: Record<string, string>; body?: unknown }[] = [];
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => { asked.push({ url, method: init.method, headers: init.headers as Record<string, string>, body: init.body }); return Response.json([]); });
  /** Vercel's way of answering, on top of a Response. */
  const call = async (body: unknown, method = "POST") => { let status = 200, text = ""; const res = { setHeader() { return res; }, status(n: number) { status = n; return res; }, send(s: string) { text = s; } }; await relay({ method, body }, res); return new Response(text, { status }); };
  const page = "https://bms.hyderabadwater.gov.in/wlrreport/showreport1.aspx";
  for (const url of ["https://evil.example/", "http://bms.hyderabadwater.gov.in/wlrreport/showreport1.aspx", page + "/../x", "https://ffs.india-water.gov.in/iam/api/users", "http://169.254.169.254/", undefined]) assert.equal((await call({ url })).status, 404, String(url));
  assert.equal((await call({ url: gaugeUrl(Date.now()), method: "POST", body: "x" })).status, 404);
  assert.equal((await call({ url: page }, "GET")).status, 404);
  assert.equal(asked.length, 0);
  const get = through("https://relay.example/api/relay", (async (_url: string, init: RequestInit) => call(JSON.parse(String(init.body)))) as typeof fetch);
  assert.equal((await get(gaugeUrl(Date.now()), { headers: { "class-name": "NewEntryDataDto" } })).status, 200);
  await get(page, { method: "POST", body: new URLSearchParams([["txtdate", "26-Dec-2026"], ["btnPrint", "Print"]]) });
  assert.deepEqual([asked[0].headers["class-name"], asked[1].method, asked[1].body], ["NewEntryDataDto", "POST", "txtdate=26-Dec-2026&btnPrint=Print"]);
  assert.throws(() => through("http://relay.example"));
  assert.equal(through(undefined, get), get, "a desk in India asks by itself");
});
