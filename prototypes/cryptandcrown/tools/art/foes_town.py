"""The living: hired guard, archer and healer, and the people of Stonewell. Their moves first, then their clothes."""
import math
import numpy as np
import foes_shop
from hk_math import V, norm, rx, ry, rz, aim
from form import Form, lin, smooth, spline, table
from foes_atlas import FACES
from foes_shop import shop
from foes_clips import more, add, go, breathe, arr, sin, cos, pi
import foes_rigs as G, foes_people as PE, foes_bones as BO
from foes_bones import ink
# ================================================================ bodies of the town: stout, broad, old
T_ = foes_shop._R0
TOWNB = dict(TR=dict(broad=[(.84, .165, .110, .115), (.92, .186, .126, .138), (1.00, .196, .136, .142), (1.08, .196, .140, .130), (1.16, .194, .140, .124), (1.25, .212, .148, .132), (1.34, .240, .160, .150), (1.42, .252, .154, .160), (1.49, .226, .124, .144), (1.535, .160, .092, .116), (1.565, .092, .066, .086), (1.60, .076, .060, .070), (1.66, .074, .058, .064)],
                     stout=[(.84, .175, .130, .120), (.92, .204, .165, .145), (1.00, .222, .190, .150), (1.08, .228, .204, .140), (1.16, .222, .200, .130), (1.25, .212, .178, .128), (1.34, .212, .158, .136), (1.42, .214, .142, .140), (1.49, .190, .114, .124), (1.535, .136, .084, .102), (1.565, .082, .066, .080), (1.60, .068, .060, .068), (1.66, .066, .058, .064)]),
             AR=dict(broad=[(-.28, .034), (-.18, .072), (-.05, .098), (.15, .098), (.45, .084), (.75, .070), (1.0, .062), (1.18, .070), (1.4, .066), (1.75, .048), (2.0, .040)], stout=[(-.28, .032), (-.18, .066), (-.05, .088), (.15, .086), (.45, .070), (.75, .060), (1.0, .055), (1.18, .060), (1.4, .057), (1.75, .042), (2.0, .035)]),
             LG=dict(broad=[(.99, .096), (.90, .106), (.78, .098), (.65, .084), (.56, .076), (.50, .072), (.42, .078), (.34, .078), (.24, .062), (.15, .050), (.10, .050)], stout=[(.99, .098), (.90, .108), (.78, .100), (.65, .084), (.56, .074), (.50, .070), (.42, .076), (.34, .076), (.24, .060), (.15, .048), (.10, .048)]))
def folk_shop(): return shop('folk', builds=TOWNB)
def merc_shop(): return shop('merc', builds=TOWNB)
KIDJ = dict(neck=(0, .012, 1.515), head=(0, .002, 1.560), shoulder=(.06, .01, 1.46), sh=(.165, .015, 1.455), el=(.265, .040, 1.185), wr=(.325, -.025, .945), hip=(.080, 0, .965), kn=(.095, -.012, .535), an=(.100, .018, .105), ball=(.110, -.110, .025))
KIDB = dict(TR=dict(kid=[(.84, .132, .092, .092), (.92, .146, .102, .106), (1.00, .150, .108, .108), (1.08, .144, .110, .100), (1.16, .138, .108, .096), (1.25, .142, .108, .098), (1.34, .152, .106, .102), (1.42, .154, .098, .102), (1.49, .136, .082, .092), (1.535, .098, .064, .078), (1.565, .062, .054, .064), (1.60, .054, .050, .058), (1.66, .053, .048, .056)]),
            AR=dict(kid=[(-.28, .026), (-.18, .046), (-.05, .058), (.15, .056), (.45, .048), (.75, .043), (1.0, .041), (1.18, .044), (1.4, .042), (1.75, .034), (2.0, .030)]), LG=dict(kid=[(.99, .078), (.90, .082), (.78, .076), (.65, .066), (.56, .060), (.50, .057), (.42, .060), (.34, .059), (.24, .050), (.15, .042), (.10, .042)]))
def kid_shop(): return G.headat(shop('kid', J=KIDJ, builds=KIDB, head=1.62, legs=[(.99, .076, .004), (.80, .086, -.004), (.60, .094, -.012), (.535, .095, -.012), (.46, .096, -.004), (.36, .097, .010), (.24, .099, .014), (.10, .100, .016)]))
# ================================================================ hired help
def merc_pool():
    S = merc_shop(); R = S.R; P = G.Pool('merc', S); play = R.play; K = R.clips(); B = R.READY; SH = [.10, -.40, 1.16, 0, -.06, 1, 0]
    g = more(B, root=[0, 0, -.055, 3, 0, -12], hR=[-.40, -.20, 1.08, -.15, -.55, .8, 0], hL=SH, eL=[1, .5, -.3], g=[0, 0]); sh = lambda ps, k=SH: [dict(p, hL=np.array(k, float), eL=np.array([1, .5, -.3])) for p in ps]
    P.add('mg_idle', breathe(60, g, 1., .9, 5), loop=True); P.add('mg_walk', go(30, g, .33, .30, .60, .10, .016, 3, .5, -.05, wide=.11, swing=.35), loop=True, stride=.63 / .60); P.add('mg_run', go(19, more(g, hR=[-.42, .02, 1.12, -.2, -.5, .9, 0], hL=[.16, -.36, 1.18, 0, -.08, 1, 0]), .50, .36, .36, .19, .034, 9, .8, -.085, wide=.095, swing=.7), loop=True, stride=.86 / .36)
    def ease_(ps, b):
        m = len(ps); out = []
        for i, p in enumerate(ps): w = float(max(1 - smooth(i, 0, 3), smooth(i, m - 6, m - 1))); out.append({a: (p[a] * (1 - w) + np.array(b[a], float) * w if a in b else p[a]) for a in p})
        return out
    P.add('mg_attack', ease_(sh(K['swing1']['poses'], [.20, -.30, 1.16, .1, -.06, 1, 0]), g), hit=7); P.add('mg_attack2', ease_(sh(K['stab']['poses'], [.22, -.28, 1.16, .1, -.06, 1, 0]), g), hit=6)
    dth = lambda b: ease_(K['death']['poses'][:1] + K['death']['poses'][1:], b)[:3] + K['death']['poses'][3:]
    P.add('mg_death', dth(g), back=False)
    a = more(B, root=[0, 0, -.045, 1, 0, -12], hR=[-.33, -.14, 1.02, -.1, -1, .1, 0], hL=[.36, -.32, 1.10, .10, -.50, 1, 0], g=[.35, 0], eR=[-1, .5, 0]); P.add('ma_idle', breathe(60, a, 1., 1., 6), loop=True); P.add('ma_walk', go(30, a, .34, .30, .60, .10, .016, 2, .7, -.045, wide=.10, swing=.7), loop=True, stride=.64 / .60); P.add('ma_run', go(19, more(a, hL=[.36, -.18, 1.10, .1, -.7, .8, 0]), .50, .37, .36, .20, .035, 8, 1., -.09, wide=.09, swing=1.1), loop=True, stride=.87 / .36)
    ps = K['shoot']['poses']; src_ = np.r_[np.linspace(0, 10, 12), 11, 12, 13, 14, np.linspace(14, 21, 9)[1:]]; mix_ = lambda t: {k: ps[int(t)][k] * (1 - t % 1) + ps[min(21, int(t) + 1)][k] * (t % 1) for k in ps[0]}; P.add('ma_shoot', ease_([mix_(t) for t in src_], a), hit=12, src='weaponL'); P.add('ma_death', dth(a), back=False)
    h = more(B, root=[0, 0, -.02, 0, 0, -6], hR=[-.34, -.42, 1.26, 0, 0, 1, 0], hL=[.24, -.24, 1.14, -.2, -.35, 1, 0], eR=[-1, .5, -.3], eL=[1, .5, -.2], g=[.9, 0], w=[-62, 0], hd=[0, 0, 8])
    P.add('mh_idle', breathe(66, h, 1., 1., 5), loop=True); P.add('mh_walk', go(32, h, .32, .28, .60, .09, .014, 2, .6, -.04, wide=.095, swing=.3), loop=True, stride=.60 / .60); P.add('mh_run', go(20, h, .46, .34, .36, .17, .032, 8, .8, -.08, wide=.09, swing=.5), loop=True, stride=.80 / .36)
    up = dict(root=[0, .04, .0, -5, 0, 4], sp=[-4, 0, 0], ch=[-9, 0, 4], hd=[-14, 0, -4], hR=[-.36, -.26, 1.94, 0, 0, 1, 0], hL=[.30, -.22, 1.24, -.3, -.3, 1, 0], eR=[-1, .1, -.2], up=[14, 0], w=[-30, 0]); ot = dict(root=[0, -.10, -.07, 8, 0, 10], sp=[4, 0, 4], ch=[7, 0, 12], hd=[-10, 0, -18], hR=[-.12, -.76, 1.46, 0, 0, 1, 0], eR=[-.8, .2, -.6], w=[-40, 0], fL=[.15, -.28, 0, 0, 10], fR=[-.16, .12, 0, 26, -22])
    P.add('mh_cast', play([(0, 's', {}), (9, 's', up), (11, 'l', dict(up, root=[0, .045, .004, -6, 0, 4])), (15, 'i', ot), (20, 'l', dict(ot, root=[0, -.10, -.075, 8, 0, 11])), (31, 's', {})], h, 32), hit=15, src='weaponR'); P.add('mh_death', dth(h), back=False); return P
