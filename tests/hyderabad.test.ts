import test from "node:test";
import assert from "node:assert/strict";
import { Worker } from "node:worker_threads";
import { once } from "node:events";
import { listen, engine } from "./helpers/app.ts";
import { SessionStore } from "../src/sessions.ts";
import { createApp } from "../src/server.ts";

test("Hyderabad map archives support byte ranges and cover central and outer districts", async () => {
  const url = await listen(createApp(new SessionStore(() => engine())));
  for (const [name, maxzoom] of Object.entries({
    hyderabad: 14,
    scenery: 14,
    base: 13,
    transportation: 14,
    relief: 13,
  })) {
    const response = await fetch(url + "/geo/" + name + ".pmtiles", { headers: { Range: "bytes=0-126" } });
    assert.equal(response.status, 206, name);
    const header = Buffer.from(await response.arrayBuffer());
    assert.equal(header.length, 127);
    assert.equal(header.toString("ascii", 0, 7), "PMTiles");
    assert.equal(header[7], 3);
    assert.equal(header[99], name === "relief" ? 2 : 1);
    assert.equal(header[101], maxzoom);
    assert.ok(header.readInt32LE(102) / 1e7 < 78.35);
    assert.ok(header.readInt32LE(106) / 1e7 < 17.26);
    assert.ok(header.readInt32LE(110) / 1e7 > 78.65);
    assert.ok(header.readInt32LE(114) / 1e7 > 17.48);
    assert.ok(header.readBigUInt64LE(72) > 100n);
  }
});

test("street worker decodes real local tiles and enforces per-view budgets", { timeout: 15000 }, async (t) => {
  const url = await listen(createApp(new SessionStore(() => engine())));
  // Load the same bundled worker shipped to the browser, with only a local origin.
  const worker = new Worker(
    `
    const {parentPort,workerData}=require("node:worker_threads");
    globalThis.self=globalThis;
    globalThis.location={href:workerData};
    globalThis.postMessage=(v,transfer)=>parentPort.postMessage(v,transfer);
    require("./public/atlas/district.js");
    parentPort.on("message",data=>self.onmessage({data}));
  `,
    { eval: true, workerData: url },
  );
  t.after(async () => {
    await worker.terminate();
  });
  const request = async (id: number, lon: number, lat: number) => {
    const rad = (lat * Math.PI) / 180;
    const result = once(worker, "message");
    worker.postMessage({
      id,
      models: [],
      radius: 400,
      budget: 128,
      mx: (lon + 180) / 360,
      my: (1 - Math.asinh(Math.tan(rad)) / Math.PI) / 2,
      scale: 40075016.686 * Math.cos(rad),
    });
    const [data] = await result;
    assert.equal(data.error, undefined);
    assert.equal(data.id, id);
    for (const buffer of [data.anchors, data.walls, data.roofs, data.trees]) {
      assert.ok(buffer instanceof Float32Array && buffer.every(Number.isFinite));
    }
    assert.ok(data.anchors.length <= 4 * 128 && data.trees.length <= 4 * 128);
    assert.equal(data.walls.length % 5, 0);
    assert.ok(data.walls.length <= 128 * 25);
    assert.equal(data.roofs.length % 3, 0);
    for (let i = 0; i < data.roofs.length; i += 3) {
      assert.ok(data.roofs[i] < data.anchors.length / 4 && data.roofs[i + 2] >= 3.2);
    }
    for (let i = 4; i < data.walls.length; i += 5) {
      assert.ok(data.walls[i] >= 0 && data.walls[i] < data.anchors.length / 4);
    }
    return data;
  };
  const streets = await request(1, 78.3801, 17.45035);
  assert.ok(streets.walls.length > 100 && streets.trees.length > 100 && streets.roofs.length > 0);
  const again = await request(2, 78.3801, 17.45035);
  assert.deepEqual(again.trees, streets.trees);
  const outside = await request(3, 77, 18);
  assert.equal(outside.anchors.length + outside.trees.length + outside.walls.length, 0);
});

test("local school search covers central and eastern Hyderabad", async () => {
  const url = await listen(createApp(new SessionStore(() => engine())));
  const data = (await (await fetch(url + "/geo/schools.json")).json()) as {
    features: { properties: { name: string }; geometry: { coordinates: [number, number] } }[];
  };
  const schools = data.features;
  assert.ok(schools.length >= 650);
  assert.ok(schools.every((p) => p.properties.name && p.geometry.coordinates.every(Number.isFinite)));
  assert.ok(schools.some((p) => p.geometry.coordinates[0] > 78.61));
  assert.ok(schools.some((p) => Math.abs(p.geometry.coordinates[0] - 78.47) < 0.02));
});
