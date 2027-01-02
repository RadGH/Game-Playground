"""Act 3's own picture: assets/models/foes3-atlas.png (2048 x 2048, alpha = glow) and foes3-layout.json.

  FOES_ACT=3 python tools/art/foes3_atlas.py [names of tiles to repaint]

With FOES_ACT=3 in the environment the foes_*.py tools work on act 3's own pack (foes3-*.*) instead of the one of acts 1 and 2; `take` is what foes_atlas.py
calls then. Places are as in foes_atlas.py: faces (8 to a row) on top, small pictures, 32 materials, 8 strips. Most materials are the old ones; the cold is painted here.
"""
import json, math, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
import faces, atlas_heroes as A
from atlas_heroes import N, X, Y, TAU, PADW, SIZE, fbm, ramp, light, strokes, pil, hexc, grid
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.normpath(os.path.join(HERE, '../../assets/models/foes3-atlas.png')); CACHE = os.path.join(HERE, 'cache', 'foe3-tiles'); LAY = os.path.join(HERE, 'foes3-layout.json'); HIGH = 2048
COLD = dict(iris='eye-ice', shadow='#26303c', liner=.45, lipa=.6)
WHO = {
 'icebound':   dict(COLD, jaw=1.02, chin=1.0, brow=1.25, nose=1.0, nosew=1.0, lips=.55, smile=-.5, eye=1.06, lid=.08, hollow=1.5, cheek=1.35, age=.8, skin='#6f7f8b', blush='#5b6473', lip='#4a5663', browc='#8d9aa4', browt=1.0, browa=-.2, stubble='#8b99a3', crow=.6),
 'iceboundb':  dict(COLD, jaw=.95, chin=.95, brow=1.0, nose=.9, nosew=1.0, lips=.6, smile=-.4, eye=1.12, lid=.04, hollow=1.7, cheek=1.4, age=.7, skin='#77838a', blush='#64636e', lip='#505763', browc='#33363b', browt=.9, browa=-.4, long=1.03, crow=.5),
 'pikeman':    dict(COLD, jaw=1.12, chin=1.1, brow=1.35, nose=1.25, nosew=1.35, lips=.6, smile=-.5, eye=.98, lid=.16, hollow=1.0, cheek=1.2, age=1.0, skin='#6b7880', blush='#665c62', lip='#4c5560', browc='#9aa3a8', browt=1.4, browa=.2, wide=1.04, crow=.8),
 'bannerman':  dict(COLD, jaw=.98, chin=1.05, brow=1.15, nose=1.1, nosew=.95, hook=.3, lips=.55, smile=-.45, eye=1.05, lid=.10, hollow=1.6, cheek=1.45, age=.9, skin='#73808a', blush='#635c68', lip='#4b5460', browc='#4a423d', browt=1.2, browa=.3, long=1.05, crow=.7),
 'houseman':   dict(COLD, jaw=.90, chin=.95, brow=.9, nose=1.15, nosew=.85, hook=.3, lips=.6, smile=-.15, eye=1.10, lid=.24, hollow=1.8, cheek=1.5, age=1.0, skin='#7f878a', blush='#6d6870', lip='#565a66', browc='#2b2a2e', browt=.9, browa=-.5, long=1.07, crow=.8),
 'frostwitch': dict(COLD, jaw=.96, chin=1.15, brow=1.2, nose=1.4, nosew=1.1, hook=.6, lips=.6, smile=.15, eye=1.02, lid=.20, hollow=1.5, cheek=1.5, age=1.5, skin='#8a8f97', blush='#7d6a76', lip='#5d5967', browc='#c9d2d8', browt=1.3, browa=.35, shadow='#2c3a50', crow=1),
 'icegiant':   dict(COLD, jaw=1.24, chin=1.2, brow=1.7, nose=1.35, nosew=1.6, lips=.7, smile=-.5, eye=.84, lid=.14, hollow=.6, cheek=1.3, age=1.1, full=.3, skin='#64798c', blush='#5a5f78', lip='#45546a', browc='#b9cbd6', browt=1.7, browa=.45, shadow='#1d2a3c', wide=1.10, crow=.7),
 'guardcap':   dict(COLD, jaw=1.10, chin=1.15, brow=1.5, nose=1.15, nosew=1.05, hook=.25, lips=.5, smile=-.55, eye=1.0, lid=.08, hollow=1.2, cheek=1.4, age=.9, skin='#67727c', blush='#5c5560', lip='#454d58', browc='#1f2024', browt=1.5, browa=.5, shadow='#151b25', liner=.6, scar=1, crow=.7),
 'king':       dict(COLD, jaw=.94, chin=1.12, brow=1.45, nose=1.2, nosew=.85, hook=.5, lips=.5, smile=-.4, eye=1.06, lid=.14, hollow=2.1, cheek=1.7, age=1.5, skin='#868c90', blush='#6e6770', lip='#565a66', browc='#b4b8ba', browt=1.35, browa=.40, shadow='#1c222e', long=1.10, liner=.6, crow=1),
 'innkeeper':  dict(lipa=.55, jaw=1.10, chin=.95, brow=.85, nose=1.1, nosew=1.35, lips=1.05, smile=.75, eye=1.0, slant=.02, lid=.08, full=1.5, cheek=1.35, age=.75, skin='#d39a78', blush='#d8513c', lip='#aa4c42', browc='#7d5638', browt=1.2, browa=.15, iris='eye-hazel', crow=.9, wide=1.06, liner=.45),
 'gravedigger': dict(jaw=.96, chin=1.1, brow=1.15, nose=1.3, nosew=1.1, hook=.35, lips=.7, smile=.10, eye=.96, lid=.28, hollow=1.3, cheek=1.35, age=1.35, skin='#bd8f72', blush='#c25240', lip='#8d5044', browc='#cfc8bb', browt=1.5, browa=-.15, iris='eye-grey', shadow='#4a3a36', crow=1, long=1.04),
 'furtrader':  dict(lipa=.5, jaw=1.04, chin=1.05, brow=1.0, nose=1.15, nosew=1.2, lips=.95, smile=.7, eye=.98, slant=.06, lid=.10, cheek=1.35, age=.6, skin='#a86c4a', blush='#b54732', lip='#8c4438', browc='#241a15', browt=1.3, browa=.25, iris='eye-amber', crow=.8, liner=.5),
 'tinsmith':   dict(jaw=.98, chin=1.0, brow=.95, nose=1.1, nosew=1.1, lips=.9, smile=.5, eye=1.04, lid=.12, hollow=.6, cheek=1.2, age=.85, skin='#c88d6d', blush='#c7523d', lip='#985045', browc='#8f8a84', browt=1.2, browa=.05, iris='eye-blue', stubble='#8a847e', crow=.8),
 'mountain1':  dict(jaw=1.06, chin=1.0, brow=1.0, nose=1.1, nosew=1.25, lips=.95, smile=.4, eye=1.0, full=.5, age=.45, cheek=1.25, skin='#c98a66', blush='#d4503c', lip='#9c4b40', browc='#5b3320', browt=1.3, browa=.05, iris='eye-green', stubble='#6e442c', crow=.5),
 'mountain2':  dict(lipa=.55, jaw=.96, chin=.95, brow=.65, nose=.98, nosew=1.1, lips=1.1, smile=.6, eye=1.06, slant=.04, full=.8, age=.3, skin='#8a583c', blush='#a8402e', lip='#853c33', browc='#1d130f', browt=1.0, browa=.1, iris='eye-brown', liner=.55),
}
FACE = list(WHO)
ROW64 = ['eye-amber', 'eye-brown', 'eye-grey', 'eye-green', 'eye-blue', 'eye-hazel', 'eye-dark', 'eye-red', 'void', 'glow', 'gem', 'flat', 'eye-ice', 'flame', 'ice', 'soot']
ROW128 = ['d-crown', 'd-skull', 'd-moon', 'd-leaf', 'd-runes', 'd-crest', 'dot-blue', 'dot-green', 'dot-warm', 'cork', 'glass', 'shade', 'plate', 'd-anvil', 'd-key', 'd-tower']
CELLS = ['skin', 'wool', 'linen', 'velvet', 'quilt', 'leather', 'worn', 'rags', 'mail', 'steel', 'gold', 'copper', 'wood', 'bone', 'fur', 'hair', 'feather', 'brocade', 'rust', 'grave', 'deadskin', 'oldbone', 'rustmail', 'hide',
         'frost', 'glacier', 'rime', 'gilt', 'blackplate', 'royal', 'snowfur', 'bark']
