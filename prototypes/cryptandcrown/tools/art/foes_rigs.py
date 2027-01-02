"""Bones and moves of foes.glb -> assets/models/foes-rigs.json and foes-rigs.bin (format: README.md, champion.py).

  python tools/art/foes_rigs.py [pool ...]      works out the named pools again (all without names) and writes both files

A pool is one skeleton with all the moves made for it; RIGS says which rig of the game uses which moves of which pool, so look-alikes share their data.
Bones that no model of a pool uses are left out (foes_pack.py knows which ones are used).
"""
import json, math, os, pickle, sys
import numpy as np
from hk_math import V, norm, rx, ry, rz
from form import smooth
from foes_shop import shop
import foes_clips as Q
from foes_clips import more, add, go, breathe, heap, sin, cos, pi
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.normpath(os.path.join(HERE, '../../assets/models')); PACK = 'foes3' if os.environ.get('FOES_ACT') == '3' else 'foes'; CACHE = os.path.join(HERE, 'cache', 'foe3-rigs' if PACK == 'foes3' else 'foe-rigs'); FPS = 30
I4 = np.eye(4)
def headat(S):
    """Heads that sit further forward than a hero's: everything made in head space goes with them."""
    if getattr(S, 'moved', 0): return S
    S.moved = 1; B = S.B; y = S.J['head'][1] - .010; f = lambda m: m.at((0, y, B.HEADZ), None, B.HEADK)
    for M in (S.B, S.W, S.H, S.C, S.G, S.P, S.O):
        if hasattr(M, 'headspace'): M.headspace = f
    return S
BONEB = dict(TR=dict(bone=[(.84, .150, .080, .090), (.92, .160, .088, .098), (1.00, .158, .090, .100), (1.08, .134, .074, .092), (1.16, .130, .090, .100), (1.25, .176, .118, .120), (1.34, .190, .130, .135), (1.42, .186, .126, .138), (1.49, .160, .104, .130), (1.535, .110, .074, .104), (1.565, .064, .052, .074), (1.60, .054, .050, .060), (1.66, .052, .046, .058)]),
             AR=dict(bone=[(-.28, .026), (-.18, .046), (-.05, .056), (.15, .050), (.45, .036), (1.0, .042), (1.4, .036), (1.75, .032), (2.0, .030)]), LG=dict(bone=[(.99, .060), (.90, .056), (.65, .040), (.50, .050), (.34, .040), (.15, .036), (.10, .036)]))

class Pool:
    def __init__(s, name, S, extras=()):
        s.name, s.S, s.clips, s.poses = name, S, {}, {}; s.extras = dict(extras); s.bones = list(S.R.BONES) + list(s.extras) if hasattr(S.R, 'BONES') else list(s.extras); S.X = {b: i for i, b in enumerate(s.bones)}
    def pose(s, p, f=0):
        W = s.S.R.pose(p)
        for b, fn in s.extras.items(): W[b] = fn(W, p, f)
        return W
    def add(s, name, poses, hit=-1, loop=False, stride=None, src=None, back=None, after=None):
        """poses -> matrices, with swinging cloth. after(Ws) may change them last."""
        s.poses[name] = poses; Ws = [s.pose(p, f) for f, p in enumerate(poses)]; s.S.R.cloth(Ws, loop, (not loop) if back is None else back)
        if after: Ws = after(Ws) or Ws
        s.put(name, Ws, hit, loop, stride, src); return Ws
    def put(s, name, Ws, hit=-1, loop=False, stride=None, src=None):
        e = dict(frames=len(Ws), loop=loop, hit=hit); e.update({k: v for k, v in (('stride', stride and round(stride, 3)), ('src', src)) if v}); s.clips[name] = (e, np.array([[W[b] for b in s.bones] for W in Ws], 'f4'))

