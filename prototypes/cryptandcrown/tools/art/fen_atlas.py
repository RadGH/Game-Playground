"""Paints the one texture of act 2, assets/models/fen-atlas.png (2048 x 2048, alpha = glow), and fen-layout.json.

Run:  python -B tools/art/fen_atlas.py [preview.png]
All painting tools come from world_atlas.py. Tiles that play the same part as in act 1 keep the same NAME (crypt = the wall strip of the kit, flag_a, wood, door ...),
so the builders of act 1 (walls, windows, lanterns, barrels) work here too and simply come out in the colours of the fen.
"""
import json, math, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); sys.dont_write_bytecode = True
import world_atlas as W
from world_atlas import A, N, K, SIZE, CELL, XX, YY, EDGE, P, blur, soft, mix, relief, paintly, mossy, mask, cracks, tiled, masonry, wood, rooftiles, f2, slab, rock, woodcell, metal, cloth, leafy, strokes, bark, carved, doorcell, window, veg, skullcell, hexc, fbm, noise, ramp, grid, star, pic
OUT = os.path.normpath(os.path.join(HERE, '../../assets/models/fen-atlas.png')); LAYOUT = os.path.join(HERE, 'fen-layout.json')

WETST = ['#1d2829', '#37484a', '#5b6d6b', '#87978f', '#b6c1b2']; LIME = ['#4c5551', '#768078', '#9fa79b', '#c4c9b8', '#e6e6d4']; BRICK = ['#241e1e', '#43342f', '#674c42', '#8b6a5a', '#b09280']
OIL = ['#231813', '#40301f', '#624a30', '#886b47', '#b39668']; GREY = ['#34352f', '#585a50', '#7f8175', '#a5a696', '#cccbb8']; IRON = ['#141a1c', '#27302f', '#425050', '#6b7a78', '#a3b0aa']; COPPER = ['#3a1c10', '#6e381f', '#a35c34', '#cf8a58', '#f2c298']; PATINA = ['#123a38', '#256059', '#45907f', '#7cbfa6', '#bde6cf']
BRONZE = ['#2a1f10', '#54401e', '#866832', '#b99650', '#ecd190']
SEED = dict(crypt=3, field=17, ashlar=23)
W.MOSS[:] = ['#18231b', '#283825', '#3d5530', '#566d3e', '#748853']                                          # the moss of the fen is wetter and greener

# ---------------------------------------------------------------- strips
def drips(w, h, seed, n=26):
    """Pale and dark streaks where water has run down a wall."""
    r = np.random.default_rng(seed); s = fbm(w, h, n, 2, seed, 4); return soft(s, .60, .80)
def s_crypt(w, h):
    img = masonry(w, h, 8, 6, 3, BRICK, wmin=.17, wmax=.24, straddle=(.07, .11), gap=2.6, bev=6, tall=9, rough=6, vary=.85, crack=.6, moss=.20, joint='#171a19')
    return mix(img, img * .62 + hexc('#2d463a') * .38, drips(w, h, 31) * .7)
def s_field(w, h): return masonry(w, h, 4, 6, 17, ['#2b3231', '#4a5450', '#6f7a72', '#98a194', '#c2c8b4'], wmin=.13, wmax=.25, straddle=(.05, .09), tall=11, bev=10, rough=8, vary=.75, moss=.36, rowh=(.27, .21, .28, .24), joint='#171d1b')
def s_ashlar(w, h): img = masonry(w, h, 3, 6, 23, LIME, wmin=.26, wmax=.40, straddle=(.12, .2), tall=8, bev=7, rough=4, vary=.45, moss=.22, joint='#262c2a'); return mix(img, img * .6 + hexc('#3c5348') * .3, drips(w, h, 37, 30) * .6)
def s_planks(w, h): return W.s_planks(w, h, 5, 12, OIL)
def s_clap(w, h):
    """Weatherboards: every board laps over the one below it; old pale paint (the models tint it) worn through to grey wood."""
    rows = 5; r = np.random.default_rng(71); X, Y = np.meshgrid(np.arange(w) + .5, np.arange(h) + .5); rh = h / rows; k = (Y / rh) % 1; row = np.minimum((Y / rh).astype(int), rows - 1); g = fbm(w, h, 24, rows * 9, 72, 4); gr = fbm(w, h, 14, rows * 26, 73, 3); jo = np.zeros((h, w)); tone = np.zeros((h, w))
    for q in range(rows):
        xs = np.sort(r.uniform(0, w, 7)); b = row == q; d = np.min([np.abs((X - x + w / 2) % w - w / 2) for x in xs], 0); jo[b] = np.clip(1 - d[b] / 2.5, 0, 1); tone[b] = np.array(r.uniform(-.14, .14, 8))[np.searchsorted(xs, X[b])]
    hh = k * 13 + gr * 7 + g * 4 - jo * 8; paint = relief(hh, .62 + tone + (g - .5) * .35 + (gr - .5) * .15, ['#7d8581', '#a5aca4', '#c9cec3', '#e9ebdf'], .34, 6, .5); bare = relief(hh + gr * 6, .25 + gr * .6 + tone, GREY, .4, 6, .6); img = mix(paint, bare, soft(fbm(w, h, 40, 6, 75, 4) + .20 * (k > .86) + .1 * (k < .1), .58, .68)); sh = np.where(k < .13, .48 + .52 * k / .13, 1) ; return mix(img * sh[..., None], '#1c2220', np.maximum(jo, (k > .975) * 1.) * .75)
