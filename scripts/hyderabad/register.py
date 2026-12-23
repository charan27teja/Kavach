"""Lay the satellite footprints and the height map on the streets.

Every source was traced from its own imagery, and each picture lies a few metres off the next. Around
Charminar, Google's outlines stand 4.5 m east and 1.5 m north of the street map, in HITEC City 8 m east and
4 m north; Microsoft's stand 2.5 m south-east. Hand-mapped outlines and streets agree with each other, so
they set the frame. For every cell of about 380 m this finds the shift that lays

  google     Google's outlines on the hand-mapped ones and clear of the streets
  microsoft  Microsoft's outlines on the shifted Google ones
  map        the frame of this map on Google's 2023 height map

Overlap is scored for every shift up to 14 m, scores are averaged over neighbouring cells, and the best one wins.
Google's pictures meet at sharp edges, where the shift jumps by metres. Their place on the height map is clear
even in a small area, so each cell is laid on the height map first. What then remains between height map and
streets changes slowly and is measured over a wider area.
Writes tmp/register.pickle: per source an array of (cells down, cells across, 2) with metres east and south.
"""

import collections, functools, math, pathlib, pickle, sys
import numpy as np
import shapely

SIZE = 4096
X0, X1, Y0, Y1 = 11751, 11774, 7375, 7399
PARTS = 6  # cells along one side of a tile
REACH = 14  # metres
FIELD = pathlib.Path("tmp/register.pickle")
# Between T-Hub and the Durgam Cheruvu bridge one picture lies beyond REACH. Measured apart with a reach of 24 m,
# good to about 3 m: row and column of the cell, Google's shift, and Microsoft's beyond Google's.
MEASURED = {
    (65, 49): ((-11.2, 6.8), (4.6, -0.9)),
    (65, 50): ((-10.4, 5.3), (4.3, -1.5)),
    (66, 49): ((-13.3, 9.8), (5.5, -1.1)),
    (66, 50): ((-12.7, 8.0), (5.5, -0.8)),
    (67, 49): ((-12.3, 9.1), (5.5, -1.8)),
}


def satellite(source, x, y, whole=True, names=False):
    """Outlines of one source whose middle lies in this tile, in its pixels as surveyed, with (area, confidence).

    Turn whole off to skip the repair of self-crossing outlines, which painting does not need, and names on for the ids.
    """
    path = pathlib.Path(f"tmp/sat/{source}/{x}-{y}")
    if not path.exists():
        return (np.zeros(0, object), np.zeros((0, 2)), [])[: 3 if names else 2]
    g, about, ids = pickle.loads(path.read_bytes())
    g = shapely.from_wkb(np.array(g, object))
    return (shapely.make_valid(g) if whole else g, np.array(about, float), ids)[: 3 if names else 2]


def paint(shapes, k, side):
    """Outlines on a grid of 1 m cells that starts REACH metres outside the tile."""
    import rasterio.features

    shapes = [g for g in shapes if not g.is_empty]
    if not shapes:
        return np.zeros((side, side), "float32")
    moved = shapely.transform(np.array(shapes, object), lambda p: p * k + REACH)
    return rasterio.features.rasterize(((g, 1) for g in moved), out_shape=(side, side), dtype="uint8").astype("float32")


def score(a, b):
    """Overlap gained by moving a over b, for each shift: rows south, columns east. b is wider by REACH on every side."""
    n = 432  # a size that transforms quickly and holds the widest cell
    size = (n, n)
    c = np.fft.irfft2(np.conj(np.fft.rfft2(a - a.mean(), size)) * np.fft.rfft2(b - b.mean(), size), size)
    return c[: 2 * REACH + 1, : 2 * REACH + 1].astype("float32")


def cells(pair):
    """Score surfaces of one tile, kept in tmp/sat/scores so that a second run only smooths them again."""
    path = pathlib.Path(f"tmp/sat/scores/{pair[0]}-{pair[1]}.npy")
    if path.exists():
        return pair, np.load(path)
    out = scores(pair)
    path.parent.mkdir(exist_ok=True)
    np.save(path, out)
    return pair, out


