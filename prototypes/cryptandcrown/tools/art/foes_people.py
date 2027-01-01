"""Everybody with skin and clothes: the wretches of the yard first, then the hired help and the people of Stonewell.

Each builder returns a list of (Form, most triangles). The clothes come from the heroes' tailor (wear.py, gear_sets.py), on our own shops.
"""
import math
import numpy as np
import foes_shop
from hk_math import V, norm, rx, ry, rz, aim
from form import Form, lin, smooth, spline, table, lay
from foes_atlas import FACES
def ink(m, c): import body; return body.ink(m, c)
FACEKEEP = lambda p: 1 + 5 * ((p[:, 1] < -.055) & (p[:, 2] > 1.62)) + 7 * ((p[:, 1] < -.07) & (abs(p[:, 2] - 1.79) < .035))

# ---------------------------------------------------------------- the bare parts
def head(S, face, b='m', tris=1000, ears=True): m = S.B.head(FACES[face], b, ears); m.meta.update(keep=FACEKEEP, dark=.54); return (m, tris)
def hands(S, face=None, b='m', tris=420, mat='skin', col=None, off=0.):
    m = Form('hands', S.R.hand); c = ink(mat, FACES[face]['skin'] if col is None else col)
    with m.both(S.R.SWAP): S.B.hand(m, mat, c, off)
    return (m, tris)
def bare_arms(S, face, b='m', t0=.5, mat='skin', col=None, tris=130, off=0.):
    m = Form('arms', S.R.arm); c = ink(mat, FACES[face]['skin'] if col is None else col)
    with m.both(S.R.SWAP): S.B.sleeve(m, b, [t for t in (.1, .4, .7, .9, 1.05, 1.25, 1.5, 1.8, 2.08) if t >= t0], off, mat, 8, col=c)
    return (m, tris)
# ---------------------------------------------------------------- clothes
def shirt(S, b, mat, c, off=.016, rep=(4, 3), sleeves=(.0, 2.02), soff=(.016, .022), cuff=None, tris=(330, 320), n=18, rag=None, zs=None, fold=.06, seed=2, collar=None):
    """Trunk and sleeves. sleeves = (from, to) along the arm; rag = a torn end to them."""
    W, B, R = S.W, S.B, S.R; col = ink(mat, c); m = Form('shirt'); W.bodice(m, b, off, mat, col, n=n, rep=rep, **({'zs': zs} if zs else {})); o = [(m, tris[0])]
    if collar: W.collar(m, b, collar, off + .006, .022, mat, col, col * .6, n=12)
    if sleeves:
        a = Form('sleeves', R.arm); t1 = sleeves[1]; ts = np.r_[-.28, -.18, -.05, np.arange(.2, t1 - .12, .24), t1]; of = np.interp(ts, [-.28, .3, t1], [off * .5, soff[0], soff[1]]); r = np.random.default_rng(seed); tear = r.uniform(.72, 1.12, 10)
        with a.both(R.SWAP):
            G = B.sleeve(a, b, ts, of, mat, 10, (2, 3), col=col, wave=lambda i, q: 1 + fold * np.sin(q * 4 + ts[i] * 8) * min(1, .3 + ts[i]))
            if rag: e = G[-1]; d = norm(G[-1].mean(0) - G[-2].mean(0)); E = e + np.outer(rag * r.uniform(.2, 1.2, 10), d); a.grid(np.array([E, e]), mat, np.linspace(0, 2, 11), [0, .12], close=True, col=col * .8); e = E
            else: e = G[-1]
            a.grid(np.array([e.mean(0) + (G[-1] - G[-1].mean(0)) * .72 - norm(G[-1].mean(0) - G[-2].mean(0)) * .02, e]), mat, np.linspace(0, 2, 11), [0, .1], close=True, col=col * .35)
            if cuff: cm, w, cc = cuff; o1 = of[-1]; B.sleeve(a, b, [t1 + .012, t1 + .012, t1 - w, t1 - w], [o1 - .002, o1 + .008, o1 + .006, o1 - .002], cm, 10, (1, 1), col=ink(cm, cc), **({'u': np.linspace(0, .3, 11)} if cm in lay()['strips'] else {}))
        o.append((a, tris[1]))
    return o
