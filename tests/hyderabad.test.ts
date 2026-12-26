import test from "node:test";
import assert from "node:assert/strict";
import { Worker } from "node:worker_threads";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { deflateSync } from "node:zlib";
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
    surface: 14,
  })) {
    const response = await fetch(url + "/geo/" + name + ".pmtiles", { headers: { Range: "bytes=0-126" } });
    assert.equal(response.status, 206, name);
    const header = Buffer.from(await response.arrayBuffer());
    assert.equal(header.length, 127);
    assert.equal(header.toString("ascii", 0, 7), "PMTiles");
    assert.equal(header[7], 3);
    assert.equal(header[99], { relief: 2, surface: 3 }[name] ?? 1);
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
  const budget = 128,
    detail = 60,
    radius = 400;
  const request = async (id: number, lon: number, lat: number, clear: number[][][] = [], more: { radius?: number; budget?: number; detail?: number; audit?: boolean } = {}) => {
    const rad = (lat * Math.PI) / 180,
      mx = (lon + 180) / 360,
      my = (1 - Math.asinh(Math.tan(rad)) / Math.PI) / 2;
    const result = once(worker, "message");
    worker.postMessage({ id, radius, budget, detail, mx, my, scale: 40075016.686 * Math.cos(rad), sites: clear.length ? [{ x: mx, y: my, clear }] : [], ...more });
    const [data] = await result;
    assert.equal(data.error, undefined);
    assert.equal(data.id, id);
    const { position, normal, tint, look, bay, index } = data.shell;
    for (const buffer of [position, bay, data.boxes, data.tanks, data.lamps, data.trees, data.land.position])
      assert.ok(buffer instanceof Float32Array && buffer.every(Number.isFinite));
    const count = position.length / 3;
    for (const buffer of [normal, tint, look, bay]) assert.equal(buffer.length, 4 * count);
    assert.equal(index.length % 3, 0);
    assert.ok(index.every((i: number) => i < count), "every wall and roof corner exists");
    assert.ok(data.trees.length <= 4 * 2.5 * (more.budget ?? budget) && ("detail" in more || data.boxes.length <= 10 * (detail * 10 + 1)));
    // What the page draws many times is laid out here. Every copy arrives, inside the space given for its batch.
    const copies = (...shapes: string[]) => data.crowd.filter((c: { shape: string }) => shapes.includes(c.shape)).reduce((n: number, c: { matrix: Float32Array }) => n + c.matrix.length / 16, 0);
    assert.equal(copies("box"), data.boxes.length / 10);
    assert.equal(copies("tank", "drum"), data.tanks.length / 5);
    assert.equal(copies("lamp"), data.lamps.length / 4);
    assert.equal(copies(...[0, 1, 2, 3, 4].flatMap((k) => ["tree" + k, "far" + k])), data.trees.length / 4 + data.planted.length / 7, "mapped trees and those of the hand-made plans");
    assert.equal(copies("shrub"), data.shrubs.length / 4);
    for (const { matrix, colour, middle, half } of data.crowd) {
      assert.ok(matrix.every(Number.isFinite) && colour.every(Number.isFinite) && colour.length / 3 === matrix.length / 16);
      for (let i = 12; i < matrix.length; i += 16) assert.ok(Math.hypot(matrix[i] - middle[0], matrix[i + 1] - middle[1], matrix[i + 2] - middle[2]) <= half + 0.01);
    }
    return data;
  };
  // River triangles with two equal longest sides used to split for ever here.
  await request(90, 78.495, 17.3805);
  await request(91, 78.5475, 17.3828);
  const streets = await request(1, 78.3801, 17.45035);
  assert.ok(streets.shell.index.length > 1000 && streets.trees.length > 100 && streets.boxes.length > 0);
  // Walls must face outwards, or the renderer culls them and buildings look hollow.
  const { position: p, normal: n, index: k } = streets.shell;
  let facing = 0;
  for (let i = 0; i < k.length; i += 3) {
    const [a, b, c] = [k[i], k[i + 1], k[i + 2]].map((v: number) => 3 * v),
      u = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]],
      v = [p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]],
      m = 4 * k[i];
    if ((u[1] * v[2] - u[2] * v[1]) * n[m] + (u[2] * v[0] - u[0] * v[2]) * n[m + 1] + (u[0] * v[1] - u[1] * v[0]) * n[m + 2] >= 0) facing++;
  }
  assert.ok(facing / (k.length / 3) > 0.99, "outward faces " + facing + " of " + k.length / 3);
  const again = await request(2, 78.3801, 17.45035);
  assert.deepEqual(again.trees, streets.trees);
  assert.deepEqual(again.shell.position, streets.shell.position);
  // Fewer fittings on a small device, never fewer buildings. The old city holds far more houses than the budget.
  const [few, many] = [await request(5, 78.4747, 17.3609, [], { radius: 820, audit: true }), await request(6, 78.4747, 17.3609, [], { radius: 820, budget: 5200, detail: 60, audit: true })];
  assert.ok(few.plots.length > 6000, "houses drawn: " + few.plots.length);
  assert.equal(few.plots.length, many.plots.length);
  // Each one has walls on its own outline, from the ground to at least its surveyed height.
  const corners = new Map<string, number>(),
    spot = (x: number, z: number) => Math.round(x * 20) + "," + Math.round(z * 20);
  for (let i = few.drawn; i < few.shell.position.length / 3; i++) {
    const [x, y, z] = few.shell.position.subarray(3 * i, 3 * i + 3),
      key = spot(x, z);
    corners.set(key, Math.max(corners.get(key) ?? -1e9, y));
  }
  // A set-back top floor leaves a terrace on part of the outline, one storey below the surveyed height.
  const reach = ([x, z]: number[]) => corners.get(spot(Math.fround(x), Math.fround(z))) ?? -1e9;
  const short = few.plots.filter(([[ring], top]: [number[][][], number]) => Math.max(...ring.map(reach)) < top - 0.01 || ring.some((p) => reach(p) < top - 4.7));
  assert.equal(short.length, 0);
  // Nothing generic may stand where a detailed landmark goes.
  const cleared = await request(3, 78.3801, 17.45035, [[[-900, -900], [900, -900], [900, 900], [-900, 900]]]);
  assert.equal(cleared.shell.index.length + cleared.trees.length + cleared.lamps.length, 0);
  // Trees come from the canopy map with their height in the whole part of the fourth number. KBR Park is a forest.
  const forest = await request(8, 78.4165, 17.4205, [], { radius: 200, budget: 5200 }),
    tall = Array.from({ length: forest.trees.length / 4 }, (_, i) => Math.floor(forest.trees[4 * i + 3]));
  assert.ok(tall.length > 400, "trees in the forest: " + tall.length);
  assert.ok(tall.every((h) => h >= 4 && h <= 24) && new Set(tall).size > 5, "measured heights");
  // An airport apron stays open ground. Satellites took a row of parked aircraft here for a roof of 7,000 square metres.
  const apron = await request(7, 78.4333, 17.2338, [], { radius: 60, audit: true });
  assert.equal(apron.plots.length + apron.trees.length + apron.shrubs.length + apron.boxes.length, 0);
  const outside = await request(4, 77, 18);
  assert.equal(outside.shell.index.length + outside.trees.length + outside.boxes.length, 0);
});