# ================================================================ townspeople
def chat(play, b, g1, g2, n=72, nod=1.):
    """Talking: two gestures, the head going with the words."""
    ps = play([(0, 's', {}), (10, 's', g1), (17, 's', dict(g1, **{k: [*(np.array(v, float)[:3] + (0, -.03, .04)), *v[3:]] for k, v in g1.items() if k in ('hR', 'hL')})), (26, 's', g1), (36, 's', {}), (46, 's', g2), (53, 's', dict(g2, **{k: [*(np.array(v, float)[:3] + (0, -.02, .05)), *v[3:]] for k, v in g2.items() if k in ('hR', 'hL')})), (61, 's', g2), (n, 's', {})], b, n + 1)[:-1]
    for f, p in enumerate(ps): a = 2 * pi * f / n; p['hd'] = p['hd'] + np.array([2.6 * nod * sin(5 * a) + 1.5 * sin(3 * a + 1), 2.5 * sin(2 * a), 4 * sin(a + .5)]); p['ch'] = p['ch'] + np.array([.8 * sin(2 * a), 1. * sin(a), 2 * sin(a)]); p['root'] = p['root'] + np.array([.010 * sin(a), 0, 0, 0, 1. * sin(a), 0])
    return ps
REST = dict(hR=[-.35, -.10, .98, -.1, -1, -.15, 0], hL=[.35, -.10, .98, .1, -1, -.15, 0], eR=[-.8, .9, 0], eL=[.8, .9, 0], g=[.35, .35])
def folk_pool():
    S = folk_shop(); R = S.R; P = G.Pool('folk', S); play = R.play; st = more(R.STAND, **REST, fR=[-.130, -.05, 0, 0, -20], fL=[.140, -.10, 0, 0, 18]); palm = lambda x, y, z: [x, y, z, 0, 0, 1, 0]
    who = dict(
     rv=(more(st, root=[0, 0, -.045, 8, 0, 0], sp=[6, 0, 0], ch=[9, 0, 0], hd=[-16, 0, 6], hR=[-.30, -.40, 1.02, .03, -.06, 1, 0], hL=[.15, -.30, 1.20, -.6, -.6, .5, 0], g=[0, .3]), dict(hL=palm(.30, -.48, 1.28), g=[0, 1], w=[0, -50], hd=[-20, 0, -4]), dict(hL=[.24, -.52, 1.46, 0, -.6, 1, 0], g=[0, .25], hd=[-12, 0, 14])),
     sm=(more(st, hR=[-.40, -.22, .98, -.05, -.75, -.5, 0], hL=[.245, .02, 1.06, -1, -.25, 0, 0], eL=[1, .35, .05], g=[0, .1], root=[0, 0, -.02, -1, 0, -6], ch=[-3, 0, 0], hd=[2, 0, 8]), dict(hR=[-.40, -.40, 1.20, .1, -.5, 1, 0], hd=[-4, 0, -4]), dict(hL=palm(.40, -.42, 1.22), g=[0, 1], w=[0, -50], hd=[-4, 6, 12])),
     mr=(more(st, hR=[-.17, -.225, 1.32, .3, -.2, 1, 0], hL=[.17, -.225, 1.32, -.3, -.2, 1, 0], eR=[-1, .1, -.5], eL=[1, .1, -.5], g=[0, 0], root=[0, .02, -.03, 7, 0, 0], sp=[3, 0, 0], ch=[3, 0, 0], hd=[-10, 0, 0]), dict(hR=palm(-.50, -.42, 1.30), g=[1, 0], w=[-50, 0], hd=[-12, -5, -12], ch=[1, 0, -8]), dict(hR=palm(-.46, -.46, 1.24), hL=palm(.46, -.46, 1.24), g=[1, 1], w=[-50, -50], hd=[-16, 6, 0])),
     cp=(more(st, hR=[-.215, -.10, 1.06, .9, -.4, -.1, 0], eR=[-1, .5, .0], hL=[.285, -.10, 1.08, -.3, -.6, -.5, 0], eL=[1, .6, .0], g=[.2, .1], root=[0, 0, -.01, -3, 0, -8], ch=[-5, 0, 0], hd=[2, 0, 12]), dict(hR=[-.26, -.56, 1.36, .1, -1, .5, 0], g=[.25, .1], hd=[-4, 0, 2]), dict(hR=palm(-.48, -.36, 1.24), g=[1, .1], w=[-50, 0], hd=[0, 8, 16], ch=[-7, 0, -6])),
     kp=(more(st, hR=[-.24, -.42, 1.26, .0, -.12, 1, 0], eR=[-1, .5, -.2], hL=[.10, -.27, 1.12, -.9, -.4, .1, 0], eL=[1, .6, 0], g=[0, .2], root=[0, 0, -.03, 5, 0, 0], sp=[3, 0, 0], ch=[6, 0, 0], hd=[-8, 0, 4]), dict(hR=[-.28, -.48, 1.50, .0, -.12, 1, 0], hd=[-10, 6, 12]), dict(hL=[.26, -.48, 1.44, 0, -.5, 1, 0], g=[0, .25], hd=[-4, -4, -6])),
     si=(more(st, hR=[-.045, -.300, 1.17, .7, -.5, .5, 0], hL=[.045, -.310, 1.19, -.7, -.5, .5, 0], eR=[-1, .5, -.2], eL=[1, .5, -.2], g=[.25, .25], hd=[7, 3, 4]), dict(hR=palm(-.34, -.44, 1.24), hL=palm(.34, -.44, 1.24), g=[1, 1], w=[-50, -50], hd=[-2, 0, 0]), dict(hR=[-.07, -.17, 1.40, .8, -.3, .3, 0], g=[.9, .25], hd=[8, 5, 8])),
     fa=(more(st, hR=[-.20, -.235, 1.08, .8, -.5, .1, 0], hL=[.20, -.235, 1.08, -.8, -.5, .1, 0], eR=[-1, .4, .1], eL=[1, .4, .1], g=[.1, .1], root=[0, 0, -.015, -2, 0, 6], ch=[-3, 0, 0], hd=[1, 0, -8]), dict(hL=palm(.44, -.42, 1.26), g=[.1, 1], w=[0, -50], hd=[-3, 0, 10]), dict(hR=[-.26, -.46, 1.42, .1, -.5, 1, 0], eR=[-1, .5, -.5], g=[.25, .1], hd=[3, 8, -8])),
     fb=(more(st, hL=[.20, -.33, 1.14, -.9, -.4, .1, 0], eL=[1, .35, -.05], hR=[-.02, -.37, 1.13, .9, -.4, .1, 0], eR=[-1, .5, -.1], g=[.3, .2], hd=[3, 4, -6]), dict(hR=palm(-.36, -.44, 1.28), g=[1, .2], w=[-50, 0], hd=[-3, -4, -14]), dict(hR=[-.05, -.29, 1.36, .8, -.3, .4, 0], eR=[-1, .3, -.6], g=[.8, .2], hd=[4, 7, 8])))
    for k, (b, g1, g2) in who.items():
        old = k in ('rv', 'kp'); P.add(k + '_idle', breathe(60, b, 1., .8, 6), loop=True); P.add(k + '_talk', chat(play, b, g1, g2, 72, .7 if old else 1.), loop=True); P.add(k + '_walk', go(34 if old else 30, b, .20 if old else .30, .20 if old else .27, .62, .05 if old else .08, .012, 1, .5, -.05 if old else -.03, toe=28 if old else 44, wide=.10, swing=.15 if k in ('rv', 'mr', 'si', 'fb', 'cp') else .3), loop=True, stride=(.40 if old else .57) / .62)
    return P
def kid_pool():
    S = kid_shop(); R = S.R; P = G.Pool('kid', S); play = R.play; b = more(R.STAND, hR=[-.27, -.06, 1.00, -.3, -1, 0, 0], hL=[.27, -.06, 1.00, .3, -1, 0, 0], eR=[-.8, .9, 0], eL=[.8, .9, 0], g=[.5, .5], fR=[-.090, -.05, 0, 0, -12], fL=[.095, -.08, 0, 0, 12], hd=[-7, 0, 4])
    def hop(p, t, c, s): z = max(0, sin(4 * pi * t)) ** 2 * .03; p['fR'][3] = p['fL'][3] = z * 700; p['root'][2] += z; p['hd'][1] += 7 * s; p['root'][5] += 9 * s; p['hR'][1] += .07 * s; p['hL'][1] -= .07 * s
    P.add('kd_idle', breathe(60, b, .8, 1.4, 10, hop), loop=True); P.add('kd_talk', chat(play, b, dict(hR=[-.36, -.30, 1.66, -.2, -.3, 1, 0], g=[1, .5], hd=[-14, 8, 0], root=[0, 0, .02, -3, 0, 0], fR=[-.09, -.05, 0, 22, -12], fL=[.095, -.08, 0, 22, 12]), dict(hR=[-.20, -.46, 1.24, 0, -1, .3, 0], hL=[.20, -.46, 1.24, 0, -1, .3, 0], g=[1, 1], hd=[-10, -8, 6]), 66, 1.3), loop=True)
    P.add('kd_walk', go(24, b, .27, .25, .58, .09, .022, 2, .9, -.03, wide=.075, swing=1.1), loop=True, stride=.52 / .58); P.add('kd_run', go(16, more(b, hR=[-.27, -.12, 1.16, -.1, -1, .6, 0], hL=[.27, -.12, 1.16, .1, -1, .6, 0]), .42, .32, .36, .18, .04, 9, 1.1, -.07, wide=.07, swing=1.5), loop=True, stride=.74 / .36); return P
