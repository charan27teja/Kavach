"""Real roof colours, worked out from six Sentinel-2 pictures of spring 2026 and written into hyderabad.pmtiles.

Once: roofs.py fetch. After every build.py: node tmp/turn.mjs heavy -- tmp/geo/Scripts/python.exe scripts/hyderabad/roofs.py

A Sentinel-2 pixel is 10 m wide and blurred, so it mixes several houses with the lanes between them. But the outlines are
known, and every picture cuts the city into pixels at a slightly different place. So the question is turned
round: which colour must every roof and every patch of ground have, so that the blurred city looks like all the pictures?
Large roofs get their own colour this way. A small house gets the colour of its few closest neighbours.
"""

import gzip, hashlib, json, math, os, pathlib, sys
from concurrent.futures import ThreadPoolExecutor
import numpy as np

sys.path.insert(0, str(pathlib.Path(__file__).parent))
from build import extent, grid, root

COGS = "https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/"
# March to May: the sun stands highest and shadows are short. Every pass is published on two grids, UTM 43 and 44.
SCENES = [f"{zone[:2]}/{zone[2]}/{zone[3:]}/2026/{int(day[:2])}/S2{sat}_{zone}_2026{day}_{n}_L2A" for sat, day, a, b in [
    ("B", "0313", 0, 0), ("B", "0402", 1, 1), ("C", "0407", 0, 0),
] for zone, n in (("44QKE", a), ("43QHV", b))]
STACK = pathlib.Path("tmp/roofs")


def fetch(scene):
    """Blue, green and red of one scene, cut to the city."""
    import rasterio
    from rasterio.warp import transform_bounds
    from rasterio.windows import from_bounds

    path = STACK / (scene.split("/")[-1] + ".tif")
    if path.exists():
        return
    layers = []
    for band in ("B02", "B03", "B04"):
        for turn in range(5):
            try:
                with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", GDAL_HTTP_MERGE_CONSECUTIVE_RANGES="YES", GDAL_HTTP_MAX_RETRY="4", GDAL_HTTP_RETRY_DELAY="3"), rasterio.open(f"/vsicurl/{COGS}{scene}/{band}.tif") as src:
                    w, s, e, n = transform_bounds(4326, src.crs, extent[0], extent[3], extent[2], extent[1])
                    window = from_bounds(w - 200, s - 200, e + 200, n + 200, src.transform).round_offsets().round_lengths()
                    layers.append(src.read(1, window=window, boundless=True, fill_value=0))
                    crs, at = src.crs, src.window_transform(window)
                break
            except rasterio.errors.RasterioIOError:
                if turn == 4:
                    raise
    part = path.with_suffix(".part")
    with rasterio.open(part, "w", driver="GTiff", height=layers[0].shape[0], width=layers[0].shape[1], count=3, dtype="uint16", crs=crs, transform=at, compress="deflate", predictor=2, tiled=True) as out:
        for i, a in enumerate(layers, 1):
            out.write(a, i)
    part.replace(path)
    print(path.name, layers[0].shape, "middle", [int(np.median(a[a > 0])) for a in layers], "empty", round(float((layers[0] == 0).mean()), 3), flush=True)


CELLS = 480  # cells of the working grid along one z14 tile, 4.9 m each
FINE = 4  # outlines are drawn four times finer, so a cell knows which share of it each roof covers
EDGE = 48  # cells beyond a tile, for roofs that reach over
BLUR = 1.08  # standard deviation in cells of what one Sentinel-2 pixel sees, with the rounding to cells
# Reflectance x 10,000: misfit of a picture, variety among neighbouring roofs, change of the ground from cell to cell.
BRIGHT = 150.0, 600.0, 220.0
# The three bands lie a few metres apart, which looks like colour on small roofs. They keep to the hue of their street.
HUE = 110.0, (45.0, 260.0), 60.0


