"""Paints the one shared texture, assets/models/atlas.png (1024 x 1024), and writes atlas-layout.json (where each tile is).

Run with the normal Python (needs numpy + Pillow):  python tools/art/atlas.py
Everything is painted here at double size and then shrunk, so edges stay soft.

Two kinds of tile:
  strips  run the full width, so they repeat for ever sideways (walls, roofs, beams). `len` = metres per repeat, `high` = metres tall.
  cells   64 x 64 squares for people, creatures, props. One part of a model shows one whole cell.
Alpha is the team colour mask: 255 = this pixel takes the player's colour. Team tiles are painted in light greys.
"""
import json, math, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, '../../assets/models/atlas.png'))
SIZE, K = 1024, 2                    # final size, paint-at multiple
CELL = 64

# ---------------------------------------------------------------- noise and colour helpers

def hexc(c):
    if isinstance(c, str):
        c = c.lstrip('#')
        return np.array([int(c[i:i + 2], 16) for i in (0, 2, 4)], float)
    return np.array(c, float)

def noise(w, h, gx, gy, seed):
    """Smooth noise 0..1 that repeats at the edges; gx, gy = how many bumps across and down."""
    r = np.random.default_rng(seed)
    g = r.random((gy, gx))
    x = np.arange(w) / w * gx
    y = np.arange(h) / h * gy
    x0, y0 = x.astype(int), y.astype(int)
    fx, fy = x - x0, y - y0
    fx, fy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
    a = g[y0 % gy][:, x0 % gx]; b = g[y0 % gy][:, (x0 + 1) % gx]
    c = g[(y0 + 1) % gy][:, x0 % gx]; d = g[(y0 + 1) % gy][:, (x0 + 1) % gx]
    fx = fx[None, :]; fy = fy[:, None]
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy

def fbm(w, h, gx, gy, seed, n=3):
    t, amp, tot = 0, 1, 0
    for i in range(n):
        t = t + noise(w, h, max(1, gx << i), max(1, gy << i), seed + i * 17) * amp
        tot += amp; amp *= .5
    t = t / tot
    return np.clip((t - .5) * 1.5 + .5, 0, 1)

def ramp(t, cols):
    """0..1 to a colour along a list of colours."""
    cols = [hexc(c) for c in cols]
    t = np.clip(t, 0, 1) * (len(cols) - 1)
    i = np.minimum(t.astype(int), len(cols) - 2)
    f = (t - i)[..., None]
    C = np.array(cols)
    return C[i] * (1 - f) + C[i + 1] * f

def grid(w, h):
    return np.meshgrid((np.arange(w) + .5) / w, (np.arange(h) + .5) / h)

def shade(img, k):
    """Multiply by a painted light amount; darks go a little cool and lights a little warm."""
    k = np.asarray(k)[..., None]
    tint = np.where(k > 1, np.array([1.03, 1.0, .95]), np.array([.97, .98, 1.05]))
    return img * k * tint ** np.abs(k - 1)

# ---------------------------------------------------------------- strips

def blocks(w, h, rows, wmin, wmax, seed, ramp_cols, gap, bevel, gapcol, half=False, wob=2.0, vary=.8, light=.35, grain=None, round_bottom=0):
    """Rows of blocks (stone, brick, planks, roof tiles). Repeats sideways, and up/down too."""
    r = np.random.default_rng(seed)
    img = np.zeros((h, w, 3)) + hexc(gapcol)
    rh = h / rows
    wobx = (fbm(w, h, 48, max(3, rows * 3), seed + 5) - .5) * 2 * wob
    woby = (fbm(w, h, 48, max(3, rows * 3), seed + 9) - .5) * 2 * wob
    tex = fbm(w, h, 40, max(4, rows * 4), seed + 31, 4)
    X, Y = np.meshgrid(np.arange(w) + .5, np.arange(h) + .5)
    for row in (range(rows) if not round_bottom else range(rows, -1, -1)):   # roof tiles: each row lies over the one below
        widths = []
        while sum(widths) < w:
            widths.append(r.uniform(wmin, wmax))
        f = w / sum(widths)
        x = (r.uniform(0, wmax) if not half else (row % 2) * widths[0] * f * .5)
        for bw in widths:
            bw *= f
            if round_bottom and row == rows: break
            cx, cy = x + bw / 2, (row + .5) * rh
            dx = (X + wobx - cx + w / 2) % w - w / 2
            dy = Y + woby * .6 - cy
            ex = bw / 2 - gap - np.abs(dx)
            ey = rh / 2 - gap - np.abs(dy)
            if round_bottom:
                ey = np.where(dy > 0, ey - round_bottom * (np.abs(dx) / (bw / 2)) ** 2.5 * rh, np.minimum(rh / 2, dy + rh * .5 + 14))
            corner = bevel
            e = np.where((ex < corner) & (ey < corner), corner - np.hypot(corner - ex, corner - ey), np.minimum(ex, ey))
            m = np.clip(e / 1.2, 0, 1)
            tone = r.uniform(.5 - vary / 2, .5 + vary / 2)
            t = tone * .65 + tex * .35
            if grain is not None:
                t = tone * .45 + np.roll(grain, int(r.integers(0, w)), axis=1) * .55
            col = ramp(t, ramp_cols)
            top = np.clip(1 - (dy + rh / 2 - gap) / (bevel * 1.6), 0, 1)
            bot = np.clip(1 - (rh / 2 - gap - dy) / (bevel * 2.0), 0, 1)
            sid = np.clip(1 - ex / (bevel * 1.3), 0, 1)
            k = 1.04 + light * top - light * 1.05 * bot - light * .45 * sid - .10 * (dy / rh)
            if round_bottom: k = np.where(dy < -rh / 2 + 3, .52, k - light * top * .7)       # the part that slides under the row above
            col = shade(col, k)
            img = img * (1 - m[..., None]) + col * m[..., None]
            x += bw
    return img

def strip_stone(w, h):
    img = blocks(w, h, 4, 74, 150, 3, ['#6d6a68', '#8d8881', '#a8a196', '#bdb4a4'], 3, 10, '#4b4645', vary=.85)
    moss = fbm(w, h, 20, 5, 77)
    m = np.clip((moss - .72) * 4, 0, .5)[..., None]
    return img * (1 - m) + hexc('#7b8455') * m

def strip_planks(w, h):
    g = fbm(w, h, 10, 64, 11, 3)
    img = blocks(w, h, 4, 300, 620, 12, ['#6a4426', '#8a5c33', '#a9743f', '#c08a50'], 2.5, 7, '#33200f', grain=g, vary=.6, wob=1.6)
    d = ImageDraw.Draw(im := Image.fromarray(np.clip(img, 0, 255).astype('uint8')))
    r = np.random.default_rng(4)
    for i in range(30):                                           # nail heads and knots
        x, y = r.integers(10, w - 10), (r.integers(0, 4) + .5) * h / 4 + r.integers(-10, 10)
        if i % 3: d.ellipse([x - 3, y - 3, x + 3, y + 3], fill=(58, 40, 28))
        else:
            d.ellipse([x - 9, y - 6, x + 9, y + 6], fill=(98, 62, 34)); d.ellipse([x - 5, y - 3, x + 5, y + 3], fill=(66, 40, 22))
    return np.array(im, float)

def strip_thatch(w, h):
    r = np.random.default_rng(8)
    X, Y = grid(w, h)
    im = Image.fromarray(np.clip(ramp(1 - Y * .75 + (fbm(w, h, 40, 2, 5) - .5) * .4, ['#5c3f1c', '#8d6830', '#b98e45', '#d4ab5c']), 0, 255).astype('uint8'))
    d = ImageDraw.Draw(im)
    for i in range(3400):                                         # straws, lighter on top of darker
        x, y = r.uniform(0, w), r.uniform(-20, h)
        ln, dx = r.uniform(18, 46), r.uniform(-5, 5)
        t = np.clip(.95 - y / h * .7 + r.uniform(-.28, .22), 0, 1)
        c = tuple(int(v) for v in ramp(np.array([t]), ['#543817', '#8f682f', '#c69a4d', '#ecca7c'])[0])
        for off in (-w, 0, w):
            d.line([x + off, y, x + dx + off, y + ln], fill=c, width=int(r.integers(2, 4)))
    img = np.array(im, float)
    return shade(img, 1.08 - .5 * np.clip((Y - .86) / .14, 0, 1))

def strip_tiles(w, h, cols, seed, gapcol):
    """Roof tiles with round lower edges, each row shading the next."""
    img = blocks(w, h, 3, 62, 78, seed, cols, 1.6, 9, gapcol, half=True, vary=.7, light=.26, round_bottom=.30, wob=1.2)
    X, Y = grid(w, h)
    f = (Y * 3) % 1
    return shade(img, .62 + .36 * np.clip(f * 1.9, 0, 1))

