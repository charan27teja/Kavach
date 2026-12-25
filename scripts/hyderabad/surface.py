"""Satellite rasters for the extent of the vector archives: the true-colour ground, the plant bands and tree height."""
import io, math, time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from PIL import Image
from pmtiles.tile import TileType,zxy_to_tileid
import rasterio
from rasterio.vrt import WarpedVRT
from rasterio.transform import from_origin
from rasterio.windows import Window, from_bounds
from rasterio.warp import Resampling, transform_bounds
from build import root,grid,extent,finish,publish

SCENE = "https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/44/Q/KE/2026/12/S2C_44QKE_20261213_0_L2A/"
CANOPY = "https://dataforgood-fb-data.s3.amazonaws.com/forests/v2/global/dinov3_global_chm_v2_ml3/chm/"
REMOTE = dict(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", GDAL_HTTP_MERGE_CONSECUTIVE_RANGES="YES", GDAL_HTTP_MAX_RETRY="4", GDAL_HTTP_RETRY_DELAY="3")


def bands():
    """Green, red and near infrared of the same scene as the ground picture. Shows which plants and lakes exist today."""
    path = Path("tmp/bands.tif")
    if path.exists():
        return path

    def read(name):
        with rasterio.Env(**REMOTE), rasterio.open("/vsicurl/" + SCENE + name + ".tif") as src:
            w, s, e, n = transform_bounds(4326, src.crs, extent[0], extent[3], extent[2], extent[1])
            window = from_bounds(w - 100, s - 100, e + 100, n + 100, src.transform).round_offsets().round_lengths()
            return src.read(1, window=window), src.window_transform(window), src.crs

    with ThreadPoolExecutor(3) as pool:
        layers = list(pool.map(read, ["B03", "B04", "B08"]))
    part = Path("tmp/bands.part.tif")
    with rasterio.open(part, "w", driver="GTiff", height=layers[0][0].shape[0], width=layers[0][0].shape[1], count=3, dtype="uint16", crs=layers[0][2], transform=layers[0][1], compress="deflate", tiled=True) as out:
        for i, (a, *_) in enumerate(layers, 1):
            out.write(a, i)
    part.replace(path)
    return path


def canopy():
    """Tree height in metres at 1.2 m, cut from the Meta and WRI canopy map, version 2. 2048 pixels cover one z14 tile."""
    path = Path("tmp/canopy.tif")
    if path.exists():
        return path
    size, sheet = 2048, 32768  # the source is cut into z10 tiles
    x0, x1 = min(x for x, y in grid), max(x for x, y in grid) + 1
    y0, y1 = min(y for x, y in grid), max(y for x, y in grid) + 1
    quad = lambda x, y: "".join(str((x >> i & 1) + 2 * (y >> i & 1)) for i in range(9, -1, -1))
    jobs = [(x, y) for y in range(y0 * size // 4096 * 4096, y1 * size, 4096) for x in range(x0 * size // 4096 * 4096, x1 * size, 4096)]

    def read(job):
        x, y = job
        for turn in range(5):
            try:
                with rasterio.Env(**REMOTE), rasterio.open("/vsicurl/" + CANOPY + quad(x // sheet, y // sheet) + ".tif") as src:
                    return x, y, src.read(1, window=Window(x % sheet, y % sheet, 4096, 4096))
            except rasterio.errors.RasterioIOError:
                if turn == 4:
                    raise
                time.sleep(3 + 5 * turn)

    pixel = 40075016.68557849 / 2**14 / size
    part = Path("tmp/canopy.part.tif")
    with rasterio.open(part, "w", driver="GTiff", width=(x1 - x0) * size, height=(y1 - y0) * size, count=1, dtype="uint8", crs="EPSG:3857", transform=from_origin((x0 - 8192) * size * pixel, (8192 - y0) * size * pixel, pixel, pixel), compress="deflate", tiled=True, blockxsize=512, blockysize=512) as out, ThreadPoolExecutor(4) as pool:
        for i, (x, y, a) in enumerate(pool.map(read, jobs)):
            u, v = x - x0 * size, y - y0 * size
            a = a[max(0, -v) : out.height - v, max(0, -u) : out.width - u]
            out.write(a, 1, window=Window(max(0, u), max(0, v), a.shape[1], a.shape[0]))
            if i % 30 == 0:
                print("canopy", i, "of", len(jobs), flush=True)
    part.replace(path)
    return path


def satellite():
    with rasterio.open(Path("tmp/sentinel.tif")) as src, publish(root/"surface.pmtiles") as w:
        assert src.crs.to_epsg()==32644 and src.count==3
        for z in range(10,15):
            shift=14-z
            cells={(x>>shift,y>>shift) for x,y in grid}
            x0,y0=min(cells)
            x1,y1=max(cells)
            span=40075016.68557849/2**z
            projection=from_origin((x0-2**(z-1))*span,(2**(z-1)-y0)*span,span/256,span/256)
            with WarpedVRT(src,crs='EPSG:3857',transform=projection,width=(x1+1-x0)*256,height=(y1+1-y0)*256,resampling=Resampling.bilinear) as vrt:
                for x,y in sorted(cells,key=lambda p:zxy_to_tileid(z,*p)):
                    rgb=vrt.read(window=Window((x-x0)*256,(y-y0)*256,256,256))
                    # Isolated dark pixels also encode as black in the true-colour product.
                    if z==14 and (rgb==0).all(axis=0).mean()>.001:
                        raise ValueError(f"Missing Sentinel pixels in {x}/{y}")
                    b=io.BytesIO()
                    Image.fromarray(rgb.transpose(1,2,0)).save(b,format="JPEG",quality=88,subsampling=0)
                    w.write_tile(zxy_to_tileid(z,x,y),b.getvalue())
            print(z,len(cells),flush=True)
        finish(w,TileType.JPEG,"Hyderabad · Sentinel-2 · 2026-12-13")

if __name__=="__main__":
    satellite()
