# Ages the baked wall cells (rain streaks, damp, lost plaster) and packs the three wall pictures.
#   tmp/geo/Scripts/python.exe scripts/hyderabad/walls/sheet.py            all cells -> public/atlas/tex/walls-{c,n,m}.webp
#   ... sheet.py show=0-11 cols=6 size=300 paint=222,206,170 out=tmp/shots/walls-a.png     only a contact sheet
import json, os, re, sys
import numpy as np
from PIL import Image, ImageDraw

RAW, TEX, S = "tmp/walls/raw", "public/atlas/tex", 256
CLEAN = 230
opt = dict(a.split("=", 1) for a in sys.argv[1:])
src = open("scripts/hyderabad/walls/cells.py", encoding="utf8").read()
ROWS = [(n, f, eval(a, {"A": lambda g, d=.3, p=0.: (g, d, p)})) for n, f, a in re.findall(r'\("([^"]+)", "(\w+)", c\d+, (A\([^)]*\))\)', src)]
assert len(ROWS) == 64, len(ROWS)
enc = lambda v: np.where(v <= .0031308, v * 12.92, 1.055 * np.clip(v, 1e-9, None) ** (1 / 2.4) - .055)
dec = lambda v: np.where(v <= .04045, v / 12.92, ((v + .055) / 1.055) ** 2.4)
smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))


def noise(r, n, fx, fz, octaves=4, wrap=True):
    """Soft value noise, n x n, fx by fz lumps; joins at the left and right edge."""
    out, amp, tot = np.zeros((n, n)), 1., 0.
    for o in range(octaves):
        a, b = max(1, int(fx * 2 ** o)), max(1, int(fz * 2 ** o)); g = r.random((b + 2, a)); u, v = np.arange(n) / n * a, np.arange(n) / n * b
        i, j = u.astype(int), v.astype(int); s, t = u - i, v - j; s, t = s * s * (3 - 2 * s), (t * t * (3 - 2 * t))[:, None]
        q = lambda y, x: g[y][:, x % a]
        out += amp * ((q(j, i) * (1 - s) + q(j, i + 1) * s) * (1 - t) + (q(j + 1, i) * (1 - s) + q(j + 1, i + 1) * s) * t); tot += amp; amp *= .55
    return out / tot


def blur(a, k):
    if k < 1: return a
    k = int(k); p = np.pad(a, ((k, k), (k, k)), mode="edge"); w = np.hanning(2 * k + 3)[1:-1]; w /= w.sum()
    p = np.apply_along_axis(lambda q: np.convolve(q, w, "valid"), 0, p); return np.apply_along_axis(lambda q: np.convolve(q, w, "valid"), 1, p)


