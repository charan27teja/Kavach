"""Create hydrography, land use and the school list. build.py writes the streets with the footprints.

base.pmtiles holds three layers. `water` and `land_use` follow the mapped source. `ground` holds surfaces
that are neither: runways, rail yards, rock, graves, earth pitches and tanks that stood dry in the
satellite scene of December 2026.
"""

import collections, gzip, json, math, pathlib
import numpy as np
import shapely
from build import grid, root, location, bounds, publish
from mapbox_vector_tile.Mapbox.vector_tile_pb2 import tile
from pmtiles.tile import TileType, Compression, zxy_to_tileid
from reconcile import WIDER, WIDTH, attributes, encode, lines, shape

schools = [
    (n, x, y)
    for n, y, x, k, *_ in json.load(
        open("data/landmarks-hyderabad.json", encoding="utf8")
    )
    if k == "study" and "school" in n.lower()
]
cells = sorted({(x // 2, y // 2) for x, y in grid})  # z13
PLANTED = ["school", "college", "university", "park", "green", "grass", "garden", "forest", "pitch", "wood", "playground", "recreation_ground", "village_green", "fairway", "rough", "driving_range"]
# Sports grounds here are more often bare earth than turf. The satellite decides which.
PLAY = ["pitch", "playground", "recreation_ground"]
# Class in the mapped source to kind in the `ground` layer.
SURFACES = {
    "runway": "runway", "taxiway": "taxiway", "apron": "apron", "helipad": "apron",
    "railway": "rail_yard", "cemetery": "cemetery", "grave_yard": "cemetery", "track": "track", "quarry": "quarry",
    "bare_rock": "rock", "rock": "rock", "scree": "rock", "beach": "sand", "bunker": "sand",
}
SHADOWS = [(5878.107, 3693.836)]  # towers at Kokapet, dark enough to pass for water


def metres(y):
    """Ground metres in one z13 tile pixel."""
    return 40075016.68557849 * math.cos(math.atan(math.sinh(math.pi * (1 - 2 * (y + 0.5) / 8192)))) / 8192 / 4096


def source(kind="base"):
    for x, y in cells:
        for layer in tile.FromString(gzip.decompress(pathlib.Path(f"tmp/{kind}/{x}-{y}").read_bytes())).layers:
            yield x, y, layer


class Scene:
    """Reflectance on 13 December 2026. Shapes are given in z13 tile units."""

    def __init__(self):
        import rasterio
        from pyproj import Transformer
        from surface import bands

        with rasterio.open(bands()) as src:
            self.green, self.red, self.infra = src.read().astype("float32")
            self.at = src.transform
        self.to = Transformer.from_crs(3857, 32644, always_xy=True)
        self.back = Transformer.from_crs(32644, 3857, always_xy=True)
        self.step = 40075016.68557849 / 8192

    def metric(self, g):
        return shapely.transform(g, lambda p: np.stack(self.to.transform((p[:, 0] - 4096) * self.step, (4096 - p[:, 1]) * self.step), 1))

    def tiled(self, g):
        def move(p):
            x, y = self.back.transform(p[:, 0], p[:, 1])
            return np.stack([x / self.step + 4096, 4096 - y / self.step], 1)

        return shapely.transform(g, move)

    def inside(self, g):
        """The part of the grid around a shape given in metres, and a mask of the pixels inside it."""
        import rasterio.features

        h, w = self.red.shape
        i0, j0 = (int(v) for v in ~self.at * (g.bounds[0], g.bounds[3]))
        i1, j1 = (int(v) + 1 for v in ~self.at * (g.bounds[2], g.bounds[1]))
        i0, j0, i1, j1 = max(0, i0), max(0, j0), min(w, i1), min(h, j1)
        if i1 <= i0 or j1 <= j0:
            return np.s_[:0, :0], np.zeros((0, 0), bool)
        return np.s_[j0:j1, i0:i1], rasterio.features.rasterize([(g, 1)], (j1 - j0, i1 - i0), transform=self.at * self.at.translation(i0, j0), dtype="uint8").astype(bool)

    def under(self, g):
        """Green, red and infrared of the pixels inside a shape."""
        box, inside = self.inside(self.metric(g))
        return np.stack([b[box][inside] for b in (self.green, self.red, self.infra)])


def still_water(scene):
    """Every lake as (shape in z13 tile units, names, state, traced). State is "wet", "dry" or "channel".

    Traced water is missing from the mapped source. Its outline is the open water in the scene.
    A channel is a long drain or river reach without a single level.
    """
    import rasterio
    import rasterio.features
    from rasterio.vrt import WarpedVRT

    still, flowing, names = [], [], []
    core = shapely.box(-2, -2, 4098, 4098)
    for x, y, layer in source():
        if layer.name != "water":
            continue
        for f, attrs in attributes(layer):
            river = attrs.get("subtype") in ("river", "stream", "canal")
            if f.type == 2:
                flowing += [shapely.LineString(np.array(p) / 4096 + [x, y]).buffer(0.008) for p in lines(f) if len(p) > 1]
            if f.type != 3 or attrs.get("class") == "swimming_pool":
                continue
            g = shapely.transform(shape(f).intersection(core), lambda p: p / 4096 + [x, y])
            (flowing if river else still).append(g)
            if attrs.get("@name") and not river:
                names.append((g, attrs["@name"], str(attrs.get("names", ""))))
    out = []
    unit = 4096 * metres(cells[0][1])

    def channel(g):
        long = g.length / 2
        return long * unit > 500 and long > 10 * g.area / long and g.buffer(-25 / unit).buffer(25 / unit).area < 0.25 * g.area

    for g in getattr(shapely.union_all(still), "geoms", []):
        if g.geom_type != "Polygon":
            continue
        name = max((n for n in names if n[0].intersects(g)), key=lambda n: n[0].intersection(g).area, default=(0, "", ""))[1:]
        state = "channel" if channel(g) else "wet"
        if state == "wet" and g.area * unit**2 > 5000:
            green, red, infra = scene.under(g)
            # Dry beds are bright soil. Water stays dark even when algae turn it green.
            if red.size and np.mean((red > 950) & (green < infra)) > 0.6 and np.mean(green > infra) < 0.25:
                state = "dry"
        out.append((g, name, state, False))
    index = (scene.green - scene.infra) / (scene.green + scene.infra + 1)
    with rasterio.open("tmp/cover.tif") as src, WarpedVRT(src, crs="EPSG:32644", transform=scene.at, width=index.shape[1], height=index.shape[0]) as cover:
        known = cover.read(1) == 80
    wet = rasterio.features.sieve((index > 0.05).astype("uint8"), 100)
    # A pool left in the bed of a dry tank is traced as well.
    mapped = shapely.STRtree([g for g, _, state, _ in out if state != "dry"] + flowing)
    for ring, _ in rasterio.features.shapes(wet, mask=wet == 1, transform=scene.at):
        g = shapely.geometry.shape(ring)
        w, inside = scene.inside(g)
        # Deep, dark water today, or shallow water that the 2021 land cover map also shows.
        if not (np.mean(index[w][inside]) > 0.2 and np.mean(scene.infra[w][inside]) < 650 or np.mean(known[w][inside]) > 0.6 and np.mean(scene.infra[w][inside]) < 900):
            continue
        z = scene.tiled(g.buffer(12).buffer(-12).simplify(6))
        if any(z.distance(shapely.Point(p)) < 0.05 for p in SHADOWS):
            continue
        near = mapped.query(z.buffer(0.01))
        if len(near) and z.intersection(shapely.union_all(mapped.geometries[near].tolist())).area > 0.1 * z.area:
            continue
        out.append((z, ("", ""), "channel" if channel(z) else "wet", True))
    return out


def make(kind, z):
    counts = collections.Counter()
    seen = set()
    scene = Scene()
    lakes = still_water(scene)
    counts.update(("traced " if added else "mapped ") + state for *_, state, added in lakes)
    dry, channels = (shapely.union_all([g for g, _, state, _ in lakes if state == s]) for s in ("dry", "channel"))
    # A feature cut by a tile edge must look the same on both sides, so judge all its pieces together.
    turf = collections.defaultdict(lambda: np.zeros(2))
    for x, y, layer in source(kind):
        if layer.name == "land_use":
            for f, attrs in attributes(layer):
                if f.type == 3 and attrs.get("class") in PLAY:
                    _, red, infra = scene.under(shapely.transform(shape(f), lambda p: p / 4096 + [x, y]))
                    turf[attrs["id"]] += [np.sum((infra - red) / (infra + red + 1) > 0.32), red.size]
    with publish(root / (kind + ".pmtiles")) as w:
        by_tile = collections.defaultdict(list)
        for x, y, layer in source(kind):
            by_tile[x, y].append(layer)
        for x, y in sorted(cells, key=lambda a: zxy_to_tileid(z, *a)):
            out = tile()
            layers, tables = {}, {}
            edge = shapely.box(-80, -80, 4176, 4176)

            def add(layer, geometry, type, cls, name=None):
                if not geometry:
                    return None
                if layer not in layers:
                    layers[layer] = out.layers.add(name=layer, version=2, extent=4096)
                    layers[layer].keys.extend(["kind", "name", "bridge"])
                    tables[layer] = {}
                dst, table = layers[layer], tables[layer]
                a = dst.features.add(type=type)
                a.geometry.extend(geometry)
                for key, value in ((0, cls), (1, name)):
                    if value:
                        if value not in table:
                            table[value] = len(table)
                            dst.values.add(string_value=value)
                        a.tags.extend([key, table[value]])
                counts[layer] += 1
                if layer == "ground":
                    counts[cls] += 1
                return dst

            for layer in by_tile[x, y]:
                assert layer.extent == 4096
                for f, attrs in attributes(layer):
                    cls, name = attrs.get("class") or attrs.get("subtype", "other"), attrs.get("@name")
                    if layer.name == "water":
                        if f.type == 3 and cls != "swimming_pool":
                            g = shapely.transform(shape(f), lambda p: p / 4096 + [x, y])
                            if g.intersection(dry).area > 0.5 * g.area:
                                add("ground", f.geometry, 3, "tank_bed", name)
                                continue
                            if attrs.get("subtype") not in ("river", "stream", "canal") and g.intersection(channels).area > 0.5 * g.area:
                                cls = "stream"
                        add("water", f.geometry, f.type, cls, name)
                        continue
                    if layer.name in ("land_use", "land", "infrastructure") and cls in SURFACES:
                        if f.type == 3:
                            add("ground", f.geometry, 3, SURFACES[cls], name)
                        elif f.type == 2 and cls in WIDTH:
                            wide = WIDER.get(name, WIDTH[cls]) / 2 / metres(y)
                            strip = shapely.union_all([shapely.LineString(p).buffer(wide, cap_style="flat") for p in lines(f) if len(p) > 1])
                            add("ground", encode(strip.intersection(edge)), 3, SURFACES[cls], name)
                        continue
                    if layer.name != "land_use" or cls not in PLANTED:
                        continue
                    green, size = turf[attrs["id"]] if cls in PLAY else (1, 1)
                    if size and green / size < 0.35:
                        add("ground", f.geometry, 3, "earth_pitch", name)
                        continue
                    dst = add("land_use", f.geometry, f.type, cls, name)
                    if cls == "school" and name and attrs["id"] not in seen:
                        seen.add(attrs["id"])
                        middle = shape(f).representative_point() if f.type == 3 else shapely.Point(lines(f)[0][0])
                        lon, lat = location(x + middle.x / 4096, y + middle.y / 4096, z)
                        counts[cls] += 1
                        if not any(abs(lon - a) < 0.0015 and abs(lat - b) < 0.0015 for _, a, b in schools):
                            schools.append((name, round(lon, 6), round(lat, 6)))
            for g, _, state, added in lakes:
                if not added:
                    continue
                part = shapely.transform(g, lambda p: (p - [x, y]) * 4096).intersection(edge)
                if not part.is_empty:
                    add("water", encode(part), 3, "stream" if state == "channel" else "water")
            w.write_tile(zxy_to_tileid(z, x, y), gzip.compress(out.SerializeToString(), 6, mtime=0))
        w.finalize(
            dict(tile_type=TileType.MVT, tile_compression=Compression.GZIP, **bounds),
            dict(
                name=kind,
                vector_layers=[dict(id=k, fields=dict(kind="String", name="String", bridge="String")) for k in ("water", "land_use", "ground")],
            ),
        )
    print(dict(counts))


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