def strip_plaster(w, h):
    X, Y = grid(w, h)
    n = fbm(w, h, 24, 3, 21, 4); s = fbm(w, h, 90, 3, 22, 2)
    img = ramp(n * .7 + s * .3, ['#c4ab80', '#d9c49a', '#e8d8b3', '#f1e6c8'])
    crack = np.abs(fbm(w, h, 18, 4, 40, 3) - .5)
    img = shade(img, 1.03 - .22 * np.clip((Y - .6) / .4, 0, 1) - .25 * np.clip(1 - crack / .012, 0, 1) * (noise(w, h, 9, 2, 3) > .6))
    return img

def strip_brick(w, h):
    return blocks(w, h, 5, 52, 66, 33, ['#7c3b28', '#994b32', '#b3603f', '#c67a55'], 2.2, 5, '#5a4a42', half=True, vary=.9, light=.25)

def strip_beam(w, h):
    X, Y = grid(w, h)
    g = fbm(w, h, 12, 14, 61, 3)
    img = ramp(g, ['#4b2f1a', '#684526', '#855a32', '#9d7041'])
    return shade(img, 1.12 - .5 * np.abs(Y - .42) ** 1.5 * 2)

def strip_trim(w, h):
    X, Y = grid(w, h)
    img = ramp(.35 + .5 * fbm(w, h, 40, 2, 71) + .25 * np.cos(X * 2 * np.pi * 48) * (np.abs(Y - .5) < .2), ['#7d5217', '#b9832a', '#e5b64b', '#ffe596'])
    return shade(img, 1.2 - 1.2 * np.abs(Y - .4))

STRIPS = [  # name, height px, metres per repeat, metres tall, team mask, painter
    ('stone', 96, 8.0, 1.5, 0, strip_stone),
    ('planks', 96, 8.0, 1.4, 0, strip_planks),
    ('thatch', 64, 7.0, 1.0, 0, strip_thatch),
    ('troof', 96, 6.4, 1.2, 255, lambda w, h: strip_tiles(w, h, ['#a9a5a2', '#c4c0bb', '#dad6cf', '#efebe2'], 51, '#4e4b50')),
    ('shingle', 80, 6.4, 1.2, 0, lambda w, h: strip_tiles(w, h, ['#5b4634', '#735a42', '#8b7052', '#a08863'], 52, '#2e231b')),
    ('plaster', 48, 8.0, 1.2, 0, strip_plaster),
    ('brick', 48, 6.0, .8, 0, strip_brick),
    ('beam', 32, 5.0, .3, 0, strip_beam),
    ('trim', 16, 3.0, .1, 0, strip_trim),
]

# ---------------------------------------------------------------- cells

N = CELL * K                                                     # 128 px while painting

def base(cols, seed, gx=3, gy=3, grad=.34, edge=.22, contrast=1.0, n=4):
    """The usual cell: mottled paint, lighter at the top, darker at the bottom and at the sides."""
    X, Y = grid(N, N)
    t = (fbm(N, N, gx, gy, seed, n) - .5) * contrast + .5
    return shade(ramp(t, cols), 1.0 + grad * (.45 - Y) - edge * (np.abs(X - .5) * 2) ** 4 * .5)

def pil(img): return Image.fromarray(np.clip(img, 0, 255).astype('uint8'))
def arr(im): return np.array(im.convert('RGB'), float)
def rgb(c, k=1.0): return tuple(int(min(255, v * k)) for v in hexc(c))

def cloth(cols, seed, hem=None):
    X, Y = grid(N, N)
    img = base(cols, seed, 3, 2, .3)
    folds = np.sin(X * 2 * np.pi * 4 + fbm(N, N, 2, 2, seed + 3) * 5) * np.clip(Y * 1.4, .1, 1)
    img = shade(img, 1 + .13 * folds)
    weave = np.indices((N, N)).sum(0) % 6 < 3
    img = shade(img, 1 + .025 * weave)
    return img

def with_hem(img, col, y0=.82, y1=.94):
    X, Y = grid(N, N)
    m = ((Y > y0) & (Y < y1))[..., None] * .95
    h = shade(ramp(fbm(N, N, 8, 4, 9), [hexc(col) * .75, hexc(col), np.minimum(255, hexc(col) * 1.2)]), 1.1 - .3 * (Y - y0) / (y1 - y0))
    return img * (1 - m) + h * m

def fur(cols, seed, count=900, ln=(9, 22), wide=(2, 5), slant=4):
    r = np.random.default_rng(seed)
    im = pil(base(cols, seed, 3, 3, .3)); d = ImageDraw.Draw(im)
    for i in range(count):
        x, y = r.uniform(-6, N + 6), -14 + (N + 14) * (i / count)
        t = np.clip(.75 - y / N * .45 + r.uniform(-.35, .35), 0, 1)
        c = tuple(int(v) for v in ramp(np.array([t]), cols)[0])
        d.line([x, y, x + r.uniform(-slant, slant), y + r.uniform(*ln)], fill=c, width=int(r.integers(*wide)))
    return arr(im)

def metal(cols, seed, rivets=False, brush=True):
    X, Y = grid(N, N)
    t = .5 + .34 * np.cos((X * 1.25 - .28 + Y * .25) * 2 * np.pi) * .9 - (Y - .4) * .45
    if brush: t = t + (fbm(N, N, 3, 28, seed, 2) - .5) * .16
    t = t + (fbm(N, N, 4, 4, seed + 4) - .5) * .28
    img = ramp(t, cols)
    b = np.minimum(np.minimum(X, 1 - X), np.minimum(Y, 1 - Y))
    img = shade(img, 1 + .28 * (np.abs(b - .055) < .02) - .30 * (b < .03))
    if rivets:
        im = pil(img); d = ImageDraw.Draw(im)
        for x in (.14, .5, .86):
            for y in (.14, .86):
                px, py = x * N, y * N
                d.ellipse([px - 5, py - 4, px + 5, py + 6], fill=rgb(cols[0], .7)); d.ellipse([px - 4, py - 5, px + 4, py + 3], fill=rgb(cols[-1]))
        img = arr(im)
    return img

def chain(seed):
    X, Y = grid(N, N)
    im = pil(base(['#3b3d44', '#4b4e57'], seed)); d = ImageDraw.Draw(im)
    for j in range(-1, 15):
        for i in range(-1, 12):
            x, y = i * 12 + (j % 2) * 6, j * 10
            d.arc([x, y, x + 13, y + 13], 10, 350, fill=(120, 124, 134), width=3)
            d.arc([x, y, x + 13, y + 13], 200, 300, fill=(196, 201, 208), width=3)
    return shade(arr(im), 1.12 - .35 * Y)

def leather(cols, seed, studs=False, stitch=True):
    X, Y = grid(N, N)
    img = base(cols, seed, 4, 4, .34)
    cr = np.abs(fbm(N, N, 5, 5, seed + 8, 3) - .5)
    img = shade(img, 1 - .22 * np.clip(1 - cr / .03, 0, 1))
    im = pil(img); d = ImageDraw.Draw(im)
    if stitch:
        for x in range(6, N, 14):
            d.line([x, 9, x + 7, 9], fill=rgb(cols[-1], 1.25), width=2); d.line([x, N - 9, x + 7, N - 9], fill=rgb(cols[-1], 1.1), width=2)
    if studs:
        for j in range(4):
            for i in range(4):
                x, y = 18 + i * 30 + (j % 2) * 8, 26 + j * 26
                d.ellipse([x - 6, y - 4, x + 6, y + 8], fill=rgb(cols[0], .6)); d.ellipse([x - 5, y - 6, x + 5, y + 4], fill=(196, 176, 132)); d.ellipse([x - 3, y - 5, x + 1, y - 1], fill=(246, 234, 196))
    return arr(im)

def skin(cols, seed): return base(cols, seed, 2, 2, .22, .16, .7, 3)