def s_slate(w, h): return rooftiles(w, h, 4, 44, 51, ['#1c2a2f', '#304349', '#4a6167', '#6e868a', '#9db1ae'], '#0f1517', .10, moss=.34, chip=.35)
def s_shingle(w, h): return rooftiles(w, h, 4, 50, 52, ['#2c2723', '#4b4038', '#6d5f52', '#938473', '#bcae98'], '#14110f', .12, True, moss=.30, chip=.4)
def s_thatch(w, h):
    """Reed: pale, long stalks laid down the slope, with a cut edge and green moss creeping in."""
    r = np.random.default_rng(8); C = ['#2f2c21', '#59533f', '#877e60', '#b1a883', '#d8d0b0']; im = pic(ramp(np.linspace(.72, .2, h)[:, None] * np.ones((1, w)), C)); d = ImageDraw.Draw(im); n = 15000
    for i in range(n):
        x, y = r.uniform(0, w), -50 + (h + 30) * (1 - (i / n)); ln, dx = r.uniform(40, 96), r.uniform(-7, 7); c = tuple(int(v) for v in ramp(np.array([np.clip(.84 - y / h * .40 + r.uniform(-.3, .24), 0, 1)]), C)[0])
        for o in (-w, 0, w): d.line([x + o, y, x + dx + o, y + ln], fill=c, width=int(r.integers(2, 5)))
    X, Y = grid(w, h); img = A.shade(np.array(im, float), 1.08 - .42 * soft(Y, .90, 1) + 0 * X); m = soft(fbm(w, h, 26, 2, 91, 4), .62, .84); return mix(img, mossy(m, 95, w, h, 110, 6), m * .62)
def weave(w, h, nx, ny, cols, seed, fat=.72, thin=.45):
    """Wickerwork: level rods that run before and behind upright stakes by turns."""
    X, Y = grid(w, h); u, v = X * nx, Y * ny; row = np.floor(v).astype(int); q = v % 1; s = np.cos((u + row % 2) * np.pi); rod = np.sqrt(np.clip(1 - ((q - .5) / (fat * .68)) ** 2, 0, 1)); up = np.sqrt(np.clip(1 - (((u + .5) % 1 - .5) / (thin * .5)) ** 2, 0, 1)); r = np.random.default_rng(seed); tone = r.uniform(-.2, .2, ny)[np.minimum(row, ny - 1)]; f = fbm(w, h, nx * 3, ny, seed, 3)
    hr = rod * (9 + 7 * s); hs = up * 9; top = hr > hs; h_ = np.where(top, hr, hs) + f * 3; return relief(h_, np.where(top, .40 + tone + .22 * s + (f - .5) * .4, .28 + (f - .5) * .3) - .25 * (np.maximum(rod, up) < .2), cols, .42, 6, .7)
OSIER = ['#1e1712', '#3f3122', '#665338', '#907952', '#bda777']
def s_plaster(w, h):
    """Daub over woven willow, damp and stained, with the wicker showing where it has fallen off."""
    X, Y = grid(w, h); n = fbm(w, h, 16, 3, 21, 4); s = fbm(w, h, 200, 20, 22, 2); cr = cracks(w, h, 30, 5, 40, .012, .5); hole = soft(fbm(w, h, 20, 4, 45, 4), .72, .76); hh = n * 14 + s * 1.3 - cr * 5 - hole * 7
    img = relief(hh, .34 + .5 * n + .05 * s - .2 * soft(Y, .72, 1), ['#5f6554', '#8a8f78', '#b0b39a', '#d2d3ba', '#eeecd6'], .4, 6, .5); img = mix(img, '#4a5140', cr * .6); img = mix(img, img * .72 + hexc('#5a6f4a') * .22, soft(fbm(w, h, 12, 2, 49, 4), .52, .72) * .8); return mix(img, weave(w, h, 72, 14, OSIER, 47) * .85, soft(hole, .55, .75))
def s_beam(w, h): hh, t = wood(w, h, 61, None, 16, 8); X, Y = grid(w, h); e = np.minimum(Y, 1 - Y) * h; return relief(hh * 1.1 + 9 * soft(e, 0, 9), t - .03 - cracks(w, h, 14, 2, 62, .02, .4) * .4, ['#1d1713', '#372b22', '#564537', '#7a6652', '#a59279'], .36, 6, .5)
def s_frieze(w, h):
    """Band of upright bricks between two rolls; an iron wall-tie with a wave on it every metre."""
    X, Y = grid(w, h); n = 12 * 8; u = X * n; q = u % 1; e = np.minimum(np.minimum(q, 1 - q) * w / n, np.minimum(Y - .17, .83 - Y) * h); r = np.random.default_rng(5); tone = np.tile(r.uniform(-.3, .3, 16), 6)[np.minimum(u.astype(int), n - 1)]; g = tiled(w, h, 6, 9, 3, 71, 4); br = relief(9 * soft(e, 0, 7) + g * 6, .45 + tone + (g - .5) * .3, BRICK, .4, 5, .6); br = mix(br, '#14181a', np.clip(1 - e / 2.2, 0, 1) * .85)
    roll = np.maximum(np.exp(-((Y - .085) / .055) ** 2), np.exp(-((Y - .915) / .055) ** 2)); st = relief(roll * 13 + g * 6, .25 + .35 * roll + .3 * g, WETST, .42, 6, .7); img = mix(br, st, ((Y < .17) | (Y > .83)) * 1.)
    def f(d):
        for i in range(-1, 13):
            x = (i + .5) * w / 12; R = h * .30; d.ellipse([x - R, h / 2 - R, x + R, h / 2 + R], fill=150); d.ellipse([x - R * .78, h / 2 - R * .78, x + R * .78, h / 2 + R * .78], fill=70)
            for k in (-1, 0, 1): d.line([(x + (t - .5) * R * 1.3, h / 2 + k * R * .38 + math.sin(t * 2 * math.pi) * R * .16) for t in np.linspace(0, 1, 9)], fill=255, width=7)
    a = mask(f, 1.5, w, h); return mix(img, relief(a * 14 + g * 5, .25 + .55 * a, IRON, .42, 5, .6), soft(mask(lambda d: [d.ellipse([(i + .5) * w / 12 - h * .31, h * .19, (i + .5) * w / 12 + h * .31, h * .81], fill=255) for i in range(12)], 1, w, h), .3, .6))
