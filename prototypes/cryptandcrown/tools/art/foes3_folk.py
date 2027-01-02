"""Act 3: the living of Last Hearth, the inn yard under the mountain. Dark wool and fur against the snow, one warm colour each."""
import math
import numpy as np
import foes_rigs as G, foes_town as TO, foes_people as PE, foes_big as BG, foes_bones as BO
from foes_clips import more, go, breathe
from foes_bones import ink
from foes_atlas import FACES
from foes3_host import shaggy, hoop
from hk_math import V, norm, rx, ry, rz
from form import Form, lin, smooth, spline
sin, cos, pi = math.sin, math.cos, math.pi
# ================================================================ moves
def folk_pool():
    S = TO.folk_shop(); R = S.R; P = G.Pool('folk3', S); st = more(R.STAND, **TO.REST, fR=[-.135, -.05, 0, 0, -20], fL=[.140, -.10, 0, 0, 18]); palm = lambda x, y, z: [x, y, z, 0, 0, 1, 0]
    who = dict(
     # the innkeeper: a mug held out in the right hand, the left on the hip
     ik=(more(st, hR=[-.30, -.36, 1.17, .0, -.10, 1, 0], eR=[-1, .5, -.1], hL=[.300, -.06, 1.08, -.5, -.6, -.5, 0], eL=[1, .55, 0], g=[0, .15], root=[0, 0, -.015, -2, 2, -5], ch=[-3, 0, 0], hd=[1, 0, 8]), dict(hL=palm(.44, -.42, 1.28), g=[0, 1], w=[0, -50], hd=[-5, 0, 2]), dict(hR=[-.26, -.48, 1.40, .0, -.14, 1, 0], hd=[-3, 7, 12], ch=[-5, 0, 3])),
     # the old gravedigger: both his weight and his right hand on the spade
     gd=(more(st, hR=[-.27, -.40, 1.18, .0, .0, 1, 0], eR=[-1, .5, -.2], hL=[.20, -.235, 1.10, -.8, -.5, .1, 0], eL=[1, .5, 0], g=[0, .25], root=[-.02, -.01, -.045, 8, -1, 4], sp=[5, 0, 0], ch=[8, 0, 0], hd=[-15, 0, 4]), dict(hL=palm(.28, -.47, 1.22), g=[0, .9], w=[0, -45], hd=[-18, 0, -8]), dict(hL=[.10, -.20, 1.36, -.8, -.2, .5, 0], g=[0, .4], hd=[-6, 6, 8])),
     # the fur trader: thumbs behind the straps
     ft=(more(st, hR=[-.19, -.235, 1.30, .3, -.2, 1, 0], hL=[.19, -.235, 1.30, -.3, -.2, 1, 0], eR=[-1, .1, -.5], eL=[1, .1, -.5], g=[0, 0], root=[0, .02, -.02, 4, 0, 4], ch=[1, 0, 0], hd=[-6, 0, -6]), dict(hR=palm(-.52, -.40, 1.34), g=[1, 0], w=[-50, 0], hd=[-8, -5, -12], ch=[-2, 0, -8]), dict(hR=palm(-.46, -.48, 1.22), hL=palm(.46, -.48, 1.22), g=[1, 1], w=[-50, -50], hd=[-10, 6, 0])),
     # the tinsmith: hammer low, the other hand turned up as if weighing something
     ts=(more(st, hR=[-.37, -.24, 1.02, -.05, -.8, .5, 0], hL=[.24, -.40, 1.14, 0, 0, 1, 0], eL=[1, .5, -.1], g=[0, .6], w=[0, -45], root=[0, 0, -.02, 2, -2, 8], ch=[2, 0, 0], hd=[2, 3, -6]), dict(hR=[-.34, -.42, 1.30, .1, -.5, 1, 0], hd=[-4, 0, 6]), dict(hL=[.34, -.46, 1.34, 0, 0, 1, 0], g=[0, 1], hd=[-5, -6, -10])),
     # a woodcutter: one hand on the rope of the bundle, the other free
     ma=(more(st, hR=[-.18, -.235, 1.34, .3, -.2, 1, 0], eR=[-1, .1, -.5], g=[0, .35], root=[0, .01, -.03, 7, 0, -6], sp=[3, 0, 0], ch=[3, 0, 0], hd=[-9, 0, 8]), dict(hL=palm(.44, -.40, 1.24), g=[0, 1], w=[0, -50], hd=[-12, 0, 12]), dict(hL=[.34, -.44, 1.46, 0, -.5, 1, 0], g=[0, .25], hd=[-10, 8, -6])),
     # a herder with a young goat in the arms
     mb=(more(st, hL=[.17, -.34, 1.10, -.9, -.3, .1, 0], eL=[1, .35, -.05], hR=[-.15, -.35, 1.10, .9, -.3, .1, 0], eR=[-1, .4, -.05], g=[.3, .3], root=[0, .02, 0, -3, 0, 5], ch=[-4, 0, 0], hd=[6, 4, -8]), dict(hR=palm(-.38, -.42, 1.28), g=[1, .3], w=[-50, 0], hd=[-3, -4, -12]), dict(hR=[-.19, -.40, 1.24, .8, -.5, .3, 0], g=[.7, .3], hd=[10, 7, 8])))
    for k, (b, g1, g2) in who.items():
        old = k == 'gd'; P.add(k + '_idle', breathe(66, b, 1., .8 if k != 'mb' else 1.1, 6), loop=True); P.add(k + '_talk', TO.chat(R.play, b, g1, g2, 76, .7 if old else 1.), loop=True)
        P.add(k + '_walk', go(34 if old else 30, b, .20 if old else .30, .20 if old else .27, .62, .05 if old else .08, .012, 1, .5, -.05 if old else -.03, toe=28 if old else 44, wide=.10, swing=dict(mb=0, ft=.1, ik=.12).get(k, .25)), loop=True, stride=(.40 if old else .57) / .62)
    return P
def tone(cs, n):
    """Colours along a tube that is drawn with n points."""
    cs = np.array(cs); return np.stack([np.interp(np.linspace(0, 1, n), np.linspace(0, 1, len(cs)), cs[:, i]) for i in range(3)], -1)
