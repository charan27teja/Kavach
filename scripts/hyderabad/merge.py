"""One set of buildings from three surveys, after register.py has laid them on each other.

OpenStreetMap  drawn by hand: names, floors and good corners, but gaps, and some plots drawn as one block
Google         nearly every roof up to 2023, at its measured size
Microsoft      a second detection from other pictures, used as a witness and for roofs Google missed

1. Drawn outlines that share a wrong frame move onto the satellite roofs of the same shape.
2. Where all three show a building, a hand-drawn outline that disagrees with two agreeing satellites takes the
   satellite outline and keeps its name and floors.
3. A hand-drawn plot or campus with separate roofs inside takes those roofs.
4. A nameless hand-drawn outline goes when no satellite and no height map ever saw it.
5. A hand-drawn outline and a satellite roof of like size that only half meet are one building. It is drawn once.
6. Every satellite roof without a hand-drawn counterpart joins, if a second source or its confidence supports it.

7. The hand-checked corrections in fixes/*.json come last, file by file. Each has a place, an action and a reason.
   clear    drops everything whose middle lies in a ring, such as the sheds of a building site
   outline  adds an outline or replaces those it covers, with name, floors and a checked height where given
   height   sets a height    drop  removes the outline at the place

Writes tmp/m-{x}-{y}, vector tiles with the fields of the Overture ones in tmp/b-{x}-{y}. KAVACH_MERGED names another
folder for a trial.
"""

import collections, functools, gzip, json, math, os, pathlib, pickle, sys
import numpy as np
import shapely
from shapely import STRtree
from mapbox_vector_tile.Mapbox.vector_tile_pb2 import tile
from register import X0, X1, Y0, Y1, satellite, shift
from reconcile import SIZE, attributes, encode, metres, polygons, roads, shape

MARGIN = 900  # pixels around a tile in which neighbours are weighed, so that both tiles decide alike
KEEP = ("id", "@name", "class", "subtype", "height", "num_floors", "sources")


@functools.lru_cache(maxsize=80)
def drawn(x, y):
    """Hand-drawn buildings of one Overture tile, and the record that Overture gave each Google outline.
    Reading a tile takes over a second, so the result is kept in tmp/sat/drawn."""
    kept, path = pathlib.Path(f"tmp/sat/drawn/{x}-{y}"), pathlib.Path(f"tmp/b-{x}-{y}")
    if kept.exists():
        rows, wkb, known = pickle.loads(kept.read_bytes())
        return rows, shapely.from_wkb(np.array(wkb, object)), known
    rows, wkb, known = [], [], {}
    raw = tile.FromString(gzip.decompress(path.read_bytes())) if path.exists() and path.stat().st_size else tile()
    for layer in raw.layers:
        if layer.name != "building":
            continue
        for f, a in attributes(layer):
            if a.get("@geometry_source") == "OpenStreetMap":
                if not a.get("is_underground") and len(f.geometry) >= 8:
                    g = shape(f)
                    if g.area:
                        rows.append({k: a[k] for k in KEEP if a.get(k)})
                        wkb.append(shapely.to_wkb(g))
            elif a.get("@geometry_source", "").startswith("Google"):
                for s in json.loads(a.get("sources") or "[]"):
                    if s.get("provider") == "google":
                        known[s["record_id"]] = a["id"]
    kept.parent.mkdir(exist_ok=True)
    kept.write_bytes(pickle.dumps((rows, wkb, known)))
    return rows, shapely.from_wkb(np.array(wkb, object)), known


@functools.lru_cache(maxsize=60)
def seen(source, x, y):
    """Satellite outlines of one tile on the frame of the street map."""
    g, about, ids = satellite(source, x, y, names=True)
    if len(g):
        move = shift(source, x, y, shapely.get_coordinates(shapely.centroid(g))) / metres(y)
        g = shapely.set_coordinates(g, shapely.get_coordinates(g) + np.repeat(move, shapely.get_num_coordinates(g), 0))
    return g, about, ids


