import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";

// Some places are laid out by hand, scripts/hyderabad/campus/*.json. Nothing there may stand in anything else.
type Point = [number, number];
type Plan = {
  id: string; landmarks: string[]; open: string[]; at: Point; turn: number; ring: Point[]; estates: Point[][];
  villas?: [number, number, number][]; trees: [number, number, number, number, number][]; shrubs: [number, number, number][];
  parked: [number, number, number, number][]; stalls?: [number, number, number, number, number, number, number][];
  grounds: { kind: string; ring: Point[] }[];
};
type Part = { model: string; lng: number; lat: number; turn?: number };
// @ts-ignore The browser module has no types.
const { landmarks } = (await import("../public/atlas/landmarks.js")) as { landmarks: (Part & { id: string; parts?: Part[] })[] };
const folder = "scripts/hyderabad/campus/";
const plans = readdirSync(folder).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(readFileSync(folder + f, "utf8")) as Plan);
const outlines = JSON.parse(readFileSync("scripts/hyderabad/models/plans.json", "utf8")) as Record<string, Point[][]>;
/** Length and width of what is parked, by kind, as in campus/kit.mjs. */
const SIZES: Record<number, Point> = { 0: [3.9, 1.8], 1: [4.5, 1.9], 2: [4.6, 2], 3: [2.7, 1.4], 4: [1.9, 0.8], 5: [4.6, 1.9], 6: [2.1, 0.9] };
const KINDS = ["earth", "sand", "turf", "lawn", "dry", "concrete", "setts", "brick", "asphalt", "wild"];

type Shape = { name: string; ring: Point[]; box: [number, number, number, number] };
const shape = (name: string, ring: Point[]): Shape => {
  const x = ring.map((p) => p[0]), z = ring.map((p) => p[1]);
  return { name, ring, box: [Math.min(...x), Math.min(...z), Math.max(...x), Math.max(...z)] };
};
const near = (a: Shape, b: Shape, room = 0) => a.box[0] < b.box[2] + room && b.box[0] < a.box[2] + room && a.box[1] < b.box[3] + room && b.box[1] < a.box[3] + room;
const around = (s: Shape, x: number, z: number, room: number) => x > s.box[0] - room && x < s.box[2] + room && z > s.box[1] - room && z < s.box[3] + room;
const turned = (x: number, z: number, turn: number, ring: Point[]): Point[] => {
  const c = Math.cos(turn), s = Math.sin(turn);
  return ring.map(([a, b]) => [x + a * c + b * s, z - a * s + b * c]);
};
const rectangle = (x: number, z: number, turn: number, wide: number, long: number) =>
  turned(x, z, turn, [[-wide / 2, -long / 2], [wide / 2, -long / 2], [wide / 2, long / 2], [-wide / 2, long / 2]]);
const inside = (ring: Point[], x: number, z: number) => {
  let hit = false;
  ring.forEach(([a, b], i) => {
    const [c, d] = ring.at(i - 1)!;
    if (b > z !== d > z && x < ((c - a) * (z - b)) / (d - b) + a) hit = !hit;
  });
  return hit;
};
/** Metres to an outline, negative inside. */
const gap = (ring: Point[], x: number, z: number) => {
  let best = Infinity;
  ring.forEach(([a, b], i) => {
    const [c, d] = ring[(i + 1) % ring.length]!, l = (c - a) ** 2 + (d - b) ** 2;
    const t = l ? Math.max(0, Math.min(1, ((x - a) * (c - a) + (z - b) * (d - b)) / l)) : 0;
    best = Math.min(best, Math.hypot(x - a - (c - a) * t, z - b - (d - b) * t));
  });
  return inside(ring, x, z) ? -best : best;
};
/** How deep two outlines stand in each other, from corners and points along the sides. */
const overlap = (p: Shape, q: Shape) => {
  if (!near(p, q)) return 0;
  let deep = 0;
  for (const [a, b] of [[p, q], [q, p]] as const)
    a.ring.forEach(([x, z], i) => {
      const [u, v] = a.ring[(i + 1) % a.ring.length]!, n = Math.max(1, Math.ceil(Math.hypot(u - x, v - z) / 1.5));
      for (let k = 0; k < n; k++) {
        const s = x + ((u - x) * k) / n, t = z + ((v - z) * k) / n;
        if (around(b, s, t, 0)) deep = Math.max(deep, -gap(b.ring, s, t));
      }
    });
  return deep;
};

