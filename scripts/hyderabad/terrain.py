"""Bare ground, level lakes and falling rivers, written to relief.pmtiles.

Run with build.py --terrain-only, after context.py, whose base.pmtiles says where the water is.
Neither source shows bare ground. Copernicus GLO-30 measures the top of whatever stands there, and GEDTM30
still carries a metre or two of building noise. Flattening everything narrower than a building also flattens
real hills, so the noise expected from the mapped roofs and tree crowns decides how much relief to believe.
"""

import gzip, io, json, math, pathlib, re
import numpy as np
import shapely
from build import grid, publish, root, finish, west_tile, north_tile, east_tile, south_tile
from sites import pads

X0, Y0 = west_tile // 2, north_tile // 2
NX, NY = (east_tile - 1) // 2 + 1 - X0, (south_tile - 1) // 2 + 1 - Y0
STEP = 40075016.68557849 / 2**13 / 256  # Web Mercator metres in one z13 pixel
PIXEL = STEP * math.cos(math.radians(17.4))  # ground metres
HILL = 0.25  # share of the finest relief kept on a hill
STEEP = 0.5  # steepest embankment beside a levelled site
# Published water levels in metres above mean sea level. Every other lake takes its level from its own shore.
# Hussain Sagar: full tank level, GHMC. The twin reservoirs: 1,780 ft and 1,759 ft, HMWSSB, 30 November 2026,
# two weeks before the satellite picture. Their full levels are 1,790 ft and 1,763.5 ft.
LEVELS = {"Hussain Sagar": 513.41, "Osman Sagar": 542.5, "Himayat Sagar": 536.1}


def window(a, n, fn):
    for axis in (0, 1):
        p = np.pad(a, [(n, n) if i == axis else (0, 0) for i in (0, 1)], mode="edge")
        a = fn(np.lib.stride_tricks.sliding_window_view(p, 2 * n + 1, axis=axis), axis=-1)
    return a


def blur(a, sigma):
    n = math.ceil(3 * sigma)
    k = np.exp(-0.5 * (np.arange(-n, n + 1) / sigma) ** 2)
    k /= k.sum()
    for axis in (0, 1):
        p = np.pad(a, [(n, n) if i == axis else (0, 0) for i in (0, 1)], mode="edge")
        a = np.lib.stride_tricks.sliding_window_view(p, 2 * n + 1, axis=axis) @ k
    return a


def bilinear(a, x, y):
    x, y = np.clip(x, 0, a.shape[1] - 1.001), np.clip(y, 0, a.shape[0] - 1.001)
    i, j = x.astype(int), y.astype(int)
    s, t = x - i, y - j
    return (a[j, i] * (1 - s) + a[j, i + 1] * s) * (1 - t) + (a[j + 1, i] * (1 - s) + a[j + 1, i + 1] * s) * t


