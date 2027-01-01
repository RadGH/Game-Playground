"""Skeletons and clips. Pure numpy: python tools/art/rigs.py  writes assets/models/rigs.json and rigs.bin.

A clip is a list of key poses. Hands and feet are placed by position ("the hand goes here, the blade points there")
and the elbows and knees are worked out, so feet stay planted and swings are easy to write.
All numbers in poses are for a 1.8 m person; bigger rigs stretch them to their own arm and leg length.
Pose angles: lean = forward, tilt = to the right side, turn = + brings the right shoulder forward. Blender axes (facing -Y, right hand at -X).
"""
import json, math, os
import numpy as np
from kitmath import V, norm, rx, ry, rz

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, '../../assets/models'))
FPS = 15

def M4(R=np.eye(3), t=(0, 0, 0)):
    m = np.eye(4); m[:3, :3] = R; m[:3, 3] = t; return m
def about(p, R, loc=(0, 0, 0)):
    p = V(*p); return M4(R, p - R @ p + V(*loc))
def eul(lean=0, tilt=0, turn=0): return rz(turn) @ ry(-tilt) @ rx(lean)
def arc(d):
    """Shortest turn that takes 'forward' (0,-1,0) to d."""
    a, b = V(0, -1, 0), norm(d); v = np.cross(a, b); c = a @ b
    if c < -.9999: return rz(180)
    K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]]); return np.eye(3) + K + K @ K / (1 + c)
def roll(d, deg):
    k = norm(d); K = np.array([[0, -k[2], k[1]], [k[2], 0, -k[0]], [-k[1], k[0], 0]]); a = math.radians(deg)
    return np.eye(3) + math.sin(a) * K + (1 - math.cos(a)) * K @ K
def frame(d, pole):
    d = norm(d); p = np.asarray(pole, float) - (np.asarray(pole, float) @ d) * d
    if np.linalg.norm(p) < 1e-3: p = V(0, 0, 1) - d[2] * d + V(1e-3, 0, 0)
    p = norm(p); return np.stack([d, p, np.cross(d, p)], 1)

def two_bone(rest, target, pole, pole0):
    """rest = (top, mid, end) rest points; bends towards pole. Returns the two world turns and joint places."""
    a, b, c = (V(*p) for p in rest); l1, l2 = np.linalg.norm(b - a), np.linalg.norm(c - b)
    return lambda top: _tb(a, b, c, l1, l2, V(*top), V(*target), V(*pole), V(*pole0))
def _tb(a, b, c, l1, l2, top, tgt, pole, pole0):
    d = tgt - top; L = np.linalg.norm(d); L2 = min(max(L, abs(l1 - l2) + .02), (l1 + l2) * .998); d = norm(d); tgt = top + d * L2
    p = pole - (pole @ d) * d
    p = norm(p) if np.linalg.norm(p) > 1e-3 else norm(np.cross(d, V(1, .1, 0)))
    x = (l1 * l1 - l2 * l2 + L2 * L2) / (2 * L2); h = math.sqrt(max(0, l1 * l1 - x * x)); mid = top + d * x + p * h
    A = frame(mid - top, p) @ frame(b - a, pole0).T; B = frame(tgt - mid, p) @ frame(c - b, pole0).T
    return M4(A, top - A @ a), M4(B, mid - B @ b), tgt

# ---------------------------------------------------------------- key poses to frames

EASE = {'s': lambda t: t * t * (3 - 2 * t), 'l': lambda t: t, 'i': lambda t: t * t, 'o': lambda t: 1 - (1 - t) ** 2}
def play(keys, base, frames, loop=False):
    """keys: (frame, ease into this key, {changes to the base pose}). Every key is the base pose plus its own changes."""
    full = []
    for k in keys:
        p = {a: np.array(b, float) for a, b in base.items()}; p.update({a: np.array(b, float) for a, b in k[2].items()}); full.append((k[0], k[1], p))
    out = []
    for f in range(frames):
        i = max(j for j in range(len(full)) if full[j][0] <= f) if full[0][0] <= f else 0
        j = min(i + 1, len(full) - 1); (f0, _, a), (f1, e, b) = full[i], full[j]
        t = EASE[e]((f - f0) / (f1 - f0)) if f1 > f0 else 0
        out.append({k: a[k] * (1 - t) + b[k] * t for k in a})
    return out

# ---------------------------------------------------------------- people

HB = ['hips', 'chest', 'head', 'armR', 'foreR', 'weaponR', 'armL', 'foreL', 'weaponL', 'thighR', 'shinR', 'footR', 'thighL', 'shinL', 'footL', 'back']
HUMAN = dict(hips=(0, 0, .74), chest=(0, .01, .82), head=(0, -.01, 1.30), sh=(.31, .01, 1.17), el=(.37, .03, .91), ha=(.39, -.01, .65),
             hip=(.13, 0, .70), kn=(.145, -.012, .40), an=(.15, .01, .10), back=(0, .17, 1.20))
def scaled(P, k): return {a: tuple(v * k for v in b) for a, b in P.items()}
HERO = scaled(HUMAN, 2.1 / 1.8)
BRUTE = dict(hips=(0, .06, .92), chest=(0, .05, 1.02), head=(0, -.24, 1.66), sh=(.50, -.04, 1.58), el=(.62, .04, 1.19), ha=(.64, -.06, .76),
             hip=(.22, .05, .84), kn=(.25, .02, .48), an=(.26, .05, .13), back=(0, .24, 1.62))
WARLORD = scaled(BRUTE, 1.18)

GUARD = dict(root=[0, 0, -.02, 0, 0, -8], chest=[4, 0, -6], head=[0, 0, 12], back=[0], hR=[-.44, -.21, .84, -.12, -.55, 1.0, 0], hL=[.38, -.28, .92, .35, -1, .05, 0],
             eR=[-.7, .7, -.3], eL=[.7, .6, -.4], fR=[-.18, .15, 0, 0, -18], fL=[.18, -.13, 0, 0, 14])
STAND = dict(root=[0, 0, -.008, 0, 0, 0], chest=[2, 0, 0], head=[0, 0, 0], back=[0], hR=[-.45, -.17, .76, -.30, -.55, 1.0, 0], hL=[.42, -.20, .80, .3, -1, .05, 0],
             eR=[-.7, .7, -.3], eL=[.7, .7, -.3], fR=[-.165, .03, 0, 0, -10], fL=[.165, -.04, 0, 0, 12])

def human_pose(P, p, hide=(), dz=None):
    """One frame: a 4x4 matrix for each bone."""
    al = (np.linalg.norm(V(*P['el']) - V(*P['sh'])) + np.linalg.norm(V(*P['ha']) - V(*P['el']))) / .527
    ll = (P['hip'][2] - P['an'][2]) / .60
    W = {}
    r = p['root']; W['hips'] = about(P['hips'], eul(*r[3:6]), r[:3] * ll)
    c = p['chest']; W['chest'] = W['hips'] @ about(P['chest'], eul(*c)); W['head'] = W['chest'] @ about(P['head'], eul(*p['head'])); W['back'] = W['chest'] @ about(P['back'], rx(-p['back'][0]))
    arms(W, W['chest'], P, p, al, hide)
    fwd = W['hips'][:3, :3] @ V(0, -1, 0)
    for s, S in ((-1, 'R'), (1, 'L')):
        f = p['f' + S]; an = V(s * P['an'][0], P['an'][1], P['an'][2])
        tgt = V(f[0] * ll * (P['an'][0] / (.15 * ll)), f[1] * ll + P['an'][1], P['an'][2] + f[2] * ll)
        rest = [V(s * P[k][0], *P[k][1:]) for k in ('hip', 'kn', 'an')]
        top = (W['hips'] @ np.append(rest[0], 1))[:3]
        yaw = rz(f[4]); pole = norm(norm(fwd) + yaw @ V(0, -.6, 0) * abs(fwd[1])) 
        A, B, end = two_bone(rest, tgt, pole, (0, -1, 0))(top)
        R = yaw @ rx(f[3]); W['thigh' + S], W['shin' + S], W['foot' + S] = A, B, M4(R, end - R @ rest[2])
    return [W[b] for b in HB]

def arms(W, C, P, p, al, hide):
    for s, S in ((-1, 'R'), (1, 'L')):
        h = p['h' + S]; rest = [V(s * P[k][0], *P[k][1:]) for k in ('sh', 'el', 'ha')]
        o = V(s * HUMAN['sh'][0], *HUMAN['sh'][1:]); tgt = rest[0] + (h[:3] - o) * al
        A, B, end = two_bone(rest, tgt, p['e' + S], (0, 1, 0))(rest[0])
        R = roll(h[3:6], h[6]) @ arc(h[3:6])
        if S in hide: R = R * 0
        W['arm' + S], W['fore' + S], W['weapon' + S] = C @ A, C @ B, C @ M4(R, end - R @ rest[2])

def tc(turn, *v): return list(rz(-turn) @ V(*v))                  # a direction ahead of the body, as seen from a chest turned by `turn`

def gait(ph, step, stance, lift, toe=38, heel=-14):
    """Where a foot is in its cycle: (forward offset, height, pitch)."""
    ph %= 1
    if ph < stance:
        t = ph / stance; return -step + 2 * step * t, 0 + .035 * max(0, t - .7) / .3, heel * max(0, 1 - t * 4) + toe * max(0, (t - .6) / .4)
    t = (ph - stance) / (1 - stance); e = t * t * (3 - 2 * t)
    return step - 2 * step * e, .035 * (1 - t) + lift * math.sin(math.pi * t) ** .9, toe * (1 - t) ** 1.2 * 1.15 + heel * t ** 2

