// A report can have several crews. Each part of the page that follows one crew gets the report as that crew sees it.
// The same sums as src/shared/crews.ts.
const busy = (i) => (i.runs ?? []).filter((r) => r.status !== "done");

/** Every crew that ever went, with its own people and progress. */
export const allRuns = (i) => i.runs ? i.runs.map((r, n) => ({ ...i, key: i.id + "/" + n + r.unitId, unitId: r.unitId, status: r.status === "done" ? "rescued" : r.status, rescued: r.rescued, outstanding: r.seats - r.rescued,
  accessBlocked: r.accessBlocked, lastPosition: r.lastPosition, report: { ...i.report, people: r.seats } })) : i.unitId ? [{ ...i, key: i.id }] : [];
/** The crews that are working on it now. */
export const runsOf = (i) => i.status === "rescued" ? [] : allRuns(i).filter((r) => r.status !== "rescued");
/** People who have no place on any crew yet. */
export const unseated = (i) => i.outstanding === null || i.status === "rescued" ? 0 : i.runs ? Math.max(0, i.outstanding - busy(i).reduce((n, r) => n + r.seats - r.rescued, 0)) : i.unitId ? 0 : i.outstanding;
