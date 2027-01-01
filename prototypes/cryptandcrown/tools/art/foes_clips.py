"""Moves of everybody in foes.glb, written like champion.clips: key poses in metres for a 2 m person.

A pool = one skeleton with all moves made for it. Several rigs of rigs.json can share a pool, each picking its own moves (RIGS at the end of foes_rigs.py).
"""
import math
import numpy as np
from hk_math import V, norm, rx, ry, rz
from form import smooth
sin, cos, pi = math.sin, math.cos, math.pi
def arr(d): return {k: np.array(v, float) for k, v in d.items()}
def more(p, **k): q = dict(p); q.update(k); return q
def add(p, **k):
    for a, v in k.items(): p[a] = p[a] + np.array(v, float)
    return p

def gait(ph, back, front, stance, lift, toe, heel):
    ph %= 1
    if ph < stance: t = ph / stance; e = max(0, (t - .55) / .45); return -front + (front + back) * t, 0, toe * e * e * (3 - 2 * e) + heel * max(0, 1 - t / .22)
    t = (ph - stance) / (1 - stance); e = t * t * (3 - 2 * t); return back - (front + back) * e, lift * sin(pi * min(1, t * 1.05) ** .8) if t < .95 else 0, (toe + .55 * toe * sin(pi * min(1, t * 1.6))) * (1 - e) ** 1.3 + heel * e ** 2
def go(n, base, back, front, st, lift, bob=.02, lean=3, sway=.7, drop=-.045, toe=48, heel=-16, wide=.11, roll=2.5, swing=1., lag=.5, liftL=None, toeL=None, fix=None, headup=1.1):
    """A walk or run on top of a base pose: hands keep the base's place and swing a little. Right foot lands at 0."""
    fr = []
    for f in range(n):
        ph = f / n; p = arr(base); c, s = cos(2 * pi * ph), sin(2 * pi * ph)
        for S, o, x, lf, te in (('R', 0, -1, lift, toe), ('L', lag, 1, lift if liftL is None else liftL, toe if toeL is None else toeL)): y, z, a = gait(ph + o, back, front, st, lf, te, heel); p['f' + S][:] = [x * wide, y - .04, z, a, x * 6]
        b = cos(4 * pi * (ph - .13)); p['root'][:3] = [-.016 * sin(2 * pi * (ph + .02)) * (wide / .11), base['root'][1] - .02, drop - bob * b]; add(p, root=[0, 0, 0, lean, roll * s, 9 * c * sway], sp=[lean * .35, -roll * .6 * s, -6 * c * sway], ch=[lean * .5 + 2 * b, -roll * .6 * s, -12 * c * sway], hd=[-lean * headup - 1.2 * b, .8 * s, 9 * c * sway])
        p['root'][5] = 9 * c * sway; add(p, hR=[0, .15 * swing * c, .02 * abs(c) * swing, 0, 0, 0, 0], hL=[0, -.15 * swing * c, .02 * abs(c) * swing, 0, 0, 0, 0])
        if fix: fix(p, ph, c, s)
        fr.append(p)
    return fr
def breathe(n, base, k=1., sway=1., head=5, fix=None):
    fr = []
    for f in range(n):
        a = 2 * pi * f / n; s = sin(a); p = arr(base); add(p, root=[.012 * sway * s, 0, -.004 + .004 * k * cos(2 * a), 0, 1.2 * sway * s, 0], sp=[.8 * k * s, 0, 0], ch=[-1.6 * k * s, -1.6 * sway * s, 0], hd=[1.3 * k * s, 0, head * sin(a + .6)], up=[1.6 * s * k] * 2)
        for h in ('hR', 'hL'): p[h][2] += .008 * sin(a - .7)
        if fix: fix(p, f / n, cos(a), s)
        fr.append(p)
    return fr

# ---------------------------------------------------------------- falling to pieces
def slerp(A, B, t):
    """Turn A into B (3 x 3)."""
    D = A.T @ B; w = math.acos(max(-1, min(1, (np.trace(D) - 1) / 2)))
    if w < 1e-4: return A
    if w > pi - 1e-3: k = norm(V(1, .2, .1))
    else: k = V(D[2, 1] - D[1, 2], D[0, 2] - D[2, 0], D[1, 0] - D[0, 1]) / (2 * sin(w))
    K = np.array([[0, -k[2], k[1]], [k[2], 0, -k[0]], [-k[1], k[0], 0]]); a = w * t; return A @ (np.eye(3) + sin(a) * K + (1 - cos(a)) * K @ K)
def heap(W0, parts, frames, seed=1, g=9.5, scale=1.):
    """Everything lets go and drops. parts: bone -> dict(c = middle at rest, ax = its long axis at rest, to = (x, y, z) where the middle ends, yaw, tip = how far from lying flat, t = when it lets go, roll).
    Returns one dict of matrices per frame for those bones."""
    r = np.random.default_rng(seed); out = [dict() for _ in range(frames)]
    for b, q in parts.items():
        M = W0[b]; c = V(*q['c']); p0 = (M @ np.append(c, 1))[:3]; R0 = M[:3, :3]; ax = norm(V(*q['ax'])); to = V(*q['to']); yaw = math.radians(q.get('yaw', 0)); tip = math.radians(q.get('tip', 0)); d = V(cos(yaw) * cos(tip), sin(yaw) * cos(tip), sin(tip)); x = norm(np.cross(ax, V(.3, .5, .81))); y = np.cross(ax, x); F0 = np.stack([ax, x, y], 1); u = norm(np.cross(d, V(0, 0, 1))) if abs(d[2]) < .95 else V(1, 0, 0); ro = math.radians(q.get('roll', 0)); w = np.cross(d, u); F1 = np.stack([d, u * cos(ro) + w * sin(ro), np.cross(d, u * cos(ro) + w * sin(ro))], 1); R1 = F1 @ F0.T
        if 'R' in q: R1 = q['R']
        t0 = q.get('t', 0); fall = max(.08, math.sqrt(2 * max(.01, p0[2] - to[2] + .03) / (g * scale))); bn = q.get('bounce', .05)
        for f in range(frames):
            t = f / 30 - t0
            if t <= 0: P, R = p0, R0
            else:
                k = min(1, t / fall); z = max(to[2], p0[2] - .5 * g * scale * t * t) if k < 1 else to[2]; h = (t - fall) / .16; z += bn * 4 * h * (1 - h) if 0 < h < 1 else 0; kk = min(1, t / (fall + .14)); e = kk * (2 - kk); P = V(p0[0] + (to[0] - p0[0]) * e, p0[1] + (to[1] - p0[1]) * e, z); R = slerp(R0, R1, smooth(kk, 0, 1) * .25 + .75 * kk)
            m = np.eye(4); m[:3, :3] = R; m[:3, 3] = P - R @ c; out[f][b] = m
    return out