def human_clips(P, heavy=False):
    ll = (P['hip'][2] - P['an'][2]) / .60
    C = {}
    n = 30; fr = []
    for f in range(n):                                             # breathing, weight shifting from foot to foot
        a = 2 * math.pi * f / n; s = math.sin(a); p = {k: np.array(v, float) for k, v in STAND.items()}
        p['root'][:3] += [.014 * math.sin(a), 0, -.008 + .006 * math.cos(2 * a)]; p['root'][4] += 1.5 * math.sin(a); p['chest'][0] += 1.8 * s; p['chest'][1] -= 1.8 * math.sin(a); p['head'][2] += 5 * math.sin(a + .6); p['head'][0] -= 1.5 * s
        for h in ('hR', 'hL'): p[h][2] += .012 * math.sin(a - .7)
        p['hR'][5] += .06 * s; p['back'][0] = 3 + 2.5 * math.sin(a - 1); fr.append(p)
    C['idle'] = dict(poses=fr, loop=True)
    n, step, st = (14, .40, .50) if heavy else (12, .42, .44); fr = []
    for f in range(n):
        ph = f / n; p = {k: np.array(v, float) for k, v in STAND.items()}; sw = math.cos(2 * math.pi * ph)
        for S, o, x in (('R', 0, -1), ('L', .5, 1)):
            y, z, pitch = gait(ph + o, step, st, .17); p['f' + S][:] = [x * .125, y + .02, z, pitch, x * 5]
        bob = math.cos(4 * math.pi * (ph - .10)); p['root'][:] = [.02 * math.sin(2 * math.pi * (ph - .0)), -.03, -.055 - .042 * bob, 8, 2.5 * math.sin(2 * math.pi * ph), -10 * sw]
        p['chest'][:] = [6 + 2 * bob, -2 * math.sin(2 * math.pi * ph), -8 * sw]
        p['head'][:] = [-8 - 1.5 * bob, 0, 18 * sw]
        # the right leg is forward at ph 0, so the right arm is back
        p['hR'][:3] = [-.43, -.12 + .20 * sw, .80 + .05 * abs(sw) + .012 * bob]; p['hR'][3:6] = [-.18, -.62, .95 - .15 * sw]
        p['hL'][:3] = [.40, -.16 - .20 * sw, .86 + .05 * abs(sw)]; p['back'][0] = 15 + 6 * math.sin(4 * math.pi * ph); fr.append(p)
    C['walk'] = dict(poses=fr, loop=True, stride=round(2 * step / st * ll, 3))
    G = GUARD
    C['attack'] = dict(hit=6, poses=play([
        (0, 's', {}), (4, 'o', dict(root=[.02, .07, -.03, -5, 0, -20], chest=[-6, 4, -36], head=[2, 0, 46], hR=[-.46, .10, 1.50, -.15, .45, 1, 0], hL=[.32, -.36, 1.02, .1, -1, .05, 0], back=[-4])),
        (6, 'i', dict(root=[0, -.15, -.07, 8, 0, 12], chest=[14, -4, 30], head=[-10, 0, -34], hR=[-.12, -.47, 1.02, .15, -1, -.22, 0], hL=[.44, -.04, .92, .8, -.7, 0, 0], fR=[-.18, .17, .03, 24, -18], fL=[.18, -.30, 0, 0, 10], back=[16])),
        (8, 'o', dict(root=[0, -.15, -.09, 10, 0, 18], chest=[18, -6, 42], head=[-12, 0, -48], hR=[.16, -.38, .72, .75, -.7, -.5, 0], hL=[.46, .04, .90, .9, -.5, 0, 0], fR=[-.18, .17, .03, 26, -18], fL=[.18, -.30, 0, 0, 10], back=[12])),
        (14, 's', {})], G, 15))
    TWO = dict(G, hR=[-.20, -.30, .86, -.35, -.45, .9, 0], hL=[-.10, -.36, .74, -.35, -.45, .9, 0], eL=[.8, .2, -.6])
    C['attack2'] = dict(hit=8, poses=play([
        (0, 's', {}), (5, 'o', dict(root=[0, .08, -.02, -8, 0, -10], chest=[-14, 0, -20], head=[8, 0, 26], hR=[-.14, .02, 1.60, 0, .75, .75, 0], hL=[.02, -.06, 1.52, 0, .75, .75, 0], eR=[-.9, .1, .2], eL=[.9, -.1, .2], back=[-8])),
        (6, 'l', dict(root=[0, .02, .0, -4, 0, -6], chest=[-6, 0, -10], head=[4, 0, 14], hR=[-.12, -.08, 1.64, 0, .25, 1, 0], hL=[.02, -.14, 1.56, 0, .25, 1, 0], eR=[-.9, .1, .2], eL=[.9, -.1, .2])),
        (8, 'i', dict(root=[0, -.17, -.12, 14, 0, 8], chest=[24, 0, 10], head=[-20, 0, -14], hR=[-.09, -.50, .96, 0, -1, -.28, 0], hL=[.05, -.42, .92, 0, -1, -.28, 0], fR=[-.19, .20, .05, 32, -18], fL=[.18, -.33, 0, 0, 10], back=[22])),
        (11, 'o', dict(root=[0, -.17, -.14, 16, 0, 8], chest=[28, 0, 10], head=[-22, 0, -14], hR=[-.09, -.47, .84, 0, -1, -.5, 0], hL=[.05, -.39, .82, 0, -1, -.5, 0], fR=[-.19, .20, .05, 32, -18], fL=[.18, -.33, 0, 0, 10], back=[14])),
        (17, 's', {})], TWO, 18))
    a = -62; d = tc(a, 0, -1, .03); sh = V(.31, 0, 1.20); bow = sh + V(*d) * .50
    def drawn(k): return [*(bow - V(*d) * k + V(0, 0, .0)), *d, 0]
    SH = dict(G, root=[0, .02, -.03, 0, 0, a * .55], chest=[0, 0, a * .45], head=[0, 0, -a * .92], hL=[*bow, *d, 0], hR=drawn(.16), eR=[-.6, .7, .35], eL=[.2, .6, -.7], fR=[-.17, .22, 0, 0, -58], fL=[.15, -.17, 0, 0, -8])
    low = dict(hL=[.34, -.34, .84, .25, -1, -.35, 0], hR=[-.30, -.24, .86, .4, -.9, -.2, 0], root=[0, 0, -.02, 0, 0, -10], chest=[4, 0, -8], head=[0, 0, 16], fR=[-.17, .18, 0, 0, -40], fL=[.16, -.13, 0, 0, 4])
    C['shoot'] = dict(hit=10, hide=dict(R=(10, 15)), poses=play([
        (0, 's', low), (4, 's', {}), (8, 'o', dict(hR=drawn(.60), chest=[-3, 0, a * .45 - 6])), (9, 'l', dict(hR=drawn(.61), chest=[-3, 0, a * .45 - 6])),
        (10, 'l', dict(hR=drawn(.70), chest=[-4, 0, a * .45 - 9])), (12, 'o', dict(hR=drawn(.74), hL=[*(bow + V(*d) * .02), *tc(a, 0, -1, -.18), 0])), (17, 's', low)], SH, 18))
    C['throw'] = dict(hit=8, hide=dict(R=(8, 13)), poses=play([
        (0, 's', {}), (5, 'o', dict(root=[0, .12, -.05, -8, 0, -26], chest=[-10, 6, -34], head=[6, 0, 54], hR=[-.44, .24, 1.42, *tc(-60, .05, -1, .22), 0], hL=[.60, -.36, 1.28, .5, -1, .1, 0], eR=[-.8, .2, -.6], fL=[.17, -.22, .07, -14, 8], back=[-6])),
        (8, 'i', dict(root=[0, -.16, -.06, 8, 0, 14], chest=[16, -4, 32], head=[-12, 0, -40], hR=[-.20, -.46, 1.34, *tc(46, 0, -1, -.05), 0], hL=[.44, .10, .86, .8, -.4, 0, 0], fR=[-.17, .20, .05, 34, -18], fL=[.18, -.32, 0, 0, 8], back=[18])),
        (10, 'o', dict(root=[0, -.17, -.09, 12, 0, 20], chest=[26, -6, 40], head=[-18, 0, -48], hR=[.10, -.44, .84, .3, -1, -.6, 0], hL=[.46, .14, .84, .8, -.4, 0, 0], fR=[-.17, .20, .06, 38, -18], fL=[.18, -.32, 0, 0, 8], back=[12])),
        (14, 's', {})], G, 15))
    C['cast'] = dict(hit=10, poses=play([
        (0, 's', {}), (6, 'o', dict(root=[0, .06, .0, -6, 0, 0], chest=[-14, 0, 0], head=[-8, 0, 0], hR=[-.40, -.12, 1.56, -.05, -.1, 1, 0], hL=[.40, -.12, 1.52, 0, -.4, 1, 0], eR=[-1, .3, 0], eL=[1, .3, 0], back=[-6])),
        (8, 'l', dict(root=[0, .06, .0, -8, 0, 0], chest=[-17, 0, 0], head=[-8, 0, 0], hR=[-.40, -.08, 1.58, -.05, .1, 1, 0], hL=[.40, -.08, 1.54, 0, -.2, 1, 0], eR=[-1, .3, 0], eL=[1, .3, 0], back=[-6])),
        (10, 'i', dict(root=[0, -.13, -.07, 8, 0, 0], chest=[16, 0, 0], head=[-14, 0, 0], hR=[-.22, -.47, 1.22, 0, -.75, .8, 0], hL=[.20, -.48, 1.20, 0, -1, .1, 0], fR=[-.18, .18, .03, 24, -14], fL=[.18, -.26, 0, 0, 8], back=[18])),
        (13, 'l', dict(root=[0, -.13, -.07, 8, 0, 0], chest=[14, 0, 0], head=[-14, 0, 0], hR=[-.22, -.46, 1.20, 0, -.75, .8, 0], hL=[.20, -.47, 1.18, 0, -1, .1, 0], fR=[-.18, .18, .03, 24, -14], fL=[.18, -.26, 0, 0, 8], back=[10])),
        (19, 's', {})], G, 20))
    WK = dict(G, chest=[14, 0, 0], head=[-6, 0, 4], hR=[-.24, -.36, .92, .1, -.8, .6, 0], hL=[.26, -.36, .84, 0, -1, .2, 0])
    C['work'] = dict(hit=8, loop=True, poses=play([
        (0, 's', {}), (5, 'o', dict(root=[0, .04, -.01, -2, 0, -14], chest=[-6, 0, -20], head=[4, 0, 30], hR=[-.36, .02, 1.52, -.1, .4, 1, 0], hL=[.32, -.34, .96, 0, -1, .2, 0])),
        (8, 'i', dict(root=[0, -.08, -.10, 12, 0, 6], chest=[30, 0, 12], head=[-14, 0, -14], hR=[-.12, -.48, .78, .1, -1, -.3, 0], hL=[.28, -.30, .80, 0, -1, .1, 0])),
        (10, 'l', dict(root=[0, -.08, -.10, 12, 0, 6], chest=[29, 0, 12], head=[-14, 0, -14], hR=[-.12, -.47, .82, .1, -1, -.12, 0], hL=[.28, -.30, .80, 0, -1, .1, 0])),
        (16, 's', {})], WK, 16))
    lie = dict(root=[0, .34, -.52, -86, 0, 6], chest=[-2, 0, 4], head=[2, 0, 24], hR=[-.72, .08, 1.05, -.9, -.25, -.15, 80], hL=[.70, .06, .92, .5, -1, .1, 0], eR=[-.2, -.4, -1], eL=[.2, -.4, -1], fR=[-.22, -.24, .02, -62, -22], fL=[.24, -.20, .02, -58, 26], back=[0])
    C['death'] = dict(poses=play([
        (0, 's', {}), (4, 'o', dict(root=[0, .08, -.08, -12, 4, 14], chest=[18, 0, 16], head=[24, 0, 10], hR=[-.46, -.24, 1.00, -.6, -.7, .2, 0], hL=[.20, -.26, .98, .6, -1, 0, 0], fR=[-.18, .18, 0, 0, -18])),
        (8, 's', dict(root=[0, .14, -.24, -26, 3, 10], chest=[4, 0, 8], head=[14, 0, 0], hR=[-.62, -.14, 1.10, -.8, -.6, .3, 30], hL=[.56, -.18, 1.12, .6, -1, 0, 0], fR=[-.19, .12, 0, -4, -20], fL=[.19, -.20, 0, -10, 18])),
        (14, 'i', dict(lie, root=[0, .33, -.545, -84, 0, 6], head=[-8, 0, 20])), (16, 'o', dict(lie, root=[0, .34, -.49, -82, 0, 6], hR=[-.70, .0, 1.08, -.9, -.4, -.05, 80])), (19, 's', lie)], G, 22))
    return C

