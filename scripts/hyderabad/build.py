"""Compile local Hyderabad PMTiles from the cached public sources. Run from the repo root."""

import gzip, math, pathlib, collections, time
import numpy as np
from contextlib import contextmanager
from concurrent.futures import ProcessPoolExecutor
from pyproj import Transformer
from pmtiles.tile import TileType, Compression, zxy_to_tileid
from pmtiles.writer import write
from mapbox_vector_tile.Mapbox.vector_tile_pb2 import tile
from sites import plans

root = pathlib.Path("public/geo")
west_tile,north_tile,east_tile,south_tile=11751,7375,11775,7400
grid = [(x, y) for x in range(west_tile,east_tile) for y in range(north_tile,south_tile)]
utm = Transformer.from_crs(3857, 32644, always_xy=True)
bins = collections.Counter()
rasters = {}

@contextmanager
def publish(path):
    # A running preview continues serving its last complete archive until success.
    temp=pathlib.Path("tmp")/(path.name+".part")
    with write(temp) as w:
        yield w
    # Windows refuses to swap a file while a browser or script reads it, which never takes long.
    for wait in [0.5] * 180:
        try:
            temp.replace(path)
            return
        except PermissionError:
            time.sleep(wait)
    temp.replace(path)


def location(x, y, z):
    return x * 360 / 2**z - 180, math.degrees(
        math.atan(math.sinh(math.pi * (1 - 2 * y / 2**z)))
    )


extent = (*location(west_tile,north_tile,14),*location(east_tile,south_tile,14))
west,north,east,south=extent
bounds=dict(min_lon_e7=round(west*1e7),min_lat_e7=round(south*1e7),max_lon_e7=round(east*1e7),max_lat_e7=round(north*1e7))

def finish(writer, kind, name, layer="structures", fields=dict(h="Number", s="Number", name="String", kind="String", lm="Number", b="Number")):
    writer.finalize(
        dict(
            tile_type=kind,
            tile_compression=Compression.GZIP
            if kind == TileType.MVT
            else Compression.NONE,
            **bounds,
        ),
        dict(
            name=name,
            vector_layers=[
                dict(id=layer, fields=fields)
            ]
            if kind == TileType.MVT
            else [],
        ),
    )


def unpack(n):
    return (n >> 1) ^ -(n & 1)

