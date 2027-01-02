"""Act 2's own pictures for foes-atlas.png: the faces of the fen and what grows, crusts and rots there. Used by foes_atlas.py (they fill the rows below y = 2048)."""
import math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
import atlas_heroes as A
from atlas_heroes import N, X, Y, TAU, fbm, ramp, light, strokes, pil, hexc
WHO = {
 'drowned':    dict(jaw=1.10, chin=.9, brow=1.1, nose=.95, nosew=1.25, lips=1.1, mouthw=1.1, smile=-.5, eye=1.10, lid=.12, hollow=.5, cheek=1.0, full=1.3, age=.8, skin='#74826f', blush='#566a60', lip='#4b5653', browc='#3c4438', browt=.8, browa=-.35, iris='eye-dead', shadow='#33474c', liner=.45, lipa=.75, wide=1.07, crow=.5),
 'drownedb':   dict(jaw=.96, chin=.9, brow=.7, nose=.85, nosew=1.0, lips=1.05, smile=-.35, eye=1.18, lid=.04, hollow=.7, cheek=1.2, full=.8, age=.45, skin='#808d7e', blush='#627470', lip='#535f64', browc='#3a3f38', browt=.7, browa=-.5, iris='eye-dead', shadow='#3a4c5c', liner=.6, lipa=.8),
 'drownedc':   dict(jaw=1.14, chin=1.1, brow=1.4, nose=1.25, nosew=1.35, lips=.7, smile=-.5, eye=.98, lid=.2, hollow=1.2, cheek=1.3, age=1.15, skin='#6d7a63', blush='#635c48', lip='#566058', browc='#a7ab98', browt=1.4, browa=-.1, iris='eye-dead', shadow='#2f413c', liner=.45, lipa=.6, wide=1.05, crow=.9),
 'spearer':    dict(jaw=.92, chin=1.05, brow=1.35, nose=1.2, nosew=.95, hook=.5, lips=.5, smile=-.45, eye=1.02, lid=.10, hollow=1.8, cheek=1.5, age=1.1, skin='#717e65', blush='#5d5842', lip='#5b5f54', browc='#3b3a2c', browt=1.0, browa=.35, iris='eye-dead', shadow='#28382f', liner=.45, lipa=.55, long=1.06, crow=.7),
 'ferryman':   dict(jaw=.96, chin=1.1, brow=1.7, nose=1.15, nosew=.85, hook=.55, lips=.4, smile=-.6, eye=1.14, lid=.05, hollow=2.2, cheek=1.7, age=1.5, skin='#65715f', blush='#4d5344', lip='#454d48', browc='#5d6a50', browt=1.3, browa=.35, iris='eye-dead', shadow='#182420', liner=.5, lipa=.6, long=1.10, crow=1),
 'ferrywoman': dict(lipa=.5, jaw=1.14, chin=1.12, brow=1.0, nose=1.15, nosew=1.35, lips=.95, smile=.25, eye=.98, slant=.02, lid=.14, full=.7, cheek=1.25, age=.85, skin='#b47e5c', blush='#c0553c', lip='#9a4c40', browc='#8d8579', browt=1.25, browa=.2, iris='eye-grey', shadow='#4f3a34', scar=1, crow=.9, wide=1.07, liner=.4),
 'eelsmith':   dict(jaw=1.10, chin=1.1, brow=1.25, nose=1.2, nosew=1.4, lips=1.0, smile=.3, eye=.96, lid=.10, cheek=1.2, age=.6, full=.3, skin='#8a5638', blush='#99402a', lip='#7c4438', browc='#1c1410', browt=1.4, browa=.25, iris='eye-hazel', shadow='#33201a', stubble='#241811', wide=1.05),
 'peddler':    dict(lipa=.5, jaw=.94, chin=1.0, brow=.85, nose=1.3, nosew=1.1, hook=.4, lips=.85, smile=.95, eye=1.02, slant=.04, lid=.12, hollow=.9, cheek=1.35, age=.95, skin='#c0967a', blush='#cb5f45', lip='#a4544a', browc='#a59a88', browt=1.3, browa=-.05, iris='eye-blue', crow=1, long=1.03, liner=.4),
 'fishfolk1':  dict(jaw=1.04, chin=1.0, brow=1.0, nose=1.1, nosew=1.25, lips=1.0, smile=.35, eye=1.0, full=.3, age=.5, cheek=1.2, skin='#a8714f', blush='#bb5037', lip='#96493d', browc='#2c1d14', browt=1.25, browa=.1, iris='eye-green', stubble='#3c2a1e', crow=.5),
 'fishfolk2':  dict(lipa=.55, jaw=.95, chin=.95, brow=.6, nose=1.0, nosew=1.1, lips=1.1, smile=.45, eye=1.06, slant=.06, full=.5, age=.35, skin='#bf9378', blush='#cc5d47', lip='#ac5148', browc='#8c4a22', browt=1.0, browa=.1, iris='eye-blue', freckles=1, liner=.5),
}
CELLS = ['weed', 'wicker', 'oilskin', 'wart', 'leechskin', 'mussels', 'mud', 'planks', 'net', 'divecopper', 'reeds', 'soaked', 'wing', 'eel']
def rep(d, fn, pad=70):
    """Draw once for each neighbour, so that the picture joins itself."""
    for ox in (-N, 0, N):
        for oy in (-N, 0, N): fn(ox, oy)
