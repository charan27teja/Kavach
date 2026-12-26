// The streets as a network: where they meet, what they are called, which way they run. It finds the quickest way for a
// vehicle, smooths it to the line a truck really drives, and works out turns, speeds and times.
// No page and no network in here, so it runs in a worker and in tests. Units: 1/4096 of a map tile at zoom 14, about 0.57 m.
export const ZOOM = 14, EXTENT = 4096;
const WORLD = 2 ** ZOOM * EXTENT, rad = Math.PI / 180;
export const project = ({ lat, lng }) => ({ x: ((lng + 180) / 360) * WORLD, y: ((1 - Math.asinh(Math.tan(lat * rad)) / Math.PI) / 2) * WORLD });
export const unproject = ({ x, y }) => ({ lng: (x / WORLD) * 360 - 180, lat: Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / WORLD))) / rad });
/** Metres in one unit at this latitude. */
export const unit = (lat) => (40075016.686 * Math.cos(lat * rad)) / WORLD;

// ---------- Map tiles ----------
/** Reads the wanted layers of a Mapbox vector tile. Lines only: that is all the streets need. */
export function readTile(bytes, wanted) {
  let at = 0;
  const text = new TextDecoder(), view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const varint = () => { let v = 0, k = 1, b; do { b = bytes[at++]; v += (b & 127) * k; k *= 128; } while (b > 127); return v; };
  const each = (end, fn) => { while (at < end) { const tag = varint(), type = tag & 7; if (!fn(tag >> 3, type)) { if (type === 0) varint(); else if (type === 1) at += 8; else if (type === 5) at += 4; else { const n = varint(); at += n; } } } }; // not "at += varint()": reading the length moves "at" itself
  const block = () => { const n = varint(); return at + n; };
  const out = {};
  each(bytes.length, (field) => {
    if (field !== 3) return false;
    const end = block(), start = at, layer = { keys: [], values: [], raw: [], extent: 4096 };
    let name = "";
    each(end, (f, type) => {
      if (f === 1 && type === 2) { const e = block(); name = text.decode(bytes.subarray(at, e)); at = e; return true; }
      if (f === 5) { layer.extent = varint(); return true; }
      return false;
    });
    if (!wanted.includes(name)) { at = end; return true; }
    at = start;
    each(end, (f) => {
      if (f === 2) { const e = block(); layer.raw.push([at, e]); at = e; return true; }
      if (f === 3) { const e = block(); layer.keys.push(text.decode(bytes.subarray(at, e))); at = e; return true; }
      if (f === 4) {
        const e = block();
        let v = null;
        each(e, (k) => {
          if (k === 1) { const s = block(); v = text.decode(bytes.subarray(at, s)); at = s; }
          else if (k === 2) { v = view.getFloat32(at, true); at += 4; }
          else if (k === 3) { v = view.getFloat64(at, true); at += 8; }
          else if (k === 6) { const n = varint(); v = n % 2 ? -(n + 1) / 2 : n / 2; }
          else v = varint();
          return true;
        });
        layer.values.push(v);
        return true;
      }
      return false;
    });
    out[name] = layer.raw.map(([a, e]) => {
      const props = {}, lines = [];
      let kind = 0;
      at = a;
      each(e, (f) => {
        if (f === 2) { const s = block(); while (at < s) props[layer.keys[varint()]] = layer.values[varint()]; return true; }
        if (f === 3) { kind = varint(); return true; }
        if (f !== 4) return false;
        const s = block();
        let x = 0, y = 0, line;
        while (at < s) {
          const c = varint(), n = c >> 3;
          if ((c & 7) === 7) continue;
          for (let i = 0; i < n; i++) {
            const u = varint(), w = varint();
            x += u % 2 ? -(u + 1) / 2 : u / 2;
            y += w % 2 ? -(w + 1) / 2 : w / 2;
            if ((c & 7) === 1) lines.push((line = [])); 
            line.push([(x * EXTENT) / layer.extent, (y * EXTENT) / layer.extent]);
          }
        }
        return true;
      });
      return { props, lines: kind === 2 ? lines : [] };
    });
    at = end;
    return true;
  });
  return out;
}
/** Cuts a line at the edge of its tile, so pieces from neighbouring tiles meet there and never overlap. */
export function clip(line, size = EXTENT) {
  const out = [], inside = ([x, y]) => x >= 0 && y >= 0 && x <= size && y <= size;
  let now = null;
  for (let i = 0; i < line.length; i++) {
    const p = line[i];
    if (i) {
      const q = line[i - 1], d = [p[0] - q[0], p[1] - q[1]];
      let a = 0, b = 1;
      for (const [v, s] of [[d[0], q[0]], [d[1], q[1]]]) {
        if (!v) { if (s < 0 || s > size) a = 2; continue; }
        const [m, n] = [(0 - s) / v, (size - s) / v];
        a = Math.max(a, Math.min(m, n));
        b = Math.min(b, Math.max(m, n));
      }
      if (a < b) {
        if (!now || a > 0) out.push((now = [[q[0] + d[0] * a, q[1] + d[1] * a]]));
        now.push([q[0] + d[0] * b, q[1] + d[1] * b]);
        if (b < 1) now = null;
      } else if (!inside(p)) now = null;
    }
  }
  return out.filter((l) => l.length > 1);
}

