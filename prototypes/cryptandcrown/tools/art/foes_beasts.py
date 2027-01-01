"""Animals of the moor and the yard: their skeletons, their moves and their bodies. Grave rat, moor hound, carrion crow.

Z up, metres, nose towards -Y. Not built on the heroes' skeleton: a Beast has a trunk, a jaw, a chain of tail bones and four legs that plant their feet (or wings).
"""
import math, types
import numpy as np
import foes_shop
from hk_math import V, norm, rx, ry, rz, aim
from form import Form, lin, smooth, spline
from foes_clips import gait, arr, add, sin, cos, pi
import body as _b
ink = _b.ink; M4, about, P3, frame, eul = (getattr(foes_shop._R0, k) for k in ('M4', 'about', 'P3', 'frame', 'eul'))
LEGS = (('FR', -1, 'armR', 'foreR', 'handR'), ('FL', 1, 'armL', 'foreL', 'handL'), ('BR', -1, 'thighR', 'shinR', 'footR'), ('BL', 1, 'thighL', 'shinL', 'footL'))
class Beast:
    """Looks like a champion module to the Pool: BONES, B, rigid, pose, cloth, play."""
    def __init__(s, J, trunk, legs=True, wings=False):
        s.J = {k: [V(*q) for q in v] if k == 'tail' else V(*v) for k, v in J.items()}; s.trunk = trunk; s.legs = legs; s.wings = wings; n = len(J['tail'])
        s.BONES = ['hips', 'spine', 'chest', 'neck', 'head', 'jaw'] + [f'tail{i}' for i in range(n)] + ([b for l in LEGS for b in l[2:]] if legs else []) + ([f'{b}{K}' for K in 'RL' for b in ('wing1', 'wing2', 'wing3', 'leg', 'claw')] if wings else []); s.B = {b: i for i, b in enumerate(s.BONES)}; s.play = foes_shop._R0.play
    def rigid(s, b): i = s.B[b]; return lambda P: np.tile([i, i, 0.], (len(P), 1))
    def chain(s, rows, ax=1, sign=1):
        """Weights along one axis: rows of (bone, from) with soft joints; `from` counts in the direction of sign."""
        def g(P):
            k = P[:, ax] * sign; o = np.tile([s.B[rows[0][0]]] * 2 + [0.], (len(P), 1))
            for (a, _, _), (b, t, w) in zip(rows, rows[1:]): m = smooth(k, t - w, t + w); hit = m > 0; o[hit] = np.stack([np.full(hit.sum(), s.B[a]), np.full(hit.sum(), s.B[b]), m[hit]], 1)
            return o
        return g
    def torso(s, P): return s.chain(s.trunk, 1, -1)(P)
    def tail(s, P): return s.chain([('hips', 0, 0)] + [(f'tail{i}', t[1], .05) for i, t in enumerate(s.J['tail'])], 1, 1)(P)
    def leg(s, which):
        J = s.J; (r, a, b, c), (j0, j1, j2) = (('chest', 'arm', 'fore', 'hand'), ('sh', 'el', 'wr')) if which == 'F' else (('hips', 'thigh', 'shin', 'foot'), ('hip', 'kn', 'hk'))
        def g(P):
            o = np.zeros((len(P), 3))
            for K, x in (('R', P[:, 0] < 0), ('L', P[:, 0] >= 0)):
                if x.any(): o[x] = s.chain([(r, 0, 0), (a + K, -J[j0][2] - .04, .05), (b + K, -J[j1][2], .035), (c + K, -J[j2][2], .025)], 2, -1)(P[x])
            return o
        return g
    def pose(s, p):
        J, W = s.J, {}; r = p['root']; W['hips'] = about(J['hips'], eul(*r[3:6]), r[:3]); W['spine'] = W['hips'] @ about(J['spine'], eul(*p['sp'])); W['chest'] = W['spine'] @ about(J['chest'], eul(*p['ch'])); W['neck'] = W['chest'] @ about(J['neck'], eul(*p['nk'])); W['head'] = W['neck'] @ about(J['head'], eul(*p['hd'])); W['jaw'] = W['head'] @ about(J['jaw'], rx(float(p['jaw'][0]))); T = W['hips']; n = len(J['tail']); tl = p['tl']
        for i, t in enumerate(J['tail']): q = i / max(1, n - 1); T = T @ about(t, rz(tl[1] * (1 - .3 * q) + tl[3] * sin(tl[4] - 1.1 * i)) @ rx(tl[0] * (1 - q) + tl[2] * q)); W[f'tail{i}'] = T
        for f, sd, a, b, c in (LEGS if s.legs else ()):
            par, (k0, k1, k2, k3), pole = (W['chest'], ('sh', 'el', 'wr', 'ft'), V(0, 1, 0)) if f[0] == 'F' else (W['hips'], ('hip', 'kn', 'hk', 'bt'), V(0, -1, 0)); j0, j1, j2, j3 = (V(sd * J[k][0], *J[k][1:]) for k in (k0, k1, k2, k3)); q = p['f' + f]; Rf = rz(q[4]) @ rx(q[3]); H = P3(par, j0); tg = V(*q[:3]) + Rf @ (j2 - j3); L1, L2 = np.linalg.norm(j1 - j0), np.linalg.norm(j2 - j1); d = tg - H; D = min(np.linalg.norm(d), (L1 + L2) * .998); D = max(D, abs(L1 - L2) * 1.05); d = norm(d); u = (L1 * L1 + D * D - L2 * L2) / (2 * D); h = math.sqrt(max(0, L1 * L1 - u * u)); po = par[:3, :3] @ pole + V(sd * .12, 0, 0); F = frame(d, po); E = H + d * u + F[:, 1] * h; A = H + d * D
            for bn, x0, x1, X0, X1 in ((a, j0, j1, H, E), (b, j1, j2, E, A)): R0 = frame(x1 - x0, pole); R1 = frame(X1 - X0, po); R = R1 @ R0.T; W[bn] = M4(R, X0 - R @ x0)
            W[c] = M4(Rf, A - Rf @ j2)
        if s.wings:
            for i, (sd, K) in enumerate(((-1, 'R'), (1, 'L'))):
                w = p['w' + K]; m = lambda k: V(sd * J[k][0], *J[k][1:]); t = W['chest']
                for k, (up, sweep, tw) in zip(('wing1', 'wing2', 'wing3'), (w[0:3], w[3:6], w[6:9])): t = t @ about(m(k), rz(-sd * sweep) @ ry(-sd * up) @ rx(tw)); W[k + K] = t
                W['leg' + K] = W['hips'] @ about(m('leg'), rx(p['lg'][i])); W['claw' + K] = W['leg' + K] @ about(m('claw'), rx(p['cl'][i]))
        return W
    def cloth(s, Ws, loop, back): return Ws
