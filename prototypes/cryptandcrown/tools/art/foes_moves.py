"""Moves of the robed ones (Candle Monk, Bone Priest), the Cold Shade and the Bloater. See foes_rigs.py for how a pool works."""
import math
import numpy as np
from hk_math import V, norm, rx, ry, rz
from form import smooth
from foes_shop import shop
from foes_clips import more, add, go, breathe, heap, arr, sin, cos, pi
import foes_rigs as G
I4 = np.eye(4)
def fallapart(P, Ws, size=1., seed=5, frames=46, held='R', hx=(.18, -.46)):
    """After the last pose the bones let go inside the robe; cloth settles round them in a ring, the staff topples."""
    S = P.S; R, J = S.R, S.J; W0 = Ws[-1]; mid = lambda a, b: (J[a] + J[b]) / 2; L = lambda v, s: V(s * v[0], *v[1:])
    q = dict(hips=dict(c=(0, 0, 1.), ax=(0, 0, 1), to=(0, .16, .11), yaw=95, tip=14, t=.05), spine=dict(c=(0, .05, 1.17), ax=(0, 0, 1), to=(.16, .02, .07), yaw=30, t=.04), chest=dict(c=(0, .02, 1.38), ax=(0, 0, 1), to=(-.02, -.10, .17), yaw=-84, tip=20, t=.05, roll=80), head=dict(c=(0, -.01, 1.79), ax=(0, 0, 1), to=(*hx, .13), R=rz(26) @ rx(-10) @ ry(16), t=.16, bounce=.09), jaw=dict(c=(0, -.05, 1.68), ax=(0, -1, 0), to=(hx[0] + .20, hx[1] + .08, .035), yaw=-60, t=.2, roll=200))
    q = {k: v for k, v in q.items() if k in W0}
    for s, K in ((-1, 'R'), (1, 'L')):
        for n, a, b, to, yw in (('arm', 'sh', 'el', (.36, .04, .07), 20), ('fore', 'el', 'wr', (.34, -.22, .05), -60), ('thigh', 'hip', 'kn', (.20, .26, .07), 66), ('shin', 'kn', 'an', (.28, .14, .05), 116)): q[n + K] = dict(c=L(mid(a, b), s), ax=L(J[b] - J[a], s), to=(s * to[0], to[1] + .04 * s, to[2]), yaw=s * yw + (180 if s < 0 else 0), t=.02 + .04 * (s > 0))
        q['hand' + K] = dict(c=L(J['grip'], s), ax=L(R.HDIR, s), to=(s * .48, -.24, .05), yaw=s * 200 if s > 0 else -40, t=.04); q['foot' + K] = dict(c=L(V(.13, -.05, .05), s), ax=(0, -1, 0), to=(s * .28, .42 - .1 * s, .045), yaw=s * 80, t=.03)
    if held: g = L(J['grip'], -1 if held == 'R' else 1); q['weapon' + held] = dict(c=g, ax=(0, -1, 0), to=((-.56 if held == 'R' else .56), .05, .05), yaw=100, t=.06, bounce=.06)
    W0i = {b: np.linalg.inv(W0[b]) for b in q}
    for f, H in enumerate(heap(W0, q, frames, seed)[1:]):
        W = dict(W0); W.update(H); k = float(smooth(f, 4, 18))
        for a, b in [('neck', 'chest'), ('shoulderR', 'chest'), ('shoulderL', 'chest'), ('gripR', 'handR'), ('gripL', 'handL'), ('toeR', 'footR'), ('toeL', 'footL')] + [(w, 'hand' + w[-1]) for w in ('weaponR', 'weaponL') if w not in H]: W[a] = H[b] @ W0i[b] @ W0[a]
        z = (H['hips'] @ np.append((0, 0, 1.), 1))[:3]
        for c in R.SK:
            a = math.radians(R.SKA[c])
            for pre, l0 in (('skirt', R.SKTOP), ('hem', R.SKMID)): M0 = H['hips'] @ W0i['hips'] @ W0[pre + c]; A = R.skp(c, l0); d = V(sin(a), -cos(a), 0); tgt = V(z[0], z[1], 0) + d * (.13 if pre == 'skirt' else .33) * size + V(0, 0, .09 if pre == 'skirt' else .035); rot = np.stack([V(cos(a), sin(a), 0), d * .6, V(0, 0, 1) * .14], 1) @ np.stack([V(cos(a), sin(a), 0), V(0, 0, -1), d], 1).T; W[pre + c] = M0 * (1 - k) + R.M4(rot, tgt - rot @ A) * k
        z = (H['chest'] @ np.append((0, 0, 1.38), 1))[:3]
        for i, nm in enumerate(('cape1', 'cape2', 'cape3')): M0 = H['chest'] @ W0i['chest'] @ W0[nm]; A = R.CAPE[i]; rot = np.stack([V(1, 0, 0), V(0, 0, .12), V(0, -.8, .0)], 1); tgt = V(z[0], .0 + .26 * i, .20 - .07 * i); W[nm] = M0 * (1 - k) + R.M4(rot, tgt - rot @ A) * k
        Ws.append(W)
    return Ws