def scores(pair):
    from massing import corners, sample
    from reconcile import MINOR, footprints, metres, roads

    x, y = pair
    k = metres(y)
    whole = SIZE * k
    side = int(whole) + 2 * REACH + 1
    # The few outlines that reach in from the next tile do not change the answer.
    here = lambda source: [g for g, (_, sure) in zip(*satellite(source, x, y, whole=False)) if source != "google" or sure >= 0.65]
    drawn = paint([g for _, a, g in footprints(x, y, mapped=True)], k, side)
    lanes = [p.buffer(2 / k, cap_style="flat") for a, cls, parts, _ in roads(x, y, spans={}, moved=False)
             if cls not in MINOR and cls not in ("rail", "metro") and not a.get("raised") for p in parts]
    target = drawn - 0.6 * paint(lanes, k, side)
    google, microsoft = paint(here("google"), k, side), paint(here("microsoft"), k, side)
    p, u, v = corners(x, y, drawn=True)
    at = (np.arange(side) + 0.5 - REACH) / k
    i, j = np.meshgrid(at, at)
    presence = sample("presence", p[0] + i * u[0] + j * v[0], p[1] + i * u[1] + j * v[1]).astype("float32") / 100
    out = np.zeros((3, PARTS, PARTS, 2 * REACH + 1, 2 * REACH + 1), "float32")
    edges = np.linspace(0, int(whole), PARTS + 1).astype(int)
    for r in range(PARTS):
        for c in range(PARTS):
            t, l, n = edges[r], edges[c], min(edges[r + 1] - edges[r], edges[c + 1] - edges[c])
            core = (slice(t + REACH, t + REACH + n), slice(l + REACH, l + REACH + n))
            wide = (slice(t, t + n + 2 * REACH), slice(l, l + n + 2 * REACH))
            for m, (a, b) in enumerate(((google, target), (microsoft, google), (google, presence))):
                if a[core].any() and b[wide].any():
                    out[m, r, c] = score(a[core], b[wide])
    return out


