/**
 * Reports that would lie on top of each other become one pin, led by the most urgent. `gap` is in pixels at this zoom.
 * Up to three neighbours stay apart, and a chosen report or one with a crew always keeps its own pin on its exact place.
 */
export function bundle(reports, zoom, selected, gap = 64) {
  const world = 512 * 2 ** zoom, weight = { critical: 0, urgent: 1, standard: 2 }, cells = new Map(), single = [], groups = [];
  const spot = ({ lat, lng }) => { const s = Math.sin((lat * Math.PI) / 180); return [((lng + 180) / 360) * world, (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * world]; };
  for (const r of [...reports].sort((a, b) => weight[a.item.report.priority] - weight[b.item.report.priority])) {
    if (r.item.id === selected || r.item.unitId || r.item.status === "rescued") { single.push(r); continue; }
    const [x, y] = spot(r.point), cx = Math.floor(x / gap), cy = Math.floor(y / gap);
    let near = null, best = gap;
    for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const g of cells.get(cx + i + ":" + (cy + j)) ?? []) { const d = Math.hypot(g.x - x, g.y - y); if (d < best) { best = d; near = g; } }
    if (near) near.of.push(r);
    else { const g = { x, y, of: [r] }, key = cx + ":" + cy; groups.push(g); cells.set(key, [...(cells.get(key) ?? []), g]); }
  }
  const joined = groups.filter((g) => g.of.length > 3), mean = (list, k) => list.reduce((n, r) => n + r.point[k], 0) / list.length;
  return { single: [...single, ...groups.filter((g) => g.of.length < 4).flatMap((g) => g.of)],
    groups: joined.map(({ of }) => ({ of, point: { lat: mean(of, "lat"), lng: mean(of, "lng") }, level: of[0].item.report.priority,
      people: of.reduce((n, r) => n + (r.item.outstanding ?? 0), 0), unknown: of.some((r) => r.item.outstanding === null) })) };
}
