"""How tall each building is, and which part of a large outline is tall.

Sources, best first. The number is the code stored with every building.

5  A published height for a well-known building, listed with its source in heights.json or fixes/*.json.
6  Built after the 2023 height map and measured from its shadow in the satellite picture of 13 December 2026, to 5 m.
1  A height somebody mapped, when it agrees with the mapped floor count.
2  Mapped or published floors. Storeys in Hyderabad's towers run from 3.2 m (homes) to 4.2 m (offices),
   so the 2023 height map picks the value inside that range.
3  Google's 2023 height map alone: the mean inside the footprint, weighted by how sure the map is that a
   building stands there. For towers the upper quartile, because their blurred edges pull a mean down.
4  Nothing known. A roof of 60 m2 or more takes the usual height of its neighbours, a smaller one a single
   storey. The value only gives the block a plausible size.

Checked against 1,854 hand-mapped buildings with a floor count, the weighted mean is off by 3.9 m on
average and the upper quartile by 4.3 m. Part of both is wrong floor counts.

A single outline often holds a podium and a tower, or a whole campus with lawns and yards. Outlines above
700 m2 are therefore read cell by cell and split where the height map shows a clear step.
"""

import collections, functools, json, math, pathlib, pickle, re
import numpy as np
import shapely
from pyproj import Transformer

SIZE = 4096
UNIT = 40075016.68557849 / 16384
HOME, OFFICE = 3.2, 4.2  # metres per storey
OPEN = 25  # building presence in percent below which an empty height reading counts as open ground
MAPPED = pathlib.Path("tmp/massing.pickle")
utm = Transformer.from_crs(3857, 32644, always_xy=True)


@functools.lru_cache(maxsize=24)
def raster(kind, left, top):
    path = pathlib.Path(f"tmp/{kind}-{left}-{top}.npy")
    return np.load(path, mmap_mode="r") if path.exists() else None


def sample(kind, east, north):
    """Value of the 4 m raster at UTM points."""
    left = (222032 + 12500 * np.floor((east - 222032) / 12500)).astype(int)
    top = (1936420 + 12500 * np.ceil((north - 1936420) / 12500)).astype(int)
    out = np.zeros(np.shape(east), "uint8")
    if not out.size:
        return out
    for a in range(int(left.min()), int(left.max()) + 1, 12500):
        for b in range(int(top.min()), int(top.max()) + 1, 12500):
            r = raster(kind, a, b)
            pick = (left == a) & (top == b)
            if r is not None and pick.any():
                out[pick] = r[np.clip(((b - north[pick]) / 4).astype(int), 0, 3124), np.clip(((east[pick] - a) / 4).astype(int), 0, 3124)]
    return out


def offset(x, y):
    """Metres east and north from a place on this map to the same place on Google's height map. See register.py."""
    from register import shift

    east, south = shift("map", x, y, [[SIZE / 2, SIZE / 2]])[0]
    return np.array([east, -south])


def corners(x, y, drawn=False):
    """UTM position of the tile's north-west corner and its two pixel steps. The error of this is subpixel.
    The position is that on the height map, unless drawn asks for the one on this map."""
    at = lambda i, j: np.array(utm.transform((i - 8192) * UNIT, (8192 - j) * UNIT))
    p = at(x, y)
    return p + (0 if drawn else offset(x, y)), (at(x + 1, y) - p) / SIZE, (at(x, y + 1) - p) / SIZE