test("nothing stands on a carriageway and every zebra crossing lies square on its own street", { timeout: 30000 }, async (t) => {
  const url = await listen(createApp(new SessionStore(() => engine())));
  // @ts-expect-error The registry is plain browser JavaScript.
  const { landmarks } = await import("../public/atlas/landmarks.js");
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
  const mercator = (lon: number, lat: number) => {
    const rad = (lat * Math.PI) / 180;
    return { x: (lon + 180) / 360, y: (1 - Math.asinh(Math.tan(rad)) / Math.PI) / 2, scale: 40075016.686 * Math.cos(rad) };
  };
  const sites = landmarks.map((l: { lng: number; lat: number; clear: number[][][] }) => ({ ...mercator(l.lng, l.lat), clear: l.clear }));
  const places: [string, number, number][] = [
    ["Charminar", 78.47464, 17.3616],
    ["Lakdikapul metro", 78.46504, 17.40388],
    ["HITEC City", 78.3811, 17.449],
    ["Telugu Talli flyover", 78.4712, 17.4078],
    ["Nayapul", 78.4761, 17.3716],
  ];
  for (const [id, [name, lon, lat]] of places.entries()) {
    const { x: mx, y: my, scale } = mercator(lon, lat),
      result = once(worker, "message");
    worker.postMessage({ id, radius: 520, budget: 5200, detail: 26000, mx, my, scale, sites, audit: true });
    const [data] = await result;
    assert.equal(data.error, undefined);
    // Lane pieces: both ends, then the width to the left and right of the line, up to the kerb or median.
    const lanes = new Map<number, number[][]>(),
      cell = (v: number) => Math.floor(v / 16);
    for (const lane of data.lanes) {
      const [x0, z0, x1, z1, left, right] = lane,
        pad = Math.max(left, right) + 1;
      for (let i = cell(Math.min(x0, x1) - pad); i <= cell(Math.max(x0, x1) + pad); i++)
        for (let j = cell(Math.min(z0, z1) - pad); j <= cell(Math.max(z0, z1) + pad); j++) {
          const key = i * 4096 + j;
          (lanes.get(key) ?? lanes.set(key, []).get(key)!).push(lane);
        }
    }
    /** Streets over a spot, as their directions. A positive pad widens them. */
    const over = (x: number, z: number, pad = 0) => {
      const found: number[] = [];
      for (const [x0, z0, x1, z1, left, right] of lanes.get(cell(x) * 4096 + cell(z)) ?? []) {
        const l = Math.hypot(x1 - x0, z1 - z0) || 1,
          along = ((x - x0) * (x1 - x0) + (z - z0) * (z1 - z0)) / l,
          across = ((z - z0) * (x1 - x0) - (x - x0) * (z1 - z0)) / l;
        if (along >= 0 && along <= l && across > -left - pad && across < right + pad) found.push(Math.atan2(z1 - z0, x1 - x0));
      }
      return found;
    };
    assert.ok(data.lanes.length > 500 && data.marks.bars.length > 40, name + " has streets and crossings");
    const wrong: string[] = [],
      miss = (what: string, x: number, z: number) => wrong.push(what + " at " + x.toFixed(1) + "," + z.toFixed(1));
    const { boxes, trees, shrubs, lamps } = data;
    for (let i = 0; i < boxes.length; i += 10) {
      const [x, y, z, w, h, d, turn] = boxes.subarray(i, i + 7);
      // Balconies and sunshades may not overhang below the height of a bus.
      if (y - h / 2 > 4.5) continue;
      for (const u of [-0.48, -0.24, 0, 0.24, 0.48])
        for (const v of [-0.48, 0.48]) {
          const px = x + u * w * Math.cos(turn) + v * d * Math.sin(turn),
            pz = z - u * w * Math.sin(turn) + v * d * Math.cos(turn);
          if (over(px, pz, -0.1).length) miss("fitting", px, pz);
        }
    }
    for (let i = 0; i < trees.length; i += 4) if (over(trees[i], trees[i + 2]).length) miss("tree", trees[i], trees[i + 2]);
    for (let i = 0; i < shrubs.length; i += 4) if (over(shrubs[i], shrubs[i + 2]).length) miss("shrub", shrubs[i], shrubs[i + 2]);
    for (let i = 0; i < lamps.length; i += 4) if (over(lamps[i], lamps[i + 2]).length) miss("lamp", lamps[i], lamps[i + 2]);
    // Columns stand clear of the lanes, or on a kerbed island of their own.
    for (const [x, z] of data.posts)
      if (Math.hypot(x, z) < 500 && over(x, z, 0.3).length && !data.islands.some(([a, b]: number[]) => Math.hypot(a - x, b - z) < 0.5)) miss("column", x, z);
    // The survey leaves an odd wall corner in a lane. More than one house in five hundred means the tiles are out of step.
    const poking = data.plots.filter(([rings]: number[][][][]) => rings[0].some(([x, z]) => over(x, z, -0.6).length));
    assert.ok(poking.length <= data.plots.length / 500 + 1, name + ": " + poking.length + " houses reach into a street");
    const bars = data.marks.bars.map(([[ax, az], [bx, bz]]: number[][]) => ({ x: (ax + bx) / 2, z: (az + bz) / 2, way: Math.atan2(bz - az, bx - ax) }));
    const angle = (a: number, b: number) => Math.abs(Math.asin(Math.sin(a - b)));
    let askew = 0;
    for (const [i, bar] of bars.entries()) {
      const ways = over(bar.x, bar.z);
      if (!ways.length || Math.min(...ways.map((w) => angle(w, bar.way))) > 0.25) askew++;
      for (const other of bars.slice(0, i)) {
        const gap = Math.hypot(other.x - bar.x, other.z - bar.z);
        if (gap < 0.6 || (gap < 3 && angle(other.way, bar.way) > 0.15)) miss("overlapping crossing", bar.x, bar.z);
      }
    }
    assert.ok(askew <= bars.length / 50, name + ": " + askew + " of " + bars.length + " zebra bars lie askew");
    assert.deepEqual(wrong.slice(0, 8), [], name);
  }
});