def blur(a, radius):
    """Weighted mean over neighbouring cells, in both directions of the map."""
    n = math.ceil(3 * radius)
    w = np.exp(-0.5 * (np.arange(-n, n + 1) / radius) ** 2).astype("float32")
    for axis in (0, 1):
        b = np.moveaxis(a, axis, 0)
        pad = np.pad(b, [(len(w) // 2, len(w) // 2)] + [(0, 0)] * (b.ndim - 1))
        a = np.moveaxis(sum(q * pad[i : i + b.shape[0]] for i, q in enumerate(w)), 0, axis)
    return a


def best(surface):
    """Shift with the highest score, to a fraction of a metre, and its lead over every shift more than 4 m away,
    in standard deviations."""
    rows, cols, n, _ = surface.shape
    out, clear = np.zeros((rows, cols, 2)), np.zeros((rows, cols))
    down, right = np.mgrid[:n, :n]
    for r in range(rows):
        for c in range(cols):
            s = surface[r, c]
            spread = s.std()
            if not spread:
                continue
            a, b = np.unravel_index(s.argmax(), s.shape)
            fine = [0.0, 0.0]
            for q, (lo, mid, hi) in enumerate(((s[a, max(b - 1, 0)], s[a, b], s[a, min(b + 1, n - 1)]), (s[max(a - 1, 0), b], s[a, b], s[min(a + 1, n - 1), b]))):
                bend = lo - 2 * mid + hi
                fine[q] = float(np.clip(0.5 * (lo - hi) / bend, -0.5, 0.5)) if bend < 0 else 0
            out[r, c] = b - REACH + fine[0], a - REACH + fine[1]
            clear[r, c] = (s[a, b] - s[(down - a) ** 2 + (right - b) ** 2 > 16].max()) / spread
    return out, clear


def carry(surface, by):
    """Scores as they would be had every cell been moved by its own shift beforehand."""
    n = surface.shape[-1]
    out = np.empty_like(surface)
    for r, c in np.ndindex(surface.shape[:2]):
        s, (dx, dy) = surface[r, c], by[r, c]
        i, j = np.arange(n) + dx, np.arange(n) + dy
        a, b = np.floor(i).astype(int), np.floor(j).astype(int)
        u, v = (i - a)[None, :], (j - b)[:, None]
        at = lambda y, x: s[np.clip(y, 0, n - 1)[:, None], np.clip(x, 0, n - 1)[None, :]]
        out[r, c] = (at(b, a) * (1 - u) + at(b, a + 1) * u) * (1 - v) + (at(b + 1, a) * (1 - u) + at(b + 1, a + 1) * u) * v
        # No score is known beyond the edge, so nothing there may win.
        out[r, c][(j < 0) | (j > n - 1)] = s.min()
        out[r, c][:, (i < 0) | (i > n - 1)] = s.min()
    return out


def nearest(surface, radii, enough=0.4):
    """Best shift from the smallest neighbourhood that answers clearly, else from the widest."""
    out, clear = None, None
    for r in radii:
        shift, sure = best(blur(surface, r))
        if out is None:
            out, clear = shift, sure
        else:
            weak = clear < enough
            out[weak], clear[weak] = shift[weak], sure[weak]
    return out, clear


def settle(shift, clear, radius=2):
    """Take out single wrong answers: a cell far from the middle of its neighbours takes that middle instead.
    Cells without any answer take the nearest one."""
    rows, cols, _ = shift.shape
    good = clear > 0.2
    out = shift.copy()
    where = np.argwhere(good)
    for r in range(rows):
        for c in range(cols):
            box = (slice(max(0, r - radius), r + radius + 1), slice(max(0, c - radius), c + radius + 1))
            near = shift[box][good[box]]
            if len(near) >= 4:
                middle = np.median(near, 0)
                if not good[r, c] or np.hypot(*(shift[r, c] - middle)) > 2.5:
                    out[r, c] = middle
            elif len(where):
                out[r, c] = np.median(shift[tuple(where[np.argsort(((where - (r, c)) ** 2).sum(1))[:9]].T)], 0)
    return out


def survey(pool, grid):
    rows, cols = (Y1 - Y0 + 1) * PARTS, (X1 - X0 + 1) * PARTS
    all_ = np.zeros((3, rows, cols, 2 * REACH + 1, 2 * REACH + 1), "float32")
    for (x, y), part in pool.imap_unordered(cells, grid):
        r, c = (y - Y0) * PARTS, (x - X0) * PARTS
        all_[:, r : r + PARTS, c : c + PARTS] = part
    return finish(all_)


def finish(all_):
    # The closest look that gives a clear answer wins, because neighbouring pictures can meet at a sharp edge.
    height = settle(*nearest(all_[2], (0.7, 1.2, 2.2)))
    streets = settle(*nearest(carry(all_[0], height), (1.2, 2.2, 4)))
    streets = blur(streets.astype("float32"), 0.7) / blur(np.ones((*streets.shape[:2], 1), "float32"), 0.7)
    google = height + streets
    out = {"google": google, "microsoft": google + settle(*nearest(all_[1], (0.7, 1.2, 2.2))), "map": -streets}
    for cell, (one, two) in MEASURED.items():
        out["google"][cell] = one
        out["microsoft"][cell] = np.add(one, two)
    FIELD.write_bytes(pickle.dumps(out))
    return out


@functools.lru_cache
def load():
    return pickle.loads(FIELD.read_bytes())


def shift(source, x, y, points):
    """Metres east and south to add at points given in the pixels of tile (x, y)."""
    field = load()[source]
    p = np.asarray(points, float)
    c = np.clip((x - X0 + p[:, 0] / SIZE) * PARTS - 0.5, 0, field.shape[1] - 1.001)
    r = np.clip((y - Y0 + p[:, 1] / SIZE) * PARTS - 0.5, 0, field.shape[0] - 1.001)
    i, j = c.astype(int), r.astype(int)
    s, t = (c - i)[:, None], (r - j)[:, None]
    return (field[j, i] * (1 - s) + field[j, i + 1] * s) * (1 - t) + (field[j + 1, i] * (1 - s) + field[j + 1, i + 1] * s) * t


if __name__ == "__main__":
    import json, multiprocessing, time

    start = time.time()
    grid = [(x, y) for y in range(Y0, Y1 + 1) for x in range(X0, X1 + 1)]
    if sys.argv[1:]:
        grid = [tuple(p) for p in json.load(open(sys.argv[1]))]
    with multiprocessing.Pool(7) as pool:
        out = survey(pool, grid)
    for name, field in out.items():
        used = field[np.abs(field).sum(-1) > 0]
        print(name, "shift in metres east, south: middle", np.round(np.median(used, 0), 1), "from", np.round(np.percentile(used, 5, 0), 1), "to", np.round(np.percentile(used, 95, 0), 1))
    print(round(time.time() - start), "s")
