# Realm Kit R7 — the two rock pictures, made from noise (no photo, no cobbles): realmkit/textures/rock_granite.webp and
# rock_sandstone.webp, 1024 px, seamless by construction (every noise is built in frequency space, so it wraps).
#
#   D:/blender/blender-5.2.2-windows-x64/5.2/python/bin/python.exe realmkit/tools/rock-textures.py
#
# Owner 2026-12-11 (third time): "mountains are clearly tiled, any way to randomize the texture so it isn't a repeating
# texture?" — the old pictures (Biome Kit stone_granite / stone_sandstone) were cobbles of one stone size, so every
# height read as one even scale pattern. These are only the FINE detail of the rock (one picture ≈ 3.5 m): grain,
# flakes, hairline fractures, a few flecks. The big things (beds, joints, faces, ledges, colour at many scales) are
# drawn by the ground shader itself (js/groundmat.js rockTex), which also reads this picture two ways at random offsets.
# The shader uses only its brightness (over its mean), so the pictures are grey with the faintest warmth; no texel
# darker than 45 % of the mean (the painter's rule: a crack is a shadow, not black).
import os
import numpy as np
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
OUT = os.path.join(ROOT, 'textures')
N = 1024
rng = np.random.default_rng(7)
fy, fx = np.meshgrid(np.fft.fftfreq(N) * N, np.fft.fftfreq(N) * N, indexing='ij')


def band(lo, hi, sx=1.0, sy=1.0, seed=None):
    """Seamless noise with its detail between lo and hi cycles per picture (sx > 1: long along x; sy > 1: long along y)."""
    r = np.random.default_rng(seed) if seed is not None else rng
    f = np.hypot(fx * sx, fy * sy)
    w = np.exp(-((np.log(np.maximum(f, 1e-6)) - np.log(np.sqrt(lo * hi))) / (0.5 * np.log(hi / lo) + 0.35)) ** 2)
    w[0, 0] = 0
    n = np.real(np.fft.ifft2(np.fft.fft2(r.standard_normal((N, N))) * w))
    return n / (n.std() + 1e-9)


def fbm(octaves, sx=1.0, sy=1.0):
    out = np.zeros((N, N))
    for lo, amp in octaves:
        out += band(lo, lo * 2, sx, sy) * amp
    return out


def lines(n, width_px):
    """Thin lines where the noise n crosses zero, about width_px wide whatever the noise's slope."""
    gy = (np.roll(n, -1, 0) - np.roll(n, 1, 0)) * 0.5
    gx = (np.roll(n, -1, 1) - np.roll(n, 1, 1)) * 0.5
    d = np.abs(n) / (np.hypot(gx, gy) + 1e-6)
    return np.exp(-(d / width_px) ** 2)


def finish(v, name, warm):
    v = v / v.mean()
    v = 0.5 * np.clip(v, 0.45, 1.6)
    v = v / v.mean() * 0.5
    rgb = np.stack([v * warm[0], v * warm[1], v * warm[2]], -1)
    img = Image.fromarray((np.clip(rgb, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGB')
    path = os.path.join(OUT, name)
    img.save(path, 'WEBP', quality=90, method=6)
    print(name, 'mean %.3f min %.3f max %.3f' % (v.mean(), v.min(), v.max()))


def cracks(count, fam, seed, w=(1.0, 2.2), length=(80, 420), dark=(0.25, 0.45)):
    """Fractures as drawn lines: nearly straight (a few degrees of wander a step), in families of directions, some
    branching, drawn on a 2 x canvas and shrunk (smooth edges), wrapped so the picture stays seamless."""
    from PIL import ImageDraw
    r = np.random.default_rng(seed)
    S = 2 * N
    img = Image.new('F', (S, S), 0.0)
    d = ImageDraw.Draw(img)
    def walk(x, y, a, L, wd, k, depth):
        step = 6.0
        for _ in range(int(L / step)):
            a += r.normal(0, 0.09)
            nx, ny = x + np.cos(a) * step * 2, y + np.sin(a) * step * 2
            for ox in (-S, 0, S):
                for oy in (-S, 0, S):
                    d.line([(x + ox, y + oy), (nx + ox, ny + oy)], fill=float(k), width=max(1, int(round(wd * 2))))
            x, y = nx % S, ny % S
            wd = max(0.6, wd * 0.995)
            if depth < 2 and r.random() < 0.012:
                walk(x, y, a + r.choice([-1, 1]) * r.uniform(0.5, 1.1), L * 0.35, wd * 0.7, k * 0.8, depth + 1)
    for i in range(count):
        a = r.choice(fam) + r.normal(0, 0.12)
        walk(r.uniform(0, S), r.uniform(0, S), a, r.uniform(*length), r.uniform(*w), r.uniform(*dark), 0)
    a = np.asarray(img.resize((N, N), Image.BOX), np.float64)
    return np.clip(a, 0, 0.6)


# granite: a crystalline grain, flakes, straight-ish fractures in two families (and their branches), pale flecks,
# soft lichen blotches
tone = fbm([(2, 0.45), (5, 0.32), (12, 0.22), (30, 0.16), (80, 0.12), (220, 0.1)])
flakes = np.clip(band(10, 22) - 0.8, 0, 0.6) * 0.14                          # small brighter plates
fleck = np.clip(band(150, 300) - 2.2, 0, 1) * 0.45                            # quartz and feldspar flecks
lichen = np.clip(band(3, 8) - 0.9, 0, 1) * 0.1
g = 1 + 0.15 * tone + flakes + fleck + lichen
g *= 1 - cracks(26, [0.35, 1.95], 3)
finish(g, 'rock_granite.webp', (1.02, 1.0, 0.97))

# sandstone: laminae — thin beds of uneven thickness along x, gently wavy — cross-bedded sets, a softer grain, few
# fractures (straight down)
prof = np.zeros(N)
yy = np.arange(N)
for f_ in range(1, 160):                                                       # a 1-D bed profile (seamless: whole cycles)
    prof += rng.standard_normal() * np.cos(2 * np.pi * f_ * yy / N + rng.uniform(0, 6.3)) / (f_ ** 0.75)
prof /= prof.std()
warp = band(1, 3) * 14 + band(3, 7, 3.0, 1.0) * 5                              # beds wave a little
Y = (np.arange(N)[:, None] + warp).astype(np.float64) % N
i0 = np.floor(Y).astype(int); t = Y - i0
lam = prof[i0 % N] * (1 - t) + prof[(i0 + 1) % N] * t
cross = band(10, 30, 2.5, 1.0) * (band(2, 4) > 0.3)
s = 1 + 0.09 * lam + 0.035 * cross + 0.1 * fbm([(2, 0.5), (6, 0.3), (16, 0.2), (60, 0.12), (220, 0.1)])
s *= 1 - 0.8 * cracks(7, [np.pi / 2], 5, w=(1.0, 1.8), length=(150, 500))
finish(s, 'rock_sandstone.webp', (1.04, 1.0, 0.94))
