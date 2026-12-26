"""Make streets and buildings agree before either is drawn.

Footprints, road centre lines and landmark plans come from different surveys, so they overlap by a few
metres. Rules, applied in the pixel space of one z14 tile:

1. A street line moves up to 2.2 m into the gap between the buildings (kerbs.py). The road is then as wide
   as that gap, within limits for its class.
2. Buildings give way to roads. A footprint is trimmed along the kerb, trimmed along its own walls or moved
   up to 3 m, whichever harms it least. It is dropped only when nothing leaves a usable building.
3. Paths, driveways and unclassified lanes give way to large or hand-mapped buildings instead.
4. Where two footprints overlap, the better source keeps its shape.
5. Landmark plans outrank everything.
6. A large building under a metro viaduct is an elevated station, so it is lifted over the street.
7. Small detections on a median, a traffic island or open water are not houses and go. Mapped ones stay
   as single-storey kiosks. Small ones hard against the kerb of a main road become kiosks too.
8. What trimming leaves must still look like a building: slivers, frames and new thin arms go.
"""

import collections, functools, gzip, json, math, pathlib, pickle, re
import numpy as np
import shapely
from shapely import STRtree
from shapely.affinity import translate
from shapely.ops import substring
from mapbox_vector_tile.Mapbox.vector_tile_pb2 import tile
from pmtiles.reader import MmapSource, Reader
from sites import cleared, plans, ramparts

SIZE = 4096
# Full carriageway widths in metres for a two-way street, a one-way half and the narrowest believable lane.
ROADS = {
    "motorway": (15, 11, 7), "trunk": (14, 9.5, 6), "primary": (13, 8.5, 5.5), "secondary": (11, 7.5, 5), "tertiary": (9, 6.5, 4),
    "unclassified": (6.5, 5, 2.8), "residential": (6, 4.6, 2.4), "living_street": (4.6, 4, 2), "service": (4.2, 3.6, 2), "unknown": (4, 3.4, 1.8),
    "pedestrian": (5, 4, 1.8), "track": (3, 3, 1.6), "footway": (2, 2, 1), "path": (1.6, 1.6, 0.9), "cycleway": (2, 2, 1), "steps": (2, 2, 1), "rail": (3.4, 3.4, 3.2), "metro": (5.2, 5.2, 5.2),
}
MINOR = {"service", "unknown", "footway", "path", "cycleway", "steps", "pedestrian", "track"}
# The closed street from Charminar to Gulzar Houz is mapped as two 2 m footpaths. It is a paved street from wall to wall.
CLOSED = {"05100978-4550-4378-ad95-829ffc4b9698", "eada2f01-684e-47c7-b4cd-abce5c9055c6"}
KERB = 0.45  # metres kept clear beside the carriageway. Also absorbs rounding to the tile grid (0.27 m).


def metres(y):
    """Ground metres in one tile pixel."""
    lat = math.atan(math.sinh(math.pi * (1 - 2 * (y + 0.5) / 16384)))
    return 40075016.68557849 * math.cos(lat) / 16384 / SIZE


def unzig(n):
    return (n >> 1) ^ -(n & 1)


def lines(f):
    a = f.geometry
    x = y = i = 0
    out = []
    while i < len(a):
        op, n = a[i] & 7, a[i] >> 3
        i += 1
        if op == 7:
            continue
        if op == 1:
            out.append([])
        for _ in range(n):
            x += unzig(a[i])
            y += unzig(a[i + 1])
            i += 2
            out[-1].append((x, y))
    return out


def shape(f):
    """Footprint as one shapely geometry. Outer rings have positive area with y pointing down."""
    solids = []
    for ring in lines(f):
        if len(ring) < 3:
            continue
        if sum(a * d - c * b for (a, b), (c, d) in zip(ring, ring[1:] + ring[:1])) > 0:
            solids.append((ring, []))
        elif solids:
            solids[-1][1].append(ring)
    g = shapely.MultiPolygon(solids) if len(solids) != 1 else shapely.Polygon(*solids[0])
    return g if g.is_valid else shapely.make_valid(g)


def attributes(layer):
    values = [v.ListFields()[0][1] if v.ListFields() else 0 for v in layer.values]
    for f in layer.features:
        yield f, {layer.keys[k]: values[v] for k, v in zip(f.tags[::2], f.tags[1::2])}


def polygons(g):
    return [p for p in getattr(g, "geoms", [g]) if p.geom_type == "Polygon" and not p.is_empty] if g is not None and not g.is_empty else []