# ================================================================ hair and hats
def capped(c, line, off=.014):
    def f(m, F, H, O): H.cap(m, F, line, off, ink('hair', c), 24, 7, rep=(6, 1))
    return f
SHORT = [(0, .84), (25, .81), (50, .70), (70, .54), (95, .40), (130, .24), (180, .16)]
def tousled(c, seed=3, w=.046, n=9, off=.018):
    def f(m, F, H, O):
        k = ink('hair', c); r = np.random.default_rng(seed); H.cap(m, F, SHORT, off, k, 24, 6, rep=(6, 1)); O.mane(m, F, k, [(a, .86 - .0009 * abs(a)) for a in (-44, -26, -10, 8, 24, 42)], lambda a: (a * .6 + 34, .66), w, .014, (.006, .020), .018, seed)
        for i in range(n): th = 74 + 212 * i / (n - 1); th = th if th <= 180 else th - 360; H.lock(m, [H.on_head(F, th, .60, .014), H.on_head(F, th, .38, .028), H.on_head(F, th + r.uniform(-9, 9) * (abs(th) < 165), .14 + r.uniform(0, .08), .030)], w * 1.1, .016, k * r.uniform(.85, 1.2), soft=6, n=5)
    return f
def mop(c):
    """A child's hair: short, and every lock with its own opinion."""
    def f(m, F, H, O):
        k = ink('hair', c); r = np.random.default_rng(5); H.cap(m, F, [(0, .86), (30, .83), (55, .68), (75, .52), (95, .40), (130, .22), (180, .14)], .016, k, 22, 6, rep=(6, 1))
        for s0, n, out, dn in ((.97, 5, .050, .05), (.88, 9, .050, .13), (.72, 9, .045, .17), (.52, 9, .040, .18), (.34, 7, .034, .15)):
            for i in range(n):
                th = -180 + 360 * (i + r.uniform(.2, .8)) / n
                if abs(th) < (0 if s0 > .8 else 52 if s0 > .7 else 82): continue
                e = min(1, abs(th) / 60); d = r.uniform(-16, 16); H.lock(m, [H.on_head(F, th, s0, .010), H.on_head(F, th + d * .5, s0 - dn * .55, out * .72), H.on_head(F, th + d, s0 - dn * (.85 + .3 * e), out * r.uniform(.5, 1.25))], .060 * r.uniform(.85, 1.15), .018, k * r.uniform(.82, 1.22), soft=5, n=5)
    return f
def brimhat(S, mat, c, brim=.235, high=.135, band=None, tilt=(-7, 6), dz=1.915, curl=0., feather=None, crown=.126, droop=.0, tris=300):
    m = Form('hat', S.R.rigid('head')); k = ink(mat, c); wv = (lambda G, a: G + np.stack([0 * G[..., 0], 0 * G[..., 0], (curl * np.cos(a * 2) + droop * np.cos(a * 5 + 1)) * np.clip((np.hypot(G[..., 0], G[..., 1]) - .14) / .10, 0, 1)], -1))
    with S.B.headspace(m), m.at((0, .012, dz), rx(tilt[0]) @ ry(tilt[1])):
        m.lathe([(-.012, brim, brim * 1.06), (-.002, brim + .006, brim * 1.06 + .006), (.006, brim - .004, brim * 1.05), (.012, .150, .166), (.022, crown + .006, crown * 1.10 + .006), (high * .6, crown * .96, crown * 1.06), (high * .93, crown * .78, crown * .86), (high, crown * .5, crown * .56), (high * .97, 0, 0)], mat, 18, (5, 2), col=k, wave=wv); m.lathe([(-.012, brim, brim * 1.06), (-.002, .130, .142), (.02, .110, .12)], mat, 18, (4, 1), col=k * .5, wave=lambda G, a: wv(G, a)[:, ::-1])
        if band: bm, bc = band; m.lathe([(.014, crown + .010, crown * 1.10 + .010), (.046, crown + .006, crown * 1.09 + .006)], bm, 18, (1, 1), col=ink(bm, bc))
        if feather: fc = ink('feather', feather); m.ribbon([(.120, -.02, .03), (.160, .05, .10), (.175, .15, .15), (.150, .26, .14)], .050, .004, 'feather', [V(1, 0, .2), V(1, 0, .3), V(1, -.1, .3), V(1, -.2, .2)], soft=7, col=fc, taper=None)
    return (m, tris)
def glove(S, c, b='m', mat='leather', cuff=.05):
    m = Form('hands', S.R.hand); k = ink(mat, c)
    with m.both(S.R.SWAP): S.B.hand(m, mat, k, .004); S.B.sleeve(m, b, [2.12, 2.10, 1.86, 1.70, 1.70], [.008, .012, .020, .030, .012], mat, 9, (1, 1), col=k)
    return (m, 420)
def medal(S, z=1.20, tile='d-tower', r=.050, mat='gold', links=9, b='m', off=.045, y0=None):
    """A chain of office with a disc."""
    m = Form('chainofoffice', S.R.torso); T = S.W.on_trunk(b, off, z, 1.53, -70, 70); import foes_big as BG
    for s in (-1, 1):
        P = spline([T(.5, 1.), T(.5 + s * .10, .72), T(.5 + s * .22, .38), T(.5 + s * .34, .03), V(s * .125, .03, 1.60)], links + 1)
        with m.metal(): [m.plate([(.017 * math.cos(a), .017 * math.sin(a)) for a in np.arange(6) * 1.047], .006, mat) if False else BG.link(m, (P[i] + P[i + 1]) / 2, P[i + 1] - P[i], .013, .0055, 90 * (i % 2), mat, 1.5) for i in range(links)]
    p, M = S.W.spot(T, .5, .97, .012)
    with m.at(p, M), m.metal(): m.plate([(r * math.cos(a), r * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 15)[:-1]], .012, tile, mat, uvbox=((-r, -r), (r, r)))
    return (m, 420)
def vest(S, b, mat, c, off=.030, z0=1.09, open_=10, lining=None, trim=None, tris=300):
    """A sleeveless jerkin, open in front by open_ degrees to each side."""
    W = S.W; m = Form('vest', S.R.torso); k = ink(mat, c); T = W.on_trunk(b, off, z0, 1.525, open_, 360 - open_); W.cloth(m, T, mat, 18, 7, k, lining=(mat, k * .45), rep=(4, 2), lrows=2)
    if trim: [W.line(m, T, [(x, t) for t in np.linspace(.02, .98, 8)], .024, trim[0], ink(*trim), lift=.003) for x in (.012, .988)]
    m.meta['cull'] = False; return (m, tris)
# ================================================================ hired help: bodies
def merc_guard(S):
    W, R, K = S.W, S.R, S.K; b = 'broad'; q = '#8a5f2c'; o = [PE.head(S, 'guard', b, 960), glove(S, '#4a3222', b)] + PE.shirt(S, b, 'quilt', q, .024, sleeves=(0, 1.85), soff=(.024, .026), tris=(300, 300), rep=(5, 4)) + [PE.skirt(S, b, 'quilt', q, .60, (.285, .265), (4, 4), 7, .10, .030, tris=320, na=22, nt=4, trim='strap', tcol='#4a2f1f')]
    m = Form('mail', R.torso); W.bodice(m, b, .034, 'mail', ink('mail', '#8f949e'), zs=[1.12, 1.18, 1.25, 1.34, 1.42, 1.48, 1.525, 1.55], n=18, rep=(7, 4)); a = Form('mailsleeves', R.arm)
    with a.both(R.SWAP): S.B.sleeve(a, b, [-.25, -.05, .2, .45, .62, .62], [.018, .034, .038, .042, .046, .028], 'mail', 9, (3, 2), col=ink('mail', '#8f949e'))
    tb = Form('tabard', R.sides(lambda P, s, K_: R.torso(P))); T = W.on_trunk(b, .048, 1.10, 1.50, -40, 40); rc = ink('wool', '#85352b'); W.cloth(tb, lambda x, t: T(.5 + (np.asarray(x) - .5) * (.72 + .28 * np.asarray(t)), t), 'wool', 7, 6, rc, lining=('wool', rc * .5), rep=(1, 1), lrows=1); p, M = W.spot(T, .5, .60, .006)
    with tb.at(p, M), tb.metal(): tb.plate([(.072 * math.cos(x), .072 * math.sin(x)) for x in np.linspace(0, 2 * math.pi, 15)[:-1]], .010, 'd-tower', 'copper', uvbox=((-.072, -.072), (.072, .072)))
    lt = Form('tabardlow', R.skirt); T2 = W.on_skirt(b, .050, 1.10, .50, (.305, .285), (0, 0), 6, .03); U = lambda x, t: T2(1. + (np.asarray(x) - .5) * .17, t); W.cloth(lt, U, 'wool', 5, 4, W.grad(rc, rc * .8, 5), lining=('wool', rc * .5), rep=(1, 1), lrows=1); W.line(lt, U, [(x, .94) for x in np.linspace(.02, .98, 5)], .034, 'goldtrim', lift=.003)
    o += [(m, 250), (a, 150), (tb, 200), (lt, 110), PE.belt(S, b, '#3c281c', 1.105, .062, .056, 'copper', tris=170), PE.trousers(S, b, 'wool', '#4b4440', .30, .010, 130), PE.shoes(S, b, '#3b2a1e', .46, 300), helm_(S)]; c = Form('coif', R.mantle); W.collar(c, b, .075, .008, .004, 'mail', ink('mail', '#8f949e'), lin('#333333'), n=12, z0=1.525); o.append((c, 120))
    st = Form('sword')
    with K.held(st, 'R'):
        K.grip(st, -.08, .07, .018, col=ink('leather', '#4a2f20')); K.blade(st, .09, .72, .062, .017, 'steel', lin('#c9ced8'), edge=lin('#f2f5fa'), tip=.16, n=6)
        with st.metal(): st.tube([(-.10, 0, .082), (0, 0, .076), (.10, 0, .082)], [.013, .016, .013], 'copper', 6, (.3, .8), up=(0, 1, 0)); st.ball((0, 0, -.10), .025, 'copper', 7, 5)
    sh = Form('shield'); S.P.shield(sh, S.P.kite(.255, .27, .40), 'wood', 1, ink('wood', '#85352b'), 'steel', lin('#8f95a3'), badge=('d-tower', .125, .03), bulge=.065); return o + [(st, 190), (sh, 420)]
