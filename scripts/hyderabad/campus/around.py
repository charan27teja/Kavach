"""python scripts/hyderabad/campus/around.py id lng lat radius   Mapped houses, streets and trees round a place.

Writes tmp/lm/<id>-around.json in metres east and south of the given point, read from the finished archives. kit.mjs keeps
trees and stalls off these houses, and the picture tmp/lm/<id>-around.png shows them with their heights on a 20 m grid.
"""

import gzip, json, math, pathlib, sys
import mapbox_vector_tile
from PIL import Image, ImageDraw
from pmtiles.reader import MmapSource, Reader

name, lng, lat, radius = sys.argv[1], *map(float, sys.argv[2:5])
n, east, south = 2**14, math.cos(math.radians(lat)) * 111320, 110650
X, Y = (lng + 180) / 360 * n, (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n
size = 40075016.686 * math.cos(math.radians(lat)) / n
ky = south / (111320 * 1.0)  # the plans use 110650 m to a degree of latitude, the tiles a sphere
reach = math.ceil(radius / size)
out = {"houses": [], "streets": [], "trees": []}
put = lambda x, y, p: [round((x + p[0] / 4096 - X) * size, 1), round((y + p[1] / 4096 - Y) * size * ky, 1)]
near = lambda r: any(math.hypot(*p) < radius for p in r)
for archive, layers in (("hyderabad", None), ("transportation", ("segment",)), ("scenery", ("trees",))):
    source = Reader(MmapSource(open(f"public/geo/{archive}.pmtiles", "rb")))
    for x in range(int(X) - reach, int(X) + reach + 1):
        for y in range(int(Y) - reach, int(Y) + reach + 1):
            raw = source.get(14, x, y)
            if not raw:
                continue
            for key, layer in mapbox_vector_tile.decode(gzip.decompress(raw), default_options={"y_coord_down": True}).items():
                if layers and key not in layers:
                    continue
                for f in layer["features"]:
                    g, p = f["geometry"], f["properties"]
                    if archive == "hyderabad" and "Polygon" in g["type"]:
                        for poly in g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]:
                            ring = [put(x, y, q) for q in poly[0][:-1]]
                            if near(ring) and not p.get("lm"):
                                out["houses"].append({"ring": ring, **{k: v for k, v in p.items() if k in ("h", "name", "kind", "c", "id")}})
                    elif archive == "transportation":
                        for part in g["coordinates"] if g["type"].startswith("Multi") else [g["coordinates"]]:
                            ring = [put(x, y, q) for q in part]
                            if near(ring):
                                out["streets"].append({"line": ring, **{k: v for k, v in p.items() if k in ("kind", "name", "w", "bridge")}})
                    elif archive == "scenery":
                        for q in g["coordinates"] if g["type"] == "MultiPoint" else [g["coordinates"]]:
                            q = put(x, y, q)
                            if near([q]):
                                out["trees"].append([*q, p.get("h", 8)])
store = pathlib.Path("tmp/lm")
store.mkdir(parents=True, exist_ok=True)
(store / f"{name}-around.json").write_text(json.dumps(out, separators=(",", ":")))
k = min(8, 1900 / (2 * radius))
im = Image.new("RGB", (int(2 * radius * k),) * 2, "#f2efe8")
pen = ImageDraw.Draw(im)
at = lambda p: ((p[0] + radius) * k, (p[1] + radius) * k)
for s in out["streets"]:
    pen.line([at(p) for p in s["line"]], fill="#c9c4b8", width=max(1, int(s.get("w", 40) / 10 * k)))
for t in out["trees"]:
    a, b = at(t)
    r = t[2] * 0.3 * k
    pen.ellipse([a - r, b - r, a + r, b + r], outline="#4d8f3c")
for h in out["houses"]:
    pen.polygon([at(p) for p in h["ring"]], fill="#e2b48c", outline="#7a4a22")
    c = [sum(p[i] for p in h["ring"]) / len(h["ring"]) for i in (0, 1)]
    pen.text(at(c), f"{h.get('h', 0):.0f}", fill="black", anchor="mm")
step = 20 if radius <= 300 else 50
for v in range(-int(radius // step) * step, int(radius) + 1, step):
    a = (v + radius) * k
    pen.line([(a, 0), (a, im.height)], fill="#bcd" if v else "#e55")
    pen.line([(0, a), (im.width, a)], fill="#bcd" if v else "#e55")
    pen.text((a + 2, 2), str(v), fill="#246")
    pen.text((2, a + 1), str(v), fill="#246")
im.save(store / f"{name}-around.png")
print(name, {key: len(v) for key, v in out.items()}, f"{k:.2f} pixels a metre")