# ================================================================ bones that fall apart
def bones_pool():
    S = shop('bone', builds=BONEB); R, J = S.R, S.J; hinge = J['head'] + V(0, -.008, .168) + .28 * V(0, .02, -.18); P = Pool('bones', S, dict(jaw=lambda W, p, f: W['head'] @ R.about(hinge, rx(float(p.get('jaw', [0])[0]))))); play = R.play; G = R.READY; tc = R.tc
    def deadfall(W0, seed=1, shield=False, soft=.0):
        """The knees go first, the cage drops on the hips, the skull rolls off last."""
        r = np.random.default_rng(seed); mid = lambda a, b: (J[a] + J[b]) / 2; L = lambda v, s: V(s * v[0], *v[1:]); q = {}
        q['hips'] = dict(c=(0, .0, 1.0), ax=(0, 0, 1), to=(.02, .08, .10), yaw=100, tip=22, t=.06, roll=20); q['chest'] = dict(c=(0, .02, 1.38), ax=(0, 0, 1), to=(-.03, -.10, .145), yaw=-70, tip=16, t=.03, roll=92); q['spine'] = dict(c=(0, .05, 1.17), ax=(0, 0, 1), to=(.13, .05, .05), yaw=40, t=.05); q['neck'] = dict(c=(0, .03, 1.61), ax=(0, 0, 1), to=(-.20, -.14, .04), yaw=200, t=.06)
        q['head'] = dict(c=(0, .0, 1.80), ax=(0, 0, 1), to=(.17, -.34, .135), R=rz(24) @ rx(-14) @ ry(16), t=.10, bounce=.09); q['jaw'] = dict(c=(0, -.05, 1.69), ax=(0, -1, 0), to=(.34, -.24, .035), yaw=-60, t=.14, roll=200)
        spot_ = {'arm': ((.36, -.02), 20), 'fore': ((.30, -.30), -65), 'hand': ((.47, -.20), -30), 'thigh': ((.20, .24), 64), 'shin': ((.30, .10), 118), 'foot': ((.16, .36), 30)}
        for s, K in ((-1, 'R'), (1, 'L')):
            for n, a, b, h in (('arm', 'sh', 'el', .05), ('fore', 'el', 'wr', .04), ('thigh', 'hip', 'kn', .055), ('shin', 'kn', 'an', .05)): (x, y), yw = spot_[n]; q[n + K] = dict(c=L(mid(a, b), s), ax=L(J[b] - J[a], s), to=(s * x * r.uniform(.85, 1.15), y + r.uniform(-.06, .06), h + r.uniform(0, .05)), yaw=s * yw + (180 if s < 0 else 0) + r.uniform(-14, 14), t=.02 + r.uniform(0, .07))
            g = J['grip']; (x, y), yw = spot_['hand']; q['hand' + K] = dict(c=L(g, s), ax=L(R.HDIR, s), to=(s * x, y + .06 * s, .045), yaw=s * yw, t=.05 + r.uniform(0, .05)); (x, y), yw = spot_['foot']; q['foot' + K] = dict(c=L(V(.13, -.05, .05), s), ax=(0, -1, 0), to=(s * (x + .18), y - .2 * s, .045), yaw=s * yw + 90, t=.08, roll=0)
            d = rz(-115 if s < 0 else 60) @ V(0, -1, 0); flat = rz(-115) if s < 0 else np.stack([V(0, 0, 1), -d, np.cross(V(0, 0, 1), -d)], 1)          # a sword on its flat side, a shield face up
            q['weapon' + K] = dict(c=L(g, s) + V(0, -.25 if s < 0 else 0, 0), ax=(0, -1, 0), to=(s * .46, -.16 if s < 0 else .06, .03 if s < 0 else (.03 if shield else .04)), R=flat, t=.02)
        fr = 46; H = heap(W0, q, fr, seed); out = []; W0i = {b: np.linalg.inv(W0[b]) for b in q}
        for f in range(fr):
            W = dict(H[f]); follow = lambda b, k: W[k] @ W0i[k] @ W0[b]
            for K in 'RL': W['shoulder' + K] = follow('shoulder' + K, 'chest'); W['grip' + K] = follow('grip' + K, 'hand' + K); W['toe' + K] = follow('toe' + K, 'foot' + K)
            k = float(smooth(f, 6, 20))
            for i, c in enumerate(R.SK):                                   # the kilt ends as a rag on the ground round the hips
                a = math.radians(R.SKA[c]); top = W0i['hips']; p0 = R.skp(c, R.SKTOP); z = (H[f]['hips'] @ np.append((0, 0, 1.0), 1))[:3]
                for pre, l0, l1 in (('skirt', R.SKTOP, R.SKMID), ('hem', R.SKMID, R.SKLOW)):
                    M0 = H[f]['hips'] @ W0i['hips'] @ W0[pre + c]; A = R.skp(c, l0); d = V(sin(a), -cos(a), 0); tgt = V(z[0], z[1], 0) + d * (.10 if pre == 'skirt' else .22) + V(0, 0, .05 if pre == 'skirt' else .025); rot = np.stack([V(cos(a), sin(a), 0), d * .55, V(0, 0, 1) * .10], 1) @ np.stack([V(cos(a), sin(a), 0), V(0, 0, -1), d], 1).T; M1 = R.M4(rot, tgt - rot @ A); W[pre + c] = M0 * (1 - k) + M1 * k
            z = (H[f]['chest'] @ np.append((0, 0, 1.38), 1))[:3]
            for i, n in enumerate(('cape1', 'cape2', 'cape3')): M0 = H[f]['chest'] @ W0i['chest'] @ W0[n]; A = R.CAPE[i]; rot = np.stack([V(1, 0, 0), V(0, 0, .12), V(0, -.75, .0)], 1); tgt = V(z[0], .02 + .27 * i, .17 - .06 * i); M1 = R.M4(rot, tgt - rot @ A); W[n] = M0 * (1 - k) + M1 * k
            out.append(W)
        return out
    # --- the yard's own: bent, loose, head on one side
    low = more(G, root=[0, .0, -.085, 9, 2, -12], sp=[9, 0, -3], ch=[13, 3, -6], hd=[-16, 9, 18], hR=[-.42, -.26, .98, -.06, -.90, .42, 0], hL=[.40, -.30, 1.02, -.2, -1, -.1, 0], eR=[-1, .5, .1], eL=[1, .5, .1], g=[0, .55], fR=[-.19, .08, 0, 0, -34], fL=[.18, -.22, 0, 0, 20], jaw=[6])
    def rattle(p, t, c, s): p['hd'][1] += 5 * sin(2 * pi * t * 2); p['jaw'][0] = 6 + 9 * max(0, sin(2 * pi * t * 5)) * (t > .55) * (t < .85); p['hL'][2] += .02 * sin(4 * pi * t)
    idle = breathe(60, low, 1.1, 1.5, 7, rattle); P.add('sk_idle', idle, loop=True)
    P.add('sk_walk', go(30, more(low, hR=[-.42, -.20, 1.0, -.25, -.7, .7, 0]), .30, .28, .60, .09, .02, 4, .9, -.085, wide=.13, roll=4), loop=True, stride=.58 / .60)
    P.add('sk_run', go(20, more(low, hR=[-.44, -.10, 1.10, -.30, -.35, 1, 0], hL=[.38, -.34, 1.16, -.2, -1, .2, 0], jaw=[16]), .44, .36, .38, .18, .035, 6, 1.1, -.10, wide=.12, roll=4, swing=1.5), loop=True, stride=.80 / .38)
    P.add('sk_attack', play([(0, 's', {}), (7, 'o', dict(root=[0, .08, -.06, -6, 0, -22], sp=[-5, 0, -8], ch=[-8, 4, -22], hd=[4, 6, 46], hR=[-.36, .04, 1.78, -.15, .75, .7, 0], eR=[-1, .2, 0], hL=[.34, -.40, 1.28, -.2, -1, .3, 0], g=[0, .8], up=[10, 0], jaw=[22])), (9, 'l', dict(root=[0, .09, -.05, -7, 0, -23], sp=[-5, 0, -8], ch=[-9, 4, -23], hd=[4, 6, 46], hR=[-.35, .06, 1.80, -.15, .85, .6, 0], eR=[-1, .2, 0], hL=[.34, -.40, 1.28, -.2, -1, .3, 0], g=[0, .8], up=[10, 0], jaw=[24])),
        (12, 'i', dict(root=[0, -.18, -.16, 16, 0, 12], sp=[11, 0, 8], ch=[18, -4, 20], hd=[-18, 0, -28], hR=[-.06, -.58, 1.06, .2, -1, -.35, 0], eR=[-.8, .2, -.5], hL=[.44, .0, 1.06, .1, -1, .1, 0], g=[0, .7], fR=[-.19, .13, 0, 32, -20], fL=[.19, -.40, 0, 0, 10], jaw=[4])), (15, 'o', dict(root=[0, -.18, -.17, 18, 0, 16], sp=[12, 0, 8], ch=[20, -6, 24], hd=[-20, 0, -32], hR=[.08, -.48, .86, .4, -.9, -.6, 0], eR=[-.8, .2, -.5], hL=[.46, .04, 1.04, .1, -1, .1, 0], g=[0, .7], fR=[-.19, .13, 0, 32, -20], fL=[.19, -.40, 0, 0, 10], jaw=[4])), (25, 's', {})], low, 26), hit=12)
    P.add('sk_attack2', play([(0, 's', {}), (8, 'o', dict(root=[0, .04, -.09, 4, 0, 22], sp=[5, 0, 10], ch=[8, 0, 32], hd=[-8, 6, -48], hR=[.22, -.28, 1.32, .95, .15, .5, 0], eR=[-.5, -.2, -.5], hL=[.44, .02, 1.10, 0, -1, .2, 0], jaw=[20])), (12, 'i', dict(root=[0, -.14, -.13, 10, 0, -8], sp=[7, 0, -4], ch=[12, 2, -8], hd=[-14, 0, 14], hR=[-.26, -.60, 1.18, -.15, -1, .05, 0], hL=[.40, -.16, 1.14, 0, -1, .2, 0], fR=[-.19, .08, 0, 22, -20], fL=[.19, -.34, 0, 0, 10])), (15, 'o', dict(root=[0, -.14, -.12, 8, 0, -26], sp=[5, 0, -12], ch=[6, 4, -36], hd=[-10, 0, 58], hR=[-.62, -.16, 1.18, -.90, -.15, .1, 0], hL=[.30, -.32, 1.16, 0, -1, .2, 0], fR=[-.19, .08, 0, 22, -20], fL=[.19, -.34, 0, 0, 10])), (25, 's', {})], low, 26), hit=12)
    P.put('sk_death', deadfall(P.pose(idle[0]) | cl(P, 'sk_idle'), 3))
    # --- ours: upright, calm, quick
    sv = more(G, root=[0, 0, -.030, 1, 0, -14], sp=[0, 0, -3], ch=[-2, 0, -5], hd=[-1, 0, 20], hR=[-.38, -.28, 1.12, .02, -.42, 1, 0], hL=[.34, -.20, 1.06, -.15, -1, .3, 0], g=[0, .2], jaw=[-6])
    P.add('sv_idle', breathe(60, sv, .8, .7, 4), loop=True); P.add('sv_walk', go(30, more(sv, hL=[.33, -.16, 1.06, -.15, -1, .3, 0]), .34, .30, .60, .10, .016, 3, .6, -.045, wide=.10), loop=True, stride=.64 / .60)
    P.add('sv_run', go(18, more(sv, hR=[-.40, .0, 1.10, -.25, -.30, 1, 0], hL=[.30, -.28, 1.16, -.2, -1, .4, 0]), .52, .38, .35, .20, .035, 10, .9, -.085, wide=.09, swing=1.3), loop=True, stride=.90 / .35)
    K = R.clips(); J_ = lambda ps: [dict(p, jaw=np.array([-6.])) for p in ps]
    P.add('sv_attack', J_(K['swing1']['poses']), hit=7); P.add('sv_attack2', J_(K['stab']['poses']), hit=6); P.put('sv_death', deadfall(cl(P, 'sv_idle'), 9))
    # --- bows
    for pre, base, stoop in (('sa', low, 1), ('va', sv, 0)):
        b = more(base, hR=[-.34, -.20, .98, -.2, -1, .1, 0] if stoop else [-.34, -.12, 1.00, -.1, -1, .1, 0], hL=[.36, -.34, 1.06, .10, -.50, 1, 0], g=[.35, 0], eR=[-1, .5, .0]); P.add(pre + '_idle', breathe(60, b, 1, 1.2 if stoop else .7, 6, rattle if stoop else None), loop=True); c = more(b, hL=[.35, -.28, 1.08, .10, -.45, 1, 0])
        P.add(pre + '_walk', go(30, c, .30, .28, .60, .09, .02, 3, .8, -.08 if stoop else -.045, wide=.12, roll=3, swing=.7), loop=True, stride=.58 / .60); P.add(pre + '_run', go(19, more(c, hL=[.36, -.18, 1.10, .1, -.7, .8, 0]), .48, .36, .37, .19, .035, 7, .9, -.09, wide=.10, swing=.9), loop=True, stride=.84 / .37)
        ps = K['shoot']['poses']; n = 30; hit = 17 if stoop else 13; src_ = np.r_[np.linspace(0, 4, 5), np.linspace(4, 10, hit - 5)[1:], 10.6, np.linspace(11, 14, 4), np.linspace(14, 21, 9)[1:]]
        def mixp(t): i = min(len(ps) - 2, int(t)); k = t - i; return {a: ps[i][a] * (1 - k) + ps[i + 1][a] * k for a in ps[0]}
        fr = [mixp(t) for t in src_]; m = len(fr)
        for i, p in enumerate(fr): w = float(max(1 - smooth(i, 0, 4), smooth(i, m - 7, m - 1))); [p.__setitem__(a, p[a] * (1 - w) + np.array(b[a], float) * w) for a in list(p) if a in b]; p['jaw'] = np.array([6. if stoop else -6.])
        P.add(pre + '_shoot', fr, hit=int(np.argmin(np.abs(src_ - 11))), src='weaponL'); P.put(pre + '_death', deadfall(cl(P, pre + '_idle'), 5 if stoop else 12))
    # --- the watch: behind the shield
    gd = more(G, root=[0, 0, -.075, 4, 0, -22], sp=[3, 0, -5], ch=[4, 0, -8], hd=[-4, 2, 34], hL=[.07, -.42, 1.14, .0, -.06, 1, 0], eL=[1, .1, -.5], hR=[-.44, -.06, 1.20, -.25, .05, 1, 0], eR=[-1, .5, -.1], g=[0, 0], fR=[-.20, .14, 0, 0, -44], fL=[.17, -.26, 0, 0, 6], jaw=[4])
    sh = lambda x, y, z, yaw=0, tip=0: [x, y, z, *(rz(yaw) @ V(0, -1, 0) * cos(math.radians(tip)) + V(0, 0, sin(math.radians(tip)))), 0]
    P.add('gd_idle', breathe(64, gd, .9, 1., 4), loop=True); P.add('gd_walk', go(34, more(gd, root=[0, 0, -.06, 3, 0, 0]), .28, .26, .62, .08, .020, 3, .45, -.065, wide=.14, roll=4, swing=.25), loop=True, stride=.54 / .62)
    P.add('gd_attack', play([(0, 's', {}), (11, 'o', dict(root=[0, .08, -.05, -6, 0, -30], sp=[-4, 0, -10], ch=[-8, 4, -24], hd=[3, 0, 58], hR=[-.40, .10, 1.76, -.2, .65, .8, 0], hL=[.14, -.42, 1.16, 0, -.1, 1, 0], up=[12, 0])), (14, 'l', dict(root=[0, .09, -.045, -7, 0, -31], sp=[-4, 0, -10], ch=[-9, 4, -25], hd=[3, 0, 58], hR=[-.39, .13, 1.79, -.2, .75, .7, 0], hL=[.14, -.42, 1.16, 0, -.1, 1, 0], up=[12, 0])), (18, 'i', dict(root=[0, -.18, -.15, 14, 0, 14], sp=[9, 0, 8], ch=[16, -4, 20], hd=[-16, 0, -30], hR=[-.08, -.60, 1.06, .15, -1, -.25, 0], hL=[.32, -.26, 1.08, .15, .0, 1, 0], fR=[-.19, .16, 0, 34, -20], fL=[.19, -.40, 0, 0, 8], jaw=[16])), (21, 'o', dict(root=[0, -.18, -.16, 15, 0, 18], sp=[10, 0, 8], ch=[18, -4, 24], hd=[-17, 0, -36], hR=[.02, -.54, .90, .25, -1, -.5, 0], hL=[.34, -.24, 1.06, .15, .0, 1, 0], fR=[-.19, .16, 0, 34, -20], fL=[.19, -.40, 0, 0, 8])), (33, 's', {})], gd, 34), hit=18)
    P.add('gd_attack2', play([(0, 's', {}), (10, 'o', dict(root=[0, .10, -.10, -2, 0, 16], sp=[0, 0, 8], ch=[0, 0, 24], hd=[0, 0, -34], hL=[.20, -.30, 1.18, .0, 0, 1, 0])), (16, 'i', dict(root=[0, -.26, -.14, 12, 0, -28], sp=[6, 0, -8], ch=[10, 0, -22], hd=[-10, 0, 46], hL=[.02, -.60, 1.26, .0, -.12, 1, 0], hR=[-.50, .06, 1.10, -.3, .1, 1, 0], fR=[-.19, .16, 0, 34, -30], fL=[.18, -.44, 0, 0, 6], jaw=[18])), (20, 'o', dict(root=[0, -.26, -.14, 12, 0, -28], sp=[6, 0, -8], ch=[10, 0, -22], hd=[-10, 0, 46], hL=[.02, -.58, 1.24, .0, -.12, 1, 0], hR=[-.50, .06, 1.10, -.3, .1, 1, 0], fR=[-.19, .16, 0, 34, -30], fL=[.18, -.44, 0, 0, 6])), (32, 's', {})], gd, 33), hit=16); P.put('gd_death', deadfall(cl(P, 'gd_idle'), 21, True))
    return P