def c_weed():
    """Long wet ribbons of water weed, hanging."""
    im = ramp(.3 + .5 * fbm(N, N, 6, 2, 701), ['#1d2f20', '#2c4a2a', '#3d6332']); P = pil(im); d = ImageDraw.Draw(P, 'RGBA'); r = np.random.default_rng(71)
    for i in range(95):
        x, y0, w = r.uniform(0, N), r.uniform(0, N), r.uniform(7, 17); L = r.uniform(180, 420); ph, am = r.uniform(0, 6), r.uniform(5, 16); c = [(84, 108, 58), (112, 132, 70), (66, 90, 52), (140, 142, 82), (76, 100, 68)][i % 5]
        for ox in (-N, 0, N):
            for oy in (-N, 0): Q = [(x + ox + am * math.sin(ph + t * 5), y0 + oy + L * t) for t in np.linspace(0, 1, 14)]; d.line([(a + 3, b + 4) for a, b in Q], fill=(12, 26, 16, 120), width=int(w * 1.1)); d.line(Q, fill=(*c, 235), width=int(w), joint='curve'); d.line([(a - w * .22, b) for a, b in Q], fill=(min(255, c[0] + 62), min(255, c[1] + 62), c[2] + 40, 130), width=max(2, int(w * .22)))
    for _ in range(46):
        x, y = r.uniform(0, N, 2); s = r.uniform(5, 10); rep(d, lambda ox, oy: (d.ellipse([x + ox - s, y + oy - s, x + ox + s, y + oy + s], fill=(150, 156, 66, 230)), d.ellipse([x + ox - s * .5, y + oy - s * .6, x + ox + s * .1, y + oy], fill=(222, 232, 150, 220))))
    return np.array(P, float)
def c_wicker():
    k = 16; gx, gy = X * k, Y * k * 1.5; ix, iy = np.floor(gx), np.floor(gy); over = (ix + iy) % 2; fx, fy = gx - ix - .5, gy - iy - .5; h = np.where(over > 0, np.cos(fy * math.pi) * (.75 + .25 * np.cos(fx * math.pi)), .78 * np.cos(fx * math.pi) * (.7 + .3 * np.cos(fy * math.pi))); v = (np.sin(ix * 12.9 + iy * 78.2) * 43758.5) % 1
    im = light(ramp(.25 + .55 * v + .3 * (fbm(N, N, 4, 4, 711) - .5), ['#8a7556', '#b59c72', '#d8c394', '#efe0b8']), .30 + .80 * h); return strokes(im, 1500, 20, 4, lambda x, y: 0, .05, 712, 70)
def c_oilskin():
    """Waxed cloth: broad soft creases, cracks in the wax, a few wet lights."""
    f = fbm(N, N, 3, 2, 721); g = fbm(N, N, 7, 4, 722); cr = np.abs(fbm(N, N, 5, 3, 725) - .5); im = ramp(.45 + .9 * (f - .5) + .5 * (g - .5), ['#8b857c', '#b3ab9d', '#d0c8b8', '#ebe4d4']); im = strokes(im, 1500, 70, 12, lambda x, y: 82 + 12 * math.sin(x / 60), .06, 723, 80); im = light(im, 1 - .22 * np.clip(1 - cr / .018, 0, 1) + .16 * np.clip(1 - np.abs(cr - .030) / .014, 0, 1)); q = np.clip((fbm(N, N, 10, 3, 726) - .66) / .05, 0, 1)[..., None]; return im * (1 - .34 * q) + 255 * .34 * q
