import { test } from "node:test";
import assert from "node:assert/strict";
import { decodeRecord, seismograph } from "../src/seismograph.ts";

/** A miniSEED record whose steps between samples all fit in one byte. */
function record(start: number, samples: number[]) {
  const b = Buffer.alloc(512), at = new Date(start), day = Math.floor((start - Date.UTC(at.getUTCFullYear(), 0, 1)) / 86400000) + 1;
  b.write("000001D PALK 00BHZII", "latin1");
  b.writeUInt16BE(at.getUTCFullYear(), 20); b.writeUInt16BE(day, 22);
  b[24] = at.getUTCHours(); b[25] = at.getUTCMinutes(); b[26] = at.getUTCSeconds(); b.writeUInt16BE(at.getUTCMilliseconds() * 10, 28);
  b.writeUInt16BE(samples.length, 30); b.writeInt16BE(40, 32); b.writeInt16BE(1, 34); b.writeUInt16BE(64, 44); b.writeUInt16BE(48, 46);
  b.writeUInt16BE(1000, 48); b[52] = 11; b[53] = 1; b[54] = 9;
  const steps = samples.map((v, i) => i ? v - samples[i - 1] : 0);
  for (let frame = 64, i = 0; frame < 512; frame += 64) {
    let control = 0;
    for (let n = 1; n < 16; n++) {
      if (frame === 64 && n === 1) { b.writeInt32BE(samples[0], frame + 4); continue; }
      if (frame === 64 && n === 2) { b.writeInt32BE(samples.at(-1)!, frame + 8); continue; }
      if (i >= steps.length) continue;
      control |= 1 << (30 - 2 * n);
      for (let k = 0; k < 4; k++) b.writeInt8(steps[i++] ?? 0, frame + n * 4 + k);
    }
    b.writeUInt32BE(control >>> 0, frame);
  }
  return b;
}
const T = Date.UTC(2026, 11, 26, 4, 30), wave = (n: number, from = 0) => Array.from({ length: n }, (_, i) => 5000 + Math.round(90 * Math.sin((i + from) / 12)));

test("a sensor record is read exactly, and a damaged one is refused", () => {
  const samples = wave(200), good = record(T, samples);
  assert.deepEqual(decodeRecord(good), { start: T, rate: 40, samples });
  const wrong = Buffer.from(good); wrong[64 + 3 * 4 + 1] ^= 3;
  assert.equal(decodeRecord(wrong), null, "the sum no longer matches the record's own last value");
  const other = Buffer.from(good); other[52] = 10;
  assert.equal(decodeRecord(other), null);
  assert.equal(decodeRecord(good.subarray(0, 60)), null);
  assert.equal(decodeRecord(Buffer.alloc(512)), null);
});

test("one connection follows the station, joins records, shows gaps and reconnects after a refusal", async t => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  let now = T + 20_000;
  const sockets: any[] = [];
  const ground = seismograph(url => {
    assert.equal(url, "wss://rtserve.earthscope.org/seedlink");
    const socket = { sent: [] as string[], closed: false, send(x: string) { this.sent.push(x.trim()); }, close() { this.closed = true; } };
    sockets.push(socket);
    return socket as any;
  }, () => now);
  t.after(() => ground.stop());
  const packet = (b: Buffer) => sockets.at(-1).onmessage({ data: Uint8Array.from(Buffer.concat([Buffer.from("SL000001"), b])).buffer });
  const reply = (text: string) => sockets.at(-1).onmessage({ data: Uint8Array.from(Buffer.from(text + "\r\n")).buffer });
  assert.equal(ground.snapshot().status, "connecting");
  ground.snapshot();
  assert.equal(sockets.length, 1, "every window shares one connection");
  sockets[0].onopen();
  for (let i = 0; i < 4; i++) reply("OK");
  assert.deepEqual(sockets[0].sent, ["HELLO", "STATION PALK II", "SELECT 00BHZ.D", "TIME 2026,12,26,4,28,20", "END"]);
  // 201 samples do not divide by four. The spare one belongs to the next record.
  packet(record(T, wave(201))); packet(record(T + 5025, wave(199, 201)));
  let view = ground.snapshot();
  assert.equal(view.status, "live");
  assert.equal(view.at, T);
  assert.equal(view.values.length, 100);
  assert.ok(view.values.every(v => v !== null && Math.abs(v) < 0.1));
  packet(record(T + 5025, wave(199, 201)));
  assert.equal(ground.snapshot().values.length, 100, "a repeated record changes nothing");
  packet(record(T + 12_000, wave(40)));
  view = ground.snapshot();
  assert.deepEqual(view.values.slice(100, 120), Array(20).fill(null), "missing time stays empty");
  assert.equal(view.values.length, 130);
  now = T + 13_000 + 181_000;
  assert.equal(ground.snapshot().status, "connecting", "an old signal is not live");
  assert.deepEqual(ground.snapshot().values, []);
  reply("ERROR");
  assert.equal(sockets[0].closed, true);
  assert.equal(ground.snapshot().status, "unavailable");
  t.mock.timers.tick(5000);
  assert.equal(sockets.length, 1, "it waits before trying again");
  now += 16_000; ground.snapshot(); t.mock.timers.tick(5000);
  assert.equal(sockets.length, 2);
  now += 300_001; t.mock.timers.tick(5000);
  assert.equal(sockets[1].closed, true, "nobody is watching any more");
});

test("the moving line stays behind the data, never jumps back and never invents a value", async t => {
  Object.assign(globalThis, { matchMedia: () => ({ matches: false }) });
  t.after(() => Reflect.deleteProperty(globalThis, "matchMedia"));
  const { receive, slice, strongest } = await import(new URL("../public/live-trace.js", import.meta.url).href);
  assert.equal(strongest(10_000, T), null);
  const batch = (at: number, values: (number | null)[]) => ({ status: "live", rate: 10, at, values });
  receive(batch(T, [0.1, -0.5, null, 0.2]), T + 5000);
  assert.deepEqual(slice(T, T + 1000), [[T, 0.1], [T + 100, -0.5], [T + 200, null], [T + 300, 0.2]]);
  assert.deepEqual(slice(T + 150, T + 250), [[T + 100, -0.5], [T + 200, null]]);
  assert.equal(strongest(1000, T + 400), 0.5);
  receive(null, T + 6000);
  assert.equal(slice(T, T + 1000).length, 4, "one failed request keeps the last signal");
  receive(null, T + 400 + 180_001);
  assert.deepEqual(slice(T, T + 1000), [], "an old signal is removed");
});