def cl(P, clip, f=0): return {b: P.clips[clip][1][f][i].astype(float) for i, b in enumerate(P.bones)}

# ================================================================ the dead with skin on
def dead_pool():
    import foes_fen; S = foes_fen.shop_man(); R = S.R; P = Pool('dead', S); play = R.play; G = R.READY
    w = more(G, root=[0, .0, -.075, 10, 5, -6], sp=[9, 3, -2], ch=[12, 4, -3], hd=[-8, 17, 10], hR=[-.33, -.44, 1.08, .15, -.95, -.25, 0], hL=[.30, -.50, 1.24, -.1, -1, -.10, 0], eR=[-1, .5, -.1], eL=[1, .4, .1], g=[.75, .8], w=[-38, -44], fR=[-.17, .06, 0, 0, -34], fL=[.16, -.18, 0, 0, 22])
    def drift(p, t, c, s): p['hd'][1] += 6 * sin(2 * pi * t); p['hL'][2] += .05 * sin(2 * pi * t + 1); p['hR'][2] += .04 * sin(2 * pi * t + 2.2); p['root'][4] += 2 * s
    P.add('wr_idle', breathe(72, w, 1.3, 2.4, 6, drift), loop=True)
    def shamble(p, ph, c, s): p['root'][4] += 5 * sin(2 * pi * (ph - .08)); p['hd'][1] += 7 * sin(2 * pi * (ph - .2)); p['hd'][0] += 4 * cos(4 * pi * ph); p['hL'][2] += .05 * sin(2 * pi * ph + .6); p['hR'][2] += .05 * sin(2 * pi * ph + 2); p['fL'][4] = 30
    P.add('wr_walk', go(38, w, .26, .22, .64, .085, .026, 4, .8, -.085, toe=40, wide=.125, roll=5, swing=.35, liftL=.030, toeL=58, fix=shamble), loop=True, stride=.48 / .64)
    grab = dict(root=[0, -.24, -.14, 20, 0, -4], sp=[10, 0, 0], ch=[14, 0, 0], hd=[-30, -6, 4], hR=[-.13, -.72, 1.36, .25, -1, -.2, 0], hL=[.15, -.74, 1.42, -.25, -1, -.2, 0], g=[.25, .3], w=[10, 10], fR=[-.17, .16, 0, 36, -24], fL=[.16, -.40, 0, 0, 14])
    P.add('wr_attack', play([(0, 's', {}), (10, 'o', dict(root=[0, .10, -.06, -8, 2, 4], sp=[-5, 0, 0], ch=[-12, 2, 4], hd=[10, 10, 0], hR=[-.42, -.24, 1.66, -.2, -.6, .7, 0], hL=[.40, -.26, 1.72, .2, -.6, .7, 0], g=[1, 1], w=[-30, -30], up=[10, 10])), (12, 'l', dict(root=[0, .11, -.055, -9, 2, 4], sp=[-5, 0, 0], ch=[-13, 2, 4], hd=[10, 12, 0], hR=[-.42, -.22, 1.68, -.2, -.6, .7, 0], hL=[.40, -.24, 1.74, .2, -.6, .7, 0], g=[1, 1], w=[-30, -30], up=[10, 10])), (16, 'i', grab), (20, 'o', dict(grab, hR=[-.10, -.52, 1.16, .25, -1, -.2, 0], hL=[.12, -.54, 1.20, -.25, -1, -.2, 0], g=[0, 0])), (33, 's', {})], w, 34), hit=16)
    P.add('wr_attack2', play([(0, 's', {}), (10, 'o', dict(root=[0, .06, -.07, 0, 0, -28], sp=[0, 0, -10], ch=[0, 4, -22], hd=[0, 12, 46], hR=[-.58, -.02, 1.40, -.6, -.5, .5, 0], g=[1, .8], w=[-30, -40])), (16, 'i', dict(root=[0, -.16, -.13, 14, 0, 20], sp=[8, 0, 10], ch=[10, -4, 24], hd=[-14, -6, -34], hR=[.02, -.66, 1.20, .6, -1, 0, 0], g=[.4, .8], w=[6, -40], fR=[-.17, .14, 0, 30, -24], fL=[.16, -.34, 0, 0, 14])), (20, 'o', dict(root=[0, -.16, -.13, 14, 0, 26], sp=[8, 0, 12], ch=[10, -4, 30], hd=[-14, -6, -44], hR=[.26, -.46, 1.02, .9, -.6, -.1, 0], g=[.4, .8], w=[6, -40], fR=[-.17, .14, 0, 30, -24], fL=[.16, -.34, 0, 0, 14])), (33, 's', {})], w, 34), hit=16)
    # falls forward on its face
    flat = dict(root=[.02, -.62, -.835, 88, 0, 6], sp=[-3, 0, 0], ch=[-6, 0, 3], hd=[-14, 0, 56], hR=[-.52, -.10, 1.72, .2, -.2, 1, 0], hL=[.50, -.06, 1.16, -.1, -.1, -1, 0], eR=[-1, .2, 0], eL=[1, .3, 0], fR=[-.17, .36, .07, 84, -8], fL=[.20, .34, .07, 82, 10], g=[.8, .8], w=[0, 0], up=[0, 0])
    P.add('wr_death', play([(0, 's', {}), (5, 'o', dict(root=[0, .06, -.10, -6, -4, 8], sp=[-4, 0, 0], ch=[-10, -4, 6], hd=[20, -14, 4], hR=[-.48, -.20, 1.20, -.3, -.8, .3, 0], hL=[.46, -.22, 1.26, .3, -.8, .3, 0])), (14, 'i', dict(root=[0, .0, -.46, 14, 3, 4], sp=[12, 0, 0], ch=[16, 2, 2], hd=[20, 6, 4], hR=[-.36, -.34, .92, 0, -1, -.3, 0], hL=[.34, -.36, .96, 0, -1, -.3, 0], fR=[-.15, .42, .02, 62, -8], fL=[.15, .38, .02, 62, 8])), (18, 's', dict(root=[0, -.04, -.48, 20, 3, 5], sp=[12, 0, 0], ch=[16, 2, 2], hd=[24, 8, 6], hR=[-.38, -.40, .96, 0, -1, -.3, 0], hL=[.36, -.42, 1.00, 0, -1, -.3, 0], fR=[-.15, .42, .03, 66, -8], fL=[.15, .38, .03, 66, 8])), (25, 'i', dict(flat, hd=[10, 0, 40])), (27, 'o', dict(flat, root=[.02, -.62, -.80, 84, 0, 6], hd=[-6, 0, 50])), (30, 's', flat)], w, 36), back=False)
    return P