def _shop(R, name): return types.SimpleNamespace(R=R, J=R.J, name=name)
_s = {}
def rat_shop():
    return _s.setdefault('rat', _shop(Beast(dict(hips=(0, .30, .34), spine=(0, .10, .38), chest=(0, -.12, .36), neck=(0, -.27, .36), head=(0, -.38, .38), jaw=(0, -.44, .335), sh=(.10, -.16, .30), el=(.135, -.07, .18), wr=(.125, -.15, .065), ft=(.125, -.215, .02), hip=(.11, .30, .30), kn=(.17, .15, .21), hk=(.155, .36, .085), bt=(.155, .19, .02), tail=[(0, .48, .29), (0, .68, .22), (0, .88, .14), (0, 1.08, .09)]), [('hips', 0, 0), ('spine', -.12, .08), ('chest', .11, .08), ('neck', .26, .05), ('head', .37, .04)]), 'rat'))
def hound_shop():
    return _s.setdefault('hound', _shop(Beast(dict(hips=(0, .42, .76), spine=(0, .16, .82), chest=(0, -.12, .80), neck=(0, -.36, .84), head=(0, -.57, 1.01), jaw=(0, -.625, .965), sh=(.105, -.27, .72), el=(.130, -.17, .50), wr=(.120, -.25, .16), ft=(.120, -.315, .03), hip=(.105, .42, .70), kn=(.145, .26, .47), hk=(.125, .53, .26), bt=(.125, .43, .03), tail=[(0, .60, .78), (0, .74, .70), (0, .88, .60), (0, 1.00, .52)]), [('hips', 0, 0), ('spine', -.24, .11), ('chest', .08, .11), ('neck', .37, .07), ('head', .56, .05)]), 'hound'))
def crow_shop():
    return _s.setdefault('crow', _shop(Beast(dict(hips=(0, .05, .78), spine=(0, .04, .78), chest=(0, .02, .79), neck=(0, -.17, .85), head=(0, -.235, .895), jaw=(0, -.30, .885), wing1=(.065, -.07, .845), wing2=(.290, -.11, .86), wing3=(.520, -.05, .86), leg=(.055, .06, .70), claw=(.060, .035, .575), tail=[(0, .21, .765)]), [('hips', 0, 0), ('chest', -.03, .03), ('neck', .155, .04), ('head', .235, .03)], False, True), 'crow'))
# ================================================================ moves
def feet(J, y=0.): a, b = J['ft'], J['bt']; return dict(fFR=[-a[0], a[1], a[2], 0, 0], fFL=[a[0], a[1] + y, a[2], 0, 0], fBR=[-b[0], b[1] + y, b[2], 0, 0], fBL=[b[0], b[1], b[2], 0, 0])
def run4(n, base, ph, back, front, st, lift, toe, flex, bob, lean, J, fix=None, side=1.):
    """Four feet, each with its own place in the round (ph: FR FL BR BL)."""
    fr = []
    for f in range(n):
        t = f / n; p = arr(base); a = 2 * pi * t
        for k, o in zip(('FR', 'FL', 'BR', 'BL'), ph): y, z, pt = gait(t + o, back, front, st, lift, toe, -8); q = p['f' + k]; q[1] += y; q[2] += z; q[3] = pt; q[0] *= side
        s = sin(a); c = cos(a); add(p, root=[0, 0, bob * sin(a * (2 if flex == 0 else 1) + .6), flex * .6 * c + lean, 0, 0], sp=[-flex * c, 0, 0], ch=[-flex * .6 * c, 0, 0], nk=[flex * .7 * c, 0, 0], hd=[flex * .4 * c - lean, 0, 0], tl=[flex * .5 * s, 0, 0, 0, 0]); p['tl'][4] = a
        if fix: fix(p, a)
        fr.append(p)
    return fr
