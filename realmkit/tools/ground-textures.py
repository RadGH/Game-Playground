# Realm Kit R3 — finish Codex's painted soil pictures (realmkit/_raw/ground/<id>/painted.png, tools/codex-ground.mjs) into
# realmkit/textures/ground_<id>.webp: seamless (a copy rolled by half swapped in near the edges along a wobbly line — the
# same step as biomekit/tools/paint-textures.py), 1024 px, the mean brightness brought to the texture's `level`
# (data/ground-textures.json), no pure black (every texel's brightest channel ≥ 0.1, keeping its hue).
#
#   D:/blender/blender-5.2.2-windows-x64/5.2/python/bin/python.exe realmkit/tools/ground-textures.py [id ...]
#
# The ground shader (js/groundmat.js) divides each picture by its own mean colour and multiplies by the biome's, so the
# painted hue only matters for its light and dark: the stems, pebbles and cracks.
import json, os, sys
import numpy as np
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
SPEC = json.load(open(os.path.join(ROOT, 'data', 'ground-textures.json'), encoding='utf8'))
OUT = os.path.join(ROOT, 'textures')
N = 1024


def seamless(a, seed=1):
    h, w = a.shape[:2]
    rng = np.random.default_rng(seed)
    for axis, n in ((1, w), (0, h)):
        rolled = np.roll(a, n // 2, axis=axis)
        t = np.abs(np.arange(n) - (n - 1) / 2) / ((n - 1) / 2)        # 0 middle, 1 at the edges
        t = t[None, :] if axis == 1 else t[:, None]
        small = rng.random((9, 9)).astype(np.float32)
        wob = np.asarray(Image.fromarray((small * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC), np.float32) / 255 * 2 - 1
        m = np.clip((t - 0.62 + 0.13 * wob) / 0.2, 0, 1)
        m = (m * m * (3 - 2 * m))[..., None]
        a = a * (1 - m) + rolled * m
    return a


def level(a, target):
    """Bring the mean sRGB luminance to `target` by a gain in linear light (kept within 0.6..1.7)."""
    mean = float((a @ np.array([0.2126, 0.7152, 0.0722])).mean())
    lin = np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)
    k = float(np.clip((target / max(mean, 1e-4)) ** 2.2, 0.6, 1.7))
    lin = np.clip(lin * k, 0, 1)
    return np.where(lin <= 0.0031308, lin * 12.92, 1.055 * np.power(lin, 1 / 2.4) - 0.055)


def floor_value(a, floor=0.1):
    """No black: lift texels whose brightest channel is under `floor`, scaling the whole colour (hue kept)."""
    v = a.max(axis=2, keepdims=True)
    k = np.where(v < floor, floor / np.maximum(v, 1e-3), 1.0)
    return np.clip(a * k + np.where(v < 1e-3, floor, 0.0), 0, 1)


def main():
    os.makedirs(OUT, exist_ok=True)
    ids = sys.argv[1:] or list(SPEC['textures'].keys())
    for id in ids:
        src = os.path.join(ROOT, '_raw', 'ground', id, 'painted.png')
        if not os.path.exists(src):
            print(id, 'no painting (run tools/codex-ground.mjs)'); continue
        im = Image.open(src).convert('RGB').resize((N, N), Image.LANCZOS)
        a = np.asarray(im, np.float32) / 255
        a = seamless(a, seed=sum(map(ord, id)))
        a = level(a, SPEC['textures'][id]['level'])
        a = floor_value(a)
        out = os.path.join(OUT, 'ground_' + id + '.webp')
        Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)).save(out, 'WEBP', quality=86, method=6)
        print(id, '->', os.path.relpath(out, ROOT), os.path.getsize(out) // 1024, 'KB', 'mean', round(float(a.mean()), 3))


main()
