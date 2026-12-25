"""How well the drawn buildings match the satellite roofs around every landmark, and in a sample of the whole city.

python scripts/hyderabad/accuracy.py archive.pmtiles [second.pmtiles] [--radius 500] [--out file.txt]

The roofs are Google's and Microsoft's outlines after register.py has laid them on the street map. Per place:

  area      share of the roof area with nothing drawn on it. A building drawn beside its roof counts here too
  roofs     share of roofs less than a fifth covered
  centre    middle distance between a drawn building and its roof, then the share of them more than 3 m off
  size      middle difference in floor area between the two
  unseen    share of the drawn area where neither satellite set shows a roof

Google's roofs are also the source of most buildings, so agreement with them only proves that nothing was lost
on the way. Microsoft's come from other pictures and are the better witness for missing buildings and sizes.
Their place on the map comes from the same alignment, so no figure here proves the absolute position.
"""

import argparse, collections, functools, gzip, json, math, os, time
import numpy as np
import shapely
from concurrent.futures import ProcessPoolExecutor
from pmtiles.reader import MmapSource, Reader
from mapbox_vector_tile.Mapbox.vector_tile_pb2 import tile
from merge import overlap, partner, seen
from reconcile import SIZE, attributes, metres, shape
from sites import cleared, plans, sites

N = 2**14
WORKERS = int(os.environ.get("WORKERS", 7))
ROOF = np.dtype([(n, "f8") for n in ("u", "v", "area", "cover", "match", "far", "ratio")])
BLOCK = np.dtype([(n, "f8") for n in ("u", "v", "area", "seen")])


@functools.lru_cache
def archive(path):
    return Reader(MmapSource(open(path, "rb")))


def roofs(x, y):
    """Aligned roofs of both satellite sets that no landmark model replaces."""
    gone = [shapely.Polygon(r).buffer(0) for r in (*cleared(x, y), *plans(x, y))]
    gone = shapely.union_all(gone) if gone else None
    out = {}
    for source in ("google", "microsoft"):
        g, about, _ = seen(source, x, y)
        if len(g) and source == "google":
            g = g[about[:, 1] >= 0.7]
        if len(g) and gone is not None:
            g = g[~shapely.intersects(gone, shapely.centroid(g))]
        out[source] = g
    return out


def quarter(u, v):
    """The part of each sampled tile that is looked at. Which quarter it is changes from tile to tile."""
    x, y = np.floor(u), np.floor(v)
    return ((u - x >= 0.5) == (x % 2 == 1)) & ((v - y >= 0.5) == (y % 4 >= 2))


def measure(job):
    paths, x, y, circles, sampled = job
    k = metres(y)
    middle = lambda g: shapely.get_coordinates(shapely.centroid(g))

    def wanted(g):
        c = middle(g) / SIZE + (x, y)
        pick = quarter(*c.T) if sampled else np.zeros(len(g), bool)
        for u, v, r in circles:
            pick |= np.hypot(c[:, 0] - u, c[:, 1] - v) < r
        return pick

    whole = roofs(x, y)
    truth = {source: g[wanted(g)] if len(g) else g for source, g in whole.items()}
    result = {}
    for path in paths:
        drawn, plain = [], []
        for f, a in attributes(tile.FromString(gzip.decompress(archive(path).get(14, x, y))).layers[0]):
            g = shape(f)
            if g.area:
                drawn.append(g)
                plain.append(not a.get("lm") and not a.get("b"))
        drawn, plain = np.array(drawn, object), np.array(plain, bool)
        one = {}
        # A tile repeats the buildings of its neighbours at the edge. Count each once.
        c = middle(drawn)
        some = drawn[plain & (c >= 0).all(1) & (c < SIZE).all(1) & wanted(drawn)]
        known = np.zeros(len(some))
        for source, g in truth.items():
            i, j, o, iou = overlap(g, drawn)
            row = np.zeros(len(g), ROOF)
            if len(g):
                c = middle(g)
                row["u"], row["v"], row["area"] = x + c[:, 0] / SIZE, y + c[:, 1] / SIZE, shapely.area(g) * k * k
                row["cover"] = np.minimum(np.bincount(i, o, len(g)) / shapely.area(g), 1)
                who, row["match"] = partner(len(g), i, j, iou)
                hit = who >= 0
                if hit.any():
                    row["far"][hit] = np.hypot(*(middle(drawn[who[hit]]) - c[hit]).T) * k
                    row["ratio"][hit] = shapely.area(drawn[who[hit]]) / shapely.area(g[hit])
            one[source] = row
            p, _, o, _ = overlap(some, whole[source])
            known = np.maximum(known, np.bincount(p, o, len(some)))
        block = np.zeros(len(some), BLOCK)
        if len(some):
            c = middle(some)
            block["u"], block["v"], block["area"] = x + c[:, 0] / SIZE, y + c[:, 1] / SIZE, shapely.area(some) * k * k
            block["seen"] = np.minimum(known / shapely.area(some), 1)
        one["drawn"] = block
        result[path] = one
    return (x, y), result