def s_coping(w, h): X, Y = grid(w, h); g = tiled(w, h, 6, 8, 3, 81, 4); f = tiled(w, h, 6, 50, 8, 82, 2); x = (X * 12 + .5) % 1; e = np.minimum(np.minimum(x, 1 - x) * w / 12, np.minimum(Y, 1 - Y) * h); return mix(relief(11 * soft(e, 0, 10) + g * 9 + f * 4, .3 + .5 * g + .1 * f, WETST, .36, 6, .6), '#14191a', np.clip(1 - e / 2.5, 0, 1) * .8)
def s_iron(w, h): X, Y = grid(w, h); g = fbm(w, h, 60, 4, 91, 3); img = relief(10 * soft(np.minimum(Y, 1 - Y) * h, 0, 8) + g * 4, .3 + .45 * g + .1 * (.5 - Y), IRON, .4, 5, .6); return mix(img, '#6e4630', soft(fbm(w, h, 50, 3, 93, 3), .58, .72) * .7)
def s_copper(w, h):
    """Green copper sheets with standing seams, brown where the rain never reaches."""
    X, Y = grid(w, h); n = 20; q = (X * n) % 1; seam = np.exp(-((np.minimum(q, 1 - q)) * w / n / 7) ** 2); g = fbm(w, h, 30, 3, 85, 4); s = fbm(w, h, 120, 2, 86, 3); lap = np.exp(-((Y - .96) * h / 5) ** 2); hh = seam * 16 + lap * 8 + g * 8 + s * 3; img = relief(hh, .22 + .5 * g + .25 * (s - .5) + .2 * seam, PATINA, .38, 6, .6); br = relief(hh, .3 + .5 * g, COPPER, .38, 6, .5) * .6; return mix(img, br, soft(s * .5 + g * .5, .60, .70) * .8)

STRIPS = [('crypt', 272, 12.0, 1.6, s_crypt), ('field', 128, 12.0, 1.0, s_field), ('ashlar', 128, 12.0, 1.2, s_ashlar), ('planks', 112, 10.0, 1.0, s_planks), ('clap', 112, 10.0, 1.0, s_clap), ('slate', 112, 10.0, 1.0, s_slate), ('shingle', 112, 10.0, 1.0, s_shingle),
          ('thatch', 128, 10.0, 1.1, s_thatch), ('plaster', 128, 12.0, 1.2, s_plaster), ('beam', 40, 8.0, .25, s_beam), ('frieze', 56, 12.0, .33, s_frieze), ('coping', 40, 12.0, .22, s_coping), ('ironbar', 24, 6.0, .1, s_iron), ('copper', 80, 10.0, 1.0, s_copper)]
MODULE = ('crypt', 'field', 'ashlar', 'frieze', 'coping', 'plaster')
def paint_strip(name, fn, w, h): img = paintly(fn(w, h), 2); return img, W.BLOCKS.get(SEED.get(name))

# ---------------------------------------------------------------- cells
def hangleaf(cols, seed, count=900, ln=(30, 58), thin=.13, lean=.30):
    """Narrow leaves that all hang down, in layers, light on dark."""
    r = np.random.default_rng(seed); im = pic(ramp(f2(5, 3, seed) * .22, cols)); d = ImageDraw.Draw(im)
    for i in range(count):
        q = i / count; x, y, a, s = r.uniform(0, N), r.uniform(0, N), r.normal(math.pi / 2, lean), r.uniform(*ln) / 2; c = ramp(np.array([np.clip(.06 + q * .66 + r.uniform(-.10, .26) + (.5 - y / N) * .15, 0, 1)]), cols)[0]; ca, sa = math.cos(a), math.sin(a); T = lambda pts: [(ca * u * s - sa * v * s, sa * u * s + ca * v * s) for u, v in pts]; L, R = T(((-1, 0), (-.3, -thin), (.3, -thin * .8), (1, 0))), T(((-1, 0), (-.3, thin), (.3, thin * .8), (1, 0)))
        for ox in (-N, 0, N):
            for oy in (-N, 0, N):
                if not (-s < x + ox < N + s and -s < y + oy < N + s): continue
                M = lambda Q, dx=0, dy=0: [(x + ox + p[0] + dx, y + oy + p[1] + dy) for p in Q]; d.polygon(M(L + R[::-1], 3, 3), fill=tuple(int(v * .5) for v in ramp(np.array([q * .3]), cols)[0])); d.polygon(M(L), fill=tuple(int(min(255, v * 1.12)) for v in c)); d.polygon(M(R), fill=tuple(int(v * .88) for v in c))
    return np.array(im.filter(ImageFilter.GaussianBlur(.7)), float)
def frond(cols, seed):
    """A fern leaf, foot at the bottom: a rib with narrow leaflets on both sides."""
    r = np.random.default_rng(seed); im = pic(np.zeros((N, N, 3)) + hexc(cols[1]) * .82); d = ImageDraw.Draw(im); n = 15
    for lay in (0, 1):
        for i in range(n):
            y = N * (1 - (i + .6) / n); w = N * .50
            for s in (-1, 1): t = .30 + .35 * i / n + .2 * lay + r.uniform(-.08, .08); c = ramp(np.array([t]), cols)[0]; h = N / n * (.72 - .18 * lay); d.polygon([(N / 2, y + h * .3), (N / 2 + s * w * .55, y - h * .75), (N / 2 + s * w, y - h * 1.1), (N / 2 + s * w * .55, y + h * .15), (N / 2, y + h * .9)], fill=tuple(int(v * (.62 if lay == 0 else 1)) for v in c))
    d.line([N / 2, N, N / 2, 0], fill=tuple(int(v) for v in ramp(np.array([.9]), cols)[0]), width=6); return np.array(im.filter(ImageFilter.GaussianBlur(.8)), float)
