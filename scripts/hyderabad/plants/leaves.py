"""Model sprays of leaves and render them flat, as the raw picture behind public/atlas/tex/leaves.webp.

blender -b --factory-startup -P scripts/hyderabad/plants/leaves.py -- tmp/plants/leaves-raw.png [samples]
tmp/geo/Scripts/python.exe -I scripts/hyderabad/plants/pack.py tmp/plants/leaves-raw.png public/atlas/tex/leaves.webp

The light comes evenly from the whole upper half, so the picture holds the colour of the leaves and the shade
between them, and no sun direction. The sheet, seen from above, 1024 x 1024 with the origin at the lower left:
  0,512 neem          512,512 mango
  0,0   small-leaved  512,0 mast tree (192 wide)  704,0 palm frond (192 wide)  896,0 bark (128 wide, by pack.py)
"""
import sys

import bpy
import numpy as np

out = sys.argv[sys.argv.index("--") + 1]
samples = int((sys.argv[sys.argv.index("--") + 2 :] or ["48"])[0])
rng = np.random.default_rng(7)
unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
UP = np.array([0.0, 0.0, 1.0])
leaves = []  # base, direction, face, length, width, bend, colour


def add(base, along, face, length, width, bend, colour):
    n = len(base)
    grow = lambda a, k: np.broadcast_to(np.asarray(a, float), (n, k) if k > 1 else (n,)).copy()
    leaves.append((grow(base, 3), unit(grow(along, 3)), grow(face, 3), grow(length, 1), grow(width, 1), grow(bend, 1), grow(colour, 3)))


def scatter(n):
    """Even directions over the upper half, a little below the rim too."""
    z = rng.uniform(-0.15, 1, n)
    a = rng.uniform(0, 2 * np.pi, n)
    r = np.sqrt(np.maximum(0, 1 - z * z))
    return np.stack([r * np.cos(a), r * np.sin(a), z], 1)


def lumps(cx, cy, count, radius, small, dome, lobes, seed):
    """Twig ends over a low dome with a ragged rim: middle, size, tone."""
    r = np.random.default_rng(seed)
    phase = r.uniform(0, 6.28, 3)
    i = np.arange(count) + 0.5
    a = i * 2.39996 + r.normal(0, 0.25, count)
    edge = 1 + lobes * (np.sin(3 * a + phase[0]) + 0.7 * np.sin(5 * a + phase[1]) + 0.5 * np.sin(8 * a + phase[2]))
    d = np.sqrt(i / count) * radius * np.where(i > count * 0.55, edge, 1)
    z = dome * (1 - (d / radius) ** 2) + r.normal(0, 0.05, count)
    return np.stack([cx + d * np.cos(a), cy + d * np.sin(a), z], 1), small * r.uniform(0.75, 1.3, count), r.uniform(0, 1, count)


def tones(n, base, young, share, wide=0.16):
    c = np.array(base) * (1 + rng.normal(0, wide, (n, 1)))
    k = rng.random((n, 1)) < share
    return np.clip(np.where(k, np.array(young) * (1 + rng.normal(0, 0.1, (n, 1))), c), 0.004, 1)


def pinnate(cx, cy, count, per, stalk, pairs, size, slim, colours, seed, radius=0.4, small=0.085, dome=0.2):
    """Neem and its kin: every leaf is a stalk with small leaflets in pairs."""
    middle, big, tone = lumps(cx, cy, count, radius, small, dome, 0.055, seed)
    for m, s, k in zip(middle, big, tone):
        d = scatter(per)
        base = m + d * s * rng.uniform(0.15, 0.75, (per, 1))
        along = unit(d + rng.normal(0, 0.35, (per, 3)) - UP * 0.15)
        face = unit(np.cross(along, np.cross(UP + d * 0.4, along)) + rng.normal(0, 0.2, (per, 3)))
        side = unit(np.cross(along, face))
        c = tones(per, *colours) * (0.86 + 0.28 * k)
        long = stalk * rng.uniform(0.75, 1.2, per)
        for j in range(pairs):
            t = (j + 0.6) / pairs
            for q in (-1, 1):
                p = base + along * (long * t)[:, None] - UP * (long * t * t * 0.35)[:, None]
                w = unit(side * q + along * 0.55 - UP * 0.18)
                add(p, w, face, size * (1.05 - 0.5 * abs(t - 0.45)), size * slim, 0.25, c)