# ================================================================ things they wear
def furboots(S, b, c='#3a2a20', fc='#4b3d33', top=.42):
    return PE.shoes(S, b, c, top, 300, cuff=(.11, 'fur', ink('fur', fc), .026))
def furvest(S, b, c, c2, z0=1.02, off=.040, seed=3, open_=14, L=.085, tris=1000):
    """A sleeveless coat of fur, tufts standing off the shoulders and the hem."""
    W, R = S.W, S.R; m = Form('furvest', R.torso); k = ink('fur', c); T = W.on_trunk(b, off, z0, 1.525, open_, 360 - open_); W.cloth(m, T, 'fur', 18, 6, k, lining=('hide', k * .5), rep=(4, 2), lrows=2); shaggy(m, T, (.02, .12), L * 1.15, .030, 'fur', k, seed, 24, lift=.012); m.meta['cull'] = False; return (m, tris)
def furcollar(S, b, c, h=.07, tris=420, off=.044):
    """A thick roll of fur round the neck."""
    m = Form('furcollar', S.R.mantle); S.O.fur_collar(m, c, .36 + h, off, 168, 20, False); return (m, tris)
def scarf(S, b, c, tail=1, tris=230):
    m = Form('scarf', S.R.torso); k = ink('wool', c); S.W.collar(m, b, .07, .040, .030, 'wool', k, k * .5, n=14, z0=1.525)
    for i in range(tail): s = 1 - 2 * i; m.ribbon([V(s * .07, -.145, 1.545), V(s * .095, -.220, 1.45), V(s * .085, -.240, 1.24)], .080, .010, 'wool', [V(0, -1, .2)] * 3, (1, 1), soft=5, col=k); m.ribbon([V(s * .085, -.240, 1.25), V(s * .084, -.243, 1.20)], .080, .006, 'fringe', [V(0, -1, .1)] * 2, soft=2, col=k * 1.2, caps=False)
    return (m, tris)
def straps(S, m, c='#3a2a20', w=.042, k=1.):
    """Shoulder straps; k pulls them in for a slimmer body."""
    for s in (-1, 1): m.ribbon([V(s * .14, .20, 1.61), V(s * .155, .04, 1.620), V(s * .165 * k, -.135 * k, 1.50), V(s * .175 * k, -.205 * k, 1.34), V(s * .200 * k, -.155 * k, 1.18), V(s * .19 * k, .15, 1.13)], w, .009, 'strap', [V(0, .5, 1), V(0, 0, 1), V(0, -.8, .5), V(0, -1, 0), V(s, -.5, 0), V(s, .5, 0)], soft=11, col=ink('strap', c), caps=False)
def furhat(S, c, top='#4a3a30', earflaps=True, tris=420, z=1.875, seed=7):
    """A round hat with a thick roll of fur, flaps down over the ears."""
    m = Form('hat', S.R.rigid('head')); k = ink('fur', c); q = np.random.default_rng(seed)
    with S.B.headspace(m), m.at((0, .014, z), rx(-8)):
        m.lathe([(.02, .128, .146), (.075, .122, .140), (.118, .088, .102), (.134, .040, .046), (.137, 0, 0)], 'hide', 14, (4, 2), col=ink('hide', top)); a = np.linspace(0, 2 * pi, 17); m.tube([V(cos(t) * .140, sin(t) * .160, .022 + .008 * sin(3 * t)) for t in a], .046, 'fur', 8, (1.5, 7), (False, False), col=k, up=(0, 0, 1))
        for i in range(22): t = 2 * pi * (i + q.uniform(-.3, .3)) / 22; n = V(cos(t), sin(t), 0); p = n * V(.150, .172, 0) + V(0, 0, .045 + q.uniform(-.01, .03)); m.tube([p - n * .01 + V(0, 0, .02), p + n * .022 + V(0, 0, -.012), p + n * .020 + V(0, 0, -.055)], [(.015, .008), (.013, .007), (.002, .002)], 'fur', 4, (.4, .5), (False, False), up=(0, 0, 1), col=k * q.uniform(.8, 1.25))
        if earflaps:
            for s in (-1, 1): m.ribbon([V(s * .145, .01, .02), V(s * .150, -.005, -.07), V(s * .132, -.022, -.155)], .100, .030, 'fur', [V(s, 0, .1), V(s, -.1, 0), V(s, -.2, -.2)], (1, 1), soft=5, col=k, taper=None)
    return (m, tris)