STRIPS = ['strap', 'strapstud', 'rope', 'goldtrim', 'silvertrim', 'coppertrim', 'bandage', 'hem']
ALIAS = dict(strips=dict(scroll='goldtrim', runes='silvertrim', bonerunes='silvertrim', leaftrim='goldtrim', suntrim='goldtrim', fringe='hem', furtrim='hem', seam='hem'), cells=dict(stars='velvet', leafwork='leather', crystal='ice', silk='velvet', soaked='frost', weed='hair', planks='wood', bronze='gilt', **{'eye-dead': 'eye-ice', 'd-sun': 'd-crown'}))
def rep(fn):
    for ox in (-N, 0, N):
        for oy in (-N, 0, N): fn(ox, oy)
def crystals(im, seed, n, lo, hi, col=(236, 246, 252), k=150, where=None):
    """Hoar frost: small feathery stars."""
    P = pil(im); d = ImageDraw.Draw(P, 'RGBA'); r = np.random.default_rng(seed); done = 0
    while done < n:
        x, y = r.uniform(0, N, 2)
        if where is not None and where[int(y) % N, int(x) % N] < r.uniform(.15, .9): continue
        done += 1; s = r.uniform(lo, hi); a0 = r.uniform(0, TAU)
        for i in range(6):
            a = a0 + i * TAU / 6; L = s * r.uniform(.6, 1.1); u, v = math.cos(a), math.sin(a); rep(lambda ox, oy: d.line([x + ox, y + oy, x + ox + u * L, y + oy + v * L], fill=(*col, k), width=2)) if min(x, y) < hi or max(x, y) > N - hi else d.line([x, y, x + u * L, y + v * L], fill=(*col, k), width=2)
            for q in (.45, .7): px, py = x + u * L * q, y + v * L * q; [d.line([px, py, px + math.cos(a + t) * L * .3, py + math.sin(a + t) * L * .3], fill=(*col, k), width=2) for t in (-1, 1)]
    return np.array(P, float)
