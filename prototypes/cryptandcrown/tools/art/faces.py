"""The ten faces: one sculpted head, pushed and pulled by numbers, and the paint that goes on it.

`skull(u, v, F)` is used twice: for the model's points and for every pixel of the painted face, so paint and shape always line up.
F = the person's entry in FACES. s = height on the face (0 = chin, 1 = top of the head), x = metres sideways.
"""
import math
import numpy as np
from form import table, smooth, lin

CHIN, HH = 1.632, .348                                               # metres: chin height, chin to top
TH = [0, 4, 8, 12.5, 17.5, 23, 29, 36, 45, 58, 76, 100, 128, 156, 180]
_u = table([(0, 0), (44, .46), (100, .86), (180, 1)])
def u_of(th): th = np.asarray(th, float); return .5 + np.sign(th) * .5 * _u(np.abs(th))[..., 0]
_tt = np.linspace(-180, 180, 1441); _uu = None
def th_of(u):
    global _uu
    if _uu is None: _uu = u_of(_tt)
    return np.interp(u, _uu, _tt)
V0 = .07                                                             # the part of the picture that is under the jaw
W = table([(0, .050), (.05, .067), (.12, .082), (.22, .096), (.36, .107), (.5, .113), (.62, .117), (.75, .114), (.86, .096), (.94, .066), (.985, .032), (1, 0)])
Fd = table([(0, .098), (.05, .108), (.12, .110), (.22, .111), (.36, .114), (.5, .115), (.62, .121), (.74, .114), (.86, .088), (.94, .057), (.985, .028), (1, 0)])
Bk = table([(0, .030), (.12, .048), (.22, .066), (.36, .106), (.5, .132), (.65, .138), (.78, .127), (.88, .099), (.95, .062), (.985, .032), (1, 0)])

D = dict(jaw=1.0, chin=1.0, cheek=1.0, hollow=0., brow=1.0, nose=1.0, nosew=1.0, hook=0., lips=1.0, mouthw=1.0, smile=.25, eye=1.0, slant=.10, lid=0., long=1.0, wide=1.0, age=0., eyex=.0465, full=0.,
         skin='#c98d62', blush='#c0503c', lip='#a04a40', browc='#241812', browt=1.0, browa=0., iris='eye-brown', shadow='#3a2018', liner=.6, stubble=None, freckles=0, scar=None, crow=0, lipa=.42, shave=0)
