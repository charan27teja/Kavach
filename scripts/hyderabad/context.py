"""Create hydrography, land use and the school list. build.py writes the streets with the footprints.

base.pmtiles holds three layers. `water` and `land_use` follow the mapped source, and the lakes also the
corrections in fixes/water.geojson, checked against the satellite scenes of December 2026. `ground` holds
surfaces that are neither: runways, rail yards, rock, graves, earth pitches and the beds of dry lakes.
"""

import collections, gzip, json, math, pathlib
import numpy as np
import shapely
from build import grid, root, location, bounds, publish
from mapbox_vector_tile.Mapbox.vector_tile_pb2 import tile
from pmtiles.tile import TileType, Compression, zxy_to_tileid
from reconcile import WIDER, WIDTH, attributes, encode, lines, polygons, shape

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
FLOWING = ("river", "stream", "canal")
# Class in the mapped source to kind in the `ground` layer.
SURFACES = {
    "runway": "runway", "taxiway": "taxiway", "apron": "apron", "helipad": "apron",
    "railway": "rail_yard", "cemetery": "cemetery", "grave_yard": "cemetery", "track": "track", "quarry": "quarry",
    "bare_rock": "rock", "rock": "rock", "scree": "rock", "beach": "sand", "bunker": "sand",
}
FIXES = pathlib.Path("scripts/hyderabad/fixes/water.geojson")  # says how it was made


def metres(y):
    """Ground metres in one z13 tile pixel."""
    return 40075016.68557849 * math.cos(math.atan(math.sinh(math.pi * (1 - 2 * (y + 0.5) / 8192)))) / 8192 / 4096


def tiled(p):
    """Longitude and latitude to z13 tile units."""
    return np.stack([(p[:, 0] + 180) / 360, 0.5 - np.arcsinh(np.tan(np.radians(p[:, 1]))) / 2 / np.pi], 1) * 8192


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
        self.step = 40075016.68557849 / 8192

    def metric(self, g):
        return shapely.transform(g, lambda p: np.stack(self.to.transform((p[:, 0] - 4096) * self.step, (4096 - p[:, 1]) * self.step), 1))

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


def still_water():
    """Every lake as (shape in z13 tile units, name, class, state, outline before the correction).

    State is "mapped", "channel", "dry", "outline" or "add". A channel is a long drain or river reach without
    a single level. The last three come from the corrections. A mapped lake is meant by a point inside it.
    """
    still = []
    core = shapely.box(-2, -2, 4098, 4098)
    for x, y, layer in source():
        if layer.name != "water":
            continue
        for f, attrs in attributes(layer):
            if f.type == 3 and attrs.get("class") != "swimming_pool" and attrs.get("subtype") not in FLOWING:
                g = shapely.transform(shape(f).intersection(core), lambda p: p / 4096 + [x, y])
                still.append((g, attrs.get("@name"), attrs.get("class") or "water"))
    unit = 4096 * metres(cells[0][1])

    def channel(g):
        long = g.length / 2
        return long * unit > 500 and long > 10 * g.area / long and g.buffer(-25 / unit).buffer(25 / unit).area < 0.25 * g.area

    out = []
    joined = polygons(shapely.union_all([g for g, *_ in still]))
    tree = shapely.STRtree(joined)
    pieces = collections.defaultdict(list)
    for piece in still:
        for i in tree.query(piece[0], predicate="intersects"):
            pieces[i].append((piece[0].intersection(joined[i]).area, *piece[1:]))
    fixed = {}
    for f in json.loads(FIXES.read_text(encoding="utf8"))["features"]:
        fix = f["properties"]
        g = shapely.transform(shapely.geometry.shape(f["geometry"]), tiled) if f["geometry"] else None
        if fix["do"] == "add":
            out.append((g, None, fix.get("kind", "water"), "add", None))
            continue
        lake = tree.query(shapely.transform(shapely.Point(fix["at"]), tiled), predicate="within")
        assert len(lake), ("no mapped lake at", fix)
        fixed[lake[0]] = fix["do"], g
    for i, g in enumerate(joined):
        name = max(((a, n) for a, n, _ in pieces[i] if n), default=(0, None))[1]
        do, new = fixed.get(i, ("channel" if channel(g) else "mapped", g))
        out.append((new, name, max(pieces[i])[2], do, g))
    return out


def make(kind, z):
    counts = collections.Counter()
    seen = set()
    scene = Scene()
    lakes = still_water()
    counts.update("lakes " + state for *_, state, _ in lakes)
    redrawn, channels = (shapely.union_all([old for *_, state, old in lakes if state in s]) for s in (("dry", "outline"), ("channel",)))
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
                        if f.type == 3 and cls != "swimming_pool" and attrs.get("subtype") not in FLOWING:
                            g = shapely.transform(shape(f), lambda p: p / 4096 + [x, y])
                            if g.intersection(redrawn).area > 0.5 * g.area:
                                continue
                            if g.intersection(channels).area > 0.5 * g.area:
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
            here = lambda g: encode(shapely.transform(g, lambda p: (p - [x, y]) * 4096).intersection(edge))
            for g, name, cls, state, old in lakes:
                if state in ("outline", "add"):
                    add("water", here(g), 3, cls, name)
                if state in ("dry", "outline"):
                    add("ground", here(old.difference(g) if g else old), 3, "tank_bed", name)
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
