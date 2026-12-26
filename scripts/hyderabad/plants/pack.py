"""Finish the leaf sheet: carry the leaf colour under the clear pixels, add bark, save as WebP.

tmp/geo/Scripts/python.exe -I scripts/hyderabad/plants/pack.py raw.png out.webp
"""
import sys

import numpy as np
from PIL import Image

raw = Image.open(sys.argv[1]).convert("RGBA")
a = np.asarray(raw, float) / 255
colour, alpha = a[..., :3].copy(), a[..., 3].copy()
# A clear gutter keeps neighbours apart in the smaller copies.
for x0, x1, y0, y1 in [(0, 512, 0, 512), (512, 1024, 0, 512), (0, 512, 512, 1024), (512, 704, 512, 1024), (704, 896, 512, 1024)]:
    edge = np.zeros_like(alpha, bool)
    edge[y0:y1, x0:x1] = True
    edge[y0 + 4 : y1 - (4 if y1 < 1024 else 0), x0 + 4 : x1 - 4] = False
    alpha[edge] = 0


fx, fy = np.meshgrid(np.fft.rfftfreq(alpha.shape[1]), np.fft.fftfreq(alpha.shape[0]))


def blur(x, r):
    return np.fft.irfft2(np.fft.rfft2(x) * np.exp(-2 * (np.pi * r) ** 2 * (fx**2 + fy**2)), x.shape)


# Pull and push: every clear pixel takes the mean colour of the leaves around it, near ones first.
fill, known = np.zeros_like(colour), np.zeros_like(alpha)
solid = (alpha > 0.6).astype(float)
for r in (1.5, 4, 12, 40, 160):
    w = np.maximum(blur(solid, r), 0)
    c = np.stack([blur(colour[..., i] * solid, r) for i in range(3)], -1) / np.maximum(w, 1e-4)[..., None]
    k = np.clip(w * 12, 0, 1) * (1 - known)
    fill += c * k[..., None]
    known += k
fill += colour.reshape(-1, 3)[solid.reshape(-1) > 0].mean(0) * (1 - known)[..., None]
colour = colour * solid[..., None] + fill * (1 - solid)[..., None]

# Leaves in the sun are lighter than in this even light, the hollows between the twigs darker.
light = colour.mean(-1)
for x0, x1, y0, y1, gain in [(0, 512, 0, 512, 1.32), (512, 1024, 0, 512, 1.30), (0, 512, 512, 1024, 1.22), (512, 704, 512, 1024, 1.18), (704, 896, 512, 1024, 1.05)]:
    here = np.s_[y0:y1, x0:x1]
    near, wide = blur(light, 9)[here], blur(light, 45)[here]
    colour[here] *= (gain * np.clip(near / np.maximum(wide, 1e-3), 0.45, 1.5) ** 0.9)[..., None]
grey = colour.mean(-1, keepdims=True)
colour = (grey + (colour - grey) * np.array([0.62, 0.72, 0.66])) * np.array([1.09, 1.05, 1.12])

# Bark: cracks that run up the trunk and join at the back.
rng = np.random.default_rng(4)
H, W = 512, 128
f = np.fft.fftfreq
fy, fx = np.meshgrid(f(H) * H, f(W) * W, indexing="ij")


def noise(sy, sx):
    z = np.fft.fft2(rng.normal(size=(H, W))) * np.exp(-((fy / sy) ** 2) - (fx / sx) ** 2)
    z = np.fft.ifft2(z).real
    return z / z.std()


cracks = np.clip(1 - np.abs(noise(9, 16)) * 1.7, 0, 1) ** 2
v = 0.40 + 0.045 * noise(5, 4) + 0.035 * noise(90, 60) - 0.20 * cracks
bark = np.stack([v * 1.05, v * 0.92, v * 0.76], -1)
colour[512:, 896:], alpha[512:, 896:] = np.clip(bark, 0.05, 1), 1

out = np.concatenate([colour, np.maximum(alpha, 2 / 255)[..., None]], -1)
im = Image.fromarray((np.clip(out, 0, 1) * 255 + 0.5).astype(np.uint8), "RGBA")
im.save(sys.argv[2], quality=86, alpha_quality=90, method=6, exact=True)
for name, x, y, w, h in [("neem", 0, 0, 512, 512), ("mango", 512, 0, 512, 512), ("small", 0, 512, 512, 512), ("mast", 512, 512, 192, 512), ("palm", 704, 512, 192, 512)]:
    s, o = alpha[y : y + h, x : x + w], colour[y : y + h, x : x + w]
    print(name, "cover", round(float((s > 0.42).mean()), 2), "colour", (o[s > 0.42].mean(0) * 255).round().astype(int).tolist())
im2 = Image.new("RGB", im.size, (150, 140, 128))
im2.paste(im, (0, 0), im.split()[3])
im2.save("tmp/plants/plants-sheet.png")