def encode(g):
    """Polygon geometry as MVT commands. Returns None when rounding leaves nothing."""
    out, px, py = [], 0, 0
    for p in polygons(g):
        for hole, ring in [(False, p.exterior), *((True, r) for r in p.interiors)]:
            pts = []
            for x, y in np.rint(shapely.get_coordinates(ring)).astype(int).tolist()[:-1]:
                if not pts or pts[-1] != (x, y):
                    pts.append((x, y))
            while len(pts) > 1 and pts[0] == pts[-1]:
                pts.pop()
            s = sum(a * d - c * b for (a, b), (c, d) in zip(pts, pts[1:] + pts[:1]))
            if len(pts) < 3 or s == 0:
                if hole:
                    continue
                break
            if (s > 0) == hole:
                pts.reverse()
            out.append(9)
            for i, (x, y) in enumerate(pts):
                if i == 1:
                    out.append(((len(pts) - 1) << 3) | 2)
                out.extend(((d << 1) ^ (d >> 31)) & 0xFFFFFFFF for d in (x - px, y - py))
                px, py = x, y
            out.append(15)
    return out or None


def encode_lines(parts):
    out, px, py = [], 0, 0
    for part in parts:
        pts = []
        for x, y in np.rint(shapely.get_coordinates(part)).astype(int).tolist():
            if not pts or pts[-1] != (x, y):
                pts.append((x, y))
        if len(pts) < 2:
            continue
        out.append(9)
        for i, (x, y) in enumerate(pts):
            if i == 1:
                out.append(((len(pts) - 1) << 3) | 2)
            out.extend(((d << 1) ^ (d >> 31)) & 0xFFFFFFFF for d in (x - px, y - py))
            px, py = x, y
    return out or None


def flagged(attrs, name):
    """Fractions of the segment carrying a flag such as is_bridge."""
    spans = []
    for key in ("road_flags", "rail_flags"):
        for rule in json.loads(attrs.get(key) or "[]"):
            if name in rule.get("values", []):
                spans.append(rule.get("between") or [0, 1])
    return spans


def classify(a):
    """Street class, or None for lines that are not in use or not a street."""
    if a.get("subtype") == "rail":
        state = a.get("rail_flags", "")
        if any(w in state for w in ("is_abandoned", "is_disused", "is_under_construction")):
            return None
        return "metro" if a.get("class") in ("subway", "light_rail") else "rail"
    if a.get("id") in CLOSED:
        return "pedestrian"
    cls = a.get("class") or "unknown"
    return cls if a.get("subtype", "road") == "road" and cls in ROADS else None


def one_way(a):
    return '"denied","when":{"heading":"backward"}' in a.get("access_restrictions", "").replace(" ", "")


FOOTWAYS = ("footway", "steps", "path", "pedestrian", "cycleway")


def own_ground(own, f):
    """Whether a line runs where a landmark model draws its own footbridges, such as the boarding bridges of an airport."""
    middle = shapely.MultiLineString([p for p in lines(f) if len(p) > 1] or [[(0, 0), (0, 0)]]).centroid
    return any(g.contains(middle) for g in own)


def roads(x, y, spans=None, moved=True):
    """Streets of one tile that touch the ground, as (attributes, class, [line], one-way).

    Pass the spans under test to leave them out, or nothing to use the finished survey of bridges.
    Lines come from kerbs.py, moved into the gap between the buildings, unless moved is off.
    """
    shifted = {}
    if moved and spans is None:
        from kerbs import load as aligned

        shifted = aligned().get((x, y), {})
    if spans is None:
        from decks import load

        chosen = load()[0]
    own = [shapely.Polygon(r) for r in cleared(x, y, key="own")]
    raw = tile.FromString(gzip.decompress(pathlib.Path(f"tmp/transportation/{x}-{y}").read_bytes()))
    for layer in raw.layers:
        if layer.name != "segment":
            continue
        gone = json.loads(pathlib.Path("scripts/hyderabad/fixes/streets.geojson").read_text(encoding="utf8"))["gone"]
        for f, a in attributes(layer):
            cls = classify(a)
            if not cls or any(f'"w{way}@' in str(a.get("sources")) for way in gone):
                continue
            if own and cls in FOOTWAYS and flagged(a, "is_bridge") and own_ground(own, f):
                continue
            tunnels = flagged(a, "is_tunnel")
            if any(s <= 0.02 and e >= 0.98 for s, e in tunnels):
                continue
            parts = [shapely.LineString(p) for p in lines(f) if len(p) > 1]
            # Only the tunnelled stretch goes. The fractions fit whole segments, so clipped ones keep their length.
            if tunnels and len(parts) == 1:
                kept, at = [], 0
                for s, e in sorted(tunnels) + [[1, 1]]:
                    if s - at > 0.01:
                        kept.append(substring(parts[0], at, s, normalized=True))
                    at = max(at, e)
                parts = [p for p in kept if p.geom_type == "LineString" and p.length > 0]
            parts = [shapely.from_wkb(shifted[a["id"], j]) if (a["id"], j) in shifted else p for j, p in enumerate(parts)]
            if spans is None:
                raised = chosen.get(a["id"], [])
            else:
                raised = [line for c, line in spans.values()] if cls == "metro" or flagged(a, "is_bridge") else []
            if raised:
                here = shapely.box(x * SIZE - 200, y * SIZE - 200, (x + 1) * SIZE + 200, (y + 1) * SIZE + 200)
                near = [shapely.transform(g, lambda p: p - [x * SIZE, y * SIZE]).buffer(1.6, cap_style="flat") for g in raised if g.intersects(here)]
                if near:
                    cover = shapely.union_all(near)
                    split = lambda g: [q for q in getattr(g, "geoms", [g]) if q.geom_type == "LineString" and q.length > 1.5]
                    if spans is None:
                        up = [q for p in parts for q in split(p.intersection(cover))]
                        if up:
                            yield {**a, "raised": True}, cls, up, one_way(a)
                    parts = [q for p in parts for q in split(p.difference(cover))]
            if parts:
                yield a, cls, parts, one_way(a)


