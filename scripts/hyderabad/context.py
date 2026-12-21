"""Create small road, hydrography and land use layers without a network dependency at runtime."""

import collections, gzip, json, pathlib
import numpy as np
from build import grid, root, location
from mapbox_vector_tile.Mapbox.vector_tile_pb2 import tile
from pmtiles.tile import TileType, Compression, zxy_to_tileid
from pmtiles.writer import write
from mapbox_vector_tile import decode

schools = [
    (n, x, y)
    for n, y, x, k, *_ in json.load(
        open("data/landmarks-hyderabad.json", encoding="utf8")
    )
    if k == "study" and "school" in n.lower()
]


def make(kind, z):
    shift = 14 - z
    tiles = {(x >> shift, y >> shift) for x, y in grid}
    counts = collections.Counter()
    seen = set()
    with write(root / (kind + ".pmtiles")) as w:
        for x, y in sorted(tiles, key=lambda a: zxy_to_tileid(z, *a)):
            msg = gzip.decompress(pathlib.Path(f"tmp/{kind}/{x}-{y}").read_bytes())
            out = tile()
            for layer in tile.FromString(msg).layers:
                if layer.name not in ["water", "land_use", "segment"]:
                    continue
                keys = layer.keys[:]
                vs = [v.ListFields()[0][1] for v in layer.values]
                dst = out.layers.add(name=layer.name, version=2, extent=layer.extent)
                dst.keys.extend(["kind", "name", "bridge"])
                lut = {}

                def value(s):
                    if s not in lut:
                        lut[s] = len(lut)
                        dst.values.add(string_value=s)
                    return lut[s]

                for f in layer.features:
                    attrs = {keys[k]: vs[v] for k, v in zip(f.tags[::2], f.tags[1::2])}
                    cls = attrs.get("class") or attrs.get("subtype", "other")
                    if layer.name == "land_use" and cls not in [
                        "school",
                        "college",
                        "university",
                        "park",
                        "green",
                        "grass",
                        "garden",
                        "forest",
                        "pitch",
                        "wood",
                        "playground",
                    ]:
                        continue
                    if attrs.get("subtype") == "rail":
                        cls = "rail"
                    if "is_tunnel" in attrs.get("road_flags", ""):
                        continue
                    a = dst.features.add(type=f.type)
                    a.geometry.extend(f.geometry)
                    a.tags.extend([0, value(cls)])
                    counts[layer.name] += 1
                    if attrs.get("@name"):
                        a.tags.extend([1, value(attrs["@name"])])
                    if "is_bridge" in attrs.get("road_flags", ""):
                        a.tags.extend([2, value("part")])
                        counts["bridge"] += 1
                    if cls in ["drain", "canal", "school"]:
                        counts[cls] += 1
                    if (
                        cls == "school"
                        and attrs.get("@name")
                        and attrs["id"] not in seen
                    ):
                        seen.add(attrs["id"])
                        t = tile()
                        t.layers.add().CopyFrom(dst)
                        del t.layers[0].features[:-1]
                        feature = decode(
                            t.SerializeToString(),
                            default_options={"y_coord_down": True},
                        )["land_use"]["features"][0]
                        pts = feature["geometry"]["coordinates"]
                        while isinstance(pts[0][0], list):
                            pts = pts[0]
                        px, py = np.mean(pts, axis=0) / dst.extent
                        lon, lat = location(x + px, y + py, z)
                        if not any(
                            abs(lon - a) < 0.0015 and abs(lat - b) < 0.0015
                            for _, a, b in schools
                        ):
                            schools.append(
                                (attrs["@name"], round(lon, 6), round(lat, 6))
                            )
            w.write_tile(
                zxy_to_tileid(z, x, y),
                gzip.compress(out.SerializeToString(), 6, mtime=0),
            )
        w.finalize(
            dict(
                tile_type=TileType.MVT,
                tile_compression=Compression.GZIP,
                min_lon_e7=782446290,
                min_lat_e7=172037700,
                max_lon_e7=787060540,
                max_lat_e7=176021390,
            ),
            dict(
                name=kind,
                vector_layers=[
                    dict(
                        id=k, fields=dict(kind="String", name="String", bridge="String")
                    )
                    for k in (["segment"] if shift == 0 else ["water", "land_use"])
                ],
            ),
        )
    print(counts)


if __name__ == "__main__":
    make("base", 13)
    print(len(schools), "school points")
    with open(root / "schools.json", "w", encoding="utf8") as f:
        json.dump(
            dict(
                type="FeatureCollection",
                features=[
                    dict(
                        type="Feature",
                        properties=dict(name=n),
                        geometry=dict(type="Point", coordinates=[x, y]),
                    )
                    for n, x, y in schools
                ],
            ),
            f,
            ensure_ascii=False,
            separators=(",", ":"),
        )
    make("transportation", 14)
