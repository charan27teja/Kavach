"""How far the rivers have to rise before their water reaches a spot, written to rise.pmtiles and rise.json.

Run after terrain.py: node tmp/turn.mjs heavy -- tmp/geo/Scripts/python.exe scripts/hyderabad/rise.py
The idea is the "height above nearest drainage" of the US National Weather Service: ground height minus the water
level of the nearest river. Low ground behind a ridge stays dry until the ridge itself is under, so every spot takes
the lowest route from the river. It knows nothing of time, rain, drains, walls or how much water really comes.
"""

import gzip, heapq, io, json, math, pathlib, re, sys
import numpy as np
import shapely

sys.path.insert(0, str(pathlib.Path(__file__).parent))
from build import grid, publish, root, finish
from terrain import NX, NY, X0, Y0, PIXEL, cells

TOP = 12.6  # metres. Beyond this a spot counts as out of reach.
FAR = 255
UNIT = 0.05  # metres in one grey step
# The rivers begin at the gates of Osman Sagar and Himayat Sagar. Behind the dams the lakes have a level of their own.
BEHIND = [(78.0, 17.0, 78.3178, 17.8), (78.0, 17.0, 78.3652, 17.345)]  # west, south, east, north
RIVERS = {"Musi River", "Musi", "Musa", "Musa River", "Esi River"}


def ground():
    from PIL import Image
    from pmtiles.reader import MmapSource, all_tiles

    a = np.full((NY * 256, NX * 256), np.nan, "float32")
    with open(root / "relief.pmtiles", "rb") as f:
        for (z, x, y), data in all_tiles(MmapSource(f)):
            if z == 13:
                p = np.asarray(Image.open(io.BytesIO(data)).convert("RGB")).astype("float32")
                a[(y - Y0) * 256 : (y - Y0 + 1) * 256, (x - X0) * 256 : (x - X0 + 1) * 256] = p[..., 0] * 256 + p[..., 1] + p[..., 2] / 256 - 32768
    return a


def at(lng, lat):
    """A place in cells of the grid."""
    return ((lng + 180) / 360 * 8192 - X0) * 256, ((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) * 4096 - Y0) * 256


def riverbed(shape):
    """The cells of the Musi and the Esi. Drains and streams fill from them through the low ground, as in a real flood."""
    import rasterio.features
    from mapbox_vector_tile.Mapbox.vector_tile_pb2 import tile
    from pmtiles.reader import MmapSource, all_tiles
    from reconcile import attributes, lines, shape as outline

    core = shapely.box(0, 0, 4096, 4096)
    course, banks = [], []
    with open(root / "base.pmtiles", "rb") as f:
        for (_, x, y), data in all_tiles(MmapSource(f)):
            move = lambda p: p / 16 + [(x - X0) * 256, (y - Y0) * 256]
            for layer in tile.FromString(gzip.decompress(data)).layers:
                if layer.name != "water":
                    continue
                for g, attrs in attributes(layer):
                    if g.type == 2 and attrs.get("name") in RIVERS:
                        course += [shapely.transform(shapely.LineString(p).intersection(core), move) for p in lines(g) if len(p) > 1]
                    elif g.type == 3 and attrs.get("kind") == "river":
                        banks.append(shapely.transform(outline(g).intersection(core.buffer(2)), move))
    lakes = shapely.union_all([shapely.box(*at(w, n), *at(e, s)) for w, s, e, n in BEHIND])
    line = shapely.union_all([c for c in course if not c.is_empty]).difference(lakes)
    inside = rasterio.features.rasterize([(line, 1)], shape, dtype="uint8", all_touched=True).astype(bool)
    joined = shapely.union_all(banks).difference(lakes)
    for g in getattr(joined, "geoms", [joined]):
        if g.intersection(line).length > 3:
            box, m = cells(g, shape, 1)
            if box is not None:
                inside[box] |= m
    return inside


