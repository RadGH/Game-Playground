"""Paints the one texture of the world packs, assets/models/world-atlas.png (2048 x 2048), and world-layout.json (where each tile is).

Run with the normal Python (numpy + Pillow):  python tools/art/world_atlas.py [preview.png]
Same idea as Twenty Ages' atlas.py (its noise and colour helpers are imported), with twice the dots per metre and one addition:
most tiles are painted from a height map (`relief`), so carving, chips and grain get real light and shadow.
  strips  run the full width and repeat for ever sideways. `len` = metres per repeat, `high` = metres tall.
          Strips named in MODULE repeat their joints every 2 m, so kit pieces that start at a whole module always meet stone to stone.
  cells   128 x 128 (or 64 x 64 for the ones in SMALL).
Alpha is the glow: 0 = lit by the world's light, 255 = shines by itself.
"""
import json, math, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
HERE = os.path.dirname(os.path.abspath(__file__)); sys.dont_write_bytecode = True
sys.path.insert(0, os.path.normpath(os.path.join(HERE, '../../../twentyages/tools/art')))
import atlas as A
from atlas import hexc, fbm, noise, ramp, grid, rgb

OUT = os.path.normpath(os.path.join(HERE, '../../assets/models/world-atlas.png')); LAYOUT = os.path.join(HERE, 'world-layout.json')
SIZE, K, CELL = 2048, 2, 128
N = A.N = CELL * K                                                # 256 px while painting

# ---------------------------------------------------------------- light on a height map
def blur(a, s):
    """Soft blur that wraps round the edges."""
    h, w = a.shape[:2]; fy, fx = np.fft.fftfreq(h)[:, None], np.fft.rfftfreq(w)[None]; g = np.exp(-2 * (math.pi * s) ** 2 * (fx ** 2 + fy ** 2))
    return np.fft.irfft2(np.fft.rfft2(a) * g, s=(h, w))
def soft(t, lo, hi): t = np.clip((t - lo) / (hi - lo), 0, 1); return t * t * (3 - 2 * t)
def mix(a, b, m): m = np.clip(m, 0, 1)[..., None]; return a * (1 - m) + (hexc(b) if isinstance(b, str) else b) * m
def relief(h, t, cols, deep=.5, cav=6, edge=.5, wrap=True):
    """h: height in dots. t: 0..1 place on the colour ramp. Light falls from the upper left; hollows go dark and cool, worn edges go light and warm."""
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * .5 * deep; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * .5 * deep
    if not wrap: gx[:, :1] = gx[:, -1:] = 0; gy[:1] = gy[-1:] = 0
    k = (gx * .42 + gy * .62 + .68) / np.sqrt(gx ** 2 + gy ** 2 + 1) / .68; c = (h - blur(h, cav)) / cav
    k = np.clip(k, .42, 1.55) * (1 + np.clip(c * edge, -.45, .28)); return A.shade(ramp(t + c * edge * .25, cols), k)
def paintly(img, r=3):
    """Brush look: every dot takes the average of the calmest of the four patches round it (a Kuwahara filter). Edges stay crisp, grain becomes dabs."""
    img = np.asarray(img, 'f4'); L = img @ np.array([.3, .59, .11], 'f4'); n = (r + 1) ** 2
    def box(a, oy, ox):
        for ax, o in ((0, oy), (1, ox)): p = np.concatenate([np.take(a, range(-r, 0), ax), a, np.take(a, range(0, r), ax)], ax); c = np.cumsum(p, ax, dtype='f8'); c = np.concatenate([np.zeros_like(np.take(c, [0], ax)), c], ax); k = a.shape[ax]; i = np.arange(k) + (0 if o < 0 else r); a = np.take(c, i + r + 1, ax) - np.take(c, i, ax)
        return a / n
    best = None
    for oy in (-1, 1):
        for ox in (-1, 1):
            m = box(L, oy, ox); v = box(L * L, oy, ox) - m * m; c = np.stack([box(img[..., q], oy, ox) for q in range(3)], -1)
            if best is None: best, out = v, c
            else: w = v < best; best = np.where(w, v, best); out = np.where(w[..., None], c, out)
    return out
def mossy(m, seed, w=None, h=None, gx=9, gy=9):
    """Soft cushions of moss, dark at their feet."""
    w, h = w or N, h or N; a = fbm(w, h, gx, gy, seed, 2); return relief(blur(a, 2) * 26 + blur(m, 4) * 12, .12 + .62 * a + .18 * m, MOSS, .30, 8, .5)
MOSS = ['#1e2417', '#333c23', '#4c5630', '#6d7341', '#94955c']
def pic(img): return Image.fromarray(np.clip(img, 0, 255).astype('uint8'))
def mask(fn, blur_=0, w=None, h=None):
    """Draws white shapes on black at the cell's size (coordinates 0..1 through the P helper of the draw function)."""
    im = Image.new('L', (w or N, h or N), 0); fn(ImageDraw.Draw(im)); im = im.filter(ImageFilter.GaussianBlur(blur_)) if blur_ else im; return np.asarray(im, float) / 255