def c_frost():
    """Stiff frozen cloth: worn weave, rime in the folds, stars of hoar frost (light, so that it can be dyed)."""
    f = fbm(N, N, 9, 2, 911); g = fbm(N, N, 4, 3, 912); im = ramp(.45 + .8 * (f - .5) + .7 * (g - .5), ['#77757a', '#9b999c', '#b9b7b8', '#d8d6d6']); im = light(im, 1 + .06 * np.sin(X * TAU * 44) * np.sin(Y * TAU * 44)); im = strokes(im, 1800, 60, 8, 86, .07, 913, 90); w = np.clip((fbm(N, N, 5, 4, 914) - .52) / .12, 0, 1); q = w[..., None] * .55; im = im * (1 - q) + np.array([236., 243, 248]) * q; im = crystals(im, 91, 150, 9, 24, k=120, where=w); return im * (186 / im.mean())
def c_glacier():
    """Old ice: deep blue inside, white cracks and edges, light shining through (glow)."""
    f = fbm(N, N, 3, 3, 921); g = np.abs(fbm(N, N, 4, 4, 922) - .5) * 2; im = ramp(.25 + .7 * (f - .2) + .25 * g, ['#4b86a8', '#79b4d0', '#aedcee', '#e9f8ff']); P = pil(im); d = ImageDraw.Draw(P, 'RGBA'); r = np.random.default_rng(92)
    for _ in range(26):                                                         # facets
        x, y = r.uniform(0, N, 2); s = r.uniform(50, 130); q = [(x + s * math.cos(a) * r.uniform(.5, 1), y + s * math.sin(a) * r.uniform(.5, 1)) for a in np.sort(r.uniform(0, TAU, 5))]; c = (255, 255, 255, int(r.uniform(18, 50))) if r.random() < .55 else (30, 80, 120, int(r.uniform(20, 46))); rep(lambda ox, oy: d.polygon([(a + ox, b + oy) for a, b in q], fill=c))
    for _ in range(15):
        x, y = r.uniform(0, N, 2); a = r.uniform(0, TAU); pts = [(x, y)]
        for _ in range(int(r.uniform(4, 9))): a += r.normal(0, .5); L = r.uniform(20, 60); pts.append((pts[-1][0] + L * math.cos(a), pts[-1][1] + L * math.sin(a)))
        rep(lambda ox, oy: (d.line([(u + ox + 2, v + oy + 3) for u, v in pts], fill=(40, 96, 136, 120), width=4), d.line([(u + ox, v + oy) for u, v in pts], fill=(250, 254, 255, 220), width=3)))
    im = np.array(P, float); b = im.mean(2) / 255; return np.dstack([im, np.clip(34 + 90 * (b - .55), 14, 80)])