def helm_(S):
    """Kettle hat of the hired guard."""
    m = Form('helm', S.R.rigid('head')); c = lin('#9aa0ab')
    with S.B.headspace(m), m.at((0, .012, 1.870), rx(-4)), m.metal(): m.lathe([(-.018, .205, .225), (-.008, .214, .234), (.008, .165, .183), (.016, .142, .160), (.070, .138, .155), (.125, .104, .118), (.160, .050, .056), (.172, 0, 0)], 'steel', 18, (4, 2), col=c); m.lathe([(-.018, .205, .225), (-.002, .140, .156), (.03, .12, .13)], 'steel', 18, (3, 1), col=c * .35, wave=lambda G_, a: G_[:, ::-1]); m.tube([(0, -.165, .012), (0, -.118, .118), (0, 0, .176), (0, .118, .118), (0, .165, .012)], [(.018, .010)] * 5, 'steel', 5, (.3, 3), soft=9, col=c * 1.1, up=(1, 0, 0)); m.lathe([(.016, .146, .164), (.040, .144, .162)], 'copper', 18, (3, .2))
    for s in (-1, 1):
        with S.B.headspace(m): m.ribbon([S.H.on_head(FACES['guard'], s * 88, .62, .020), S.H.on_head(FACES['guard'], s * 84, .30, .016), S.H.on_head(FACES['guard'], s * 50, .03, .012)], .024, .005, 'strap', [V(s, 0, 0), V(s, -.1, 0), V(s * .7, -.6, -.3)], soft=5, col=ink('strap', '#4a2f20'), caps=False)
    return (m, 420)
def merc_archer(S):
    W, R = S.W, S.R; b = 'w'; gr = '#364a30'; hc = '#8a4222'; o = [PE.head(S, 'archer', b, 960), glove(S, '#5a3a24', b)] + PE.shirt(S, b, 'linen', '#cdbd98', .014, sleeves=(0, 1.75), soff=(.018, .030), tris=(280, 270), collar=.05) + [vest(S, b, 'leather', '#6b4327', .028, trim=('strap', '#3a2619'))]
    o += [PE.skirt(S, b, 'wool', gr, .66, (.27, .25), (12, 12), 8, .12, .030, tris=330, na=22, nt=4, trim='coppertrim'), PE.belt(S, b, '#3c281c', 1.095, .055, .040, 'copper', tris=160), PE.trousers(S, b, 'wool', '#57493a', .30, .008, 140), PE.shoes(S, b, '#5a3a24', .48, 320, cuff=(.07, 'hide', ink('hide', '#8a6a44'), .012))]
    c = Form('cape', R.mantle); gc = ink('wool', gr); W.shouldercape(c, -172, 172, .62, 'wool', gc, ('wool', gc * .4), na=20, nt=4, off=.032, k=8, amp=.05, rep=(4, 1), trim='coppertrim'); o.append((c, 320)); hd = Form('hoodback', R.mantle); hd.tube([(-.135, -.06, 1.555), (-.155, .04, 1.585), (-.085, .135, 1.590), (0, .160, 1.575), (.085, .135, 1.590), (.155, .04, 1.585), (.135, -.06, 1.555)], [(.016, .022), (.030, .038), (.044, .052), (.052, .064), (.044, .052), (.030, .038), (.016, .022)], 'wool', 7, (1, 3), soft=11, col=gc * .95); o.append((hd, 150))
    def hr(m, F, H, O):
        k = ink('hair', hc); H.cap(m, F, [(0, .86), (25, .83), (50, .72), (70, .56), (95, .42), (130, .28), (180, .22)], .018, k, 24, 7, rep=(6, 1)); O.mane(m, F, k, [(20 - 10 * i, .880) for i in range(5)], lambda a: (-78 - (20 - a), .48), .050, .014, (.006, .014), .022, 3); O.mane(m, F, k, [(34, .84), (48, .76)], lambda a: (a + 50, .40), .048, .014, seed=5); H.lock(m, [H.on_head(F, -62, .62, .016), H.on_head(F, -72, .36, .030), H.on_head(F, -70, .10, .036)], .030, .012, k * 1.1)
        p = H.on_head(F, 150, .34, .02); H.braid(m, [p, p + V(.05, .0, -.08), V(.135, -.035, 1.50), V(.120, -.155, 1.36), V(.105, -.175, 1.22)], .060, k, 7, k=5)
    o.append(PE.hair(S, 'archer', hr, 700)); q = BO.quiver(S, '#5a3b26', '#c9b48a', 5); o.append((q[0], 260)); o.append((BO.longbow(S, 'wood', '#8a5a34', tip='copper')[0], 240)); return o
def merc_healer(S):
    W, R, K = S.W, S.R, S.K; b = 'm'; cr = '#d8c9a2'; go_ = '#926a30'; o = [PE.head(S, 'healer', b, 960), PE.hands(S, 'healer', b, 400)] + PE.shirt(S, b, 'linen', cr, .024, sleeves=(0, 1.70), soff=(.026, .066), tris=(300, 300), cuff=('goldtrim', .10, '#c99a44'), collar=.06) + [PE.skirt(S, b, 'linen', cr, .10, (.30, .28), k=9, amp=.13, off=.030, tris=480, na=26, nt=7, rep=(6, 4), trim='goldtrim', tcol='#c99a44', tw=.07), PE.belt(S, b, '#8b5a20', 1.10, .07, .046, 'gold', tris=150), PE.shoes(S, b, '#6a4528', .17, 180)]
    s = Form('stole', R.skirt); T = W.on_skirt(b, .052, 1.12, .34, (.315, .295), (0, 0), 6, .04); bc = ink('wool', go_)
    for x in (-1, 1): U = lambda q, t, x=x: T(1. + x * .060 + (np.asarray(q) - .5) * .075, t); W.cloth(s, U, 'wool', 3, 6, W.grad(bc, bc * .85, 7), lining=('wool', bc * .5), rep=(.5, 2), lrows=1); W.band(s, U, .86, .97, 'goldtrim', 3)
    TT = W.on_trunk(b, .046, 1.10, 1.53, -60, 60)
    with s.on(R.torso): [W.line(s, TT, [(.5 + x * (.11 + .28 * t ** 2), t) for t in np.linspace(0, 1, 6)], .078, 'wool', bc, lift=.008, thick=.006, under=False) for x in (-1, 1)]
    o.append((s, 300)); m = Form('mantle', R.mantle); mc = ink('wool', go_); W.shouldercape(m, -174, 174, .52, 'wool', mc, ('wool', mc * .4), na=20, nt=3, off=.034, k=8, amp=.03, rep=(4, 1), trim='goldtrim'); o.append((m, 280))
    def hr(m, F, H, O):
        k = ink('hair', '#241a16'); r = np.random.default_rng(4); H.cap(m, F, [(0, .87), (30, .83), (55, .70), (75, .54), (95, .40), (130, .24), (180, .18)], .020, k, 22, 6, rep=(8, 2)); H.beard(m, F, lambda a: .10 + .20 * smooth(a, 20, 60) + .10 * smooth(a, 70, 95), lambda a, q: .012 * (1 - .7 * q ** 2), k * 1.1, 3, 14, 96, rag=0)
        for s0, n in ((.95, 5), (.82, 9), (.62, 9), (.42, 8)):
            for i in range(n):
                th = -180 + 360 * (i + .5 * (n % 2)) / n
                if abs(th) < (0 if s0 > .9 else 36 if s0 > .8 else 70): continue
                p = H.on_head(F, th, s0, .016); kk = .032 * r.uniform(.85, 1.15); m.ball(p, (kk, kk, kk * .9), 'hair', 6, 4, (1, .6), col=k * r.uniform(.9, 1.5))
    o.append(PE.hair(S, 'healer', hr, 620)); bk = Form('book'); S.P.book(bk, ink('leather', '#7c2f2a'), 'leather', 'd-sun', 'gold'); l = Form('lamp')
    with K.held(l, 'R'): l.ball((0, 0, .150), (.060, .060, .060), 'dot-warm', 10, 7, (2, 1)); [l.ring((0, 0, .150), .092 + .010 * i, .005, 'gold', 14, 4, rep=(2, .1), axis=ax) for i, ax in enumerate(((0, 0, 1), (.8, 0, .6)))]
    l.meta['dark'] = .1; o += [(bk, 300), (l, 260)]; return o
