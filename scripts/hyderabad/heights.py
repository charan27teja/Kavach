import tifffile, io, requests, json, pathlib, time
import numpy as np
from concurrent.futures import ThreadPoolExecutor

m = json.load(open("tmp/m.json"))


def pull(src):
    tr = src["affineTransform"]
    x, y = int(tr["translateX"]), int(tr["translateY"])
    if not 174000 < x < 260000 or not 1890000 < y < 1965000:
        return
    p = pathlib.Path(f"tmp/height-{x}-{y}.npy")
    if p.exists():
        return
    url = (
        m["uriPrefix"].replace("gs://", "https://storage.googleapis.com/")
        + src["uris"][0]
    )

    def part(a, b):
        r = requests.get(url, headers={"Range": f"bytes={a}-{b - 1}"}, timeout=100)
        r.raise_for_status()
        assert len(r.content) == b - a
        return r.content

    for i in range(3):
        try:
            with tifffile.TiffFile(io.BytesIO(part(0, 140000))) as t:
                page = next(a for a in t.pages if a.shape[-1] == 3125)
                assert (
                    'sample="1" role="description">building_height'
                    in t.pages[0].tags["GDAL_METADATA"].value
                )
                offs = page.dataoffsets
                counts = page.databytecounts
                assert len(offs) == 147
                start = offs[49]
                end = offs[97] + counts[97]
                assert 0 < end - start < 35000000
                data = part(start, end)
                out = np.zeros((3584, 3584), dtype="float32")
                for j in range(49, 98):
                    a = offs[j] - start
                    b = page.decode(data[a : a + counts[j]], j)[0].squeeze()
                    r, c = divmod(j - 49, 7)
                    out[r * 512 : r * 512 + 512, c * 512 : c * 512 + 512] = b
                z = out[:3125, :3125]
                print(x, y, np.percentile(z, [0, 50, 90, 98, 100]), flush=True)
                np.save(p, np.clip(np.nan_to_num(z), 0, 250).round().astype("uint8"))
                return
        except Exception as e:
            print(str(e)[:130], url, flush=True)
            time.sleep(1)
    raise RuntimeError(p)


if __name__ == "__main__":
    with ThreadPoolExecutor(5) as pool:
        list(pool.map(pull, m["tilesets"][0]["sources"]))
