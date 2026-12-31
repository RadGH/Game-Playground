"""Paints the ground tiles (made in code): one 2048 x 2048 sheet of 4 x 4 tiles, 512 px each, every tile repeats without a seam.
Run: python tools/ground.py   ->  assets/ground/ground.webp (order = NAMES), assets/ground/ground.json"""
import json, pathlib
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
ROOT.mkdir(parents=True, exist_ok=True); sheet = Image.new('RGB', (S * 4, S * 4)); means = {}
for k, n in enumerate(NAMES):
    im = Image.fromarray(np.uint8(np.clip(paint(n, k), 0, 255))); sheet.paste(im, (k % 4 * S, k // 4 * S)); means[n] = [int(v) for v in np.asarray(im).reshape(-1, 3).mean(0)]
sheet.save(ROOT / 'ground.webp', quality=90); (ROOT / 'ground.json').write_text(json.dumps({'size': S, 'cols': 4, 'names': NAMES, 'mean': means})); prev = sheet.resize((1024, 1024), Image.LANCZOS); (ROOT.parent.parent / 'shots').mkdir(exist_ok=True); prev.save(ROOT.parent.parent / 'shots' / 'ground-sheet.jpg', quality=85); print(means, (ROOT / 'ground.webp').stat().st_size // 1024, 'KB')
