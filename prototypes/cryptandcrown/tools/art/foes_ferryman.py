"""The Last Ferryman, lord of the Deep Locks: skeleton, moves and body.

A giant gaunt man bent under a rowing boat he wears like a shell. Own bones besides the man's: boat (on the chest, slides off when he
dies), lantern (hangs from the bow, swings, goes up with the right hand in `flood`), anchor (on the right hip, in the fist in `anchor`; gone
while the game's own anchor flies). The oar is always in the left hand, the right hand helps in the big blows.
"""
import math
import numpy as np
from hk_math import V, norm, rx, ry, rz, aim
from form import Form, lin, smooth, spline
from foes_atlas import FACES
from foes_shop import shop
import foes_people as PE, foes_bones as BO, foes_big as BG, foes_fen as FE
from foes_bones import ink
from foes_fen import strand, shell, cork, WEED, WEED2, WEED3, sin, cos, pi
import foes_clips as C_
from foes_clips import more, go, breathe, slerp
def hoop(m, *a, col=None, **k):
    n0 = len(m.c); m.ring(*a, **k)
    if col is not None: m.c[n0:] = [np.asarray(col, float)] * (len(m.c) - n0)
I4 = np.eye(4); TIP = V(0, -.47, 2.655); HANG = .30                          # where the lantern hangs from, and how far under it its weight is
HIPA = V(-.405, -.03, 1.08)                                                   # the ring of the anchor on his belt
def ferry_shop():
    import foes_rigs as G
    return G.headat(shop('ferry', J=G.WARJ, builds=G.WARB, head=1.10, sub=[('HS = 1.22 ', 'HS = 1.40 '), ('return .165 + .135 * t, .125 + .150 * t', 'return .205 + .125 * t, .160 + .125 * t')], legs=[(.99, .107, .004), (.80, .121, -.004), (.60, .136, -.012), (.535, .140, -.012), (.46, .142, -.004), (.36, .145, .010), (.24, .149, .014), (.10, .150, .016)]))
def lerpM(A, B, k, c):
    """A to B with the point c of the thing going straight."""
    if k <= 0: return A
    if k >= 1: return B
    R = slerp(A[:3, :3], B[:3, :3], k); a = A[:3, :3] @ c + A[:3, 3]; b = B[:3, :3] @ c + B[:3, 3]; M = np.eye(4); M[:3, :3] = R; M[:3, 3] = a * (1 - k) + b * k - R @ c; return M