def gunner_clips(P):
    """A soldier with a long gun in both hands. `shoot` = aim, fire, kick back, lower."""
    C = human_clips(P); d = V(.42, -.14, .90); d = d / np.linalg.norm(d); R0 = V(-.17, -.30, .86); port = dict(hR=[*R0, *d, 0], hL=[*(R0 + d * .30), *d, 0], eR=[-.9, .5, -.3], eL=[.8, .3, -.6])
    for n in ('idle', 'walk'):
        for f, p in enumerate(C[n]['poses']):
            dz = p['hR'][2] - (STAND['hR'][2] if n == 'idle' else .82)
            for k, v in port.items(): p[k] = np.array(v, float)
            p['hR'][2] += dz * .6; p['hL'][2] += dz * .6
            if n == 'walk': p['chest'][2] *= .5; p['root'][5] *= .6; p['head'][2] *= .5
    a = -42; q = lambda up=0: V(*tc(a, 0, -1, .02 + up)) / np.linalg.norm(V(*tc(a, 0, -1, .02 + up))); D = q(); S = V(-.11, -.20, 1.23)
    def aim(back=0, up=0): e = q(up); h = S - D * back; return dict(hR=[*h, *e, 0], hL=[*(h + e * .36), *e, 0])
    A = dict(GUARD, root=[0, .02, -.03, 0, 0, a * .55], chest=[6, 0, a * .45], head=[4, 6, -a * .92], eR=[-.9, .3, -.5], eL=[.2, .1, -1], fR=[-.17, .20, 0, 0, -52], fL=[.15, -.18, 0, 0, -4], **aim())
    low = dict(port, root=[0, 0, -.02, 0, 0, -8], chest=[4, 0, -4], head=[0, 0, 10], fR=[-.17, .14, 0, 0, -30], fL=[.16, -.11, 0, 0, 6])
    C['shoot'] = dict(hit=8, poses=play([(0, 's', low), (5, 's', {}), (8, 'l', {}), (9, 'l', dict(aim(.10, .16), chest=[-6, 0, a * .45 - 4], root=[0, .06, -.03, -3, 0, a * .55])), (13, 's', {}), (18, 's', low)], A, 19))
    return {k: C[k] for k in ('idle', 'walk', 'shoot', 'death')}

def human_rig(P, heavy=False, clips=None):
    C = clips(P) if clips else human_clips(P, heavy)
    for c in C.values():
        c['mats'] = []
        for f, p in enumerate(c['poses']):
            hide = [S for S, (a, b) in c.get('hide', {}).items() if a <= f <= b]
            c['mats'].append(human_pose(P, p, hide))
    return dict(bones=HB, clips=C)

# ---------------------------------------------------------------- horse and rider

RB = ['body', 'neck', 'head', 'tail', 'legFR', 'hoofFR', 'legFL', 'hoofFL', 'legBR', 'hoofBR', 'legBL', 'hoofBL', 'chest', 'rhead', 'armR', 'foreR', 'weaponR', 'armL', 'foreL', 'weaponL', 'back']
RDZ, RDY = .74, .06                                                # how far the rider sits above and behind a standing person
def up(P): return {k: ((v[0], v[1] + RDY, v[2] + RDZ)) for k, v in P.items()}
RIDER = up(HUMAN)
HORSE = dict(body=(0, 0, 1.05), neck=(0, -.50, 1.22), head=(0, -.86, 1.72), tail=(0, .78, 1.26), F=((.19, -.46, .98), (.19, -.50, .52), (.19, -.46, .04)), B=((.20, .56, 1.0), (.20, .66, .54), (.20, .62, .04)))
HSTAND = dict(body=[0, 0, 0, 0, 0, 0], neck=[0, 0, 0], hd=[0, 0, 0], tail=[0, 0], chest=[2, 0, 0], head=[0, 0, 0], back=[4], hR=[-.46, -.18, .86, -.1, -.6, .8, 0], hL=[.30, -.34, .84, .5, -1, .05, 0], eR=[-.7, .7, -.3], eL=[.7, .7, -.3],
              FR=[0, 0, 0], FL=[0, 0, 0], BR=[0, 0, 0], BL=[0, 0, 0])
def horse_pose(p, hide=()):
    W = {}; H = HORSE; b = p['body']; B = W['body'] = about(H['body'], eul(b[3], b[4], b[5]), b[:3])
    W['neck'] = B @ about(H['neck'], eul(*p['neck'])); W['head'] = W['neck'] @ about(H['head'], eul(*p['hd'])); W['tail'] = B @ about(H['tail'], rz(p['tail'][1]) @ rx(p['tail'][0]))
    for k in ('FR', 'FL', 'BR', 'BL'):
        s = -1 if k[1] == 'R' else 1; rest = [V(s * q[0], q[1], q[2]) for q in H[k[0]]]; o = p[k]; top = (B @ np.append(rest[0], 1))[:3]
        pole = B[:3, :3] @ V(0, -1 if k[0] == 'F' else 1, 0)
        W['leg' + k], W['hoof' + k], _ = two_bone(rest, rest[2] + V(0, o[0], o[1]), pole, (0, -1 if k[0] == 'F' else 1, 0))(top)
    W['chest'] = B @ about(RIDER['chest'], eul(*p['chest'])); W['rhead'] = W['chest'] @ about(RIDER['head'], eul(*p['head'])); W['back'] = W['chest'] @ about(RIDER['back'], rx(-p['back'][0]))
    q = {k: np.array(p[k], float) for k in ('hR', 'hL', 'eR', 'eL')}
    arms(W, W['chest'], RIDER, q, 1, hide)
    return [W[k] for k in RB]
def horse_rig(bow=False):
    C = {}; n = 30; fr = []
    for f in range(n):
        a = 2 * math.pi * f / n; p = {k: np.array(v, float) for k, v in HSTAND.items()}
        p['body'][2] = -.006 + .006 * math.sin(a); p['neck'][0] = 3 * math.sin(a); p['hd'][0] = 5 * max(0, math.sin(2 * a)); p['tail'][:] = [0, 12 * math.sin(2 * a)]; p['chest'][0] += 1.5 * math.sin(a); p['head'][2] = 8 * math.sin(a); fr.append(p)
    C['idle'] = dict(poses=fr, loop=True)
    n, st, step = 11, .34, .56; fr = []
    for f in range(n):                                             # gallop
        ph = f / n; a = 2 * math.pi * ph; p = {k: np.array(v, float) for k, v in HSTAND.items()}
        for k, o in (('BL', 0), ('BR', .12), ('FL', .42), ('FR', .54)):
            y, z, _ = gait(ph + o, step, st, .34 if k[0] == 'F' else .28); p[k][:2] = [y + (.05 if k[0] == 'F' else -.08), z]
        p['body'][:] = [0, 0, .015 + .055 * math.sin(a + 1.0), 6 * math.sin(a - .4), 0, 0]; p['neck'][0] = 12 - 8 * math.sin(a - .7); p['hd'][0] = -5 + 5 * math.sin(a - .9); p['tail'][:] = [38 + 10 * math.sin(a), 6 * math.sin(a)]
        p['chest'][:] = [16 - 5 * math.sin(a - .4), 0, 0]; p['head'][0] = -12; p['back'][0] = 34 + 10 * math.sin(a); p['hR'][2] = .86 + .03 * math.sin(a - 1); p['hR'][1] = -.24; fr.append(p)
    C['walk'] = dict(poses=fr, loop=True, stride=round(2 * step / st, 3))
    HG = {k: v for k, v in HSTAND.items()}
    C['attack'] = dict(hit=6, poses=play([
        (0, 's', {}), (4, 'o', dict(body=[0, .04, .03, -9, 0, 0], neck=[-8, 0, 0], chest=[-6, 6, -34], head=[2, 0, 34], hR=[-.50, .10, 1.50, -.2, .4, 1, 0], FR=[-.10, .22, 0], FL=[-.04, .10, 0], back=[0])),
        (6, 'i', dict(body=[0, -.07, -.02, 5, 0, 0], neck=[10, 0, 0], chest=[22, 12, 30], head=[-14, 0, -30], hR=[-.34, -.40, .84, -.15, -1, -.45, 0], back=[24])),
        (8, 'o', dict(body=[0, -.07, -.02, 5, 0, 0], neck=[8, 0, 0], chest=[24, 14, 36], head=[-14, 0, -36], hR=[-.30, -.18, .70, -.1, -.3, -1, 0], back=[16])), (14, 's', {})], HG, 15))
    if bow:                                                       # turn in the saddle, draw and loose to the left of the horse's head
        a = -58; d = tc(a, 0, -1, .05); sh = V(.31, 0, 1.20); b = sh + V(*d) * .50
        dr = lambda k: [*(b - V(*d) * k), *d, 0]
        SH = dict(HG, chest=[0, 0, a], head=[0, 0, -a * .9], hL=[*b, *d, 0], hR=dr(.16), eR=[-.6, .7, .35], eL=[.2, .6, -.7]); low = dict(chest=[4, 0, -10], head=[0, 0, 10], hL=[.36, -.34, .92, .25, -1, -.35, 0], hR=[-.28, -.26, .92, .4, -.9, -.2, 0], eL=[.7, .6, -.4])
        C['shoot'] = dict(hit=9, hide=dict(R=(9, 14)), poses=play([(0, 's', low), (4, 's', {}), (7, 'o', dict(hR=dr(.58))), (8, 'l', dict(hR=dr(.60))), (9, 'l', dict(hR=dr(.70), body=[0, .02, 0, -2, 0, 0])), (11, 'o', dict(hR=dr(.72), neck=[-6, 0, 0])), (16, 's', low)], SH, 17)); del C['attack']
    down = dict(body=[-.25, 0, -.72, 0, 82, 10], neck=[24, 0, 0], hd=[10, 0, 0], tail=[10, 20], chest=[4, 20, 0], head=[0, 10, 0], hR=[-.66, -.1, 1.1, -.8, -.6, 0, 0], FR=[-.10, .30, 0], FL=[-.25, .62, 0], BR=[.05, .30, 0], BL=[.2, .66, 0])
    C['death'] = dict(poses=play([(0, 's', {}), (5, 'o', dict(body=[0, .05, .02, -14, -6, 0], neck=[-20, 0, 0], FR=[-.15, .35, 0], FL=[-.05, .28, 0], chest=[-14, 0, 0])), (9, 's', dict(body=[0, -.05, -.32, 12, 18, 4], neck=[20, 0, 0], chest=[20, 6, 0])), (15, 'i', down), (17, 'o', dict(down, body=[-.25, 0, -.68, 0, 78, 10])), (19, 's', down)], HG, 22), topple=True)
    for c in C.values(): c['mats'] = [horse_pose(p, [S for S, (x, y) in c.get('hide', {}).items() if x <= f <= y]) for f, p in enumerate(c['poses'])]
    # lying down: the legs go with the body, stretched out sideways
    c = C['death']
    for f, p in enumerate(c['poses']):
        t = min(1, max(0, (f - 8) / 6)); t = t * t * (3 - 2 * t)
        if t <= 0: continue
        B = c['mats'][f][0]
        for k in ('FR', 'FL', 'BR', 'BL'):
            s = -1 if k[1] == 'R' else 1; rest = [V(s * q[0], q[1], q[2]) for q in HORSE[k[0]]]
            local = rest[2] + V(0, (-.22 if k[0] == 'F' else .22) * (1 if s > 0 else .3), .22); wl = (B @ np.append(local, 1))[:3]; wl[2] = max(.05, wl[2])
            cur = rest[2] + V(0, p[k][0], p[k][1]); tg = cur * (1 - t) + wl * t; top = (B @ np.append(rest[0], 1))[:3]
            A, D, _ = two_bone(rest, tg, B[:3, :3] @ V(0, -1 if k[0] == 'F' else 1, 0), (0, -1 if k[0] == 'F' else 1, 0))(top)
            c['mats'][f][RB.index('leg' + k)] = A; c['mats'][f][RB.index('hoof' + k)] = D
    return dict(bones=RB, clips=C)

