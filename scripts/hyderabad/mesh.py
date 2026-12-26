"""A coarse picture of the ground of the whole city, written to public/geo/ground-hyderabad.json.

One value per kilometre is enough to say where a storm, an earthquake or rain does more: how steep the ground is, and how
far it stands above or below everything within 4 km. Heights come from relief.pmtiles, names from data/places-hyderabad.json.
Run: python scripts/hyderabad/mesh.py
"""
import gzip, io, json, math, pathlib, struct
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter

ROOT = pathlib.Path(__file__).resolve().parents[2]
raw = (ROOT / "public/geo/relief.pmtiles").read_bytes()
root_at, root_len, _, _, leaf_at, _, data_at = struct.unpack("<7Q", raw[8:64])
low, high = raw[100], raw[101]
west, south, east, north = (v / 1e7 for v in struct.unpack("<4i", raw[102:118]))

def varints(b):
    out, n, shift = [], 0, 0
    for x in b:
        n |= (x & 127) << shift
        shift += 7
        if x < 128:
            out.append(n); n = shift = 0
    return out
def directory(at, size):
    b = raw[at:at + size]
    v = varints(gzip.decompress(b) if raw[97] == 2 else b)
    n, i, rows = v[0], 0, []
    for k in range(n): i += v[1 + k]; rows.append([i, v[1 + n + k], v[1 + 2 * n + k], v[1 + 3 * n + k]])
    for k, r in enumerate(rows): r[3] = rows[k - 1][3] + rows[k - 1][2] if r[3] == 0 and k else r[3] - 1
    return rows
def number(z, x, y):
    n, s = (4 ** z - 1) // 3, 2 ** (z - 1)
    while s:
        rx, ry = int(x & s > 0), int(y & s > 0)
        n += s * s * ((3 * rx) ^ ry)
        if not ry:
            if rx: x, y = s - 1 - x, s - 1 - y
            x, y = y, x
        s //= 2
    return n
def tile(z, x, y):
    want, at, size = number(z, x, y), root_at, root_len
    for _ in range(4):
        hit = [r for r in directory(at, size) if r[0] <= want]
        if not hit: return None
        first, run, size, at = hit[-1]
        if run: return raw[data_at + at:data_at + at + size] if want < first + run else None
        at += leaf_at
    return None

Z = min(high, 12)
column = lambda lng: (lng + 180) / 360 * 2 ** Z
line = lambda lat: (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * 2 ** Z
x0, x1, y0, y1 = int(column(west)), int(column(east - 1e-6)), int(line(north)), int(line(south + 1e-6))
size = None
sheet = None
for x in range(x0, x1 + 1):
    for y in range(y0, y1 + 1):
        b = tile(Z, x, y)
        if not b: continue
        p = np.asarray(Image.open(io.BytesIO(b)).convert("RGB"), float)
        if sheet is None: size = p.shape[0]; sheet = np.full(((y1 - y0 + 1) * size, (x1 - x0 + 1) * size), np.nan)
        sheet[(y - y0) * size:(y - y0 + 1) * size, (x - x0) * size:(x - x0 + 1) * size] = p[..., 0] * 256 + p[..., 1] + p[..., 2] / 256 - 32768
metre = 40075016.7 * math.cos(math.radians((north + south) / 2)) / 2 ** Z / size
print("zoom", low, high, "box", west, south, east, north, "sheet", sheet.shape, "gaps", int(np.isnan(sheet).sum()), "pixel", round(metre, 1), "m, heights", np.nanmin(sheet), np.nanmax(sheet))
known = ~np.isnan(sheet)
full = np.where(known, sheet, np.nanmean(sheet))
wide = lambda km: gaussian_filter(full * known, km * 1000 / metre) / np.maximum(1e-6, gaussian_filter(known.astype(float), km * 1000 / metre))
around, calm = wide(2.4), wide(0.05)
gy, gx = np.gradient(calm, metre)
slope = np.degrees(np.arctan(np.hypot(gx, gy)))
STEP = 0.0095
cols, rows = int((east - west) / STEP), int((north - south) / STEP)
steep, rise = [], []
for j in range(rows):
    for i in range(cols):
        a, b = (int((column(west + STEP * (i + k)) - x0) * size) for k in (0, 1))
        d, c = (int((line(south + STEP * (j + k)) - y0) * size) for k in (0, 1))
        cell, ok = slice(c, max(d, c + 1)), known[c:max(d, c + 1), a:max(b, a + 1)]
        if ok.size == 0 or ok.mean() < 0.5: steep.append(0); rise.append(0); continue
        steep.append(round(float(np.percentile(slope[cell, a:max(b, a + 1)], 90)) * 10))
        rise.append(round(float((sheet - around)[cell, a:max(b, a + 1)][ok].mean())))
wanted = """Abids|Alwal|Amberpet|Ameerpet|Attapur|Bachupally|Bahadurpura|Balanagar|Bandlaguda|Banjara Hills|Begumpet|Boduppal|Bolarum|Bowenpally|Chaderghat|Chandanagar|Chandrayangutta|Charminar|Cherlapally|Dilsukhnagar|ECIL|Falaknuma|Gachibowli|Gajularamaram|Ghatkesar|Golconda|Habsiguda|Hayathnagar|Himayatnagar|HITEC City|Jeedimetla|Jubilee Hills|Kapra|Karwan|Kompally|Kondapur|Kukatpally|L. B. Nagar|LB Nagar|Madhapur|Malakpet|Malkajgiri|Manikonda|Medchal|Mehdipatnam|Miyapur|Moosapet|Moula Ali|Nacharam|Nagole|Nampally|Narsingi|Nizampet|Patancheru|Peerzadiguda|Quthbullapur|Rajendranagar|Ramachandrapuram|Safilguda|Saidabad|Sainikpuri|Santosh Nagar|Secunderabad|Serilingampally|Shaikpet|Shamirpet|Shamshabad|Tarnaka|Tolichowki|Trimulgherry|Uppal|Vanasthalipuram|Yousufguda""".split("|")
names, seen = [], set()
places = json.loads((ROOT / "data/places-hyderabad.json").read_text("utf8"))
for want in wanted:
    for name, lat, lng, kind, *_ in sorted(places, key=lambda p: p[3] not in ("suburb", "town")):
        if name.lower() == want.lower() and name.lower() not in seen and west < lng < east and south < lat < north:
            seen.add(name.lower()); names.append([name, round(lat, 4), round(lng, 4)]); break
out = {"west": round(west + STEP / 2, 5), "south": round(south + STEP / 2, 5), "step": STEP, "cols": cols, "rows": rows, "steep": steep, "rise": rise, "places": names}
(ROOT / "public/geo/ground-hyderabad.json").write_text(json.dumps(out, separators=(",", ":"), ensure_ascii=False), "utf8")
s, r = np.array(steep) / 10, np.array(rise)
print(cols, "x", rows, "| steep, degrees: 50/90/97/max", *np.round(np.percentile(s, [50, 90, 97, 100]), 1), "| above the surroundings, m: 5/50/95", *np.percentile(r, [5, 50, 95]), "min/max", r.min(), r.max(), "| names", len(names), "missing", [w for w in wanted if w.lower() not in seen])
