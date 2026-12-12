# Build Kit — the one painted atlas for every piece, made from noise and simple drawing (no photo, no AI picture):
# buildkit/art/atlas.webp (2048 px: 4 × 4 cells of 512 px, each a seamless 448 px tile with 32 px wrapped gutters, so
# the shader can repeat it inside its cell with mip-maps) + art/atlas.json (cells, metres per tile, glow cells).
#
#   D:/blender/blender-5.2.2-windows-x64/5.2/python/bin/python.exe buildkit/tools/atlas.py
#
# Owner rules: painted feel, no black (the darkest texel of each tile stays over ~35 % of its mean: a gap is a shadow, not
# black); near-future frontier — timber and stone practical, alloy sleek (brushed panels, seams, bolts, light strips).
# Every tile is periodic by construction (noise made in frequency space; layouts laid out on the tile's own period).
import json
import os
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, '..', 'art'))
T = 448            # tile
G = 32             # gutter (wrapped)
C = T + 2 * G      # cell
rng = np.random.default_rng(20261211)


def noise(scale_px, seed, aniso=(1.0, 1.0)):
    """Seamless smooth noise, features about scale_px wide (aniso stretches x / y), 0 mean, ~1 std."""
    r = np.random.default_rng(seed)
    w = r.standard_normal((T, T))
    fy = np.fft.fftfreq(T)[:, None] * aniso[1]
    fx = np.fft.fftfreq(T)[None, :] * aniso[0]
    f = np.sqrt(fx * fx + fy * fy)
    filt = np.exp(-(f * scale_px) ** 2 * 2.0)
    n = np.real(np.fft.ifft2(np.fft.fft2(w) * filt))
    return (n - n.mean()) / (n.std() + 1e-9)


def fbm(scales, seed, aniso=(1.0, 1.0), gains=None):
    out = np.zeros((T, T))
    gains = gains or [0.5 ** i for i in range(len(scales))]
    for i, s in enumerate(scales):
        out += noise(s, seed * 31 + i, aniso) * gains[i]
    return out / sum(gains)


def hexrgb(h):
    h = h.lstrip('#')
    return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])


def colorize(v, c0, c1):
    """v 0..1 → between two colours."""
    v = np.clip(v, 0, 1)[..., None]
    return hexrgb(c0) * (1 - v) + hexrgb(c1) * v


YY, XX = np.mgrid[0:T, 0:T]


def finish(img, floor=0.36):
    """No black: lift anything under `floor` × the tile's mean brightness; clip."""
    lum = img @ np.array([0.3, 0.59, 0.11])
    m = lum.mean()
    low = np.clip(floor * m / np.maximum(lum, 1e-4), 1, None)[..., None]
    return np.clip(img * low, 0, 1)


