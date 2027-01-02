"""Act 2, the Drowned Fen: what crawls, hops and hovers. Fen leech, mire toad, marsh light, midge cloud: their skeletons, moves and bodies. All four are built at their true size."""
import math, types
import numpy as np
import foes_shop, foes_bones as BO, foes_big as BG
from hk_math import V, norm, rx, ry, rz, aim
from form import Form, lin, smooth, spline
from foes_clips import arr, add, sin, cos, pi
from foes_beasts import Beast, _shop, loft, back_light, both, still, feet
import body as _b
ink = _b.ink; _R = foes_shop._R0; M4, about, play = _R.M4, _R.about, _R.play; _s = {}
def rig_(j): return lambda P: np.tile([j, j, 0.], (len(P), 1))
class Own:
    """A small skeleton of its own: bones, and a function that turns a pose into their matrices."""
    def __init__(s, bones, J, fn): s.BONES = list(bones); s.B = {b: i for i, b in enumerate(s.BONES)}; s.J = J; s.play = play; s.fn = fn
    def rigid(s, b): return rig_(s.B[b])
    def pose(s, p): return s.fn(s, p)
    def cloth(s, Ws, loop, back): return Ws
def own(name, *a): return _s.setdefault(name, _shop(Own(*a), name))
# ================================================================ the fen leech: seven links of a chain that can stretch
LN = 7; LY = np.linspace(.50, -.50, LN + 1); LZ = .125; LBONES = ['tail1', 'tail0', 'hips', 'spine', 'chest', 'neck', 'head']
def leech_pose(R, p):
    P = p['pts'].reshape(-1, 3); W = {}; L0 = 1. / LN; ro = float(p['roll'][0]); X = V(1, 0, 0); turn = []
    for i, b in enumerate(LBONES):
        d = P[i + 1] - P[i]; L = np.linalg.norm(d); d = d / L; X = norm(X - d * (X @ d)); x = X; z = np.cross(d, x); k = float(np.clip((L0 / L) ** .5, .72, 1.25)) * p['fat'][i]; F = np.stack([x, -d, -z if False else np.cross(x, -d)], 1)
        F = F @ ry(ro); F0 = np.diag([k, L / L0, k * p['flat'][0]]); M = F @ F0; W[b] = M4(M, P[i] - M @ V(0, LY[i], LZ))
    o = float(p['jaw'][0]); W['jaw'] = W['head'] @ M4(np.diag([o, 1., o]), V(0, 0, LZ * (1 - o))); return W
def leech_shop(): return own('leech', LBONES + ['jaw'], {}, leech_pose)
def _pts(f): return [c for u in np.linspace(0, 1, LN + 1) for c in f(u)]
def leech_pool():
    from foes_rigs import Pool
    S = leech_shop(); P = Pool('leech', S); one = [1.] * LN; pulse = lambda a, k=.07: [1 + k * sin(a - i * 1.1) for i in range(LN)]
    def crawl(n, tl, hump, stride, wig):
        """Reaches out with the head, holds on, draws the tail up in a hump. Whatever holds on slides back with the ground."""
        o = []; h = stride / 2; L0 = .62
        for f in range(n):
            t = f / n; A = t < .5; u = (t * 2) % 1; e = u * u * (3 - 2 * u); hy, ty = ((-.30 - h * e, .30 + L0 * 0 + h * u) if A else (-.30 - h + h * u, .30 + h - h * e)); c = (ty - hy); q = float(smooth(c, L0 + 2 * h, L0 - .02)) if False else 1 - (c - .60) / (2 * h); q = float(np.clip(q, 0, 1)); lift = .16 * sin(pi * u) if A else 0.; drag = .06 * sin(pi * u) if not A else 0.
            o.append(dict(pts=np.array(_pts(lambda w: (wig * sin(2 * pi * t + w * 5) * sin(pi * w), ty + (hy - ty) * w, LZ * .96 + hump * q * sin(pi * w) ** 1.5 + lift * smooth(w, .5, 1.) + drag * smooth(w, .45, 0.)))), fat=np.array([1 + .12 * sin(2 * pi * (t * 2) - i * .9) * (.4 + .6 * q) for i in range(LN)]), roll=np.zeros(1), flat=np.ones(1), jaw=np.array([.62 + .2 * sin(2 * pi * t)])))
        return o
    def idle(p, a):
        p['pts'] = np.array(_pts(lambda w: (.13 * sin(w * 5.2 + .5 * sin(a)) * (1 - .3 * w) + .10 * sin(a) * smooth(w, .5, 1), .46 - .86 * w - .03 * sin(2 * a) * w, LZ + (.20 + .05 * sin(2 * a + 1)) * smooth(w, .55, 1.) ** 1.3 - .05 * smooth(w, .9, 1)))); p['fat'] = np.array(pulse(2 * a)); p['jaw'] = np.array([.66 + .16 * sin(2 * a)])
    B = dict(pts=[0.] * 24, fat=one, roll=[0], flat=[1], jaw=[.6]); I = still(60, B, idle); P.add('le_idle', I, loop=True); b = {k: v.copy() for k, v in I[0].items()}
    P.add('le_walk', crawl(18, 0, .20, .56, .03), loop=True, stride=.56); P.add('le_run', crawl(12, 0, .26, .70, .05), loop=True, stride=.70)
    rear = lambda y, z, bk, sx=0.: _pts(lambda w: (sx * smooth(w, .4, 1), .42 - .40 * smooth(w, 0, .5) + (y + .0) * smooth(w, .42, 1) + bk * sin(pi * smooth(w, .35, 1)), LZ + z * smooth(w, .34, 1) ** .9)); curl = _pts(lambda w: (0, .42 - .36 * smooth(w, 0, .55) + .10 * sin(pi * smooth(w, .45, .95)) - .20 * smooth(w, .8, 1.), LZ + .66 * smooth(w, .36, .93) - .06 * smooth(w, .9, 1)))
    bite = _pts(lambda w: (0, .30 - 1.22 * w, LZ + .30 * sin(pi * w ** .8) * .9 + .05 * w)); suck = _pts(lambda w: (0, .28 - 1.06 * w, LZ + .24 * sin(pi * w ** .8) + .03 * w))
    P.add('le_attack', play([(0, 's', {}), (7, 'o', dict(pts=curl, fat=[1.15, 1.2, 1.15, 1, .95, .95, 1.1], jaw=[1.2])), (9, 'l', dict(pts=curl, fat=[1.2, 1.25, 1.15, 1, .95, .95, 1.1], jaw=[1.5])), (12, 'i', dict(pts=bite, fat=[1, 1, .95, .95, 1, 1, 1.15], jaw=[1.7])), (14, 'o', dict(pts=bite, fat=[1, 1, 1, 1.1, 1.2, 1.1, 1.], jaw=[.7])), (17, 's', dict(pts=suck, fat=[1, 1.1, 1.25, 1.2, 1.05, 1, 1], jaw=[1.0])), (20, 's', dict(pts=suck, fat=[1.2, 1.3, 1.15, 1.05, 1, 1, 1], jaw=[.7])), (27, 's', {})], b, 28), hit=12)
    swing = lambda s: _pts(lambda w: (s * .42 * smooth(w, .3, 1), .42 - .36 * smooth(w, 0, .5) - .26 * smooth(w, .5, 1), LZ + .50 * smooth(w, .34, 1))); low = _pts(lambda w: (-.34 * smooth(w, .45, 1) + .10 * sin(pi * w), .34 - 1.05 * w, LZ + .20 * sin(pi * w ** .8)))
    P.add('le_attack2', play([(0, 's', {}), (8, 'o', dict(pts=swing(1), jaw=[1.5])), (12, 'i', dict(pts=low, jaw=[1.7], fat=[1, 1, .95, .95, 1, 1, 1.15])), (15, 'o', dict(pts=low, jaw=[.7], fat=[1, 1.1, 1.2, 1.1, 1, 1, 1])), (26, 's', {})], b, 27), hit=12)
    up = rear(-.10, .74, .10); ball = _pts(lambda w: (.16 * sin(w * 7), .22 - .44 * w, LZ + .10 + .08 * sin(w * 9))); dead = _pts(lambda w: (.20 * sin(w * 4.6 + .6), .42 - .80 * w, .055))
    P.add('le_death', play([(0, 's', {}), (4, 'o', dict(pts=up, jaw=[1.7], fat=[.9] * LN)), (9, 'i', dict(pts=ball, jaw=[.4], fat=[1.3] * LN, roll=[60])), (13, 'o', dict(pts=[c + (.14 if i % 3 == 2 else 0) for i, c in enumerate(ball)], jaw=[.8], fat=[1.15] * LN, roll=[120])), (18, 'i', dict(pts=dead, roll=[172], flat=[.72], jaw=[1.1])), (30, 's', dict(pts=dead, roll=[176], flat=[.48], fat=[1.08] * LN, jaw=[1.2]))], b, 32)); return P