def limits(cls, oneway, attrs):
    """Half widths in metres: preferred and least."""
    both, one, least = ROADS[cls]
    full = one if oneway else both
    if attrs.get("id") in CLOSED:
        return 12 / 2, least / 2
    if attrs.get("subclass") == "link":
        full = min(full, 6.5)
    if attrs.get("subclass") in ("driveway", "parking_aisle", "alley"):
        full = min(full, 3.4)
    return full / 2, min(least, full) / 2


def footprints(x, y, asis=False, mapped=False):
    """Buildings of one tile. Yards and open ground inside large outlines are gone unless asis is set.

    mapped gives only the outlines somebody drew by hand, as published.
    """
    parts = {}
    if not asis and not mapped:
        from massing import load as surveyed

        parts = surveyed()
    # merge.py writes the m tiles from all surveys. The b tiles are Overture's own selection.
    raw = tile.FromString(gzip.decompress(pathlib.Path(f"tmp/{'b' if mapped else 'm'}-{x}-{y}").read_bytes()))
    layer = next(a for a in raw.layers if a.name == "building")
    for f, a in attributes(layer):
        if a.get("is_underground") or len(f.geometry) < 8:
            continue
        if mapped and a.get("@geometry_source") != "OpenStreetMap":
            continue
        g = shape(f)
        if g.is_empty or not g.area:
            continue
        found = parts.get(a["id"], ())
        if found is None:
            continue
        if len(found) and found[0][0] and found[0][3]:
            # Union before cutting at the tile's margin. The margin keeps the edges of neighbouring tiles joined.
            local = [shapely.make_valid(shapely.transform(shapely.from_wkb(p[0]), lambda p: p - [x * SIZE, y * SIZE])) for p in found]
            g = shapely.make_valid(shapely.union_all(local, grid_size=0.01)).intersection(shapely.box(-64, -64, SIZE + 64, SIZE + 64))
            a["@redrawn"] = True
            if g.is_empty:
                continue
        lo, top, hi, bottom = g.bounds
        if hi < 0 or bottom < 0 or lo > SIZE or top > SIZE:
            continue
        yield f, a, g


def clearances(pair):
    """Distance from each road to the buildings beside it, sampled only inside this tile."""
    x, y = pair
    k = metres(y)
    tree = STRtree([g for _, _, g in footprints(x, y)])
    ids, points = [], []
    for a, cls, parts, _ in roads(x, y):
        for p in parts:
            n = max(1, round(p.length * k / 7))
            for q in shapely.line_interpolate_point(p, (np.arange(n) + 0.5) / n, normalized=True):
                if 0 <= q.x < SIZE and 0 <= q.y < SIZE:
                    ids.append(a["id"])
                    points.append(q)
    out = collections.defaultdict(list)
    if points and len(tree.geometries):
        # Straight-line distance to the nearest wall. Zero means the centre line crosses a building.
        (i, _), d = tree.query_nearest(np.array(points, object), max_distance=9 / k, return_distance=True, all_matches=False)
        found = np.full(len(points), 9.0)
        found[i] = d * k
        for key, v in zip(ids, found):
            out[key].append(round(float(v), 2))
    return dict(out)