# ================================================================ Candle Monk and Bone Priest
def robes_pool():
    S = shop('bone', builds=G.BONEB); R, J = S.R, S.J; P = G.Pool('robes', S); play = R.play; B = R.READY; UP = (0, -.06, 1, 0)
    hinge = J['head'] + V(0, -.008, .168) + .28 * V(0, .02, -.18); P = G.Pool('robes', S, dict(jaw=lambda W, p, f: W['head'] @ R.about(hinge, rx(float(p.get('jaw', [0])[0])))))
    m = more(B, root=[0, .0, -.05, 4, 0, -6], sp=[5, 0, -2], ch=[7, 0, -3], hd=[6, 0, 10], hR=[-.37, -.30, 1.08, *UP], hL=[.20, -.46, 1.20, -.4, -.8, .5, 0], eR=[-1, .5, -.2], eL=[1, .4, -.3], g=[0, .75], w=[0, -30], fR=[-.14, .04, 0, 0, -22], fL=[.14, -.12, 0, 0, 16], jaw=[0])
    def gut(p, t, c, s): p['hL'][2] += .03 * sin(2 * pi * t + 1); p['hd'][1] += 3 * s
    P.add('mk_idle', breathe(80, m, 1.1, 1.2, 4, gut), loop=True); P.add('mk_walk', go(36, m, .22, .22, .62, .055, .016, 3, .5, -.055, toe=30, wide=.10, roll=2, swing=.25), loop=True, stride=.44 / .62)
    up = dict(root=[0, .05, -.02, -6, 0, 4], sp=[-4, 0, 2], ch=[-9, 0, 6], hd=[-12, 0, -6], hR=[-.44, -.16, 1.44, -.16, -.05, 1, 0], hL=[.34, -.22, 1.94, .2, -.3, 1, 0], eL=[1, -.1, -.2], g=[0, 1], w=[0, -20], up=[4, 14]); th = dict(root=[0, -.12, -.10, 11, 0, -8], sp=[6, 0, -4], ch=[9, 0, -14], hd=[-14, 0, 20], hL=[.10, -.80, 1.34, 0, -1, .1, 0], g=[0, 1], w=[0, -64], hR=[-.46, -.16, 1.16, -.10, .10, 1, 0], fL=[.14, -.30, 0, 0, 10], fR=[-.15, .12, 0, 26, -22])
    P.add('mk_cast', play([(0, 's', {}), (14, 's', up), (19, 'l', dict(up, root=[0, .06, -.015, -7, 0, 5])), (24, 'i', th), (30, 'l', dict(th, root=[0, -.12, -.11, 12, 0, -9])), (42, 's', {})], m, 43), hit=24, src='handL')
    k1 = dict(root=[0, .02, -.45, 8, 0, 4], sp=[10, 0, 0], ch=[14, 0, 0], hd=[24, 4, 4], hR=[-.42, -.34, .92, -.3, -.2, 1, 0], hL=[.24, -.42, .88, -.2, -1, -.2, 0], fR=[-.14, .42, .03, 64, -8], fL=[.14, .38, .03, 64, 8]); flat = dict(root=[.02, -.60, -.820, 87, 0, 8], sp=[-3, 0, 0], ch=[-6, 0, 3], hd=[-10, 0, 40], hR=[-.58, -.20, 1.58, .2, -.05, 1, 0], hL=[.50, -.06, 1.16, -.1, -.1, -1, 0], eR=[-1, .2, 0], eL=[1, .3, 0], fR=[-.17, .34, .07, 84, -8], fL=[.20, .32, .07, 82, 10], g=[.5, .8], w=[0, 0])
    P.add('mk_death', play([(0, 's', {}), (6, 'o', dict(root=[0, .07, -.06, -9, 4, 8], sp=[-5, 0, 0], ch=[-10, 3, 4], hd=[-16, 8, 4], hL=[.44, -.24, 1.50, .3, -.8, .6, 0], g=[0, 1])), (17, 'i', k1), (25, 's', dict(k1, root=[0, -.02, -.47, 15, 2, 5], hd=[34, 6, 5])), (33, 'i', flat), (36, 'o', dict(flat, root=[.02, -.60, -.805, 84, 0, 8])), (40, 's', flat)], m, 46), back=False)
    b = more(B, root=[0, .0, -.02, 0, 0, -8], sp=[0, 0, -2], ch=[2, 0, -4], hd=[6, 0, 14], hR=[-.42, -.28, 1.20, *UP], hL=[.22, -.40, 1.22, -.5, -.7, .6, 0], eR=[-1, .5, -.2], eL=[1, .5, -.3], g=[0, .8], w=[0, -40], fR=[-.14, .03, 0, 0, -24], fL=[.14, -.11, 0, 0, 16], jaw=[2])
    def mutter(p, t, c, s): p['jaw'][0] = 4 + 5 * sin(2 * pi * t * 5) * (.5 + .5 * s); p['hL'][0] += .03 * s; p['hL'][2] += .03 * c
    P.add('pr_idle', breathe(84, b, 1., 1., 5, mutter), loop=True); P.add('pr_walk', go(36, b, .25, .24, .62, .06, .014, 1, .6, -.035, toe=34, wide=.09, roll=1.5, swing=.2), loop=True, stride=.49 / .62)
    up = dict(root=[0, .06, .01, -7, 0, 0], sp=[-6, 0, 0], ch=[-12, 0, -2], hd=[-10, 0, 4], hR=[-.40, -.20, 1.84, .10, -.08, 1, 0], hL=[.58, -.16, 1.78, .5, -.3, .9, 0], eL=[1, .0, -.2], eR=[-1, .1, -.2], g=[0, 1], w=[0, -10], up=[14, 12], jaw=[34]); dn = dict(root=[0, -.12, -.10, 11, 0, 0], sp=[7, 0, 0], ch=[11, 0, -2], hd=[-18, 0, 2], hR=[-.30, -.56, 1.06, 0, -.10, 1, 0], hL=[.34, -.66, 1.36, -.1, -1, .2, 0], g=[0, 1], w=[0, -62], jaw=[40], fL=[.14, -.30, 0, 0, 10], fR=[-.15, .12, 0, 26, -24])
    P.add('pr_cast', play([(0, 's', {}), (16, 's', up), (24, 'l', dict(up, root=[0, .07, .015, -9, 0, 0], jaw=[24])), (30, 'i', dn), (38, 'l', dict(dn, root=[0, -.12, -.11, 12, 0, 0])), (52, 's', {})], b, 53), hit=30, src='weaponR')
    ps = play([(0, 's', {}), (8, 'o', dict(root=[0, .08, -.02, -10, 4, 6], sp=[-6, 0, 0], ch=[-13, 4, 4], hd=[-14, 10, 4], hL=[.56, -.18, 1.60, .4, -.6, .8, 0], g=[.2, 1], jaw=[44])), (20, 's', dict(root=[0, .04, -.36, 4, 0, 4], sp=[8, 0, 0], ch=[12, 0, 2], hd=[18, 6, 4], hR=[-.40, -.34, .96, 0, -.1, 1, 0], hL=[.30, -.36, .96, 0, -1, -.1, 0], jaw=[12], fR=[-.14, .34, .03, 58, -8], fL=[.14, .10, 0, 20, 8]))], b, 21); Ws = [P.pose(p) for p in ps]; R.cloth(Ws, False, False); P.put('pr_death', fallapart(P, Ws)); return P