test("heights come from the bytes of the terrain tile, not from a canvas that a browser may alter", { timeout: 15000 }, async (t) => {
  // Brave changes single canvas pixels against tracking. One step of the red channel is 256 m, which stood houses on needles of ground.
  const { heights } = await import(new URL("../scripts/hyderabad/heights.js", import.meta.url).href);
  const width = 7,
    metres = (x: number, y: number) => 500 + 13 * x - 7 * y + x * y * 0.25;
  const colours = Array.from({ length: 5 }, (_, y) =>
    Array.from({ length: width }, (_, x) => {
      const v = metres(x, y) + 32768;
      return [v >> 8, v & 255, Math.round((v % 1) * 256)];
    }).flat(),
  );
  // One row for each of the five PNG filters.
  const rows = colours.map((row, y) =>
    Buffer.from([
      y,
      ...row.map((v, i) => {
        const a = row[i - 3] ?? 0,
          b = colours[y - 1]?.[i] ?? 0,
          c = i < 3 ? 0 : (colours[y - 1]?.[i - 3] ?? 0),
          [pa, pb, pc] = [b - c, a - c, a + b - 2 * c].map(Math.abs);
        return (v - [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][y]) & 255;
      }),
    ]),
  );
  const chunk = (name: string, data: Buffer) => {
    const head = Buffer.alloc(4);
    head.writeUInt32BE(data.length);
    return Buffer.concat([head, Buffer.from(name), data, Buffer.alloc(4)]);
  };
  const size = Buffer.from([0, 0, 0, width, 0, 0, 0, 5, 8, 2, 0, 0, 0]),
    packed = deflateSync(Buffer.concat(rows));
  const png = Buffer.concat([Buffer.from("89504e470d0a1a0a", "hex"), chunk("IHDR", size), chunk("IDAT", packed.subarray(0, 9)), chunk("IDAT", packed.subarray(9)), chunk("IEND", Buffer.alloc(0))]);
  assert.deepEqual([...(await heights(new Uint8Array(png)))], colours.flatMap((_, y) => Array.from({ length: width }, (_, x) => metres(x, y))));
  await assert.rejects(heights(new Uint8Array(Buffer.concat([png.subarray(0, 25), Buffer.from([6]), png.subarray(26)]))), /plain RGB/);

  // The shipped worker draws real ground without any canvas, here south of Charminar where the needles showed.
  const url = await listen(createApp(new SessionStore(() => engine())));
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
  t.after(() => worker.terminate());
  const rad = (17.3535 * Math.PI) / 180,
    reply = once(worker, "message");
  worker.postMessage({ id: 1, radius: 400, budget: 128, detail: 60, mx: (78.4735 + 180) / 360, my: (1 - Math.asinh(Math.tan(rad)) / Math.PI) / 2, scale: 40075016.686 * Math.cos(rad), terrain: true });
  const [data] = await reply;
  assert.equal(data.error, undefined);
  const land = data.land.position,
    side = Math.sqrt(land.length / 3);
  let steepest = 0;
  for (let k = 0; k < side * side; k++) {
    const y = land[3 * k + 1];
    assert.ok(y > 480 && y < 560, "ground of the old city");
    if (k % side) steepest = Math.max(steepest, Math.abs(y - land[3 * k - 2]));
  }
  assert.ok(steepest < 5, `no needles, steepest step ${steepest} m`);
});

