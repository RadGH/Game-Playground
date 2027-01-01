"""Paints the ground tiles (made in code): one 2048 x 2048 sheet of 4 x 4 tiles, 512 px each, every tile repeats without a seam.
Run: python tools/ground.py     ->  assets/ground/ground.webp (order = NAMES), assets/ground/ground.json: the first 16 grounds
     python tools/ground.py 2   ->  assets/ground/ground-2.webp (order = NAMES2), assets/ground/ground-2.json: the other climates and the fortress
Each run writes only its own sheet."""
import json, pathlib, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
S = 512; ROOT = pathlib.Path(__file__).resolve().parent.parent / 'assets' / 'ground'
NAMES = ['dirt', 'rough-dirt', 'grassy-dirt', 'rock', 'grass', 'dark-grass', 'dry-grass', 'moss', 'lava', 'lava-cracks', 'stone-floor', 'sand', 'forest-grass', 'forest-dirt', 'cave-dirt', 'road']
def noise(rng, cells, octaves=4, fall=.55):  # smooth noise that wraps
    out = np.zeros((S, S)); amp = 1; tot = 0
    for o in range(octaves):
        n = cells * 2 ** o; g = rng.random((n, n)); xs = np.arange(S) * n / S; i = xs.astype(int); f = xs - i; f = f * f * (3 - 2 * f); j = (i + 1) % n
        a = g[np.ix_(i, i)]; b = g[np.ix_(i, j)]; c = g[np.ix_(j, i)]; d = g[np.ix_(j, j)]; fx = f[None, :]; fy = f[:, None]
        out += amp * ((a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy); tot += amp; amp *= fall
    out /= tot; return np.clip((out - .5) * 1.7 + .5, 0, 1)
def mix(a, b, t): t = np.clip(t, 0, 1)[..., None]; return a * (1 - t) + b * t
def ramp(cols, t): t = np.clip(t, 0, .9999) * (len(cols) - 1); i = t.astype(int); c = np.array(cols, float); return c[i] * (1 - (t - i))[..., None] + c[i + 1] * (t - i)[..., None]
def wrap_draw(img, fn, x, y, r):
    for dx in (-S, 0, S):
        for dy in (-S, 0, S):
            if -r < x + dx < S + r and -r < y + dy < S + r: fn(x + dx, y + dy)
def tufts(base, rng, cols, n, size=(7, 15), lean=.5):  # short brush strokes, dark at the foot, light at the tip
    im = Image.fromarray(np.uint8(np.clip(base, 0, 255))); d = ImageDraw.Draw(im)
    for _ in range(n):
        x, y = rng.random(2) * S; h = rng.uniform(*size); c = np.array(cols[rng.integers(len(cols))], float) * rng.uniform(.9, 1.1); k = rng.uniform(-lean, lean)
        def one(X, Y):
            for b in range(3):
                o = (b - 1) * 2.4; tip = (X + o * 1.6 + k * h, Y - h * (1 - abs(b - 1) * .25)); m = ((X + o + tip[0]) / 2, (Y + tip[1]) / 2)
                d.line([(X + o, Y), m], fill=tuple(np.uint8(np.clip(c * .74, 0, 255))), width=3); d.line([m, tip], fill=tuple(np.uint8(np.clip(c * 1.08, 0, 255))), width=2)
        wrap_draw(im, one, x, y, 24)
    return np.asarray(im, float)
def stones(base, rng, cols, n, size=(4, 12), flat=.72):  # rounded stones with a lit top-left and a shadow under them
    im = Image.fromarray(np.uint8(np.clip(base, 0, 255))); d = ImageDraw.Draw(im)
    for _ in range(n):
        x, y = rng.random(2) * S; r = rng.uniform(*size); c = np.array(cols[rng.integers(len(cols))], float); pts = [(np.cos(a) * r * rng.uniform(.82, 1.1), np.sin(a) * r * flat * rng.uniform(.82, 1.1)) for a in np.arange(0, 6.28, .7)]
        def one(X, Y):
            d.polygon([(X + p[0] + r * .16, Y + p[1] + r * .26) for p in pts], fill=tuple(np.uint8(np.clip(np.array(im.getpixel((int(X) % S, int(Y) % S))) * .62, 0, 255)))); d.polygon([(X + p[0], Y + p[1]) for p in pts], fill=tuple(np.uint8(c * .82))); d.polygon([(X + p[0] * .74 - r * .1, Y + p[1] * .74 - r * .14) for p in pts], fill=tuple(np.uint8(np.clip(c * 1.04, 0, 255))))
        wrap_draw(im, one, x, y, r * 2)
    return np.asarray(im, float)
def cells(rng, n):  # distance to the nearest and the next point: cracks and slabs
    m = max(3, round(n ** .5)); p = np.array([((i + .5 * (j % 2) + rng.uniform(.12, .78)) * S / m % S, (j + rng.uniform(.12, .78)) * S / m) for i in range(m) for j in range(m)]); n = len(p); yy, xx = np.mgrid[0:S, 0:S]; d1 = np.full((S, S), 1e9); d2 = d1.copy(); who = np.zeros((S, S), int)
    for k, (px, py) in enumerate(p):
        dx = np.abs(xx - px); dy = np.abs(yy - py); d = np.hypot(np.minimum(dx, S - dx), np.minimum(dy, S - dy)); near = d < d1; d2 = np.where(near, d1, np.minimum(d2, d)); who = np.where(near, k, who); d1 = np.where(near, d, d1)
    return d1, d2, who
def paint(name, k):
    r = np.random.default_rng(100 + k); a = noise(r, 3); b = noise(r, 12, 3); f = noise(r, 64, 2)
    soil = lambda c: ramp(c, .55 * a + .3 * b + .15 * f + .0)
    if name in ('grass', 'dark-grass', 'forest-grass', 'dry-grass', 'moss'):
        pal = {'grass': [(74, 104, 40), (96, 130, 50), (122, 152, 62)], 'dark-grass': [(48, 80, 36), (64, 100, 44), (84, 120, 52)], 'forest-grass': [(56, 92, 58), (72, 112, 66), (96, 134, 76)], 'dry-grass': [(128, 118, 58), (152, 140, 70), (178, 162, 86)], 'moss': [(62, 82, 44), (78, 98, 50), (100, 116, 62)]}[name]
        return tufts(soil([pal[0], pal[1], pal[1], pal[2]]), r, [pal[0], pal[1], pal[2], tuple(min(255, int(c * 1.12)) for c in pal[2])], 1500 if name != 'moss' else 800)
    if name in ('dirt', 'forest-dirt', 'cave-dirt', 'rough-dirt', 'grassy-dirt'):
        pal = {'dirt': [(104, 78, 50), (130, 100, 66), (152, 122, 84)], 'forest-dirt': [(84, 70, 52), (106, 88, 64), (128, 108, 80)], 'cave-dirt': [(76, 66, 62), (96, 84, 76), (116, 102, 92)], 'rough-dirt': [(90, 66, 44), (118, 88, 58), (142, 110, 74)], 'grassy-dirt': [(100, 80, 48), (122, 102, 60), (142, 122, 74)]}[name]
        im = stones(soil([pal[0], pal[1], pal[1], pal[2]]), r, [tuple(int(c * 1.12) for c in pal[2]), pal[1], (136, 126, 112)], 190 if name == 'rough-dirt' else 60, (3, 11) if name == 'rough-dirt' else (2, 6))
        crack = np.abs(noise(r, 7, 4) - .5); im = im * (1 - .1 * np.clip(1 - crack / .035, 0, 1) * (noise(r, 4) > .5))[..., None]; im = tufts(im, r, [tuple(int(c * 1.1) for c in pal[2]), pal[0]], 120, (3, 7)) if name != 'grassy-dirt' else im
        if name == 'grassy-dirt':
            g = tufts(im, r, [(84, 112, 44), (106, 134, 54), (128, 150, 66)], 900); im = mix(im, g, (noise(r, 5) - .42) * 7)
        return im
    if name in ('rock', 'stone-floor', 'road'):
        d1, d2, who = cells(r, {'rock': 26, 'stone-floor': 64, 'road': 150}[name]); edge = np.clip((d2 - d1) / {'rock': 9, 'stone-floor': 7, 'road': 5}[name], 0, 1); tone = r.uniform(-.2, .2, 400)[who]; pal = {'rock': [(86, 82, 78), (112, 107, 100), (142, 136, 126)], 'stone-floor': [(98, 94, 92), (122, 118, 114), (146, 142, 136)], 'road': [(108, 98, 84), (138, 126, 108), (166, 154, 134)]}[name]
        im = ramp([pal[0], pal[1], pal[2]], .5 + tone + (a - .5) * .7 + (f - .5) * .3); lit = np.roll(edge, (2, 2), (0, 1)) - np.roll(edge, (-2, -2), (0, 1)); im = im * (1 - .16 * lit[..., None] * -1); return mix(np.array({'road': (84, 70, 50)}.get(name, (58, 53, 50)), float) * (0.85 + .3 * f[..., None]), im, edge ** .8)
    if name == 'sand': y = np.arange(S)[:, None] * 2 * np.pi / S; w = np.sin(y * 14 + noise(r, 4) * 9) * .5 + .5; return ramp([(182, 156, 106), (204, 180, 128), (222, 200, 150)], .5 * a + .2 * f + .3 * w)
    d1, d2, who = cells(r, 34 if name == 'lava' else 46); e = np.clip((d2 - d1) / (34 if name == 'lava' else 9), 0, 1); crust = ramp([(44, 34, 34), (66, 50, 46), (88, 70, 62)], .6 * a + .4 * f); glow = ramp([(255, 214, 92), (248, 138, 36), (188, 56, 20), (92, 30, 22)], np.clip(e * 1.5 + (b - .5) * .5, 0, 1)); return mix(glow, crust, (e - (.5 if name == 'lava' else .42)) * 4)
# ---------------------------------------------------------------- sheet 2
NAMES2 = ['snow', 'snow-grass', 'ice-rock', 'red-sand', 'red-rock', 'savanna', 'dry-mud', 'swamp', 'jungle', 'leaf-litter', 'ash', 'basalt', 'sand-rock', 'moss-rock', 'black-stone', 'trail']
def put(im, mask, col, k=1.0): return mix(im, np.array(col, float), mask * k)
def soft(t, lo, hi): t = np.clip((t - lo) / (hi - lo), 0, 1); return t * t * (3 - 2 * t)
def layers(r, pal, rows=7, blocks=3, wander=34, joint=(50, 46, 46), cut=.7, tall=(.7, 1.35)):
    """Layered rock that repeats both ways: level beds of uneven height, each split into blocks, lit on the upper edge and dark underneath."""
    yy, xx = np.mgrid[0:S, 0:S].astype(float); wy = (noise(r, 3) - .5) * wander + (noise(r, 14, 3) - .5) * 12; wx = (noise(r, 10, 3) - .5) * 16; y = (yy + wy) % S; h = r.uniform(*tall, rows); edge = np.r_[0, np.cumsum(h / h.sum() * S)]; bed = np.clip(np.searchsorted(edge, y, 'right') - 1, 0, rows - 1)
    up, dn = y - edge[bed], edge[bed + 1] - y; tone = np.zeros((S, S)); side = np.full((S, S), 99.)
    for b in range(rows):
        n = max(2, int(r.integers(blocks - 1, blocks + 2))); xs = np.sort((np.arange(n) + r.uniform(-.28, .28, n)) * S / n + r.uniform(0, S)) % S; xs = np.sort(xs); m = bed == b; x = (xx[m] + wx[m]) % S; i = np.searchsorted(xs, x) % n; lo = (x - xs[i - 1]) % S; hi = (xs[i] - x) % S; side[m] = np.minimum(lo, hi); tone[m] = r.uniform(-.16, .16, n)[i] + r.uniform(-.16, .16)
    a, f, g = noise(r, 4), noise(r, 48, 2), noise(r, 8, 3); streak = np.roll(noise(r, 32, 3), 0, 0); im = ramp(pal, .5 + tone + (a - .5) * .45 + (f - .5) * .22 + (streak - .5) * .18)
    k = 1 + .17 * np.clip(1 - up / 11, 0, 1) - .20 * np.clip(1 - dn / 20, 0, 1) - .10 * np.clip(1 - side / 9, 0, 1) * cut; im = im * k[..., None]
    crack = np.maximum(np.clip(1.5 - np.minimum(up, dn) / 2.2, 0, 1), np.clip(1.4 - side / 2.0, 0, 1) * cut * np.clip(g * 2.2 - .3, 0, 1)); return mix(im, np.array(joint, float) * (.9 + .2 * f[..., None]), crack * .8), up, bed
def leaf_marks(base, r, cols, n, size=(6, 11), long=1.9, shade=.72):  # single leaves lying flat, each with its own small shadow
    im = Image.fromarray(np.uint8(np.clip(base, 0, 255))); d = ImageDraw.Draw(im)
    for _ in range(n):
        x, y = r.random(2) * S; l = r.uniform(*size); w = l / long; t = r.uniform(0, 6.28); c = np.array(cols[r.integers(len(cols))], float) * r.uniform(.9, 1.08); ca, sa = np.cos(t), np.sin(t); P = [(ca * u * l - sa * v * w, sa * u * l + ca * v * w) for u, v in ((-1, 0), (-.3, -.62), (.45, -.5), (1, 0), (.45, .5), (-.3, .62))]
        def one(X, Y):
            d.polygon([(X + p[0] + 1.5, Y + p[1] + 2.5) for p in P], fill=tuple(np.uint8(np.clip(np.array(im.getpixel((int(X) % S, int(Y) % S))) * shade, 0, 255)))); d.polygon([(X + p[0], Y + p[1]) for p in P], fill=tuple(np.uint8(np.clip(c, 0, 255)))); d.line([(X + P[0][0], Y + P[0][1]), (X + P[3][0], Y + P[3][1])], fill=tuple(np.uint8(np.clip(c * 1.14, 0, 255))), width=1)
        wrap_draw(im, one, x, y, l * 2)
    return np.asarray(im, float)
def ripples(r, pal, n=13, bend=9): y = np.arange(S)[:, None] * 2 * np.pi / S; w = np.sin(y * n + noise(r, 4) * bend) * .5 + .5; return ramp(pal, .5 * noise(r, 3) + .2 * noise(r, 64, 2) + .3 * w)
def snowfield(r): a, b, f = noise(r, 3), noise(r, 9, 3), noise(r, 64, 2); im = ramp([(190, 204, 222), (208, 217, 228), (220, 226, 232)], .5 * a + .38 * b + .12 * f); lit = np.roll(a * 60 + b * 16, (3, 3), (0, 1)) - np.roll(a * 60 + b * 16, (-3, -3), (0, 1)); return im * (1 - np.clip(lit, -4, 4) * .008)[..., None]
def paint2(name, k):
    r = np.random.default_rng(300 + k); a = noise(r, 3); b = noise(r, 12, 3); f = noise(r, 64, 2); mid = .55 * a + .3 * b + .15 * f
    if name == 'snow': return stones(snowfield(r), r, [(226, 231, 236), (200, 211, 226)], 26, (3, 8), .5)
    if name == 'snow-grass':
        im = snowfield(r); m = soft(.6 * noise(r, 9, 4) + .4 * noise(r, 23, 3), .48, .68); im = mix(im, ramp([(108, 122, 92), (126, 138, 100), (146, 154, 118)], mid), m * .82); g = tufts(im, r, [(104, 122, 84), (122, 138, 92), (144, 154, 108)], 1200, (6, 13)); im = mix(im, g, np.clip(m * 1.8, 0, 1)); return tufts(im, r, [(132, 146, 116), (150, 160, 128)], 90, (5, 10))
    if name in ('ice-rock', 'red-rock', 'sand-rock', 'moss-rock', 'basalt'):
        pal, j, kw = {'ice-rock': ([(112, 130, 152), (138, 156, 176), (166, 182, 198)], (82, 98, 122), {}), 'red-rock': ([(118, 62, 42), (150, 82, 54), (178, 108, 72)], (84, 42, 32), dict(rows=9, blocks=2)), 'sand-rock': ([(154, 124, 82), (182, 150, 102), (206, 176, 126)], (122, 94, 62), dict(rows=8, blocks=2)),
                      'moss-rock': ([(88, 88, 82), (112, 111, 102), (136, 134, 122)], (58, 58, 52), {}), 'basalt': ([(62, 60, 66), (80, 77, 84), (98, 95, 102)], (42, 40, 46), dict(rows=4, blocks=9, wander=40, cut=1.0, tall=(.85, 1.2)))}[name]
        im, up, bed = layers(r, pal, joint=j, **kw); g = noise(r, 6, 4)
        if name == 'ice-rock': im = put(im, soft(20 + 16 * (b - .5) - up, 0, 7) * soft(g, .34, .52), (208, 219, 230), .88)
        if name == 'moss-rock': mo = ramp([(66, 84, 40), (88, 108, 50), (112, 130, 64)], b * .6 + f * .4); im = mix(im, mo, np.maximum(soft(26 + 26 * (b - .5) - up, 0, 9) * soft(g, .30, .46), soft(noise(r, 5), .60, .72)) * .88)
        return im
    if name == 'red-sand': return stones(ripples(r, [(160, 100, 62), (184, 120, 76), (204, 142, 94)]), r, [(172, 108, 70), (150, 92, 62)], 24, (2, 5))
    if name == 'savanna':
        im = ramp([(146, 116, 66), (168, 138, 78), (188, 160, 94)], mid); return tufts(im, r, [(160, 134, 66), (184, 156, 80), (202, 176, 98), (160, 134, 66), (184, 156, 80), (148, 134, 66)], 1250, (8, 18))
    if name == 'dry-mud':
        d1, d2, who = cells(r, 60); d = d2 - d1; e = np.clip(d / 6, 0, 1); im = ramp([(130, 104, 76), (152, 125, 94), (172, 146, 112)], .5 + r.uniform(-.14, .14, 400)[who] + (a - .5) * .5 + (f - .5) * .25); im = im * (1 - .10 * np.clip(1 - d / 26, 0, 1) + .07 * np.clip(d / 40 - .3, 0, 1))[..., None]; fade = soft(noise(r, 5), .22, .5); return mix(im, mix(np.array((98, 76, 56), float) * np.ones((S, S, 1)), im, e ** .8), .25 + .75 * fade)
    if name == 'swamp':
        im = ramp([(58, 56, 42), (72, 70, 50), (88, 84, 60)], mid); w = .62 * noise(r, 7, 4) + .38 * noise(r, 17, 3); pool = soft(w, .56, .66) * .85; im = put(im, soft(w, .46, .58), (50, 50, 40), .6); sky = np.sin(np.arange(S)[:, None] * 2 * np.pi * 9 / S + noise(r, 5) * 8) * .5 + .5; im = mix(im, ramp([(54, 66, 60), (70, 84, 76), (92, 106, 96)], .25 + .5 * sky * b + .2 * a), pool); mo = soft(1 - w, .52, .66)
        g = leaf_marks(tufts(mix(im, ramp([(64, 78, 38), (82, 98, 46)], b), mo * .7), r, [(70, 88, 40), (90, 108, 50), (104, 120, 60)], 700, (5, 11)), r, [(92, 112, 52), (78, 98, 46)], 200, (2, 4), 1.2); return mix(im, g, np.clip(1 - pool * 1.4, 0, 1))
    if name == 'jungle':
        im = ramp([(40, 72, 34), (52, 90, 40), (68, 108, 48)], mid); im = leaf_marks(im, r, [(50, 92, 38), (62, 108, 44), (76, 122, 50), (58, 98, 52)], 620, (9, 17), 2.3, .80); return tufts(im, r, [(62, 106, 42), (84, 130, 54)], 260, (8, 15))
    if name == 'leaf-litter':
        im = ramp([(92, 68, 44), (114, 86, 54), (134, 104, 66)], mid); return leaf_marks(im, r, [(154, 82, 42), (170, 104, 46), (176, 130, 58), (134, 72, 44), (146, 110, 62), (124, 88, 54)], 1150, (5, 10), 1.7, .80)
    if name == 'ash':
        im = ramp([(70, 66, 66), (82, 78, 77), (97, 92, 90)], mid); cr = np.clip(1 - np.abs(noise(r, 6, 4) - .5) / .03, 0, 1) * soft(noise(r, 4), .45, .6); return stones(im * (1 - .16 * cr)[..., None], r, [(100, 96, 96), (64, 60, 62), (112, 106, 102)], 90, (2, 6))
    if name == 'black-stone':                                      # big squared slabs, laid like bricks
        yy, xx = np.mgrid[0:S, 0:S].astype(float); wob = (noise(r, 16, 2) - .5) * 5; n = 4; q = S / n; y = (yy + wob) % S; j = (y // q).astype(int) % n; x = (xx + wob + (j % 2) * q * .5) % S; w = np.array([0, 1.0, 1.0 + 1.0, 3.0, 4.0]) * q; i = np.clip(np.searchsorted(w, x, 'right') - 1, 0, 3); ex = np.minimum(x - w[i], w[i + 1] - x); ey = np.minimum(y % q, q - y % q); e = np.minimum(ex, ey)
        im = ramp([(58, 55, 64), (74, 70, 80), (92, 88, 98)], .5 + r.uniform(-.22, .22, 16)[j * 4 + i] + (a - .5) * .5 + (f - .5) * .25 + (b - .5) * .2); lit = np.clip(1 - np.minimum(x - w[i], y % q) / 9, 0, 1) - np.clip(1 - np.minimum(w[i + 1] - x, q - y % q) / 9, 0, 1); im = im * (1 + .13 * lit)[..., None]; cr = np.clip(1 - np.abs(noise(r, 5, 4) - .5) / .012, 0, 1) * soft(noise(r, 3), .5, .62); im = im * (1 - .28 * cr)[..., None]
        return mix(np.array((40, 37, 44), float) * np.ones((S, S, 1)), im, np.clip((e - 1.5) / 4, 0, 1))
    im = ramp([(154, 134, 102), (170, 149, 115), (184, 164, 130)], mid); cr = np.clip(1 - np.abs(noise(r, 7, 4) - .5) / .04, 0, 1) * soft(noise(r, 4), .5, .62); return stones(im * (1 - .07 * cr)[..., None], r, [(188, 172, 142), (150, 132, 104), (162, 150, 130)], 70, (2, 5))     # trail

def sheet_of(names, fn, out, prev):
    ROOT.mkdir(parents=True, exist_ok=True); sheet = Image.new('RGB', (S * 4, S * 4)); means = {}
    for k, n in enumerate(names):
        im = Image.fromarray(np.uint8(np.clip(fn(n, k), 0, 255))); sheet.paste(im, (k % 4 * S, k // 4 * S)); means[n] = [int(v) for v in np.asarray(im).reshape(-1, 3).mean(0)]
    sheet.save(ROOT / f'{out}.webp', quality=90); (ROOT / f'{out}.json').write_text(json.dumps({'size': S, 'cols': 4, 'names': names, 'mean': means})); shots = ROOT.parent.parent / 'shots'; shots.mkdir(exist_ok=True); sheet.resize((1024, 1024), Image.LANCZOS).save(shots / prev, quality=85); print(means, (ROOT / f'{out}.webp').stat().st_size // 1024, 'KB'); return sheet
def main():
    if '2' not in sys.argv[1:]: sheet_of(NAMES, paint, 'ground', 'ground-sheet.jpg'); return
    sheet = sheet_of(NAMES2, paint2, 'ground-2', 'art/ground-2-sheet.jpg'); big = Image.new('RGB', (S * 8, S * 8))            # every tile twice each way, to look for seams
    for k in range(16):
        t = sheet.crop((k % 4 * S, k // 4 * S, k % 4 * S + S, k // 4 * S + S)); [big.paste(t, ((k % 4 * 2 + i) * S, (k // 4 * 2 + j) * S)) for i in (0, 1) for j in (0, 1)]
    big.resize((2048, 2048), Image.LANCZOS).save(ROOT.parent.parent / 'shots' / 'art' / 'ground-2-tiled.jpg', quality=88)
if __name__ == '__main__': main()