def ferry_pool():
    import foes_rigs as G
    S = ferry_shop(); R, J = S.R, S.J; grip = R.sd('grip', -1); play = R.play; mid = V(0, .22, 1.55); FLOOR = np.eye(4); FLOOR[:3, :3] = rz(14) @ rx(-106); FLOOR[:3, 3] = V(.10, 1.42, .335) - FLOOR[:3, :3] @ mid
    def boat(W, p, f):
        k = float(p['bo'][0]); A = W['chest']
        if k <= 0: return A
        e = smooth(k, 0, 1); M = lerpM(A, FLOOR, float(e), mid); M[2, 3] += .10 * sin(pi * k); return M
    def anchor(W, p, f):
        k = float(smooth(float(p['an'][0]), 0, 1)); A = W['hips'] @ R.about(HIPA, rx(-float(p['root'][3]) * .8)); d = norm(p['ad']); Rt = R.frame(d, V(1, 0, 0) if abs(d[0]) < .9 else V(0, 1, 0)) @ R.frame(V(0, 0, -1), V(1, 0, 0)).T; g = R.P3(W['handR'], grip); B = R.M4(Rt, g - Rt @ HIPA); M = lerpM(A, B, k, HIPA); s = max(1e-3, float(p['as'][0]))
        if s < 1: M = M @ R.about(HIPA, np.eye(3) * s)
        return M
    P = G.Pool('ferry', S, dict(boat=boat, anchor=anchor, lantern=lambda W, p, f: I4)); rest = []
    def swing(ps, loop):
        """The lantern: a weight on a short chain that lags behind whatever holds it."""
        def run(Ws):
            N = len(Ws); X = old = None; rec = {}
            if rest and not loop: X, old = [x.copy() for x in rest[0]]
            for o_, f in enumerate(list(range(N)) * 4 if loop else [0] * (2 if rest else 20) + list(range(N))):
                W, p = Ws[f], ps[f]; A = R.P3(W['boat'], TIP); k = float(smooth(float(p['lh'][0]), 0, 1)); A = A * (1 - k) + (R.P3(W['handR'], grip) + V(0, 0, -.06)) * k
                if X is None: X = A - V(0, 0, HANG); old = X.copy()
                for _ in range(5):
                    v = (X - old) * .94; old = X.copy(); X = X + v + V(0, 0, -22.) / (30 * 5) ** 2; X[2] = min(X[2], A[2] - HANG * .55); X = A + norm(X - A) * HANG
                    if X[2] < .15: X[2] = .15; q = X - A; h = math.sqrt(max(1e-6, HANG ** 2 - min(HANG - .01, abs(q[2])) ** 2)); l = math.hypot(q[0], q[1]) or 1e-6; X[:2] = A[:2] + q[:2] / l * h if l > 1e-4 else A[:2] + V(0, h, 0)[:2]
                rec[f] = (A.copy(), X.copy(), old.copy())
            if loop and not rest: rest.append((rec[0][1], rec[0][2]))
            for f, W in enumerate(Ws): A, x, _ = rec[f]; Rt = R.frame(norm(x - A), W['hips'][:3, :3] @ V(1, 0, 0)) @ R.frame(V(0, 0, -1), V(1, 0, 0)).T; W['lantern'] = R.M4(Rt, A - Rt @ TIP)
            return Ws
        return run
    def put(name, ps, loop=False, **k): P.add(name, ps, loop=loop, after=swing(ps, loop), **k)
    def B3(p, d, k=.55): p, d = V(*p), norm(V(*d)); return dict(hL=[*p, *d, 0], hR=[*(p - d * k), *d, 0], g=[0, 0])
    HIP = dict(an=[0], ad=(0, 0, -1)); b = dict(root=[0, .04, -.09, 9, 0, -8], sp=[8, 0, -2], ch=[11, 0, -5], hd=[-20, 3, 14], hL=[.52, -.40, 1.04, .03, -.05, 1, 0], hR=[-.50, -.20, .96, -.1, -.8, -.6, 0], eR=[-1, .5, 0], eL=[1, .5, .1], fR=[-.21, .10, 0, 0, -28], fL=[.20, -.20, 0, 0, 18], g=[.35, 0], w=[0, 0], up=[0, 0], arr=[1, 1], bo=[0], lh=[0], an=[0], ad=(0, 0, -1), **{'as': [1]})
    def W2(q, p, d, k=None):
        """The oar where the eye wants it: hand at p, blade along d, in metres of the room whatever the back does. k = the right hand that far below."""
        z = {**b, **q}; C = R.pose({a: np.array(v, float) for a, v in z.items()})['chest']; I = np.linalg.inv(C); g = lambda u: (I @ np.append(V(*u), 1))[:3]; d = norm(V(*d)); e = I[:3, :3] @ d; o = dict(q, hL=[*g(p), *e, 0])
        if k: o['hR'] = [*g(V(*p) - d * k), *e, 0]
        return o
    b = W2(b, (.62, -.46, 1.05), (.10, -.14, 1))
    put('fe_idle', breathe(90, b, 1.5, 1.7, 6, lambda p, t, c, s: p['hR'].__setitem__(1, p['hR'][1] + .03 * s)), True)
    def stride(p, ph, c, s): p['hL'][1] += .10 * c; p['hL'][4] -= .16 * c; p['root'][4] += 2.5 * sin(2 * pi * (ph - .05))
    put('fe_walk', go(44, more(b, root=[0, 0, -.09, 8, 0, 0]), .42, .38, .62, .12, .034, 5, .8, -.085, wide=.17, roll=5, swing=.5, fix=stride), True, stride=.80 / .62)
    # the oar straight down in front (the long line on the ground)
    up_ = dict(B3((.06, -.22, 2.04), (0, .62, .80), .46), root=[0, .12, -.02, -8, 0, 0], sp=[-7, 0, 0], ch=[-13, 0, 0], hd=[6, 0, 0], eR=[-1, -.1, .2], eL=[1, -.1, .2], up=[14, 14], fR=[-.24, .12, 0, 8, -24], fL=[.22, -.16, 0, 0, 16]); dn = dict(B3((.06, -.84, .78), (0, -1, -.22), .42), root=[0, -.24, -.30, 24, 0, 0], sp=[14, 0, 0], ch=[18, 0, 0], hd=[-38, 0, 0], eR=[-.9, .2, -.4], eL=[.9, .2, -.4], fR=[-.25, .22, 0, 36, -20], fL=[.24, -.42, 0, 0, 14])
    dn = W2(dn, (.06, -1.22, .62), (0, -1, -.30), .42)
    put('fe_slam', play([(0, 's', {}), (20, 's', up_), (27, 'l', dict(up_, root=[0, .14, -.01, -11, 0, 0], **{k: v for k, v in B3((.06, -.16, 2.06), (0, .80, .60), .46).items() if k != 'g'})), (32, 'i', dn), (36, 'o', dict(dn, root=[0, -.24, -.33, 25, 0, 0])), (41, 's', dict(dn, root=[0, -.23, -.31, 24, 0, 0])), (58, 's', {})], b, 59), hit=32)
    # the same line, struck over the left shoulder
    a1 = dict(B3((.52, .06, 1.66), (.38, .80, .58), .50), root=[0, .10, -.06, -5, 0, 34], sp=[-4, 0, 12], ch=[-8, -4, 30], hd=[0, 0, -62], eR=[-.5, -.2, -.5], eL=[1, -.1, 0], up=[4, 12], fR=[-.23, -.04, 0, 0, -10], fL=[.24, .16, 0, 0, 36]); a2 = dict(B3((.02, -.84, .86), (-.02, -1, -.20), .42), root=[0, -.22, -.25, 21, 0, -10], sp=[12, 0, -6], ch=[16, 3, -14], hd=[-32, 0, 20], fR=[-.24, -.30, 0, 0, -6], fL=[.25, .24, 0, 34, 22])
    a2 = W2(a2, (.02, -1.18, .64), (-.03, -1, -.31), .42)
    put('fe_attack', play([(0, 's', {}), (20, 's', a1), (27, 'l', dict(a1, root=[0, .12, -.06, -6, 0, 37])), (32, 'i', a2), (36, 'o', dict(a2, root=[0, -.22, -.28, 22, 0, -12])), (41, 's', dict(a2, root=[0, -.21, -.26, 21, 0, -11])), (58, 's', {})], b, 59), hit=32)
    j1 = dict(B3((.34, -.06, 1.18), (.0, -1, .02), .50), root=[0, .14, -.12, 2, 0, 30], sp=[2, 0, 10], ch=[2, 0, 24], hd=[-4, 0, -46]); j2 = dict(B3((.06, -.92, 1.08), (-.02, -1, -.06), .50), root=[0, -.26, -.20, 15, 0, -18], sp=[8, 0, -8], ch=[10, 0, -18], hd=[-18, 0, 34], fL=[.20, -.46, 0, 0, 8], fR=[-.22, .20, 0, 34, -24]); j2 = W2(j2, (.06, -1.16, .98), (-.02, -1, -.06), .50); put('fe_attack2', play([(0, 's', {}), (13, 's', j1), (18, 'i', j2), (23, 'o', dict(j2, root=[0, -.25, -.21, 15, 0, -20])), (40, 's', {})], b, 41), hit=18)
    # sweep: all the way round, the oar far out
    w1 = dict(B3((.50, -.10, 1.10), (1, .35, -.05), .50), root=[0, .04, -.17, 7, 0, 26], sp=[5, 0, 10], ch=[6, 0, 26], hd=[-10, 0, -40], eR=[-.5, -.2, -.5], fR=[-.25, .02, 0, 0, -24], fL=[.25, -.02, 0, 0, 30]); sp_ = dict(B3((.26, -.74, 1.02), (.34, -1, -.10), .50), root=[0, -.04, -.20, 9, 0, 0], sp=[5, 0, 0], ch=[7, 0, -8], hd=[-14, 0, 2], eR=[-.8, .2, -.5], fR=[-.25, .12, 0, 16, -28], fL=[.25, -.24, 0, 0, 22])
    sp_ = W2(sp_, (.24, -.96, .88), (.34, -1, -.16), .50)
    fr = play([(0, 's', {}), (16, 's', w1), (20, 'l', dict(w1, root=[0, .04, -.18, 7, 0, 29]))], b, 21); A0 = fr[-1]
    for f in range(21, 41):
        t = (f - 20) / 20; e = .30 * t * t * (3 - 2 * t) + .70 * t; k = float(smooth(f, 20, 25)); q = {a: np.array(v, float) for a, v in {**b, **sp_}.items()}; q = {a: np.array(A0[a], float) * (1 - k) + q[a] * k for a in q}; q['whirl'] = np.array([-360 * e]); fr.append(q)
    last = {a: v for a, v in fr[-1].items() if a != 'whirl'}; fr += play([(0, 's', last), (6, 'o', dict(B3((-.02, -.72, 1.0), (-.55, -1, -.12), .50), root=[0, -.04, -.18, 9, 0, -16], ch=[7, 0, -20], hd=[-14, 0, 24])), (22, 's', {})], b, 23)[1:]
    def whirl(ps):
        sw = swing(ps, False)
        def run(Ws):
            for W, p in zip(Ws, ps):
                if 'whirl' in p: T = R.about((0, 0, 0), rz(float(p['whirl'][0]))); [W.__setitem__(k, T @ M) for k, M in list(W.items())]
            return sw(Ws)
        return run
    P.add('fe_sweep', fr, hit=28, after=whirl(fr))
    # the anchor: off the hip, once round over the head, let go at 30; the game's anchor is back at 52
    oL = dict(hL=[.56, -.22, 1.10, .10, .05, 1, 0]); t1 = dict(oL, root=[0, .02, -.12, 6, 0, -16], sp=[4, 0, -6], ch=[6, 0, -14], hd=[-12, 0, 28], hR=[-.44, -.16, .98, 0, -.3, -1, 0], g=[0, 0], an=[1], ad=(0, 0, -1)); t2 = dict(oL, root=[0, .10, -.08, -6, 0, -34], sp=[-4, 0, -12], ch=[-8, 4, -26], hd=[2, 0, 60], hR=[-.60, .12, 1.72, -.3, .5, .8, 0], eR=[-1, .1, -.2], up=[12, 0], g=[0, 0], an=[1], ad=(-.3, 1, .15)); t3 = dict(t2, hR=[-.34, -.10, 2.06, 0, 0, 1, 0], root=[0, .04, -.05, -4, 0, -16], ch=[-6, 2, -10], hd=[-2, 0, 24], ad=(.2, .55, .9)); rel = dict(oL, root=[0, -.22, -.20, 15, 0, 18], sp=[8, 0, 8], ch=[12, 0, 22], hd=[-20, 0, -38], hR=[-.16, -.90, 1.42, 0, -1, 0, 0], g=[.7, 0], an=[1], ad=(0, -1, .05), fR=[-.22, .22, 0, 38, -22], fL=[.22, -.44, 0, 0, 10]); hl = dict(oL, root=[0, .18, -.26, -9, 0, -30], sp=[-4, 0, -10], ch=[-4, 0, -24], hd=[2, 0, 54], hR=[-.44, -.02, 1.10, 0, -1, .1, 0], g=[0, 0], an=[1], ad=(0, -1, -.1), fR=[-.24, .30, 0, 0, -40], fL=[.22, -.40, 0, 0, 6])
    an = play([(0, 's', {}), (8, 's', t1), (17, 's', t2), (21, 'l', dict(t2, root=[0, .11, -.08, -7, 0, -36])), (26, 'i', t3), (30, 'l', rel), (36, 'o', dict(rel, root=[0, -.22, -.22, 16, 0, 20], g=[0, 0])), (44, 's', dict(hl, root=[0, .10, -.24, -4, 0, -16], hR=[-.36, -.34, 1.18, 0, -1, .1, 0])), (52, 's', hl), (58, 's', dict(t1, root=[0, .04, -.12, 4, 0, -12])), (68, 's', {})], b, 69)
    for f, p in enumerate(an): p['as'] = np.array([0. if 30 <= f < 52 else 1.])
    put('fe_anchor', an, hit=30, src='handR')
    # the flood: takes the lantern off the bow and lifts it high; at 30 the water answers
    l1 = dict(oL, root=[0, .0, -.10, 2, 0, 4], sp=[0, 0, 2], ch=[-2, 0, 6], hd=[-16, 0, -6], hR=[-.16, -.62, 1.86, 0, -.4, 1, 0], eR=[-1, .1, -.3], g=[0, 0], up=[10, 0], lh=[1]); l2 = dict(oL, root=[0, .06, .0, -9, 0, 2], sp=[-7, 0, 0], ch=[-12, 0, 4], hd=[-14, 0, -4], hR=[-.40, -.46, 2.18, 0, -.15, 1, 0], eR=[-1, -.1, -.2], g=[0, 0], up=[18, 0], lh=[1], hL=[.66, -.30, 1.10, .22, -.05, 1, 0])
    put('fe_flood', play([(0, 's', {}), (12, 's', dict(l1, lh=[.0])), (16, 's', l1), (26, 's', dict(l2, root=[0, .05, -.01, -7, 0, 2])), (30, 'i', l2), (44, 'l', dict(l2, root=[0, .05, .0, -8, 0, 3])), (54, 's', l1), (68, 's', {})], b, 69), hit=30, src='handR')
    # the toll: holds out an empty hand for the fare, makes a fist, stamps the oar
    f1 = dict(oL, root=[0, -.08, -.12, 13, 0, 14], sp=[6, 0, 6], ch=[8, 0, 16], hd=[-20, 4, -22], hR=[-.20, -.86, 1.20, -1, -.2, .0, 0], eR=[-.8, .4, -.5], g=[1, 0], w=[0, 0]); f2 = dict(f1, hR=[-.26, -.66, 1.34, -.2, -.4, 1, 0], g=[0, 0], hL=[.58, -.30, 1.44, .04, -.04, 1, 0], up=[0, 12], root=[0, .0, -.06, 2, 0, 4], ch=[0, 0, 6], hd=[-14, 0, -6]); f3 = dict(f2, hL=[.58, -.34, 1.02, .02, -.04, 1, 0], up=[0, 0], root=[0, -.04, -.17, 11, 0, 0], sp=[8, 0, 0], ch=[10, 0, 2], hd=[-26, 0, -4], hR=[-.32, -.52, 1.12, -.2, -.4, 1, 0])
    put('fe_toll', play([(0, 's', {}), (11, 's', f1), (18, 'l', dict(f1, hd=[-20, -4, -20])), (25, 's', f2), (30, 'i', f3), (40, 'l', f3), (56, 's', {})], b, 57), hit=30)
    r1 = dict(oL, root=[0, .0, -.18, 20, 0, 0], sp=[12, 0, 0], ch=[16, 0, 0], hd=[14, 0, 0], hR=[-.40, -.44, 1.0, -.2, -1, -.2, 0]); r2 = dict(root=[0, .08, -.02, -12, 0, 0], sp=[-9, 0, 0], ch=[-16, 0, 0], hd=[-22, 0, 0], hR=[-.84, -.14, 1.66, -.6, -.5, .8, 0], eR=[-1, .2, -.2], hL=[.82, -.12, 1.50, .50, .05, 1, 0], g=[1, 0], up=[12, 12], fR=[-.26, .10, 0, 0, -30], fL=[.25, -.14, 0, 0, 24])
    put('fe_roar', play([(0, 's', {}), (12, 's', r1), (20, 'i', r2)] + [(20 + 5 * i, 'l', dict(r2, hd=[-22, 0, 7 * (-1) ** i], ch=[-16 - (i % 2), 0, 2 * (-1) ** i])) for i in range(1, 6)] + [(62, 's', {})], b, 63), hit=20, src='head')
    put('fe_hit', play([(0, 's', {}), (4, 'o', dict(root=[0, .09, -.10, -3, -3, 6], sp=[-2, 0, 4], ch=[-4, -3, 10], hd=[-4, -8, -10], hR=[-.58, -.10, 1.10, -.2, -.8, -.2, 0])), (8, 'l', dict(root=[0, .08, -.11, -1, -2, 4], ch=[-1, -2, 7])), (18, 's', {})], b, 19))
    # asleep under his boat; the lantern swings, a hand comes out, he gets up
    z0 = dict(root=[0, .16, -.60, 42, 0, 0], sp=[18, 0, 0], ch=[20, 0, 0], hd=[24, 0, 0], hR=[-.34, -.62, .16, 0, -1, 0, 0], hL=[.46, -.60, .30, .25, -.95, .16, 0], eR=[-1, .4, .2], eL=[1, .4, .3], g=[.8, 0], fR=[-.20, .34, .02, 58, -10], fL=[.20, .26, .02, 54, 10]); z1 = dict(z0, root=[0, .14, -.56, 38, 0, 4], hd=[-14, 0, 0], hL=[.50, -.56, .64, .15, -.5, 1, 0]); z2 = dict(root=[0, .06, -.32, 26, 0, -6], sp=[14, 0, 0], ch=[14, 0, -4], hd=[-34, 0, 6], hL=[.50, -.54, .98, .05, -.2, 1, 0], hR=[-.34, -.52, .72, 0, -1, -.3, 0], fR=[-.21, .16, 0, 26, -24], fL=[.21, -.16, 0, 0, 18]); z3 = dict(root=[0, .08, -.01, -5, 0, 0], sp=[-4, 0, 0], ch=[-8, 0, 0], hd=[-8, 0, 0], hR=[-.66, -.14, 1.20, -.4, -.7, .2, 0], hL=[.60, -.30, 1.22, .18, -.05, 1, 0], up=[8, 8], g=[.9, 0])
    z0 = W2(z0, (.60, -.85, .10), (.30, -1, .0)); z1 = W2(z1, (.56, -.84, .46), (.10, -.45, 1)); z2 = W2(z2, (.58, -.70, .96), (.05, -.15, 1)); z3 = W2(z3, (.66, -.34, 1.18), (.12, -.04, 1))
    put('fe_wake', play([(0, 's', z0), (18, 's', dict(z0, root=[0, .16, -.58, 40, 0, 2], hd=[20, 0, 6])), (34, 's', z1), (54, 's', z2), (68, 's', z3), (76, 'l', dict(z3, root=[0, .08, .0, -6, 0, 0])), (92, 's', {})], b, 93), hit=68, back=False)
    # the end: to his knees; the boat slides off and lies behind him the right way up; he goes down on his face
    k0 = dict(root=[0, .10, -.08, -6, 4, 8], sp=[-4, 0, 0], ch=[-9, 3, 6], hd=[-10, 10, 6], hR=[-.60, -.12, 1.24, -.3, -.8, .4, 0], hL=[.62, -.26, 1.22, .35, -.2, 1, 0], g=[1, 0]); k1 = dict(root=[0, .0, -.45, 8, 2, 2], sp=[10, 0, 0], ch=[14, 2, 2], hd=[16, 6, 4], hR=[-.44, -.34, .76, 0, -1, -.3, 0], hL=[.52, -.46, .84, .10, -.2, 1, 0], g=[.7, 0], fR=[-.19, .44, .03, 64, -8], fL=[.19, .40, .03, 64, 8]); k2 = dict(k1, root=[0, .0, -.44, -4, 0, 0], sp=[-2, 0, 0], ch=[-6, 0, 0], hd=[-20, 0, 0], hL=[.56, -.44, .80, .5, -.6, 1, 0], bo=[1]); k3 = dict(k1, root=[0, .0, -.46, 14, 0, 2], sp=[14, 0, 0], ch=[20, 0, 2], hd=[34, 4, 4], hL=[.58, -.46, .46, .7, -1, .05, 0], bo=[1])
    k1 = W2(k1, (.56, -.62, .96), (.06, -.08, 1)); k2 = W2(k2, (.60, -.52, .90), (.35, -.30, 1)); k3 = W2(k3, (.62, -.80, .34), (.9, -1, .06))
    flat = dict(root=[.02, -.66, -.805, 86, 0, 4], sp=[-3, 0, 0], ch=[-6, 0, 3], hd=[-16, 0, 52], hR=[-.60, -.10, 1.74, .2, -.2, 1, 0], hL=[.72, -.10, 1.30, .35, .0, 1, 0], eR=[-1, .2, 0], eL=[1, .3, 0], fR=[-.19, .36, .07, 84, -8], fL=[.22, .34, .07, 82, 10], g=[.8, .3], bo=[1]); flat = W2(flat, (.70, -1.20, .08), (.9, -1, .005)); q0 = {}
    put('fe_death', play([(0, 's', {}), (9, 'o', k0), (15, 'l', dict(k0, root=[0, .11, -.09, -7, 5, 9])), (26, 'i', k1), (36, 's', dict(k1, root=[0, .0, -.47, 14, 0, 2], hd=[30, 0, 4])), (58, 'i', k2), (62, 'l', k2), (72, 's', k3), (80, 'l', k3), (92, 'i', dict(flat, **q0, hd=[8, 0, 36])), (95, 'o', dict(flat, **q0, root=[.02, -.66, -.77, 82, 0, 4])), (99, 's', dict(flat, **q0))], b, 106), back=False); return P
