"""Act 2, the Drowned Fen: sedge witch, lock diver and mudback."""
import math
import numpy as np
from hk_math import V, norm, rx, ry, rz, aim
from form import Form, lin, smooth, spline
from foes_atlas import FACES
import foes_people as PE, foes_bones as BO, foes_big as BG, foes_fen as FE
from foes_bones import ink
from foes_fen import strand, weedcape, cork, shell, WEED, WEED2, WEED3, sin, cos, pi
def blade(m, p, d, L, w, col, bend=(0, 0, -.25), mat='reeds', n=5):
    """One long leaf."""
    p, d = V(*p), norm(V(*d)); Q = [p, p + d * L * .5 + V(*bend) * L * .15, p + d * L + V(*bend) * L]; m.tube(Q, [(w * .6, w * .22), (w, w * .20), (.002, .002)], mat, 4, (.12, .8), (False, False), soft=n, up=(0, 0, 1) if abs(d[2]) < .9 else (0, 1, 0), col=col)
def bulrush(m, p, d, L, col, k=1., head='#4e3528', bend=(0, 0, 0)):
    p, d = V(*p), norm(V(*d)); a, b, c = p + d * L * .5, p + d * L + V(*bend) * L, p + d * (L + .10 * k) + V(*bend) * L * 1.2; m.tube([p, a, b], [.010 * k, .008 * k, .006 * k], 'reeds', 4, (.1, 2), (False, False), col=col); m.tube([b - d * .12 * k, b - d * .10 * k, b - d * .0, b + d * .02 * k], [.008 * k, .026 * k, .026 * k, .006 * k], 'fur', 6, (.6, .8), col=ink('fur', head)); m.tube([b + d * .02 * k, c], [.005 * k, .001], 'reeds', 3, (.1, .4), (False, False), col=col)
# ================================================================ the sedge witch
def heron(m, k, col, eyes=None, beak=1., bc=None):
    """A heron's skull about the origin, beak along -Y; k = half the width of the brain case."""
    bc = col if bc is None else bc
    with m.at((0, 0, 0), None, k):
        m.ball((0, .10, .05), (1., 1.25, .92), 'bone', 12, 8, col=col); B = [(0, -.75, .06), (0, -1.5, -.06), (0, -2.6, -.30), (0, -3.8 * beak, -.66)]; m.tube(B, [(.66, .56), (.42, .34), (.26, .20), (.02, .02)], 'bone', 8, (1, 1), soft=8, col=np.array([bc * (1.05 - .05 * i) for i in range(8)])); m.tube([(0, -.55, -.42), (0, -1.5, -.48), (0, -2.5, -.64), (0, -3.4 * beak, -.90)], [(.50, .16), (.32, .14), (.18, .10), (.02, .02)], 'bone', 7, (1, 1), soft=6, col=bc * .72); m.ball((0, .95, -.10), (.45, .40, .45), 'bone', 7, 5, col=col * .9)
        for s in (-1, 1):
            m.ball((s * .74, -.42, .16), (.34, .42, .42), 'void', 9, 6); m.tube([(s * .55, -.95, .30), (s * .88, -.50, .62), (s * .95, .05, .42)], [.10, .15, .08], 'bone', 5, (.3, .6), soft=6, col=col * 1.05); m.ball((s * .30, -1.25, .18), (.10, .24, .07), 'void', 5, 3)
            if eyes: m.ball((s * .90, -.50, .16), (.17, .22, .22), 'glow', 7, 5, col=lin(eyes))