def readings(x, y, shapes):
    """Height and presence of every footprint in one tile: cells, median, upper quartile, 90th centile, share
    without a building, mean presence, mean height weighted by presence, and usual height around a footprint
    where the map shows nothing."""
    import rasterio.features, rasterio.transform

    out = np.zeros((len(shapes), 8))
    if not len(shapes):
        return out
    p, u, v = corners(x, y)
    flat = np.array(shapes, object)
    q = shapely.get_coordinates(flat)
    flat = shapely.set_coordinates(flat, np.c_[p[0] + q[:, 0] * u[0] + q[:, 1] * v[0], p[1] + q[:, 0] * u[1] + q[:, 1] * v[1]])
    box = shapely.total_bounds(flat)
    left, top = math.floor(box[0] / 4) * 4 - 8, math.ceil(box[3] / 4) * 4 + 8
    nx, ny = int((box[2] - left) // 4 + 4), int((top - box[1]) // 4 + 4)
    east, north = np.meshgrid(left + 4 * np.arange(nx) + 2, top - 4 * np.arange(ny) - 2)
    h, sure = sample("height", east, north), sample("presence", east, north)
    label = rasterio.features.rasterize(
        ((g, i + 1) for i, g in enumerate(flat)), out_shape=(ny, nx), transform=rasterio.transform.from_origin(left, top, 4, 4), dtype="int32")
    inside = label > 0
    owner, h1, s1 = label[inside] - 1, h[inside].astype(float), sure[inside].astype(float)
    order = np.lexsort((h1, owner))
    owner, h1, s1 = owner[order], h1[order], s1[order]
    count = np.bincount(owner, minlength=len(flat))
    start = np.r_[0, np.cumsum(count)]
    full, few = np.flatnonzero(count), np.flatnonzero(count == 0)
    if len(few):
        # Too small to hold the middle of any cell, so the cell it stands in speaks for it.
        middle = shapely.get_coordinates(shapely.point_on_surface(flat[few]))
        r, c = ((top - middle[:, 1]) // 4).astype(int), ((middle[:, 0] - left) // 4).astype(int)
        out[few, 1] = out[few, 2] = out[few, 3] = out[few, 6] = h[r, c]
        out[few, 4], out[few, 5] = h[r, c] < 2, sure[r, c]
    if len(full):
        n, at = count[full], start[full]
        total = lambda v: np.add.reduceat(v, at)
        out[full, 0] = n
        for column, f in ((1, 0.5), (2, 0.75), (3, 0.9)):
            out[full, column] = h1[at + np.rint(f * (n - 1)).astype(int)]
        out[full, 4], out[full, 5] = total((h1 < 2).astype(float)) / n, total(s1) / n
        out[full, 6] = total(h1 * (s1 + 1)) / total(s1 + 1)
    blank = out[:, 2] < 2
    if blank.any():
        spot = shapely.get_coordinates(shapely.centroid(flat[blank]))
        out[blank, 7] = usual(spot[:, 0], spot[:, 1])
    return out


def usual(east, north, reach=20):
    """Median height of the buildings within 80 m of each point, zero where the map shows fewer than 20 cells
    of them. It reads whole cells of the map, so it does not depend on the tile that asks."""
    step = (np.arange(-reach, reach) + 0.5) * 4
    i, j = (v.ravel() for v in np.meshgrid(step, step))
    out = np.zeros(len(east))
    # 1,600 cells per point, so a few hundred points at a time keep this small.
    for part in range(0, len(east), 400):
        some = slice(part, part + 400)
        e, n = (np.floor(v[some] / 4)[:, None] * 4 + d for v, d in ((east, i), (north, j)))
        h = sample("height", e, n).astype("float32")
        h[(h < 2) | (sample("presence", e, n) < 50)] = np.inf
        count = np.isfinite(h).sum(1)
        h.sort(1)
        out[some] = np.where(count >= 20, h[np.arange(len(h)), np.minimum(count // 2, h.shape[1] - 1)], 0)
    return out


def reading(upper, mean):
    """Height in metres from one row of readings(). Between 22 and 40 m it passes from the weighted mean to the
    upper quartile."""
    if upper < 2:
        return 0
    t = min(1, max(0, (upper - 22) / 18))
    return max(3, (1 - t) * mean + t * stretch(upper))


def guess(area, around):
    """Height for a roof on which the map shows nothing. Among 540,000 roofs with a reading, those of 60 to
    90 m2 stand at 0.87 of the median around them and those above 300 m2 at 1.04. Smaller ones stay one storey,
    because lone roofs of that size read 3 m."""
    if area < 60 or not around:
        return 3 if area < 25 else 4 if area < 60 else 6
    return max(3, around * float(np.interp(math.log(area), np.log([75, 120, 220, 480]), [0.87, 0.91, 0.95, 1.04])))


def stretch(h):
    """The height map never exceeds 99 m and flattens towers above about 78 m. Published heights of 60 of
    them give the correction. See heights.json for the sample."""
    return h + 1.0 * max(0, h - 78)


@functools.lru_cache
def published():
    """Entries of heights.json by building id."""
    path = pathlib.Path("scripts/hyderabad/heights.json")
    if not path.exists():
        return {}
    return {key: b for b in json.loads(path.read_text("utf8"))["buildings"] for key in b["ids"]}


def office(attrs):
    text = " ".join(str(attrs.get(k, "")) for k in ("class", "subtype", "@name")).lower()
    return bool(re.search(r"office|commercial|retail|hotel|hospital|mall|tech|software|business|corporate|medical", text))


def estimate(attrs, seen, area, wide=99):
    """Height in metres and its source code. seen is one row of readings()."""
    n, half, upper, high, empty, sure, mean, around = seen
    if attrs.get("@checked"):
        return attrs["height"], int(attrs["@checked"])
    known = published().get(attrs["id"], {})
    if known.get("height"):
        return known["height"], 5
    floors = known.get("floors") or attrs.get("num_floors") or 0
    read = reading(upper, mean)
    mapped = attrs.get("height") or 0
    if 1 <= mapped <= 350:
        # Some mappers entered feet or a plot number. A storey is 2.4 to 6.5 m, or the map must agree.
        fits = 2.4 <= mapped / floors <= 6.5 if floors else not read or mapped < 2.2 * (high + 5)
        if fits and mapped >= 2:
            return mapped, 1
    if 1 <= floors <= 70:
        low, top = HOME * floors, OFFICE * floors
        # A large building read far above its mapped floors is a wrong floor count, not a tall storey.
        if not (area > 800 and half > 1.5 * top and not known):
            if not read:
                return (top if office(attrs) and floors > 2 else low), 2
            return min(top, max(low, read)), 2
    if read:
        return min(read, limit(area, wide)), 3
    return min(guess(area, around), limit(area, wide)), 4


def limit(area, wide):
    """Tallest believable reading for a small outline.

    One or two 4 m cells cover a footprint of 25 m2, and they mix in the taller neighbours: beside other
    houses such footprints read 7 to 8 m at the upper quartile, but 4 to 5 m where they stand alone. Alone,
    footprints of 25 to 40 m2 read 4 m and those of 40 to 60 m2 read 8 m. So up to 25 m2 is one storey,
    40 m2 two, 60 m2 three.

    Beside a tower the map lends its height to every small roof within 10 m, which then stands like a needle.
    Of the buildings with known floors, 97 in 100 below 150 m2 stay under 22 m. The limit opens from there to
    320 m2, the size of the slimmest housing towers, and from 2.2 times the width at 9 m to 6 times at 18 m.
    """
    most = 4 + 0.14 * max(0, area - 25) if area < 60 else 22 if area < 150 else 22 + (area - 150) * 0.46 if area < 320 else 1e3
    slim = 2.2 if wide < 9 else 2.2 + (wide - 9) * 0.42 if wide < 18 and area < 400 else 1e3
    return min(most, max(3, slim * wide))


def width(shape):
    """Short side of the tightest rectangle around a shape."""
    box = shapely.minimum_rotated_rectangle(shape)
    if box.geom_type != "Polygon":
        return 0
    c = shapely.get_coordinates(box)
    return min(math.hypot(*(c[1] - c[0])), math.hypot(*(c[2] - c[1])))


# ---- Large outlines, read cell by cell ----


def outlines(pair):
    """Pieces of one tile that need a second look: large ones and those crossing the tile edge."""
    from reconcile import footprints, metres

    x, y = pair
    k = metres(y)
    core = shapely.box(0, 0, SIZE, SIZE)
    out = []
    for f, a, g in footprints(x, y, asis=True):
        lo, top, hi, bottom = g.bounds
        crosses = lo < 0 or top < 0 or hi > SIZE or bottom > SIZE
        if crosses or g.area * k * k > 700:
            part = g.intersection(core)
            if part.area:
                keep = {n: a[n] for n in ("id", "height", "num_floors", "class", "subtype", "@name", "@geometry_source", "sources", "@checked") if a.get(n)}
                out.append((a["id"], keep, shapely.to_wkb(shapely.transform(part, lambda p: p + [x * SIZE, y * SIZE])), y))
    return out


def edited(attrs):
    """Year and month of the last edit in OpenStreetMap, or nothing for machine-made outlines."""
    m = re.search(r'"update_time":"(\d{4}-\d\d)', attrs.get("sources", ""))
    return m[1] if m else ""


def near(mask, n, need):
    """Cells with at least this share of their (2n+1)-cell square set."""
    p = np.pad(mask.astype(int), n)
    w = np.lib.stride_tricks.sliding_window_view(p, (2 * n + 1, 2 * n + 1)).sum((2, 3))
    return w >= need * (2 * n + 1) ** 2


def pieces(mask, least):
    """Connected areas of a cell mask as polygons in cell units. Nearly rectangular ones become rectangles,
    and steps along a slanted wall become a straight line."""
    import rasterio.features

    out = []
    for g, v in rasterio.features.shapes(mask.astype("uint8"), mask=mask, connectivity=4):
        g = shapely.geometry.shape(g)
        if g.area < least:
            continue
        g = g.buffer(-0.9, join_style="mitre").buffer(0.9, join_style="mitre")
        for q in getattr(g, "geoms", [g]):
            if q.is_empty or q.area < least:
                continue
            q = shapely.Polygon(q.exterior, [r for r in q.interiors if shapely.Polygon(r).area >= 12])
            box = shapely.box(*q.bounds)
            out.append(box if q.area > 0.84 * box.area else shapely.simplify(q, 0.95))
    return out


def register(h, inside):
    """Cells to shift a height window so that tall roofs sit on their outline.

    The survey looks slightly sideways, so the roof of a 60 m tower lands up to 12 m from its base.
    Both arrays carry a margin of 5 cells. Returns the window for the core.
    """
    core = lambda dy, dx: h[5 + dy : h.shape[0] - 5 + dy, 5 + dx : h.shape[1] - 5 + dx]
    inner = inside[5:-5, 5:-5]
    ring = near(inside, 2, 0.01)[5:-5, 5:-5] & ~inner
    wide = near(inside, 2, 0.01)
    ring_all = wide & ~inside
    best = None
    for dy in range(-3, 4):
        for dx in range(-3, 4):
            v = core(dy, dx)
            outer = np.roll(ring_all, (dy, dx), (0, 1))
            score = np.minimum(v[inner], 60).mean() - (np.minimum(h[outer], 60).mean() if outer.any() else 0) - 0.35 * math.hypot(dx, dy)
            if best is None or score > best[0]:
                best = (score, dy, dx)
    return core(*best[1:])


def divide(job):
    """Parts of one outline as (shape in city-wide pixels, height, source, redrawn), or None for open ground."""
    key, attrs, wkbs, y, built_up = job
    from reconcile import metres, polygons

    if attrs.get("@checked"):
        return key, [(None, attrs["height"], int(attrs["@checked"]), False)]
    whole = shapely.union_all([shapely.from_wkb(w) for w in wkbs], grid_size=0.01)
    k = metres(y)
    area = whole.area * k * k
    # Work in metres along the building's own walls.
    centre = shapely.get_coordinates(whole.centroid)[0]
    box = shapely.get_coordinates(shapely.minimum_rotated_rectangle(whole))
    side = max((box[1] - box[0], box[2] - box[1]), key=lambda d: d @ d) if len(box) > 3 else np.array([1.0, 0])
    c, s = side / np.hypot(*side)
    here = shapely.transform(whole, lambda p: (p - centre) @ [[c, -s], [s, c]] * k)
    back = lambda g: shapely.to_wkb(shapely.make_valid(shapely.transform(g, lambda p: p @ [[c, s], [-s, c]] / k + centre)))
    lo, top, hi, bottom = here.bounds
    step = 4 if area < 40000 else 6
    nx, ny = max(1, round((hi - lo) / step)), max(1, round((bottom - top) / step))
    wide, tall = (hi - lo) / nx, (bottom - top) / ny
    gx, gy = np.meshgrid(lo + (np.arange(-5, nx + 5) + 0.5) * wide, top + (np.arange(-5, ny + 5) + 0.5) * tall)
    world = np.c_[gx.ravel(), gy.ravel()] @ [[c, s], [-s, c]] / k + centre
    east, north = (np.array(v) for v in utm.transform((world[:, 0] / SIZE - 8192) * UNIT, (8192 - world[:, 1] / SIZE) * UNIT))
    dx, dy = offset(*(int(v) for v in centre // SIZE))
    h, sure = (sample(kind, east + dx, north + dy).reshape(gx.shape) for kind in ("height", "presence"))
    inside = shapely.contains_xy(here, gx, gy)
    if not inside.any():
        inside[5 + ny // 2, 5 + nx // 2] = True
    h = register(h, inside) if area > 700 else h[5:-5, 5:-5]
    sure, inside, gx, gy = (v[5:-5, 5:-5] for v in (sure, inside, gx, gy))

    def look(cells, presence):
        v, w = h[cells].astype(float), sure[cells] + 1.0
        q = np.sort(v)
        spread = [q[int(round(f * (len(q) - 1)))] for f in (0.5, 0.75, 0.9)]
        around = 0 if spread[1] >= 2 else usual(*(np.array([t]) + d for t, d in zip(utm.transform((centre[0] / SIZE - 8192) * UNIT, (8192 - centre[1] / SIZE) * UNIT), (dx, dy))))[0]
        return (len(q), *spread, (q < 2).mean(), presence, (v * w).sum() / w.sum(), around)

    value, source = estimate(attrs, look(inside, float(sure[inside].mean())), area, width(here))
    single = [(None, value, source, False)]
    if area <= 700:
        return key, single
    cell = wide * tall
    machine = attrs.get("@geometry_source") != "OpenStreetMap"
    empty = inside & (h < 2) & (sure < OPEN)
    share = empty.sum() / inside.sum()
    clip = lambda parts: shapely.make_valid(shapely.transform(shapely.union_all(parts), lambda p: p * [wide, tall] + [lo, top])).intersection(here)
    settled = source not in (1, 5) and not attrs.get("num_floors")
    if share > 0.95 and settled:
        # Nothing stood here in 2023. An older outline is then a yard, a field or a cleared site, and so is a
        # detection that the 2021 land cover does not call built. The rest may be new since, and stays.
        if not machine and "" < edited(attrs) < "2023-04" or built_up < 0.25 and area > 1500:
            return key, None
    built = inside
    if not machine and area > 1500 and 0.3 < share <= 0.95:
        # A campus drawn as one block. Keep the houses in it.
        full = near(~empty & inside, 1, 0.5) & inside
        keep = pieces(full, max(3, 90 / cell))
        solid = clip(keep) if keep else None
        if solid is not None and solid.area > 0.03 * area:
            inner = shapely.contains_xy(solid, gx, gy) & inside
            if inner.any():
                here, built, area = solid, inner, solid.area
                value, source = estimate(attrs, look(built, 60.0), area, width(here))
                single = [(back(here), value, source, True)]
    if source in (1, 5) and area < 4000:
        return key, single
    # A clear step in height separates a tower from its podium.
    v = h[built].astype(float)
    if np.percentile(v, 92) - np.percentile(v, 20) < 10:
        return key, single
    best = None
    for t in np.arange(max(6, v.min() + 3), v.max() - 2, 2):
        a, b = v[v < t], v[v >= t]
        if len(a) * cell < 250 or len(b) * cell < 250:
            continue
        spread = len(a) * len(b) * (a.mean() - b.mean()) ** 2
        if best is None or spread > best[0]:
            best = (spread, t, a.mean(), b.mean())
    if not best or best[3] - best[2] < max(9, 0.42 * best[3]):
        return key, single
    # A strip of two cells along a wall is the roof's sideways smear, so a podium is at least three deep.
    low = near((h < best[1]) & built, 1, 0.5) & built
    low = near(near(low, 1, 1), 1, 0.01) & built
    ground = pieces(low | near(low, 1, 0.01) & ~built, max(9, 200 / cell))
    podium = clip(ground) if ground else None
    if podium is None or podium.area < max(200, 0.12 * area):
        return key, single
    tower = here.difference(podium).buffer(-4, join_style="mitre").buffer(4, join_style="mitre").intersection(here)
    tower = shapely.union_all([g for g in polygons(tower) if g.area > 120])
    if tower.area < 250:
        return key, single
    podium = here.difference(tower)
    floors = published().get(key, {}).get("floors") or attrs.get("num_floors") or 0
    out = []
    for g in polygons(tower):
        inner = h[shapely.contains_xy(g, gx, gy) & built].astype(float)
        if not len(inner):
            return key, single
        r = stretch(float(np.percentile(inner, 75)))
        if source in (1, 5):
            r = value
        elif source == 2:
            r = min(OFFICE * floors, max(HOME * floors, r))
        out.append((back(g), r, source if source != 4 else 3, bool(single[0][0])))
    # The podium is read away from the tower, whose reading spreads two cells wide.
    apart = built & (h < best[1]) & ~shapely.contains_xy(tower.buffer(7), gx, gy)
    level = np.percentile(h[apart], 60) if apart.sum() * cell > 100 else np.percentile(h[built & (h < best[1])], 30)
    out.append((back(podium), float(level) if level >= 4 else 4, 3 if level >= 4 else 4, bool(single[0][0])))
    return key, out


def cover():
    """Share of 2021 land cover called built, around a point given in city-wide pixels."""
    import rasterio
    from rasterio.windows import from_bounds

    with rasterio.open("tmp/cover.tif") as src:
        window = from_bounds(78.15, 17.05, 78.8, 17.7, src.transform).round_offsets().round_lengths()
        a, place = src.read(1, window=window), ~src.window_transform(window)

    def at(x, y, r):
        lng, lat = x / SIZE / 16384 * 360 - 180, math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * y / SIZE / 16384))))
        i, j = (int(v) for v in place * (lng, lat))
        n = max(1, round(r / 10))
        part = a[max(0, j - n) : j + n + 1, max(0, i - n) : i + n + 1]
        return float((part == 50).mean()) if part.size else 1.0

    return at


def survey(pool, grid):
    """Write tmp/massing.pickle: the parts of every large or tile-crossing building by id."""
    found, about = collections.defaultdict(list), {}
    for part in pool.map(outlines, grid, chunksize=8):
        for key, attrs, wkb, y in part:
            found[key].append(wkb)
            about[key] = (attrs, y)
    land = cover()
    jobs = []
    for key, wkbs in found.items():
        attrs, y = about[key]
        b = shapely.total_bounds([shapely.from_wkb(w) for w in wkbs])
        jobs.append((key, attrs, wkbs, y, land((b[0] + b[2]) / 2, (b[1] + b[3]) / 2, max(b[2] - b[0], b[3] - b[1]) * 0.2)))
    out, count = {}, collections.Counter()
    for key, parts in pool.map(divide, jobs, chunksize=200):
        out[key] = parts
        count["open ground" if parts is None else "tower and podium" if len(parts) > 1 else "yards removed" if parts[0][3] else "whole"] += 1
    MAPPED.write_bytes(pickle.dumps(out))
    print("Large outlines", dict(count), flush=True)


@functools.lru_cache
def load():
    return pickle.loads(MAPPED.read_bytes()) if MAPPED.exists() else {}