def face(cols, seed, brow, eye='#2a1c16', mood=0, white='#f4efe2', lip='#8f4a3a', paint=None, glow=None, bags=False):
    """Painted face for the front of a head. The sides fade into the plain skin tile, so there is no visible join."""
    X, Y = grid(N, N)
    img = skin(cols, seed)
    def spot(x, y, sx, sy, c, a):
        nonlocal img
        m = (a * np.exp(-(((X - x) / sx) ** 2 + ((Y - y) / sy) ** 2)))[..., None]
        img = img * (1 - m) + hexc(c) * m
    dark = hexc(cols[0]) * .62
    for s in (-1, 1):
        spot(.5 + s * .19, .44, .13, .10, dark, .62)              # eye sockets
        spot(.5 + s * .27, .66, .11, .09, '#c8583f', .22 if not glow else 0)   # cheeks
        spot(.5 + s * .24, .60, .08, .04, cols[-1], .35)
    spot(.5, .56, .05, .13, cols[-1], .5); spot(.5, .675, .09, .035, dark, .5)
    spot(.5, .90, .22, .06, dark, .35)
    if paint:
        for s in (-1, 1): spot(.5 + s * .25, .62, .05, .16, paint, .85)
    im = pil(img); d = ImageDraw.Draw(im)
    for s in (-1, 1):
        cx, cy = (.5 + s * .19) * N, .455 * N
        if glow:
            for rr, k in ((11, .55), (8, .85), (5, 1.0)): d.ellipse([cx - rr, cy - rr * .6, cx + rr, cy + rr * .6], fill=rgb(glow, k) if rr > 5 else (255, 255, 240))
        else:
            d.ellipse([cx - 10, cy - 7, cx + 10, cy + 8], fill=rgb(white)); d.ellipse([cx - 5 - s, cy - 6, cx + 5 - s, cy + 7], fill=rgb(eye))
            d.ellipse([cx - 1 - s, cy - 5, cx + 3 - s, cy - 1], fill=(255, 255, 255)); d.line([cx - 11, cy - 6, cx + 11, cy - 6], fill=rgb(cols[0], .45), width=4)
        i, o = cx - s * 12, cx + s * 15
        d.line([i, cy - 12 + mood * 3, o, cy - 15 - mood * 3], fill=rgb(brow), width=8)
        if bags: d.arc([cx - 10, cy - 2, cx + 10, cy + 13], 20, 160, fill=rgb(cols[0], .8), width=3)
    d.line([.41 * N, .79 * N + mood * 1.5, .5 * N, .775 * N, .59 * N, .79 * N + mood * 1.5], fill=rgb(lip), width=5)
    return arr(im.filter(ImageFilter.GaussianBlur(.7)))

def dirt():
    """Trodden earth: soft patches, a few pebbles and straws. Joins itself when mirrored."""
    im = pil(ramp((fbm(N, N, 3, 3, 251) - .5) * .8 + .52, ['#5d4128', '#7a5836', '#916c45', '#a98457'])); d = ImageDraw.Draw(im); r = np.random.default_rng(9)
    for _ in range(26):
        x, y = r.integers(4, N - 4, 2); s = int(r.integers(2, 5)); c = [(150, 132, 108), (176, 158, 130), (112, 92, 70)][r.integers(3)]; d.ellipse([x - s, y - s * .7 + 1.5, x + s, y + s * .7 + 1.5], fill=(70, 48, 30)); d.ellipse([x - s, y - s * .7, x + s, y + s * .7], fill=c)
    for _ in range(12): x, y = r.integers(6, N - 6, 2); a = r.uniform(0, 3.1); d.line([x, y, x + math.cos(a) * 8, y + math.sin(a) * 8], fill=(196, 164, 92), width=1)
    return arr(im.filter(ImageFilter.GaussianBlur(.5)))

def concrete():
    X, Y = grid(N, N); img = base(['#7f7d79', '#9d9b95', '#b5b2aa', '#cbc8bf'], 253, 3, 3, .22, .12, .7); j = np.minimum(np.abs(X - .5), np.minimum(X, 1 - X)); img = shade(img, 1 - .30 * (j < .012) + .10 * ((j > .012) & (j < .03)))
    r = fbm(N, N, 9, 2, 254); return shade(img, 1 - .16 * np.clip((r - .56) * 6, 0, 1) * (1 - Y))
def solar():
    """Dark blue glass cells with bright wires and a slanting shine."""
    X, Y = grid(N, N); img = ramp(.35 + .3 * (1 - Y) + .35 * np.clip(1 - np.abs((X + Y * .7) % 1 - .45) * 7, 0, 1), ['#0b1a3f', '#173a7c', '#2f6cc0', '#9fd2ff']); g = np.minimum(np.minimum((X * 3) % 1, 1 - (X * 3) % 1), np.minimum((Y * 4) % 1, 1 - (Y * 4) % 1) * .8); return np.where((g < .055)[..., None], hexc('#d5dce4'), img)
def hazard():
    X, Y = grid(N, N); t = ((X * 2 + Y * 1) % 1) < .5; img = np.where(t[..., None], hexc('#f2b91f'), hexc('#26232a')); return shade(img, .9 + .25 * fbm(N, N, 4, 4, 255) - .12 * Y)
def cobble():
    """Rounded cobbles, fitted together."""
    r = np.random.default_rng(77); n = 5; pts = np.array([((i + .5 + (j % 2) * .5 + r.uniform(-.16, .16)) / n, (j + .5 + r.uniform(-.16, .16)) / n, r.uniform(.82, 1.12)) for i in range(-1, n + 1) for j in range(-1, n + 1)]); X, Y = grid(N, N)
    D = np.stack([np.hypot(X - a, Y - b) for a, b, _ in pts]); o = np.sort(D, 0); e = np.clip((o[1] - o[0]) * n * 1.7, 0, 1); k = pts[np.argmin(D, 0), 2]; c = pts[np.argmin(D, 0), 1]
    return shade(ramp(np.clip(e, 0, 1) * .8 + .2 * fbm(N, N, 6, 6, 256), ['#3c352f', '#77706a', '#a39b90', '#c4bcae']), k * (1 + .9 * (c - Y)))

def paving():
    """Pale flagstones with worn edges and dark joints."""
    im = Image.new('RGB', (N, N), (84, 80, 76)); d = ImageDraw.Draw(im); r = np.random.default_rng(31); q = N / 4
    for x, y, w, h in ((0, 0, 2, 1), (2, 0, 1, 2), (3, 0, 1, 1), (0, 1, 1, 2), (1, 1, 1, 1), (3, 1, 1, 2), (1, 2, 2, 1), (0, 3, 2, 1), (2, 3, 1, 1), (3, 3, 1, 1)):
        k = r.uniform(.90, 1.07); a, b, c, e = x * q + 2, y * q + 2, (x + w) * q - 2, (y + h) * q - 2; d.rounded_rectangle([a, b, c, e], 4, fill=tuple(int(min(255, v * k * 1.09)) for v in (196, 190, 178))); d.rounded_rectangle([a + 2, b + 2.5, c, e], 4, fill=tuple(int(v * k * .86) for v in (190, 184, 172))); d.rounded_rectangle([a + 2, b + 2.5, c - 2, e - 2.5], 3, fill=tuple(int(v * k) for v in (190, 184, 172)))
    return arr(im) * (.90 + .20 * fbm(N, N, 5, 5, 252))[..., None]

def skullface():
    X, Y = grid(N, N); im = pil(base(['#a08c66', '#c9b88d', '#e6d9b3', '#f8f1d6'], 195, 3, 3, .2)); d = ImageDraw.Draw(im)
    for s in (-1, 1): cx = (.5 + s * .19) * N; d.ellipse([cx - 15, .33 * N, cx + 15, .58 * N], fill=(34, 22, 26)); d.ellipse([cx - 5, .43 * N, cx + 5, .51 * N], fill=(255, 96, 40)); d.ellipse([cx - 2, .45 * N, cx + 2, .49 * N], fill=(255, 226, 150))
    d.polygon([(.5 * N, .56 * N), (.44 * N, .68 * N), (.56 * N, .68 * N)], fill=(44, 30, 30)); d.rectangle([.28 * N, .76 * N, .72 * N, .90 * N], fill=(52, 38, 34))
    for i in range(6): x = (.30 + i * .07) * N; d.rectangle([x, .765 * N, x + 6, .82 * N], fill=(246, 238, 208)); d.rectangle([x, .84 * N, x + 6, .895 * N], fill=(226, 214, 178))
    return arr(im.filter(ImageFilter.GaussianBlur(.7)))

def rune():
    """Dark carved stone with glowing signs in it."""
    img = base(['#23202c', '#37334a', '#4d4866', '#6d678a'], 196, 4, 4, .35); glowm = Image.new('L', (N, N), 0); d = ImageDraw.Draw(glowm); r = np.random.default_rng(12)
    for j in range(3):
        for i in range(2):
            cx, cy = (.27 + .46 * i) * N, (.19 + .31 * j) * N; p = [(cx + r.integers(-1, 2) * 9, cy + q * 13) for q in (-1, 0, 1)]; d.line(p, fill=255, width=6); d.line([(cx - 11, cy + r.integers(-1, 2) * 9), (cx + 11, cy + r.integers(-1, 2) * 9)], fill=255, width=5)
    a = np.asarray(glowm.filter(ImageFilter.GaussianBlur(1))).astype(float)[..., None] / 255; b = np.asarray(glowm.filter(ImageFilter.GaussianBlur(7))).astype(float)[..., None] / 255
    img = img * (1 - np.clip(b * 1.1, 0, .75)) + hexc('#8a3dff') * np.clip(b * 1.1, 0, .75); return img * (1 - a) + hexc('#f0d8ff') * a