test("the river lies open below the gates of both dams", { timeout: 15000 }, async (t) => {
  // The height surveys see only the top of a dam. Without ground.json the gates stand buried in a hill.
  const ground: { at: string; how: "cut" | "fill"; level: number; ring: number[][] }[] = JSON.parse(await readFile(new URL("../scripts/hyderabad/ground.json", import.meta.url), "utf8"));
  // @ts-expect-error The registry is plain browser JavaScript.
  const { landmarks } = await import("../public/atlas/landmarks.js");
  const url = await listen(createApp(new SessionStore(() => engine())));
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
  t.after(() => worker.terminate());
  for (const [id, lake] of [["osmansagar", 542.5], ["himayatsagar", 536.1]] as const) {
    const site = landmarks.find((l: { id: string }) => l.id === id)!,
      bed = ground.filter((g) => g.at === id && g.how === "cut").sort((a, b) => a.level - b.level)[0]!,
      rad = (site.lat * Math.PI) / 180;
    const reply = once(worker, "message");
    worker.postMessage({ id: 1, radius: 400, budget: 128, detail: 60, mx: (site.lng + 180) / 360, my: (1 - Math.asinh(Math.tan(rad)) / Math.PI) / 2, scale: 40075016.686 * Math.cos(rad), terrain: true });
    const [data] = await reply;
    assert.equal(data.error, undefined);
    const east = (bed.ring.reduce((n, p) => n + p[0]!, 0) / bed.ring.length - site.lng) * 111320 * Math.cos(rad),
      south = (site.lat - bed.ring.reduce((n, p) => n + p[1]!, 0) / bed.ring.length) * 110650,
      land = data.land.position;
    let lowest = Infinity;
    for (let i = 0; i < land.length; i += 3) if (Math.hypot(land[i] - east, land[i + 2] - south) < 25) lowest = Math.min(lowest, land[i + 1]);
    assert.ok(lowest < bed.level + 0.6 && lowest < lake - 5, `${id}: river bed at ${lowest} m`);
  }
});