def sedgewitch(S):
    """Tall and bent, made of reeds and bog cloth: a heron's skull for a face, bulrushes growing out of her back, a green lantern on a bulrush staff."""
    W, R, K, J = S.W, S.R, S.K, S.J; b = 'w'; pu = '#433648'; pc = ink('soaked', pu); st = lambda c='#948560': ink('reeds', c); r = np.random.default_rng(7); o = PE.shirt(S, b, 'soaked', pu, .020, sleeves=(0, 1.95), rag=.14, soff=(.024, .070), tris=(280, 280)) + [PE.hands(S, None, b, 380, 'skin', '#717968')]
    o += [PE.skirt(S, b, 'soaked', pu, .05, (.33, .32), k=9, amp=.16, off=.026, rag=.10, tris=420, nt=7, rep=(5, 3), dark=.6)]; k = Form('reedskirt', R.skirt); T = W.on_skirt(b, .055, 1.12, .50, (.34, .33), (0, 0), 8, .10, rag=W.ragged(4, 26, .22)); W.cloth(k, T, 'reeds', 26, 5, W.grad(st(), st('#6b6345'), 6), lining=('reeds', st('#413a29')), rep=(6, 2), close=True, lrows=1)
    for i in range(14): a = (i + r.uniform(-.3, .3)) / 14; p = T(a, .55 + .1 * r.uniform()); e = norm(V(p[0], p[1], 0)); blade(k, p + e * .012, e * .22 + V(0, 0, -1), r.uniform(.32, .52), .024, st(('#9d8f6b', '#75714b', '#846b4c')[i % 3]), (e[0] * .15, e[1] * .15, 0))
    o.append((k, 620)); o.append(PE.belt(S, b, '#60513f', strap='rope', buckle=None, h=.050, off=.048, tris=100, sag=.02)); c = Form('reedcape', R.mantle); W.shouldercape(c, -176, 176, .98, 'reeds', st('#8a7a54'), ('reeds', st('#413a29')), na=20, nt=4, off=.044, k=9, amp=.10, rag=W.ragged(6, 20, .14), rep=(5, 1)); TS = W.on_shoulders(.060, 0, 360, low=1., k=1, amp=0.)
    for i in range(20): a = (i + .5) / 20; p = TS(a, r.uniform(.45, .80)); e = norm(V(p[0], p[1], 0)); blade(c, p, e * 1.0 + V(0, 0, -.25), r.uniform(.20, .34), .024, st(('#a49876', '#666b45', '#8a724b')[i % 3]), (0, 0, -.55))
    o.append((c, 620)); f = Form('rushes', R.rigid('chest'))                                # what grows out of her back: her outline from far away
    for i, (x, l) in enumerate(((-54, .44), (-36, .62), (-19, .74), (-4, .60), (11, .80), (27, .66), (44, .56), (60, .42))): d = V(sin(math.radians(x)), .55, cos(math.radians(x))); bulrush(f, V(.10 * sin(math.radians(x)), .155, 1.44), d, l, st('#7f7b50'), 1.25, '#60402f' if i % 2 else '#714f3a')
    for i, x in enumerate((-64, -45, -28, -10, 4, 20, 36, 52, 70)): blade(f, V(.10 * sin(math.radians(x)), .165, 1.42), V(sin(math.radians(x)), .75, cos(math.radians(x))), .40 + .22 * (i % 2), .030, st(('#666b45', '#948560')[i % 2]), (0, .2, -.25))
    f.ball((0, .15, 1.42), (.15, .075, .11), 'weed', 9, 5, (2, 1), col=ink('weed', WEED)); o.append((f, 760)); hd = BO.torn_hood(S, 'soaked', '#382e3e', .40, 7, .08, 520, 66, None, .046); o.append(hd)
    v = Form('dark', R.rigid('head')); v.ball(J['head'] + V(0, .03, .150), (.110, .095, .135), 'void', 9, 6); o.append((v, 80)); q = Form('mask', R.rigid('head'))
    with q.at(J['head'] + V(0, -.070, .185), rx(16)): heron(q, .112, ink('bone', '#a7a396'), '#8dff6a', .95, ink('bone', '#a09274'))
    for s in (-1, 1): [strand(q, [J['head'] + V(s * (.085 + .012 * i), -.05 + .03 * i, .10), J['head'] + V(s * (.125 + .012 * i), -.085 + .035 * i, -.06), J['head'] + V(s * (.120 + .016 * i), -.080 + .04 * i, -.20 - .07 * (i % 2))], .042, ink('weed', (WEED2, WEED)[i % 2]), soft=5) for i in range(3)]
    o.append((q, 720)); t = Form('staff')
    with K.held(t, 'R'):
        K.pole(t, -1.02, .74, .019, 'wood', ink('wood', '#4e4334'), 7, knots=1, rep=(1, 6)); [t.ring((0, 0, z), .024, .008, 'leather', 7, 4, rep=(1, .2)) for z in (-.08, -.05, .05, .08, .52, .55)]
        for i, (x, y, l) in enumerate(((-.18, .05, .42), (.10, .12, .52), (.02, -.10, .46), (-.05, .20, .34))): bulrush(t, (0, 0, .52), (x, y, 1), l, st('#7f7b50'), 1.15, '#60402f')
        for i, a in enumerate((20, 110, 200, 290)): blade(t, (0, 0, .54), (cos(math.radians(a)) * .5, sin(math.radians(a)) * .5, 1), .42, .026, st(('#666b45', '#948560')[i % 2]), (0, 0, -.5))
        t.tube([(0, 0, .66), (0, -.10, .78), (0, -.21, .80), (0, -.28, .72)], [.017, .015, .013, .010], 'wood', 6, (.4, 2), soft=7, col=ink('wood', '#4e4334'))
        with t.at((0, -.28, .715)): BG.lantern(t, 1.05, 'dot-green', 'rust')
    t.meta['dark'] = .3; o.append((t, 900)); return FE.steep(o, FE.CLOTH, .1, .9, seed=5)