test("the hand-made plans are complete", () => {
  assert.ok(plans.some((p) => p.id === "snist"));
  for (const p of plans) {
    assert.ok(p.ring.length > 2, p.id);
    for (const g of p.grounds) assert.ok(KINDS.includes(g.kind), `${p.id}: unknown surface ${g.kind}`);
    for (const id of p.landmarks) assert.ok(landmarks.some((l) => l.id === id), `${p.id}: no landmark ${id}`);
  }
  assert.equal(plans.find((p) => p.id === "snist")!.villas!.length, 83);
  assert.ok(plans.find((p) => p.id === "snist")!.trees.length > 600);
});

for (const plan of plans) {
  const east = Math.cos((plan.at[1] * Math.PI) / 180) * 111_320, south = 110_650;
  const parts = landmarks.filter((l) => plan.landmarks.includes(l.id)).flatMap((l) => l.parts ?? [{ ...l, model: l.model ?? l.id }]).filter((p) => !plan.open.includes(p.model));
  const solid = [
    ...parts.flatMap((p, i) => (outlines[p.model] ?? []).map((ring) => ({ part: i, ...shape(p.model, turned((p.lng - plan.at[0]) * east, (plan.at[1] - p.lat) * south, p.turn ?? 0, ring)) }))),
    ...(plan.villas ?? []).map(([x, z], i) => ({ part: 1000 + i, ...shape("villa", rectangle(x, z, plan.turn, 10, 7.4)) })),
  ];
  const things = [
    ...plan.parked.map(([x, z, turn, kind]) => ({ x, z, ...shape("vehicle", rectangle(x, z, turn, SIZES[kind]![1], SIZES[kind]![0])) })),
    ...(plan.stalls ?? []).map(([x, z, turn, w, d]) => ({ x, z, ...shape("stall", rectangle(x, z, turn, w, d)) })),
  ];

  test(`${plan.id}: buildings do not stand in each other`, () => {
    for (const p of parts) assert.ok(outlines[p.model], `${p.model} has no outline`);
    const met: string[] = [];
    solid.forEach((a, i) => solid.slice(i + 1).forEach((b) => {
      const deep = a.part === b.part ? 0 : overlap(a, b);
      if (deep > 0.35) met.push(`${a.name} and ${b.name}: ${deep.toFixed(1)} m near ${a.ring[0]!.map(Math.round)}`);
    }));
    assert.deepEqual(met, []);
  });

  test(`${plan.id}: trees stand clear of walls, lanes and each other`, () => {
    const paved = plan.id === "snist" ? plan.grounds.filter((g) => g.kind === "concrete") : [];
    const wrong: string[] = [];
    plan.trees.forEach(([x, z, , reach, kind], i) => {
      const need = kind === 2 ? 0.6 : 0.5 * reach;
      for (const s of solid) if (around(s, x, z, need) && gap(s.ring, x, z) < need) wrong.push(`tree ${x}, ${z} at ${s.name}`);
      if (paved.some((g) => inside(g.ring, x, z))) wrong.push(`tree ${x}, ${z} on a lane`);
      for (const [u, v, , other] of plan.trees.slice(i + 1)) if (Math.hypot(u - x, v - z) < 0.49 * (reach + other)) wrong.push(`trees ${x}, ${z} and ${u}, ${v}`);
    });
    assert.deepEqual(wrong, []);
  });

  test(`${plan.id}: vehicles, stalls and plants stand free`, () => {
    const wrong: string[] = [];
    things.forEach((c, i) => {
      for (const s of solid) if (overlap(c, s) > 0.05) wrong.push(`${c.name} ${c.x}, ${c.z} in ${s.name}`);
      for (const d of things.slice(i + 1)) if (overlap(c, d) > 0.05) wrong.push(`${c.name} ${c.x}, ${c.z} and ${d.name} ${d.x}, ${d.z}`);
      for (const [x, z] of plan.trees) if (around(c, x, z, 0.3) && gap(c.ring, x, z) < 0.3) wrong.push(`${c.name} ${c.x}, ${c.z} at a tree`);
    });
    for (const [x, z] of plan.shrubs) for (const s of solid) if (around(s, x, z, 0.6) && gap(s.ring, x, z) < 0.6) wrong.push(`shrub ${x}, ${z} in ${s.name}`);
    assert.deepEqual(wrong, []);
  });
}