def leaves(cols, seed, count=330, size=(9, 17)):
    r = np.random.default_rng(seed)
    im = pil(ramp(fbm(N, N, 3, 3, seed) * .35, cols)); d = ImageDraw.Draw(im)
    for i in range(count):
        q = i / count
        x, y, a, s = r.uniform(0, N), r.uniform(0, N), r.uniform(0, 6.3), r.uniform(*size)
        c = ramp(np.array([np.clip(q * .72 + r.uniform(-.06, .24) + (.5 - y / N) * .25, 0, 1)]), cols)[0]
        ca, sa = math.cos(a), math.sin(a)
        for ox in (-N, 0, N):
            for oy in (-N, 0, N):
                if not (-20 < x + ox < N + 20 and -20 < y + oy < N + 20): continue
                pts = [(x + ox + ca * u * s - sa * v * s, y + oy + sa * u * s + ca * v * s) for u, v in ((-1, 0), (-.3, -.48), (.4, -.38), (1, 0), (.4, .38), (-.3, .48))]
                d.polygon(pts, fill=tuple(int(v) for v in c))
                d.line([pts[0], pts[3]], fill=tuple(int(v * .82) for v in c), width=1)
    return arr(im.filter(ImageFilter.GaussianBlur(.6)))

def needles(cols, seed):
    r = np.random.default_rng(seed)
    X, Y = grid(N, N)
    im = pil(ramp(.25 + .2 * fbm(N, N, 4, 3, seed), cols)); d = ImageDraw.Draw(im)
    for i in range(700):
        q = i / 700; x, y = r.uniform(-5, N + 5), -10 + r.uniform(0, N + 5)
        c = ramp(np.array([np.clip(q * .5 + y / N * .35 + r.uniform(-.1, .2), 0, 1)]), cols)[0]
        s = r.choice([-1, 1])
        d.line([x, y, x + s * r.uniform(3, 8), y + r.uniform(10, 20)], fill=tuple(int(v) for v in c), width=3)
    return arr(im)

def bark(cols, seed, bands=False):
    X, Y = grid(N, N)
    g = fbm(N, N, 9, 2, seed, 3)
    img = ramp(g, cols)
    img = shade(img, 1.12 - .5 * np.clip(1 - np.abs(g - .42) / .05, 0, 1) - .28 * Y)
    if bands:
        im = pil(img); d = ImageDraw.Draw(im); r = np.random.default_rng(seed)
        for i in range(22):
            x, y, l = r.uniform(0, N), r.uniform(0, N), r.uniform(8, 30); d.line([x, y, x + l, y + r.uniform(-2, 2)], fill=(58, 52, 50), width=int(r.integers(2, 6)))
        img = arr(im)
    return img

def rock(cols, seed, moss=None):
    X, Y = grid(N, N)
    a = fbm(N, N, 3, 3, seed, 4)
    img = shade(ramp(a, cols), 1.1 - .3 * Y)
    cr = np.abs(fbm(N, N, 3, 3, seed + 6, 3) - .5)
    img = shade(img, 1 - .35 * np.clip(1 - cr / .018, 0, 1))
    if moss:
        m = np.clip((fbm(N, N, 4, 4, seed + 3) + (.5 - Y) * .7 - .5) * 5, 0, .9)[..., None]
        img = img * (1 - m) + ramp(fbm(N, N, 9, 9, seed + 1), moss) * m
    return img

def glow(cols, seed, up=True):
    X, Y = grid(N, N)
    t = (Y if up else 1 - Y) * .85 + (fbm(N, N, 4, 3, seed) - .5) * .5 + .1 - (np.abs(X - .5) * 2) ** 2 * .18
    return ramp(t, cols)

def spots(img, col, seed, n=9, r0=(5, 12)):
    im = pil(img); d = ImageDraw.Draw(im); r = np.random.default_rng(seed)
    for i in range(n):
        x, y, s = r.uniform(8, N - 8), r.uniform(8, N - 8), r.uniform(*r0)
        d.ellipse([x - s, y - s * .8, x + s, y + s * .8], fill=rgb(col, .8)); d.ellipse([x - s, y - s * .9, x + s * .8, y + s * .5], fill=rgb(col))
    return arr(im.filter(ImageFilter.GaussianBlur(.8)))

def scales(cols, seed):
    im = pil(base(cols[:2], seed)); d = ImageDraw.Draw(im); r = np.random.default_rng(seed)
    for j in range(-1, 9):
        for i in range(-1, 9):
            x, y = i * 18 + (j % 2) * 9, j * 16
            c = ramp(np.array([np.clip(.55 - j * .03 + r.uniform(-.2, .25), 0, 1)]), cols)[0]
            d.ellipse([x, y - 8, x + 19, y + 20], fill=tuple(int(v * .5) for v in c)); d.ellipse([x + 1, y - 9, x + 18, y + 17], fill=tuple(int(v) for v in c))
            d.arc([x + 3, y - 6, x + 16, y + 14], 30, 150, fill=tuple(int(min(255, v * 1.3)) for v in c), width=2)
    return arr(im)

def draw(bg, fn, blur=.6):
    im = pil(bg); fn(ImageDraw.Draw(im)); return arr(im.filter(ImageFilter.GaussianBlur(blur)))

def star(d, cx, cy, r, col, points=8, inner=.45, rot=-math.pi / 2):
    d.polygon([(cx + math.cos(rot + i * math.pi / points) * (r if i % 2 == 0 else r * inner), cy + math.sin(rot + i * math.pi / points) * (r if i % 2 == 0 else r * inner)) for i in range(points * 2)], fill=col)

def crest(d, cx, cy, r):
    """The game's own badge: a sun above two crossing hills (a new age dawning)."""
    star(d, cx, cy, r, (250, 226, 150), 8, .62); d.ellipse([cx - r * .5, cy - r * .5, cx + r * .5, cy + r * .5], fill=(255, 244, 205))
    d.polygon([(cx - r, cy + r * .95), (cx - r * .25, cy + r * .1), (cx + r * .5, cy + r * .95)], fill=(236, 205, 120))
    d.polygon([(cx - r * .3, cy + r * .95), (cx + r * .45, cy + r * .3), (cx + r, cy + r * .95)], fill=(205, 165, 84))

CREST = {}                                                        # cells whose badge is not team coloured
def team(fn_img, badge=None, trim=None, stars=False):
    """A light grey cell with the team mask on; badge/trim are painted with the mask off."""
    a = np.full((N, N), 255.0)
    img = fn_img
    if trim:
        y0, y1 = trim; X, Y = grid(N, N); m = (Y > y0) & (Y < y1); img = with_hem(img, '#d9a63c', y0, y1); a[m] = 0
    if stars:
        im = pil(img); d = ImageDraw.Draw(im); mk = Image.new('L', (N, N), 0); dm = ImageDraw.Draw(mk)
        for x, y, r in ((.16, .18, .085), (.55, .10, .05), (.84, .27, .09), (.40, .42, .10), (.10, .62, .055), (.72, .60, .055), (.34, .82, .08), (.88, .86, .06)):
            star(d, x * N, y * N, r * N, (246, 206, 92), 5, .42); star(dm, x * N, y * N, r * N, 255, 5, .42)
        img = arr(im); a = a * (1 - np.array(mk, float) / 255)
    if badge:
        cx, cy, r = badge
        im = pil(img); crest(ImageDraw.Draw(im), cx * N, cy * N, r * N); img = arr(im)
        mk = Image.new('L', (N, N), 0); dm = ImageDraw.Draw(mk)
        star(dm, cx * N, cy * N, r * N, 255, 8, .62); dm.polygon([(cx * N - r * N, cy * N + r * N * .95), (cx * N - r * N * .25, cy * N), (cx * N + r * N * .45, cy * N), (cx * N + r * N, cy * N + r * N * .95)], fill=255)
        a = a * (1 - np.array(mk, float) / 255)
    return img, a

TW = ['#9c9a9b', '#bcbab8', '#d6d3cf', '#edeae4']                 # light greys that take the team colour
SK = {'l': ['#b9764f', '#d79a6c', '#e9b88a', '#f6d2a8'], 't': ['#8f5a38', '#ae7449', '#c78d5e', '#dba878'], 'd': ['#4c2d1f', '#68402b', '#83563a', '#9d6d4c'],
      'troll': ['#38505c', '#50707f', '#6b91a0', '#95b8c0'], 'dead': ['#6f7486', '#8d93a3', '#aab0ba', '#c9cdd0']}

def window(lit):
    X, Y = grid(N, N)
    bg = ramp(1 - Y * .8 + (fbm(N, N, 3, 3, 4) - .5) * .3, ['#c9702a', '#f0a63c', '#ffd973', '#fff3bd'] if lit else ['#27384a', '#3d5a70', '#6c93a5', '#a9cdd3'])
    def f(d):
        c = rgb('#4a3019'); hi = rgb('#7a5430')
        for v in (.5,): d.rectangle([v * N - 5, 0, v * N + 5, N], fill=c); d.rectangle([0, v * N - 5, N, v * N + 5], fill=c)
        d.rectangle([0, 0, N, 11], fill=hi); d.rectangle([0, N - 11, N, N], fill=c); d.rectangle([0, 0, 11, N], fill=hi); d.rectangle([N - 11, 0, N, N], fill=c)
    return draw(bg, f)