def cracks(w, h, gx, gy, seed, thin=.014, where=.5):
    c = np.abs(fbm(w, h, gx, gy, seed, 4) - .5); return np.clip(1 - c / thin, 0, 1) * soft(noise(w, h, max(1, gx // 2), max(1, gy // 2), seed + 3), where, where + .15)

# ---------------------------------------------------------------- strips
STONE = ['#35353e', '#53525a', '#75726f', '#9a9388', '#bdb3a2']
BLOCKS = {}                                                       # strip seed -> where its painted blocks are, in metres, for the kit's raised stones
def paint_strip(name, fn, w, h): img = paintly(fn(w, h), 2); return img, BLOCKS.get(dict(crypt=3, field=17, ashlar=23).get(name))
def joints(r, rows, m, nmod, wmin, wmax, straddle):
    """Where the blocks of every row start and end. Joints repeat at whole modules: even rows have one there, odd rows have the same block lying across it."""
    out = []
    for row in range(rows):
        a = b = 0
        if row % 2: a, b = r.uniform(*straddle) * m, r.uniform(*straddle) * m
        tone = r.uniform(.3, .7); L = []
        for k in range(nmod):
            x0, x1 = k * m + b, (k + 1) * m - a; n = max(1, int(round((x1 - x0) / (r.uniform(wmin, wmax) * m)))); q = r.uniform(.72, 1.28, n); q = np.cumsum(q / q.sum()) * (x1 - x0) + x0; e = [x0] + list(q)
            L += [(e[i], e[i + 1], r.uniform(0, 1)) for i in range(n)]
            if row % 2: L.append(((k + 1) * m - a, (k + 1) * m + b, tone))
        out.append(L)
    return out
def tiled(w, h, nmod, gx, gy, s, n=3):
    """Noise that is the same in every module."""
    m = math.ceil(w / nmod); return fbm(m, h, gx, gy, s, n)[:, (((np.arange(w) + .5) * nmod / w % 1) * m).astype(int)]
def masonry(w, h, rows, nmod, seed, cols, wmin=.2, wmax=.34, straddle=(.10, .18), gap=3.5, bev=9, tall=10, rough=5, vary=.5, crack=1, moss=0, mosscol=('#3c4a24', '#66763a', '#93a055'), rowh=None, joint='#201f26'):
    """A wall of cut blocks out of a height map, with worn corners, chips and cracks."""
    r = np.random.default_rng(seed); m = w / nmod; X, Y = np.meshgrid(np.arange(w) + .5, np.arange(h) + .5); win = np.sin(np.pi * X / m) ** 2
    per = lambda gx, gy, s, n=3: tiled(w, h, nmod, gx, gy, s, n)
    def n2(gx, gy, s, n=3): return per(gx, gy, s, n) * (1 - win * .7) + fbm(w, h, gx * nmod, gy, s + 50, n) * win * .7
    wob, woy = (per(9, max(3, rows * 2), seed + 5) - .5) * 9, (per(9, max(3, rows * 2), seed + 9) - .5) * 7
    hh = np.zeros((h, w)); tt = np.zeros((h, w)); edge = np.zeros((h, w)); ys = np.cumsum([0] + list(rowh or [1 / rows] * rows)) * h
    JJ = joints(r, rows, m, nmod, wmin, wmax, straddle); BLOCKS[seed] = [[[a / m * 2, b / m * 2] for a, b, _ in L] for L in JJ]
    for row, L in enumerate(JJ):
        y0, y1 = ys[row], ys[row + 1]; sy = np.arange(max(0, int(y0) - 10), min(h, int(y1) + 11))
        for x0, x1, tone in L:                                     # only the dots near this block
            ix = np.ix_(sy, np.arange(int(x0) - 12, int(x1) + 13) % w); x, y = X[ix], Y[ix]; cx, bw = (x0 + x1) / 2, (x1 - x0) / 2; dx = (x + wob[ix] - cx + w / 2) % w - w / 2; ex = bw - gap - np.abs(dx); ey = np.minimum(y + woy[ix] - y0, y1 - y - woy[ix]) - gap; c = bev * 1.5
            e = np.where((ex < c) & (ey < c), c - np.hypot(c - ex, c - ey), np.minimum(ex, ey)); on = e > 0; hh[ix] = np.where(on, tall * soft(e, 0, bev) * (.82 + .3 * tone) + 2, hh[ix]); tt[ix] = np.where(on, tone, tt[ix]); edge[ix] = np.where(on, e, edge[ix])
    g = n2(5, max(3, rows * 2), seed + 31, 4); f = n2(22, max(6, rows * 8), seed + 41, 2); cr = cracks(w, h, 4 * nmod, max(2, rows), seed + 61, .010, .55) * win * crack
    hh = hh + np.where(edge > 0, (g - .5) * rough * 2.4 + (f - .5) * rough * .35 - cr * 7, 0)
    t = .46 + (tt - .5) * vary + (g - .5) * .42 + (f - .5) * .06 - cr * .2; img = relief(hh, t, cols, .36, 7, .5); img = mix(img, joint, np.clip(1 - edge / 2.5, 0, 1) * .8)
    if moss:
        q = n2(4, max(2, rows), seed + 71, 4) + (.45 - soft(edge, 0, 16)) * .20; mm = soft(q, 1 - moss, 1 - moss + .16); img = mix(img, mossy(mm, seed + 3, w, h, 14 * nmod, rows * 3), mm * .85)
    return img
def s_crypt(w, h): return masonry(w, h, 4, 6, 3, ['#363742', '#545460', '#767379', '#9c958f', '#c4b9a8'], wmin=.22, wmax=.36, tall=13, bev=11, rough=6)
def s_field(w, h): return masonry(w, h, 5, 6, 17, ['#3d3a38', '#5e5953', '#837b70', '#a89d8d', '#cbbfaa'], wmin=.12, wmax=.24, straddle=(.05, .09), tall=11, bev=10, rough=7, vary=.7, moss=.27, rowh=(.22, .17, .23, .18, .20))
def s_ashlar(w, h): return masonry(w, h, 3, 6, 23, ['#57514a', '#7f776b', '#a59b8a', '#c7bca6', '#e2d8c0'], wmin=.26, wmax=.40, straddle=(.12, .2), tall=8, bev=7, rough=4, vary=.45, moss=.18)
def wood(w, h, seed, cols, gx=8, gy=26, t=0.): 
    g = fbm(w, h, gx, gy, seed, 4); rings = np.sin((fbm(w, h, max(2, gx // 2), max(2, gy // 4), seed + 3, 3) * 7 + g * 2) * 2 * np.pi); return g * 7 + rings * 1.1, .22 + g * .55 + rings * .07 + t
def s_planks(w, h, rows=5, seed=12, cols=('#3a2517', '#5b3b22', '#7f5531', '#a37544', '#c4975f'), lmin=.9, lmax=2.1):
    r = np.random.default_rng(seed); X, Y = np.meshgrid(np.arange(w) + .5, np.arange(h) + .5); hh, tt = wood(w, h, seed, cols, 14, 40); rh = h / rows; hh = hh.copy(); tone = np.zeros((h, w)); ed = np.zeros((h, w)); mt = w / 10
    im = Image.new('L', (w, h), 0); d = ImageDraw.Draw(im)
    for row in range(rows):
        q = []; 
        while sum(q) < w / mt: q.append(r.uniform(lmin, lmax))
        q = np.cumsum([0] + [v * w / sum(q) for v in q]); off = r.uniform(0, w)
        for a, b in zip(q, q[1:]):
            cx = (a + b) / 2 + off; ix = np.ix_(np.arange(int(row * rh), min(h, int((row + 1) * rh) + 1)), np.arange(int(a + off) - 2, int(b + off) + 3) % w); y = Y[ix]; dx = (X[ix] - cx + w * 1.5) % w - w / 2; e = np.minimum((b - a) / 2 - np.abs(dx), np.minimum(y - row * rh, (row + 1) * rh - y)) - 1.8; on = (np.abs(dx) < (b - a) / 2) & (y >= row * rh) & (y < (row + 1) * rh); ed[ix] = np.where(on, e, ed[ix]); tone[ix] = np.where(on, r.uniform(-.17, .17), tone[ix])
            for s in (-1, 1):
                for yy in (.28, .72): x = (cx + s * ((b - a) / 2 - 12)) % w; y = (row + yy) * rh; d.ellipse([x - 4, y - 4, x + 4, y + 4], fill=255)
    nail = np.asarray(im.filter(ImageFilter.GaussianBlur(1)), float) / 255; hh = hh + 9 * soft(ed, 0, 7); img = relief(hh, tt + tone, cols, .34, 6, .5); img = mix(img, '#160d08', np.clip(1 - ed / 2.2, 0, 1) * .85); return mix(img, '#2a2526', nail * .9)
def rooftiles(w, h, rows, n, seed, cols, gapcol, rnd=.25, wood_=False, moss=0, chip=.15):
    """Overlapping roof tiles: each row lies over the one below it and throws a shadow on it."""
    r = np.random.default_rng(seed); X, Y = np.meshgrid(np.arange(w) + .5, np.arange(h) + .5); rh = h / rows; bw = w / n; f = fbm(w, h, 110, rows * 10, seed + 2, 2); g = fbm(w, h, 26, rows * 2, seed + 1, 4); gr = fbm(w, h, 220, rows * 3, seed + 3, 3)
    hh = np.zeros((h, w)); t = np.zeros((h, w)); sh = np.ones((h, w)); ed = np.zeros((h, w))
    for row in range(rows, -1, -1):
        q = r.uniform(.8, 1.2, n); q = np.cumsum(np.r_[0, q / q.sum() * w]) + (row % 2) * bw * .5
        for i in range(n):
            a, b = q[i], q[i + 1]; ix = np.ix_(np.arange(max(0, int((row - .35) * rh)), min(h, int((row + 1.3) * rh) + 14)), np.arange(int(a) - 4, int(b) + 5) % w)
            if not len(ix[0]): continue
            x, y = X[ix], Y[ix]; cx, hw = (a + b) / 2, (b - a) / 2; dx = (x - cx + w * 1.5) % w - w / 2; low = (row + 1) * rh - 3 + r.uniform(-chip, .04) * rh * .5; drop = rnd * rh * (np.abs(dx) / hw) ** 2.6; eb = low - drop - (y + (f[ix] - .5) * 3); ex = hw - 1.4 - np.abs(dx); e = np.minimum(eb, ex); on = (e > 0) & (y > row * rh - rh * .30)
            tone = r.uniform(0, 1); k = (y - row * rh) / rh; under = (~on) & (np.abs(dx) < hw) & (eb <= 0) & (eb > -12)
            for arr, v in ((hh, 9 * soft(e, 0, 6) + k * 7 + tone * 2), (t, .30 + .42 * tone), (sh, 1), (ed, e)): arr[ix] = np.where(on, v, arr[ix])
            sh[ix] = np.where(under, .55 + .45 * (-eb / 12), sh[ix])
    hh = hh + (f - .5) * 5 + (g - .5) * 5 + ((gr - .5) * 9 if wood_ else 0); img = relief(hh, t + (g - .5) * .35 + ((gr - .5) * .35 if wood_ else 0), cols, .33, 7, .45); img = mix(img, gapcol, np.clip(1 - ed / 2, 0, 1) * .8); img = img * sh[..., None]
    if moss: mm = soft(fbm(w, h, 20, rows, seed + 8, 4) + .1 * (1 - soft(ed, 0, 14)), 1 - moss, 1.14 - moss); img = mix(img, mossy(mm, seed + 4, w, h, 110, rows * 4), mm * .8)
    return img
def s_slate(w, h): return rooftiles(w, h, 4, 44, 51, ['#272a36', '#3d4352', '#586072', '#7d8595', '#a7adb6'], '#14151c', .10, moss=.24, chip=.3)
def s_shingle(w, h): return rooftiles(w, h, 4, 52, 52, ['#3c2218', '#613726', '#87513a', '#ab7150', '#c99670'], '#1a0e0a', .12, True, moss=.20, chip=.3)
def s_thatch(w, h):
    r = np.random.default_rng(8); im = pic(ramp(np.linspace(.75, .15, h)[:, None] * np.ones((1, w)), ['#3f2c17', '#6f5229', '#99763d', '#bd9a58'])); d = ImageDraw.Draw(im); n = 15000
    for i in range(n):
        x, y = r.uniform(0, w), -40 + (h + 20) * (1 - (i / n)); ln, dx = r.uniform(34, 80), r.uniform(-8, 8); c = tuple(int(v) for v in ramp(np.array([np.clip(.86 - y / h * .55 + r.uniform(-.3, .26), 0, 1)]), ['#38270f', '#6e5127', '#a17e42', '#c9a765', '#e6cd92'])[0])
        for o in (-w, 0, w): d.line([x + o, y, x + dx + o, y + ln], fill=c, width=int(r.integers(2, 5)))
    X, Y = grid(w, h); return A.shade(np.array(im, float), 1.08 - .55 * soft(Y, .84, 1) + 0 * X)
def s_plaster(w, h):
    X, Y = grid(w, h); n = fbm(w, h, 16, 3, 21, 4); s = fbm(w, h, 200, 20, 22, 2); cr = cracks(w, h, 30, 5, 40, .012, .5); hole = soft(fbm(w, h, 22, 4, 45, 4), .74, .78); hh = n * 14 + s * 1.3 - cr * 5 - hole * 6
    img = relief(hh, .35 + .5 * n +   .05 * s - .25 * soft(Y, .72, 1), ['#8f7a5a', '#b7a079', '#d3bf97', '#e8d9b6', '#f6ecd2'], .4, 6, .5); img = mix(img, '#6e5a42', cr * .6); br = masonry(w, h, 6, 20, 9, ['#54362c', '#7a4a3a', '#96604a', '#b07c60'], .3, .5, (.15, .2), 2, 4, 6, 3, crack=0); return mix(img, br, soft(hole, .55, .75))
def s_beam(w, h): hh, t = wood(w, h, 61, None, 16, 8); X, Y = grid(w, h); e = np.minimum(Y, 1 - Y) * h; return relief(hh * 1.1 + 9 * soft(e, 0, 9), t - .05 - cracks(w, h, 14, 2, 62, .02, .4) * .4, ['#25170f', '#40291a', '#5e3f27', '#7f5938', '#a17a50'], .36, 6, .5)
def s_frieze(w, h):
    """Carved band for walls and tombs: a running wave of leaves between two rolls. Repeats every 1 m."""
    n = 12; m = w / n
    def f(d):
        for i in range(-1, n * 2 + 1):                             # every half metre a ring with a four-leaved flower, a pointed bar between two rings
            x, cy, R = (i + .5) * m / 2, h / 2, h * .31; d.ellipse([x - R, cy - R, x + R, cy + R], outline=225, width=9)
            for k in range(4): a = k * math.pi / 2; u, v = x + math.cos(a) * R * .42, cy + math.sin(a) * R * .42; d.ellipse([u - R * .34, v - R * .34, u + R * .34, v + R * .34], fill=255)
            z = x + m / 4; d.polygon([(z - 11, h * .80), (z - 11, h * .38), (z, h * .18), (z + 11, h * .38), (z + 11, h * .80)], fill=235)
    a = mask(f, 3, w, h); X, Y = grid(w, h); roll = np.maximum(np.exp(-((Y - .09) / .05) ** 2), np.exp(-((Y - .91) / .05) ** 2)); g = tiled(w, h, 6, 6, 3, 71, 4); f2 = tiled(w, h, 6, 40, 10, 72, 2); hh = np.maximum(a, roll) * 14 + g * 7 + f2 * 3
    return relief(hh, .25 + .3 * np.maximum(a, roll) + .3 * g + .1 * f2, STONE, .42, 6, .7)
def s_coping(w, h):
    X, Y = grid(w, h); g = tiled(w, h, 6, 8, 3, 81, 4); f = tiled(w, h, 6, 50, 8, 82, 2); x = (X * 6 * 2 + .5) % 1; e = np.minimum(np.minimum(x, 1 - x) * w / 12, np.minimum(Y, 1 - Y) * h); return mix(relief(11 * soft(e, 0, 10) + g * 9 + f * 4, .3 + .5 * g + .1 * f, ['#3b3b45', '#5d5c64', '#858182', '#aea69c', '#d3c9b6'], .36, 6, .6), '#201f26', np.clip(1 - e / 2.5, 0, 1) * .8)
def s_iron(w, h): X, Y = grid(w, h); g = fbm(w, h, 60, 4, 91, 3); return relief(10 * soft(np.minimum(Y, 1 - Y) * h, 0, 8) + g * 4, .3 + .45 * g + .1 * (.5 - Y), ['#17181e', '#2c2e37', '#474a55', '#6f7380', '#a5a9b2'], .4, 5, .6)

STRIPS = [  # name, height px, metres per repeat, metres tall, painter
    ('crypt', 272, 12.0, 1.6, s_crypt), ('field', 160, 12.0, 1.2, s_field), ('ashlar', 128, 12.0, 1.2, s_ashlar), ('planks', 112, 10.0, 1.0, s_planks), ('slate', 112, 10.0, 1.0, s_slate), ('shingle', 112, 10.0, 1.0, s_shingle),
    ('thatch', 80, 10.0, 1.0, s_thatch), ('plaster', 128, 12.0, 1.2, s_plaster), ('beam', 40, 8.0, .25, s_beam), ('frieze', 56, 12.0, .33, s_frieze), ('coping', 40, 12.0, .22, s_coping), ('ironbar', 24, 6.0, .1, s_iron)]
MODULE = ('crypt', 'field', 'ashlar', 'frieze', 'coping', 'plaster')

# ---------------------------------------------------------------- cells
XX, YY = grid(N, N); EDGE = np.minimum(np.minimum(XX, 1 - XX), np.minimum(YY, 1 - YY)) * N; SEAL = {}
def f2(gx, gy, s, n=3): return fbm(N, N, gx, gy, s, n)
def slab(seed, cols=STONE, crack=1, worn=1., moss=0, edge=9, tone=0., stain=None):
    """One flagstone: worn edges, pits, fine cracks."""
    g, f = f2(3, 3, seed, 4), f2(26, 26, seed + 1, 2); wob = (f2(9, 9, seed + 2) - .5) * 9; e = EDGE + wob; cr = cracks(N, N, 3, 3, seed + 5, .013, .45) * crack; pit = soft(f2(18, 18, seed + 7, 2), .72, .84)
    h = 12 * soft(e, 0, edge) + (g - .5) * 15 * worn + (f - .5) * 1.4 - cr * 7 - pit * 1.2; img = relief(h, .46 + tone + (g - .5) * .6 + (f - .5) * .05 - cr * .15 - pit * .04, cols, .36, 8, .5, False); img = mix(img, '#1d1c22', np.clip(1 - e / 2.5, 0, 1) * .6)
    if moss: m = soft(f2(3, 3, seed + 9, 4) + .22 * (1 - soft(e, 0, 30)), 1 - moss, 1.14 - moss); img = mix(img, mossy(m, seed + 4), m * .9)
    if stain: m = soft(f2(2, 2, seed + 11, 4) - .35 * np.hypot(XX - .5, YY - .5), .38, .52); img = mix(img, img * .35 + hexc(stain) * .65, m * .9)
    return img
def rock(seed, cols, moss=None, strat=0):
    g, f, b = f2(3, 3, seed, 4), f2(24, 24, seed + 1, 2), f2(7, 7, seed + 2, 3); facet = np.abs(f2(4, 4, seed + 3, 2) - .5) * 2; cr = cracks(N, N, 4, 4, seed + 5, .016, .35); h = g * 22 + facet * 14 + (f - .5) * 1.5 - cr * 8 + b * 6
    img = relief(h, .30 + g * .45 + (b - .5) * .2 + (f - .5) * .05 + (.5 - YY) * .18 - cr * .2, cols, .30, 10, .6)
    if moss: m = soft(f2(4, 4, seed + 7, 4) + (.5 - YY) * .7, .52, .68); img = mix(img, mossy(m, seed + 4), m * .9)
    return img
def strata(seed, cols):
    """A face of layered rock: uneven beds that run on sideways, some standing out, with slanting cracks. Repeats up and down and sideways."""
    w1, w2, g, f = f2(3, 2, seed, 3), f2(6, 4, seed + 1, 3), f2(4, 4, seed + 2, 4), f2(24, 14, seed + 3, 2); y = (YY * 7 + (w1 - .5) * 1.5 + (w2 - .5) * .9) % 7; k = np.floor(y).astype(int); q = y - k; r = np.random.default_rng(seed); tone, out = r.random(7), r.random(7)
    bed = soft(q, 0, .16) * (1 - .55 * soft(q, .62, 1)); cr = cracks(N, N, 5, 3, seed + 7, .020, .45); h = bed * (6 + 9 * out[k]) + (g - .5) * 30 + (f - .5) * 6 - cr * 12
    return relief(h, .40 + (tone[k] - .5) * .30 + (g - .5) * .55 + (f - .5) * .16 - cr * .22, cols, .34, 9, .6)
def woodcell(seed, cols=('#3a2517', '#5b3b22', '#7f5531', '#a37544', '#c4975f'), boards=0, up=False, edge=0):
    h, t = wood(N, N, seed, None, 2, 16); h, t = h * 1.3, t
    if boards:
        q = (YY * boards) % 1; e = np.minimum(q, 1 - q) * N / boards; tone = np.random.default_rng(seed).uniform(-.14, .14, boards)[np.minimum((YY * boards).astype(int), boards - 1)]; h = h + 9 * soft(e, 0, 7); t = t + tone
    if edge: h = h + 8 * soft(EDGE, 0, edge)
    img = relief(h, t, cols, .34, 7, .5, False)
    if boards: img = mix(img, '#140c08', np.clip(1 - e / 2.5, 0, 1) * .85)
    return np.rot90(img).copy() if up else img
def metal(seed, cols, rust=0, rim=True, hammer=0):
    g, f = f2(3, 3, seed, 3), f2(3, 40, seed + 1, 2); dents = f2(9, 9, seed + 2, 2) if hammer else 0; h = g * 10 + f * 3 + dents * 14 * hammer + (8 * soft(EDGE, 0, 8) if rim else 0); t = .40 + .28 * np.cos((XX * 1.1 - .25 + YY * .3) * 2 * np.pi) + (.5 - YY) * .25 + (g - .5) * .3 + (f - .5) * .15; img = relief(h, t, cols, .34, 6, .6, False)
    if rust: m = soft(f2(5, 5, seed + 5, 4), 1 - rust, 1.18 - rust); img = mix(img, relief(f2(26, 26, seed + 6, 2) * 12, f2(9, 9, seed + 7, 3), ['#2e1a14', '#52301f', '#77472e', '#986446'], .5, 4, .5), m * .9)
    return img
def cloth(cols, seed, hem=None, folds=3, rag=0):
    g, f = f2(3, 2, seed, 3), f2(3, 2, seed + 1, 2); fo = np.sin((XX * folds + (f - .5) * .9) * 2 * np.pi); wv = np.sin(XX * 2 * np.pi * 42) * np.sin(YY * 2 * np.pi * 42); h = fo * 12 * np.clip(.25 + YY, 0, 1) + g * 10 + wv * 1.1; img = relief(h, .45 + fo * .16 + (g - .5) * .5 + (.5 - YY) * .15, cols, .34, 12, .5, False)
    if hem: m = mask(lambda d: [d.rectangle([0, N * .80, N, N * .92], fill=255)]) ; img = mix(img, relief(h + 5 * m, .5 + .25 * np.sin(XX * 2 * np.pi * 16) * (np.abs(YY - .86) < .03) + fo * .15, hem, .4, 6, .5, False), m)
    if rag: img = A.shade(img, 1 - .45 * soft(f2(6, 6, seed + 4, 4), .62, .7))
    return img
def leafy(cols, seed, count=420, size=(20, 38), sharp=.48, dark=.5):
    """Painted leaves in layers, each with its own shadow, lighter on top of darker."""
    r = np.random.default_rng(seed); im = pic(ramp(f2(3, 3, seed) * .22, cols)); d = ImageDraw.Draw(im)
    for i in range(count):
        q = i / count; x, y, a, s = r.uniform(0, N), r.uniform(0, N), r.uniform(0, 6.3), r.uniform(*size); c = ramp(np.array([np.clip(q * .74 + r.uniform(-.10, .26) + (.5 - y / N) * .22, 0, 1)]), cols)[0]; ca, sa = math.cos(a), math.sin(a); pts = [(ca * u * s - sa * v * s, sa * u * s + ca * v * s) for u, v in ((-1, 0), (-.35, -sharp), (.35, -sharp * .85), (1, 0), (.35, sharp * .85), (-.35, sharp))]; up = pts[1:3] if pts[1][1] < pts[4][1] else pts[4:]
        for ox in (-N, 0, N):
            for oy in (-N, 0, N):
                if not (-s < x + ox < N + s and -s < y + oy < N + s): continue
                P = [(x + ox + p[0], y + oy + p[1]) for p in pts]; d.polygon([(p[0] + 2, p[1] + 4) for p in P], fill=tuple(int(v * dark) for v in ramp(np.array([q * .3]), cols)[0])); d.polygon(P, fill=tuple(int(v) for v in c)); half = [P[0], P[1], P[2], P[3]] if pts[1][1] < pts[4][1] else [P[0], P[5], P[4], P[3]]; d.polygon(half, fill=tuple(int(min(255, v * 1.13)) for v in c)); d.line([P[0], P[3]], fill=tuple(int(v * .76) for v in c), width=2)
    return np.array(im.filter(ImageFilter.GaussianBlur(.7)), float)
def strokes(cols, seed, n=1500, ln=(26, 60), wide=(3, 7), slant=12, base=.2):
    r = np.random.default_rng(seed); im = pic(ramp(base + .2 * f2(4, 3, seed), cols)); d = ImageDraw.Draw(im)
    for i in range(n):
        q = i / n; x, y = r.uniform(-10, N + 10), -50 + r.uniform(0, N + 50); c = ramp(np.array([np.clip(q * .55 + (1 - y / N) * .25 + r.uniform(-.14, .22), 0, 1)]), cols)[0]; l = r.uniform(*ln); d.line([x, y, x + r.uniform(-slant, slant), y + l], fill=tuple(int(v) for v in c), width=int(r.integers(*wide)))
    return np.array(im.filter(ImageFilter.GaussianBlur(.6)), float)
def bark(seed, cols, gx=8, bands=0, moss=0):
    g = f2(gx, 2, seed, 3); k = np.abs(g - .5) * 2; f = f2(30, 12, seed + 1, 2); h = soft(k, .05, .45) * 18 + f * 5 + f2(3, 3, seed + 2) * 8; img = relief(h, .18 + soft(k, .05, .6) * .5 + (f - .5) * .25, cols, .34, 8, .6)
    if bands:
        r = np.random.default_rng(seed); m = mask(lambda d: [d.line([x, y, x + l, y + r.uniform(-3, 3)], fill=255, width=int(r.integers(4, 11))) for x, y, l in zip(r.uniform(0, N, 26), r.uniform(0, N, 26), r.uniform(14, 60, 26))], 1); img = mix(img, '#2f2a2a', m * .85)
    if moss: m = soft(f2(4, 4, seed + 7, 4) + (XX - .5) * .3, .58, .72); img = mix(img, mossy(m, seed + 4), m * .85)
    return img
def glow(cols, seed, core=True):
    t = YY * .9 + (f2(4, 3, seed) - .5) * .4 + .1 - (np.abs(XX - .5) * 2) ** 2 * .25; return ramp(t, cols), np.full((N, N), 255.)
def P(*q): return [(a * N, b * N) for a, b in q]
def carved(fn, seed, cols=STONE, bl=3, tall=15, edge=9, moss=0, lift=.25):
    """A stone panel with a raised picture: fn(draw) paints the raised parts white (greys = lower)."""
    a = mask(fn, bl); g, f = f2(3, 3, seed, 4), f2(28, 28, seed + 1, 2); frame = soft(EDGE, 0, edge) - .75 * soft(EDGE, 18, 23); cr = cracks(N, N, 3, 3, seed + 5, .012, .55); h = np.maximum(a * tall, frame * 14) + g * 9 + f * 1.2 - cr * 7
    img = relief(h, .22 + lift * np.maximum(a, frame * .9) + g * .36 + (f - .5) * .05, cols, .42, 8, .7, False)
    if moss: m = soft(f2(3, 3, seed + 9, 4) + (YY - .5) * .35, 1 - moss, 1.14 - moss); img = mix(img, mossy(m, seed + 4), m * .85)
    return img
def star(d, cx, cy, r, n=8, inner=.5, fill=255, rot=-math.pi / 2): d.polygon([(N * (cx + math.cos(rot + i * math.pi / n) * r * (1 if i % 2 == 0 else inner)), N * (cy + math.sin(rot + i * math.pi / n) * r * (1 if i % 2 == 0 else inner))) for i in range(n * 2)], fill=fill)
def crown(d, cx, cy, s, fill=255):
    """The old king's sign: a crown with five points over a bar."""
    d.polygon(P(*[(cx + x * s, cy + y * s) for x, y in ((-.5, .25), (-.58, -.30), (-.30, -.02), (-.20, -.42), (0, -.08), (.20, -.42), (.30, -.02), (.58, -.30), (.5, .25))]), fill=fill); d.rectangle([N * (cx - .5 * s), N * (cy + .32 * s), N * (cx + .5 * s), N * (cy + .46 * s)], fill=fill)
    for x, y in ((-.58, -.36), (-.20, -.48), (.20, -.48), (.58, -.36)): d.ellipse([N * (cx + (x - .07) * s), N * (cy + (y - .07) * s), N * (cx + (x + .07) * s), N * (cy + (y + .07) * s)], fill=fill)
def d_rose(d):
    d.ellipse([.16 * N, .16 * N, .84 * N, .84 * N], fill=150); d.ellipse([.23 * N, .23 * N, .77 * N, .77 * N], fill=60)
    for k in range(8): a = k * math.pi / 4; x, y = .5 + .165 * math.cos(a), .5 + .165 * math.sin(a); d.ellipse([(x - .07) * N, (y - .07) * N, (x + .07) * N, (y + .07) * N], fill=255)
    d.ellipse([.42 * N, .42 * N, .58 * N, .58 * N], fill=255)
    for x in (.14, .86):
        for y in (.14, .86): d.ellipse([(x - .035) * N, (y - .035) * N, (x + .035) * N, (y + .035) * N], fill=220)
def d_arches(d):
    for cx in (.30, .70):
        d.polygon(P((cx - .16, .84), (cx - .16, .40), (cx, .16), (cx + .16, .40), (cx + .16, .84)), fill=230); d.polygon(P((cx - .105, .84), (cx - .105, .42), (cx, .255), (cx + .105, .42), (cx + .105, .84)), fill=40); d.ellipse([(cx - .05) * N, .42 * N, (cx + .05) * N, .52 * N], fill=230); d.polygon(P((cx - .07, .84), (cx - .05, .53), (cx + .05, .53), (cx + .07, .84)), fill=210)
def d_knot(d):
    """One endless band woven through itself in a five-leaved ring."""
    T = np.linspace(0, 4 * math.pi, 241); pt = lambda t: ((.5 + (.245 + .125 * math.cos(2.5 * t)) * math.cos(t)) * N, (.5 + (.245 + .125 * math.cos(2.5 * t)) * math.sin(t)) * N); seg = sorted(zip(T, T[1:]), key=lambda q: math.sin(2.5 * (q[0] + q[1]) / 2))
    for lo in range(0, 240, 20):
        part = seg[lo:lo + 20]
        for w, c in ((34, 20), (22, 245)): [d.line([pt(t0 - .03), pt(t1 + .03)], fill=c, width=w) for t0, t1 in part]
    for x, y in ((.14, .14), (.86, .14), (.14, .86), (.86, .86), (.5, .5)): d.ellipse([(x - .04) * N, (y - .04) * N, (x + .04) * N, (y + .04) * N], fill=225)
def d_crown(d): crown(d, .5, .52, .52)
def d_candle(d): d.rectangle([.42 * N, .46 * N, .58 * N, .78 * N], fill=230); d.ellipse([.43 * N, .22 * N, .57 * N, .42 * N], fill=255); d.polygon(P((.5, .13), (.44, .30), (.56, .30)), fill=255); d.rectangle([.32 * N, .78 * N, .68 * N, .85 * N], fill=230); [d.line(P((.5 + .17 * math.cos(a), .32 + .17 * math.sin(a)), (.5 + .30 * math.cos(a), .32 + .30 * math.sin(a))), fill=190, width=7) for a in np.linspace(math.pi, 2 * math.pi, 7)]
def d_lines(d):
    r = np.random.default_rng(3)
    for j, (a, b) in enumerate(((.25, .75), (.20, .80), (.24, .70), (.20, .78), (.30, .68))):
        x = a; y = .34 + j * .11
        while x < b: l = r.uniform(.03, .09); d.rectangle([x * N, y * N, (x + l) * N, (y + .035) * N], fill=255); x += l + .025
def d_flower(d):
    for k in range(5): a = k * 2 * math.pi / 5 - math.pi / 2; x, y = .5 + .085 * math.cos(a), .24 + .085 * math.sin(a); d.ellipse([(x - .058) * N, (y - .058) * N, (x + .058) * N, (y + .058) * N], fill=255)
    d.ellipse([.465 * N, .205 * N, .535 * N, .275 * N], fill=110); d.line(P((.5, .36), (.5, .46)), fill=230, width=9); d.polygon(P((.5, .44), (.40, .37), (.44, .45)), fill=230); d.polygon(P((.5, .44), (.60, .37), (.56, .45)), fill=230)
def gravetext(seed, top, cols, moss):
    """Front of a gravestone: a sign above, worn lines of carved letters below."""
    a = mask(top, 2.4); t = mask(d_lines, 1); g, f = f2(3, 3, seed, 4), f2(28, 28, seed + 1, 2); cr = cracks(N, N, 3, 3, seed + 5, .013, .5); h = a * 12 - t * 7 * (YY > .5) * soft(f2(4, 4, seed + 2), .25, .5) + g * 12 + f * 1.2 - cr * 8; img = relief(h, .40 + .12 * a - .18 * t * (YY > .5) + (g - .5) * .5 + (f - .5) * .05 - cr * .2, cols, .42, 8, .6, False); m = soft(f2(3, 3, seed + 9, 4) + (YY - .5) * .45, 1 - moss, 1.14 - moss); return mix(img, mossy(m, seed + 4), m * .88)
def runes(on, seed=12):
    r = np.random.default_rng(seed)
    def f(d):
        for i in range(4):
            cx = (.125 + .25 * i) * N; cy = .5 * N; s = N * .17; d.line([(cx, cy - s * 1.35), (cx, cy + s * 1.35)], fill=255, width=13)
            for q in r.choice(4, 2, replace=False): y = cy + (q - 1.5) * s * .75; k = r.choice([-1, 1]); d.line([(cx, y), (cx + k * s * .55, y - s * .5)], fill=255, width=12)
            if i % 2: d.ellipse([cx - 15, cy - 15, cx + 15, cy + 15], outline=255, width=9)
    a = mask(f, 1.5); b = blur(a, 9); g, fi = f2(3, 3, 33, 4), f2(28, 28, 34, 2); img = relief(-a * 12 + g * 11 + fi * 1.2, .38 + (g - .5) * .45 - .2 * a + (fi - .5) * .1, STONE, .4, 8, .6, False)
    if not on: return img
    img = mix(img, '#3fb7d8', b * 1.5); img = mix(img, '#dffcff', soft(a, .3, .8)); return img, np.clip(soft(a, .2, .7) * 255 + np.clip(b * 1.5, 0, 1) * 150, 0, 255)
def skullcell(): 
    def eyes(d):
        for s in (-1, 1): d.ellipse([(.5 + s * .19 - .125) * N, .34 * N, (.5 + s * .19 + .125) * N, .60 * N], fill=255)
        d.polygon(P((.5, .56), (.435, .70), (.565, .70)), fill=255)
    def teeth(d): [d.rectangle([(.30 + i * .058) * N, .77 * N, (.30 + i * .058 + .012) * N, .93 * N], fill=255) for i in range(8)]; d.rectangle([.28 * N, .845 * N, .72 * N, .86 * N], fill=255)
    e, t = mask(eyes, 3), mask(teeth, 1); g, f = f2(3, 3, 195, 4), f2(20, 20, 196, 2); img = relief(-e * 20 - t * 7 + g * 10 + f * 3, .62 + (g - .5) * .4 - .2 * np.clip(YY - .6, 0, 1), BONE, .42, 9, .6, False); return mix(mix(img, '#170f12', soft(e, .35, .8)), '#3a2a20', t * .8)
BONE = ['#4f4030', '#85714f', '#b5a077', '#d8c8a0', '#f3ead0']
def window(lit=True, seed=5, lead=False):
    """Window with a frame and crossed bars. Lit ones glow from inside, brighter low down where the lamp stands."""
    def bars(d):
        d.rectangle([0, 0, N, N], outline=255, width=26)
        if lead:
            for k in range(-4, 9): d.line(P((k / 4, 0), (k / 4 + 1, 1)), fill=255, width=8); d.line(P((k / 4 + 1, 0), (k / 4, 1)), fill=255, width=8)
        else: d.rectangle([.5 * N - 9, 0, .5 * N + 9, N], fill=255); d.rectangle([0, .42 * N - 8, N, .42 * N + 8], fill=255)
    b = mask(bars, .8); g = f2(5, 5, seed, 3); h, t = wood(N, N, 7, None, 3, 10); fr = relief(h + blur(b, 3) * 14, t, ['#25170f', '#40291a', '#5e3f27', '#7f5938', '#a17a50'], .4, 5, .6, False)
    if not lit: gl = ramp(.25 + .5 * (1 - YY) + .3 * (g - .5) + .25 * (np.abs((XX + YY * .6) % .5 - .2) < .05), ['#10141d', '#22304a', '#41587a', '#8ba3b8']); return mix(gl, fr, b)
    k = 1.05 - 1.15 * np.hypot((XX - .5) * .9, YY - .66) + (g - .5) * .28; gl = ramp(k, ['#9a4412', '#e07f22', '#ffb84a', '#ffe08a', '#fff6cf']); return mix(gl, fr * .8 + hexc('#c86a20') * .12, b), (1 - b) * 235
def stained(seed=6):
    """Chapel window: coloured glass in lead, a crown over a candle."""
    cols = [hexc(c) for c in ('#d84a2c', '#f0a32e', '#3e7fc4', '#6a4bb0', '#3f9a6a', '#f6d466')]; r = np.random.default_rng(seed); p = r.random((46, 2)); D = np.stack([np.hypot(XX - a, YY - b) for a, b in p]); o = np.sort(D, 0); who = np.argmin(D, 0); lead = np.clip(1 - (o[1] - o[0]) * N / 7, 0, 1); img = np.array(cols)[np.r_[r.integers(0, 6, 46)][who]]; sign = mask(lambda d: (crown(d, .5, .30, .44), d.rectangle([.44 * N, .52 * N, .56 * N, .84 * N], fill=255)), 1); img = mix(img, '#ffe9a0', soft(sign, .4, .7)); k = .75 + .5 * f2(4, 4, 8) ; img = img * k[..., None]; lead = np.maximum(lead, np.clip(1 - np.abs(blur(sign, 2) - .5) / .25, 0, 1)); lead = np.maximum(lead, (EDGE < 11) * 1.); return mix(img, '#191a20', lead), (1 - lead) * 215
def doorcell(cols, iron, seed, studs=True, glass=False):
    h, t = wood(N, N, seed, None, 2, 16); h, t = np.rot90(h).copy(), np.rot90(t).copy(); q = (XX * 5) % 1; e = np.minimum(q, 1 - q) * N / 5; r = np.random.default_rng(seed); h = h + 9 * soft(e, 0, 7); t = t + r.uniform(-.1, .1, 5)[np.minimum((XX * 5).astype(int), 4)]; img = mix(relief(h, t, cols, .34, 7, .5, False), '#120b07', np.clip(1 - e / 2.5, 0, 1) * .85)
    def f(d):
        for y in (.20, .76): d.rectangle([0, (y - .035) * N, .80 * N, (y + .035) * N], fill=255); d.polygon(P((.78, y - .06), (.92, y), (.78, y + .06)), fill=255)
    def g(d):
        for y in (.20, .76): [d.ellipse([(x - .018) * N, (y - .018) * N, (x + .018) * N, (y + .018) * N], fill=255) for x in (.1, .3, .5, .7)]
        d.ellipse([.80 * N, .46 * N, .92 * N, .56 * N], outline=255, width=9)
    m = mask(f, 1); im = relief(blur(m, 3) * 16 + mask(g, 1.5) * 10 + f2(20, 20, 9, 2) * 5, .4 + .35 * mask(g, 1) + .2 * f2(5, 5, 8), iron, .4, 5, .6, False); return mix(img, im, np.maximum(m, mask(g, .8)))
def crate():
    h, t = wood(N, N, 16, None, 2, 16); q = (YY * 4) % 1; e = np.minimum(q, 1 - q) * N / 4; base = mix(relief(h + 8 * soft(e, 0, 6), t - .05, WOOD, .34, 7, .5, False), '#140c08', np.clip(1 - e / 2.5, 0, 1) * .85); fr = mask(lambda d: (d.line(P((.1, .9), (.9, .1)), fill=255, width=38), d.rectangle([0, 0, N, N], outline=255, width=34)), .8); nail = mask(lambda d: [d.ellipse([x * N - 6, y * N - 6, x * N + 6, y * N + 6], fill=255) for x in (.065, .935) for y in (.065, .5, .935)], 1); im = relief(h * .8 + blur(fr, 3) * 18, t + .10, WOOD, .36, 6, .6, False); dark = np.clip(blur(np.roll(fr, (7, 4), (0, 1)), 5) - fr, 0, 1); return mix(mix(base * (1 - .55 * dark[..., None]), im, fr), '#2b2830', nail)
WOOD = ['#3a2517', '#5b3b22', '#7f5531', '#a37544', '#c4975f']
def staves():
    h, t = wood(N, N, 15, None, 2, 14); h, t = np.rot90(h).copy(), np.rot90(t).copy(); q = (XX * 6) % 1; e = np.minimum(q, 1 - q) * N / 6; b = mix(relief(h + 8 * soft(e, 0, 6), t, WOOD, .34, 7, .5), '#140c08', np.clip(1 - e / 2.5, 0, 1) * .8); m = ((np.abs(YY - .16) < .05) | (np.abs(YY - .5) < .045) | (np.abs(YY - .84) < .05)) * 1.; im = relief(blur(m, 2.5) * 14 + f2(20, 20, 4, 2) * 5, .35 + .4 * f2(12, 2, 5), IRON, .4, 5, .6); return mix(b, im, m)
IRON = ['#17181e', '#2c2e37', '#474a55', '#6f7380', '#a5a9b2']
def wheel():
    x, y = XX - .5, YY - .5; r = np.hypot(x, y); a = np.arctan2(y, x); h, t = wood(N, N, 18, None, 4, 6); sp = np.abs(((a / (2 * np.pi) * 8) % 1) - .5) * 2 * np.pi / 8 * r > (np.pi / 8 * r - .036); on = ((r > .34) | (r < .13) | sp) * 1.; img = mix(np.zeros((N, N, 3)) + hexc('#15100c'), relief(h * .6 + blur(on, 3) * 16, t, WOOD, .4, 6, .6, False), on); tyre = (r > .44) | (r < .05); return mix(img, metal(7, IRON), tyre * 1.)
def rings(): r = np.hypot(XX - .48, YY - .52) + (f2(4, 4, 3) - .5) * .06; return mix(relief(np.sin(r * 80) * 3 + f2(20, 20, 4) * 4, .55 + .18 * np.sin(r * 80) + .2 * f2(6, 6, 5) - .5 * soft(r, .1, .5) * .3, ['#5b3b22', '#8c643b', '#b88d57', '#dcb880'], .4, 6, .4), '#3a2517', soft(r, .45, .48))
def rope(): u = (XX * 4 + YY * 8); return relief(np.sin(u * 2 * np.pi) * 9 + f2(40, 40, 3) * 4, .5 + .25 * np.sin(u * 2 * np.pi) + .2 * (f2(20, 20, 4) - .5), ['#45351f', '#77603a', '#a78b5a', '#d3bb85'], .4, 5, .6)
def carpet(edge):
    """Old crypt carpet. Middle: small crowns in a lattice. Edge: gold border along the left side."""
    w = f2(60, 60, 4, 2); worn = soft(f2(3, 3, 5, 4), .62, .78)
    def f(d):
        if edge: d.rectangle([.10 * N, 0, .17 * N, N], fill=255); d.rectangle([.37 * N, 0, .41 * N, N], fill=255); [star(d, .27, (i + .5) / 4, .075, 4, .5) for i in range(4)]; [d.ellipse([.25 * N, (i / 4 - .025) * N, .29 * N, (i / 4 + .025) * N], fill=255) for i in range(5)]; crown(d, .72, .5, .22)
        else: crown(d, .5, .5, .30); [star(d, x, y, .09, 4, .45) for x in (0, 1) for y in (0, 1)]; [d.line(P(a, b), fill=170, width=5) for a, b in (((.08, .08), (.32, .32)), ((.92, .08), (.68, .32)), ((.08, .92), (.32, .68)), ((.92, .92), (.68, .68)))]
    m = mask(f, 1); base = relief(w * 5 + m * 4 + f2(4, 4, 6) * 8, .45 + (w - .5) * .3 + (f2(4, 4, 6) - .5) * .4, ['#2b0a0f', '#521319', '#7d2024', '#a63a33'], .4, 6, .5); g = relief(w * 5 + m * 4, .5 + (w - .5) * .5, ['#4f3412', '#8d6424', '#c49540', '#e8c872'], .4, 5, .5); img = mix(base, g, m * (1 - .7 * worn))
    if edge: img = mix(img, '#1c0a0c', (XX < .05) * (.4 + .6 * (np.sin(YY * 2 * np.pi * 26) > 0)))
    return mix(img, '#4a3a33', worn * .35)
def pages():
    def f(d):
        r = np.random.default_rng(4)
        for sx in (.07, .56):
            for j in range(11):
                x = sx; y = .12 + j * .07
                while x < sx + .36: l = r.uniform(.02, .07); d.rectangle([x * N, y * N, min(x + l, sx + .37) * N, (y + .016) * N], fill=255); x += l + .015
    img = relief(f2(5, 5, 5) * 9 - 16 * np.exp(-((XX - .5) / .03) ** 2), .62 + .3 * (f2(4, 4, 6) - .5) - .4 * np.exp(-((XX - .5) / .07) ** 2), ['#6d5433', '#a98a58', '#d6bd88', '#f0e0b6'], .4, 8, .5, False); img = mix(img, '#4a2f20', mask(f, .6) * .8); return mix(img, '#9c2b22', mask(lambda d: d.rectangle([.07 * N, .11 * N, .13 * N, .18 * N], fill=255)))
def sign(kind):
    """Hanging shop signs, a clear picture each and no words."""
    b = woodcell(77 + len(kind), ('#2c1b11', '#472d1b', '#654527', '#866039', '#a98250'), 3, edge=10); c1, c2, c3 = '#f0d79a', '#c99a4a', '#6d4a1c'
    def f(d):
        if kind == 'smith': d.polygon(P((.20, .44), (.34, .40), (.80, .40), (.80, .50), (.62, .54), (.58, .64), (.70, .74), (.70, .80), (.32, .80), (.32, .74), (.44, .64), (.42, .54), (.30, .52)), fill=255); d.rectangle([.44 * N, .16 * N, .74 * N, .30 * N], fill=255); d.rectangle([.56 * N, .28 * N, .62 * N, .40 * N], fill=255)
        if kind == 'merchant': [d.ellipse([(x - r) * N, (y - r) * N, (x + r) * N, (y + r) * N], fill=v) for x, y, r, v in ((.36, .66, .15, 190), (.64, .66, .15, 190), (.50, .44, .17, 255))]; d.line(P((.25, .22), (.75, .22)), fill=255, width=9)
        if kind == 'tavern': d.rounded_rectangle([.28 * N, .36 * N, .62 * N, .82 * N], 12, fill=255); d.arc([.52 * N, .44 * N, .80 * N, .72 * N], -95, 95, fill=255, width=15); [d.ellipse([(x - .085) * N, (.30 - .07 * (i % 2)) * N, (x + .085) * N, (.45 - .07 * (i % 2)) * N], fill=255) for i, x in enumerate((.31, .42, .53, .60))]
        if kind == 'mercenary':
            for s in (-1, 1): d.line(P((.5 - s * .28, .18), (.5 + s * .22, .72)), fill=255, width=16); d.line(P((.5 + s * .08, .72), (.5 + s * .30, .58)), fill=255, width=12); d.line(P((.5 + s * .22, .72), (.5 + s * .29, .82)), fill=255, width=15)
        if kind == 'crown': crown(d, .5, .5, .5)
    m = mask(f, 1); sh = np.clip(blur(np.roll(m, (6, 5), (0, 1)), 3) - m, 0, 1); return mix(b * (1 - .6 * sh[..., None]), relief(blur(m, 3) * 16 + f2(12, 12, 3) * 4, .45 + .35 * m + .3 * (f2(5, 5, 4) - .5), [c3, c2, c1, '#fff4cf'], .4, 6, .6, False), soft(m, .3, .6))
def notices():
    b = woodcell(91, boards=4, edge=6); im = pic(b); d = ImageDraw.Draw(im); r = np.random.default_rng(8)
    for x, y, w, h, a in ((.08, .10, .25, .34, -4), (.38, .07, .22, .28, 3), (.66, .12, .26, .36, -2), (.14, .54, .24, .34, 5), (.44, .44, .24, .40, -3), (.72, .56, .20, .30, 4)):
        q = Image.new('RGBA', (int(w * N), int(h * N)), (*(int(v) for v in ramp(np.array([r.uniform(.4, 1)]), ['#b99c66', '#dcc692', '#f1e3bd'])[0]), 255)); e = ImageDraw.Draw(q); W, H = q.size; [e.line([W * .14, H * (.30 + k * .13), W * r.uniform(.6, .88), H * (.30 + k * .13)], fill=(86, 58, 40), width=3) for k in range(5)]; e.rectangle([W * .2, H * .08, W * .8, H * .19], fill=(120, 40, 32) if r.random() < .5 else (70, 48, 34)); q = q.rotate(a, expand=True, resample=Image.BICUBIC); s = Image.new('RGBA', q.size, (18, 10, 6, 150)); im.paste(s, (int(x * N + 4), int(y * N + 6)), q.split()[3].point(lambda v: v // 2)); im.paste(q, (int(x * N), int(y * N)), q); cx = int((x + w / 2) * N); cy = int(y * N + 10); d.ellipse([cx - 5, cy - 5, cx + 5, cy + 5], fill=(190, 60, 46)); d.ellipse([cx - 3, cy - 4, cx + 1, cy], fill=(250, 180, 150))
    return np.array(im, float)
def stripes(a, b, seed): m = soft(np.abs(((XX * 4) % 1) - .5), .24, .26); A_ = cloth(a, seed, folds=2); return mix(A_, cloth(b, seed, folds=2), m)
def veg(cols, seed, n=5):
    r = np.random.default_rng(seed); im = pic(np.zeros((N, N, 3)) + hexc(cols[0]) * .5); d = ImageDraw.Draw(im); w = N / n
    for j in range(-1, n + 1):
        for i in range(-1, n + 1):
            x, y = (i + .5 + (j % 2) * .5) * w + r.uniform(-6, 6), (j + .5) * w + r.uniform(-6, 6); c = ramp(np.array([r.uniform(.25, .85)]), cols)[0]; q = w * .60; d.ellipse([x - q, y - q + 5, x + q, y + q + 5], fill=tuple(int(v * .4) for v in c)); d.ellipse([x - q, y - q, x + q, y + q], fill=tuple(int(v * .78) for v in c)); d.ellipse([x - q * .85, y - q * .9, x + q * .7, y + q * .6], fill=tuple(int(v) for v in c)); d.ellipse([x - q * .5, y - q * .6, x - q * .05, y - q * .2], fill=tuple(int(min(255, v * 1.35)) for v in c))
    return np.array(im.filter(ImageFilter.GaussianBlur(1)), float)
def webcell(): return ramp(.5 + .5 * f2(20, 20, 3), ['#8f8d92', '#c9c7c8', '#f2f0ee'])
def water():
    g = f2(4, 4, 3, 3); w = np.sin((YY * 7 + g * 2.4) * 2 * np.pi); return relief(w * 2 + g * 8, .3 + .22 * w + .35 * (g - .5), ['#0c1a20', '#17323a', '#2c5558', '#6f9a92'], .4, 6, .4)
def coal(hot=1):
    r = np.random.default_rng(44); p = r.random((60, 2)); D = np.stack([np.hypot((XX - a + .5) % 1 - .5, (YY - b + .5) % 1 - .5) for a, b in p]); o = np.sort(D, 0); e = (o[1] - o[0]) * N; img = relief(12 * soft(e, 0, 14) + f2(20, 20, 5) * 6, .3 + .5 * f2(20, 20, 5), ['#0f0c0d', '#241c1b', '#3d302c', '#5e4c44'], .4, 7, .6); g = np.clip(1 - e / 9, 0, 1) * soft(f2(4, 4, 9), .2, .5) * hot; return mix(mix(img, '#e0480e', np.clip(g * 1.6, 0, 1)), '#ffd060', soft(g, .6, 1)), g * 255
def soil(): g, f = f2(4, 4, 7, 4), f2(20, 20, 8, 3); return relief(g * 18 + f * 12, .15 + .5 * g + .35 * f, ['#201610', '#3a291c', '#573f2b', '#775a3f'], .4, 7, .6)
def feathers(): 
    im = pic(ramp(f2(4, 4, 5) * .4, ['#0e0e14', '#1d1f2b', '#343a4e'])); d = ImageDraw.Draw(im)
    for j in range(-1, 9):
        for i in range(-1, 8): x, y = (i + (j % 2) * .5) * 36, j * 32; d.ellipse([x, y - 20, x + 40, y + 44], fill=(12, 12, 18)); d.ellipse([x + 2, y - 22, x + 38, y + 38], fill=(38 + 6 * (i % 3), 42 + 5 * (j % 3), 58)); d.arc([x + 5, y - 18, x + 35, y + 32], 30, 120, fill=(92, 104, 140), width=4)
    return np.array(im.filter(ImageFilter.GaussianBlur(.8)), float)
def lantern(): 
    def f(d): d.rectangle([0, 0, N, N], outline=255, width=30); d.rectangle([.5 * N - 9, 0, .5 * N + 9, N], fill=255)
    b = mask(f, .8); k = 1.1 - 1.3 * np.hypot((XX - .5), YY - .58); return mix(ramp(k, ['#b0480e', '#f08a24', '#ffc454', '#fff0b0', '#ffffff']), metal(5, IRON), b), (1 - b) * 255
def cap(cols, seed):
    r = np.random.default_rng(seed); g = f2(3, 3, seed); im = relief(g * 14, .4 + .5 * (g - .5) + .4 * (.5 - YY), cols, .4, 8, .5); m = mask(lambda d: [d.ellipse([x - s, y - s * .8, x + s, y + s * .8], fill=255) for x, y, s in zip(r.uniform(10, N - 10, 14), r.uniform(10, N - 10, 14), r.uniform(8, 19, 14))], 1); return mix(im, '#f0e2c0', m)
def cobble(seed, cols, n=5, moss=0):
    """Rounded street stones, fitted together; repeats."""
    r = np.random.default_rng(seed); p = np.array([((i + .5 + (j % 2) * .5 + r.uniform(-.2, .2)) / n, (j + .5 + r.uniform(-.2, .2)) / n) for i in range(n) for j in range(n)]); D = np.stack([np.hypot((XX - a + .5) % 1 - .5, (YY - b + .5) % 1 - .5) for a, b in p]); o = np.sort(D, 0); e = (o[1] - o[0]) * N; who = r.random(len(p))[np.argmin(D, 0)]; f = f2(22, 22, seed + 1, 2); img = mix(relief(20 * soft(e, 0, 34) ** .7 + f * 5, .25 + .4 * who + .3 * (f - .5), cols, .34, 10, .6), '#231c17', np.clip(1 - e / 6, 0, 1) * .8); return img
def rag_hide(cols, seed): return strokes(cols, seed, 1300, (30, 66), (3, 7), 14)
AUT = dict(rust=['#33120b', '#6a2413', '#a5431c', '#d8722a', '#f2a850'], gold=['#3f2a0c', '#7a5415', '#b98522', '#e6b53c', '#f8dd80'], brown=['#2a1a10', '#50341d', '#7d552e', '#a97c48', '#cfa56c'], moss=['#242a12', '#434a1e', '#6c6c2c', '#98904a', '#c4b674'])
BROAD = 'cstone flag_a flag_b flag_c flag_d flag_moss flag_crack flag_blood rock mossrock pale palemoss gstone bstone wallfill strata bone soil bark deadbark barkmoss wood woodgrey boards boardsgrey moss'.split()
def cells():
    c = {}
    def Q(n, v):
        im, a = v if isinstance(v, tuple) else (v, np.zeros((N, N))); c[n] = (paintly(im, 3 if n in BROAD else 2), a)
    # crypt
    CR = ['#363742', '#545460', '#767379', '#9c958f', '#c4b9a8']
    for i, k in enumerate('abcd'): Q('flag_' + k, slab(300 + i * 20, CR, crack=(.5, 1, .2, .8)[i], tone=(.02, -.06, .07, -.01)[i]))
    Q('flag_moss', slab(390, CR, moss=.33)); Q('flag_crack', slab(400, CR, crack=1.4, worn=1.6, tone=-.05)); Q('flag_blood', slab(410, CR, stain='#3a0d10', tone=-.05)); Q('wallfill', relief(f2(7, 7, 420, 3) * 24 + f2(24, 24, 421, 2) * 8, .12 + .45 * f2(7, 7, 420, 3) + .2 * f2(24, 24, 421, 2), ['#1b1b22', '#2f2f38', '#4a4850', '#6b676a'], .3, 8, .6))
    Q('cstone', slab(430, CR, edge=3, crack=.5, tone=.03)); Q('carpet', carpet(False)); Q('carpet_edge', carpet(True)); Q('rock', rock(220, ['#2f2e33', '#504e50', '#757170', '#9d968c', '#c3b9a8'])); Q('mossrock', rock(222, ['#2f2e33', '#504e50', '#757170', '#9d968c', '#c3b9a8'], ['#2b3320', '#48532f', '#6b7243'])); PALE = ['#8a8375', '#a69f8e', '#bdb5a1', '#d2c9b3', '#e9e1cb']; Q('pale', rock(224, PALE)); Q('palemoss', rock(226, PALE, ['#343b25', '#525a35', '#787d4c']))
    Q('rose', carved(d_rose, 230, CR)); Q('arches', carved(d_arches, 232, CR)); Q('knot', carved(d_knot, 234, CR)); Q('crownstone', carved(d_crown, 236, CR)); Q('cknot', carved(d_knot, 238, PALE, lift=.2)); Q('carches', carved(d_arches, 239, PALE, lift=.2))
    GR = ['#36373a', '#55565a', '#7a7a78', '#a19e94', '#c6c0b0']; BR = ['#3c322b', '#5f5146', '#857566', '#ab9b88', '#cfc0aa']
    Q('grave_crown', gravetext(240, lambda d: crown(d, .5, .24, .26), GR, .32)); Q('grave_candle', gravetext(244, lambda d: (d.rectangle([.46 * N, .24 * N, .54 * N, .42 * N], fill=255), d.ellipse([.455 * N, .10 * N, .545 * N, .23 * N], fill=255)), BR, .26)); Q('grave_rose', gravetext(248, d_flower, GR, .40)); Q('grave_star', gravetext(252, lambda d: [d.arc([.34 * N, .10 * N, .66 * N, .42 * N], 180, 360, fill=255, width=14), d.ellipse([.44 * N, .20 * N, .56 * N, .32 * N], fill=255), d.line(P((.34, .30), (.66, .30)), fill=255, width=12)], BR, .36))
    Q('gstone', slab(256, GR, edge=3, moss=.30)); Q('bstone', slab(258, BR, edge=3, moss=.24)); Q('runes', runes(False)); Q('runes_on', runes(True))
    Q('bone', relief(f2(4, 4, 190, 4) * 16 + f2(24, 24, 191, 2) * 4 - cracks(N, N, 5, 3, 192, .016) * 7, .5 + .5 * (f2(4, 4, 190, 4) - .5) + .2 * (.5 - YY), BONE, .36, 8, .6)); Q('skull', skullcell()); Q('wax', relief(f2(7, 2, 193) * 16, .55 + .4 * (.5 - YY) + .3 * (f2(7, 2, 193) - .5), ['#8b6c45', '#c9a873', '#ecd9ac', '#fff6dc'], .4, 8, .5))
    Q('coffin', woodcell(150, ('#22140e', '#3a2418', '#553725', '#735038', '#96704f'), 4, edge=8)); Q('coffinlid', mix(woodcell(151, ('#22140e', '#3a2418', '#553725', '#735038', '#96704f'), 4, edge=8), relief(mask(d_crown, 3) * 16 + f2(9, 9, 3) * 5, .5 + .3 * f2(5, 5, 3), BRONZE, .4, 6, .6, False), mask(d_crown, .8)))
    Q('iron', metal(160, ['#23252d', '#3e424d', '#646976', '#9197a2', '#cdd1d4'])); Q('irondark', metal(161, IRON)); Q('rust', metal(162, IRON, .55, hammer=.5)); Q('bronze', metal(163, BRONZE, hammer=.6)); Q('verdigris', mix(metal(164, BRONZE, hammer=.8), relief(f2(20, 20, 165) * 9, f2(6, 6, 166), ['#1f4a42', '#3c7a69', '#79b09a'], .4, 5, .5), soft(f2(5, 5, 167, 4) + (YY - .5) * .25, .48, .62) * .85)); Q('gold', metal(168, ['#4f2c0a', '#925d16', '#d19a2e', '#f5cf63', '#fff6c0']))
    Q('clay', relief(f2(3, 4, 170) * 12 + np.sin(YY * 2 * np.pi * 9) * .5, .45 + .5 * (f2(3, 4, 171, 4) - .5) + .15 * (.5 - YY), CLAY, .36, 8, .5)); z = soft(np.abs(((XX * 6 + np.where(YY < .5, 0, .5)) % 1) - .5) * 2 - np.abs(((YY - .25) * 2) % 1 - .5) * 2 + .35, .30, .36) * ((np.abs(YY - .5) < .34) * 1.); bands = ((np.abs(YY - .12) < .03) | (np.abs(YY - .88) < .03)) * 1.; Q('clayband', mix(c['clay'][0], A.shade(ramp(.5 + .3 * f2(9, 9, 172), ['#231a1c', '#3b2c2c', '#5a4540']), 1), np.maximum(z, bands) * (.55 + .45 * soft(f2(6, 6, 173), .3, .5))))
    Q('book', mix(relief(f2(14, 14, 174) * 10 + 8 * soft(EDGE, 0, 9), .4 + .5 * (f2(4, 4, 175) - .5), ['#260e10', '#4a1a1a', '#6f2c26', '#964a3a'], .4, 7, .5, False), relief(f2(9, 9, 3) * 6, .5 + .3 * f2(5, 5, 3), BRONZE, .4, 6, .6), np.maximum(mask(d_crown, 1), (np.abs(EDGE - 20) < 4) * 1.))); Q('pages', pages())
    Q('wood', woodcell(180)); Q('woodgrey', woodcell(181, ('#2c2622', '#4a423b', '#6d6359', '#91867a', '#b5ab9d'), 0)); Q('boardsgrey', woodcell(182, ('#2c2622', '#4a423b', '#6d6359', '#91867a', '#b5ab9d'), 4, edge=5)); Q('boards', woodcell(183, WOOD, 4, edge=5)); Q('rings', rings()); Q('crate', crate()); Q('staves', staves()); Q('wheel', wheel()); Q('rope', rope())
    Q('cryptdoor', doorcell(('#1f1510', '#38261a', '#523a27', '#6f5238', '#917050'), ['#2a1a14', '#4a2c20', '#6d4630', '#967052', '#c4a07c'], 184)); Q('door', doorcell(('#3a2014', '#63381f', '#8a522c', '#b07340', '#cf9a62'), IRON, 185)); Q('doorgreen', doorcell(('#18231f', '#263b33', '#3a574a', '#577865', '#7f9c86'), IRON, 186))
    for n, cs, s in (('c_red', ['#2f0b0e', '#5d171a', '#8c2a28', '#b84a3c', '#d97a5e'], 1), ('c_blue', ['#141c30', '#253552', '#3d5578', '#5f7ea0', '#91adc4'], 2), ('c_linen', ['#5e4f38', '#90795a', '#bda684', '#ddcba8', '#f5ead0'], 3), ('c_green', ['#171f12', '#2f3b20', '#4d5b32', '#727f4c', '#9da873'], 4), ('c_dark', ['#131117', '#241f2a', '#39323f', '#544a58', '#776b78'], 5), ('c_ochre', ['#3a220c', '#6b4215', '#9f6a26', '#c9943f', '#e8c070'], 6)): Q(n, cloth(cs, 140 + s, ['#5d431a', '#a17a34', '#d8b25c', '#f3dd9a'] if n in ('c_red', 'c_dark') else None, rag=n in ('c_dark',))); Q('c_wine', cloth(['#2f0b0e', '#561619', '#7c2424', '#9c3c34', '#bd6350'], 160)) if n == 'c_red' else None; Q('c_rags', cloth(['#1b1714', '#332a24', '#4f4238', '#6e5f50', '#8f7f6a'], 161, rag=1)) if n == 'c_red' else None
    Q('stripe_red', stripes(['#4b1214', '#7e2322', '#ad3f33', '#d06a50'], ['#8d7a58', '#bda684', '#ddcba8', '#f5ead0'], 150)); Q('stripe_blue', stripes(['#1b2a44', '#2f4a70', '#4c709a', '#7c9dbf'], ['#8d7a58', '#bda684', '#ddcba8', '#f5ead0'], 151)); Q('canvas', cloth(['#4d4230', '#7b6b4e', '#a89570', '#cdbd97', '#ebdfbf'], 152, folds=2)); Q('leather', relief(f2(12, 12, 153, 3) * 14 + 9 * soft(EDGE, 0, 9), .4 + .5 * (f2(4, 4, 154) - .5), ['#22130c', '#432717', '#6a4327', '#94653f', '#bb8f62'], .4, 7, .5, False))
    # the moor
    for i, (k, cs) in enumerate(AUT.items()): Q('leaf_' + k, leafy(cs, 210 + i))
    Q('bark', bark(216, ['#1d1410', '#3a281d', '#594030', '#7c5d46', '#a28468'])); Q('deadbark', bark(217, ['#35302e', '#4d4642', '#675e57', '#82786e', '#a0968a'])); Q('barkmoss', bark(218, ['#1d1410', '#3a281d', '#594030', '#7c5d46', '#a28468'], moss=1)); Q('birch', bark(219, ['#7d7468', '#a79e90', '#cdc5b6', '#e8e2d4', '#f9f5ea'], 4, 1))
    Q('strata', strata(260, ['#2e2a29', '#4d4743', '#726a62', '#9a8f82', '#c0b4a2'])); Q('turf', strokes(['#2a2a12', '#4a4a20', '#6f6a30', '#98894a', '#c4ad6c'], 224)); Q('drygrass', strokes(['#3d2f16', '#6b5528', '#9a7f42', '#c5a862', '#ead596'], 225)); Q('heather', leafy(['#261820', '#48303c', '#6f4a5a', '#98707c', '#bf9c9c'], 226, 900, (9, 17), .42)); Q('thorn', strokes(['#171012', '#2f2022', '#4b3533', '#6e5048', '#96735f'], 227, slant=40)); Q('hay', strokes(['#4a3515', '#7d5f2a', '#b08f48', '#d9bb70', '#f5e2a4'], 228, slant=34))
    Q('cap', cap(['#3f1210', '#7c241a', '#b04428', '#d67a46'], 229)); Q('stem', relief(f2(12, 2, 230) * 10, .5 + .3 * (.5 - YY), ['#7c6a4c', '#b39f78', '#dccda6', '#f6ecd0'], .4, 6, .5)); Q('soil', soil()); Q('water', water()); Q('feather', feathers()); Q('pumpkin', relief(np.cos(XX * 2 * np.pi * 4) * 8 + f2(5, 5, 231) * 8, .5 + .2 * np.cos(XX * 2 * np.pi * 4) + .3 * (f2(4, 4, 232) - .5) + .2 * (.5 - YY), ['#5a2208', '#9a4410', '#d4701c', '#f29a3a', '#ffc978'], .36, 9, .5))
    # town
    Q('windowlit', window()); Q('windowlead', window(True, 6, True)); Q('windowdark', window(False)); Q('stained', stained()); Q('lantern', lantern()); [Q('sign_' + k, sign(k)) for k in ('smith', 'merchant', 'tavern', 'mercenary', 'crown')]; Q('notices', notices()); Q('cabbage', veg(['#28401a', '#4d7328', '#86a845', '#c8d888'], 5, 3)); Q('apples', veg(['#4f0f10', '#932420', '#c8482e', '#eb9050'], 6, 5)); Q('turnips', veg(['#5d3a4d', '#a5748a', '#dcc3c0', '#faf0e6'], 7, 5)); Q('bread', veg(['#5a3210', '#935a20', '#c68a3c', '#edc27a'], 8, 3)); Q('cobble', cobble(77, ['#35302d', '#5b544d', '#80776b', '#a89d8c', '#cdc1ad'])); Q('brick', masonry(N, N, 6, 1, 33, ['#43211a', '#6c382a', '#8f5039', '#ad6d50', '#c98f70'], .24, .34, (.1, .16), 2.5, 5, 7, 4, crack=0)); Q('sack', cloth(['#4a3a22', '#7a623d', '#a58a5b', '#c8ae7e', '#e6d3a6'], 155, folds=1))
    # fire and light
    Q('fire', glow(['#b8260a', '#ee6414', '#ffa828', '#ffe27a', '#fffbe0'], 240)); Q('coal', coal()); Q('ember', glow(['#8a1c08', '#d84a10', '#ff9028', '#ffcf60'], 241)); Q('soulfire', glow(['#0d5a78', '#2aa6c8', '#86e6f0', '#f0ffff'], 242)); Q('gem', relief(soft(EDGE, 0, 40) * 30, .3 + .6 * (1 - YY), ['#3a0a1c', '#8a1838', '#e04a5c', '#ffc0b0'], .4, 9, .5, False))
    Q('daylight', (ramp(1.15 - 1.2 * np.hypot(XX - .5, (YY - .45) * .9) + .15 * (f2(3, 3, 9) - .5), ['#5d7284', '#a9b7b4', '#d9c698', '#efe0b8']), np.full((N, N), 120.))); Q('void', A.base(['#0b0a0e', '#14131a'], 252)); Q('web', webcell()); Q('rugdark', A.base(['#2a211c', '#3c3029', '#52433a'], 253)); Q('moss', mossy(np.ones((N, N)), 254)); Q('ropewood', woodcell(188, WOOD)); 
    return c
BRONZE = ['#2f1c0e', '#5c3a1a', '#8f622c', '#c4924e', '#f0cb8c']; CLAY = ['#45241a', '#73412c', '#9e6142', '#c48a62', '#e4b891']
SMALL = '''c_rags c_wine void web rugdark moss ropewood ember soulfire gem stem rope sack bread turnips cabbage apples c_ochre c_blue c_green cap gold pumpkin coal bronze thorn water feather rings'''.split()

def main():
    from concurrent.futures import ProcessPoolExecutor
    W = SIZE * K; out = np.zeros((W, W, 4), 'f4'); pool = ProcessPoolExecutor(10); jobs = {n: pool.submit(paint_strip, n, fn, W, h * K) for n, h, l, t, fn in STRIPS}; layout = {'size': SIZE, 'strips': {}, 'cells': {}, 'module': list(MODULE)}; y = 0
    for name, h, ln, high, fn in STRIPS: out[y * K:(y + h) * K, :, :3], b = jobs[name].result(); layout['strips'][name] = {'y': y, 'h': h, 'len': ln, 'high': high, **({'blocks': b} if b else {})}; y += h
    y = (y + 63) // 64 * 64; cs = cells(); cols = SIZE // CELL; half = (SIZE - y) % CELL; big = [k for k in cs if k not in SMALL]; small = [k for k in cs if k in SMALL]
    slots = []                                                     # first the half-height row (64 px cells only), then what the big cells leave over
    if half: slots += [(i * 64, y) for i in range(cols * 2)]; y += 64
    room = (SIZE - y) // CELL * cols; left = room - len(big); assert left >= 0, f'{len(big)} big cells, room for {room}'
    for i in range(len(big), room): slots += [((i % cols) * CELL + a * 64, y + i // cols * CELL + b * 64) for b in (0, 1) for a in (0, 1)]
    print(f'strips to {y}, {len(big)} big cells of {room}, {len(small)} small of {len(slots)}'); assert len(small) <= len(slots)
    def put(name, x0, y0, half):
        img, a = cs[name]; n = N
        if half: n = N // 2; img, a = img.reshape(n, 2, n, 2, 3).mean((1, 3)), a.reshape(n, 2, n, 2).mean((1, 3))
        out[y0 * K:y0 * K + n, x0 * K:x0 * K + n, :3] = img; out[y0 * K:y0 * K + n, x0 * K:x0 * K + n, 3] = a; layout['cells'][name] = {'x': x0, 'y': y0, 'w': n // K, 'h': n // K}
    for i, name in enumerate(big): put(name, (i % cols) * CELL, y + i // cols * CELL, False)
    for name, (a, b) in zip(small, slots): put(name, a, b, True)
    out = np.clip(out, 0, 255).reshape(SIZE, K, SIZE, K, 4).mean((1, 3)); os.makedirs(os.path.dirname(OUT), exist_ok=True); Image.fromarray(np.round(out).astype('uint8'), 'RGBA').save(OUT, optimize=True); json.dump(layout, open(LAYOUT, 'w'), indent=1); print(os.path.getsize(OUT) // 1024, 'KB')
    if len(sys.argv) > 1: Image.fromarray(np.round(out[..., :3]).astype('uint8')).save(sys.argv[1])
if __name__ == '__main__': main()
