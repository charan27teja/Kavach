"""Street lines moved into the gap they belong to, and footprints that stand in the roadway.

Centre lines are drawn by hand over imagery and miss the middle of the street by a metre or two. Cutting
every building on one side would hide that, so the line moves instead: up to 2.4 m, at most 1 in 11 along
the street, and never at its ends, at a tile edge, on a bridge or in a tunnel. A street mapped half under a
ramp that rises beside it moves up to 6 m, so that the two lie next to each other.

Small footprints between two carriageways, on a traffic island or hard against the kerb of a main road are
mostly parked vehicles, trees, pillars and kiosks that a detector took for houses.
"""

import functools, math, pathlib, pickle
import numpy as np
import shapely
from shapely import STRtree

SIZE, EDGE = 4096, 64
STEP = 0.5  # pixels between trial offsets
TRIALS = np.arange(-8, 9) * STEP  # -2.2 m to 2.2 m
ACROSS = np.arange(-44, 45) * STEP  # reach of the cross-section, 12 m each way
MAIN = {"motorway", "trunk", "primary", "secondary", "tertiary"}
MEDIAN, ISLAND, STRIP = 1, 2, 3
MOVED = pathlib.Path("tmp/kerbs.pickle")


def shift(line, wall, most, least):
    """Offsets along one line, in pixels to the right of travel, with the sample points."""
    n = max(4, round(line.length / 5.4))
    at = np.linspace(0, line.length, n + 1)
    pts = shapely.get_coordinates(shapely.line_interpolate_point(line, at))
    ahead = np.gradient(pts, axis=0)
    ahead /= np.maximum(np.hypot(*ahead.T), 1e-9)[:, None]
    side = np.c_[-ahead[:, 1], ahead[:, 0]]
    grid = pts[:, None] + side[:, None] * ACROSS[None, :, None]
    i, j = (np.floor(grid[..., k]).astype(int) + EDGE for k in (0, 1))
    limit = SIZE + 2 * EDGE - 1
    blocked = wall[np.clip(j, 0, limit), np.clip(i, 0, limit)].astype(float)
    if not blocked.any():
        return None
    total = np.c_[np.zeros(len(pts)), np.cumsum(blocked, 1)] * STEP
    middle = np.searchsorted(ACROSS, TRIALS)
    within = lambda w: total[:, np.minimum(middle + round(w / STEP) + 1, total.shape[1] - 1)] - total[:, np.maximum(middle - round(w / STEP), 0)]
    # Blocked width in the lane that must exist counts three times, in the usual width once.
    cost = 3 * within(least) + within(most) + 0.12 * np.abs(TRIALS)
    fixed = np.array([0, len(pts) - 1])
    out = np.any((pts < 4) | (pts > SIZE - 4), axis=1)
    out[fixed] = True
    still = len(TRIALS) // 2
    cost[out] += 1e6
    cost[out, still] -= 1e6
    if cost[~out].size == 0 or (cost[~out, still] <= cost[~out].min(1) + 0.3).all():
        return None
    # Cheapest path that changes by one step per sample.
    best, back = cost[0], np.zeros((len(pts), len(TRIALS)), "int8")
    for r in range(1, len(pts)):
        near = np.stack([np.r_[1e9, best[:-1]] + 0.04, best, np.r_[best[1:], 1e9] + 0.04])
        pick = near.argmin(0)
        back[r] = pick - 1
        best = near[pick, np.arange(len(TRIALS))] + cost[r]
    j, path = int(best.argmin()), np.zeros(len(pts))
    for r in range(len(pts) - 1, -1, -1):
        path[r] = TRIALS[j]
        j += back[r, j]
    if np.abs(path).max() < 0.7:
        return None
    soft = np.convolve(np.pad(path, 2, mode="edge"), np.ones(5) / 5, "valid")
    soft[out] = 0
    return pts + side * soft[:, None], float(np.abs(soft).max())


