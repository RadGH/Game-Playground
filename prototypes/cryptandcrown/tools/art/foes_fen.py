"""Act 2, the Drowned Fen: the drowned (three looks) and the eel spearer. Small things of the fen that the other fen modules use too: weed, shells, starfish, net, cork floats."""
import math
import numpy as np
from hk_math import V, norm, rx, ry, rz, aim
from form import Form, lin, smooth, spline, table
from foes_atlas import FACES
import foes_people as PE, foes_bones as BO, foes_big as BG
from foes_bones import ink
sin, cos, pi = math.sin, math.cos, math.pi
WEED, WEED2, WEED3 = '#566f35', '#87903f', '#3f6140'
def white(k=1.): return np.ones(3) * k
def shop_man():
    """The skeleton of the wretches, with the broad and stout bodies of the town added."""
    from foes_shop import shop
    import form, foes_town; S = shop('man')
    for kind, t in foes_town.TOWNB.items():
        for b, rows in t.items(): getattr(S.B, kind).setdefault(b, form.table(rows))
    return S
# ================================================================ small things of the fen
def strand(m, P, w, col, mat='weed', soft=7, n=4, tip=1.3, thick=.010):
    """One hanging ribbon of weed: wide and flat, pointed at the end."""
    Q = spline(P, soft); k = np.linspace(0, 1, soft); W = w * (.62 + .9 * k * (1 - k) * 2) * (1 - smooth(k, .72, 1.) * .86) / 2; m.tube(Q, [(a, max(.002, thick * (1 - .6 * t))) for a, t in zip(W, k)], mat, n, (.25, 1), col=col)
def shell(m, p, n, r, col='#f0d9c4', up=(0, 0, 1)):
    """A scallop lying on a surface with the outward direction n."""
    M = aim(n, up); k = 9; a = np.linspace(-1.15, 1.15, k); c = lin(col); R = [V(r * sin(x) * 1.05, -r * cos(x) * (1 + .05 * (i % 2)), 0) for i, x in enumerate(a)]; h = V(0, r * .25, .0)
    with m.at(p, M):
        top = [q * .55 + V(0, 0, r * (.34 if i % 2 else .26)) for i, q in enumerate(R)]; G = np.array([R, top, [h + V(0, 0, r * .12)] * k]); m.grid(G, 'bone', np.linspace(0, 1, k), [0, .5, 1], col=np.array([[c * (1.1 if i % 2 else .78) for i in range(k)], [c * (1.05 if i % 2 else .8) for i in range(k)], [c * .8] * k]))
def starfish(m, p, n, r, col='#e8883a', turn=0):
    with m.at(p, aim(n) @ rz(turn)):
        o = [(r * (1 if i % 2 == 0 else .40) * cos(i * pi / 5), r * (1 if i % 2 == 0 else .40) * sin(i * pi / 5)) for i in range(10)]; c = lin(col); G = np.array([[(x, y, 0) for x, y in o], [(x * .55, y * .55, r * .20) for x, y in o], [(0, 0, r * .26)] * 10]); m.grid(G, 'wart', np.linspace(0, 1, 11), [0, .5, 1], close=True, col=np.array([[c * .7] * 10, [c * 1.15] * 10, [c * 1.3] * 10]))
def cork(m, p, r, col='#d8743a', rot=None):
    with m.at(p, rot): m.lathe([(-r * 1.1, r * .75), (-r * .95, r), (r * .95, r), (r * 1.1, r * .75)], 'cork' if False else 'wood', 9, (1, .5), (True, True), col=ink('wood', col)); m.ring((0, 0, 0), r * 1.0, r * .16, 'leather', 9, 4, rep=(1, .2))
