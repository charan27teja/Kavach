"""Build the Musi exercise grid from the shipped z13 river outlines and terrain.

Run from the repository root using scripts/hyderabad/requirements.txt.
North is up. The relative surface is a planning illustration, not gauge data.
"""
import gzip
import heapq
from io import BytesIO
from pathlib import Path

import mapbox_vector_tile
import numpy as np
import shapely
from PIL import Image
from pmtiles.reader import MmapSource, Reader

ROOT = Path("public/geo")
X, Y = 5881, 3694


def tile(name, x):
    with (ROOT / (name + ".pmtiles")).open("rb") as f:
        return Reader(MmapSource(f)).get(13, x, Y)


def reach(x):
    rgb = np.asarray(Image.open(BytesIO(tile("relief", x))).convert("RGB"), dtype=float)
    height = rgb @ [256, 1, 1/256] - 32768
    features = mapbox_vector_tile.decode(gzip.decompress(tile("base", x)),
                                         default_options={"y_coord_down": True})["water"]["features"]
    river = shapely.union_all([shapely.geometry.shape(f["geometry"]) for f in features
                               if f["properties"].get("kind") == "river"
                               and "Polygon" in f["geometry"]["type"]])
    y, x = np.indices(height.shape)
    return height, shapely.intersects_xy(river, 16*x+8, 16*y+8)


def spill(cost, channel):
    # Priority flood from mapped channel cells. A low basin behind a ridge
    # only fills once the lowest pass connecting it to the river is reached.
    h, w = channel.shape
    minimum = np.full((h,w), 10000, dtype=int)
    minimum[channel] = 0
    queue = [(0,int(r),int(c)) for r,c in zip(*np.where(channel))]
    heapq.heapify(queue)
    while queue:
        at, r, c = heapq.heappop(queue)
        if at != minimum[r,c]:
            continue
        for i,j in ((r-1,c), (r+1,c), (r,c-1), (r,c+1)):
            if 0 <= i < h and 0 <= j < w:
                level = max(at, cost[i,j])
                if level < minimum[i,j]:
                    minimum[i,j] = level
                    heapq.heappush(queue, (level,i,j))
    return minimum


def build():
    terrain, channel = [np.hstack(pair) for pair in zip(reach(X), reach(X+1))]
    # The central Musi runs west to east. Smooth the local channel elevations
    # along it instead of filling the whole city up to one absolute plane.
    heights = np.array([np.percentile(col[mask], 25) if mask.any() else np.nan
                        for col, mask in zip(terrain.T,channel.T)])
    cols = np.arange(len(heights))
    known = np.isfinite(heights)
    heights = np.interp(cols, cols[known], heights[known])
    profile = np.convolve(np.pad(heights, 3, mode="edge"), [1,2,3,4,3,2,1], mode="valid") / 16
    relative = np.rint((terrain-profile)*100).astype(int)
    # Reserve zero for the mapped channel, including cells on its bank.
    rise = spill(np.maximum(10, relative), channel)
    grid = np.stack([np.rint((terrain-480)*100), relative, rise],axis=2).astype("<i2")
    with (ROOT/"musi.bin").open("wb") as f:
        f.write(np.array([X,Y,grid.shape[1],grid.shape[0]],dtype="<u2").tobytes())
        f.write(grid.tobytes())
    print("Cells by rise in metres", {i:int((rise<=i*100).sum()) for i in range(9)})


if __name__ == "__main__":
    build()