# ================================================================ the big ones: gravedigger and bone golem
BIGJ = dict(chest=(0, .02, 1.25), neck=(0, -.045, 1.535), head=(0, -.085, 1.605), shoulder=(.11, .01, 1.48), sh=(.335, .015, 1.485), el=(.560, .050, 1.170), wr=(.690, -.030, .855), hip=(.150, 0, .965), kn=(.178, -.012, .535), an=(.190, .018, .105), ball=(.203, -.135, .025))
BIGB = dict(TR=dict(big=[(.84, .225, .165, .150), (.92, .255, .195, .165), (1.00, .272, .222, .170), (1.08, .284, .246, .168), (1.16, .292, .252, .166), (1.25, .304, .246, .182), (1.34, .328, .236, .208), (1.42, .345, .214, .220), (1.49, .315, .165, .195), (1.535, .225, .130, .155), (1.565, .145, .125, .110), (1.60, .110, .135, .070), (1.66, .100, .140, .050)]),
            AR=dict(big=[(-.28, .070), (-.18, .110), (-.05, .136), (.15, .132), (.45, .106), (.75, .090), (1.0, .084), (1.18, .098), (1.4, .096), (1.75, .076), (2.0, .064)]), LG=dict(big=[(.99, .142), (.90, .150), (.78, .136), (.65, .114), (.56, .100), (.50, .098), (.42, .106), (.34, .106), (.24, .086), (.15, .070), (.10, .070)]))
def big_shop(): return headat(shop('big', J=BIGJ, builds=BIGB, head=.98, sub=[('HS = 1.22 ', 'HS = 1.72 '), ('return .165 + .135 * t, .125 + .150 * t', 'return .250 + .070 * t, .215 + .085 * t'), ('ra = np.array([.100, .100, .092] * 2)', 'ra = np.array([.150, .140, .110] * 2)')], legs=[(.99, .140, .004), (.80, .158, -.004), (.60, .175, -.012), (.535, .178, -.012), (.46, .180, -.004), (.36, .183, .010), (.24, .187, .014), (.10, .190, .016)]))
def both_(R_, d, k): return dict(hR=[*R_, *d, 0], hL=[*(V(*R_) + norm(V(*d)) * k), *d, 0])
def big_pool():
    S = big_shop(); R, J = S.R, S.J; P = Pool('big', S); play = R.play; B2 = both_
    def base(**k): return dict(dict(root=[0, 0, -.05, 3, 0, -8], sp=[4, 0, -2], ch=[5, 0, -4], hd=[-8, 0, 12], eR=[-1, .6, -.1], eL=[1, .6, -.1], fR=[-.24, .06, 0, 0, -26], fL=[.23, -.16, 0, 0, 18], g=[0, 0], w=[0, 0], up=[0, 0], arr=[1, 1]), **k)
    # gravedigger: the shovel lies across the body, blade up to the left
    sh = (-.34, -.42, .98); b = base(**B2(sh, (.62, -.10, .62), .58)); P.add('gr_idle', breathe(72, b, 1.5, 1.6, 5), loop=True)
    P.add('gr_walk', go(40, more(b, root=[0, 0, -.06, 3, 0, 0]), .34, .30, .62, .11, .032, 4, .7, -.065, wide=.20, roll=5, swing=.0), loop=True, stride=.64 / .62)
    P.add('gr_attack', play([(0, 's', {}), (18, 'o', dict(B2((-.56, .02, 1.34), (.05, .80, .62), .50), root=[0, .08, -.10, -3, 0, -34], sp=[-2, 0, -14], ch=[-3, 3, -34], hd=[-2, 0, 66], hL=[-.16, -.36, 1.34, .05, .80, .62, 0], up=[8, 0])), (22, 'l', dict(B2((-.56, .05, 1.36), (.05, .85, .58), .50), root=[0, .09, -.10, -3, 0, -36], sp=[-2, 0, -14], ch=[-3, 3, -36], hd=[-2, 0, 68], hL=[-.16, -.34, 1.36, .05, .85, .58, 0], up=[8, 0])),
        (27, 'i', dict(B2((-.10, -.66, 1.06), (.10, -1, -.10), .34), root=[0, -.14, -.14, 11, 0, 8], sp=[7, 0, 6], ch=[10, -2, 12], hd=[-16, 0, -12], fR=[-.25, .14, 0, 26, -20], fL=[.23, -.34, 0, 0, 12])), (31, 'o', dict(B2((.18, -.56, 1.06), (.95, -.55, .05), .30), root=[0, -.14, -.14, 10, 0, 26], sp=[6, 0, 14], ch=[8, -4, 34], hd=[-12, 0, -50], eR=[-.6, -.2, -.6], fR=[-.25, .14, 0, 28, -20], fL=[.23, -.34, 0, 0, 12])), (46, 's', {})], b, 47), hit=27)
    up_ = dict(B2((-.16, -.10, 1.94), (.05, .92, .42), -.42), root=[0, .10, .0, -9, 0, 0], sp=[-8, 0, 0], ch=[-14, 0, 0], hd=[8, 0, 0], eR=[-1, -.1, .2], eL=[1, -.1, .2], up=[10, 10], fR=[-.25, .08, 0, 8, -24]); dn = dict(B2((-.05, -.72, .92), (0, -1, -.34), -.34), root=[0, -.20, -.24, 20, 0, 0], sp=[13, 0, 0], ch=[18, 0, 0], hd=[-30, 0, 0], eR=[-.9, .2, -.4], eL=[.9, .2, -.4], fR=[-.26, .18, 0, 34, -18], fL=[.25, -.40, 0, 0, 12])
    P.add('gr_slam', play([(0, 's', {}), (17, 'o', up_), (22, 'l', dict(up_, root=[0, .12, .01, -11, 0, 0])), (27, 'i', dn), (31, 'o', dict(dn, root=[0, -.20, -.26, 21, 0, 0])), (36, 's', dict(dn, root=[0, -.19, -.25, 20, 0, 0])), (50, 's', {})], b, 51), hit=27)
    kn = dict(root=[0, .04, -.44, 4, 2, 3], sp=[10, 0, 0], ch=[14, 2, 4], hd=[18, 6, 4], hR=[-.60, -.26, .86, -.6, -.9, -.2, 0], hL=[.50, -.28, .86, .2, -1, .2, 0], g=[.4, .7], fR=[-.22, .44, .03, 64, -10], fL=[.22, .40, .03, 64, 10]); flat = dict(root=[.02, -.66, -.735, 86, 0, 5], sp=[-4, 0, 0], ch=[-6, 0, 2], hd=[-8, 0, 40], hR=[-.72, -.10, 1.66, -.5, -.05, 1, 0], hL=[.66, -.10, 1.02, .3, -.2, -1, 0], eR=[-1, .2, 0], eL=[1, .3, 0], fR=[-.24, .30, .10, 82, -10], fL=[.26, .28, .10, 82, 12], g=[.5, .8])
    P.add('gr_death', play([(0, 's', {}), (6, 'o', dict(root=[0, .08, -.10, -8, 4, 8], sp=[-5, 0, 2], ch=[-10, 4, 6], hd=[14, 10, 4], hR=[-.62, -.20, 1.10, -.4, -.7, .6, 0], hL=[.56, -.24, 1.16, .2, -1, .4, 0], g=[.2, 1])), (17, 'i', kn), (23, 's', dict(kn, root=[0, .0, -.46, 10, 4, 4], hd=[26, 8, 6])), (32, 'i', dict(flat, hd=[10, 0, 30])), (34, 'o', dict(flat, root=[.02, -.66, -.70, 82, 0, 5])), (38, 's', flat)], b, 46), back=False)
    # golem: knuckles nearly on the ground
    fist = lambda x, y, z, dx=0, dy=-1, dz=-.15: [x, y, z, dx, dy, dz, 0]; g = base(root=[0, .02, -.10, 9, 0, -6], sp=[7, 0, -2], ch=[9, 0, -3], hd=[-16, 0, 8], hR=fist(-.66, -.30, .78), hL=fist(.66, -.34, .80), eR=[-1, .3, .2], eL=[1, .3, .2])
    P.add('go_idle', breathe(64, g, 1.4, 1.8, 6), loop=True)
    def stomp(p, ph, c, s): p['hR'][1] -= .10 * c; p['hL'][1] += .10 * c; p['hR'][2] += .07 * max(0, s); p['hL'][2] += .07 * max(0, -s)
    P.add('go_walk', go(34, more(g, root=[0, 0, -.10, 8, 0, 0]), .36, .32, .58, .13, .036, 5, .9, -.10, wide=.20, roll=6, swing=.6, fix=stomp), loop=True, stride=.68 / .58)
    P.add('go_attack', play([(0, 's', {}), (9, 'o', dict(root=[0, .10, -.10, -2, 0, -32], sp=[0, 0, -12], ch=[-2, 4, -28], hd=[-4, 0, 56], hR=fist(-.74, .12, 1.22, -.1, -1, .1), hL=fist(.44, -.54, 1.20), up=[10, 0])), (14, 'i', dict(root=[0, -.20, -.17, 16, 0, 20], sp=[9, 0, 10], ch=[12, -2, 28], hd=[-20, 0, -42], hR=fist(-.12, -.90, 1.18, .15, -1, -.1), hL=fist(.70, -.02, 1.02), fR=[-.25, .16, 0, 30, -20], fL=[.24, -.36, 0, 0, 12])), (18, 'o', dict(root=[0, -.20, -.18, 17, 0, 24], sp=[9, 0, 10], ch=[13, -2, 32], hd=[-20, 0, -48], hR=fist(-.02, -.84, 1.06, .25, -1, -.2), hL=fist(.72, .02, 1.0), fR=[-.25, .16, 0, 30, -20], fL=[.24, -.36, 0, 0, 12])), (30, 's', {})], g, 31), hit=14)
    P.add('go_attack2', play([(0, 's', {}), (9, 'o', dict(root=[0, .08, -.10, 0, 0, 32], sp=[0, 0, 12], ch=[0, -4, 30], hd=[-6, 0, -58], hL=fist(.84, .06, 1.20, .3, -1, .1), hR=fist(-.44, -.50, 1.16), up=[0, 10])), (14, 'i', dict(root=[0, -.18, -.16, 14, 0, -18], sp=[8, 0, -10], ch=[10, 2, -26], hd=[-18, 0, 42], hL=fist(.10, -.88, 1.08, -.3, -1, -.1), hR=fist(-.72, -.02, 1.02), fL=[.25, .14, 0, 30, 20], fR=[-.24, -.34, 0, 0, -12])), (18, 'o', dict(root=[0, -.18, -.16, 14, 0, -26], sp=[8, 0, -12], ch=[10, 4, -36], hd=[-18, 0, 56], hL=fist(-.16, -.76, 1.02, -.6, -1, -.1), hR=fist(-.72, .02, 1.0), fL=[.25, .14, 0, 30, 20], fR=[-.24, -.34, 0, 0, -12])), (30, 's', {})], g, 31), hit=14)
    hi = dict(root=[0, .08, .0, -8, 0, 0], sp=[-8, 0, 0], ch=[-14, 0, 0], hd=[4, 0, 0], hR=fist(-.30, -.12, 2.06, .3, -.4, 1), hL=fist(.30, -.12, 2.06, -.3, -.4, 1), eR=[-1, -.1, .2], eL=[1, -.1, .2], up=[12, 12]); lo = dict(root=[0, -.20, -.30, 24, 0, 0], sp=[14, 0, 0], ch=[18, 0, 0], hd=[-34, 0, 0], hR=fist(-.24, -.84, .52, 0, -1, -.6), hL=fist(.24, -.84, .52, 0, -1, -.6), fR=[-.27, .16, 0, 30, -20], fL=[.27, -.30, 0, 0, 16])
    P.add('go_slam', play([(0, 's', {}), (12, 'o', hi), (16, 'l', dict(hi, root=[0, .10, .01, -10, 0, 0])), (20, 'i', lo), (25, 'o', dict(lo, root=[0, -.20, -.32, 25, 0, 0])), (40, 's', {})], g, 41), hit=20)
    W0 = cl(P, 'go_idle'); mid = lambda a, b_: (J[a] + J[b_]) / 2; L = lambda v, s: V(s * v[0], *v[1:]); q = dict(hips=dict(c=(0, 0, 1.0), ax=(0, 0, 1), to=(0, .16, .20), yaw=80, tip=10, t=.05), spine=dict(c=(0, .0, 1.14), ax=(0, 0, 1), to=(.22, -.06, .16), yaw=30, t=.06), chest=dict(c=(0, .0, 1.38), ax=(0, 0, 1), to=(-.05, -.08, .33), yaw=-80, tip=24, t=.08, roll=75), head=dict(c=(0, -.12, 1.68), ax=(0, 0, 1), to=(.16, -.52, .20), R=rz(20) @ rx(-18) @ ry(14), t=.16, bounce=.10))
    for s, K in ((-1, 'R'), (1, 'L')):
        for n, a, b_, to, yw in (('arm', 'sh', 'el', (.52, .10, .14), 24), ('fore', 'el', 'wr', (.44, -.34, .13), -58), ('thigh', 'hip', 'kn', (.34, .40, .14), 62), ('shin', 'kn', 'an', (.52, .36, .10), 118)): q[n + K] = dict(c=L(mid(a, b_), s), ax=L(J[b_] - J[a], s), to=(s * to[0], to[1] + .05 * s, to[2]), yaw=s * yw + (180 if s < 0 else 0), t=.03 + .04 * (s > 0))
        q['hand' + K] = dict(c=L(J['grip'], s), ax=L(R.HDIR, s), to=(s * .74, -.30 - .10 * s, .15), yaw=s * 200, t=.05); q['foot' + K] = dict(c=L(V(.20, -.05, .06), s), ax=(0, -1, 0), to=(s * .30, .62 - .1 * s, .08), yaw=s * 80, t=.05)
    fr = []; W0i = {b_: np.linalg.inv(W0[b_]) for b_ in q}
    for H in heap(W0, q, 46, 5):
        W = dict(W0); W.update(H)
        for a, b_ in [('neck', 'chest'), ('shoulderR', 'chest'), ('shoulderL', 'chest'), ('gripR', 'handR'), ('gripL', 'handL'), ('weaponR', 'handR'), ('weaponL', 'handL'), ('toeR', 'footR'), ('toeL', 'footL')] + [(x + c, 'hips') for x in ('skirt', 'hem') for c in R.SK] + [(f'cape{i}', 'chest') for i in (1, 2, 3)]: W[a] = H[b_] @ W0i[b_] @ W0[a]
        fr.append(W)
    P.put('go_death', fr); return P