def leech(S):
    """Fat and glossy, olive with an orange line down each side, pale belly, a round mouth full of teeth, a row of small lit eyes."""
    R = S.R; mid = (LY[:-1] + LY[1:]) / 2
    def reg(P):
        t = np.clip((mid[0] - P[:, 1]) / (mid[0] - mid[1]), 0, LN - 1.0001); i = t.astype(int); return np.stack([i, i + 1, smooth(t - i, 0, 1)], 1)
    m = Form('body', reg, 70); nr = 29; n = 12; u = np.linspace(0, 1, nr); w = np.interp(u, [0, .05, .16, .35, .58, .78, .90, 1.], [.060, .088, .122, .142, .130, .098, .074, .078]); w = w * (1 + np.where(np.arange(nr) % 2, .055, -.055)); a = 2 * pi * np.arange(n) / n; y = .50 - u * .985
    G = np.array([[(w[i] * 1.10 * sin(-q), y[i], LZ + w[i] * .92 * cos(q)) for q in a] for i in range(nr)]); dk, sd, be = ink('leechskin', '#3a4026'), ink('leechskin', '#5c4a33'), ink('leechskin', '#726b55'); C = np.zeros((nr, n, 3))
    for j, q in enumerate(a): k = cos(q); C[:, j] = dk * (1.35 if k > .9 else 1.) if k > .35 else (sd if k > -.35 else be)
    C *= np.where(np.arange(nr) % 2, 1.16, .74)[:, None, None]; m.grid(G, 'leechskin', np.linspace(0, 1, n + 1), u * 1.4, close=True, col=C); m.fan(G[0][::-1], 'leechskin', col=dk * .7); m.meta['cull'] = False; o = [(m, 760)]
    d = Form('sucker', R.rigid('tail1'))
    with d.at((0, .495, LZ - .035), rx(-90) @ rx(28)): d.lathe([(-.03, .055), (.0, .085), (.022, .100), (.030, .085), (.016, .040), (.012, 0)], 'leechskin', 12, (1, .4), col=sd * .9)
    o.append((d, 130)); q0 = [(a_ - pi / 2) for a_ in a]; lip = Form('lip', R.rigid('head')); ring = lambda rr, y_, k_=1.: np.array([(rr * 1.06 * cos(x), y_, LZ + rr * k_ * sin(x)) for x in q0])
    lip.grid(np.array([ring(.076, -.480), ring(.088, -.492), ring(.084, -.510), ring(.060, -.512), ring(.040, -.490), ring(.018, -.44)])[:, ::1], 'skin', np.linspace(0, 3, n + 1), np.linspace(0, 1, 6), close=True, col=np.array([dk, dk * 1.3, ink('skin', '#c8705c'), ink('skin', '#e09080'), ink('skin', '#a84a44'), ink('skin', '#4a1418')])[:, None]); lip.meta['cull'] = False; o.append((lip, 130)); j = Form('mouth', R.rigid('jaw')); n = 12
    with j.at((0, -.478, LZ), rx(90)): j.lathe([(-.02, .066), (.016, .082), (.040, .078), (.048, .062), (.036, .050), (-.01, .036), (-.05, .020), (-.07, 0)], 'skin', n, (2, 1), col=np.array([dk * 1.2, ink('skin', '#d98a78'), ink('skin', '#f0a894'), ink('skin', '#e08074'), ink('skin', '#a83a38'), ink('skin', '#6a1c20'), ink('skin', '#2c0a0e'), ink('skin', '#180608')])[:, None])
    for k, (r0, z, L, c) in enumerate(((.054, .040, .034, 10), (.036, .008, .028, 8))):
        for i in range(c):
            q = 2 * pi * (i + .5 * k) / c; p = V(r0 * cos(q), -.478 - z, LZ + r0 * sin(q)); e = V(-cos(q), 0, -sin(q)); t = V(-sin(q), 0, cos(q)) * .0095; tip = p + e * L * .8 + V(0, -.012, 0); f = V(0, -.012, 0); I = ink('bone', '#f6ecd0'); j.grid(np.array([[p - t, p + f, p + t], [tip, tip, tip]]), 'bone', [0, .3, .7, 1], [0, 1], close=True, col=I)
    j.meta.update(cull=False, dark=.6); o.append((j, 420)); e = Form('eyes', R.rigid('head'))
    for q, yy, r in ((-52, -.440, .0135), (-26, -.452, .016), (0, -.456, .0135), (26, -.452, .016), (52, -.440, .0135)): x = math.radians(q); e.ball((.074 * sin(x), yy, LZ + .074 * cos(x)), (r * .8, r * .8, r * .8), 'glow', 5, 3, col=lin('#ff9a2a') * .8)
    e.meta['cull'] = False; o.append((e, 200)); return o
