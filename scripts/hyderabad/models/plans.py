"""Ground plan of every finished landmark model, so mapped streets and buildings keep off its walls.

A cell is part of the plan when nobody could walk to it from outside between 1 and 5 m above the
ground. Archways therefore stay open and enclosed courtyards count as part of the building.
Names given on the command line are measured again and the others stay as they are.
"""

import gzip, json, pathlib, struct, sys
import numpy as np
import rasterio.features
from PIL import Image, ImageDraw
from rasterio.transform import from_origin
from shapely.geometry import shape

CELL = 0.4
store = pathlib.Path("scripts/hyderabad/models/plans.json")
models = sorted(pathlib.Path("public/atlas/models").glob("*.bin"))
out = {k: v for k, v in json.loads(store.read_text()).items() if k in {p.stem for p in models}} if sys.argv[1:] else {}
for path in models:
    if sys.argv[1:] and path.stem not in sys.argv[1:]:
        continue
    if path.stem in ("bridge", "golconda", "mgbuses", "jbuses", "osmansagar", "himayatsagar"):  # Decks and dams that carry a road, ramparts handled by golconda.py, and parked buses
        continue
    raw = gzip.decompress(path.read_bytes())
    size = struct.unpack_from("<I", raw)[0]
    head = json.loads(raw[4 : 4 + size])
    at, n = (4 + size + 3) & ~3, head["vertices"]
    p = np.cumsum(np.frombuffer(raw, "<u2", 3 * n, at).reshape(-1, 3), axis=0, dtype="uint16") / 65535 * head["span"] + head["min"]
    at = (at + 6 * n + 3) & ~3
    at += 12 * n  # normals, tints and surface settings
    back = np.frombuffer(raw, "<u4", head["indices"], at).astype("int64")
    seen = np.cumsum(back == 0) - (back == 0)
    tri = p[(seen - back).reshape(-1, 3)]
    tri = tri[(tri[:, :, 1].min(1) < 5) & (tri[:, :, 1].max(1) > 1)]
    low = p.min(0) - 2
    w, h = np.ceil((p.max(0) - low + 2) / CELL).astype(int)[[0, 2]]
    image = Image.new("L", (int(w), int(h)))
    pen = ImageDraw.Draw(image)
    for t in tri:
        # Keep the part of the triangle inside the slab.
        ring = t
        for limit, sign in ((1, 1), (5, -1)):
            kept = []
            for a, b in zip(ring, np.roll(ring, -1, 0)):
                u, v = (a[1] - limit) * sign, (b[1] - limit) * sign
                if u >= 0:
                    kept.append(a)
                if (u >= 0) != (v >= 0):
                    kept.append(a + (b - a) * u / (u - v))
            ring = np.array(kept)
            if len(ring) < 2:
                break
        if len(ring) < 2:
            continue
        q = [((a[0] - low[0]) / CELL, (a[2] - low[2]) / CELL) for a in ring]
        pen.polygon(q, fill=1) if len(q) > 2 else None
        pen.line(q + q[:1], fill=1)
    ImageDraw.floodfill(image, (0, 0), 2)
    solid = (np.asarray(image) != 2).astype("uint8")
    grid = from_origin(low[0], -low[2], CELL, CELL)
    rings = []
    for g, v in rasterio.features.shapes(solid, solid == 1, transform=grid):
        s = shape(g).simplify(0.35)
        if s.area > 1.5:
            rings.append([[round(x, 1), round(-y, 1)] for x, y in s.exterior.coords[:-1]])
    out[path.stem] = rings
    print(path.stem, len(rings), "outlines", round(float(solid.sum()) * CELL**2), "m2")
if sys.argv[1:]:  # someone else may have measured other models meanwhile
    out = {**json.loads(store.read_text()), **{k: out[k] for k in sys.argv[1:] if k in out}}
    out = {k: v for k, v in out.items() if (pathlib.Path("public/atlas/models") / f"{k}.bin").exists()}
store.write_text(json.dumps(dict(sorted(out.items())), separators=(",", ":")))