def ramps(x, y, k):
    """Low stretches of road decks in and around one tile: end points in pixels, direction, half width and rise in metres."""
    from decks import load as raised

    rows = []
    for i in (-1, 0, 1):
        for j in (-1, 0, 1):
            for x0, y0, x1, y1, a, b, w, kind, _ in raised()[1].get((x + i, y + j), ()):
                if kind == "road" and min(a, b) < 5.4 and max(a, b) > 0 and math.hypot(x1 - x0, y1 - y0) > 0.5:
                    rows.append((x0 + i * SIZE, y0 + j * SIZE, x1 + i * SIZE, y1 + j * SIZE, a, b, w / 2))
    rows = [r for r in rows if max(r[0], r[2]) > -60 and min(r[0], r[2]) < SIZE + 60 and max(r[1], r[3]) > -60 and min(r[1], r[3]) < SIZE + 60]
    return np.array(rows, float).reshape(-1, 7)


def beside(line, low, half, k):
    """Move a street clear of a ramp that rises along it. The step depends only on where a point lies, so
    streets that meet still meet, also across tiles. Returns nothing when no ramp is near."""
    near = low[STRtree(shapely.linestrings(low[:, :4].reshape(-1, 2, 2))).query(line, predicate="dwithin", distance=12 / k)]
    if not len(near):
        return None
    n = max(2, math.ceil(line.length * k / 3))
    pts = shapely.get_coordinates(shapely.line_interpolate_point(line, np.linspace(0, line.length, n + 1)))
    ahead = np.gradient(pts, axis=0)
    ahead /= np.maximum(np.hypot(*ahead.T), 1e-9)[:, None]
    along = near[:, 2:4] - near[:, :2]
    size = np.hypot(*along.T)
    along /= size[:, None]
    away = pts[:, None] - near[None, :, :2]
    at = (away * along).sum(2) / size
    off = (along[:, 0] * away[..., 1] - along[:, 1] * away[..., 0]) * k
    rise = near[:, 4] + (near[:, 5] - near[:, 4]) * np.clip(at, 0, 1)
    weight = np.clip(rise / 0.9, 0, 1) * np.clip((5.4 - rise) / 0.9, 0, 1)
    parallel = np.abs(ahead @ along.T) > 0.87
    parallel[[0, -1]] = True
    # The slack closes the wedge between two pieces on the outside of a bend.
    push = np.where((at >= -0.2) & (at <= 1.2) & parallel & (np.abs(off) > 0.8), np.maximum(near[:, 6] + half + 0.4 - np.abs(off), 0) * weight, 0)
    if push.max() < 0.3:
        return None
    side = np.c_[-along[:, 1], along[:, 0]]
    move = np.zeros_like(pts)
    for sign in (1, -1):
        one = np.where(np.sign(off) == sign, push, 0)
        best = one.argmax(1)
        move += sign * side[best] * np.minimum(one.max(1), 6)[:, None]
    soft = np.stack([np.convolve(np.pad(m, 2, mode="edge"), np.ones(5) / 5, "valid") for m in move.T], 1)
    soft[[0, -1]] = move[[0, -1]]
    return shapely.simplify(shapely.LineString(pts + soft / k), 0.35)


def align(pair):
    """Moved lines of one tile by segment and part."""
    import rasterio.features
    from reconcile import footprints, limits, metres, roads

    x, y = pair
    k = metres(y)
    solid = [g for _, a, g in footprints(x, y) if g.area * k * k > 30 or a.get("@geometry_source") == "OpenStreetMap"]
    if not solid:
        return pair, {}, 0
    side = SIZE + 2 * EDGE
    from rasterio.transform import from_origin

    # North is up in rasterio's transform, so flip the sign of the vertical step.
    place = rasterio.transform.Affine(1, 0, -EDGE, 0, 1, -EDGE)
    wall = rasterio.features.rasterize(((g, 1) for g in solid), out_shape=(side, side), transform=place, dtype="uint8")
    out, metres_moved = {}, 0
    low = ramps(x, y, k)
    for a, cls, parts, oneway in roads(x, y, moved=False):
        if cls in ("rail", "metro") or "is_bridge" in a.get("road_flags", "") or "is_tunnel" in a.get("road_flags", ""):
            continue
        most, least = limits(cls, oneway, a)
        for j, p in enumerate(parts):
            found = shift(p, wall, most / k, least / k) if p.length * k >= 14 else None
            line = shapely.simplify(shapely.LineString(found[0]), 0.35) if found else p
            clear = beside(line, low, max(least, 1.8), k) if len(low) else None
            if clear is not None and (clear.is_simple or not line.is_simple):
                line = clear
            if line is not p and (line.is_simple or not p.is_simple):
                out[a["id"], j] = shapely.to_wkb(line)
                metres_moved += p.length * k
    return pair, out, metres_moved