def rosettes(cx, cy, count, per, size, slim, colours, seed, radius=0.4, small=0.08, dome=0.2, droop=0.3, loose=0.012):
    """Mango and fig: leaves sit in a whorl at the end of each twig."""
    middle, big, tone = lumps(cx, cy, count, radius, small, dome, 0.045, seed)
    for m, s, k in zip(middle, big, tone):
        for whorl in range(3):
            axis = unit(np.array([m[0] - cx, m[1] - cy, 0.32]) + rng.normal(0, 0.25, 3))
            foot = m + scatter(1)[0] * s * 0.8 * (whorl > 0)
            d = unit(scatter(per) + axis * 0.55)
            along = unit(d - UP * droop * rng.uniform(0.2, 1.2, (per, 1)))
            face = np.cross(along, np.cross(UP, along)) + rng.normal(0, 0.18, (per, 3))
            c = tones(per, *colours) * (0.84 + 0.32 * k)
            add(foot + d * loose * rng.uniform(0.3, 1.2, (per, 1)), along, face, size * rng.uniform(0.7, 1.15, per), size * slim * rng.uniform(0.85, 1.15, per), 0.5, c)


S = 512.0
# Colours are linear.
NEEM = ([0.052, 0.098, 0.022], [0.125, 0.185, 0.040], 0.10)
MANGO = ([0.036, 0.078, 0.021], [0.120, 0.165, 0.042], 0.07)
SMALL = ([0.070, 0.112, 0.024], [0.150, 0.195, 0.050], 0.12)
MAST = ([0.042, 0.094, 0.022], [0.115, 0.180, 0.040], 0.16)
PALM = ([0.066, 0.108, 0.028], [0.135, 0.165, 0.050], 0.12)
pinnate(256 / S, 768 / S, 58, 44, 0.082, 6, 0.030, 0.30, NEEM, 3, radius=0.365)
rosettes(768 / S, 768 / S, 64, 17, 0.074, 0.27, MANGO, 5, radius=0.37)
rosettes(256 / S, 256 / S, 120, 40, 0.031, 0.50, SMALL, 9, radius=0.385, small=0.085, droop=0.15, loose=0.045)
# Mast tree: a hanging curtain, long leaves pointing down in overlapping tiers.
x0, w = 512 / S, 192 / S
for i in range(1500):
    v = (i + 0.5) / 1500
    half = w / 2 * 0.80 * min(1, 0.45 + 2.2 * v, 0.35 + 2.4 * (1 - v)) * (1 + 0.10 * np.sin(v * 37) + 0.07 * np.sin(v * 71 + 1))
    q = rng.uniform(-1, 1)
    add([[x0 + w / 2 + q * half, 0.05 + v * 0.93, 0.10 * (1 - q * q) + 0.05 * v + rng.uniform(-0.03, 0.03)]], [[q * 0.42 + rng.normal(0, 0.16), -1, rng.normal(0.05, 0.16)]],
        [[q * 0.5 + rng.normal(0, 0.45), 0.2, 1]], rng.uniform(0.055, 0.088), rng.uniform(0.012, 0.017), 0.3, tones(1, *MAST, 0.2))
# Palm frond: base at the bottom, leaflets swept to the tip.
x0, w = 704 / S + 96 / S, 192 / S
n = 74
t = (np.arange(n) + 0.5) / n
for q in (-1, 1):
    reach = w * 0.485 * np.sin(np.minimum(1, 0.2 + t * 1.02) * 2.72) + 0.02
    base = np.stack([np.full(n, x0), 0.012 + 0.93 * t, 0.03 + rng.normal(0, 0.003, n)], 1)
    along = np.stack([np.full(n, q * 1.0), 0.55 + 0.7 * t + rng.normal(0, 0.07, n), rng.normal(-0.06, 0.05, n)], 1)
    face = np.stack([np.full(n, -q * 0.35), np.full(n, 0.0), np.ones(n)], 1) + rng.normal(0, 0.12, (n, 3))
    add(base, along, face, reach * rng.uniform(1.0, 1.18, n), 0.0125, 0.1, tones(n, *PALM))
add([[x0, 0.0, 0.034]], [[0, 1, 0]], [[0, 0, 1]], 0.97, 0.010, 0, [[0.10, 0.11, 0.035]])

