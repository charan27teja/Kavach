"""Compile local Hyderabad PMTiles from the cached public sources. Run from the repo root."""

import gzip, io, math, pathlib, collections
import numpy as np
from pyproj import Transformer
from pmtiles.tile import TileType, Compression, zxy_to_tileid
from pmtiles.writer import write
from mapbox_vector_tile.Mapbox.vector_tile_pb2 import tile

root = pathlib.Path("public/geo")
grid = [(x, y) for x in range(11753, 11774) for y in range(7378, 7397)]
utm = Transformer.from_crs(3857, 32644, always_xy=True)
bins = collections.Counter()
rasters = {}


def location(x, y, z):
    return x * 360 / 2**z - 180, math.degrees(
        math.atan(math.sinh(math.pi * (1 - 2 * y / 2**z)))
    )


def finish(writer, kind, name, west, north, east, south):
    writer.finalize(
        dict(
            tile_type=kind,
            tile_compression=Compression.GZIP
            if kind == TileType.MVT
            else Compression.NONE,
            min_lon_e7=round(west * 1e7),
            min_lat_e7=round(south * 1e7),
            max_lon_e7=round(east * 1e7),
            max_lat_e7=round(north * 1e7),
        ),
        dict(
            name=name,
            vector_layers=[
                dict(
                    id="structures",
                    fields=dict(h="Number", s="Number", name="String", kind="String"),
                )
            ]
            if kind == TileType.MVT
            else [],
        ),
    )


def unpack(n):
    return (n >> 1) ^ -(n & 1)


def prepare(x, y):
    buf = pathlib.Path(f"tmp/b-{x}-{y}").read_bytes()
    raw = tile.FromString(gzip.decompress(buf))
    layer = next(a for a in raw.layers if a.name == "building")
    out = tile()
    dst = out.layers.add(name="structures", version=2, extent=layer.extent)
    keys = ["h", "s", "name", "kind"]
    dst.keys.extend(keys)
    names = layer.keys[:]
    values = [v.ListFields()[0][1] for v in layer.values]
    table = {}

    def value(v):
        if v not in table:
            table[v] = len(table)
            a = dst.values.add()
            if isinstance(v, str):
                a.string_value = v
            else:
                a.uint_value = v
        return table[v]

    # Transform each tile at its corners. Bilinear interpolation error is subpixel here.
    unit = 40075016.68557849 / 16384

    def corner(i, j):
        return np.array(utm.transform((i - 8192) * unit, (8192 - j) * unit))

    p = corner(x, y)
    u = (corner(x + 1, y) - p) / layer.extent
    v = (corner(x, y + 1) - p) / layer.extent
    ax, ay = p
    ux, uy = u
    vx, vy = v
    for f in layer.features:
        attrs = {names[k]: values[w] for k, w in zip(f.tags[::2], f.tags[1::2])}
        if attrs.get("is_underground"):
            continue
        a = f.geometry
        if len(a) < 8:
            continue
        px = unpack(a[1])
        py = unpack(a[2])
        lo = hi = px
        top = bottom = py
        for j in range(4, min(4 + 2 * (a[3] >> 3), len(a) - 1), 2):
            px += unpack(a[j])
            py += unpack(a[j + 1])
            lo = min(lo, px)
            hi = max(hi, px)
            top = min(top, py)
            bottom = max(bottom, py)
        if hi < 0 or bottom < 0 or lo > layer.extent or top > layer.extent:
            continue
        a1 = (lo + hi) / 2
        b1 = (top + bottom) / 2
        height = attrs.get("height") or 0
        source = 1
        if not 1 <= height <= 350:
            height = 3 * (attrs.get("num_floors") or 0)
            source = 2
        if not 1 <= height <= 350:
            east = ax + ux * a1 + vx * b1
            north = ay + uy * a1 + vy * b1
            left = 222032 + 12500 * math.floor((east - 222032) / 12500)
            up = 1936420 + 12500 * math.ceil((north - 1936420) / 12500)
            key = left, up
            if key not in rasters:
                path = pathlib.Path(f"tmp/height-{left}-{up}.npy")
                rasters[key] = np.load(path, mmap_mode="r") if path.exists() else None
            r = rasters[key]
            height = 0
            if r is not None:
                col = int((east - left) / 4)
                row = min(3124, int((up - north) / 4))
                dx = min(2, int((hi - lo) * ux / 16))
                dy = min(2, int((bottom - top) * -vy / 16))
                height = int(
                    r[
                        max(row - dy, 0) : row + dy + 1, max(col - dx, 0) : col + dx + 1
                    ].max()
                )
            source = 3
            if not 2 <= height <= 160:
                height = 6
                source = 4
        of = dst.features.add(type=f.type)
        of.geometry.extend(a)
        of.tags.extend([0, value(round(height)), 1, value(source)])
        for key, idx in [("@name", 2), ("class", 3)]:
            if attrs.get(key):
                of.tags.extend([idx, value(attrs[key])])
        bins[source] += 1
    return gzip.compress(out.SerializeToString(), 6, mtime=0)


def build():
    with write(root / "hyderabad.pmtiles") as w:
        for i, (x, y) in enumerate(sorted(grid, key=lambda a: zxy_to_tileid(14, *a))):
            w.write_tile(zxy_to_tileid(14, x, y), prepare(x, y))
            if i % 50 == 0:
                print(i, bins, flush=True)
        finish(
            w,
            TileType.MVT,
            "Hyderabad footprints",
            *location(11753, 7378, 14),
            *location(11774, 7397, 14),
        )
    print(bins, location(11753, 7378, 14), location(11774, 7397, 14))


def terrain():
    import rasterio
    from PIL import Image
    from rasterio.warp import reproject, Resampling
    from rasterio.transform import from_bounds

    with rasterio.open("tmp/dem.tif") as src, write(root / "relief.pmtiles") as w:
        dem = src.read(1)
        for z in range(9, 14):
            step = 40075016.68557849 / 2**z
            tiles = {(x // (2 ** (14 - z)), y // (2 ** (14 - z))) for x, y in grid}
            for x, y in sorted(tiles, key=lambda a: zxy_to_tileid(z, *a)):
                left = (x - 2 ** (z - 1)) * step
                top = (2 ** (z - 1) - y) * step
                a = np.zeros((256, 256), "float32")
                reproject(
                    dem,
                    a,
                    src_transform=src.transform,
                    src_crs=src.crs,
                    dst_crs="EPSG:3857",
                    dst_transform=from_bounds(
                        left, top - step, left + step, top, 256, 256
                    ),
                    resampling=Resampling.bilinear,
                )
                h = np.rint(a + 32768).astype("uint16")
                b = io.BytesIO()
                Image.fromarray(
                    np.stack([h >> 8, h % 256, np.zeros_like(h)], -1).astype("uint8")
                ).save(b, format="PNG")
                w.write_tile(zxy_to_tileid(z, x, y), b.getvalue())
        finish(
            w,
            TileType.PNG,
            "Copernicus GLO-30",
            *location(11753, 7378, 14),
            *location(11774, 7397, 14),
        )


if __name__ == "__main__":
    terrain()
    build()