def c_rime():
    """Iron under frost: dark pitted metal, white rime that gathers in patches."""
    im = A.metal_(931, ['#4d5258', '#737a82', '#9aa2aa', '#cfd6dc'], .46); k = np.clip((fbm(N, N, 5, 5, 932) - .60) / .1, 0, 1)[..., None]; im = im * (1 - k * .55) + hexc('#6a4a38') * k * .55; w = np.clip((fbm(N, N, 4, 4, 933) - .50) / .13, 0, 1); q = w[..., None] * .62; im = im * (1 - q) + np.array([226., 236, 243]) * q; return crystals(im, 93, 130, 8, 20, k=130, where=w)
def c_gilt():
    """Gold plate that nobody has polished for a hundred years: brown in the hollows, bright only where it is rubbed, engraved lines."""
    im = A.metal_(941, ['#4a3c28', '#7a6540', '#a48c5e', '#dcc897'], .50); k = np.clip((fbm(N, N, 4, 4, 942) - .50) / .13, 0, 1)[..., None]; im = im * (1 - k * .55) + ramp(fbm(N, N, 9, 9, 943), ['#3a2f20', '#5d4a2c', '#776339']) * k * .55; P = pil(im); d = ImageDraw.Draw(P, 'RGBA')
    for j in range(4):
        y = (j + .5) * N / 4
        for off, c in ((3, (255, 232, 160, 90)), (0, (48, 32, 14, 190))): d.line([(x, y + off + 22 * math.sin(x / N * TAU * 3)) for x in range(0, N + 8, 8)], fill=c, width=4); d.line([(x, y + off - 22 * math.sin(x / N * TAU * 3)) for x in range(0, N + 8, 8)], fill=c, width=4); [d.ellipse([x - 7, y - 7 + off, x + 7, y + 7 + off], outline=c, width=4) for x in np.arange(6) * N / 6 + N / 12]
    return strokes(np.array(P, float), 1100, 34, 5, 76, .07, 944, 90)
def c_blackplate():
    """Black armour: blue-black, oiled, with bare steel showing along scratches."""
    im = A.metal_(951, ['#14161b', '#262a32', '#3d434e', '#6c7684'], .42); P = pil(im); d = ImageDraw.Draw(P, 'RGBA'); r = np.random.default_rng(95)
    for _ in range(80): x, y = r.uniform(0, N, 2); a = r.normal(1.2, .5); L = r.uniform(14, 70); rep(lambda ox, oy: d.line([x + ox, y + oy, x + ox + L * math.cos(a), y + oy + L * math.sin(a)], fill=(178, 190, 204, int(r.uniform(50, 130))), width=2))
    w = np.clip((fbm(N, N, 5, 5, 952) - .60) / .1, 0, 1)[..., None] * .3; im = np.array(P, float); return im * (1 - w) + np.array([190., 204, 216]) * w
def crownshape(c, y, s):
    """A crown with five points and a gap in the middle: the king's sign."""
    return [[(c - s, y + .42 * s), (c - s * 1.05, y - .30 * s), (c - s * .66, y + .02 * s), (c - s * .46, y - .62 * s), (c - s * .20, y - .02 * s), (c - s * .10, y + .10 * s), (c - s * .18, y + .24 * s), (c - s * .08, y + .42 * s)], [(c + s, y + .42 * s), (c + s * 1.05, y - .30 * s), (c + s * .66, y + .02 * s), (c + s * .46, y - .62 * s), (c + s * .20, y - .02 * s), (c + s * .05, y + .04 * s), (c - s * .02, y + .20 * s), (c + s * .07, y + .42 * s)]]
