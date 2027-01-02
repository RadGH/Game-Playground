"""Act 2, the Drowned Fen: the drowned (three looks) and the eel spearer. Small things of the fen that the other fen modules use too: weed, shells, starfish, net, cork floats."""
import math
import numpy as np
from hk_math import V, norm, rx, ry, rz, aim
from form import Form, lin, smooth, spline, table
from foes_atlas import FACES
import foes_people as PE, foes_bones as BO, foes_big as BG
from foes_bones import ink
sin, cos, pi = math.sin, math.cos, math.pi
WEED, WEED2, WEED3 = '#434e33', '#60643f', '#354536'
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
def shell(m, p, n, r, col='#a49990', up=(0, 0, 1)):
    """A scallop lying on a surface with the outward direction n."""
    M = aim(n, up); k = 9; a = np.linspace(-1.15, 1.15, k); c = lin(col); R = [V(r * sin(x) * 1.05, -r * cos(x) * (1 + .05 * (i % 2)), 0) for i, x in enumerate(a)]; h = V(0, r * .25, .0)
    with m.at(p, M):
        top = [q * .55 + V(0, 0, r * (.34 if i % 2 else .26)) for i, q in enumerate(R)]; G = np.array([R, top, [h + V(0, 0, r * .12)] * k]); m.grid(G, 'bone', np.linspace(0, 1, k), [0, .5, 1], col=np.array([[c * (1.1 if i % 2 else .78) for i in range(k)], [c * (1.05 if i % 2 else .8) for i in range(k)], [c * .8] * k]))
def starfish(m, p, n, r, col='#9e7350', turn=0):
    with m.at(p, aim(n) @ rz(turn)):
        o = [(r * (1 if i % 2 == 0 else .40) * cos(i * pi / 5), r * (1 if i % 2 == 0 else .40) * sin(i * pi / 5)) for i in range(10)]; c = lin(col); G = np.array([[(x, y, 0) for x, y in o], [(x * .55, y * .55, r * .20) for x, y in o], [(0, 0, r * .26)] * 10]); m.grid(G, 'wart', np.linspace(0, 1, 11), [0, .5, 1], close=True, col=np.array([[c * .7] * 10, [c * 1.15] * 10, [c * 1.3] * 10]))
def cork(m, p, r, col='#94674c', rot=None):
    with m.at(p, rot): m.lathe([(-r * 1.1, r * .75), (-r * .95, r), (r * .95, r), (r * 1.1, r * .75)], 'cork' if False else 'wood', 9, (1, .5), (True, True), col=ink('wood', col)); m.ring((0, 0, 0), r * 1.0, r * .16, 'leather', 9, 4, rep=(1, .2))
def weedcape(S, s=1, a0=12, a1=168, n=13, seed=3, L=(.10, .34), low=.92, col=(WEED, WEED2, WEED3), tris=420, off=.045, shells=2, w=.085):
    """Weed hanging over one shoulder (s = 1: the left one), front to back."""
    W, R = S.W, S.R; K = 'L' if s > 0 else 'R'; B = R.B; m = Form('weedcape', lambda P: np.stack([np.full(len(P), B['chest']), np.full(len(P), B['arm' + K]), .45 * smooth(np.abs(P[:, 0]), .10, .34) * smooth(P[:, 2], .95, 1.35)], 1)); r = np.random.default_rng(seed); T = W.on_shoulders(off, 0, 360, low=1., k=1, amp=0.)
    for i in range(n):
        az = a0 + (a1 - a0) * (i + .5) / n + r.uniform(-4, 4); a = (az if s > 0 else 360 - az) / 360; t1 = low * r.uniform(.80, 1.05); P = [T(a, t) * 1. for t in (.10, .10 + (t1 - .1) * .5, t1)]; e = norm(V(P[2][0] * .6, P[2][1], 0)); d = r.uniform(*L); P += [P[2] + e * .012 + V(0, 0, -d * .5), P[2] + e * -.004 + V(r.uniform(-.02, .02), 0, -d)]; P = [p + e * .010 * (i % 3) for p in P]
        strand(m, P, w * r.uniform(.8, 1.25), ink('weed', col[i % len(col)]) * r.uniform(.85, 1.25), soft=7)
    for i in range(shells): az = [46, 118, 84][i]; a = (az if s > 0 else 360 - az) / 360; p = T(a, .52 + .12 * i); shell(m, p + norm(V(p[0], p[1], .25)) * .028, norm(V(p[0], p[1], .35)), .046, ['#a69a91', '#9f8d6d', '#9b9ca0'][i])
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
def steep(o, names, z0=.25, z1=1.25, col='#3f4a30', k=.62, pale=.16, mat='soaked', seed=1):
    """Nine weeks under water: bleached at the top, blotched, weed green towards the hem."""
    g = ink(mat, col)
    for f in o:
        m = f[0]
        if m.name not in names or not len(m.v): continue
        P, C = np.array(m.v, float), np.array(m.c, float); r = np.random.default_rng(seed); n = sum(np.sin(P @ r.normal(0, 9, 3) + r.uniform(0, 6)) for _ in range(5)) / 2.2; t = np.clip((1 - smooth(P[:, 2] + .10 * n, z0, z1)) * k, 0, 1)[:, None]; L = C.mean(1, keepdims=True); d = np.clip(C.mean(1) / max(1e-6, np.percentile(C.mean(1), 80)), 0, 1)[:, None]
        C = C * (1 - pale) + (L * 1.12) * pale; C = C * (1 - t) + g * d * t; m.c = list(C * (1 + .13 * n[:, None]))
    return o