// Speeds in km/h for a heavy vehicle in Indian traffic, and how far left of the middle it keeps on a two-way street, in metres.
const roads = { motorway: [68, 3.4], trunk: [50, 3.2], primary: [42, 2.9], secondary: [37, 2.5], tertiary: [32, 2], minor: [23, 1.1], service: [13, 0.5], residential: [23, 1.1], living_street: [14, 0.8], unclassified: [26, 1.2], unknown: [20, 0.8], track: [9, 0] };
/** The streets of one tile as plain lines in world units. */
export function streetsOf(tile, tx, ty) {
  const out = [], names = [], ox = tx * EXTENT, oy = ty * EXTENT;
  const place = (l) => clip(l).map((line) => line.map(([x, y]) => [x + ox, y + oy]));
  for (const f of tile.transportation ?? []) {
    const p = f.props;
    if (!roads[p.class]) continue;
    for (const l of f.lines) for (const points of place(l)) out.push({ points, kind: p.class, oneway: Number(p.oneway) || 0, level: (Number(p.layer) || 0) * 10 + (p.brunnel === "bridge" ? 1 : p.brunnel === "tunnel" ? -1 : 0), bridge: p.brunnel === "bridge", ramp: !!p.ramp, shut: p.access === "no" });
  }
  for (const f of tile.segment ?? []) // the archive of the 3D city: lines only, for when there is no internet
    if (roads[f.props.kind]) for (const l of f.lines) for (const points of place(l)) out.push({ points, kind: f.props.kind, oneway: 0, level: f.props.bridge ? 1 : 0, bridge: !!f.props.bridge });
  for (const f of tile.transportation_name ?? []) {
    const name = f.props["name:en"] || f.props["name:latin"] || f.props.name || f.props.ref;
    if (name && roads[f.props.class]) for (const l of f.lines) for (const points of place(l)) names.push({ points, name: String(name).split(";")[0].trim(), kind: f.props.class });
  }
  return { lines: out, names };
}