def scan(name, n, shift=0, metres=3.0, of=1.0):
    """A CC0 scan as an n x n piece of wall, repeated to fill 3 m."""
    key = (name, n)
    if key not in SCANS: q = max(8, round(n * of / metres)); a = np.asarray(Image.open(f"tmp/walls/src/{name}-Diffuse.jpg").convert("RGB").resize((q, q), Image.LANCZOS)) / 255.; t = -(-n // q) + 1; SCANS[key] = dec(np.tile(a, (t, t, 1)))[:n, :n]
    return np.roll(SCANS[key], (shift * 37 % n, shift * 91 % n), (0, 1))


SCANS = {}


def aged(i):
    z = np.load(f"{RAW}/{i:02d}.npz"); c, nrm, mask, aux = (np.nan_to_num(z[k].astype("f8")) for k in "cnma"); n = c.shape[0]; r = np.random.default_rng(1000 + i)
    grime, damp, peel = ROWS[i][2]; d = (aux[..., 0] - .5) * 10; takes = np.clip(aux[..., 1], 0, 1); paint = np.clip(mask[..., 0], 0, 1)
    px = n / 3.1; x = (np.arange(n) + .5) / n; up = (1 - (np.arange(n) + .5) / n)[:, None] * 3.1; edge = smooth(0, .07, np.minimum(x, 1 - x))[None]
    wall = takes * smooth(-.3, -.12, d)
    # Dust and sun take the strength out of every colour that is not wall paint.
    lum = (c @ np.array([.2126, .7152, .0722]))[..., None]; f = (.26 * np.clip(takes * 1.3, 0, 1) * (1 - paint))[..., None]; c = c * (1 - f) + lum * np.array([1.06, 1., .90]) * f
    grain = scan("white_plaster_rough_01", n, i, of=1.5).mean(-1); grain = (grain / blur(grain, n / 40) - 1); c = c * (1 + np.clip(grain * .4, -.09, .07) * wall * (1 - .6 * mask[..., 1]))[..., None]
    adv = (paint > .2) & (paint < .6) & (i == 63)                                        # old painted advert: rubbed off in places
    if adv.any(): rub = smooth(.44, .60, noise(r, n, 6, 6, 6) + .15 * (noise(r, n, 40, 3, 2) - .5)) * adv * .85; c = c * (1 - rub[..., None]) + .74 * rub[..., None]; paint = paint * (1 - rub) + rub
    # Rain runs down from every ledge: sills, sunshades, bands, machines, the floor line above.
    above = np.vstack([np.full((1, n), .03), d[:-1]]); ledge = smooth(.018, .07, above - d) * (d > -.1); ledge[0] = .8
    fine, broad = noise(r, n, 60, 2, 3)[0], noise(r, n, 7, 2, 3)[0]
    pour = np.clip((fine - .42) * 3.4, 0, 1) ** 1.3 * smooth(.32, .68, broad) + .16 * smooth(.3, .7, broad)
    length = (.12 + 1.15 * noise(r, n, 34, 2, 2)[0] ** 2.2) * px * (0.55 + .7 * grime); s, run = np.zeros((n, n)), np.zeros(n); keep = np.exp(-1 / length)
    for y in range(n):
        run = np.maximum(run * keep, ledge[y] * pour); run *= (wall[y] > .05) * .9 + .1 * (d[y] > -.08); s[y] = run
    s = blur(s, n / 256) * (.75 + .5 * noise(r, n, 40, 6, 3)) * edge
    patch, cloud = noise(r, n, 5, 5, 5), noise(r, n, 3, 3, 3)
    old = np.clip(s * 1.05, 0, 1) * grime + .20 * grime * edge * smooth(.48, .72, patch) + .05 * grime
    # Damp and splashes at the foot; the same height at both edges.
    foot = (.16 + .55 * damp * (.35 + .65 * ((noise(r, n, 9, 3, 4) - .5) * 2.2 * edge + .5))); wet = smooth(1.25, .25, up / np.maximum(foot, .05)) * damp * (.45 + .3 * edge * patch)
    k = np.clip(old * wall, 0, .92)[..., None]; w = np.clip(wet * wall, 0, .8)[..., None]
    soot, mud = np.array([.40, .385, .355]), np.array([.56, .50, .43])
    c = c * (1 - k + k * soot) * (1 - w + w * mud) * (1 + .10 * (cloud - .5) * edge * wall)[..., None]
    if peel:                                                                 # plaster or paint gone: grey render shows, with an uneven rim
        f = noise(r, n, 4, 4, 6) + .30 * smooth(.9, .0, up) * damp + .25 * s; cut = np.quantile(f[paint > .5], 1 - .13 * peel) if (paint > .5).any() else 9
        gone = smooth(cut, cut + .012, f) * edge * (paint > .5) * (np.abs(d) < .06); rim = np.clip(blur(gone, n / 170) - gone, 0, 1) * 1.2
        light = c.mean(-1, keepdims=True) / .7906; grey = np.array([.385, .335, .27]) * (.8 + .45 * noise(r, n, 30, 30, 3))[..., None]
        if peel > .3: cut2 = np.quantile(f[paint > .5], 1 - .035 * peel); deep = (smooth(cut2, cut2 + .01, f) * gone)[..., None]; grey = grey * (1 - deep) + scan("red_bricks_04", n, i, of=2.0) * 1.05 * deep
        c = c * (1 - gone[..., None]) + grey * np.clip(light, 0, 1.1) * gone[..., None]; c *= (1 - .3 * np.clip(rim, 0, 1) * (gone < .3))[..., None]; paint = paint * (1 - .92 * gone); d = d - .012 * gone
    iron = np.clip(aux[..., 2], 0, 1)  # rust on shutters, gates and brackets, more towards the foot
    if iron.any(): q = (iron * smooth(.60, .80, noise(r, n, 16, 5, 6) + .17 * smooth(.9, 0, up) + .22 * s) * (.3 + .5 * grime))[..., None]; c = c * (1 - q) + np.array([.17, .07, .03]) * (.6 + .8 * noise(r, n, 40, 40, 3))[..., None] * q
    v = nrm * 2 - 1; v /= np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-6)
    gloss = np.clip(mask[..., 1] * (1 - .5 * k[..., 0]), 0, 1); return c, v, d, paint, gloss, np.clip(mask[..., 2], 0, 1)