CLOTH = ('shirt', 'sleeves', 'skirt', 'trousers', 'coat', 'collar', 'bodice')
def drowned(S):
    """A drowned carter: swollen, rust-red shirt, blue breeches in rags, weed over the left shoulder, a starfish where his heart was."""
    W, R = S.W, S.R; b = 'stout'; f = 'drowned'; rd = '#64463b'; o = [PE.head(S, f, b, 980), PE.hands(S, f, b, 400), PE.bare_arms(S, f, b, .85), PE.bare_feet(S, f)] + PE.shirt(S, b, 'soaked', rd, .018, sleeves=(0, 1.12), rag=.11, soff=(.020, .034), tris=(340, 260), collar=.030)
    o += [PE.trousers(S, b, 'soaked', '#425162', .34, .016, 240, rag=.12), PE.skirt(S, b, 'soaked', rd, .74, (.285, .275), k=7, amp=.16, rag=.13, tris=330, nt=4, rep=(5, 1.5)), PE.belt(S, b, '#60513f', strap='rope', buckle=None, h=.044, off=.032, tris=100, sag=.02), weedcape(S, 1, seed=3, n=14, L=(.14, .40))]
    T = W.on_trunk(b, .026, 1.06, 1.53); m = Form('sealife', R.torso); [(lambda p, M: fn(m, p, -M[:, 1], r, c))(*W.spot(T, a, t, .002)) for a, t, r, c, fn in ((.455, .36, .070, '#a47d53', starfish), (.66, .70, .040, '#a69a91', shell), (.07, .45, .046, '#a69a91', shell), (.90, .62, .060, '#99645d', starfish))]; o.append((m, 260))
    fl = Form('floats', R.skirt); TS = W.on_skirt(b, .05, 1.10, .74, (.285, .275), k=1, amp=0.)
    for i, a in enumerate((.80, .855, .91)): p = TS(a, .12 + .22 * (i % 2)); cork(fl, p + norm(V(p[0], p[1], 0)) * .030, .040, ('#996648', '#9e998c', '#996648')[i], ry(20 * (i - 1)))
    o += [(fl, 200), PE.hair(S, f, lank('#30362b', 15, 8, (.10, .26), weed=3), 560)]; return steep(o, CLOTH)
