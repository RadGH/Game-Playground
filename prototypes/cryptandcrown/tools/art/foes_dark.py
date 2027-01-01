"""The Bloater, the Cold Shade, the Candle Monk and the Bone Priest."""
import math
import numpy as np
import foes_shop
from hk_math import V, norm, rx, ry, rz, aim
from form import Form, lin, smooth, spline
from foes_atlas import FACES
import foes_bones as BO, foes_people as PE
from foes_bones import ink, bone
# ================================================================ Bloater
def bloater(S):
    """Swollen with the light of the marsh. Shirt and braces gave up long ago."""
    import foes_moves as FM
    W, R, X = S.W, S.R, S.X; b = 'blt'; BC, BR, NP = FM.BC, FM.BR, FM.NP; sh = '#7d7452'; o = [PE.head(S, 'bloater', b, 940), PE.hands(S, 'bloater', b, 400), PE.bare_arms(S, 'bloater', b, .4)]
    o += PE.shirt(S, b, 'rags', sh, .014, sleeves=(0, .75), rag=.09, soff=(.018, .026), tris=(300, 200), n=18) + [PE.trousers(S, b, 'grave', '#565a4a', .30, .014, 240, rag=.08), PE.bare_feet(S, 'bloater')]
    m = Form('belly'); na, nr = 4, 7
    for i in range(NP):
        with m.on(lambda P, j=X[f'petal{i}']: np.tile([j, j, 0.], (len(P), 1))):
            a = np.linspace(2 * math.pi * i / NP, 2 * math.pi * (i + 1) / NP, na + 1); t = np.linspace(.0, .74, nr) * math.pi; r = lambda q: 1 + .035 * np.sin(3 * a + 1) * math.sin(q) + .03 * np.cos(5 * a) * math.sin(q) ** 2; Gd = np.array([[BC + V(math.sin(q) * math.sin(x), -math.cos(q), math.sin(q) * math.cos(x)) * BR * k for x, k in zip(a, r(q))] for q in t[::-1]]); m.grid(Gd[:, ::-1], 'belly', np.linspace(1.5 * (i + 1) / NP, 1.5 * i / NP, na + 1) * 2, np.linspace(0, 2, nr)); m.grid(BC + (Gd - BC) * .97, 'belly', np.linspace(1.5 * i / NP, 1.5 * (i + 1) / NP, na + 1) * 2, np.linspace(0, 2, nr), col=np.ones(3) * .6)
    m.meta.update(cull=False, dark=.30); o.append((m, 700)); g = Form('gut', lambda P: np.tile([X['gut']] * 2 + [0.], (len(P), 1))); g.ball(BC, tuple(BR * .80), 'dot-green', 9, 6, (2, 1)); g.meta['cull'] = False; o.append((g, 110))
    # boils that glow, on neck, shoulder and back; rope that will not meet in front
    w = Form('boils', R.torso); r = np.random.default_rng(6)
    for p, k in (((.13, -.02, 1.545), .036), ((.17, .05, 1.52), .028), ((-.16, .08, 1.50), .040), ((-.11, .13, 1.46), .030), ((.08, .20, 1.36), .046), ((-.05, .215, 1.28), .034), ((.15, .18, 1.24), .030)): w.ball(p, (k, k, k * .9), 'belly', 8, 5, (1, .6))
    o.append((w, 340)); bt = Form('rope', R.skirt); T = W.on_trunk(b, .030, .955, 1.0, -180, 180); rc = ink('leather', '#8f7c4c'); P = T(np.linspace(.0, 1, 21), np.full(21, .4)); bt.tube(P, .017, 'leather', 5, (.4, 12), (False, False), col=rc, up=(0, 0, 1)); o.append((bt, 170))
    q = Form('growths', R.rigid('head')); hd = S.J['head']
    for p, k in (((.085, -.075, .085), .024), ((.100, -.045, .060), .017), ((-.075, -.045, .235), .030), ((-.100, .01, .205), .022), ((.03, .05, .262), .036), ((.075, .03, .245), .022)): q.ball(hd + V(*p), (k, k, k), 'belly', 7, 5, (.8, .5))
    o.append((q, 260)); br = Form('braces', R.torso); T = W.on_trunk(b, .030, 1.0, 1.53, -180, 180)
    for s in (-1, 1): L = [T(.5 + s * .30, .55), T(.5 + s * .24, .80), T(.5 + s * .20, .97), T(.5 + s * .36, 1.0), T(.5 + s * .44, .80), T(.5 + s * .46, .1)]; br.ribbon(L, .036, .006, 'strap', [V(s * .6, -1, 0), V(s * .5, -1, .1), V(0, -.4, 1), V(0, .4, 1), V(0, 1, .2), V(0, 1, 0)], soft=13, col=ink('strap', '#4b3526'), caps=False)
    o.append((br, 160)); o.append(PE.hair(S, 'bloater', PE.wisps('#4f5138', 10, 7, .62, .22), 300)); return o
