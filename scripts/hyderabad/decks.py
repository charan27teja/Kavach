"""Heights for flyovers, river bridges, footbridges and the metro viaduct.

The source marks which stretch of a road is a bridge, not how high it is. Each marked stretch is rejoined
across tiles, checked for what passes beneath it, and given a plain profile: ramps where it meets the
street, level over water, constant for the metro. Where one deck is mapped above another, as at
Bio-Diversity junction or Ameerpet, it climbs one storey of decks higher. Heights and piers are illustrative.
"""

import collections, functools, gzip, heapq, io, json, math, pathlib, pickle
import numpy as np
import shapely
from shapely import STRtree
from shapely.ops import substring
from mapbox_vector_tile.Mapbox.vector_tile_pb2 import tile

SIZE = 4096
RISE = {"metro": 11, "rail": 0.8, "footway": 6, "steps": 6, "path": 6, "pedestrian": 6, "cycleway": 6}
GRADE = {"footway": 0.5, "steps": 0.55, "path": 0.5, "pedestrian": 0.5, "cycleway": 0.2, "metro": 0.04}
FLYOVER, RAMP, PIECE, STACK = 7, 0.055, 12, 6.5
# Where photographs show the Outer Ring Road on an embankment from one bridge to the next: lng, lat, radius in metres.
# Its short bridges would otherwise lie flat, because the source maps the road at street level between them.
EMBANKED = [(78.6692, 17.4555, 620)]  # beside Sreenidhi Institute, over the railway and the link road
ROOM, STEEP = 5.5, 0.1  # height of a deck over a street that passes beneath, and the steepest ramp that gives it


def pieces(pair):
    """Marked segments of one tile, cut at the tile edge, in city-wide pixels."""
    from reconcile import attributes, flagged, lines, classify, one_way

    x, y = pair
    core = shapely.box(0, 0, SIZE, SIZE)
    out = []
    for layer in tile.FromString(gzip.decompress(pathlib.Path(f"tmp/transportation/{x}-{y}").read_bytes())).layers:
        if layer.name != "segment":
            continue
        for f, a in attributes(layer):
            cls = classify(a)
            spans = [[0, 1]] if cls == "metro" else flagged(a, "is_bridge")
            if not cls or not spans or a.get("@name") == "Durgam Cheruvu Cable Bridge":
                continue
            for p in lines(f):
                if len(p) < 2:
                    continue
                q = shapely.LineString(p).intersection(core)
                for g in getattr(q, "geoms", [q]):
                    if g.geom_type == "LineString" and g.length > 0.5:
                        out.append((a["id"], cls, one_way(a), a, spans, shapely.get_coordinates(g) + [x * SIZE, y * SIZE]))
    return out


def tier(attrs, s, e):
    """Decks counted from the street at the middle of a stretch. The metro is mapped one level up everywhere."""
    level = 1
    for rule in json.loads(attrs.get("level_rules") or "[]"):
        a, b = rule.get("between") or (0, 1)
        if a <= (s + e) / 2 <= b:
            level = rule.get("value") or 1
    return min(2, max(0, level - (2 if attrs.get("subtype") == "rail" else 1)))


def chain(parts):
    """Put the clipped pieces of one segment back in order."""
    parts = list(parts)
    first = next((i for i, p in enumerate(parts) if all(i == j or np.hypot(*(p[0] - q[-1])) > 4 for j, q in enumerate(parts))), 0)
    run = parts.pop(first)
    while parts:
        i = min(range(len(parts)), key=lambda i: np.hypot(*(parts[i][0] - run[-1])))
        if np.hypot(*(parts[i][0] - run[-1])) > 6:
            break
        run = np.vstack([run, parts.pop(i)])
    return shapely.remove_repeated_points(shapely.LineString(run), 0.2), not parts