# ---------------------------------------------------------------- spiders

SPB = ['body', 'belly', 'fangs'] + [f'{a}{s}{i}' for i in range(4) for s in 'RL' for a in ('leg', 'foot')]
AZ = (28, 66, 108, 150)
def spider_legs(k, tall=1.0, reach=1.0):
    L = {}
    for i, az in enumerate(AZ):
        for s, S in ((-1, 'R'), (1, 'L')):
            a = math.radians(az); d = V(s * math.sin(a), -math.cos(a), 0); r = (1.0, .92, .92, 1.08)[i] * reach
            L[f'{S}{i}'] = ((d * .17 * k + V(0, 0, .44 * k * tall)), (d * .52 * r * k + V(0, 0, .80 * k * tall)), (d * .98 * r * k + V(0, 0, .02 * k)), d)
    return L
def spider_rig(k, tall=1.0, reach=1.0):
    L = spider_legs(k, tall, reach); bz = .44 * k * tall
    BASE = dict(body=[0, 0, 0, 0, 0, 0], belly=[0, 0], fangs=[0]); BASE.update({q: [0, 0, 0] for q in L})
    def pose(p):
        b = p['body']; B = about((0, 0, bz), eul(*b[3:6]), b[:3] * k); W = [B, B @ about((0, .14 * k, bz), rz(p['belly'][1]) @ rx(p['belly'][0])), B @ about((0, -.22 * k, bz), rx(p['fangs'][0]))]
        for i in range(4):
            for S in 'RL':
                a, m, e, d = L[f'{S}{i}']; o = p[f'{S}{i}']; top = (B @ np.append(a, 1))[:3]; tg = e + o * k
                hd = norm(V(tg[0] - top[0], tg[1] - top[1], 0) + d * .05); A, D, _ = two_bone((a, m, e), tg, hd * .25 + V(0, 0, 1), d * .25 + V(0, 0, 1))(top); W += [A, D]
        return W
    C = {}; n = 24; fr = []
    P0 = lambda: {q: np.array(v, float) for q, v in BASE.items()}
    for f in range(n):
        a = 2 * math.pi * f / n; p = P0(); p['body'][2] = -.015 + .015 * math.sin(a); p['belly'][:] = [3 * math.sin(a), 2 * math.sin(a)]; p['fangs'][0] = 6 * max(0, math.sin(2 * a)); t = max(0, math.sin(a - 1)) ** 4; p['R0'][:] = [0, -.05 * t, .16 * t]; fr.append(p)
    C['idle'] = dict(poses=fr, loop=True)
    n, st, step = 10, .52, .24; fr = []
    for f in range(n):
        ph = f / n; p = P0()
        for i in range(4):
            for j, S in enumerate('RL'):
                y, z, _ = gait(ph + .5 * ((i + j) % 2) + .05 * i, step, st, .26); p[f'{S}{i}'][:] = [0, y, z]
        p['body'][:] = [0, 0, .02 * math.sin(4 * math.pi * ph), 3 * math.sin(4 * math.pi * ph), 0, 4 * math.sin(2 * math.pi * ph)]; p['belly'][:] = [4 * math.sin(4 * math.pi * ph), -7 * math.sin(2 * math.pi * ph)]; fr.append(p)
    C['walk'] = dict(poses=fr, loop=True, stride=round(2 * step / st * k, 3))
    C['attack'] = dict(hit=7, poses=play([(0, 's', {}), (5, 'o', dict(body=[0, .16, .12, -26, 0, 0], belly=[16, 0], fangs=[-22], R0=[.06, -.10, .75], L0=[-.06, -.10, .75], R1=[0, -.08, .12], L1=[0, -.08, .0])),
        (7, 'i', dict(body=[0, -.32, -.06, 14, 0, 0], belly=[-12, 0], fangs=[24], R0=[.05, -.42, .02], L0=[-.05, -.42, .02])), (9, 'o', dict(body=[0, -.30, -.08, 12, 0, 0], belly=[-8, 0], fangs=[14], R0=[.05, -.40, 0], L0=[-.05, -.40, 0])), (14, 's', {})], BASE, 15))
    curl = {f'{S}{i}': None for i in range(4) for S in 'RL'}
    for q in curl: a, m, e, d = L[q]; curl[q] = list((-d * .62 * (np.linalg.norm(e[:2]) / k) / 1.0) + V(0, 0, .70))
    C['death'] = dict(poses=play([(0, 's', {}), (4, 'o', dict(body=[0, .05, .22, -10, 20, 0])), (10, 's', dict(curl, body=[0, .05, .10, 0, 178, 0], belly=[8, 0])), (13, 'o', dict(curl, body=[0, .05, -.14 * tall - .02, 0, 178, 0], belly=[-6, 0])), (17, 's', dict(curl, body=[0, .05, -.14 * tall - .04, 0, 178, 0]))], BASE, 20))
    for c in C.values(): c['mats'] = [pose(p) for p in c['poses']]
    return dict(bones=SPB, clips=C)

# ---------------------------------------------------------------- sludge

BLB = ['base', 'middle', 'top', 'armR', 'armL', 'glob']
def blob_rig():
    """Parts slide and squash; the matrices hold stretching, which the game's drawing handles as it is."""
    BASE = dict(base=[1, 1], mid=[0, 0, 0, 1, 0], top=[0, 0, 0, 1, 0, 0], aR=[0, 0, 0], aL=[0, 0, 0], glob=[0, 0, 0, 0], y=[0])
    def sc(p, xy, z): p = V(*p); S = np.diag([xy, xy, z]); return M4(S, p - S @ p)
    def pose(p):
        z = p['base'][1]; w = p['base'][0]; G = M4(t=(0, p['y'][0], 0)); W0 = G @ sc((0, 0, 0), w, z)
        m = p['mid']; sq = lambda v: min(1.32, 1 / math.sqrt(v)); W1 = G @ M4(t=(m[0], m[1], .45 * (z - 1) + m[2])) @ about((0, 0, .45), rx(m[4])) @ sc((0, 0, .45), sq(m[3]), m[3])
        t = p['top']; W2 = W1 @ M4(t=(t[0], t[1], t[2])) @ about((0, 0, .85), eul(t[4], 0, t[5])) @ sc((0, 0, .85), sq(t[3]), t[3])
        aR = W1 @ about((-.42, 0, .72), eul(p['aR'][0], p['aR'][1], p['aR'][2])); aL = W1 @ about((.42, 0, .72), eul(p['aL'][0], -p['aL'][1], p['aL'][2])); g = p['glob']
        S = np.eye(3) * max(0, g[3]); return [W0, W1, W2, aR, aL, G @ M4(S, V(*g[:3]))]
    C = {}; n = 24; fr = []
    P0 = lambda: {q: np.array(v, float) for q, v in BASE.items()}
    for f in range(n):
        a = 2 * math.pi * f / n; p = P0(); s = math.sin(a); p['base'][:] = [1 + .03 * s, 1 - .05 * s]; p['mid'][3] = 1 + .05 * math.sin(a - .6); p['top'][3] = 1 + .06 * math.sin(a - 1.2); p['top'][0] = .02 * math.sin(a); p['aR'][0] = 5 * math.sin(a - 1); p['aL'][0] = 5 * math.sin(a - 1.5); fr.append(p)
    C['idle'] = dict(poses=fr, loop=True)
    n = 14; fr = []
    for f in range(n):                                             # heaves itself forward: stretch, then gather
        a = 2 * math.pi * f / n; s = math.sin(a); p = P0(); p['base'][:] = [1 + .10 * s, 1 - .16 * s]; p['mid'][1] = -.09 * math.sin(a - .7); p['mid'][3] = 1 + .12 * math.sin(a - .9); p['mid'][4] = 9 * math.sin(a - .5); p['top'][1] = -.06 * math.sin(a - 1.3); p['top'][3] = 1 + .12 * math.sin(a - 1.6); p['aR'][0] = -24 * math.sin(a); p['aL'][0] = 24 * math.sin(a); fr.append(p)
    C['walk'] = dict(poses=fr, loop=True, stride=.8)
    C['attack'] = dict(hit=8, poses=play([(0, 's', {}), (5, 'o', dict(base=[1.10, .80], mid=[0, .10, -.02, .88, -14], top=[0, .08, 0, .86, -16, 0], aR=[60, 14, 0], aL=[20, 10, 0], glob=[-.42, .28, 1.25, 1])),
        (8, 'i', dict(base=[.94, 1.12], mid=[0, -.12, .04, 1.14, 16], top=[0, -.10, .03, 1.12, 18, 0], aR=[-112, 0, 0], aL=[-20, 10, 0], glob=[-.36, -.62, 1.08, 1])), (9, 'l', dict(base=[.95, 1.10], mid=[0, -.12, .04, 1.1, 15], top=[0, -.10, .02, 1.08, 16, 0], aR=[-104, 0, 0], aL=[-20, 10, 0], glob=[-.36, -.62, 1.08, 0])),
        (11, 'o', dict(base=[1.05, .93], mid=[0, -.04, 0, .96, 6], top=[0, -.03, 0, .95, 6, 0], aR=[-60, 4, 0], aL=[0, 0, 0])), (15, 's', {})], BASE, 16))
    C['death'] = dict(poses=play([(0, 's', {}), (4, 'o', dict(base=[.9, 1.18], mid=[0, 0, .05, 1.15, 0], top=[0, 0, .05, 1.2, 0, 0], aR=[-50, 30, 0], aL=[-50, 30, 0])), (9, 'i', dict(base=[1.3, .5], mid=[0, 0, -.16, .55, 0], top=[0, -.03, -.22, .7, 14, 0], aR=[10, 60, 0], aL=[10, 60, 0])),
        (16, 'o', dict(base=[1.55, .16], mid=[0, 0, -.06, .12, 0], top=[0, -.05, -.38, .35, 20, 0], aR=[10, 80, 0], aL=[10, 80, 0])), (19, 's', dict(base=[1.6, .13], mid=[0, 0, -.06, .10, 0], top=[0, -.05, -.40, .28, 20, 0], aR=[10, 84, 0], aL=[10, 84, 0]))], BASE, 21))
    for c in C.values(): c['mats'] = [pose(p) for p in c['poses']]
    return dict(bones=BLB, clips=C)