// ---------- Network ----------
/** Joins the lines wherever they meet: at an end, or where two streets of the same level cross. */
export function network(lines) {
  const NEAR = 1.7, CELL = 96, nodes = [], bins = new Map(), cells = new Map(), segments = [];
  function node(x, y) {
    const i = Math.round(x / 4), j = Math.round(y / 4);
    let best = null, far = NEAR;
    for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) for (const n of bins.get(a * 1e8 + b) ?? []) { const d = Math.hypot(n.x - x, n.y - y); if (d < far) [far, best] = [d, n]; }
    if (best) return best;
    const n = { id: nodes.length, x, y, out: [] }, key = i * 1e8 + j;
    nodes.push(n);
    bins.has(key) ? bins.get(key).push(n) : bins.set(key, [n]);
    return n;
  }
  lines.forEach((line, k) => {
    const p = line.points;
    for (let i = 1; i < p.length; i++) {
      const [a, b] = [p[i - 1], p[i]];
      if (a[0] === b[0] && a[1] === b[1]) continue;
      const s = { k, a, b, first: i === 1, last: i === p.length - 1, cuts: [], i };
      segments.push(s);
      for (let x = Math.floor((Math.min(a[0], b[0]) - 2) / CELL); x <= Math.floor((Math.max(a[0], b[0]) + 2) / CELL); x++)
        for (let y = Math.floor((Math.min(a[1], b[1]) - 2) / CELL); y <= Math.floor((Math.max(a[1], b[1]) + 2) / CELL); y++) { const key = x * 1e7 + y; cells.has(key) ? cells.get(key).push(s) : cells.set(key, [s]); }
    }
  });
  /** Where p stands on a segment, if it touches it. */
  const touch = (p, s) => { const dx = s.b[0] - s.a[0], dy = s.b[1] - s.a[1], t = Math.max(0, Math.min(1, ((p[0] - s.a[0]) * dx + (p[1] - s.a[1]) * dy) / (dx * dx + dy * dy))); return Math.hypot(s.a[0] + dx * t - p[0], s.a[1] + dy * t - p[1]) < NEAR ? t : null; };
  for (const list of cells.values())
    for (let i = 0; i < list.length; i++)
      for (let j = i + 1; j < list.length; j++) {
        const [s, t] = [list[i], list[j]];
        if (s.k === t.k && Math.abs(s.i - t.i) < 2) continue;
        if (Math.min(s.a[0], s.b[0]) > Math.max(t.a[0], t.b[0]) + 2 || Math.min(t.a[0], t.b[0]) > Math.max(s.a[0], s.b[0]) + 2 || Math.min(s.a[1], s.b[1]) > Math.max(t.a[1], t.b[1]) + 2 || Math.min(t.a[1], t.b[1]) > Math.max(s.a[1], s.b[1]) + 2) continue;
        for (const [u, w] of [[s, t], [t, s]])
          for (const [end, p, at] of [[u.first, u.a, 0], [u.last, u.b, 1]]) {
            if (!end) continue;
            const k = touch(p, w);
            if (k === null) continue;
            const n = node(p[0], p[1]);
            u.cuts.push([at, n]);
            w.cuts.push([k, n]);
          }
        if (lines[s.k].level !== lines[t.k].level) continue;
        const dx = s.b[0] - s.a[0], dy = s.b[1] - s.a[1], ex = t.b[0] - t.a[0], ey = t.b[1] - t.a[1], cross = dx * ey - dy * ex;
        if (Math.abs(cross) < 1e-9) continue;
        const k = ((t.a[0] - s.a[0]) * ey - (t.a[1] - s.a[1]) * ex) / cross, m = ((t.a[0] - s.a[0]) * dy - (t.a[1] - s.a[1]) * dx) / cross, e = 0.02;
        if (k < -e || k > 1 + e || m < -e || m > 1 + e) continue;
        const n = node(s.a[0] + dx * k, s.a[1] + dy * k);
        s.cuts.push([Math.max(0, Math.min(1, k)), n]);
        t.cuts.push([Math.max(0, Math.min(1, m)), n]);
      }
  // Between two meeting points a street is one edge that keeps its bends.
  const edges = [];
  let from = null, points = [], at = -1;
  const close = (n) => {
    if (from && points.length) {
      const line = lines[at], shape = [[from.x, from.y], ...points.slice(1), [n.x, n.y]];
      let long = 0;
      for (let i = 1; i < shape.length; i++) long += Math.hypot(shape[i][0] - shape[i - 1][0], shape[i][1] - shape[i - 1][1]);
      if (from !== n || long > 12) {
        const e = { id: edges.length, a: from, b: n, shape, long, line };
        edges.push(e);
        from.out.push(e);
        n.out.push(e);
      }
    }
    from = n;
    points = [[n.x, n.y]];
  };
  for (const s of segments) {
    if (s.k !== at || s.first) { from = null; points = []; at = s.k; }
    if (s.first) close(node(s.a[0], s.a[1]));
    s.cuts.sort((a, b) => a[0] - b[0]);
    for (const [, n] of s.cuts) if (n !== from) close(n);
    if (s.last) { const n = node(s.b[0], s.b[1]); if (n !== from) close(n); } else points.push(s.b);
  }
  return { nodes, edges };
}