# ================================================================ the lock diver
def copper(c='#77604f'): return ink('divecopper', c)
def bolts(m, pts, r, mat='gold', col=None): [m.ball(p, (r, r, r), mat, 5, 3, (.2, .2), col=col) for p in pts]
def diver(S):
    """A drowned lock-keeper in a copper helmet: lit window, lead boots, a hatch lid for a shield and a boat hook."""
    W, R, K, J = S.W, S.R, S.K, S.J; b = 'broad'; cv = '#908670'; co = copper(); br = ink('gold', '#756748'); o = PE.shirt(S, b, 'oilskin', cv, .030, sleeves=(0, 1.96), soff=(.030, .036), tris=(300, 300)) + [PE.trousers(S, b, 'oilskin', cv, .20, .030, 260), PE.hands(S, None, b, 420, 'worn', '#413128', .006), PE.skirt(S, b, 'oilskin', '#847961', .80, (.30, .285), k=5, amp=.07, off=.034, tris=240, nt=3, rep=(4, 1))]
    u = Form('cuffs', R.arm); rb = ink('leather', '#4c322b')
    with u.both(R.SWAP): S.B.sleeve(u, b, [2.02, 2.00, 1.86, 1.84], [.022, .046, .046, .030], 'leather', 10, (1, 1), col=rb); S.B.sleeve(u, b, [1.10, 1.08, .92, .90], [.034, .046, .046, .034], 'leather', 10, (1, 1), col=rb)
    o.append((u, 200)); pd = Form('patches', R.leg)
    with pd.both(R.SWAP): S.B.legtube(pd, b, [.44, .46, .60, .62], [.030, .046, .046, .030], 'leather', 10, (1, 1), col=rb)
    o.append((pd, 120)); g = Form('leadboots', R.leg); ld = lin('#676b71')
    with g.both(R.SWAP):
        with g.at((-.028, .0, 0), None, (1.30, 1.16, 1.5)): S.B.foot(g, [(z + .020, h + .012, t + .002, w + .012) for z, h, t, w in S.B.FOOT], 'leather', 14, (2, 1), col=ink('leather', '#362a25'))
        with g.metal(): g.box((.205, .37, .055), 'steel', (.113, -.055, .028), bevel=.3, col=ld); g.ball((.118, -.205, .085), (.098, .085, .060), 'divecopper', 10, 5, col=co)
        S.B.legtube(g, b, [.13, .15, .34, .37, .36], [.034, .046, .046, .052, .030], 'leather', 11, (2, 1), col=ink('leather', '#362a25')); [S.B.legtube(g, b, [z, z + .004, z + .034, z + .038], [.044, .060, .060, .044], 'strap', 11, (.3, 1), col=ink('strap', '#563f31')) for z in (.17, .27)]
    o.append((g, 440)); q = Form('corselet', R.mantle); T = W.on_shoulders(.040, -180, 180, low=.80, k=1, amp=0.)
    with q.metal():
        a = np.linspace(0, 1, 23); G = np.array([[T(x, t) + V(0, 0, z) for x in a[:-1]] for t, z in ((.80, -.012), (.80, .004), (.55, .014), (.25, .020), (.06, .030))]); q.grid(G, 'divecopper', a * 4, [0, .1, .5, .8, 1], close=True, col=co); rim = np.array([T(x, .76) + V(0, 0, .008) for x in np.linspace(0, 1, 25)]); q.tube(rim, [(.022, .014)] * 25, 'gold', 5, (.4, 8), (False, False), col=br); bolts(q, [T(x, .66) + norm(V(T(x, .66)[0], T(x, .66)[1], .12)) * .014 for x in np.arange(14) / 14], .018, col=br * 1.1)
        q.lathe([(1.560, .158, .160), (1.575, .182, .184), (1.606, .182, .184), (1.620, .158, .160)], 'gold', 16, (4, .3), col=br)
    o.append((q, 620)); h = Form('helmet', R.rigid('head')); c = J['head'] + V(0, .0, .190); rr = .232
    with h.metal():
        h.lathe([(c[2] - .215, .150, .152), (c[2] - .17, .195, .197), (c[2] - .07, rr * .99), (c[2] + .04, rr), (c[2] + .13, rr * .86), (c[2] + .195, rr * .56), (c[2] + .225, rr * .20), (c[2] + .230, 0)], 'divecopper', 20, (4, 2), col=co); h.tube([V(0, -.0, c[2]) + V(0, -cos(x) * (rr + .004), sin(x) * (rr + .002)) for x in np.linspace(.62, pi - .0, 12)], [(.018, .010)] * 12, 'gold', 5, (.3, 4), col=br, up=(1, 0, 0))
        for az, k, el in ((0, 1., 0), (78, .74, 4), (-78, .74, 4)):
            with h.at(c, rz(az) @ rx(-el)), h.at((0, -rr + .012, .005), rx(90)):
                h.lathe([(-.02, .112 * k), (.030, .116 * k), (.046, .108 * k), (.050, .092 * k), (.026, .082 * k)], 'gold', 16, (4, .6), col=br); bolts(h, [(.101 * k * cos(x), .101 * k * sin(x), .048) for x in np.arange(8) * pi / 4 + .39], .012 * k, 'divecopper', co * 1.1); [h.tube([(s * .030 * k, -.088 * k, .040), (s * .030 * k, .0, .052), (s * .030 * k, .088 * k, .040)], .008 * k, 'gold', 4, (.2, 1), (False, False), col=br) for s in (-1, 1)]; h.tube([(-.088 * k, 0, .040), (0, 0, .054), (.088 * k, 0, .040)], .008 * k, 'gold', 4, (.2, 1), (False, False), col=br)
    for az, k in ((0, 1.), (78, .74), (-78, .74)):
        with h.at(c, rz(az)), h.at((0, -rr + .012, .005), rx(90)): h.lathe([(.026, .086 * k), (.030, .050 * k), (.032, 0)], 'glow', 14, (1, 1), col=np.array([lin('#1f7f78') * .7, lin('#54d8b8') * .8, lin('#c8ffe0')])[:, None])
    for s in (-1, 1): h.ball(c + V(s * .034, -rr - .022, .010), (.019, .012, .026), 'void', 7, 4)
    with h.metal():
        h.tube([c + V(0, .20, .05), c + V(0, .27, .07), c + V(0, .30, .0)], [.036, .034, .040], 'gold', 8, (1, 1), soft=5, col=br)
        with h.at(c + V(0, 0, .225)): h.lathe([(-.01, .05), (.02, .046), (.03, .03), (.05, .03), (.055, .045), (.075, .04), (.08, 0)], 'gold', 9, (1, 1), col=br)
    hose = [c + V(0, .30, .0), c + V(.03, .36, -.16), c + V(.10, .34, -.40), c + V(.17, .30, -.55)]; H = spline(hose, 12); h.tube(H, [.036 if i % 2 else .028 for i in range(12)], 'leather', 7, (1, 4), col=ink('leather', '#2d3033')); strand(h, [c + V(-.10, .06, .19), c + V(-.20, .05, .10), c + V(-.25, .03, -.08), c + V(-.24, .02, -.26)], .075, ink('weed', WEED2)); strand(h, [c + V(-.05, .10, .20), c + V(-.15, .17, .09), c + V(-.19, .19, -.10), c + V(-.18, .20, -.22)], .065, ink('weed', WEED)); starp = norm(V(.62, -.42, .66)); FE.starfish(h, c + starp * (rr + .004), starp, .062, '#9e6150', 12)
    h.meta['keep'] = lambda p: 1 + 2 * (p[:, 1] < -.16); o.append((h, 1250)); w = Form('weights', R.skirt); TW = W.belt(w, b, 1.07, .06, .052, 'strap', ink('strap', '#362922'), n=18)
    for x in (.14, .26, .38, .62, .74, .86):
        p, M = W.spot(TW, x, .5, .016)
        with w.at(p, M), w.metal(): w.box((.085, .050, .105), 'steel', bevel=.3, col=ld * .9)
    o.append((w, 300)); d = Form('shield'); hr_, rd = .47, ink('wood', '#74453b')                                      # the hatch lid: riveted, painted red once, a wheel in the middle
    with K.held(d, 'L'), d.at((.085, 0, -.02), ry(90) @ rz(90)):                       # +Z looks away from the arm
        n = 22; a = 2 * pi * np.arange(n) / n; ring = lambda r_, z: np.array([(r_ * cos(x), r_ * sin(x), z) for x in a]); red = ink('rust', '#643b33')
        with d.metal():
            d.grid(np.array([ring(hr_, -.030), ring(hr_, .020), ring(hr_ - .020, .034), ring(hr_ - .075, .034), ring(hr_ - .085, .016)]), 'divecopper', np.linspace(0, 6, n + 1), [0, .2, .3, .6, .7], close=True, col=co); d.grid(np.array([ring(hr_ - .085, .016), ring(hr_ * .5, .050), ring(hr_ * .20, .064)]), 'rust', np.linspace(0, 3, n + 1), [0, .6, 1], close=True, col=red); d.fan(ring(hr_ * .20, .064), 'rust', col=red); d.grid(np.array([ring(hr_, -.030), ring(hr_ * .5, -.022), ring(.02, -.02)])[:, ::-1], 'wood', np.linspace(0, 3, n + 1), [0, .5, 1], close=True, col=ink('wood', '#362d25')); bolts(d, [((hr_ - .048) * cos(x), (hr_ - .048) * sin(x), .036) for x in np.arange(12) * pi / 6], .020, 'gold', br)
            d.ring((0, 0, .125), .165, .018, 'gold', 16, 5, rep=(4, .3)); [d.tube([(0, 0, .120), (.165 * cos(x), .165 * sin(x), .125)], .014, 'gold', 5, (.3, 1), (False, False), col=br) for x in (pi / 2, pi * 7 / 6, pi * 11 / 6)]; d.lathe([(.05, .060), (.10, .050), (.145, .045), (.155, 0)], 'gold', 9, (1, 1), col=br); [d.tube([(r0 * cos(x), r0 * sin(x), z) for r0, z in ((.12, .066), (.30, .052), (.40, .030))], [(.030, .010)] * 3, 'gold', 4, (.3, 1), col=br * .8, up=(0, 0, 1)) for x in (pi / 4, 3 * pi / 4, 5 * pi / 4, 7 * pi / 4)]
        [strand(d, [V(x, .40, .05), V(x * 1.1, .30, .075), V(x * 1.1, .05 - .1 * i, .085)], .06, ink('weed', (WEED2, WEED)[i % 2]), soft=5) for i, x in enumerate((-.22, .10))]; shell(d, V(.24, -.22, .055), V(.1, -.1, 1), .055); shell(d, V(.30, -.15, .050), V(.1, -.1, 1), .040, '#9f8d6d')
    o.append((d, 900)); t = Form('staff')
    with K.held(t, 'R'):
        K.pole(t, -.80, .92, .021, 'wood', ink('wood', '#6b5541'), 7, rep=(1, 6)); K.grip(t, -.09, .09, .026, col=ink('leather', '#362922')); st = lin('#8c8e90')
        with t.metal(): t.lathe([(.80, .024), (.82, .032), (.96, .034), (.98, .026)], 'gold', 8, (1, 1), col=br); t.tube([(0, 0, .96), (0, 0, 1.08), (0, 0, 1.26)], [.022, .019, .002], 'steel', 6, (.4, 1), col=st); t.tube([(0, 0, 1.00), (0, -.07, 1.06), (0, -.145, 1.03), (0, -.155, .93), (0, -.115, .86)], [.020, .019, .018, .014, .002], 'steel', 6, (.4, 2), soft=10, col=st, up=(1, 0, 0))
    o.append((t, 380)); return FE.steep(o, FE.CLOTH, .2, 1.1, mat='oilskin', seed=6)