def drowned_b(S):
    """A woman in what is left of a blue feast-day dress, a net dragged along with her."""
    W, R = S.W, S.R; b = 'w'; f = 'drownedb'; bl = '#454f5a'; o = [PE.head(S, f, b, 960, ears=False), PE.hands(S, f, b, 380), PE.bare_arms(S, f, b, .6), PE.bare_feet(S, f, 170)] + PE.shirt(S, b, 'soaked', '#949188', .014, sleeves=(0, .95), rag=.11, soff=(.020, .046), tris=(240, 260))
    o += [PE.skirt(S, b, 'soaked', bl, .16, (.335, .315), k=9, amp=.17, off=.024, rag=.17, tris=520, nt=7, rep=(5, 3), dark=.62)]
    bo = Form('bodice', R.torso); k = ink('soaked', bl); T = W.on_trunk(b, .024, 1.05, 1.42, 10, 350); W.cloth(bo, T, 'soaked', 18, 5, k, lining=('soaked', k * .5), rep=(4, 1), lrows=1); TT = W.on_trunk(b, .030, 1.08, 1.40, -18, 18); [W.line(bo, TT, [(.15, t), (.85, t + .16)] if i % 2 else [(.85, t), (.15, t + .16)], .013, 'flat', lin('#a49980'), lift=.004) for i, t in enumerate((.02, .20, .38, .56, .74))]; o.append((bo, 270))
    # the net: over the right hip and trailing behind, with cork floats on its edge
    n = Form('net', R.skirt); TS = W.on_skirt(b, .050, 1.06, .42, (.345, .33), (0, 0), 5, .10, rag=W.ragged(5, 14, .10)); q = ink('net', '#8a7b5a'); U = lambda a, t: TS(.50 + np.asarray(a) * .44, np.asarray(t) * (1 - .35 * np.asarray(a))); W.cloth(n, U, 'net', 12, 4, q, lining=('net', q * .6), rep=(2.4, 1.4), lrows=1)
    for a in (.05, .32, .60, .88): p = U(a, 1.); cork(n, p + norm(V(p[0], p[1], 0)) * .022, .036, '#996648')
    o += [(n, 420), weedcape(S, -1, seed=9, n=10, L=(.10, .30), shells=1, tris=320)]
    def hr(m, F, H, O):
        lank('#584f3e', 19, 5, (.26, .46), weed=4, w=.056)(m, F, H, O)
        for i, th in enumerate(range(-96, 97, 24)):                            # a crown of weed and shells
            p = H.on_head(F, th, .80, .028); u = H.on_head(F, th + 24, .80, .028); strand(m, [p, (p + u) / 2 * 1.0 + V(0, 0, .012), u], .050, ink('weed', WEED if i % 2 else WEED2), soft=4)
    o.append(PE.hair(S, f, hr, 820)); c = Form('crownshells', R.rigid('head'))
    with S.B.headspace(c): [shell(c, S.H.on_head(FACES[f], th, .82, .052), norm(S.H.on_head(FACES[f], th, .82, .052) - V(0, 0, 1.84)), .036 if th else .050, cc) for th, cc in ((-62, '#a69a91'), (-30, '#9f8d6d'), (0, '#ada49f'), (30, '#9f8d6d'), (62, '#a69a91'))]
    o.append((c, 160)); return steep(o, CLOTH, .1, 1.0, seed=2)