# ================================================================ the Bell Warden
WARJ = dict(shoulder=(.08, .01, 1.50), sh=(.262, .015, 1.500), el=(.452, .035, 1.185), wr=(.600, -.020, .880), neck=(0, -.02, 1.56), head=(0, -.055, 1.640), hip=(.120, 0, .965), kn=(.140, -.012, .535), an=(.150, .018, .105), ball=(.162, -.120, .025))
WARB = dict(TR=dict(bone=[(.84, .190, .110, .115), (.92, .196, .116, .120), (1.00, .194, .116, .120), (1.08, .176, .104, .112), (1.16, .178, .112, .116), (1.25, .210, .134, .138), (1.34, .232, .148, .155), (1.42, .236, .144, .160), (1.49, .210, .118, .148), (1.535, .140, .086, .116), (1.565, .080, .066, .080), (1.60, .062, .060, .066), (1.66, .058, .056, .060)]),
            AR=dict(bone=[(-.28, .034), (-.18, .060), (-.05, .074), (.15, .066), (.45, .050), (1.0, .050), (1.4, .044), (1.75, .040), (2.0, .038)]), LG=dict(bone=[(.99, .075), (.90, .070), (.65, .050), (.50, .060), (.34, .050), (.15, .044), (.10, .044)]))
def war_shop(): return headat(shop('warden', J=WARJ, builds=WARB, head=1.10, sub=[('HS = 1.22 ', 'HS = 1.40 '), ('return .165 + .135 * t, .125 + .150 * t', 'return .205 + .125 * t, .160 + .140 * t')], legs=[(.99, .107, .004), (.80, .121, -.004), (.60, .136, -.012), (.535, .140, -.012), (.46, .142, -.004), (.36, .145, .010), (.24, .149, .014), (.10, .150, .016)]))
LINKS = ['link1', 'link2', 'link3']; CHAIN = .46; BELLH = .62                     # the chain from the right fist to the bell: lengths in metres of a 2 m body; at rest it hangs straight down from the grip
def war_pool():
    S = war_shop(); R, J = S.R, S.J; hinge = J['head'] + V(0, -.008, .168) + .28 * V(0, .02, -.18); grip = R.sd('grip', -1); P = Pool('warden', S, dict(jaw=lambda W, p, f: W['head'] @ R.about(hinge, rx(float(p.get('jaw', [0])[0]))), link1=lambda W, p, f: I4, link2=lambda W, p, f: I4, link3=lambda W, p, f: I4, bell=lambda W, p, f: I4)); play = R.play
    n = len(LINKS); l = CHAIN / n; com = .34                                     # the bell's own middle hangs this far under the last link
    rest_ = []
    def ringer(poses, loop):
        """The bell on its chain: hangs, drags on the ground, and is thrown along `bd` when `bw` (0..1) says so."""
        def run(Ws):
            N = len(Ws); X, old = (None, None) if loop or not rest_ else ([x.copy() for x in rest_[0]], [x.copy() for x in rest_[0]]); rec = []
            order = list(range(N)) * 4 if loop else [0] * (2 if rest_ else 20) + list(range(N))                  # other moves begin with the bell where standing still left it
            for o_, f in enumerate(order):
                G = R.P3(Ws[f]['handR'], grip); d = norm(poses[f]['bd']); w = float(poses[f]['bw'][0]); L = [l] * n + [com]
                if X is None: X = [G - V(0, 0, 1) * sum(L[:i + 1]) for i in range(n + 1)]; old = [x.copy() for x in X]
                for _ in range(6):
                    nx = []
                    for i in range(n + 1): v = (X[i] - old[i]) * .955; old[i] = X[i].copy(); nx.append(X[i] + v + V(0, 0, -9.5) / (30 * 6) ** 2); tg = G + d * sum(L[:i + 1]); nx[i] = nx[i] * (1 - w * .35) + tg * w * .35
                    for _ in range(5):
                        a = G
                        for i in range(n + 1): nx[i] = a + norm(nx[i] - a) * L[i]; a = nx[i]
                        if nx[n][2] < .31: nx[n][2] = .31                      # the bell rests on the ground
                        for i in range(n - 1, -1, -1): nx[i] = nx[i + 1] + norm(nx[i] - nx[i + 1]) * L[i + 1]; nx[i][2] = max(nx[i][2], .03)
                    a = G
                    for i in range(n + 1): nx[i] = a + norm(nx[i] - a) * L[i]; a = nx[i]
                    X = nx
                if o_ >= len(order) - N: rec.append((G, [x.copy() for x in X]))
            if loop and not rest_: rest_.append(rec[0][1])
            for W, (G, X) in zip(Ws, rec):
                tops = [G] + X
                for i in range(n + 1):
                    rest = grip - V(0, 0, l * i); dd = norm(tops[i + 1] - tops[i]); Rt = R.frame(dd, W['hips'][:3, :3] @ V(0, 1, 0)) @ R.frame(V(0, 0, -1), V(0, 1, 0)).T; W[LINKS[i] if i < n else 'bell'] = R.M4(Rt, tops[i] - Rt @ rest)
            return Ws
        return run
    def put(name, poses, loop=False, **k): P.add(name, poses, loop=loop, after=ringer(poses, loop), **k)
    D = (0, 0, -1); b = dict(root=[0, .02, -.06, 8, 4, -10], sp=[8, 2, -3], ch=[12, 3, -6], hd=[-18, 4, 18], hR=[-.50, -.22, .98, -.1, -.6, -.5, 0], hL=[.44, -.34, 1.10, -.1, -1, .2, 0], eR=[-1, .5, .0], eL=[1, .5, .1], fR=[-.20, .08, 0, 0, -28], fL=[.20, -.20, 0, 0, 20], g=[0, .55], w=[0, 0], up=[0, 0], arr=[1, 1], jaw=[4], bd=D, bw=[0])
    def sway(p, t, c, s): p['hR'][1] += .03 * s; p['jaw'][0] = 4 + 4 * max(0, s)
    put('wa_idle', breathe(84, b, 1.5, 1.8, 6, sway), True)
    put('wa_walk', go(42, more(b, root=[0, 0, -.07, 7, 0, 0], hR=[-.50, -.08, 1.0, -.1, -.4, -.7, 0]), .40, .36, .62, .12, .034, 5, .8, -.075, wide=.16, roll=5, swing=.6), True, stride=.76 / .62)
    # the blow: round over the shoulder and down in front
    a1 = dict(root=[0, .10, -.05, -6, 0, -36], sp=[-4, 0, -12], ch=[-8, 5, -30], hd=[0, 0, 62], hR=[-.62, .16, 1.60, -.3, .8, .5, 0], hL=[.34, -.50, 1.30, -.2, -1, .3, 0], up=[12, 0], jaw=[18], bd=(-.35, .75, -.35), bw=[.7]); a2 = dict(a1, root=[0, .04, -.02, 0, 0, -18], ch=[-4, 3, -14], hR=[-.42, -.14, 2.02, 0, 0, 1, 0], bd=(-.05, .35, 1), bw=[1], jaw=[26])
    a3 = dict(root=[0, -.20, -.20, 18, 0, 10], sp=[11, 0, 6], ch=[16, -3, 14], hd=[-26, 0, -18], hR=[-.16, -.74, 1.16, .1, -1, -.3, 0], hL=[.52, .04, 1.04, .2, -1, .2, 0], fR=[-.20, .20, 0, 34, -20], fL=[.20, -.42, 0, 0, 10], jaw=[10], bd=(.05, -1, -.95), bw=[1])
    put('wa_attack', play([(0, 's', {}), (14, 's', a1), (21, 'i', a2), (27, 'l', a3), (31, 'o', dict(a3, root=[0, -.20, -.22, 19, 0, 12], hR=[-.12, -.66, .98, .1, -1, -.5, 0], bd=(.05, -.7, -1), bw=[.5])), (37, 's', dict(a3, root=[0, -.16, -.20, 17, 0, 10], hR=[-.16, -.56, .98, .1, -1, -.5, 0], bw=[0])), (54, 's', {})], b, 55), hit=27)
    c1 = dict(root=[0, .08, -.08, 2, 0, 28], sp=[2, 0, 12], ch=[4, 0, 32], hd=[-10, 0, -50], hR=[.18, -.40, 1.28, 1, .2, 0, 0], eR=[-.4, -.3, -.5], hL=[.56, .06, 1.16, .2, -1, .2, 0], bd=(1, .15, -.25), bw=[.8], jaw=[14]); c2 = dict(root=[0, -.14, -.14, 10, 0, -6], sp=[6, 0, -4], ch=[9, 2, -8], hd=[-16, 0, 14], hR=[-.24, -.72, 1.22, -.1, -1, 0, 0], hL=[.50, .0, 1.10, .2, -1, .2, 0], bd=(.1, -1, -.22), bw=[1], jaw=[20], fR=[-.20, .14, 0, 26, -20], fL=[.20, -.36, 0, 0, 10])
    put('wa_attack2', play([(0, 's', {}), (18, 's', c1), (27, 'i', c2), (32, 'l', dict(c2, root=[0, -.14, -.13, 8, 0, -30], sp=[4, 0, -14], ch=[6, 4, -38], hd=[-12, 0, 60], hR=[-.72, -.10, 1.24, -1, .1, 0, 0], bd=(-1, -.05, -.25), bw=[1])), (38, 'o', dict(c2, root=[0, -.10, -.12, 6, 0, -30], sp=[4, 0, -12], ch=[6, 4, -30], hd=[-12, 0, 52], hR=[-.68, .02, 1.12, -1, .3, -.3, 0], bd=(-.7, .5, -.8), bw=[.3])), (54, 's', {})], b, 55), hit=27)
    # slam: both hands on the chain, the bell straight overhead, then down
    s1 = dict(root=[0, .10, -.20, 10, 0, -6], sp=[8, 0, 0], ch=[8, 0, -4], hd=[-16, 0, 8], hR=[-.20, -.34, 1.04, 0, -1, -.4, 0], hL=[.12, -.38, 1.14, 0, -1, -.3, 0], bd=(0, -.3, -1), bw=[.3], g=[0, .1]); s2 = dict(root=[0, .08, .03, -10, 0, 0], sp=[-9, 0, 0], ch=[-16, 0, 0], hd=[8, 0, 0], hR=[-.12, -.10, 2.10, 0, .3, 1, 0], hL=[.10, -.20, 2.00, 0, .3, 1, 0], eR=[-1, -.1, .2], eL=[1, -.1, .2], up=[14, 14], jaw=[28], bd=(0, .25, 1), bw=[1], g=[0, .1])
    s3 = dict(root=[0, -.22, -.30, 26, 0, 0], sp=[15, 0, 0], ch=[20, 0, 0], hd=[-40, 0, 0], hR=[-.10, -.86, .92, 0, -1, -.4, 0], hL=[.10, -.78, 1.00, 0, -1, -.4, 0], fR=[-.24, .18, 0, 32, -20], fL=[.24, -.36, 0, 0, 14], bd=(0, -1, -1.0), bw=[1], g=[0, .1], jaw=[8])
    put('wa_slam', play([(0, 's', {}), (9, 's', s1), (20, 's', s2), (25, 'l', dict(s2, root=[0, .10, .04, -12, 0, 0], bd=(0, .45, 1))), (30, 'i', s3), (35, 'o', dict(s3, root=[0, -.22, -.33, 27, 0, 0], bw=[.4])), (42, 's', dict(s3, root=[0, -.20, -.31, 25, 0, 0], bw=[0])), (60, 's', {})], b, 61), hit=30)
    # sweep: all the way round
    fr = play([(0, 's', {}), (14, 's', dict(c1, root=[0, .04, -.16, 6, 0, 30], hR=[.24, -.34, 1.10, 1, .3, 0, 0], bd=(1, .5, -.3))), (22, 's', dict(c1, root=[0, .04, -.18, 7, 0, 32], hR=[.26, -.32, 1.10, 1, .4, 0, 0], bd=(1, .6, -.3), bw=[1]))], b, 23)
    for f in range(23, 39):
        t = (f - 22) / 16; e = t * t * (3 - 2 * t) * .4 + .6 * t; yaw = 60 - 420 * e; q = {k: np.array(v, float) for k, v in b.items()}; q.update(root=np.array([0, -.04, -.17, 7, 0, 0.]), sp=np.array([3, 0, 0.]), ch=np.array([5, 0, -12.]), hd=np.array([-12, 0, 10.]), hR=np.array([-.40, -.62, 1.14, -.3, -1, 0, 0]), hL=np.array([.62, .06, 1.24, .3, -1, .2, 0]), bd=rz(yaw + 20) @ V(0, -1, -.14), bw=np.array([1.]), jaw=np.array([26.])); q['whirl'] = np.array([yaw - 40]); q['fR'] = np.array([-.22, .12, 0, 14, -28.]); q['fL'] = np.array([.22, -.24, 0, 0, 20.]); k = float(smooth(f, 22, 25)) if f < 26 else 1.
        fr.append({a: (fr[22][a] * (1 - k) + q[a] * k if a in fr[22] else q[a]) for a in q})
    last = {a: v for a, v in fr[-1].items() if a != 'whirl'}; tail = play([(0, 's', {a: v for a, v in last.items()}), (6, 'o', dict(root=[0, 0, -.12, 9, 0, -20], hR=[-.66, -.10, 1.10, -1, 0, -.4, 0], bd=(-.9, .0, -.8), bw=[.4])), (17, 's', {})], b, 18)[1:]; fr += tail
    def whirl(ps):
        ring_ = ringer(ps, False)
        def run(Ws):
            for W, p in zip(Ws, ps):
                if 'whirl' in p: T = R.about((0, 0, 0), rz(float(p['whirl'][0] - 20))); [W.__setitem__(k, T @ M) for k, M in list(W.items()) if k not in LINKS + ['bell']]
            return ring_(Ws)
        return run
    P.add('wa_sweep', fr, hit=30, after=whirl(fr))
    # toll: holds the bell up high and strikes it with the other fist
    t1 = dict(root=[0, .02, -.02, -2, 0, -18], sp=[-3, 0, -6], ch=[-5, 4, -16], hd=[-10, 0, 26], hR=[-.44, -.44, 2.02, -.1, -.3, 1, 0], eR=[-1, -.1, -.2], hL=[.50, .02, 1.50, .2, -.6, .6, 0], eL=[1, .6, .2], up=[14, 4], jaw=[16], bd=D, bw=[.3], g=[0, 0], fR=[-.22, .04, 0, 0, -28], fL=[.22, -.20, 0, 0, 20]); t2 = dict(t1, root=[0, -.06, -.04, 4, 0, 14], sp=[0, 0, 6], ch=[0, 2, 14], hd=[-20, 0, -14], hL=[-.06, -.62, 1.36, -1, -.5, .1, 0], eL=[.8, .1, .3], jaw=[34]); t3 = dict(t1, root=[0, .04, .01, -7, 0, 0], sp=[-6, 0, 0], ch=[-12, 0, -4], hd=[-16, 0, 6], hL=[.58, -.18, 1.84, .5, -.4, .8, 0], eL=[1, .1, -.2], g=[0, 1], jaw=[40], bd=(.25, -.2, -1), bw=[.2])
    put('wa_toll', play([(0, 's', {}), (16, 's', t1), (24, 'o', dict(t1, hL=[.60, .14, 1.56, .3, -.5, .6, 0], ch=[-5, 4, -8])), (30, 'i', t2), (35, 'o', dict(t3, bd=(-.5, .2, -1), bw=[.5])), (44, 's', t3), (52, 'l', dict(t3, jaw=[36])), (64, 's', {})], b, 65), hit=30, src='bell')
    r1 = dict(root=[0, -.04, -.16, 18, 0, 0], sp=[12, 0, 0], ch=[20, 0, 0], hd=[6, 0, 0], hR=[-.46, -.40, .96, 0, -1, -.2, 0], hL=[.40, -.44, 1.00, 0, -1, .2, 0], jaw=[0]); r2 = dict(root=[0, .04, -.05, -8, 0, 0], sp=[-9, 0, 0], ch=[-18, 0, 0], hd=[-22, 0, 0], hR=[-.84, -.16, 1.28, -.6, -.6, .4, 0], hL=[.86, -.18, 1.50, .6, -.6, .6, 0], eR=[-.6, .5, -.3], eL=[.6, .5, -.3], g=[0, 1], jaw=[42], up=[10, 10], fR=[-.25, .06, 0, 0, -30], fL=[.25, -.16, 0, 0, 26])
    ro = play([(0, 's', {}), (12, 's', r1), (20, 'o', r2), (44, 'l', dict(r2, root=[0, .05, -.04, -9, 0, 0])), (62, 's', {})], b, 63)
    for f in range(20, 46): k = sin(pi * (f - 20) / 25); ro[f]['hd'][2] += 5 * sin(f * 2.1) * k; ro[f]['jaw'][0] += 4 * sin(f * 2.9) * k; ro[f]['ch'][0] += 1.2 * sin(f * 2.5) * k
    put('wa_roar', ro, hit=20, src='head')
    # the end: to the knees, the light goes, then it comes apart; the bell falls last and lies on its side
    k1 = dict(root=[0, .0, -.44, 10, 3, 4], sp=[12, 0, 0], ch=[18, 2, 4], hd=[14, 8, 4], hR=[-.48, -.34, .86, 0, -1, -.3, 0], hL=[.34, -.44, .84, 0, -1, -.4, 0], g=[0, .6], fR=[-.17, .44, .03, 64, -8], fL=[.17, .40, .03, 64, 8], jaw=[20]); k0 = dict(root=[0, .10, -.05, -10, 4, 8], sp=[-7, 0, 0], ch=[-14, 4, 6], hd=[-12, 10, 4], hR=[-.66, -.16, 1.20, -.4, -.8, .4, 0], hL=[.64, -.20, 1.50, .4, -.8, .5, 0], jaw=[38], g=[0, 1])
    ps = play([(0, 's', {}), (10, 'o', k0), (18, 'l', dict(k0, root=[0, .11, -.06, -11, 5, 8])), (30, 'i', k1), (44, 's', dict(k1, root=[0, .0, -.46, 16, 4, 4], hd=[30, 10, 6], ch=[24, 2, 4]))], b, 45); Ws = [P.pose(p) for p in ps]; R.cloth(Ws, False, False); Ws = ringer(ps, False)(Ws); W0 = Ws[-1]; mid = lambda a, b_: (J[a] + J[b_]) / 2; L = lambda v, s: V(s * v[0], *v[1:]); bc = grip - V(0, 0, CHAIN + .34)
    q = dict(hips=dict(c=(0, 0, 1.), ax=(0, 0, 1), to=(0, .22, .13), yaw=95, tip=14, t=.06), spine=dict(c=(0, .05, 1.17), ax=(0, 0, 1), to=(.20, .02, .08), yaw=30, t=.04), chest=dict(c=(0, .02, 1.38), ax=(0, 0, 1), to=(-.02, -.12, .22), yaw=-84, tip=20, t=.06, roll=80), head=dict(c=(0, -.06, 1.79), ax=(0, 0, 1), to=(.20, -.56, .15), R=rz(26) @ rx(-16) @ ry(16), t=.20, bounce=.10), jaw=dict(c=(0, -.11, 1.67), ax=(0, -1, 0), to=(.44, -.50, .05), yaw=-60, t=.24, roll=200), bell=dict(c=bc, ax=(0, 0, 1), to=(-.58, -.46, .30), yaw=215, tip=-12, t=.10, bounce=.05))
    for s, K in ((-1, 'R'), (1, 'L')):
        for n_, a, b_, to, yw in (('arm', 'sh', 'el', (.44, .06, .08), 20), ('fore', 'el', 'wr', (.40, -.26, .07), -60), ('thigh', 'hip', 'kn', (.26, .34, .09), 66), ('shin', 'kn', 'an', (.38, .18, .07), 116)): q[n_ + K] = dict(c=L(mid(a, b_), s), ax=L(J[b_] - J[a], s), to=(s * to[0], to[1] + .04 * s, to[2]), yaw=s * yw + (180 if s < 0 else 0), t=.02 + .05 * (s > 0))
        q['hand' + K] = dict(c=L(J['grip'], s), ax=L(R.HDIR, s), to=(s * .56, -.26 - .06 * s, .06), yaw=s * 200 if s > 0 else -40, t=.04); q['foot' + K] = dict(c=L(V(.16, -.05, .05), s), ax=(0, -1, 0), to=(s * .34, .54 - .1 * s, .05), yaw=s * 80, t=.03)
    for i, k in enumerate(LINKS): q[k] = dict(c=grip - V(0, 0, l * (i + .5)), ax=(0, 0, 1), to=(-.34 - .07 * i, -.46 + .09 * (i % 2), .035), yaw=30 + 70 * i, t=.05)
    W0i = {b_: np.linalg.inv(W0[b_]) for b_ in q}
    for f, H in enumerate(heap(W0, q, 50, 5)[1:]):
        W = dict(W0); W.update(H); k = float(smooth(f, 5, 20))
        for a, b_ in [('neck', 'chest'), ('shoulderR', 'chest'), ('shoulderL', 'chest'), ('gripR', 'handR'), ('gripL', 'handL'), ('weaponR', 'handR'), ('weaponL', 'handL'), ('toeR', 'footR'), ('toeL', 'footL')]: W[a] = H[b_] @ W0i[b_] @ W0[a]
        z = (H['hips'] @ np.append((0, 0, 1.0), 1))[:3]
        for c in R.SK:
            a = math.radians(R.SKA[c])
            for pre, l0 in (('skirt', R.SKTOP), ('hem', R.SKMID)): M0 = H['hips'] @ W0i['hips'] @ W0[pre + c]; A = R.skp(c, l0); d = V(sin(a), -cos(a), 0); tgt = V(z[0], z[1], 0) + d * (.14 if pre == 'skirt' else .34) + V(0, 0, .07 if pre == 'skirt' else .03); rot = np.stack([V(cos(a), sin(a), 0), d * .6, V(0, 0, 1) * .12], 1) @ np.stack([V(cos(a), sin(a), 0), V(0, 0, -1), d], 1).T; W[pre + c] = M0 * (1 - k) + R.M4(rot, tgt - rot @ A) * k
        z = (H['chest'] @ np.append((0, 0, 1.38), 1))[:3]
        for i, nm in enumerate(('cape1', 'cape2', 'cape3')): M0 = H['chest'] @ W0i['chest'] @ W0[nm]; A = R.CAPE[i]; rot = np.stack([V(1, 0, 0), V(0, 0, .12), V(0, -.8, .0)], 1); tgt = V(z[0], .0 + .30 * i, .24 - .09 * i); W[nm] = M0 * (1 - k) + R.M4(rot, tgt - rot @ A) * k
        Ws.append(W)
    P.put('wa_death', Ws); return P