def outlines(job):
    """Which share of which cell every roof covers. A roof on a tile edge belongs to the tile that holds its middle."""
    import rasterio.features
    import shapely
    from mapbox_vector_tile.Mapbox.vector_tile_pb2 import tile
    from pmtiles.reader import MmapSource, Reader
    from reconcile import shape

    path, x, y = job
    out = STACK / "cells" / f"{x}-{y}.npz"
    if out.exists() and out.stat().st_mtime > pathlib.Path(path).stat().st_mtime:
        with np.load(out) as d:
            return len(d["area"])
    with open(path, "rb") as f:
        data = Reader(MmapSource(f)).get(14, x, y)
    n, shapes, middle, area = (CELLS + 2 * EDGE) * FINE, [], [], []
    for layer in tile.FromString(gzip.decompress(data)).layers if data else ():
        if layer.name == "structures":
            for f in layer.features:
                g = shape(f)
                c = g.centroid
                if 0 <= c.x < 4096 and 0 <= c.y < 4096 and g.area > 0:
                    shapes.append(shapely.transform(g, lambda p: (p / 4096 * CELLS + EDGE) * FINE))
                    middle.append((c.x, c.y))
                    area.append(g.area)
    if shapes:
        label = rasterio.features.rasterize([(g, i + 1) for i, g in enumerate(shapes)], (n, n), dtype="int32")
        v, u = np.nonzero(label)
        cell = (v // FINE).astype("int64") * (CELLS + 2 * EDGE) + u // FINE
        key, share = np.unique(cell * (len(shapes) + 1) + label[v, u], return_counts=True)
        cell, who = key // (len(shapes) + 1), key % (len(shapes) + 1) - 1
    else:
        cell, who, share = [np.zeros(0, int)] * 3
    np.savez(out, cell=cell.astype("int32"), who=who.astype("int32"), share=share.astype("uint8"), middle=np.array(middle, "float32").reshape(-1, 2), area=np.array(area, "float32"))
    return len(shapes)


def blurred(a):
    """What the satellite sees of a picture. The blur is even, so it is its own adjoint."""
    r = 3
    k = np.exp(-0.5 * (np.arange(-r, r + 1) / BLUR) ** 2)
    k = (k / k.sum()).astype("float32")
    for axis in (0, 1):
        b = np.moveaxis(a, axis, 0)
        c = b * k[r]
        for i in range(1, r + 1):
            c[i:] += b[:-i] * k[r + i]
            c[:-i] += b[i:] * k[r + i]
        a = np.moveaxis(c, 0, axis)
    return a


def pictures(u0, v0, h, w, scenes, shifts):
    """All scenes laid on the cells of one block: the mean of the pixels that fall into a cell, and how many did."""
    import rasterio
    from rasterio.windows import Window
    from pyproj import Transformer

    total, count = np.zeros((3, h * w), "float32"), np.zeros(h * w, "float32")
    side = 40075016.68557849 / 2**14 / CELLS
    for scene, (gain, offset, move) in zip(scenes, shifts):
        with rasterio.open(STACK / (scene.split("/")[-1] + ".tif")) as src:
            to, back = Transformer.from_crs(3857, src.crs, always_xy=True), Transformer.from_crs(src.crs, 3857, always_xy=True)
            corner = lambda i, j: to.transform((u0 + i) * side - 20037508.342789244, 20037508.342789244 - (v0 + j) * side)
            e, n = np.array([corner(i, j) for i in (0, w) for j in (0, h)]).T
            c0, r0 = ~src.transform * (e.min(), n.max())
            c1, r1 = ~src.transform * (e.max(), n.min())
            c0, r0, c1, r1 = int(c0) - 1, int(r0) - 1, int(c1) + 2, int(r1) + 2
            a = src.read(window=Window(c0, r0, c1 - c0, r1 - r0), boundless=True, fill_value=0).astype("float32")
            # The step from one map grid to the other is as good as straight over a few kilometres.
            i, j = np.meshgrid(np.arange(a.shape[2]) + 0.5, np.arange(a.shape[1]) + 0.5)
            q = lambda i, j: back.transform(*(src.transform * (c0 + i, r0 + j)))
            at = [np.array(q(i_, j_)) for i_, j_ in ((0, 0), (a.shape[2], 0), (0, a.shape[1]), (a.shape[2], a.shape[1]))]
            s, t = i / a.shape[2], j / a.shape[1]
            X, Y = [at[0][k] * (1 - s) * (1 - t) + at[1][k] * s * (1 - t) + at[2][k] * (1 - s) * t + at[3][k] * s * t for k in (0, 1)]
        u = np.floor((X + 20037508.342789244) / side - u0 + move[0]).astype(int)
        v = np.floor((20037508.342789244 - Y) / side - v0 + move[1]).astype(int)
        ok = (u >= 0) & (u < w) & (v >= 0) & (v < h) & (a > 0).all(0)
        cell = v[ok] * w + u[ok]
        count += np.bincount(cell, minlength=h * w).astype("float32")
        for b in range(3):
            total[b] += np.bincount(cell, (a[b][ok] - offset[b]) / gain[b], minlength=h * w).astype("float32")
    return (total / np.maximum(count, 1)).reshape(3, h, w), count.reshape(h, w)


def roofs_in(x0, y0, nx, ny, pad):
    """The roofs of a block of tiles with a rim around it. Returns cell, owner and share, then tile, middle and area of each roof."""
    h, w = ny * CELLS + 2 * pad, nx * CELLS + 2 * pad
    cells, who, share, home, middle, area, n = [], [], [], [], [], [], 0
    for x in range(x0 - 1, x0 + nx + 1):
        for y in range(y0 - 1, y0 + ny + 1):
            path = STACK / "cells" / f"{x}-{y}.npz"
            if not path.exists():
                continue
            with np.load(path) as d:
                v, u = np.divmod(d["cell"], CELLS + 2 * EDGE)
                u, v = u - EDGE + (x - x0) * CELLS + pad, v - EDGE + (y - y0) * CELLS + pad
                ok = (u >= 0) & (u < w) & (v >= 0) & (v < h)
                cells.append(v[ok] * w + u[ok])
                who.append(d["who"][ok] + n)
                share.append(d["share"][ok] / FINE**2)
                m = len(d["area"])
                home.append(np.tile([x, y], (m, 1)))
                middle.append(d["middle"])
                area.append(d["area"])
                n += m
    return h, w, np.concatenate(cells), np.concatenate(who), np.concatenate(share).astype("float32"), np.concatenate(home), np.concatenate(middle), np.concatenate(area)


def solve(y, count, cell, who, share, n, limits, rounds=2, steps=8):
    """One value for every roof and every patch of ground that explains the pictures best, by conjugate gradients."""
    NOISE, SPREAD, GROUND = limits

    h, w = count.shape
    free = np.clip(1 - np.bincount(cell, share, minlength=h * w), 0, 1).astype("float32").reshape(h, w)
    weight = count / NOISE**2
    size = np.bincount(who, share, minlength=n).astype("float32")
    if isinstance(SPREAD, tuple):
        # From the first value for a roof below 70 m2 to the second one above 500 m2.
        SPREAD = np.interp(size * 23.6, (70, 500), SPREAD).astype("float32")
    scene = lambda c, g: np.bincount(cell, c[who] * share, minlength=h * w).astype("float32").reshape(h, w) + free * g
    spread = lambda r: (np.bincount(who, r.ravel()[cell] * share, minlength=n).astype("float32"), free * r)

    def smooth(g):
        out = np.zeros_like(g)
        for axis in (0, 1):
            b, o = np.moveaxis(g, axis, 0), np.moveaxis(out, axis, 0)
            d = (b[1:] - b[:-1]) / GROUND**2
            o[1:] += d
            o[:-1] -= d
        return out

    def around(c):
        """The usual roof colour nearby. Houses of one street were built and painted alike."""
        top, low = [np.bincount(cell, share * k, minlength=h * w).astype("float32").reshape(h, w) for k in (c[who], np.ones(len(who), "float32"))]
        for _ in range(6):
            top, low = blurred(top), blurred(low)
        near = top / np.maximum(low, 1e-3)
        return np.bincount(who, near.ravel()[cell] * share, minlength=n).astype("float32") / np.maximum(size, 1e-3)

    level = float(np.median(y[count > 0])) if (count > 0).any() else 0.0
    c, g, usual = np.full(n, level, "float32"), np.full((h, w), level, "float32"), np.full(n, level, "float32")
    apply = lambda c, g: (lambda a: (a[0] + c / SPREAD**2, a[1] + smooth(g) + g * 1e-9))(spread(blurred(weight * blurred(scene(c, g)))))
    # Large and small roofs react very differently, so each step is measured by how much the pictures see of a roof.
    kept = float((np.exp(-0.5 * (np.arange(-3, 4) / BLUR) ** 2) / np.exp(-0.5 * (np.arange(-3, 4) / BLUR) ** 2).sum()).max()) ** 2
    dense = float(weight.mean())
    e1 = 1 / (np.bincount(who, share * np.minimum(1, kept + 0.6 * size[who] / (size[who] + 8)), minlength=n).astype("float32") * dense + 1 / SPREAD**2)
    e2 = 1 / (free * free * dense * 0.5 + 2 / GROUND**2)
    for turn in range(rounds):
        r1, r2 = spread(blurred(weight * (y - blurred(scene(c, g)))))
        r1, r2 = r1 + (usual - c) / SPREAD**2, r2 - smooth(g)
        z1, z2 = e1 * r1, e2 * r2
        p1, p2, rr = z1.copy(), z2.copy(), float((r1 * z1).sum() + (r2 * z2).sum())
        for _ in range(steps):
            q1, q2 = apply(p1, p2)
            a = rr / max(float((p1 * q1).sum() + (p2 * q2).sum()), 1e-20)
            c, g, r1, r2 = c + a * p1, g + a * p2, r1 - a * q1, r2 - a * q2
            z1, z2 = e1 * r1, e2 * r2
            new = float((r1 * z1).sum() + (r2 * z2).sum())
            p1, p2, rr = z1 + new / rr * p1, z2 + new / rr * p2, new
        usual = around(c)
    return c, blurred(scene(c, g))


def paints(seen, count, cell, who, share, n, **k):
    """Blue, green and red of every roof: first its brightness, then how far each band departs from it."""
    light = seen.mean(0)
    c, _ = solve(light, count, cell, who, share, n, BRIGHT, **k)
    blue, red = (solve(seen[b] - light, count, cell, who, share, n, HUE, **k)[0] for b in (0, 2))
    return np.array([c + blue, c - blue - red, c + red])


def ready():
    return [s for s in SCENES if (STACK / (s.split("/")[-1] + ".tif")).exists()]


def measure(job):
    """Gain, offset and shift that lay one scene over the first one, measured in a few built-up tiles."""
    scene, first, spots = job
    pad, plain, pairs, moves = 8, (np.ones(3), np.zeros(3)), [[], [], []], []
    for x, y in spots:
        h, w, cell, who, share, *_ , area = roofs_in(x, y, 1, 1, pad)
        view = lambda s, move: pictures(x * CELLS - pad, y * CELLS - pad, h, w, [s], [(*plain, move)])

        def misfit(move):
            seen, count = view(scene, move)
            _, fit = solve(seen[2], count, cell, who, share, len(area), BRIGHT, rounds=1)
            return float((seen[2] - fit)[count > 0].std())

        # Outlines and picture lie right where the roofs explain most of it. First from west to east, then from north to south.
        best = [0.0, 0.0]
        for k in (0, 1):
            tries = [misfit([d if i == k else best[i] for i in (0, 1)]) for d in (-2, -1, 0, 1)]
            i = min(max(int(np.argmin(tries)), 1), 2)
            low, middle, high = tries[i - 1 : i + 2]
            best[k] = i - 2 + float(np.clip(0.5 * (low - high) / max(low - 2 * middle + high, 1e-6), -1, 1))
        moves.append(best)
        # Means over about 150 m, so that a shift by a few metres does not matter.
        coarse = lambda p, c: (lambda t, n: (t / np.maximum(n, 1)).ravel())(*[v[pad:-pad, pad:-pad].reshape(CELLS // 30, 30, -1, 30).sum((1, 3)) for v in (p * c, c)])
        here, there = view(first, (0, 0)), view(scene, (0, 0))
        for b in range(3):
            pairs[b].append(np.stack([coarse(here[0][b], here[1]), coarse(there[0][b], there[1])]))
    gain, offset = [], []
    for band in pairs:
        here, there = np.concatenate(band, 1)
        gain.append(there.std() / here.std())
        offset.append(there.mean() - gain[-1] * here.mean())
    return np.array(gain, "float32"), np.array(offset, "float32"), tuple(np.median(moves, 0))


def tone(c):
    """Blue, green and red reflectance x 10,000 as screen colours, exposed so that plain concrete comes out a middle grey."""
    # The green band of the satellite is narrower than what the eye takes for green, and reads a little lower.
    v = np.maximum(np.asarray(c) * [1, 1.03, 1] / 1e4 * 1.9, 0.09)  # darker ones lie in the shadow of a tower
    v = np.where(v > 0.6, 0.6 + 0.3 * (1 - np.exp(-(v - 0.6) / 0.3)), v)
    return 255 * (1.055 * v ** (1 / 2.4) - 0.055)


def colour(job):
    """Screen colours of the roofs of one tile."""
    x, y, scenes, shifts = job
    pad = 24
    h, w, cell, who, share, home, _, area = roofs_in(x, y, 1, 1, pad)
    mine = (home == (x, y)).all(1)
    if not mine.any():
        return x, y, np.zeros((0, 3), "float32")
    seen, count = pictures(x * CELLS - pad, y * CELLS - pad, h, w, scenes, shifts)
    return x, y, paints(seen, count, cell, who, share, len(area))[:, mine].T


def pack(rgb):
    """Red, green and blue in six bits each."""
    r, g, b = np.clip(np.rint(np.asarray(rgb) / 255 * 63), 0, 63).astype(int).tolist()
    return r << 12 | g << 6 | b


def painted(job):
    """One tile of hyderabad.pmtiles with the property c on every roof that was seen."""
    from mapbox_vector_tile.Mapbox.vector_tile_pb2 import tile
    from pmtiles.reader import MmapSource, Reader
    from reconcile import shape

    path, x, y = job
    with open(path, "rb") as f:
        raw = Reader(MmapSource(f)).get(14, x, y)
    data, known = tile.FromString(gzip.decompress(raw)), {}
    for i in (x - 1, x, x + 1):
        for j in (y - 1, y, y + 1):
            if (STACK / "paint" / f"{i}-{j}.npy").exists():
                with np.load(STACK / "cells" / f"{i}-{j}.npz") as d:
                    middle = d["middle"]
                near = np.abs(middle / 4096 + [i - x, j - y] - 0.5).max(1) < 0.6
                paint = tone(np.load(STACK / "paint" / f"{i}-{j}.npy"))[:, ::-1]
                for (u, v), c in zip(np.rint(middle[near] + np.array([i - x, j - y]) * 4096).astype(int).tolist(), paint[near]):
                    known[u, v] = c
    done = 0
    for layer in data.layers:
        if layer.name != "structures":
            continue
        if "c" not in layer.keys:
            layer.keys.append("c")
        key = list(layer.keys).index("c")
        places = {v.uint_value: i for i, v in enumerate(layer.values) if v.HasField("uint_value")}
        for f in layer.features:
            if key in f.tags[::2]:
                kept = [t for pair in zip(f.tags[::2], f.tags[1::2]) if pair[0] != key for t in pair]
                del f.tags[:]
                f.tags.extend(kept)
            m = shape(f).centroid
            c = known.get((round(m.x), round(m.y)))
            if c is None:
                continue
            c = pack(c)
            if c not in places:
                places[c] = len(layer.values)
                layer.values.add().uint_value = c
            f.tags.extend([key, places[c]])
            done += 1
    return x, y, gzip.compress(data.SerializeToString(), 6, mtime=0), done


def digest(paths, *more):
    """Changes as soon as an outline, a setting or a picture changes. Finished tiles are kept as long as it stays the same."""
    h = hashlib.sha1(repr((BLUR, BRIGHT, HUE, more)).encode())
    for path in paths:
        if path.exists():
            with np.load(path) as d:
                for name in sorted(d.files):
                    h.update(d[name].tobytes())
    return h.hexdigest()


def main(only=(), part=None):
    """The whole city, a few tiles for a trial, or with part "2/8" one share of the solving without writing."""
    from concurrent.futures import ProcessPoolExecutor
    from pmtiles.tile import TileType, zxy_to_tileid
    from build import finish, publish

    path, scenes = root / "hyderabad.pmtiles", ready()
    order = sorted(grid, key=lambda p: zxy_to_tileid(14, *p))
    jobs = sorted(only, key=order.index) or order
    if part:
        k, n = map(int, part.split("/"))
        jobs = order[len(order) * (k - 1) // n : len(order) * k // n]
    around = lambda x, y: [(x + i, y + j) for i in (-1, 0, 1) for j in (-1, 0, 1)]
    cell = lambda p: STACK / "cells" / f"{p[0]}-{p[1]}.npz"
    spots = [(11763, 7389), (11759, 7385), (11762, 7382)]
    for name in ("cells", "paint"):
        (STACK / name).mkdir(parents=True, exist_ok=True)
    with ProcessPoolExecutor(int(os.environ.get("WORKERS", 4))) as pool:
        ring = [p for p in order if p in {q for x, y in (*jobs, *spots) for q in around(x, y)}]
        print(sum(pool.map(outlines, [(path, *p) for p in ring], chunksize=4)), "roofs in", len(scenes), "pictures", flush=True)
        kept, key = STACK / "shifts.json", digest([cell(q) for p in spots for q in around(*p)], scenes)
        known = json.loads(kept.read_text()) if kept.exists() else {}
        if known.get("key") != key:
            known = dict(key=key, shifts=[[g.tolist(), o.tolist(), list(map(float, m))] for g, o, m in pool.map(measure, [(s, scenes[0], spots) for s in scenes])])
            kept.write_text(json.dumps(known))
        shifts = [(np.array(g, "float32"), np.array(o, "float32"), tuple(m)) for g, o, m in known["shifts"]]
        for s, (gain, offset, move) in zip(scenes, shifts):
            print(s.split("/")[-1], "gain", gain.round(2), "offset", offset.round(), "shift", np.round(move, 2), flush=True)
        # A shift that moves by a few centimetres is no reason to solve everything again.
        about = [[np.round(v, 1).tolist() for v in (g, np.array(o) / 100, m)] for g, o, m in shifts]
        keys = {p: digest([cell(q) for q in around(*p)], scenes, about) for p in jobs}
        mark = lambda x, y: STACK / "paint" / f"{x}-{y}.key"
        todo = [p for p in jobs if not mark(*p).exists() or mark(*p).read_text() != keys[p]]
        print(len(todo), "of", len(jobs), "tiles to solve", flush=True)
        for n, (x, y, c) in enumerate(pool.map(colour, [(x, y, scenes, shifts) for x, y in todo]), 1):
            np.save(STACK / "paint" / f"{x}-{y}.npy", c.astype("float32"))
            mark(x, y).write_text(keys[x, y])
            if n % 25 == 0:
                print(n, "tiles", flush=True)
        if part:
            return
        total, wanted = 0, set(jobs)
        with publish(path) as w:
            for x, y, data, n in pool.map(partly, [(path, x, y) if (x, y) in wanted else (path, x, y, 0) for x, y in order], chunksize=4):
                w.write_tile(zxy_to_tileid(14, x, y), data)
                total += n
            finish(w, TileType.MVT, "Hyderabad footprints", fields=dict(h="Number", s="Number", name="String", kind="String", lm="Number", b="Number", c="Number"))
    print("coloured", total, flush=True)


def partly(job):
    """For a trial on a few tiles, the others stay as they are."""
    from pmtiles.reader import MmapSource, Reader

    if len(job) == 3:
        return painted(job)
    with open(job[0], "rb") as f:
        return job[1], job[2], Reader(MmapSource(f)).get(14, *job[1:3]), 0


if __name__ == "__main__" and "fetch" not in sys.argv:
    part = next((a for a in sys.argv[1:] if "/" in a), None)
    main([tuple(map(int, a.split(","))) for a in sys.argv[1:] if "," in a], part)

if __name__ == "__main__" and "fetch" in sys.argv:
    STACK.mkdir(parents=True, exist_ok=True)
    with ThreadPoolExecutor(2) as pool:
        list(pool.map(fetch, SCENES))
