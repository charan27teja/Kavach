# Building kit for the wall pictures. Runs inside Blender (see bake.py).
# Coordinates: x to the right 0..3 m, z up 0..3.1 m, d out of the wall towards the viewer (0 = wall face).
import math, random
import bpy, bmesh
from mathutils import Vector
from mathutils.geometry import tessellate_polygon

W, H = 3.0, 3.1
OUT = 1.4                      # everything that runs through goes this far past the cell
SRC = "tmp/walls/src/"
lin = lambda v: ((v / 255) / 12.92) if v / 255 <= .04045 else ((v / 255 + .055) / 1.055) ** 2.4
washed = lambda c, k=.52: tuple(v * (1 - k) + (.3 * c[0] + .59 * c[1] + .11 * c[2]) * k * .55 + 168 * k * .45 for v in c)      # sun-bleached cloth
CLEAN = 230                    # grey that means "exactly the paint of the building"


class Kit:
    def __init__(self, seed):
        self.r = random.Random(seed * 7919 + 13)
        self.parts, self.mats = {}, {}

    # ---- materials ------------------------------------------------------------------------------
    def m(self, c=(CLEAN,) * 3, paint=0, gloss=0, metal=0, vary=.05, size=.5, bump=0., tex=None, metres=1., keep=0.,
          dirt=1., see=0., glow=0., amb=0., turn=False, stretch=(1, 1), shift=(0, 0)):
        key = (tuple(c), paint, gloss, metal, vary, size, bump, tex, metres, keep, dirt, see, glow, amb, turn, stretch, shift)
        if key not in self.mats:
            self.mats[key] = self._make(len(self.mats), *key)
        return key

    def paint(self, k=1., **o):
        """Building paint; k < 1 is a darker shade of the same paint."""
        g = CLEAN * k
        return self.m((g, g, g), paint=1, **{"vary": .035, "size": .35, "bump": .35, **o})

    def _make(self, i, c, paint, gloss, metal, vary, size, bump, tex, metres, keep, dirt, see, glow, amb, turn, stretch, shift):
        mat = bpy.data.materials.new(f"m{i}")
        mat.use_nodes = True
        t = mat.node_tree
        t.nodes.clear()
        N, L = t.nodes.new, t.links.new
        geo = N("ShaderNodeNewGeometry")
        sep = N("ShaderNodeSeparateXYZ"); L(geo.outputs["Position"], sep.inputs[0])

        def math_(op, a, b=None):
            n = N("ShaderNodeMath"); n.operation = op
            for k, v in enumerate((a, b)):
                if v is None: continue
                if isinstance(v, (int, float)): n.inputs[k].default_value = v
                else: L(v, n.inputs[k])
            return n.outputs[0]

        def rgb(v):
            n = N("ShaderNodeRGB"); n.outputs[0].default_value = (*v, 1); return n.outputs[0]

        def mul(a, b, f=1.):
            n = N("ShaderNodeMix"); n.data_type = "RGBA"; n.blend_type = "MULTIPLY"; n.inputs[0].default_value = f
            cs = [s for s in n.inputs if s.type == "RGBA"]
            L(a, cs[0]); L(b, cs[1])
            return next(s for s in n.outputs if s.type == "RGBA")

        col = rgb([lin(v) for v in c])
        height = None
        if tex:
            uv = N("ShaderNodeCombineXYZ")
            side = math_("ADD", sep.outputs[0], math_("MULTIPLY", sep.outputs[1], .83))
            a, b = (sep.outputs[2], side) if turn else (side, sep.outputs[2])
            L(math_("ADD", math_("DIVIDE", a, metres * stretch[0]), shift[0]), uv.inputs[0])
            L(math_("ADD", math_("DIVIDE", b, metres * stretch[1]), shift[1]), uv.inputs[1])

            def image(kind, data):
                n = N("ShaderNodeTexImage"); n.image = bpy.data.images.load(bpy.path.abspath("//") + "" if 0 else ROOT + SRC + f"{tex}-{kind}.jpg", check_existing=True)
                if data: n.image.colorspace_settings.name = "Non-Color"
                L(uv.outputs[0], n.inputs[0]); return n
            im = image("Diffuse", False)
            # keep 0 = the scan with the colour as a tint, keep 1 = only its light and dark
            if keep:
                bw = N("ShaderNodeRGBToBW"); L(im.outputs[0], bw.inputs[0])
                g = N("ShaderNodeCombineColor")
                for k in range(3): L(math_("MULTIPLY", bw.outputs[0], keep), g.inputs[k])
                col = mul(col, g.outputs[0])
            else:
                col = mul(col, im.outputs[0])
            height = image("Displacement", True).outputs[0]
        if vary:
            n = N("ShaderNodeTexNoise"); n.inputs["Scale"].default_value = 1 / size; n.inputs["Detail"].default_value = 5
            n.inputs["Roughness"].default_value = .62
            L(geo.outputs["Position"], n.inputs["Vector"])
            f = math_("ADD", math_("MULTIPLY", n.outputs[0], vary * 3), 1 - vary * 1.5)
            g = N("ShaderNodeCombineColor")
            for k in range(3): L(f, g.inputs[k])
            col = mul(col, g.outputs[0])
        bevel = N("ShaderNodeBevel"); bevel.samples = 4; bevel.inputs[0].default_value = .012
        normal = bevel.outputs[0]
        if bump:
            if height is None:
                n = N("ShaderNodeTexNoise"); n.inputs["Scale"].default_value = 34; n.inputs["Detail"].default_value = 4
                L(geo.outputs["Position"], n.inputs["Vector"]); height = n.outputs[0]; dist = .006
            else: dist = .03
            b = N("ShaderNodeBump"); b.inputs["Strength"].default_value = bump; b.inputs["Distance"].default_value = dist
            L(height, b.inputs["Height"]); L(normal, b.inputs["Normal"]); normal = b.outputs[0]
        out = N("ShaderNodeOutputMaterial")
        if glow:
            e = N("ShaderNodeEmission"); L(col, e.inputs[0]); e.inputs[1].default_value = glow; surf = e.outputs[0]
        else:
            d = N("ShaderNodeBsdfDiffuse"); L(col, d.inputs[0]); L(normal, d.inputs["Normal"]); surf = d.outputs[0]
        if amb:                                          # light of the room itself
            e = N("ShaderNodeEmission"); L(col, e.inputs[0]); e.inputs[1].default_value = amb
            q = N("ShaderNodeAddShader"); L(surf, q.inputs[0]); L(e.outputs[0], q.inputs[1]); surf = q.outputs[0]
        if see:
            tr = N("ShaderNodeBsdfTransparent"); L(mul(rgb((1, 1, 1)), col, .35), tr.inputs[0])
            mx = N("ShaderNodeMixShader"); mx.inputs[0].default_value = see
            L(surf, mx.inputs[1]); L(tr.outputs[0], mx.inputs[2]); surf = mx.outputs[0]
        L(surf, out.inputs[0])

        def aov(name, r, g, b_):
            n = N("ShaderNodeOutputAOV"); n.aov_name = name
            q = N("ShaderNodeCombineColor")
            for k, v in enumerate((r, g, b_)):
                if isinstance(v, (int, float)): q.inputs[k].default_value = v
                else: L(v, q.inputs[k])
            L(q.outputs[0], n.inputs["Color"])
        aov("mask", paint, gloss / 255, metal)
        s = N("ShaderNodeSeparateXYZ"); L(normal, s.inputs[0])
        aov("nrm", math_("ADD", math_("MULTIPLY", s.outputs[0], .5), .5), math_("ADD", math_("MULTIPLY", s.outputs[2], .5), .5),
            math_("ADD", math_("MULTIPLY", s.outputs[1], -.5), .5))
        aov("aux", math_("ADD", math_("MULTIPLY", sep.outputs[1], -.1), .5), dirt, 1 if .44 < metal < .59 and dirt > .8 else 0)
        return mat

    # ---- shapes ---------------------------------------------------------------------------------
    def add(self, m, pts, faces, smooth=False):
        p = self.parts.setdefault((m, smooth), ([], []))
        n = len(p[0])                                    # nothing stands out more than 0.35 m: steep views stretch it
        far = lambda d: d if d < .2 else .2 + .15 * (1 - math.exp(-(d - .2) / .2))
        p[0].extend((x, -far(d), z) for x, z, d in pts)
        p[1].extend([n + i for i in f] for f in faces)

    def box(self, x0, x1, z0, z1, d0, d1, m):
        e = self.r.random() * .0014; x0, x1, z0, z1, d0, d1 = x0 - e, x1 + e, z0 - e, z1 + e, d0 - e, d1 + e      # no two faces in one plane
        p = [(x, z, d) for d in (d0, d1) for z in (z0, z1) for x in (x0, x1)]
        self.add(m, p, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)])

    def slat(self, x0, x1, z, d, deep, thick, angle, m):
        c, s = math.cos(angle), math.sin(angle)
        q = [(a * c - b * s, a * s + b * c) for a, b in ((-deep / 2, -thick / 2), (deep / 2, -thick / 2), (deep / 2, thick / 2), (-deep / 2, thick / 2))]
        p = [(x, z + v, d + u) for x in (x0, x1) for u, v in q]
        self.add(m, p, [(0, 1, 2, 3), (4, 7, 6, 5), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)])

    def poly(self, pts, d0, d1, m, holes=()):
        rings = [list(pts), *[list(h) for h in holes]]
        flat = [p for r in rings for p in r]
        tri = tessellate_polygon([[Vector((x, z, 0)) for x, z in r] for r in rings])
        n = len(flat)
        v = [(x, z, d1) for x, z in flat] + [(x, z, d0) for x, z in flat]
        f = [tuple(t) for t in tri] + [tuple(n + i for i in reversed(t)) for t in tri]
        k = 0
        for r in rings:
            for i in range(len(r)):
                a, b = k + i, k + (i + 1) % len(r)
                f.append((a, b, n + b, n + a))
            k += len(r)
        self.add(m, v, f)

    def rod(self, a, b, r, m, n=8, r2=None):
        a, b = Vector(a), Vector(b)
        ax = (b - a).normalized()
        u = ax.cross(Vector((0, 0, 1)) if abs(ax.z) < .9 else Vector((1, 0, 0))).normalized()
        w = ax.cross(u)
        r2 = r if r2 is None else r2
        p = []
        for c, q in ((a, r), (b, r2)):
            for i in range(n):
                t = 2 * math.pi * i / n
                p.append(tuple(c + u * (q * math.cos(t)) + w * (q * math.sin(t))))
        f = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
        self.add(m, p, f + [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))], smooth=n > 6)

    def path(self, pts, r, m, n=8):
        for a, b in zip(pts, pts[1:]): self.rod(a, b, r, m, n)
        for p in pts[1:-1]: self.ball(p, (r * 1.02,) * 3, m, 6, 5)

    def ring(self, x, z, d, R, r, m, n=28, k=6, sx=1., sz=1., a0=0., a1=2 * math.pi):
        full = abs(a1 - a0 - 2 * math.pi) < 1e-6
        rows = n if full else n + 1
        p = []
        for i in range(rows):
            t = a0 + (a1 - a0) * i / n
            for j in range(k):
                q = 2 * math.pi * j / k
                rr = R + r * math.cos(q)
                p.append((x + sx * rr * math.cos(t), z + sz * rr * math.sin(t), d + r * math.sin(q)))
        f = [(i * k + j, i * k + (j + 1) % k, ((i + 1) % rows) * k + (j + 1) % k, ((i + 1) % rows) * k + j) for i in range(n) for j in range(k)]
        self.add(m, p, f, smooth=True)

    def ball(self, c, r, m, n=12, k=8):
        p = [(c[0] + r[0] * math.sin(math.pi * j / k) * math.cos(2 * math.pi * i / n), c[1] + r[1] * math.cos(math.pi * j / k),
              c[2] + r[2] * math.sin(math.pi * j / k) * math.sin(2 * math.pi * i / n)) for j in range(k + 1) for i in range(n)]
        self.add(m, p, [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(k) for i in range(n)], smooth=True)

    def sheet(self, fn, m, nu=24, nv=12):
        p = [fn(i / nu, j / nv) for j in range(nv + 1) for i in range(nu + 1)]
        w = nu + 1
        self.add(m, p, [(j * w + i, j * w + i + 1, (j + 1) * w + i + 1, (j + 1) * w + i) for j in range(nv) for i in range(nu)], smooth=True)

    # ---- parts of buildings ---------------------------------------------------------------------
    rect = staticmethod(lambda x0, x1, z0, z1: [(x0, z0), (x1, z0), (x1, z1), (x0, z1)])

    @staticmethod
    def arch(x0, x1, z0, z1, rise=None, n=18):
        """Opening with a round or flat arch; z1 is the crown."""
        a = (x1 - x0) / 2; rise = a if rise is None else rise; c = (x0 + x1) / 2; s = z1 - rise
        return [(x0, z0), (x1, z0)] + [(c + a * math.cos(math.pi * i / n), s + rise * math.sin(math.pi * i / n)) for i in range(n + 1)]

    @staticmethod
    def circle(x, z, r, n=36, rz=None):
        return [(x + r * math.cos(2 * math.pi * i / n), z + (rz or r) * math.sin(2 * math.pi * i / n)) for i in range(n)]

    def wall(self, holes=(), m=None, t=.24, d=0., x=(-OUT, W + OUT), z=(-OUT, H + OUT)):
        self.poly(self.rect(x[0], x[1], z[0], z[1]), d - t, d, m or self.paint(), holes)

    def band(self, z0, z1, d, m=None, x=(-OUT, W + OUT)):
        for s in (-1, 0, 1):
            if z1 + s * H > -OUT and z0 + s * H < H + OUT: self.box(x[0], x[1], z0 + s * H, z1 + s * H, -.02, d, m or self.paint())

    def room(self, x0, x1, z0, z1, deep=2.4, tone=(150, 138, 120), start=-.25, wide=.5, lamp=False, floor=None):
        w = self.m(tone, vary=.08, amb=.12); a, b, c, e = x0 - wide, x1 + wide, max(z0 - .9, .02) if z0 > .3 else z0, max(z1 + .25, min(2.8, z1 + .4))
        self.box(a, b, c, e, start - deep - .05, start - deep, w)
        self.box(a - .05, a, c, e, start - deep, start, w); self.box(b, b + .05, c, e, start - deep, start, w)
        self.box(a, b, c - .05, c, start - deep, start, self.m(floor or [v * .62 for v in tone], amb=.07)); self.box(a, b, e, e + .05, start - deep, start, self.m((205, 202, 194), amb=.09))
        if lamp: self.box((x0 + x1) / 2 - .55, (x0 + x1) / 2 + .55, e - .16, e - .11, start - deep + .02, start - deep + .08, self.m((255, 250, 238), glow=5 if lamp is True else lamp))

    def glass(self, x0, x1, z0, z1, d, tint=(40, 48, 52), see=.7, m=None):
        self.box(x0, x1, z0, z1, d - .006, d, m or self.m(tint, gloss=255, vary=.1, size=.8, dirt=.25, see=see))

    def frame(self, x0, x1, z0, z1, w, d0, d1, m):
        self.box(x0, x1, z0, z0 + w, d0, d1, m); self.box(x0, x1, z1 - w, z1, d0, d1, m)
        self.box(x0, x0 + w, z0 + w, z1 - w, d0, d1, m); self.box(x1 - w, x1, z0 + w, z1 - w, d0, d1, m)

    def curtain(self, x0, x1, z0, z1, d, c, folds=None, stripe=None):
        c, stripe = washed(c, .35), stripe and washed(stripe, .35)
        n = folds or max(3, round((x1 - x0) * 11)); a = self.r.random() * 6; mt = self.m(c, vary=.12, size=.25, amb=.3)
        self.sheet(lambda u, v: (x0 + (x1 - x0) * u, z0 + (z1 - z0) * v, d + .035 * math.sin(a + u * n * 2 * math.pi) * (1.1 - .4 * v) + .01 * math.sin(9 * u + 5 * v)), mt, n * 6, 6)
        if stripe:
            for k in range(3):
                z = z0 + (z1 - z0) * (.12 + .3 * k); s = self.m(stripe, vary=.1)
                self.sheet(lambda u, v: (x0 + (x1 - x0) * u, z + .05 * v, d + .008 + .035 * math.sin(a + u * n * 2 * math.pi) * (1.1 - .4 * (.12 + .3 * k))), s, n * 6, 1)

    def cloth(self, x0, x1, top, low, d, c, stripe=None, sway=.03, hem=True):
        c, stripe = washed(c), stripe and washed(stripe)
        a = self.r.random() * 6; n = max(1.5, (x1 - x0) * 3.5); slant = self.r.uniform(-.03, .03)
        f = lambda u, v, o=0.: (x0 + (x1 - x0) * u + .012 * math.sin(7 * v + a), top + (low - top) * v + slant * u * v - .012 * math.sin(math.pi * u), d + o + sway * v * math.sin(a + u * n * 2 * math.pi) + .012)
        self.sheet(f, self.m(c, vary=.1, size=.3, dirt=.3), 20, 10)
        if stripe:
            s = self.m(stripe, vary=.08, dirt=.3)
            for p, q in ((.86, .93), (.06, .1), (.45, .5)): self.sheet(lambda u, v: f(u, p + (q - p) * v, .004), s, 20, 2)

    def rail(self, x0, x1, z0, z1, d, m, gap=.12, r=.011, top=.022, mids=0):
        self.rod((x0, z1, d), (x1, z1, d), top, m); self.rod((x0, z0 + .06, d), (x1, z0 + .06, d), r * 1.3, m)
        n = max(2, round((x1 - x0) / gap))
        for i in range(n + 1):
            x = x0 + (x1 - x0) * i / n
            self.rod((x, z0, d), (x, z1, d), top * .8 if i in (0, n) else r, m, 6)
        for k in range(mids): self.rod((x0, z0 + (z1 - z0) * (k + 1) / (mids + 1), d), (x1, z0 + (z1 - z0) * (k + 1) / (mids + 1), d), r, m, 6)

    def grille(self, x0, x1, z0, z1, d, m, nx, nz, r=.009, kind=""):
        self.frame(x0, x1, z0, z1, .025, d - .012, d + .012, m)
        for i in range(1, nx): x = x0 + (x1 - x0) * i / nx; self.rod((x, z0, d), (x, z1, d), r, m, 6)
        for i in range(1, nz): z = z0 + (z1 - z0) * i / nz; self.rod((x0, z, d + .008), (x1, z, d + .008), r, m, 6)
        if kind == "loops":
            s = (x1 - x0) / nx
            for i in range(0, nx): self.ring(x0 + s * (i + .5), z0 + (z1 - z0) * .5, d + .01, s * .36, r * .8, m, 16, 5)
        if kind == "diamond":
            for i in range(0, nx, 2):
                a, b = x0 + (x1 - x0) * i / nx, x0 + (x1 - x0) * min(nx, i + 2) / nx
                for s0, s1 in ((z0, (z0 + z1) / 2), ((z0 + z1) / 2, z1)):
                    c = (a + b) / 2; h = (s0 + s1) / 2
                    for p, q in (((a, h), (c, s1)), ((c, s1), (b, h)), ((b, h), (c, s0)), ((c, s0), (a, h))): self.rod((*p, d + .012), (*q, d + .012), r, m, 5)

    def shade(self, x0, x1, z, m=None, out=.45, th=.075, lip=.05):
        """Concrete sunshade (chajja) with a small drop at the front."""
        m = m or self.paint(.91)
        p = [(-.02, z + th + .05), (out, z + th), (out, z - lip), (out - .05, z - lip), (out - .05, z), (-.02, z)]
        self.add(m, [(x, b, a) for x in (x0, x1) for a, b in p],
                 [(0, 1, 2, 3, 4, 5), (11, 10, 9, 8, 7, 6), *[(i, i + 6, (i + 1) % 6 + 6, (i + 1) % 6) for i in range(6)]])

    def ac(self, x, z, d=.05, w=.8, h=.56, c=(214, 211, 200)):
        r = self.r; b = self.m(c, gloss=70, vary=.09, dirt=1); k = self.m((34, 35, 36), vary=.1); s = self.m((96, 92, 86), gloss=60, metal=.6)
        for q in (x + .1, x + w - .1): self.box(q - .02, q + .02, z - .05, z, -.01, d + .34, s); self.rod((q, z - .3, 0), (q, z - .04, d + .3), .013, s, 6)
        fx, fz, R = x + h * .52, z + h * .5, h * .41
        self.poly(self.rect(x, x + w, z, z + h), d, d + .3, b, [self.circle(fx, fz, R)])
        self.box(x + .01, x + w - .01, z + .01, z + h - .01, d + .02, d + .16, k)
        for i in range(5): self.ring(fx, fz, d + .3, R * (.25 + .19 * i), .006, b, 24, 4)
        for i in range(8): t = math.pi * i / 4; self.rod((fx, fz, d + .3), (fx + R * math.cos(t), fz + R * math.sin(t), d + .3), .005, b, 4)
        for i in range(5):
            t = 2 * math.pi * i / 5
            self.poly([(fx, fz), (fx + R * .85 * math.cos(t), fz + R * .85 * math.sin(t)), (fx + R * .85 * math.cos(t + .7), fz + R * .85 * math.sin(t + .7))], d + .18, d + .19, self.m((70, 72, 74)))
        self.box(x + w - .2, x + w - .05, z + .07, z + h - .1, d + .3, d + .304, self.m([v * .9 for v in c], gloss=60))
        self.box(x + w - .19, x + w - .06, z + h - .16, z + h - .11, d + .3, d + .306, self.m((66, 92, 128), gloss=90))

    def pipe(self, x, z0, z1, r=.055, m=None, d=None, clips=(.6, 2.2)):
        m = m or self.m((178, 178, 172), gloss=60, vary=.08); d = d or r + .03
        self.rod((x, z0, d), (x, z1, d), r, m, 14)
        for z in clips:
            if z0 < z < z1: self.rod((x, z - .025, d), (x, z + .025, d), r * 1.22, m, 14); self.box(x - r * 1.7, x + r * 1.7, z - .012, z + .012, 0, d, self.m((92, 86, 80), gloss=60, metal=.5))
        for z in (z0 + 1.42,):
            if z < z1: self.rod((x, z, d), (x, z + .11, d), r * 1.16, m, 14)

    def plant(self, x, z, d, s=.35, c=(62, 96, 40), pot=(150, 82, 56), tall=1., hang=False):
        r = self.r
        if pot: self.rod((x, z, d), (x, z + s * .42, d), s * .2, self.m(pot, vary=.1), 14, s * .28)
        ms = [self.m([v * k for v in c], vary=.15, size=.1, gloss=40, dirt=.3) for k in (.62, .85, 1.1, 1.35)]
        for i in range(int(70 * tall)):
            a, q = r.uniform(0, 6.283), r.random() ** .6
            up = r.uniform(.35, 1.25 * tall + .35) if not hang else r.uniform(-1.1, .6)
            p = Vector((x + math.cos(a) * q * s * .55, z + s * up, d + math.sin(a) * q * s * .5))
            v = Vector((math.cos(a) + r.uniform(-.4, .4), r.uniform(-.5, .8), math.sin(a) * .8 + .3)).normalized() * s * r.uniform(.16, .3)
            w = v.cross(Vector((r.uniform(-1, 1), r.uniform(-1, 1), 1))).normalized() * s * .06
            self.add(ms[min(3, int(r.random() * 3 + (.9 if up > .8 else 0)))], [tuple(p), tuple(p + v * .5 + w), tuple(p + v), tuple(p + v * .5 - w)], [(0, 1, 2, 3)])

    def arc(self, x, z, R, t, a0, a1, d, m, n=14, rz=1.):
        p = [(x + q * math.cos(a0 + (a1 - a0) * i / n), z + rz * q * math.sin(a0 + (a1 - a0) * i / n)) for q, o in ((R, range(n + 1)), (R - t, range(n, -1, -1))) for i in o]
        self.poly(p, d, d + .006, m)

    def blob(self, x, z, rx, rz, d, m, rough=.22, n=60):
        """Uneven patch, such as a cement repair."""
        q = [(self.r.uniform(0, 6.28), k, self.r.uniform(.3, 1) / k) for k in (2, 3, 4, 5, 7, 9, 13, 19)]
        f = lambda t: 1 + rough * sum(a * math.sin(k * t + o) for o, k, a in q)
        self.poly([(x + rx * f(2 * math.pi * i / n) * math.cos(2 * math.pi * i / n), z + rz * f(2 * math.pi * i / n) * math.sin(2 * math.pi * i / n)) for i in range(n)], -.01, d, m)

    def letters(self, x0, x1, z, h, d, m, small=False):
        """Marks that look like writing from afar and cannot be read."""
        r = self.r; x = x0; t = h * .15; e = d + .006
        while x < x1 - h * .5:
            w = h * r.uniform(.42, .7); c = x + w / 2; k = r.randrange(5); a = r.uniform(0, 6.28); R = w * .5
            if x + w > x1: break
            z0 = z + R + h * .08
            if k == 0: self.arc(c, z0, R, t, a, a + 5.0, d, m)
            elif k == 1: self.arc(c - R * .35, z0, R * .7, t, 1.2, 5.6, d, m); self.arc(c + R * .45, z0 + R * .2, R * .6, t, -2.4, 2.2, d, m)
            elif k == 2: self.arc(c, z0, R, t, 2.8, 7.0, d, m); self.poly(self.circle(c, z0, t * .8, 10), d, e, m)
            elif k == 3: self.arc(c, z0 + R * .3, R * .8, t, -.6, 3.9, d, m); self.arc(c + R * .2, z + R * .35, R * .5, t, 2.6, 6.6, d, m)
            else: self.arc(c, z0, R, t, -1.4, 3.4, d, m); self.poly([(c - R, z0 - t * .5), (c + R * .3, z0 - t * .5), (c + R * .3, z0 + t * .5), (c - R, z0 + t * .5)], d, e, m)
            if r.random() < .7: y = z + h * .86; self.poly([(c - R * .5, y), (c - R * .1, y - t * .7), (c + R * .8, y + t * 1.1), (c + R * .8, y + t * 2), (c - R * .1, y + t * .4), (c - R * .5, y + t)], d, e, m)
            x += w + h * (.1 if r.random() > .17 else .42)

    def sign(self, c, ink, x0=.1, x1=2.9, z0=2.38, z1=3.0, d=.16, second=None, trim=(60, 60, 62), logo=None, lamps=False):
        self.box(x0, x1, z0, z1, .0, d, self.m(c, gloss=95, vary=.05, dirt=.7))
        self.frame(x0, x1, z0, z1, .03, d - .02, d + .012, self.m(trim, gloss=100, metal=.4))
        k = self.m(ink, gloss=90, vary=.03, dirt=.6); a, b, h = x0 + .14, x1 - .14, z1 - z0
        if logo:
            self.poly(self.circle(a + h * .3, z0 + h * .5, h * .3, 28), d, d + .006, self.m(logo, gloss=90)); self.poly(self.circle(a + h * .3, z0 + h * .5, h * .15, 20), d, d + .01, self.m(c, gloss=90)); a += h * .8
        if second:
            self.letters(a, a + (b - a) * self.r.uniform(.75, .98), z0 + h * .44, h * .4, d, k); self.box(a, b, z0 + h * .1, z0 + h * .33, d, d + .004, self.m(second, gloss=90))
            self.letters(a + .06, b - .1, z0 + h * .15, h * .13, d + .004, self.m(c, gloss=90))
        else: self.letters(a, a + (b - a) * self.r.uniform(.72, .95), z0 + h * .36, h * .42, d, k); self.letters(a, a + (b - a) * .7, z0 + h * .13, h * .13, d, k)
        if lamps:
            s = self.m((70, 70, 72), gloss=120, metal=.6)
            for x in (x0 + .4, (x0 + x1) / 2, x1 - .4): self.rod((x, z1, .05), (x, z1 + .04, d + .3), .012, s, 6); self.ball((x, z1 + .01, d + .32), (.05, .04, .07), s, 8, 6)

    def roller(self, x0, x1, z0, z1, d, c, box=True, dirt=1., rust=False):
        """Rolling shutter: a corrugated steel curtain in side rails."""
        m = self.m(c, gloss=110, metal=.55, vary=.09, size=.4, dirt=dirt); n = round((z1 - z0) / .078); q = 6
        prof = []
        for i in range(n):
            for j in range(q):
                t = j / q; prof.append((z0 + (i + t) * (z1 - z0) / n, d + .017 * math.sin(math.pi * min(1, t / .78)) if t < .78 else d - .004))
        prof.append((z1, d)); k = len(prof)
        self.add(m, [(x, z, e) for x in (x0, x1) for z, e in prof], [(i, i + k, i + k + 1, i + 1) for i in range(k - 1)])
        s = self.m([v * .7 for v in c], gloss=100, metal=.5)
        self.box(x0 - .02, x0 + .05, z0, z1, d - .03, d + .05, s); self.box(x1 - .05, x1 + .02, z0, z1, d - .03, d + .05, s)
        self.box(x0, x1, z0, z0 + .085, d - .01, d + .035, s)
        for x in (x0 + (x1 - x0) * .25, x0 + (x1 - x0) * .75): self.box(x - .06, x + .06, z0 + .02, z0 + .06, d + .035, d + .06, self.m((40, 40, 42), gloss=90, metal=.5))
        if box: self.box(x0 - .03, x1 + .03, z1 - .02, z1 + .3, d - .3, d + .02, s)

    def shelf(self, x0, x1, z0, z1, d, rows, cols=None, tall=.75, c=None, deep=.3):
        """Shop shelves full of goods in many colours."""
        r = self.r; f = self.m((168, 160, 146), vary=.1); h = (z1 - z0) / rows
        self.box(x0, x1, z0, z1, d - deep - .02, d - deep, self.m((120, 112, 102)))
        pal = c or [(196, 52, 44), (232, 178, 48), (52, 104, 168), (226, 222, 210), (58, 130, 78), (214, 110, 46), (118, 56, 110), (240, 240, 236), (36, 44, 58), (190, 150, 110), (226, 96, 128), (90, 170, 190)]
        for k in range(rows + 1): self.box(x0, x1, z0 + h * k - .012, z0 + h * k + .012, d - deep, d, f)
        for k in range(rows):
            x = x0 + .01; z = z0 + h * k + .012
            while x < x1 - .05:
                kind = r.random(); q = r.choice(pal); n = r.randint(1, 5); w = r.uniform(.05, .1) if kind < .75 else r.uniform(.12, .24); g = h * r.uniform(tall * .45, tall); o = r.choice(pal)
                for _ in range(n if w < .11 else 1):
                    if x + w > x1: break
                    a, b = d - r.uniform(.14, .2), d - r.uniform(.03, .07); mt = self.m([v * r.choice((.9, 1.)) for v in q], gloss=60, vary=.16, size=.05, dirt=.3)
                    if kind < .32: self.rod((x + w / 2, z, b - w / 2), (x + w / 2, z + g * .8, b - w / 2), w * .46, mt, 8); self.rod((x + w / 2, z + g * .8, b - w / 2), (x + w / 2, z + g, b - w / 2), w * .26, self.m(o, gloss=60), 7)
                    else:
                        self.box(x, x + w * .95, z, z + g, a, b, mt)
                        if kind > .5: self.box(x + w * .06, x + w * .88, z + g * .3, z + g * .62, b, b + .003, self.m(o, vary=.1, gloss=60, dirt=.3))
                    x += w
                x += r.choice((0, .01, .02, .07))

    def louvre(self, x0, x1, z0, z1, d, c, frame=.055, step=.06, mid=True):
        m = self.m(c, gloss=70, vary=.12, size=.2, dirt=.8); self.frame(x0, x1, z0, z1, frame, d - .02, d + .02, m)
        zs = [(z0 + frame, (z0 + z1) / 2 - frame / 2), ((z0 + z1) / 2 + frame / 2, z1 - frame)] if mid else [(z0 + frame, z1 - frame)]
        if mid: self.box(x0, x1, (z0 + z1) / 2 - frame / 2, (z0 + z1) / 2 + frame / 2, d - .02, d + .02, m)
        for a, b in zs:
            n = int((b - a) / step)
            for i in range(n): self.slat(x0 + frame * .8, x1 - frame * .8, a + (i + .5) * (b - a) / n, d - .002, .055, .01, -.75, m)
        self.box(x0 + .01, x1 - .01, z0 + .01, z1 - .01, d - .032, d - .028, self.m([v * .35 for v in c]))

    def door(self, x0, x1, z0, z1, d, c, panels=(2, 3), wood=False, handle=True):
        m = self.m([min(255, v * 1.5) for v in c], tex="wood_shutter", metres=1., keep=2.2, gloss=60, vary=.05, bump=.3) if wood else self.m(c, gloss=80, vary=.09, size=.25)
        self.box(x0, x1, z0, z1, d - .04, d, m); nx, nz = panels; e = self.m([v * .72 for v in c], gloss=70)
        w, h = (x1 - x0) / nx, (z1 - z0) / nz
        for i in range(nx):
            for k in range(nz):
                a, b, p, q = x0 + w * i + .06, x0 + w * (i + 1) - .06, z0 + h * k + .07, z0 + h * (k + 1) - .07
                self.frame(a, b, p, q, .018, d, d + .012, m); self.box(a + .018, b - .018, p + .018, q - .018, d - .02, d + .002, e)
        if nx > 1: self.box((x0 + x1) / 2 - .006, (x0 + x1) / 2 + .006, z0, z1, d, d + .003, self.m((20, 18, 16)))
        if handle: self.rod((x0 + (x1 - x0) * (.52 if nx > 1 else .1), z0 + .95, d + .03), (x0 + (x1 - x0) * (.52 if nx > 1 else .1), z0 + 1.13, d + .03), .012, self.m((186, 158, 96), gloss=180, metal=1), 8)

    def surround(self, x0, x1, z0, z1, w, d, m, sill=.0):
        self.poly(self.rect(x0 - w, x1 + w, z0 - w, z1 + w), -.01, d, m, [self.rect(x0, x1, z0, z1)])
        if sill: self.box(x0 - w - .04, x1 + w + .04, z0 - w - .05, z0 - w, -.01, d + sill, m)

    def bulb(self, x, z, d=.12):
        s = self.m((58, 58, 60), gloss=100); self.box(x - .05, x + .05, z - .02, z + .08, -.01, .03, s); self.rod((x, z + .05, .02), (x, z + .07, d), .012, s, 6)
        self.ball((x, z, d), (.05, .065, .05), self.m((250, 246, 232), gloss=200, glow=.8), 12, 8)

    def finish(self):
        for (m, smooth), (v, f) in self.parts.items():
            me = bpy.data.meshes.new("p"); me.from_pydata(v, [], f)
            bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
            for q in bm.faces: q.smooth = smooth and len(q.verts) < 5
            bm.to_mesh(me); bm.free()
            me.materials.append(self.mats[m])
            bpy.context.scene.collection.objects.link(bpy.data.objects.new("p", me))


ROOT = ""