def clear():
    """Forget earlier surveys in this process."""
    import decks, kerbs, massing

    for f in (decks.load, kerbs.load, massing.load, gaps, settle):
        f.cache_clear()


def measure(pool, grid):
    """Gap beside every road in the city. Segments cross tiles, so gather all samples before choosing."""
    import decks, kerbs, massing

    decks.survey(pool, grid)
    massing.survey(pool, grid)
    kerbs.survey(pool, grid)
    samples = collections.defaultdict(list)
    for part in pool.map(clearances, grid, chunksize=8):
        for key, v in part.items():
            samples[key].extend(v)
    gaps = {}
    for key, v in samples.items():
        clear = [d for d in v if d > 0.6]
        gaps[key] = round(float(np.percentile(clear, 20)), 2) if clear else 0.0
    pathlib.Path("tmp/gaps.pickle").write_bytes(pickle.dumps(gaps))
    return gaps


@functools.lru_cache
def gaps():
    return pickle.loads(pathlib.Path("tmp/gaps.pickle").read_bytes())


def width(a, cls, oneway):
    """Half width of the carriageway in metres, to the nearest 10 cm."""
    most, least = limits(cls, oneway, a)
    return round(min(most, max(least, gaps().get(a["id"], most) - KERB)), 1)


def tidy(g, k):
    """Drop slivers narrower than about a metre that trimming leaves behind."""
    r = 0.55 / k
    g = g.buffer(-r, join_style="mitre").buffer(r, join_style="mitre")
    parts = polygons(g)
    if not parts:
        return None
    most = max(p.area for p in parts)
    parts = [p for p in parts if p.area >= max(0.2 * most, 12 / k / k) or p.area == most]
    return parts[0] if len(parts) == 1 else shapely.MultiPolygon(parts)


def shape_as_stored(g):
    g = shapely.transform(g, np.rint)
    return g if g.is_valid else shapely.make_valid(g)


def trust(a, g, k):
    source = a.get("@geometry_source", "")
    known = 2 if source == "OpenStreetMap" else 1 if source.startswith("Google") else 0
    return (bool(a.get("@sure")), known, bool(a.get("height") or a.get("num_floors")), round(g.area * k * k / 5), a["id"])


def compactness(g):
    """Share of the tightest rectangle that a footprint fills."""
    box = shapely.minimum_rotated_rectangle(g)
    return g.area / box.area if box.area else 0


def slender(g, k):
    """Width in metres of the tightest rectangle."""
    c = shapely.get_coordinates(shapely.minimum_rotated_rectangle(g))
    return min(math.hypot(*(c[1] - c[0])), math.hypot(*(c[2] - c[1]))) * k if len(c) > 3 else 0


def thinness(g, r):
    """The part of a shape narrower than 2r taken away, and its share of the area."""
    body = g.buffer(-r, join_style="mitre").buffer(r, join_style="mitre").intersection(g)
    return body, 1 - body.area / g.area if g.area else 0


def remnant(g, whole, k):
    """Whether trimming left a sliver, or a frame around whatever replaced the middle."""
    share, wide, before = g.area / whole.area, slender(g, k), slender(whole, k)
    if before >= 2.4 and (wide < 2.4 or wide < 3.5 and share < 0.5):
        return True
    return share < 0.65 and compactness(whole) - compactness(g) > 0.22


def walls_kept(g, over):
    """Cut a footprint square to its own walls so that it clears an overlap, losing as little as possible."""
    box = shapely.get_coordinates(shapely.minimum_rotated_rectangle(g))
    if len(box) < 4:
        return None
    side = box[1] - box[0]
    c, s = side / max(math.hypot(*side), 1e-9)
    turn, back = np.array([[c, -s], [s, c]]), np.array([[c, s], [-s, c]])
    flat = shapely.transform(g, lambda p: p @ turn)
    for part in polygons(over):
        q = shapely.transform(part, lambda p: p @ turn).intersection(flat)
        if q.is_empty:
            continue
        lo, top, hi, bottom = flat.bounds
        a, b, d, e = q.bounds
        gap = 0.05
        trial = [shapely.box(lo, top, a - gap, bottom), shapely.box(d + gap, top, hi, bottom), shapely.box(lo, top, hi, b - gap), shapely.box(lo, e + gap, hi, bottom)]
        trial = [flat.intersection(t) for t, room in zip(trial, (a - lo, hi - d, b - top, bottom - e)) if room > 1]
        if not trial:
            return None
        flat = shapely.make_valid(max(trial, key=lambda t: t.area))
    return shapely.make_valid(shapely.transform(flat, lambda p: p @ back))