# ------------------------------------------------------------------ the tiles
def planks(seed=1, base=('#a87b4f', '#d9b27c'), rows=8):
    img = np.zeros((T, T, 3))
    h = T // rows
    grain = fbm([3, 8], seed, aniso=(0.08, 1.0))
    fine = noise(1.5, seed + 7, aniso=(0.15, 1.0))
    for r in range(rows):
        y0 = r * h
        # butt joints at random places along the row (on the tile's period)
        cuts = sorted(rng.choice(np.arange(40, T - 40), size=2, replace=False)) if rng.random() < 0.8 else [int(rng.integers(40, T - 40))]
        segs, last = [], 0
        for c in cuts + [T]:
            segs.append((last, c)); last = c
        # the last segment wraps into the first (one board across the tile edge)
        for si, (a, b) in enumerate(segs):
            tone = rng.uniform(-0.18, 0.18)
            sl = (slice(y0, y0 + h), slice(a, b))
            v = 0.55 + tone + 0.16 * grain[sl] + 0.06 * fine[sl]
            # a board's edges a little darker (a painted bevel), the top edge lighter
            yy = (YY[sl] - y0) / h
            v = v - 0.18 * np.exp(-((yy - 0.0) / 0.06) ** 2) - 0.22 * np.exp(-((yy - 1.0) / 0.05) ** 2) + 0.08 * np.exp(-((yy - 0.15) / 0.08) ** 2)
            xx = XX[sl]
            for e in (a, b):
                v = v - 0.25 * np.exp(-((xx - e) / 2.5) ** 2)
            img[sl] = colorize(v, *base)
            # a knot now and then
            if rng.random() < 0.35:
                kx, ky = rng.integers(a + 10, max(a + 11, b - 10)), y0 + rng.integers(h // 4, 3 * h // 4)
                d = np.sqrt(((XX[sl] - kx) / 1.6) ** 2 + (YY[sl] - ky) ** 2)
                img[sl] *= (1 - 0.28 * np.exp(-(d / 4.5) ** 2))[..., None]
    return finish(img)


def beam(seed=2):
    g = fbm([4, 12, 30], seed, aniso=(0.12, 1.0))
    v = 0.5 + 0.22 * g + 0.08 * noise(1.2, seed + 3, aniso=(0.2, 1.0))
    img = colorize(v, '#6e4a2f', '#a67a52')
    return finish(img)


def crib(seed=3, logs=7):
    img = np.zeros((T, T, 3))
    h = T // logs
    bark = fbm([2, 6], seed, aniso=(0.25, 1.0))
    for r in range(logs):
        sl = (slice(r * h, (r + 1) * h), slice(0, T))
        yy = (YY[sl] - r * h) / h
        round_ = np.sin(np.pi * np.clip(yy, 0, 1)) ** 0.6       # a log's round shape lit from above
        tone = rng.uniform(-0.1, 0.1)
        v = 0.25 + 0.5 * round_ + tone + 0.12 * bark[sl] + 0.08 * (yy < 0.5) * round_
        img[sl] = colorize(v, '#5a3e2a', '#b08860')
    return finish(img)


def shingles(seed=4, rows=8, c=('#6a5a4c', '#a8927c')):
    img = np.zeros((T, T, 3))
    h = T // rows
    g = fbm([2, 7], seed, aniso=(0.3, 1.0))
    for r in range(rows):
        off = (r % 2) * 25
        x = 0
        widths = []
        while x < T:
            w = int(rng.integers(36, 64)); widths.append((x, min(T, x + w))); x += w
        for (a, b) in widths:
            tone = rng.uniform(-0.15, 0.15)
            ys = slice(r * h, (r + 1) * h)
            xs = (np.arange(a, b) + off) % T
            yy = (YY[ys][:, :1] - r * h) / h
            v = 0.3 + 0.55 * yy + tone + 0.12 * g[ys][:, xs]        # darker under the row above, lighter at the foot
            v = v - 0.3 * np.exp(-((np.arange(a, b)[None, :] - a) / 2.0) ** 2)
            img[ys, xs] = colorize(v, *c)
    return finish(img)


def courses(seed, rows, wmin, wmax, c0, c1, mortar, bevel=0.18, rough=0.1):
    """Blocks laid in courses (ashlar, slate tiles): mortar lines, each block its own tone and a painted bevel."""
    img = np.zeros((T, T, 3))
    h = T // rows
    g = fbm([3, 10], seed)
    mo = hexrgb(mortar)
    for r in range(rows):
        off = int(rng.integers(0, T))
        x = 0
        while x < T:
            w = int(rng.integers(wmin, wmax)); w = min(w, T - x) if T - x < wmin * 1.5 else w
            if x + w > T: w = T - x
            tone = rng.uniform(-0.15, 0.15)
            ys = slice(r * h, (r + 1) * h)
            xs = (np.arange(x, x + w) + off) % T
            yy = (YY[ys][:, :1] - r * h) / h
            xx = (np.arange(x, x + w)[None, :] - x) / max(1, w)
            edge = np.minimum(np.minimum(yy, 1 - yy) * h, np.minimum(xx, 1 - xx) * w)
            v = 0.55 + tone + rough * g[ys][:, xs] + bevel * (np.clip(1 - yy * 3, 0, 1) * 0.6 - np.clip(yy * 3 - 2, 0, 1))
            block = colorize(v, c0, c1)
            m = (edge < 3.0)[..., None]
            img[ys, xs] = np.where(m, mo * (0.85 + 0.1 * g[ys][:, xs][..., None]), block)
            x += w
    return finish(img)


def voronoi_stones(seed, n, c0, c1, mortar, flat=False):
    """Irregular stones (fieldstone, flagstones) from a periodic Voronoi: mortar between, a lit top-left edge."""
    pts = rng.uniform(0, T, size=(n, 2))
    P = np.concatenate([pts + [dx, dy] for dx in (-T, 0, T) for dy in (-T, 0, T)])
    tones = np.tile(rng.uniform(-0.18, 0.18, n), 9)
    d1 = np.full((T, T), 1e9); d2 = np.full((T, T), 1e9); idx = np.zeros((T, T), int)
    for i, (px, py) in enumerate(P):
        d = np.hypot(XX - px, YY - py)
        closer = d < d1
        d2 = np.where(closer, d1, np.minimum(d2, d)); idx = np.where(closer, i, idx); d1 = np.where(closer, d, d1)
    edge = d2 - d1
    g = fbm([3, 9], seed)
    v = 0.55 + tones[idx] + 0.12 * g
    if not flat:
        # a rounded stone: lighter toward its middle and top
        v = v + 0.18 * np.clip(edge / 22, 0, 1) - 0.1 * np.clip(1 - edge / 8, 0, 1)
    img = colorize(v, c0, c1)
    mo = hexrgb(mortar) * (0.9 + 0.08 * g[..., None])
    m = (edge < (4.0 if flat else 5.0))[..., None]
    return finish(np.where(m, mo, img))


def brushed(seed, c0, c1, streak=0.12):
    g = fbm([1.0, 3, 40], seed, aniso=(0.02, 1.0), gains=[0.5, 0.35, 0.6])
    v = 0.55 + streak * g
    return colorize(v, c0, c1)


def panel(seed=8):
    img = brushed(seed, '#8f9aa6', '#c9d2db')
    # panel seams every half tile (1 m) with a lit and a shaded lip, rivets / bolts at the corners and along the seams
    for k in (0, T // 2):
        for axis in (0, 1):
            d = (XX if axis == 0 else YY) - k
            d = (d + T // 2) % T - T // 2
            img *= (1 - 0.42 * np.exp(-(d / 1.6) ** 2))[..., None]
            img += (0.12 * np.exp(-((d - 3) / 1.6) ** 2))[..., None]
    for cx in (14, T // 2 - 14, T // 2 + 14, T - 14):
        for cy in (14, T // 2 - 14, T // 2 + 14, T - 14):
            d = np.hypot(XX - cx, YY - cy)
            img *= (1 - 0.3 * np.exp(-((d - 5) / 1.5) ** 2))[..., None]
            img += (0.18 * np.exp(-(np.hypot(XX - cx + 1.5, YY - cy + 1.5) / 2.5) ** 2))[..., None]
    return finish(np.clip(img, 0, 1))


def trim(seed=9):
    img = brushed(seed, '#4f5a66', '#7d8996', streak=0.16)
    for k in (T // 4, 3 * T // 4):
        d = (YY - k + T // 2) % T - T // 2
        img *= (1 - 0.25 * np.exp(-(d / 1.5) ** 2))[..., None]
    return finish(img, 0.45)


def ribbed(seed=10, ribs=10):
    g = fbm([2, 20], seed, aniso=(1.0, 0.1))
    ph = XX / T * ribs * 2 * np.pi
    v = 0.55 + 0.22 * np.sin(ph) + 0.1 * np.cos(ph * 2) + 0.06 * g
    return finish(colorize(v, '#55626c', '#a6b2ba'))


def concrete(seed=11):
    g = fbm([2, 8, 40], seed)
    v = 0.6 + 0.12 * g
    img = colorize(v, '#8d8a84', '#c8c4bb')
    for k in (0, T // 2):   # formwork lines and tie holes
        d = (YY - k + T // 2) % T - T // 2
        img *= (1 - 0.18 * np.exp(-(d / 1.4) ** 2))[..., None]
    for cx in (T // 4, 3 * T // 4):
        for cy in (T // 4, 3 * T // 4):
            d = np.hypot(XX - cx, YY - cy)
            img *= (1 - 0.35 * np.exp(-(d / 4) ** 2))[..., None]
    return finish(img)


def glass(seed=12):
    t = ((XX + YY) % T) / T
    v = 0.5 + 0.25 * np.sin(t * 2 * np.pi * 2) ** 8 + 0.06 * noise(20, seed)
    img = colorize(v, '#4c6a80', '#b5d4e4')
    return finish(img, 0.5)


def glow(seed, c0, c1):
    v = 0.75 + 0.08 * noise(30, seed) + 0.1 * np.cos(YY / T * 2 * np.pi)
    return np.clip(colorize(v, c0, c1), 0, 1)


def iron(seed=15):
    g = fbm([2, 9], seed)
    return finish(colorize(0.5 + 0.18 * g, '#3f4048', '#6d6e78'), 0.5)


# name → (tile, metres a tile covers)
TILES = [
    ('plank', lambda: planks(), 2.0),
    ('beam', lambda: beam(), 1.0),
    ('crib', lambda: crib(), 2.0),
    ('shingle', lambda: shingles(), 2.0),
    ('block', lambda: courses(5, 4, 70, 130, '#8e8679', '#cfc6b4', '#b9b2a6'), 2.0),
    ('rough', lambda: voronoi_stones(6, 26, '#6f6a62', '#b7ae9e', '#9a948a'), 2.0),
    ('slate', lambda: courses(7, 8, 40, 70, '#4e5864', '#8994a0', '#3f4852', bevel=0.3, rough=0.06), 2.0),
    ('flag', lambda: voronoi_stones(8, 9, '#8b8478', '#c4bcae', '#a39b8f', flat=True), 2.0),
    ('panel', lambda: panel(), 2.0),
    ('trim', lambda: trim(), 1.0),
    ('ribbed', lambda: ribbed(), 2.0),
    ('concrete', lambda: concrete(), 2.0),
    ('glass', lambda: glass(), 1.0),
    ('strip', lambda: glow(13, '#5fd6e8', '#c9f6ff'), 1.0),
    ('lamp', lambda: glow(14, '#f2b85a', '#fff0c4'), 1.0),
    ('iron', lambda: iron(), 1.0),
]


def main():
    os.makedirs(OUT, exist_ok=True)
    atlas = np.zeros((C * 4, C * 4, 3))
    cells = {}
    for n, (name, make, metres) in enumerate(TILES):
        tile = make()
        cell = np.pad(tile, ((G, G), (G, G), (0, 0)), mode='wrap')
        r, c = divmod(n, 4)
        atlas[r * C:(r + 1) * C, c * C:(c + 1) * C] = cell
        lum = tile @ np.array([0.3, 0.59, 0.11])
        cells[name] = {'index': n, 'col': c, 'row': r, 'metres': metres, 'mean': '#%02x%02x%02x' % tuple(int(v * 255) for v in tile.reshape(-1, 3).mean(0)), 'darkest': round(float(lum.min() / lum.mean()), 3)}
    Image.fromarray((atlas * 255 + 0.5).astype(np.uint8)).save(os.path.join(OUT, 'atlas.webp'), quality=88, method=6)
    meta = {'_about': 'Build Kit atlas (tools/atlas.py): 4 x 4 cells of cell px, each a seamless tile px tile with gutter px wrapped gutters. metres: how much of a part one tile covers. glow: cells drawn lit by themselves.',
            'size': C * 4, 'cell': C, 'tile': T, 'gutter': G, 'cells': cells, 'glow': ['strip', 'lamp']}
    with open(os.path.join(OUT, 'atlas.json'), 'w') as f:
        json.dump(meta, f, indent=1)
    print('atlas', C * 4, 'px,', len(TILES), 'cells; darkest / mean:', {k: v['darkest'] for k, v in cells.items()})


if __name__ == '__main__':
    main()