# ================================================================ Cold Shade
def wraith(S):
    """Empty grave clothes with the cold still in them: a pale mourning mask, long sleeves, no feet."""
    W, R, B = S.W, S.R, S.B; c = ink('shade-cloth', '#9fb4cc'); dk = ink('shade-cloth', '#5f7794'); o = []; f = Form('mask', R.rigid('head')); hc = S.J['head'] + V(0, -.050, .140)
    with f.at(hc, rx(4)):
        G = []; n, k = 9, 9
        for t in np.linspace(-1, 1, k):
            wd = .088 * math.sqrt(max(0, 1 - abs(t) ** 2.6)) * (1 - .24 * (t < 0) * t * t) + .002; row = []
            for u in np.linspace(-1, 1, n): x = u * wd; z = t * .125; y = -.062 * math.sqrt(max(0, 1 - .80 * u * u)) * math.sqrt(max(.05, 1 - .75 * t * t)) - .020 * math.exp(-(x / .016) ** 2 - ((z + .012) / .040) ** 2); row.append((x, y, z))
            G.append(row)
        f.grid(np.array(G), 'linen', np.linspace(0, .6, n), np.linspace(0, .8, k), col=ink('linen', '#dfe7ee')); [(f.ball((s * .036, -.050, .020), (.021, .014, .015), 'void', 8, 5), f.ball((s * .036, -.060, .020), (.012, .008, .008), 'ice', 7, 4), f.tube([(s * .040, -.060, .002), (s * .043, -.062, -.035), (s * .040, -.056, -.075)], [(.006, .002), (.004, .002), (.001, .001)], 'ice', 4, (.2, 1), up=(0, 1, 0))) for s in (-1, 1)]; f.tube([(-.014, -.050, -.062), (0, -.054, -.058), (.014, -.050, -.062)], [(.006, .003)] * 3, 'void', 4, (.2, .2), up=(0, 1, 0))
    f.meta['keep'] = lambda p: np.full(len(p), 4.); o.append((f, 330)); v = Form('dark', R.rigid('head')); v.ball(S.J['head'] + V(0, .035, .14), (.120, .085, .150), 'void', 9, 6); o.append((v, 90)); h = Form('hood', R.rigid('head')); S.G.hood(h, 'shade-cloth', c, dk * .35, rag=W.ragged(4, 24, .10), drape=.66, open_=62, off=.046, peak=.060, tail=.14, low=-.05); o.append((h, 820))
    b = Form('shroud', R.torso); W.bodice(b, 'w', .022, 'shade-cloth', dk, n=16, rep=(4, 3)); o.append((b, 300)); o.append(PE.skirt(S, 'w', 'shade-cloth', '#6c86a4', .22, (.20, .18), k=7, amp=.20, rag=.24, tris=480, na=24, nt=7, rep=(5, 4), name='under', off=.014, seed=12)); o.append(PE.skirt(S, 'w', 'shade-cloth', '#a3bad2', .06, (.27, .27), (26, 10), 7, .22, .030, rag=.34, tris=620, na=26, nt=8, rep=(5, 5), name='over', seed=5))
    a = Form('sleeves', R.arm); r = np.random.default_rng(2)
    with a.both(R.SWAP):
        Gs = B.sleeve(a, 'w', [-.25, -.05, .3, .7, 1.1, 1.5, 1.85], [.012, .020, .030, .042, .062, .085, .110], 'shade-cloth', 11, (3, 4), col=c, wave=lambda i, q: 1 + .09 * np.sin(q * 4 + i)); e = Gs[-1]; d = norm(Gs[-1].mean(0) - Gs[-2].mean(0)); E = e + np.outer(r.uniform(.05, .24, 11), d * .7 + V(0, .1, -.6)); a.grid(np.array([E, e]), 'shade-cloth', np.linspace(0, 3, 12), [0, .4], close=True, col=c * .8); a.grid(np.array([Gs[-2].mean(0) + (Gs[-2] - Gs[-2].mean(0)) * .9, e, E]), 'shade-cloth', np.linspace(0, 3, 12), [0, .3, .6], close=True, flip=False, col=dk * .35)
    o.append((a, 620)); hn = Form('hands', R.hand)
    with hn.both(R.SWAP): B.hand(hn, 'skin', ink('skin', '#9db6c8'), -.007)
    o.append((hn, 420)); cp = Form('tatters', R.cape); W.cloak(cp, 'shade-cloth', dk, .30, ('shade-cloth', dk * .4), 12, 8, .040, rag=W.ragged(9, 12, .30), wide=(.16, .30), k=5, amp=.10, rep=(3, 4)); o.append((cp, 480)); g = Form('cold', R.rigid('chest')); g.ball((0, -.115, 1.36), (.050, .030, .060), 'dot-blue', 8, 5, (1, 1)); ch = ink('silk', '#dfe7ee'); g.tube([(-.10, -.10, 1.50), (-.04, -.145, 1.42), (0, -.150, 1.38), (.04, -.145, 1.42), (.10, -.10, 1.50)], .007, 'linen', 4, (.2, 3), (False, False), col=ch, soft=9); o.append((g, 130)); return o
