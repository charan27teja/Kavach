"""Derive display geometry. Run after context.py and build.py. No surveyed heights or clearances."""

import gzip, json, math, pathlib, random
from collections import Counter
from concurrent.futures import ProcessPoolExecutor
import numpy as np
import rasterio
from rasterio.windows import from_bounds
from PIL import Image, ImageDraw
from shapely.geometry import LineString, Point, box
from shapely.ops import substring, unary_union
from shapely.affinity import rotate, translate, scale
from shapely.geometry.polygon import orient
from pmtiles.reader import Reader, MmapSource
from pmtiles.writer import write
from pmtiles.tile import Compression, TileType, zxy_to_tileid
from mapbox_vector_tile.Mapbox.vector_tile_pb2 import tile
from build import grid, location, root, unpack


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


def landmark_shadows(layer, x, y):
    # Project simplified solids to the ground from the same north-west sun
    # as the building layer. Merge first so the minarets do not darken twice.
    def cast(shape, h):
        return shape.union(translate(shape, 0.53 * h, 0.35 * h)).convex_hull

    def post(u, v, r, h):
        return cast(Point(u, v).buffer(r, quad_segs=3), h)

    def span():
        deck = rotate(box(-218, -13, 218, 13), -0.252, use_radians=True)
        pylons = [
            rotate(
                box(u - 2.5, -13, u + 2.5, 13), -0.252, origin=(0, 0), use_radians=True
            )
            for u in (-117, 117)
        ]
        return unary_union([translate(deck, 11, 7)] + [cast(p, 47) for p in pylons])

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


def render(pair):
    x, y = pair
    with open(root / "hyderabad.pmtiles", "rb") as fp:
        source = Reader(MmapSource(fp))
        buildings = tile.FromString(gzip.decompress(source.get(14, x, y))).layers[0]
    out = tile()
    shadow = out.layers.add(name="shade", version=2, extent=4096)
    trees = out.layers.add(name="trees", version=2, extent=4096)
    deck = out.layers.add(name="spans", version=2, extent=4096)
    deck.keys.append("kind")
    for k in ["road", "walk", "rail", "pier"]:
        deck.values.add(string_value=k)
    mask = Image.new("L", (2048, 2048))
    pen = ImageDraw.Draw(mask)
    rng = random.Random(100000 * x + y)
    models = landmark_shadows(shadow, x, y)
    for f, attr in items(buildings):
        h = attr["h"]
        dx = round(0.93 * h)
        dy = round(0.61 * h)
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
    layer = next(
        l
        for l in tile.FromString(
            gzip.decompress(pathlib.Path(f"tmp/transportation/{x}-{y}").read_bytes())
        ).layers
        if l.name == "segment"
    )
    for f, attr in items(layer):
        k = attr.get("class", "")
        if "is_tunnel" in attr.get("road_flags", ""):
            continue
        small = k in ["footway", "path", "cycleway", "pedestrian", "steps"]
        wide = k in ["motorway", "primary", "trunk", "secondary"]
        rad = 3 if small else 10 if wide else 6
        for pts in parts(f):
            if len(pts) < 2:
                continue
            pen.line([(u // 2, v // 2) for u, v in pts], fill=1, width=rad + 4)
            if "is_bridge" not in attr.get("road_flags", ""):
                continue
            line = LineString(pts)
            for flag in json.loads(attr["road_flags"]):
                if "is_bridge" not in flag.get("values", []):
                    continue
                a, b = flag.get("between", [0, 1])
                span = substring(line, a, b, normalized=True)
                if span.length < 12:
                    continue
                lon, lat = location(
                    x + span.centroid.x / 4096, y + span.centroid.y / 4096, 14
                )
                if (
                    abs(lon - 78.39) < 0.003
                    and abs(lat - 17.43175) < 0.001
                    and span.length > 500
                ):
                    continue
                bridge_poly(
                    deck,
                    span.buffer(rad, cap_style="flat", join_style="bevel"),
                    1 if small else 2 if attr.get("subtype") == "rail" else 0,
                )
                for dist in range(20, int(span.length), 58):
                    bridge_poly(
                        deck, span.interpolate(dist).buffer(min(3, rad), quad_segs=1), 3
                    )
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
    w, n = location(x, y, 14)
    e, s = location(x + 1, y + 1, 14)
    with rasterio.open("tmp/cover.tif") as src:
        pixels = src.read(
            1, window=from_bounds(w, s, e, n, src.transform), out_shape=(224, 224)
        )
    for r, c in zip(*np.where(pixels == 10)):
        u = int((int(c) + rng.uniform(0.22, 0.78)) * 4096 / 224)
        v = int((int(r) + rng.uniform(0.22, 0.78)) * 4096 / 224)
        if mask.getpixel((u // 2, v // 2)):
            continue
        t = trees.features.add(type=1)
        t.geometry.extend([9, zig(u), zig(v)])
    return (
        gzip.compress(out.SerializeToString(), 6, mtime=0),
        len(trees.features),
        len(shadow.features),
        len(deck.features),
    )


if __name__ == "__main__":
    jobs = sorted(grid, key=lambda a: zxy_to_tileid(14, *a))
    total = Counter()
    with (
        write(root / "scenery.pmtiles") as bundle,
        ProcessPoolExecutor(max_workers=4) as pool,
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
                min_lon_e7=782446290,
                min_lat_e7=172037700,
                max_lon_e7=787060540,
                max_lat_e7=176021390,
            ),
            dict(
                name="Hyderabad scenery",
                vector_layers=[
                    dict(id=k, fields={}) for k in ["trees", "shade", "spans"]
                ],
            ),
        )
    print(total)