def door(cols, band):
    X, Y = grid(N, N)
    g = fbm(N, N, 24, 3, 5, 3)
    img = shade(ramp(g, cols), 1.15 - .35 * Y)
    img = shade(img, 1 - .6 * (np.abs((X * 5) % 1 - .5) > .455))
    def f(d):
        for y in (.18, .74):
            d.rectangle([0, y * N, N, y * N + 13], fill=rgb(band, .55)); d.rectangle([0, y * N, N, y * N + 9], fill=rgb(band))
            for x in (.1, .3, .5, .7, .9): d.ellipse([x * N - 3, y * N + 2, x * N + 3, y * N + 8], fill=rgb(band, 1.6))
        d.ellipse([.80 * N - 7, .5 * N - 7, .80 * N + 7, .5 * N + 7], outline=rgb('#d2a24a'), width=4)
    return draw(img, f, .5)

def target():
    def f(d):
        for r, c in ((.49, '#cdb586'), (.40, '#f3ead0'), (.31, '#c5402f'), (.21, '#f3ead0'), (.11, '#c5402f')):
            d.ellipse([(.5 - r) * N, (.5 - r) * N, (.5 + r) * N, (.5 + r) * N], fill=rgb(c))
    return shade(draw(base(['#a98b56', '#cdb07a'], 3), f, 1), .92 + .2 * fbm(N, N, 8, 8, 2))

def rings():
    X, Y = grid(N, N); r = np.hypot(X - .5, Y - .5) + (fbm(N, N, 4, 4, 6) - .5) * .04
    img = ramp(.55 + .28 * np.sin(r * 70) + (fbm(N, N, 6, 6, 8) - .5) * .3, ['#8c5f35', '#b98850', '#dcb377', '#efd09a'])
    return shade(img, np.where(r > .43, .55, 1.05))

def crop(seed):
    r = np.random.default_rng(seed)
    im = pil(ramp(fbm(N, N, 6, 2, seed) * .3, ['#6d5420', '#a98430', '#d9b44a', '#f4dc83'])); d = ImageDraw.Draw(im)
    for i in range(260):
        x, y = r.uniform(0, N), r.uniform(-10, N); c = ramp(np.array([np.clip(.9 - y / N * .6 + r.uniform(-.3, .2), 0, 1)]), ['#6d5420', '#a98430', '#d9b44a', '#f6e191'])[0]
        d.line([x, y, x + r.uniform(-4, 4), y + 34], fill=tuple(int(v) for v in c), width=3)
        for k in range(4): d.ellipse([x - 4, y + k * 5 - 2, x + 4, y + k * 5 + 4], fill=tuple(int(min(255, v * (1.1 - .08 * (k % 2)))) for v in c))
    return arr(im)

def soil():
    X, Y = grid(N, N)
    img = ramp(fbm(N, N, 8, 8, 14) * .6 + .4 * (.5 + .5 * np.sin(Y * 2 * np.pi * 4)), ['#3d2718', '#573821', '#75502f', '#8d6640'])
    return img

def book():
    img = base(['#3a2a1e', '#4e3826'], 2)
    def f(d):
        cs = ['#8f3a2e', '#3f6a83', '#5d7b3c', '#a9803a', '#6b4b80', '#b4a07a']
        r = np.random.default_rng(3)
        for row in range(3):
            x = 4; y1 = (row + 1) * N / 3 - 7
            while x < N - 8:
                w, h = r.integers(8, 15), r.integers(22, 33); c = cs[r.integers(0, 6)]
                d.rectangle([x, y1 - h, x + w, y1], fill=rgb(c)); d.rectangle([x, y1 - h, x + 3, y1], fill=rgb(c, 1.35)); d.line([x, y1 - h + 7, x + w, y1 - h + 7], fill=rgb('#e2c46e'), width=2)
                x += w + 1
            d.rectangle([0, y1, N, y1 + 6], fill=rgb('#7a5430'))
    return draw(img, f, .4)

def chart():
    def f(d):
        c = rgb('#7a4f2b')
        for r in (.12, .24, .36): d.ellipse([(.5 - r) * N, (.5 - r) * N, (.5 + r) * N, (.5 + r) * N], outline=c, width=2)
        for a in range(6):
            x, y = .5 + .36 * math.cos(a * 1.1), .5 + .36 * math.sin(a * 1.1); d.line([.5 * N, .5 * N, x * N, y * N], fill=c, width=1); d.ellipse([x * N - 4, y * N - 4, x * N + 4, y * N + 4], fill=rgb('#b4402f'))
        star(d, .5 * N, .5 * N, 9, rgb('#d99a2f'))
    return draw(base(['#cbb27e', '#e4d1a2', '#f2e6c3'], 6, 3, 3, .2), f, .5)

def staves():
    X, Y = grid(N, N)
    img = shade(ramp(fbm(N, N, 20, 3, 15), ['#6b4425', '#8f6035', '#b07c48']), 1.12 - .3 * Y - .55 * (np.abs((X * 6) % 1 - .5) > .45))
    def f(d):
        for y in (.12, .46, .80): d.rectangle([0, y * N, N, y * N + 12], fill=rgb('#4a4c54')); d.rectangle([0, y * N, N, y * N + 4], fill=rgb('#9a9da6'))
    return draw(img, f, .4)

def wheel():
    X, Y = grid(N, N); x, y = X - .5, Y - .5; r = np.hypot(x, y); a = np.arctan2(y, x)
    w = shade(ramp(fbm(N, N, 6, 6, 18, 3), ['#6b4425', '#93643a', '#b9854f']), 1.1 - .3 * Y)
    spoke = np.abs(((a / (2 * np.pi) * 8) % 1) - .5) * 2 * np.pi / 8 * r > (np.pi / 8 * r - .034)
    on = (r > .36) | (r < .13) | spoke
    img = np.where(on[..., None], w, hexc('#1d1510'))
    img = np.where((r > .445)[..., None], metal(['#3f434c', '#6b707b', '#a2a8b1'], 7), img); img = np.where((r < .07)[..., None], hexc('#8b8f98'), img)
    return shade(img, 1 - .35 * (np.abs(r - .365) < .012) - .35 * (np.abs(r - .13) < .012) - .4 * (np.abs(r - .44) < .01))

def crate():
    X, Y = grid(N, N)
    img = shade(ramp(fbm(N, N, 3, 20, 16), ['#80552e', '#a87641', '#c99656']), 1.05 - .55 * (np.abs((Y * 4) % 1 - .5) > .46))
    def f(d):
        c, h = rgb('#6d4524'), rgb('#94643a')
        d.line([12, N - 12, N - 12, 12], fill=c, width=18); d.line([12, N - 14, N - 14, 12], fill=h, width=11)
        for b in ([0, 0, N, 15], [0, N - 15, N, N], [0, 0, 15, N], [N - 15, 0, N, N]): d.rectangle(b, fill=c); d.rectangle([b[0] + 2, b[1] + 2, b[2] - 4, b[3] - 4], fill=h)
        for x in (8, N - 9):
            for y in (8, N - 9): d.ellipse([x - 4, y - 4, x + 4, y + 4], fill=(60, 58, 62))
    return draw(img, f, .4)

def eyecell():
    X, Y = grid(N, N); r = np.hypot(X - .5, Y - .5)
    img = ramp(1 - r * 1.9, ['#4a0a12', '#a5161c', '#ff5a2e', '#ffd36b']); return shade(img, 1 + .8 * (np.hypot(X - .36, Y - .32) < .1))

def rope():
    X, Y = grid(N, N)
    return shade(ramp(.5 + .4 * np.sin((X * 3 + Y * 8) * 2 * np.pi) + (fbm(N, N, 9, 9, 3) - .5) * .4, ['#6f5531', '#a58450', '#d3b57c']), 1.0)

def cabbage():
    return spots(leaves(['#2f5b27', '#4f8637', '#7fb04c', '#b9d777'], 91, 90, (18, 30)), '#d9ecaa', 5, 3, (6, 10))

def scales():
    im = pil(base(['#6f6f74', '#98989c', '#c4c4c6', '#f0f0f0'], 261, 3, 3, .45)); d = ImageDraw.Draw(im); n = 7; w = N / n
    for r in range(n * 2, -2, -1):                                # rows of rounded scales, each lit along its lower edge
        for q in range(-1, n + 1):
            x, y = (q + (r % 2) * .5) * w, r * w * .62; t = 1 - .30 * y / N; g = int(178 * t + 26 * math.sin(q * 2.3 + r * 1.7)); d.ellipse([x, y - w * .35, x + w, y + w * .78], fill=(g, g, g), outline=(int(g * .50),) * 3, width=2); d.arc([x + 3, y - w * .30, x + w - 3, y + w * .68], 30, 150, fill=(min(255, int(g * 1.34)),) * 3, width=3)
    return arr(im)