FACES = {
 'ysra':   dict(lipa=.78, jaw=.88, chin=.92, brow=.55, nose=.92, nosew=.92, hook=.15, lips=1.30, mouthw=.95, smile=.5, eye=1.08, slant=.28, skin='#a8683f', blush='#a83c2c', lip='#96362f', browc='#150d0b', browt=1.05, browa=.55, iris='eye-amber', shadow='#45204a', liner=1.0),
 'osk':    dict(jaw=.95, chin=1.05, brow=1.25, nose=1.18, nosew=.95, hook=.5, lips=.75, mouthw=1.0, smile=.75, eye=1.0, slant=-.04, lid=.16, hollow=1.0, cheek=1.25, age=.8, skin='#d8b9a2', blush='#a8645c', lip='#9a6258', browc='#77726c', browt=1.15, browa=.22, iris='eye-grey', shadow='#5c4358', liner=.5, stubble='#8d8781', crow=.8, long=1.03, shave=1),
 'bram':   dict(jaw=1.10, chin=1.1, brow=1.25, nose=1.25, nosew=1.35, lips=.95, smile=.55, eye=.98, cheek=1.2, age=.45, full=.6, skin='#cf9468', blush='#c0452f', lip='#a04c3e', browc='#5a2713', browt=1.5, browa=.35, iris='eye-green', stubble='#7c3519', crow=.5, wide=1.05),
 'edda':   dict(lipa=.60, jaw=1.0, chin=1.05, brow=.8, nose=1.0, nosew=1.0, lips=1.05, smile=.2, eye=1.0, slant=.08, cheek=1.2, age=.4, skin='#e0ae8a', blush='#c8604a', lip='#a8504a', browc='#9a907e', browt=1.0, browa=.35, iris='eye-blue', shadow='#6a4238', liner=.6, scar=1, crow=.4),
 'torga':  dict(lipa=.60, jaw=1.08, chin=1.1, brow=.9, nose=1.02, nosew=1.12, lips=1.15, smile=.6, eye=1.02, slant=.05, cheek=1.2, full=.45, skin='#dfa27c', blush='#cf5a3c', lip='#b0503f', browc='#6b2e14', browt=1.3, browa=.3, iris='eye-green', liner=.5, freckles=1, wide=1.03),
 'finn':   dict(jaw=.94, chin=.98, brow=.8, nose=1.0, nosew=1.35, lips=1.45, smile=.5, eye=1.08, slant=.12, skin='#6d4128', blush='#7c2c1e', lip='#7a3c34', browc='#140c09', browt=1.2, browa=.05, iris='eye-hazel', shadow='#2c1410', liner=.5),
 'mirel':  dict(lipa=.78, jaw=.86, chin=.86, brow=.45, nose=.82, nosew=.9, lips=1.1, mouthw=.92, smile=.95, eye=1.15, slant=.22, full=.35, skin='#c49566', blush='#c4523e', lip='#a5433e', browc='#1c1310', browt=1.0, browa=.35, iris='eye-hazel', shadow='#4a2a30', liner=.9),
 'joren':  dict(jaw=1.0, chin=1.0, brow=1.1, nose=1.1, nosew=1.1, lips=.8, smile=.45, eye=.92, slant=-.05, lid=.32, hollow=.4, cheek=1.2, age=1.0, skin='#d3a377', blush='#b85a44', lip='#a0584a', browc='#e4dfd4', browt=1.25, browa=.12, iris='eye-brown', crow=1),
 'petra':  dict(lipa=.60, jaw=1.10, chin=.9, brow=.7, nose=1.05, nosew=1.25, lips=1.0, smile=.8, eye=1.02, slant=-.02, cheek=1.35, full=1.2, age=.7, skin='#dba383', blush='#d0523c', lip='#b04c44', browc='#6e665e', browt=1.1, browa=.25, iris='eye-blue', crow=.9, wide=1.07),
 'cassian': dict(jaw=.98, chin=1.05, brow=.9, nose=1.05, nosew=1.2, lips=1.25, smile=.2, eye=1.0, slant=.18, lid=.12, cheek=1.25, hollow=.35, skin='#4a2a1e', blush='#5a1f1a', lip='#5f2c2a', browc='#0c0807', browt=1.05, browa=.45, iris='eye-red', shadow='#1e0c14', liner=.9, long=1.02),
 'plain':  dict(),
}
FACES = {k: dict(D, **v) for k, v in FACES.items()}
for _k, _f in FACES.items(): _f['tile'] = 'ysra' if _k == 'plain' else _k
SE, SN, SM, SB = .478, .330, .203, .583                              # eyes, nose tip, mouth, brows

def g(x, c, w): return np.exp(-((x - c) / w) ** 2)
def sculpt(x, s, F):
    """How far the face stands out (metres) at x, s."""
    ax = np.abs(x); ex = F['eyex']; d = 0
    se = SE + F['slant'] * .6 * (ax - ex)
    d = d + .0075 * F['brow'] * g(s, SB - .012, .045) * g(ax, .040, .034) - .002 * g(s, SB + .09, .05)
    d = d - .0185 * g(s, se, .060) * g(ax, ex, .0255)                                                     # eye sockets
    br = smooth(s, SN - .050, SN - .004) * (1 - smooth(s, .50, .635)); rise = .0080 + .0185 * (1 - smooth(s, SN, .575)) ** 1.05; rise = rise + F['hook'] * .0055 * g(s, .44, .05)
    d = d + F['nose'] * br * rise * np.exp(-(ax / (F['nosew'] * (.0088 + .0062 * (1 - smooth(s, SN, .50))))) ** 2.4)
    d = d + F['nose'] * (.0060 * g(s, SN - .004, .036) * np.exp(-(ax / (.0135 * F['nosew'])) ** 2.2) + .0115 * g(s, SN - .020, .028) * g(ax, .0175 * F['nosew'], .0078))      # tip and wings
    sm = SM + F['smile'] * .55 * np.maximum(0, ax - .012) ; mw = .0275 * F['mouthw']
    d = d + .0085 * g(s, SM + .01, .085) * g(ax, 0, .042)                                                  # the round of the mouth
    env = np.exp(-(ax / mw) ** 4)
    d = d + F['lips'] * env * (.0052 * g(s, sm + .026, .017) * (1 - .22 * g(ax, 0, .006)) + .0062 * g(s, sm - .030, .019) * np.exp(-(ax / (mw * .8)) ** 4)) - .0060 * np.exp(-(ax / (mw * 1.08)) ** 6) * g(s, sm, .0085)
    d = d - .0045 * g(s, SM - .078, .024) * g(ax, 0, .024) + .0090 * F['chin'] * g(s, .050, .060) * g(ax, 0, .027)
    d = d - .0030 * g(ax, mw * 1.20, .007) * g(s, sm + .004, .030)                                         # corners of the mouth
    d = d + .0060 * F['cheek'] * g(s, .375, .065) * g(ax, .064, .022) + .008 * F['full'] * g(s, .30, .10) * g(ax, .062, .030) - .0115 * F['hollow'] * g(s, .225, .065) * g(ax, .066, .020)
    d = d - (.0016 + .0026 * F['age']) * np.exp(-((ax - (.0235 + .20 * np.clip(SN - s, 0, .15))) / .0050) ** 2) * smooth(s, SM - .03, SM + .02) * (1 - smooth(s, SN - .01, SN + .02))
    if F['age']: d = d - .0016 * F['age'] * (g(s, .662, .009) + g(s, .705, .008)) * np.exp(-(ax / .055) ** 4) - .0022 * F['age'] * g(s, se - .083 + .25 * np.abs(ax - ex), .014) * g(ax, ex, .018)
    return d
