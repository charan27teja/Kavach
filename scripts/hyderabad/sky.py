"""The satellite ground of the Monitoring page, tinted in the sea green of Pehara.

  pip install rasterio pillow numpy pmtiles
  python scripts/hyderabad/sky.py [wide] [around] [city] [state]

wide   public/geo/sky/india.webp and deccan.webp from NASA Blue Marble (public domain, NASA Earth Observatory via GIBS)
around public/geo/satellite-around.pmtiles, 180 km around the city, from the same pass of Sentinel-2
city   public/geo/satellite.pmtiles from one Sentinel-2 scene without clouds (contains modified Copernicus Sentinel data 2026)
state  public/geo/sky/telangana.json, the outline of the state (OpenStreetMap contributors, ODbL)
"""
import concurrent.futures as cf, io, json, math, pathlib, sys, time, urllib.request
import numpy as np
from PIL import Image, ImageFilter

GEO = pathlib.Path(__file__).resolve().parents[2] / "public" / "geo"
RADIUS = 6378137
# The same two extents are used by public/scenery.js and src/sky.ts.
INDIA, DECCAN = (50, -8, 110, 42), (72, 11.5, 86, 23)
CITY, AROUND = (78.21, 17.20, 78.74, 17.61), (77.87, 16.35, 79.55, 18.45)
SCENE = "44QKE"
SEA = [(10, "#0c5966"), (48, "#1a7a7f"), (112, "#66b6ab")]


def colour(h): return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], float)
def light(a): return a @ np.array([.299, .587, .114])
def across(lng): return math.radians(lng) * RADIUS
def up(lat): return math.log(math.tan(math.pi / 4 + math.radians(lat) / 2)) * RADIUS


def fetch(url, tries=3):
    for k in range(tries):
        try: return urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "map-builder"}), timeout=40).read()
        except Exception as error: last = error; time.sleep(1 + k)
    raise last


def mosaic(url, z, box):
    west, south, east, north = box
    n = 2 ** z
    x0, x1 = (west + 180) / 360 * n, (east + 180) / 360 * n
    y0, y1 = ((1 - math.asinh(math.tan(math.radians(v))) / math.pi) / 2 * n for v in (north, south))
    left, top = int(x0), int(y0)
    im = Image.new("RGB", ((int(x1) - left + 1) * 256, (int(y1) - top + 1) * 256))
    with cf.ThreadPoolExecutor(8) as pool:
        jobs = {(x, y): pool.submit(fetch, url.format(z=z, x=x, y=y)) for x in range(left, int(x1) + 1) for y in range(top, int(y1) + 1)}
        for (x, y), job in jobs.items(): im.paste(Image.open(io.BytesIO(job.result())).convert("RGB"), ((x - left) * 256, (y - top) * 256))
    return im.crop(tuple(round(v * 256) for v in (x0 - left, y0 - top, x1 - left, y1 - top)))


def land(a, gamma, lift=.2, saturation=.7, tint="#cde8d2", mix=.38):
    """Lighter, calmer and a little greener than the raw picture, so that names and warnings stand out on it."""
    grey = light(a)[..., None] / 255
    c = np.clip(grey + (a / 255 - grey) * saturation, 0, 1) ** gamma * (1 - lift) + lift
    return (c * (1 - mix) + colour(tint) / 255 * mix * (.42 + .78 * np.clip(grey, 0, 1) ** gamma)) * 255


def sea(a):
    steps = [s[0] for s in SEA]
    return np.stack([np.interp(light(a), steps, [colour(s[1])[i] for s in SEA]) for i in range(3)], -1)


def ground(im):
    a = np.asarray(im, float)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    wet = Image.fromarray((((b > r * 1.45 + 6) & (b > g * 1.12)) * 255).astype(np.uint8)).filter(ImageFilter.MedianFilter(5)).filter(ImageFilter.GaussianBlur(.8))
    m = np.asarray(wet, float)[..., None] / 255
    return Image.fromarray(np.clip(sea(a) * m + land(a, .64) * (1 - m), 0, 255).astype(np.uint8))


def wide():
    marble = "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_ShadedRelief_Bathymetry/default/GoogleMapsCompatible_Level8/{z}/{y}/{x}.jpeg"
    for name, z, box, size in (("india", 6, INDIA, 2400), ("deccan", 8, DECCAN, 2400)):
        im = ground(mosaic(marble, z, box))
        im = im.resize((size, round(im.height * size / im.width)), Image.LANCZOS)
        im.save(GEO / "sky" / (name + ".webp"), quality=78, method=6)
        print(name, im.size, (GEO / "sky" / (name + ".webp")).stat().st_size)


def scene(square, box, sharp):
    """One square of the Sentinel-2 pass of 13 December 2026 in true colour, turned to web mercator. Black where it saw nothing."""
    import rasterio
    from rasterio.enums import Resampling
    from rasterio.vrt import WarpedVRT
    west, south, east, north = box
    x0, y0, x1, y1 = across(west), up(south), across(east), up(north)
    width, height = round((x1 - x0) * sharp), round((y1 - y0) * sharp)
    path = f"{square[:2]}/{square[2]}/{square[3:]}/2026/12/S2C_{square}_20261213_0_L2A"
    with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", GDAL_HTTP_MULTIPLEX="YES", VSI_CACHE=True, GDAL_NUM_THREADS="2"), \
            rasterio.open(f"/vsicurl/https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/{path}/TCI.tif", **({"overview_level": 1} if sharp < .05 else {})) as source, \
            WarpedVRT(source, crs="EPSG:3857", resampling=Resampling.cubic, width=width, height=height, src_nodata=0, nodata=0,
                      transform=rasterio.transform.from_bounds(x0, y0, x1, y1, width, height)) as view:
        return np.moveaxis(view.read(), 0, -1).astype(np.float32)