# ================================================================ townspeople: bodies
def reeve(S):
    """Old, small and nobody's fool: dark green gown, fur collar, chain of office, silver-headed cane."""
    W, R, K = S.W, S.R, S.K; b = 'w'; gn = '#2f4a3c'; o = [PE.head(S, 'reeve', b, 980), PE.hands(S, 'reeve', b, 400)] + PE.shirt(S, b, 'wool', gn, .024, sleeves=(0, 1.86), soff=(.030, .044), tris=(300, 300), cuff=('goldtrim', .07, '#b08a44')) + [PE.skirt(S, b, 'wool', gn, .05, (.32, .30), k=10, amp=.14, off=.026, tris=540, na=28, nt=7, rep=(6, 4), trim='goldtrim', tcol='#b08a44', tw=.06), PE.belt(S, b, '#4a2f20', 1.09, .05, .042, 'gold', tris=150)]
    ap = Form('panel', R.skirt); T = W.on_skirt(b, .040, 1.09, .10, (.335, .315), (0, 0), 6, .05); U = lambda x, t: T(1. + (np.asarray(x) - .5) * (.13 + .05 * np.asarray(t)), t); pc = ink('brocade', '#8a7440'); W.cloth(ap, U, 'brocade', 4, 7, pc, lining=('brocade', pc * .5), rep=(1, 3), lrows=1); o.append((ap, 110)); f = Form('fur', R.mantle); S.O.fur_collar(f, '#a89a86', .42, .040, 176, 22, False); o.append((f, 420)); o.append(medal(S, 1.24, 'd-tower', .058, 'gold', 8, b, .060))
    def hr(m, F, H, O):
        k = ink('hair', '#c9c4ba'); H.cap(m, F, [(0, .85), (25, .83), (50, .72), (70, .56), (95, .42), (130, .28), (180, .22)], .016, k, 24, 7, rep=(7, 1)); O.mane(m, F, k, [(a, .855 - .0007 * abs(a) ** 1.2) for a in (-46, -30, -12, 12, 30, 46)], lambda a: ((128 + abs(a) * .6) * (1 if a > 0 else -1), .62), .052, .014, seed=2); p = H.on_head(F, 180, .74, .050); m.ball(p, (.072, .062, .066), 'hair', 9, 6, (2, 1), col=k); m.ring(p + V(0, -.012, 0), .060, .014, 'hair', 9, 4, rep=(3, .3), axis=(0, 1, .3)); m.tube([p + V(-.12, .02, .03), p + V(.12, .02, -.02)], .006, 'gold', 5)
    o.append(PE.hair(S, 'reeve', hr, 560)); s = Form('cane')
    with K.held(s, 'R'):
        K.pole(s, -1.00, -.02, .016, 'wood', ink('wood', '#4a2c1c'), 7, rep=(1, 4))
        with s.metal(): s.ball((0, 0, .028), (.036, .042, .034), 'steel', 9, 6, col=lin('#d5dae2')); s.lathe([(-.06, .019), (-.05, .023), (-.01, .023), (0, .019)], 'steel', 8, (1, 1), col=lin('#d5dae2')); s.lathe([(-1.02, .010), (-1.0, .020), (-.95, .019)], 'steel', 7, (1, 1), caps=(True, False))
    return o + [(s, 130)]
def smith(S):
    W, R, K = S.W, S.R, S.K; b = 'broad'; lc = ink('worn', '#6a4026'); o = [PE.head(S, 'smith', b, 960), PE.bare_arms(S, 'smith', b, .25, tris=160), glove(S, '#4a3020', b)] + PE.shirt(S, b, 'linen', '#9c8a6c', .014, sleeves=(0, .55), soff=(.020, .030), tris=(300, 170), collar=.04) + [PE.trousers(S, b, 'wool', '#3f3a38', .28, .012, 180), PE.shoes(S, b, '#33251b', .34, 280, toe=('steel', lin('#6d727c')))]
    m = Form('apron', R.skirt); T = W.on_skirt(b, .034, 1.13, .38, (.290, .275), (0, 0), 5, .04); F = lambda a, t: T((np.asarray(a) - .5) * (.42 + .04 * np.asarray(t)) + 1., t); W.cloth(m, F, 'worn', 10, 6, W.grad(lc, lc * .78, 7), lining=('worn', lc * .4), rep=(2, 2), lrows=2); bib = W.on_trunk(b, .030, 1.10, 1.46, -40, 40); Gb = lambda a, t: bib(.5 + (np.asarray(a) - .5) * (.60 + .40 * (1 - np.asarray(t))), t); W.line(m, F, [(x, .48) for x in np.linspace(.28, .72, 5)], .10, 'leather', lc * .8, lift=.006)
    with m.on(R.torso):
        W.cloth(m, Gb, 'worn', 8, 5, lc, lining=('worn', lc * .4), rep=(2, 1), lrows=1); [m.ribbon([Gb(.5 + s * .44, .94), V(s * .120, -.100, 1.535), V(s * .115, .02, 1.585), V(s * .09, .14, 1.52), V(s * .02, .16, 1.34)], .036, .006, 'strap', [V(0, -1, .2), V(0, -.7, .7), V(0, 0, 1), V(0, .8, .6), V(0, 1, 0)], soft=10, col=ink('strap', '#3a2619'), caps=False) for s in (-1, 1)]; [W.button(m, Gb, .5 + s * .44, .92, .017, 'copper') for s in (-1, 1)]; p, M = W.spot(Gb, .5, .55, .004)
        with m.at(p, M), m.metal(): m.plate([(.062 * math.cos(x), .062 * math.sin(x)) for x in np.linspace(0, 2 * math.pi, 13)[:-1]], .008, 'd-anvil', 'copper', uvbox=((-.062, -.062), (.062, .062)))
    o.append((m, 560)); o.append(PE.belt(S, b, '#33221a', 1.115, .060, .050, 'rust', tris=160)); t = Form('tools', R.skirt); H_ = W.on_skirt(b, .060, 1.08, .5, (.29, .27), (0, 0), 5, 0)
    for q, L in ((.27, .24), (.31, .20)): p, _ = W.spot(H_, q, .02, .0); t.tube([p + V(0, 0, .03), p + V(.01, 0, -L * .5), p + V(.012, 0, -L)], [(.010, .010), (.012, .008), (.018, .006)], 'steel', 5, (.3, 1), col=lin('#70757f'), up=(0, 1, 0))
    o.append((t, 60))
    def hr(m, F, H, O): k = ink('hair', '#1c1412'); H.cap(m, F, [(0, .84), (30, .82), (55, .68), (75, .52), (95, .40), (130, .22), (180, .14)], .018, k, 24, 7, rep=(7, 1)); H.beard(m, F, lambda a: .15 + .20 * smooth(a, 22, 62) + .12 * smooth(a, 70, 95), lambda a, q: .030 * (1 - .8 * q ** 2), k, 4, 20, 98); H.moustache(m, F, k * 1.15, .048, .013, .055, out=.010); [H.lock(m, [H.on_head(F, th, .10, .018), H.on_head(F, th, .02, .030) + V(0, -.006, -.03), H.on_head(F, th * .7, .0, .016) + V(0, -.014, -.10 + .002 * abs(th))], .050, .018, k * 1.1, soft=6, up=(0, -1, 0)) for th in (-30, -12, 8, 26)]
    o.append(PE.hair(S, 'smith', hr, 560)); h = Form('hammer')
    with K.held(h, 'R'):
        K.pole(h, -.12, .44, .019, 'wood', ink('wood', '#7a5433'), 7, rep=(1, 3))
        with h.metal(): h.box((.075, .200, .085), 'steel', (0, 0, .45), bevel=.25, rep=(.6, .6), col=lin('#7d838e')); h.box((.086, .030, .096), 'steel', (0, -.088, .45), bevel=.25, rep=(.4, .2), col=lin('#a7adb8')); h.lathe([(.395, .026), (.405, .030), (.50, .030), (.505, .018)], 'steel', 7, (1, .5), col=lin('#5d626c'), caps=(False, True))
    return o + [(h, 150)]