def wing():
    X, Y = grid(N, N); img = base(['#85858a', '#b0b0b4', '#d8d8da', '#ffffff'], 263, 4, 2, .30, .1); ray = np.abs(((X - .5) / np.maximum(1.05 - Y * -.0 - (1 - Y) * .0, .1) * 5) % 1 - .5)
    return shade(img, 1 - .28 * np.exp(-(ray / .07) ** 2) - .12 * (Y > .9))

def panel():
    """Painted armour plate: welded seams, bolts, worn edges. Grey, so a model can colour it."""
    X, Y = grid(N, N); img = base(['#9a9a9e', '#bcbcc0', '#dadadc', '#ffffff'], 264, 3, 3, .30, .25); im = pil(shade(img, 1.04 - .22 * Y)); d = ImageDraw.Draw(im); u = N / 64
    for a in ([0, 22, 64, 22], [26, 22, 26, 64], [44, 0, 44, 22]): d.line([q * u for q in a], fill=(104, 104, 110), width=int(1.6 * u)); d.line([a[0] * u + u * 1.4, a[1] * u + u * 1.4, a[2] * u + u * 1.4, a[3] * u + u * 1.4], fill=(248, 248, 250), width=int(.9 * u))
    for x, y in ((5, 5), (38, 5), (50, 5), (59, 5), (5, 17), (38, 17), (50, 17), (59, 17), (5, 28), (20, 28), (5, 58), (20, 58), (32, 28), (58, 28), (32, 58), (58, 58)): d.ellipse([(x - 1.3) * u, (y - 1.3) * u, (x + 1.3) * u, (y + 1.3) * u], fill=(120, 120, 126)); d.ellipse([(x - 1.2) * u, (y - 1.4) * u, (x + .6) * u, (y + .3) * u], fill=(250, 250, 250))
    for k in range(4): d.rectangle([(36 + k * 5) * u, 36 * u, (38 + k * 5) * u, 48 * u], fill=(96, 96, 102))
    return arr(im)

def camo():
    a, b = fbm(N, N, 4, 4, 265, 3), fbm(N, N, 5, 5, 266, 3); img = np.where((a > .55)[..., None], hexc('#7d7d80'), np.where((b > .56)[..., None], hexc('#b2b2b4'), hexc('#dededf'))); X, Y = grid(N, N); return shade(img, 1.05 - .22 * Y + .12 * (fbm(N, N, 14, 14, 267) - .5))

def track():
    X, Y = grid(N, N); q = (X * 4) % 1; t = np.where(q < .62, 1.0 - .5 * np.abs(q - .30), .32); return shade(ramp(.5 + .3 * fbm(N, N, 6, 6, 268), ['#2c2b30', '#4a4950', '#6d6b72']), t * (1.0 + .25 * (np.abs(Y - .5) < .14)))

def snowcell():
    X, Y = grid(N, N); return shade(ramp(.25 + .6 * fbm(N, N, 3, 3, 271, 3) + .3 * (.5 - Y), ['#a9bfda', '#cfdeed', '#eaf2f8', '#ffffff']), 1.0)
def strata():
    """Layered stone in greys: uneven level bands, each with a lit top edge and a dark joint. A model gives it its colour."""
    X, Y = grid(N, N); r = np.random.default_rng(272); y = Y + (fbm(N, N, 3, 2, 273) - .5) * .10; cuts = np.array([0, .13, .30, .41, .60, .74, .88, 1.01]); i = np.clip(np.searchsorted(cuts, y) - 1, 0, 6); f = (y - cuts[i]) / (cuts[i + 1] - cuts[i]); tone = np.array([.62, .30, .80, .45, .70, .25, .55])[i]
    img = ramp(tone * .6 + .4 * fbm(N, N, 5, 12, 274), ['#77777a', '#a0a0a2', '#cacaca', '#f4f4f4']); cr = np.abs((X * 3 + tone * 5.3) % 1 - .5) > .475
    return shade(img, 1.10 + .22 * (f < .22) - .42 * (f > .84) - .13 * cr - .14 * Y)
def frond():
    """One broad leaf: pale middle rib, slanting side ribs, darker rim. Foot at the bottom, tip at the top. Grey, coloured by the model."""
    X, Y = grid(N, N); d = np.abs(X - .5) * 2; q = (Y * 6 + d * 1.5) % 1; img = ramp(.35 + .45 * (1 - Y) + .35 * (fbm(N, N, 4, 4, 275) - .5), ['#6f6f6f', '#a2a2a2', '#cfcfcf', '#f4f4f4'])
    img = shade(img, 1.08 - .42 * np.clip(1 - q / .28, 0, 1) * (d > .12) - .22 * d ** 3); return np.where((d < .11)[..., None], hexc('#f6f6ee'), img)
def cactus():
    """Four ribs with pale spines on their crests."""
    X, Y = grid(N, N); q = (X * 4) % 1; img = shade(ramp(.5 + .5 * np.cos((q - .5) * 2 * np.pi) * .8 + .3 * (fbm(N, N, 4, 4, 276) - .5), ['#1f4a2c', '#357040', '#5b9a50', '#9cc873']), 1.08 - .16 * Y)
    def f(d):
        for i in range(4):
            for j in range(4): x, y = (i + .5) * N / 4, (j + .5 + .25 * (i % 2)) * N / 4; d.line([x - 7, y - 5, x + 7, y + 5], fill=(240, 232, 190), width=3); d.line([x - 7, y + 5, x + 7, y - 5], fill=(240, 232, 190), width=3)
    return draw(img, f, .6)
def charbark():
    """Burnt bark, split by glowing cracks."""
    X, Y = grid(N, N); img = bark(['#1c181b', '#2f292d', '#463e42', '#655b5d'], 277); k = np.abs(fbm(N, N, 4, 2, 278, 2) - .5); m = np.clip(1 - k / .030, 0, 1)[..., None]; h = np.clip(1 - k / .10, 0, 1)[..., None] * .55
    img = img * (1 - h) + hexc('#c8340c') * h; return img * (1 - m) + hexc('#ffc04a') * m
def strands():
    """Long hanging leaves in greys, lit at the top."""
    r = np.random.default_rng(279); cols = ['#4e4e4e', '#868686', '#bababa', '#f2f2f2']; im = pil(ramp(np.full((N, N), .12), cols)); d = ImageDraw.Draw(im)
    for i in range(300):
        q = i / 300; x, y = r.uniform(-4, N + 4), r.uniform(-20, N); c = ramp(np.array([np.clip(q * .6 + .30 - y / N * .25 + r.uniform(-.12, .2), 0, 1)]), cols)[0]; l = r.uniform(18, 34); w = r.uniform(3, 5.5); s = r.uniform(-5, 5)
        d.polygon([(x, y), (x + w + s * .5, y + l * .45), (x + s, y + l), (x - w + s * .5, y + l * .45)], fill=tuple(int(v) for v in c))
    return arr(im)
def palmbark():
    X, Y = grid(N, N); y = Y + .05 * np.cos(X * 2 * np.pi * 2); f = (y * 5) % 1; return shade(ramp(.75 - .5 * f + .35 * (fbm(N, N, 8, 5, 280) - .5), ['#5f4a34', '#8a6e4d', '#b3946a', '#d9bd90']), 1.06 - .45 * (f > .84) + .12 * (f < .18))
def kbanner():
    """The Emperor's banner: dark red, black rim, a spiked iron-gold crown over a burning eye (painted flat, because banners are twice as tall as wide)."""
    X, Y = grid(N, N); img = cloth(['#3d0c10', '#5f1417', '#84201f', '#a5322b'], 281); rim = (np.minimum(X, 1 - X) < .075) | (Y > .93); img = np.where(rim[..., None], shade(cloth(['#151218', '#26212b', '#3a3340'], 282), 1.0), img)
    def f(d):
        g = (196, 138, 58); k = (34, 10, 14); P = lambda *q: [(.5 * N + (a - .5) * .80 * N, .47 * N + (b - .5) * .80 * N) for a, b in q]
        for o, c in ((.03, k), (0, g)): d.polygon(P((.20 - o, .56 + o * .7), (.16 - o, .26 - o), (.33, .40 - o), (.40, .20 - o), (.50, .36 - o), (.60, .20 - o), (.67, .40 - o), (.84 + o, .26 - o), (.80 + o, .56 + o * .7)), fill=c)
        d.polygon(P((.24, .71), (.50, .615), (.76, .71), (.50, .805)), fill=k); d.polygon(P((.29, .71), (.50, .635), (.71, .71), (.50, .785)), fill=(255, 150, 46)); d.polygon(P((.46, .71), (.50, .64), (.54, .71), (.50, .78)), fill=k)
    return draw(img, f, .7)