def lilypad(cols, seed):
    """Seen from above, the whole cell is the round leaf: veins from the middle, a paler rim."""
    x, y = XX - .5, YY - .5; r = np.hypot(x, y); a = np.arctan2(y, x); v = np.abs(((a / (2 * np.pi) * 15) % 1) - .5) * 2; vein = soft(v, .80, .97) * soft(r, .02, .1); g = f2(3, 3, seed, 4); f = f2(16, 16, seed + 1, 2); return mix(relief(-vein * 5 + g * 14 + f * 3 + soft(r, .40, .5) * 8, .42 + (g - .5) * .6 + .16 * vein + .22 * soft(r, .40, .48) + (f - .5) * .1, cols, .4, 7, .5), '#8a5a3c', soft(r, .455, .50) * .55)
def petals():
    def f(d):
        for k in range(8): a = k * math.pi / 4; d.line([(N * .5, N * .5), (N * (.5 + .7 * math.cos(a)), N * (.5 + .7 * math.sin(a)))], fill=255, width=4)
    return mix(relief(f2(6, 6, 4) * 8, .95 - .55 * np.hypot(XX - .5, 1 - YY) + .1 * (f2(5, 5, 5) - .5), ['#c9749a', '#e9a9bf', '#f7dde2', '#fffaf2'], .35, 8, .4), '#d98aa8', mask(f, 2) * .35)
def netcell():
    """A heap of fishing net: crossing strands over the dark, with cork floats."""
    u, v = (XX + YY) * 9 + (f2(4, 4, 7) - .5) * 1.6, (XX - YY) * 9 + (f2(4, 4, 8) - .5) * 1.6; s = np.maximum(np.exp(-((u % 1 - .5) / .13) ** 2), np.exp(-((v % 1 - .5) / .13) ** 2)); kn = np.exp(-(((u % 1 - .5) ** 2 + (v % 1 - .5) ** 2) / .03)); base = relief(f2(7, 7, 9) * 22, .12 + .35 * f2(7, 7, 9), ['#15130f', '#2b261d', '#4a4231'], .4, 8, .5)
    img = mix(base, relief(s * 9 + kn * 7, .45 + .4 * (f2(9, 9, 11) - .5) + .2 * kn, ['#3a3322', '#6b6042', '#9c8f66', '#cbbf92'], .5, 4, .6), np.clip(s * 1.3 + kn, 0, 1)); m = mask(lambda d: [d.ellipse([x * N - 13, y * N - 10, x * N + 13, y * N + 10], fill=255) for x, y in ((.2, .25), (.72, .15), (.48, .6), (.85, .75), (.12, .82))], 1); return mix(img, relief(blur(m, 3) * 18, .65 + .3 * (f2(9, 9, 3) - .5), ['#4f2a1c', '#8c4d30', '#c27a4c', '#e6ad7c'], .5, 4, .5), m)
def eelcell():
    r = np.random.default_rng(14); im = pic(np.zeros((N, N, 3)) + hexc('#160f0b')); d = ImageDraw.Draw(im)
    for i in range(26):
        x = (i + .5) / 26 * N * 1.05 + r.uniform(-5, 5); ph, am = r.uniform(0, 6.3), r.uniform(4, 11); c = ramp(np.array([r.uniform(.2, .8)]), ['#2c1c10', '#5d3c1c', '#96682e', '#cf9c50'])[0]
        pts = [(x + am * math.sin(ph + t * 5), t * N) for t in np.linspace(-.05, 1.05, 12)]
        for w, k, o in ((15, .45, 2), (12, 1, 0), (4, 1.5, -3)): d.line([(a + o, b) for a, b in pts], fill=tuple(int(min(255, v * k)) for v in c), width=w)
    return np.array(im.filter(ImageFilter.GaussianBlur(.9)), float)
def fishcell():
    r = np.random.default_rng(15); im = pic(np.zeros((N, N, 3)) + hexc('#1b2728')); d = ImageDraw.Draw(im)
    for i in range(60):
        x, y, a = r.uniform(0, N), r.uniform(0, N), r.normal(0, .35); c = ramp(np.array([r.uniform(.3, 1)]), ['#3d5a60', '#6f9293', '#a7c0b8', '#dfe8dc'])[0]; ca, sa = math.cos(a), math.sin(a); S = 30; T = lambda q, k=1: [(x + (u * ca - v * sa) * S * k, y + (u * sa + v * ca) * S * k) for u, v in q]; B = ((-1, 0), (-.5, -.28), (.2, -.26), (.75, -.05), (1.1, -.25), (1.0, 0), (1.1, .25), (.75, .05), (.2, .26), (-.5, .28))
        for ox in (-N, 0, N): d.polygon([(p[0] + ox + 2, p[1] + 4) for p in T(B)], fill=(14, 22, 24)); d.polygon([(p[0] + ox, p[1]) for p in T(B)], fill=tuple(int(v) for v in c)); d.polygon([(p[0] + ox, p[1]) for p in T(B[:4])], fill=tuple(int(v * .68) for v in c)); q = T(((-.68, -.03),))[0]; d.ellipse([q[0] + ox - 3, q[1] - 3, q[0] + ox + 3, q[1] + 3], fill=(16, 16, 16))
    return np.array(im.filter(ImageFilter.GaussianBlur(.8)), float)
def heronpts(x, y, s, flip=1):
    """A standing heron, looking left: body, neck, head, bill, legs."""
    T = lambda q: [((x + flip * u * s) * N, (y + v * s) * N) for u, v in q]
    return dict(body=T(((-.16, -.02), (-.02, -.12), (.18, -.06), (.44, .16), (.24, .14), (.06, .17), (-.10, .12))), neck=T(((-.10, .03), (-.20, -.10), (-.10, -.24), (-.19, -.37), (-.15, -.44))), head=T(((-.11, -.47), (-.20, -.48), (-.44, -.40), (-.20, -.395), (-.12, -.41), (.06, -.45))), legs=[T(((.02, .13), (.03, .30), (-.01, .50))), T(((.08, .13), (.12, .27), (.06, .36), (.02, .30)))], foot=T(((-.10, .50), (.10, .50))))
