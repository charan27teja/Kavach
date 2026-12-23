"""Google's and Microsoft's satellite footprints for the city, one file per map tile in tmp/sat.

Overture leaves out every Google outline that touches another record before the two are laid on each other,
a third of the built area around Charminar. So the merge in merge.py starts from the published sets:

  Google Open Buildings v3, polygons of S2 cell 3bcb (CC BY 4.0 or ODbL 1.0)
  Microsoft Global ML Building Footprints, India (CDLA Permissive 2.0)

Each file holds the outlines as WKB in tile pixels, their (area in m2, confidence) and their ids.
"""

import csv, gzip, itertools, json, math, multiprocessing, pathlib, pickle, sys
import numpy as np
import shapely

SIZE, N = 4096, 2**14
X0, X1, Y0, Y1 = 11751, 11774, 7375, 7399
HERE = pathlib.Path("tmp/sat")
GOOGLE = "https://storage.googleapis.com/open-buildings-data/v3/polygons_s2_level_6_gzip_no_header/3bcb_buildings.csv.gz"
MICROSOFT = "https://minedbuildings.z5.web.core.windows.net/global-buildings/dataset-links.csv"
WINDOW = (78.18, 17.10, 78.80, 17.65)


def download():
    """Google's file covers a large part of India, so only the lines inside the window are kept."""
    import requests

    HERE.mkdir(parents=True, exist_ok=True)
    out = HERE / "google-v3.csv.gz"
    if not out.exists():
        with requests.get(GOOGLE, stream=True, timeout=120) as r, gzip.open(HERE / "part.gz", "wt", compresslevel=1) as w:
            r.raise_for_status()
            for line in gzip.open(r.raw, "rt"):
                lat, lng = (float(v) for v in line.split(",", 2)[:2])
                if WINDOW[0] < lng < WINDOW[2] and WINDOW[1] < lat < WINDOW[3]:
                    w.write(line)
        (HERE / "part.gz").rename(out)
    links = requests.get(MICROSOFT, timeout=120)
    links.raise_for_status()
    for row in csv.DictReader(links.text.splitlines()):
        if row["Location"] == "India" and row["QuadKey"] in ("123301331", "123301333"):
            path = HERE / f"ms-{row['QuadKey']}.csv.gz"
            if not path.exists():
                path.write_bytes(requests.get(row["Url"], timeout=300).content)


def tiles(shapes, about, ids):
    """Group outlines by the tile that holds their middle."""
    xy = shapely.get_coordinates(shapes)
    u, v = (xy[:, 0] + 180) / 360 * N, (1 - np.arcsinh(np.tan(np.radians(xy[:, 1]))) / math.pi) / 2 * N
    shapes = shapely.set_coordinates(shapes, np.c_[u, v])
    out = {}
    for i, (x, y) in enumerate(np.floor(shapely.get_coordinates(shapely.centroid(shapes))).astype(int).tolist()):
        if X0 <= x <= X1 and Y0 <= y <= Y1:
            out.setdefault((x, y), []).append(i)
    return {t: ([shapely.to_wkb(shapely.transform(shapes[i], lambda p: (p - t) * SIZE)) for i in rows], [about[i] for i in rows], [ids[i] for i in rows]) for t, rows in out.items()}


def google(lines):
    rows = list(csv.reader(lines))
    return tiles(shapely.from_wkt(np.array([r[4] for r in rows])), [(float(r[2]), float(r[3])) for r in rows], [r[5] for r in rows])


def microsoft(job):
    name, lines = job
    keep = []
    for n, line in lines:
        i = line.find("[[[")
        lng, lat = (float(v) for v in line[i + 3 : line.find("]", i)].split(","))
        if WINDOW[0] < lng < WINDOW[2] and WINDOW[1] < lat < WINDOW[3]:
            keep.append((f"{name}-{n}", json.dumps(json.loads(line)["geometry"])))
    if not keep:
        return {}
    return tiles(shapely.from_geojson(np.array([g for _, g in keep])), [(0, 0)] * len(keep), [i for i, _ in keep])


def split(source, parts):
    out = {}
    for part in parts:
        for t, three in part.items():
            for held, more in zip(out.setdefault(t, ([], [], [])), three):
                held.extend(more)
    folder = HERE / source
    folder.mkdir(exist_ok=True)
    for (x, y), three in out.items():
        # Workers finish in any order. Sorting keeps every run the same.
        order = sorted(range(len(three[2])), key=lambda i: (three[2][i], three[0][i]))
        (folder / f"{x}-{y}").write_bytes(pickle.dumps(tuple([a[i] for i in order] for a in three)))
    print(source, sum(len(t[0]) for t in out.values()), "outlines in", len(out), "tiles", flush=True)


if __name__ == "__main__":
    download()
    batches = lambda f, n: iter(lambda: list(itertools.islice(f, n)), [])
    with multiprocessing.Pool(7) as pool:
        with gzip.open(HERE / "google-v3.csv.gz", "rt") as f:
            split("google", pool.imap_unordered(google, batches(f, 40000)))
        jobs = ((p.name[3:12], b) for p in sorted(HERE.glob("ms-1*.csv.gz")) for b in batches(enumerate(gzip.open(p, "rt")), 60000))
        split("microsoft", pool.imap_unordered(microsoft, jobs))