# ================================================================ the mire toad
TJ = dict(hips=(0, .38, .52), spine=(0, .14, .58), chest=(0, -.12, .60), neck=(0, -.34, .66), head=(0, -.42, .70), jaw=(0, -.34, .62), sh=(.36, -.20, .50), el=(.60, -.04, .36), wr=(.48, -.34, .11), ft=(.50, -.44, .03), hip=(.28, .46, .44), kn=(.66, .10, .48), hk=(.50, .64, .14), bt=(.66, .16, .03), tail=[])
TONGUE = 1.55; TP = V(0, -.66, .635)
def toad_shop():
    if 'toad' not in _s: B = Beast(TJ, [('hips', 0, 0), ('spine', -.24, .16), ('chest', .02, .16), ('neck', .30, .08), ('head', .42, .06)]); B.poles = dict(F=V(.9, 1., .1), B=V(.9, -1., .5)); _s['toad'] = _shop(B, 'toad')
    return _s['toad']
def toad_pool():
    from foes_rigs import Pool
    S = toad_shop(); J = S.J; ex = dict(tongue=lambda W, p, f: W['head'] @ M4(np.diag([1., max(.02, p['tg'][0]), 1.]), TP * V(0, 1 - max(.02, p['tg'][0]), 0)) , tongtip=lambda W, p, f: W['head'] @ M4(np.eye(3), V(0, TONGUE * (1 - p['tg'][0]), 0)), pouch=lambda W, p, f: W['jaw'] @ M4(np.diag([1 + .5 * (p['po'][0] - 1), p['po'][0], p['po'][0]]), V(0, -.52, .52) * (1 - V(1 + .5 * (p['po'][0] - 1), p['po'][0], p['po'][0]))))
    P = Pool('toad', S, ex); F0 = feet(J); b = dict(root=[0, 0, -.02, -6, 0, 0], sp=[0, 0, 0], ch=[2, 0, 0], nk=[0, 0, 0], hd=[2, 0, 0], jaw=[0], tl=[0] * 5, tg=[0], po=[1], **{k: v for k, v in F0.items()}); ft = lambda k, dy=0, dz=0, pit=0, yaw=0, dx=0: [F0[k][0] + dx * (1 if k[2] == 'L' else -1), F0[k][1] + dy, F0[k][2] + dz, pit, yaw * (1 if k[2] == 'L' else -1)]; four = lambda f, b_: dict(fFR=ft('fFR', *f), fFL=ft('fFL', *f), fBR=ft('fBR', *b_), fBL=ft('fBL', *b_))
    def sit(p, a): k = max(0, sin(2 * a)); add(p, root=[.012 * sin(a), 0, .012 * sin(2 * a), 1.2 * sin(2 * a), 0, 3 * sin(a)], hd=[1.5 * sin(2 * a), 0, 5 * sin(a + .5)]); p['po'][0] = 1 + .75 * k ** 1.5; p['jaw'][0] = 1.5 * k
    P.add('td_idle', still(72, b, sit), loop=True)
    def hops(n, S_, H, g=.46):
        o = []; A = S_ * g / 2
        for f in range(n):
            t = f / n; p = arr(b)
            if t < g:
                u = t / g; y = -A + 2 * A * u; sq = (1 - smooth(u, 0, .45)) * .15 + smooth(u, .45, .80) * (1 - smooth(u, .86, 1)) * .16; go_ = float(smooth(u, .80, 1)); add(p, root=[0, y, -sq + .10 * go_, 9 * (1 - float(smooth(u, 0, .4))) - 13 * go_, 0, 0], hd=[-6 * (1 - u), 0, 0], jaw=[6 * (1 - float(smooth(u, 0, .4)))])
                for k in ('fFR', 'fFL'): p[k][1] += y; p[k][2] += .10 * go_; p[k][3] = 20 * go_
                for k in ('fBR', 'fBL'): p[k][1] += y; p[k][3] = 34 * go_
            else:
                u = (t - g) / (1 - g); y = A - 2 * A * u; z = H * 4 * u * (1 - u); up = .10 * (1 - float(smooth(u, 0, .3))); add(p, root=[0, y, z + up, -13 + 24 * float(smooth(u, .15, 1)), 0, 0], hd=[4 * sin(pi * u), 0, 0]); ext = sin(pi * min(1, u * 1.35)) ** 1. if u < .74 else 0; r = float(smooth(u, .25, .8))
                for k in ('fFR', 'fFL'): p[k][1] += y + .22 * sin(pi * min(1, u * 1.5)) * (u < .67) - .16 * sin(pi * u) * r; p[k][2] += z + .10 * (1 - r) + .14 * sin(pi * u); p[k][3] = 20 + 30 * sin(pi * u) - 20 * r
                for k in ('fBR', 'fBL'): p[k][1] += y + .48 * ext; p[k][2] += z * .8 + .10 * sin(pi * u); p[k][3] = 34 + 50 * ext - 34 * r
                p['po'][0] = 1.0
            o.append(p)
        return o
    P.add('td_walk', hops(24, 1.15, .26), loop=True, stride=1.15); P.add('td_run', hops(19, 1.75, .42, .40), loop=True, stride=1.75)
    # the tongue: leans back, flicks it out, hauls it in
    P.add('td_attack', play([(0, 's', {}), (7, 'o', dict(root=[0, .12, -.08, -12, 0, 0], hd=[-4, 0, 0], jaw=[10], po=[1.6])), (9, 'i', dict(root=[0, -.06, .02, 2, 0, 0], hd=[-4, 0, 0], jaw=[44], tg=[.55], po=[1])), (11, 'l', dict(root=[0, -.14, .03, 5, 0, 0], hd=[-5, 0, 0], jaw=[46], tg=[1.], po=[.9])), (13, 'l', dict(root=[0, -.12, .03, 4, 0, 0], hd=[-5, 0, 0], jaw=[44], tg=[.96], po=[.9])), (18, 'i', dict(root=[0, .06, -.05, -6, 0, 0], jaw=[24], tg=[.0])), (21, 'o', dict(root=[0, .04, -.07, -4, 0, 0], jaw=[0], po=[1.5])), (30, 's', {})], b, 31), hit=11)
    # a short hop forward that ends with the jaws shut
    c = dict(root=[0, .16, -.17, -9, 0, 0], ch=[3, 0, 0], jaw=[6], po=[1.5]); fl = dict(four((-.22, .30, 30), (.12, .02, 42)), root=[0, -.20, .22, -16, 0, 0], jaw=[40], hd=[-8, 0, 0])
    P.add('td_attack2', play([(0, 's', {}), (8, 's', c), (11, 'o', fl), (14, 'i', dict(four((-.30, 0, 0), (.0, 0, 16)), root=[0, -.28, -.13, 12, 0, 0], jaw=[2], hd=[-8, 0, 0])), (17, 'o', dict(four((-.30, 0, 0), (.0, 0, 10)), root=[0, -.27, -.17, 13, 0, 0], jaw=[0], hd=[-8, 0, 0], po=[1.4])), (23, 'o', dict(four((-.15, .08, 20), (0, 0, 6)), root=[0, -.12, .02, 0, 0, 0])), (30, 's', {})], b, 31), hit=14)
    # the great leap: takes off at 14, lands at 28
    deep = dict(root=[0, .20, -.24, -14, 0, 0], ch=[4, 0, 0], nk=[-4, 0, 0], hd=[-6, 0, 0], po=[2.0]); off = dict(four((.0, .62, 40), (.0, .0, 46)), root=[0, -.12, .36, -36, 0, 0], jaw=[8], hd=[14, 0, 0]); top = dict(four((.06, 1.34, 50), (.66, .94, 96)), root=[0, -.10, 1.34, -12, 0, 0], jaw=[22], hd=[6, 0, 0]); dwn = dict(four((-.22, .54, 20), (.20, .62, 50)), root=[0, -.06, .66, 14, 0, 0], jaw=[40], hd=[-10, 0, 0]); hit = dict(four((-.16, 0, 0, 14, .12), (-.06, 0, 0, 10, .10)), root=[0, 0, -.18, 7, 0, 0], jaw=[18], hd=[-6, 0, 0], po=[1.7]); sq = dict(hit, root=[0, 0, -.27, 4, 0, 0], jaw=[4], po=[2.1])
    P.add('td_leap', play([(0, 's', {}), (9, 's', deep), (12, 'l', dict(deep, root=[0, .21, -.26, -15, 0, 0])), (14, 'i', off), (21, 'o', top), (25, 'i', dwn), (28, 'l', hit), (30, 'o', sq), (34, 's', dict(sq, root=[0, 0, -.24, 3, 0, 0], po=[1.4])), (44, 's', {})], b, 45), hit=28)
    bk = dict(root=[0, 0, -.12, 0, 176, 20], sp=[0, 0, 0], ch=[0, 0, 0], jaw=[16], hd=[10, 0, 0], po=[1.5], fFR=[.34, -.40, .92, 150, 0], fFL=[-.40, -.36, .84, 150, 0], fBR=[.52, .46, .98, 130, 0], fBL=[-.56, .58, .88, 130, 0]); air = dict(root=[0, .06, .52, -20, 84, 10], jaw=[44], po=[1], fFR=[-.10, -.52, 1.3, 60, 0], fFL=[.36, -.5, .62, 60, 0], fBR=[-.20, .74, 1.3, 80, 0], fBL=[.40, .86, .56, 80, 0])
    ps = play([(0, 's', {}), (4, 'o', dict(root=[0, .06, -.14, -4, 0, 0], jaw=[10])), (11, 'o', air), (18, 'i', bk), (21, 'o', dict(bk, root=[0, 0, -.05, 0, 172, 20])), (24, 'i', bk), (29, 's', dict(bk, fBR=[.50, .50, .90, 150, 0], fBL=[-.54, .62, .76, 150, 0])), (32, 's', bk), (42, 's', dict(bk, jaw=[22], po=[.7], fFR=[.50, -.44, .70, 160, 0], fFL=[-.56, -.40, .60, 160, 0], fBR=[.76, .52, .62, 140, 0], fBL=[-.80, .62, .50, 140, 0]))], b, 44); P.add('td_death', ps); return P