def survey(pool, grid):
    """Write tmp/kerbs.pickle."""
    MOVED.unlink(missing_ok=True)
    out, length = {}, 0
    for pair, lines, m in pool.map(align, grid, chunksize=4):
        out[pair] = lines
        length += m
    MOVED.write_bytes(pickle.dumps(out))
    print("Moved", sum(map(len, out.values())), "street pieces,", round(length / 1000), "km, into their gap", flush=True)


@functools.lru_cache
def load():
    return pickle.loads(MOVED.read_bytes()) if MOVED.exists() else {}


def strays(shapes, area, tags, street, k):
    """Where each footprint stands: 0 beside the road, or MEDIAN, ISLAND or STRIP.

    street lists (attributes, class, lines, half width in metres, one-way) at ground level.
    """
    code = np.zeros(len(shapes), "uint8")
    if not len(shapes):
        return code
    tree = STRtree(shapes)
    centre = shapely.centroid(shapes)
    # Kerb strip first, so that the stronger findings overwrite it.
    paved = [p.buffer((half + 1.5) / k, cap_style="flat") for a, cls, parts, half, _ in street if cls in ("trunk", "primary", "secondary") for p in parts]
    if paved:
        for i in set(tree.query(np.array(paved, object), predicate="intersects")[1]):
            if area[i] < 25 and tags[i].get("@geometry_source") != "OpenStreetMap" and not tags[i].get("@name"):
                code[i] = STRIP
    main = [(a, cls, p, half) for a, cls, parts, half, _ in street if cls in MAIN for p in parts if p.length > 1]
    if not main:
        return code
    lines = np.array([m[2] for m in main], object)
    # Islands: small faces closed by main roads and their slip roads.
    faces = shapely.get_parts(shapely.polygonize([shapely.node(shapely.multilinestrings([shapely.set_precision(g, 0.5) for g in lines]))]))
    if len(faces):
        inner = shapely.buffer(faces, -3 / k)
        faces = inner[(shapely.area(inner) * k * k < 1200) & ~shapely.is_empty(inner)]
        for i in set(tree.query(faces, predicate="intersects")[1]):
            code[i] = ISLAND if shapely.intersection(shapes[i], shapely.union_all(faces[STRtree(faces).query(shapes[i], predicate="intersects")])).area > 0.5 * shapes[i].area else code[i]
    # Medians: to the right of two opposite one-way carriageways, because traffic keeps left.
    single = [(a, cls, p) for a, cls, parts, _, oneway in street if oneway and cls in MAIN and a.get("subclass") != "link" for p in parts if p.length > 1]
    if not single:
        return code
    ways = np.array([s[2] for s in single], object)
    b, w = STRtree(ways).query(centre, predicate="dwithin", distance=26 / k)
    if not len(b):
        return code
    at = shapely.line_locate_point(ways[w], centre[b])
    q, p0, p1 = (shapely.get_coordinates(shapely.line_interpolate_point(ways[w], v)) for v in (at, np.maximum(at - 4, 0), np.minimum(at + 4, shapely.length(ways[w]))))
    ahead = (p1 - p0) / np.maximum(np.hypot(*(p1 - p0).T), 1e-9)[:, None]
    off = shapely.get_coordinates(centre[b]) - q
    gap = np.hypot(*off.T) * k
    # Beyond a line's end the nearest point is no longer square to it.
    square = np.abs((ahead * off).sum(1)) * k < 4
    right = ahead[:, 0] * off[:, 1] - ahead[:, 1] * off[:, 0] > 0
    good = square & right
    b, w, ahead, off, gap = b[good], w[good], ahead[good], off[good], gap[good]
    order = np.argsort(b, kind="stable")
    for rows in np.split(order, np.flatnonzero(np.diff(b[order])) + 1) if len(order) else []:
        i = b[rows[0]]
        for m, r in enumerate(rows):
            for s in rows[m + 1 :]:
                if ahead[r] @ ahead[s] < -0.75 and off[r] @ off[s] < 0 and gap[r] + gap[s] < 34:
                    one, two = single[w[r]], single[w[s]]
                    if one[1] == two[1] or one[0].get("@name") and one[0].get("@name") == two[0].get("@name"):
                        code[i] = MEDIAN
    return code