# ================================================================ Candle Monk
def candle(m, p, h, r, lean=(0, 0), flame=1., drips=2, seed=0):
    """A lit candle standing at p."""
    q = np.random.default_rng(seed); c = ink('wax', '#e9d9b0')
    with m.at(p, ry(lean[0]) @ rx(lean[1])):
        m.lathe([(0, r * 1.25), (h * .12, r * 1.05), (h * .92, r), (h, r * .92), (h * .94, r * .55), (h * .93, 0)], 'wax', 7, (1, 1), col=c)
        for i in range(drips): a = q.uniform(0, 6.28); L = h * q.uniform(.35, .7); e = V(math.cos(a), math.sin(a), 0); m.tube([e * r * .8 + V(0, 0, h * .99), e * r * 1.08 + V(0, 0, h * .9), e * r * 1.14 + V(0, 0, h - L)], [r * .22, r * .26, r * .34], 'wax', 4, (.3, 1), (False, True), col=c * 1.05)
        if flame: f = flame; m.lathe([(h + .002, .003), (h + .016 * f, .0125 * f), (h + .036 * f, .0095 * f), (h + .068 * f, 0)], 'flame', 6, (1, 1))
def dark_monk(S):
    """Where a face should be there is a shelf of candles."""
    W, R = S.W, S.R; b = 'm'; c = '#4c241f'; col = ink('wool', c); hc = S.J['head']; wx = ink('wax', '#dfcd9e'); o = PE.shirt(S, b, 'wool', c, .030, sleeves=(0, 2.0), soff=(.030, .078), tris=(300, 330), n=18) + [PE.skirt(S, b, 'wool', c, .06, (.325, .305), k=9, amp=.12, rag=.05, off=.034, tris=620, na=28, nt=8, rep=(6, 4)), PE.hands(S, None, b, 400, 'skin', '#b9a488'), PE.belt(S, b, '#b09a66', strap='rope', buckle=None, h=.050, off=.046, tris=110, sag=.02), PE.rope_end(S, '#b09a66')]
    sc = Form('scapular', R.skirt); sk = ink('wool', '#2a1b1a')
    for mid in (0, 180): T = W.on_skirt(b, .056, 1.10, .22, (.345, .325), (0, 0), 6, .05, mid=mid, rag=W.ragged(3 + mid, 9, .05)); U = lambda a, t, T=T: T(1. + (np.asarray(a) - .5) * .24, t); W.cloth(sc, U, 'wool', 6, 7, W.grad(sk, sk * .8, 8), lining=('wool', sk * .5), rep=(1, 3), lrows=2); W.line(sc, U, [(x, .93) for x in np.linspace(.02, .98, 5)], .034, 'coppertrim', lift=.003)
    o.append((sc, 320)); o.append(BO.torn_hood(S, 'wool', '#59291f', .58, 6, .05, 900, 64, None, .050)); v = Form('dark', R.rigid('head')); v.ball(hc + V(0, .045, .155), (.118, .085, .135), 'dot-warm', 9, 6, (2, 1), col=np.array([.62, .36, .22])); o.append((v, 90)); k = Form('candles', R.rigid('head'))
    with k.at(hc):
        k.lathe([(-.03, .085, .075), (.01, .110, .092), (.050, .106, .086), (.066, .070, .058), (.070, 0, 0)], 'wax', 11, (2, 1), col=wx, wave=lambda G, a: G + V(0, -.030, .030) + np.stack([0 * G[..., 0], 0 * G[..., 0], .012 * np.sin(a * 5)[None] * (G[..., 2] > .03)], -1))
        for i, (x, y, h, r) in enumerate(((0, -.085, .100, .021), (-.050, -.070, .066, .019), (.050, -.074, .078, .020), (-.026, -.045, .140, .019), (.028, -.040, .160, .020), (-.074, -.030, .104, .017), (.074, -.030, .116, .017))): candle(k, (x, y, .070), h, r, flame=1.5, drips=2 if i < 5 else 1, seed=i)
        r = np.random.default_rng(5)
        for i, L in enumerate((.045, .13, .07, .19, .10, .15, .05)): x = -.084 + .028 * i; r.uniform(); k.tube([(x * .95, -.100 + .30 * x * x * 10 * .3, .030), (x * 1.06, -.126 + 2.5 * x * x, -.005), (x * 1.10, -.136 + 2.2 * x * x, -.012 - L)], [.013, .012, .019], 'wax', 5, (.4, 1), (False, True), col=wx * r.uniform(.92, 1.1))
    k.meta.update(dark=.22, keep=lambda p: 1 + 1.5 * (p[:, 2] > 1.74)); o.append((k, 960)); s = Form('shoulders', R.mantle); r = np.random.default_rng(9)
    for x, y, z, h, rr, n in ((.150, -.010, 1.592, .085, .021, 1), (.208, .005, 1.566, .055, .021, 2), (-.158, -.005, 1.588, .060, .022, 3), (-.214, .01, 1.562, .094, .020, 4)):
        s.ball((x, y, z), (.040, .044, .018), 'wax', 7, 4, col=wx); candle(s, (x, y, z), h, rr, (x * 30, 0), 1.5, 1, n); [s.tube([(x + q, y - .030, z + .004), (x * 1.06 + q, y - .070, z - .030), (x * 1.08 + q, y - .085, z - .03 - r.uniform(.03, .08))], [.010, .011, .013], 'wax', 4, (.3, 1), (False, True), col=wx) for q in (-.018, .018)]
    o.append((s, 440)); o.append((candlestaff(S), 480)); return o