def still(n, base, fix): return [(lambda p, a: (fix(p, a), p)[1])(arr(base), 2 * pi * f / n) for f in range(n)]
def rat_pool():
    from foes_rigs import Pool
    S = rat_shop(); J, P, play = S.J, Pool('rat', S), S.R.play; b = dict(root=[0, 0, -.015, 0, 0, 0], sp=[0, 0, 0], ch=[3, 0, 0], nk=[-6, 0, 0], hd=[2, 0, 0], jaw=[0], tl=[4, 0, 8, 12, 0], **feet(J, .05))
    def sniff(p, a): add(p, root=[0, 0, .006 * sin(2 * a), 0, 1.5 * sin(a), 0], ch=[1.5 * sin(2 * a), 0, 0], nk=[-6 * max(0, sin(a)), 0, 12 * sin(a + .5)], hd=[2.5 * sin(6 * a), 5 * sin(a), 8 * sin(a + .5)], jaw=[3 + 3 * sin(6 * a)]); p['tl'][4] = a
    P.add('rt_idle', still(60, b, sniff), loop=True); P.add('rt_walk', run4(18, b, (0, .5, .5, 0), .10, .10, .58, .055, 30, 0, .008, 0, J, lambda p, a: add(p, root=[0, 0, 0, 0, 3 * sin(a), 5 * sin(a)], sp=[0, 0, -7 * sin(a)], ch=[0, 0, -5 * sin(a)], nk=[0, 0, 6 * sin(a)])), loop=True, stride=.20 / .58)
    P.add('rt_run', run4(13, b, (.48, .60, 0, .10), .17, .17, .34, .085, 46, 15, .040, 0, J), loop=True, stride=.34 / .34 + .10)
    P.add('rt_attack', play([(0, 's', {}), (5, 'o', dict(root=[0, .13, -.06, -5, 0, 0], sp=[10, 0, 0], ch=[6, 0, 0], nk=[-16, 0, 0], hd=[-4, 0, 0], jaw=[10], tl=[16, 0, 20, 6, 0])), (8, 'i', dict(root=[0, -.24, .07, -13, 0, 0], sp=[-8, 0, 0], ch=[-6, 0, 0], nk=[10, 6, 0], hd=[4, 12, 0], jaw=[36], fFR=[-.11, -.58, .20, 30, 0], fFL=[.11, -.54, .24, 30, 0], tl=[-10, 0, -6, 6, 0])), (11, 'o', dict(root=[0, -.26, .0, -3, 0, 0], nk=[16, -10, 0], hd=[8, -14, 0], jaw=[2], fFR=[-.12, -.44, .03, 10, 0], fFL=[.12, -.40, .03, 10, 0], tl=[2, 0, 4, 10, 1])), (22, 's', {})], b, 23), hit=8)
    side = dict(root=[-.02, .0, -.215, 0, 86, 14], sp=[10, 0, 0], ch=[8, 0, 0], nk=[12, 0, 0], hd=[-8, 0, 0], jaw=[16], fFR=[.24, -.26, .06, 70, 0], fFL=[.28, -.34, .16, 60, 0], fBR=[.30, .16, .06, 50, 0], fBL=[.33, .06, .17, 40, 0], tl=[0, 14, 0, 16, 1]); P.add('rt_death', play([(0, 's', {}), (5, 'o', dict(root=[0, .06, .12, -20, 40, 6], sp=[-12, 0, 0], ch=[-10, 0, 0], nk=[-16, 0, 0], jaw=[34], fFR=[-.02, -.28, .30, 40, 0], fFL=[.22, -.30, .34, 40, 0], fBR=[-.10, .34, .12, 40, 0], fBL=[.26, .26, .20, 40, 0], tl=[-14, 0, -14, 20, 1])), (12, 'i', side), (14, 'o', dict(side, root=[-.02, 0, -.19, 0, 80, 14])), (17, 'i', side), (22, 's', dict(side, sp=[14, 0, 0], jaw=[10], tl=[0, 10, 0, 12, 1.2]))], b, 30)); return P
def hound_pool():
    from foes_rigs import Pool
    S = hound_shop(); J, P, play = S.J, Pool('hound', S), S.R.play; b = dict(root=[0, 0, -.045, 3, 0, 0], sp=[2, 0, 0], ch=[2, 0, 0], nk=[20, 0, 0], hd=[-20, 0, 0], jaw=[10], tl=[2, 0, -10, 7, 0], **feet(J, .07))
    def growl(p, a): add(p, root=[.01 * sin(a), 0, .006 * sin(2 * a), 0, 0, 0], ch=[1.6 * sin(2 * a), 0, 0], nk=[2 * sin(a), 0, 5 * sin(a)], hd=[1.2 * sin(8 * a), 0, 8 * sin(a + .6)], jaw=[4 * sin(2 * a)]); p['tl'][4] = a
    P.add('hn_idle', still(64, b, growl), loop=True); P.add('hn_walk', run4(24, b, (0, .5, .25, .75), .20, .20, .62, .09, 34, 0, .010, 0, J, lambda p, a: add(p, root=[0, 0, 0, 0, 2 * sin(a), 2.5 * sin(a)], sp=[0, 0, -4 * sin(a)], nk=[2 * sin(2 * a), 0, 3 * sin(a)])), loop=True, stride=.40 / .62)
    P.add('hn_run', run4(15, dict(b, nk=[10, 0, 0], hd=[-10, 0, 0], tl=[-16, 0, -12, 5, 0]), (.46, .60, 0, .12), .38, .40, .30, .20, 52, 17, .075, 0, J, side=.72), loop=True, stride=.78 / .30)
    low = dict(root=[0, .20, -.17, -2, 0, 0], sp=[8, 0, 0], ch=[6, 0, 0], nk=[16, 0, 0], hd=[-26, 0, 0], jaw=[16], tl=[-14, 0, -16, 3, 0])
    P.add('hn_attack', play([(0, 's', {}), (8, 'o', low), (10, 'l', dict(low, root=[0, .22, -.18, -3, 0, 0])), (14, 'i', dict(root=[0, -.42, .16, -15, 0, 0], sp=[-10, 0, 0], ch=[-8, 0, 0], nk=[0, 6, 0], hd=[14, 14, 0], jaw=[46], fFR=[-.15, -1.04, .56, 40, 0], fFL=[.14, -1.00, .62, 40, 0], fBR=[-.125, .40, .04, 46, 0], fBL=[.125, .46, .04, 46, 0], tl=[-24, 0, -10, 3, 0])), (18, 'o', dict(root=[0, -.40, -.02, 2, 0, 0], nk=[32, -14, 0], hd=[4, -22, 10], jaw=[2], fFR=[-.13, -.72, .03, 0, 0], fFL=[.13, -.66, .03, 0, 0], fBR=[-.125, .16, .03, 10, 0], fBL=[.125, .24, .03, 20, 0], tl=[-8, 0, -6, 6, 0])), (34, 's', {})], b, 35), hit=14)
    P.add('hn_attack2', play([(0, 's', {}), (8, 'o', dict(root=[0, .10, -.10, 0, 0, -8], ch=[0, 0, -16], nk=[0, 0, -34], hd=[-10, 0, -24], jaw=[30], tl=[-4, 20, -6, 4, 0])), (14, 'i', dict(root=[0, -.22, -.06, 2, 0, 6], ch=[0, 0, 12], nk=[18, 10, 20], hd=[2, 26, 16], jaw=[40], fFR=[-.15, -.58, .03, 0, 0], tl=[-4, -20, -6, 4, 0])), (17, 'o', dict(root=[0, -.20, -.08, 2, 0, 8], ch=[0, 0, 16], nk=[24, -6, 30], hd=[2, -20, 20], jaw=[0], fFR=[-.15, -.58, .03, 0, 0], tl=[-4, -20, -6, 4, 0])), (32, 's', {})], b, 33), hit=14)
    side = dict(root=[-.10, .0, -.620, 0, 87, 10], sp=[8, 0, 0], ch=[4, 0, 0], nk=[20, 0, 0], hd=[-4, 6, 0], jaw=[22], fFR=[.52, -.46, .06, 60, 0], fFL=[.58, -.24, .17, 50, 0], fBR=[.60, .30, .06, 50, 0], fBL=[.62, .52, .16, 40, 0], tl=[0, 20, 0, 10, 1]); P.add('hn_death', play([(0, 's', {}), (6, 'o', dict(root=[0, .08, .02, -10, 10, 4], ch=[-8, 0, 0], nk=[-16, 10, 10], hd=[-10, 10, 10], jaw=[44], tl=[-20, 0, -20, 6, 0])), (13, 'i', dict(root=[-.02, -.08, -.24, 15, 26, 8], nk=[24, 10, 6], hd=[0, 10, 0], jaw=[20], fFR=[-.16, -.16, .03, 60, 0], fFL=[.20, -.42, .03, 0, 0], tl=[10, 0, -10, 8, 1])), (21, 'i', side), (23, 'o', dict(side, root=[-.10, 0, -.595, 0, 82, 10])), (27, 'i', side), (34, 's', dict(side, nk=[24, 0, 0], jaw=[12], tl=[0, 16, 0, 8, 1.2]))], b, 42)); return P