# ================================================================ the mudback
def noise3(P, seed, k=6.):
    """Soft lumps, -1..1."""
    r = np.random.default_rng(seed); o = 0
    for i in range(6): d = r.normal(0, 1, 3); d /= np.linalg.norm(d); o = o + np.sin(P @ d * k * (1 + .5 * i) + r.uniform(0, 6)) / (1 + .6 * i)
    return o / 2.4
def lump(m, c, r, seed, col, n=14, rows=9, amp=.16, mat='mud', rep=(2, 1.5), rot=None):
    """A clod: a ball pushed about."""
    c, r = V(*c), V(*r); th = np.pi * np.arange(rows + 1) / rows; a = 2 * pi * np.arange(n) / n - pi / 2; U = np.array([[(cos(x) * sin(t), sin(x) * sin(t), -cos(t)) for x in a] for t in th]); k = 1 + amp * noise3(U.reshape(-1, 3), seed, 3.).reshape(rows + 1, n); k[0] = k[0].mean(); k[-1] = k[-1].mean(); P = U * k[..., None] * r; P = P if rot is None else P @ rot.T
    C = np.asarray(col) * (.80 + .42 * np.clip((k - 1) / amp + .45, 0, 1))[..., None] * (.80 + .30 * (U[..., 2] * .5 + .5))[..., None]; m.grid(P + c, mat, np.linspace(0, rep[0], n + 1), np.linspace(0, rep[1], rows + 1), close=True, col=C)