def clutter(shape, transform):
    """Average height of roofs and of tree crowns over each cell of the elevation grid."""
    import rasterio
    from pyproj import Transformer
    from surface import canopy

    roofs, count = np.zeros(shape), np.zeros(shape)
    back = Transformer.from_crs(32644, 4326, always_xy=True)
    for path in pathlib.Path("tmp").glob("height-*.npy"):
        left, up = map(int, re.findall(r"-(\d+)", path.name))
        if (left - 184532) % 12500 or (up - 1898920) % 12500:  # overlapping sheets of another grid
            continue
        a = np.load(path, mmap_mode="r")[::2, ::2]
        n = a.shape[0]
        # Transform a coarse lattice and interpolate. The error stays far below one cell.
        nodes = np.linspace(0, n - 1, 26)
        lng, lat = back.transform(*np.meshgrid(left + 8 * nodes + 2, up - 8 * nodes - 2))
        u, v = np.meshgrid(np.arange(n) * 25 / (n - 1), np.arange(n) * 25 / (n - 1))
        i = ((bilinear(lng, u, v) - transform.c) / transform.a).astype(int)
        j = ((bilinear(lat, u, v) - transform.f) / transform.e).astype(int)
        ok = (i >= 0) & (j >= 0) & (i < shape[1]) & (j < shape[0])
        at = j[ok] * shape[1] + i[ok]
        roofs += np.bincount(at, np.asarray(a)[ok].astype(float), roofs.size).reshape(shape)
        count += np.bincount(at, minlength=roofs.size).reshape(shape)
    with rasterio.open(canopy()) as src:
        small = np.zeros((src.height // 16, src.width // 16))
        for y in range(0, src.height, 2048):
            block = src.read(1, window=((y, y + 2048), (0, src.width)))
            small[y // 16 : y // 16 + 128] = block.reshape(128, 16, -1, 16).mean((1, 3))
        t = src.transform
    lng, lat = np.meshgrid(transform.c + transform.a * (np.arange(shape[1]) + 0.5), transform.f + transform.e * (np.arange(shape[0]) + 0.5))
    x, y = np.radians(lng) * 6378137, np.arcsinh(np.tan(np.radians(lat))) * 6378137
    crowns = bilinear(small, (x - t.c) / t.a / 16 - 0.5, (y - t.f) / t.e / 16 - 0.5)
    return roofs / np.maximum(count, 1), crowns


def bare(ground, roofs, crowns):
    """Smooth each scale of relief only as far as the noise expected there requires.

    Working from broad to fine, every pass adds what the previous one missed. Relief well above the noise
    is kept. Relief below it is taken for rooftops, except on a hill that no roof could imitate. A temple
    on a summit would otherwise take the summit with it, as on Naubat Pahad.
    """
    # The spread of GEDTM30 on level land rises from 0.8 m in the open to 3 m among towers, and it still
    # holds about a sixth of the roof height and a tenth of the crown height.
    noise = 0.8 + 0.2 * blur(roofs, 0.7) + 0.1 * blur(crowns, 0.7)
    source = ground - 0.15 * roofs - 0.1 * crowns
    # Under a tower or the airport terminal the source shows only the roof. Take the ground around it.
    seen = np.clip((18 - roofs) / 6, 0, 1)
    source = source * seen + (1 - seen) * blur(source * seen, 4) / np.maximum(blur(seen, 4), 1e-6)
    weight = noise**-2
    roof = blur(roofs, 1)
    built, tall = np.clip(roof / 4, 0, 1), np.clip(roof / 6 - 1, 0, 1)
    # Land that rises 20 m within 200 m, more than the roofs around it explain, is a hill.
    mid, tops = blur(source, 1), blur(window(roofs, 2, np.max), 1)
    rise = window(mid, 6, np.max) - window(mid, 6, np.min) - 0.5 * window(tops, 6, np.max)
    hill = np.clip(blur(rise, 2) / 10 - 1, 0, 1)
    hill = hill * hill * (3 - 2 * hill)
    out = blur(source * weight, 16) / blur(weight, 16)
    for sigma in (8, 4, 2, 1, 0.5):
        near = blur(weight, sigma)
        detail = blur((source - out) * weight, sigma) / near
        # Neighbouring cells share errors, so six of them count as one measurement.
        expected = 1 / near / max(1, 4 * math.pi * sigma**2 / 6)
        gain = np.clip(1 - (4 - 3 * hill) * expected / np.maximum(blur(detail**2, max(1, 1.5 * sigma)), 1e-6), 0, 1)
        # A bump that is no higher than the roofs on it is the building. A higher one is a rocky hill.
        if sigma < 8:
            block = np.clip(2 - detail / np.maximum(3, 0.8 * roof), 0, 1)
            gain = np.where(detail > 0, gain * (1 - (1 - hill) * (built if sigma < 2 else tall) * block), gain)
        out = out + detail * gain
    return out + HILL * hill * (source - out)


def level(a, sites, water):
    """Flatten each site to one height and blend it into the slope around it. Units are z13 pixels.

    A blend adds to the slope of a hillside. There an embankment runs from the rim until it meets the ground.
    """
    for x, y, r, h in sites:
        n = math.ceil(1.7 * r) + 20
        i, j = math.floor(x), math.floor(y)
        box = np.s_[max(0, j - n) : min(a.shape[0], j + n + 1), max(0, i - n) : min(a.shape[1], i + n + 1)]
        v, u = np.mgrid[box]
        beyond = np.hypot(u + 0.5 - x, v + 0.5 - y) - r
        rise = a[box] - h
        if np.abs(rise[(beyond > 0) & (beyond < 0.6 * r)]).max(initial=0) > 0.3 * 0.6 * r * PIXEL:
            fall = STEEP * PIXEL * np.maximum(beyond, 0)
            rise = np.clip(rise, -fall, fall)
        else:
            t = np.clip(beyond / r / 0.6, 0, 1)
            rise = rise * t * t * (3 - 2 * t)
        a[box] = np.where(water[box], a[box], h + rise)


def waters():
    """Lakes with their names, river outlines and river centre lines in z13 pixels, joined across tiles.

    Read from the published map, so whatever it draws as water lies on a matching surface.
    """
    from mapbox_vector_tile.Mapbox.vector_tile_pb2 import tile
    from pmtiles.reader import MmapSource, all_tiles
    from reconcile import attributes, lines, shape

    still, moving, course, names = [], [], [], []
    core = shapely.box(0, 0, 4096, 4096)
    with open(root / "base.pmtiles", "rb") as f:
        tiles = list(all_tiles(MmapSource(f)))
    for (_, x, y), data in tiles:
        move = lambda p: p / 16 + [(x - X0) * 256, (y - Y0) * 256]
        for layer in tile.FromString(gzip.decompress(data)).layers:
            if layer.name != "water":
                continue
            for f, attrs in attributes(layer):
                kind = attrs.get("kind")
                if f.type == 2 and kind == "river":
                    parts = [shapely.LineString(p).intersection(core) for p in lines(f) if len(p) > 1]
                    course += [shapely.transform(p, move) for g in parts for p in getattr(g, "geoms", [g]) if p.geom_type == "LineString" and not p.is_empty]
                if f.type != 3 or kind in ("swimming_pool", "waterfall"):
                    continue
                # A little overlap lets the pieces of one lake or river merge.
                g = shapely.transform(shape(f).intersection(core.buffer(2)), move)
                (moving if kind in ("river", "stream", "canal", "moat") else still).append(g)
                if attrs.get("name"):
                    names.append((g, attrs["name"]))
    join = lambda gs: [p for p in getattr(shapely.union_all(gs), "geoms", []) if p.geom_type == "Polygon"]
    lakes = []
    for g in join(still):
        # A long drain mapped as a lake has no single level.
        long = g.length / 2
        if long * PIXEL > 500 and long > 10 * g.area / long and g.buffer(-25 / PIXEL).buffer(25 / PIXEL).area < 0.25 * g.area:
            moving.append(g)
        else:
            lakes.append((g, next((n for h, n in names if n in LEVELS and h.intersects(g)), None)))
    river = shapely.line_merge(shapely.set_precision(shapely.union_all(course), 0.125)) if course else shapely.LineString()
    return lakes, join(moving), [p for p in getattr(river, "geoms", [river]) if p.length > 8]


def cells(g, shape, margin):
    """Slices of a grid around a shape, and the cells whose centre lies inside it."""
    import rasterio.features

    x0, y0, x1, y1 = [math.floor(v) for v in g.bounds]
    x0, y0, x1, y1 = max(0, x0 - margin), max(0, y0 - margin), min(shape[1], x1 + margin + 1), min(shape[0], y1 + margin + 1)
    if x1 - x0 < 3 or y1 - y0 < 3:
        return None, None
    inside = rasterio.features.rasterize([(shapely.transform(g, lambda p: p - [x0, y0]), 1)], (y1 - y0, x1 - x0), dtype="uint8").astype(bool)
    return np.s_[y0:y1, x0:x1], inside


def bund(part, sharp, trust, inside, water, g, origin):
    """Restore the embankment that holds a tank. It is one cell wide, so smoothing loses it.

    Unroll the shore into distance along it and away from it, average along the shore only, and keep the
    stretches where the land falls again behind the crest.
    """
    reach = 9
    near = window(inside.astype("uint8"), reach, np.max).astype(bool) & ~water
    v, u = np.nonzero(near)
    spots = shapely.points(u + 0.5 + origin[0], v + 0.5 + origin[1])
    ring = g.exterior
    away = shapely.distance(ring, spots)
    keep = away < reach
    v, u, away, spots = v[keep], u[keep], away[keep], spots[keep]
    along = shapely.line_locate_point(ring, spots)
    n = max(12, round(ring.length))
    s, d = np.minimum((along / ring.length * n).astype(int), n - 1), away.astype(int)
    total, weight = np.zeros((n, reach)), np.zeros((n, reach))
    np.add.at(total, (s, d), sharp[v, u] * trust[v, u])
    np.add.at(weight, (s, d), trust[v, u])
    k = np.exp(-0.5 * (np.arange(-9, 10) / 3) ** 2)
    turn = lambda a: np.apply_along_axis(lambda c: np.convolve(np.pad(c, 9, mode="wrap"), k, "valid"), 0, a)
    total, weight = turn(total), turn(weight)
    table = np.where(weight > 0, total / np.maximum(weight, 1e-9), np.nan)
    crest = np.nanmax(np.where(np.isnan(table[:, :4]), -1e4, table[:, :4]), axis=1)
    behind = np.nanmin(np.where(np.isnan(table[:, 4:]), 1e4, table[:, 4:]), axis=1)
    dam = np.clip((crest - behind - 1.5) / 2, 0, 1)
    dam = np.convolve(np.pad(dam, 9, mode="wrap"), k / k.sum(), "valid")
    shown = np.where(np.isnan(table), 0, table)[s, d]
    amount = dam[s] * np.clip((5.5 - away) / 2, 0, 1) * (shown > 0)
    part[v, u] += (np.maximum(shown, part[v, u]) - part[v, u]) * amount


def settle_water(a, sharp, trust):
    """Still water is level at the height of its shore, and a river falls all the way downstream.

    Returns the cells of rivers and large lakes. A levelled site may move a courtyard pool, but not those.
    """
    lakes, rivers, course = waters()
    water, wide = np.zeros(a.shape, bool), np.zeros(a.shape, bool)
    for g in rivers + [g for g, _ in lakes]:
        box, inside = cells(g, a.shape, 1)
        if box is not None:
            water[box] |= inside
            if inside.sum() > 120:
                wide[box] |= inside
    surfaces = [LEVELS[name] if name else shore(sharp, g) for g, name in lakes]
    for g in rivers:
        box, inside = cells(g, a.shape, 6)
        if box is None or inside.sum() < 4:
            continue
        low = window(np.where(inside, np.minimum(a[box], sharp[box]), 1e4), 1, np.min)
        weight = blur(inside.astype(float), 3)
        smooth = blur(np.where(inside, low, 0), 3) / np.maximum(weight, 1e-3)
        # A narrow drain disappears in the source, so give it a bed one metre deep.
        a[box][inside] = np.minimum(a[box], smooth)[inside] - (g.area < 1.25 * g.length)
    flow(a, course, shapely.union_all(rivers), [g for g, _ in lakes], surfaces)
    # A river lies below its banks.
    bank = window(np.where(water, a, -1e4), 1, np.max) + 0.25
    a[~water] = np.maximum(a, bank)[~water]
    changed = 0
    for (g, _), surface in zip(lakes, surfaces):
        box, inside = cells(g, a.shape, 12)
        if box is None or not inside.any():
            continue
        part = a[box]
        if inside.sum() > 120:
            bund(part, sharp[box], trust[box], inside, water[box], g, (box[1].start, box[0].start))
        near = window(inside.astype("uint8"), 1, np.max).astype(bool) & ~water[box]
        # The bank stands a little above the water, including the dam on the downhill side.
        part[near] = np.maximum(part[near], surface + 0.5)
        part[inside] = surface
        changed += 1
    print("Levelled", changed, "lakes and lowered", len(rivers), "rivers", flush=True)
    return wide


def shore(sharp, g):
    """Level of a lake, read from the ground along its outline."""
    p = shapely.get_coordinates(shapely.line_interpolate_point(g.exterior, np.arange(0, g.exterior.length, 0.7)))
    p = p[(p > 1).all(1) & (p[:, 0] < sharp.shape[1] - 1) & (p[:, 1] < sharp.shape[0] - 1)]
    box, inside = cells(g, sharp.shape, 1)
    if box is None or not inside.any() or not len(p):
        x, y = shapely.get_coordinates(g.representative_point())[0]
        return float(bilinear(sharp, np.array([x - 0.5]), np.array([y - 0.5]))[0])
    # The outline is a contour of the lake. Bunds and trees stand above it, so read a low quantile.
    return float(max(np.percentile(bilinear(sharp, p[:, 0] - 0.5, p[:, 1] - 0.5), 20), np.percentile(sharp[box][inside], 25)))


def flow(a, course, wet, lakes, surfaces):
    """Make every mapped river fall from its head to its mouth, through the lakes on its way."""
    tree = shapely.STRtree(lakes)
    runs = []
    for line in course:
        at = np.linspace(0, line.length, max(2, math.ceil(line.length)))
        p = shapely.get_coordinates(shapely.line_interpolate_point(line, at))
        ok = (p[:, 0] > 1) & (p[:, 1] > 1) & (p[:, 0] < a.shape[1] - 1) & (p[:, 1] < a.shape[0] - 1)
        if ok.sum() < 8:
            continue
        bed = bilinear(a, p[:, 0] - 0.5, p[:, 1] - 0.5)
        bed[~ok] = np.interp(at[~ok], at[ok], bed[ok])
        n = len(at) // 5 + 1
        if bed[:n].mean() < bed[-n:].mean():
            line, bed, p = line.reverse(), bed[::-1], p[::-1]
        runs.append((line, at, p, descending(bed)))
    mouths = {}
    for line, at, p, bed in sorted(runs, key=lambda r: -r[3][0]):
        spots = shapely.points(p)
        for k in tree.query(line, predicate="intersects"):
            in_lake = np.flatnonzero(shapely.distance(lakes[k], spots) == 0)
            if len(in_lake):
                bed[: in_lake[0]] = np.maximum(bed[: in_lake[0]], surfaces[k])
                bed[in_lake[0] :] = np.minimum(bed[in_lake[0] :], surfaces[k])
        # A river starts no higher than the one that feeds it ends.
        bed = np.minimum(bed, mouths.get(tuple(np.round(p[0])), 1e4))
        end = tuple(np.round(p[-1]))
        mouths[end] = min(mouths.get(end, 1e4), bed[-1])
        near = line.buffer(9).intersection(wet)
        for g in getattr(near, "geoms", [near]):
            if g.geom_type != "Polygon" or g.is_empty:
                continue
            box, inside = cells(g, a.shape, 1)
            if box is None or not inside.any():
                continue
            v, u = np.nonzero(inside)
            s = shapely.line_locate_point(line, shapely.points(u + 0.5 + box[1].start, v + 0.5 + box[0].start))
            a[box][v, u] = np.interp(s, at, bed)


def descending(a):
    """Closest profile that never rises downstream, by pooling neighbours that do."""
    value, size = [], []
    for h in a:
        value.append(float(h))
        size.append(1)
        while len(value) > 1 and value[-2] < value[-1]:
            h, n = value.pop(), size.pop()
            value[-1] = (value[-1] * size[-1] + h * n) / (size[-1] + n)
            size[-1] += n
    return np.repeat(value, size)


def dams(a, pixel):
    """River beds below the gates and road ends beside them, from ground.json. The surveys see only the top of a dam."""
    from PIL import Image, ImageDraw

    for g in json.loads(pathlib.Path("scripts/hyderabad/ground.json").read_text()):
        p = np.array([pixel(*q) for q in g["ring"]])
        (i, j), (r, b) = np.floor(p.min(0)).astype(int) - 1, np.ceil(p.max(0)).astype(int) + 1
        fine = 8
        image = Image.new("L", (int(r - i) * fine, int(b - j) * fine))
        ImageDraw.Draw(image).polygon([((x - i) * fine, (y - j) * fine) for x, y in p], fill=1)
        inside = np.asarray(image).reshape(b - j, fine, r - i, fine).mean((1, 3)) >= 0.5
        box = np.s_[j:b, i:r]
        a[box] = np.where(inside, (np.minimum if g["how"] == "cut" else np.maximum)(a[box], g["level"]), a[box])


def compute():
    """The finished ground in metres on the z13 pixel grid."""
    import rasterio
    from rasterio.warp import reproject, Resampling

    cx, cy = np.meshgrid((np.arange(NX * 256) + 0.5) / 256 + X0, (np.arange(NY * 256) + 0.5) / 256 + Y0)
    lng, lat = cx / 8192 * 360 - 180, np.degrees(np.arctan(np.sinh(np.pi * (1 - 2 * cy / 8192))))
    with rasterio.open("tmp/dem.tif") as src, rasterio.open("tmp/ground.tif") as model:
        t = src.transform
        c0, r0 = [int(v) for v in ~t * (lng.min() - 0.006, lat.max() + 0.006)]
        c1, r1 = [int(v) for v in ~t * (lng.max() + 0.006, lat.min() - 0.006)]
        top = src.read(1, window=((r0, r1), (c0, c1))).astype(float)
        t = t * t.translation(c0, r0)
        ground = np.zeros(top.shape, "float32")
        reproject(model.read(1), ground, src_transform=model.transform, src_crs=model.crs, dst_transform=t, dst_crs=src.crs, resampling=Resampling.bilinear)
    ground = np.where(np.abs(ground - top) < 40, ground, top)
    roofs, crowns = clutter(top.shape, t)
    u, v = (lng - t.c) / t.a - 0.5, (lat - t.f) / t.e - 0.5
    a = bilinear(bare(ground, roofs, crowns), u, v)
    # Copernicus holds real water levels and embankments, which the ground model blurs.
    sharp = bilinear(top - 0.15 * roofs - 0.33 * crowns, u, v)
    trust = bilinear((0.8 + 0.3 * roofs + 0.3 * crowns) ** -2, u, v)
    wide = settle_water(a, sharp, trust)
    pixel = lambda lng, lat: (((lng + 180) / 360 * 8192 - X0) * 256, ((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) * 4096 - Y0) * 256)
    flat = []
    for lng, lat, r in pads():
        x, y = pixel(lng, lat)
        r = r / (STEP * math.cos(math.radians(lat)))
        n, i, j = max(1, round(r * 0.6)), int(x), int(y)
        flat.append((x, y, r, float(np.median(a[max(0, j - n) : j + n + 1, max(0, i - n) : i + n + 1]))))
    level(a, flat, wide)
    dams(a, pixel)
    return a


def terrain(path=root / "relief.pmtiles"):
    from PIL import Image
    from pmtiles.tile import TileType, zxy_to_tileid

    a = compute()
    with publish(path) as w:
        # Coarser levels are averages of the finished one, so lakes stay level at every zoom.
        images = {}
        for z in range(13, 8, -1):
            shift = 13 - z
            for x, y in {(x // 2 ** (14 - z), y // 2 ** (14 - z)) for x, y in grid}:
                size = 256 << shift
                u, v = (x << shift) - X0, (y << shift) - Y0
                full = np.pad(a, [(max(0, -v * 256), max(0, v * 256 + size - a.shape[0])), (max(0, -u * 256), max(0, u * 256 + size - a.shape[1]))], mode="edge")
                part = full[max(0, v * 256) : max(0, v * 256) + size, max(0, u * 256) : max(0, u * 256) + size]
                part = part.reshape(256, 1 << shift, 256, 1 << shift).mean((1, 3))
                # Preserve fractional heights at 1/8 m intervals in Terrarium's blue channel.
                # This avoids terraced slopes without claiming greater source accuracy.
                h = np.rint((part + 32768) * 8).astype("uint32")
                b = io.BytesIO()
                Image.fromarray(np.stack([h >> 11, (h >> 3) % 256, (h % 8) << 5], -1).astype("uint8")).save(b, format="PNG")
                images[zxy_to_tileid(z, x, y)] = b.getvalue()
        for key in sorted(images):
            w.write_tile(key, images[key])
        finish(w, TileType.PNG, "Copernicus GLO-30 and GEDTM30, filtered toward bare ground")