def d_heron(d, x=.5, y=.5, s=.84, fill=255, w=1.):
    H = heronpts(x, y, s); d.polygon(H['body'], fill=fill); d.line(H['neck'], fill=fill, width=int(19 * s * w), joint='curve'); d.polygon(H['head'], fill=fill); [d.line(q, fill=fill, width=int(9 * s * w), joint='curve') for q in H['legs']]; d.line(H['foot'], fill=fill, width=int(9 * s * w)); [d.ellipse([p[0] - 9 * s, p[1] - 9 * s, p[0] + 9 * s, p[1] + 9 * s], fill=fill) for p in H['neck'][:-1]]
def d_waves(d):
    for j in range(3): d.line([((.08 + .84 * t) * N, (.28 + .22 * j + .055 * math.sin(t * 4 * math.pi + j * 1.3)) * N) for t in np.linspace(0, 1, 40)], fill=255, width=20, joint='curve')
def d_wheel(d):
    d.ellipse([.17 * N, .17 * N, .83 * N, .83 * N], outline=255, width=24); d.ellipse([.40 * N, .40 * N, .60 * N, .60 * N], fill=255); [d.line(P((.5, .5), (.5 + .30 * math.cos(a), .5 + .30 * math.sin(a))), fill=235, width=17) for a in np.arange(5) * 2 * math.pi / 5 - math.pi / 2]
def stained():
    cols = [hexc(c) for c in ('#1f8f86', '#57c4a0', '#2c6fa0', '#a8dcc0', '#3d9a5c', '#e0d27a')]; r = np.random.default_rng(6); p = r.random((46, 2)); D = np.stack([np.hypot(XX - a, YY - b) for a, b in p]); o = np.sort(D, 0); who = np.argmin(D, 0); lead = np.clip(1 - (o[1] - o[0]) * N / 7, 0, 1); img = np.array(cols)[np.r_[r.integers(0, 6, 46)][who]]; sg = mask(lambda d: d_heron(d, .54, .52, .92, 255, 1.3), 1); img = mix(img, '#fff2c0', soft(sg, .4, .7)); img = img * (.75 + .5 * f2(4, 4, 8))[..., None]; lead = np.maximum(np.maximum(lead * (1 - sg), np.clip(1 - np.abs(blur(sg, 2) - .5) / .25, 0, 1)), (EDGE < 11) * 1.); return mix(img, '#141c20', lead), (1 - lead) * 200
def lantern(cols):
    def f(d): d.rectangle([0, 0, N, N], outline=255, width=30); d.rectangle([.5 * N - 9, 0, .5 * N + 9, N], fill=255)
    b = mask(f, .8); k = 1.1 - 1.3 * np.hypot((XX - .5), YY - .58); return mix(ramp(k, cols), metal(5, IRON), b), (1 - b) * 255
GREENL = ['#0a4a3a', '#1f9a72', '#6fe8a8', '#cfffdc', '#ffffff']; WARML = ['#b0480e', '#f08a24', '#ffc454', '#fff0b0', '#ffffff']
def rivets(cols, seed, rust=.4):
    b = metal(seed, cols, rust, hammer=.4); m = mask(lambda d: [d.ellipse([x * N - 9, y * N - 9, x * N + 9, y * N + 9], fill=255) for i in range(8) for x, y in (((i + .5) / 8, .07), ((i + .5) / 8, .93), (.07, (i + .5) / 8), (.93, (i + .5) / 8))], 1); sh = np.clip(blur(np.roll(m, (5, 4), (0, 1)), 3) - m, 0, 1); return mix(b * (1 - .6 * sh[..., None]), relief(blur(m, 3) * 20, .6 + .2 * m, cols, .5, 4, .6, False), m)
def sign(kind):
    b = woodcell(77 + len(kind), ['#1c2523', '#2d3e3a', '#435a53', '#617a70', '#8ba394'], 3, edge=10)
    def f(d):
        if kind == 'smith': d.polygon(P((.20, .44), (.34, .40), (.80, .40), (.80, .50), (.62, .54), (.58, .64), (.70, .74), (.70, .80), (.32, .80), (.32, .74), (.44, .64), (.42, .54), (.30, .52)), fill=255); d.rectangle([.44 * N, .16 * N, .74 * N, .30 * N], fill=255); d.rectangle([.56 * N, .28 * N, .62 * N, .40 * N], fill=255)
        if kind == 'merchant': [d.ellipse([(x - r) * N, (y - r) * N, (x + r) * N, (y + r) * N], fill=v) for x, y, r, v in ((.36, .66, .15, 190), (.64, .66, .15, 190), (.50, .44, .17, 255))]; d.line(P((.25, .22), (.75, .22)), fill=255, width=9)
        if kind == 'mercenary':
            for s in (-1, 1): d.line(P((.5 - s * .28, .18), (.5 + s * .22, .72)), fill=255, width=16); d.line(P((.5 + s * .08, .72), (.5 + s * .30, .58)), fill=255, width=12); d.line(P((.5 + s * .22, .72), (.5 + s * .29, .82)), fill=255, width=15)
        if kind == 'eel': d.line([((.16 + .66 * t) * N, (.60 - .15 * math.sin(t * 2.2 * math.pi)) * N) for t in np.linspace(0, 1, 30)], fill=255, width=34, joint='curve'); d.polygon(P((.80, .48), (.93, .36), (.90, .52), (.94, .64), (.80, .62)), fill=255); d.ellipse([.09 * N, .49 * N, .27 * N, .70 * N], fill=255); d.ellipse([.14 * N, .55 * N, .18 * N, .59 * N], fill=0); d.arc([.28 * N, .12 * N, .72 * N, .34 * N], 180, 360, fill=255, width=12)
    m = mask(f, 1); sh = np.clip(blur(np.roll(m, (6, 5), (0, 1)), 3) - m, 0, 1); return mix(b * (1 - .6 * sh[..., None]), relief(blur(m, 3) * 16 + f2(12, 12, 3) * 4, .45 + .35 * m + .3 * (f2(5, 5, 4) - .5), ['#6d5a2c', '#c0a050', '#efe0a4', '#fffbe0'], .4, 6, .6, False), soft(m, .3, .6))