def weedcape(S, s=1, a0=12, a1=168, n=13, seed=3, L=(.10, .34), low=.92, col=(WEED, WEED2, WEED3), tris=420, off=.045, shells=2, w=.085):
    """Weed hanging over one shoulder (s = 1: the left one), front to back."""
    W, R = S.W, S.R; K = 'L' if s > 0 else 'R'; B = R.B; m = Form('weedcape', lambda P: np.stack([np.full(len(P), B['chest']), np.full(len(P), B['arm' + K]), .45 * smooth(np.abs(P[:, 0]), .10, .34) * smooth(P[:, 2], .95, 1.35)], 1)); r = np.random.default_rng(seed); T = W.on_shoulders(off, 0, 360, low=1., k=1, amp=0.)
    for i in range(n):
        az = a0 + (a1 - a0) * (i + .5) / n + r.uniform(-4, 4); a = (az if s > 0 else 360 - az) / 360; t1 = low * r.uniform(.80, 1.05); P = [T(a, t) * 1. for t in (.10, .10 + (t1 - .1) * .5, t1)]; e = norm(V(P[2][0] * .6, P[2][1], 0)); d = r.uniform(*L); P += [P[2] + e * .012 + V(0, 0, -d * .5), P[2] + e * -.004 + V(r.uniform(-.02, .02), 0, -d)]; P = [p + e * .010 * (i % 3) for p in P]
        strand(m, P, w * r.uniform(.8, 1.25), ink('weed', col[i % len(col)]) * r.uniform(.85, 1.25), soft=7)
    for i in range(shells): az = [46, 118, 84][i]; a = (az if s > 0 else 360 - az) / 360; p = T(a, .52 + .12 * i); shell(m, p + norm(V(p[0], p[1], .25)) * .028, norm(V(p[0], p[1], .35)), .046, ['#f4d8c6', '#e9c27a', '#dfe3ea'][i])
    return (m, tris)
def lank(c, n=17, seed=8, L=(.20, .36), line=None, weed=3, s1=.30, w=.052, front=44, off=.022):
    """Long wet hair: flat strands that hang to the shoulders, some of them weed."""
    def f(m, F, H, O):
        k = ink('hair', c); H.cap(m, F, line or [(0, .88), (24, .84), (48, .68), (70, .44), (100, .20), (180, .10)], off, k, 22, 6, rep=(6, 1)); q = np.random.default_rng(seed)
        for i in range(n):
            th = -168 + 336 * i / (n - 1); th = th if abs(th) > front else math.copysign(front, th or 1); l = q.uniform(*L); p0, p1 = H.on_head(F, th, .80, off - .006), H.on_head(F, th, s1, off + .004); e = norm(V(p1[0], p1[1], 0)); P = [p0, p1, p1 + e * .012 + V(0, 0, -.12), p1 + e * .030 + V(0, 0, -.12 - l * .5), p1 + e * .034 + V(0, 0, -.12 - l)]
            if weed and i % weed == 1: strand(m, P, w * 1.1, ink('weed', WEED2), soft=7)
            else: H.lock(m, P, w * q.uniform(.9, 1.2), .012, k * q.uniform(.75, 1.25), soft=7, n=5)
    return f
# ================================================================ the drowned
def drowned(S):
    """A drowned carter: swollen, rust-red shirt, blue breeches in rags, weed over the left shoulder, a starfish where his heart was."""
    W, R = S.W, S.R; b = 'stout'; f = 'drowned'; rd = '#a84a30'; o = [PE.head(S, f, b, 980), PE.hands(S, f, b, 400), PE.bare_arms(S, f, b, .85), PE.bare_feet(S, f)] + PE.shirt(S, b, 'soaked', rd, .018, sleeves=(0, 1.12), rag=.11, soff=(.020, .034), tris=(340, 260), collar=.030)
    o += [PE.trousers(S, b, 'soaked', '#47688c', .34, .016, 240, rag=.12), PE.skirt(S, b, 'soaked', rd, .74, (.285, .275), k=7, amp=.16, rag=.13, tris=330, nt=4, rep=(5, 1.5)), PE.belt(S, b, '#8a6a42', strap='rope', buckle=None, h=.044, off=.032, tris=100, sag=.02), weedcape(S, 1, seed=3, n=14, L=(.14, .40))]
    T = W.on_trunk(b, .026, 1.06, 1.53); m = Form('sealife', R.torso); [(lambda p, M: fn(m, p, -M[:, 1], r, c))(*W.spot(T, a, t, .002)) for a, t, r, c, fn in ((.455, .36, .070, '#f09a3c', starfish), (.66, .70, .040, '#f4d8c6', shell), (.07, .45, .046, '#f4d8c6', shell), (.90, .62, .060, '#e06a5a', starfish))]; o.append((m, 260))
    fl = Form('floats', R.skirt); TS = W.on_skirt(b, .05, 1.10, .74, (.285, .275), k=1, amp=0.)
    for i, a in enumerate((.80, .855, .91)): p = TS(a, .12 + .22 * (i % 2)); cork(fl, p + norm(V(p[0], p[1], 0)) * .030, .040, ('#e0702c', '#e8dcc0', '#e0702c')[i], ry(20 * (i - 1)))
    o += [(fl, 200), PE.hair(S, f, lank('#3d4a34', 15, 8, (.10, .26), weed=3), 560)]; return o