def toad(S):
    """Waist high and as wide as a barrow: ochre, warts like peas, gold eyes, a mouth from side to side; a lily pad still on its back."""
    R, J, X = S.R, S.J, S.X; oc = ink('wart', '#4c4b31'); pale = ink('wart', '#a0927a') / oc; dkm = .62; o = []
    rows = [(.84, .42, .03, .03), (.80, .42, .15, .12), (.70, .44, .29, .23), (.54, .48, .41, .32), (.33, .54, .50, .385), (.07, .585, .53, .405), (-.18, .64, .51, .375), (-.38, .715, .475, .290), (-.54, .745, .43, .215), (-.68, .735, .355, .155), (-.80, .715, .235, .105), (-.88, .70, .09, .05)]; m = Form('body', R.torso, 70); loft(m, rows, 'wart', 18, (4, 3.5), oc, soft=19); P = np.array(m.v); C = np.array(m.c); k = smooth(P[:, 2], .30, .62)[:, None]; st = (.5 + .5 * np.sin(P[:, 1] * 13 + 1.5 * np.sin(P[:, 0] * 5))) ** 3; top_ = smooth(P[:, 2], .72, .92); C = C * (pale * (1 - k) + k) * (1 - .45 * (st * top_)[:, None]); m.c = list(C); m.meta['cull'] = False; o.append((m, 680))
    j = Form('jaw', R.rigid('jaw'), 70); loft(j, [(-.20, .50, .34, .10), (-.32, .50, .42, .135), (-.48, .515, .435, .125), (-.64, .545, .375, .095), (-.76, .575, .26, .065), (-.845, .60, .10, .035)], 'wart', 16, (3, 1), oc * pale * .95, soft=9, sq=2.4); j.meta['cull'] = False; o.append((j, 260))
    g = Form('mouth', R.rigid('jaw')); A = [(.415, -.34), (.415, -.48), (.36, -.64), (.25, -.755), (.0, -.835)]; L = [V(-x, y, .625) for x, y in A[:-1]][::1] + [V(0, -.835, .625)] + [V(x, y, .625) for x, y in A[:-1][::-1]]; g.tube(L, .026, 'skin', 6, (1, 4), soft=17, col=ink('skin', '#5e3a30'), up=(0, 0, 1)); q = spline(L, 13); g.grid(np.array([q * V(.97, .97, 1) + V(0, -.01, .005), q * V(.5, .6, 1) + V(0, -.1, -.03)]), 'skin', col=ink('skin', '#7c2430'), flip=False); g.fan((q * V(.97, .97, 1) + V(0, -.01, .0))[::1], 'skin', col=ink('skin', '#8f2f38')); g.meta['cull'] = False; o.append((g, 260))
    pal = Form('palate', R.rigid('head')); pal.fan((q * V(.96, .96, 1) + V(0, -.01, .03))[::-1], 'skin', col=ink('skin', '#6a1c26')); pal.meta['cull'] = False; o.append((pal, 20))
    e = Form('eyes', R.rigid('head'))
    def ey(e, s):
        c = V(.235, -.47, .945); d = norm(V(.62, -.72, .30)); e.ball(c - d * .035, (.135, .145, .135), 'wart', 11, 7, (1.5, 1), col=oc * .95); e.ball(c + d * .040, (.100, .100, .100), 'glow', 10, 7, col=lin('#ffbf2e'))
        with e.at(c + d * .040, aim(d)): e.ball((0, 0, .062), (.072, .022, .046), 'void', 9, 5)
        e.tube([c + d * .06 + V(-.10 * d[1] * -1, .10 * d[0] * -1, .060), c + d * .085 + V(0, 0, .090), c + d * .06 + V(.10 * -d[1], .10 * d[0], .060)], [.020, .030, .020], 'wart', 5, (.5, .5), soft=6, col=oc * .8); e.ball((.055, -.845, .775), (.016, .012, .012), 'void', 5, 3)
    both(e, ey); e.meta.update(cull=False, keep=lambda p: 1 + 3 * (p[:, 2] > .85)); o.append((e, 700)); w = Form('warts', R.torso); r = np.random.default_rng(6); n = 0; Ry = np.array([q_[0] for q_ in rows])[::-1]
    def sk(y): return [np.interp(y, Ry, np.array([q_[i] for q_ in rows])[::-1]) for i in (1, 2, 3)]
    for i in range(34):
        y = .68 - 1.0 * (i + .5) / 34; a = math.radians(r.uniform(-78, 78)); z, hw, hh = sk(y); rr = r.uniform(.024, .050) * (1.25 if i % 5 == 0 else 1); w.ball((hw * sin(a), y, z + hh * cos(a) - rr * .25), (rr, rr, rr * .9), 'wart', 6, 4, (.6, .4), col=ink('wart', '#817546' if i % 3 else '#7c5c3a') * 1.05)
    both(w, lambda w, s: w.ball((.36, -.20, .905), (.085, .17, .065), 'wart', 9, 5, (1, 1), col=ink('wart', '#6e683f'), rot=rz(-16) @ ry(28))); o.append((w, 980))
    lg = Form('legs', R.rigid('hips'))
    def leg(l, s):
        K = 'L' if s > 0 else 'R'; c = oc * .92; cb = oc * pale * .9; cc = lambda n: np.array([c * (.82 if i % 2 else 1.08) for i in range(n)])
        with l.on(R.rigid('arm' + K)): l.tube([J['sh'] + V(-.06, 0, .02), J['sh'], (J['sh'] + J['el']) / 2, J['el'], J['el'] + V(.02, .03, -.02)], [.10, .145, .120, .085, .03], 'wart', 9, (1.5, 1), soft=7, col=cc(7))
        with l.on(R.rigid('fore' + K)): l.tube([J['el'] + V(.02, .03, .02), J['el'], (J['el'] + J['wr']) / 2, J['wr'], J['wr'] + V(0, -.02, -.03)], [.04, .088, .092, .066, .03], 'wart', 9, (1.5, 1), soft=7, col=cc(7))
        with l.on(R.rigid('thigh' + K)): l.tube([J['hip'] + V(-.05, .05, 0), J['hip'], (J['hip'] + J['kn']) / 2 + V(.02, 0, .02), J['kn'], J['kn'] + V(.03, -.05, 0)], [.12, .205, .190, .115, .03], 'wart', 10, (2, 1.5), soft=8, col=cc(8))
        with l.on(R.rigid('shin' + K)): l.tube([J['kn'] + V(.02, -.05, 0), J['kn'], (J['kn'] + J['hk']) / 2 + V(.02, 0, .02), J['hk'], J['hk'] + V(0, .04, -.02)], [.04, .105, .110, .066, .03], 'wart', 9, (1.5, 1.5), soft=8, col=cc(8))
        for bn, a, t, sp, Lt in (('hand' + K, J['wr'], J['ft'], (-34, -6, 22, 52), .19), ('foot' + K, J['hk'], J['bt'], (-30, -8, 14, 38), .25)):
            with l.on(R.rigid(bn)):
                l.tube([a, (a + t) / 2 + V(0, 0, .010), t + V(0, .02, .015)], [(.055, .05), (.062, .040), (.075, .030)], 'wart', 8, (1, 1), soft=4, col=c); tips = []
                for q_ in sp: d = rz(q_) @ V(0, -1, 0); d[0] *= 1; tp = t + d * Lt + V(0, 0, -.008); tips.append(tp); l.tube([t + d * .01 + V(0, .01, .012), t + d * Lt * .6 + V(0, 0, .016), tp], [.030, .020, .026], 'wart', 5, (.4, .6), col=cb); l.ball(tp, (.030, .030, .020), 'wart', 6, 3, (.3, .3), col=ink('wart', '#4d4229'))
                if 'foot' in bn: web = np.array([[t + V(0, .02, .010)] * 4, tips]); M_ = (web[1][:-1] + web[1][1:]) / 2; ed = np.array([v for i in range(4) for v in ([web[1][i]] + ([M_[i] + (t - M_[i]) * .30] if i < 3 else []))]); G = np.array([[t + V(0, .02, .012)] * 7, ed + V(0, 0, .004)]); l.grid(G, 'wart', np.linspace(0, .5, 7), [0, .5], col=ink('wart', '#675f38')); l.grid(G, 'wart', np.linspace(0, .5, 7), [0, .5], col=ink('wart', '#675f38'), flip=True)
    both(lg, leg); lg.meta['cull'] = False; o.append((lg, 1500))
    t = Form('tongue', rig_(X['tongue'])); tc = ink('skin', '#8f4a50'); t.tube([TP, TP + V(0, -TONGUE * .5, -.01), TP + V(0, -TONGUE, 0)], [(.070, .030), (.050, .024), (.045, .024)], 'skin', 7, (1, 3), col=tc); t.meta['cull'] = False; o.append((t, 60)); tt = Form('tonguetip', rig_(X['tongtip'])); tt.ball(TP + V(0, -TONGUE - .01, .0), (.085, .085, .050), 'skin', 9, 5, col=tc * 1.15); tt.meta['cull'] = False; o.append((tt, 80))
    u = Form('pouch', rig_(X['pouch'])); u.ball((0, -.50, .475), (.30, .24, .125), 'wart', 12, 6, (2, 1), col=ink('wart', '#9a8c70') * 1.1); u.meta['cull'] = False; o.append((u, 130))
    l = Form('lily', R.torso); z, hw, hh = sk(.24); a0 = .42; c = V(hw * sin(a0), .24, z + hh * cos(a0) + .022); nrm = norm(V(sin(a0), .12, cos(a0)))
    with l.at(c, aim(nrm) @ rz(40)):
        q_ = np.linspace(.18, 2 * pi - .18, 13); rim = np.array([(cos(x) * .25, sin(x) * .25, .012 + .016 * (i % 2)) for i, x in enumerate(q_)]); gr = ink('leafwork', '#4f7438'); l.grid(np.array([rim, rim * .55 + V(0, 0, -.004), np.zeros((13, 3))]), 'leafwork', np.linspace(0, 2, 13), [0, .5, 1], col=np.array([[gr * 1.2] * 13, [gr * .9] * 13, [gr * 1.3] * 13])); l.grid(np.array([rim - V(0, 0, .012), np.zeros((13, 3)) - V(0, 0, .02)]), 'leafwork', np.linspace(0, 2, 13), [0, 1], col=gr * .4, flip=True)
        for ring, (nn, L_, tip, cc_) in enumerate(((7, .115, .050, '#f6c9d8'), (5, .085, .090, '#fff0f4'))):
            for i in range(nn): x = 2 * pi * (i + .5 * ring) / nn; e_ = V(cos(x), sin(x), 0); s_ = V(-sin(x), cos(x), 0) * .030; p0 = V(.02, -.03, .02) + e_ * .01; l.tube([p0, p0 + e_ * L_ * .6 + V(0, 0, tip * .5), p0 + e_ * L_ + V(0, 0, tip)], [(.010, .006), (.032, .008), (.003, .003)], 'silk', 4, (.5, .5), (False, False), up=(0, 0, 1), col=ink('silk', cc_))
        l.ball(V(.02, -.03, .045), .024, 'glow', 6, 4, col=lin('#ffcf4a') * .9)
    l.meta['cull'] = False; o.append((l, 300)); return o