def band(m, W, T, ts, c, mat='hem', w=.05): [W.line(m, T, [(x, t) for x in np.linspace(.01, .99, 22)], w, mat, ink(mat, cc), lift=.005) for t, cc in zip(ts, c)]
# ================================================================ the people
def innkeeper(S):
    """Keeps the last fire on the mountain road: stout and glad of you, apron over furs, a mug already poured."""
    W, R, K = S.W, S.R, S.K; b = 'stout'; f = 'innkeeper'; cc = '#5a302a'; o = [PE.head(S, f, b, 980), PE.hands(S, f, b, 400), PE.bare_arms(S, f, b, 1.25, tris=90)] + PE.shirt(S, b, 'wool', cc, .024, sleeves=(0, 1.40), soff=(.032, .060), tris=(300, 270), cuff=('hem', .08, '#84704e')) + [PE.skirt(S, b, 'wool', cc, .17, (.365, .340), k=10, amp=.14, off=.024, tris=540, na=28, nt=7, rep=(6, 3), trim='hem', tcol='#84704e', tw=.06), furvest(S, b, '#43342a', '#5a4638', 1.00, .044, 3, 22), furboots(S, b, top=.30)]
    a = Form('apron', R.skirt); wc = ink('linen', '#a08a68'); T = W.on_skirt(b, .044, 1.10, .30, (.365, .340), (0, 0), 7, .05); U = lambda x, t: T(1. + (np.asarray(x) - .5) * .36, t); W.cloth(a, U, 'linen', 9, 6, W.grad(wc, wc * .78, 7), lining=('linen', wc * .5), rep=(2, 2.5), lrows=1); [W.line(a, U, [(x, t) for x in np.linspace(.02, .98, 7)], .030, 'hem', ink('hem', '#7d3a2c'), lift=.004) for t in (.86, .94)]
    with a.on(R.torso): B = W.on_trunk(b, .040, 1.10, 1.42, -34, 34); W.cloth(a, lambda x, t: B(.5 + (np.asarray(x) - .5) * (.72 + .28 * (1 - np.asarray(t))), t), 'linen', 7, 4, wc, lining=('linen', wc * .5), rep=(1.6, 1.2), lrows=1)
    o.append((a, 330)); o.append(PE.belt(S, b, '#2e2019', 1.095, .060, .058, 'copper', tris=160, bw=.075)); o.append(furcollar(S, b, '#6f5744'))
    t = Form('towel', R.mantle); tc = ink('linen', '#8d9a94'); t.ribbon([V(.165, .215, 1.33), V(.17, .170, 1.56), V(.175, .00, 1.685), V(.18, -.205, 1.56), V(.175, -.255, 1.30)], .120, .014, 'linen', [V(0, 1, .2), V(0, .7, .7), V(0, 0, 1), V(0, -.8, .6), V(0, -1, .1)], (1, 2), soft=9, col=tc); o.append((t, 90))
    kb = Form('beltkeys', R.skirt); H_ = W.on_skirt(b, .080, 1.07, .5, (.34, .31), (0, 0), 5, 0); p, _ = W.spot(H_, .17, .02, 0.); TO.keyring(kb, np.array(p) + V(0, -.01, -.04), 3, .8); o.append((kb, 220))
    def hr(m, F, H, O):
        k = ink('hair', '#6b4630'); O.mane(m, F, k, [(s * a, .86 - .002 * a) for a in (2, 16, 32, 48) for s in (-1, 1)], lambda a: ((78 + abs(a) * .6) * (1 if a > 0 else -1), .50), .050, .014, (.008, .018), .014, 5); H.cap(m, F, [(0, .86), (30, .82), (55, .68), (75, .50), (100, .34), (130, .20), (180, .12)], .014, k, 24, 7, rep=(7, 1))
        for s in (-1, 1): p = H.on_head(F, s * 92, .50, .040); [m.ball(p + V(-s * .006, .010 * i, 0), (.030, .052 - .010 * i, .052 - .010 * i), 'hair', 8, 5, (1, 1), col=k * (1.0 + .18 * i)) for i in range(2)]; [m.ball(p + V(s * .012, cos(t) * .040, sin(t) * .040), (.018, .020, .020), 'hair', 5, 3, col=k * (1.25 if j % 2 else .9)) for j, t in enumerate(np.arange(7) * 2 * pi / 7)]
        for s in (-1, 1): H.lock(m, [H.on_head(F, s * 70, .52, .012), H.on_head(F, s * 68, .30, .026), H.on_head(F, s * 64, .12, .020)], .022, .009, k * 1.2, soft=6, n=5)
    o.append(PE.hair(S, f, hr, 860)); h = Form('band', R.rigid('head')); hc = ink('wool', '#84704e')
    with S.B.headspace(h): Q = [S.H.on_head(FACES[f], t, .86 - .0022 * abs(t), .026) for t in np.linspace(-100, 100, 15)]; h.tube(Q, [(.008, .030)] * 15, 'wool', 5, (1, 5), (True, True), col=hc, up=(0, 0, 1))
    o.append((h, 110)); l = Form('lamp')
    with K.held(l, 'R'):
        wd = ink('wood', '#7c5433')
        with l.at((0, -.100, 0)):
            l.lathe([(-.085, 0), (-.084, .062), (-.02, .066), (.088, .058), (.092, .050), (.070, .048)], 'wood', 11, (3, 1), col=np.array([wd * s for s in (.5, .8, 1, 1.15, 1.2, .4)])[:, None])
            with l.metal(): [hoop(l, (0, 0, z), r, .006, 'copper', 11, 4, rep=(3, .2), col=ink('copper', '#a06a42')) for z, r in ((-.055, .066), (.060, .062))]
            l.ball((0, 0, .084), (.052, .052, .026), 'snowfur', 9, 4, col=lin('#e8d8b4')); [l.ball((.030 * cos(t), .030 * sin(t) - .01, .104 + .008 * i), (.024, .024, .016), 'snowfur', 6, 3, col=lin('#efe2c2')) for i, t in enumerate((.3, 2.4, 4.4))]
        l.tube([(0, -.045, .062), (0, -.004, .058), (0, .004, 0), (0, -.004, -.050), (0, -.042, -.058)], [(.010, .014)] * 5, 'wood', 6, (.4, 1), soft=9, col=wd * .8)
    o.append((l, 420)); return o
