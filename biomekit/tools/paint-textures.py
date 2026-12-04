# Biome Kit — the painted rock, moss and river-bank surfaces (tools/textures.json), as seamless 512 px pictures in
# biomekit/textures/<id>.webp plus textures/index.json (metres per repeat, mean brightness).
#
#   D:/blender/blender-5.2.2-windows-x64/5.2/python/bin/python.exe biomekit/tools/paint-textures.py [id ...]
#
# Two sources, best first:
#   1. ref/<id>/tiled.png (its seams repainted by tools/fal-textures.mjs --tile, already seamless) or
#      ref/<id>/painted.png — a hand-painted picture (tools/fal-textures.mjs: FLUX dev, or Codex: codex-textures.mjs). It is
#      made seamless here (a copy rolled by half swapped in near its own edges along a wobbly line), brought to the
#      texture's `level` (mean linear brightness) and scaled to 512.
#   2. otherwise PAINTED HERE in the same stylised way: big flat facets each with its own shade, a bright painted rim on
#      the lit (top-left) edge and a dark one on the shadow edge, dark crack lines between, a few soft brush strokes,
#      colours stepped into a handful of bands (the hand-painted look, no photo grain). Every layer is built on a torus
#      (wrapped distances, FFT-filtered noise), so the picture repeats with no seam by construction.
import json, os, sys
import numpy as np
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
SPEC = json.load(open(os.path.join(ROOT, 'tools', 'textures.json'), encoding='utf8'))
OUT = os.path.join(ROOT, 'textures')
N = 512


def rng_for(name):
    return np.random.default_rng(sum(ord(c) * (i + 7) for i, c in enumerate(name)))   # same name, same picture


def noise(rng, scale, aniso=(1.0, 1.0)):
    """Smooth periodic noise, -1..1: white noise low-passed in the frequency domain (so it wraps)."""
    w = rng.standard_normal((N, N))
    fy = np.fft.fftfreq(N)[:, None] * aniso[1]
    fx = np.fft.fftfreq(N)[None, :] * aniso[0]
    f = np.sqrt(fx * fx + fy * fy)
    g = np.exp(-(f * scale) ** 2 * 8.0)
    out = np.real(np.fft.ifft2(np.fft.fft2(w) * g))
    out -= out.mean()
    return out / (np.abs(out).max() + 1e-9)


def blur(a, px):
    """Periodic gaussian blur (wraps, so a seamless picture stays seamless)."""
    f = np.sqrt(np.fft.fftfreq(N)[:, None] ** 2 + np.fft.fftfreq(N)[None, :] ** 2)
    g = np.exp(-2 * (np.pi * f * px) ** 2)
    if a.ndim == 3: return np.stack([np.real(np.fft.ifft2(np.fft.fft2(a[..., c]) * g)) for c in range(a.shape[2])], -1)
    return np.real(np.fft.ifft2(np.fft.fft2(a) * g))


def voronoi(rng, count, stretch=(1.0, 1.0), warp=0.0):
    """Wrapped Voronoi: nearest cell id, F1, F2 and the offset to the nearest centre (pixels). warp = pixels of wobble
    added to the borders (a hand-drawn line, not a ruler)."""
    pts = rng.random((count, 2)) * N
    yy, xx = np.mgrid[0:N, 0:N].astype(np.float32)
    if warp:
        xx = xx + noise(rng, 40) * warp; yy = yy + noise(rng, 40) * warp
    best = np.full((N, N), 1e9, np.float32); second = np.full((N, N), 1e9, np.float32)
    idx = np.zeros((N, N), np.int32); ox = np.zeros((N, N), np.float32); oy = np.zeros((N, N), np.float32)
    for i, (px, py) in enumerate(pts):
        dx = (xx - px + N / 2) % N - N / 2
        dy = (yy - py + N / 2) % N - N / 2
        d = np.sqrt((dx * stretch[0]) ** 2 + (dy * stretch[1]) ** 2)
        closer = d < best
        second = np.where(closer, best, np.minimum(second, d))
        best = np.where(closer, d, best)
        idx = np.where(closer, i, idx); ox = np.where(closer, dx, ox); oy = np.where(closer, dy, oy)
    return idx, best, second, ox, oy


def hexc(h):
    h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)], np.float32)


def palette_pick(rng, cols, n):
    c = np.array([hexc(x) for x in cols]); return c[rng.integers(0, len(c), n)]


def band(v, steps):
    """Step a 0..1 value into painted bands (soft steps, not hard posterise)."""
    s = v * steps
    f = s - np.floor(s)
    return (np.floor(s) + np.clip((f - 0.35) / 0.3, 0, 1)) / steps