/** The spot on a street nearest to a point. Side lanes count a little further away than real streets. */
function nearest(net, p, reach) {
  let best = null, far = reach;
  for (const e of net.edges) {
    let gone = 0;
    for (let i = 1; i < e.shape.length; i++) {
      const [a, b] = [e.shape[i - 1], e.shape[i]], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy);
      if (l) {
        const t = Math.max(0, Math.min(1, ((p.x - a[0]) * dx + (p.y - a[1]) * dy) / (l * l))), x = a[0] + dx * t, y = a[1] + dy * t, d = Math.hypot(x - p.x, y - p.y) + (e.line.level ? 40 : 0) + (e.line.shut ? 60 : 0);
        if (d < far) [far, best] = [d, { e, x, y, gone: gone + l * t, i }];
      }
      gone += l;
    }
  }
  return best;
}
const bearing = (a, b) => Math.atan2(b[0] - a[0], a[1] - b[1]) / rad; // 0 is north, 90 is east
const swing = (a, b) => ((b - a + 540) % 360) - 180;
/** The direction of a line of points at its start or end, measured over a few metres so a tiny kink does not count. */
function lead(shape, end, over = 26) {
  const list = end ? [...shape].reverse() : shape;
  let gone = 0, q = list[1];
  for (let i = 1; i < list.length; i++) { q = list[i]; gone += Math.hypot(q[0] - list[i - 1][0], q[1] - list[i - 1][1]); if (gone > over) break; }
  return end ? bearing(q, list[0]) : bearing(list[0], q);
}