def around(x, y):
    """Everything in and near one tile, in its pixels."""
    near = lambda b: (b[:, 2] > -MARGIN) & (b[:, 3] > -MARGIN) & (b[:, 0] < SIZE + MARGIN) & (b[:, 1] < SIZE + MARGIN)
    core = shapely.box(0, 0, SIZE, SIZE)
    mapped, close, known, sets = {}, set(), {}, {}
    for source in ("google", "microsoft"):
        shapes, about, ids = [], [], []
        for i in (-1, 0, 1):
            for j in (-1, 0, 1):
                g, e, names = seen(source, x + i, y + j)
                if not len(g):
                    continue
                pick = np.flatnonzero(near(shapely.bounds(g) + [i * SIZE, j * SIZE, i * SIZE, j * SIZE]))
                if len(pick):
                    shapes.append(shapely.transform(g[pick], lambda p: p + [i * SIZE, j * SIZE]))
                    about.append(e[pick])
                    ids += [names[q] for q in pick]
        sets[source] = (np.concatenate(shapes), np.concatenate(about), ids) if shapes else (np.zeros(0, object), np.zeros((0, 2)), [])
    for i in (-1, 0, 1):
        for j in (-1, 0, 1):
            rows, shapes, names = drawn(x + i, y + j)
            known.update(names)
            if not rows:
                continue
            b = shapely.bounds(shapes)
            step = [i * SIZE, j * SIZE]
            # A tile holds a building only up to its own margin, so the pieces join here.
            crosses = (b[:, 0] < 0) | (b[:, 1] < 0) | (b[:, 2] > SIZE) | (b[:, 3] > SIZE)
            close.update(rows[n]["id"] for n in np.flatnonzero(near(b + step * 2)))
            for n in np.flatnonzero(crosses | near(b + step * 2)):
                g = shapes[n].intersection(core) if crosses[n] else shapes[n]
                if g.area:
                    mapped.setdefault(rows[n]["id"], (rows[n], []))[1].append(shapely.transform(g, lambda p: p + step))
    ids = [i for i in mapped if i in close]
    shapes = np.array([v[1][0] if len(v[1]) == 1 else shapely.union_all(v[1], grid_size=0.01) for v in map(mapped.get, ids)], object)
    return ids, [mapped[i][0] for i in ids], shapes, sets["google"], sets["microsoft"], known


def overlap(a, b):
    """Pairs that overlap, with the shared area and its share of the union."""
    if not len(a) or not len(b):
        return np.zeros(0, int), np.zeros(0, int), np.zeros(0), np.zeros(0)
    i, j = STRtree(b).query(a, predicate="intersects")
    o = shapely.area(shapely.intersection(a[i], b[j]))
    return i, j, o, o / np.maximum(shapely.area(a[i]) + shapely.area(b[j]) - o, 1e-9)


def partner(n, i, j, iou):
    """Best match of each of n outlines."""
    who, best = np.full(n, -1), np.zeros(n)
    for m in np.argsort(iou, kind="stable"):
        who[i[m]], best[i[m]] = j[m], iou[m]
    return who, best


def fullness(g):
    """Share of the tightest rectangle that an outline fills."""
    return shapely.area(g) / np.maximum(shapely.area(shapely.minimum_rotated_rectangle(g)), 1e-9)


def edited(a):
    at = a.get("sources", "").find('"update_time":"')
    return a["sources"][at + 15 : at + 22] if at >= 0 else ""


