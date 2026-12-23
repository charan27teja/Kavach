"""Fit Golconda's mapped ramparts, gates, ruined ranges and summit terrace to the map's own terrain.

Reads tmp/golconda-osm.json (OpenStreetMap barrier=city_wall ways), tmp/ref/golconda/osm.json (the cliff line that
closes the inner fort on the west), the raw building tiles, public/geo/relief.pmtiles and the mapped streets.
Run it again whenever the terrain changes: every foot and wall top is measured from the current ground.
python golconda.py [relief archive]
"""
import io, json, math, pathlib, sys
import numpy as np
import rasterio.features
from PIL import Image
from pmtiles.reader import Reader, MmapSource
import shapely
from shapely.geometry import shape, LineString, Point, Polygon
from shapely.ops import substring

sys.path.insert(0, "scripts/hyderabad")
import reconcile

fp = open(sys.argv[1] if len(sys.argv) > 1 else "public/geo/relief.pmtiles", "rb")
reader = Reader(MmapSource(fp))
cache = {}


def pixel(x, y):
    t = x // 256, y // 256
    if t not in cache:
        a = np.asarray(Image.open(io.BytesIO(reader.get(13, *t)))).astype(float)
        cache[t] = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
    return cache[t][y % 256, x % 256]


def height(lng, lat):
    u = (lng + 180) / 360 * 8192 * 256 - 0.5
    v = (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * 8192 * 256 - 0.5
    i, j = math.floor(u), math.floor(v)
    a, b = u - i, v - j
    return (pixel(i, j) * (1 - a) + pixel(i + 1, j) * a) * (1 - b) + (pixel(i, j + 1) * (1 - a) + pixel(i + 1, j + 1) * a) * b


# The model's origin, fixed so the registry and the model always agree.
kx, ky = 111320 * math.cos(math.radians(17.3834)), 110650
lng, lat = 78.399398, 17.383328
top = height(lng, lat)
ground = lambda x, z: height(lng + x / kx, lat - z / ky) - top
local = lambda way: LineString([((p["lon"] - lng) * kx, (lat - p["lat"]) * ky) for p in way["geometry"]])

# Streets and paths in metres east and south of the origin, with their half widths.
paths, mapped = [], []
for tx in range(11759, 11762):
    for ty in range(7386, 7390):
        place = lambda q: np.c_[(q[:, 0] / 16384 * 360 - 180 - lng) * kx, -(np.degrees(np.arctan(np.sinh(np.pi * (1 - 2 * q[:, 1] / 16384)))) - lat) * ky]
        for a, cls, parts, oneway in reconcile.roads(tx, ty):
            half = reconcile.width(a, cls, oneway)
            for p in parts:
                g = LineString(place(shapely.get_coordinates(p) / 4096 + [tx, ty]))
                if g.distance(Point(0, 0)) < 1700:
                    paths.append((g, half))
        try:
            import gzip, mapbox_vector_tile

            raw = pathlib.Path(f"tmp/b-{tx}-{ty}").read_bytes()
            raw = gzip.decompress(raw) if raw[:2] == b"\x1f\x8b" else raw
            for f in mapbox_vector_tile.decode(raw, default_options={"y_coord_down": True}).get("building", {}).get("features", []):
                if f["geometry"]["type"] == "Polygon":
                    mapped.append((f["properties"].get("names") or "", Polygon(place(np.array(f["geometry"]["coordinates"][0], float) / 4096 + [tx, ty])).buffer(0)))
        except FileNotFoundError:
            pass
tree = shapely.STRtree([g for g, _ in paths])


def openings(line):
    """Cut a wall only where a street or path really crosses it. Returns (standing pieces, gates) as distances along it."""
    cuts = []
    for i in tree.query(line, predicate="intersects"):
        g, half = paths[i]
        for p in shapely.get_parts(g.intersection(line)):
            at = line.project(p.centroid)
            a, b = line.interpolate(max(0, at - 2)), line.interpolate(min(line.length, at + 2))
            s = g.project(p.centroid)
            c, d = g.interpolate(max(0, s - 2)), g.interpolate(min(g.length, s + 2))
            u, v = (b.x - a.x, b.y - a.y), (d.x - c.x, d.y - c.y)
            sine = abs(u[0] * v[1] - u[1] * v[0]) / ((math.hypot(*u) * math.hypot(*v)) or 1)
            r = (half + 0.9) / max(0.5, sine)
            cuts.append([at - r, at + r, half])
        # A street that runs on beside the wall keeps its carriageway.
        if half > 2:
            for p in shapely.get_parts(line.intersection(g.buffer(half + 0.6, cap_style="flat"))):
                if p.length > 0:
                    ends = sorted(line.project(Point(q)) for q in (p.coords[0], p.coords[-1]))
                    cuts.append([ends[0], ends[1], half])
    merged = []
    for c in sorted(cuts):
        if merged and c[0] - merged[-1][1] < 5:
            merged[-1][1:] = [max(c[1], merged[-1][1]), max(c[2], merged[-1][2])]
        else:
            merged.append(c)
    standing, at = [], 0
    for a, b, _ in merged:
        if a - at > 2.5:
            standing.append((at, a))
        at = max(at, b)
    if line.length - at > 2.5:
        standing.append((at, line.length))
    return standing, [c for c in merged if c[0] > 1 and c[1] < line.length - 1]


def fit(line, rise, clear, step=7):
    """Follow the line corner by corner. Each point carries the lowest ground beside the wall and a level, smoothed top."""
    d = sorted({0, line.length, *(line.project(Point(q)) for q in line.coords)})
    d = [a + (b - a) * k / n for a, b in zip(d, d[1:]) for n in [max(1, round((b - a) / step))] for k in range(n)] + [line.length]
    d = [v for i, v in enumerate(d) if not i or v - d[i - 1] > 0.4]
    pts = [line.interpolate(v) for v in d]
    low, high = [], []
    for v, p in zip(d, pts):
        a, b = line.interpolate(max(0, v - 1)), line.interpolate(min(line.length, v + 1))
        l = math.dist(a.coords[0], b.coords[0]) or 1
        nx, nz = -(b.y - a.y) / l, (b.x - a.x) / l
        g = [ground(p.x + nx * r, p.y + nz * r) for r in (-4, 0, 4)]
        low.append(min(g)), high.append(max(g))
    want = np.array([max(a + rise, b + clear) for a, b in zip(low, high)])
    d = np.array(d)
    even = np.array([np.average(want, weights=np.maximum(0, 1 - np.abs(d - v) / 32)) for v in d])
    even = np.maximum(even, np.array(high) + clear * 0.6)
    return [[round(p.x, 1), round(p.y, 1), round(a, 1), round(float(t), 1)] for p, a, t in zip(pts, low, even)]


ways = [(w["id"], local(w)) for w in json.loads(pathlib.Path("tmp/golconda-osm.json").read_text("utf8"))]
cliff = next(local(e) for e in json.loads(pathlib.Path("tmp/ref/golconda/osm.json").read_text("utf8"))["elements"] if e["id"] == 238304707)
inner = dict(ways)[238304708]
# The cliff line runs on past the fort: keep the part between the two ends of the inner wall.
ends = sorted(cliff.project(Point(q)) for q in (inner.coords[0], inner.coords[-1]))
west = substring(cliff, *ends)
joined = list(west.coords)
if math.dist(joined[0], inner.coords[-1]) > math.dist(joined[-1], inner.coords[-1]):
    joined.reverse()
west = LineString([inner.coords[-1], *joined[1:-1], inner.coords[0]])
fort = Polygon([*inner.coords, *west.coords[1:-1]]).buffer(0)

# Buildings with their own models, then every other mapped range inside the inner wall.
own = {"Durbar Hall", "Sri Jagadamba", "Balahissar Darwaza", "Curtain Wall"}
mosque = Point(66, -52)
ranges, keep, sites = [], [], {}
for name, g in mapped:
    special = any(o in str(name) for o in own) or g.contains(mosque)
    if g.geom_type != "Polygon" or g.area < 60 or not fort.buffer(30 if special else 6).contains(g.centroid):
        continue
    keep.append(g)
    if special:
        ring = [(round(x, 1), round(y, 1)) for x, y in shapely.geometry.polygon.orient(g, 1).exterior.coords[:-1]]
        levels = [ground(x, y) for x, y in ring] + [ground(g.centroid.x, g.centroid.y)]
        sites["mosque" if g.contains(mosque) else next(o for o in own if o in str(name))] = dict(ring=ring, low=round(min(levels), 1), high=round(max(levels), 1))
    else:
        r = shapely.geometry.polygon.orient(g.simplify(0.8), 1)
        ring = [(round(x, 1), round(y, 1)) for x, y in r.exterior.coords[:-1]]
        levels = [ground(x, y) for x, y in ring]
        ranges.append(dict(ring=ring, low=round(min(levels), 1), high=round(max(levels), 1), area=round(g.area)))
special = shapely.union_all([g for g in keep if g.contains(mosque) or g.distance(Point(-34, 41)) < 1 or g.distance(Point(15, -13)) < 1])

walls, gates = [], []


def raise_wall(line, rise, clear, kind):
    standing, cuts = openings(line)
    for a, b in standing:
        walls.append(dict(kind=kind, line=fit(substring(line, a, b), rise, clear)))
    for a, b, half in cuts:
        p, q = line.interpolate(a), line.interpolate(b)
        if math.dist(((p.x + q.x) / 2, (p.y + q.y) / 2), (357.5, -100.5)) < 14:
            continue  # Balahissar Darwaza has its own model
        g = [ground(p.x, p.y), ground(q.x, q.y), ground((p.x + q.x) / 2, (p.y + q.y) / 2)]
        gates.append([round((p.x + q.x) / 2, 1), round((p.y + q.y) / 2, 1), round(min(g), 1), round(math.atan2(-(q.y - p.y), q.x - p.x), 3), round(math.dist(p.coords[0], q.coords[0]), 1), int(half > 2), kind])


for ident, line in ways:
    if line.length < 15:
        continue
    # The two long lines on the slope are plain retaining walls. The rest carry battlements.
    citadel = ident in (766063231, 766064473)
    raise_wall(line, 9 if citadel else 8.6, 1.6 if citadel else 5.5, "tier" if citadel else "crest" if ident == 766064474 else "inner" if ident == 238304708 else "outer")
raise_wall(west, 7.5, 3, "crest")

# A battlemented wall rings the summit on a real contour, joining the pavilion, temple and mosque.
size, step = 96, 5
field = np.array([[ground((i - size / 2) * step, (j - size / 2) * step) for i in range(size + 1)] for j in range(size + 1)])
mask = (field > -11.5).astype("uint8")
polys = [Polygon([((x - 0.5 - size / 2) * step, (y - 0.5 - size / 2) * step) for x, y in shape(g).exterior.coords]) for g, v in rasterio.features.shapes(mask) if v]
summit = min(polys, key=lambda p: (p.distance(Point(0, 0)), -p.area))
summit = summit.union(special.buffer(3)).buffer(-7).buffer(14).buffer(-7)
summit = max(getattr(summit, "geoms", [summit]), key=lambda p: p.area)
ring = LineString(summit.exterior.simplify(4).coords)
free = ring.intersection(fort.buffer(-16)).difference(shapely.union_all([ special.buffer(1.2), *[w.buffer(9) for i, w in ways if i in (766064473, 766064474)]]))
parts = shapely.ops.linemerge([g for g in getattr(free, "geoms", [free])]) if free.geom_type == "MultiLineString" else free
for g in getattr(parts, "geoms", [parts]):
    if g.length > 30:
        raise_wall(g, 7, 1.6, "crest")

near = [[[round(x, 1), round(y, 1)] for x, y in g.coords] for g, _ in paths if g.distance(Point(0, 0)) < 300]
json.dump(dict(lng=lng, lat=lat, top=round(top, 1), step=10, size=size // 2, field=[[round(float(v), 1) for v in r[::2]] for r in field[::2]], walls=walls, gates=gates, ranges=ranges, sites=sites, paths=near), open("scripts/hyderabad/models/golconda.json", "w"), separators=(",", ":"))
length = lambda w: sum(math.dist(a[:2], b[:2]) for a, b in zip(w["line"], w["line"][1:]))
print("summit", round(top, 1), "ranges", len(ranges), "gates", len(gates), "walls", len(walls), {k: (sum(w["kind"] == k for w in walls), round(sum(length(w) for w in walls if w["kind"] == k))) for k in ("outer", "inner", "tier", "crest")})
if "--clear" in sys.argv:
    print("clear: [" + ", ".join(str([[round(x), round(y)] for x, y in g.simplify(1).buffer(0.8, join_style="mitre").exterior.coords[:-1]]) for g in keep) + "]")