# ================================================================ the body
GW = [(0., .400, .66, .215, .20), (.14, .345, .92, .330, .27), (.32, .270, 1.24, .410, .32), (.50, .215, 1.56, .440, .34), (.66, .165, 1.86, .425, .33), (.80, .085, 2.14, .335, .28), (.92, -.040, 2.40, .175, .18), (1., -.170, 2.585, .020, .050)]   # t, y and z of the edge, half width, depth
def boat(reg):
    """A rowing boat standing on its stern against his back: keel out, open side to him."""
    o = []; A = np.array(GW); T = np.linspace(0, 1, 15); sm = lambda c: spline(np.stack([A[:, 0], A[:, c], A[:, c]], 1), 60); f = lambda c: np.interp(T, sm(c)[:, 0], sm(c)[:, 1]); y, z, w, d = f(1), f(2), f(3), f(4); tg = np.stack([np.gradient(y), np.gradient(z)], 1); tg /= np.linalg.norm(tg, axis=1)[:, None]; out = np.stack([tg[:, 1], -tg[:, 0]], 1)
    def sec(k, a, off=0.):                                                   # a: -1 (his right edge) .. 0 keel .. 1
        q = np.asarray(a) * pi / 2; X = np.sign(a) * np.abs(np.sin(q)) ** .80 * (w[k] + off); D = np.cos(q) ** .85 * (d[k] + off) if np.ndim(a) else max(0., cos(q)) ** .85 * (d[k] + off); return np.stack(np.broadcast_arrays(X, y[k] + out[k, 0] * D, z[k] + out[k, 1] * D), -1)
    m = Form('hull', reg, 60); a = np.linspace(-1, 1, 15); red, cream, pitch = ink('planks', '#57362d'), ink('planks', '#9a8b66'), ink('planks', '#39332b'); col = np.array([cream if abs(x) > .72 else red if abs(x) > .2 else red * .8 for x in a]); r = np.random.default_rng(8); G = np.array([sec(k, a) for k in range(15)]); C = col[None] * r.uniform(.80, 1.15, (15, 15, 1)); m.grid(G.transpose(1, 0, 2)[::1], 'planks', np.linspace(0, 1.3, 15), np.linspace(0, 3.5, 15), col=C.transpose(1, 0, 2)); o.append((m, 400))
    i = Form('inside', reg, 60); I = np.array([sec(k, a, -.030) for k in range(15)]); i.grid(I.transpose(1, 0, 2), 'planks', np.linspace(0, 1.3, 15), np.linspace(0, 3, 15), col=pitch * 1.25, flip=True); tr = sec(0, a); i.grid(np.array([tr, tr * V(.3, 1, 1) * .5 + tr.mean(0) * V(0, 1, 1) * .5]), 'planks', np.linspace(0, 1, 15), [0, .3], col=red * .9); i.grid(np.array([tr, tr * V(.3, 1, 1) * .5 + tr.mean(0) * V(0, 1, 1) * .5]), 'planks', np.linspace(0, 1, 15), [0, .3], col=red * .9, flip=True); i.fan(tr * V(.3, 1, 1) * .5 + tr.mean(0) * V(0, 1, 1) * .5, 'planks', col=red * .8); i.meta['cull'] = False; o.append((i, 430))
    e = Form('edges', reg); wd = ink('wood', '#85745a')
    for s in (-1, 1): e.tube([sec(k, s * 1., .008) for k in range(15)], [(.030, .024)] * 15, 'wood', 6, (.4, 8), col=wd, up=(0, 1, 0), sq=3)
    e.tube([sec(k, 0., .020) for k in range(15)], [(.022, .032)] * 15, 'wood', 6, (.4, 8), col=wd * .7, up=(1, 0, 0), sq=3)
    for q in (.76, .46, .20):                                               # the strakes lap over each other
        for s in (-1, 1): e.tube([sec(k, s * q, .006) for k in range(0, 15)], [(.010, .007)] * 15, 'wood', 4, (.2, 8), (False, False), col=wd * (.75 if q > .5 else .55), up=(0, 1, 0))
    o.append((e, 900)); t = Form('thwarts', reg)
    for k in (2, 5, 8):
        c = (sec(k, -1.) + sec(k, 1.)) / 2; dd = V(0, out[k, 0], out[k, 1]); W_ = w[k] - .015; t.ribbon([c + V(-W_, 0, 0) + dd * .075, c + dd * .075, c + V(W_, 0, 0) + dd * .075], .15, .022, 'planks', [dd * -1] * 3, (1, .25), col=ink('planks', '#85785a'))
    for k in (3, 4, 6, 7, 9, 10, 11): t.tube([sec(k, x, -.040) for x in np.linspace(-.96, .96, 9)], [(.020, .014)] * 9, 'wood', 4, (.3, 2), (False, False), col=wd * .75, up=(0, 0, 1))
    t.meta['cull'] = False; o.append((t, 520)); g = Form('wrecked', reg)                # a patch, mussels along the waterline, weed
    for k, x, a_ in ((6, .42, 14), (8, -.50, -20), (4, -.30, 60)):
        p = sec(k, x, .016); n = norm(p - sec(k, x, -.1)); M = aim(V(0, 0, 1), n)
        with g.at(p, aim(n, (0, 0, 1)) @ rz(a_)): g.box((.13, .34, .020), 'planks', bevel=.2, rep=(.3, .8), col=ink('planks', '#6f644d')); [g.ball((u, v, .014), .010, 'rust', 4, 2) for u in (-.045, .045) for v in (-.14, .14)]
    o.append((g, 190)); u = Form('crust', reg); mc = ink('mussels', '#3f4a5c') * (1., .90, .68)
    for j in range(54):
        if j % 6 == 0: k0 = int(r.integers(0, 12)); s = (-1) ** (j // 6); x0 = s * (r.uniform(.50, .80) if j % 18 else .2)
        k = int(np.clip(k0 + r.integers(-1, 2), 0, 12)); x = x0 + r.uniform(-.11, .11); p = sec(k, x, .004); n = norm(p - sec(k, x, -.1)); q = r.uniform(.028, .056); u.ball(p, (q, q * .9, q * .8), 'mussels', 6, 4, (.5, .4), col=mc * r.uniform(.8, 1.35)); j % 4 or shell(u, p + n * q * .7, n, .034, '#8f8a78')
    o.append((u, 760)); h = Form('boatweed', reg)
    for k, s, L in ((9, 1, .40), (8, 1, .30), (10, -1, .44), (7, -1, .32), (5, 1, .36), (4, -1, .30), (11, 1, .30), (2, 1, .26), (3, -1, .24)): p = sec(k, s * .97, .012); strand(h, [p + V(0, -.02, .02), p + V(s * .035, 0, -.05), p + V(s * .045, .0, -L * .6), p + V(s * .02, .01, -L)], .075, ink('weed', (WEED, WEED2, WEED3)[(k + (s > 0)) % 3]), soft=6)
    o.append((h, 420)); c = Form('crook', reg); st = ink('rust', '#5d5148'); top = V(0, y[-1], z[-1])
    with c.metal(): c.tube([top + V(0, .09, -.13), top + V(0, .01, .0), top + V(0, -.10, .10), top + V(0, -.23, .135), TIP + V(0, -.02, .03), TIP + V(0, .01, .0)], [.022, .022, .020, .017, .014, .010], 'rust', 6, (.4, 4), soft=12, col=st); hoop(c, top + V(0, .03, -.05), .045, .018, 'rust', 8, 4, rep=(2, .3), col=st); hoop(c, top + V(0, .085, -.12), .075, .016, 'rust', 8, 4, rep=(2, .3), col=st)
    o.append((c, 220)); return o
def hat(S):
    """A wide hat, rotted to its brim: holes, a ragged edge, a piece of the crown hammered into the front."""
    m = Form('hat', S.R.rigid('head'), 60); k = ink('soaked', '#4b4a3e'); n = 30; r = np.random.default_rng(5); a = 2 * pi * np.arange(n) / n - pi / 2; cut = np.array([1, .94, .99, .80, .97, 1, .90, .98, .72, .95, 1, .97, .86, .99, .93, 1, .78, .96, .98, .88, 1, .95, .70, .97, .99, .90, 1, .84, .98, .96])
    with S.B.headspace(m), m.at((0, .014, 1.905), rx(-13) @ ry(-5)):
        def ring_(x, q): R_ = .125 + x * .215 * q * (1 - .34 * np.clip(-np.sin(a), 0, 1) ** 3); return np.stack([np.cos(a) * R_, np.sin(a) * R_ * 1.06 - .01 * x, -.012 * x - .070 * x ** 2 + .022 * x * np.sin(3 * a + .6) - .02 * x * (np.sin(a) < -.5)], -1)
        G = [ring_(1, cut), ring_(.66, 1 - (1 - cut) * .4), ring_(.30, np.ones(n)), ring_(0, np.ones(n))]; CR = [(.060, .121, 0), (.105, .116, .006), (.140, .094, .014), (.150, .050, .020), (.138, .0, .020)]; G += [np.stack([np.cos(a) * q, np.sin(a) * q * 1.10 + y, np.full(n, z) + .008 * np.sin(2 * a + 1)], -1) for z, q, y in CR]; G = np.array(G); m.grid(G, 'soaked', np.linspace(0, 5, n + 1), [0, .25, .5, .7, .9, 1.1, 1.25, 1.4, 1.6], close=True, col=np.array([k * s for s in (.62, .9, 1.05, .8, .95, 1.1, 1.2, 1.05, .8)])[:, None] * r.uniform(.88, 1.1, (1, n, 1))); m.grid((G[:4] - V(0, 0, .010))[:, ::-1], 'soaked', np.linspace(0, 5, n + 1), [0, .25, .5, .7], close=True, col=k * .42); m.tube([V(cos(x) * .129, sin(x) * .139, .018) for x in np.linspace(0, 2 * pi, 19)], [(.008, .018)] * 19, 'leather', 4, (.4, 4), (False, False), col=ink('leather', '#3a2c22'), up=(0, 0, 1))
        for i in (3, 8, 16, 22): p = G[0][i]; strand(m, [G[1][i] + V(0, 0, .012), p + V(0, 0, .008), p * V(1.02, 1.02, 1) + V(0, 0, -.10), p * V(1.0, 1.0, 1) + V(0, 0, -.22)], .040, ink('weed', WEED2 if i % 2 else WEED), soft=5)
        for i, x in enumerate((25, 70, 205, 250)): q = math.radians(x); m.ball((cos(q) * .19, sin(q) * .20, .0), (.030, .026, .022), 'mussels', 6, 4, (.5, .4), col=ink('mussels', '#3f4a5c') * (1., .90, .68))
    m.meta['cull'] = False; c = Form('crown', S.R.rigid('head'))
    with S.B.headspace(c), c.at((0, .014, 1.905), rx(-13) @ ry(-5)), c.at((0, -.137, .062), rx(-5)), c.metal():
        r0 = .125; q = lambda t, z, d=0.: (math.sin(t) * (r0 + d), (1 - math.cos(t)) * (r0 + d) - d, z); ts = np.linspace(-1.02, 1.02, 11); hi = [.040, .075, .135, .070, .080, .200, .085, .070, .140, .060, .030]; Z = lambda z: z * .86; gold = ink('gold', '#b08a3c')
        c.grid(np.array([[q(t, Z(-.050), .010) for t in ts], [q(t, Z(.010), .014) for t in ts], [q(t, Z(h), .016) for t, h in zip(ts, hi)]]), 'gold', np.linspace(0, 2, 11), [0, .4, 1], col=gold); c.grid(np.array([[q(t, Z(-.050), -.008) for t in ts], [q(t, Z(h), .002) for t, h in zip(ts, hi)]]), 'gold', np.linspace(0, 2, 11), [0, 1], flip=True, col=gold * .6)
        for z, t_ in ((-.036, .013), (.012, .009)): c.tube([q(t, Z(z), .018) for t in ts], t_, 'gold', 5, (.3, 2), up=(0, 0, 1), col=gold)
        c.ball(q(0, Z(.060), .022), (.023, .016, .028), 'glow', 8, 5, col=lin('#ffb64a')); [c.ball(q(ts[i], Z(hi[i] + .010), .008), .016, 'gold', 6, 4, col=gold) for i in (2, 5, 8)]; [c.ball(q(t, Z(-.012), .018), (.014, .010, .014), 'gem', 6, 4, col=lin('#3f8a86')) for t in (-.5, .5)]; [c.ball(q(t, Z(-.02), .014), .010, 'rust', 5, 3) for t in (-.92, .92)]
    return [(m, 660), (c, 480)]
def oar(S):
    m = Form('staff'); K = S.K; wd = ink('wood', '#8a7350'); st = ink('steel', '#8d979c')
    with K.held(m, 'L'):
        K.pole(m, -1.02, .95, .030, 'wood', wd, 8, knots=1, rep=(1, 7)); m.ball((0, 0, -1.02), (.042, .042, .050), 'wood', 8, 5, col=wd * .8); K.grip(m, -.10, .10, .036, col=ink('leather', '#3c2f26')); K.grip(m, -.64, -.46, .036, col=ink('leather', '#3c2f26'))
        with m.metal():
            Zs = [.80, .92, 1.04, 1.18, 1.40, 1.58, 1.66]; Wd = [.034, .050, .100, .150, .170, .168, .150]; Th = [.036, .034, .026, .020, .016, .012, .004]
            for s in (-1, 1): m.grid(np.array([[(x * w_, s * (th + (.012 if abs(x) < .2 else 0)) if abs(x) < 1 else 0, z + (.03 * (1 - x * x) if z > 1.6 else 0)) for x in (-1, -.72, 0, .72, 1)] for z, w_, th in zip(Zs, Wd, Th)]), 'steel', [0, .2, .5, .8, 1], np.linspace(0, 1.6, 7), col=np.array([[st * (1.15 if abs(x) == 1 else .85) * (1 - .25 * (i < 2)) for x in (-1, -.72, 0, .72, 1)] for i in range(7)]), flip=s > 0)
            for z in (.84, .93): hoop(m, (0, 0, z), .042, .014, 'rust', 9, 4, rep=(2, .3), col=ink('rust', '#6b4a3a'))
            [m.ball((x, s * .030, z), .012, 'rust', 5, 3) for x, z in ((0, 1.02), (0, 1.14), (0, 1.26)) for s in (-1, 1)]
        for s, x, L in ((-1, .10, .34), (1, -.06, .28), (1, .12, .22)): strand(m, [V(x * .6, s * .03, 1.16), V(x, s * .035, 1.02), V(x * .9, s * .06, 1.0 - L * .6), V(x * .7, s * .05, 1.0 - L)], .050, ink('weed', WEED if s > 0 else WEED2), soft=6)
        for z, x, s in ((1.10, .09, 1), (1.20, .12, 1), (1.14, -.10, -1), (1.02, .06, -1)): m.ball((x, s * .024, z), (.030, .020, .030), 'mussels', 6, 4, (.5, .4), col=ink('mussels', '#3f4a5c') * (1., .90, .68))
    m.meta['dark'] = .25; return m
def ferryman(S):
    W, R, B, K, J, X = S.W, S.R, S.B, S.K, S.J, S.X; b = 'bone'; f = 'ferryman'; ct = '#4b5650'; cc = ink('oilskin', ct); dk = cc * .42; ex = lambda n: (lambda P: np.tile([X[n], X[n], 0.], (len(P), 1)))
    o = [PE.head(S, f, b, 1150), PE.hands(S, f, b, 620)] + PE.shirt(S, b, 'oilskin', ct, .034, sleeves=(0, 1.86), rag=.06, soff=(.034, .060), tris=(420, 420), collar=.060) + [PE.trousers(S, b, 'soaked', '#3c3a33', .30, .014, 200), PE.shoes(S, b, '#3a3029', .46, 360, cuff=(.07, 'leather', ink('leather', '#5b4a36'), .020)), PE.skirt(S, b, 'oilskin', ct, .22, (.350, .300), (5, 22), 8, .13, .040, rag=.13, tris=760, name='coat', lining=('oilskin', dk), rep=(5, 3), dark=.70)]
    FE.steep(o, ('shirt', 'sleeves', 'coat', 'trousers'), .15, .95, mat='oilskin', k=.5, seed=12); c = Form('shouldercape', R.mantle); W.shouldercape(c, -172, 172, .98, 'oilskin', cc * 1.15, ('oilskin', dk), na=26, nt=5, off=.056, k=9, amp=.06, rag=W.ragged(23, 26, .12), rep=(6, 2)); o.append((c, 520)); TS = W.on_shoulders(.066, 0, 360, low=1., k=1, amp=0.); r = np.random.default_rng(2)
    u = Form('mussels', R.mantle); mc = ink('mussels', '#3f4a5c') * (1., .90, .68)
    for i in range(56):
        if i % 7 == 0: a0, t0 = (i // 7 + r.uniform(.2, .8)) / 8, r.uniform(.45, .85)
        a = (a0 + r.uniform(-.035, .035)) % 1; t = np.clip(t0 + r.uniform(-.16, .16), .2, .95); p = TS(a, t); q = r.uniform(.020, .042); u.ball(p, (q, q, q * .8), 'mussels', 6, 4, (.5, .4), col=mc * r.uniform(.8, 1.4)); i % 5 or shell(u, p + norm(V(p[0], p[1], .2)) * .026, norm(V(p[0], p[1], .3)), .032, '#9a947e')
    o.append((u, 760)); hm = Form('hemcrust', R.skirt); TK = W.on_skirt(b, .050, 1.10, .26, (.350, .300), (5, 22), 8, .13)
    for i in range(36):
        if i % 6 == 0: a0, t0 = (i // 6 + r.uniform(.25, .75)) / 6, r.uniform(.6, .9)
        p = TK(np.clip(a0 + r.uniform(-.03, .03), .03, .97), np.clip(t0 + r.uniform(-.08, .08), .4, .97)); q = r.uniform(.018, .036); hm.ball(p, (q, q, q), 'mussels', 6, 4, (.5, .4), col=mc * r.uniform(.8, 1.4))
    o.append((hm, 400)); fr = Form('front', R.torso); T = W.on_trunk(b, .046, 1.08, 1.50, -30, 30); W.line(fr, T, [(.54, t) for t in np.linspace(0, 1, 8)], .052, 'oilskin', cc * 1.3, lift=.006, thick=.006); [W.button(fr, T, .44, t, .018, 'gold') for t in (.14, .40, .66, .92)]; o.append((fr, 220)); o.append(PE.belt(S, b, '#5d4b34', strap='rope', buckle=None, h=.060, off=.056, tris=130, sag=.02))
    sc = Form('scarf', R.mantle); [sc.tube([V(cos(x) * .125 * k, sin(x) * .125 * k + .005, 1.575 + .022 * sin(x * 2 + j) + .035 * j) for x in np.linspace(0, 2 * pi, 15)], [(.040, .034)] * 15, 'wool', 6, (1, 5), (False, False), col=ink('wool', '#70402f') * (1, .85)[j], up=(0, 0, 1)) for j, k in enumerate((1.10, .96))]; o.append((sc, 240))
    rp = Form('ropes', R.torso); rc = ink('rope', '#8a7650')
    for s in (-1, 1): rp.tube([V(s * .30, .30, 1.66), V(s * .24, .10, 1.63), V(s * .235, -.10, 1.55), V(s * .18, -.205, 1.38), V(s * .02, -.215, 1.20), V(-s * .16, -.14, 1.10), V(-s * .25, .06, 1.12), V(-s * .30, .28, 1.18)], [.022] * 14, 'rope', 6, (.5, 12), soft=14, col=rc)
    o.append((rp, 330)); o += boat(ex('boat')) + hat(S)
    def weedbeard(m, F, H, O):
        k = ink('hair', '#6b7055'); H.beard(m, F, lambda a: .17 + .20 * smooth(abs(a), 30, 75), lambda a, q: .014 + .026 * q, k * .7, nt=5, na=14); H.moustache(m, F, ink('hair', '#6b7055'), .064, .020, .07, out=.016); q = np.random.default_rng(6)
        for i, th in enumerate(np.linspace(-66, 66, 15)):
            p = H.on_head(F, th, .08 + .10 * abs(th) / 60, .026); e = norm(V(p[0], p[1], 0)); L = (.46 - .26 * (abs(th) / 66) ** 1.4) * q.uniform(.82, 1.1); P = [H.on_head(F, th, .24 + .1 * abs(th) / 60, .022), p, p + e * .050 + V(0, 0, -L * .45), p + e * .065 + V(q.uniform(-.03, .03), 0, -L * .8), p + e * .045 + V(q.uniform(-.04, .04), 0, -L)]; strand(m, P, .058, ink('weed', (WEED, WEED2, WEED3)[i % 3]) * q.uniform(.9, 1.3), soft=7) if i % 3 else H.lock(m, P, .060, .016, k * q.uniform(.9, 1.4), soft=7, n=5)
        for th in (-160, -135, -110, -85, 85, 110, 135, 160): p = H.on_head(F, th, .50, .016); g = H.on_head(F, th, .14, .026); strand(m, [p, g, g + V(0, .012, -.12), g + V(0, .02, -.24)], .054, ink('weed', WEED3 if th % 2 else WEED), soft=6)
    o.append(PE.hair(S, f, weedbeard, 900))
    o.append((oar(S), 620)); l = Form('lamp', ex('lantern')); lc = ink('rust', '#5d5148')
    for i in range(2): BG.link(l, TIP + V(0, 0, -.030 - .050 * i), V(0, 0, 1), .020, .007, 90 * i, 'rust', 1.5, col=lc)
    with l.at(TIP + V(0, 0, -.095)): BG.lantern(l, 1.55, 'dot-warm', 'rust', lc * 1.2)
    strand(l, [TIP + V(.07, .05, -.27), TIP + V(.10, .06, -.33), TIP + V(.09, .05, -.52)], .045, ink('weed', WEED2), soft=5); o.append((l, 460)); a = Form('bell', ex('anchor')); ir = ink('rust', '#5b5a58'); H_ = HIPA
    with a.metal():
        for i in range(3): BG.link(a, H_ + V(0, 0, -.020 - .062 * i), V(0, 0, 1), .025, .0095, 90 * i, 'rust', 1.5, col=ir)
        z = -.235; hoop(a, H_ + V(0, 0, z), .042, .013, 'rust', 10, 5, rep=(2, .3), axis=(1, 0, 0), col=ir); a.tube([H_ + V(0, 0, z - .035), H_ + V(0, 0, z - .30), H_ + V(0, 0, z - .50)], [(.020, .024), (.024, .028), (.030, .034)], 'rust', 6, (.5, 3), col=ir); a.tube([H_ + V(0, -.155, z - .085), H_ + V(0, 0, z - .085), H_ + V(0, .155, z - .085)], [.016, .020, .016], 'rust', 6, (.4, 2), col=ir); [a.ball(H_ + V(0, s * .160, z - .085), .026, 'rust', 6, 4, col=ir) for s in (-1, 1)]
        a.tube([H_ + V(0, sin(q) * .215, z - .285 - cos(q) * .215) for q in np.linspace(-1.35, 1.35, 11)], [(.020, .014)] + [(.026, .026)] * 9 + [(.020, .014)], 'rust', 6, (.5, 4), col=ir, up=(1, 0, 0))
        for s in (-1, 1): p = H_ + V(0, s * .205, z - .245); d = norm(V(0, s * .25, 1)); a.tube([p - d * .05 - V(0, s * .02, 0), p + d * .01, p + d * .115], [(.010, .010), (.052, .016), (.002, .002)], 'rust', 6, (.5, .6), col=ir * 1.2, up=(0, 1, 0))
    strand(a, [H_ + V(.0, .03, z - .09), H_ + V(-.03, .05, z - .16), H_ + V(-.03, .06, z - .33)], .05, ink('weed', WEED), soft=5); a.meta['cull'] = False; o.append((a, 620)); ch = Form('chain', R.skirt); wc = W.on_skirt(b, .085, 1.07, .9, (.36, .31), (0, 0), 6, 0)
    Q = [wc(t, .02 + .16 * sin(pi * (t - .10) / .62)) for t in np.linspace(.10, .72, 20)]
    for i in range(19): BG.link(ch, (Q[i] + Q[i + 1]) / 2, Q[i + 1] - Q[i], .024, .009, 90 * (i % 2), 'rust', 1.5, col=ir)
    ch.meta['cull'] = False; o.append((ch, 800)); return [x for x in o if len(x[0].v)]