def on_rails(shapes, x, y, k):
    """Parked trains and footbridges: narrow outlines along a track or across several."""
    tracks = np.array([p for _, cls, parts, _ in roads(x, y, spans={}, moved=False) if cls == "rail" for p in parts], object)
    out = np.zeros(len(shapes), bool)
    if not len(tracks):
        return out
    i, j = STRtree(tracks).query(shapes, predicate="intersects")
    inside = np.bincount(i, shapely.length(shapely.intersection(shapes[i], tracks[j])), len(shapes)) * k
    crossed = np.bincount(i, minlength=len(shapes))
    for a in np.flatnonzero(crossed):
        c = shapely.get_coordinates(shapely.minimum_rotated_rectangle(shapes[a]))
        if len(c) > 3:
            short, long = sorted(np.hypot(*(c[1:3] - c[:2]).T) * k)
            out[a] = short < 9 and (inside[a] > 0.5 * long or crossed[a] >= 2)
    return out


def reframe(mapped, tags, google, k):
    """Metres to add to every drawn outline.

    Some mappers traced a neighbourhood from a picture that lies metres off the streets, like the Sreenidhi
    campus and the houses beside it, 4.5 m too far south. Drawn outlines there stand off the satellite roofs of
    the same shape by the same amount, so the nearest dozen such pairs show it.
    """
    out = np.zeros((len(mapped), 2))
    if len(mapped) < 4 or not len(google):
        return out
    here, there = shapely.get_coordinates(shapely.centroid(mapped)), shapely.get_coordinates(shapely.centroid(google))
    a, b = shapely.area(mapped), shapely.area(google)
    i, j = STRtree(shapely.points(there)).query(shapely.points(here), predicate="dwithin", distance=11 / k)
    like = (a[i] > 0.7 * b[j]) & (a[i] < 1.43 * b[j]) & (a[i] * k * k < 4000)
    i, j = i[like], j[like]
    if not len(i):
        return out
    off = here[i] - there[j]
    laid = shapely.set_coordinates(google[j].copy(), shapely.get_coordinates(google[j]) + np.repeat(off, shapely.get_num_coordinates(google[j]), 0))
    o = shapely.area(shapely.intersection(laid, mapped[i]))
    same = o / (a[i] + b[j] - o) > 0.7
    i, off = i[same], off[same]
    single = np.bincount(i, minlength=len(mapped))[i] == 1
    i, off = i[single], off[single] * k
    if len(i) < 4:
        return out
    month = np.array([edited(t) for t in tags])
    who, near = STRtree(shapely.points(here[i])).query(shapely.points(here), predicate="dwithin", distance=260 / k)
    order = np.argsort(who, kind="stable")
    who, near = who[order], near[order]
    for rows in np.split(near, np.flatnonzero(np.diff(who)) + 1) if len(who) else []:
        t = who[0]
        who = who[len(rows):]
        own = rows[month[i[rows]] == month[t]]
        rows = own if len(own) >= 3 else rows
        if len(rows) < 4:
            continue
        rows = rows[np.argsort(np.hypot(*(here[i[rows]] - here[t]).T), kind="stable")[:12]]
        middle = np.median(off[rows], 0)
        if np.hypot(*middle) > 2.5 and np.median(np.hypot(*(off[rows] - middle).T)) < 2.2:
            out[t] = -middle
    return out


@functools.lru_cache(maxsize=1)
def scene():
    import rasterio

    with rasterio.open("tmp/bands.tif") as f:
        return f.read(), f.transform


def bare(x, y, shapes):
    """Whether the Sentinel-2 scene of 13 December 2026 shows a bright spot without plants at each outline."""
    from massing import corners

    c = shapely.get_coordinates(shapely.point_on_surface(shapes))
    p, u, v = corners(x, y, drawn=True)
    # The scene lies about 3 m north of the street map, as the height map does.
    east, north = p[0] + c[:, 0] * u[0] + c[:, 1] * v[0], p[1] + c[:, 0] * u[1] + c[:, 1] * v[1] + 3
    a, t = scene()
    row, col = ((t.f - north) / -t.e).astype(int), ((east - t.c) / t.a).astype(int)
    green, red, infrared = a[:, np.clip(row, 0, a.shape[1] - 1), np.clip(col, 0, a.shape[2] - 1)].astype(float)
    return ((infrared - red) / (infrared + red + 1) < 0.2) & (green >= 1100)