def prepare(x, y):
    """Encode one tile's settled footprints and streets."""
    import massing
    from reconcile import encode, encode_lines, metres, settle, shape_as_stored, tidy

    houses, streets, counts = settle(x, y)
    out = tile()
    dst = out.layers.add(name="structures", version=2, extent=4096)
    # lm marks blocks that a detailed landmark model replaces in the close-up view.
    # b is the height of the underside, for stations carried over the street.
    keys = ["h", "s", "name", "kind", "lm", "b"]
    dst.keys.extend(keys)
    table = {}

    def value(v, layer=dst, table=table):
        if v not in table:
            table[v] = len(table)
            a = layer.values.add()
            if isinstance(v, str):
                a.string_value = v
            else:
                a.uint_value = v
        return table[v]

    # The height map blurs a tall monument over its small neighbours. Within 18 m of one, no estimate may
    # exceed what is usual for the surrounding streets.
    import shapely

    monuments = [shapely.Polygon(r).buffer(0) for r in plans(x, y)]
    scale = metres(y)
    halo = shapely.union_all(monuments).buffer(18 / scale) if monuments else None
    estimates = []
    # The height map belongs to the footprint as surveyed, before any trimming.
    seen = massing.readings(x, y, [h[4] for h in houses])
    # Beside the metro the map reads the viaduct as well, so only the middle reading counts there.
    viaduct = [p for _, cls, lines, _, bridge in streets if cls == "metro" and bridge for p in lines]
    viaduct = shapely.union_all(viaduct).buffer(8 / scale) if viaduct else shapely.Polygon()
    shapely.prepare(viaduct)
    ready = []
    for (f, attrs, shape, landmark, original, raised, cap), look in zip(houses, seen):
        area = original.area * scale * scale
        parts = massing.load().get(attrs["id"])
        if parts and len(parts) > 1 and not raised and not landmark and cap is None:
            # A tower and its podium, each with its own height. The tower claims the edge they share.
            taken = shapely.Polygon()
            for wkb, height, source, _ in parts:
                part = shapely.make_valid(shapely.transform(shapely.from_wkb(wkb), lambda p: p - [x * 4096, y * 4096])).intersection(shapely.make_valid(original if shape is None else shape))
                part = tidy(shape_as_stored(part).difference(taken), scale)
                if part is not None and part.area * scale * scale > 12:
                    # Rounding moves the shared edge a little, so take the overlap away once more.
                    for margin in (0, 0.5, 1, 1):
                        part = shape_as_stored(part)
                        if part.intersection(taken).area * scale * scale < 0.6:
                            break
                        part = part.difference(taken.buffer(margin, join_style="mitre"))
                    taken = taken.union(part)
                    ready.append((attrs, encode(part), height, source, landmark, original, raised))
            continue
        if parts:
            _, height, source, _ = parts[0]
        else:
            height, source = massing.estimate(attrs, look, area, massing.width(original) * scale)
            if shape is not None and source > 2:
                # Trimming can leave a small remnant, which must not stand up like a post.
                height = min(height, massing.limit(shape.area * scale * scale, massing.width(shape) * scale))
        if source == 3 and not raised and height > look[1] and viaduct.intersects(original):
            height = max(look[1], min(height, 4))
        if cap is not None and height > cap:
            # A kiosk's height follows from where it stands. Nobody measured it.
            height, source = cap, 4
        ready.append((attrs, f.geometry if shape is None else encode(shape), height, source, landmark, original, raised))

    for attrs, geometry, height, source, landmark, original, raised in ready:
        if not geometry:
            continue
        if halo is not None and source == 3 and not landmark:
            gap = original.distance(halo)
            if gap == 0:
                estimates.append((len(dst.features), height))
            elif gap * scale < 130:
                estimates.append((None, height))
        of = dst.features.add(type=3)
        of.geometry.extend(geometry)
        of.tags.extend([0, value(round(height)), 1, value(source)])
        for key, idx in [("@name", 2), ("class", 3)]:
            if attrs.get(key):
                of.tags.extend([idx, value(attrs[key])])
        if landmark:
            of.tags.extend([4, value(1)])
        if raised:
            of.tags[1] = value(max(round(height), 20))
            of.tags.extend([5, value(9)])
        bins[source] += 1

    usual = [h for i, h in estimates if i is None]
    if usual:
        cap = float(np.percentile(usual, 80))
        for i, h in estimates:
            if i is not None and h > cap:
                dst.features[i].tags[1] = value(round(cap))
                counts["neighbours of a monument lowered"] += 1

    roads = tile()
    line = roads.layers.add(name="segment", version=2, extent=4096)
    # w is the carriageway width in decimetres that fits between the buildings here.
    line.keys.extend(["kind", "name", "bridge", "w"])
    seen = {}
    for attrs, cls, parts, half, bridge in streets:
        geometry = encode_lines(parts)
        if not geometry:
            continue
        of = line.features.add(type=2)
        of.geometry.extend(geometry)
        of.tags.extend([0, value(cls, line, seen), 3, value(round(half * 20), line, seen)])
        if attrs.get("@name"):
            of.tags.extend([1, value(attrs["@name"], line, seen)])
        if bridge:
            of.tags.extend([2, value("deck", line, seen)])
        counts["streets"] += 1
        counts["bridges"] += bool(bridge)
    pack = lambda t: gzip.compress(t.SerializeToString(), 6, mtime=0)
    return pack(out), pack(roads), counts


def process(pair):
    bins.clear()
    return *prepare(*pair), bins.copy()


def build(surveyed=False):
    from reconcile import gaps, measure

    jobs = sorted(grid, key=lambda a: zxy_to_tileid(14, *a))
    bins.clear()
    changes = collections.Counter()
    if surveyed:
        print("Using the finished surveys of", len(gaps()), "streets", flush=True)
    else:
        with ProcessPoolExecutor(max_workers=8) as pool:
            print("Measured the gap beside", len(measure(pool, jobs)), "streets", flush=True)
    # A second pool, so every worker reads the finished measurements.
    with publish(root / "hyderabad.pmtiles") as w, publish(root / "transportation.pmtiles") as roads, ProcessPoolExecutor(max_workers=8) as pool:
        for i, (payload, lines, counts, sources) in enumerate(pool.map(process, jobs)):
            w.write_tile(zxy_to_tileid(14, *jobs[i]), payload)
            roads.write_tile(zxy_to_tileid(14, *jobs[i]), lines)
            bins.update(sources)
            changes.update(counts)
        finish(w, TileType.MVT, "Hyderabad footprints")
        finish(roads, TileType.MVT, "Hyderabad streets", "segment", dict(kind="String", name="String", bridge="String", w="Number"))
    print(dict(bins), dict(changes), extent)


if __name__ == "__main__":
    import argparse

    options = argparse.ArgumentParser(description=__doc__)
    only = options.add_mutually_exclusive_group()
    only.add_argument("--terrain-only", action="store_true")
    only.add_argument("--buildings-only", action="store_true")
    options.add_argument("--relief", type=pathlib.Path, default=root / "relief.pmtiles", help="where to write the terrain")
    options.add_argument("--surveyed", action="store_true", help="reuse tmp/decks, massing, kerbs and gaps.pickle instead of surveying again")
    options = options.parse_args()
    if not options.buildings_only:
        from terrain import terrain

        terrain(options.relief)
    if not options.terrain_only:
        build(options.surveyed)