def crow_pool():
    from foes_rigs import Pool
    S = crow_shop(); P, play = Pool('crow', S), S.R.play; O = [0] * 9; b = dict(root=[0, 0, 0, -26, 0, 0], sp=[0, 0, 0], ch=[0, 0, 0], nk=[14, 0, 0], hd=[14, 0, 0], jaw=[4], tl=[14, 0, 0, 0, 0], wR=O, wL=O, lg=[-20, -14], cl=[30, 24])
    def flap(amp, up0, sweep, bob):
        def g(p, a):
            s = sin(a); c = cos(a); rise = max(0, c)
            for K in 'RL': p['w' + K][:] = [up0 + amp * s, sweep * .5 + 10 * rise, -14 * c, amp * .45 * sin(a - .75) - 8 * rise, sweep * .5 + 26 * rise, -10 * c, amp * .60 * sin(a - 1.35), 24 * rise, 0]
            add(p, root=[0, 0, -bob * sin(a - .5), 3 * s, 0, 0], hd=[-3 * s, 0, 0], tl=[6 * sin(a - .8), 0, 0, 0, 0], lg=[4 * sin(a - 1)] * 2)
        return g
    hov = flap(44, 12, 0, .050)
    def idle(p, a): hov(p, a * 3 % (2 * pi)); add(p, root=[.02 * sin(a), 0, 0, 0, 3 * sin(a), 0], hd=[0, 8 * sin(a), 14 * sin(a)])
    P.add('cr_idle', still(42, b, idle), loop=True); fb = dict(b, root=[0, 0, 0, 2, 0, 0], nk=[0, 0, 0], hd=[2, 0, 0], tl=[2, 0, 0, 0, 0], lg=[56, 60], cl=[40, 36]); P.add('cr_walk', still(14, dict(b, root=[0, 0, 0, -12, 0, 0], nk=[8, 0, 0], hd=[6, 0, 0], lg=[20, 26]), flap(42, 10, 8, .05)), loop=True, stride=1.5); P.add('cr_run', still(12, fb, flap(40, 8, 16, .045)), loop=True, stride=2.2)
    W = lambda a, s_, t, a2=0, s2=0, a3=0, s3=0: dict(wR=[a, s_, t, a2, s2, 0, a3, s3, 0], wL=[a, s_, t, a2, s2, 0, a3, s3, 0])
    P.add('cr_attack', play([(0, 's', W(12, 0, 0)), (5, 'o', dict(W(64, 0, -10, 18, 8, 10, 10), root=[0, .16, .20, -52, 0, 0], nk=[20, 0, 0], hd=[20, 0, 0], jaw=[30], lg=[-46, -40], cl=[10, 10], tl=[30, 0, 0, 0, 0])), (9, 'i', dict(W(40, 42, 14, 6, 50, 0, 20), root=[0, -.34, -.16, 30, 0, 0], nk=[-6, 0, 0], hd=[-6, 0, 0], jaw=[24], lg=[-50, -58], cl=[-10, -14], tl=[-14, 0, 0, 0, 0])), (12, 'o', dict(W(-20, 20, 8, -14, 20, -14, 10), root=[0, -.30, -.10, 4, 0, 0], nk=[20, 0, 0], hd=[24, 0, 0], jaw=[0], lg=[-40, -44], cl=[10, 10])), (17, 's', dict(W(50, 0, -8, 16, 4, 14, 6), root=[0, -.12, .06, -36, 0, 0], tl=[24, 0, 0, 0, 0])), (21, 's', dict(W(-26, 0, 6, -10, 0, -12, 0), root=[0, -.02, .03, -28, 0, 0])), (26, 's', W(12, 0, 0))], b, 27), hit=9)
    flat = dict(wR=[-10, 24, 0, 2, 18, 0, 6, 12, 0], wL=[24, 46, 0, -16, 58, 0, -6, 24, 0], root=[0, -.02, -.69, 4, -12, 24], nk=[10, 0, 16], hd=[6, 12, 30], jaw=[18], tl=[-2, 10, 0, 0, 0], lg=[60, 74], cl=[30, 50])
    P.add('cr_death', play([(0, 's', W(12, 0, 0)), (4, 'o', dict(W(66, 0, 0, 24, 0, 20, 0), root=[0, .06, .10, -40, 14, 0], nk=[-10, 0, 0], hd=[-20, 0, 0], jaw=[36], lg=[-30, -10])), (10, 'l', dict(W(56, 20, 0, 20, 20, 20, 0), root=[0, .03, -.30, 20, 40, 90], jaw=[30], lg=[10, 30])), (15, 'i', flat), (17, 'o', dict(flat, root=[0, -.02, -.64, 4, -8, 26], wR=[10, 24, 0, 8, 18, 0, 10, 12, 0], wL=[36, 46, 0, -10, 58, 0, 0, 24, 0])), (21, 'i', flat)], b, 30)); return P