def c_royal():
    """The royal cloth: dark red damask with small gold crowns, faded and threadbare (never dyed: it has its own colours)."""
    im = ramp(.45 + .7 * (fbm(N, N, 5, 4, 961) - .5) + .10 * np.sin((X + Y) * TAU * 30), ['#4b1a1e', '#6f262a', '#8d3634', '#a94b42']); P = pil(im); d = ImageDraw.Draw(P, 'RGBA'); s = N / 9
    for cx, cy in ((.25, .25), (.75, .75)):
        for off, col in ((5, (40, 10, 14, 200)), (0, (196, 154, 84, 255))):
            [d.polygon([(a, b + off) for a, b in q], fill=col) for q in crownshape(cx * N, cy * N, s)]; d.line([cx * N - s, cy * N + .62 * s + off, cx * N + s, cy * N + .62 * s + off], fill=col, width=9)
    for cx, cy in ((.75, .25), (.25, .75)):
        for off, col in ((4, (46, 12, 16, 160)), (0, (166, 92, 62, 210))):
            for a in range(4): t = a * TAU / 4; d.polygon([(cx * N, cy * N + off), (cx * N + s * .9 * math.cos(t - .35), cy * N + off + s * .9 * math.sin(t - .35)), (cx * N + s * 1.35 * math.cos(t), cy * N + off + s * 1.35 * math.sin(t)), (cx * N + s * .9 * math.cos(t + .35), cy * N + off + s * .9 * math.sin(t + .35))], fill=col)
    im = strokes(np.array(P, float), 2200, 40, 6, 88, .10, 962, 90); k = np.clip((fbm(N, N, 5, 5, 963) - .56) / .1, 0, 1)[..., None]; im = im * (1 - .35 * k) + hexc('#8a6a5e') * .35 * k; g = im.mean(2, keepdims=True); return (g + (im - g) * .80) * .82
def c_snowfur():
    """Long white fur with grey roots, in wet points."""
    im = ramp(.40 + .8 * (fbm(N, N, 5, 4, 971) - .5), ['#7d7f86', '#a6a8ad', '#cfd0d2', '#eceae6']); im = strokes(im, 3400, 34, 7, lambda x, y: 84 + 20 * math.sin(x / 50), .15, 972, 150); P = pil(im); d = ImageDraw.Draw(P, 'RGBA'); r = np.random.default_rng(97)
    for _ in range(230):
        x, y = r.uniform(0, N, 2); L, w = r.uniform(34, 80), r.uniform(7, 14); b = r.uniform(-12, 12); c = int(r.uniform(206, 250)); rep(lambda ox, oy: (d.polygon([(x + ox - w, y + oy), (x + ox + w, y + oy), (x + ox + b + 3, y + oy + L + 6)], fill=(70, 72, 84, 70)), d.polygon([(x + ox - w * .8, y + oy), (x + ox + w * .8, y + oy), (x + ox + b, y + oy + L)], fill=(c, c, c - 4, 150)))) if (y + L > N or y < 10 or x < 20 or x > N - 20) else (d.polygon([(x - w, y), (x + w, y), (x + b + 3, y + L + 6)], fill=(70, 72, 84, 70)), d.polygon([(x - w * .8, y), (x + w * .8, y), (x + b, y + L)], fill=(c, c, c - 4, 150)))
    return np.array(P, float)
def c_bark():
    g = fbm(N, N, 16, 3, 981); h = np.abs(np.sin((X * 9 + 1.6 * fbm(N, N, 4, 2, 982)) * TAU / 2)); im = ramp(.15 + .55 * h ** .6 + .4 * (g - .5), ['#33291f', '#5c4a38', '#87725a', '#b19c80']); im = strokes(im, 2000, 70, 6, 89, .10, 983, 120); w = np.clip((fbm(N, N, 4, 5, 984) - .58) / .08, 0, 1)[..., None] * .5; return im * (1 - w) + np.array([224., 234, 240]) * w