# ================================================================ the marsh light
def wisp_pose(R, p):
    W = {}; r = p['root']; W['hips'] = about(V(0, 0, 1.), rz(r[5]) @ rx(r[3]) @ ry(r[4]), r[:3]); c = p['core']; W['head'] = W['hips'] @ about(V(0, 0, .95), np.diag([c[0], c[0], c[1]])); T = W['head']
    for i, z in enumerate((1.12, 1.30, 1.46)): a = p['sw'][1] - i * .95; T = T @ about(V(0, 0, z), rx(p['sw'][2] * .6 + p['sw'][0] * .8 * cos(a * .9 + .5)) @ ry(p['sw'][0] * sin(a))); W[f'flame{i}'] = T
    k = p['cage']; W['cage'] = about(V(0, 0, 1.) , rz(k[0]) @ rx(k[1]) @ ry(k[2]), V(*k[3:6]) + r[:3] * k[6]); q = p['skull']; W['skull'] = W['cage'] @ about(V(0, 0, 1.56), rz(q[0]) @ rx(q[1]) @ ry(q[2]), q[3:6]); s = p['spark']
    for i in range(3): a = math.radians(s[0]) + 2 * pi * i / 3; W[f'spark{i}'] = W['hips'] @ M4(np.eye(3) * s[2], V(s[1] * cos(a), s[1] * sin(a), 1. + .22 * sin(a * 2 + i)))
    return W
