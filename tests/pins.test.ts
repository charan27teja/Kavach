import assert from "node:assert/strict";
import { test } from "node:test";
// @ts-expect-error Browser code has no type file.
import { bundle } from "../public/pins.js";

type Level = "critical" | "urgent" | "standard";
const report = (id: string, lat: number, lng: number, more: { priority?: Level; people?: number | null; unitId?: string; status?: string } = {}) =>
  ({ point: { lat, lng }, item: { id, unitId: more.unitId, status: more.status ?? "delivered", outstanding: more.people === undefined ? 4 : more.people, report: { priority: more.priority ?? "urgent" } } });
type Pin = ReturnType<typeof report>;
type Packed = { single: Pin[]; groups: { of: Pin[]; level: Level; people: number; unknown: boolean; point: { lat: number; lng: number } }[] };
const street = Array.from({ length: 40 }, (_, i) => report("r" + i, 17.38 + i * 0.0002, 78.48));

test("pins that lie on top of each other become one, and nobody is lost", () => {
  const far: Packed = bundle(street, 12, ""), near: Packed = bundle(street, 18, "");
  assert.ok(far.groups.length >= 1 && far.groups.length + far.single.length < 8);
  assert.equal(far.single.length + far.groups.reduce((n, g) => n + g.of.length, 0), 40);
  assert.equal(far.single.reduce((n, r) => n + r.item.outstanding!, 0) + far.groups.reduce((n, g) => n + g.people, 0), 160);
  assert.equal(near.groups.length, 0);
});
test("a group shows its most urgent report and says when a headcount is missing", () => {
  const { groups }: Packed = bundle([report("a", 17.38, 78.48, { priority: "standard", people: 2 }), report("b", 17.38, 78.48, { priority: "critical", people: null }), report("c", 17.38, 78.48, { people: 3 }), report("d", 17.38, 78.48, { people: 1 })], 12, "");
  assert.deepEqual([groups.length, groups[0].level, groups[0].people, groups[0].unknown], [1, "critical", 6, true]);
});
test("a chosen report, one with a crew and three neighbours keep their own pins", () => {
  const all = [...street, report("mine", 17.38, 78.48, { unitId: "boat" }), report("done", 17.38, 78.48, { status: "rescued" })], { single }: Packed = bundle(all, 12, "r3");
  for (const id of ["mine", "done", "r3"]) assert.ok(single.some((r) => r.item.id === id), id);
  assert.equal((bundle(street.slice(0, 3), 12, "") as Packed).groups.length, 0);
});