def candlestaff(S):
    K = S.K; m = Form('staff')
    with K.held(m, 'R'):
        K.pole(m, -.98, .66, .018, 'wood', ink('wood', '#3f2c22'), 7, rep=(1, 6)); K.grip(m, -.09, .09, .024, col=ink('leather', '#5a2a20'))
        with m.metal():
            m.lathe([(.60, .020), (.63, .034), (.66, .024), (.70, .030), (.72, .085), (.735, .088), (.738, .070), (.725, 0)], 'copper', 9, (2, 1)); m.lathe([(-1.01, .012), (-.99, .026), (-.90, .022)], 'copper', 7, (1, 1), caps=(True, False))
            for s in (-1, 1): m.tube([(0, 0, .56), (s * .09, 0, .53), (s * .165, 0, .58), (s * .165, 0, .645)], [.012, .011, .011, .010], 'copper', 5, (.3, 2), soft=7); m.lathe([(.64, .014), (.65, .046), (.662, .048), (.655, 0)], 'copper', 8, (1, 1)) if False else m.ring((s * .165, 0, .65), .034, .012, 'copper', 8, 4, rep=(1, .2))
        candle(m, (0, 0, .73), .135, .034, flame=1.6, drips=4, seed=3); [candle(m, (s * .165, 0, .645), .090, .024, flame=1.25, drips=2, seed=6 + s) for s in (-1, 1)]
    m.meta['dark'] = .3; return m