def facets(rng, cells, cols, light=0.22, rim=6.0, crack=1.6, facet=0.16, stretch=(1.0, 1.0), strokes=0.08, speck=0.0, speck_col='#f0f0ea', warp=9.0, cracks=0.55):
    idx, f1, f2, ox, oy = voronoi(rng, cells, stretch, warp)
    base = palette_pick(rng, cols, cells)[idx]                              # each facet its own colour from the palette
    shade = 1 + (rng.random(cells)[idx] - 0.5) * 2 * facet                  # and its own shade
    edge = f2 - f1                                                         # distance to the border (x2)
    L = np.array([-0.7, -0.7]); L /= np.linalg.norm(L)                       # light from the top-left
    r = np.sqrt(ox * ox + oy * oy) + 1e-6
    toward = -(ox * L[0] + oy * L[1]) / r                                   # +1: this pixel is on the lit side of its facet
    inner = np.clip(1 - edge / rim, 0, 1) ** 1.5                            # the bevel band along each border
    # inside each facet a gentle slope: lit side lighter, the far side darker (a flat chiselled face, not a dome)
    slope = 1 + 0.12 * np.clip(-(ox * L[0] + oy * L[1]) / (rim * 6), -1, 1)
    bevel = blur(inner * np.where(toward > 0, toward * 1.6, toward * 1.3), 2.5)
    k = shade * slope * (1 + light * bevel) * (1 + 0.1 * noise(rng, 16, (1.0, 0.4)))   # brushed tone inside a facet
    lum = band(np.clip(k / 1.6, 0, 1), 7) * 1.6
    img = base * lum[..., None]
    img *= (1 + strokes * noise(rng, 22, (1.0, 0.25)))[..., None]           # long soft brush strokes
    cr = np.clip(1 - edge / crack, 0, 1) * (noise(rng, 30) > 0.5 - cracks)   # dark cracks along some borders only
    img *= (1 - 0.62 * cr)[..., None]
    if speck > 0:
        s = noise(rng, 1.4)
        m = (s > 1 - speck).astype(np.float32)[..., None]
        img = img * (1 - m * 0.8) + hexc(speck_col) * m * 0.8
    return img


def domes(rng, cells, cols, gap=1.4, light=0.5, rnd=1.0, stretch=(1.0, 1.0), flat=0.0, dark='#20180f', warp=0.0):
    """Rounded pebbles / moss clumps: each cell a dome lit from the top-left, dark gaps between."""
    idx, f1, f2, ox, oy = voronoi(rng, cells, stretch, warp)
    base = palette_pick(rng, cols, cells)[idx] * (1 + (rng.random(cells)[idx] - 0.5) * 0.25)[..., None]
    size = (f1 + (f2 - f1) * 0.5) + 1e-6
    t = np.clip(f1 / size, 0, 1)
    h = np.sqrt(np.clip(1 - t * t, 0, 1)) ** rnd                             # the dome's height
    L = np.array([-0.6, -0.6, 0.53]); L /= np.linalg.norm(L)
    nx, ny = ox / size * (1 - flat), oy / size * (1 - flat)
    nz = np.sqrt(np.clip(1 - nx * nx - ny * ny, 0.05, 1))
    d = np.clip((nx * L[0] + ny * L[1] + nz * L[2]), 0, 1)
    lum = band(0.45 + light * (d - 0.5) + 0.25 * h, 6)
    img = base * lum[..., None] * 1.25
    g = np.clip(1 - (f2 - f1) / gap, 0, 1)[..., None]
    return img * (1 - g) + hexc(dark) * g


def bands_rock(rng, cols, freq=7, warp=0.5):
    """Sandstone: soft horizontal bands, wind-worn ledges, a few blocks."""
    yy = np.mgrid[0:N, 0:N][0].astype(np.float32) / N
    w = noise(rng, 40, (1.0, 0.6)) * warp
    v = (yy * freq + w) % 1.0
    c = np.array([hexc(x) for x in cols])
    i = np.floor(v * len(c)).astype(int) % len(c)
    img = c[i]
    f = (v * len(c)) % 1.0
    img *= (1.12 - 0.28 * np.clip((f - 0.75) / 0.25, 0, 1))[..., None]      # a lit top and a shadowed foot per band
    blocks = facets(rng, 26, ['#ffffff'], light=0.18, rim=7, crack=1.2, facet=0.08, stretch=(0.55, 1.4), strokes=0.05)
    return img * blocks