# ---------------------------------------------------------------- catapult and wagon

MCB = ['body', 'wheelF', 'wheelB', 'arm', 'load', 'winch']
MACH = dict(wf=(0, -.72, .36), wb=(0, .72, .36), arm=(0, -.12, .78), load=(0, .98, .84), winch=(0, .62, .66), r=.36)
def machine_rig(gun=False):
    M = MACH; BASE = dict(body=[0, 0, 0, 0, 0], wh=[0, 0], arm=[0], load=[1], winch=[0], sag=[0])
    def pose(p):
        b = p['body']; B = about((0, 0, .4), eul(b[3], b[4], 0), b[:3]); g = p['sag'][0]
        wf = M4(t=(0, b[1] - .06 * g, -.03 * g)) @ about(M['wf'], rx(p['wh'][0])) ; wb = M4(t=(0, b[1] + .06 * g, -.03 * g)) @ about(M['wb'], rx(p['wh'][1]))
        A = B @ about(M['arm'], rx(p['arm'][0])); L = A @ (np.eye(4) if p['load'][0] > .5 else M4(np.zeros((3, 3)), M['load'])); return [B, wf, wb, A, L, B @ about(M['winch'], rx(p['winch'][0]))]
    C = {}; P0 = lambda: {q: np.array(v, float) for q, v in BASE.items()}
    fr = []
    for f in range(20): p = P0(); p['arm'][0] = .8 * math.sin(2 * math.pi * f / 20); fr.append(p)
    C['idle'] = dict(poses=fr, loop=True)
    n = 16; fr = []
    for f in range(n):                                             # a quarter turn per loop: the wheels have 8 spokes
        ph = f / n; p = P0(); p['wh'][:] = 90 * ph; j = math.sin(4 * math.pi * ph); p['body'][:] = [0, 0, .012 * abs(j), .9 * j, 1.2 * math.sin(2 * math.pi * ph)]; p['arm'][0] = 1.5 * math.sin(4 * math.pi * ph + 1); fr.append(p)
    C['walk'] = dict(poses=fr, loop=True, stride=round(math.pi / 2 * M['r'], 3))
    C['shoot'] = dict(hit=5, poses=play([(0, 's', {}), (2, 'o', dict(arm=[-4], body=[0, 0, -.01, -1, 0])), (5, 'i', dict(arm=[96], body=[0, -.05, .04, 5, 0], load=[1])), (6, 'l', dict(arm=[104], body=[0, -.06, .05, 6, 0], load=[0], wh=[8, 8])),
        (8, 'o', dict(arm=[92], body=[0, .02, 0, -2.5, 0], load=[0])), (10, 's', dict(arm=[99], load=[0])), (13, 's', dict(arm=[96], load=[0])), (30, 's', dict(arm=[0], load=[0], winch=[-720])), (33, 's', dict(arm=[0], load=[0], winch=[-720])), (34, 'l', dict(winch=[-720])), (37, 'l', dict(winch=[-720]))], BASE, 38))
    if gun: C['shoot'] = dict(hit=2, poses=play([(0, 's', {}), (2, 'i', dict(body=[0, 0, -.01, 1.5, 0])), (4, 'o', dict(body=[0, .30, .07, -7, 0], wh=[-46, -46])), (8, 's', dict(body=[0, .34, 0, 1.5, 0], wh=[-54, -54])), (22, 's', {})], BASE, 23))
    C['death'] = dict(poses=play([(0, 's', {}), (3, 'o', dict(body=[0, 0, .10, 4, 5], arm=[24])), (8, 'i', dict(body=[0, .02, -.20, -7, -11], arm=[58], sag=[1], load=[0])), (10, 'o', dict(body=[0, .02, -.16, -5, -8], arm=[44], sag=[1], load=[0])), (13, 's', dict(body=[0, .02, -.20, -7, -11], arm=[50], sag=[1], load=[0]))], BASE, 18))
    for c in C.values(): c['mats'] = [pose(p) for p in c['poses']]
    return dict(bones=MCB, clips=C)

WGB = ['body', 'wheelF', 'wheelB', 'ox', 'oxhead', 'legFR', 'hoofFR', 'legFL', 'hoofFL', 'legBR', 'hoofBR', 'legBL', 'hoofBL', 'lamp']
WAG = dict(wf=(0, -.30, .42), wb=(0, 1.28, .50), rf=.42, rb=.50, ox=(0, -1.75, .95), head=(0, -2.38, 1.12), lamp=(.62, -.52, 1.75), F=((.21, -2.12, .80), (.21, -2.14, .42), (.21, -2.11, .04)), B=((.22, -1.30, .82), (.22, -1.24, .44), (.22, -1.27, .04)))
def wagon_rig():
    M = WAG
    def pose(b, w, ox, hd, legs, lamp, die=0):
        B = about((0, .5, .5), eul(b[1], b[2], 0), (0, 0, b[0])); W = [B, about(M['wf'], rx(w / M['rf'])), about(M['wb'], rx(w / M['rb']))]
        X = about(M['ox'], eul(ox[1], ox[2], 0), (0, 0, ox[0])); W += [X, X @ about(M['head'], rx(hd))]
        for k in ('FR', 'FL', 'BR', 'BL'):
            s = -1 if k[1] == 'R' else 1; rest = [V(s * q[0], q[1], q[2]) for q in M[k[0]]]; o = legs[k]; top = (X @ np.append(rest[0], 1))[:3]; pl = (0, -1 if k[0] == 'F' else 1, 0)
            tg = rest[2] + V(o[2] if len(o) > 2 else 0, o[0], o[1]); A, D, _ = two_bone(rest, tg, X[:3, :3] @ V(*pl), pl)(top); W += [A, D]
        return W + [B @ about(M['lamp'], rx(lamp))]
    Z = {k: (0, 0) for k in ('FR', 'FL', 'BR', 'BL')}; C = {}
    C['idle'] = dict(loop=True, mats=[pose((0, 0, 0), 0, (.008 * math.sin(a), 0, 0), 5 * math.sin(a) + 3 * math.sin(2 * a), Z, 3 * math.sin(a)) for a in (2 * math.pi * f / 28 for f in range(28))])
    n, st, step = 16, .55, .30; mats = []; travel = 2 * step / st
    deg = math.degrees(1)
    # wheel turn over one loop is rounded to whole spokes so the loop has no jump
    sf = round(travel / M['rf'] * deg / 45) * 45; sb = round(travel / M['rb'] * deg / 45) * 45
    for f in range(n):
        ph = f / n; a = 2 * math.pi * ph; L = {k: gait(ph + o, step, st, .13)[:2] for k, o in (('BL', 0), ('FL', .25), ('BR', .5), ('FR', .75))}
        W = pose((.012 * abs(math.sin(2 * a)), .8 * math.sin(2 * a), 1.6 * math.sin(a)), 0, (.018 * math.sin(2 * a), 1.2 * math.sin(2 * a), 2 * math.sin(a)), 5 + 5 * math.sin(2 * a), L, 9 * math.sin(2 * a))
        W[1], W[2] = about(M['wf'], rx(sf * ph)), about(M['wb'], rx(sb * ph)); mats.append(W)
    C['walk'] = dict(loop=True, mats=mats, stride=round(travel, 3))
    mats = []
    for f in range(20):
        t = min(1, f / 11); t = t * t; q = {k: (.0 if k[0] == 'F' else 0, .10 * t, (.55 if k[1] == 'L' else .75) * t) for k in Z}
        mats.append(pose((-.20 * t, -4 * t, 9 * t), 0, (-.50 * t, 0, -70 * t), 12 * t, q, 0))
    C['death'] = dict(mats=mats)
    return dict(bones=WGB, clips=C)

CHILD = scaled(HUMAN, .62)
# ---------------------------------------------------------------- dragons: they hover, so nothing touches the ground