# ================================================================ Cold Shade
def trail(P, amp, back, twist=0.):
    """Cloth without legs in it: streams back by `back` degrees and ripples downwards, one wave per loop."""
    S = P.S; R = S.R
    def run(Ws):
        n = len(Ws); bk = (lambda f: back) if np.isscalar(back) else (lambda f: float(np.interp(f, [b[0] for b in back], [b[1] for b in back])))
        for f, W in enumerate(Ws):
            a = 2 * pi * f / n; H = W['hips']
            for i, c in enumerate(R.SK):
                an = math.radians(R.SKA[c]); k = bk(f); top, kn = R.skp(c, R.SKTOP), R.skp(c, R.SKMID); w1 = k * .55 + amp * .5 * sin(a - .9 - .35 * i); w2 = k * .75 + amp * sin(a - 2.1 - .35 * i); q = V(sin(an), -cos(an), 0); sq = R.about(top, ry(-w1 * .0) @ rx(w1)); W['skirt' + c] = H @ sq; W['hem' + c] = W['skirt' + c] @ R.about(kn, rx(w2) @ ry(twist * sin(a - 1.5) + 7 * q[0]))
        return Ws
    return run
def shade_pool():
    S = shop('man'); R = S.R; P = G.Pool('shade', S); play = R.play; B = R.READY; lg = dict(fR=[-.08, .10, .12, 70, 0], fL=[.08, .10, .12, 70, 0])
    b = more(B, root=[0, 0, .06, 8, 0, 0], sp=[6, 0, 0], ch=[8, 0, 0], hd=[-10, 0, 0], hR=[-.34, -.46, 1.14, -.1, -.9, -.5, 0], hL=[.34, -.50, 1.20, .1, -.9, -.5, 0], eR=[-1, .6, .1], eL=[1, .6, .1], g=[.9, .9], w=[40, 40], **lg)
    def drift(p, t, c, s): p['root'][2] += .03 * sin(2 * pi * t); p['root'][0] += .03 * sin(2 * pi * t + 1); p['hR'][2] += .05 * sin(2 * pi * t + 2); p['hL'][2] += .05 * sin(2 * pi * t + .6); p['hd'][1] += 5 * sin(2 * pi * t + .4)
    P.add('ws_idle', breathe(72, b, 1.2, 1.5, 7, drift), loop=True, after=trail(P, 9, 10, 5)); f = dict(b, root=[0, 0, .04, 20, 0, 0], ch=[10, 0, 0], hd=[-30, 0, 0], hR=[-.28, -.62, 1.28, .1, -1, .0, 0], hL=[.28, -.66, 1.34, -.1, -1, .0, 0]); P.add('ws_walk', breathe(40, f, 1., 1.2, 3, drift), loop=True, stride=1.6, after=trail(P, 10, 26, 5))
    f2 = dict(f, root=[0, -.04, .02, 36, 0, 0], sp=[8, 0, 0], hd=[-48, 0, 0], hR=[-.20, -.70, 1.62, .1, -1, .5, 0], hL=[.22, -.66, 1.54, -.1, -1, .5, 0]); P.add('ws_run', breathe(28, f2, 1., 1.2, 2, drift), loop=True, stride=2.6, after=trail(P, 12, 28, 6))
    P.add('ws_attack', play([(0, 's', {}), (11, 'o', dict(root=[0, .16, .16, -12, 0, -14], sp=[-6, 0, -6], ch=[-12, 0, -12], hd=[8, 0, 26], hR=[-.62, -.04, 1.78, -.4, -.3, 1, 0], hL=[.56, -.10, 1.70, .4, -.3, 1, 0], eR=[-1, .1, 0], eL=[1, .1, 0], g=[1, 1], w=[-10, -10], up=[12, 12])), (15, 'i', dict(root=[0, -.34, -.02, 28, 0, 8], sp=[12, 0, 4], ch=[16, 0, 8], hd=[-40, 0, -12], hR=[.04, -.84, 1.06, .5, -1, -.4, 0], hL=[-.02, -.78, 1.30, -.5, -1, -.3, 0], g=[.7, .7], w=[20, 20])), (19, 'o', dict(root=[0, -.34, -.03, 26, 0, 10], sp=[12, 0, 4], ch=[16, 0, 10], hd=[-38, 0, -14], hR=[.24, -.62, .86, .8, -.8, -.6, 0], hL=[-.20, -.56, 1.06, -.8, -.8, -.6, 0], g=[.5, .5], w=[40, 40])), (34, 's', {})], b, 35), hit=15, after=trail(P, 0, [(0, 10), (11, -10), (15, 46), (20, 38), (34, 10)]))
    P.add('ws_attack2', play([(0, 's', {}), (10, 'o', dict(root=[0, .08, .08, 0, 0, -40], ch=[-2, 0, -26], hd=[-4, 0, 60], hR=[-.64, .02, 1.34, -1, -.2, .4, 0], g=[1, .9], w=[-20, 30])), (15, 'i', dict(root=[0, -.22, .0, 16, 0, 26], ch=[10, 0, 28], hd=[-20, 0, -46], hR=[.06, -.84, 1.24, .6, -1, 0, 0], hL=[.46, -.10, 1.20, .3, -.8, -.4, 0], g=[.8, .9], w=[10, 40])), (19, 'o', dict(root=[0, -.22, .0, 16, 0, 40], ch=[10, 0, 38], hd=[-20, 0, -66], hR=[.40, -.56, 1.10, 1, -.5, -.2, 0], g=[.7, .9], w=[30, 40])), (34, 's', {})], b, 35), hit=15, after=trail(P, 0, [(0, 10), (10, 0), (15, 34), (20, 30), (34, 10)], 0))
    def fold(Ws):
        trail(P, 0, [(0, 10), (8, -14), (40, 0)])(Ws)
        for f, W in enumerate(Ws):
            k = float(smooth(f, 9, 32)); z = 1 - .965 * k; s = 1 + .15 * smooth(f, 15, 32); D = np.diag([s, s, z, 1.]); D[:3, :3] = D[:3, :3] @ rz(70 * k * k); D[2, 3] = -.02 * k + .02
            for b_ in W: W[b_] = D @ W[b_]
        return Ws
    P.add('ws_death', play([(0, 's', {}), (8, 'o', dict(root=[0, .06, .20, -16, 0, 10], sp=[-10, 0, 0], ch=[-18, 0, 0], hd=[-26, 0, 0], hR=[-.60, -.10, 1.84, -.5, -.3, 1, 0], hL=[.60, -.12, 1.80, .5, -.3, 1, 0], g=[1, 1], w=[-10, -10])), (30, 's', dict(root=[0, 0, -.20, 20, 0, 40], sp=[20, 0, 0], ch=[30, 0, 0], hd=[40, 0, 0], hR=[-.20, -.30, .90, 0, -.6, -1, 0], hL=[.20, -.30, .90, 0, -.6, -1, 0]))], b, 40), after=fold); return P