def mud(rng):
    n = noise(rng, 10)
    base = np.where((n > 0.2)[..., None], hexc('#5a4130'), hexc('#6c5038'))
    img = base * (1 + 0.12 * band((noise(rng, 4) + 1) / 2, 4))[..., None]
    gl = np.clip((noise(rng, 7, (1, 0.7)) - 0.55) / 0.2, 0, 1)                 # wet shine
    img = img * (1 - gl[..., None] * 0.55) + hexc('#b8a890') * gl[..., None] * 0.55
    img *= (1 + 0.18 * noise(rng, 18))[..., None]
    peb = domes(rng, 70, ['#7d7468', '#8f8574', '#6b6359'], gap=0.8, light=0.6)
    m = (noise(rng, 1.2) > 0.72)[..., None]
    return np.where(m, peb, img)


def paint(id):
    rng = rng_for(id)
    if id == 'stone_granite':
        return facets(rng, 20, ['#8d8a83', '#9a958b', '#857f77', '#a19c92', '#918c80'], light=0.3, speck=0.02, speck_col='#c9c5bb')
    if id == 'stone_sandstone':
        return bands_rock(rng, ['#d9a36b', '#c98a55', '#e3b67f', '#b8784a', '#d39a63', '#e8c08e'])
    if id == 'stone_basalt':
        return facets(rng, 22, ['#3b3d44', '#44474f', '#34363c', '#4b4d55'], light=0.42, rim=5, crack=1.8, facet=0.12, speck=0.015, speck_col='#8a96a8')
    if id == 'stone_slate':
        return facets(rng, 34, ['#4c5a5c', '#566668', '#45524f', '#5d6b66'], light=0.36, rim=4, crack=1.4, facet=0.2, stretch=(0.3, 1.6), strokes=0.1)
    if id == 'stone_limestone':
        img = facets(rng, 14, ['#d8d0bf', '#cfc6b3', '#e2dbcb', '#c8bfab'], light=0.2, rim=8, crack=1.0, facet=0.08)
        pits = domes(rng, 140, ['#ffffff'], gap=0.1, light=-0.8, rnd=0.5)     # small round holes: dark lit-side, light rim
        m = (noise(rng, 1.0) > 0.45)[..., None]
        pit = (pits.mean(axis=2, keepdims=True) < 0.55) & m
        return np.where(pit, img * 0.72, img)
    if id == 'stone_snowgranite':
        return facets(rng, 20, ['#7f8a96', '#8b95a0', '#74808d', '#95a0aa'], light=0.34, crack=1.8, speck=0.05, speck_col='#eef2f5')
    if id == 'moss':
        # soft cushions, not cells: big smooth clumps lit on their tops, darker hollows between, light sprig flecks
        n1 = noise(rng, 22) * 0.6 + noise(rng, 9) * 0.3 + noise(rng, 4) * 0.1
        lit = blur(np.clip(n1 - np.roll(n1, (3, 3), (0, 1)), -1, 1), 1.5)       # light from the top-left on each cushion
        h = band(np.clip((n1 + 1) / 2, 0, 1), 5)
        dark, mid, top = hexc('#2f5216'), hexc('#5d8a26'), hexc('#9cc040')
        img = dark + (mid - dark) * np.clip(h * 1.6, 0, 1)[..., None]
        img = img + (top - mid) * np.clip((h - 0.55) * 2.2 + lit * 3, 0, 1)[..., None]
        fl = (noise(rng, 1.2) > 0.55).astype(np.float32)[..., None] * np.clip(h * 2 - 0.6, 0, 1)[..., None]
        img = img * (1 - fl * 0.35) + hexc('#c4dc6a') * fl * 0.35            # tiny sprigs catching the light
        return img
    if id == 'bank_mud':
        return mud(rng)
    if id == 'bank_pebbles':
        return domes(rng, 90, ['#8e8a82', '#a59e90', '#7d8590', '#b3a58c', '#6f7378', '#9a8f7c'], gap=1.8, light=0.6, dark='#2e2820', warp=4)
    if id == 'bank_gravel':
        return facets(rng, 220, ['#8a8174', '#7a7266', '#968d7e', '#6e675d', '#a0968a'], light=0.4, rim=3, crack=1.3, facet=0.22)
    raise SystemExit('no painter for ' + id)