# ================================================================ Bone Priest
PV = '#d08bff'
def mitre(S, k=.98):
    m = Form('mitre', S.R.rigid('head')); c = S.J['head'] + V(0, .006, .150 * k); n = 20; a = 2 * np.pi * np.arange(n) / n - np.pi / 2; col = ink('velvet', '#4b2c52'); pk = np.abs(np.sin(a)) ** 1.3; P = lambda t, o=0.: np.array([(math.cos(q) * (.560 + .16 * math.sin(math.pi * t * .8) + o), math.sin(q) * ((.630 + .05 * math.sin(math.pi * t)) * (1 - .93 * max(0, t) ** 1.7) + .03 + o), .24 + t * (.85 + 1.20 * p_)) for q, p_ in zip(a, pk)])
    with m.at(c, rx(-9), .25 * k):
        Gd = np.array([P(t) for t in np.linspace(0, 1, 8)]); m.grid(Gd, 'velvet', np.linspace(0, 4, n + 1), np.linspace(0, 2, 8), close=True, col=col); m.grid(np.array([P(t, -.05) for t in (0, .5)])[:, ::-1], 'velvet', close=True, col=col * .3)
        for t0, t1, mt in ((-.02, .13, 'goldtrim'),): m.grid(np.array([P(t0, .035), P(t1, .035)]), mt, np.linspace(0, 1.2, n + 1), [0, 1], close=True, col=ink(mt, '#a8946a'))
        E = np.vstack([P(1.), P(1.)[:1]]); m.tube(E, [(.045, .045)] * len(E), 'bone', 5, (.5, 8), (False, False), col=ink('bone', '#e4d8b6'), up=(0, 0, 1))
        for s in (-1, 1):
            j = 0 if s < 0 else n // 2; L = np.array([P(t, .03)[j] for t in np.linspace(.12, .97, 6)]); m.tube(L, [(.085, .035)] * 6, 'bone', 5, (.5, 2), col=ink('bone', '#e4d8b6'), up=(1, 0, 0))
        q = P(.34, .07)[0]; [bone(m, q + V(0, -.01, -.16 + .30 * i), q + V(x * .30, .05, .06 + .30 * i), .045, 'bone', ink('bone', '#e4d8b6')) for x in (-1, 1) for i in (0, 1)]; m.ball(q + V(0, -.05, 0), (.085, .05, .085), 'glow', 8, 5, col=lin(PV))
    return m