def mudback(S):
    """A heap of peat that got up: roots for sinews, planks and a boat's ribs stuck in its back, two small pale eyes, orange shelf fungus and a tuft of rushes."""
    R, J, W = S.R, S.J, S.W; pt, dk = ink('mud', '#563f33'), ink('mud', '#3e2d24'); ro = ink('wood', '#86735a'); r = np.random.default_rng(3); o = []; m = Form('trunk', R.torso, 75)
    zs = [.80, .90, 1.00, 1.12, 1.25, 1.38, 1.50, 1.60, 1.68, 1.73]; w = [.20, .30, .36, .40, .43, .45, .42, .33, .20, 0]; fr = [.18, .26, .32, .35, .34, .31, .26, .19, .10, 0]; bk = [.18, .25, .30, .34, .38, .42, .42, .36, .22, 0]; n = 20; a = 2 * pi * np.arange(n) / n - pi / 2
    P = np.array([[(cos(x) * w[i], (fr[i] if sin(x) < 0 else bk[i]) * sin(x) + .02 + .05 * (z > 1.4), z) for x in a] for i, z in enumerate(zs)]); N = noise3(P.reshape(-1, 3), 5, 9.).reshape(len(zs), n); P[..., :2] *= (1 + .10 * N)[..., None]; m.grid(P, 'mud', np.linspace(0, 4, n + 1), np.linspace(0, 3, len(zs)), close=True, col=pt * (.78 + .35 * np.clip(N + .5, 0, 1.2))[..., None]); m.fan(P[0][::-1], 'mud', col=dk); m.meta['cull'] = False; o.append((m, 420))
    l = Form('clods', R.rigid('chest'), 75); [lump(l, c, q, s, pt * k, 10, 6) for c, q, s, k in (((-.30, .02, 1.50), (.24, .24, .20), 1, .95), ((.30, .03, 1.48), (.22, .22, .18), 2, 1.05), ((0, .30, 1.58), (.36, .24, .27), 3, .9), ((-.04, .30, 1.36), (.34, .20, .24), 8, .8), ((-.18, -.24, 1.28), (.20, .12, .15), 4, 1.1), ((.19, -.25, 1.26), (.19, .11, .14), 6, 1.), ((0, -.26, 1.04), (.24, .13, .15), 7, 1.05))]; o.append((l, 560))
    h = Form('head', R.rigid('head'), 75); c = J['head'] + V(0, -.085, .10); lump(h, c, (.185, .175, .165), 9, pt * 1.1, 14, 9, .12); lump(h, c + V(0, -.110, .075), (.16, .075, .052), 11, dk * 1.1, 12, 5, .18); lump(h, c + V(0, -.085, -.115), (.15, .115, .060), 12, pt * .95, 12, 5, .14); h.ball(c + V(0, -.145, -.050), (.105, .050, .030), 'void', 9, 4)
    for s in (-1, 1): h.ball(c + V(s * .072, -.158, .028), (.036, .026, .030), 'void', 7, 4); h.ball(c + V(s * .072, -.174, .028), (.020, .016, .018), 'glow', 6, 4, col=lin('#f2ffd0'))
    for x, L in ((-.07, .11), (-.03, .15), (.02, .10), (.06, .14)): h.tube([c + V(x, -.165, -.055), c + V(x * 1.1, -.185, -.055 - L * .5), c + V(x, -.16, -.055 - L)], [.014, .011, .002], 'wood', 5, (.2, 1), (False, False), col=ro * .8)
    h.meta['cull'] = False; o.append((h, 620)); g = Form('arms', R.arm, 75)
    for s in (-1, 1):
        q = lambda k: V(s * J[k][0], J[k][1], J[k][2]); A, E, H = q('sh'), q('el'), q('wr'); L = spline([A + V(-s * .10, 0, .03), A, (A + E) / 2, E, (E + H) / 2, H], 10); rr = np.interp(np.linspace(0, 1, 10), [0, .2, .45, .62, .8, 1], [.12, .19, .16, .135, .165, .15]) * (1 + .10 * np.sin(np.arange(10) * 2.3 + s)); KK = 'R' if s < 0 else 'L'
        for bn, a0, a1 in (('arm' + KK, 0, 6), ('fore' + KK, 5, 10)):           # each half on its own bone: the death lets them drop apart
            with g.on(R.rigid(bn)): g.tube(L[a0:a1], rr[a0:a1], 'mud', 11, (2, 1.7), (True, True), col=np.array([pt * (.85 if i % 2 else 1.08) for i in range(a0, a1)]))
        for j in range(4):                                                  # roots wound round the arm
            t0 = .6 * j + s; Q = [L[i] + (aim(norm(L[min(9, i + 1)] - L[max(0, i - 1)])) @ V(cos(t0 + i * .62), sin(t0 + i * .62), 0)) * rr[i] * 1.03 for i in range(1, 10)]; 
            for bn, a0, a1 in (('arm' + KK, 0, 5), ('fore' + KK, 4, 9)):
                with g.on(R.rigid(bn)): g.tube(Q[a0:a1], [.026 - .0016 * i for i in range(a0, a1)], 'wood', 5, (.3, 2), soft=6, col=ro * (1., .8, 1.1, .7)[j])
    g.meta['cull'] = False; o.append((g, 900)); f = Form('fists')
    for s, K_ in ((-1, 'R'), (1, 'L')):
        with f.on(R.rigid('hand' + K_)):
            c_ = R.sd('grip', s); wr = V(s * J['wr'][0], *J['wr'][1:]); d = norm(c_ - wr); lump(f, c_ + d * .02, (.185, .18, .175), 20 + s, pt * 1.05, 12, 7, .15); F = aim(d, (0, 1, 0))
            for j, x in enumerate((-.10, -.035, .035, .10)): b0 = c_ + F @ V(x, .06, .08); f.tube([b0, c_ + F @ V(x * 1.35, .06, .20), c_ + F @ V(x * 1.4, -.02, .29), c_ + F @ V(x * 1.2, -.09, .30)], [.045, .038, .028, .006], 'wood', 6, (.4, 2), soft=6, col=ro * (.9, 1.1)[j % 2])
            f.tube([c_ + F @ V(-s * .12, -.05, .0), c_ + F @ V(-s * .22, -.10, .08), c_ + F @ V(-s * .20, -.13, .19)], [.045, .036, .006], 'wood', 6, (.4, 2), soft=5, col=ro)
    f.meta['cull'] = False; o.append((f, 620)); t = Form('legs', R.leg, 75)
    for s in (-1, 1):
        q = lambda k: V(s * J[k][0], J[k][1], J[k][2]); L = spline([q('hip') + V(0, 0, .04), (q('hip') + q('kn')) / 2, q('kn'), q('an') + V(0, 0, .12), q('an')], 9); rr = np.array([.19, .20, .185, .165, .15, .155, .165, .18, .17]); KK = 'R' if s < 0 else 'L'
        for bn, a0, a1 in (('thigh' + KK, 0, 5), ('shin' + KK, 4, 9)):
            with t.on(R.rigid(bn)): t.tube(L[a0:a1], rr[a0:a1], 'mud', 11, (2, 1.7), (True, True), col=np.array([pt * (.8 if i % 2 else 1.) for i in range(a0, a1)]))
        for j in range(3):
            t0 = 2.1 * j + s; Q = [L[i] + V(cos(t0 + i * .5), sin(t0 + i * .5), 0) * rr[i] * 1.02 for i in range(1, 9)]; 
            for bn, a0, a1 in (('thigh' + KK, 0, 5), ('shin' + KK, 4, 8)):
                with t.on(R.rigid(bn)): t.tube(Q[a0:a1], [.026 - .002 * i for i in range(a0, a1)], 'wood', 5, (.3, 1.5), col=ro * (1., .75, .9)[j])
        with t.on(R.rigid('foot' + ('R' if s < 0 else 'L'))): lump(t, q('an') + V(0, -.07, -.015), (.185, .235, .095), 30 + s, dk * 1.15, 12, 6, .12); [t.tube([q('an') + V(x, -.20, -.03), q('an') + V(x * 1.5, -.33, -.05), q('an') + V(x * 1.7, -.40, -.095)], [.040, .030, .004], 'wood', 5, (.3, 1), soft=5, col=ro * .9) for x in (-.11, -.035, .045, .12)]
    t.meta['cull'] = False; o.append((t, 860)); p = Form('wreck', R.rigid('chest')); pl = ink('planks', '#9d8f73')                # the boat it has in its back: ribs over the left shoulder, planks, one of them still red
    for i, (y, k) in enumerate(((.20, 1.0), (.02, 1.12), (-.14, .92))):
        with p.on(R.rigid('shoulderL')): p.tube([V(.14, y + .05, 1.45), V(.22 * k, y + .03, 1.80), V(.44 * k, y, 1.93 * (.97 + .03 * k)), V(.68 * k, y - .03, 1.78), V(.76 * k, y - .05, 1.50)], [(.052, .040), (.050, .038), (.048, .036), (.040, .030), (.024, .020)], 'wood', 6, (.5, 3), soft=11, col=ink('wood', '#a49577') * (1, .92, .85)[i], up=(0, 1, 0), sq=3)
    with p.on(R.rigid('shoulderL')): p.ribbon([V(.30, .26, 1.90), V(.34, .02, 1.965), V(.31, -.20, 1.88)], .11, .012, 'planks', [V(.1, 0, 1)] * 3, (1, .17), soft=5, col=ink('planks', '#673d35')); p.ribbon([V(.58, .24, 1.845), V(.63, .02, 1.89), V(.58, -.20, 1.80)], .10, .012, 'planks', [V(.7, 0, .7)] * 3, (1, .17), soft=5, col=pl)
    for c_, tl, L, wd, cc in (((-.20, .50, 1.50), (-32, 14), .86, .15, '#a1967c'), ((.14, .54, 1.44), (16, 16), 1.06, .16, '#844c42'), ((-.44, .26, 1.42), (-50, 12), .70, .13, '#99876a'), ((.10, -.33, 1.16), (64, -4), .46, .10, '#999382')):
        with p.at(c_, ry(tl[0]) @ rx(-tl[1])): p.plate([(-wd / 2, -L / 2), (wd / 2, -L / 2 + .03), (wd / 2, L / 2 - .05), (.01, L / 2), (-wd / 2, L / 2 - .09)], .034, 'wood', col=ink('wood', cc), rep=1.); [p.ball((x, -.022, z), .010, 'rust', 5, 3) for x in (-wd * .25, wd * .25) for z in (-L * .32, L * .30)]
    p.meta['cull'] = False; o.append((p, 760)); u = Form('growth', R.rigid('chest')); rg = lambda c: ink('reeds', c)
    for i in range(13): x = math.radians(-60 + 10 * i); blade(u, (-.10 + .16 * sin(x), .24 + .05 * (i % 3), 1.80), (sin(x) * .8, .25 * (i % 2), 1), .32 + .14 * (i % 3), .036, rg(('#9d8f64', '#76794d', '#a49876')[i % 3]), (0, 0, -.35))
    [bulrush(u, (-.16 + .09 * i, .28, 1.80), (-.25 + .25 * i, .2, 1), .44 + .08 * (i % 2), rg('#7f7b50'), 1.4, '#714f3a') for i in range(3)]; fu = ink('wax', '#a4764e')
    for c_, d, k in (((-.40, -.14, 1.40), (-.8, -.5, .1), .11), ((-.42, -.08, 1.28), (-.9, -.3, 0), .085), ((-.33, -.25, 1.47), (-.6, -.8, .2), .07), ((.33, -.20, 1.12), (.8, -.6, 0), .09), ((.36, -.15, 1.02), (.9, -.4, 0), .07), ((.22, .46, 1.66), (.4, .8, .4), .12), ((.30, .42, 1.54), (.5, .8, .1), .09)):
        d = norm(V(*d)); M = aim(V(0, 0, 1), d)
        with u.at(V(*c_), M): u.lathe([(-.35 * k, .15 * k), (-.10 * k, .95 * k), (.02 * k, 1.12 * k), (.16 * k, .80 * k), (.22 * k, 0)], 'wax', 10, (1, 1), col=np.array([fu * .6, fu * .8, ink('wax', '#ada086'), fu, fu * .9])[:, None])
    u.meta['cull'] = False; o.append((u, 620)); return o