def merchant(S):
    import foes_big as BG
    W, R, K = S.W, S.R, S.K; b = 'stout'; cc = '#7f4a30'; o = [PE.head(S, 'merchant', b, 960), glove(S, '#5a3a26', b)] + PE.shirt(S, b, 'wool', cc, .026, sleeves=(0, 1.84), soff=(.030, .036), tris=(300, 290), cuff=('hem', .10, '#8f7048')) + [PE.skirt(S, b, 'wool', cc, .40, (.335, .315), (8, 10), 8, .13, .032, tris=440, trim='hem', tcol='#b89a6a', tw=.09), PE.belt(S, b, '#3c281c', 1.09, .07, .046, 'gold', tris=160, bw=.08), PE.trousers(S, b, 'wool', '#4a4238', .30, .008, 120), PE.shoes(S, b, '#4a3222', .40, 260)]; f = Form('fur', R.mantle); S.O.fur_collar(f, '#c2a67c', .36, .036, 168, 20, False); o.append((f, 380)); sc = Form('scarf', R.torso); k = ink('wool', '#39607a'); W.collar(sc, b, .05, .030, .018, 'wool', k, k * .5, n=12, z0=1.535); o.append((sc, 110))
    def hr(m, F, H, O): k = ink('hair', '#4a2e1c'); H.cap(m, F, SHORT, .014, k, 22, 5, rep=(6, 1)); H.moustache(m, F, k * 1.2, .060, .016, .02, out=.012, curl=.03, up=.02); H.beard(m, F, lambda a: .05 + .30 * smooth(a, 50, 75), lambda a, q: .012 * (1 - .8 * q ** 2), k, 3, 14, 96); [H.lock(m, [H.on_head(F, th, .42, .014), H.on_head(F, th, .24, .030), H.on_head(F, th, .08, .034)], .050, .018, k, soft=6, n=5) for th in (88, 112, 140, 168, -168, -140, -112, -88)]
    o.append(PE.hair(S, 'merchant', hr, 420)); o.append(brimhat(S, 'velvet', '#2f4f66', .175, .120, ('goldtrim', '#c99a44'), (-10, 10), 1.905, .01, '#d8c48a', .150, .004, 280)); p = Form('pack', R.rigid('chest')); lc = ink('leather', '#7a5232')
    with p.at((0, .335, 1.40)):
        p.box((.44, .25, .56), 'leather', (0, 0, 0), (.90, .92), bevel=.30, rep=(1.5, 1.5), col=lc); p.box((.45, .27, .15), 'worn', (0, 0, .245), (.94, .94), bevel=.35, rep=(1, .6), col=lc * .8); [p.box((.14, .09, .18), 'leather', (x, .155, -.10), bevel=.3, rep=(.5, .5), col=lc * .9) for x in (-.11, .11)]; p.tube([(-.33, 0, .385), (.33, 0, .385)], .075, 'brocade', 9, (2, 2), col=ink('brocade', '#8f3a34')); [p.ring((x, 0, .385), .079, .010, 'strap', 9, 4, rep=(1, .5), axis=(1, 0, 0)) for x in (-.17, .17)]; p.tube([(-.30, .02, -.345), (.30, .02, -.345)], .060, 'wool', 8, (2, 2), col=ink('wool', '#39607a'))
        for x in (-.11, .11): p.ribbon([(x, -.135, .30), (x, .0, .335), (x, .145, .30), (x, .175, .0), (x, .135, -.27)], .030, .006, 'strap', [V(0, -.5, 1), V(0, 0, 1), V(0, 1, .5), V(0, 1, 0), V(0, 1, 0)], col=ink('strap', '#33221a'), caps=False)
        with p.metal(): p.lathe([(-.10, .050), (-.095, .066), (.0, .070), (.02, .058), (.03, .060)], 'copper', 9, (2, 1)) if False else None
        with p.at((.265, .03, .02), ry(90) @ rz(90)), p.metal(): p.lathe([(0, .088), (.012, .092), (.020, .080), (.014, 0)], 'copper', 10, (1, 1)); p.tube([(0, .09, .008), (0, .21, .008)], [(.012, .006)] * 2, 'copper', 4, (.2, .6))
        with p.at((-.27, .05, .16)): BG.lantern(p, .85, frame='copper')
    for s in (-1, 1): p.ribbon([V(s * .15, .22, 1.62), V(s * .165, .04, 1.620), V(s * .175, -.14, 1.50), V(s * .180, -.215, 1.34), V(s * .205, -.16, 1.18), V(s * .20, .16, 1.15)], .044, .008, 'strap', [V(0, .5, 1), V(0, 0, 1), V(0, -.8, .5), V(0, -1, 0), V(s, -.5, 0), V(s, .5, 0)], soft=11, col=ink('strap', '#4b3322'), caps=False)
    p.meta['dark'] = .5; o.append((p, 1000)); return o
def captain(S):
    W, R, K = S.W, S.R, S.K; b = 'm'; cc = '#5a2430'; o = [PE.head(S, 'captain', b, 960), glove(S, '#3a2a20', b)] + PE.shirt(S, b, 'wool', cc, .024, sleeves=(0, 1.84), soff=(.028, .032), tris=(280, 290), cuff=('goldtrim', .10, '#b08a44')) + [PE.skirt(S, b, 'wool', cc, .34, (.315, .295), (10, 12), 8, .13, .030, tris=440, trim='goldtrim', tcol='#b08a44', tw=.05), PE.belt(S, b, '#2c1e17', 1.095, .07, .044, 'gold', tris=150, bw=.085), PE.trousers(S, b, 'wool', '#cbbd9c', .40, .008, 110), PE.shoes(S, b, '#2f221a', .54, 320, cuff=(.10, 'leather', ink('leather', '#6a452c'), .022))]
    br = Form('breast', R.torso); W.breast(br, b, .036, 'steel', lin('#8f95a1'), z0=1.17, z1=1.46, a=54, trim='goldtrim', n=12); o.append((br, 260)); cl = Form('collar', R.mantle); W.collar(cl, b, .095, .030, .050, 'wool', ink('wool', cc), ink('wool', '#b08a44'), a0=-145, a1=145, n=14, z0=1.53, trim='goldtrim', tcol=ink('goldtrim', '#b08a44')); o.append((cl, 200)); pl = Form('plates', R.rigid('shoulderL')); W.pauldron(pl, 'L', .108, 3, 'steel', lin('#8f95a1'), 'goldtrim', None, drop=.05, n=8, follow=.4); o.append((pl, 220))
    bd = Form('baldric', R.torso); T = W.on_trunk(b, .050, 1.10, 1.53, -180, 180); bd.ribbon([T(.5 + .17, .99), T(.5 + .08, .74), T(.5 - .03, .46), T(.5 - .14, .18), T(.5 - .22, .02)], .058, .007, 'strapstud', [V(.6, -1, 0), V(.3, -1, 0), V(0, -1, 0), V(-.3, -1, .1), V(-.5, -1, .4)], soft=9, col=ink('strapstud', '#3c281c'), caps=False); o.append((bd, 90))
    def hr(m, F, H, O):
        k = ink('hair', '#7d7468'); H.cap(m, F, SHORT, .014, k, 24, 6, rep=(6, 1)); [H.lock(m, [H.on_head(F, th, .44, .016), H.on_head(F, th, .22, .034), H.on_head(F, th, .02, .040) + V(0, 0, -.02)], .050, .018, k, soft=6, n=5) for th in (92, 116, 142, 168, -168, -142, -116, -92)]; H.moustache(m, F, k * 1.1, .050, .014, .055, out=.010); H.beard(m, F, lambda a: .10 * (1 - smooth(a, 14, 30)) + .012, lambda a, q: .020 * (1 - .8 * q ** 2), k, 2, 14, 60); H.lock(m, [H.on_head(F, 0, .05, .012), H.on_head(F, 0, .01, .028) + V(0, -.004, -.03), H.on_head(F, 0, 0, .02) + V(0, -.010, -.075)], .034, .014, k * 1.1, soft=6, up=(0, -1, 0))
        ey = .50; l = ink('leather', '#17120f'); e = H.on_head(F, 21, ey, .012); m.ball(e, (.036, .016, .032), 'leather', 9, 5, col=l, rot=rz(18)); m.ribbon([H.on_head(F, a, ey + .0016 * (21 - a) + .05 * smooth(abs(a - 21), 0, 40), .020) for a in (21, 0, -25, -50, -75, -100, -140, -178)], .012, .004, 'leather', [norm(H.on_head(F, a, ey, 0) * V(1, 1, 0)) for a in (21, 0, -25, -50, -75, -100, -140, -178)], col=l, caps=False); m.ribbon([H.on_head(F, a, ey + .05 * smooth(a, 21, 60), .020) for a in (21, 45, 70, 100, 140, 179)], .012, .004, 'leather', [norm(H.on_head(F, a, ey, 0) * V(1, 1, 0)) for a in (21, 45, 70, 100, 140, 179)], col=l, caps=False)
    o.append(PE.hair(S, 'captain', hr, 620)); o.append(brimhat(S, 'leather', '#33241c', .245, .125, ('goldtrim', '#b08a44'), (-6, 12), 1.915, .035, '#b8433a', .128, .0, 320)); s = Form('scabbard', R.skirt)
    with s.at((.235, .03, 1.06), rx(28) @ ry(-10)):
        s.tube([(0, 0, .0), (0, 0, -.40), (0, 0, -.70)], [(.018, .032), (.016, .028), (.010, .016)], 'leather', 7, (1, 3), col=ink('leather', '#3a2419'))
        with s.metal(): s.lathe([(-.72, .006, .010), (-.70, .014, .022), (-.60, .018, .026)], 'gold', 7, (1, 1)); s.lathe([(-.06, .021, .034), (.005, .022, .035)], 'gold', 7, (1, 1)); s.tube([(0, -.075, .030), (0, 0, .024), (0, .075, .030)], [.010, .013, .010], 'gold', 5, (.3, .6)); s.ball((0, 0, .165), .022, 'gold', 7, 5)
        s.tube([(0, 0, .03), (0, 0, .15)], .015, 'strap', 6, (.3, 1), col=ink('strap', '#6a2a2a'))
    s.w = [np.array([R.B['hips'], R.B['hips'], 0.])] * len(s.v); o.append((s, 240)); return o