DRB = ['body', 'neck', 'neck2', 'head', 'jaw', 'wingR', 'tipR', 'wingL', 'tipL', 'tail1', 'tail2', 'tail3', 'legR', 'legL']
DRAGON = dict(body=(0, 0, 1.0), neck=(0, -.52, 1.12), neck2=(0, -.92, 1.46), head=(0, -1.20, 1.80), jaw=(0, -1.26, 1.76), wing=(.18, -.10, 1.18), tip=(1.30, -.30, 1.48), tail1=(0, .60, .97), tail2=(0, 1.18, .88), tail3=(0, 1.74, .80), leg=(.20, .28, .92))
def dragon_rig():
    D = DRAGON; BASE = dict(body=[0, 0, 0, 0, 0, 0], neck=[0, 0], neck2=[0, 0], head=[0, 0], jaw=[0], wing=[0, 0], tip=[0], tail=[0, 0], legs=[0])
    def pose(p):
        b = p['body']; W = {}; B = W['body'] = about(D['body'], eul(*b[3:6]), b[:3]); t = p['tail']
        W['neck'] = B @ about(D['neck'], eul(p['neck'][0], 0, p['neck'][1])); W['neck2'] = W['neck'] @ about(D['neck2'], eul(p['neck2'][0], 0, p['neck2'][1])); W['head'] = W['neck2'] @ about(D['head'], eul(p['head'][0], 0, p['head'][1])); W['jaw'] = W['head'] @ about(D['jaw'], rx(p['jaw'][0]))
        for s, S in ((-1, 'R'), (1, 'L')):
            w, k = V(s * D['wing'][0], *D['wing'][1:]), V(s * D['tip'][0], *D['tip'][1:]); W['wing' + S] = B @ about(w, rz(s * p['wing'][1]) @ ry(-s * p['wing'][0])); W['tip' + S] = W['wing' + S] @ about(k, ry(-s * p['tip'][0])); W['leg' + S] = B @ about(V(s * D['leg'][0], *D['leg'][1:]), rx(p['legs'][0]))
        c = B
        for i in (1, 2, 3): c = W[f'tail{i}'] = c @ about(D[f'tail{i}'], eul(t[0], 0, t[1] * (1 + .3 * i)))
        return [W[q] for q in DRB]
    C = {}; P0 = lambda: {q: np.array(v, float) for q, v in BASE.items()}
    def beat(n, amp, lean, rise):
        fr = []
        for f in range(n):                                         # wings push down faster than they come up
            ph = f / n; ph = ph / .42 * .5 if ph < .42 else .5 + (ph - .42) / .58 * .5; a = 2 * math.pi * ph; p = P0(); up = math.cos(a); p['wing'][0] = 8 + amp * up; p['tip'][0] = -amp * .62 * math.cos(a - .9) - 6; p['body'][2] = .10 - rise * math.cos(a - .5); p['body'][3] = lean
            p['neck'][0] = -lean * .4 + 3 * math.sin(a); p['neck2'][0] = -lean * .3; p['head'][0] = -lean * .3 + 3 * math.sin(a + 1); p['tail'][0] = 3 + 4 * math.sin(a - 1); p['tail'][1] = 5 * math.sin(a); p['legs'][0] = 12 + lean * 1.4; fr.append(p)
        return fr
    C['idle'] = dict(poses=beat(18, 34, 0, .09), loop=True); C['walk'] = dict(poses=beat(14, 42, 14, .11), loop=True, stride=3.4)
    C['shoot'] = dict(hit=8, poses=play([(0, 's', dict(wing=[20, 0])), (5, 'o', dict(body=[0, .18, .16, -14, 0, 0], neck=[-22, 0], neck2=[-18, 0], head=[18, 0], jaw=[6], wing=[44, 12], tip=[-14], legs=[-8])), (8, 'i', dict(body=[0, -.22, .04, 12, 0, 0], neck=[24, 0], neck2=[20, 0], head=[-30, 0], jaw=[34], wing=[-18, -8], tip=[10], legs=[24])),
        (13, 'l', dict(body=[0, -.20, .06, 10, 0, 0], neck=[22, 0], neck2=[18, 0], head=[-28, 0], jaw=[32], wing=[4, -4], legs=[22])), (18, 's', dict(wing=[20, 0]))], BASE, 19))
    lie = dict(body=[0, 0, -.62, 4, 62, 14], neck=[26, 24], neck2=[20, 18], head=[4, 10], jaw=[16], wing=[-34, 26], tip=[-10], tail=[2, 14], legs=[30])
    C['death'] = dict(poses=play([(0, 's', dict(wing=[20, 0])), (5, 'o', dict(body=[0, .10, .22, -24, 14, 0], neck=[-26, 0], neck2=[-10, 0], jaw=[36], wing=[50, 10], tip=[24], legs=[-20])), (13, 'i', lie), (15, 'o', dict(lie, body=[0, 0, -.56, 4, 58, 14])), (18, 's', lie)], BASE, 21))
    for c in C.values(): c['mats'] = [pose(p) for p in c['poses']]
    return dict(bones=DRB, clips=C)

# ---------------------------------------------------------------- tanks, trucks and the scout's motorbike: three axles, a turret and a gun that kicks back

TKB = ['body', 'wF', 'wM', 'wB', 'turret', 'gun']
TANK = dict(wF=(0, -.80, .32), wM=(0, 0, .32), wB=(0, .80, .32), turret=(0, .08, .82), gun=(0, -.30, 1.05), r=.30)
def tank_rig():
    T = TANK; BASE = dict(body=[0, 0, 0, 0, 0], wh=[0], turret=[0, 0, 0, 0, 0], gun=[0, 0])
    def pose(p):
        b = p['body']; t = p['turret']; B = about((0, .1, .3), eul(b[3], b[4], 0), b[:3]); mv = M4(t=(0, b[1], 0)); U = B @ about(T['turret'], eul(t[3], t[4], t[0]), (0, t[1], t[2]))
        return [B] + [mv @ about(T[k], rx(p['wh'][0])) for k in ('wF', 'wM', 'wB')] + [U, U @ about(T['gun'], rx(p['gun'][1]), (0, p['gun'][0], 0))]
    C = {}; P0 = lambda: {q: np.array(v, float) for q, v in BASE.items()}; fr = []
    for f in range(60): p = P0(); a = 2 * math.pi * f / 60; p['turret'][0] = 9 * math.sin(a) + 3 * math.sin(2 * a); p['body'][2] = .004 * math.sin(a * 15); p['gun'][1] = 1.2 * math.sin(a + 1); fr.append(p)
    C['idle'] = dict(poses=fr, loop=True); n = 16; fr = []
    for f in range(n): a = 2 * math.pi * f / n; p = P0(); p['wh'][0] = 90 * f / n; p['body'][:] = [0, 0, .010 * abs(math.sin(2 * a)), 1.1 * math.sin(a), .8 * math.sin(2 * a)]; p['gun'][1] = -1.4 * math.sin(a - .6); fr.append(p)
    C['walk'] = dict(poses=fr, loop=True, stride=round(math.pi / 2 * T['r'], 3))
    C['shoot'] = dict(hit=2, poses=play([(0, 's', {}), (2, 'i', dict(gun=[0, 0])), (3, 'l', dict(gun=[.24, 0], body=[0, .06, .02, -4, 0])), (6, 'o', dict(gun=[.16, 0], body=[0, .05, 0, 1.6, 0])), (14, 's', {})], BASE, 15))
    dead = dict(body=[0, 0, -.09, 4, -6], turret=[34, .16, -.04, 10, 16], gun=[0, 14])
    C['death'] = dict(poses=play([(0, 's', {}), (3, 'o', dict(body=[0, 0, .12, -5, 6], turret=[8, 0, .30, -8, -6], gun=[0, -8])), (7, 'o', dict(body=[0, 0, 0, 3, -4], turret=[22, .10, .55, 4, 6], gun=[0, 0])), (12, 'i', dead), (14, 'o', dict(dead, body=[0, 0, -.06, 3, -4])), (17, 's', dead)], BASE, 20))
    for c in C.values(): c['mats'] = [pose(p) for p in c['poses']]
    return dict(bones=TKB, clips=C)

# ---------------------------------------------------------------- everything that flies on an engine

FLB = ['body', 'rotor', 'tail']
FLY = dict(copter=dict(rotor=(0, .05, 1.95), tail=(.16, 1.95, 1.40), axis='x', c=1.1), jet=dict(rotor=(0, 0, 1), tail=(0, .5, .6), axis='y', c=.7), airship=dict(rotor=(0, -1.0, .8), tail=(0, 2.55, 2.1), axis='y', c=1.6))
def fly_rig(kind):
    F = FLY[kind]; BASE = dict(body=[0, 0, 0, 0, 0, 0], spin=[0]); jet = kind == 'jet'; ship = kind == 'airship'; k = .35 if ship else 1; low = -.48 if jet else -.30
    def pose(p):
        b = p['body']; B = about((0, 0, F['c']), eul(*b[3:6]), b[:3]); q = p['spin'][0]; return [B, B @ about(F['rotor'], rz(q)), B @ about(F['tail'], rx(q) if F['axis'] == 'x' else ry(q))]
    C = {}; P0 = lambda: {q: np.array(v, float) for q, v in BASE.items()}
    def cruise(n, lean, bob, roll, turn): 
        fr = []
        for f in range(n): a = 2 * math.pi * f / n; p = P0(); p['body'][:] = [0, 0, .05 + bob * math.sin(a), lean + .8 * k * math.sin(a + 1), roll * math.sin(a), 0]; p['spin'][0] = turn * f; fr.append(p)
        return fr
    C['idle'] = dict(poses=cruise(48, 0, .05, 2.5 * k, 37.5), loop=True); C['walk'] = dict(poses=cruise(24, 10 if not jet and not ship else 4 * k, .03, 3 * k, 37.5), loop=True, stride=3.0)
    C['shoot'] = dict(hit=2, poses=play([(0, 's', {}), (2, 'i', dict(body=[0, -.04, 0, 7 * k, 0, 0], spin=[75])), (4, 'o', dict(body=[0, .10, .03, -5 * k, 0, 0], spin=[150])), (12, 's', dict(spin=[450]))], BASE, 13))
    C['death'] = dict(poses=play([(0, 's', {}), (4, 'o', dict(body=[0, 0, .25, -10, 16, 40], spin=[90])), (12, 'i', dict(body=[0, 0, low, 12, -18, 150], spin=[200])), (14, 'o', dict(body=[0, 0, low + .14, 6, -12, 160], spin=[215])), (17, 's', dict(body=[0, 0, low, 9, -16, 164], spin=[220]))], BASE, 20))
    for c in C.values(): c['mats'] = [pose(p) for p in c['poses']]
    return dict(bones=FLB, clips=C)

# ---------------------------------------------------------------- the expansion: beasts on four legs, hawk, pikeman, trebuchet, ram