def small(a, to):
    f = a.shape[0] // to
    if f < 1: return np.asarray([np.asarray(Image.fromarray(q.astype("f4")).resize((to, to), Image.BICUBIC)) for q in np.moveaxis(np.atleast_3d(a), -1, 0)]).transpose(1, 2, 0).reshape(to, to, *a.shape[2:])
    return a.reshape(to, f, to, f, *a.shape[2:]).mean((1, 3)) if f > 1 else a


def cell(i, to=S):
    if not os.path.exists(f"{RAW}/{i:02d}.npz"): return None
    c, v, d, p, g, m = aged(i); c = small(c, to); v = small(v, to); v /= np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-6)
    b = lambda a: np.clip(np.round(a), 0, 255).astype("u1")
    n = np.stack([v[..., 0] * 127 + 128, v[..., 1] * 127 + 128, small(np.clip(d, -.8, .8), to) / .8 * 127.5 + 128], -1)
    return b(enc(np.clip(c, 0, 1)) * 255), b(n), b(np.stack([small(p, to), small(g, to), small(m, to)], -1) * 255)


def painted(col, mask, rgb):
    a, m = dec(col / 255.), mask[..., :1] / 255.; return np.clip(enc(a * (1 - m) + a / dec(np.array(CLEAN / 255.)) * dec(np.array(rgb) / 255.) * m) * 255, 0, 255).astype("u1")


def span(t): return [i for q in t.split(",") for a, _, b in [q.partition("-")] for i in range(int(a), int(b or a) + 1)]


if "show" in opt:
    ids = span(opt["show"]); size, cols = int(opt.get("size", 300)), int(opt.get("cols", 6)); rows = -(-len(ids) // cols); gap = int(opt.get("gap", 6)); tag = 14 if gap else 0
    sheet = Image.new("RGB", (cols * (size + gap), rows * (int(size * 3.1 / 3) + gap + tag)), (28, 28, 30)); d = ImageDraw.Draw(sheet); kind = opt.get("map", "c"); cache = {}
    for j, i in enumerate(ids):
        if i not in cache: cache[i] = cell(i, int(opt.get("px", 256)))
        if cache[i] is None: continue
        c, n, m = cache[i]; im = {"c": lambda: painted(c, m, [int(v) for v in opt["paint"].split(",")]) if "paint" in opt else c, "n": lambda: n, "m": lambda: m}[kind]()
        x, y = (j % cols) * (size + gap), (j // cols) * (int(size * 3.1 / 3) + gap + tag); sheet.paste(Image.fromarray(im).resize((size, int(size * 3.1 / 3)), Image.LANCZOS), (x, y))
        if tag: d.text((x + 3, y + int(size * 3.1 / 3) + 1), f"{i} {ROWS[i][0]}", fill=(230, 230, 230))
    sheet.save(opt["out"]); print(opt["out"], sheet.size)
else:
    out = [np.zeros((S * 8, S * 8, 3), "u1") for _ in range(3)]; index = []
    for i, (name, family, _) in enumerate(ROWS):
        got = cell(i)
        if got is None: print("missing", i); continue
        for o, g in zip(out, got): o[(i // 8) * S:(i // 8 + 1) * S, (i % 8) * S:(i % 8 + 1) * S] = g
        lum = got[0][got[2][..., 0] > 200]; index.append({"cell": i, "name": name, "family": family, "paint": round(float(got[2][..., 0].mean() / 255), 3), "meanGrey": round(float(lum.mean()), 1) if len(lum) else None})
    out[2] = (np.round(out[2] / 255. * 15) * 17).astype("u1"); total = 0
    for o, name, how in zip(out, "cnm", ({"quality": 84, "method": 6, "use_sharp_yuv": True}, {"quality": 88, "method": 6, "use_sharp_yuv": True}, {"lossless": True, "quality": 100, "method": 6})):
        f = f"{TEX}/walls-{name}.webp"; Image.fromarray(o).save(f, **how); back = np.asarray(Image.open(f).convert("RGB")).astype(int); e = np.abs(back - o).mean((0, 1)); total += os.path.getsize(f); print(f, os.path.getsize(f) // 1024, "KB, mean error", np.round(e, 2))
    print("total", total // 1024, "KB"); json.dump(index, open("tmp/walls/index.json", "w"), indent=1)