def nearest(seed, reach=256):
    """Index of the closest seed cell for every cell, by jump flooding."""
    h, w = seed.shape
    best = np.where(seed, np.arange(h * w).reshape(h, w), -1).astype("int32")
    v, u = np.mgrid[:h, :w].astype("int32")
    dist = np.where(seed, 0, 2**30).astype("int32")
    step = reach
    while step:
        for dv in (-step, 0, step):
            for du in (-step, 0, step):
                if not (dv or du):
                    continue
                to = np.s_[max(0, dv) : h + min(0, dv), max(0, du) : w + min(0, du)]
                of = np.s_[max(0, -dv) : h + min(0, -dv), max(0, -du) : w + min(0, -du)]
                k = best[of]
                d = np.where(k >= 0, (v[to] - k // w) ** 2 + (u[to] - k % w) ** 2, 2**30)
                closer = d < dist[to]
                dist[to] = np.where(closer, d, dist[to])
                best[to] = np.where(closer, k, best[to])
        step //= 2
    return best, np.sqrt(dist)


def soften(a, n, times=3):
    """Box blur, repeated. The water level must not jump where two bends of a river are equally close."""
    for _ in range(times):
        for axis in (0, 1):
            c = np.cumsum(np.pad(a, [(n + 1, n) if i == axis else (0, 0) for i in (0, 1)], mode="edge"), axis=axis, dtype="float64")
            hi, lo = [np.take(c, range(s, s + a.shape[axis]), axis=axis) for s in (2 * n + 1, 0)]
            a = ((hi - lo) / (2 * n + 1)).astype("float32")
    return a


def reach(height, river):
    """The lowest rise at which water arrives, going round everything higher."""
    out = np.full(height.shape, np.inf, "float32")
    h, w = height.shape
    flat, res = np.where(np.isfinite(height), height, 1e9).ravel().tolist(), out.ravel()
    done = river.ravel().copy()
    res[done] = 0
    heap = []
    rim = river & ~(np.roll(river, 1, 0) & np.roll(river, -1, 0) & np.roll(river, 1, 1) & np.roll(river, -1, 1))
    heap = [(0.0, int(i)) for i in np.flatnonzero(rim)]
    heapq.heapify(heap)
    known = done.tolist()
    while heap:
        level, i = heapq.heappop(heap)
        x = i % w
        for j in (i - w, i + w, i - 1 if x else -1, i + 1 if x < w - 1 else -1):
            if 0 <= j < h * w and not known[j]:
                known[j] = True
                next_ = max(level, flat[j])
                if next_ <= TOP:
                    res[j] = next_
                    heapq.heappush(heap, (next_, j))
    return out


def houses(rise):
    """How many buildings stand where the water arrives, for every quarter metre."""
    from mapbox_vector_tile.Mapbox.vector_tile_pb2 import tile
    from pmtiles.reader import MmapSource, Reader
    from reconcile import attributes, lines

    levels = []
    with open(root / "hyderabad.pmtiles", "rb") as f:
        archive = Reader(MmapSource(f))
        for x, y in grid:
            u, v = (x - 2 * X0) * 128, (y - 2 * Y0) * 128
            here = rise[v : v + 128, u : u + 128]
            data = archive.get(14, x, y) if (here <= 10).any() else None
            for layer in tile.FromString(gzip.decompress(data)).layers if data else ():
                if layer.name != "structures":
                    continue
                for g, _ in attributes(layer):
                    if g.type != 3:
                        continue
                    ring = np.asarray(lines(g)[0])
                    # A building on a tile edge is in both tiles. Its middle lies in one of them.
                    i, j = np.floor((ring.min(0) + ring.max(0)) / 64).astype(int)
                    if 0 <= i < 128 and 0 <= j < 128 and here[j, i] <= 10:
                        levels.append(here[j, i])
    return np.histogram(levels, np.arange(0, 10.25, 0.25))[0].cumsum().tolist()


def compute():
    a = ground()
    river = riverbed(a.shape) & np.isfinite(a)
    k, far = nearest(river)
    level = np.where(k >= 0, np.nan_to_num(a).ravel()[np.maximum(k, 0)], -1e4).astype("float32")
    water = np.where(k >= 0, soften(np.where(k >= 0, level, np.nanmedian(a)), 5), -1e4)
    water = np.where(river, a, water)
    height = np.where(far * PIXEL < 4000, a - water, 1e9)
    for w, s, e, n in BEHIND:
        (x0, y0), (x1, y1) = at(w, n), at(e, s)
        height[max(0, int(y0)) : int(y1), max(0, int(x0)) : int(x1)] = 1e9
    return reach(np.maximum(height, 0), river), river


def write(rise):
    from PIL import Image
    from pmtiles.tile import TileType, zxy_to_tileid

    grey = np.where(rise <= TOP, np.rint(rise / UNIT), FAR)
    with publish(root / "rise.pmtiles") as w:
        images = {}
        for z in range(13, 9, -1):
            shift = 13 - z
            for x, y in {(x // 2 ** (14 - z), y // 2 ** (14 - z)) for x, y in grid}:
                size, (u, v) = 256 << shift, ((x << shift) - X0, (y << shift) - Y0)
                part = np.full((size, size), FAR, "float32")
                j0, i0 = max(0, -v * 256), max(0, -u * 256)
                got = grey[max(0, v * 256) : max(0, v * 256 + size), max(0, u * 256) : max(0, u * 256 + size)]
                part[j0 : j0 + got.shape[0], i0 : i0 + got.shape[1]] = got
                part = part.reshape(256, 1 << shift, 256, 1 << shift).mean((1, 3))
                b = io.BytesIO()
                Image.fromarray(np.rint(part).astype("uint8"), "L").save(b, format="PNG", optimize=True)
                images[zxy_to_tileid(z, x, y)] = b.getvalue()
        for key in sorted(images):
            w.write_tile(key, images[key])
        finish(w, TileType.PNG, "Rise of the rivers that reaches a spot, from the ground of this map")


if __name__ == "__main__":
    rise, river = compute()
    np.save("tmp/rise.npy", rise)
    write(rise)
    print("written", flush=True)
    count = houses(rise)
    city = json.loads(pathlib.Path("data/hyderabad.json").read_text(encoding="utf-8"))
    lng, lat = [np.array([p[k] for p in city["floods"]]) for k in ("lng", "lat")]
    past = []
    for p in city["floods"]:
        x, y = at(p["lng"], p["lat"])
        n = max(1, round(p["radius"] / PIXEL))
        v, u = np.mgrid[-n : n + 1, -n : n + 1]
        area = rise[int(y) - n : int(y) + n + 1, int(x) - n : int(x) + n + 1][v * v + u * u <= n * n]
        if rise[int(y), int(x)] <= 10:
            past.append(dict(name=re.split(r",| and ", p["name"])[0], year=int(p["date"][:4]), lat=p["lat"], lng=p["lng"], rise=round(float(rise[int(y), int(x)]), 1)))
        print(p["id"].ljust(18), "at the pin", round(float(rise[int(y), int(x)]), 1), "| share of the circle under at 1..8 m:", [round(float((area <= m).mean()), 2) for m in range(1, 9)])
    print("cells reached at 1..8 m, km2:", [round(float((rise <= m).sum() * PIXEL**2 / 1e6), 1) for m in range(1, 9)], "river", round(float(river.sum() * PIXEL**2 / 1e6), 1))
    print("buildings at 1..8 m:", [count[4 * m - 1] for m in range(1, 9)])
    (root / "rise.json").write_text(json.dumps({"step": 0.25, "buildings": count, "past": sorted(past, key=lambda p: p["rise"])}, indent=1))
