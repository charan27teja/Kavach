"""Landmark sites shared with the browser: levelled ground and the mapped blocks each model replaces."""

import functools, json, math, pathlib, subprocess


@functools.lru_cache
def sites():
    # The registry is a plain browser module, so ask Node for it instead of keeping a second copy.
    out = subprocess.run(
        ["node", "--input-type=module", "-e",
         'import {landmarks} from "./public/atlas/landmarks.js"; console.log(JSON.stringify(landmarks))'],
        check=True, capture_output=True, text=True, encoding="utf8",
    ).stdout
    return json.loads(out)


def pads():
    """(lng, lat, radius in metres) of every levelled site."""
    return [(p["lng"], p["lat"], p["pad"]) for s in sites() for p in s.get("parts", [s]) if p.get("pad")]


def cleared(x, y, z=14, size=4096, key="clear"):
    """Outlines replaced by a model, in the pixel space of one tile. With key="own", where a model draws the
    footbridges too, and with key="paved", ground that is an apron."""
    rings = []
    for s in sites():
        n = 2**z
        u = ((s["lng"] + 180) / 360 * n - x) * size
        v = ((1 - math.asinh(math.tan(math.radians(s["lat"]))) / math.pi) / 2 * n - y) * size
        k = size * n / (40075016.68557849 * math.cos(math.radians(s["lat"])))
        for ring in s.get(key, []):
            r = [(u + a * k, v + b * k) for a, b in ring]
            if max(p[0] for p in r) > 0 and min(p[0] for p in r) < size and max(p[1] for p in r) > 0 and min(p[1] for p in r) < size:
                rings.append(r)
    return rings


def plans(x, y, z=14, size=4096):
    """Walls of the landmark models, in the pixel space of one tile. Written by models/plans.py."""
    outlines = json.loads(pathlib.Path("scripts/hyderabad/models/plans.json").read_text())
    rings = []
    for s in sites():
        for p in s.get("parts", [s]):
            n = 2**z
            u = ((p["lng"] + 180) / 360 * n - x) * size
            v = ((1 - math.asinh(math.tan(math.radians(p["lat"]))) / math.pi) / 2 * n - y) * size
            k = size * n / (40075016.68557849 * math.cos(math.radians(p["lat"])))
            if not (-650 * k < u < size + 650 * k and -650 * k < v < size + 650 * k):
                continue
            c, d = math.cos(p.get("turn", 0)), math.sin(p.get("turn", 0))
            for ring in outlines.get(p.get("model", s["id"]), []):
                rings.append([(u + (a * c + b * d) * k, v + (b * c - a * d) * k) for a, b in ring])
    return rings


def ramparts(x, y, z=14, size=4096):
    """Centre lines of Golconda's standing walls in the pixel space of one tile, and pixels per metre."""
    path = pathlib.Path("scripts/hyderabad/models/golconda.json")
    if not path.exists():
        return [], 1
    fort = json.loads(path.read_text())
    n = 2**z
    u = ((fort["lng"] + 180) / 360 * n - x) * size
    v = ((1 - math.asinh(math.tan(math.radians(fort["lat"]))) / math.pi) / 2 * n - y) * size
    k = size * n / (40075016.68557849 * math.cos(math.radians(fort["lat"])))
    if not (-1900 * k < u < size + 1900 * k and -1900 * k < v < size + 1900 * k):
        return [], k
    return [[(u + p[0] * k, v + p[1] * k) for p in w["line"]] for w in fort["walls"]], k


def inside(ring, x, y):
    hit = False
    for (a, b), (c, d) in zip(ring, ring[1:] + ring[:1]):
        if (b > y) != (d > y) and x < (c - a) * (y - b) / (d - b) + a:
            hit = not hit
    return hit
