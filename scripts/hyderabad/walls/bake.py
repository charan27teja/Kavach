# Bakes the wall cells. Run from the repository root, in the background:
#   node tmp/turn.mjs heavy -- "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b --factory-startup \
#     -P scripts/hyderabad/walls/bake.py -- cells=0-7 res=512 spp=64
# Writes tmp/walls/raw/NN.npz; sheet.py ages the walls and packs the three pictures.
import os, sys, time
import bpy
import numpy as np
import OpenImageIO as oiio

HERE = os.path.dirname(os.path.abspath(__file__)).replace("\\", "/")
sys.path.insert(0, HERE)
import kit, cells
kit.ROOT = HERE[: -len("scripts/hyderabad/walls")]
opt = {"cells": "0-63", "res": "512", "spp": "64", "out": "tmp/walls/raw", **dict(a.split("=", 1) for a in sys.argv[sys.argv.index("--") + 1:])}
which = [i for part in opt["cells"].split(",") for a, _, b in [part.partition("-")] for i in range(int(a), int(b or a) + 1)]
out = kit.ROOT + opt["out"]; os.makedirs(out, exist_ok=True)
res, start = int(opt["res"]), time.time()

for i in which:
    t = time.time()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = "CYCLES"
    c = s.cycles
    c.device = "CPU"; c.samples = int(opt["spp"]); c.use_adaptive_sampling = False
    c.max_bounces = 8; c.diffuse_bounces = 2; c.transparent_max_bounces = 16; c.use_denoising = True; c.denoiser = "OPENIMAGEDENOISE"
    c.denoising_use_gpu = False; c.pixel_filter_type = "BLACKMAN_HARRIS"; c.filter_width = 1.3
    s.render.threads_mode = "FIXED"; s.render.threads = 6
    s.render.resolution_x = s.render.resolution_y = res; s.render.pixel_aspect_y = kit.H / kit.W
    s.render.image_settings.media_type = "MULTI_LAYER_IMAGE" if hasattr(s.render.image_settings, "media_type") else s.render.image_settings.media_type
    s.render.image_settings.file_format = "OPEN_EXR_MULTILAYER"; s.render.image_settings.color_depth = "16"
    vl = s.view_layers[0]; vl.pass_alpha_threshold = 0
    for n in ("mask", "nrm", "aux"): a = vl.aovs.add(); a.name = n; a.type = "COLOR"
    w = bpy.data.worlds.new("w"); s.world = w; w.use_nodes = True; nt = w.node_tree; nt.nodes.clear()
    # Even sky, a little brighter from above, so an open wall gets exactly 1.
    tc, sp, mm, bg, wo = (nt.nodes.new(n) for n in ("ShaderNodeTexCoord", "ShaderNodeSeparateXYZ", "ShaderNodeMath", "ShaderNodeBackground", "ShaderNodeOutputWorld"))
    mm.operation = "MULTIPLY_ADD"; mm.inputs[1].default_value = .65; mm.inputs[2].default_value = 1
    nt.links.new(tc.outputs["Generated"], sp.inputs[0]); nt.links.new(sp.outputs[2], mm.inputs[0]); nt.links.new(mm.outputs[0], bg.inputs[1]); nt.links.new(bg.outputs[0], wo.inputs[0])
    cam = bpy.data.objects.new("c", bpy.data.cameras.new("c")); s.collection.objects.link(cam); s.camera = cam
    cam.data.type = "ORTHO"; cam.data.sensor_fit = "HORIZONTAL"; cam.data.ortho_scale = kit.W; cam.data.clip_end = 60
    cam.location = (kit.W / 2, -20, kit.H / 2); cam.rotation_euler = (np.pi / 2, 0, 0)
    k = kit.Kit(i); cells.CELLS[i][2](k); k.finish()
    f = f"{out}/{i:02d}.exr"; s.render.filepath = f
    bpy.ops.render.render(write_still=True)
    im = oiio.ImageInput.open(f); sub, got = 0, {}
    while im.seek_subimage(sub, 0):
        sp_ = im.spec(); px = im.read_image(sub, 0, 0, sp_.nchannels, "float")
        for j, name in enumerate(sp_.channelnames): got[name] = px[:, :, j]
        sub += 1
    im.close()
    pick = lambda key: np.stack([next(v for q, v in got.items() if (key + ".") in q and q.endswith("." + ch)) for ch in "RGB"], -1)
    comb = "Combined"
    np.savez_compressed(f"{out}/{i:02d}.npz", c=pick(comb).astype("f2"), n=pick("nrm").astype("f2"), m=pick("mask").astype("f2"), a=pick("aux").astype("f2"))
    os.remove(f)
    print(f"cell {i} {cells.CELLS[i][0]} {time.time() - t:.1f}s", flush=True)
print(f"done {len(which)} in {time.time() - start:.0f}s")