def merge(x, y):
    from massing import readings

    k = metres(y)
    count = collections.Counter()
    ids, tags, mapped, (google, about, gid), (micro, _, mid), known = around(x, y)
    home = lambda g: ((c := shapely.get_coordinates(shapely.centroid(g))) >= 0).all(1) & (c < SIZE).all(1)
    if len(google):
        look = readings(x, y, google)
        ours = home(google)
        i, j, o, iou = overlap(google, micro)
        gm, gm_iou = partner(len(google), i, j, iou)
        witness = np.bincount(i, o, len(google)) / shapely.area(google)
        size = shapely.area(google) * k * k
        # A weak detection needs a second source: Microsoft's outline or the 2023 map of buildings.
        # What was built after 2023 is not on that map. Bare bright ground today supports the detection as well.
        now = (size >= 30) & (look[:, 5] < 40) & bare(x, y, google)
        fair = now | (about[:, 1] >= 0.75) | (witness > 0.3) | (look[:, 5] >= 30)
        # An empty reading means a cleared site. The 4 m map misses small lone houses, so a sure detection of one stays.
        fair &= ~((look[:, 5] < 12) & (look[:, 1] < 2) & (witness < 0.2) & ((about[:, 1] < 0.8) | (size > 60)) & ~now)
        fair &= size >= 7
        # A doubtful roof in a row of like roofs is one of them.
        doubt = np.flatnonzero(~fair & (size >= 30) & (about[:, 1] >= 0.68))
        if len(doubt):
            middle = shapely.centroid(google)
            i, j = STRtree(middle).query(middle[doubt], predicate="dwithin", distance=32 / k)
            like = fair[j] & (size[j] > 0.6 * size[doubt[i]]) & (size[j] < 1.6 * size[doubt[i]])
            fair[doubt[np.bincount(i[like], minlength=len(doubt)) >= 3]] = True
        google, about, gm_iou, witness, look, size = (v[fair] for v in (google, about, gm_iou, witness, look, size))
        gid = [q for q, f in zip(gid, fair) if f]
        count["weak detections left out"] = int((~fair & ours).sum())
    move = reframe(mapped, tags, google, k)
    if move.any():
        mapped = shapely.set_coordinates(mapped, shapely.get_coordinates(mapped) + np.repeat(move / k, shapely.get_num_coordinates(mapped), 0))
        count["drawn outlines moved to the streets"] = int((move.any(1) & home(mapped)).sum())
    n = len(mapped)
    shapes, alive = mapped.copy(), np.ones(n, bool)
    area = shapely.area(mapped) * k * k if n else np.zeros(0)
    own = home(mapped) if n else np.zeros(0, bool)
    extra = []  # further roofs of a plot
    taken = np.zeros(len(google), bool)
    if n:
        i, j, o, iou = overlap(mapped, google)
        g, g_iou = partner(n, i, j, iou)
        g_all = np.bincount(i, o, n) * k * k / area
        within = collections.defaultdict(list)
        for a, b, s in zip(i, j, o):
            if s * k * k > 0.8 * size[b]:
                within[a].append(b)
        p, q, r, m_iou_all = overlap(mapped, micro)
        m, m_iou = partner(n, p, q, m_iou_all)
        m_all = np.bincount(p, r, n) * k * k / area
        look_mapped = readings(x, y, mapped)
        sure = (g_iou > 0.5) | (m_iou > 0.5)
        # How much of each roof the drawn outlines cover together, and each alone.
        shared = np.bincount(j, o, len(google)) * k * k / size if len(google) else np.zeros(0)
        alone = {(a, b): s * k * k / size[b] for a, b, s in zip(i, j, o)}
        for a in range(n):
            named = bool(tags[a].get("@name") or tags[a].get("height") or tags[a].get("num_floors"))
            b = g[a]
            agree = b >= 0 and gm_iou[b] > 0.5
            if b >= 0 and m[a] >= 0 and agree and g_iou[a] > 0.2 and g_iou[a] + m_iou[a] + 0.12 < 2 * gm_iou[b] and g_iou[a] < 0.62:
                # One roof against one roof. An outline drawn around several roofs is the next case.
                if len(within[a]) <= 1 and area[a] < 6000 and not taken[b] and shared[b] - alone[a, b] < 0.15:
                    shapes[a], taken[b], sure[a] = google[b], True, True
                    count["drawn outline corrected"] += own[a]
                    continue
            roofs = [b for b in within[a] if not taken[b]]
            block = not named and area[a] > 300 and len(roofs) >= 4 and max(size[b] for b in roofs) < 0.4 * area[a] and sum(size[b] for b in roofs) > 0.3 * area[a]
            if block or area[a] > 300 and g_all[a] < 0.6 and m_all[a] < 0.75 and roofs and sum(size[b] for b in roofs) > 0.08 * area[a]:
                roofs.sort(key=lambda b: -size[b])
                shapes[a] = google[roofs[0]]
                taken[roofs] = True
                extra += [(a, b) for b in roofs[1:]]
                count["plot replaced by its roofs"] += own[a]
                continue
            if g_all[a] < 0.35 and m_all[a] < 0.35 and look_mapped[a, 5] < 15 and look_mapped[a, 1] < 2 and not named and edited(tags[a]) < "2023":
                alive[a] = False
                count["drawn outline nobody sees"] += own[a]
    # A drawn outline and a roof of like size that only half meet, with no better match for either, are one
    # building drawn out of place. The place comes from whichever Microsoft confirms, else from the satellite.
    held = np.bincount(j, o * alive[i], len(google)) / np.maximum(shapely.area(google), 1e-9) if n and len(google) else np.zeros(0)
    if n and len(google):
        a_xy, b_xy = (shapely.get_coordinates(shapely.centroid(v)) for v in (mapped, google))
        like = area[i] / size[j]
        apart = np.hypot(*(a_xy[i] - b_xy[j]).T) * k
        part = o / shapely.area(google[j])
        pairs = np.flatnonzero((iou > 0.06) & (iou < 0.4) & (g_iou[i] < 0.4) & (g_all[i] < 0.6) & (like > 0.5) & (like < 2)
                               & (apart < 0.62 * np.sqrt(np.minimum(area[i], size[j]))) & (held[j] - part < 0.2) & (held[j] < 0.7))
        done = np.zeros(n, bool)
        for q in pairs[np.argsort(-iou[pairs], kind="stable")]:
            a, b = i[q], j[q]
            if done[a] or taken[b] or not alive[a] or shapes[a] is not mapped[a]:
                continue
            done[a] = taken[b] = True
            if m_iou[a] <= max(0.5, gm_iou[b]):
                shapes[a] = google[b]
                sure[a] = gm_iou[b] > 0.5
            count["drawn outline out of place"] += own[a]
    # A small drawn outline inside a much larger roof is a part of it, a stair or a water tank. The roof takes its name.
    if n and len(google):
        inner = collections.defaultdict(list)
        for q in np.flatnonzero((o * k * k > 0.6 * area[i]) & (held[j] < 0.4) & (area[i] < 0.6 * size[j])):
            if alive[i[q]] and shapes[i[q]] is mapped[i[q]] and not taken[j[q]]:
                inner[j[q]].append(i[q])
        for b, inside in inner.items():
            inside.sort(key=lambda a: (not tags[a].get("@name"), -area[a]))
            if sum(bool(tags[a].get("@name")) for a in inside) > 1 or max(m_iou[a] for a in inside) > gm_iou[b] + 0.05:
                continue
            shapes[inside[0]], taken[b], sure[inside[0]] = google[b], True, gm_iou[b] > 0.5
            alive[inside[1:]] = False
            count["drawn part of a larger roof"] += sum(own[a] for a in inside)
    # Roofs that no kept outline covers.
    fixed = shapes[alive]
    i, j, o, _ = overlap(google, fixed)
    covered = np.bincount(i, o, len(google)) / np.maximum(shapely.area(google), 1e-9) if len(google) else np.zeros(0)
    free = ~taken & (covered < 0.25)
    if len(google):
        train = on_rails(google, x, y, k)
        count["trains and footbridges left out"] = int((train & ~taken & home(google)).sum())
        free &= ~train
        count["satellite roofs added"] = int((free & home(google)).sum())
    # Of a roof that drawn outlines cover in part, the rest stays when a second source sees a building there.
    rest = []
    tree = STRtree(fixed) if len(fixed) else None
    for b in np.flatnonzero(~taken & ~train & (covered >= 0.25) & (covered < 0.93)) if len(google) and tree is not None else []:
        left = google[b].difference(shapely.union_all(fixed[tree.query(google[b], predicate="intersects")]).buffer(0.4 / k, join_style="mitre"))
        left = left.buffer(-1.6 / k, join_style="mitre").buffer(1.6 / k, join_style="mitre")
        rest += [(b, q) for q in polygons(left) if q.area * k * k >= 25]
    if rest:
        pieces = np.array([q for _, q in rest], object)
        i, j, o, _ = overlap(pieces, micro)
        both = np.bincount(i, o, len(pieces)) / shapely.area(pieces)
        rest = [q for q, yes in zip(rest, (both > 0.5) | (readings(x, y, pieces)[:, 5] >= 40)) if yes]
        count["uncovered parts of roofs"] = int(home(np.array([q for _, q in rest], object)).sum()) if rest else 0
    # Outlines that a second survey confirms carry a mark. Where two overlap, the confirmed one keeps its shape.
    seal = lambda yes: {"@sure": 1} if yes else {}
    out = [({**tags[a], **seal(sure[a])}, shapes[a], "OpenStreetMap") for a in np.flatnonzero(alive)]
    out += [({"id": known.get(gid[b], gid[b]), **seal(gm_iou[b] > 0.5)}, google[b], "OpenStreetMap") for a, b in extra]
    out += [({"id": known.get(gid[b], gid[b]), **seal(gm_iou[b] > 0.5)}, google[b], "Google Open Buildings") for b in np.flatnonzero(free)]
    out += [({"id": known.get(gid[b], gid[b])}, q, "Google Open Buildings") for b, q in rest]
    if len(micro):
        solid = np.array([g for _, g, _ in out], object)
        i, j, o, _ = overlap(micro, solid)
        hidden = np.bincount(i, o, len(micro)) / np.maximum(shapely.area(micro), 1e-9)
        size = shapely.area(micro) * k * k
        rest = np.flatnonzero((hidden < 0.08) & (size > 14) & (size < 5000))
        if len(rest):
            view = readings(x, y, micro[rest])
            rest = rest[(fullness(micro[rest]) > 0.62) & (view[:, 5] >= 30)]
        count["roofs only Microsoft has"] = int(home(micro[rest]).sum()) if len(rest) else 0
        out += [({"id": mid[b]}, micro[b], "Microsoft ML Buildings") for b in rest]
    return out, count