def skirt(S, b, mat, c, low=.55, hem=(.27, .25), gap=(0, 0), k=9, amp=.12, off=.022, rag=None, trim=None, tcol=None, tris=420, na=24, nt=6, top=1.10, name='skirt', rep=(5, 3), dark=.72, mid=0., cmap=None, tw=.05, lining=None, seed=7, back=0.):
    W, R = S.W, S.R; m = Form(name, R.skirt); col = ink(mat, c); T = W.on_skirt(b, off, top, low, hem, gap, k, amp, rag=W.ragged(seed, na, rag) if rag else None, mid=mid, back=back); close = gap == (0, 0); W.cloth(m, T, mat, na, nt, W.grad(col, col * dark, nt + 1), lining=(mat, col * .4) if lining is None else lining, rep=rep, close=close, lrows=2)
    if trim:
        h = tw / (top - low); W.band(m, T, 1 - h * 1.2, 1 - h * .2, trim, na, None if tcol is None else ink(trim, tcol), close=close)
        if not close: [W.line(m, T, [(x, t) for t in np.linspace(0, 1, 9)], .028, trim, None if tcol is None else ink(trim, tcol), lift=.003) for x in (.008, .992)]
    return (m, tris)
def trousers(S, b, mat, c, to=.12, off=.010, tris=200, rag=0., seed=4):
    m = Form('trousers', S.R.leg); col = ink(mat, c); r = np.random.default_rng(seed)
    with m.both(S.R.SWAP):
        zs = np.linspace(.99, to, 9); G = S.B.legtube(m, b, zs, off + .006 * np.sin(np.arange(9) * 2.1), mat, 10, (2, 4), col=col, wave=lambda i, a: 1 + .05 * np.sin(a * 3 + i * 1.7)); e = G[0]
        if rag: E = e - np.outer(rag * r.uniform(.1, 1.2, 10), (0, 0, 1)); m.grid(np.array([E, e]), mat, np.linspace(0, 2, 11), [0, .1], close=True, col=col * .8); m.grid(np.array([e + (e.mean(0) - e) * .3, E]), mat, np.linspace(0, 2, 11), [0, .1], close=True, col=col * .35)
    return (m, tris)
def bare_feet(S, face, tris=200, mat='skin', col=None):
    m = Form('feet', S.R.leg); c = ink(mat, FACES[face]['skin'] if col is None else col)
    with m.both(S.R.SWAP): S.B.foot(m, [(z, h - .004, t + .004, w - .004) for z, h, t, w in S.B.FOOT], mat, 12, col=c); S.B.legtube(m, 'm', [.10, .16, .24, .32, .42], -.002, mat, 8, (1, 1), col=c); [m.tube([(.105 + .021 * i, -.170 + .006 * abs(i - 1), .038), (.104 + .022 * i, -.212 + .010 * abs(i - 1), .018)], [.015, .009], mat, 5, (.3, .3), col=c * .97) for i in range(4)]
    return (m, tris)
def shoes(S, b, c='#4a3424', top=.20, tris=260, mat='leather', cuff=None, off=.014, toe=None, sole='#2a1e18', shaft=None, rag=0):
    m = Form('boots', S.R.leg); S.W.boots(m, b, top, mat, c, sole, off, cuff=cuff, toe=toe, shaft=shaft or (3 if top < .3 else 5), n=12); return (m, tris)
def belt(S, b, c='#4b3322', z=1.095, h=.055, off=.036, buckle='gold', strap='strap', tris=150, sag=0., bw=.06):
    W, R = S.W, S.R; m = Form('belt'); T = W.belt(m, b, z, h, off, strap, ink(strap, c), n=20, sag=sag); S.beltS = T
    if buckle:
        with m.on(R.mixed('hips', 'spine', .4)), S.G.front(m, T): W.buckle(m, bw, h * 1.15, buckle, t=.007)
    return (m, tris)
def wraps(S, b, ts, c='#a89a78', off=.005, tris=150, name='wraps', mat='bandage'):
    """Bandages wound round both arms."""
    m = Form(name, S.R.arm); col = ink(mat, c)
    with m.both(S.R.SWAP): [S.B.sleeve(m, b, [t + .13, t + .12, t, t - .01], [off - .004, off + .004, off + .006, off - .003], mat, 9, (1, 1), col=col * (1 - .08 * (i % 2)), u=np.linspace(0, .3, 10)) for i, t in enumerate(ts)]
    return (m, tris)