def summary(rows, block):
    out = {"buildings": len(block), "unseen": 100 * (1 - np.average(block["seen"], weights=block["area"])) if len(block) else math.nan}
    for source, r in rows.items():
        if len(r) < 5:
            continue
        ok = r["match"] > 0.2
        out[source] = {
            "roofs": len(r),
            "area missing": 100 * (1 - np.average(r["cover"], weights=r["area"])),
            "roofs missing": 100 * float((r["cover"] < 0.2).mean()),
            "centre off": float(np.median(r["far"][ok])) if ok.any() else math.nan,
            "over 3 m": 100 * float((r["far"][ok] > 3).mean()) if ok.any() else math.nan,
            "size off": 100 * float(np.median(np.abs(r["ratio"][ok] - 1))) if ok.any() else math.nan,
        }
    return out


def line(name, s):
    text = f"{name:<14}{s['buildings']:>7}"
    for source in ("google", "microsoft"):
        q = s.get(source)
        text += f" |{q['area missing']:>6.0f}%{q['roofs missing']:>6.0f}%{q['centre off']:>7.1f} m{q['over 3 m']:>6.0f}%{q['size off']:>6.0f}%" if q else " |" + " " * 37
    return text + f" |{s['unseen']:>6.0f}%"


if __name__ == "__main__":
    options = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    options.add_argument("archives", nargs="+")
    options.add_argument("--radius", type=float, default=500)
    options.add_argument("--out")
    options = options.parse_args()
    start = time.time()
    places, need = {}, collections.defaultdict(list)
    for s in sites():
        u, v = (s["lng"] + 180) / 360 * N, (1 - math.asinh(math.tan(math.radians(s["lat"]))) / math.pi) / 2 * N
        r = options.radius / metres(int(v)) / SIZE
        places[s["id"]] = (u, v, r)
        for a in range(int(u - r), int(u + r) + 1):
            for b in range(int(v - r), int(v + r) + 1):
                need[a, b].append((u, v, r))
    from build import grid

    inside = set(grid)
    sample = {(x, y) for x, y in inside if (x + 3 * y) % 7 == 0}
    jobs = [(options.archives, x, y, need.get((x, y), []), (x, y) in sample) for x, y in sorted(sample | inside & set(need))]
    with ProcessPoolExecutor(WORKERS) as pool:
        found = dict(pool.map(measure, jobs))
    report = []
    for path in options.archives:
        report += [f"{path}, within {options.radius:.0f} m of each landmark", ""]
        report += [f"{'':<21} |{'against Google':^37} |{'against Microsoft':^37} |",
                   f"{'place':<14}{'drawn':>7}" + f" |{'area':>7}{'roofs':>7}{'centre':>9}{'>3 m':>7}{'size':>7}" * 2 + f" |{'unseen':>7}"]
        every = {}
        for name, (u, v, r) in places.items():
            near = lambda a: a[np.hypot(a["u"] - u, a["v"] - v) < r]
            parts = [found[t][path] for t in found]
            rows = {source: near(np.concatenate([p[source] for p in parts])) for source in ("google", "microsoft")}
            every[name] = summary(rows, near(np.concatenate([p["drawn"] for p in parts])))
            report.append(line(name, every[name]))
        middle = {"buildings": int(np.median([s["buildings"] for s in every.values()])), "unseen": float(np.median([s["unseen"] for s in every.values()]))}
        for source in ("google", "microsoft"):
            some = [s[source] for s in every.values() if source in s]
            middle[source] = {key: float(np.median([s[key] for s in some])) for key in some[0]}
        report.append(line("middle", middle))
        parts = [found[t][path] for t in sample]
        part = lambda key: (a := np.concatenate([p[key] for p in parts]))[quarter(a["u"], a["v"])]
        city = summary({source: part(source) for source in ("google", "microsoft")}, part("drawn"))
        report += [line("city sample", city), f"The city sample is a quarter of {len(sample)} tiles, spread evenly over all {len(inside)}.", ""]
    text = "\n".join(report)
    print(text)
    print(round(time.time() - start), "s")
    if options.out:
        with open(options.out, "w", encoding="utf8") as f:
            f.write(text + "\n")