def gravedigger(S):
    """The last of the nine who dug the old king's grave: bent, white-bearded, a bandaged hand, the spade that did it."""
    W, R, K = S.W, S.R, S.K; b = 'm'; f = 'gravedigger'; cc = '#3d3a3b'; o = [PE.head(S, f, b, 980), PE.hands(S, f, b, 420)] + PE.shirt(S, b, 'wool', cc, .026, sleeves=(0, 1.76), soff=(.030, .044), tris=(300, 290), rag=.04, cuff=('leather', .08, '#4b3526')) + [PE.skirt(S, b, 'wool', cc, .34, (.330, .310), (9, 16), 9, .14, .032, rag=.07, tris=460, nt=6, name='coat', rep=(5, 3), lining=('wool', ink('wool', '#6a4a30') * .7)), PE.trousers(S, b, 'wool', '#5a4636', .24, .014, 190), PE.shoes(S, b, '#2f241d', .36, 280, cuff=(.06, 'rags', ink('rags', '#6c6050'), .022)), PE.belt(S, b, '#75613f', strap='rope', buckle=None, h=.046, off=.046, tris=110, sag=.01)]
    bd = Form('bandage', R.rigid('handL')); wr = S.J['wr'] if 'wr' in S.J else None; g = R.sd('grip', 0) if False else None; lc = ink('bandage', '#c8baa0')
    w3 = S.J['wr']; el = S.J['el']; d = norm(w3 - el); [bd.tube([w3 + d * z + n for n in (np.cross(d, V(0, 1, 0)) * r * cos(t) + norm(np.cross(d, np.cross(d, V(0, 1, 0)))) * r * 1.25 * sin(t) + d * .012 * sin(t + z * 40) for t in np.linspace(0, 2 * pi, 10))], .009, 'bandage', 4, (.5, 3), (False, False), col=lc * q) for z, r, q in ((-.02, .036, 1), (.008, .036, .85), (.036, .040, 1.05), (.064, .042, .9), (.090, .040, 1))]; o.append((bd, 300))
    sh = Form('shawl', R.mantle); k = ink('wool', '#75603a'); T = W.on_shoulders(.040, -176, 176, low=.82, k=7, amp=.06, rag=W.ragged(5, 20, .10)); W.cloth(sh, T, 'wool', 22, 4, W.grad(k, k * .7, 5), lining=('wool', k * .4), rep=(6, 1.6), lrows=1); W.collar(sh, b, .075, .044, .034, 'wool', k * 1.1, k * .5, n=14, z0=1.525); o.append((sh, 460))
    p = Form('patches', R.skirt); T = W.on_skirt(b, .046, 1.06, .40, (.33, .31), (9, 16), 9, .14); [W.cloth(p, lambda x, y, a=a, t=t: T(a + (np.asarray(x) - .5) * .07, t + (np.asarray(y) - .5) * .20), 'wool', 3, 3, ink('wool', c), rep=(.4, .4)) for a, t, c in ((.20, .55, '#5a4636'), (.72, .36, '#75603a'), (.86, .74, '#565b58'))]; o.append((p, 60))
    l = Form('hiplight', R.skirt); H_ = W.on_skirt(b, .100, 1.06, .5, (.32, .30), (0, 0), 5, 0); q, _ = W.spot(H_, .25, .02, 0.)
    with l.at(np.array(q) + V(.02, 0, -.03)): BG.lantern(l, .95, frame='rust')
    o.append((l, 330))
    def hr(m, F, H, O):
        k = ink('hair', '#b5afa4'); H.cap(m, F, TO.SHORT, .014, k * .95, 22, 5, rep=(6, 1)); [H.lock(m, [H.on_head(F, t, .44, .016), H.on_head(F, t, .22, .036), H.on_head(F, t, .00, .050) + V(0, .01, -.05)], .054, .016, k * (.60 + .07 * (i % 4)), soft=6, n=5) for i, t in enumerate((84, 106, 130, 155, 180, -155, -130, -106, -84))]; H.beard(m, F, lambda a: .11 + .26 * smooth(abs(a), 24, 68), lambda a, q: .030 * (1 - .4 * q), k, 4, 18, 98); H.moustache(m, F, k * 1.15, .062, .017, .03, out=.003)
        [H.lock(m, [H.on_head(F, t, .05, .020), H.on_head(F, t * .8, .0, .030) + V(0, -.014, -.07), H.on_head(F, t * .45, 0, .020) + V(0, -.018, -.26 + .003 * abs(t))], .052, .018, k * (1.1 if i % 2 else .88), soft=7, up=(0, -1, 0), n=5) for i, t in enumerate((-34, -17, 0, 17, 34))]
    o.append(PE.hair(S, f, hr, 720)); o.append(TO.brimhat(S, 'worn', '#4a3b30', .250, .105, ('hem', '#75603a'), (-4, 8), 1.910, .020, None, .132, .020, 320)); t = Form('shovel')
    with K.held(t, 'R'):
        wd = ink('wood', '#6e553a'); K.pole(t, -.91, .22, .018, 'wood', wd, 7, rep=(1, 6), knots=1); t.tube([(0, 0, .20), (0, 0, .235)], .024, 'wood', 6, (.3, .3), col=wd * .8); t.tube([(-.075, 0, .245), (0, 0, .252), (.075, 0, .245)], [.016, .019, .016], 'wood', 6, (.3, 1), soft=5, col=wd * 1.1)
        with t.metal(): t.lathe([(-.89, .026), (-.73, .024), (-.725, .018)], 'rust', 7, (1, .8), caps=(True, False)); s_ = ink('steel', '#6d747c') if False else lin('#767d84'); t.grid(np.array([[V(x * w, .010 + .030 * abs(x) ** 1.5 * -1 + .012 * (1 - v), -.83 - .26 * v) for x in np.linspace(-1, 1, 7)] for v, w in ((0, .088), (.12, .100), (.55, .098), (.85, .066), (1., .012))]), 'steel', np.linspace(0, 1, 7), np.linspace(0, 1, 5), col=np.array([s_ * q for q in (.8, .9, 1, 1.25, 1.5)])[:, None]); t.grid(np.array([[V(-x * w, .022 + .030 * abs(x) ** 1.5 * -1 + .012 * (1 - v), -.83 - .26 * v) for x in np.linspace(-1, 1, 7)] for v, w in ((0, .088), (.12, .100), (.55, .098), (.85, .066), (1., .012))]), 'steel', np.linspace(0, 1, 7), np.linspace(0, 1, 5), col=s_ * .75)
    t.meta['cull'] = False; o.append((t, 420)); return o