def bumps(im, n, lo, hi, seed, dark, lit, core=None):
    P = pil(im); d = ImageDraw.Draw(P, 'RGBA'); r = np.random.default_rng(seed)
    for i in range(n):
        x, y = r.uniform(0, N, 2); s = r.uniform(lo, hi) * (1 if i % 7 else 1.5)
        def one(ox, oy, x=x, y=y, s=s):
            a, b = x + ox, y + oy
            if not -40 < a < N + 40 or not -40 < b < N + 40: return
            d.ellipse([a - s * 1.15, b - s * .9, a + s * 1.15, b + s * 1.35], fill=dark); d.ellipse([a - s, b - s, a + s, b + s * .95], fill=core or (190, 184, 160, 255)); d.ellipse([a - s * .62, b - s * .72, a + s * .30, b + s * .05], fill=lit)
        rep(d, one)
    return np.array(P, float)
def c_wart():
    im = ramp(.45 + 1.1 * (fbm(N, N, 3, 3, 731) - .5), ['#86806a', '#aca48a', '#cfc6a8', '#e9e2c8']); k = np.clip((fbm(N, N, 3, 3, 733) - .53) / .05, 0, 1)[..., None]; im = im * (1 - .42 * k); im = strokes(im, 1400, 26, 10, 40, .07, 732, 90); return strokes(bumps(im, 150, 6, 15, 73, (70, 62, 44, 120), (255, 250, 222, 170), (196, 186, 152, 235)), 500, 14, 4, 20, .04, 734, 60)
def c_leechskin():
    """Glossy, ringed across, with lines of spots along it (v runs along the animal)."""
    r_ = np.abs(np.sin(Y * TAU * 9)); im = ramp(.30 + .55 * r_ ** .7 + .35 * (fbm(N, N, 4, 4, 741) - .5), ['#55554a', '#86866f', '#b3b292', '#dcdabc']); s = np.exp(-((X - .25) / .045) ** 2) + np.exp(-((X - .75) / .045) ** 2); dash = (.5 + .5 * np.sin(Y * TAU * 9)) ** .5; k = np.clip(s * dash, 0, 1)[..., None]; im = im * (1 - k) + hexc('#ffc46a') * k; w = np.exp(-((X - .40) / .030) ** 2) + np.exp(-((X - .62) / .018) ** 2); w = np.clip(w * r_ ** 2 * .85, 0, 1)[..., None]; im = im * (1 - w) + np.array([250., 255, 246]) * w; return strokes(im, 900, 20, 6, 0, .05, 742, 60)
def c_mussels():
    """A crust of blue-black mussels with pale edges, barnacles between."""
    im = ramp(fbm(N, N, 5, 5, 751), ['#20252c', '#39424a', '#566058']); P = pil(im); d = ImageDraw.Draw(P, 'RGBA'); r = np.random.default_rng(75)
    for i in range(330):
        x, y = r.uniform(0, N, 2); a = r.uniform(0, TAU); L = r.uniform(24, 40); w = L * .46; c = [(58, 72, 108), (44, 52, 80), (84, 92, 128), (70, 62, 92)][i % 4]
        def one(ox, oy):
            f = lambda u, v: (x + ox + math.cos(a) * u - math.sin(a) * v, y + oy + math.sin(a) * u + math.cos(a) * v); sh = [(L * (1 - math.cos(t)) / 2 - L / 2, w * math.sin(t) * (.35 + .65 * (1 - math.cos(t)) / 2)) for t in np.linspace(0, TAU, 16)[:-1]]; d.polygon([(p + 3, q + 5) for p, q in (f(*s) for s in sh)], fill=(10, 12, 18, 150)); d.polygon([f(*s) for s in sh], fill=(186, 196, 204, 255)); d.polygon([f(u * .88 - 1, v * .82) for u, v in sh], fill=(*c, 255)); d.line([f(-L * .36, -w * .06), f(L * .12, -w * .30), f(L * .34, -w * .24)], fill=(190, 206, 236, 210), width=3)
        rep(d, one)
    for _ in range(60):
        x, y = r.uniform(0, N, 2); s = r.uniform(6, 11); rep(d, lambda ox, oy: (d.ellipse([x + ox - s, y + oy - s, x + ox + s, y + oy + s], fill=(206, 198, 176, 255)), d.ellipse([x + ox - s * .42, y + oy - s * .42, x + ox + s * .42, y + oy + s * .42], fill=(54, 50, 48, 255))))
    return np.array(P, float)
