"""Paints assets/models/foes-atlas.png (2048 x 3072, alpha = glow) and foes-layout.json for the monsters, hired help and townspeople.

  python tools/art/foes_atlas.py [names of tiles to repaint]

The brushes and most materials are the heroes' own (atlas_heroes.py, only read); what the dead need is painted here: rust, grave cloth, wax,
dead skin, swollen belly, spectral cloth, old bone, bell bronze, cracks with blue light. Faces are rows of numbers in FACES below.
"""
import json, math, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
import faces, atlas_heroes as A
from atlas_heroes import N, X, Y, TAU, PADW, SIZE, GREY, fbm, ramp, light, strokes, pil, blur, hexc, grid

HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.normpath(os.path.join(HERE, '../../assets/models/foes-atlas.png')); CACHE = os.path.join(HERE, 'cache', 'foe-tiles'); LAY = os.path.join(HERE, 'foes-layout.json')

# ---------------------------------------------------------------- the people (numbers as in faces.py)
WHO = {
 'wretch':   dict(jaw=.94, chin=.95, brow=1.25, nose=.95, nosew=.95, lips=.45, smile=-.5, eye=1.06, lid=.10, hollow=1.6, cheek=1.35, age=.9, skin='#8f9b7c', blush='#6d6a4c', lip='#5b5348', browc='#4a4636', browt=.8, browa=-.35, iris='eye-dead', shadow='#2c3024', liner=.35, lipa=.55, long=1.04, crow=.6),
 'wretchb':  dict(jaw=.90, chin=.90, brow=.9, nose=.85, nosew=.9, lips=.6, smile=-.35, eye=1.12, lid=.05, hollow=1.5, cheek=1.3, age=.8, skin='#9a9a86', blush='#75705c', lip='#665a56', browc='#3a342c', browt=.7, browa=-.45, iris='eye-dead', shadow='#332c34', liner=.5, lipa=.6, long=1.02, crow=.5),
 'brute':    dict(jaw=1.22, chin=1.25, brow=1.6, nose=1.3, nosew=1.5, lips=.8, smile=-.55, eye=.86, lid=.26, hollow=.5, cheek=1.2, age=1., full=.4, skin='#8a8a76', blush='#7d5c48', lip='#62504a', browc='#2f2a22', browt=1.5, browa=.45, iris='eye-dead', shadow='#2a2822', liner=.4, stubble='#3c382e', wide=1.10, crow=.7),
 'bloater':  dict(jaw=1.25, chin=.7, brow=.7, nose=.85, nosew=1.35, lips=1.3, mouthw=1.25, smile=-.3, eye=.92, lid=.30, full=2.2, cheek=.8, age=.7, skin='#93a070', blush='#7f8a3c', lip='#5d6a3c', browc='#4c5232', browt=.6, browa=-.3, iris='eye-dead', shadow='#3a4620', liner=.3, wide=1.14),
 'guard':    dict(jaw=1.08, chin=1.1, brow=1.1, nose=1.1, nosew=1.15, smile=.25, lid=.10, cheek=1.1, age=.35, skin='#b97d55', blush='#b04a34', lip='#8f453a', browc='#2a1a12', browt=1.35, browa=.25, iris='eye-hazel', stubble='#4a3222', wide=1.03, lips=.9),
 'archer':   dict(lipa=.7, jaw=.90, chin=.92, brow=.6, nose=.9, nosew=.95, lips=1.1, smile=.5, eye=1.08, slant=.18, skin='#d9a078', blush='#c65a42', lip='#a8483e', browc='#7a3a1a', browt=1.05, browa=.35, iris='eye-green', shadow='#5a3024', liner=.75, freckles=1),
 'healer':   dict(lipa=.6, jaw=.98, chin=.98, brow=.8, nose=1.0, nosew=1.25, lips=1.3, smile=.75, eye=1.02, slant=.06, full=.5, age=.35, skin='#5f3a26', blush='#7a2f20', lip='#7c3d34', browc='#1a100c', browt=1.05, iris='eye-brown', shadow='#26120e', liner=.5),
 'reeve':    dict(lipa=.6, jaw=.95, chin=1.05, brow=.9, nose=1.15, nosew=1.0, hook=.55, lips=.7, smile=.15, eye=.96, slant=.04, lid=.22, hollow=.8, cheek=1.25, age=1.15, skin='#d9ae8e', blush='#c06a54', lip='#9c5248', browc='#bdb5a8', browt=1.0, browa=.30, iris='eye-grey', shadow='#5c4650', crow=1, liner=.45),
 'smith':    dict(jaw=1.14, chin=1.15, brow=1.2, nose=1.15, nosew=1.45, lips=1.1, smile=.45, eye=.96, cheek=1.2, age=.45, full=.5, skin='#7c4a2e', blush='#8c3420', lip='#7a4034', browc='#150d0a', browt=1.45, browa=.2, iris='eye-brown', shadow='#2e1710', wide=1.06, stubble='#1f140f'),
 'merchant': dict(jaw=1.05, chin=.92, brow=.8, nose=1.2, nosew=1.3, lips=1.0, smile=1.05, eye=1.0, slant=-.02, full=1.5, cheek=1.35, age=.5, skin='#dba27a', blush='#d2553c', lip='#ac4e42', browc='#3a2216', browt=1.2, browa=.05, iris='eye-blue', wide=1.06, crow=.8),
 'captain':  dict(jaw=1.10, chin=1.15, brow=1.2, nose=1.1, nosew=1.05, hook=.3, lips=.85, smile=.35, eye=.96, lid=.14, cheek=1.2, hollow=.5, age=.65, skin='#c28a63', blush='#ac4c38', lip='#8e463c', browc='#57493e', browt=1.3, browa=.35, iris='eye-grey', stubble='#5d5046', scar=1, crow=.7),
 'keeper':   dict(jaw=.92, chin=1.1, brow=1.0, nose=1.3, nosew=.95, hook=.35, lips=.75, smile=.1, eye=1.0, lid=.28, hollow=1.1, cheek=1.2, age=.9, skin='#cfae8c', blush='#a8644c', lip='#93584c', browc='#8d8578', browt=1.2, browa=-.1, iris='eye-hazel', shadow='#4f4034', long=1.06, crow=.8),
 'sister':   dict(lipa=.6, jaw=.92, chin=.92, brow=.55, nose=.92, nosew=1.0, lips=1.05, smile=.55, eye=1.08, slant=.08, full=.3, age=.25, skin='#c98f66', blush='#c05240', lip='#a04a3e', browc='#2e1c12', browt=.95, browa=.1, iris='eye-brown', liner=.55),
 'folk1':    dict(jaw=1.03, chin=1.0, brow=.95, nose=1.1, nosew=1.2, lips=.95, smile=.4, age=.55, cheek=1.2, skin='#d6a581', blush='#c8573f', lip='#a04f44', browc='#6c4426', browt=1.2, browa=0., iris='eye-blue', stubble='#8a5d3a', crow=.5),
 'folk2':    dict(lipa=.55, jaw=.94, chin=.95, brow=.65, nose=.98, nosew=1.15, lips=1.15, smile=.5, eye=1.05, full=.7, age=.25, skin='#9c6442', blush='#a83f2e', lip='#8d3f36', browc='#1c110c', browt=1.05, browa=.15, iris='eye-hazel', liner=.6),
 'child':    dict(lipa=.5, jaw=.86, chin=.70, brow=.3, nose=.66, nosew=1.05, lips=.95, mouthw=.85, smile=.85, eye=1.34, slant=.04, full=1.1, cheek=.8, skin='#e2b08c', blush='#dc6a50', lip='#b8584a', browc='#8a5a2c', browt=.9, browa=.05, iris='eye-green', freckles=1, liner=.35, long=.95, wide=1.02),
}
import foes_fen_atlas as FEN
FACES = {k: dict(faces.D, **v, tile=k) for k, v in {**WHO, **FEN.WHO}.items()}
faces.FACES.update(FACES)
FACE = list(WHO); HIGH = 3072                                         # act 1 fills the first 2048 rows; act 2 (foes_fen_atlas.py) has the 1024 below: faces from the left, then materials, 8 to a row
ROW64 = ['eye-amber', 'eye-brown', 'eye-grey', 'eye-green', 'eye-blue', 'eye-hazel', 'eye-dark', 'eye-red', 'void', 'glow', 'gem', 'flat', 'eye-dead', 'flame', 'ice', 'soot']
ROW128 = ['d-sun', 'd-skull', 'd-moon', 'd-leaf', 'd-runes', 'd-crest', 'dot-blue', 'dot-green', 'dot-warm', 'cork', 'glass', 'shade', 'd-bell', 'd-anvil', 'd-key', 'd-tower']
CELLS = ['skin', 'wool', 'linen', 'silk', 'velvet', 'quilt', 'leather', 'worn', 'rags', 'mail', 'scales', 'steel', 'gold', 'copper', 'wood', 'bone', 'fur', 'hair', 'feather', 'pages', 'brocade',
         'rust', 'grave', 'wax', 'belly', 'deadskin', 'shade-cloth', 'oldbone', 'bronze', 'cracks', 'rustmail', 'hide']