# Metres, where the source gives a runway or taxiway as a centre line only. Rajiv Gandhi International from AIP India.
WIDTH = {"runway": 45, "taxiway": 18}
WIDER = {"09R/27L": 60}


@functools.lru_cache(maxsize=4)
def airfield(x, y):
    """Runways, taxiways and aprons of one tile, as (kind, surface, centre line or nothing)."""
    path = pathlib.Path(f"tmp/base/{x // 2}-{y // 2}")
    # Mapped aprons can be older than a pier. A landmark names the ground that was paved with it.
    out = [("apron", shapely.Polygon(r), None) for r in cleared(x, y, key="paved")]
    if path.exists() and path.stat().st_size:
        here = lambda p: np.asarray(p, float) * 2 - [x % 2 * SIZE, y % 2 * SIZE]
        for layer in tile.FromString(gzip.decompress(path.read_bytes())).layers:
            for f, a in attributes(layer) if layer.name == "infrastructure" else ():
                cls = a.get("class")
                if f.type == 3 and cls in ("runway", "taxiway", "apron", "helipad"):
                    out.append((cls if cls in WIDTH else "apron", shapely.make_valid(shapely.transform(shape(f), here)), None))
                elif f.type == 2 and cls in WIDTH:
                    half = WIDER.get(a.get("@name"), WIDTH[cls]) / 2 / metres(y)
                    for p in lines(f):
                        if len(p) > 1:
                            line = shapely.LineString(here(p))
                            out.append((cls, line.buffer(half, cap_style="flat"), line))
    return [q for q in out if not q[1].is_empty and q[1].intersects(shapely.box(-80, -80, SIZE + 80, SIZE + 80))]


