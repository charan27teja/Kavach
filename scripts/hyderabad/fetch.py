"""Cache Overture tiles, Copernicus and Google 2023 height overviews for the Hyderabad extract."""

import functools, time, requests, sys
from concurrent.futures import ThreadPoolExecutor
from pmtiles.reader import Reader
from build import grid
from pathlib import Path


def download(kind):
    z = 13 if kind == "base" else 14
    url = f"https://overturemaps-extras-us-west-2.s3.amazonaws.com/tiles/2026-12-16.0/{kind}.pmtiles"
    cache = Path("tmp") / kind
    cache.mkdir(exist_ok=True, parents=True)

    @functools.lru_cache(maxsize=512)
    def read(x, n):
        r = requests.get(url, headers={"Range": f"bytes={x}-{x + n - 1}"}, timeout=60)
        r.raise_for_status()
        if len(r.content) != n:
            raise ValueError("Expected byte range")
        return r.content

    reader = Reader(read)

    def get(t):
        x, y = t
        p = Path(f"tmp/b-{x}-{y}") if kind == "buildings" else cache / f"{x}-{y}"
        if p.exists():
            return
        for i in range(4):
            try:
                p.write_bytes(reader.get(z, x, y) or b"")
                return
            except requests.RequestException:
                if i == 3:
                    raise
                time.sleep(i + 1)

    reader.header()
    with ThreadPoolExecutor(8) as pool:
        list(pool.map(get, sorted({(x >> (14 - z), y >> (14 - z)) for x, y in grid})))
    print(kind, "complete", flush=True)


if __name__ == "__main__":
    Path("tmp").mkdir(exist_ok=True)
    for kind in sys.argv[1:] or [
        "base",
        "transportation",
        "buildings",
        "elevation",
        "cover",
    ]:
        if kind == "cover":
            url = "https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_N15E078_Map.tif"
            with requests.get(url, stream=True, timeout=120) as response:
                response.raise_for_status()
                with Path("tmp/cover.tif").open("wb") as fp:
                    for chunk in response.iter_content(1 << 20):
                        fp.write(chunk)
        elif kind == "elevation":
            for dest, url in [
                (
                    "tmp/dem.tif",
                    "https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N17_00_E078_00_DEM/Copernicus_DSM_COG_10_N17_00_E078_00_DEM.tif",
                ),
                (
                    "tmp/m.json",
                    "https://storage.googleapis.com/open-buildings-temporal-data/v1/manifests/3b_EPSG_32644_2023_06_30.json",
                ),
            ]:
                r = requests.get(url, timeout=120)
                r.raise_for_status()
                Path(dest).write_bytes(r.content)
            from heights import pull, m

            with ThreadPoolExecutor(5) as pool:
                list(pool.map(pull, m["tilesets"][0]["sources"]))
        else:
            download(kind)