STRIPS = ['strap', 'strapstud', 'rope', 'goldtrim', 'silvertrim', 'coppertrim', 'bandage', 'hem']
ALIAS = dict(strips=dict(scroll='goldtrim', runes='silvertrim', bonerunes='silvertrim', leaftrim='goldtrim', suntrim='goldtrim', fringe='hem', furtrim='hem', seam='hem'), cells=dict(stars='velvet', leafwork='leather', crystal='ice'))

def layout():
    c = {}
    for i, h in enumerate(FACE): c['face-' + h] = dict(x=(i % 8) * 256, y=(i // 8) * 256, w=256, h=256)
    for i, e in enumerate(ROW64): c[e] = dict(x=i * 64, y=512, w=64, h=64)
    for i, e in enumerate(ROW128): c[e] = dict(x=i * 128, y=576, w=128, h=128)
    for i, e in enumerate(CELLS): c[e] = dict(x=(i % 8) * 256 + PADW, y=704 + (i // 8) * 256 + PADW, w=256 - 2 * PADW, h=256 - 2 * PADW)
    for i, n in enumerate(FEN.WHO): c['face-' + n] = dict(x=(i % 8) * 256, y=2048 + (i // 8) * 256, w=256, h=256)
    for i, n in enumerate(FEN.CELLS, 16): c[n] = dict(x=(i % 8) * 256 + PADW, y=2048 + (i // 8) * 256 + PADW, w=256 - 2 * PADW, h=256 - 2 * PADW)
    return dict(size=SIZE, high=HIGH, cells=c, strips={n: dict(y=1728 + i * 40, h=40, len=1.6) for i, n in enumerate(STRIPS)})

# ---------------------------------------------------------------- new materials
def c_rust():
    t = .45 + 1.1 * (fbm(N, N, 4, 4, 301) - .5); im = ramp(t, ['#4e494a', '#6a6462', '#857d77', '#a59c90']); r = fbm(N, N, 5, 5, 311, 5); k = np.clip((r - .47) / .10, 0, 1)[..., None]; im = im * (1 - k) + ramp(fbm(N, N, 9, 9, 321), ['#43281e', '#64402c', '#84583a', '#a37a50']) * k
    im = strokes(im, 2400, 26, 9, lambda x, y: -40 + 30 * math.sin(x / 70), .09, 302, 120); P = pil(im); d = ImageDraw.Draw(P, 'RGBA'); q = np.random.default_rng(5)
    for _ in range(70): x, y = q.uniform(0, N, 2); s = q.uniform(2, 7); d.ellipse([x - s, y - s * .8, x + s, y + s * .8], fill=(52, 28, 20, 150)); d.arc([x - s, y - s * .8 + 2, x + s, y + s * .8 + 2], 20, 160, fill=(220, 170, 120, 120), width=2)
    return np.array(P, float)
def c_grave():
    """Burial linen: grey, stained, worn through."""
    w = .07 * np.sin(X * TAU * 36) + .07 * np.sin(Y * TAU * 36); im = light(ramp(.5 + 1.0 * (fbm(N, N, 3, 3, 331) - .5), ['#7c776e', '#a8a294', '#cbc4b2', '#e4dece']), 1 + w); st = np.clip((fbm(N, N, 3, 4, 341) - .55) / .12, 0, 1)[..., None]; im = im * (1 - .36 * st) + hexc('#6b5636') * .36 * st; im = strokes(im, 2000, 50, 7, 86, .08, 332, 105); P = pil(im); d = ImageDraw.Draw(P); r = np.random.default_rng(17)
    for _ in range(6):
        x, y = r.uniform(30, N - 30, 2); a, b = r.uniform(5, 11), r.uniform(24, 56); p = [(x + a * math.cos(t) * r.uniform(.6, 1.2), y + b * math.sin(t) * r.uniform(.7, 1.2)) for t in np.linspace(0, TAU, 10)[:-1]]; d.polygon(p, fill=(46, 42, 40)); d.line(p + p[:1], fill=(206, 198, 178), width=3)
    return np.array(P, float)
def c_wax():
    im = ramp(.62 + .8 * (fbm(N, N, 3, 2, 351) - .5), ['#b99a62', '#dcc48e', '#f1e1b6', '#fff8e0']); P = pil(im); d = ImageDraw.Draw(P, 'RGBA'); r = np.random.default_rng(9)
    for i in range(26):
        x = (i + r.uniform(-.3, .3)) * N / 26; y0, L, w = r.uniform(0, N), r.uniform(90, 330), r.uniform(6, 12)
        for oy in (-N, 0):
            y = y0 + oy; d.line([x + 4, y, x + 4, y + L], fill=(150, 112, 62, 120), width=int(w * 1.6)); d.line([x, y, x, y + L], fill=(246, 230, 190, 190), width=int(w * 1.3)); d.ellipse([x - w, y + L - w, x + w, y + L + w * 1.5], fill=(248, 234, 198, 220)); d.line([x - w * .35, y + 10, x - w * .35, y + L], fill=(255, 252, 236, 170), width=3)
    return strokes(np.array(P, float), 900, 40, 7, 88, .025, 352, 70)
def veins(seed, n, wid, side=N):
    M = Image.new('L', (side, side), 0); d = ImageDraw.Draw(M); r = np.random.default_rng(seed)
    def go(x, y, a, L, w, k):
        for _ in range(int(L)):
            x2, y2 = x + 9 * math.cos(a), y + 9 * math.sin(a)
            for ox in (-side, 0, side):
                for oy in (-side, 0, side): d.line([x + ox, y + oy, x2 + ox, y2 + oy], fill=255, width=max(1, int(w)))
            x, y = x2, y2; a += r.normal(0, .30); w *= .97
            if k and r.random() < .10: go(x, y, a + r.choice([-.8, .8]), L * .55, w * .7, k - 1)
    for _ in range(n): go(*r.uniform(0, side, 2), r.uniform(0, TAU), 22, wid, 2)
    return M
def c_belly():
    """Thin stretched skin with a green light behind it."""
    f = fbm(N, N, 3, 3, 361); im = ramp(.35 + .9 * (f - .3), ['#4a5a2e', '#6f8638', '#9cb44a', '#cfe07a']); im = strokes(im, 1500, 40, 14, lambda x, y: 40 * math.sin(x / 90) + 50, .05, 362, 90); M = veins(11, 9, 9); m = np.array(M.filter(ImageFilter.GaussianBlur(1.5)), float)[..., None] / 255; im = im * (1 - m * .85) + hexc('#3c5222') * m * .85
    sp = np.zeros((N, N)); P = Image.new('L', (N, N), 0); d = ImageDraw.Draw(P); r = np.random.default_rng(31)
    for _ in range(13): x, y = r.uniform(20, N - 20, 2); s = r.uniform(7, 20); d.ellipse([x - s, y - s, x + s, y + s], fill=255)
    b = np.array(P.filter(ImageFilter.GaussianBlur(5)), float)[..., None] / 255; im = im * (1 - b * .8) + hexc('#f2ffb0') * b * .8; return np.dstack([im, np.clip(70 + 90 * (f - .3) + 150 * b[..., 0] - 90 * m[..., 0], 0, 255)])
def c_deadskin():
    im = ramp(.5 + .9 * (fbm(N, N, 3, 3, 371) - .5), ['#a3a092', '#c3c1b0', '#dcdac8', '#eeebdc']); im = strokes(im, 1400, 44, 14, lambda x, y: 70 + 30 * math.sin(x / 90), .045, 372, 85); m = np.array(veins(23, 7, 4).filter(ImageFilter.GaussianBlur(1.6)), float)[..., None] / 255; im = im * (1 - m * .38) + hexc('#5d6a68') * m * .38; b = np.clip((fbm(N, N, 5, 5, 381) - .60) / .08, 0, 1)[..., None]; return im * (1 - b * .4) + hexc('#7c6f58') * b * .4
def c_shade_cloth():
    f = np.sin(X * TAU * 3 + 1.6 * np.sin(Y * TAU) + 2.4 * fbm(N, N, 2, 2, 391)); g = fbm(N, N, 4, 2, 392); im = ramp(.50 + .10 * f + .55 * (g - .5), ['#4a6078', '#6f8ca6', '#93b3c6', '#c9e2ee']); im = strokes(im, 1700, 110, 8, 88, .07, 393, 100); return np.dstack([im, np.clip(26 + 22 * np.clip(f, 0, 1) + 120 * (g - .46), 0, 120)])
def c_oldbone():
    t = .52 + 1.0 * (fbm(N, N, 3, 3, 401) - .5); cr = np.abs(fbm(N, N, 4, 3, 402) - .5); im = light(ramp(t, ['#6e5a3c', '#a68f63', '#cdb98a', '#e8dab2']), 1 - .5 * np.clip(1 - cr / .012, 0, 1)); g = np.clip((fbm(N, N, 5, 4, 403) - .56) / .1, 0, 1)[..., None]; im = im * (1 - g * .5) + hexc('#5c5030') * g * .5; return strokes(im, 1700, 50, 10, 86, .06, 404, 95)
def c_bronze():
    im = A.metal_(411, ['#3f3a26', '#6d6238', '#9c8a4c', '#d9c27a'], .46); g = np.clip((fbm(N, N, 4, 4, 412) - .50) / .12, 0, 1)[..., None]; im = im * (1 - g * .6) + ramp(fbm(N, N, 9, 9, 413), ['#2f5a50', '#4f8a76', '#86b59c']) * g * .6; return strokes(im, 1200, 30, 8, 80, .06, 414, 90)
def c_cracks():
    """Old bronze split by cracks that shine blue."""
    im = c_bronze(); r = np.random.default_rng(44); M = Image.new('L', (N, N), 0); d = ImageDraw.Draw(M)
    def go(x, y, a, n, w):
        for i in range(n):
            L = r.uniform(14, 32); x2, y2 = x + L * math.cos(a), y + L * math.sin(a)
            for ox in (-N, 0, N):
                for oy in (-N, 0, N): d.line([x + ox, y + oy, x2 + ox, y2 + oy], fill=255, width=max(2, int(w)))
            x, y = x2, y2; a += r.choice([-1, 1]) * r.uniform(.3, .9) * (1 if i % 2 else -1) ; w *= .90
            if r.random() < .22 and w > 4: go(x, y, a + r.choice([-1, 1]), n // 2, w * .7)
    for _ in range(5): go(*r.uniform(0, N, 2), r.uniform(0, TAU), 13, 14)
    m = np.array(M, float)[..., None] / 255; g = np.array(M.filter(ImageFilter.GaussianBlur(11)), float)[..., None] / 255; im = im * (1 - g * .55) + hexc('#2f86e0') * g * .55; im = im * (1 - m) + hexc('#bfeaff') * m; return np.dstack([im, np.clip(m * 255 + g * 130, 0, 255)[..., 0]])
def c_rustmail(): im = A.c_mail(); k = np.clip((fbm(N, N, 4, 4, 421) - .44) / .14, 0, 1)[..., None]; g = im.mean(2, keepdims=True) / 150; return im * (1 - k * .75) + hexc('#8a5636') * g * k * .75
def c_hide():
    im = ramp(.45 + 1.0 * (fbm(N, N, 4, 4, 431) - .5), ['#6e6460', '#968b84', '#bbb0a6', '#dcd2c6']); im = strokes(im, 3200, 30, 6, lambda x, y: 82 + 22 * math.sin(x / 50), .16, 432, 170); return strokes(im, 1800, 22, 3, lambda x, y: 86 + 24 * math.sin(x / 50), .24, 433, 170)
NEW = dict(rust=c_rust, grave=c_grave, wax=c_wax, belly=c_belly, deadskin=c_deadskin, oldbone=c_oldbone, bronze=c_bronze, cracks=c_cracks, rustmail=c_rustmail, hide=c_hide); NEW['shade-cloth'] = c_shade_cloth; NEW.update(FEN.NEW)

def own(name):
    """Small pictures that only the foes use."""
    n = 256; x, y = grid(n, n); a, b = (x - .5) * 2, (y - .5) * 2; r = np.hypot(a, b)
    if name == 'eye-dead': im = ramp(np.clip(1.1 - r * .7, 0, 1), ['#8f9a86', '#cfd6b8', '#f4f7dc']); q = np.clip((.50 - r) / .08, 0, 1); im = im * (1 - q[..., None] * .45) + hexc('#a8c0a0') * q[..., None] * .45; p = np.clip((.17 - r) / .05, 0, 1); im = im * (1 - p[..., None] * .75) + hexc('#39443a') * p[..., None] * .75; return np.dstack([im, 60 + 90 * q])
    if name == 'flame': t = 1 - y; im = ramp(np.clip(1.15 - 1.0 * t, 0, 1), ['#ff7a18', '#ffb638', '#ffe890', '#fffbe8']); return np.dstack([im, np.full((n, n), 255.)])
    if name == 'ice': im = ramp(.35 + .6 * (1 - y) * .6 + .5 * fbm(n, n, 3, 3, 3), ['#5f9cd6', '#a8dcf6', '#f0fdff']); return np.dstack([im, np.full((n, n), 190.)])
    if name == 'soot': return np.dstack([ramp(fbm(n, n, 4, 4, 2), ['#151215', '#2c2628', '#453c3a']), np.zeros((n, n))])
    base = dict([('d-bell', '#5c6a86'), ('d-anvil', '#8a5a3a'), ('d-key', '#4e5a48'), ('d-tower', '#a63a34')])[name]; im = light(np.zeros((n, n, 3)) + hexc(base), .85 + .3 * fbm(n, n, 3, 3, 9)); P = pil(im); d = ImageDraw.Draw(P); c = 128
    for off, col in ((5, (40, 30, 26)), (0, (240, 222, 170))):
        q = lambda p: [(u, v + off) for u, v in p]
        if name == 'd-bell': d.polygon(q([(c - 76, 190), (c - 52, 150), (c - 44, 96), (c - 24, 66), (c + 24, 66), (c + 44, 96), (c + 52, 150), (c + 76, 190)]), fill=col); d.ellipse([c - 16, 190 + off, c + 16, 222 + off], fill=col); d.ellipse([c - 14, 40 + off, c + 14, 68 + off], outline=col, width=7)
        if name == 'd-anvil': d.polygon(q([(30, 96), (90, 84), (214, 84), (214, 116), (160, 130), (150, 166), (184, 196), (76, 196), (108, 166), (100, 130)]), fill=col)
        if name == 'd-key': d.ellipse([c - 40, 28 + off, c + 40, 108 + off], outline=col, width=18); d.rectangle([c - 9, 104 + off, c + 9, 226 + off], fill=col); d.rectangle([c, 180 + off, c + 42, 196 + off], fill=col); d.rectangle([c, 208 + off, c + 34, 224 + off], fill=col)
        if name == 'd-tower': d.polygon(q([(74, 220), (84, 96), (66, 96), (66, 44), (92, 44), (92, 64), (114, 64), (114, 44), (142, 44), (142, 64), (164, 64), (164, 44), (190, 44), (190, 96), (172, 96), (182, 220)]), fill=col)
    if name == 'd-tower': d.rectangle([c - 16, 150, c + 16, 222], fill=(120, 36, 34))
    return np.dstack([strokes(np.array(P, float), 500, 16, 5, 60, .05, 3, 80, wrap=False), np.zeros((n, n))])

ACT3 = os.environ.get('FOES_ACT') == '3'                                  # act 3 has its own picture, pack and rigs: foes3_atlas.py
if ACT3: import foes3_atlas; foes3_atlas.take(globals())
def fit(im, out): return np.dstack([np.array(Image.fromarray(np.clip(im[..., i], 0, 255).astype('uint8')).resize(out, Image.LANCZOS)) for i in range(4)])
def tile(name):
    if name.startswith('face-'): return fit(A.face(name[5:]), (256, 256))
    if name in ('eye-dead', 'flame', 'ice', 'soot'): return fit(own(name), (64, 64))
    if name in ('d-bell', 'd-anvil', 'd-key', 'd-tower'): return fit(own(name), (128, 128))
    if name in NEW:
        im = NEW[name](); im = im if im.shape[2] == 4 else np.dstack([im, np.zeros((N, N))]); q = 256 - 2 * PADW; return fit(np.tile(im, (3, 3, 1)), (q * 3, q * 3))[q - PADW:2 * q + PADW, q - PADW:2 * q + PADW]
    return A.tile(name)
def one(name): os.makedirs(CACHE, exist_ok=True); np.save(os.path.join(CACHE, name + '.npy'), tile(name)); return name
def main(names):
    L = layout(); al = ['face-' + h for h in [*FACE, *FEN.WHO]] + ROW64 + ROW128 + CELLS + FEN.CELLS + STRIPS; todo = [n for n in al if not names or n in names or any(n.startswith(q + '-') for q in names) or not os.path.exists(os.path.join(CACHE, n + '.npy'))]
    from multiprocessing import Pool
    with Pool(8) as p: list(p.imap_unordered(one, todo))
    im = np.zeros((HIGH, SIZE, 4), 'uint8')
    for n in al:
        t = np.load(os.path.join(CACHE, n + '.npy'))
        if n in STRIPS: y = L['strips'][n]['y']; im[y:y + 40] = t
        else: c = L['cells'][n]; p = PADW if n in CELLS or n in FEN.CELLS else 0; im[c['y'] - p:c['y'] - p + t.shape[0], c['x'] - p:c['x'] - p + t.shape[1]] = t
        m = t.reshape(-1, 4)[:, :3] / 255.; (L['strips'] if n in STRIPS else L['cells'])[n]['avg'] = [round(float(v), 4) for v in np.where(m <= .04045, m / 12.92, ((m + .055) / 1.055) ** 2.4).mean(0)]
    for kind, d in ALIAS.items():
        for a, b in d.items(): L[kind][a] = L[kind][b]
    Image.fromarray(im).save(OUT, optimize=True); json.dump(L, open(LAY, 'w'), indent=0); print('foes atlas', len(todo), 'tiles painted,', os.path.getsize(OUT) // 1024, 'KB')
if __name__ == '__main__': assert not ACT3, 'use foes3_atlas.py'; main(sys.argv[1:])