def souwester(S, c='#997c48', tris=340, mat='oilskin', tilt=(-4, 5)):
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
    W, R = S.W, S.R; b = 'broad'; f = 'drownedc'; y = '#68593c'; dk = ink('oilskin', '#564128'); o = [PE.head(S, f, b, 960), PE.hands(S, f, b, 400), PE.trousers(S, b, 'soaked', '#42474e', .30, .012, 170), PE.shoes(S, b, '#2d3033', .44, 270, cuff=(.07, 'leather', ink('leather', '#60513f'), .020))] + PE.shirt(S, b, 'oilskin', y, .024, sleeves=(0, 1.80), rag=.05, soff=(.026, .044), tris=(330, 320), collar=.055)
    o += [PE.skirt(S, b, 'oilskin', y, .36, (.325, .30), (5, 20), 6, .14, .034, rag=.09, tris=460, name='coat', lining=('oilskin', dk), rep=(4, 2.4), dark=.70)]; fr = Form('front', R.torso); T = W.on_trunk(b, .034, 1.08, 1.52, -30, 30); W.line(fr, T, [(.52, t) for t in np.linspace(.0, 1, 8)], .050, 'oilskin', ink('oilskin', '#967e54'), lift=.006, thick=.006); [W.button(fr, T, .44, t, .016, 'bone') for t in (.16, .42, .68, .92)]; o.append((fr, 200))
    o += [PE.belt(S, b, '#60513f', strap='rope', buckle=None, h=.046, off=.044, tris=100, sag=.015), weedcape(S, 1, seed=13, n=9, L=(.08, .28), shells=1, tris=280, a0=60), souwester(S, '#574a33')]
    def hr(m, F, H, O):
        k = ink('hair', '#707467'); H.beard(m, F, lambda a: .17 + .20 * smooth(abs(a), 30, 75), lambda a, q: .012 + .020 * q, k * .8, nt=5, na=14); r = np.random.default_rng(4)
        for i, th in enumerate(np.linspace(-62, 62, 11)): p = H.on_head(F, th, .10 + .10 * abs(th) / 60, .024); e = norm(V(p[0], p[1], 0)); L = .24 - .12 * (abs(th) / 62) ** 1.5; P = [H.on_head(F, th, .24 + .1 * abs(th) / 60, .022), p, p + e * .020 + V(0, 0, -L * .55), p + e * .004 + V(r.uniform(-.02, .02), 0, -L)]; (strand(m, P, .050, ink('weed', WEED2 if i % 2 else WEED), soft=6) if i % 3 == 1 else H.lock(m, P, .050, .014, k * r.uniform(.8, 1.2), soft=6, n=5))
        H.moustache(m, F, k * 1.2, .058, .016, .05, out=.014)
        for th in (-150, -125, -100, -76, 76, 100, 125, 150): p = H.on_head(F, th, .50, .016); q = H.on_head(F, th, .16, .022); H.lock(m, [p, q, q + V(0, .01, -.10)], .046, .011, k * r.uniform(.7, 1.1), soft=5, n=5)
    o.append(PE.hair(S, f, hr, 640)); return steep(o, CLOTH, .3, 1.15, mat='oilskin', seed=3)
# ================================================================ the eel spearer
def eelspear(m, lo=-.95, hi=1.02, k=1., rag='#7f423f', shaft='#604d3a'):
    """A three-pronged eel spear along +Z, the fist at the origin."""
    m.tube([(0, 0, lo), (.004, 0, (lo + hi) / 2), (0, 0, hi)], [.015, .018, .017], 'wood', 6, (.5, 5), col=ink('wood', shaft)); st = lin('#8c8e90')
    with m.metal():
        m.lathe([(hi - .10, .018), (hi - .08, .026), (hi + .02, .030), (hi + .05, .022), (hi + .07, 0)], 'steel', 7, (1, 1), col=st * .7)
        for s in (-1, 0, 1):
            x = s * .075 * k; L = (.33 if s == 0 else .28) * k; m.tube([(0, 0, hi + .01), (x * .9, 0, hi + .05), (x, 0, hi + .10), (x, 0, hi + L * .8), (x, 0, hi + L + .05)], [(.014, .012), (.013, .012), (.014, .010), (.015, .009), (.001, .001)], 'steel', 5, (.3, 1.5), col=st, soft=7)
            for z, q in ((.62, 1), (.86, -1)): m.tube([(x, 0, hi + L * z + .04), (x + q * .026, 0, hi + L * z - .005)], [(.010, .006), (.001, .001)], 'steel', 4, (.2, .3), (False, False), col=st * 1.1)
    for z in (-.02, .012, .042): m.ring((0, 0, hi - .15 + z), .021, .007, 'leather', 7, 4, rep=(1, .2))
    rc = ink('wool', rag)
    for x, L in ((.9, .20), (-.5, .15)): m.ribbon([(0, .018, hi - .14), (.03 * x, .05, hi - .18), (.05 * x, .06, hi - .14 - L)], .036, .003, 'wool', [V(0, 1, .2)] * 3, soft=5, col=rc, caps=False)