QB = ['body', 'neck', 'head', 'jaw', 'tail', 'legFR', 'hoofFR', 'legFL', 'hoofFL', 'legBR', 'hoofBR', 'legBL', 'hoofBL', 'top']
# F and B are the front and hind leg: hip, knee, foot. half = half the body's thickness when it lies on its side
WOLF = dict(body=(0, 0, .72), neck=(0, -.40, .84), head=(0, -.60, 1.02), jaw=(0, -.74, .98), tail=(0, .48, .80), top=(0, 0, .88), F=((.12, -.34, .68), (.12, -.29, .38), (.12, -.35, .05)), B=((.12, .36, .68), (.13, .45, .36), (.13, .38, .05)), half=.20)
BEAR = dict(body=(0, 0, .80), neck=(0, -.50, .94), head=(0, -.78, 1.04), jaw=(0, -1.0, .95), tail=(0, .76, .88), top=(0, 0, 1.12), F=((.24, -.46, .74), (.25, -.40, .41), (.25, -.46, .07)), B=((.24, .52, .74), (.25, .44, .41), (.25, .53, .07)), half=.34)
ELEPHANT = dict(body=(0, 0, 1.7), neck=(0, -.95, 1.95), head=(0, -1.10, 2.05), jaw=(0, -1.80, 1.95), tail=(0, 1.22, 1.95), top=(0, .15, 2.52), F=((.46, -.72, 1.55), (.47, -.78, .84), (.47, -.72, .10)), B=((.46, .80, 1.55), (.47, .74, .84), (.47, .82, .10)), half=.8)
def quad_rig(K, kind):
    BASE = dict(body=[0] * 6, neck=[0, 0, 0], hd=[0, 0, 0], jaw=[0], tail=[0, 0], top=[0, 0], FR=[0, 0], FL=[0, 0], BR=[0, 0], BL=[0, 0], lay=[0])
    def pose(p):
        W = {}; b = p['body']; B = W['body'] = about(K['body'], eul(b[3], b[4], b[5]), b[:3]); W['neck'] = B @ about(K['neck'], eul(*p['neck'])); W['head'] = W['neck'] @ about(K['head'], eul(*p['hd'])); W['jaw'] = W['head'] @ about(K['jaw'], rx(p['jaw'][0]))
        W['tail'] = B @ about(K['tail'], rz(p['tail'][1]) @ rx(p['tail'][0])); W['top'] = B @ about(K['top'], rz(p['top'][1]) @ rx(p['top'][0]))
        for k in ('FR', 'FL', 'BR', 'BL'):
            s = -1 if k[1] == 'R' else 1; rest = [V(s * q[0], q[1], q[2]) for q in K[k[0]]]; top = (B @ np.append(rest[0], 1))[:3]; tg = rest[2] + V(0, *p[k]); t = p['lay'][0]; pl = V(0, math.copysign(1, rest[1][1] - rest[0][1]), 0)
            if t > 0: w = (B @ np.append(rest[2] + V(0, (-.2 if k[0] == 'F' else .2) * (1 if s > 0 else .2), .14), 1))[:3]; w[2] = max(rest[2][2], w[2]); tg = tg * (1 - t) + w * t
            W['leg' + k], W['hoof' + k], _ = two_bone(rest, tg, B[:3, :3] @ pl, pl)(top)
        return [W[q] for q in QB]
    P0 = lambda: {q: np.array(v, float) for q, v in BASE.items()}; C = {}; u = K['body'][2] / .72; n = 30; fr = []; big = kind == 'elephant'
    for f in range(n):
        a = 2 * math.pi * f / n; p = P0(); p['body'][2] = .006 * u * math.sin(a); p['neck'][:] = [2.5 * math.sin(a), 0, 5 * math.sin(a + .5)]; p['hd'][:] = [2 * math.sin(a - .6), 0, 4 * math.sin(a + .2)]; p['jaw'][0] = 9 * math.sin(a) if big else 4 + 4 * math.sin(2 * a)
        p['tail'][:] = [3 * math.sin(a), 14 * math.sin(2 * a)]; p['top'][:] = [0, 14 * math.sin(a)]; fr.append(p)
    C['idle'] = dict(poses=fr, loop=True)
    n, st, step, lift, off = dict(wolf=(10, .46, .30, .17, (0, .46, .5, .96)), bear=(14, .56, .26, .13, (0, .25, .5, .75)), elephant=(20, .62, .42, .20, (0, .25, .5, .75)))[kind]; fr = []
    for f in range(n):                                             # wolves trot, heavy beasts walk one foot at a time
        ph = f / n; a = 2 * math.pi * ph; p = P0()
        for k, o in zip(('BL', 'FL', 'BR', 'FR') if kind != 'wolf' else ('BL', 'FR', 'BR', 'FL'), off): y, z, _ = gait(ph + o, step, st, lift); p[k][:] = [y, z]
        s2 = math.sin(2 * a); p['body'][:] = [0, 0, (.022 if kind == 'wolf' else -.02 + .015 * u) * s2, 2 * s2 if kind == 'wolf' else 0, (1.5 if big else 2.5) * math.sin(a), 2.5 * math.sin(a)]
        p['neck'][0] = (6 if kind == 'wolf' else 4) + 3 * math.sin(2 * a + 1); p['hd'][:] = [-4 - 2 * math.sin(2 * a), 0, -3 * math.sin(a)]; p['jaw'][0] = 12 * math.sin(a) if big else 8; p['tail'][:] = [18 if kind == 'wolf' else 4, 9 * math.sin(a)]; p['top'][0] = 1.5 * s2; fr.append(p)
    C['walk'] = dict(poses=fr, loop=True, stride=round(2 * step / st, 3))
    KEYS = dict(
        wolf=[(0, 's', {}), (4, 'o', dict(body=[0, .14, -.10, -3, 0, 0], neck=[8, 0, 0], hd=[-10, 0, 0], jaw=[10], tail=[-20, 0])), (6, 'i', dict(body=[0, -.24, .02, -12, 0, 0], neck=[-6, 0, 0], hd=[2, 0, 0], jaw=[40], tail=[26, 0], FR=[-.26, .16], FL=[-.22, .10])),
            (8, 'i', dict(body=[0, -.26, -.03, 7, 0, 0], neck=[16, 0, 8], hd=[6, 0, 14], jaw=[2], tail=[20, 0], FR=[-.24, 0], FL=[-.20, 0])), (10, 'l', dict(body=[0, -.20, -.03, 5, 0, 0], neck=[14, 0, -8], hd=[6, 0, -16], jaw=[2], tail=[20, 0], FR=[-.24, 0], FL=[-.20, 0])), (15, 's', {})],
        bear=[(0, 's', {}), (5, 'o', dict(body=[0, .22, .16, -32, 0, -10], neck=[10, 0, 10], hd=[14, 0, 8], jaw=[30], FR=[-.10, .95], FL=[.02, .42])), (7, 'i', dict(body=[0, -.10, -.02, 2, 0, 16], neck=[6, 0, -14], hd=[0, 0, -10], jaw=[26], FR=[-.62, .16], FL=[-.06, .0])),
            (9, 'o', dict(body=[0, -.12, -.05, 7, 0, 22], neck=[4, 0, -18], hd=[0, 0, -12], jaw=[10], FR=[-.40, 0], FL=[-.06, 0])), (16, 's', {})],
        elephant=[(0, 's', {}), (6, 'o', dict(body=[0, .14, .03, -7, 0, 0], neck=[-12, 0, 0], hd=[-12, 0, 0], jaw=[-100], FR=[-.20, .52], FL=[0, 0], top=[6, 0])), (9, 'i', dict(body=[0, -.24, -.06, 6, 0, 0], neck=[12, 0, 8], hd=[14, 0, 10], jaw=[-18], FR=[-.42, 0], top=[-6, 0])),
            (12, 'o', dict(body=[0, -.20, -.04, 4, 0, 0], neck=[4, 0, -10], hd=[-8, 0, -12], jaw=[-60], FR=[-.42, 0], top=[-4, 0])), (20, 's', {})])[kind]
    C['attack'] = dict(hit=dict(wolf=8, bear=7, elephant=9)[kind], poses=play(KEYS, BASE, KEYS[-1][0] + 1))
    if big: dn = dict(body=[0, 0, -.78, 5, 9, 4], neck=[14, 10, 12], hd=[18, 8, 10], jaw=[-62], tail=[-8, 10], top=[30, 24], FR=[-.35, 0], FL=[-.30, 0], BR=[.20, 0], BL=[.25, 0]); KD = [(0, 's', {}), (5, 'o', dict(body=[0, .10, .04, -8, -4, 0], neck=[-16, 0, 0], hd=[-12, 0, 0], jaw=[-95], FL=[-.1, .30])), (12, 'i', dn), (14, 'o', dict(dn, body=[0, 0, -.72, 4, 7, 4])), (17, 's', dn)]
    else: z = K['body'][2] - K['half']; dn = dict(body=[-.10 * u, 0, -z, 0, 84, 8], neck=[10, 0, 10], hd=[8, 0, 0], jaw=[14], tail=[0, 20], lay=[1]); KD = [(0, 's', {}), (4, 'o', dict(body=[0, .08, .02, -12, -8, 0], neck=[-16, 0, 0], jaw=[28], FR=[-.12, .2])), (8, 's', dict(body=[0, 0, -.25 * u, 8, 18, 3], neck=[12, 0, 0], jaw=[10])), (13, 'i', dn), (15, 'o', dict(dn, body=[-.10 * u, 0, -z + .035, 0, 78, 8])), (17, 's', dn)]
    C['death'] = dict(poses=play(KD, BASE, 20))
    for c in C.values(): c['mats'] = [pose(p) for p in c['poses']]
    return dict(bones=QB, clips=C)

HKB = ['body', 'head', 'wingR', 'tipR', 'wingL', 'tipL', 'tail', 'feet']
HAWK = dict(body=(0, 0, 1.75), head=(0, -.20, 1.82), wing=(.09, -.06, 1.80), tip=(.52, -.10, 1.84), tail=(0, .24, 1.74), feet=(0, .06, 1.66))
def hawk_rig():
    """Flies at the height of a person's head; the wings beat in every clip."""
    K = HAWK; BASE = dict(body=[0] * 6, head=[0, 0], wing=[0, 0], tip=[0], tail=[0, 0], feet=[0])
    def pose(p):
        b = p['body']; B = about(K['body'], eul(*b[3:6]), b[:3]); W = {'body': B, 'head': B @ about(K['head'], eul(p['head'][0], 0, p['head'][1])), 'tail': B @ about(K['tail'], eul(p['tail'][0], 0, p['tail'][1])), 'feet': B @ about(K['feet'], rx(p['feet'][0]))}
        for s, S in ((-1, 'R'), (1, 'L')): w, t = (V(s * K[q][0], *K[q][1:]) for q in ('wing', 'tip')); W['wing' + S] = B @ about(w, rz(s * p['wing'][1]) @ ry(-s * p['wing'][0])); W['tip' + S] = W['wing' + S] @ about(t, ry(-s * p['tip'][0]))
        return [W[q] for q in HKB]
    P0 = lambda: {q: np.array(v, float) for q, v in BASE.items()}; C = {}
    def beat(n, amp, lean, rise, glide=0):
        fr = []
        for f in range(n):
            ph = f / n; a = 2 * math.pi * ph; p = P0(); g = amp * (1 - glide * (.5 - .5 * math.cos(a / 2 * 2))); p['wing'][0] = 10 + g * math.cos(a); p['tip'][0] = -g * .6 * math.cos(a - 1.0) - 4; p['body'][2] = -rise * math.cos(a - .6); p['body'][3] = lean; p['head'][0] = -lean * .8; p['tail'][:] = [5 * math.sin(a), 0]; p['feet'][0] = 40; fr.append(p)
        return fr
    C['idle'] = dict(poses=beat(12, 38, -16, .05), loop=True); C['walk'] = dict(poses=beat(10, 40, 8, .05), loop=True, stride=2.6)
    C['attack'] = dict(hit=7, poses=play([(0, 's', dict(wing=[30, 0], feet=[40])), (4, 'o', dict(body=[0, .25, .35, -34, 0, 0], wing=[58, 8], tip=[-10], head=[24, 0], feet=[-10])), (7, 'i', dict(body=[0, -.45, -.55, -14, 0, 0], wing=[34, -10], tip=[16], head=[20, 0], feet=[-62], tail=[-18, 0])), (9, 'l', dict(body=[0, -.40, -.45, -20, 0, 0], wing=[-20, 0], tip=[-12], head=[16, 0], feet=[-50])), (12, 's', dict(body=[0, -.10, -.10, -16, 0, 0], wing=[40, 0], tip=[-10], feet=[10])), (15, 's', dict(wing=[30, 0], feet=[40]))], BASE, 16))
    lie = dict(body=[0, 0, -1.63, 4, 164, 20], head=[10, 30], wing=[-4, 22], tip=[6], tail=[6, 8], feet=[-20]); C['death'] = dict(poses=play([(0, 's', dict(wing=[30, 0], feet=[40])), (4, 'o', dict(body=[0, .1, .15, -30, 30, 20], wing=[60, 0], tip=[20])), (11, 'i', dict(lie, wing=[40, 10])), (13, 'o', dict(lie, body=[0, 0, -1.55, 4, 160, 20], wing=[14, 16])), (16, 's', lie)], BASE, 20))
    for c in C.values(): c['mats'] = [pose(p) for p in c['poses']]
    return dict(bones=HKB, clips=C)