b, d, f, l, wide, bend, col = (np.concatenate([x[i] for x in leaves]) for i in range(7))
side = unit(np.cross(d, f))
f = unit(np.cross(side, d))
L, W = l[:, None], wide[:, None]
fall = (bend[:, None] * L * 0.35) * f
rib = lambda t: b + d * L * t - fall * t * t
wing = lambda t, q, k: rib(t) + side * q * W * k + f * W * 0.22
v = np.stack([rib(0), wing(0.32, 1, 0.92), wing(0.68, 1, 0.74), rib(1), wing(0.68, -1, 0.74), wing(0.32, -1, 0.92), rib(0.5)], 1)
N = len(b)
at = np.arange(N)[:, None] * 7
faces = np.concatenate([at + [0, 1, 2, 6], at + [6, 2, 3, 3], at + [0, 6, 4, 5], at + [6, 3, 4, 4]])
quads = np.concatenate([faces[:N], faces[2 * N : 3 * N]])
tris = np.concatenate([faces[N : 2 * N, :3], faces[3 * N :, :3]])
print("leaves", N, "faces", len(quads) + len(tris))

bpy.ops.wm.read_factory_settings(use_empty=True)
mesh = bpy.data.meshes.new("leaves")
mesh.vertices.add(7 * N)
mesh.vertices.foreach_set("co", v.reshape(-1).astype(np.float32))
loops = np.concatenate([quads.reshape(-1), tris.reshape(-1)]).astype(np.int32)
mesh.loops.add(len(loops))
mesh.loops.foreach_set("vertex_index", loops)
starts = np.concatenate([np.arange(len(quads)) * 4, len(quads) * 4 + np.arange(len(tris)) * 3]).astype(np.int32)
mesh.polygons.add(len(starts))
mesh.polygons.foreach_set("loop_start", starts)
mesh.update(calc_edges=True)
paint = mesh.color_attributes.new("paint", "FLOAT_COLOR", "POINT")
rgba = np.ones((N, 7, 4), np.float32)
rgba[:, :, :3] = np.clip(col, 0, 1)[:, None]
rgba[:, 6, :3] *= 1.18  # the midrib
paint.data.foreach_set("color", rgba.reshape(-1))
thing = bpy.data.objects.new("leaves", mesh)
scene = bpy.context.scene
scene.collection.objects.link(thing)

m = bpy.data.materials.new("leaf")
m.use_nodes = True
t = m.node_tree
t.nodes.clear()
make = t.nodes.new
end, mix, front, through, attr = make("ShaderNodeOutputMaterial"), make("ShaderNodeMixShader"), make("ShaderNodeBsdfDiffuse"), make("ShaderNodeBsdfTranslucent"), make("ShaderNodeAttribute")
attr.attribute_name = "paint"
mix.inputs[0].default_value = 0.16
for a in (front, through):
    t.links.new(attr.outputs["Color"], a.inputs["Color"])
t.links.new(front.outputs[0], mix.inputs[1])
t.links.new(through.outputs[0], mix.inputs[2])
t.links.new(mix.outputs[0], end.inputs["Surface"])
mesh.materials.append(m)

world = bpy.data.worlds.new("sky")
world.use_nodes = True
scene.world = world
w = world.node_tree
bg = next(x for x in w.nodes if x.type == "BACKGROUND")
bg.inputs["Color"].default_value = (1, 1, 1, 1)
# Light from the upper half only: below the leaves lies the dark inside of the crown.
place, split, ramp = w.nodes.new("ShaderNodeTexCoord"), w.nodes.new("ShaderNodeSeparateXYZ"), w.nodes.new("ShaderNodeMapRange")
w.links.new(place.outputs["Generated"], split.inputs[0])
w.links.new(split.outputs["Z"], ramp.inputs["Value"])
ramp.inputs["From Min"].default_value, ramp.inputs["From Max"].default_value = -0.1, 0.9
ramp.inputs["To Min"].default_value, ramp.inputs["To Max"].default_value = 0.0, 2.0
w.links.new(ramp.outputs[0], bg.inputs["Strength"])

cam = bpy.data.cameras.new("top")
cam.type, cam.ortho_scale = "ORTHO", 2.0
eye = bpy.data.objects.new("top", cam)
eye.location = (1, 1, 5)
scene.collection.objects.link(eye)
scene.camera = eye
r = scene.render
r.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.cycles.samples = samples
scene.cycles.use_denoising = False
scene.cycles.max_bounces = 3
scene.cycles.filter_width = 1.1
r.threads_mode, r.threads = "FIXED", 6
r.resolution_x = r.resolution_y = 1024
r.film_transparent = True
scene.view_settings.view_transform = "Standard"
r.image_settings.file_format = "PNG"
r.image_settings.color_mode = "RGBA"
r.image_settings.color_depth = "16"
r.filepath = bpy.path.abspath(out) if out[1] == ":" else __import__("os").path.abspath(out)
bpy.ops.render.render(write_still=True)