def wisp_shop(): return own('wisp', ['hips', 'head', 'flame0', 'flame1', 'flame2', 'cage', 'skull', 'spark0', 'spark1', 'spark2'], {}, wisp_pose)
def wisp_pool():
    from foes_rigs import Pool
    S = wisp_shop(); P = Pool('wisp', S); b = dict(root=[0] * 6, core=[1, 1], sw=[12, 0, 0], cage=[0, 0, 0, 0, 0, 0, 1], skull=[0] * 6, spark=[0, .52, 1]); base = lambda p, a: p
    def hov(p, a, k=1): add(p, root=[.05 * sin(a) * k, 0, .07 * sin(2 * a) * k, 0, 4 * sin(a), 0], cage=[8 * sin(a - .5), 3 * sin(2 * a), 4 * sin(a), 0, 0, 0, 0], skull=[10 * sin(a + 1), 3 * sin(2 * a), 0, 0, 0, 0]); q = .05 * sin(3 * a); p['core'] = np.array([1 - q * .7, 1 + q]); p['sw'][1] = 3 * a; p['spark'][0] = 360 * a / (2 * pi)
    P.add('ws2_idle', still(72, b, hov), loop=True); fl = lambda L, n, bob: still(n, dict(b, sw=[10, 0, -L]), lambda p, a: (hov(p, a, .7), add(p, root=[0, 0, bob * sin(a), L * .9, 0, 0], cage=[0, L * .5, 0, 0, 0, 0, 0]))); P.add('ws2_walk', fl(14, 30, .03), loop=True, stride=1.2); P.add('ws2_run', fl(30, 22, .04), loop=True, stride=2.0)
    def go(keys, n, **k):
        ps = play(keys, b, n)
        for f, p in enumerate(ps): a = 2 * pi * f / 24; p['sw'][1] = 3 * a; p['root'][2] += .07 * sin(2 * pi * f / 36); p['spark'][0] += 15 * f
        return ps
    P.add('ws2_cast', go([(0, 's', {}), (10, 's', dict(core=[.62, .70], cage=[120, 0, 0, 0, .04, -.05, 1], sw=[4, 0, 0], spark=[120, .30, 1.3], skull=[0, 14, 0, 0, 0, 0], root=[0, .10, -.06, -6, 0, 0])), (13, 'l', dict(core=[.56, .64], cage=[150, 0, 0, 0, .05, -.06, 1], sw=[3, 0, 0], spark=[180, .26, 1.5], skull=[0, 16, 0, 0, 0, 0], root=[0, .12, -.07, -7, 0, 0])), (16, 'i', dict(core=[1.34, 1.42], cage=[240, 8, 0, 0, -.06, .05, 1], sw=[22, 0, 0], spark=[300, .95, 1.6], skull=[0, -22, 0, 0, 0, .05], root=[0, -.14, .05, 10, 0, 0])), (20, 'o', dict(core=[1.10, 1.15], cage=[300, 4, 0, 0, 0, .02, 1], sw=[18, 0, 0], spark=[330, .80, 1.1], root=[0, -.08, .02, 5, 0, 0])), (32, 's', dict(cage=[360, 0, 0, 0, 0, 0, 1], spark=[360, .52, 1]))], 33), hit=16)
    P.add('ws2_blink', go([(0, 's', {}), (4, 'o', dict(core=[.8, 1.6], sw=[30, 0, 0])), (8, 'i', dict(core=[.03, 2.2], cage=[200, 0, 0, 0, 0, 0, 1], spark=[200, .05, .1])), (10, 'l', dict(core=[.03, .05], cage=[260, 0, 0, 0, 0, 0, 1], spark=[240, .05, .1])), (14, 'o', dict(core=[1.3, 1.25], cage=[340, 0, 0, 0, 0, 0, 1], spark=[330, .90, 1.3], sw=[24, 0, 0])), (21, 's', dict(cage=[360, 0, 0, 0, 0, 0, 1], spark=[360, .52, 1]))], 22), hit=9)
    gone = dict(core=[.02, .02], spark=[500, .02, .02], sw=[0, 0, 0]); P.add('ws2_death', go([(0, 's', {}), (5, 'o', dict(core=[1.35, 1.45], spark=[90, .85, 1.5], cage=[30, 10, 6, 0, 0, .10, 1], skull=[0, -20, 10, 0, 0, .10])), (11, 'i', dict(gone, core=[.20, .35], cage=[60, 18, 14, 0, 0, -.05, 1], skull=[20, 0, 20, .05, -.05, .05])), (18, 'i', dict(gone, cage=[90, 64, 30, .0, .04, -.66, 0], skull=[60, 40, 40, .10, -.20, -.30])), (21, 'o', dict(gone, cage=[96, 74, 34, 0, .05, -.58, 0], skull=[80, 50, 60, .12, -.26, -.24])), (25, 'i', dict(gone, cage=[100, 84, 36, 0, .06, -.70, 0], skull=[100, 60, 80, .14, -.30, -.32]))], 32)); return P