def keeper(S):
    W, R, K = S.W, S.R, S.K; b = 'm'; nv = '#2c3a5c'; o = [PE.head(S, 'keeper', b, 980), PE.hands(S, 'keeper', b, 400)] + PE.shirt(S, b, 'wool', nv, .020, sleeves=(0, 1.78), soff=(.024, .054), tris=(280, 290), cuff=('silvertrim', .07, '#98a2b4'), collar=.075) + [PE.skirt(S, b, 'wool', nv, .06, (.28, .265), k=9, amp=.13, off=.026, tris=520, na=26, nt=7, rep=(6, 4), trim='silvertrim', tcol='#98a2b4', tw=.05), PE.belt(S, b, '#3a2a20', 1.09, .05, .040, 'steel', tris=140), PE.shoes(S, b, '#2e241d', .16, 160)]
    v = Form('front', R.skirt); T = W.on_skirt(b, .036, 1.12, .12, (.295, .28), (0, 0), 6, .03); U = lambda x, t: T(1. + (np.asarray(x) - .5) * .075, t); gc = ink('wool', '#6f7f9c'); W.cloth(v, U, 'wool', 2, 7, gc, lining=('wool', gc * .5), rep=(.5, 3), lrows=1); TT = W.on_trunk(b, .034, 1.10, 1.53, -30, 30)
    with v.on(R.torso): [W.button(v, TT, .5, t, .015, 'steel') for t in (.12, .32, .52, .72, .92)]
    o.append((v, 220)); m = Form('mantle', R.mantle); mc = ink('velvet', '#222c48'); W.shouldercape(m, -176, 176, .50, 'velvet', mc, ('velvet', mc * .4), na=20, nt=3, off=.030, k=8, amp=.03, rep=(4, 1), trim='silvertrim', tcol=ink('silvertrim', '#98a2b4')); o.append((m, 280)); kb = Form('beltkeys', R.skirt); H_ = W.on_skirt(b, .060, 1.07, .5, (.29, .27), (0, 0), 5, 0); p, _ = W.spot(H_, .14, .02, 0.); keyring(kb, p + V(0, -.01, -.045), 3, .8); o.append((kb, 260))
    def hr(m, F, H, O):
        k = ink('hair', '#b5aea2'); H.cap(m, F, [(60, .60), (75, .52), (95, .42), (130, .26), (180, .18)] if False else [(0, .90), (35, .88), (55, .72), (75, .54), (95, .42), (130, .26), (180, .18)], .008, k, 22, 5, rep=(6, 1)); [H.lock(m, [H.on_head(F, th, .46, .012), H.on_head(F, th, .26, .030), H.on_head(F, th, .08, .040)], .040, .014, k * 1.05, soft=6, n=5) for th in (86, 106, 128, 152, 176, -152, -128, -106, -86)]; H.beard(m, F, lambda a: .11 * (1 - smooth(a, 14, 32)) + .012, lambda a, q: .018 * (1 - .8 * q ** 2), k, 2, 14, 60); H.lock(m, [H.on_head(F, 0, .05, .012), H.on_head(F, 0, .01, .030) + V(0, -.006, -.05), H.on_head(F, 0, 0, .02) + V(0, -.012, -.15)], .046, .016, k * 1.1, soft=6, up=(0, -1, 0))
        c = ink('velvet', '#39466e'); H.cap(m, F, [(0, .84), (60, .80), (120, .70), (180, .64)], .024, c, 20, 5, rep=(4, 1)) if False else None
        gl = lin('#c9ced8')
        for s in (-1, 1): e = H.on_head(F, s * 20, .485, .016); m.ring(e, .029, .0035, 'gold', 12, 4, rep=(1, .1), axis=(s * .28, -1, 0)); m.tube([e + V(s * .026, .004, .004), H.on_head(F, s * 62, .50, .010), H.on_head(F, s * 90, .50, .016)], .0032, 'gold', 4)
        a, b_ = (H.on_head(F, s * 20, .485, .016) for s in (-1, 1)); m.tube([a + V(.028, 0, .006), (a + b_) / 2 + V(0, -.014, .012), b_ + V(-.028, 0, .006)], .0035, 'gold', 4, soft=5)
    o.append(PE.hair(S, 'keeper', hr, 520)); h = Form('cap', R.rigid('head')); c = ink('velvet', '#39466e')
    with S.B.headspace(h), h.at((0, .020, 1.925), rx(-10)): h.lathe([(-.020, .128, .150), (.006, .134, .156), (.012, .122, .142), (.050, .104, .122), (.078, .060, .070), (.086, 0, 0)], 'velvet', 14, (4, 1), col=c); h.lathe([(-.016, .136, .158), (.010, .138, .160)], 'silvertrim', 14, (1, 1), col=ink('silvertrim', '#98a2b4')); h.ball((0, 0, .092), .016, 'steel', 7, 4)
    o.append((h, 160)); r = Form('lamp')
    with K.held(r, 'R'): keyring(r, (0, 0, -.095), 6, 1.35)
    return o + [(r, 420)]
def keyring(m, c, n, k):
    """A ring of keys hanging round c (the ring stands upright, keys below)."""
    c = V(*c)
    with m.metal():
        m.ring(c, .085 * k if n > 3 else .045 * k, .0070 * k, 'steel', 14, 4, rep=(3, .2), axis=(1, 0, .2), flat=1.); R0 = .085 * k if n > 3 else .045 * k
        for i in range(n):
            a = math.radians(-90 + (i - (n - 1) / 2) * (26 if n > 3 else 34)); p = c + V(.0, math.cos(a) * R0, math.sin(a) * R0); mt = ('gold', 'rust', 'copper', 'steel')[i % 4]; d = norm(V(.05 * (i % 3 - 1), math.cos(a) * .35, -1)); L = (.125 + .02 * (i % 3)) * k; m.ring(p + d * .020 * k, .020 * k, .0055 * k, mt, 8, 4, rep=(1, .2), axis=(1, 0, 0)); m.tube([p + d * .038 * k, p + d * L], .0065 * k, mt, 5, (.2, .8)); s = V(0, 1, 0); [m.tube([p + d * (L - q * k), p + d * (L - q * k) + s * .030 * k], (.005 * k, .008 * k), mt, 4, (.2, .3)) for q in (.008, .030)]
def sister(S):
    W, R = S.W, S.R; b = 'w'; bl = '#4a5f7e'; wh = '#e6e0d2'; o = [PE.head(S, 'sister', b, 960, ears=False), PE.hands(S, 'sister', b, 400)] + PE.shirt(S, b, 'wool', bl, .022, sleeves=(0, 1.74), soff=(.026, .064), tris=(280, 300), cuff=('linen', .07, wh)) + [PE.skirt(S, b, 'wool', bl, .05, (.30, .28), k=10, amp=.14, off=.024, tris=540, na=28, nt=7, rep=(6, 4)), PE.belt(S, b, '#b09a66', strap='rope', buckle=None, h=.042, off=.036, tris=110), PE.rope_end(S, '#b09a66')]
    a = Form('apron', R.skirt); T = W.on_skirt(b, .038, 1.10, .16, (.315, .295), (0, 0), 6, .05); U = lambda x, t: T(1. + (np.asarray(x) - .5) * .20, t); wc = ink('linen', wh); W.cloth(a, U, 'linen', 6, 7, W.grad(wc, wc * .85, 8), lining=('linen', wc * .5), rep=(1, 3), lrows=1); W.line(a, U, [(x, .94) for x in np.linspace(.02, .98, 5)], .030, 'goldtrim', lift=.003); o.append((a, 170)); h = Form('hood', R.rigid('head')); S.G.hood(h, 'linen', wc, wc * .5, drape=.64, open_=50, off=.030, peak=.010, tail=.020, low=-.02, dtrim='goldtrim'); o.append((h, 760)); w = Form('wimple', R.rigid('head')); F = FACES['sister']
    with S.B.headspace(w): th = np.linspace(-112, 112, 15); w.grid(np.array([S.H.on_head(F, th, np.full(15, -.02), .010) + V(0, .030, -.07), S.H.on_head(F, th, np.full(15, .0), .012), S.H.on_head(F, th, .03 + .34 * smooth(np.abs(th), 30, 78), .013), S.H.on_head(F, th, .05 + .36 * smooth(np.abs(th), 30, 78), .004)]), 'linen', np.linspace(0, 2, 15), [0, .3, .6, .7], col=wc * .96)
    w.w = list(R.torso(np.array(w.v))) if False else w.w; o.append((w, 90)); o.append(PE.hair(S, 'sister', capped('#3a2417', [(0, .84), (30, .80), (60, .66), (90, .5), (180, .4)], .010), 110)); m = medal(S, 1.26, 'd-sun', .046, 'gold', 6, b, .046); o.append((m[0], 330)); return o