def hair(S, face, fn, tris=520):
    """fn(m, F, H, O) works in head space."""
    m = Form('hair', S.R.sides(lambda P, s, S_: S.R.torso(P)))
    with S.B.headspace(m): fn(m, FACES[face], S.H, S.O)
    m.meta['dark'] = .5; return (m, tris)

# ================================================================ the wretches
def wisps(c, n=14, seed=4, s0=.62, long=.05, line=None, w=.040):
    col = ink('hair', c)
    def f(m, F, H, O):
        if line: H.cap(m, F, line, .010, col, 20, 5, rep=(6, 1))
        r = np.random.default_rng(seed)
        for i in range(n): th = -172 + 344 * (i + .5) / n; th = th if abs(th) > 50 else math.copysign(50 + abs(th) * .6, th); s = s0 + r.uniform(-.05, .22); H.lock(m, H.sweep(F, (th, s), (th * 1.03 + r.uniform(-9, 9), long + r.uniform(-.06, .06)), 5, (.004, .026), .016), w * r.uniform(.7, 1.15), .010, col * r.uniform(.8, 1.2), soft=6, n=5)
    return f
def wretch(S):
    """Buried in his nightshirt: grey-green skin, rope belt, bare feet, arms out."""
    return [head(S, 'wretch', tris=980), hands(S, 'wretch', mat='skin'), bare_arms(S, 'wretch', t0=.4), bare_feet(S, 'wretch')] + shirt(S, 'm', 'grave', '#8a8468', .018, sleeves=(0, 1.05), rag=.10, soff=(.022, .034)) + [skirt(S, 'm', 'grave', '#8a8468', .46, (.27, .25), k=7, amp=.14, rag=.13, tris=430), belt(S, 'm', '#86744a', strap='rope', buckle=None, h=.040, off=.030, tris=90, sag=.02), wraps(S, 'm', (1.62, 1.44), '#b3a888'), rope_end(S), hair(S, 'wretch', wisps('#5d5a48', 15, 4, .60, .06), 430)]
def rope_end(S, c='#86744a'):
    m = Form('ropeend', S.R.skirt); T = S.W.on_skirt('m', .05, 1.10, .46, (.27, .25), k=7, amp=.05); col = ink('rope', c)
    with m.on(S.R.skirt):
        for a, L in ((.03, .42), (.05, .30)): P = T(np.linspace(a * .6, a * 1.4, 6), np.linspace(.02, L, 6)); N = S.W.normal(T, np.linspace(a * .6, a * 1.4, 6), np.linspace(.02, L, 6)); m.tube(P + N * .012, [.011] * 5 + [.016], 'leather', 5, (.3, 3), col=ink('leather', c))
        m.ball(T(.02, .0) + V(0, -.016, 0), .026, 'leather', 7, 4, col=ink('leather', c))
    return (m, 100)