def drowned_b(S):
    """A woman in what is left of a blue feast-day dress, a net dragged along with her."""
    W, R = S.W, S.R; b = 'w'; f = 'drownedb'; bl = '#3f6ba0'; o = [PE.head(S, f, b, 960, ears=False), PE.hands(S, f, b, 380), PE.bare_arms(S, f, b, .6), PE.bare_feet(S, f, 170)] + PE.shirt(S, b, 'soaked', '#d9d2bd', .014, sleeves=(0, .95), rag=.11, soff=(.020, .046), tris=(240, 260))
    o += [PE.skirt(S, b, 'soaked', bl, .16, (.335, .315), k=9, amp=.17, off=.024, rag=.17, tris=520, nt=7, rep=(5, 3), dark=.62)]
    bo = Form('bodice', R.torso); k = ink('soaked', bl); T = W.on_trunk(b, .024, 1.05, 1.42, 10, 350); W.cloth(bo, T, 'soaked', 18, 5, k, lining=('soaked', k * .5), rep=(4, 1), lrows=1); TT = W.on_trunk(b, .030, 1.08, 1.40, -18, 18); [W.line(bo, TT, [(.15, t), (.85, t + .16)] if i % 2 else [(.85, t), (.15, t + .16)], .013, 'flat', lin('#f0d9a0'), lift=.004) for i, t in enumerate((.02, .20, .38, .56, .74))]; o.append((bo, 270))
    # the net: over the right hip and trailing behind, with cork floats on its edge
    n = Form('net', R.skirt); TS = W.on_skirt(b, .050, 1.06, .42, (.345, .33), (0, 0), 5, .10, rag=W.ragged(5, 14, .10)); q = ink('net', '#c9a860'); U = lambda a, t: TS(.50 + np.asarray(a) * .44, np.asarray(t) * (1 - .35 * np.asarray(a))); W.cloth(n, U, 'net', 12, 4, q, lining=('net', q * .6), rep=(2.4, 1.4), lrows=1)
    for a in (.05, .32, .60, .88): p = U(a, 1.); cork(n, p + norm(V(p[0], p[1], 0)) * .022, .036, '#e0702c')
    o += [(n, 420), weedcape(S, -1, seed=9, n=10, L=(.10, .30), shells=1, tris=320)]
    def hr(m, F, H, O):
        lank('#7d6a45', 19, 5, (.26, .46), weed=4, w=.056)(m, F, H, O)
        for i, th in enumerate(range(-96, 97, 24)):                            # a crown of weed and shells
            p = H.on_head(F, th, .80, .028); u = H.on_head(F, th + 24, .80, .028); strand(m, [p, (p + u) / 2 * 1.0 + V(0, 0, .012), u], .050, ink('weed', WEED if i % 2 else WEED2), soft=4)
    o.append(PE.hair(S, f, hr, 820)); c = Form('crownshells', R.rigid('head'))
    with S.B.headspace(c): [shell(c, S.H.on_head(FACES[f], th, .82, .052), norm(S.H.on_head(FACES[f], th, .82, .052) - V(0, 0, 1.84)), .036 if th else .050, cc) for th, cc in ((-62, '#f4d8c6'), (-30, '#e9c27a'), (0, '#ffeade'), (30, '#e9c27a'), (62, '#f4d8c6'))]
    o.append((c, 160)); return o