def water(x, y):
    """Lakes, rivers and drains as context.py published them, with the corrected lakes. Coordinates are those of the z13 tile above."""
    with open("public/geo/base.pmtiles", "rb") as f:
        data = Reader(MmapSource(f)).get(13, x // 2, y // 2)
    return [pair for layer in tile.FromString(gzip.decompress(data)).layers if layer.name == "water" for pair in attributes(layer)] if data else []


def lakes(x, y):
    """Open water of one tile. Pools and fountains are left out, because pool houses stand on them."""
    out = []
    for f, a in water(x, y):
        if f.type == 3 and not re.search("pool|fountain|wastewater", a.get("kind", "")):
            g = shapely.transform(shape(f), lambda p: p * 2 - [x % 2 * SIZE, y % 2 * SIZE])
            if not g.is_empty:
                out.append(g)
    return out


@functools.lru_cache(maxsize=4)
def settle(x, y):
    """Final footprints and streets of one tile, with a tally of what changed.

    Each footprint comes with the most height in metres that its position allows, or nothing.
    """
    k = metres(y)
    count = collections.Counter()
    feats, attrs, shapes = [], [], []
    for f, a, g in footprints(x, y):
        feats.append(f)
        attrs.append(a)
        shapes.append(g)
    n = len(shapes)
    original = np.array(shapes, object)
    area = shapely.area(original) * k * k if n else np.zeros(0)
    replaced = [shapely.Polygon(r).buffer(0) for r in cleared(x, y)]
    middle = shapely.centroid(shapely.envelope(original)) if n else np.zeros(0, object)
    landmark = np.zeros(n, bool)
    for r in replaced:
        landmark |= shapely.contains(r, middle)
    solid = [shapely.Polygon(r).buffer(0) for r in plans(x, y)]

    # Streets first, with the width each one really has room for.
    street, level = [], []
    for a, cls, parts, oneway in roads(x, y):
        half = width(a, cls, oneway)
        street.append([a, cls, parts, half, a.get("raised", False)])
        if not a.get("raised"):
            level.append((a, cls, parts, half, oneway))
    tree = STRtree(original) if n else None
    # Stations straddle the elevated line. Requiring real size keeps the shops below at street level.
    raised = np.zeros(n, bool)
    for a, cls, parts, half, bridge in street:
        if cls == "metro" and n:
            for p in parts:
                for i in tree.query(p, predicate="intersects"):
                    g = original[i]
                    raised[i] |= area[i] > 700 and p.intersection(g).length * k > 60

    def bodies(chosen):
        # The viaduct's parapet and brackets stand out beyond the track.
        return [p.buffer((s[3] + (1.6 if s[1] == "metro" else KERB)) / k, cap_style="flat", join_style="mitre", mitre_limit=1.6, quad_segs=3) for s in chosen for p in s[2]]

    keeps = np.zeros(n, bool)  # buildings a minor lane must go around
    for i, a in enumerate(attrs):
        keeps[i] = area[i] > 260 or a.get("@geometry_source") == "OpenStreetMap"
    shapes = original.copy()
    changed = np.array([bool(a.get("@redrawn")) for a in attrs], bool)
    dropped = np.zeros(n, bool)
    cap = np.full(n, np.inf)
    mapped = np.array([a.get("@geometry_source") == "OpenStreetMap" or bool(a.get("@name")) for a in attrs], bool)

    # Whatever stands in the roadway or in a lake has to earn its place.
    from kerbs import STRIP, strays
    from massing import readings

    place = strays(original, area, attrs, level, k)
    odd = [i for i in np.flatnonzero(place) if not landmark[i] and not raised[i] and area[i] < 150]
    seen = dict(zip(odd, readings(x, y, original[odd]))) if odd else {}
    for i in odd:
        if place[i] == STRIP:
            cap[i] = 3
            count["kiosks at the kerb"] += 1
        elif attrs[i].get("@name"):
            continue
        elif mapped[i] or area[i] >= 40 and seen[i][5] >= 45 and seen[i][1] >= 2:
            cap[i] = 4
            count["single storeys on a median or island"] += 1
        else:
            dropped[i] = True
            count["cleared from a median or island"] += 1
    wet = lakes(x, y) if n else []
    if wet:
        pond = np.array(wet, object)
        hit = collections.defaultdict(float)
        for w, i in zip(*tree.query(pond, predicate="intersects")):
            hit[i] += original[i].intersection(pond[w].buffer(0)).area
        # Lake outlines are older than some houses on the filled shore, so the height map decides. A mapped
        # building goes only when it says nothing about itself and the map shows bare water there.
        deep = [i for i, a in hit.items() if a > 0.6 * original[i].area and not landmark[i] and not dropped[i]]
        for i, look in zip(deep, readings(x, y, original[deep]) if deep else ()):
            told = attrs[i].get("@name") or attrs[i].get("class") or attrs[i].get("num_floors")
            if not told and look[1] < 2 and look[5] < 25 or not mapped[i] and (look[1] < 2 or look[5] < 45):
                dropped[i] = True
                count["cleared from water"] += 1
    paved = airfield(x, y) if n else []
    if paved:
        # Satellites take parked aircraft and painted aprons for roofs. A real one shows in the height map.
        field = shapely.union_all([g for _, g, _ in paved])
        on = [i for i in np.flatnonzero(shapely.contains(field, shapely.centroid(original))) if not mapped[i] and not landmark[i] and not dropped[i]]
        for i, look in zip(on, readings(x, y, original[on]) if on else ()):
            if look[1] < 2 and look[5] < 25:
                dropped[i] = True
                count["cleared from an airfield"] += 1

    def cut(i, hazards):
        """Take the least harmful of three repairs, or drop the footprint."""
        g = shapes[i]
        over = g.intersection(hazards)
        whole, fill = area[i], compactness(g)
        spare = max(9, 0.22 * whole)

        def harm(q, shift=0):
            share = q.area * k * k / whole
            thin = slender(q, k)
            return (1 - share) + 0.07 * shift + 0.9 * max(0, fill - compactness(q)) + (0.4 if thin < 2.4 else 0.15 if thin < 3.2 else 0)

        choice = []
        plain = tidy(g.difference(hazards), k)
        if plain is not None and plain.area * k * k >= spare:
            choice.append((harm(plain), "trimmed", plain))
        if whole < 1200 and (not choice or choice[0][0] > 0.06):
            straight = walls_kept(g, over)
            straight = tidy(straight, k) if straight is not None and not straight.is_empty else None
            if straight is not None and straight.area * k * k >= spare:
                choice.append((harm(straight), "trimmed square to the walls", straight))
            # A detected outline is itself a metre or two out. A hand-mapped one moves only as a last resort.
            best = min((c[0] for c in choice), default=9)
            if best > (0.5 if mapped[i] else 0.05):
                away = shapely.get_coordinates(g.centroid)[0] - shapely.get_coordinates(over.centroid)[0]
                heading = math.atan2(away[1], away[0]) if np.hypot(*away) > 0.3 else 0
                for reach in (0.7, 1.4, 2.1, 3.0, 4.2):
                    if best < 0.07 * reach:
                        break
                    if reach > 3 and best < 1:
                        break
                    free = None
                    for turn in (0, 0.5, -0.5, 1, -1, 1.6, -1.6):
                        t = heading + turn
                        q = translate(g, math.cos(t) * reach / k, math.sin(t) * reach / k)
                        if not blocked(q) and not crowded(i, q):
                            free = q
                            break
                    if free is not None:
                        choice.append((0.07 * reach, "moved", free))
                        break
        if not choice:
            dropped[i] = True
            count["dropped"] += 1
            count["dropped m2"] += int(whole)
            return
        _, how, shapes[i] = min(choice, key=lambda c: c[0])
        count[how] += 1
        changed[i] = True

    def aside(i, block):
        """The footprint moved off its neighbours by up to 1.5 m, or nothing."""
        g = shapes[i]
        over = g.intersection(block)
        if mapped[i] or over.area > 0.25 * g.area or area[i] > 1200:
            return None
        away = shapely.get_coordinates(g.centroid)[0] - shapely.get_coordinates(over.centroid)[0]
        heading = math.atan2(away[1], away[0]) if np.hypot(*away) * k > 0.3 else 0
        for reach in (0.5, 1, 1.5):
            for turn in (0, 0.5, -0.5, 1, -1):
                q = translate(g, math.cos(heading + turn) * reach / k, math.sin(heading + turn) * reach / k)
                if not q.intersects(block) and not blocked(q) and not crowded(i, q):
                    return q
        return None

    major = bodies([s for s in street if s[1] not in MINOR])
    lanes = bodies([s for s in street if s[1] in MINOR])
    hard = STRtree(major + lanes) if major or lanes else None
    every = np.array(major + lanes, object)

    def blocked(g):
        return any(h < len(major) or g.area * k * k <= 260 for h in hard.query(g, predicate="intersects"))

    def crowded(i, g):
        hits = tree.query(g, predicate="intersects")
        return any(h != i and not dropped[h] and shapes[h].intersection(g).area * k * k > 0.4 for h in hits)

    if hard is not None and n:
        bi, ri = tree.query(every, predicate="intersects")[::-1]
        order = np.argsort(bi, kind="stable")
        bi, ri = bi[order], ri[order]
        starts = np.flatnonzero(np.r_[True, bi[1:] != bi[:-1]]) if len(bi) else []
        for s, e in zip(starts, list(starts[1:]) + [len(bi)]):
            i = bi[s]
            if landmark[i] or raised[i] or dropped[i]:
                continue
            hits = [r for r in ri[s:e] if r < len(major) or not keeps[i]]
            if hits:
                hazard = shapely.union_all(every[hits])
                if original[i].intersection(hazard).area * k * k > 0.15:
                    cut(i, hazard)

    # Then buildings against each other and against landmark plans, best source first.
    margins = [r.buffer(0.6 / k, quad_segs=1) for r in solid]
    forts, per = ramparts(x, y)
    bulwarks = [shapely.LineString(w).buffer(2.4 * per, cap_style="flat") for w in forts]
    for r, margin in [*zip(solid, margins), *zip(bulwarks, bulwarks)]:
        for i in tree.query(r, predicate="intersects") if n else []:
            if not landmark[i] and not dropped[i]:
                left = tidy(shapes[i].difference(margin), k)
                if left is None or left.area * k * k < max(9, 0.3 * area[i]):
                    dropped[i] = True
                    count["inside a landmark"] += 1
                elif left.area < shapes[i].area * 0.999:
                    shapes[i], changed[i] = left, True
                    count["trimmed at a landmark"] += 1
    if n:
        now = STRtree(np.where(dropped, None, shapes))
        a, b = now.query(shapes, predicate="intersects")
        pick = a < b
        a, b = a[pick], b[pick]
        over = shapely.area(shapely.intersection(shapes[a], shapes[b])) * k * k
        rivals = collections.defaultdict(list)
        rank = {}
        for i in set(a[over > 0.15]) | set(b[over > 0.15]):
            rank[i] = trust(attrs[i], original[i], k)
        for i, j, o in zip(a, b, over):
            if raised[i] != raised[j]:
                continue
            if o > 0.15 and not dropped[i] and not dropped[j]:
                loser, winner = (i, j) if rank[i] < rank[j] else (j, i)
                rivals[loser].append(winner)
        for i in sorted(rivals, key=lambda i: rank[i], reverse=True):
            if landmark[i]:
                continue
            winners = [shapes[j] for j in rivals[i] if not dropped[j]]
            if not winners:
                continue
            block = shapely.union_all(winners).buffer(0.3 / k, join_style="mitre")
            # The surveys agree to about a metre. A small overlap is within that, so the outline steps aside and
            # keeps its size, if there is room.
            if shapes[i].intersection(block).area * k * k < 0.15:
                continue
            step = aside(i, block)
            if step is not None:
                shapes[i], changed[i] = step, True
                count["stepped aside"] += 1
                continue
            left = tidy(shapes[i].difference(block), k)
            if left is None or left.area * k * k < max(9, 0.3 * area[i]) or left.area < 0.65 * original[i].area and remnant(left, original[i], k):
                dropped[i] = True
                count["duplicates removed"] += 1
            else:
                shapes[i], changed[i] = left, True
                count["overlaps trimmed"] += 1

    # Nothing may survive as a sliver, and nothing keeps a thin arm that it did not have before.
    for i in np.flatnonzero(changed & ~dropped & ~landmark & ~raised) if n else []:
        g = shapes[i]
        if attrs[i].get("@redrawn"):
            continue
        if not mapped[i] and remnant(g, original[i], k):
            dropped[i] = True
            count["remnants removed"] += 1
            continue
        body, thin = thinness(g, 1.2 / k)
        if 0.05 < thin < 0.4 and thin - thinness(original[i], 1.2 / k)[1] > 0.05:
            body = tidy(body, k)
            if body is not None:
                shapes[i] = body
                count["thin arms removed"] += 1

    # Lanes and paths stop at the walls that outrank them. Nothing but the landmark's own road crosses a landmark.
    live = [i for i in range(n) if not dropped[i]]
    walls = STRtree(shapes[live]) if live else None
    body = np.array(shapes, object)[live] if live else np.zeros(0, object)
    out = []
    inside = shapely.union_all(solid) if solid else None
    for a, cls, parts, half, bridge in street:
        kept = []
        for p in parts:
            if cls in MINOR and walls is not None and not bridge:
                corridor = p.buffer(half / k, cap_style="flat")
                hits = [h for h in walls.query(corridor, predicate="intersects") if not raised[live[h]]]
                if len(hits):
                    left = p.difference(shapely.union_all(body[hits]).buffer((half + 0.35) / k, quad_segs=2))
                    pieces = [q for q in getattr(left, "geoms", [left]) if q.geom_type == "LineString" and q.length * k > 3]
                    if len(pieces) != 1 or pieces[0].length < p.length * 0.999:
                        count["lanes stopped at a wall"] += 1
                    kept.extend(pieces)
                    continue
            kept.append(p)
        if solid and not bridge:
            trimmed = []
            for p in kept:
                if p.distance(inside) * k > half:
                    trimmed.append(p)
                    continue
                left = p.difference(inside.buffer((half - 0.2) / k, quad_segs=1))
                trimmed += [q for q in getattr(left, "geoms", [left]) if q.geom_type == "LineString" and q.length * k > 2]
            kept = trimmed
        if kept:
            out.append((a, cls, kept, half, bridge))
    # Rounding to the tile grid can push a wall back over a line. Check the shapes as they will be stored.
    whole = [s for s in out if not s[4]]
    paved = np.array([shapely.LineString(np.rint(shapely.get_coordinates(p))).buffer(s[3] / k, cap_style="flat") for s in whole for p in s[2]], object)
    streets_now = STRtree(paved) if len(paved) else None
    trouble = [i for i in live if not landmark[i] and not raised[i]]
    for margin in (0.3, 0.6, 0.9):
        if not trouble:
            break
        stored = {i: shape_as_stored(shapes[i] if changed[i] else original[i]) for i in live}
        index = STRtree([stored[i] for i in live])
        again = set()
        for i in trouble:
            g = stored[i]
            if g is None or g.is_empty:
                continue
            hazards = []
            if streets_now is not None:
                hazards += [paved[h] for h in streets_now.query(g, predicate="intersects") if g.intersection(paved[h]).area * k * k > 0.2]
            for h in index.query(g, predicate="intersects"):
                j = live[h]
                if j != i and not dropped[j] and not raised[j] and g.intersection(stored[j]).area * k * k > 0.4:
                    if landmark[j] or trust(attrs[i], original[i], k) < trust(attrs[j], original[j], k):
                        hazards.append(stored[j])
                    else:
                        again.add(j)
            if hazards:
                left = tidy(g.difference(shapely.union_all(hazards).buffer(margin / k, join_style="mitre")), k)
                if left is None or left.area * k * k < 8:
                    dropped[i] = True
                    count["dropped"] += 1
                else:
                    shapes[i], changed[i] = left, True
                    again.add(i)
                count["swept"] += 1
        trouble = [i for i in again if not dropped[i] and not landmark[i] and not raised[i]]
        live = [i for i in live if not dropped[i]]
    houses = [(feats[i], attrs[i], shapes[i] if changed[i] else None, bool(landmark[i]), original[i], bool(raised[i]), cap[i] if cap[i] < 1e3 else None) for i in live]
    count["buildings"] = n
    count["raised stations"] = int(raised.sum())
    count["kept"] = len(live)
    return houses, out, count