def late(fn, mod='foes_moves'):
    def go_(): import importlib; return getattr(importlib.import_module(mod), fn)()
    return go_
SHOPS = dict(big=big_shop, warden=war_shop, dead=late('shop_man', 'foes_fen'), bones=lambda: shop('bone', builds=BONEB))
POOLS = dict(big=big_pool, warden=war_pool, bones=bones_pool, dead=late('fen_pool', 'foes_fen_moves'))
import foes_beasts as BE
SHOPS.update(rat=BE.rat_shop, hound=BE.hound_shop, crow=BE.crow_shop, bear=BE.bear_shop); POOLS.update(rat=BE.rat_pool, hound=BE.hound_pool, crow=BE.crow_pool, bear=BE.bear_pool)
import foes_machines as MA
SHOPS.update(turret=MA.turret_shop, cannon=MA.cannon_shop, coil=MA.coil_shop); POOLS.update(turret=MA.turret_pool, cannon=MA.cannon_pool, coil=MA.coil_pool)
SHOPS.update(robes=lambda: shop('bone', builds=BONEB), shade=lambda: shop('man'), bloat=late('bloat_shop')); POOLS.update(robes=late('robes_pool'), shade=late('shade_pool'), bloat=late('bloat_pool'))
for _n in ('merc', 'folk', 'kid'): SHOPS[_n] = late(_n + '_shop', 'foes_town'); POOLS[_n] = late(_n + '_pool', 'foes_town')
for _n in ('leech', 'toad', 'wisp', 'midges'): SHOPS[_n] = late(_n + '_shop', 'foes_fenbeasts'); POOLS[_n] = late(_n + '_pool', 'foes_fenbeasts')
POOLS['folk'] = late('folk_pool', 'foes_fenfolk')
SHOPS['ferry'] = late('ferry_shop', 'foes_ferryman'); POOLS['ferry'] = late('ferry_pool', 'foes_ferryman')
def pick(pre, *names, **more_): return {**{n: f'{pre}_{n}' for n in names}, **more_}
RIGS = dict(ferrywoman=('folk', pick('fw', 'idle', 'talk', 'walk')), ferryman=('ferry', pick('fe', 'idle', 'walk', 'attack', 'attack2', 'sweep', 'slam', 'anchor', 'flood', 'toll', 'roar', 'hit', 'wake', 'death')),
            spearer=('dead', pick('sf', 'idle', 'walk', 'run', 'shoot', 'death', attack='sf_shoot')), sedgewitch=('dead', pick('sw', 'idle', 'walk', 'cast', 'cast2', 'death', attack='sw_cast')), diver=('dead', pick('dv', 'idle', 'walk', 'attack', 'attack2', 'death')),
            leech=('leech', pick('le', 'idle', 'walk', 'run', 'attack', 'attack2', 'death')), toad=('toad', pick('td', 'idle', 'walk', 'run', 'attack', 'attack2', 'leap', 'death')), wisp=('wisp', pick('ws2', 'idle', 'walk', 'run', 'cast', 'blink', 'death', attack='ws2_cast')), midges=('midges', pick('mi', 'idle', 'walk', 'run', 'attack', 'attack2', 'death')),
            **{r: (r, pick(p, 'idle', 'walk', 'attack', 'death')) for r, p in (('turret', 'tu'), ('cannon', 'cn'), ('coil', 'co'))}, mguard=('merc', pick('mg', 'idle', 'walk', 'run', 'attack', 'attack2', 'death')), marcher=('merc', pick('ma', 'idle', 'walk', 'run', 'shoot', 'death', attack='ma_shoot')), mhealer=('merc', pick('mh', 'idle', 'walk', 'run', 'cast', 'death', attack='mh_cast')), child=('kid', pick('kd', 'idle', 'talk', 'walk', 'run')),
            reeve=('folk', pick('rv', 'idle', 'talk', 'walk')), smith=('folk', pick('sm', 'idle', 'talk', 'walk')), merchant=('folk', pick('mr', 'idle', 'talk', 'walk')), captain=('folk', pick('cp', 'idle', 'talk', 'walk')), keeper=('folk', pick('kp', 'idle', 'talk', 'walk')), sister=('folk', pick('si', 'idle', 'talk', 'walk')), folk1=('folk', pick('fa', 'idle', 'talk', 'walk')), folk2=('folk', pick('fb', 'idle', 'talk', 'walk')),
            monk=('robes', pick('mk', 'idle', 'walk', 'cast', 'death', attack='mk_cast')), priest=('robes', pick('pr', 'idle', 'walk', 'cast', 'death', attack='pr_cast')), shade=('shade', pick('ws', 'idle', 'walk', 'run', 'attack', 'attack2', 'death')), bloater=('bloat', pick('bl', 'idle', 'walk', 'attack', 'death', attack2='bl_attack')),
            rat=('rat', pick('rt', 'idle', 'walk', 'run', 'attack', 'death', attack2='rt_attack')), hound=('hound', pick('hn', 'idle', 'walk', 'run', 'attack', 'attack2', 'death')), crow=('crow', pick('cr', 'idle', 'walk', 'run', 'attack', 'death', attack2='cr_attack')), bear=('bear', pick('be', 'idle', 'walk', 'run', 'attack', 'attack2', 'slam', 'roar', 'death')),
            brute=('big', pick('gr', 'idle', 'walk', 'attack', 'slam', 'death', attack2='gr_slam')), golem=('big', pick('go', 'idle', 'walk', 'attack', 'attack2', 'slam', 'death')), warden=('warden', pick('wa', 'idle', 'walk', 'attack', 'attack2', 'slam', 'sweep', 'toll', 'roar', 'death')),
            drowned=('dead', pick('wr', 'idle', 'walk', 'attack', 'attack2', 'death', rise='dr_rise')), wretch=('dead', pick('wr', 'idle', 'walk', 'attack', 'attack2', 'death')), skeleton=('bones', pick('sk', 'idle', 'walk', 'run', 'attack', 'attack2', 'death')), servant=('bones', pick('sv', 'idle', 'walk', 'run', 'attack', 'attack2', 'death')), archer=('bones', pick('sa', 'idle', 'walk', 'run', 'shoot', 'death', attack='sa_shoot')),
            servantbow=('bones', pick('va', 'idle', 'walk', 'run', 'shoot', 'death', attack='va_shoot')), guard=('bones', pick('gd', 'idle', 'walk', 'attack', 'attack2', 'death')))
