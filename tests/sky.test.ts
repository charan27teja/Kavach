import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { cloudUrl, EXTENT, readWind, skyMonitor, windUrl } from "../src/sky.ts";

const hour = 3600_000, now = Date.UTC(2026, 11, 26, 20, 40), from = Date.UTC(2026, 11, 26, 18);
const picture = Buffer.concat([Buffer.from([0xff, 0xd8]), Buffer.alloc(30_000, 7)]);
function forecast(start = from) {
  const lines: string[] = [];
  for (let t = 0; t < 11; t++) for (let lat = 42; lat >= -8; lat--) for (let lng = 50; lng <= 110; lng++)
    lines.push([new Date(start + t * 3 * hour).toISOString().slice(0, 19) + "Z", lat.toFixed(1), lng.toFixed(1), lng === 78 && lat === 17 ? 4 : 1, -2, t === 2 ? 0.0001 : 0].join(","));
  return lines;
}
const answer = (asked: string[]) => (async (url: string) => {
  asked.push(String(url));
  return /eumetsat/.test(String(url)) ? new Response(new Uint8Array(picture), { headers: { "content-type": "image/jpeg" } }) : new Response(forecast().join("\n"));
}) as unknown as typeof fetch;

test("the wind and rain grid is read exactly, and a damaged one is refused", () => {
  const lines = forecast(), wind = readWind(lines.join("\n"), from, now)!;
  assert.deepEqual([wind.cols, wind.rows, wind.steps], [61, 51, 11]);
  const hyderabad = (42 - 17) * 61 + (78 - 50);
  assert.equal(wind.u[0][hyderabad] / 5, 4);
  assert.equal(wind.v[0][hyderabad] / 5, -2);
  assert.equal(wind.rain[2][0] / 10, 1.1, "0.0001 kg each second is about 1.1 mm in three hours");
  assert.equal(wind.rain[1][0], 0);
  assert.equal(readWind(lines.slice(1).join("\n"), from, now), null);
  assert.equal(readWind(lines.map((l, i) => i === 900 ? l.replace(/,-2,/, ",NaN,") : l).join("\n"), from, now), null);
  assert.equal(readWind(lines.join("\n"), from + 3 * hour, now), null);
});

test("cloud pictures are at least an hour old, kept for a restart and never asked for twice", async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "pehara-sky-")), asked: string[] = [];
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  let at = now;
  const sky = skyMonitor(answer(asked), () => at, folder);
  assert.deepEqual([sky.clouds(), sky.wind()], [[], null]);
  await sky.look();
  assert.equal(asked.length, 14, "13 pictures and one forecast");
  assert.equal(sky.clouds().length, 13);
  assert.equal(sky.clouds().at(-1), Date.UTC(2026, 11, 26, 19));
  assert.ok(sky.clouds().every((time) => at - time >= hour));
  assert.ok(sky.picture(sky.clouds()[0])!.equals(picture));
  await sky.look();
  assert.equal(asked.length, 14);
  const again = skyMonitor(answer(asked), () => at, folder);
  assert.equal(again.clouds().length, 13);
  assert.ok(again.wind());
  await again.look();
  assert.equal(asked.length, 14, "a restart asks for nothing it has");
  at += 6 * hour;
  await again.look();
  assert.equal(asked.length, 14 + 6 + 1);
  at += 9 * hour;
  await again.look();
  assert.ok(readdirSync(folder).filter((f) => f.endsWith(".jpg")).length <= 16, "old pictures leave the disk");
});

test("an error text or an empty picture never becomes a cloud picture", async () => {
  for (const response of [() => new Response("<ServiceException/>", { headers: { "content-type": "text/xml" } }), () => new Response(new Uint8Array(picture.subarray(0, 900)), { headers: { "content-type": "image/jpeg" } }), () => new Response("busy", { status: 503 })]) {
    const sky = skyMonitor((async () => response()) as unknown as typeof fetch, () => now);
    await sky.look();
    assert.deepEqual([sky.clouds(), sky.wind()], [[], null]);
  }
  let calls = 0;
  const down = skyMonitor((async () => { calls++; throw Error("offline"); }) as unknown as typeof fetch, () => now);
  await down.look();
  assert.equal(calls, 3, "a service that does not answer is not asked thirteen times");
});

test("only the region and a time are sent", () => {
  assert.deepEqual([...EXTENT], [50, -8, 110, 42]);
  assert.match(cloudUrl(from), /layers=msg_iodc:ir108.*time=2026-12-26T18:00:00Z$/);
  assert.doesNotMatch(cloudUrl(from) + decodeURIComponent(windUrl(from)), /17\.3|78\.4|hyderabad|key|token/i);
});

test("the page shows the last clouds and the wind of now, and nothing that can be played", async () => {
  // @ts-expect-error Browser code has no type file.
  const { cloudAlpha, EXTENT: page, valueOf } = await import("../public/scenery.js");
  // @ts-expect-error Browser code has no type file.
  const { coming } = await import("../public/live-strip.js");
  assert.deepEqual(page, [...EXTENT], "the page and the server use the same extent");
  assert.equal(cloudAlpha(20), 0, "open sea is not a cloud");
  assert.ok(cloudAlpha(230) > 0.9);
  const wind = readWind(forecast().join("\n"), from, now)!;
  assert.equal(valueOf(wind, "u", from, 78, 17), 20);
  assert.equal(valueOf(wind, "u", from, 78.5, 17), 12.5, "half way between two degrees");
  assert.equal(valueOf(wind, "u", from, 20, 17), null, "nothing outside the region");
  assert.equal(valueOf(wind, "u", from + 40 * hour, 78, 17), null, "nothing after the forecast ends");
  const times = Array.from({ length: 24 }, (_, i) => now + (i + 1) * hour), feed = { status: "fresh" };
  const next = coming({ cyclone: { feed, amount: 11.4, times, values: times.map((_, i) => i) }, landslide: { values: times.map(() => 0.5) } })!;
  assert.deepEqual([next.wind, next.saved, next.steps.length], [11, false, 8]);
  assert.deepEqual(next.steps[0], { at: times[2], wind: 2, rain: 1.5 }, "the rain of three hours, the wind at their end");
  const steps3 = coming({ cyclone: { feed: { status: "cached" }, amount: 5, times: times.slice(0, 8), values: Array(8).fill(9) }, landslide: { values: [] } })!;
  assert.deepEqual([steps3.saved, steps3.steps.length, steps3.steps[0].rain], [true, 8, null], "missing rain is not zero rain");
  assert.equal(coming({ cyclone: { feed: { status: "unavailable" } } }), null);
});