def wisp(S):
    """A cold flame, blue below and nearly white above, in a little cage of ribs with a bird's skull on top."""
    R = S.R; o = []; zs = [(.60, 0), (.64, .075), (.74, .165), (.88, .215), (1.02, .205), (1.16, .160), (1.30, .105), (1.44, .060), (1.56, .024), (1.66, 0)]
    def reg(P):
        q = np.tile([R.B['head']] * 2 + [0.], (len(P), 1))
        for a, b, z in (('head', 'flame0', 1.14), ('flame0', 'flame1', 1.32), ('flame1', 'flame2', 1.48)): k = smooth(P[:, 2], z - .09, z + .09); h = k > 0; q[h] = np.stack([np.full(h.sum(), R.B[a]), np.full(h.sum(), R.B[b]), k[h]], 1)
        return q
    lo, mi, hi = lin('#2f8fe0'), lin('#4fe3bf'), lin('#d8fff0'); col = lambda z, k=1.: (lo + (mi - lo) * float(smooth(z, .66, .92)) if z < .95 else mi + (hi - mi) * float(smooth(z, 1.0, 1.5))) * k; f = Form('flame', reg); n = 14
    G = np.array([[(r * (1 + .16 * (1 if j % 2 else -1) * float(smooth(z, .66, .9))) * cos(2 * pi * j / n + z * 1.4), r * (1 + .16 * (1 if j % 2 else -1) * float(smooth(z, .66, .9))) * sin(2 * pi * j / n + z * 1.4), z) for j in range(n)] for z, r in zs]); f.grid(G, 'glow', np.linspace(0, 1, n + 1), np.linspace(0, 1, 10), close=True, col=np.array([[col(z, 1.15 if j % 2 else .62) for j in range(n)] for z, _ in zs]))
    for i in range(6): a = 2 * pi * i / 6 + .3; e = V(cos(a), sin(a), 0); h = (.28, .42, .34)[i % 3]; z0 = .84 + .05 * (i % 2); Q = [V(0, 0, z0) + e * .15, V(0, 0, z0 + h * .4) + e * .255, V(0, 0, z0 + h * .8) + e * .215, V(0, 0, z0 + h * 1.15) + e * .27]; f.tube(Q, [(.050, .035), (.060, .036), (.036, .022), (.002, .002)], 'glow', 5, (1, 1), soft=6, col=np.array([col(q_[2], .85) for q_ in spline(Q, 6)]))
    f.meta.update(cull=False, dark=1.); o.append((f, 760)); ey = Form('face', R.rigid('head')); [ey.ball((s * .078, -.205, 1.00), (.034, .022, .048), 'void', 7, 5) for s in (-1, 1)]; ey.ball((0, -.205, .89), (.030, .020, .040), 'void', 7, 5); ey.meta['cull'] = False; o.append((ey, 200))
    c = Form('cage', R.rigid('cage')); bc = ink('oldbone', '#eadcb4')
    for i in range(6):
        a = 2 * pi * i / 6 + pi / 6; e = V(cos(a), sin(a), 0); Q = [e * .05 + V(0, 0, .50), e * .20 + V(0, 0, .55), e * .325 + V(0, 0, .76), e * .345 + V(0, 0, 1.00), e * .27 + V(0, 0, 1.28), e * .10 + V(0, 0, 1.47)]; c.tube(Q, [.022, .019, .017, .017, .018, .024], 'oldbone', 6, (.4, 2), soft=10, col=bc * (1.05 if i % 2 else .9)); c.ball(e * .345 + V(0, 0, 1.0), (.026, .026, .022), 'oldbone', 6, 4, col=bc)
    c.ring((0, 0, .78), .330, .013, 'oldbone', 18, 5, rep=(3, .3)); c.ring((0, 0, 1.22), .300, .012, 'oldbone', 18, 5, rep=(3, .3)); [c.ball((0, 0, z), (k, k, .026), 'oldbone', 7, 4, col=bc * .9) for z, k in ((.49, .050), (.44, .038), (.395, .030))]; c.tube([(0, 0, .39), (.01, 0, .33), (-.01, .01, .26), (.006, 0, .20)], [.012, .010, .008, .002], 'oldbone', 5, (.3, 1), col=bc * .8); c.ball((0, 0, 1.48), (.10, .10, .035), 'oldbone', 10, 4, col=bc * .85)
    for a, L in ((.9, .26), (2.7, .34), (4.4, .22)): p = V(.33 * cos(a), .33 * sin(a), .78); c.tube([p, p + V(.02 * cos(a), .02 * sin(a), -L * .5), p + V(.0, 0, -L)], [(.020, .004), (.026, .004), (.003, .003)], 'weed', 4, (.3, 1), soft=5, col=ink('weed', '#87903f'))
    c.meta['cull'] = False; o.append((c, 1300)); k = Form('skull', R.rigid('skull')); sb = ink('bone', '#f4e8c6')                # a heron's skull: round case, long beak
    k.ball((0, .01, 1.585), (.085, .10, .080), 'bone', 10, 7, col=sb); k.tube([(0, -.06, 1.585), (0, -.17, 1.565), (0, -.30, 1.540), (0, -.42, 1.520)], [(.055, .045), (.034, .026), (.020, .015), (.003, .003)], 'bone', 7, (1, 1), soft=6, col=np.array([sb * (1 - .10 * i) for i in range(6)])); k.tube([(0, -.05, 1.545), (0, -.17, 1.530), (0, -.36, 1.512)], [(.040, .016), (.024, .011), (.003, .003)], 'bone', 6, (1, 1), col=sb * .7)
    for s in (-1, 1): k.ball((s * .066, -.045, 1.600), (.026, .034, .032), 'void', 7, 4); k.ball((s * .078, -.055, 1.602), (.014, .016, .016), 'glow', 6, 4, col=lin('#7dffe0'))
    k.meta['cull'] = False; o.append((k, 420)); s_ = Form('sparks')
    for i in range(3):
        with s_.on(R.rigid(f'spark{i}')): s_.ball((0, 0, 0), (.030, .030, .046), 'glow', 5, 4, col=lin('#9dffe6'))
    s_.meta.update(cull=False, dark=1.); o.append((s_, 130)); return o
# ================================================================ the midge cloud: ten little groups, each on its own round, each with a second bone that beats the wings
MG = 10; _rm = np.random.default_rng(12); ORB = [dict(r=V(*norm(_rm.normal(0, 1, 3) * V(1, 1, 1) + .25 * np.sign(_rm.normal(0, 1, 3)))) * .16 + V(.24, .24, .24) * _rm.uniform(.75, 1.2), tilt=rx(_rm.uniform(-50, 50)) @ ry(_rm.uniform(-50, 50)), k=(1, [1, 2][i % 2], [2, 1, 3][i % 3]), ph=_rm.uniform(0, 2 * pi, 3), s=1 if i % 2 else -1) for i in range(MG)]
def midge_at(i, a): o = ORB[i]; return o['r'] * V(sin(o['s'] * o['k'][0] * a + o['ph'][0]), sin(o['k'][1] * a + o['ph'][1]), sin(o['k'][2] * a + o['ph'][2]))
def midge_pose(R, p):
    r = p['root']; C = V(0, 0, 1.); W = {}; W['hips'] = W['head'] = about(C, rx(r[3]) @ ry(r[4]), r[:3]); a = p['a'][0]; q = p['sq']
    for i in range(MG):
        x = midge_at(i, a) * q[:3] * q[3]; d = (midge_at(i, a + .08) - midge_at(i, a)) * q[:3]; d = norm(V(d[0], d[1] - q[4], d[2] * .4)); yaw = math.degrees(math.atan2(d[0], -d[1])); F = rz(yaw) @ rx(-math.degrees(math.asin(np.clip(d[2], -1, 1))) * .7 + q[5]) @ ORB[i]['tilt']; f = p['fall'][i * 4:i * 4 + 4]; X = C + r[:3] + x; X = X * (1 - f[0]) + V(f[1], f[2], .05) * f[0]; z = X[2]
        if f[0] > 0: X[2] = max(.05, (C + r[:3] + x)[2] * (1 - f[0] ** 2) + .05); F = F @ ry(f[3] * f[0])
        W[f'swarm{i}'] = M4(F, X); W[f'wings{i}'] = W[f'swarm{i}'] @ M4(np.diag([1., 1., p['fl'][0] * (1 if i % 2 else -1) * (1 - .8 * f[0]) + .15 + .2 * f[0]]))
    return W