def c_mud():
    """Wet mud: smooth lumps, sky light in the hollows, straw and gravel."""
    f = fbm(N, N, 3, 3, 761); g = np.abs(fbm(N, N, 4, 4, 762) - .5) * 2; im = ramp(.2 + .9 * (f - .25) + .25 * g, ['#4b4038', '#77685a', '#a08f7c', '#c9b9a2']); im = strokes(im, 1500, 46, 12, lambda x, y: 70 + 40 * math.sin(y / 70), .07, 763, 120); q = np.clip((fbm(N, N, 9, 9, 764) - .60) / .14, 0, 1)[..., None] ** 2; im = im * (1 - .42 * q) + hexc('#eaf2ee') * .42 * q; P = pil(im); d = ImageDraw.Draw(P, 'RGBA'); r = np.random.default_rng(76)
    for _ in range(50): x, y = r.uniform(10, N - 10, 2); a = r.uniform(0, TAU); L = r.uniform(12, 34); d.line([x, y, x + L * math.cos(a), y + L * math.sin(a)], fill=(206, 188, 128, 210), width=3)
    for _ in range(70): x, y = r.uniform(10, N - 10, 2); s = r.uniform(3, 7); d.ellipse([x - s, y - s * .8 + 2, x + s, y + s * .8 + 3], fill=(40, 34, 30, 160)); d.ellipse([x - s, y - s * .8, x + s, y + s * .8], fill=(178, 176, 164, 255))
    return np.array(P, float)
def c_planks():
    """Boat boards, clinker built: each overlaps the next, with nails and tar in the seams (boards run sideways, along u)."""
    n = 6; q = Y * n; i = np.floor(q); t = q - i; v = (np.sin(i * 91.7) * 4375.5) % 1; gr = fbm(N, N, 2, 40, 771); im = light(ramp(.30 + .4 * gr + .25 * v, ['#6b5d50', '#94836f', '#bcab92', '#ded0b6']), np.where(t < .10, 1.35, np.where(t > .88, .40, 1.05 - .20 * t))); im = strokes(im, 1700, 90, 4, 0, .08, 772, 110); P = pil(im); d = ImageDraw.Draw(P, 'RGBA')
    for j in range(n):
        for k in range(8): x, y = (k + .5) * N / 8, (j + .22) * N / n; d.ellipse([x - 5, y - 5, x + 5, y + 5], fill=(78, 48, 34, 255)); d.line([x, y + 4, x + 1, y + 30], fill=(120, 66, 40, 90), width=5)
    g = np.clip((fbm(N, N, 4, 4, 773) - .56) / .08, 0, 1)[..., None]; im = np.array(P, float); return im * (1 - .5 * g) + hexc('#7f9460') * .5 * g
def c_net():
    k = 11; a, b = ((X + Y) * k) % 1, ((X - Y) * k) % 1; e = lambda q: np.clip(1 - np.minimum(q, 1 - q) / .13, 0, 1); m = np.maximum(e(a), e(b)); kn = np.clip(e(a) * e(b) * 1.5, 0, 1); im = ramp(.3 * fbm(N, N, 4, 4, 781), ['#2b3230', '#47514c']) * (1 - m[..., None]) + ramp(.45 + .4 * fbm(N, N, 6, 6, 782), ['#8d8062', '#c0b18c', '#e6dab6']) * m[..., None]; return light(im, 1 + .35 * kn)
def c_divecopper():
    im = A.metal_(791, ['#6b4534', '#936a50', '#b48c6c', '#dcc3a2'], .55); g = np.clip((fbm(N, N, 4, 4, 792) - .55) / .09, 0, 1)[..., None]; im = im * (1 - g * .72) + ramp(fbm(N, N, 9, 9, 793), ['#47756a', '#6b9888', '#9fbfae']) * g * .72; return strokes(im, 900, 26, 8, 80, .05, 794, 80)