# ================================================================ bodies
def loft(m, rows, mat, n, rep, col, soft=None, sq=2., caps=(True, True)):
    """A trunk: rows of (y, z, half width, half height) from the tail to the nose."""
    c = np.asarray(col, float); return m.tube([(0, y, z) for y, z, _, _ in rows], [(a, b) for _, _, a, b in rows], mat, n, rep, caps, (0, 0, 1), sq, soft, c)
def back_light(R, col, belly, z0, z1):
    """Paler underneath: applied to finished points."""
    def f(m, n0=0): P = np.array(m.v[n0:]); k = smooth(P[:, 2], z0, z1)[:, None]; C = np.array(m.c[n0:]); m.c[n0:] = list(C * (belly * (1 - k) + 1. * k))
    return f
def tuft(m, p, d, L, w, mat, col, n=4, bend=(0, 0, -.25)):
    p, d = V(*p), norm(V(*d)); m.tube([p - d * L * .15, p + d * L * .4 + V(*bend) * L * .15, p + d * L + V(*bend) * L], [(w, w * .5), (w * .75, w * .4), (.002, .002)], mat, n, (1, 1), (False, False), up=(0, 0, 1) if abs(d[2]) < .9 else (0, 1, 0), col=col)
def limb(m, R, which, pts, mat, col, n=7, rep=(1, 2)):
    m.tube([V(*p[:3]) for p in pts], [(p[3], p[4]) for p in pts], mat, n, rep, (False, True), up=(0, 1, 0), col=col, soft=len(pts) + 3)
def both(m, fn):
    """Build on the left (+X), then again mirrored; weights come from the side a point is on."""
    for s in (1, -1):
        with m.at((0, 0, 0), np.diag([float(s), 1, 1])): fn(m, s)
def eye(m, p, r, glow=None, mat='eye-dark', d=(1, -.5, .2)):
    with m.at(p, aim(d)): m.ball((0, 0, 0), (r, r, r * .7), 'void', 8, 5); m.ball((0, 0, r * .30), (r * .66, r * .66, r * .55), 'glow' if glow else mat, 7, 4, col=None if glow is None else lin(glow))
def rat(S):
    """Big as a badger, mangy, red eyes, a strip of shroud still tied round the belly."""
    R, J = S.R, S.J; fc = ink('fur', '#4b4038'); pk = ink('skin', '#b07a72'); m = Form('body', R.torso, 60); loft(m, [(.53, .285, .030, .032), (.48, .300, .100, .105), (.37, .325, .165, .165), (.22, .365, .190, .195), (.05, .380, .172, .182), (-.11, .360, .140, .155), (-.24, .360, .118, .128), (-.35, .382, .110, .112), (-.44, .392, .100, .098), (-.53, .378, .078, .074), (-.62, .352, .050, .047), (-.69, .338, .028, .027)], 'fur', 14, (3, 5), fc); back_light(R, fc, V(1.55, 1.4, 1.3), .20, .36)(m); r = np.random.default_rng(5)
    m.meta['cull'] = False; o = [(m, 420)]; t = Form('tufts', R.torso)
    for i in range(30):
        y = .44 - .026 * i; a = r.uniform(-55, 55); q = np.interp(-y, [-.44, -.2, .05, .2, .35], [.10, .185, .165, .125, .10]); z = np.interp(-y, [-.44, -.2, .05, .2, .35], [.31, .37, .37, .36, .385]); tuft(t, (q * .96 * sin(math.radians(a)), y, z + q * .96 * cos(math.radians(a))), (sin(math.radians(a)) * .5, .9, cos(math.radians(a)) * .45), r.uniform(.07, .12), .026, 'hair', ink('hair', '#4a3e34') * r.uniform(.7, 1.3))
    o.append((t, 420)); w = Form('shroud', R.torso); bc = ink('bandage', '#9d9277')
    for y, q in ((.13, 0), (.075, 1), (.18, 2)):
        ring = [V((.183 + .005 * (q == 0)) * cos(a), y + .035 * sin(a + q), .372 + (.194 + .005 * (q == 0)) * sin(a)) for a in np.linspace(0, 2 * pi, 17)]; w.ribbon(ring, .050, .005, 'bandage', [V(cos(a), 0, sin(a)) for a in np.linspace(0, 2 * pi, 17)], col=bc * (1, .85, .92)[q], caps=False)
    for s, L in ((1, .15), (.9, .10)): w.ribbon([V(s * .165, .12, .44), V(s * .205, .15, .40), V(s * .212, .17, .34), V(s * .200, .19, .30 - L)], .040, .004, 'bandage', [V(.8, 0, .6), V(1, 0, .2), V(1, 0, 0), V(1, 0, 0)], col=bc * .8, caps=False)
    o.append((w, 300)); h = Form('head', R.rigid('head'))
    def hd(h, s):
        eye(h, (.072, -.505, .418), .024, '#ff5a3c', d=(1, -.45, .35)); e = V(.085, -.375, .462); D = norm(V(.62, .10, .75)); h.tube([e, e + D * .05, e + D * .10, e + D * .125], [(.030, .012), (.060, .010), (.050, .008), (.010, .004)], 'skin', 8, (1, 1), (False, True), up=(0, 1, 0), col=pk * .75)
        h.tube([e + V(.004, -.012, .004), e + D * .05 + V(.0, -.016, 0), e + D * .096 + V(0, -.012, 0)], [(.018, .004), (.044, .004), (.030, .003)], 'skin', 6, (1, 1), (False, True), up=(0, 1, 0), col=pk * 1.15)
        for a in (-.25, .05, .35): h.tube([(.030, -.655, .342), (.10, -.66, .345 + a * .10), (.165, -.625, .335 + a * .22)], [.0035, .003, .001], 'hair', 3, (1, 1), (False, False), col=ink('hair', '#cfc5b0'))
        h.tube([(.011, -.668, .330), (.012, -.694, .296), (.010, -.690, .262)], [(.011, .008), (.010, .007), (.006, .004)], 'bone', 5, (.3, .3), col=ink('bone', '#d9c98a'))
    both(h, hd); h.ball((0, -.706, .345), (.020, .016, .016), 'skin', 7, 4, col=pk); h.meta['keep'] = lambda p: 1 + 5 * (p[:, 2] > .39) * (p[:, 1] < -.47); o.append((h, 560)); j = Form('jaw', R.rigid('jaw')); j.tube([(0, -.43, .318), (0, -.53, .308), (0, -.62, .305), (0, -.655, .310)], [(.060, .026), (.048, .020), (.028, .014), (.012, .008)], 'fur', 8, (1, 1), up=(0, 0, 1), col=fc * 1.5); [j.tube([(x, -.645, .312), (x, -.668, .340)], [.007, .004], 'bone', 4, (.2, .2), col=ink('bone', '#d9c98a')) for x in (-.008, .008)]; o.append((j, 90))
    tl = Form('tail', R.tail); P = spline([(0, .47, .295), (0, .58, .255), (0, .74, .195), (0, .90, .135), (0, 1.06, .092), (0, 1.26, .070)], 15); tl.tube(P, np.interp(np.arange(15), [0, 2, 14], [.046, .034, .006]), 'skin', 7, (1, 10), (False, True), up=(1, 0, 0), col=pk * np.array([1, .78] * 8)[:15, None]); o.append((tl, 200))
    f = Form('front', R.leg('F')); both(f, lambda f, s: limb(f, R, 'F', [(.085, -.15, .36, .055, .070), (.110, -.145, .28, .050, .066), (.133, -.08, .185, .034, .042), (.130, -.12, .11, .024, .026), (.125, -.155, .055, .020, .020)], 'fur', fc)); o.append((f, 220)); k = Form('back', R.leg('B')); both(k, lambda k, s: limb(k, R, 'B', [(.085, .32, .37, .060, .110), (.125, .27, .28, .066, .115), (.165, .18, .205, .044, .058), (.160, .29, .135, .026, .030), (.155, .355, .080, .020, .022)], 'fur', fc)); o.append((k, 220)); c = Form('paws')
    def paw(c, s):
        K = 'L' if s > 0 else 'R'
        for b, a, t, x0 in (('hand' + K, J['wr'], J['ft'], .125), ('foot' + K, J['hk'], J['bt'], .155)):
            with c.on(R.rigid(b)): c.tube([a + V(0, .01, .01), (a + t) / 2 + V(0, 0, .002), t + V(0, .02, .010)], [(.020, .018), (.024, .016), (.030, .014)], 'skin', 6, (1, 1), col=pk * .9); [c.tube([t + V(dx, .01, .008), t + V(dx * 1.5, -.040, .012), t + V(dx * 1.7, -.075, -.012)], [.012, .010, .002], 'skin', 4, (.3, .5), (False, False), col=pk * (.95, .8)[i % 2]) for i, dx in enumerate((-.022, 0, .022))]
    c.meta['cull'] = False; both(c, paw); o.append((c, 340)); return o