def skull(u, v, F, full=True):
    """Places on the head for picture places u, v (arrays of one shape) -> points, x, s."""
    th = np.radians(th_of(u)); s0 = np.clip((np.asarray(v, float) - V0) / (1 - V0), 0, 1); t = np.abs(np.degrees(th)); r = .215 * smooth(t, 30, 92) * (1 - s0) ** 2.2; s = s0 + r * (1 - s0)
    w = W(s)[..., 0] * F['wide'] * (1 + (F['jaw'] - 1) * (1 - smooth(s, .12, .46))); c, sn = np.cos(th), np.sin(th); dpt = np.where(c > 0, Fd(s)[..., 0], Bk(s)[..., 0]); e = 2.25; k = 1 / (np.abs(c) ** e + np.abs(sn) ** e) ** (1 / e)
    x = sn * k * w; y = -c * k * dpt; fr = smooth(c, .05, .45); dd = sculpt(x, s, F) * fr if full else 0; und = 1 - smooth(v, 0, V0)                    # below: in under the jaw, to the neck
    P = np.stack([x, y - dd, CHIN + s * HH * F['long'] - (F['long'] - 1) * HH * .5], -1); q = np.stack([sn * .046, -c * .046 + .018, CHIN + .020 + (s - 0) * HH * .86], -1); P = P * (1 - und[..., None]) + q * und[..., None]; return P, x, s
def eye_at(F, sd):
    """Middle of an eyeball and its size."""
    r = .0208 * F['eye']; ex = F['eyex']; w, f = W(SE)[0] * F['wide'], Fd(SE)[0]; y = -f * (1 - (ex / w) ** 2.25) ** (1 / 2.25); return np.array([sd * ex, y + r * .90 - .0005, CHIN + SE * HH]), r

