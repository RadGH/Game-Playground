"""Paints assets/models/heroes-atlas.png (2048 x 2048) and heroes-layout.json. Plain Python: python tools/art/atlas_heroes.py [names of tiles to repaint]

  faces   320 px, one per hero (faces.py)
  cells   256 px materials; each joins itself on all sides. Greyish ones are coloured by the model (Form.dye)
  strips  full width bands (trims, straps, runes), repeat sideways
Alpha is glow: 255 = this pixel shines by itself.
Everything is painted at double size with visible brush strokes, then shrunk.
"""
import json, math, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
import faces

HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.normpath(os.path.join(HERE, '../../assets/models/heroes-atlas.png')); CACHE = os.path.join(HERE, 'cache', 'tiles')
SIZE, K, PADW = 2048, 2, 4
HERO = ['ysra', 'osk', 'bram', 'edda', 'torga', 'finn', 'mirel', 'joren', 'petra', 'cassian']
CELLS = ['skin', 'wool', 'linen', 'silk', 'velvet', 'brocade', 'quilt', 'leather', 'worn', 'rags', 'mail', 'scales', 'steel', 'gold', 'copper', 'wood', 'bone', 'fur', 'hair', 'feather', 'pages', 'stars', 'leafwork', 'crystal']
EYES = ['eye-amber', 'eye-brown', 'eye-grey', 'eye-green', 'eye-blue', 'eye-hazel', 'eye-dark', 'eye-red', 'void', 'glow', 'gem', 'flat']
DECALS = ['d-sun', 'd-skull', 'd-moon', 'd-leaf', 'd-runes', 'd-crest']
SMALL = ['dot-blue', 'dot-green', 'dot-warm', 'cork', 'glass', 'shade']
STRIPS = ['strap', 'strapstud', 'rope', 'goldtrim', 'coppertrim', 'silvertrim', 'scroll', 'runes', 'bonerunes', 'leaftrim', 'suntrim', 'fringe', 'hem', 'furtrim', 'seam', 'bandage']

