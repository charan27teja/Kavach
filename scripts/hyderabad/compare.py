"""Compare same-zoom tile feature counts, not unique buildings."""

import gzip
from pathlib import Path
import requests
from mapbox_vector_tile.Mapbox.vector_tile_pb2 import tile


def buildings(b):
    if b[:2] == b"\x1f\x8b":
        b = gzip.decompress(b)
    return next(
        layer for layer in tile.FromString(b).layers if layer.name == "building"
    )


pairs = [
    (11763, 7389),
    (11758, 7385),
    (11757, 7385),
    (11763, 7386),
    (11759, 7386),
    (11762, 7385),
    (11760, 7383),
    (11761, 7387),
    (11767, 7387),
    (11759, 7394),
]
for x, y in pairs:
    path = Path(f"tmp/of-{x}-{y}")
    if not path.exists():
        res = requests.get(
            f"https://tiles.openfreemap.org/planet/20261214_190122_pt/14/{x}/{y}.pbf",
            timeout=30,
        )
        res.raise_for_status()
        path.write_bytes(res.content)
    of = buildings(path.read_bytes())
    ov = buildings(Path(f"tmp/b-{x}-{y}").read_bytes())
    names = ov.keys[:]

    def count(key):
        return sum(
            key in [names[i] for i in feature.tags[::2]] for feature in ov.features
        )

    print(
        x, y, len(of.features), len(ov.features), count("height"), count("num_floors")
    )