/** The quickest way from one point to another. Turns cost time and one-way streets are respected. Null when no street connects them. */
export function wayThrough(net, from, to, avoid = [], strict = true) {
  const a = nearest(net, from, 900), b = nearest(net, to, 900);
  if (!a || !b) return null;
  const size = unit(unproject(from).lat), closed = new Map(); // street -> how far along it is blocked
  for (const p of avoid) for (const e of net.edges) for (let i = 1, gone = 0; i < e.shape.length; i++) { const [q, r] = [e.shape[i - 1], e.shape[i]], dx = r[0] - q[0], dy = r[1] - q[1], t = Math.max(0, Math.min(1, ((p.x - q[0]) * dx + (p.y - q[1]) * dy) / (dx * dx + dy * dy || 1))); if (Math.hypot(q[0] + dx * t - p.x, q[1] + dy * t - p.y) * size < 16) closed.set(e, gone + t * Math.hypot(dx, dy)); gone += Math.hypot(dx, dy); }
  const pace = (e) => (roads[e.line.kind][0] / 3.6 / size) * (e.line.shut ? 0.25 : 1), top = 68 / 3.6 / size;
  const blocked = (e, u, v) => { const at = closed.get(e); return at !== undefined && at >= Math.min(u, v) && at <= Math.max(u, v); };
  const seconds = (e, u, v) => Math.abs(v - u) / pace(e) + (blocked(e, u, v) ? 900 : 0);
  const allowed = (e, forward) => !strict || !e.line.oneway || (e.line.oneway === 1) === forward;
  // A step is one street in one direction. Its key also says which way it is driven.
  const best = new Map(), heap = [], left = (n) => Math.hypot(n.x - b.x, n.y - b.y) / top;
  const push = (item) => { heap.push(item); for (let i = heap.length - 1; i; ) { const p = (i - 1) >> 1; if (heap[p].f <= heap[i].f) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], end = heap.pop(); if (heap.length) { heap[0] = end; for (let i = 0; ; ) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1].f < heap[c].f) c++; if (heap[i].f <= heap[c].f) break; [heap[c], heap[i]] = [heap[i], heap[c]]; i = c; } } return top; };
  const enter = (e, forward, g, back, part) => { const key = e.id * 2 + +forward; if (g >= (best.get(key) ?? Infinity)) return; best.set(key, g); const n = forward ? e.b : e.a; push({ e, forward, g, f: g + left(n), back, part, key }); };
  if (a.e === b.e && Math.abs(a.gone - b.gone) > 0.5 && allowed(a.e, b.gone > a.gone) && !blocked(a.e, a.gone, b.gone)) { const forward = b.gone > a.gone; return finish(a, b, [{ e: a.e, forward, from: a.gone, to: b.gone }]); }
  for (const forward of [true, false]) if (allowed(a.e, forward)) enter(a.e, forward, seconds(a.e, a.gone, forward ? a.e.long : 0), null, a.gone);
  let goal = null;
  while (heap.length) {
    const s = pop();
    if (s.end) { goal = s; break; }
    if (s.g > best.get(s.key)) continue;
    const n = s.forward ? s.e.b : s.e.a;
    const arrive = s.forward ? lead(s.e.shape, true) : lead([...s.e.shape].reverse(), true);
    for (const e of n.out)
      for (const forward of e.a === n && e.b === n ? [true, false] : [e.a === n]) {
        if (!allowed(e, forward)) continue;
        const turn = swing(arrive, forward ? lead(e.shape, false) : lead([...e.shape].reverse(), false)), hard = Math.abs(turn);
        if (e === s.e && n.out.length > 1) continue; // no turning on the spot, except at a dead end
        // India drives on the left, so a right turn crosses the traffic.
        const wait = hard > 150 ? 35 : hard > 35 ? (turn > 0 ? 7 : 3.5) : 0;
        if (e === b.e) { const g = s.g + wait + seconds(e, forward ? 0 : e.long, b.gone); push({ end: true, g, f: g, back: s, e, forward }); }
        enter(e, forward, s.g + wait + seconds(e, 0, e.long), s);
      }
  }
  if (!goal) return strict ? wayThrough(net, from, to, avoid, false) : null; // better against a one-way sign than not at all
  const legs = [];
  for (let s = goal; s; s = s.back) legs.unshift({ e: s.e, forward: s.forward, from: s.forward ? 0 : s.e.long, to: s.forward ? s.e.long : 0 });
  legs[0].from = a.gone;
  legs.at(-1).to = b.gone;
  return finish(a, b, legs);
  function finish(start, end, list) { return { start, end, legs: list, against: !strict }; }
}
/** The part of a street between two distances, in driving order. */
function piece({ e, from, to }) {
  const [lo, hi] = from < to ? [from, to] : [to, from], out = [];
  let gone = 0;
  const put = (p) => { const q = out.at(-1); if (!q || Math.hypot(q[0] - p[0], q[1] - p[1]) > 0.05) out.push(p); };
  for (let i = 1; i < e.shape.length; i++) {
    const [a, b] = [e.shape[i - 1], e.shape[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), at = (d) => [a[0] + ((b[0] - a[0]) * (d - gone)) / l, a[1] + ((b[1] - a[1]) * (d - gone)) / l];
    if (l && gone + l >= lo && gone <= hi) { put(gone < lo ? at(lo) : a); put(gone + l > hi ? at(hi) : b); }
    gone += l;
  }
  return from < to ? out : out.reverse();
}

// ---------- The trip ----------
const STEP = 2; // metres between two samples of a trip
const kindOf = (turn) => { const a = Math.abs(turn), side = turn < 0 ? "left" : "right"; return a > 155 ? "uturn" : a > 112 ? "sharp-" + side : a > 48 ? side : "slight-" + side; };
/** Turns a way through the network into a trip: the driven line every two metres, times, and the turns with street names. */
export function tripOf(way, names, from, to) {
  const size = unit(unproject(from).lat), raw = [], marks = [], turns = [];
  let long = 0;
  way.legs.forEach((leg, n) => {
    const shape = piece(leg), line = leg.e.line, [speed, side] = roads[line.kind];
    if (shape.length < 2) return;
    const last = way.legs[n - 1];
    if (last && raw.length) {
      const joint = leg.forward ? leg.e.a : leg.e.b, before = lead(piece(last), true, 30), after = lead(shape, false, 30), turn = swing(before, after);
      const others = joint.out.filter((e) => e !== leg.e && e !== last.e && e.line.kind !== "service").length;
      turns.push({ at: long, turn, others, kind: line.kind, ramp: line.ramp, before: last.e.line, line });
    }
    for (let i = raw.length ? 1 : 0; i < shape.length; i++) {
      if (raw.length) long += Math.hypot(shape[i][0] - raw.at(-1)[0], shape[i][1] - raw.at(-1)[1]) * size;
      raw.push([...shape[i], long]);
    }
    marks.push({ until: long, speed, side: line.oneway ? 0 : side, bridge: line.bridge, name: nameOf(shape, line, names), kind: line.kind });
  });
  if (raw.length < 2 || long < 1) return null;
  // One sample every two metres, moved to the left half of a two-way street, with corners as round as a truck drives them.
  const count = Math.max(2, Math.round(long / STEP) + 1), gap = long / (count - 1), xs = new Float64Array(count), ys = new Float64Array(count), limit = new Float32Array(count), bridge = new Uint8Array(count), side = new Float32Array(count);
  for (let i = 0, k = 1, m = 0; i < count; i++) {
    const d = Math.min(long, i * gap);
    while (k < raw.length - 1 && raw[k][2] < d) k++;
    while (m < marks.length - 1 && marks[m].until < d) m++;
    const [a, b] = [raw[k - 1], raw[k]], t = b[2] > a[2] ? (d - a[2]) / (b[2] - a[2]) : 0;
    xs[i] = a[0] + (b[0] - a[0]) * t;
    ys[i] = a[1] + (b[1] - a[1]) * t;
    limit[i] = marks[m].speed / 3.6;
    side[i] = marks[m].side;
    bridge[i] = +marks[m].bridge;
  }
  const soft = (list, reach, passes) => { let now = list; for (let p = 0; p < passes; p++) { const next = new Float64Array(count); for (let i = 0; i < count; i++) { const r = Math.min(reach, i, count - 1 - i); let s = 0; for (let j = -r; j <= r; j++) s += now[i + j]; next[i] = s / (2 * r + 1); } now = next; } return now; };
  const sides = soft(side, 6, 2), cx = soft(xs, 2, 2), cy = soft(ys, 2, 2), lx = new Float64Array(count), ly = new Float64Array(count);
  for (let i = 0; i < count; i++) { const p = Math.max(0, i - 2), q = Math.min(count - 1, i + 2), dx = cx[q] - cx[p], dy = cy[q] - cy[p], l = Math.hypot(dx, dy) || 1, off = sides[i] / size; lx[i] = xs[i] + (dy / l) * off; ly[i] = ys[i] - (dx / l) * off; }
  const px = soft(lx, 2, 3), py = soft(ly, 2, 3);
  // How fast: never above the limit, slow in bends, and no harder on the pedals than a loaded truck can.
  const pace = new Float32Array(count), s = new Float32Array(count), time = new Float32Array(count);
  for (let i = 1; i < count; i++) s[i] = s[i - 1] + Math.hypot(px[i] - px[i - 1], py[i] - py[i - 1]) * size;
  for (let i = 0; i < count; i++) {
    const p = Math.max(0, i - 4), q = Math.min(count - 1, i + 4), bend = Math.abs(swing(bearing([px[p], py[p]], [px[i], py[i]]), bearing([px[i], py[i]], [px[q], py[q]]))) * rad, over = (s[q] - s[p]) / 2 || 1;
    pace[i] = p === i || q === i ? limit[i] : Math.min(limit[i], Math.max(2.4, Math.sqrt((1.9 * over) / Math.max(0.0005, bend))));
  }
  pace[0] = pace[count - 1] = 1.2;
  for (let i = 1; i < count; i++) pace[i] = Math.min(pace[i], Math.sqrt(pace[i - 1] ** 2 + 2 * 1.3 * (s[i] - s[i - 1])));
  for (let i = count - 2; i >= 0; i--) pace[i] = Math.min(pace[i], Math.sqrt(pace[i + 1] ** 2 + 2 * 1.7 * (s[i + 1] - s[i])));
  for (let i = 1; i < count; i++) time[i] = time[i - 1] + (2 * (s[i] - s[i - 1])) / (pace[i] + pace[i - 1]);
  const lng = new Float64Array(count), lat = new Float64Array(count);
  for (let i = 0; i < count; i++) { const p = unproject({ x: px[i], y: py[i] }); lng[i] = p.lng; lat[i] = p.lat; }
  const total = s[count - 1], ratio = total / long;
  return { lng, lat, s, time, bridge, total, seconds: time[count - 1], steps: directions(turns, marks, long).map((t) => ({ ...t, at: t.at * ratio })), start: marks.find((m) => m.name)?.name ?? "", gap: { from: Math.hypot(xs[0] - from.x, ys[0] - from.y) * size, to: Math.hypot(xs[count - 1] - to.x, ys[count - 1] - to.y) * size }, against: way.against };
}
/** The name of a street, from the name lines that lie on it. */
function nameOf(shape, line, names) {
  const m = shape[Math.floor(shape.length / 2)], k = shape[Math.max(0, Math.floor(shape.length / 2) - 1)], mid = shape.length > 2 ? m : [(shape[0][0] + shape[1][0]) / 2, (shape[0][1] + shape[1][1]) / 2], way = bearing(k === m ? shape[0] : k, k === m ? shape[1] : m);
  let best = "", far = 9;
  for (const n of names) for (let i = 1; i < n.points.length; i++) {
    const [a, b] = [n.points[i - 1], n.points[i]], dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy;
    if (!l || Math.min(a[0], b[0]) > mid[0] + 9 || Math.max(a[0], b[0]) < mid[0] - 9 || Math.min(a[1], b[1]) > mid[1] + 9 || Math.max(a[1], b[1]) < mid[1] - 9) continue;
    const t = Math.max(0, Math.min(1, ((mid[0] - a[0]) * dx + (mid[1] - a[1]) * dy) / l)), d = Math.hypot(a[0] + dx * t - mid[0], a[1] + dy * t - mid[1]) + (n.kind === line.kind ? 0 : 4), turn = Math.abs(swing(way, bearing(a, b)));
    if (d < far && (turn < 30 || turn > 150)) [far, best] = [d, n.name];
  }
  return best;
}
/** Which of the joints a driver has to be told about. */
function directions(turns, marks, long) {
  const out = [];
  for (const t of turns) {
    const hard = Math.abs(t.turn), next = marks.find((m) => m.until > t.at + 1)?.name ?? "";
    if (hard < 24 || (!t.others && hard < 62)) continue; // the street only bends
    const last = out.at(-1);
    // Two turns within a few metres are one move for the driver, for example across the gap of a divided road.
    if (last && t.at - last.at < 26) { const both = last.turn + t.turn; if (Math.abs(both) < 24) { out.pop(); continue; } Object.assign(last, { turn: both, kind: kindOf(both), name: next }); continue; }
    out.push({ at: t.at, turn: t.turn, kind: kindOf(t.turn), name: next });
  }
  return [...out.map((o) => ({ at: o.at, kind: o.kind, turn: Math.round(o.turn), name: o.name || marks.find((m) => m.until > o.at + 40)?.name || "" })), { at: long, kind: "arrive", turn: 0, name: "" }];
}

/** Everything at once: lines in, trip out. */
export function planTrip({ lines, names }, from, to, avoid = []) {
  const a = project(from), b = project(to), way = wayThrough(network(lines), a, b, avoid.map(project));
  return way && tripOf(way, names, a, b);
}

// ---------- Reading a trip ----------
/** The index and share of the sample at a distance or a time. */
function find(list, v) {
  let lo = 0, hi = list.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (list[m] <= v) lo = m; else hi = m; }
  const d = list[hi] - list[lo];
  return [lo, d > 0 ? Math.max(0, Math.min(1, (v - list[lo]) / d)) : 0];
}
const mix = (list, [i, k]) => list[i] + ((list[i + 1] ?? list[i]) - list[i]) * k;
export const pointAt = (trip, s) => { const at = find(trip.s, s); return { lat: mix(trip.lat, at), lng: mix(trip.lng, at) }; };
export const timeAt = (trip, s) => mix(trip.time, find(trip.s, s));
export const metresAt = (trip, time) => mix(trip.s, find(trip.time, time));
/** The direction of travel in degrees, measured between two axles, so a long vehicle swings through a corner. */
export function headingAt(trip, s, axle = 4) {
  const a = pointAt(trip, Math.max(0, s - axle)), b = pointAt(trip, Math.min(trip.total, s + 0.6));
  if (s < 0.5) { const c = pointAt(trip, Math.min(trip.total, axle)); return Math.atan2((c.lng - a.lng) * Math.cos(a.lat * rad), c.lat - a.lat) / rad; }
  return Math.atan2((b.lng - a.lng) * Math.cos(a.lat * rad), b.lat - a.lat) / rad;
}
/** How far along the trip a reported position is, and how many metres beside it. Looks near `around` first, so a street driven twice is not confused. */
export function locate(trip, p, around = null) {
  const kx = 111320 * Math.cos(p.lat * rad), ky = 110574;
  let best = 0, far = Infinity;
  for (let i = 1; i < trip.s.length; i++) {
    const ax = (trip.lng[i - 1] - p.lng) * kx, ay = (trip.lat[i - 1] - p.lat) * ky, dx = (trip.lng[i] - p.lng) * kx - ax, dy = (trip.lat[i] - p.lat) * ky - ay, t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1))), s = trip.s[i - 1] + (trip.s[i] - trip.s[i - 1]) * t;
    const d = Math.hypot(ax + dx * t, ay + dy * t), cost = d + (around === null ? 0 : Math.max(0, Math.abs(s - around) - 300) * 0.05);
    if (cost < far) [far, best] = [cost, { s, off: d }];
  }
  return best;
}
/** The next turn after a distance, how far it is, and the one after it. */
export function ahead(trip, s) {
  const i = trip.steps.findIndex((t) => t.at > s + 1), step = trip.steps[i] ?? trip.steps.at(-1);
  return { step, metres: Math.max(0, step.at - s), then: trip.steps[i + 1] ?? null };
}
const plain = { uturn: "Make a U-turn", left: "Turn left", right: "Turn right", "slight-left": "Keep left", "slight-right": "Keep right", "sharp-left": "Turn sharp left", "sharp-right": "Turn sharp right", arrive: "Arrive" };
export const words = (step) => plain[step.kind] ?? "Go straight";
/** A trip straight across, for when no street is known. It never looks like a road: the map draws it dotted. */
export function straight(from, to) {
  const a = project(from), b = project(to), total = Math.max(1, Math.hypot(b.x - a.x, b.y - a.y) * unit(from.lat)), n = Math.max(2, Math.ceil(total / 25) + 1), make = (Type, at) => Type.from({ length: n }, (_, i) => at(i / (n - 1))), over = (k) => unproject({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
  return { lng: make(Float64Array, (k) => over(k).lng), lat: make(Float64Array, (k) => over(k).lat), s: make(Float32Array, (k) => k * total), time: make(Float32Array, (k) => (k * total) / 7), bridge: new Uint8Array(n), total, seconds: total / 7, steps: [{ at: total, kind: "arrive", turn: 0, name: "" }], start: "", gap: { from: 0, to: 0 }, against: false, straight: true };
}
/** Metres between two places. */
export const metres = (a, b) => Math.hypot((a.lng - b.lng) * 111320 * Math.cos(((a.lat + b.lat) / 2) * rad), (a.lat - b.lat) * 110574);