def water(cols, seed, fall=False):
    g = f2(4, 4, seed, 3)
    if fall: s = f2(22, 2, seed + 1, 3); return relief(s * 5 + g * 3, .46 + .42 * (s - .5) + .25 * (g - .5), cols, .4, 5, .4)
    w = np.sin((YY * 7 + g * 2.4) * 2 * np.pi); return relief(w * .8 + g * 5, .34 + .07 * w + .5 * (g - .5), cols, .4, 6, .4)
def mudcell(cols, seed): g, f = f2(4, 4, seed, 4), f2(14, 14, seed + 1, 3); return relief(g * 24 + f * 9, .18 + .5 * g + .25 * f, cols, .4, 9, .6)
def eelpot(): b = relief(f2(4, 4, 31, 4) * 8 + np.sin(YY * 2 * np.pi * 11) * 2, .45 + .5 * (f2(3, 4, 32, 4) - .5), CLAY, .36, 8, .5); w = mask(lambda d: [d.line([(t * N, (.5 + k * .17 + .05 * math.sin(t * 6 * math.pi)) * N) for t in np.linspace(0, 1, 40)], fill=255, width=17) for k in (-1, 0, 1)], 1); return mix(b, relief(w * 9, .5 + .3 * f2(6, 6, 9), ['#123330', '#235a52', '#4b8f7e', '#93cbb0'], .4, 5, .5), w * .9)
CLAY = ['#2c241e', '#54443a', '#7f6a58', '#a8937c', '#d2c2a8']
LEAF = dict(willow=['#1d2a24', '#3c5145', '#64796a', '#96a893', '#cbd6bd'], willow2=['#1a2a1c', '#37502f', '#5f7a48', '#8fa46c', '#c3cf9c'], alder=['#0f1f17', '#1f3a28', '#35583a', '#55794c', '#86a068'], rust=['#2c1710', '#58301c', '#87502c', '#b57d48', '#dbb07a'])
def calm(img, k):
    """Less contrast round the mean colour."""
    c = img.reshape(-1, 3).mean(0); return c + (img - c) * k
