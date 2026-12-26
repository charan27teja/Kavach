"""How many buildings of each block stand in the water at every river level, written to public/geo/blocks.json.

Run after rise.py: uv run --no-project --python 3.12 --with numpy --with pillow --with pmtiles --with mapbox-vector-tile python scripts/hyderabad/blocks.py
The desk compares this with where the calls come from. A block with many homes in the water and no call at all
is a place to look at. A block is a square of about 290 metres (one map tile at zoom 17).
"""

import gzip, io, json, pathlib
import numpy as np
from mapbox_vector_tile import decode
from PIL import Image
from pmtiles.reader import MmapSource, Reader, all_tiles

root = pathlib.Path("public/geo")
ZOOM, STEP, TOP = 17, 0.5, 8

rise = {}
with open(root / "rise.pmtiles", "rb") as f:
    for (z, x, y), data in all_tiles(MmapSource(f)):
        if z == 13:
            rise[x, y] = np.asarray(Image.open(io.BytesIO(data)).convert("L")).astype("float32") * 0.05

blocks = {}
with open(root / "hyderabad.pmtiles", "rb") as f:
    archive = Reader(MmapSource(f))
    for (x13, y13), part in rise.items():
        for dx in (0, 1):
            for dy in (0, 1):
                here = part[dy * 128 : dy * 128 + 128, dx * 128 : dx * 128 + 128]
                if not (here <= TOP).any():
                    continue
                x, y = 2 * x13 + dx, 2 * y13 + dy
                data = archive.get(14, x, y)
                if not data:
                    continue
                tile = decode(gzip.decompress(data), default_options={"y_coord_down": True}).get("structures")
                for g in tile["features"] if tile else ():
                    shape = g["geometry"]
                    if shape["type"] not in ("Polygon", "MultiPolygon"):
                        continue
                    ring = np.asarray(shape["coordinates"][0] if shape["type"] == "Polygon" else shape["coordinates"][0][0])
                    # A building on a tile edge is in both tiles. Its middle lies in one of them.
                    u, v = (ring.min(0) + ring.max(0)) / 2 / tile["extent"]
                    if not (0 <= u < 1 and 0 <= v < 1):
                        continue
                    level = here[int(v * 128), int(u * 128)]
                    if level > TOP:
                        continue
                    key = int((x + u) * 2 ** (ZOOM - 14)), int((y + v) * 2 ** (ZOOM - 14))
                    blocks.setdefault(key, np.zeros(int(TOP / STEP), int))[max(0, int(np.ceil(level / STEP)) - 1)] += 1

rows = [[x, y, *map(int, n.cumsum())] for (x, y), n in sorted(blocks.items())]
(root / "blocks.json").write_text(json.dumps({"zoom": ZOOM, "step": STEP, "blocks": rows}, separators=(",", ":")) + "\n")
print(len(rows), "blocks,", sum(r[-1] for r in rows), "buildings up to", TOP, "m;", "at 1..8 m:", [sum(r[1 + int(m / STEP)] for r in rows) for m in range(1, 9)])