def furtrader(S):
    """Trades pelts across the pass in any weather: half bear to look at, a fox brush on the hat, the stock on the back."""
    W, R = S.W, S.R; b = 'broad'; f = 'furtrader'; fc = '#4f3b2d'; hc = '#54392a'; k = ink('fur', fc); o = [PE.head(S, f, b, 970), TO.glove(S, '#3d2b20', b)] + PE.shirt(S, b, 'hide', hc, .026, sleeves=(0, 1.84), soff=(.034, .042), tris=(290, 300), cuff=('furtrim', .12, '#8a6b4c')) + [PE.skirt(S, b, 'hide', hc, .40, (.345, .325), (8, 12), 8, .12, .034, tris=440, name='coat', trim='furtrim', tcol='#8a6b4c', tw=.13, rep=(4, 2)), PE.trousers(S, b, 'wool', '#3c3f45', .30, .012, 140), furboots(S, b, '#32251c', '#8a6b4c', .46), PE.belt(S, b, '#2b1e17', 1.095, .075, .048, 'oldbone', tris=160, bw=.085)]
    c = Form('furcape', R.mantle); T = W.on_shoulders(.050, -172, 172, low=.72, k=8, amp=.05); W.cloth(c, T, 'fur', 22, 4, k, lining=('hide', k * .4), rep=(5, 1.2), lrows=1); shaggy(c, T, (.35, .66, .97), .14, .036, 'fur', k, 4, 18, lift=.03); o.append((c, 800)); o.append(furcollar(S, b, '#744a30', .085, 400, .062))
    o.append(PE.hair(S, f, lambda m, F, H, O: (H.cap(m, F, [(0, .86), (30, .82), (55, .66), (80, .40), (110, .22), (180, .10)], .016, ink('hair', '#1f1613'), 24, 6, rep=(7, 1)), [H.braid(m, [H.on_head(F, s * 82, .16, .030), H.on_head(F, s * 80, .05, .034) + V(s * .01, -.03, -.08), H.on_head(F, s * 78, .0, .03) + V(s * .012, -.075, -.24), H.on_head(F, s * 78, .0, .03) + V(s * .0, -.085, -.36)], .046, ink('hair', '#1f1613'), 7, rings=(8,), ringmat='copper') for s in (-1, 1)]), 520)); o.append(furhat(S, '#744a30', '#4f3323', True, 560))
    tl = Form('brush', R.rigid('head')); r = ink('fur', '#7c5034')
    with S.B.headspace(tl): Q = spline([V(.06, .17, 1.93), V(.10, .24, 1.90), V(.135, .285, 1.78), V(.125, .275, 1.62), V(.10, .24, 1.50)], 9); tl.tube(Q, [.020, .034, .046, .054, .056, .052, .042, .026, .004], 'fur', 8, (1, 4), col=np.array([r, r, r, r * 1.1, r * 1.1, r, lin('#b9ac98') * .8, lin('#cfc4b2') * .9, lin('#cfc4b2')]), up=(1, 0, 0)); q = np.random.default_rng(3); [tl.tube([Q[i] + n * .03, Q[i] + n * .060 + V(0, 0, -.04), Q[i] + n * .055 + V(0, 0, -.085)], [(.016, .008), (.012, .006), (.002, .002)], 'fur', 4, (.3, .4), (False, False), up=n, col=(r if i < 6 else lin('#c8bca8') * .9) * q.uniform(.8, 1.2)) for i in range(2, 8) for n in (V(cos(t), sin(t), 0) for t in q.uniform(0, 6.3, 4))]
    o.append((tl, 330)); p = Form('pack', R.rigid('chest')); wd = ink('wood', '#6a4c33')
    with p.at((0, .345, 1.38)):
        for s in (-1, 1): p.tube([(s * .20, -.06, -.42), (s * .215, -.07, .02), (s * .20, -.05, .46)], .018, 'wood', 6, (.4, 4), col=wd)
        for z in (-.34, .36): p.tube([(-.24, -.06, z), (.24, -.06, z)], .015, 'wood', 5, (.3, 2), col=wd * .85)
        for z, y, r_, L, c_ in ((-.26, .05, .105, .34, '#7a6049'), (-.05, .065, .120, .38, '#744a30'), (.175, .06, .112, .36, '#56504a'), (.35, .03, .080, .30, '#a8927a')):
            kk = ink('fur', c_); p.tube([(-L, y, z), (-L * .6, y, z), (0, y, z - .008), (L * .6, y, z), (L, y, z)], [r_ * .90, r_, r_ * .96, r_, r_ * .90], 'fur', 9, (1.5, 3), soft=5, col=kk); [p.ring((s * (L + .002), y, z), r_ * q_, .012, 'hide', 9, 4, rep=(2, .2), axis=(1, 0, 0)) for s in (-1, 1) for q_ in (.62, .28)]; q = np.random.default_rng(int(r_ * 1e4)); [p.tube([V(x, y + r_ * .85 * cos(a), z + r_ * .85 * sin(a)), V(x + q.uniform(-.03, .03), y + r_ * 1.12 * cos(a), z + r_ * 1.05 * sin(a) - .03), V(x + q.uniform(-.04, .04), y + r_ * 1.12 * cos(a), z + r_ * sin(a) - .085)], [(.026, .010), (.020, .008), (.002, .002)], 'fur', 4, (.4, .4), (False, False), up=(0, cos(a), sin(a) + .1), col=kk * q.uniform(.8, 1.3)) for x in np.linspace(-L * .85, L * .85, 7) for a in q.uniform(-.3, 1.2, 1)]
        for x in (-.15, .15): p.ribbon([(x, -.05, .44), (x, .05, .455), (x, .165, .36), (x, .195, .17), (x, .200, -.05), (x, .17, -.26), (x, .05, -.38), (x, -.05, -.38)], .034, .007, 'strap', [V(0, 0, 1), V(0, .2, 1), V(0, 1, .5), V(0, 1, 0), V(0, 1, 0), V(0, 1, -.3), V(0, .2, -1), V(0, 0, -1)], soft=14, col=ink('strap', '#2b1e17'), caps=False)
        for i, (x, c_) in enumerate(((-.31, '#744a30'), (.32, '#a8927a'))): kk = ink('fur', c_); p.tube([(x, .09, .12), (x * 1.1, .12, -.04), (x * 1.08, .11, -.22), (x * 1.0, .09, -.38)], [.012, .036, .044, .004], 'fur', 6, (.8, 2), soft=7, col=tone([kk, kk, kk, lin('#cfc4b2') * .8], 7), up=(1, 0, 0))
    straps(S, p, '#2b1e17', .046); p.meta['dark'] = .5; o.append((p, 1100)); return o
