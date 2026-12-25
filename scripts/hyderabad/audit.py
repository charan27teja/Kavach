"""Compare the source surfaces over the entire map and verify the tile pyramid offline."""
from build import grid, root, extent
import numpy as np
import gzip, math,io,os,sys
from PIL import Image
from pmtiles.reader import Reader,MmapSource
from mapbox_vector_tile.Mapbox.vector_tile_pb2 import tile
from collections import Counter
import rasterio

# Lower this when something else runs beside the audit. A worker holds about 250 MB.
WORKERS=int(os.environ.get("WORKERS",8))

def elevations():
    w,n,e,s=extent
    # Both input grids start at 18 degrees north, 78 east at one arc-second.
    region=np.s_[math.ceil((18-n)*3600):math.ceil((18-s)*3600),math.ceil((w-78)*3600):math.ceil((e-78)*3600)]
    with rasterio.open("tmp/dem.tif") as f:
        assert np.allclose(f.xy(0,0),(78,18),rtol=0,atol=1e-7)
        a=f.read(1)[region]
    with gzip.open("tmp/compare-hgt.gz") as fp:
        b=np.frombuffer(fp.read(),">i2").reshape(3601,3601)[region]
    valid=np.isfinite(a)&(a>0)&(b>0)
    d=a[valid]-b[valid]
    print("Samples",a.size,"valid",len(d),"surface range",a.min(),a.max(),"median signed difference",np.median(d),"absolute median/p90/p95",np.percentile(abs(d),[50,90,95]),"above 10m",np.sum(abs(d)>10))

ARCHIVES=[("hyderabad",14,14,["structures"]),("scenery",14,14,["shade","trees","spans","decks"]),("transportation",14,14,["segment"]),("surface",10,14,[]),("relief",9,13,[]),("base",13,13,["water"])]

def archive(job):
    """Decode every tile of one archive and count what it holds."""
    name,lo,hi,layers=job
    total=Counter()
    empty=Counter()
    largest=0
    with open(root/(name+".pmtiles"),"rb") as fp:
        r=Reader(MmapSource(fp))
        for z in range(lo,hi+1):
            for x,y in {(x>>(14-z),y>>(14-z)) for x,y in grid}:
                raw=r.get(z,x,y)
                assert raw,(name,z,x,y)
                total["tiles"]+=1
                largest=max(largest,len(raw))
                if layers:
                    decoded={l.name:len(l.features) for l in tile.FromString(gzip.decompress(raw)).layers}
                    for k in layers:
                        total[k]+=decoded.get(k,0)
                        if not decoded.get(k,0):empty[k]+=1
                else:
                    a=np.array(Image.open(io.BytesIO(raw)))
                    assert a.shape==(256,256,3)
                    if name=="relief" and z==13:
                        h=a[:,:,0].astype("float32")*256+a[:,:,1]+a[:,:,2]/256.-32768
                        assert h.min()>0 and h.max()<1000,(x,y,h.min(),h.max())
    return name,total,empty,largest

def archives():
    from concurrent.futures import ProcessPoolExecutor
    with ProcessPoolExecutor(min(WORKERS,len(ARCHIVES))) as pool:
        for name,total,empty,largest in pool.map(archive,ARCHIVES):
            print(name,dict(total),"empty layers",dict(empty),"largest tile",round(largest/1024),"kB",flush=True)

def conflicts(pair):
    """Buildings standing in a street or in one another, measured on the finished tiles."""
    import shapely
    from shapely import STRtree
    from reconcile import attributes, lines, metres, shape
    x,y=pair
    k=metres(y)
    layer=lambda name:tile.FromString(gzip.decompress(Reader(MmapSource(open(root/(name+".pmtiles"),"rb"))).get(14,x,y))).layers[0]
    solid=[g for f,a in attributes(layer("hyderabad")) if not a.get("lm") and not a.get("b") for g in [shape(f)] if g.area*k*k>=5]
    streets=[shapely.LineString(p).buffer(a["w"]/20/k,cap_style="flat") for f,a in attributes(layer("transportation")) if not a.get("bridge") for p in lines(f) if len(p)>1]
    count=Counter(buildings=len(solid),streets=len(streets))
    if not solid: return count
    solid=np.array(solid,object)
    tree=STRtree(solid)
    if streets:
        streets=np.array(streets,object)
        i,j=tree.query(streets,predicate="intersects")
        inside=np.zeros(len(solid))
        np.add.at(inside,j,shapely.area(shapely.intersection(streets[i],solid[j]))*k*k)
        count["buildings in a street"]=int((inside>.5).sum())
    i,j=tree.query(solid,predicate="intersects")
    i,j=i[i<j],j[i<j]
    count["overlapping pairs"]=int((shapely.area(shapely.intersection(solid[i],solid[j]))*k*k>1).sum())
    return count

def footprints():
    from concurrent.futures import ProcessPoolExecutor
    total=Counter()
    with ProcessPoolExecutor(WORKERS) as pool:
        for c in pool.map(conflicts,grid,chunksize=4): total.update(c)
    print("Conflicts",dict(total),flush=True)
    # Rounding can leave a corner over a line. Anything beyond one in ten thousand is a fault in the build.
    assert total["buildings in a street"]+total["overlapping pairs"]<total["buildings"]/10000

if __name__=="__main__":
    if "--conflicts-only" in sys.argv:
        footprints()
        sys.exit()
    elevations()
    if "--elevation-only" not in sys.argv:
        archives()
        footprints()
