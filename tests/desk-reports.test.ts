import { test } from "node:test";
import assert from "node:assert/strict";
// @ts-expect-error Shared browser rules.
import { newReports } from "../public/command-alerts.js";
// @ts-expect-error Shared browser rules.
import { exerciseDesk, openByHazard } from "../public/test-meters.js";

const item = (id: string, priority: string, hazard = "flood", extra = {}) =>
  ({ id, status: "delivered", report: { region: "hyderabad", hazard, priority, clientReportId: id }, ...extra });
const madeUp = (i: { id: string }) => i.id.startsWith("test");

test("a resident is announced before any made-up report, and the most urgent one first", () => {
  const reports = [item("old", "critical"), item("test1", "critical"), item("r1", "standard"), item("r2", "critical", "fire"), item("test2", "urgent")];
  const ids = (known: string[]) => newReports(reports, new Set(known), madeUp).map((i: any) => i.id);
  assert.deepEqual(ids(["old"]), ["r2", "r1", "test1", "test2"], "another hazard still reaches the officer");
  assert.deepEqual(ids(["old", "r1", "r2"]), ["test1", "test2"]);
  assert.deepEqual(ids(reports.map((r) => r.id)), []);
});

test("open reports and people are counted for every hazard of one city, joined reports once", () => {
  const incidents = [item("a", "urgent", "flood", { outstanding: 4 }), item("b", "urgent", "flood", { outstanding: 4 }), item("c", "urgent", "earthquake", { outstanding: null }),
    item("d", "urgent", "earthquake", { status: "rescued" }), { ...item("e", "urgent"), report: { region: "surat", hazard: "flood" } }];
  assert.deepEqual(openByHazard({ incidents, links: [{ parent: "a", witness: "b" }] }, "hyderabad"), { flood: { reports: 1, waiting: 4 }, earthquake: { reports: 1, waiting: 0 } });
  assert.deepEqual(openByHazard({ incidents: [], links: [] }, "hyderabad"), {});
});

test("the main desk holds every hazard and every crew of one city, a hazard desk only its own", () => {
  const incidents = [item("a", "urgent"), item("c", "urgent", "earthquake", { unitId: "truck" }), { ...item("e", "urgent"), report: { region: "surat", hazard: "flood" } }];
  const units = [{ id: "boat", region: "hyderabad" }, { id: "truck", region: "hyderabad" }, { id: "far", region: "surat" }];
  const ids = (hazard: string | null) => { const d = exerciseDesk({ incidents, units, links: [] }, "hyderabad", hazard); return [d.incidents, d.units].map(l => l.map((x: { id: string }) => x.id)); };
  assert.deepEqual(ids(null), [["a", "c"], ["boat", "truck"]], "a busy crew stays visible beside its report");
  assert.deepEqual(ids("flood"), [["a"], ["boat"]]);
});
