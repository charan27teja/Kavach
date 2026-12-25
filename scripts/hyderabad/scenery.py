"""Derive display geometry. Run after context.py and build.py. No surveyed heights or clearances."""

import functools, gzip, json, math, pathlib
from collections import Counter
from concurrent.futures import ProcessPoolExecutor
import numpy as np
import rasterio
import shapely
from rasterio.windows import Window
from PIL import Image, ImageDraw
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union
from shapely.affinity import rotate, translate, scale
from shapely.geometry.polygon import orient
from pmtiles.reader import Reader, MmapSource
from pmtiles.tile import Compression, TileType, zxy_to_tileid
from mapbox_vector_tile.Mapbox.vector_tile_pb2 import tile
from build import grid, location, root, unpack, bounds, publish
from decks import load
from sites import cleared, ramparts


def parts(f):
    a = f.geometry
    x = y = i = 0
    points = []
    while i < len(a):
        op = a[i] & 7
        n = a[i] >> 3
        i += 1
        if op == 7:
            continue
        if op == 1 and points:
            yield points
            points = []
        for _ in range(n):
            x += unpack(a[i])
            y += unpack(a[i + 1])
            i += 2
            points.append((x, y))
    if points:
        yield points


def items(layer):
    keys = layer.keys[:]
    vs = [v.ListFields()[0][1] for v in layer.values]
    assert layer.extent == 4096
    for f in layer.features:
        yield f, {keys[k]: vs[v] for k, v in zip(f.tags[::2], f.tags[1::2])}


def hull(points):
    # Envelope of the base and a sun-projected roof in tile coordinates.
    points = sorted(set(points))
    result = []
    for order in (points, reversed(points)):
        side = []
        for x, y in order:
            while len(side) >= 2:
                a, b = side[-2]
                c, d = side[-1]
                if (c - a) * (y - b) > (d - b) * (x - a):
                    break
                side.pop()
            side.append((x, y))
        result.extend(side[:-1])
    return result


def zig(i):
    return (i << 1) ^ (i >> 31)


def polygon(layer, coords, tag=None):
    if len(coords) < 3:
        return
    x, y = coords[0]
    a = [9, zig(x), zig(y), 8 * (len(coords) - 1) + 2]
    for u, v in coords[1:]:
        a.extend([zig(u - x), zig(v - y)])
        x, y = u, v
    a.append(15)
    f = layer.features.add(type=3)
    f.geometry.extend(a)
    if tag is not None:
        f.tags.extend([0, tag])


def bridge_poly(layer, g, index):
    if g.is_empty:
        return
    if g.geom_type == "Polygon":
        polygon(
            layer,
            [(round(x), round(y)) for x, y in list(orient(g).exterior.coords)[:-1]],
            index,
        )
    else:
        for part in g.geoms:
            bridge_poly(layer, part, index)