# ================================================================ Bloater
BLJ = dict(neck=(0, -.02, 1.52), head=(0, -.050, 1.572), shoulder=(.08, .01, 1.46), sh=(.255, .015, 1.440), el=(.430, .050, 1.170), wr=(.520, -.030, .910), hip=(.135, 0, .965), kn=(.165, -.012, .535), an=(.170, .018, .105), ball=(.182, -.120, .025))
BLB = dict(TR=dict(blt=[(.84, .220, .170, .170), (.92, .255, .205, .190), (1.00, .285, .225, .205), (1.08, .300, .230, .212), (1.16, .295, .222, .210), (1.25, .275, .200, .200), (1.34, .255, .175, .185), (1.42, .238, .150, .165), (1.49, .205, .125, .140), (1.535, .140, .100, .116), (1.565, .096, .090, .086), (1.60, .082, .088, .066), (1.66, .076, .088, .052)]),
           AR=dict(blt=[(-.28, .050), (-.18, .078), (-.05, .092), (.15, .084), (.45, .068), (.75, .060), (1.0, .056), (1.18, .060), (1.4, .056), (1.75, .046), (2.0, .042)]), LG=dict(blt=[(.99, .130), (.90, .138), (.78, .122), (.65, .100), (.56, .086), (.50, .084), (.42, .090), (.34, .088), (.24, .070), (.15, .060), (.10, .060)]))