def cells():
    c = {}
    T = lambda name, *a, **k: c.__setitem__(name, team(*a, **k))
    P = lambda name, img: c.__setitem__(name, (img, np.zeros((N, N))))
    # team coloured cells sit together, so the mask never leaks into a neighbour when the texture is shrunk
    T('t_cloth', cloth(TW, 101)); T('t_hem', cloth(TW, 102), trim=(.80, .93)); T('t_plain', base(TW, 103, 2, 2, .25, .15, .6))
    T('t_tabard', cloth(TW, 104), badge=(.5, .40, .30), trim=(.86, .95)); T('t_shield', base(TW, 105, 3, 3, .3, .3, .6), badge=(.5, .46, .33))
    T('t_banner', cloth(TW, 106), badge=(.5, .42, .34), trim=(.90, .97)); T('t_plume', fur(TW, 107)); T('t_canvas', cloth(['#b0aca8', '#cbc8c2', '#e6e2da'], 108))
    st = cloth(TW, 109); X, Y = grid(N, N); m = ((X * 4) % 1 < .5)
    img = np.where(m[..., None], st, cloth(['#d9caa4', '#e8dbb9', '#f5ecd2'], 110)); c['t_stripe'] = (img, m * 255.0)
    im = metal(['#6f7177', '#a9abb0', '#d5d7d9', '#fbfbf8'], 111); c['t_plate'] = (im, np.full((N, N), 255.0))
    for k in 'ltd': P('skin_' + k, skin(SK[k], 120 + ord(k)))
    P('face_l', face(SK['l'], 120 + ord('l'), '#5b3820')); P('face_l2', face(SK['l'], 120 + ord('l'), '#7c3f1c', mood=1)); P('face_t', face(SK['t'], 120 + ord('t'), '#2e1d14', mood=1))
    P('face_d', face(SK['d'], 120 + ord('d'), '#1a100c', lip='#4b231c')); P('face_mean', face(SK['t'], 120 + ord('t'), '#201511', mood=2, bags=True)); P('face_old', face(SK['l'], 120 + ord('l'), '#d8d3c8', mood=1, bags=True))
    P('skin_troll', spots(skin(SK['troll'], 131), '#5a7a88', 7, 6, (4, 8))); P('face_troll', face(SK['troll'], 131, '#26363f', eye='#241a08', white='#f2c93e', mood=2, lip='#3a3527'))
    P('face_trollw', face(SK['troll'], 131, '#26363f', eye='#241a08', white='#f2c93e', mood=2, lip='#3a3527', paint='#b8392a'))
    # friendly, women's, child's and bone faces, and the cloths of batch 2
    for k in 'ltd': P('face_k' + ('' if k == 't' else '_' + k), face(SK[k], 120 + ord(k), dict(l='#6b4426', t='#33211a', d='#1a100c')[k], mood=-2, lip=dict(l='#8f4a3a', t='#7d3f30', d='#4b231c')[k]))
    P('face_f', face(SK['t'], 120 + ord('t'), '#3a231a', mood=-1.5, lip='#b03a3a', eye='#2f5a4a')); P('face_f_d', face(SK['d'], 120 + ord('d'), '#1a100c', mood=-1.2, lip='#8c2b38', eye='#3a1f4a')); P('face_c', face(SK['l'], 120 + ord('l'), '#a5773a', mood=-3, lip='#b0574a', eye='#2f4f7a'))
    P('face_skull', skullface()); P('c_white', cloth(['#a9a294', '#d2ccbd', '#efeadd', '#fffdf4'], 146)); T('t_star', cloth(TW, 116), stars=True); P('coal_hide', base(['#17151a', '#28242c', '#3b3640', '#5a5360'], 147, 3, 3, .3)); P('rune', rune())
    P('skin_dead', skin(SK['dead'], 133)); P('face_dead', face(SK['dead'], 133, '#3b3d4d', mood=2, lip='#4a4458', glow='#c33df0', bags=True))
    # cloth and leather
    P('c_brown', cloth(['#4e3320', '#6d4a2e', '#8b6340', '#a47c55'], 140)); P('c_linen', cloth(['#9c8459', '#bfa775', '#d9c597', '#ebdcb6'], 141)); P('c_grey', cloth(['#4c4b50', '#66656a', '#828086', '#9d9b9e'], 142))
    P('c_green', cloth(['#2f4526', '#466236', '#617f49', '#7f9c62'], 143)); P('c_dark', cloth(['#1f1c25', '#302b38', '#433d4d', '#5a5364'], 144)); P('c_red', cloth(['#5e1a18', '#842722', '#a83a2e', '#c55a44'], 145))
    P('c_purple', cloth(['#2f1c45', '#472c66', '#633f88', '#8059a6'], 146)); P('c_rag', shade(cloth(['#5f5138', '#7b6a4a', '#98865f', '#b09f77'], 147), 1 - .4 * (fbm(N, N, 6, 6, 5) > .70)))
    P('l_brown', leather(['#4a2b17', '#6d4223', '#8f5b32', '#ab7747'], 150)); P('l_dark', leather(['#2b1c15', '#412b20', '#5a3e2e', '#735443'], 151)); P('l_stud', leather(['#4a2b17', '#6d4223', '#8a5830'], 152, studs=True)); P('l_tan', leather(['#8a623a', '#ad8250', '#c99f69', '#dfba86'], 153))
    # metal
    P('iron', metal(['#3f434c', '#6b707b', '#a2a8b1', '#dde1e4'], 160)); P('irondark', metal(['#22232b', '#3b3d49', '#5c5f6e', '#8d919f'], 161)); P('plate', metal(['#4a4f5a', '#7c838f', '#b4bbc4', '#f0f3f3'], 162, rivets=True))
    P('blade', metal(['#7e8794', '#aab3bd', '#d6dce0', '#ffffff'], 163, brush=False)); P('gold', metal(['#7a4a12', '#b97f22', '#e8b842', '#fff0a4'], 164)); P('bronze', metal(['#4f2f16', '#83522a', '#b97e45', '#eabf83'], 165)); P('chain', chain(166))
    P('platedark', metal(['#17161f', '#2c2a3a', '#4b475e', '#837d9b'], 167, rivets=True)); P('redmetal', metal(['#3c0f10', '#6f1c1a', '#a33428', '#e07a56'], 168))
    # hair, fur, hide
    P('h_brown', fur(['#2f1b0f', '#4f301a', '#724a29', '#966a3f'], 170)); P('h_black', fur(['#100d10', '#221d20', '#383136', '#565057'], 171)); P('h_blond', fur(['#7d5520', '#ad7f34', '#d3a950', '#f0d284'], 172)); P('h_red', fur(['#5a210e', '#8b3916', '#b85a25', '#dc8743'], 173)); P('h_grey', fur(['#77736f', '#9d9994', '#c2beb7', '#e6e3da'], 174))
    P('f_brown', fur(['#3a2415', '#5b3b22', '#7f5733', '#a87e50'], 175, 700, (12, 26), (3, 6), 8)); P('f_grey', fur(['#46433f', '#6a6660', '#928c82', '#bdb6a8'], 176, 700, (12, 26), (3, 6), 8)); P('f_white', fur(['#a39a8a', '#c7beac', '#e3dccb', '#fbf7ea'], 177, 700, (12, 26), (3, 6), 8)); P('f_moss', fur(['#2f3a1c', '#4a5a28', '#6d7f38', '#95a552'], 178, 700, (14, 30), (3, 6), 8))
    P('horse', base(['#5a3018', '#7b4522', '#9b5e30', '#b87a44'], 180, 2, 2, .3, .2, .7)); P('ox', spots(base(['#8d6b4b', '#ad8961', '#c9a87e'], 182, 2, 2, .3), '#efe2c8', 3, 5, (14, 26)))
    # creatures
    P('bone', base(['#a08c66', '#c9b88d', '#e6d9b3', '#f8f1d6'], 190, 5, 3, .3)); P('horn', shade(base(['#4c3a2a', '#79603f', '#b3956a', '#e2cda0'], 191, 2, 7, -.5, .1), 1)); 
    P('chitin', base(['#3a2a2c', '#5a4040', '#7e5a50', '#a98068'], 193, 3, 5, .5, .3)); P('chitin2', base(['#1c1430', '#30214d', '#4c3673', '#7857a0'], 194, 3, 5, .5, .3)); P('spidermark', spots(base(['#3a2a2c', '#5a4040', '#7e5a50'], 195, 3, 5, .5), '#e08a2e', 8, 6, (8, 15)))
    P('stalkmark', spots(base(['#1c1430', '#30214d', '#4c3673'], 196, 3, 5, .5), '#b8f04a', 12, 7, (6, 12))); P('glowyellow', glow(['#c07a10', '#eeb52a', '#ffe567', '#fffbd0'], 246)); P('youngspider', spots(base(['#6a4a2c', '#8c663e', '#b28a58'], 197, 4, 4, .5), '#4a2f1c', 4, 7, (6, 12))); P('eye', eyecell())
    P('slime', spots(base(['#3f6a1c', '#5f9426', '#8cc238', '#c9ec6d'], 198, 3, 3, .5), '#d8f58e', 6, 7, (4, 10))); P('slimedark', base(['#22400f', '#355d17', '#4d7d22', '#6c9f34'], 199, 3, 3, .5)); P('maw', base(['#14100c', '#2a1a14', '#4a1f1a'], 200, 3, 3, -.6))
    # grey ones that take their colour from the model (Model.TINT)
    P('panel', panel()); P('camo', camo()); P('track', track()); P('scales', scales()); P('slimegrey', spots(base(['#8d8d92', '#b4b4b8', '#dcdcde', '#ffffff'], 260, 3, 3, .5), '#ffffff', 6, 7, (4, 10))); P('wing', wing()); P('face_devil', face(['#5c120c', '#8f2114', '#c2351f', '#e0603a'], 262, '#2a0a08', mood=2, lip='#2a0a08', glow='#ffd23a', bags=True))
    # nature
    P('leaf_oak', leaves(['#23401c', '#3a6426', '#5b8b31', '#8fb548'], 210)); P('leaf_lime', leaves(['#34521d', '#54792a', '#7c9f39', '#afc463'], 211)); P('leaf_teal', leaves(['#27401f', '#42602e', '#668645', '#9cb46c'], 212)); P('leaf_gold', leaves(['#57501f', '#80752b', '#a8983d', '#d3c36a'], 213))
    P('pine', needles(['#152f20', '#26492c', '#406a3a', '#6d9352'], 214)); P('pine2', needles(['#1c3420', '#32552c', '#55793b', '#8aa455'], 215)); P('bark', bark(['#38251a', '#5b3f2a', '#7f5d3f', '#a5815b'], 216)); P('birch', bark(['#a59c8d', '#cfc8b9', '#ece7da', '#f8f5ec'], 217, True)); P('deadbark', bark(['#3d3835', '#5e5751', '#837a70', '#a79d90'], 218))
    P('rings', rings()); P('rock', rock(['#5b5a5c', '#7b7976', '#9b9790', '#bdb7a9'], 220)); P('mossrock', rock(['#5b5a5c', '#7b7976', '#9b9790', '#bdb7a9'], 221, ['#4a6526', '#6c8a35', '#99b04f'])); P('sandrock', rock(['#7a6247', '#9d8260', '#bda27a', '#dcc59b'], 222)); P('marble', rock(['#9c9588', '#bdb6a6', '#d9d3c2', '#efeadc'], 223, ['#5f7434', '#83964a']))
    P('grass', needles(['#2e4d1d', '#4c742a', '#74a03b', '#a9c860'], 224)); P('cap', spots(base(['#7f1d17', '#b03023', '#d34e35'], 225, 2, 2, .5), '#fbeed2', 8, 9, (6, 12))); P('stem', base(['#b3a07c', '#d6c7a2', '#efe5c8'], 226, 6, 2, .3)); P('lily', spots(base(['#2c5e33', '#43803f', '#67a34f'], 227, 3, 3, .3), '#83bb62', 4, 5, (5, 10)))
    for nme, cs in (('p_red', ['#8f1f2b', '#cf3b3f', '#f47a66']), ('p_yellow', ['#b57614', '#f0b92b', '#ffe67c']), ('p_blue', ['#36418f', '#5a70cf', '#9db2f4']), ('p_white', ['#b9b2c0', '#ece6ea', '#ffffff'])): P(nme, base(cs, 230 + len(c), 3, 3, .5))
    # fire, light, ground
    P('fire', glow(['#c8330e', '#f2701a', '#ffb52e', '#fff0a0'], 240)); P('magic', glow(['#4a1d92', '#8b3fe0', '#d08bff', '#fbeaff'], 241)); P('glowgreen', glow(['#1f7a34', '#4fc94a', '#a8f56a', '#f0ffc4'], 242)); P('water', glow(['#1d4f78', '#2f7da6', '#66b6cc', '#c8eef0'], 243))
    P('coal', spots(rock(['#17130f', '#2a221c', '#42352b'], 244), '#ff7a22', 6, 9, (4, 9))); P('soil', soil()); P('dirt', dirt()); P('concrete', concrete()); P('solar', solar()); P('hazard', hazard()); P('cobble', cobble()); P('paving', paving()); P('crop', crop(3)); P('cabbage', cabbage()); P('hay', arr(pil(strip_thatch(N * 2, N)[:, :N])))
    # buildings and props
    P('window', window(False)); P('windowlit', window(True)); P('door', door(['#55351c', '#7a4f2a', '#9d6d3d'], '#6a6d76')); P('doorstrong', door(['#3c2616', '#573822', '#74502f'], '#8c7a4a')); P('crate', crate()); P('staves', staves()); P('target', target()); P('book', book()); P('wheel', wheel()); P('chart', chart())
    P('rope', rope()); P('wood', arr(pil(np.rot90(shade(ramp(fbm(N, N, 3, 14, 250, 3), ['#6a4426', '#8c5e35', '#ad7a45', '#c99757']), 1.0))))); P('lens', window(False) * 0 + glow(['#2b6f86', '#58b2bd', '#aee7e0', '#ffffff'], 251, False)); P('void', base(['#15100d', '#211914'], 252)); P('canvas', cloth(['#b59c70', '#d3bd90', '#e9d9b1', '#f6ecce'], 253)); P('white', base(['#e8e4da', '#fbf8f0'], 254)); P('parch', base(['#cbb27e', '#e4d1a2', '#f2e6c3'], 255))
    # random maps and the Emperor's keep. New half-size cells always go at the END: then no older tile moves and no older pack needs rebuilding.
    P('leafgrey', leaves(['#565656', '#8a8a8a', '#bcbcbc', '#f4f4f4'], 270)); P('snow', snowcell()); P('strata', strata()); P('frond', frond()); P('cactus', cactus()); P('charbark', charbark()); P('strands', strands()); P('palmbark', palmbark()); P('k_banner', kbanner())
    return c