def piker_clips(P):
    """A very long spear: upright at rest and on the march, levelled in both hands for the thrust."""
    C = human_clips(P); d = V(.02, .03, 1.0); d = d / np.linalg.norm(d)
    for n in ('idle', 'walk'):
        for f, p in enumerate(C[n]['poses']):
            dz = p['hR'][2] - (STAND['hR'][2] if n == 'idle' else .80); p['hR'] = np.array([-.42, -.22, .93 + dz * .5, *d, 0.]); p['eR'] = np.array([-.9, .5, -.3])
            if n == 'walk': p['chest'][2] *= .5; p['root'][5] *= .6; p['head'][2] *= .5; p['hR'][3:6] = [.02, -.10, 1]
    a = -48; D = V(*tc(a, 0, -1, .10)); D = D / np.linalg.norm(D); S = V(-.30, .02, .96)
    def lev(k=0, up=0): h = S + D * k + V(0, 0, up); return dict(hR=[*h, *D, 0], hL=[*(h + D * .46), *D, 0])
    A = dict(GUARD, root=[0, .04, -.05, 2, 0, a * .55], chest=[6, 0, a * .45], head=[2, 0, -a * .92], eR=[-.8, .6, -.2], eL=[.4, .3, -.9], fR=[-.17, .22, 0, 0, -50], fL=[.15, -.20, 0, 0, -4], **lev())
    low = dict(root=[0, 0, -.02, 0, 0, -8], chest=[4, 0, -4], head=[0, 0, 10], hR=[-.42, -.22, .93, *d, 0], hL=[.30, -.30, .92, .1, -.2, 1, 0], fR=[-.17, .14, 0, 0, -30], fL=[.16, -.11, 0, 0, 6])
    C['attack'] = dict(hit=7, poses=play([(0, 's', low), (4, 'o', dict(lev(-.12), root=[0, .12, -.06, -3, 0, a * .55])), (5, 'l', dict(lev(-.13), root=[0, .12, -.06, -3, 0, a * .55])), (7, 'i', dict(lev(.20), root=[0, -.20, -.11, 8, 0, a * .55], chest=[14, 0, a * .45], fL=[.15, -.42, 0, 0, -4], fR=[-.17, .24, .04, 26, -50])), (9, 'l', dict(lev(.18), root=[0, -.20, -.11, 8, 0, a * .55], chest=[13, 0, a * .45], fL=[.15, -.42, 0, 0, -4], fR=[-.17, .24, .04, 26, -50])), (13, 's', {}), (18, 's', low)], A, 19))
    for p in C['death']['poses'][6:]: p['hR'][3:7] = [-.75, .10, .62, 0]                                            # the long shaft ends up flat on the ground
    return {k: C[k] for k in ('idle', 'walk', 'attack', 'death')}

TRB = ['body', 'wheelF', 'wheelB', 'arm', 'load', 'weight']
TREB = dict(wf=(0, -1.05, .36), wb=(0, 1.05, .36), r=.36, arm=(0, -.15, 2.45), tip=(0, 1.70, .68), short=(0, -.78, 3.08))
RMB = ['body', 'wheelF', 'wheelB', 'beam']
RAM = dict(wf=(0, -.95, .38), wb=(0, .95, .38), r=.38)
def engine_rig(kind):
    """trebuchet: a long arm with a hanging weight. ram: a log that swings forward under a roof."""
    M = TREB if kind == 'trebuchet' else RAM; BASE = dict(body=[0] * 5, wh=[0, 0], arm=[0], load=[1], beam=[0, 0], sag=[0])
    def pose(p):
        b = p['body']; g = p['sag'][0]; B = about((0, 0, .4), eul(b[3], b[4], 0), b[:3]); W = [B] + [M4(t=(0, b[1] + s * .06 * g, 0)) @ about(M[q], rx(p['wh'][i])) for i, (q, s) in enumerate((('wf', -1), ('wb', 1)))]
        if kind == 'ram': return W + [B @ M4(t=(0, p['beam'][0], p['beam'][1]))]
        A = B @ about(M['arm'], rx(p['arm'][0])); q = (A @ np.append(V(*M['short']), 1))[:3]; return W + [A, A if p['load'][0] > .5 else M4(np.zeros((3, 3)), (A @ np.append(V(*M['tip']), 1))[:3]), M4(rx(b[3] * .3), q - rx(b[3] * .3) @ V(*M['short']))]
    P0 = lambda: {q: np.array(v, float) for q, v in BASE.items()}; C = {}; fr = []
    for f in range(20): p = P0(); a = 2 * math.pi * f / 20; p['arm'][0] = .6 * math.sin(a); p['beam'][0] = .02 * math.sin(a); fr.append(p)
    C['idle'] = dict(poses=fr, loop=True); n = 16; fr = []
    for f in range(n): ph = f / n; p = P0(); p['wh'][:] = 90 * ph; j = math.sin(4 * math.pi * ph); p['body'][:] = [0, 0, .012 * abs(j), .6 * j, .9 * math.sin(2 * math.pi * ph)]; p['arm'][0] = math.sin(4 * math.pi * ph + 1); p['beam'][0] = .05 * math.sin(2 * math.pi * ph); fr.append(p)
    C['walk'] = dict(poses=fr, loop=True, stride=round(math.pi / 2 * M['r'], 3))
    if kind == 'ram': C['attack'] = dict(hit=8, poses=play([(0, 's', {}), (5, 'o', dict(beam=[.55, .07], body=[0, .05, 0, -1, 0])), (8, 'i', dict(beam=[-.72, .05], body=[0, -.05, 0, 1.5, 0])), (9, 'l', dict(beam=[-.60, .04], body=[0, .05, .02, -2, 0])), (13, 's', dict(beam=[.18, .02])), (18, 's', {})], BASE, 19))
    else: C['shoot'] = dict(hit=8, poses=play([(0, 's', {}), (2, 'o', dict(arm=[-3])), (8, 'i', dict(arm=[112], body=[0, -.05, .01, 1.5, 0])), (9, 'l', dict(arm=[130], load=[0], body=[0, -.06, .01, 2, 0])), (12, 'o', dict(arm=[152], load=[0], body=[0, .04, 0, -1.5, 0])), (16, 's', dict(arm=[126], load=[0])), (20, 's', dict(arm=[138], load=[0])), (38, 's', dict(arm=[0], load=[0])), (41, 'l', dict(load=[0])), (42, 'l', {}), (45, 'l', {})], BASE, 46))
    C['death'] = dict(poses=play([(0, 's', {}), (3, 'o', dict(body=[0, 0, .08, 3, 4], arm=[20])), (9, 'i', dict(body=[0, 0, -.16, -4, -8], arm=[52], beam=[-.25, -.22], sag=[1], load=[0])), (11, 'o', dict(body=[0, 0, -.13, -3, -6], arm=[40], beam=[-.25, -.18], sag=[1], load=[0])), (14, 's', dict(body=[0, 0, -.16, -4, -8], arm=[46], beam=[-.25, -.22], sag=[1], load=[0]))], BASE, 18))
    for c in C.values(): c['mats'] = [pose(p) for p in c['poses']]
    return dict(bones=TRB if kind == 'trebuchet' else RMB, clips=C)

RIGS = dict(tank=tank_rig, copter=lambda: fly_rig('copter'), jet=lambda: fly_rig('jet'), airship=lambda: fly_rig('airship'), dragon=dragon_rig, human=lambda: human_rig(HUMAN), hero=lambda: human_rig(HERO), child=lambda: human_rig(CHILD), sentinel=lambda: human_rig(scaled(HUMAN, 1.5)), guard=lambda: human_rig(scaled(HUMAN, 1.75)), general=lambda: human_rig(scaled(HUMAN, 2.0)), emperor=lambda: human_rig(scaled(HUMAN, 3.5)), brute=lambda: human_rig(BRUTE, True), warlord=lambda: human_rig(WARLORD, True), gunner=lambda: human_rig(HUMAN, clips=gunner_clips), horse=horse_rig, horsebow=lambda: horse_rig(True), fieldgun=lambda: machine_rig(True),
            spider=lambda: spider_rig(1.0), spiderling=lambda: spider_rig(.62, .92), stalker=lambda: spider_rig(1.12, 1.28, 1.05), blob=blob_rig, machine=machine_rig, wagon=wagon_rig,
            wolf=lambda: quad_rig(WOLF, 'wolf'), bear=lambda: quad_rig(BEAR, 'bear'), elephant=lambda: quad_rig(ELEPHANT, 'elephant'), hawk=hawk_rig, piker=lambda: human_rig(HUMAN, clips=piker_clips), trebuchet=lambda: engine_rig('trebuchet'), ram=lambda: engine_rig('ram'))

def build():
    Cv = np.array([[1, 0, 0, 0], [0, 0, 1, 0], [0, -1, 0, 0], [0, 0, 0, 1]], float)
    js, data, off = {}, [], 0
    for name, fn in RIGS.items():
        r = fn(); clips, start = {}, 0
        for cn, c in r['clips'].items():
            n = len(c['mats']); e = dict(start=start, frames=n, loop=bool(c.get('loop')), hit=c.get('hit', -1))
            if 'stride' in c: e['stride'] = c['stride']
            clips[cn] = e; start += n
            for f in c['mats']:
                for m in f: data.append((Cv @ m @ Cv.T)[:3].reshape(12))
        js[name] = dict(bones=r['bones'], fps=FPS, clips=clips, frames=start, offset=off); off += start * len(r['bones']) * 12
    os.makedirs(OUT, exist_ok=True)
    np.array(data, '<f4').tofile(os.path.join(OUT, 'rigs.bin'))
    s = json.dumps(js, separators=(',', ':')).replace('},"', '},\n"'); open(os.path.join(OUT, 'rigs.json'), 'w', newline='\n').write(s + '\n')
    print('rigs:', ', '.join(f"{k} {len(v['bones'])} bones {v['frames']} frames" for k, v in js.items()), f'- {off * 4 // 1024} KB')

if __name__ == '__main__': build()