NEW = {k: globals()['c_' + k] for k in ('frost', 'glacier', 'rime', 'gilt', 'blackplate', 'royal', 'snowfur', 'bark')}
def own(name):
    n = 256; x, y = grid(n, n); a, b = (x - .5) * 2, (y - .5) * 2; r = np.hypot(a, b)
    if name == 'eye-ice': im = ramp(np.clip(1.15 - r * .8, 0, 1), ['#3f7fa8', '#8fd6f2', '#f2fdff']); p = np.clip((.15 - r) / .05, 0, 1)[..., None]; im = im * (1 - p * .6) + hexc('#1d4258') * p * .6; return np.dstack([im, 110 + 120 * np.clip((.62 - r) / .2, 0, 1)])
    if name == 'plate':                                                        # a painted dinner plate seen from above
        im = ramp(.75 + .3 * (fbm(n, n, 3, 3, 5) - .5), ['#a9a69c', '#d3d0c4', '#efece0']); g = lambda r0, w: np.clip(1 - np.abs(r - r0) / w, 0, 1)[..., None]; q = g(.84, .05); im = im * (1 - q) + hexc('#3f5d86') * q; im = light(im, 1 - .25 * g(.62, .05)[..., 0]); t = np.arctan2(b, a); k = (g(.73, .05)[..., 0] * (np.sin(t * 12) > .2))[..., None]; im = im * (1 - k) + hexc('#5a79a0') * k; return np.dstack([im, np.zeros((n, n))])
    if name == 'd-crown':
        im = light(np.zeros((n, n, 3)) + hexc('#5b2226'), .85 + .3 * fbm(n, n, 3, 3, 9)); P = pil(im); d = ImageDraw.Draw(P)
        for off, col in ((5, (34, 12, 14)), (0, (214, 172, 96))): [d.polygon([(u, v + off) for u, v in q], fill=col) for q in crownshape(128, 122, 84)]; d.rectangle([44, 170 + off, 212, 184 + off], fill=col)
        return np.dstack([strokes(np.array(P, float), 500, 16, 5, 60, .05, 3, 80, wrap=False), np.zeros((n, n))])
def layout():
    c = {}
    for i, h in enumerate(FACE): c['face-' + h] = dict(x=(i % 8) * 256, y=(i // 8) * 256, w=256, h=256)
    for i, e in enumerate(ROW64): c[e] = dict(x=i * 64, y=512, w=64, h=64)
    for i, e in enumerate(ROW128): c[e] = dict(x=i * 128, y=576, w=128, h=128)
    for i, e in enumerate(CELLS): c[e] = dict(x=(i % 8) * 256 + PADW, y=704 + (i // 8) * 256 + PADW, w=256 - 2 * PADW, h=256 - 2 * PADW)
    return dict(size=SIZE, high=HIGH, cells=c, strips={n: dict(y=1728 + i * 40, h=40, len=1.6) for i, n in enumerate(STRIPS)})
def take(g):
    """g: the names of foes_atlas.py. From here on it knows act 3's people and materials."""
    g.update(OUT=OUT, CACHE=CACHE, LAY=LAY, HIGH=HIGH); mine = {k: dict(faces.D, **v, tile=k) for k, v in WHO.items()}; g['FACES'].update(mine); faces.FACES.update(mine); g['NEW'].update(NEW)
def tile(name):
    import foes_atlas as F
    if name == 'eye-ice': return F.fit(own(name), (64, 64))
    if name in ('plate', 'd-crown'): return F.fit(own(name), (128, 128))
    return F.tile(name)
def one(name): os.makedirs(CACHE, exist_ok=True); np.save(os.path.join(CACHE, name + '.npy'), tile(name)); return name
def main(names):
    L = layout(); al = ['face-' + h for h in FACE] + ROW64 + ROW128 + CELLS + STRIPS; todo = [n for n in al if not names or n in names or not os.path.exists(os.path.join(CACHE, n + '.npy'))]
    from multiprocessing import Pool
    with Pool(8) as p: list(p.imap_unordered(one, todo))
    im = np.zeros((HIGH, SIZE, 4), 'uint8')
    for n in al:
        t = np.load(os.path.join(CACHE, n + '.npy'))
        if n in STRIPS: y = L['strips'][n]['y']; im[y:y + 40] = t
        else: c = L['cells'][n]; p = PADW if n in CELLS else 0; im[c['y'] - p:c['y'] - p + t.shape[0], c['x'] - p:c['x'] - p + t.shape[1]] = t
        m = t.reshape(-1, 4)[:, :3] / 255.; (L['strips'] if n in STRIPS else L['cells'])[n]['avg'] = [round(float(v), 4) for v in np.where(m <= .04045, m / 12.92, ((m + .055) / 1.055) ** 2.4).mean(0)]
    for kind, d in ALIAS.items():
        for a, b in d.items(): L[kind][a] = L[kind][b]
    Image.fromarray(im).save(OUT, optimize=True); json.dump(L, open(LAY, 'w', newline='\n'), indent=0); print('foes3 atlas', len(todo), 'tiles painted,', os.path.getsize(OUT) // 1024, 'KB')
if __name__ == '__main__': assert os.environ.get('FOES_ACT') == '3', 'set FOES_ACT=3'; main(sys.argv[1:])