def tinsmith(S):
    """Mends kettles, pots and swords: lean, sooty apron, a cap with flaps, and pans that ring when walking."""
    W, R, K = S.W, S.R, S.K; b = 'm'; f = 'tinsmith'; lc = ink('worn', '#4a3326'); cc = '#3f4b50'; cu = ink('copper', '#8a5e42'); o = [PE.head(S, f, b, 970), TO.glove(S, '#4f3626', b)] + PE.shirt(S, b, 'quilt', cc, .026, sleeves=(0, 1.72), soff=(.032, .044), tris=(300, 290), collar=.055) + [PE.trousers(S, b, 'wool', '#4a4038', .26, .016, 200), furboots(S, b, '#30241c', '#6f6355', .36), PE.skirt(S, b, 'quilt', cc, .74, (.265, .250), (52, 54), 7, .09, .030, tris=260, nt=3, name='coat', trim='furtrim', tcol='#6f6355', tw=.16)]
    m = Form('apron', R.skirt); T = W.on_skirt(b, .046, 1.12, .44, (.285, .270), (0, 0), 5, .04); F = lambda a, t: T((np.asarray(a) - .5) * (.40 + .04 * np.asarray(t)) + 1., t); W.cloth(m, F, 'worn', 10, 6, W.grad(lc, lc * .72, 7), lining=('worn', lc * .4), rep=(2, 2), lrows=2); W.line(m, F, [(x, .50) for x in np.linspace(.20, .80, 6)], .11, 'leather', lc * .8, lift=.006); B = W.on_trunk(b, .042, 1.10, 1.46, -38, 38); Gb = lambda a, t: B(.5 + (np.asarray(a) - .5) * (.60 + .40 * (1 - np.asarray(t))), t)
    with m.on(R.torso): W.cloth(m, Gb, 'worn', 8, 5, lc, lining=('worn', lc * .4), rep=(2, 1), lrows=1); [m.ribbon([Gb(.5 + s * .44, .94), V(s * .120, -.110, 1.555), V(s * .115, .02, 1.610), V(s * .09, .15, 1.53), V(s * .02, .175, 1.34)], .036, .006, 'strap', [V(0, -1, .2), V(0, -.7, .7), V(0, 0, 1), V(0, .8, .6), V(0, 1, 0)], soft=10, col=ink('strap', '#2e2019'), caps=False) for s in (-1, 1)]; [W.button(m, Gb, .5 + s * .44, .92, .018, 'copper') for s in (-1, 1)]
    o.append((m, 560)); o.append(PE.belt(S, b, '#2b1e17', 1.110, .062, .058, 'copper', tris=160)); o.append(scarf(S, b, '#8a4630', 0, 130)); t = Form('tools', R.skirt); H_ = W.on_skirt(b, .075, 1.08, .5, (.28, .26), (0, 0), 5, 0)
    for a, L in ((.15, .20), (.19, .24), (.23, .18)): p, _ = W.spot(H_, a, .02, .0); p = np.array(p); t.tube([p + V(0, 0, .04), p + V(.008, 0, -L * .5), p + V(.010, 0, -L)], [(.012, .012), (.009, .008), (.016, .005)], 'steel', 5, (.3, 1), col=lin('#70757f'), up=(0, 1, 0))
    with t.metal():
        for a, r, d in ((.74, .085, .16), (.80, .068, .20)):                   # two pans at the hip
            p, M = W.spot(H_, a, .02, .012); p = np.array(p)
            t.tube([p + V(0, 0, .02), p + V(0, 0, -d + r * .4)], [(.010, .005)] * 2, 'rust', 4, (.2, 1)); n = norm(V(p[0], p[1], 0)); c = p + V(0, 0, -d - r * .6) + n * .012; th = math.degrees(math.atan2(n[1], n[0]))
            with t.at(c, rz(th) @ ry(90)): t.lathe([(-.008, 0), (-.006, r * .84), (.022, r), (.024, r * .92), (.004, r * .76), (.006, 0)], 'copper', 12, (2, 1), col=np.array([cu * s for s in (.8, .9, 1.3, 1, .7, .8)])[:, None])
    o.append((t, 420)); p = Form('pack', R.rigid('chest'))                     # kettles and a lantern on a frame
    with p.at((0, .30, 1.36)):
        wd = ink('wood', '#5f452f'); p.box((.40, .20, .40), 'leather', (0, 0, -.06), (.90, .92), bevel=.3, rep=(1.5, 1.2), col=ink('leather', '#5c3f2b')); p.box((.42, .22, .10), 'worn', (0, 0, .145), (.9, .9), bevel=.35, rep=(1, .4), col=lc * .9); p.tube([(-.27, .0, .24), (.27, .0, .24)], .016, 'wood', 6, (.3, 2), col=wd)
        with p.metal():
            for x, r, c_ in ((-.125, .100, cu), (.105, .085, lin('#8a9096'))): p.lathe([(.20, 0), (.205, r * .75), (.25, r), (.31, r * .97), (.355, r * .62), (.362, r * .66), (.372, r * .5), (.385, r * .16), (.405, r * .16), (.41, 0)], 'copper' if x < 0 else 'steel', 12, (2, 1), origin=(x, 0, 0), col=c_) if False else None
            for x, r, c_, mt in ((-.125, .100, cu, 'copper'), (.110, .086, lin('#8a9096'), 'steel')):
                with p.at((x, .01, 0)): p.lathe([(.20, 0), (.205, r * .75), (.25, r), (.31, r * .97), (.355, r * .62), (.362, r * .66), (.372, r * .5), (.385, r * .16), (.405, r * .16), (.41, 0)], mt, 12, (2, 1), col=c_); p.tube([(-r * .8, 0, .33), (-r * .75, 0, .44), (0, 0, .48), (r * .75, 0, .44), (r * .8, 0, .33)], .008, 'rust', 5, (.3, 2), soft=9); p.tube([(0, r * .9, .26), (0, r * 1.35, .30), (0, r * 1.6, .37)], [.024, .016, .011], mt, 6, (.5, .6), col=c_, soft=5)
            with p.at((.0, .115, -.06), rx(-90)): p.lathe([(-.008, 0), (-.006, .115), (.026, .140), (.028, .128), (.004, .10), (.006, 0)][::1], 'copper', 14, (2, 1), col=np.array([cu * s for s in (.8, .9, 1.3, 1, .75, .85)])[:, None])
        with p.at((.265, .02, .22)): BG.lantern(p, .90, frame='copper')
    straps(S, p, '#2e2019', .038, .94); p.meta['dark'] = .5; o.append((p, 1250))
    def hr(m, F, H, O): k = ink('hair', '#8b857c'); H.cap(m, F, TO.SHORT, .012, k, 22, 5, rep=(6, 1)); H.moustache(m, F, k * 1.15, .058, .016, .03, out=.003, curl=.02); [H.lock(m, [H.on_head(F, t, .40, .014), H.on_head(F, t, .22, .028), H.on_head(F, t, .08, .032)], .048, .015, k * (.85 + .15 * (i % 2)), soft=6, n=5) for i, t in enumerate((120, 150, 180, -150, -120))]
    o.append(PE.hair(S, f, hr, 330)); o.append(furhat(S, '#6f6355', '#5c3f2b', True, 480)); g = Form('goggles', R.rigid('head'))
    with S.B.headspace(g), g.metal(): [hoop(g, V(s * .038, -.184, 1.908), .028, .008, 'rust', 10, 5, rep=(2, .2), axis=(s * .18, -1, .25), col=ink('rust', '#5d4a3c')) for s in (-1, 1)]; [g.ball(V(s * .038, -.176, 1.906), (.027, .010, .027), 'ice', 8, 4, col=lin('#3a4a50')) for s in (-1, 1)]
    with S.B.headspace(g): g.tube([V(cos(t) * .188, .014 + sin(t) * .206, 1.905 + .018 * sin(t)) for t in np.linspace(-1.35, pi + 1.35, 19)], [(.006, .014)] * 19, 'strap', 4, (.3, 5), col=ink('strap', '#2e2019'), up=(0, 0, 1))
    o.append((g, 260)); h = Form('hammer')
    with K.held(h, 'R'):
        K.pole(h, -.10, .34, .016, 'wood', ink('wood', '#7a5433'), 7, rep=(1, 3))
        with h.metal(): h.box((.050, .130, .055), 'steel', (0, .01, .35), bevel=.25, rep=(.5, .5), col=lin('#767d86')); h.ball((0, -.075, .35), (.032, .032, .032), 'steel', 8, 5, col=lin('#a5abb4')); h.lathe([(.31, .022), (.32, .025), (.385, .025), (.39, .016)], 'steel', 7, (1, .4), col=lin('#5d626c'), caps=(False, True))
    return o + [(h, 200)]