# ---------------------------------------------------------------- paint
def paint(F, n, noise):
    """The painted face: n x n picture (0..255 numbers), `noise(seed, size)` gives soft blotches 0..1."""
    U, Vv = np.meshgrid((np.arange(n) + .5) / n, 1 - (np.arange(n) + .5) / n); P, x, s = skull(U, Vv, F); ax = np.abs(x); base = np.array([int(F['skin'][i:i + 2], 16) for i in (1, 3, 5)], float); img = np.ones((n, n, 3)) * base; fr = smooth(np.cos(np.radians(th_of(U))), .1, .5)
    hx = lambda c: np.array([int(c[i:i + 2], 16) for i in (1, 3, 5)], float)
    def lay(c, a): nonlocal img; a = np.clip(a, 0, 1)[..., None]; img = img * (1 - a) + (hx(c) if isinstance(c, str) else np.array(c)) * a
    dark = base * np.array([.52, .42, .44]); light = np.minimum(255, base * np.array([1.16, 1.14, 1.08]) + 10); warm = base * np.array([1.02, .80, .74])
    lay(warm, .45 * (noise(3, 5) - .25)); lay(light, .35 * (noise(4, 4) - .35))
    # the sculpture's own light: normals of the shape, lit from above
    du = np.gradient(P, axis=1); dv = -np.gradient(P, axis=0); N = np.cross(du, dv); N /= np.linalg.norm(N, axis=2, keepdims=True) + 1e-12; lit = N @ np.array([0, -.55, .83]); flat = np.stack([x * 1.0, P[..., 1], np.zeros_like(x)], -1); flat /= np.linalg.norm(flat, axis=2, keepdims=True) + 1e-9; k = lit - flat @ np.array([0, -.55, .83]); k = np.clip(k, -.9, .6) * fr
    lay(dark, np.clip(-k, 0, 1) * .62 * (1 - .6 * g(s, SN - .045, .035) * g(ax, 0, .032))); lay(light, np.clip(k, 0, 1) * .50)
    se = SE + F['slant'] * .6 * (ax - F['eyex'])
    lay(F['blush'], .34 * g(s, .35, .075) * g(ax, .062, .026) * fr + .22 * g(s, SN, .04) * g(ax, 0, .016)); lay(dark, .30 * g(s, .03, .05) * fr * (1 - g(ax, 0, .02)))
    lay(F['shadow'], .62 * fr * np.exp(-((ax - F['eyex']) / .027) ** 4) * g(s, se + .028, .052)); lay(dark, .35 * fr * g(s, se - .060, .022) * g(ax, F['eyex'], .020)); lay(light, .40 * fr * g(s, .415, .022) * g(ax, .058, .016)); lay(light, .30 * fr * g(ax, 0, .0045) * smooth(s, .33, .36) * (1 - smooth(s, .50, .55)))
    sm = SM + F['smile'] * .55 * np.maximum(0, ax - .012); mw = .0275 * F['mouthw']; L = F['lips']; env = smooth(1 - ax / (mw * 1.02), 0, .32)
    up = smooth(s, sm - .002, sm + .003) * (1 - smooth(s, sm + .030 * (.5 + .5 * L) * env ** .6 - .002, sm + .036 * (.5 + .5 * L) * env ** .6 + .004)) * (env > 0); lo = (1 - smooth(s, sm - .003, sm + .002)) * smooth(s, sm - .047 * (.5 + .5 * L) * env ** .6 - .004, sm - .040 * (.5 + .5 * L) * env ** .6 + .003) * (env > 0)
    lay(F['lip'], F['lipa'] * np.maximum(up, lo) * fr); lay(hx(F['lip']) * .62, .5 * F['lipa'] * up * fr); lay(np.minimum(255, hx(F['lip']) * 1.35 + 22), .55 * lo * F['lipa'] * g(s, sm - .024, .010) * g(ax, 0, .014)); lay(dark * .42, .95 * g(s, sm, .0070) * np.exp(-(ax / (mw * 1.06)) ** 8) * fr)
    lay(dark * .7, .55 * g(ax, mw * 1.10, .0035) * g(s, sm + .004, .012)); lay(dark * .55, .80 * g(s, SN - .046, .012) * g(ax, .0105 * F['nosew'], .0052) * fr)                                      # nostrils
    if F['stubble']: st = smooth(ax, .010, .03) * (1 - smooth(s, .24, .36)) + g(s, SM + .075, .030) * np.exp(-(ax / .034) ** 4) + g(s, .04, .09) * .9; lay(F['stubble'], .42 * np.clip(st, 0, 1) * smooth(np.cos(np.radians(th_of(U))), -.25, .1) * (.6 + .6 * noise(9, 60)) * (1 - np.maximum(up, lo)))
    # brows: many short hairs are drawn by the atlas painter over this soft shape
    bs = SB + .010 + F['browa'] * .55 * (ax - .030) - 5.5 * np.maximum(0, ax - .050) ** 1.4; bw = .0155 * F['browt'] * (1 - .55 * smooth(ax, .030, .072)); lay(F['browc'], .88 * fr * np.exp(-((s - bs) / bw) ** 4) * smooth(ax, .0125, .020) * (1 - smooth(ax, .066, .076)))
    if F['freckles']:
        r = np.random.default_rng(5)
        for _ in range(95):
            fx, fs, fz = r.normal(0, .036), r.normal(.385, .055), r.uniform(.0009, .0019)
            if abs(fx) > .012 or fs > .33: lay('#a3552f', r.uniform(.35, .7) * np.exp(-(((x - fx) ** 2 + ((s - fs) * HH) ** 2) / fz ** 2) ** 1.5) * fr)
    if F['scar']: t = (s - .40) / .14; q = (x - (.060 + .014 * t)); m = (np.abs(t) < 1); lay('#c87a68', .8 * np.exp(-(q / .0034) ** 2) * m * (1 - t ** 4)); lay('#f3cfb8', .9 * np.exp(-((q + .0006) / .0014) ** 2) * m * (1 - t ** 4))
    if F['crow']: [lay(dark, .38 * F['crow'] * np.exp(-((s - se - a * (ax - .068) * 1.6) / .0045) ** 2) * smooth(ax, .070, .073) * (1 - smooth(ax, .080, .090)) * fr) for a in (-1.6, 0, 1.6)]
    if F['shave']: t = np.abs(th_of(U)); lay('#7d7873', F['shave'] * .55 * smooth(s, .50, .60) * smooth(t, 62, 74) * (.65 + .6 * noise(21, 70)))
    und = 1 - smooth(Vv, 0, V0 * 1.5); lay(dark, .30 * und * smooth(Vv, .01, .05)); return img, (x, s, fr)
