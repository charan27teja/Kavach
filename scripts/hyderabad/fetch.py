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
        "ground",
        "cover",
        "sentinel",
    ]:
        if kind in ("cover","sentinel"):
            url = "https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_N15E078_Map.tif"
            if kind == "sentinel":
                url = "https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/44/Q/KE/2026/12/S2C_44QKE_20261213_0_L2A/TCI.tif"
            with requests.get(url, stream=True, timeout=120) as response:
                response.raise_for_status()
                with Path(f"tmp/{kind}.tif").open("wb") as fp:
                    for chunk in response.iter_content(1 << 20):
                        fp.write(chunk)
        elif kind == "ground":
            # One window of the global bare-ground model. Values stay as published, in metres. The file also
            # carries a stale scale tag of 0.1, so never apply it.
            import rasterio
            from rasterio.windows import from_bounds

            source = "/vsicurl/https://s3.opengeohub.org/global/dtm/v1.2/gedtm_rf_m_30m_s_20060101_20151231_go_epsg.4326.3855_v1.2.tif"
            with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR"), rasterio.open(source) as src:
                window = from_bounds(78.18, 17.12, 78.75, 17.69, src.transform).round_offsets().round_lengths()
                a = src.read(1, window=window)
                with rasterio.open("tmp/ground.tif", "w", driver="GTiff", width=a.shape[1], height=a.shape[0], count=1, dtype="float32", crs=src.crs, transform=src.window_transform(window), compress="deflate") as out:
                    out.write(a.astype("float32"), 1)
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