def bloat_shop(): return G.headat(shop('bloat', J=BLJ, builds=BLB, head=.98, sub=[('return .165 + .135 * t, .125 + .150 * t', 'return .250 + .070 * t, .215 + .085 * t')], legs=[(.99, .120, .004), (.80, .138, -.004), (.60, .160, -.012), (.535, .165, -.012), (.46, .165, -.004), (.36, .168, .010), (.24, .170, .014), (.10, .170, .016)]))
BC, BR, NP = V(0, -.135, 1.120), V(.345, .345, .345), 6
def bloat_pool():
    S = bloat_shop(); R = S.R
    def petal(i):
        a = 2 * pi * (i + .5) / NP; e = V(sin(a), 0, cos(a)); tan = V(cos(a), 0, -sin(a)); hg = BC + e * BR[0] * .9 + V(0, .06, 0)
        def fn(W, p, f):
            k, o = float(p['bel'][0]), float(p['pet'][0]); t = float(p['bel'][1]) * sin(f * .45 + i * 1.1); M = R.M4(np.eye(3) * (k + t), BC * (1 - k - t)); q = math.radians(-118 * o); K = np.array([[0, -tan[2], tan[1]], [tan[2], 0, -tan[0]], [-tan[1], tan[0], 0]]); rot = np.eye(3) + sin(q) * K + (1 - cos(q)) * K @ K; s = 1 - .62 * o; return W['spine'] @ R.about(hg, rot * s, e * (.02 * o)) @ M
        return fn
    P = G.Pool('bloat', S, dict({f'petal{i}': petal(i) for i in range(NP)}, gut=lambda W, p, f: W['spine'] @ R.M4(np.eye(3) * max(.01, float(p['gut'][0])), BC * (1 - max(.01, float(p['gut'][0])))))); play = R.play
    b = more(R.READY, root=[0, .06, -.07, -7, 0, 0], sp=[-5, 0, 0], ch=[-3, 0, 0], hd=[12, 0, 0], hR=[-.60, -.24, 1.02, -.5, -.9, -.5, 0], hL=[.60, -.24, 1.02, .5, -.9, -.5, 0], eR=[-1, .6, 0], eL=[1, .6, 0], g=[.8, .8], w=[-14, -14], fR=[-.20, -.02, 0, 0, -30], fL=[.20, -.08, 0, 0, 28], bel=[1, 0], pet=[0], gut=[1])
    def gurgle(p, t, c, s): p['bel'][0] = 1 + .035 * sin(2 * pi * t) + .012 * sin(6 * pi * t); p['gut'][0] = p['bel'][0]; p['hd'][1] += 5 * s
    P.add('bl_idle', breathe(66, b, 1.5, 2.2, 5, gurgle), loop=True)
    def waddle(p, ph, c, s): p['root'][4] += 7 * sin(2 * pi * (ph + .02)); p['bel'][0] = 1 + .04 * cos(4 * pi * ph); p['gut'][0] = p['bel'][0]
    P.add('bl_walk', go(36, b, .20, .18, .62, .09, .030, -2, .9, -.075, toe=26, wide=.20, roll=4, swing=.3, fix=waddle), loop=True, stride=.38 / .62)
    sw = dict(root=[0, .12, -.10, -18, 0, 0], sp=[-9, 0, 0], ch=[-10, 0, 0], hd=[20, 0, 0], hR=[-.66, .02, 1.14, -.8, -.5, -.1, 0], hL=[.66, .02, 1.14, .8, -.5, -.1, 0], g=[1, 1], bel=[1.24, .03], gut=[1.2]); hitp = dict(root=[0, -.26, -.06, -4, 0, 0], sp=[-12, 0, 0], ch=[-10, 0, 0], hd=[24, 0, 0], hR=[-.64, .10, 1.10, -.8, -.5, -.3, 0], hL=[.64, .10, 1.10, .8, -.5, -.3, 0], g=[1, 1], bel=[1.08, 0], gut=[1.05], fL=[.20, -.40, 0, 0, 20], fR=[-.20, .06, 0, 24, -30])
    P.add('bl_attack', play([(0, 's', {}), (16, 's', dict(sw, bel=[1.14, .02])), (22, 'l', sw), (27, 'i', hitp), (31, 'o', dict(hitp, bel=[.94, 0], gut=[.92])), (46, 's', {})], b, 47), hit=27)
    bk = dict(root=[0, .46, -.755, -84, 0, 6], sp=[6, 0, 0], ch=[4, 0, 0], hd=[-4, 0, 34], hR=[-.66, .0, 1.30, -1, -.1, .4, 0], hL=[.66, .0, 1.16, 1, -.1, -.1, 0], eR=[-1, .2, 0], eL=[1, .2, 0], fR=[-.26, -.48, .06, -40, -30], fL=[.24, -.52, .05, -40, 26], g=[.8, .8], bel=[1, 0], pet=[1], gut=[.01])
    P.add('bl_death', play([(0, 's', {}), (7, 's', dict(sw, root=[0, .08, -.08, -12, 0, 0], bel=[1.30, .03], gut=[1.22])), (10, 'l', dict(sw, root=[0, .08, -.07, -13, 0, 0], bel=[1.40, .05], gut=[1.34])), (13, 'o', dict(root=[0, .16, -.06, -22, 0, 2], sp=[-8, 0, 0], ch=[-12, 0, 0], hd=[20, 0, 6], hR=[-.72, .0, 1.56, -1, -.2, .6, 0], hL=[.72, .0, 1.56, 1, -.2, .6, 0], g=[1, 1], bel=[1.1, 0], pet=[.55], gut=[1.1], fR=[-.20, -.16, .05, -14, -30], fL=[.20, -.20, .05, -14, 28])), (17, 'l', dict(root=[0, .26, -.26, -40, 0, 4], hd=[24, 0, 10], hR=[-.74, .0, 1.50, -1, -.2, .6, 0], hL=[.74, .0, 1.50, 1, -.2, .6, 0], g=[1, 1], bel=[1, 0], pet=[.9], gut=[.35], fR=[-.22, -.30, .08, -24, -30], fL=[.22, -.34, .08, -24, 28])), (24, 'i', bk), (27, 'o', dict(bk, root=[0, .46, -.735, -81, 0, 6])), (31, 's', bk)], b, 38), back=False); return P