def mountain1(S):
    """A woodcutter of Last Hearth: green hooded cape, the day's wood roped on the back, the axe through it."""
    W, R = S.W, S.R; b = 'm'; f = 'mountain1'; gr = '#3f5140'; gk = ink('wool', gr); o = [PE.head(S, f, b, 960), TO.glove(S, '#4f3626', b)] + PE.shirt(S, b, 'wool', '#6b4a33', .024, sleeves=(0, 1.78), soff=(.028, .038), tris=(280, 280)) + [PE.skirt(S, b, 'wool', '#6b4a33', .62, (.300, .285), (8, 12), 8, .11, .030, tris=340, nt=4, trim='hem', tcol='#857150', tw=.10), PE.trousers(S, b, 'hide', '#4c3c30', .24, .016, 200), furboots(S, b, '#32251c', '#5f5143', .44), PE.belt(S, b, '#2e2019', 1.09, .060, .044, 'copper', tris=150)]
    c = Form('cape', R.mantle); W.shouldercape(c, -172, 172, .74, 'wool', gk, ('wool', gk * .45), na=22, nt=4, off=.040, k=8, amp=.05, rep=(4, 1), trim='hem', tcol=ink('hem', '#857150'), tw=.05); o.append((c, 620)); h = Form('hood', R.rigid('head')); S.G.hood(h, 'wool', gk, gk * .45, drape=.5, open_=62, off=.034, peak=.016, tail=.050, low=-.02); o.append((h, 700)); o.append(furcollar(S, b, '#6a5a4a', .05, 380, .050))
    def hr(m, F, H, O): k = ink('hair', '#634029'); H.cap(m, F, [(0, .84), (25, .80), (50, .66), (75, .50), (180, .30)], .006, k * .8, 20, 5, rep=(6, 1)); [H.lock(m, [H.on_head(F, t + 10, .84, .012), H.on_head(F, t + 4, .76, .026), H.on_head(F, t - 6, .67 + .02 * (i % 2), .014)], .050, .018, k * (.85 + .15 * (i % 3)), soft=6, n=5) for i, t in enumerate((-40, -26, -12, 2, 16, 30, 43))]; H.beard(m, F, lambda a: .10 + .26 * smooth(abs(a), 24, 66), lambda a, q: .016 * (1 - .6 * q), k, 4, 18, 78); H.moustache(m, F, k * 1.1, .050, .014, .04, out=.002); [H.lock(m, [H.on_head(F, t, .05, .018), H.on_head(F, t * .8, .0, .024) + V(0, -.010, -.045), H.on_head(F, t * .5, 0, .016) + V(0, -.016, -.115)], .046, .016, k * (1.1 if i % 2 else .9), soft=6, up=(0, -1, 0), n=5) for i, t in enumerate((-27, -9, 9, 27))]
    o.append(PE.hair(S, f, hr, 560)); p = Form('wood', R.rigid('chest')); q = np.random.default_rng(11)
    with p.at((0, .335, 1.34)):
        for i, (y, z) in enumerate([(.00, -.20), (.10, -.19), (-.02, -.08), (.10, -.06), (.17, -.12), (-.01, .05), (.11, .06), (.18, .01), (.03, .17), (.13, .17), (.07, .27)]):
            r = q.uniform(.046, .058); L = q.uniform(.30, .40); x = q.uniform(-.05, .05); br = ink('bark', ('#4d3b2e', '#5d4a3a', '#43362d')[i % 3]); A, B_ = V(x - L, y + q.uniform(-.02, .02), z + q.uniform(-.02, .02)), V(x + L, y + q.uniform(-.02, .02), z + q.uniform(-.02, .02)); p.tube([A, (A + B_) / 2, B_], r, 'bark', 7, (1, 2), (False, False), col=br); d = norm(B_ - A)
            for s, e in ((-1, A), (1, B_)): p.tube([e - d * s * .006, e + d * s * .004], [r * 1.0, r * .80], 'wood', 7, (.5, .1), (False, True), col=ink('wood', '#a8865a'))
        for x in (-.15, .15): p.tube([V(x, .07 + cos(t) * .17, .03 + sin(t) * .31) for t in np.linspace(0, 2 * pi, 15)], .013, 'rope', 5, (.3, 8), (False, False), col=ink('rope', '#8c7650'), up=(1, 0, 0))
        K = S.K
        with p.at((.05, .235, .06), ry(64) @ rz(90)):
            K.pole(p, -.42, .30, .017, 'wood', ink('wood', '#7a5433'), 7, rep=(1, 4))
            with p.metal(): p.plate([(.018, .20), (.11, .165), (.135, .245), (.115, .325), (.018, .29), (-.035, .285), (-.035, .205)], .030, 'steel', col=lin('#8a9199')) if False else p.box((.16, .034, .10), 'steel', (.055, 0, .245), (.5, .9), bevel=.2, rep=(.8, .5), col=lin('#8a9199'))
    straps(S, p, '#8c7650', .030, .79); p.meta['dark'] = .5; o.append((p, 1250)); return o