def hound(S):
    """Somebody's dog once: ribs, a broken chain on the collar, pale fire in the eyes."""
    R, J = S.R, S.J; fc = ink('fur', '#34323a'); m = Form('body', R.torso, 60); rows = [(.625, .775, .030, .036), (.585, .765, .080, .100), (.50, .745, .115, .150), (.38, .760, .108, .135), (.24, .785, .088, .100), (.10, .775, .098, .128), (-.04, .745, .118, .175), (-.18, .725, .132, .212), (-.29, .750, .122, .195), (-.38, .825, .098, .142), (-.47, .925, .082, .105), (-.55, 1.000, .086, .088), (-.62, 1.020, .086, .078), (-.69, 1.005, .070, .060), (-.78, .985, .048, .042), (-.87, .972, .038, .032), (-.92, .966, .026, .022)]
    loft(m, rows, 'fur', 14, (3, 6), fc); back_light(R, fc, V(1.5, 1.45, 1.4), .55, .80)(m); m.meta['cull'] = False; o = [(m, 560)]; rb = Form('ribs', R.torso); ys = np.array([-r_[0] for r_ in rows])
    for i in range(6):
        y = -.17 + .062 * i; hw, hh, zc = (np.interp(-y, ys, [q[k] for q in rows]) for k in (2, 3, 1))
        for s in (-1, 1): rb.tube([V(s * (hw + .002) * sin(a), y + .055 * (1 - cos(a)) * .5 - .02, zc + (hh + .002) * cos(a)) for a in np.linspace(.75, 2.35, 7)], [(.006, .006)] + [(.013, .012)] * 5 + [(.005, .005)], 'fur', 5, (.5, 2), (False, False), up=(0, 1, 0), col=fc * 1.9)
    o.append((rb, 380)); t = Form('mane', R.torso); r = np.random.default_rng(3); hc = ink('hair', '#2b2931')
    for i in range(44):
        y = .56 - 1.12 * i / 43; n_ = 1 if y > 0 else 2
        for _ in range(n_): a = math.radians(r.uniform(-38, 38) if y > 0 else r.uniform(-75, 75)); hw, hh, zc = (np.interp(-y, ys, [q[k] for q in rows]) for k in (2, 3, 1)); tuft(t, (hw * .95 * sin(a), y, zc + hh * .95 * cos(a)), (.55 * sin(a), .75, .65 * cos(a)), (.10 if y > 0 else .17) * r.uniform(.8, 1.2), .030 if y > 0 else .042, 'hair', hc * r.uniform(.75, 1.5))
    o.append((t, 960)); h = Form('head', R.rigid('head'))
    def hd(h, s):
        eye(h, (.060, -.672, 1.040), .021, '#ffb13c', d=(.8, -.8, .30)); h.tube([(.020, -.70, 1.068), (.055, -.685, 1.072), (.088, -.64, 1.060)], [(.016, .010), (.018, .012), (.010, .008)], 'fur', 5, (.5, 1), col=fc * .8); e = V(.058, -.56, 1.075); h.tube([e, e + V(.018, .030, .060), e + V(.034, .075, .115)], [(.034, .016), (.026, .010), (.003, .002)], 'fur', 6, (1, 1), (False, False), up=(0, 1, 0), col=fc * .85); h.tube([e + V(.002, -.014, .012), e + V(.019, .018, .058), e + V(.031, .060, .096)], [(.018, .005), (.014, .004), (.003, .002)], 'skin', 4, (1, 1), (False, False), up=(0, 1, 0), col=ink('skin', '#7c5a58'))
        for y, L, x in ((-.895, .050, .020), (-.86, .024, .030), (-.825, .022, .036), (-.79, .022, .041), (-.755, .020, .046)): h.tube([(x, y, .950), (x * 1.02, y - .004, .950 - L)], [.0085 if L > .03 else .008, .001], 'bone', 4, (.2, .3), (False, False), col=ink('bone', '#e6dab4'))
        h.ball((.014, -.945, .975), (.008, .008, .008), 'void', 5, 3)
    both(h, hd); h.ball((0, -.928, .978), (.026, .020, .018), 'leather', 8, 4, col=ink('leather', '#17151a')); h.meta['keep'] = lambda p: 1 + 5 * (abs(p[:, 1] + .68) < .03); o.append((h, 620)); j = Form('jaw', R.rigid('jaw')); j.tube([(0, -.60, .945), (0, -.70, .932), (0, -.80, .926), (0, -.885, .930)], [(.058, .030), (.046, .022), (.032, .016), (.020, .012)], 'fur', 8, (1, 1), up=(0, 0, 1), col=fc * 1.25); j.tube([(0, -.66, .950), (0, -.77, .945), (0, -.865, .944)], [(.028, .008), (.024, .008), (.012, .005)], 'skin', 6, (1, 1), up=(0, 0, 1), col=ink('skin', '#8b4d4a'))
    both(j, lambda j, s: [j.tube([(x, y, .935), (x, y + .004, .935 + L)], [.008, .001], 'bone', 4, (.2, .3), (False, False), col=ink('bone', '#e6dab4')) for y, L, x in ((-.875, .044, .014), (-.84, .020, .022), (-.80, .020, .027))]); o.append((j, 190)); tl = Form('tail', R.tail); P = spline([(0, .59, .785), (0, .70, .730), (0, .84, .630), (0, 1.0, .520), (0, 1.13, .440)], 10); tl.tube(P, [.034, .030, .030, .032, .032, .030, .026, .020, .012, .003], 'fur', 7, (1, 4), (False, True), up=(1, 0, 0), col=fc); [tuft(tl, P[i] + V(0, 0, -.01), (.25 * (-1) ** i, .6, -.6), .10, .024, 'hair', hc * r.uniform(.8, 1.3)) for i in range(3, 9)]; o.append((tl, 190))
    c = Form('collar', R.rigid('neck')); cc = V(0, -.435, .885); ax = norm(V(0, -.66, .75)); F = aim(ax, (0, 0, 1))
    with c.at(cc, F):
        c.ring((0, 0, 0), (.104, .134), .016, 'leather', 14, 5, (4, 1), col=None, flat=1.7) if False else c.lathe([(-.026, .100, .130), (-.024, .112, .142), (.024, .108, .137), (.026, .096, .126)], 'strap', 14, (1, 1), col=ink('strap', '#5a3326'))
        with c.metal(): [c.tube([(.110 * cos(a), .140 * sin(a), 0), (.150 * cos(a), .182 * sin(a), 0)], [.013, .001], 'rust', 5, (.3, .3)) for a in np.arange(8) * pi / 4 + .39]
    import foes_big as BG; low = cc - F @ V(0, 0, 0) + V(0, .05, -.125) + V(0, -.05, -.01)
    for i in range(4): BG.link(c, low + V(0, -.004 * i, -.018 - .046 * i), (0, 0, 1), .018, .0065, 90 * i, 'rust', 1.6)
    o.append((c, 420)); f = Form('front', R.leg('F')); both(f, lambda f, s: limb(f, R, 'F', [(.080, -.25, .84, .050, .085), (.100, -.255, .72, .056, .090), (.124, -.185, .53, .038, .054), (.126, -.20, .42, .029, .034), (.120, -.235, .27, .022, .024), (.120, -.250, .15, .023, .024)], 'fur', fc, 8, (1, 3))); o.append((f, 260)); k = Form('back', R.leg('B')); both(k, lambda k, s: limb(k, R, 'B', [(.070, .44, .82, .050, .100), (.100, .40, .70, .062, .122), (.138, .30, .50, .046, .070), (.136, .39, .375, .030, .038), (.126, .515, .265, .021, .026), (.125, .505, .18, .019, .022), (.125, .470, .09, .022, .024)], 'fur', fc, 8, (1, 3))); o.append((k, 280)); w = Form('paws')
    def paw(w, s):
        K = 'L' if s > 0 else 'R'
        for b, a, t in (('hand' + K, J['wr'], J['ft']), ('foot' + K, V(.125, .47, .10), J['bt'])):
            with w.on(R.rigid(b)): w.tube([a + V(0, .004, .01), (a + t) / 2 + V(0, .008, 0), t + V(0, .03, .012), t + V(0, -.02, .006)], [(.024, .025), (.026, .026), (.038, .030), (.032, .020)], 'fur', 7, (1, 1), col=fc * .9); [w.tube([t + V(dx, -.015, .014), t + V(dx * 1.3, -.055, .008), t + V(dx * 1.4, -.085, -.022)], [.015, .013, .002], 'bone', 4, (.3, .5), (False, False), col=ink('bone', '#4b4338')) for dx in (-.024, 0, .024)]
    w.meta['cull'] = False; both(w, paw); o.append((w, 360)); return o