def seamless(a, seed=1):
    """A picture from elsewhere: near its own edges, swap in a copy rolled by half (its middle), so the left edge runs on
    into the right and the top into the bottom; that also drops any dark frame / vignette the model painted. The swap
    line wobbles with smooth noise and is narrow (a painted shape, not a straight cross-fade), so no ruler-straight
    ghost band shows."""
    h, w = a.shape[:2]
    rng = np.random.default_rng(seed)
    for axis, n in ((1, w), (0, h)):
        rolled = np.roll(a, n // 2, axis=axis)
        t = np.abs(np.arange(n) - (n - 1) / 2) / ((n - 1) / 2)        # 0 middle, 1 at the edges
        t = t[None, :] if axis == 1 else t[:, None]
        small = rng.random((9, 9)).astype(np.float32)
        wob = np.asarray(Image.fromarray((small * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC), np.float32) / 255 * 2 - 1
        m = np.clip((t - 0.62 + 0.13 * wob) / 0.2, 0, 1)            # exactly 1 at the edges whatever the wobble
        m = (m * m * (3 - 2 * m))[..., None]
        a = a * (1 - m) + rolled * m
    return a


def soften(a, contrast, px=18):
    """Calm a busy painted picture: keep its broad shapes, scale the detail finer than `px` by `contrast` (0..1). Blurred
    with wrapped borders so a seamless picture stays seamless. Used where FLUX's crack network or moss cushions read as
    cobbles / spots at rock size."""
    from PIL import ImageFilter
    h = a.shape[0]; p = px * 3
    big = np.pad(a, ((p, p), (p, p), (0, 0)), mode='wrap')
    bl = np.asarray(Image.fromarray((np.clip(big, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(px)), np.float32)[p:p + h, p:p + h] / 255
    return bl + (a - bl) * contrast


def level(a, target):
    """Scale a picture's brightness (in linear light) so its mean luminance is `target` — the stones keep the
    brightness K8 tuned them to (basalt dark, limestone pale) whatever the model painted. Gain kept within 0.55..1.8."""
    L = lin(a)
    mean = float((L @ np.array([0.2126, 0.7152, 0.0722])).mean())
    k = float(np.clip(target / max(mean, 1e-4), 0.55, 1.8))
    L = np.clip(L * k, 0, 1)
    return np.where(L <= 0.0031308, L * 12.92, 1.055 * np.power(L, 1 / 2.4) - 0.055)


def lin(v):
    return np.where(v <= 0.04045, v / 12.92, ((v + 0.055) / 1.055) ** 2.4)


def main():
    os.makedirs(OUT, exist_ok=True)
    want = sys.argv[1:] or list(SPEC['textures'].keys())
    idx_path = os.path.join(OUT, 'index.json')
    index = json.load(open(idx_path, encoding='utf8')) if os.path.exists(idx_path) else {}
    for id in want:
        t = SPEC['textures'][id]
        tiled = os.path.join(ROOT, 'ref', id, 'tiled.png')            # seam cross repainted (fal-textures.mjs --tile)
        ref = os.path.join(ROOT, 'ref', id, 'painted.png')
        if os.path.exists(tiled) or os.path.exists(ref):
            a = np.asarray(Image.open(tiled if os.path.exists(tiled) else ref).convert('RGB').resize((1024, 1024), Image.LANCZOS), np.float32) / 255
            if not os.path.exists(tiled): a = seamless(a, sum(map(ord, id)))
            if t.get('contrast'): a = soften(a, t['contrast'], t.get('blur', 18))
            if t.get('tint'): a = a * hexc(t['tint'])
            if t.get('level'): a = level(a, t['level'])
            src = 'painted'
        else:
            a = paint(id); src = 'kit-painted'
        a = np.clip(a, 0, 1)
        if a.shape[0] != N:   # shrink with wrapped borders, so the edge pixels still match the other side
            p = 16; big = np.pad(a, ((p, p), (p, p), (0, 0)), mode='wrap')
            f = N / a.shape[0]; q = int(p * f)
            sm = Image.fromarray((big * 255 + 0.5).astype(np.uint8)).resize((N + 2 * q, N + 2 * q), Image.LANCZOS)
            img = sm.crop((q, q, q + N, q + N))
        else:
            img = Image.fromarray((a * 255 + 0.5).astype(np.uint8))
        img.save(os.path.join(OUT, id + '.webp'), 'WEBP', quality=88, method=6)
        arr = np.asarray(img, np.float32) / 255
        mean = float((lin(arr) @ np.array([0.2126, 0.7152, 0.0722])).mean())
        index[id] = {'metres': t.get('metres', 2), 'mean': round(mean, 4), 'source': src}
        print(f'{id}: {src}, mean {mean:.3f}')
    index = {k: index[k] for k in SPEC['textures'] if k in index}
    json.dump(index, open(idx_path, 'w', encoding='utf8'), indent=1)


main()