if PACK == 'foes3': import foes3_cast; foes3_cast.rigs(globals())                                    # act 3: its own skeletons and moves, nobody else's
def work(name):
    P = POOLS[name](); os.makedirs(CACHE, exist_ok=True); pickle.dump(dict(bones=P.bones, clips=P.clips), open(os.path.join(CACHE, name + '.pkl'), 'wb')); return name
_c = {}
def load(pool):
    f = os.path.join(CACHE, pool + '.pkl'); k = (f, os.path.getmtime(f))
    if k not in _c: _c[k] = pickle.load(open(f, 'rb'))
    return _c[k]
Cv = np.array([[1, 0, 0, 0], [0, 0, 1, 0], [0, -1, 0, 0], [0, 0, 0, 1]], float)
ALWAYS = ['hips', 'chest', 'head', 'handR', 'handL', 'weaponR', 'weaponL']
def write(used=None):
    """used: pool -> set of bone names some model needs. Returns pool -> list of the bones kept."""
    js, data, at, keep = {}, [], 0, {}
    for pool in sorted({p for p, _ in RIGS.values()}):
        if not os.path.exists(os.path.join(CACHE, pool + '.pkl')): continue
        D = load(pool); kb = [b for b in D['bones'] if used is None or pool in MA._POOLS or b in used.get(pool, ()) or b in ALWAYS]; keep[pool] = kb; ix = [D['bones'].index(b) for b in kb]; start, st = 0, {}; want = {c for p, m in RIGS.values() if p == pool for c in m.values()}
        for n, (e, M) in D['clips'].items():
            if n not in want: continue
            st[n] = dict(start=start, **e); start += e['frames']; X = np.einsum('ij,fbjk,kl->fbil', Cv, M[:, ix].astype(float), Cv.T)[:, :, :3]; data.append(X.reshape(-1))
        for r, (p, m) in RIGS.items():
            if p == pool: js[r] = dict(bones=kb, fps=FPS, clips={a: st[c] for a, c in m.items()}, frames=start, offset=at)
        at += start * len(kb) * 12
    np.concatenate(data).astype('<f4').tofile(os.path.join(OUT, PACK + '-rigs.bin')); s = json.dumps(js, separators=(',', ':')).replace('},"', '},\n"'); open(os.path.join(OUT, PACK + '-rigs.json'), 'w', newline='\n').write(s + '\n'); print(f'{PACK}-rigs: {len(js)} rigs, {at * 4 // 1024} KB, ' + ', '.join(f'{p} {len(k)} bones' for p, k in keep.items())); return keep
def main(names):
    from concurrent.futures import ProcessPoolExecutor
    with ProcessPoolExecutor(6) as ex: list(ex.map(work, [n for n in POOLS if not names or n in names]))
if __name__ == '__main__': sys.dont_write_bytecode = True; main(sys.argv[1:]); print('now run foes_pack.py')