def tileset(a, box, low, top, name, soft):
    """Tints a picture, lets its edge fade over `soft` pixels, so that it lies softly in the one below, and cuts it into tiles."""
    from pmtiles.tile import Compression, TileType, zxy_to_tileid
    from pmtiles.writer import Writer
    west, south, east, north = box
    height, width = a.shape[:2]
    im = Image.fromarray(np.clip(land(a, .84, lift=.12, saturation=.72, tint="#bfd6c4", mix=.3), 0, 255).astype(np.uint8))
    fade = np.minimum(np.minimum(np.arange(height), np.arange(height)[::-1])[:, None], np.minimum(np.arange(width), np.arange(width)[::-1])[None, :]) / soft
    seen = np.asarray(Image.fromarray(((a.sum(-1) > 0) * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(5)).filter(ImageFilter.GaussianBlur(3)), float) / 255
    im.putalpha(Image.fromarray((np.clip(fade, 0, 1) ** 1.4 * seen * 255).astype(np.uint8)))
    world = 512 * 2 ** top
    left, over = (west + 180) / 360 * world, (1 - math.asinh(math.tan(math.radians(north))) / math.pi) / 2 * world
    tiles = {}
    for z in range(low, top + 1):
        k = 2 ** (top - z)
        level = im if k == 1 else im.resize((max(1, round(width / k)), max(1, round(height / k))), Image.LANCZOS)
        ox, oy = round(left / k), round(over / k)
        for x in range(ox // 512, (ox + level.width) // 512 + 1):
            for y in range(oy // 512, (oy + level.height) // 512 + 1):
                tile = Image.new("RGBA", (512, 512))
                tile.paste(level, (ox - x * 512, oy - y * 512))
                if tile.getextrema()[3][1] == 0: continue
                data = io.BytesIO()
                tile.save(data, "WEBP", quality=66, method=5, alpha_quality=60)
                tiles[zxy_to_tileid(z, x, y)] = data.getvalue()
    target = GEO / name
    with open(target, "wb") as f:
        writer = Writer(f)
        for key in sorted(tiles): writer.write_tile(key, tiles[key])
        writer.finalize({"tile_type": TileType.WEBP, "tile_compression": Compression.NONE, "min_zoom": low, "max_zoom": top,
                         "min_lon_e7": int(west * 1e7), "min_lat_e7": int(south * 1e7), "max_lon_e7": int(east * 1e7), "max_lat_e7": int(north * 1e7),
                         "center_zoom": low, "center_lon_e7": 784867000, "center_lat_e7": 173850000},
                        {"attribution": "Contains modified Copernicus Sentinel data 2026", "taken": "2026-12-13"})
    print(name, (width, height), len(tiles), "tiles", target.stat().st_size)


def pixels(zoom): return 512 * 2 ** zoom / (2 * math.pi * RADIUS)  # of 512-pixel tiles, for each metre


def city(): tileset(scene(SCENE, CITY, pixels(13)), CITY, 10, 13, "satellite.pmtiles", 420)


def around():
    found = json.loads(urllib.request.urlopen(urllib.request.Request("https://earth-search.aws.element84.com/v1/search", headers={"Content-Type": "application/json"},
        data=json.dumps({"collections": ["sentinel-2-l2a"], "bbox": AROUND, "datetime": "2026-12-13T00:00:00Z/2026-12-13T23:59:59Z", "limit": 60}).encode()), timeout=40).read())
    squares = sorted({f["id"].split("_")[1] for f in found["features"] if f["id"].startswith("S2C") and f["id"].endswith("_0_L2A")})
    with cf.ThreadPoolExecutor(6) as pool: parts = list(pool.map(lambda square: scene(square, AROUND, pixels(10)), squares))
    # Neighbouring squares overlap. The first one that saw a place is used.
    a = np.zeros_like(parts[0])
    for part in parts: a = np.where(a.sum(-1, keepdims=True) > 0, a, part)
    tileset(a, AROUND, 6, 10, "satellite-around.pmtiles", 340)


def state():
    found = json.loads(fetch("https://nominatim.openstreetmap.org/search?state=Telangana&country=India&format=json&polygon_geojson=1&polygon_threshold=0.012&limit=1"))
    line = [[round(x, 3), round(y, 3)] for x, y in found[0]["geojson"]["coordinates"][0]]
    (GEO / "sky" / "telangana.json").write_text(json.dumps(line, separators=(",", ":")))
    print("state", len(line), "corners")


if __name__ == "__main__":
    (GEO / "sky").mkdir(exist_ok=True)
    for name in sys.argv[1:] or ["wide", "around", "city", "state"]: {"wide": wide, "around": around, "city": city, "state": state}[name]()