def raise_decks(out, x, y, streets, metres):
    """Bridge pieces twice: solid blocks for the far view and centre lines for the close-up renderer.

    a and b are the heights of the two ends above the ground, t the height of a block, all in decimetres.
    """
    blocks = out.layers.add(name="spans", version=2, extent=4096)
    lines = out.layers.add(name="decks", version=2, extent=4096)
    blocks.keys.extend(["kind", "t"])
    lines.keys.extend(["kind", "a", "b", "w", "pier"])
    tables = {id(blocks): {}, id(lines): {}}

    def value(layer, v):
        table = tables[id(layer)]
        if v not in table:
            table[v] = len(table)
            if isinstance(v, str):
                layer.values.add(string_value=v)
            else:
                layer.values.add(uint_value=v)
        return table[v]

    def block(g, kind, t):
        before = len(blocks.features)
        bridge_poly(blocks, g, None)
        for f in blocks.features[before:]:
            f.tags.extend([0, value(blocks, kind), 1, value(blocks, t)])

    own = [Polygon(r) for r in cleared(x, y, key="own")]
    for u0, v0, u1, v1, a, b, w, kind, pier in load()[1].get((x, y), []):
        line = LineString([(u0, v0), (u1, v1)])
        if line.length < 0.5 or kind == "walk" and any(g.intersects(line) for g in own):
            continue
        a, b = round(a * 10), round(b * 10)
        block(line.buffer(w / 2 / metres, cap_style="flat"), kind, (a + b) // 2)
        # A column stands under the middle of the deck, never in a street that passes below.
        spot = line.interpolate(0.5, normalized=True)
        clear = all(spot.distance(g) * metres > half + 1.1 for g, half in streets)
        earth = pier == 2
        if earth and all(line.distance(g) * metres > half + 1 for g, half in streets):
            block(line.buffer((w / 2 - 0.2) / metres, cap_style="flat"), "pier", (a + b) // 2 - 4)
        pier = not earth and pier and clear and (a + b) / 2 > 28
        if pier:
            block(spot.buffer(0.9 / metres, quad_segs=2), "pier", (a + b) // 2 - 10)
        f = lines.features.add(type=2)
        p, q = (round(u0), round(v0)), (round(u1), round(v1))
        f.geometry.extend([9, zig(p[0]), zig(p[1]), 10, zig(q[0] - p[0]), zig(q[1] - p[1])])
        f.tags.extend([0, value(lines, kind), 1, value(lines, a), 2, value(lines, b), 3, value(lines, round(w * 10)), 4, value(lines, 2 if earth else int(pier))])
    return len(lines.features)


def tarmac(out, x, y, pen):
    """Runways, taxiways and aprons as surfaces, and their centre lines. No tree grows there."""
    from reconcile import airfield, encode, encode_lines, polygons

    field = airfield(x, y)
    if not field:
        return
    layer = out.layers.add(name="airfield", version=2, extent=4096)
    layer.keys.append("kind")
    kinds = []
    edge = shapely.box(-80, -80, 4176, 4176)

    def add(kind, geometry, type):
        if geometry:
            if kind not in kinds:
                kinds.append(kind)
                layer.values.add(string_value=kind)
            f = layer.features.add(type=type)
            f.geometry.extend(geometry)
            f.tags.extend([0, kinds.index(kind)])

    for kind in ("apron", "taxiway", "runway"):
        flat = shapely.union_all([g for k, g, _ in field if k == kind]).intersection(edge)
        for g in polygons(flat):
            add(kind, encode(g), 3)
            pen.polygon([(u / 2, v / 2) for u, v in g.exterior.coords], fill=1)
    for kind, _, line in field:
        part = line.intersection(edge) if line is not None else None
        if part is not None and not part.is_empty:
            add(kind, encode_lines([q for q in getattr(part, "geoms", [part]) if q.geom_type == "LineString"]), 2)


def landmark_shadows(layer, x, y):
    # Project simplified solids to the ground from the same south-west sun
    # as the building layer and the close-up scene. Merge first so the minarets do not darken twice.
    def cast(shape, h):
        return shape.union(translate(shape, 0.58 * h, -0.79 * h)).convex_hull

    def post(u, v, r, h):
        return cast(Point(u, v).buffer(r, quad_segs=3), h)

    def span():
        deck = rotate(box(-218, -13, 218, 13), -0.252, use_radians=True)
        pylons = [
            rotate(
                box(u - 3, -2, u + 3, 2), -0.252, origin=(0, 0), use_radians=True
            )
            for u in (-117, 117)
        ]
        return unary_union([translate(deck, 9, -12)] + [cast(p, 47) for p in pylons])

    sites = [
        (
            78.47464,
            17.3616,
            lambda: unary_union(
                [cast(box(-10, -10, 10, 10), 30)]
                + [post(u, v, 2.9, 55) for u in (-10, 10) for v in (-10, 10)]
            ),
        ),
        (78.39, 17.43172, span),
        (78.474926, 17.415637, lambda: post(0, 0, 2.6, 25)),
        (
            78.498599,
            17.440939,
            lambda: unary_union([cast(box(-5, -5, 5, 5), 20), post(0, 0, 3.7, 35)]),
        ),
        (
            78.469178,
            17.406179,
            lambda: unary_union(
                [
                    cast(box(-16, -12, 16, 12), 10),
                    post(-6, -2, 6, 29),
                    post(8, -3, 4, 20),
                ]
            ),
        ),
    ]
    centres = []
    for lon, lat, shape in sites:
        cx = ((lon + 180) / 360 * 16384 - x) * 4096
        cy = ((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) * 8192 - y) * 4096
        if -450 < cx < 4546 and -450 < cy < 4546:
            metres = 40075016.68557849 * math.cos(math.radians(lat)) / (16384 * 4096)
            local = translate(
                scale(shape(), 1 / metres, 1 / metres, origin=(0, 0)), cx, cy
            )
            if local.intersects(box(0, 0, 4096, 4096)):
                bridge_poly(layer, local, None)
            centres.append((cx, cy))
    return centres


def crowns(x, y, mask):
    """Trees of one tile as (column, row, height in metres) on its 2048 pixels, 1.14 m each.

    The canopy map gives place and height. It also sees trees in crowded roofs, so a spot counts only when the
    December scene shows plants there. A trunk mapped in a street or a wall moves up to 3.5 m to free ground.
    """
    from massing import corners

    pad, cell = 8, 1.194328566955879
    with rasterio.open("tmp/canopy.tif") as src:
        a = src.transform
        column, row = round((x * 2048 * cell - 20037508.342789244 - a.c) / cell), round((a.f - 20037508.342789244 + y * 2048 * cell) / cell)
        raw = src.read(1, window=Window(column - pad, row - pad, 2048 + 2 * pad, 2048 + 2 * pad), boundless=True, fill_value=0)
    v = raw.astype("float32")
    for axis in (0, 1):
        v = (np.roll(v, 1, axis) + 2 * v + np.roll(v, -1, axis)) / 4
    v += np.random.default_rng(100000 * x + y).random(v.shape, "float32") * 0.05  # settles ties

    def highest(a, reach):
        for axis in (0, 1):
            a = functools.reduce(np.maximum, [np.roll(a, s, axis) for s in range(-reach, reach + 1)])
        return a

    def picks(field, size):
        """The highest pixel of every cell, unless a clearly taller crown stands right beside it."""
        n = 2048 // size + 1
        block = np.full((n * size, n * size), -1, "float32")
        inner = field[pad:-pad, pad:-pad]
        block[:2048, :2048] = inner
        best = block.reshape(n, size, n, size).swapaxes(1, 2).reshape(n * n, -1).argmax(1)
        j, i = np.repeat(np.arange(n), n) * size + best // size, np.tile(np.arange(n), n) * size + best % size
        fine = (i < 2048) & (j < 2048)
        i, j = i[fine], j[fine]
        near = highest(field, size // 2)[pad:-pad, pad:-pad]
        fine = (inner[j, i] >= 2) & (inner[j, i] >= 0.86 * near[j, i])
        return i[fine], j[fine]

    tall = picks(np.where(v >= 6, v, 0), 8)
    taken = np.zeros((2048, 2048), "uint8")
    taken[tall[1], tall[0]] = 1
    low = picks(np.where(v < 6, v, 0), 5)
    free = highest(taken, 4)[low[1], low[0]] == 0
    i, j = np.r_[tall[0], low[0][free]], np.r_[tall[1], low[1][free]]
    h = raw[pad:-pad, pad:-pad][j, i]
    # Greenness on 10 m. The scene lies about 3 m north of the street map.
    p, u, w = corners(x, y, drawn=True)
    east, north = p[0] + (2 * i + 1) * u[0] + (2 * j + 1) * w[0], p[1] + (2 * i + 1) * u[1] + (2 * j + 1) * w[1] + 3
    with rasterio.open("tmp/bands.tif") as src:
        t = src.transform
        r, c = ((t.f - north) / 10).astype(int), ((east - t.c) / 10).astype(int)
        r, c = np.clip(r, 0, src.height - 1), np.clip(c, 0, src.width - 1)
        if not len(r):
            return i, j, h
        _, red, infrared = src.read(window=Window(c.min(), r.min(), np.ptp(c) + 1, np.ptp(r) + 1)).astype("float32")[:, r - r.min(), c - c.min()]
    green = (infrared - red) / (infrared + red + 1) >= 0.15
    i, j, h = i[green], j[green], h[green]
    used = np.asarray(mask) > 0
    todo = used[j, i]
    spots = sorted(((a, b) for a in range(-3, 4) for b in range(-3, 4) if 0 < a * a + b * b < 10), key=lambda s: s[0] ** 2 + s[1] ** 2)
    for a, b in spots:
        k = np.flatnonzero(todo)
        q, s = np.clip(i[k] + a, 0, 2047), np.clip(j[k] + b, 0, 2047)
        ok = ~used[s, q]
        i[k[ok]], j[k[ok]] = q[ok], s[ok]
        todo[k[ok]] = False
    keep = ~todo
    return i[keep], j[keep], h[keep]


def plant(layer, i, j, h):
    """One feature per metre of height, each with all its trees. A feature for every tree takes four times the room."""
    layer.keys.append("h")
    h = np.clip(h, 2, 24)
    for n, height in enumerate(np.unique(h)):
        layer.values.add(uint_value=int(height))
        k = np.flatnonzero(h == height)
        k = k[np.lexsort((i[k], j[k] // 32))]
        p, q = 2 * i[k].astype(int) + 1, 2 * j[k].astype(int) + 1
        steps = np.c_[np.diff(p, prepend=0), np.diff(q, prepend=0)].ravel()
        f = layer.features.add(type=1)
        f.geometry.append(len(k) << 3 | 1)
        f.geometry.extend(((steps << 1) ^ (steps >> 31)).tolist())
        f.tags.extend([0, n])


def render(pair):
    x, y = pair
    with open(root / "hyderabad.pmtiles", "rb") as fp:
        source = Reader(MmapSource(fp))
        buildings = tile.FromString(gzip.decompress(source.get(14, x, y))).layers[0]
    out = tile()
    shadow = out.layers.add(name="shade", version=2, extent=4096)
    trees = out.layers.add(name="trees", version=2, extent=4096)
    metres = 40075016.68557849 * math.cos(math.radians(location(x, y + 0.5, 14)[1])) / (16384 * 4096)
    mask = Image.new("L", (2048, 2048))
    pen = ImageDraw.Draw(mask)
    models = landmark_shadows(shadow, x, y)
    for f, attr in items(buildings):
        h = attr["h"]
        dx = round(1.02 * h)
        dy = round(-1.39 * h)
        for pts in parts(f):
            if len(pts) < 3:
                continue
            ring = [(u // 2, v // 2) for u, v in pts]
            pen.polygon(ring, fill=1)
            pen.line(ring + [ring[0]], fill=1, width=5)
            if models and any(
                (min(u for u, v in pts) + max(u for u, v in pts) - 2 * cx) ** 2
                + (min(v for u, v in pts) + max(v for u, v in pts) - 2 * cy) ** 2
                < 196
                for cx, cy in models
            ):
                continue
            if h >= 5:
                polygon(shadow, hull(pts + [(u + dx, v + dy) for u, v in pts]))
    # The finished streets, with the widths that fit between the buildings.
    streets = []
    with open(root / "transportation.pmtiles", "rb") as fp:
        lanes = tile.FromString(gzip.decompress(Reader(MmapSource(fp)).get(14, x, y)))
    for f, attr in items(lanes.layers[0]):
        for pts in parts(f):
            if len(pts) < 2:
                continue
            wide = attr["w"] / 10
            pen.line([(u // 2, v // 2) for u, v in pts], fill=1, width=max(2, math.ceil((wide + 2.4) / metres / 2)))
            if "bridge" not in attr:
                streets.append((LineString(pts), wide / 2))
    forts, per = ramparts(x, y)
    for wall in forts:
        pen.line([(u / 2, v / 2) for u, v in wall], fill=1, width=round(8 * per / 2))
    spans = raise_decks(out, x, y, streets, metres)
    tarmac(out, x, y, pen)
    base = tile.FromString(
        gzip.decompress(pathlib.Path(f"tmp/base/{x // 2}-{y // 2}").read_bytes())
    )
    for l in base.layers:
        if l.name != "water":
            continue
        for f, attr in items(l):
            for pts in parts(f):
                ring = [(u - 2048 * (x % 2), v - 2048 * (y % 2)) for u, v in pts]
                if len(ring) > 2 and f.type == 3:
                    pen.polygon(ring, fill=1)
                if len(ring) > 1:
                    pen.line(ring, fill=1, width=6)
    grove = crowns(x, y, mask)
    plant(trees, *grove)
    return (
        gzip.compress(out.SerializeToString(), 6, mtime=0),
        len(grove[0]),
        len(shadow.features),
        spans,
    )


if __name__ == "__main__":
    jobs = sorted(grid, key=lambda a: zxy_to_tileid(14, *a))
    total = Counter()
    with (
        publish(root / "scenery.pmtiles") as bundle,
        ProcessPoolExecutor(max_workers=8) as pool,
    ):
        for i, (payload, trees, shadows, spans) in enumerate(pool.map(render, jobs)):
            bundle.write_tile(zxy_to_tileid(14, *jobs[i]), payload)
            total.update(trees=trees, shadows=shadows, spans=spans)
            if i % 50 == 0:
                print(i, total, flush=True)
        bundle.finalize(
            dict(
                tile_type=TileType.MVT,
                tile_compression=Compression.GZIP,
                **bounds,
            ),
            dict(
                name="Hyderabad scenery",
                vector_layers=[
                    dict(id=k, fields={}) for k in ["trees", "shade", "spans", "decks"]
                ],
            ),
        )
    print(total)