def kid(m):
    """A young goat asleep on folded legs, nose to the left shoulder."""
    br = ink('fur', '#a5805a'); dk = ink('fur', '#4b382b'); wh = ink('fur', '#cbb89c'); m.tube([(-.205, -.01, .0), (-.15, 0, .01), (-.03, 0, .0), (.09, 0, .015), (.14, -.005, .03)], [.040, .088, .096, .088, .050], 'fur', 9, (1.5, 2), soft=8, col=tone([dk, br, br, br, wh], 8), up=(0, 0, 1)); m.tube([(.09, .0, .05), (.15, -.01, .12), (.175, -.03, .185)], [.056, .044, .038], 'fur', 8, (1, 1), soft=5, col=tone([br, br, br], 5), up=(0, 1, 0))
    with m.at((.175, -.035, .200), rz(-24) @ rx(16), 1.28):
        m.tube([(0, .030, .010), (0, -.010, .012), (0, -.060, -.008), (0, -.100, -.022), (0, -.112, -.026)], [(.030, .032), (.040, .042), (.030, .032), (.021, .022), (.006, .008)], 'fur', 8, (1, 1), soft=9, col=tone([br, br, br * 1.1, wh, dk], 9), up=(0, 0, 1)); m.tube([(0, -.02, .046), (0, -.07, .026), (0, -.10, .004)], [(.010, .006), (.009, .005), (.004, .003)], 'fur', 5, (.2, .5), col=wh, up=(0, 0, 1))
        for s in (-1, 1): m.ribbon([V(s * .030, .012, .030), V(s * .070, .010, .020), V(s * .098, -.004, -.018)], .034, .008, 'fur', [V(0, -1, .3)] * 3, (.5, .5), soft=5, col=dk); m.ball((s * .034, -.030, .018), (.008, .010, .011), 'flat', 6, 4, col=lin('#15100d')); m.tube([(s * .016, .012, .044), (s * .020, .020, .072), (s * .020, .030, .090)], [.010, .007, .002], 'oldbone', 5, (.3, .5), col=ink('oldbone', '#6b5c48'), soft=5)
    for x, s in ((.11, 1), (.03, 1), (-.10, 1), (-.16, 1)): m.tube([(x, -.040, -.02), (x + .040, -.085, -.065), (x - .005, -.098, -.115), (x + .012, -.104, -.155)], [.034, .024, .015, .013], 'fur', 6, (.5, 1), soft=6, col=tone([br, br, dk, dk], 6), up=(1, 0, 0)); m.ball((x + .014, -.106, -.165), (.015, .018, .014), 'leather', 5, 3, col=lin('#1e1815'))
    m.tube([(-.20, .0, .02), (-.235, -.01, .05), (-.245, -.02, .09)], [.020, .018, .003], 'fur', 5, (.4, .5), soft=5, col=dk)
def mountain2(S):
    """A herder with a long plait and a red headscarf, a young goat in the arms out of the snow."""
    W, R = S.W, S.R; b = 'w'; f = 'mountain2'; rd = '#70332c'; sk = '#34444f'; o = [PE.head(S, f, b, 960, ears=False), PE.hands(S, f, b, 400)] + PE.shirt(S, b, 'wool', '#503a40', .022, sleeves=(0, 1.72), soff=(.030, .056), tris=(280, 290), cuff=('hem', .09, '#8d7650')) + [PE.skirt(S, b, 'wool', sk, .15, (.345, .325), k=10, amp=.14, off=.024, tris=560, na=28, nt=8, rep=(6, 4)), furvest(S, b, '#6f5a45', '#8a735a', .98, .040, 6, 20, .080, 960), furboots(S, b, top=.26)]
    bn = Form('bands', R.skirt); T = W.on_skirt(b, .030, 1.10, .15, (.345, .325), (0, 0), 10, .14); [W.line(bn, T, [(x, t) for x in np.linspace(0, 1, 30)], w, m_, ink(m_, c), lift=.004) for t, w, m_, c in ((.95, .050, 'hem', '#8d7650'), (.86, .030, 'hem', rd), (.79, .022, 'hem', '#8d7650'))]; o.append((bn, 330)); o.append(PE.belt(S, b, rd, strap='hem', buckle=None, h=.075, off=.046, tris=120))
    sc = Form('scarf', R.rigid('head')); F = FACES[f]; k = ink('wool', rd)
    with S.B.headspace(sc): S.H.cap(sc, F, [(0, .80), (30, .76), (55, .58), (80, .36), (110, .16), (150, .04), (180, .0)], .026, lin('#ffffff'), 24, 7); sc.ball(S.H.on_head(F, 180, .10, .032), (.036, .028, .028), 'wool', 7, 5, col=k); [sc.ribbon([S.H.on_head(F, 180, .10, .040), S.H.on_head(F, 180 - s * 6, .0, .052) + V(s * .03, 0, -.05), S.H.on_head(F, 180 - s * 6, 0, .055) + V(s * .07, .01, -.18)], .070, .006, 'wool', [V(0, 1, .2)] * 3, soft=5, col=k) for s in (-1, 1)]
    o.append((TO._swap(sc, 'hair', 'wool', k), 440)); o.append(furcollar(S, b, '#86705a', .05, 420, .028)); hc = ink('hair', '#1c1310')
    def hr(m, F, H, O):
        O.mane(m, F, hc, [(s * a, .80 - .003 * a) for a in (1, 14, 30) for s in (-1, 1)], lambda a: ((62 + abs(a) * .5) * (1 if a > 0 else -1), .50), .046, .012, (.008, .016), .012, 4); p = H.on_head(F, -96, .14, .030); H.braid(m, [p, p + V(-.020, -.035, -.10), p + V(-.022, -.100, -.24), p + V(-.016, -.125, -.42), p + V(-.004, -.130, -.58)], .056, hc, 9, rings=(10,), ringmat='gold')
        H.cap(m, F, [(0, .80), (30, .76), (60, .60), (85, .40), (120, .30), (180, .20)], .008, hc, 20, 5, rep=(6, 1))
    o.append(PE.hair(S, f, hr, 620)); g = Form('goat', R.rigid('chest'))
    with g.at((.0, -.325, 1.215)): kid(g)
    g.meta['cull'] = False; o.append((g, 900)); return o