def spearfisher(S):
    """Lean, in a cream shirt gone to ribbons and a red headcloth; spears on his back, a net over the shoulder."""
    W, R, K, J = S.W, S.R, S.K, S.J; b = 'm'; f = 'spearer'; cr = '#8b836f'; rd = '#743c36'; o = [PE.head(S, f, b, 980), PE.hands(S, f, b, 400), PE.bare_arms(S, f, b, .5), PE.bare_feet(S, f)] + PE.shirt(S, b, 'soaked', cr, .014, sleeves=(0, .62), rag=.12, soff=(.018, .028), tris=(320, 210))
    o += [PE.trousers(S, b, 'soaked', '#4c3f34', .46, .014, 230, rag=.11), PE.skirt(S, b, 'soaked', cr, .78, (.245, .235), k=6, amp=.18, rag=.16, tris=260, nt=4, rep=(4, 1)), PE.belt(S, b, rd, strap='hem', buckle=None, h=.080, off=.034, tris=110, sag=.01), PE.wraps(S, b, (1.50, 1.66, 1.82), '#8c8471')]
    n = Form('net', R.torso); q = ink('net', '#7f6c4d'); T = W.on_trunk(b, .034, 1.02, 1.54); a = np.linspace(0, 1, 15)                     # the net: a thick roll from the left shoulder to the right hip, its end hanging
    front = [T(.5 + .145 - .30 * t, .02 + .90 * t) for t in np.linspace(0, 1, 6)]; back = [T((.5 + .355 + .30 * t) % 1, .02 + .90 * t) for t in np.linspace(0, 1, 6)]; P = back[::-1] + [V(.150, .05, 1.585)] + front; n.tube(P, [(.055, .030)] * len(P), 'net', 7, (1.2, 6), (True, True), soft=19, col=q, up=(0, 0, 1))
    with n.on(R.skirt):
        hp = V(-.20, -.06, 1.05); [n.tube([hp + V(0, d * .05, 0), hp + V(-.035, d * .07, -.14), hp + V(-.03, d * .06, -L)], [(.045, .020), (.062, .022), (.02, .01)], 'net', 6, (.8, 2), soft=5, col=q * (1, .85)[i], up=(0, 1, 0)) for i, (d, L) in enumerate(((-1, .40), (.6, .30)))]; [cork(n, hp + V(-.065, -.05 + .05 * i, -.16 - .09 * i), .030, '#996648', ry(25 * i)) for i in range(3)]
    o.append((n, 420)); o.append(weedcape(S, -1, seed=21, n=7, L=(.08, .26), shells=1, tris=210, a0=70, a1=170, w=.07)); s = Form('spears', R.rigid('chest'))
    for i, (x, t, h) in enumerate(((-.03, 24, .0), (.03, 32, -.06), (.08, 17, .05))):
        with s.at((x, .225 + .022 * (i % 2), 1.28), ry(t) @ rx(-6)): eelspear(s, -.62, .48 + h, .82, rag=(rd, '#997c48', rd)[i], shaft='#6b5842')
    for z in (-.12, .14): s.tube([V(-.13 + z * .3, .17, 1.28 + z), V(-.06 + z * .45, .285, 1.28 + z), V(.10 + z * .45, .285, 1.28 + z), V(.15 + z * .4, .17, 1.28 + z)], .016, 'leather', 5, (.3, 3), soft=8, col=ink('leather', '#413128'))
    o.append((s, 760)); h = Form('headcloth', R.rigid('head')); F = FACES[f]; k = ink('wool', rd)
    with S.B.headspace(h):
        S.H.cap(h, F, [(0, .76), (30, .74), (60, .62), (90, .50), (130, .36), (180, .30)], .024, white(), 22, 6); p = S.H.on_head(F, 178, .36, .034); h.ball(p, (.034, .026, .028), 'wool', 7, 5, col=k)
        for x, L in ((-1, .26), (1, .34)): h.ribbon([p, p + V(x * .04, .05, -.02), p + V(x * .075, .07, -L * .5), p + V(x * .06, .05, -L)], [.05, .06, .066, .03], .004, 'wool', [V(0, 1, .3)] * 4, soft=7, col=k * .95)
    import foes_town; o.append((foes_town._swap(h, 'hair', 'wool', k), 360)); o.append(PE.hair(S, f, lank('#363429', 9, 21, (.06, .16), line=[(0, .74), (60, .55), (180, .20)], weed=3, front=78, off=.014), 300)); w = Form('spear')
    with K.held(w, 'R'): eelspear(w)
    w.name = 'staff'; o.append((w, 420)); return steep(o, CLOTH, .5, 1.2, seed=4)