def layout():
    c = {}
    for i, h in enumerate(HERO): c['face-' + h] = dict(x=(i % 6) * 320 if i < 6 else (i - 6) * 320, y=0 if i < 6 else 320, w=320, h=320)
    for i, e in enumerate(EYES): c[e] = dict(x=1280 + i * 64, y=320, w=64, h=64)
    for i, e in enumerate(DECALS): c[e] = dict(x=1280 + i * 128, y=384, w=128, h=128)
    for i, e in enumerate(SMALL): c[e] = dict(x=1280 + i * 128, y=512, w=128, h=128)
    for i, e in enumerate(CELLS): c[e] = dict(x=(i % 8) * 256 + PADW, y=640 + (i // 8) * 256 + PADW, w=256 - 2 * PADW, h=256 - 2 * PADW)
    s = {n: dict(y=1408 + i * 40, h=40, len=L) for i, (n, L) in enumerate(zip(STRIPS, [1.6] * 16))}; return dict(size=SIZE, cells=c, strips=s)

# ---------------------------------------------------------------- paint box
def hexc(c): c = c.lstrip('#'); return np.array([int(c[i:i + 2], 16) for i in (0, 2, 4)], float)
def noise(w, h, gx, gy, seed):
    r = np.random.default_rng(seed); G = r.random((gy, gx)); x, y = np.arange(w) / w * gx, np.arange(h) / h * gy; x0, y0 = x.astype(int), y.astype(int); fx, fy = x - x0, y - y0; fx, fy = fx * fx * (3 - 2 * fx), (fy * fy * (3 - 2 * fy))[:, None]
    a, b, c, d = G[y0 % gy][:, x0 % gx], G[y0 % gy][:, (x0 + 1) % gx], G[(y0 + 1) % gy][:, x0 % gx], G[(y0 + 1) % gy][:, (x0 + 1) % gx]; return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy
def fbm(w, h, gx, gy, seed, n=4):
    t, a, q = 0, 1, 0
    for i in range(n): t = t + a * noise(w, h, gx * 2 ** i, gy * 2 ** i, seed + i * 17); q += a; a *= .5
    return t / q
def ramp(t, cols):
    C = np.array([hexc(c) for c in cols]); t = np.clip(t, 0, 1) * (len(C) - 1); i = np.minimum(t.astype(int), len(C) - 2); f = (t - i)[..., None]; return C[i] * (1 - f) + C[i + 1] * f
def light(img, k): k = np.asarray(k)[..., None]; tint = np.where(k > 1, np.array([1.03, 1., .94]), np.array([.95, .97, 1.07])); return img * k * tint ** np.abs(k - 1)
def grid(w, h): return np.meshgrid((np.arange(w) + .5) / w, (np.arange(h) + .5) / h)
def strokes(img, n, ln, wd, ang, jit=.06, seed=0, alpha=120, wrap=True, mask=None, hue=.03):
    """Paints over a picture with short brush strokes in its own colours: this is what makes it look painted."""
    h, w = img.shape[:2]; r = np.random.default_rng(seed); im = Image.fromarray(np.clip(img, 0, 255).astype('uint8')).convert('RGB'); d = ImageDraw.Draw(im, 'RGBA')
    for i in range(n):
        x, y = r.uniform(0, w), r.uniform(0, h); xi, yi = int(x), int(y)
        if mask is not None and mask[yi, xi] < .5: continue
        a = ang(xi, yi) if callable(ang) else ang; a = math.radians(a + r.normal(0, 9)); L = ln * r.uniform(.5, 1.3); W_ = max(1, int(round(wd * r.uniform(.6, 1.35)))); k = 1 + r.normal(0, jit); c = np.clip(img[yi, xi] * k * (1 + r.normal(0, hue, 3)), 0, 255).astype(int); al = int(alpha * r.uniform(.6, 1.2)); dx, dy = math.cos(a) * L / 2, math.sin(a) * L / 2; bow = r.normal(0, .10) * L
        for ox in ((-w, 0, w) if wrap else (0,)):
            if wrap and not -L - 9 < x + ox < w + L + 9: continue
            for oy in ((-h, 0, h) if wrap else (0,)):
                if wrap and not -L - 9 < y + oy < h + L + 9: continue
                X, Y = x + ox, y + oy; pt = [(X - dx, Y - dy), (X - dy / max(L, 1) * bow, Y + dx / max(L, 1) * bow), (X + dx, Y + dy)]; d.line(pt, fill=(*c, min(255, al)), width=W_, joint='curve')
    return np.array(im, float)
def pil(a): return Image.fromarray(np.clip(a, 0, 255).astype('uint8'))
def blur(a, r): return np.array(pil(a).filter(ImageFilter.GaussianBlur(r)), float)
N = 512
X, Y = grid(N, N); TAU = 2 * math.pi
GREY = ['#8f8b8c', '#b4b0ad', '#d3cfc8', '#ebe6dc']

def c_skin(): return strokes(light(ramp(.5 + .8 * (fbm(N, N, 3, 3, 1) - .5), ['#dccac4', '#ead9d2', '#f4e8df']), 1 + 0 * X), 900, 60, 16, lambda x, y: 70 + 30 * math.sin(x / 90), .022, 2, 70, hue=.012)
def c_wool():
    t = .55 + .7 * (fbm(N, N, 3, 3, 11) - .5); im = light(ramp(t, GREY), 1 + .05 * np.sin(Y * TAU * 32 + 2 * np.sin(X * TAU * 2)) + .05 * np.sin(X * TAU * 40) * np.sin(Y * TAU * 40)); return strokes(im, 2600, 30, 7, lambda x, y: 62 + 20 * math.sin(x / 80) * math.cos(y / 70), .065, 12, 120)
def c_linen():
    w = .06 * np.sin(X * TAU * 42) + .06 * np.sin(Y * TAU * 42); im = light(ramp(.62 + .6 * (fbm(N, N, 4, 2, 21) - .5), ['#a39a8c', '#cdc4b3', '#e9e2d3', '#f8f3e8']), 1 + w); return strokes(strokes(im, 1000, 60, 5, 0, .05, 22, 80), 1000, 60, 5, 90, .05, 23, 80)
def c_silk():
    f = np.sin(X * TAU * 3 + 1.3 * np.sin(Y * TAU) + 2.2 * fbm(N, N, 2, 2, 31)); im = light(ramp(.60 + .30 * f, ['#8a868f', '#b9b5ba', '#e0dcda', '#fffaf0']), 1); return strokes(im, 1500, 90, 9, 86, .03, 32, 90)
def c_velvet():
    f = fbm(N, N, 3, 2, 41); im = light(ramp(.55 + 1.1 * (f - .5), ['#77727e', '#a19ca5', '#cac5c6', '#f0eae2']), 1); return strokes(im, 2600, 34, 11, lambda x, y: 88 + 24 * math.sin(y / 81), .07, 42, 100)
def motif(d, cx, cy, r, c, w):
    """A woven flower for the brocade."""
    for k in range(4): a = k * math.pi / 2; p = [(cx + math.cos(a + q) * r * m, cy + math.sin(a + q) * r * m) for q, m in ((0, 1.0), (.35, .62), (.12, .30), (-.12, .30), (-.35, .62))]; d.polygon(p, fill=c)
    for k in range(4): a = k * math.pi / 2 + math.pi / 4; x, y = cx + math.cos(a) * r * .55, cy + math.sin(a) * r * .55; d.ellipse([x - r * .15, y - r * .15, x + r * .15, y + r * .15], fill=c)
    d.ellipse([cx - r * .14, cy - r * .14, cx + r * .14, cy + r * .14], fill=c)
def c_brocade():
    im = light(ramp(.42 + .5 * (fbm(N, N, 3, 3, 51) - .5), GREY), 1); M = Image.new('L', (N, N), 0); d = ImageDraw.Draw(M)
    for i in range(-1, 4):
        for j in range(-1, 5):
            cx, cy = (i + (j % 2) * .5 + .25) * N / 2, (j + .5) * N / 4; motif(d, cx, cy, 50, 255, 4); e = 62; d.line([(cx, cy - e), (cx + N / 4, cy), (cx, cy + e), (cx - N / 4, cy), (cx, cy - e)], fill=150, width=5)
    m = np.array(M.filter(ImageFilter.GaussianBlur(1.2)), float) / 255; sh = np.roll(m, (3, 3), (0, 1)); im = light(im, 1 - .25 * sh * (1 - m)); im = im * (1 - m[..., None] * .8) + ramp(.72 + .6 * (fbm(N, N, 5, 5, 52) - .5), ['#b9aa86', '#e2d3a6', '#fff3cc']) * m[..., None] * .8; return strokes(im, 2400, 16, 4, lambda x, y: 45 if (x // 9 + y // 9) % 2 else 135, .05, 53, 105)
def c_quilt():
    a, b = (X * 4 + Y * 4) % 1, (X * 4 - Y * 4) % 1; e = np.minimum(np.minimum(a, 1 - a), np.minimum(b, 1 - b)); im = light(ramp(.62 + .5 * (fbm(N, N, 4, 4, 61) - .5), GREY), .70 + .42 * np.clip(e * 3.4, 0, 1) ** .6 + .14 * (.5 - a) * (e > .04)); im = strokes(im, 2000, 26, 7, 45, .05, 62, 95); P = pil(im); d = ImageDraw.Draw(P)
    for i in range(5):
        for j in range(9): x, y = (i + (j % 2) * .5) * N / 4, j * N / 8; d.ellipse([x - 8, y - 6, x + 8, y + 10], fill=(70, 62, 60)); d.ellipse([x - 7, y - 8, x + 7, y + 6], fill=(226, 212, 176)); d.ellipse([x - 4, y - 6, x + 2, y], fill=(255, 248, 226))
    return np.array(P, float)
def hide_(seed, cols, crack=.20, lo=.35):
    t = fbm(N, N, 4, 4, seed); cr = np.abs(fbm(N, N, 6, 6, seed + 3) - .5); im = light(ramp(lo + 1.1 * (t - .35), cols), 1 - crack * np.clip(1 - cr / .018, 0, 1) + .10 * np.clip(1 - np.abs(cr - .03) / .015, 0, 1)); return strokes(im, 1900, 34, 12, lambda x, y: 30 + 50 * math.sin(x / 100 + y / 60), .065, seed + 5, 105)
def c_leather(): return hide_(71, ['#837a74', '#aba198', '#cfc4b8', '#ebe1d3'])
def c_worn():
    im = hide_(81, ['#665d58', '#958a80', '#c3b6a8', '#e9dcc9'], .38, .30); P = pil(im); d = ImageDraw.Draw(P, 'RGBA'); r = np.random.default_rng(8)
    for _ in range(46): x, y = r.uniform(0, N, 2); a = r.uniform(0, 3.1); L = r.uniform(12, 50); d.line([x, y, x + math.cos(a) * L, y + math.sin(a) * L], fill=(250, 238, 216, 90), width=int(r.integers(2, 5))); d.line([x, y + 3, x + math.cos(a) * L, y + 3 + math.sin(a) * L], fill=(60, 48, 44, 80), width=2)
    return np.array(P, float)
def c_rags():
    w = .09 * np.sin(X * TAU * 34) + .09 * np.sin(Y * TAU * 34); im = light(ramp(.45 + 1.0 * (fbm(N, N, 3, 3, 91) - .5), ['#6f6a69', '#a29b95', '#cbc3b8', '#e8dfd0']), 1 + w); im = strokes(im, 1900, 46, 7, 84, .09, 92, 110); P = pil(im); d = ImageDraw.Draw(P); r = np.random.default_rng(3)
    for _ in range(3):
        x, y = r.uniform(40, N - 40, 2); a, b = r.uniform(7, 12), r.uniform(34, 60); p = [(x + a * math.cos(t) * r.uniform(.7, 1.2), y + b * math.sin(t) * r.uniform(.7, 1.2)) for t in np.linspace(0, TAU, 9)[:-1]]; d.polygon(p, fill=(52, 46, 48)); d.line(p + p[:1], fill=(214, 204, 188), width=3)
    for _ in range(4):                                                       # a patch, sewn on
        x, y = r.uniform(70, N - 90, 2); q = [(x, y), (x + 62, y + 6), (x + 56, y + 66), (x - 6, y + 58)]; d.polygon(q, fill=(176, 166, 152)); d.line(q + q[:1], fill=(92, 84, 80), width=3)
        for k in range(4):
            for t in (.2, .5, .8): u, v_ = q[k], q[(k + 1) % 4]; px, py = u[0] + (v_[0] - u[0]) * t, u[1] + (v_[1] - u[1]) * t; d.line([px - 5, py - 5, px + 5, py + 5], fill=(240, 232, 214), width=3)
    return np.array(P, float)
def c_mail():
    P = pil(ramp(.3 + .4 * (fbm(N, N, 3, 3, 101) - .3), ['#3c3c42', '#5a5a61', '#74747b'])); d = ImageDraw.Draw(P); nx, ny = 16, 20
    for j in range(-1, ny + 1):
        for i in range(-1, nx + 1):
            x, y = (i + (j % 2) * .5) * N / nx, j * N / ny; b = [x - 3, y - 3, x + N / nx + 3, y + N / ny + 9]; d.arc([b[0], b[1] + 3, b[2], b[3] + 3], 0, 360, fill=(42, 42, 50), width=7); d.arc(b, 0, 360, fill=(158, 157, 160), width=7); d.arc(b, 195, 320, fill=(248, 244, 234), width=5)
    return light(np.array(P, float), .9 + .35 * (fbm(N, N, 3, 3, 102) - .4))
def c_scales():
    P = pil(np.zeros((N, N, 3)) + 62); d = ImageDraw.Draw(P); nx, ny = 6, 8; r = np.random.default_rng(4); ks = r.uniform(.86, 1.08, (ny, nx))
    for j in range(ny, -2, -1):
        for i in range(-1, nx + 1):
            x, y = (i + (j % 2) * .5) * N / nx, j * N / ny; w, h = N / nx, N / ny * 1.75; k = ks[j % ny, i % nx]; c = lambda v: tuple(int(min(255, q * k)) for q in v)
            def sh(m, col): d.polygon([(x + m, y - 8), (x + w - m, y - 8), (x + w - m, y + h * .5)] + [(x + w / 2 + (w / 2 - m) * math.cos(a), y + h * .5 + (h * .5 - m) * math.sin(a)) for a in np.linspace(0, math.pi, 12)] + [(x + m, y + h * .5)], fill=col)
            sh(1, (54, 52, 58)); sh(4, c((150, 148, 150))); sh(8, c((196, 193, 190))); d.line([x + w / 2, y + 12, x + w / 2, y + h * .92], fill=c((232, 228, 218)), width=6); d.line([x + 12, y + h * .22, x + 12, y + h * .55], fill=c((246, 242, 232)), width=5); d.ellipse([x + w / 2 - 6, y + h * .44, x + w / 2 + 6, y + h * .44 + 12], fill=(74, 70, 72))
    return strokes(np.array(P, float), 1500, 20, 6, 80, .04, 112, 80)
def metal_(seed, cols, mid=.55):
    t = mid + .30 * np.sin((X + Y) * TAU + 1.5 * np.sin(Y * TAU)) * .8 + .5 * (fbm(N, N, 3, 3, seed) - .5); im = ramp(t, cols); im = strokes(im, 2300, 70, 9, lambda x, y: -38 + 16 * math.sin(x / 82), .06, seed + 1, 105); P = pil(im); d = ImageDraw.Draw(P, 'RGBA'); r = np.random.default_rng(seed)
    for _ in range(26): x, y = r.uniform(0, N, 2); a = r.uniform(0, 3.1); L = r.uniform(10, 42); d.line([x, y, x + math.cos(a) * L, y + math.sin(a) * L], fill=(255, 255, 250, 105), width=2); d.line([x, y + 2, x + math.cos(a) * L, y + 2 + math.sin(a) * L], fill=(30, 28, 40, 70), width=2)
    return np.array(P, float)
def c_steel(): return metal_(121, ['#84858f', '#aeb1b8', '#d6d8da', '#fbfaf4'])
def c_gold(): return metal_(131, ['#9a5d1c', '#cf9029', '#f0c04a', '#fff0a8'], .56)
def c_copper(): return metal_(141, ['#6a2c18', '#a04c29', '#cf7a45', '#ffc28c'], .54)
def c_wood():
    w = .5 + .5 * np.sin(X * TAU * 7 + 2.4 * np.sin(Y * TAU + X * 9) + 3 * fbm(N, N, 4, 2, 151)); im = light(ramp(.25 + .55 * w * .7 + .4 * (fbm(N, N, 12, 2, 152) - .3), ['#7d6c60', '#a8968a', '#cdbcab', '#eadbc8']), 1); return strokes(im, 2200, 90, 7, 90, .08, 153, 120)
def c_bone():
    t = .62 + .9 * (fbm(N, N, 3, 3, 161) - .5); cr = np.abs(fbm(N, N, 4, 3, 162) - .5); im = light(ramp(t, ['#a08a68', '#cdbb95', '#e9ddc0', '#fbf5e4']), 1 - .35 * np.clip(1 - cr / .010, 0, 1)); return strokes(im, 1500, 50, 10, 86, .04, 163, 90)
def c_fur():
    im = ramp(.5 + .9 * (fbm(N, N, 3, 3, 171) - .5), ['#736b66', '#a0978f', '#cbc1b6', '#eee6da']); im = strokes(im, 2600, 54, 9, lambda x, y: 88 + 26 * math.sin(x / 60) + 14 * math.sin(y / 70), .20, 172, 190); return strokes(im, 2400, 44, 4, lambda x, y: 88 + 30 * math.sin(x / 60), .24, 173, 200)
def c_hair():
    t = .5 + .22 * np.sin(X * TAU * 5 + 1.6 * np.sin(Y * TAU)) + .9 * (fbm(N, N, 14, 1, 181) - .5); im = ramp(t, ['#6a6467', '#a19a99', '#cfc8c2', '#fff8ec']); im = strokes(im, 1900, 190, 7, lambda x, y: 90 + 5 * math.sin(x / 50), .13, 182, 130); return strokes(im, 600, 170, 3, 90, .30, 183, 150)
def c_feather():
    P = pil(np.zeros((N, N, 3)) + 90); d = ImageDraw.Draw(P); r = np.random.default_rng(6)
    for j in range(7, -2, -1):
        for i in range(-1, 5):
            x, y = (i + .5 + (j % 2) * .5) * N / 4, (j % 7 if j > 6 else j) * N / 7; 
            y = j * N / 7; w, h = N / 4 * .56, N / 7 * 1.9; k = (.86, 1.0, .93, 1.07)[(i * 3 + j) % 4 if 0 <= j < 7 else (i * 3 + j % 7) % 4]; A = [(x + w * math.cos(a), y + h * .45 + h * .55 * math.sin(a)) for a in np.linspace(0, math.pi, 14)]; d.polygon([(x + w, y)] + A + [(x - w, y)], fill=(70, 66, 72)); d.polygon([(x + w * .9, y)] + [(x + (q[0] - x) * .92, q[1] - 5) for q in A] + [(x - w * .9, y)], fill=tuple(int(v * k) for v in (205, 200, 194)))
            for t in range(9): yy = y + h * (.08 + t * .09); d.line([x, yy, x - w * .78, yy + 18], fill=(168, 163, 160), width=3); d.line([x, yy, x + w * .78, yy + 18], fill=(236, 231, 222), width=3)
            d.line([x, y, x, y + h * .95], fill=(250, 244, 230), width=6)
    return np.array(P, float)
def c_pages():
    im = ramp(.7 + .6 * (fbm(N, N, 3, 3, 191) - .5), ['#b59b6c', '#dcc797', '#f2e5c2', '#fff8e2']); im = light(im, 1 + .10 * np.sin(Y * TAU * 32)); return strokes(im, 900, 120, 3, 0, .10, 192, 120)
def c_stars():
    im = c_velvet(); P = pil(im); d = ImageDraw.Draw(P); r = np.random.default_rng(15); pts = []
    while len(pts) < 17:
        p = r.uniform(34, N - 34, 2)
        if all(math.dist(p, q) > 92 for q in pts): pts.append(p)
    for i, (x, y) in enumerate(pts):
        R = (26, 15, 9)[i % 3]; n = 8 if i % 3 == 0 else 4; q = [(x + math.cos(a) * (R if k % 2 == 0 else R * .30), y + math.sin(a) * (R if k % 2 == 0 else R * .30)) for k, a in enumerate(np.linspace(0, TAU, 2 * n + 1)[:-1] - math.pi / 2)]; d.polygon([(a + 2, b + 3) for a, b in q], fill=(90, 84, 92)); d.polygon(q, fill=(255, 236, 170))
    return np.array(P, float)
def c_leafwork():
    im = c_leather(); P = pil(im); d = ImageDraw.Draw(P)
    def leaf(x, y, a, L):
        c, s = math.cos(a), math.sin(a); f = lambda u, v_: (x + u * c - v_ * s, y + u * s + v_ * c); o = [f(L * t, L * .26 * math.sin(math.pi * t ** .8)) for t in np.linspace(0, 1, 9)] + [f(L * t, -L * .26 * math.sin(math.pi * t ** .8)) for t in np.linspace(1, 0, 9)]; d.polygon([(p[0] + 2, p[1] + 4) for p in o], fill=(96, 88, 84)); d.polygon(o, fill=(222, 222, 190)); d.line(o + o[:1], fill=(255, 250, 222), width=3); d.line([f(0, 0), f(L * .9, 0)], fill=(140, 134, 112), width=3)
        for t in (.3, .5, .7): d.line([f(L * (t - .12), 0), f(L * t, L * .15)], fill=(140, 134, 112), width=2); d.line([f(L * (t - .12), 0), f(L * t, -L * .15)], fill=(140, 134, 112), width=2)
    for i in range(3):
        for j in range(3):
            x, y = (i + .5) * N / 3, (j + .5) * N / 3
            for k in range(3): leaf(x, y, k * TAU / 3 + (i + j) * .7, 62)
            d.ellipse([x - 7, y - 7, x + 7, y + 7], fill=(250, 226, 150))
    return np.array(P, float)
def c_crystal():
    r = np.random.default_rng(21); pts = r.uniform(0, 1, (26, 2)); D1 = np.full((N, N), 9.); D2 = np.full((N, N), 9.); I = np.zeros((N, N), int)
    for i, (a, b) in enumerate(pts): d = np.abs(X - a); e = np.abs(Y - b); q = np.minimum(d, 1 - d) * 1.5 + np.minimum(e, 1 - e); m = q < D1; D2 = np.where(m, D1, np.minimum(D2, q)); I = np.where(m, i, I); D1 = np.where(m, q, D1)
    k = r.uniform(.15, .95, 26)[I]; im = ramp(k * .8 + .25 * (1 - Y) * .6, ['#8f8fa8', '#bcbdd0', '#e3e6ee', '#ffffff']); im = light(im, 1 + .35 * np.clip(1 - (D2 - D1) / .018, 0, 1)); a = 90 + 90 * k; return np.dstack([strokes(im, 900, 40, 7, 60, .04, 22, 70), a])

def eye(name):
    n = 256; x, y = grid(n, n); x, y = (x - .5) * 2, (y - .5) * 2; r = np.hypot(x, y); cols = {'eye-amber': ('#4a2208', '#c47a1e', '#ffc45c'), 'eye-brown': ('#1f0f08', '#5f3418', '#a0693a'), 'eye-grey': ('#2b353c', '#74868f', '#c4d4d8'), 'eye-green': ('#16301a', '#4a7f3a', '#a4cc6a'), 'eye-blue': ('#142c50', '#3f78b4', '#a2d2f0'), 'eye-hazel': ('#2c1c0c', '#7a5a24', '#b8a250'), 'eye-dark': ('#0d0806', '#35211a', '#6e4a36'), 'eye-red': ('#2c0806', '#8c2416', '#f07838')}[name]
    im = ramp(np.clip(1.05 - r * .55 - .25 * np.clip(y * -1, 0, 1), 0, 1), ['#c9b4ac', '#eee4da', '#fffaf2']); R = .56; a = np.arctan2(y, x); m = 1 - np.clip((r - R) / .04, 0, 1); t = np.clip(.62 * (1 - r / R) + .55 * np.clip(y / R * .8 + .15, 0, 1) + .12 * np.sin(a * 23) * (r / R), 0, 1); ir = ramp(t, cols); ir = ir * (1 - .75 * np.clip((r - R * .80) / (R * .2), 0, 1))[..., None]; im = im * (1 - m[..., None]) + ir * m[..., None]
    p = 1 - np.clip((r - .25) / .04, 0, 1); im = im * (1 - p[..., None]) + 10 * p[..., None]; im = im * (1 - .55 * np.clip(-y - .30, 0, .5) / .5)[..., None]
    for cx, cy, cr, k in ((-.20, -.22, .135, 1.), (.20, .20, .07, .6)): h = k * (1 - np.clip((np.hypot(x - cx, y - cy) - cr) / .04, 0, 1)); im = im * (1 - h[..., None]) + 255 * h[..., None]
    g_ = np.zeros((n, n)); g_ += 30 * m; return np.dstack([im, g_])
def small(name, n):
    x, y = grid(n, n); r = np.hypot(x - .5, y - .5) * 2; A = np.zeros((n, n)); f = fbm(n, n, 3, 3, 7)
    if name == 'void': im = np.zeros((n, n, 3)) + hexc('#17131a') * (1 + .3 * f[..., None])
    elif name == 'flat': im = np.zeros((n, n, 3)) + 240 * (.96 + .08 * f[..., None])
    elif name == 'glow': im = ramp(1 - r * .6, ['#d8d8d8', '#f4f4f4', '#ffffff']); A += 255
    elif name == 'gem': im = ramp(.9 - .6 * y + .35 * np.clip(1 - np.hypot(x - .32, y - .28) * 5, 0, 1), ['#8a8a94', '#c8c8d0', '#ffffff']); A += 110 + 80 * y
    elif name == 'cork': im = ramp(.3 + .7 * f, ['#6b4a2c', '#9c7247', '#c79b66'])
    elif name == 'glass': im = ramp(.35 + .35 * (1 - y) + .5 * np.clip(1 - np.abs(x - .28) * 9, 0, 1), ['#56616a', '#9aa9b0', '#dfeaf0', '#ffffff']); A += 30
    elif name == 'shade': im = ramp(y * 0 + 1 - y, ['#6a6a6a', '#ffffff'])
    else:
        c = dict([('dot-blue', ('#0c2f86', '#2f8cf0', '#a8ecff', '#ffffff')), ('dot-green', ('#123f18', '#36a83c', '#b4ff8a', '#fbffe8')), ('dot-warm', ('#8c2c08', '#f08a1c', '#ffdc72', '#fffbe6'))])[name]; sw = .5 + .5 * np.sin(np.arctan2(y - .5, x - .5) * 3 + r * 7 + 3 * f); im = ramp(np.clip(1.05 - r * .75 + .30 * (sw - .5), 0, 1), c); A += 255 - 70 * np.clip(r, 0, 1)
    return np.dstack([im, A])
def decal(name):
    n = 256; P = Image.new('RGBA', (n, n), (0, 0, 0, 0)); d = ImageDraw.Draw(P); c = n / 2; B_ = {'d-sun': '#e9e2d0', 'd-skull': '#dad4d0', 'd-moon': '#d8d4da', 'd-leaf': '#dcdcd0', 'd-runes': '#141c3c', 'd-crest': '#dcd4d0'}[name]; f = fbm(n, n, 3, 3, 9); im = pil(light(np.zeros((n, n, 3)) + hexc(B_), .88 + .24 * f)); d = ImageDraw.Draw(im); gl = np.zeros((n, n)); G1, G2, G3 = (166, 104, 28), (232, 176, 62), (255, 236, 150)
    star = lambda R, r, k, ph=0: [(c + math.cos(a) * (R if i % 2 == 0 else r), c + math.sin(a) * (R if i % 2 == 0 else r)) for i, a in enumerate(np.linspace(0, TAU, 2 * k + 1)[:-1] - math.pi / 2 + ph)]; el = lambda R, **q: d.ellipse([c - R, c - R, c + R, c + R], **q)
    if name == 'd-sun': d.polygon(star(122, 50, 12), fill=G1); d.polygon(star(112, 46, 12), fill=G2); d.polygon([(c + (p[0] - c) * .8, c - 4 + (p[1] - c) * .8) for p in star(112, 46, 12)], fill=G3); el(50, fill=G1); el(44, fill=G2); d.ellipse([c - 36, c - 40, c + 30, c + 26], fill=G3); [d.arc([c - 24, c - 18, c + 24, c + 26], 20, 160, fill=G1, width=6)]; [d.ellipse([c + s * 16 - 5, c - 12, c + s * 16 + 5, c - 2], fill=G1) for s in (-1, 1)]
    if name == 'd-skull':
        W1, W2 = (246, 238, 216), (196, 180, 150); d.ellipse([c - 84, 18, c + 84, 178], fill=W2); d.ellipse([c - 80, 14, c + 78, 168], fill=W1); d.rounded_rectangle([c - 46, 140, c + 46, 226], 16, fill=W2); d.rounded_rectangle([c - 42, 138, c + 42, 218], 14, fill=W1); [d.ellipse([c + s * 38 - 26, 84, c + s * 38 + 26, 140], fill=(38, 30, 40)) for s in (-1, 1)]; d.polygon([(c, 138), (c - 14, 166), (c + 14, 166)], fill=(38, 30, 40)); [d.line([c + q, 186, c + q, 222], fill=(90, 76, 70), width=6) for q in (-26, -9, 9, 26)]
    if name == 'd-moon': el(108, fill=G1); el(100, fill=G2); d.ellipse([c - 88, c - 96, c + 84, c + 76], fill=G3); d.ellipse([c - 44, c - 108, c + 124, c + 60], fill=tuple(int(v) for v in hexc(B_))); d.polygon([(c + 44 + (p[0] - c) * .30, c - 24 + (p[1] - c) * .30) for p in star(112, 30, 4)], fill=G3)
    if name == 'd-leaf':
        for a in range(-60, 61, 30): r_ = math.radians(a - 90); L = 112 - abs(a) * .5; o = [(c + math.cos(r_) * L * t - math.sin(r_) * 24 * math.sin(math.pi * t), 214 + math.sin(r_) * L * 1.6 * t + math.cos(r_) * 24 * math.sin(math.pi * t)) for t in np.linspace(0, 1, 9)] + [(c + math.cos(r_) * L * t + math.sin(r_) * 24 * math.sin(math.pi * t), 214 + math.sin(r_) * L * 1.6 * t - math.cos(r_) * 24 * math.sin(math.pi * t)) for t in np.linspace(1, 0, 9)]; d.polygon(o, fill=(112, 142, 56)); d.line(o + o[:1], fill=(216, 226, 138), width=5)
    if name == 'd-runes':
        el(118, outline=(120, 210, 255), width=7); el(92, outline=(80, 160, 245), width=4); d.polygon(star(88, 34, 3), outline=(190, 240, 255)); d.polygon(star(88, 34, 3, math.pi), outline=(120, 210, 255)); r = np.random.default_rng(2)
        for k in range(10): a = k * TAU / 10; x, y = c + 105 * math.cos(a), c + 105 * math.sin(a); [d.line([x + r.uniform(-8, 8), y + r.uniform(-8, 8), x + r.uniform(-8, 8), y + r.uniform(-8, 8)], fill=(220, 250, 255), width=4) for _ in range(3)]
        a_ = np.array(im, float); gl = np.clip(a_[..., 2] - 90, 0, 165) * 1.5
    if name == 'd-crest': d.polygon([(c - 70, 40), (c - 34, 84), (c, 24), (c + 34, 84), (c + 70, 40), (c + 62, 128), (c - 62, 128)], fill=G2, outline=G1); d.rectangle([c - 62, 128, c + 62, 148], fill=G3, outline=G1); d.polygon(star(40, 14, 4), fill=None); [d.ellipse([c + q - 9, 96, c + q + 9, 116], fill=(190, 40, 40)) for q in (-34, 0, 34)]; d.line([c - 50, 176, c + 50, 176], fill=G2, width=10); d.line([c - 30, 198, c + 30, 198], fill=G2, width=8)
    return np.dstack([strokes(np.array(im, float), 500, 16, 5, 60, .05, 3, 80, wrap=False), gl])

def strip(name):
    w, h = SIZE * 2, 80; x, y = grid(w, h); A = np.zeros((h, w)); f = fbm(w, h, 32, 2, 5 + len(name)); bev = lambda c, e=.12: light(c, 1 + .30 * np.exp(-((y - e) / .07) ** 2) - .42 * np.clip((y - (1 - e)) / e, 0, 1) - .30 * np.clip((.06 - y) / .06, 0, 1))
    def draw(im, fn): P = pil(im); d = ImageDraw.Draw(P); fn(d); return np.array(P, float)
    def every(step): return range(0, w, step)
    G1, G2, G3 = (150, 92, 24), (236, 180, 66), (255, 240, 160)
    if name in ('strap', 'strapstud'):
        im = strokes(bev(ramp(.25 + .8 * f, ['#857b74', '#ada298', '#d0c5b8', '#ebe0d0'])), 1500, 40, 8, 0, .07, 1, 90)
        def fn(d):
            for q in every(32): [(d.line([q, yy + 2, q + 18, yy + 2], fill=(84, 74, 68), width=5), d.line([q, yy, q + 18, yy], fill=(246, 236, 212), width=4)) for yy in (11, 68)]
            if name == 'strapstud': [(d.ellipse([q + 12, 27, q + 40, 57], fill=(70, 58, 50)), d.ellipse([q + 12, 24, q + 38, 52], fill=G2), d.ellipse([q + 16, 27, q + 28, 38], fill=G3)) for q in every(64)]
        return np.dstack([draw(im, fn), A])
    if name == 'rope': k = (x * 64 + y * 1.0) % 1; im = light(ramp(.4 + .5 * np.sin(k * math.pi) + .3 * (f - .5), ['#6f6558', '#a99c88', '#dccfb6', '#f8eed8']), 1.12 - .9 * np.abs(y - .42)); return np.dstack([strokes(im, 2500, 26, 4, 55, .08, 3, 110), A])
    if name in ('goldtrim', 'coppertrim', 'silvertrim'):
        c = dict(goldtrim=(['#8a5218', '#c98a28', '#edbd4a', '#ffec9c'], G1, G3), coppertrim=(['#5e2814', '#994a28', '#cb7843', '#ffbe86'], (92, 42, 24), (255, 214, 168)), silvertrim=(['#70727e', '#a0a4ae', '#ced1d6', '#ffffff'], (84, 86, 100), (255, 255, 255)))[name]; im = strokes(bev(ramp(.35 + .6 * f + .15 * np.sin(x * TAU * 32), c[0])), 1500, 30, 6, 0, .06, 4, 90)
        def fn(d):
            for i, q in enumerate(every(128)):
                for off, col in ((3, c[1]), (0, c[2])): d.arc([q + 6, 22 + off, q + 42, 58 + off], 0, 300, fill=col, width=6); d.arc([q + 70, 22 + off, q + 106, 58 + off], 180, 480, fill=col, width=6); d.line([q + 40, 40 + off, q + 72, 40 + off], fill=col, width=6); d.ellipse([q + 112, 33 + off, q + 124, 45 + off], fill=col)
            d.line([0, 9, w, 9], fill=c[1], width=3); d.line([0, 71, w, 71], fill=c[1], width=3)
        return np.dstack([draw(im, fn), A])
    if name == 'scroll':                                                      # thread work on cloth, the cloth takes the model's colour
        im = bev(ramp(.35 + .6 * f, GREY), .08)
        def fn(d):
            for i, q in enumerate(every(128)):
                s_ = 1 if i % 2 else -1
                for off, col in ((3, (92, 84, 86)), (0, (255, 232, 158))): d.arc([q - 10, 40 - 26 + off, q + 74, 40 + 26 + off], 180 if s_ > 0 else 0, 360 if s_ > 0 else 180, fill=col, width=6); d.ellipse([q + 84, 32 + off, q + 100, 48 + off], fill=col); d.ellipse([q + 24, 32 + off, q + 40, 48 + off], fill=col); d.arc([q + 60, 40 - 26 + off, q + 138, 40 + 26 + off], 0 if s_ > 0 else 180, 180 if s_ > 0 else 360, fill=col, width=6)
            d.line([0, 6, w, 6], fill=(255, 232, 158), width=5); d.line([0, 74, w, 74], fill=(255, 232, 158), width=5)
        return np.dstack([strokes(draw(im, fn), 2200, 12, 3, 45, .05, 6, 90), A])
    if name in ('runes', 'bonerunes'):
        blue = name == 'runes'; im = strokes(bev(ramp(.2 + .8 * f, ['#101a3a', '#1b2b5c', '#2c4484'] if blue else ['#171d14', '#25301f', '#3a4a2e']), .06), 1400, 30, 7, 0, .08, 7, 90); M = Image.new('L', (w, h), 0); d = ImageDraw.Draw(M); r = np.random.default_rng(12); sets = []
        for _ in range(8): p = [(r.integers(0, 3) * 16, r.integers(0, 3) * 20) for _ in range(5)]; sets.append(p)
        for i, q in enumerate(every(64)): p = sets[(i * 5 + i // 8) % 8]; d.line([(q + 12 + a, 20 + b) for a, b in p], fill=255, width=7); d.line([(q + 12 + p[0][0], 20), (q + 12 + p[0][0], 60)], fill=255, width=7)
        m = np.array(M, float) / 255; gl = np.array(M.filter(ImageFilter.GaussianBlur(6)), float) / 255; c = hexc('#8fe4ff' if blue else '#b6ff84'); im = im * (1 - gl[..., None] * .5) + c * .7 * gl[..., None] * .5; im = im * (1 - m[..., None]) + (c * .6 + 255 * .4) * m[..., None]; e = ((y < .11) | (y > .89)); im = np.where(e[..., None], ramp(.5 + .5 * np.sin(x * TAU * 128) * .6 + .2 * (f - .5), ['#a06020', '#e0a840', '#ffe89a'] if blue else ['#8a7a58', '#cdbd92', '#f4ead0']), im); return np.dstack([im, np.clip(m * 235 + gl * 90, 0, 255)])
    if name == 'leaftrim':
        im = bev(ramp(.3 + .6 * f, ['#2e4420', '#44622c', '#618040']), .07)
        def fn(d):
            d.line([(q, 40 + 9 * math.sin(q / 128 * TAU)) for q in range(0, w, 8)], fill=(206, 190, 108), width=5)
            for i, q in enumerate(every(64)): s_ = 1 if i % 2 else -1; o = [(q + 8, 40), (q + 26, 40 - s_ * 30), (q + 54, 40 - s_ * 26), (q + 40, 40 - s_ * 6)]; d.polygon([(a + 2, b + 3) for a, b in o], fill=(28, 40, 20)); d.polygon(o, fill=(170, 196, 92)); d.line([o[0], o[2]], fill=(232, 236, 160), width=3)
        return np.dstack([strokes(draw(im, fn), 1400, 14, 4, 30, .06, 8, 80), A])
    if name == 'suntrim':
        im = strokes(bev(ramp(.35 + .6 * f, ['#8a5218', '#c98a28', '#edbd4a', '#ffec9c'])), 1200, 30, 6, 0, .05, 9, 90)
        def fn(d):
            for q in every(128): cx, cy = q + 64, 42; P = [(cx + math.cos(a) * (30 if i % 2 == 0 else 15), cy + math.sin(a) * (30 if i % 2 == 0 else 15)) for i, a in enumerate(np.linspace(0, TAU, 25)[:-1])]; d.polygon([(a, b + 3) for a, b in P], fill=G1); d.polygon(P, fill=G3); d.ellipse([cx - 10, cy - 10, cx + 10, cy + 10], fill=(255, 255, 224)); d.ellipse([q - 7, 33, q + 7, 47], fill=G1); d.ellipse([q - 6, 31, q + 6, 43], fill=(190, 42, 40))
        return np.dstack([draw(im, fn), A])
    if name == 'fringe': k = (x * 220) % 1; im = light(ramp(.55 + .5 * (f - .5) + .25 * np.sin(k * TAU), GREY), np.where(y < .25, 1.1, .95 - .35 * y)); im = np.where((y < .25)[..., None], light(ramp(.8 + 0 * x, GREY), 1 + .2 * np.sin(x * TAU * 110)), im); return np.dstack([im, A])
    if name == 'hem': im = light(ramp(.5 + .7 * (f - .5), GREY), 1.05 - .40 * np.exp(-((y - .22) / .05) ** 2) + .12 * np.exp(-((y - .10) / .05) ** 2) - .25 * y); im = strokes(im, 2400, 26, 6, 80, .08, 10, 100); return np.dstack([draw(im, lambda d: [d.line([q, 17, q + 14, 17], fill=(255, 246, 222), width=4) for q in every(28)]), A])
    if name == 'furtrim': im = ramp(.35 + .7 * f, ['#776e68', '#aaa096', '#d6ccbf', '#f5ede0']); return np.dstack([strokes(strokes(im, 5200, 34, 7, 84, .22, 11, 190), 3600, 26, 3, 90, .26, 12, 200), A])
    if name == 'seam': im = strokes(bev(ramp(.45 + .6 * (f - .3), GREY), .10), 1500, 30, 7, 0, .06, 13, 90); return np.dstack([draw(im, lambda d: [(d.line([q + 3, 26, q + 23, 58], fill=(80, 72, 72), width=6), d.line([q, 23, q + 20, 55], fill=(255, 244, 214), width=5)) for q in every(40)]), A])
    if name == 'bandage': im = light(ramp(.55 + .7 * (f - .5), ['#a3957c', '#cfc3a8', '#ece3cc', '#fbf6e8']), 1.06 - .45 * np.clip((y - .78) / .22, 0, 1) + .05 * np.sin(x * TAU * 260)); return np.dstack([strokes(im, 2600, 50, 5, 0, .07, 14, 100), A])

def face(h):
    F = faces.FACES[h]; n = 640; im, (x, s, fr) = faces.paint(F, n, lambda seed, k: fbm(n, n, k, k, seed * 13 + len(h)))
    im = strokes(im, 2300, 26, 8, lambda a, b: 90 + 70 * math.sin(a / 120) * math.cos(b / 110), .018, 5, 66, wrap=False, hue=.010); im = strokes(im, 1500, 13, 4, 20, .018, 6, 70, wrap=False, hue=.010); P = pil(im); d = ImageDraw.Draw(P, 'RGBA'); r = np.random.default_rng(3); c = hexc(F['browc']); ax = np.abs(x)
    bs = faces.SB + .010 + F['browa'] * .55 * (ax - .030) - 5.5 * np.maximum(0, ax - .050) ** 1.4; bw = .0155 * F['browt'] * (1 - .55 * np.clip((ax - .03) / .042, 0, 1)); m = (np.abs(s - bs) < bw) & (ax > .014) & (ax < .071) & (fr > .5); ys, xs = np.nonzero(m)
    for i in r.integers(0, len(xs), 420): a, b = xs[i], ys[i]; sg = 1 if x[b, a] > 0 else -1; k = r.uniform(.7, 1.7); q = tuple(int(min(255, v * k + 8 * k)) for v in c); d.line([a, b, a + sg * r.uniform(8, 16), b - r.uniform(1, 8)], fill=(*q, 190), width=2)
    return np.dstack([np.array(P, float), np.zeros((n, n))])

def tile(name):
    """(picture at its final size, 4 channels)"""
    if name.startswith('face-'): im, out = face(name[5:]), (320, 320)
    elif name.startswith('eye-'): im, out = eye(name), (64, 64)
    elif name in EYES: im, out = small(name, 128), (64, 64)
    elif name in DECALS: im, out = decal(name), (128, 128)
    elif name in SMALL: im, out = small(name, 256), (128, 128)
    elif name in STRIPS: im, out = strip(name), (SIZE, 40)
    else:
        im = globals()['c_' + name]()
        if im.shape[2] == 3: im = np.dstack([im, np.zeros((N, N))])
        q = 256 - 2 * PADW; ch = [np.array(Image.fromarray(np.clip(np.tile(im[..., i], (3, 3)), 0, 255).astype('uint8')).resize((q * 3, q * 3), Image.LANCZOS)) for i in range(4)]; im = np.dstack(ch); return im[q - PADW:2 * q + PADW, q - PADW:2 * q + PADW]
    ch = [np.array(Image.fromarray(np.clip(im[..., i], 0, 255).astype('uint8')).resize(out, Image.LANCZOS)) for i in range(4)]; return np.dstack(ch)
def one(name): im = tile(name); os.makedirs(CACHE, exist_ok=True); np.save(os.path.join(CACHE, name + '.npy'), im); return name

def main(names):
    L = layout(); al = ['face-' + h for h in HERO] + EYES + DECALS + SMALL + CELLS + STRIPS; todo = [n for n in al if (not names and True) or n in names or any(n.startswith(q + '-') for q in names) or not os.path.exists(os.path.join(CACHE, n + '.npy'))]
    from multiprocessing import Pool
    with Pool(8) as p: list(p.imap_unordered(one, todo))
    A = np.zeros((SIZE, SIZE, 4), 'uint8')
    for n in al:
        im = np.load(os.path.join(CACHE, n + '.npy'))
        if n in STRIPS: y = L['strips'][n]['y']; A[y:y + 40] = im
        else: c = L['cells'][n]; p = PADW if n in CELLS else 0; A[c['y'] - p:c['y'] - p + im.shape[0], c['x'] - p:c['x'] - p + im.shape[1]] = im
        m = im.reshape(-1, 4)[:, :3] / 255.; (L['strips'] if n in STRIPS else L['cells'])[n]['avg'] = [round(float(v), 4) for v in np.where(m <= .04045, m / 12.92, ((m + .055) / 1.055) ** 2.4).mean(0)]
    os.makedirs(os.path.dirname(OUT), exist_ok=True); Image.fromarray(A).save(OUT, optimize=True); json.dump(L, open(os.path.join(HERE, 'heroes-layout.json'), 'w'), indent=0); print('atlas', len(todo), 'tiles painted,', os.path.getsize(OUT) // 1024, 'KB')
if __name__ == '__main__': main(sys.argv[1:])