def c_reeds():
    """A thatch of stems and long leaves, standing (v up)."""
    im = ramp(.25 * fbm(N, N, 8, 2, 801), ['#3a3a22', '#56552e']); P = pil(im); d = ImageDraw.Draw(P, 'RGBA'); r = np.random.default_rng(80)
    for i in range(210):
        x, y0, L, w = r.uniform(0, N), r.uniform(0, N), r.uniform(170, 430), r.uniform(5, 12); s = r.normal(0, 26); c = [(214, 196, 128), (182, 168, 96), (142, 148, 78), (232, 218, 160), (160, 130, 76)][i % 5]
        for ox in (-N, 0, N):
            for oy in (-N, 0, N): a, b = (x + ox, y0 + oy), (x + ox + s, y0 + oy + L); d.line([a[0] + 4, a[1] + 2, b[0] + 4, b[1] + 2], fill=(34, 34, 18, 140), width=int(w)); d.polygon([(a[0] - w * .2, a[1]), (a[0] + w * .2, a[1]), ((a[0] + b[0]) / 2 + w * .5, (a[1] + b[1]) / 2), (b[0] + w * .4, b[1]), (b[0] - w * .4, b[1]), ((a[0] + b[0]) / 2 - w * .5, (a[1] + b[1]) / 2)], fill=(*c, 245)); d.line([a[0] - 1, a[1], b[0] - w * .2, b[1]], fill=(255, 248, 204, 90), width=2)
    return np.array(P, float)
def c_soaked():
    """Cloth full of water: uneven dye, dark runs downwards, a little weed dust, wet lights on the folds."""
    f = fbm(N, N, 9, 2, 811); g = fbm(N, N, 4, 3, 812); im = ramp(.48 + .8 * (f - .5) + .7 * (g - .5), ['#77736f', '#9c9790', '#bbb5aa', '#dcd6c9']); im = light(im, 1 + .05 * np.sin(X * TAU * 46) * np.sin(Y * TAU * 46)); im = strokes(im, 2000, 60, 9, 87, .07, 813, 90); r = np.random.default_rng(81); P = pil(im); d = ImageDraw.Draw(P, 'RGBA')
    for _ in range(34): x, y, L = r.uniform(0, N), r.uniform(0, N), r.uniform(60, 200); d.line([x, y, x + r.uniform(-8, 8), y + L], fill=(70, 62, 56, 46), width=int(r.uniform(4, 11)))
    im = np.array(P.filter(ImageFilter.GaussianBlur(1.2)), float); m = np.clip((fbm(N, N, 5, 5, 815) - .60) / .08, 0, 1)[..., None]; im = im * (1 - .30 * m) + hexc('#838d68') * .30 * m; q = np.clip((fbm(N, N, 22, 4, 814) - .68) / .05, 0, 1)[..., None]; return im * (1 - .32 * q) + np.array([242., 250, 250]) * .32 * q
def c_wing():
    im = ramp(.55 + .4 * (fbm(N, N, 3, 3, 821) - .5), ['#b9c4c0', '#dfe8e2', '#ffffff']); P = pil(im); d = ImageDraw.Draw(P, 'RGBA')
    for a in (-.5, -.25, 0, .25, .5): d.line([0, N / 2, N, N / 2 + a * N], fill=(110, 120, 110, 170), width=7)
    return np.array(P, float)
def c_eel():
    im = ramp(.35 + .8 * (fbm(N, N, 3, 6, 831) - .3), ['#7d7c74', '#a8a69a', '#cfccba', '#f0eddb']); s = np.exp(-((X - .5) / .10) ** 2)[..., None]; im = im * (1 - .7 * s) + 255 * .7 * s; return strokes(im, 1000, 50, 8, 90, .05, 832, 90)
def pale(f, mean=196):
    """Light enough to be dyed any colour (a dye can only make a picture a little lighter than it is)."""
    def g(): im = np.array(f(), float); return np.clip(im * (mean / im[..., :3].mean()), 0, 255)
    return g
NEW = {k: pale(globals()['c_' + k]) if k in ('wart', 'leechskin', 'eel', 'soaked', 'oilskin') else globals()['c_' + k] for k in CELLS}
def wet(fn, sat=.66, k=.90):
    """Less green: weed that has hung in brown water."""
    def go(): im = fn(); g = im.mean(2, keepdims=True); return (g + (im - g) * sat) * k
    return go
NEW['weed'] = wet(NEW['weed'])