def hawk(S):
    """The Ranger's hawk: red-brown back, pale breast, yellow beak and feet, calm gold eyes."""
    return crow(S, ink('feather', '#a5683a'), ink('bone', '#e8b548'), '#ffc23a', ink('leather', '#d8a23c'), ink('feather', '#ecd6ac'))
def crow(S, fc=None, beak=None, eyec='#ff4a32', foot=None, breast=None):
    """Carrion crow: ragged blue-black, bone-pale beak, one red eye on each side that glows."""
    R, J = S.R, S.J; fc = ink('feather', '#2e3040') if fc is None else fc; m = Form('body', R.torso, 60); loft(m, [(.26, .765, .020, .012), (.20, .768, .062, .040), (.10, .768, .100, .082), (-.02, .782, .112, .102), (-.11, .810, .098, .094), (-.18, .852, .070, .070), (-.235, .890, .064, .062), (-.285, .902, .056, .054), (-.325, .898, .034, .034)], 'feather', 12, (3, 4), fc if breast is None else breast); o = [(m, 330)]; r = np.random.default_rng(2); t = Form('ruff', R.torso)
    for i in range(26): a = math.radians(-180 + 360 * i / 13 + r.uniform(-8, 8)); y = -.165 + .05 * (i // 13); q = .070 + .020 * (i // 13); z = .845 - .030 * (i // 13); tuft(t, (q * sin(a), y, z + q * cos(a)), (.8 * sin(a), .75, .6 * cos(a) - .1), r.uniform(.07, .11), .022, 'feather', fc * r.uniform(.7, 1.3))
    for x in (-.03, 0, .03): tuft(t, (x, -.25, .945), (x * 4, .8, .7), .075, .014, 'feather', fc * 1.2)
    o.append((t, 420)); F = lambda m, a, b_, w, c, lift=0., up=(0, 0, 1): m.tube([V(*a), (V(*a) * .45 + V(*b_) * .55) + V(0, 0, lift), V(*b_) * .93 + V(*a) * .07, V(*b_)], [(w * .6, .004), (w, .005), (w * .7, .004), (w * .12, .002)], 'feather', 4, (1, 1), (False, False), up=up, col=c); wg = Form('wings', None)
    def reg(K):
        ch = R.chain([('chest', 0, 0), ('wing1' + K, .075, .03), ('wing2' + K, .290, .035), ('wing3' + K, .520, .03)], 0, 1); return lambda P: ch(P * V(-1 if K == 'R' else 1, 1, 1))
    def wing(m, s):
        K = 'L' if s > 0 else 'R'
        with m.on(reg(K)): m.tube([(.03, -.03, .835), (.10, -.065, .850), (.20, -.095, .860), (.29, -.105, .865), (.40, -.085, .865), (.52, -.050, .863), (.62, -.035, .860), (.68, -.010, .858)], [(.060, .030), (.078, .030), (.070, .026), (.062, .024), (.056, .020), (.046, .016), (.030, .011), (.006, .004)], 'feather', 8, (1, 4), up=(0, 0, 1), col=fc * 1.25)
        for i in range(8):                                                       # the long feathers of the hand, spread like fingers
            q = i / 7; a = math.radians(4 + 78 * q); b0 = V(.655 - .155 * q, -.018 + .020 * q, .856); L = .31 - .04 * q - .05 * (1 - q) ** 3 - (.07 if i in (2, 5) else 0)
            with m.on(R.rigid('wing3' + K)): F(m, b0, b0 + V(cos(a), sin(a), 0) * L, .034, fc * r.uniform(.72, 1.0), .010)
        for i in range(8):
            q = i / 7; x = .50 - .40 * q; b0 = V(x, -.045 - .02 * sin(pi * q), .852); L = .27 - .05 * q - (.06 if i in (3,) else 0)
            with m.on(R.rigid(('wing2' if x > .285 else 'wing1') + K)): F(m, b0, b0 + V(.05 * (1 - q), L, -.012), .038, fc * r.uniform(.72, 1.05), .012)
        for i in range(9):
            q = i / 8; x = .60 - .50 * q; b0 = V(x, -.075 + .03 * abs(q - .5), .874)
            with m.on(R.rigid(('wing3' if x > .52 else 'wing2' if x > .285 else 'wing1') + K)): F(m, b0, b0 + V(.05 * (1 - q), .135, -.004), .034, fc * r.uniform(1.1, 1.5), .010)
    both(wg, wing); wg.meta['cull'] = False; o.append((wg, 1700)); tl = Form('tail', R.rigid('tail0'))
    for i in range(7): a = math.radians(-27 + 9 * i); F(tl, (.012 * (i - 3), .17, .768 + .004 * (i % 2)), (sin(a) * .30 + .01 * (i - 3), .19 + cos(a) * (.27 - (.05 if i == 4 else 0)), .760 + .004 * (i % 2)), .030, fc * r.uniform(.7, 1.1), .008)
    o.append((tl, 200)); h = Form('head', R.rigid('head')); bk = ink('bone', '#b9ab8a') if beak is None else beak; h.tube([(0, -.300, .902), (0, -.36, .900), (0, -.43, .882), (0, -.475, .850)], [(.028, .024), (.022, .020), (.014, .014), (.002, .003)], 'bone', 7, (1, 1), up=(0, 0, 1), col=bk, soft=7); both(h, lambda h, s: (eye(h, (.050, -.280, .918), .017, eyec, d=(1, -.45, .25)), h.tube([(.030, -.315, .930), (.055, -.290, .942), (.058, -.245, .936)], [(.010, .005), (.012, .006), (.005, .003)], 'feather', 4, (.5, .5), col=fc * .7))); h.meta['keep'] = lambda p: 1 + 4 * (abs(p[:, 0]) > .035); o.append((h, 260)); j = Form('jaw', R.rigid('jaw')); j.tube([(0, -.295, .880), (0, -.36, .874), (0, -.42, .864)], [(.022, .010), (.016, .008), (.003, .003)], 'bone', 6, (1, 1), up=(0, 0, 1), col=bk * .8); o.append((j, 40)); l = Form('legs')
    def lg(l, s):
        K = 'L' if s > 0 else 'R'; sk = ink('leather', '#3d3836') if foot is None else foot
        with l.on(R.rigid('leg' + K)): l.tube([(.050, .065, .735), (.055, .060, .68), (.058, .045, .625)], [(.036, .044), (.030, .034), (.012, .012)], 'feather', 7, (1, 1), up=(0, 1, 0), col=fc); l.tube([(.058, .047, .64), (.060, .035, .575)], [.010, .009], 'leather', 5, (.5, 1), col=sk)
        with l.on(R.rigid('claw' + K)):
            for a in (-28, 0, 28, 180): d = rz(a) @ V(0, -1, 0); p = V(.060, .035, .572); l.tube([p, p + d * .035 + V(0, 0, -.004), p + d * .065 + V(0, 0, -.014), p + d * .078 + V(0, 0, -.036)], [.008, .009, .007, .001], 'leather', 4, (.5, 1), (False, False), col=sk)
    both(l, lg); o.append((l, 300)); return o