test("street pictures are painted by the processor", async () => {
  // One 4096 px canvas on the graphics card takes over 2 GB while it is drawn, and freezes the screen for seconds.
  const source = await readFile("scripts/hyderabad/district.js", "utf8"),
    pens = source.match(/getContext\("2d".*?\)/g) ?? [];
  assert.ok(pens.length >= 2 && pens.length === source.match(/getContext\(/g)?.length, "every canvas is checked");
  for (const pen of pens) assert.match(pen, /willReadFrequently: true/);
});

test("every landmark has a valid place, view and packed model", async () => {
  // @ts-expect-error The registry is plain browser JavaScript.
  const { landmarks } = await import("../public/atlas/landmarks.js");
  const url = await listen(createApp(new SessionStore(() => engine())));
  assert.ok(landmarks.length >= 17);
  assert.equal(new Set(landmarks.map((l: { id: string }) => l.id)).size, landmarks.length);
  for (const site of landmarks) {
    assert.ok(site.name && site.about, site.id);
    assert.ok(site.lng > 78.2 && site.lng < 78.73 && site.lat > 17.14 && site.lat < 17.67, site.id);
    assert.ok(site.zoom <= 20 && site.pitch <= 78 && Math.abs(site.drop ?? 0) < 0.4, site.id);
    assert.ok(site.clear.every((ring: number[][]) => ring.length > 2 && ring.flat().every(Number.isFinite)), site.id);
    for (const { model } of site.parts ?? [{ model: site.id }]) {
      const response = await fetch(url + "/atlas/models/" + model + ".bin");
      assert.equal(response.status, 200, model);
      const packed = Buffer.from(await response.arrayBuffer());
      assert.ok(packed.length > 2000 && packed.length < 6_000_000, model + " " + packed.length);
    }
  }
});

test("every relief site is pinned to the building drawn for it", async () => {
  // @ts-expect-error The registry is plain browser JavaScript.
  const { landmarks } = await import("../public/atlas/landmarks.js");
  const { places } = JSON.parse(await readFile("data/hyderabad.json", "utf8")) as { places: { name: string; kind: string; lat: number; lng: number; note?: string }[] };
  const drawn = landmarks.filter((l: { kind?: string }) => l.kind === "relief") as { id: string; lng: number; lat: number }[];
  assert.equal(drawn.length, 4);
  for (const p of places.filter((p) => p.kind === "relief")) {
    const away = Math.min(...drawn.map((l) => Math.hypot((l.lng - p.lng) * 106230, (l.lat - p.lat) * 111320)));
    // A pin without a building of its own has to say that its position is approximate.
    if (away > 5) assert.match(p.note ?? "", /approximate/, p.name + " is " + Math.round(away) + " m from the nearest drawn relief site");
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