def cells():
    c = {}
    def Q(n, v, r=2): im, a = v if isinstance(v, tuple) else (v, np.zeros((N, N))); c[n] = (paintly(im, r), a)
    # stone
    for i, k in enumerate('abcd'): Q('flag_' + k, slab(300 + i * 20, WETST, crack=(.5, 1, .2, .8)[i], tone=(.02, -.07, .07, -.01)[i]), 3)
    Q('flag_moss', slab(390, WETST, moss=.42), 3); Q('flag_crack', slab(400, WETST, crack=1.4, worn=1.6, tone=-.05), 3); Q('cstone', slab(430, WETST, edge=3, crack=.5, tone=.06), 3); Q('wallfill', relief(f2(7, 7, 420, 3) * 24 + f2(24, 24, 421, 2) * 8, .12 + .45 * f2(7, 7, 420, 3) + .2 * f2(24, 24, 421, 2), ['#0f1516', '#1d2828', '#33413f', '#50605a'], .3, 8, .6), 3)
    Q('rock', rock(220, WETST), 3); Q('mossrock', rock(222, WETST, 1), 3); Q('gstone', slab(256, ['#2c3533', '#4c5752', '#727d74', '#9ba496', '#c5cab6'], edge=3, moss=.36), 3); Q('pale', rock(224, LIME), 3)
    Q('heronstone', carved(lambda d: d_heron(d, .55, .5, .78, 255, 1.2), 230, LIME, tall=17, moss=.20)); Q('wavestone', carved(d_waves, 232, WETST)); Q('wheelstone', carved(d_wheel, 234, WETST))
    Q('brick', masonry(N, N, 6, 1, 33, BRICK, .24, .34, (.1, .16), 2.5, 5, 7, 4, crack=0, moss=.2)); Q('slime', relief(f2(6, 3, 241, 4) * 20 + f2(30, 8, 242, 2) * 5, .15 + .7 * f2(6, 3, 241, 4), ['#101a14', '#203423', '#3a5a34', '#688a4a', '#a3bd74'], .4, 7, .6))
    Q('bone', relief(f2(4, 4, 190, 4) * 16 + f2(24, 24, 191, 2) * 4, .5 + .5 * (f2(4, 4, 190, 4) - .5) + .2 * (.5 - YY), ['#3f4236', '#73755c', '#a3a382', '#cfcca8', '#f0ecd0'], .36, 8, .6), 3); Q('skull', skullcell())
    # wood
    Q('wood', woodcell(180, OIL), 3); q = woodcell(181, GREY); Q('woodgrey', mix(q, np.broadcast_to(np.asarray(q, float).mean((0, 1)), np.asarray(q).shape), .46), 3); Q('boards', woodcell(183, OIL, 4, edge=5), 3); Q('boardsgrey', woodcell(182, GREY, 4, edge=5), 3); g = woodcell(184, GREY, 4, edge=5); m = soft(f2(3, 4, 185, 4), .46, .62); Q('boardsmoss', mix(g, mossy(m, 186), m * .88), 3); Q('tarred', woodcell(187, ['#0f1213', '#1e2423', '#343c39', '#525c56', '#7d877c'], 4, edge=4), 3)
    W.WOOD[:] = OIL; Q('crate', W.crate()); W.IRON[:] = IRON; Q('staves', W.staves()); Q('rings', W.rings()); Q('door', doorcell(OIL, IRON, 185)); Q('doorgreen', doorcell(['#12302f', '#1f4c49', '#347068', '#5a988a', '#93c4af'], IRON, 186)); Q('ropewood', woodcell(188, OIL)); Q('basket', weave(N, N, 8, 14, ['#2a1e12', '#5c4426', '#91703f', '#c09c60', '#e6c88c'], 50)); Q('wattle', weave(N, N, 4, 10, OSIER, 51, .8, .5))
    # bark and green
    Q('bark', bark(216, ['#1a1a15', '#343329', '#555243', '#7b7661', '#a8a285'], 6), 3); Q('alderbark', calm(bark(219, ['#1b2020', '#303938', '#4c5753', '#6c776f', '#929b8e'], 12), .7), 3); Q('deadbark', calm(bark(217, ['#2f3330', '#4b504b', '#6c726a', '#8f958a', '#b6bbab']), .7), 3); Q('barkmoss', bark(218, ['#1a1a15', '#343329', '#555243', '#7b7661', '#a8a285'], 6, moss=1), 3)
    Q('leaf_willow', hangleaf(LEAF['willow'], 210)); Q('leaf_willow2', hangleaf(LEAF['willow2'], 211)); Q('leaf_alder', leafy(LEAF['alder'], 212, 620, (15, 27), .74)); Q('leaf_moss', leafy(LEAF['willow2'], 213, 620, (12, 22), .6)); Q('leaf_rust', hangleaf(LEAF['rust'], 214, 700, (24, 44), .2, .9)); Q('frond', frond(['#22381f', '#31502b', '#47703a', '#658f49', '#86a95c'], 215))
    RD = ['#23291a', '#48532f', '#747d47', '#a5a568', '#d6cf98']; Q('reed', strokes(RD, 224, 1500, (60, 130), (3, 7), 7)); Q('reeddry', strokes(['#3a3120', '#6b5c3a', '#9b8a5a', '#c6b680', '#ebdfb0'], 225, 1500, (60, 130), (3, 7), 7)); Q('sedge', strokes(['#18261e', '#30493a', '#547057', '#859a72', '#bcc99a'], 226)); Q('turf', strokes(['#1d2918', '#3a4c27', '#5f7239', '#8b9a55', '#bcc286'], 227)); Q('drygrass', strokes(['#2e2c1c', '#575235', '#857d52', '#b2a876', '#dbd2a4'], 228)); Q('hangmoss', strokes(['#1d2721', '#3c4a3c', '#637257', '#929c76', '#c3c89e'], 230, 1700, (50, 110), (2, 6), 9))
    Q('lilypad', lilypad(['#14301f', '#27552f', '#4a8042', '#7fab5c', '#b9d48a'], 231)); Q('petal', petals()); Q('bulrush', relief(f2(30, 30, 232, 2) * 9 + f2(4, 4, 233) * 6, .42 + .45 * (f2(6, 6, 234) - .5), ['#25130b', '#4d2b17', '#7a4a29', '#a87044'], .4, 6, .5)); Q('moss', mossy(np.ones((N, N)), 254), 3); Q('mud', mudcell(['#14120f', '#26231c', '#3f3a2f', '#5d5747', '#857e69'], 235), 3); Q('cabbage', veg(['#1d3a1c', '#3f6a30', '#7ba253', '#c0d68f'], 5, 3)); Q('cap', W.cap(['#3a2408', '#7a5214', '#bb8a2c', '#e8c468'], 229)); Q('stem', relief(f2(12, 2, 230) * 10, .5 + .3 * (.5 - YY), ['#6c6a52', '#a3a080', '#d3cfae', '#f4f0d8'], .4, 6, .5)); Q('heather', leafy(['#2a2434', '#4c4361', '#776b92', '#a89fbe', '#d9d4e2'], 236, 900, (9, 17), .42))
    # metal
    Q('iron', metal(160, ['#1e2628', '#38474a', '#5d7072', '#8d9f9e', '#cbd6d0'])); Q('irondark', metal(161, IRON)); Q('rust', metal(162, IRON, .62, hammer=.5)); Q('bronze', metal(163, BRONZE, hammer=.6)); Q('verdigris', mix(metal(164, COPPER, hammer=.8), relief(f2(20, 20, 165) * 9, f2(6, 6, 166), PATINA, .4, 5, .5), soft(f2(5, 5, 167, 4) + (YY - .5) * .2, .34, .50) * .92)); Q('castiron', metal(168, ['#0f2424', '#1d3d3a', '#335c55', '#578378', '#8fb5a4'], .42, hammer=.3)); Q('rivet', rivets(IRON, 170, .45)); Q('rivetgreen', rivets(PATINA[:1] + ['#1f4d48', '#37736a', '#62a091', '#a5d4bf'], 171, .3)); Q('gold', metal(169, ['#4f2c0a', '#925d16', '#d19a2e', '#f5cf63', '#fff6c0']))
    # cloth, rope, catch
    for n, cs, s in (('c_teal', ['#0f2a2c', '#1f484a', '#37706d', '#62a097', '#a3d0bf'], 1), ('c_linen', ['#4c4f42', '#7d806a', '#adad92', '#d3d2b8', '#f2f0dc'], 3), ('c_ochre', ['#33240e', '#5f4719', '#94722c', '#c49d4c', '#e8cb82'], 6), ('c_rust', ['#2b110c', '#552318', '#853c28', '#b56246', '#de9a78'], 2), ('c_dark', ['#101517', '#1d2628', '#303c3c', '#4a5956', '#6f7f78'], 5)): Q(n, cloth(cs, 140 + s, rag=n == 'c_dark'))
    Q('stripe_teal', W.stripes(['#143536', '#235a58', '#3f8880', '#79b8a6'], ['#85876f', '#b1b295', '#d6d5ba', '#f2f0dc'], 150)); Q('stripe_rust', W.stripes(['#4a1c12', '#7d3722', '#b05a3a', '#d98e66'], ['#85876f', '#b1b295', '#d6d5ba', '#f2f0dc'], 151)); Q('canvas', cloth(['#3f4236', '#6a6d58', '#98997c', '#c2c1a0', '#e5e2c8'], 152, folds=2)); Q('sack', cloth(['#3a331f', '#675c3b', '#96875a', '#bfb07e', '#e2d6a8'], 155, folds=1)); Q('leather', relief(f2(12, 12, 153, 3) * 14 + 9 * soft(EDGE, 0, 9), .4 + .5 * (f2(4, 4, 154) - .5), ['#1b130d', '#38291b', '#5c4630', '#85694a', '#b09470'], .4, 7, .5, False)); Q('rope', calm(W.rope(), .55)); Q('net', netcell()); Q('eels', eelcell()); Q('fish', fishcell()); Q('pages', W.pages()); Q('notices', W.notices())
    Q('clay', relief(f2(3, 4, 170) * 12 + np.sin(YY * 2 * np.pi * 9) * .5, .45 + .5 * (f2(3, 4, 171, 4) - .5) + .15 * (.5 - YY), CLAY, .36, 8, .5)); Q('eelpot', eelpot())
    # windows, lights
    Q('windowlit', window()); Q('windowlead', window(True, 6, True)); Q('windowdark', window(False)); Q('stained', stained()); Q('lantern', lantern(GREENL)); Q('lanternwarm', lantern(WARML)); [Q('sign_' + k, sign(k)) for k in ('smith', 'merchant', 'mercenary', 'eel')]
    Q('fire', W.glow(['#b8260a', '#ee6414', '#ffa828', '#ffe27a', '#fffbe0'], 240)); Q('coal', W.coal()); Q('marsh', W.glow(['#0b5a4a', '#22ae84', '#84f2b8', '#eefff2'], 242)); Q('daylight', (ramp(1.15 - 1.2 * np.hypot(XX - .5, (YY - .45) * .9) + .15 * (f2(3, 3, 9) - .5), ['#4f6f70', '#8fb3a8', '#c8dcc4', '#f0f4dc']), np.full((N, N), 130.))); Q('wax', relief(f2(7, 2, 193) * 16, .55 + .4 * (.5 - YY) + .3 * (f2(7, 2, 193) - .5), ['#737252', '#b5b286', '#dfdcb4', '#fbf8dc'], .4, 8, .5))
    Q('void', A.base(['#06090a', '#0e1414'], 252)); Q('web', W.webcell()); Q('rugdark', A.base(['#1c1d19', '#2c2e27', '#3f4237'], 253)); Q('water', water(['#07100f', '#10201f', '#20393a', '#5d837c'], 3)); Q('fall', water(['#35565a', '#6f9896', '#b3d0c6', '#f2faf0'], 5, True))
    return c