def midges_shop(): return own('midges', ['hips', 'head'] + [f'{b}{i}' for i in range(MG) for b in ('swarm', 'wings')], {}, midge_pose)
def midges_pool():
    from foes_rigs import Pool
    S = midges_shop(); P = Pool('midges', S); b = dict(root=[0] * 6, a=[0], sq=[1, 1, 1, 1, 0, 0], fl=[1], fall=[0.] * (4 * MG)); flap = lambda p, f: p.__setitem__('fl', np.array([[1., .1, -.75, .1][f % 4]])) or p
    def loop(n, turns, **k):
        o = []
        for f in range(n): a = 2 * pi * f / n; p = arr(dict(b, **k)); p['a'][0] = a * turns; add(p, root=[.04 * sin(a), 0, .06 * sin(2 * a), 0, 0, 0]); m = .06 * sin(2 * a); p['sq'][:3] *= V(1 + m, 1 - m, 1 + m); o.append(flap(p, f))
        return o
    P.add('mi_idle', loop(64, 1), loop=True); P.add('mi_walk', loop(48, 1, sq=[.92, 1.15, .85, 1, .05, 8]), loop=True, stride=2.2); P.add('mi_run', loop(40, 1, sq=[.72, 1.45, .70, 1, .12, 14]), loop=True, stride=3.)
    def act(keys, n, w=.10): ps = play(keys, b, n); [(p['a'].__setitem__(0, w * f), flap(p, f)) for f, p in enumerate(ps)]; return ps
    P.add('mi_attack', act([(0, 's', {}), (6, 'o', dict(root=[0, .24, .12, 0, 0, 0], sq=[1.25, .9, 1.25, 1, 0, -10])), (10, 'i', dict(root=[0, -.52, -.08, 0, 0, 0], sq=[.42, 1.2, .42, .9, .3, 16])), (13, 'o', dict(root=[0, -.60, -.10, 0, 0, 0], sq=[.60, .55, .60, .9, .1, 10])), (22, 's', {})], 23), hit=10)
    P.add('mi_attack2', act([(0, 's', {}), (5, 'o', dict(root=[.30, .10, .10, 0, 0, 0], sq=[.8, 1, 1.2, 1, 0, 0])), (10, 'i', dict(root=[-.10, -.58, -.05, 0, 0, 0], sq=[.9, .55, .5, .8, .3, 12])), (13, 'o', dict(root=[-.36, -.44, 0, 0, 0, 0], sq=[.8, .6, .7, .9, .1, 0])), (22, 's', {})], 23), hit=10)
    r = np.random.default_rng(4); pl = [c for i in range(MG) for c in (1., r.uniform(-.62, .62), r.uniform(-.62, .62), r.uniform(120, 200))]; hf = [c for i in range(MG) for c in (.10 + .05 * (i % 4), pl[i * 4 + 1], pl[i * 4 + 2], pl[i * 4 + 3])]; P.add('mi_death', act([(0, 's', {}), (4, 'o', dict(sq=[1.5, 1.5, 1.4, 1, 0, 0])), (9, 'l', dict(sq=[1.4, 1.4, 1.2, 1, 0, 0], fall=hf)), (18, 'i', dict(sq=[1.4, 1.4, 1., 1, 0, 0], fall=pl))], 26, .06)); return P
def midges(S):
    """Thirty midges as long as a finger: rust-brown with a lit amber belly, wide pale wings."""
    R = S.R; m = Form('bodies'); w = Form('wings'); r = np.random.default_rng(9); rust, pal, am = ink('leather', '#8a4a2a'), ink('wing', '#f2fbf4'), lin('#ffab30')
    for i in range(MG):
        for j in range(3):
            a = 2 * pi * j / 3 + r.uniform(-.4, .4); q = .115 + .07 * r.uniform(); c = V(q * cos(a), q * sin(a), 0); k = r.uniform(1.05, 1.5); T = rz(r.uniform(-30, 30))
            with m.on(R.rigid(f'swarm{i}')), m.at(c, T, k):
                m.tube([(0, -.050, .004), (0, -.026, .012), (0, .008, .008)], [.008, .021, .013], 'leather', 4, (.3, .3), (True, False), col=rust, phase=pi / 4); m.tube([(0, .006, .006), (0, .036, -.006), (0, .084, -.030)], [.013, .018, .003], 'glow', 4, (1, 1), (False, False), col=np.array([rust * .8, am * .9, am * .5]), phase=pi / 4); m.grid(np.array([[(-.008, -.05, 0), (.008, -.05, 0)], [(0, -.088, -.024), (0, -.088, -.024)]]), 'leather', col=rust * .5); m.grid(np.array([[(-.008, -.05, 0), (.008, -.05, 0)], [(0, -.088, -.024), (0, -.088, -.024)]]), 'leather', col=rust * .5, flip=True)
                for s in (-1, 1): G = np.array([[(s * .010, -.02, 0), (s * .010, .01, 0)], [(s * .050, -.01, -.012), (s * .046, .006, -.012)], [(s * .064, .03, -.066), (s * .064, .03, -.066)]]); m.grid(G, 'leather', col=rust * .55, flip=s > 0); m.grid(G, 'leather', col=rust * .55, flip=s < 0)
            with w.on(R.rigid(f'wings{i}')), w.at(c, T, k):
                for s in (-1, 1): z = .012 + 0; G = np.array([[(s * .008, -.020, 0), (s * .008, -.002, 0)], [(s * .085, -.030, .050), (s * .070, .045, .050)], [(s * .128, .002, .072), (s * .112, .036, .072)]]); G[0, :, 2] = 0; w.grid(G, 'wing', [0, 1], [0, .6, 1], col=pal, flip=s > 0); w.grid(G, 'wing', [0, 1], [0, .6, 1], col=pal * .9, flip=s < 0)
    m.meta.update(cull=False, dark=.9); w.meta.update(cull=False, dark=1.); return [(m, 1300), (w, 480)]