# plain tiles that do not need 64 px; four of these fit in one cell. Keep the rest free for later ages.
SMALL = '''p_red p_yellow p_blue p_white stem void white parch eye lens water glowgreen magic rope t_plain skin_l skin_t skin_d skin_dead skin_troll
glowyellow horn maw lily redmetal bronze slimedark grass canvas sandrock cap rings c_grey book leaf_teal chart track c_rag chitin chitin2 f_moss
leafgrey snow strata frond cactus charbark strands palmbark k_banner'''.split()

def main():
    W = SIZE * K
    out = np.zeros((W, W, 4)); layout = {'size': SIZE, 'strips': {}, 'cells': {}}
    y = 0
    for name, h, ln, high, mask, fn in STRIPS:
        img = fn(W, h * K)
        out[y * K:(y + h) * K, :, :3] = img; out[y * K:(y + h) * K, :, 3] = mask
        layout['strips'][name] = {'y': y, 'h': h, 'len': ln, 'high': high}
        y += h
    y = (y + CELL - 1) // CELL * CELL
    cs = cells()
    cols = SIZE // CELL
    room = (SIZE - y) // CELL * cols
    big = [k for k in cs if k not in SMALL]; small = sorted((k for k in cs if k in SMALL), key=lambda k: k != 't_plain')
    used = len(big) + math.ceil(len(small) / 4)
    print(f'atlas: {len(cs)} cells use {used} of {room} places')
    assert used <= room, 'too many cells'
    def put(name, x0, y0, half):
        img, a = cs[name]; n = N // 2 if half else N
        if half: img, a = img.reshape(n, 2, n, 2, 3).mean((1, 3)), a.reshape(n, 2, n, 2).mean((1, 3))
        out[y0 * K:y0 * K + n, x0 * K:x0 * K + n, :3] = img; out[y0 * K:y0 * K + n, x0 * K:x0 * K + n, 3] = a
        layout['cells'][name] = {'x': x0, 'y': y0, 'w': n // K, 'h': n // K}
    for i, name in enumerate(big): put(name, (i % cols) * CELL, y + (i // cols) * CELL, False)
    for j, name in enumerate(small):
        i = len(big) + j // 4; put(name, (i % cols) * CELL + (j % 2) * CELL // 2, y + (i // cols) * CELL + (j % 4 // 2) * CELL // 2, True)
    # shrink by averaging, colour and mask apart, so colour under mask 0 is kept
    out = np.clip(out, 0, 255).reshape(SIZE, K, SIZE, K, 4).mean((1, 3))
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    Image.fromarray(np.round(out).astype('uint8'), 'RGBA').save(OUT, optimize=True)
    json.dump(layout, open(os.path.join(HERE, 'atlas-layout.json'), 'w'), indent=1)
    if len(sys.argv) > 1: Image.fromarray(np.round(out[..., :3]).astype('uint8')).save(sys.argv[1])

if __name__ == '__main__':
    main()