@functools.lru_cache
def fixes():
    """Corrections with their place in city-wide tile units."""
    out = []
    for path in sorted(pathlib.Path("scripts/hyderabad/fixes").glob("*.json")):
        for n, f in enumerate(json.loads(path.read_text("utf8"))):
            lng, lat = f["at"]
            out.append(((lng + 180) / 360 * 16384, (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * 16384, f, f"{path.stem}-{n}"))
    return out


def correct(out, x, y, count):
    """Apply the corrections in and near one tile."""
    k = metres(y)
    for u, v, f, name in fixes():
        u, v = (u - x) * SIZE, (v - y) * SIZE
        if not (-MARGIN < u < SIZE + MARGIN and -MARGIN < v < SIZE + MARGIN):
            continue
        at = shapely.Point(u, v)
        hit = [n for n, (_, g, _) in enumerate(out) if g.distance(at) == 0]
        ring = f.get("ring") and shapely.make_valid(shapely.Polygon([(u + e / k, v + s / k) for e, s in f["ring"]]))
        if f["do"] == "clear":
            out = [q for q in out if not ring.contains(q[1].centroid)]
        elif f["do"] == "outline":
            new = ring
            old = [n for n, (_, g, _) in enumerate(out) if g.intersects(new) and g.intersection(new).area > 0.5 * g.area]
            tags = dict(out[max(old, key=lambda n: out[n][1].area)][0]) if old else {"id": f.get("id") or f"fix-{name}"}
            tags.update({key: f[field] for key, field in (("@name", "name"), ("num_floors", "floors")) if f.get(field)})
            if f.get("height"):
                tags["height"] = float(f["height"])
            if f.get("checked"):
                # The code of massing.py for the height's source. It also wins over a neighbour that overlaps.
                tags.update({"@checked": f["checked"], "@sure": 1})
            out = [q for n, q in enumerate(out) if n not in old] + [(tags, new, "OpenStreetMap")]
        elif not hit:
            count["corrections that found nothing"] += 1
            continue
        elif f["do"] == "drop":
            out = [q for n, q in enumerate(out) if n not in hit]
        elif f["do"] == "height":
            for n in hit:
                out[n] = ({**out[n][0], "height": float(f["height"])}, *out[n][1:])
        else:
            raise ValueError(f"Unknown action {f['do']} in {name}")
        count["corrections applied"] += 0 <= u < SIZE and 0 <= v < SIZE
    return out


def write(pair):
    x, y = pair
    out, count = merge(x, y)
    out = correct(out, x, y, count)
    t = tile()
    layer = t.layers.add(name="building", version=2, extent=SIZE)
    keys, values = {}, {}
    frame = shapely.box(-64, -64, SIZE + 64, SIZE + 64)
    used = collections.Counter()
    for tags, g, source in out:
        b = g.bounds
        if b[2] <= 0 or b[3] <= 0 or b[0] >= SIZE or b[1] >= SIZE:
            continue
        if b[0] < -64 or b[1] < -64 or b[2] > SIZE + 64 or b[3] > SIZE + 64:
            g = g.intersection(frame)
        geometry = encode(g)
        if not geometry:
            continue
        f = layer.features.add(type=3)
        f.geometry.extend(geometry)
        used[tags["id"]] += 1
        fields = {**tags, "@geometry_source": source}
        if used[tags["id"]] > 1:
            fields["id"] += f"~{used[tags['id']]}"
        for key, v in fields.items():
            if key not in keys:
                keys[key] = len(keys)
                layer.keys.append(key)
            if (type(v), v) not in values:
                values[type(v), v] = len(values)
                item = layer.values.add()
                setattr(item, "string_value" if isinstance(v, str) else "double_value" if isinstance(v, float) else "uint_value", v)
            f.tags.extend([keys[key], values[type(v), v]])
        count[source] += 1
    pathlib.Path(os.environ.get("KAVACH_MERGED", "tmp"), f"m-{x}-{y}").write_bytes(gzip.compress(t.SerializeToString(), 5, mtime=0))
    return count


if __name__ == "__main__":
    import multiprocessing, time

    start = time.time()
    # Neighbours one after the other, so that a worker still holds the tiles it needs again.
    grid = [(x, y) for x in range(X0, X1 + 1) for y in range(Y0, Y1 + 1)]
    if sys.argv[1:]:
        grid = sorted(tuple(p) for p in json.load(open(sys.argv[1])))
    total = collections.Counter()
    with multiprocessing.Pool(6) as pool:
        for count in pool.imap_unordered(write, grid, chunksize=13 if len(grid) > 100 else 2):
            total.update(count)
    print(dict(total), round(time.time() - start), "s")