SMALL = '''petal bulrush cap stem heather gold bronze c_rust c_dark c_ochre c_linen c_teal sack leather rope pages clay coal fire marsh daylight wax void web rugdark water fall ropewood rings cabbage skull bone moss lantern lanternwarm leaf_moss tarred sign_mercenary fish eels drygrass leaf_rust flag_crack windowdark'''.split()
def main():
    from concurrent.futures import ProcessPoolExecutor
    R = SIZE * K; out = np.zeros((R, R, 4), 'f4'); pool = ProcessPoolExecutor(10); jobs = {n: pool.submit(paint_strip, n, fn, R, h * K) for n, h, l, t, fn in STRIPS}; layout = {'size': SIZE, 'strips': {}, 'cells': {}, 'module': list(MODULE)}; y = 0
    for name, h, ln, high, fn in STRIPS: out[y * K:(y + h) * K, :, :3], b = jobs[name].result(); layout['strips'][name] = {'y': y, 'h': h, 'len': ln, 'high': high, **({'blocks': b} if b else {})}; y += h
    y = (y + 63) // 64 * 64; cs = cells(); cols = SIZE // CELL; half = (SIZE - y) % CELL; big = [k for k in cs if k not in SMALL]; small = [k for k in cs if k in SMALL]; slots = []
    if half: slots += [(i * 64, y) for i in range(cols * 2)]; y += 64
    room = (SIZE - y) // CELL * cols; print(f'strips to {y}, {len(big)} big cells, room for {room}; {len(small)} small'); assert room >= len(big)
    for i in range(len(big), room): slots += [((i % cols) * CELL + a * 64, y + i // cols * CELL + b * 64) for b in (0, 1) for a in (0, 1)]
    print(f'{len(slots)} small places'); assert len(small) <= len(slots)
    def put(name, x0, y0, half):
        img, a = cs[name]; n = N
        if half: n = N // 2; img, a = img.reshape(n, 2, n, 2, 3).mean((1, 3)), a.reshape(n, 2, n, 2).mean((1, 3))
        out[y0 * K:y0 * K + n, x0 * K:x0 * K + n, :3] = img; out[y0 * K:y0 * K + n, x0 * K:x0 * K + n, 3] = a; layout['cells'][name] = {'x': x0, 'y': y0, 'w': n // K, 'h': n // K}
    for i, name in enumerate(big): put(name, (i % cols) * CELL, y + i // cols * CELL, False)
    for name, (a, b) in zip(small, slots): put(name, a, b, True)
    out = np.clip(out, 0, 255).reshape(SIZE, K, SIZE, K, 4).mean((1, 3)); Image.fromarray(np.round(out).astype('uint8'), 'RGBA').save(OUT, optimize=True); json.dump(layout, open(LAYOUT, 'w'), indent=1); print(os.path.getsize(OUT) // 1024, 'KB')
    if len(sys.argv) > 1: Image.fromarray(np.round(out[..., :3]).astype('uint8')).save(sys.argv[1])
if __name__ == '__main__': main()