def wretch_b(S):
    """A bride of long ago: torn gown, grey veil of hair, a shawl, withered flowers."""
    W, R = S.W, S.R; sh = Form('shawl', R.mantle); col = ink('grave', '#5b6172'); W.shouldercape(sh, -172, 172, .92, 'grave', col, ('grave', col * .4), na=18, nt=4, off=.020, k=8, amp=.06, rag=W.ragged(5, 18, .08), rep=(4, 1)); fl = Form('flowers', R.rigid('head')); r = np.random.default_rng(3)
    with S.B.headspace(fl):
        for i in range(11):
            th = -100 + 20 * i; p = S.H.on_head(FACES['wretchb'], th, .80 + .03 * math.cos(math.radians(th)), .022); c = ('#8a5a63', '#a88f5c', '#6d6a7c')[i % 3]; n = norm(p - V(0, 0, p[2] - .03)); fl.at(p).__class__
            with fl.at(p, aim(n)): fl.lathe([(-.006, .008), (.004, .024), (.012, .020), (.010, .006)], 'linen', 6, (1, .4), col=ink('linen', c)); fl.ball((0, 0, .008), .008, 'flat', 5, 3, col=lin('#6b5530'))
    F = FACES['wretchb']
    def hr(m, F, H, O):
        c = ink('hair', '#77756c'); H.cap(m, F, [(0, .86), (24, .82), (48, .66), (70, .44), (100, .22), (180, .10)], .022, c, 24, 6, rep=(6, 1)); q = np.random.default_rng(8)
        for i in range(17):
            th = (-165 + 330 * i / 16); th = th if abs(th) > 44 else math.copysign(44, th or 1); L = q.uniform(.24, .40); p0, p1 = H.on_head(F, th, .78, .014), H.on_head(F, th, .30, .024); e = norm(V(p1[0], p1[1], 0)); H.lock(m, [p0, p1, p1 + e * .016 + V(0, 0, -.13), p1 + e * .050 + V(0, 0, -.13 - L * .5), p1 + e * .075 + V(0, 0, -.13 - L)], .050, .012, c * q.uniform(.75, 1.2), soft=8, n=5)
    return [head(S, 'wretchb', 'w', 940, ears=False), hands(S, 'wretchb', 'w', 380), bare_arms(S, 'wretchb', 'w', .9)] + shirt(S, 'w', 'grave', '#b9b2a0', .014, sleeves=(0, 1.5), rag=.12, soff=(.014, .045), cuff=None) + [skirt(S, 'w', 'grave', '#b9b2a0', .10, (.33, .31), k=9, amp=.14, rag=.11, tris=480, nt=7, rep=(5, 4)), bare_feet(S, 'wretchb', 170), (sh, 300), (fl, 260), hair(S, 'wretchb', hr, 760)]
def wretch_c(S):
    """In his Sunday coat and a crushed tall hat."""
    W, R = S.W, S.R; c = '#47414f'; h = Form('hat', R.rigid('head')); hc = ink('velvet', '#39343f')
    with S.B.headspace(h), h.at((0, .010, 1.925), rx(-9) @ ry(9)):
        h.lathe([(-.008, .218, .232), (.006, .222, .236), (.010, .150, .165), (.022, .122, .138), (.10, .118, .134), (.19, .131, .146), (.215, .137, .152), (.222, .125, .14), (.212, 0, 0)], 'velvet', 14, (4, 2), col=hc, wave=lambda G, a: G + np.stack([.016 * np.sin(G[..., 2] * 24) * (G[..., 2] > .02), .010 * np.cos(G[..., 2] * 30) * (G[..., 2] > .02), .016 * np.cos(a * 2 + 1)[None] * (G[..., 2] < .02) * 1.], -1))
        h.lathe([(-.010, .218, .232), (-.008, .11, .12)][::-1], 'velvet', 14, (3, 1), col=hc * .5); h.lathe([(.020, .127, .143), (.022, .130, .146), (.056, .128, .143), (.058, .122, .137)], 'bandage', 14, (1, 1), col=ink('bandage', '#7c3a34'))
    co = [skirt(S, 'm', 'wool', c, .34, (.30, .28), (8, 26), 7, .14, .030, rag=.07, tris=470, name='coat', lining=('wool', ink('wool', '#2a2530'))), ]; lp = Form('front'); T = W.on_trunk('m', .032, 1.08, 1.53, -30, 30); g = ink('grave', '#a39a80')
    W.cloth(lp, lambda a, t: T(.5 + (np.asarray(a) - .5) * (.55 + .45 * (1 - np.asarray(t))), t), 'grave', 5, 6, g, rep=(1, 2)); [W.button(lp, T, .5, t, .012, 'copper') for t in (.45, .62, .8)]
    for s in (-1, 1): W.line(lp, T, [(.5 + s * (.27 + .23 * (1 - t)), t) for t in np.linspace(0, 1, 7)], .052, 'velvet', ink('velvet', '#332e3a'), lift=.006, thick=.006, under=False)
    return [head(S, 'wretch', tris=940), hands(S, 'wretch')] + shirt(S, 'm', 'wool', c, .024, sleeves=(0, 1.88), rag=.05, soff=(.022, .030), collar=.055) + co + [(lp, 260), trousers(S, 'm', 'rags', '#5f5a50', .16, rag=.06), shoes(S, 'm', '#3b2f28', .17, 230), (h, 330), hair(S, 'wretch', wisps('#3c382f', 12, 9, .50, .08, w=.046), 330)]
