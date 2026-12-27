"""Where houses stand on or right below steep ground, written to public/geo/slopes.json for the Landslide section.

Heights come from relief.pmtiles, houses from hyderabad.pmtiles, names from data/. The height map is smoothed over 40 m, so
a real cut or wall is steeper than the number says: the order is right, the degrees are low.
Run: python scripts/hyderabad/slopes.py
"""
import gzip, json, math, pathlib
import numpy as np
from scipy.ndimage import gaussian_filter, maximum_filter
from pmtiles.reader import MmapSource, all_tiles
from mapbox_vector_tile.Mapbox.vector_tile_pb2 import tile as Tile

HERE = pathlib.Path(__file__).resolve()
ROOT = HERE.parents[2]
# The same sheet of heights as the coarse ground of the city.
exec((HERE.parent / "mesh.py").read_text(encoding="utf-8").split("STEP = 0.0095")[0])
STEEP, REACH, APART, MOST, SIDE = 12, 500, 1.4, 12, 18  # degrees, metres around a name, kilometres between two places, places, cells
LEFT_OUT = {"Bangladeshi Colony"}  # not an official name

houses = np.zeros(full.shape, "int32")
with open(ROOT / "public/geo/hyderabad.pmtiles", "rb") as f:
    for (z, x, y), data in all_tiles(MmapSource(f)):
        for layer in Tile.FromString(gzip.decompress(data)).layers if z == 14 else ():
            for g in layer.features if layer.name == "structures" else ():
                if g.type != 3: continue
                px, py = ((v >> 1) ^ -(v & 1) for v in g.geometry[1:3])  # the first corner says which cell of 37 m it is in
                if not (0 <= px < layer.extent and 0 <= py < layer.extent): continue  # the tile beside it has this one too
                i, j = int(((x + px / layer.extent) / 2 ** (14 - Z) - x0) * size), int(((y + py / layer.extent) / 2 ** (14 - Z) - y0) * size)
                if 0 <= i < full.shape[1] and 0 <= j < full.shape[0]: houses[j, i] += 1

gy, gx = np.gradient(gaussian_filter(full, 40 / metre), metre)
deg = np.degrees(np.arctan(np.hypot(gx, gy)))
beside = maximum_filter(deg, size=5)  # the steepest ground within 70 m
lived = maximum_filter(houses, size=7) > 0  # steep ground with a house within 110 m
spot = lambda lat, lng: (int((column(lng) - x0) * size), int((line(lat) - y0) * size))
back = lambda i, j: (math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * (y0 + (j + 0.5) / size) / 2 ** Z)))), (x0 + (i + 0.5) / size) / 2 ** Z * 360 - 180)
km = lambda a, b: math.hypot((a[0] - b[0]) * 111.2, (a[1] - b[1]) * 106.1)
r = int(REACH / metre)
yy, xx = np.mgrid[-r : r + 1, -r : r + 1]
disk = (xx**2 + yy**2) * metre**2 <= REACH**2

found = []
for name, lat, lng, *_ in json.loads((ROOT / "data/places-hyderabad.json").read_text(encoding="utf-8")):
    i, j = spot(lat, lng)
    if name in LEFT_OUT or km((lat, lng), (17.385, 78.4867)) > 20 or not (r <= i < deg.shape[1] - r and r <= j < deg.shape[0] - r): continue
    s = np.s_[j - r : j + r + 1, i - r : i + r + 1]
    risk = houses[s] * disk * (beside[s] >= STEEP)
    n = int(risk.sum())
    if n < 80: continue
    v, u = (risk * yy).sum() / n, (risk * xx).sum() / n  # the middle of the houses at risk, not of the name
    found.append((n, name, i + u, j + v, float((deg[s] * disk * lived[s]).max())))
found.sort(reverse=True)
marks = json.loads((ROOT / "data/landmarks-hyderabad.json").read_text(encoding="utf-8"))
marks = marks if isinstance(marks, list) else next(v for v in marks.values() if isinstance(v, list))
flat = maximum_filter(deg, size=11)  # steepest within 200 m
schools = [(n, a, b) for n, a, b, kind, *_ in marks if kind == "study" and 8 <= len(n) <= 40 and n[0].isupper() and all(w not in n.lower() for w in ("coaching", "tuition", "play", "library", "hostel"))]
places = []
for n, name, i, j, top in found:
    at = back(i, j)
    if any(km(at, (p["lat"], p["lng"])) < APART for p in places) or len(places) == MOST: continue
    near = sorted((km(at, (a, b)), m, a, b) for m, a, b in schools)
    hall = next(((d, m, a, b) for d, m, a, b in near if d > 0.35 and (lambda c: 0 <= c[0] < deg.shape[1] and 0 <= c[1] < deg.shape[0] and flat[c[1], c[0]] < 5)(spot(a, b))), None)
    i, j = round(i), round(j)
    part = (np.where(lived, deg, 0)[j - SIDE : j + SIDE + 1, i - SIDE : i + SIDE + 1])[::-1]  # rows from the south
    (south_, west_), (north_, east_) = back(i - SIDE, j + SIDE), back(i + SIDE, j - SIDE)
    places.append({"name": name, "lat": round(at[0], 5), "lng": round(at[1], 5), "deg": round(top, 1), "houses": n,
        "hall": {"name": hall[1], "lat": hall[2], "lng": hall[3], "km": round(hall[0], 1)},
        "ground": {"west": round(west_, 6), "south": round(south_, 6), "dx": round((east_ - west_) / (2 * SIDE), 8), "dy": round((north_ - south_) / (2 * SIDE), 8), "cols": 2 * SIDE + 1, "rows": 2 * SIDE + 1, "at": np.round(part * 2).astype(int).ravel().tolist()}})
places.sort(key=lambda p: -p["deg"])
# Collapses in heavy rain. Banjara Hills is in the NASA landslide catalogue, the other two are from the newspapers of the day.
past = [
    {"at": "2020-10-13", "name": "Bandlaguda", "lat": 17.3146, "lng": 78.4701, "dead": "At least 8", "what": "A wall and boulders fell on houses", "source": "https://telanganatoday.com/hyderabad-rains-eight-dead-in-old-city-as-huge-wall-collapses"},
    {"at": "2024-05-07", "name": "Bachupally", "lat": 17.54105, "lng": 78.36355, "dead": "7", "what": "A retaining wall fell on workers' sheds", "source": "https://www.deccanherald.com/amp/story/india%2Ftelangana%2Ftl-wallcollapse-ld-dead-3014067"},
    {"at": "2017-10-03", "name": "Banjara Hills", "lat": 17.414895, "lng": 78.433758, "dead": "2", "what": "Mud came down on Road No. 10", "source": "https://www.deccanchronicle.com/nation/current-affairs/051017/hyderabad-accused-realtor-builds-additional-floor-shed.html"},
]
out = {"note": "Made by scripts/hyderabad/slopes.py. ground.at is half degrees, row by row from the south-west.", "houses": int(houses[(beside >= STEEP)].sum()), "places": places, "past": past}
file = ROOT / "public/geo/slopes.json"
file.write_text(json.dumps(out, separators=(",", ":")) + "\n", encoding="utf-8", newline="\n")
print(out["houses"], "buildings beside ground of", STEEP, "degrees or more;", file.stat().st_size // 1024, "KB")
for p in places: print(p["deg"], p["name"], p["houses"], "->", p["hall"]["name"], p["hall"]["km"], "km")