def bone_priest(S):
    """A bishop who would not stay buried: tall mitre, cope, a stole of runes, a crook made from somebody's backbone."""
    W, R, B, J = S.W, S.R, S.B, S.J; col = ink('oldbone', '#d8cba4'); rc = '#3e2b48'; a = Form('skull', R.rigid('head')); BO.head_bone(a, S, 1.04, 'oldbone', col, PV); j = Form('jawbone', lambda P: np.tile([S.X['jaw']] * 2 + [0.], (len(P), 1))); BO.jaw(j, S, 1.04, 'oldbone', col); h = Form('hands')
    BO.spine(h, S, 'oldbone', col, 1.); BO.limbs(h, S, 'oldbone', col, 1.); o = [(a, 640), (j, 150), (h, 520)]
    o += PE.shirt(S, 'bone', 'velvet', rc, .040, sleeves=(0, 1.72), soff=(.040, .098), tris=(260, 320), n=16, cuff=('goldtrim', .09, '#a8946a')) + [PE.skirt(S, 'bone', 'velvet', rc, .03, (.315, .295), k=9, amp=.12, rag=.12, off=.046, tris=500, na=28, nt=8, rep=(6, 4), trim='goldtrim', tcol='#a8946a', tw=.07)]
    s = Form('stole', R.skirt); T = W.on_skirt('bone', .066, 1.12, .26, (.335, .315), (0, 0), 6, .04); bc = ink('linen', '#d8ccae')
    for x in (-1, 1): U = lambda q, t, x=x: T(1. + x * .062 + (np.asarray(q) - .5) * .082, t); W.cloth(s, U, 'linen', 3, 6, W.grad(bc, bc * .8, 7), lining=('linen', bc * .5), rep=(.5, 2), lrows=2); W.band(s, U, .86, .97, 'goldtrim', 3, ink('goldtrim', '#8a5aa0')); [W.line(s, U, [(.5 + .30 * math.cos(q), .22 * i + .12 + .065 * math.sin(q)) for q in np.linspace(0, 2 * math.pi, 5)], .016, 'flat', lin('#5b3568'), lift=.003) for i in range(3)]
    TT = W.on_trunk('bone', .062, 1.10, 1.54, -60, 60)
    with s.on(R.torso): [W.line(s, TT, [(.5 + x * (.11 + .28 * t ** 2), t) for t in np.linspace(0, 1, 6)], .082, 'linen', bc, lift=.008, thick=.006, under=False) for x in (-1, 1)]
    o.append((s, 380)); cp = Form('cope', R.cape); cc = ink('velvet', '#5b2a4c'); W.cloak(cp, 'velvet', cc, .10, ('velvet', cc * .35), 16, 8, .050, rag=W.ragged(8, 16, .08), wide=(.18, .40), k=6, amp=.05, rep=(4, 5), trim='goldtrim', tcol=ink('goldtrim', '#a8946a')); o.append((cp, 480)); m = Form('mantle', R.mantle); W.shouldercape(m, -168, 168, .74, 'velvet', cc, ('velvet', cc * .35), na=20, nt=4, off=.040, k=8, amp=.04, rep=(4, 1), trim='goldtrim', tcol=ink('goldtrim', '#a8946a')); W.collar(m, 'bone', .10, .030, .060, 'velvet', cc, cc * .4, a0=-140, a1=140, n=12, z0=1.53); o.append((m, 480))
    p = Form('ribs', R.sides(lambda P, s_, K: np.tile([R.B['shoulder' + K], R.B['shoulder' + K], 0.], (len(P), 1)))); bn = ink('bone', '#e4d8b6')
    for x in (-1, 1):
        for i in range(3): y0 = -.07 + .07 * i; p.tube([(x * .12, y0 * .9, 1.565), (x * .20, y0 * 1.15, 1.590), (x * .285, y0 * 1.35, 1.545), (x * .325, y0 * 1.5, 1.455)], [(.016, .014), (.020, .015), (.019, .014), (.005, .005)], 'bone', 5, (.5, 2), soft=7, col=bn, up=(0, 1, 0))
    o.append((p, 260)); c = Form('clasp', R.rigid('chest')); BGS = __import__('foes_big').mini_skull; BGS(c, (0, -.165, 1.475), .090, rx(4), bn, PV, 8); o.append((c, 180)); o.append((mitre(S), 350)); o.append((crook(S), 480)); return o
def crook(S):
    K = S.K; m = Form('staff'); bn = ink('bone', '#e4d8b6'); dk = ink('leather', '#4a2c52')
    with K.held(m, 'R'):
        for z0, z1 in ((-1.02, -.52), (-.54, -.03), (-.05, .46)): bone(m, (0, 0, z0), (0, 0, z1), .021, 'bone', bn)
        K.grip(m, -.10, .10, .028, col=dk); [m.tube([(.026 * math.cos(q), .026 * math.sin(q), z + .012 * q / 6.28) for q in np.linspace(0, 12.56, 11)], .008, 'leather', 4, (.3, 3), (False, False), col=dk) for z in (-.56, .41)]
        P = spline([(0, 0, .44), (0, .02, .60), (0, .05, .76), (0, .0, .92), (0, -.12, .97), (0, -.215, .88), (0, -.205, .76), (0, -.13, .71)], 15)
        for i in range(len(P)):                                                  # backbone: a drum and a thorn each
            d = norm(P[min(i + 1, 14)] - P[max(i - 1, 0)]); k = 1 - .45 * i / 14; F = aim(d, (1, 0, 0)); m.tube([P[i] - d * .036 * k, P[i] + d * .036 * k], [(.032 * k, .032 * k)] * 2, 'bone', 6, (.5, .3), col=bn * (1 if i % 2 else .82)); out = norm(P[i] - V(0, -.085, .80)); m.tube([P[i] + out * .015, P[i] + out * (.030 + .045 * k)], [(.013 * k, .010 * k), (.002, .002)], 'bone', 4, (.3, .3), (False, False), col=bn)
        m.tube([(0, -.13, .71), (0, -.10, .745), (0, -.085, .78)], [.010, .008, .006], 'bone', 4); m.ball((0, -.085, .815), (.046, .046, .050), 'glow', 9, 6, (1, 1), col=lin(PV))
    return m