def crossings(job):
    """What lies beneath each span inside one tile: another street, a railway or water."""
    from reconcile import lines, roads

    (x, y), spans = job
    move = [x * SIZE, y * SIZE]
    below = [(shapely.LineString(shapely.get_coordinates(p) + move), cls) for a, cls, parts, _ in roads(x, y, spans) for p in parts if cls != "metro"]
    ground, kinds = [g for g, _ in below], [cls for _, cls in below]
    ends = shapely.points([c for g in ground for c in (g.coords[0], g.coords[-1])]) if ground else []
    tree, tips = STRtree(ground), STRtree(ends)
    wet = []
    for layer in tile.FromString(gzip.decompress(pathlib.Path(f"tmp/base/{x // 2}-{y // 2}").read_bytes())).layers:
        if layer.name == "water":
            for f in layer.features:
                for p in lines(f):
                    if len(p) > (3 if f.type == 3 else 1):
                        q = (np.array(p) + [x // 2 * SIZE, y // 2 * SIZE]) * 2
                        wet.append(shapely.Polygon(q).buffer(0) if f.type == 3 else shapely.LineString(q))
    rivers = STRtree(wet)
    over, water, touch = [], set(), set()
    for i, (cls, line) in spans.items():
        a, b = shapely.Point(line.coords[0]), shapely.Point(line.coords[-1])
        for h in tree.query(line, predicate="crosses"):
            for p in shapely.points(shapely.get_coordinates(line.intersection(ground[h]))):
                if p.distance(a) > 18 and p.distance(b) > 18:
                    over.append((i, line.project(p), kinds[h]))
        if len(rivers.query(line, predicate="intersects")):
            water.add(i)
        for e, p in enumerate((a, b)):
            if len(ends) and len(tips.query(p, predicate="dwithin", distance=4.5)):
                touch.add((i, e))
    return over, water, touch


@functools.lru_cache
def relief():
    """The finished ground, so decks stand on what the map draws."""
    from PIL import Image
    from pmtiles.reader import MmapSource, Reader
    from build import grid

    r = Reader(MmapSource(open("public/geo/relief.pmtiles", "rb")))
    cells = {(x // 2, y // 2) for x, y in grid}
    x0, y0 = min(c[0] for c in cells), min(c[1] for c in cells)
    nx, ny = max(c[0] for c in cells) - x0 + 1, max(c[1] for c in cells) - y0 + 1
    a = np.zeros((ny * 256, nx * 256))
    for x, y in cells:
        q = np.asarray(Image.open(io.BytesIO(r.get(13, x, y)))).astype(float)
        a[(y - y0) * 256 : (y - y0 + 1) * 256, (x - x0) * 256 : (x - x0 + 1) * 256] = q[..., 0] * 256 + q[..., 1] + q[..., 2] / 256 - 32768

    def at(points):
        """Bilinear height at city-wide z14 pixels, the way MapLibre samples it."""
        u = np.clip(points[:, 0] / 32 - x0 * 256, 0, a.shape[1] - 1.001)
        v = np.clip(points[:, 1] / 32 - y0 * 256, 0, a.shape[0] - 1.001)
        i, j = u.astype(int), v.astype(int)
        s, t = u - i, v - j
        return (a[j, i] * (1 - s) + a[j, i + 1] * s) * (1 - t) + (a[j + 1, i] * (1 - s) + a[j + 1, i + 1] * s) * t

    return at


def embanked(line, cls, marks):
    """The marked stretches of one segment, each with a flag for earth banks. Bridges inside a bank join it."""
    marks = [(s, e, False) for s, e in marks]
    for lng, lat, radius in EMBANKED if cls == "motorway" else ():
        n = 2**14 * SIZE
        v = (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n
        near = line.intersection(shapely.Point((lng + 180) / 360 * n, v).buffer(radius / (40075016.68557849 * math.cos(math.radians(lat)) / n)))
        if near.length < 1:
            continue
        at = [line.project(shapely.Point(p), normalized=True) for p in shapely.get_coordinates(near)]
        s, e = min(at), max(at)
        marks = [m for m in marks if m[1] < s or m[0] > e] + [(s, e, True)]
    return marks


def survey(pool, grid):
    """Write tmp/decks.pickle: spans by segment, and deck pieces by tile."""
    from reconcile import limits, metres

    found = collections.defaultdict(list)
    for part in pool.map(pieces, grid, chunksize=8):
        for key, *rest in part:
            found[key].append(rest)
    spans = []
    for key, parts in found.items():
        cls, oneway, attrs, marks, _ = parts[0]
        line, whole = chain([p[4] for p in parts])
        for s, e, bank in embanked(line, cls, marks):
            if not whole and (s > 0.02 or e < 0.98):
                continue  # The segment leaves the map, so its fractions cannot be placed.
            g = substring(line, s, e, normalized=True)
            if g.geom_type == "LineString" and g.length > 6:
                top = RISE.get(cls, FLYOVER) + (STACK * tier(attrs, s, e) if cls in GRADE and cls == "metro" or cls not in RISE else 0)
                spans.append(dict(id=key, cls=cls, line=g, half=limits(cls, oneway, attrs)[0], top=top, bank=bank))
    # Hand each tile the spans that touch it.
    known = set(grid)
    by_tile = collections.defaultdict(dict)
    for i, s in enumerate(spans):
        lo, top, hi, bottom = (int(v // SIZE) for v in s["line"].bounds)
        for x in range(lo, hi + 1):
            for y in range(top, bottom + 1):
                if (x, y) in known:
                    by_tile[x, y][i] = (s["cls"], s["line"])
    over, water, touch = [], set(), set()
    for a, b, c in pool.map(crossings, by_tile.items(), chunksize=2):
        over += a
        water |= b
        touch |= c
    # Join spans that meet, then measure how far every joint is from the street.
    tips = shapely.points([c for s in spans for c in (s["line"].coords[0], s["line"].coords[-1])])
    parent = list(range(len(tips)))

    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    family = lambda c: c if c in ("metro", "rail") else "walk" if c in RISE else "road"
    for a, b in zip(*STRtree(tips).query(tips, predicate="dwithin", distance=4.5)):
        if a < b and family(spans[a // 2]["cls"]) == family(spans[b // 2]["cls"]):
            parent[find(a)] = find(b)
    count = collections.Counter(find(i) for i in range(len(tips)))
    group = list(range(len(spans)))

    def top(i):
        while group[i] != i:
            i = group[i]
        return i

    owner = {}
    for i in range(len(tips)):
        n = find(i)
        if n in owner:
            group[top(i // 2)] = top(owner[n])
        owner[n] = i // 2
    crossing = {top(i) for i, _, _ in over}
    height = {}
    k = lambda s: metres(s["line"].coords[0][1] / SIZE - 0.5)
    for i in range(len(tips)):
        s = spans[i // 2]
        grounded = (i // 2, i % 2) in touch or (count[find(i)] == 1 and family(s["cls"]) != "metro")
        if grounded and s["cls"] != "metro":
            height[find(i)] = 0.0
    # Where a higher deck meets a lower one, both stand at the lower one's height.
    meets = collections.defaultdict(set)
    for i in range(len(tips)):
        meets[find(i)].add(spans[i // 2]["top"])
    for n, tops in meets.items():
        if len(tops) > 1:
            height.setdefault(n, min(tops))
    steep, level = {}, collections.defaultdict(list)
    slope = lambda i: steep.get(top(i)) or GRADE.get(spans[i]["cls"], RAMP)

    def spread(start):
        """Greatest height every joint can reach on ramps that begin at the street."""
        height, queue = dict(start), [(h, n) for n, h in start.items()]
        links = collections.defaultdict(list)
        for i, s in enumerate(spans):
            climb = s["line"].length * k(s) * slope(i)
            links[find(2 * i)].append((find(2 * i + 1), climb))
            links[find(2 * i + 1)].append((find(2 * i), climb))
        heapq.heapify(queue)
        while queue:
            h, n = heapq.heappop(queue)
            if h > height.get(n, 1e9):
                continue
            for m, climb in links[n]:
                if h + climb < height.get(m, 1e9):
                    height[m] = h + climb
                    heapq.heappush(queue, (h + climb, m))
        return height

    def ends(i):
        return height.get(find(2 * i), 1e9), height.get(find(2 * i + 1), 1e9)

    # A ramp that is too low where a street passes beneath gets steeper. Where even that leaves no room, the
    # street crosses the foot of the ramp, so the ramp begins behind it.
    start, height = height, spread(height)
    low = []
    for i, d, kind in over:
        s = spans[i]
        if family(s["cls"]) == "road":
            a, b = ends(i)
            d, length = d * k(s), s["line"].length * k(s)
            reach = min(a + RAMP * d, b + RAMP * (length - d))
            if reach < ROOM:
                low.append((i, d, length, reach / RAMP, kind))
                if ROOM / STEEP <= reach / RAMP:
                    steep[top(i)] = max(steep.get(top(i), 0), ROOM * RAMP / reach)
    tally = collections.Counter()
    for i, d, length, far, kind in low:
        if ROOM / STEEP <= far:
            tally["steeper"] += 1
        elif kind == "rail":
            tally["low over a railway"] += 1
        else:
            tally["begins behind the street"] += 1
            a, b = ends(i)
            foot = 0 if a + RAMP * d < b + RAMP * (length - d) else 1
            level[i].append((d, foot))
            start[find(2 * i + foot)] = 0.0
            other = find(2 * i + 1 - foot)
            start[other] = min(start.get(other, 1e9), slope(i) * max(0, (length - d if foot == 0 else d) - 6))
    height = spread(start)
    print("Ramps too low over a street", dict(tally), flush=True)
    ground = relief()
    decks, chosen = collections.defaultdict(list), collections.defaultdict(list)
    total = collections.Counter()
    for i, s in enumerate(spans):
        m, line, cls = k(s), s["line"], s["cls"]
        length = line.length * m
        n = max(1, round(length / PIECE))
        at = np.linspace(0, length, n + 1)
        pts = np.array([line.interpolate(d / m).coords[0] for d in at])
        land = ground(pts)
        bank = land[0] + (land[-1] - land[0]) * at / length
        flying = top(i) in crossing
        if cls in ("metro",) or family(cls) == "walk" or flying and family(cls) == "road":
            # Follow the lie of the land over about 150 m, never its bumps.
            reach = max(1, round(75 / PIECE))
            padded = np.pad(land, reach, mode="edge")
            easy = np.convolve(padded, np.ones(2 * reach + 1) / (2 * reach + 1), "valid")
            grade = slope(i)
            a, b = ends(i)
            lift = np.minimum(np.minimum(a + grade * at, b + grade * (length - at)), s["top"])
            for d, foot in level.get(i, ()):
                lift = np.minimum(lift, grade * np.maximum(0, (at - d if foot == 0 else d - at) - 6))
            # Ramps start from the street itself.
            blend = np.clip(lift / 3, 0, 1)
            deck = land * (1 - blend) + np.maximum(easy, land - 1) * blend + lift
        else:
            deck = np.maximum(bank, land) + (0.5 if i in water else 0.1)
        rise = np.maximum(deck - land, 0.05)
        if rise.max() < 1.3 and i not in water:
            total["level with the street"] += 1
            continue
        total["metro" if cls == "metro" else "flyover" if flying else "over water" if i in water else "other"] += 1
        chosen[s["id"]].append(line)
        kind = {"metro": "rail", "rail": "rail", "walk": "walk"}.get(family(cls), "road")
        for j in range(n):
            mid = (pts[j] + pts[j + 1]) / 2
            x, y = (mid // SIZE).astype(int)
            if (x, y) in known:
                p, q = pts[j] - [x * SIZE, y * SIZE], pts[j + 1] - [x * SIZE, y * SIZE]
                decks[x, y].append((*p.round(1), *q.round(1), round(rise[j], 1), round(rise[j + 1], 1), round(2 * s["half"], 1), kind, 2 if s["bank"] else j % 3 == 1 and i not in water))
    pathlib.Path("tmp/decks.pickle").write_bytes(pickle.dumps((dict(chosen), dict(decks))))
    print("Bridges", dict(total), "pieces", sum(map(len, decks.values())), flush=True)


@functools.lru_cache
def load():
    return pickle.loads(pathlib.Path("tmp/decks.pickle").read_bytes())
