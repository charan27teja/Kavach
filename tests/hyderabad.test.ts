import test from "node:test";
import assert from "node:assert/strict";
import { listen, engine } from "./helpers/app.ts";
import { SessionStore } from "../src/sessions.ts";
import { createApp } from "../src/server.ts";

test("Hyderabad map archives support byte ranges and cover central and outer districts", async () => {
  const url = await listen(createApp(new SessionStore(() => engine())));
  for (const [name, maxzoom] of Object.entries({ hyderabad: 14, base: 13, transportation: 14, relief: 13 })) {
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