def souwester(S, c='#e0a02c', tris=340, mat='oilskin', tilt=(-4, 5)):
    """A fisherman's hat: round crown, short in front, long over the neck."""
    m = Form('hat', S.R.rigid('head')); k = ink(mat, c); n = 20
    with S.B.headspace(m), m.at((0, .008, 1.885), rx(tilt[0]) @ ry(tilt[1])):
        def brim(a, e): bk = .5 + .5 * np.sin(a); return .128 + e * (.060 + .105 * bk ** 2), -e * (.018 + .085 * bk ** 2)      # a: -90 = front
        a = 2 * pi * np.arange(n) / n - pi / 2; G = []
        for e in (1., .55, .0): r, z = brim(a, e); G.append(np.stack([np.cos(a) * r * (1 - .10 * (np.sin(a) > 0) * e), np.sin(a) * r * 1.10, z + 0 * a], -1))
        for z, r in ((.045, .124), (.090, .110), (.125, .078), (.140, .0)): G.append(np.stack([np.cos(a) * r, np.sin(a) * r * 1.10, np.full(n, z)], -1))
        G = np.array(G); m.grid(G, mat, np.linspace(0, 4, n + 1), [0, .2, .4, .6, .75, .9, 1], close=True, col=k); L = G[:3] - V(0, 0, .008); m.grid(L[:, ::-1], mat, np.linspace(0, 4, n + 1), [0, .2, .4], close=True, col=k * .45); [m.ribbon([V(cos(x) * .126, sin(x) * .139, .002), V(cos(x) * .112, sin(x) * .124, .075), V(0, 0, .143)], .012, .003, 'flat', [V(cos(x), sin(x), 0), V(cos(x), sin(x), .5), V(0, 0, 1)], soft=5, col=lin(c) * .45) for x in np.arange(6) * pi / 3 + .26]
    return (m, tris)
def drowned_c(S):
    """An old fisherman in yellow oilskins and sou'wester, boots full of water."""
    W, R = S.W, S.R; b = 'broad'; f = 'drownedc'; y = '#c48a30'; dk = ink('oilskin', '#7a4e18'); o = [PE.head(S, f, b, 960), PE.hands(S, f, b, 400), PE.trousers(S, b, 'soaked', '#55606e', .30, .012, 170), PE.shoes(S, b, '#3a3f46', .44, 270, cuff=(.07, 'leather', ink('leather', '#8a6a42'), .020))] + PE.shirt(S, b, 'oilskin', y, .024, sleeves=(0, 1.80), rag=.05, soff=(.026, .044), tris=(330, 320), collar=.055)
    o += [PE.skirt(S, b, 'oilskin', y, .36, (.325, .30), (5, 20), 6, .14, .034, rag=.09, tris=460, name='coat', lining=('oilskin', dk), rep=(4, 2.4), dark=.70)]; fr = Form('front', R.torso); T = W.on_trunk(b, .034, 1.08, 1.52, -30, 30); W.line(fr, T, [(.52, t) for t in np.linspace(.0, 1, 8)], .050, 'oilskin', ink('oilskin', '#dca64a'), lift=.006, thick=.006); [W.button(fr, T, .44, t, .016, 'bone') for t in (.16, .42, .68, .92)]; o.append((fr, 200))
    o += [PE.belt(S, b, '#8a6a42', strap='rope', buckle=None, h=.046, off=.044, tris=100, sag=.015), weedcape(S, 1, seed=13, n=9, L=(.08, .28), shells=1, tris=280, a0=60), souwester(S, '#d69c38')]
    def hr(m, F, H, O):
        k = ink('hair', '#9fa88c'); H.beard(m, F, lambda a: .17 + .20 * smooth(abs(a), 30, 75), lambda a, q: .012 + .020 * q, k * .8, nt=5, na=14); r = np.random.default_rng(4)
        for i, th in enumerate(np.linspace(-62, 62, 11)): p = H.on_head(F, th, .10 + .10 * abs(th) / 60, .024); e = norm(V(p[0], p[1], 0)); L = .24 - .12 * (abs(th) / 62) ** 1.5; P = [H.on_head(F, th, .24 + .1 * abs(th) / 60, .022), p, p + e * .020 + V(0, 0, -L * .55), p + e * .004 + V(r.uniform(-.02, .02), 0, -L)]; (strand(m, P, .050, ink('weed', WEED2 if i % 2 else WEED), soft=6) if i % 3 == 1 else H.lock(m, P, .050, .014, k * r.uniform(.8, 1.2), soft=6, n=5))
        H.moustache(m, F, k * 1.2, .058, .016, .05, out=.014)
        for th in (-150, -125, -100, -76, 76, 100, 125, 150): p = H.on_head(F, th, .50, .016); q = H.on_head(F, th, .16, .022); H.lock(m, [p, q, q + V(0, .01, -.10)], .046, .011, k * r.uniform(.7, 1.1), soft=5, n=5)
    o.append(PE.hair(S, f, hr, 640)); return o