def folk1(S):
    """A farmer with his sleeves rolled up."""
    W, R = S.W, S.R; b = 'm'; o = [PE.head(S, 'folk1', b, 950), PE.hands(S, 'folk1', b, 400), PE.bare_arms(S, 'folk1', b, 1.0, tris=100)] + PE.shirt(S, b, 'linen', '#cfc0a0', .014, sleeves=(0, 1.15), soff=(.020, .034), tris=(280, 220), cuff=('bandage', .08, '#bba985'), collar=.045) + [vest(S, b, 'wool', '#6b7040', .026, 1.04, 14, trim=('hem', '#4c5230')), PE.trousers(S, b, 'wool', '#6a4a30', .30, .014, 200), PE.belt(S, b, '#3c281c', 1.075, .045, .036, 'copper', tris=150), PE.shoes(S, b, '#4a3222', .36, 260)]
    nk = Form('kerchief', R.torso); k = ink('wool', '#8c3a2e'); W.collar(nk, b, .035, .024, .014, 'wool', k, k * .5, n=12, z0=1.535); T = W.on_trunk(b, .034, 1.40, 1.55, -40, 40); nk.plate([(-.07, 0), (0, -.11), (.07, 0)], .008, 'wool', col=k) if False else W.cloth(nk, lambda x, t: T(.5 + (np.asarray(x) - .5) * (1. - .92 * np.asarray(t)), t), 'wool', 4, 3, k, lining=('wool', k * .5), rep=(.5, .4), lrows=1); o.append((nk, 130)); o.append(PE.hair(S, 'folk1', lambda m, F, H, O: (tousled('#8a5a30', 7)(m, F, H, O), H.moustache(m, F, ink('hair', '#8a5a30'), .044, .013, .045, out=.010)), 480)); o.append(brimhat(S, 'pages', '#a68d58', .255, .120, ('hem', '#8c3a2e'), (-9, -5), 1.915, .012, None, .134, .010, 300)); s = Form('straw', R.rigid('head')); return o
def folk2(S):
    """A baker's wife: headscarf, apron, a basket of loaves."""
    W, R, J = S.W, S.R, S.J; b = 'w'; rd = '#7d4238'; o = [PE.head(S, 'folk2', b, 950, ears=False), PE.hands(S, 'folk2', b, 400), PE.bare_arms(S, 'folk2', b, 1.1, tris=90)] + PE.shirt(S, b, 'linen', '#d8ccb0', .014, sleeves=(0, 1.25), soff=(.030, .050), tris=(260, 230)) + [PE.skirt(S, b, 'wool', rd, .16, (.325, .305), k=10, amp=.15, off=.022, tris=500, na=26, nt=6, rep=(6, 3), trim='hem', tcol='#d8b878', tw=.05), PE.shoes(S, b, '#4a3222', .17, 160)]
    bo = Form('bodice', R.torso); bc = ink('wool', '#5b3b46'); T = W.on_trunk(b, .022, 1.06, 1.38, 12, 348); W.cloth(bo, T, 'wool', 18, 5, bc, lining=('wool', bc * .5), rep=(4, 1), lrows=1); TT = W.on_trunk(b, .026, 1.08, 1.37, -20, 20); [W.line(bo, TT, [(.20, t), (.80, t + .16)] if i % 2 else [(.80, t), (.20, t + .16)], .012, 'flat', lin('#d8c49a'), lift=.004) for i, t in enumerate((.02, .20, .38, .56, .74))]; o.append((bo, 260))
    a = Form('apron', R.skirt); T = W.on_skirt(b, .036, 1.09, .28, (.33, .31), (0, 0), 6, .06); U = lambda x, t: T(1. + (np.asarray(x) - .5) * .30, t); wc = ink('linen', '#dcd2b8'); W.cloth(a, U, 'linen', 8, 5, W.grad(wc, wc * .85, 6), lining=('linen', wc * .5), rep=(2, 2), lrows=1); o.append((a, 160)); o.append(PE.belt(S, b, '#d8ccb0', 1.085, .045, .036, None, 'hem', 90)); sc = Form('scarf', R.rigid('head')); F = FACES['folk2']; k = ink('wool', '#a3834a')
    with S.B.headspace(sc): S.H.cap(sc, F, [(0, .80), (30, .76), (55, .60), (80, .42), (110, .22), (150, .08), (180, .04)], .024, lin('#ffffff'), 24, 7); sc.ball(S.H.on_head(F, 180, .10, .030), (.034, .026, .026), 'wool', 7, 5, col=k); [sc.ribbon([S.H.on_head(F, 180, .10, .040), S.H.on_head(F, 180 - s * 6, .0, .050) + V(s * .02, 0, -.04), S.H.on_head(F, 180 - s * 6, 0, .050) + V(s * .05, .01, -.14)], .050, .006, 'wool', [V(0, 1, .2)] * 3, soft=5, col=k) for s in (-1, 1)]
    hm = _swap(sc, 'hair', 'wool', k); o.append((hm, 420)); o.append(PE.hair(S, 'folk2', lambda m, F, H, O: O.mane(m, F, ink('hair', '#2a1a12'), [(s * a, .80 - .003 * a) for a in (1, 14, 30) for s in (-1, 1)], lambda a: ((62 + abs(a) * .5) * (1 if a > 0 else -1), .52), .044, .012, (.008, .016), .012, 4), 200)); bk = Form('basket', R.rigid('foreL')); wr, el = J['wr'], J['el']; c = el + (wr - el) * .55
    M = np.eye(3); cl_ = G.cl(type('P', (), dict(clips=G.load('folk')['clips'], bones=G.load('folk')['bones'])), 'fb_idle'); M = cl_['foreL'][:3, :3].T; wd = ink('wood', '#a87a44')
    with bk.at(c, M):                                                          # hangs upright when she stands
        bk.tube([V(math.cos(x) * .155, 0, math.sin(x) * .20 - .20) for x in np.linspace(0, math.pi, 9)], .013, 'leather', 5, (.4, 6), col=wd); bk.lathe([(-.345, .105, .085), (-.34, .125, .100), (-.27, .150, .120), (-.20, .165, .132), (-.185, .172, .138), (-.18, .155, .122), (-.22, .14, .11)], 'bandage' if False else 'leather', 14, (5, 2), caps=(True, False), col=wd * np.array([1, .8, 1, .8, 1.1, .7, .4])[:, None][:, None]); [bk.ring((0, 0, z), (.137 + q, .110 + q), .010, 'leather', 14, 4, rep=(5, .3)) for z, q in ((-.305, 0), (-.245, .016))]; br = ink('leather', '#c98f4c')
        bk.ball((0, 0, -.20), (.140, .110, .030), 'linen', 10, 4, col=ink('linen', '#e6dfcc'))
        for x, y, r_ in ((-.06, .02, 20), (.05, -.03, -30), (.02, .05, 70)): bk.ball((x, y, -.165), (.090, .042, .040), 'leather', 8, 5, (1, .6), col=br, rot=rz(r_) @ ry(8))
    o.append((bk, 440)); return o
def _swap(m, a, b, k):
    """Paint a finished shape with another picture (and colour k)."""
    from form import lay
    L = lay()['cells']; z = lay()['size']; h = lay().get('high', z); A, B_ = L[a], L[b]; m.uv = [[(u + (B_['x'] - A['x']) / z, v - (B_['y'] - A['y']) / h) if A['x'] / z <= u <= (A['x'] + A['w']) / z and 1 - (A['y'] + A['h']) / h <= v <= 1 - A['y'] / h else (u, v) for u, v in f] for f in m.uv]; m.c = [np.array(k) * np.clip(c, .6, 1) if np.allclose(np.ptp(c), 0, atol=1e-3) else c for c in m.c]; return m
def child(S):
    """Six years old and afraid of nothing: a big scarf and a wooden sword."""
    W, R = S.W, S.R; b = 'kid'; gn = '#4a5c40'; o = [PE.head(S, 'child', b, 960), PE.hands(S, 'child', b, 360)] + PE.shirt(S, b, 'wool', gn, .016, sleeves=(0, 1.80), soff=(.018, .030), tris=(260, 260), cuff=('hem', .09, '#c9a25a')) + [PE.skirt(S, b, 'wool', gn, .72, (.215, .195), k=7, amp=.12, off=.020, tris=280, na=20, nt=4, trim='hem', tcol='#c9a25a', tw=.06), PE.belt(S, b, '#4a2f20', 1.05, .05, .050, 'copper', tris=140), PE.trousers(S, b, 'wool', '#6a5340', .22, .012, 170), PE.shoes(S, b, '#5a3b26', .26, 230)]
    s = Form('scarf', R.torso); k = ink('wool', '#963c2e'); s.tube([V(.125 * sin(a), .012 - .115 * cos(a), 1.545 + .012 * cos(a) + .010 * sin(3 * a)) for a in np.linspace(0, 2 * pi, 13)], [(.042, .036)] * 13, 'wool', 7, (1, 5), (False, False), col=k, up=(0, 0, 1)); s.ribbon([(.05, -.125, 1.53), (.075, -.165, 1.44), (.080, -.160, 1.32), (.085, -.155, 1.20)], .075, .012, 'wool', [V(0, -1, .3), V(0, -1, .1), V(0, -1, 0), V(0, -1, 0)], soft=7, col=k); s.ribbon([(.0790, -.160, 1.245), (.084, -.157, 1.205)], .080, .018, 'wool', [V(0, -1, 0)] * 2, col=ink('wool', '#e0c27a')); o.append((s, 240)); o.append(PE.hair(S, 'child', mop('#8a6238'), 680)); w = Form('toysword', R.skirt); wd = ink('wood', '#b8895a')
    with w.at((.185, .0, 1.07), rx(38) @ ry(-10)): w.box((.022, .050, .46), 'wood', (0, 0, -.22), (1, 1), bevel=.3, rep=(.4, 1.5), col=wd); w.box((.030, .150, .030), 'wood', (0, 0, .035), bevel=.3, rep=(.3, .3), col=wd * .8); w.tube([(0, 0, .04), (0, 0, .15)], .017, 'strap', 6, (.3, 1), col=ink('strap', '#8a3a2a'))
    w.w = [np.array([R.B['hips'], R.B['hips'], 0.])] * len(w.v); o.append((w, 130)); return o
