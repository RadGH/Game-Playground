"""The `champion` skeleton: joints, which bones a point follows, and every clip.

  python tools/art/champion.py      writes assets/models/rigs.json and rigs.bin (about 15 s)

A clip is a list of key poses in metres for a 2.0 m person: hands go to a place and the weapon points along a direction, feet stand on
their balls; elbows, knees and wrists are worked out. Coats and capes are small chains that swing by themselves (see `cloth`).
Blender axes: facing -Y, right hand at -X. lean = forward, tilt = to the right, turn = + brings the right shoulder forward.
"""
import json, math, os, sys
import numpy as np
from hk_math import V, norm, rx, ry, rz
from form import smooth

HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.normpath(os.path.join(HERE, '../../assets/models')); FPS = 30
SK = ['FR', 'FL', 'L', 'BL', 'BR', 'R']; SKA = dict(FR=-28, FL=28, L=90, BL=150, BR=-150, R=-90)          # coat columns and where they hang (0 = front, + = left)
LOWER = ['hips', 'thighR', 'shinR', 'footR', 'toeR', 'thighL', 'shinL', 'footL', 'toeL'] + ['skirt' + k for k in SK] + ['hem' + k for k in SK]
UPPER = ['spine', 'chest', 'neck', 'head', 'shoulderR', 'armR', 'foreR', 'handR', 'gripR', 'shoulderL', 'armL', 'foreL', 'handL', 'gripL', 'weaponR', 'weaponL', 'cape1', 'cape2', 'cape3']
BONES = LOWER + UPPER; SPLIT = len(LOWER); B = {b: i for i, b in enumerate(BONES)}
SWAP = {i: B[b[:-1] + {'R': 'L', 'L': 'R'}[b[-1]]] if b[-1] in 'RL' and b[:5] not in ('skirt',) and b[:3] != 'hem' else i for b, i in B.items()}
for p in ('skirt', 'hem'):
    for a, b in (('FR', 'FL'), ('BR', 'BL'), ('R', 'L')): SWAP[B[p + a]], SWAP[B[p + b]] = B[p + b], B[p + a]

J = dict(hips=V(0, .0, 1.00), spine=V(0, .01, 1.12), chest=V(0, .02, 1.27), neck=V(0, .025, 1.565), head=V(0, .01, 1.655), shoulder=V(.06, .01, 1.50), sh=V(.205, .015, 1.505), el=V(.375, .030, 1.262), wr=V(.512, -.004, 1.035),
         hip=V(.105, 0, .965), kn=V(.118, -.012, .535), an=V(.125, .018, .105), ball=V(.135, -.115, .025))
FDIR = norm(J['wr'] - J['el']); ADIR = norm(J['el'] - J['sh']); HAX = V(0, -1, 0); HDIR = norm(FDIR - (FDIR @ HAX) * HAX); HN = norm(np.cross(HDIR, HAX))       # left hand: along the fingers, along the grip, out of the palm (to the body)
if HN[0] > 0: HN = -HN
HS = 1.22                                                            # big hands
J['grip'] = J['wr'] + (HDIR * .088 + HN * .026) * HS; J['kn_'] = J['wr'] + HDIR * .090 * HS                          # where a handle lies in the fist; the knuckles
def sd(k, s): p = J[k]; return V(s * p[0], p[1], p[2])
SKTOP, SKMID, SKLOW = 1.00, .56, .12
def skr(z): t = (SKTOP - z) / (SKTOP - SKLOW); return .165 + .135 * t, .125 + .150 * t                         # how wide a coat hangs by itself
def skp(k, z): a = math.radians(SKA[k]); w, d = skr(z); return V(math.sin(a) * w, -math.cos(a) * d + .005, z)
CAPE = [V(0, .150, 1.50), V(0, .195, 1.13), V(0, .225, .75), V(0, .25, .34)]

# ---------------------------------------------------------------- which bones a point follows (regions)
def _w(n): return np.zeros((n, 3))
def rigid(b): i = B[b]; return lambda P: np.tile([i, i, 0.], (len(P), 1))
def mixed(a, b, m): return lambda P: np.tile([B[a], B[b], m], (len(P), 1))
def _pick(P, parts):
    """parts: (mask, boneA, boneB, mix) later ones win."""
    o = _w(len(P))
    for k, a, b, m in parts: o[k] = np.stack([np.full(k.sum(), B[a]), np.full(k.sum(), B[b]), np.broadcast_to(m, len(P))[k]], 1)
    return o
def _side(P): return np.where(P[:, 0] < 0, 'R', 'L')
def sides(f):
    """A rule written for one side, used for whichever side a point is on."""
    def g(P):
        o = _w(len(P))
        for s, S in ((-1, 'R'), (1, 'L')):
            k = (P[:, 0] < 0) if s < 0 else (P[:, 0] >= 0)
            if k.any(): o[k] = f(P[k], s, S)
        return o
    return g
def _arm(P, s, S):
    sh, el, wr = sd('sh', s), sd('el', s), sd('wr', s); u, f, h = norm(el - sh), norm(wr - el), norm(V(s * HDIR[0], *HDIR[1:])); e = np.einsum
    a = smooth((P - sh - V(0, 0, .01)) @ norm(u + V(s * .9, 0, 0)), -.085, .055); b = smooth((P - el) @ norm(u + f), -.055, .055); c = smooth((P - wr) @ norm(f + h), -.028, .022)
    return _pick(P, [(np.ones(len(P), bool), 'shoulder' + S, 'arm' + S, a), ((b > 0) & (a >= .999), 'arm' + S, 'fore' + S, b), ((c > 0), 'fore' + S, 'hand' + S, c)])
arm = sides(_arm)
def _hand(P, s, S):
    """Palm and fingers: beyond the knuckles points follow `grip`, the bone that opens the fist."""
    wr = sd('wr', s); h = V(s * HDIR[0], *HDIR[1:]); f = norm(V(s * FDIR[0], *FDIR[1:])); t = (P - wr) @ h; n = (P - wr) @ V(s * HN[0], *HN[1:]); c = smooth((P - wr) @ norm(f + h), -.028, .022)
    return _pick(P, [(np.ones(len(P), bool), 'fore' + S, 'hand' + S, c)])
hand = sides(_hand)
fingers = sides(lambda P, s, S: _pick(P, [(np.ones(len(P), bool), 'hand' + S, 'grip' + S, smooth((P - sd('wr', s)) @ V(s * HDIR[0], *HDIR[1:]), .080 * HS, .100 * HS))]))
def _leg(P, s, S):
    hp, kn, an, bl = (sd(k, s) for k in ('hip', 'kn', 'an', 'ball')); z = P[:, 2]; one = np.ones(len(P), bool)
    a = 1 - smooth(z - .35 * (np.abs(P[:, 0]) - .1), .86, 1.03); b = 1 - smooth(z, kn[2] - .065, kn[2] + .065); c = 1 - smooth(z + .35 * (P[:, 1] - an[1]), an[2] - .035, an[2] + .05); t = smooth(-(P[:, 1] - bl[1]), -.025, .025)
    return _pick(P, [(one, 'hips', 'thigh' + S, a), (b > 0, 'thigh' + S, 'shin' + S, b), (c > 0, 'shin' + S, 'foot' + S, c), ((t > 0) & (c >= .999), 'foot' + S, 'toe' + S, t)])
leg = sides(_leg)
def torso(P):
    """Trunk and neck; the shoulders pull the cloth round the armpits with them."""
    x, z = P[:, 0], P[:, 2]; one = np.ones(len(P), bool); a = smooth(z, 1.02, 1.16); b = smooth(z, 1.17, 1.33); n = smooth(z, 1.545, 1.60); h = smooth(z, 1.625, 1.67)
    o = _pick(P, [(one, 'hips', 'spine', a), (b > 0, 'spine', 'chest', b), (n > 0, 'chest', 'neck', n), (h > 0, 'neck', 'head', h)])
    for s, S in ((-1, 'R'), (1, 'L')):
        k = (s * x > .07) & (z > 1.34) & (z < 1.56); m = smooth(s * x, .07, .22) * smooth(z, 1.34, 1.44) * .85
        o[k] = np.stack([np.full(k.sum(), B['chest']), np.full(k.sum(), B['shoulder' + S]), m[k]], 1)
    return o
def pad(k=.55): return sides(lambda P, s, S: _pick(P, [(np.ones(len(P), bool), 'shoulder' + S, 'arm' + S, k)]))
_ANG = sorted((a, k) for k, a in SKA.items())
def skirt(P):
    """Coats, robes and tassets below the belt: six columns, each with a bend at knee height."""
    o = _w(len(P)); az = np.degrees(np.arctan2(P[:, 0], -(P[:, 1] - .005)))
    for i, (p, t) in enumerate(zip(P, az)):
        if p[2] >= SKTOP + .012: o[i] = (B['hips'], B['hips'], 0) if p[2] < 1.05 else (B['hips'], B['spine'], float(smooth(p[2], 1.02, 1.16))); continue
        q = [a for a, _ in _ANG]; j = np.searchsorted(q, t) % 6; a0, k0 = _ANG[j - 1]; a1, k1 = _ANG[j]; w = ((t - a0) % 360) / ((a1 - a0) % 360); w = float(smooth(w, .0, 1.)); pre = 'skirt' if p[2] > SKMID else 'hem'
        o[i] = (B[pre + k0], B[pre + k1], w)
    return o
def cape(P):
    z = P[:, 2]; one = np.ones(len(P), bool); a = 1 - smooth(z, 1.38, 1.50); b = 1 - smooth(z, 1.02, 1.24); c = 1 - smooth(z, .64, .86)
    return _pick(P, [(one, 'chest', 'cape1', a), (b > 0, 'cape1', 'cape2', b), (c > 0, 'cape2', 'cape3', c)])
def mantle(P):
    """Collars, half capes and hoods lying over the shoulders."""
    x = P[:, 0]; o = _w(len(P)); t = np.abs(x); S = P[:, 2]
    for i, p in enumerate(P):
        s = 'R' if x[i] < 0 else 'L'; m = float(smooth(t[i], .07, .20)); d = float(smooth(t[i], .19, .30))
        o[i] = (B['shoulder' + s], B['arm' + s], d * .8) if d > 0 else (B['chest'], B['shoulder' + s], m)
    return o
REG = dict(torso=torso, arm=arm, hand=hand, fingers=fingers, leg=leg, skirt=skirt, cape=cape, mantle=mantle)

# ---------------------------------------------------------------- posing
def M4(R=np.eye(3), t=(0, 0, 0)): m = np.eye(4); m[:3, :3] = R; m[:3, 3] = t; return m
def about(p, R, loc=(0, 0, 0)): p = V(*p); return M4(R, p - R @ p + V(*loc))
def eul(lean=0, tilt=0, turn=0): return rz(turn) @ ry(-tilt) @ rx(lean)
def frame(d, pole):
    d = norm(d); p = np.asarray(pole, float) - (np.asarray(pole, float) @ d) * d
    if np.linalg.norm(p) < 1e-3: p = V(0, 0, 1) - d[2] * d + V(1e-3, 0, 0)
    p = norm(p); return np.stack([d, p, np.cross(d, p)], 1)
def spin(ax, deg):
    k = norm(ax); K = np.array([[0, -k[2], k[1]], [k[2], 0, -k[0]], [-k[1], k[0], 0]]); a = math.radians(deg); return np.eye(3) + math.sin(a) * K + (1 - math.cos(a)) * K @ K
def two(rest, top, tgt, pole, pole0):
    a, b, c = rest; l1, l2 = np.linalg.norm(b - a), np.linalg.norm(c - b); d = tgt - top; L = np.linalg.norm(d); L2 = min(max(L, abs(l1 - l2) + .03), (l1 + l2) * .996); d = norm(d); tgt = top + d * L2
    p = pole - (pole @ d) * d; p = norm(p) if np.linalg.norm(p) > 1e-3 else norm(np.cross(d, V(1, .1, 0))); x = (l1 * l1 - l2 * l2 + L2 * L2) / (2 * L2); h = math.sqrt(max(0, l1 * l1 - x * x)); mid = top + d * x + p * h
    A = frame(mid - top, p) @ frame(b - a, pole0).T; C = frame(tgt - mid, p) @ frame(c - b, pole0).T; return M4(A, top - A @ a), M4(C, mid - C @ b), tgt
P3 = lambda M, p: (M @ np.append(p, 1))[:3]

EASE = {'s': lambda t: t * t * (3 - 2 * t), 'l': lambda t: t, 'i': lambda t: t * t, 'o': lambda t: 1 - (1 - t) ** 2, 'b': lambda t: 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2}
def play(keys, base, frames):
    full = []
    for k in keys: p = {a: np.array(b, float) for a, b in base.items()}; p.update({a: np.array(b, float) for a, b in k[2].items()}); full.append((k[0], k[1], p))
    out = []
    for f in range(frames):
        i = max([j for j in range(len(full)) if full[j][0] <= f] or [0]); j = min(i + 1, len(full) - 1); (f0, _, a), (f1, e, b) = full[i], full[j]; t = EASE[e]((f - f0) / (f1 - f0)) if f1 > f0 else 0; out.append({k: a[k] * (1 - t) + b[k] * t for k in a})
    return out
def more(p, **k): q = dict(p); q.update(k); return q

# root: x y z lean tilt turn | sp, ch, hd: lean tilt turn | hR/hL: place of the grip (as seen from an untwisted chest), direction of the weapon, roll | eR/eL: where the elbow goes
# fR/fL: ball of the foot x y z, pitch (+ = heel up), yaw | g: how open the right and left fists are (0 grip .. 1 flat) | w: wrist bend | up: shoulders lifted | arr: 0 hides weaponR
STAND = dict(root=[0, 0, -.012, 0, 0, -6], sp=[0, 0, 0], ch=[0, 0, -4], hd=[0, 0, 10], hR=[-.40, -.17, 1.06, -.12, -.34, 1, 0], hL=[.37, -.13, 1.00, -.10, -.75, .70, 0], eR=[-.8, .8, -.2], eL=[.8, .8, -.2],
             fR=[-.150, -.06, 0, 0, -20], fL=[.150, -.15, 0, 0, 14], g=[0, .25], w=[0, 0], up=[0, 0], arr=[1, 1])
READY = more(STAND, root=[0, .0, -.040, 0, 0, -14], sp=[1, 0, -3], ch=[1, 0, -5], hd=[-3, 0, 22], hR=[-.39, -.25, 1.10, -.10, -.30, 1, 0], hL=[.31, -.33, 1.14, -.20, -.70, .85, 0], g=[0, .35], fR=[-.175, .07, 0, 0, -26], fL=[.165, -.24, 0, 0, 10])

def pose(p, k=1.0):
    W = {}; r = p['root']; W['hips'] = about(J['hips'], eul(*r[3:6]), r[:3]); W['spine'] = W['hips'] @ about(J['spine'], eul(*p['sp'])); C = W['chest'] = W['spine'] @ about(J['chest'], eul(*p['ch']))
    hd = p['hd']; W['neck'] = C @ about(J['neck'], eul(hd[0] * .4, hd[1] * .4, hd[2] * .4)); W['head'] = W['neck'] @ about(J['head'], eul(hd[0] * .6, hd[1] * .6, hd[2] * .6))
    for i, (s, S) in enumerate(((-1, 'R'), (1, 'L'))):
        h = p['h' + S]; sh, el, wr, gr = (sd(q, s) for q in ('sh', 'el', 'wr', 'grip')); hd0 = V(s * HDIR[0], *HDIR[1:]); tgt = V(*h[:3]); d = norm(h[3:6])
        reach = tgt - sh; lift = 26 * float(smooth(reach[2], -.15, .45)) + p['up'][i]; fwd = 16 * float(smooth(-reach[1], .15, .5)) * (1 if abs(reach[0]) < .5 else .5)
        SH = about(sd('shoulder', s), rz((-fwd if s < 0 else fwd) * -1) @ ry(-s * lift)); W['shoulder' + S] = C @ SH; top = P3(SH, sh); F = norm(tgt - top); open_ = p['g'][i]
        for _ in range(4):
            R = frame(d, F) @ frame(HAX, hd0).T; R = spin(d, h[6]) @ R; R = R @ spin(HAX, p['w'][i] * s); w = tgt - R @ (gr - wr); A, Bm, end = two((sh, el, wr), top, w, V(*p['e' + S]), V(0, 1, -.0)); F = norm(end - P3(A, el))
        W['arm' + S], W['fore' + S], H = C @ A, C @ Bm, M4(R, end - R @ wr); W['hand' + S] = C @ H; kn = sd('kn_', s); G = about(kn, spin(HAX, s * -52 * open_)); W['grip' + S] = C @ H @ G; W['weapon' + S] = W['hand' + S] @ (np.diag([1, 1, 1, 1.]) if p['arr'][i] > .5 else about(gr, np.eye(3) * 1e-4))
    fw = W['hips'][:3, :3] @ V(0, -1, 0)
    for s, S in ((-1, 'R'), (1, 'L')):
        f = p['f' + S]; hp, kn, an, bl = (sd(q, s) for q in ('hip', 'kn', 'an', 'ball')); Y = rz(f[4]); R = Y @ rx(f[3]); tgt = V(f[0], f[1], bl[2] + f[2]) + R @ (an - bl)
        if 'free' in p and p['free'][0] > .5: pass
        top = P3(W['hips'], hp); pole = norm(norm(fw) * .7 + Y @ V(0, -1, .25)); A, Bm, end = two((hp, kn, an), top, tgt, pole, V(0, -1, 0)); W['thigh' + S], W['shin' + S] = A, Bm; W['foot' + S] = M4(R, end - R @ an); W['toe' + S] = W['foot' + S] @ about(bl + V(0, 0, 0), rx(-min(max(f[3], 0), 50)))
    return W

# ---------------------------------------------------------------- cloth: chains that hang from the hips and the shoulders
COLS = [[skp(k, z) for z in (SKTOP, SKMID, SKLOW)] for k in SK] + [CAPE]
CA = np.zeros((7, 4, 3)); CN = np.array([3] * 6 + [4])
for _i, _c in enumerate(COLS): CA[_i, :len(_c)] = _c
import numba as nb
@nb.njit(cache=True)
def _nrm(v): return v / (math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) + 1e-9)
@nb.njit(cache=True)
def mv(M, v): return np.array([M[0, 0] * v[0] + M[0, 1] * v[1] + M[0, 2] * v[2], M[1, 0] * v[0] + M[1, 1] * v[1] + M[1, 2] * v[2], M[2, 0] * v[0] + M[2, 1] * v[1] + M[2, 2] * v[2]])
@nb.njit(cache=True)
def _sim(H, C, A, Bb, ra, rb, CA, CN, order, n, fps, SUB):
    """Chains of points: gravity, swing, pulled softly to their own hanging shape, kept off the legs and the ground. Returns their places for the last n frames."""
    out = np.zeros((n, 7, 4, 3)); g = np.array([0., 0., -9.5]); dt = 1 / fps / SUB; cur = np.zeros((7, 4, 3)); old = cur.copy(); f0 = order[0]; up1 = np.array([0., 1., 0.])
    for ci in range(7):
        M = H[f0] if ci < 6 else C[f0]
        for j in range(CN[ci]): cur[ci, j] = mv(M[:3, :3], CA[ci, j]) + M[:3, 3]
    old[:] = cur
    for oi in range(len(order)):
        f = order[oi]; p0 = order[oi - 1] if oi else f
        for q in range(SUB):
            t = (q + 1) / SUB; Hm = H[p0] * (1 - t) + H[f] * t; Cm = C[p0] * (1 - t) + C[f] * t; a_ = A[p0] * (1 - t) + A[f] * t; b_ = Bb[p0] * (1 - t) + Bb[f] * t; HR = Hm[:3, :3].copy(); CR = Cm[:3, :3].copy()
            for ci in range(7):
                M = Hm if ci < 6 else Cm; MR = HR if ci < 6 else CR; cur[ci, 0] = mv(MR, CA[ci, 0]) + M[:3, 3]; old[ci, 0] = cur[ci, 0]; o_ = mv(HR, _nrm(CA[ci, 0] * np.array([1., 1., 0.]))) if ci < 6 else mv(HR, up1)
                for j in range(1, CN[ci]):
                    rest = mv(MR, CA[ci, j]) + M[:3, 3]; stiff = (.045 if ci < 6 else .020) / j; x = cur[ci, j] + (cur[ci, j] - old[ci, j]) * (.935 if ci < 6 else .925) + g * dt * dt; x = x + (rest - x) * stiff; upn = cur[ci, j - 1].copy(); d0 = CA[ci, j] - CA[ci, j - 1]; L = math.sqrt((d0 * d0).sum())
                    for _ in range(2):
                        for k in range(6):
                            a, b = a_[k], b_[k]; ab = b - a; ll = (ab * ab).sum() + 1e-9; u = min(1., max(0., ((x - a) * ab).sum() / ll)); d = x - a - ab * u; e = math.sqrt((d * d).sum()); r = ra[k] + (rb[k] - ra[k]) * u + (.060 if ci < 6 else .06)
                            if e < r: x = x + _nrm(d / (e + 1e-9) * .5 + o_ * .8) * (r - e)
                            if ci < 6 and j == 2:
                                m = (upn + x) / 2; u = min(1., max(0., ((m - a) * ab).sum() / ll)); d = m - a - ab * u; e = math.sqrt((d * d).sum()); r = ra[k] + (rb[k] - ra[k]) * u + .050
                                if e < r: x = x + _nrm(o_ + d * .5) * (r - e) * 1.2
                        if ci == 6:
                            z = mv(CR.T, x - Cm[:3, 3]); lim = .165 + .03 * j
                            if z[1] < lim and z[2] > .85: z[1] = lim; x = mv(CR, z) + Cm[:3, 3]
                            y = mv(HR.T, x - Hm[:3, 3]); far = -9.                   # the cape hangs outside the coat: behind the furthest coat chain at its height
                            for i in range(6):
                                for jj in range(1, 3):
                                    s0 = mv(HR.T, cur[i, jj - 1] - Hm[:3, 3]); s1 = mv(HR.T, cur[i, jj] - Hm[:3, 3])
                                    if min(s0[2], s1[2]) - .12 <= y[2] <= max(s0[2], s1[2]): w_ = min(1., max(0., (y[2] - s0[2]) / (s1[2] - s0[2] - 1e-9))); far = max(far, s0[1] + (s1[1] - s0[1]) * w_)
                            if y[1] < far + .075: y[1] = far + .075; x = mv(HR, y) + Hm[:3, 3]
                        x = upn + _nrm(x - upn) * L
                        if x[2] < .03: x[2] = .03
                    old[ci, j] = cur[ci, j]; cur[ci, j] = x
            for _ in range(2):
                for i in range(6):
                    i2 = (i + 1) % 6
                    for j in range(1, 3):
                        r0 = CA[i, j] - CA[i2, j]; L = math.sqrt((r0 * r0).sum()); d = cur[i2, j] - cur[i, j]; e = math.sqrt((d * d).sum()); k = 0.
                        if e > L * 1.22: k = e - L * 1.22
                        elif e < L * .72: k = e - L * .72
                        if k != 0.: z = d / (e + 1e-9) * k * .35; cur[i, j] += z; old[i, j] += z * .6; cur[i2, j] -= z; old[i2, j] -= z * .6
            for _ in range(2):                                             # the cloth between two chains must clear the legs as well
                for i in range(6):
                    i2 = (i + 1) % 6; o_ = mv(HR, _nrm((CA[i, 0] + CA[i2, 0]) * np.array([1., 1., 0.])))
                    for j in range(1, 3):
                        for h in range(2):
                            x = (cur[i, j] + cur[i2, j]) / 2
                            if h: x = (x + (cur[i, j - 1] + cur[i2, j - 1]) / 2) / 2
                            x = x + o_ * (.052 + .012 * j)                       # cloth hangs in a curve, not in a straight line between two chains
                            for k in range(6):
                                a, b = a_[k], b_[k]; ab = b - a; ll = (ab * ab).sum() + 1e-9; u = min(1., max(0., ((x - a) * ab).sum() / ll)); d = x - a - ab * u; e = math.sqrt((d * d).sum()); r = ra[k] + (rb[k] - ra[k]) * u + .052
                                if e < r: p = _nrm(d / (e + 1e-9) * .4 + o_ * .9) * (r - e) * (1.5 if h else .9); cur[i, j] += p; cur[i2, j] += p; old[i, j] += p * .5; old[i2, j] += p * .5
        if oi >= len(order) - n: out[oi - (len(order) - n)] = cur
    return out
def cloth(Ws, loop, back=False):
    """Adds the coat and cape bones to a clip's poses. A loop is run several times so that its end meets its start."""
    n = len(Ws); A = np.zeros((n, 6, 3)); E = np.zeros((n, 6, 3)); ra = np.array([.100, .100, .092] * 2); rb = np.array([.094, .090, .065] * 2)
    for f, W in enumerate(Ws):
        for i, (s, S) in enumerate(((-1, 'R'), (1, 'L'))): q = [P3(W['thigh' + S], sd('hip', s)), P3(W['thigh' + S], sd('kn', s)), P3(W['shin' + S], sd('an', s)), P3(W['foot' + S], sd('ball', s))]; A[f, i * 3:i * 3 + 3] = q[:3]; E[f, i * 3:i * 3 + 3] = q[1:]
    order = np.array(list(range(n)) * 5 if loop else [0] * 30 + list(range(n))); T = _sim(np.array([W['hips'] for W in Ws]), np.array([W['chest'] for W in Ws]), A, E, ra, rb, CA, CN, order, n, FPS, 6)
    if back:                                                               # clips that end where they began hang still again at the end
        k = min(9, n // 2); loc = lambda f, ci: np.linalg.inv(Ws[f]['hips'] if ci < 6 else Ws[f]['chest']); M_ = lambda f, ci: Ws[f]['hips'] if ci < 6 else Ws[f]['chest']
        for f in range(n - k, n):
            t = float(smooth(f, n - k - 1, n - 1))
            for ci in range(7):
                for j in range(1, CN[ci]): T[f, ci, j] = T[f, ci, j] * (1 - t) + P3(M_(f, ci), P3(loc(0, ci), T[0, ci, j])) * t
    for f, W in enumerate(Ws):
        for ci in range(7):
            base = (W['hips'] if ci < 6 else W['chest'])[:3, :3]; o0 = norm(CA[ci, 0] * V(1, 1, 0)) if ci < 6 else V(0, 1, 0)
            for j in range(1, CN[ci]):
                a0, b0 = CA[ci, j - 1], CA[ci, j]; c = T[f, ci]; R = frame(c[j] - c[j - 1], base @ o0) @ frame(b0 - a0, o0).T; W[('skirt' + SK[ci] if j == 1 else 'hem' + SK[ci]) if ci < 6 else f'cape{j}'] = M4(R, c[j - 1] - R @ a0)
    return Ws

# ---------------------------------------------------------------- clips
def tc(turn, *v): return list(rz(-turn) @ V(*v))
def gait(ph, back, front, stance, lift, toe=48, heel=-16):
    """The ball of a foot through one stride: (forward place, height, pitch)."""
    ph %= 1
    if ph < stance:
        t = ph / stance; y = -front + (front + back) * t; e = max(0, (t - .55) / .45); h = max(0, 1 - t / .22); return y, 0, toe * e * e * (3 - 2 * e) + heel * h
    t = (ph - stance) / (1 - stance); e = t * t * (3 - 2 * t); return back - (front + back) * e, lift * math.sin(math.pi * min(1, t * 1.05) ** .8) if t < .95 else 0, (toe + 26 * math.sin(math.pi * min(1, t * 1.6))) * (1 - e) ** 1.3 + heel * e ** 2

def clips():
    C = {}; sin, cos, pi = math.sin, math.cos, math.pi; arr = lambda d: {k: np.array(v, float) for k, v in d.items()}
    def breathe(n, base, k=1.0):
        fr = []
        for f in range(n):
            a = 2 * pi * f / n; s = sin(a); p = arr(base); p['root'][0] += .012 * k * sin(a); p['root'][2] += -.004 + .004 * cos(2 * a); p['root'][4] += 1.2 * k * sin(a); p['sp'][0] += .8 * s; p['ch'][0] -= 1.6 * s; p['ch'][1] -= 1.6 * k * sin(a); p['hd'][2] += 5 * k * sin(a + .6); p['hd'][0] += 1.3 * s; p['up'] += 1.6 * s
            for h in ('hR', 'hL'): p[h][2] += .008 * sin(a - .7)
            p['hR'][3] += .03 * sin(a); p['hR'][4] += .03 * cos(a); p['hL'][1] += .006 * sin(a + 1); p['g'][1] += .08 * s; fr.append(p)
        return fr
    C['idle'] = dict(poses=breathe(72, READY), loop=True)
    calm = more(STAND, root=[.018, 0, -.012, -1, 1.5, -10], sp=[-1, -1, 0], ch=[-2, -1, -2], hd=[1, 1, 12], hR=[-.40, -.19, 1.08, -.03, -.10, 1, 0], hL=[.36, -.13, 1.00, -.10, -.70, .70, 0], fR=[-.125, -.07, 0, 0, -14], fL=[.175, -.17, 0, 0, 24], g=[0, .3])
    C['stand'] = dict(poses=breathe(96, calm, 1.3), loop=True)
    def go(n, back, front, st, lift, bobk, lean, sway, armk, drop, run):
        fr = []
        for f in range(n):
            ph = f / n; p = arr(STAND); c = cos(2 * pi * ph); s = sin(2 * pi * ph)                     # right foot lands at ph 0
            for S, o, x in (('R', 0, -1), ('L', .5, 1)): y, z, a = gait(ph + o, back, front, st, lift); p['f' + S][:] = [x * (.095 if run else .11), y - .05, z, a, x * 5]
            bob = cos(4 * pi * (ph - (.17 if run else .10))); p['root'][:] = [-.016 * sin(2 * pi * (ph + .02)), -.02, drop - bobk * bob, lean, 2.5 * s, 9 * c * sway]; p['sp'][:] = [lean * .35, -1.5 * s, -6 * c * sway]; p['ch'][:] = [lean * .5 + 2 * bob, -1.5 * s, -12 * c * sway]; p['hd'][:] = [-lean * 1.25 - 1.2 * bob, .8 * s, 9 * c * sway]
            p['hR'][:] = [-.345, -.20 + .17 * armk * c, 1.14 + .03 * armk * abs(c) + .012 * bob, -.14, (-.26 if run else -.28) - .10 * c * armk, 1, 0]; p['hL'][:] = [.30 + .03 * c, -.17 - .25 * armk * c, 1.08 + .10 * armk * max(0, c) + .03 * armk * abs(c), -.20, -.80, .75 + .2 * c * armk, 0]; p['g'][:] = [0, .2]; p['eL'][:] = [.75, .9, -.1]; p['eR'][:] = [-.85, .9, 0]; fr.append(p)
        return fr
    C['run'] = dict(poses=go(20, .50, .34, .36, .20, .034, 9, 1.0, 1.0, -.075, True), loop=True, stride=round(.84 / .36, 3))
    C['walk'] = dict(poses=go(32, .36, .30, .60, .10, .016, 3, .6, .6, -.045, False), loop=True, stride=round(.66 / .60, 3))
    G = READY
    # cast1: the free hand winds back to the shoulder and throws; the weapon swings the other way
    C['cast1'] = dict(hit=7, src='handL', poses=play([(0, 's', {}),
        (4, 'o', dict(root=[0, .05, -.05, -3, 0, 14], sp=[-3, 0, 8], ch=[-6, -3, 22], hd=[2, 0, -38], hL=[.36, .05, 1.52, -.7, -.5, .5, 0], eL=[.9, .5, -.3], hR=[-.26, -.34, 1.16, .05, -.5, 1, 0], g=[0, .55], up=[0, 6])),
        (7, 'i', dict(root=[0, -.10, -.07, 6, 0, -22], sp=[4, 0, -8], ch=[9, 2, -26], hd=[-8, 0, 44], hL=[.13, -.58, 1.54, -.95, -.25, .1, 0], eL=[.6, .2, -.8], w=[0, -48], hR=[-.44, .0, 1.10, -.22, -.30, 1, 0], g=[0, 1], fR=[-.175, .08, 0, 22, -26], fL=[.165, -.30, 0, 0, 8])),
        (9, 'o', dict(root=[0, -.10, -.075, 7, 0, -24], sp=[5, 0, -8], ch=[10, 2, -28], hd=[-8, 0, 46], hL=[.11, -.58, 1.50, -.95, -.25, .1, 0], eL=[.6, .2, -.8], w=[0, -40], hR=[-.45, .03, 1.08, -.22, -.28, 1, 0], g=[0, .95], fR=[-.175, .08, 0, 24, -26], fL=[.165, -.30, 0, 0, 8])), (15, 's', {})], G, 16))
    # cast2: both hands gather at the chest and push; the weapon is held across
    C['cast2'] = dict(hit=9, src='hands', poses=play([(0, 's', {}),
        (5, 'o', dict(root=[0, .08, -.07, -4, 0, 0], sp=[-3, 0, 0], ch=[-8, 0, 0], hd=[6, 0, 0], hR=[-.20, -.17, 1.33, -.25, -.35, 1, 0], hL=[.17, -.18, 1.31, -.8, -.6, .25, 0], eR=[-1, .5, -.1], eL=[1, .5, -.1], g=[0, .5], up=[4, 4])),
        (6, 'l', dict(root=[0, .085, -.07, -5, 0, 0], sp=[-3, 0, 0], ch=[-9, 0, 0], hd=[6, 0, 0], hR=[-.20, -.15, 1.34, -.25, -.30, 1, 0], hL=[.17, -.16, 1.32, -.8, -.6, .25, 0], eR=[-1, .5, -.1], eL=[1, .5, -.1], g=[0, .5], up=[4, 4])),
        (9, 'i', dict(root=[0, -.14, -.09, 9, 0, 0], sp=[5, 0, 0], ch=[11, 0, 0], hd=[-16, 0, 0], hR=[-.19, -.56, 1.53, -.30, -.15, 1, 0], hL=[.18, -.56, 1.56, -1, -.12, .25, 0], eR=[-.8, .2, -.6], eL=[.8, .2, -.6], g=[0, 1], w=[0, -52], fR=[-.18, .10, 0, 30, -18], fL=[.17, -.34, 0, 0, 8])),
        (13, 'o', dict(root=[0, -.14, -.095, 9, 0, 0], sp=[5, 0, 0], ch=[10, 0, 0], hd=[-15, 0, 0], hR=[-.20, -.54, 1.50, -.30, -.15, 1, 0], hL=[.19, -.54, 1.53, -1, -.12, .25, 0], eR=[-.8, .2, -.6], eL=[.8, .2, -.6], g=[0, .9], w=[0, -46], fR=[-.18, .10, 0, 30, -18], fL=[.17, -.34, 0, 0, 8])), (20, 's', {})], G, 21))
    # cast3: down low, then both arms and the weapon to the sky
    high = dict(root=[0, .03, .0, -6, 0, 0], sp=[-5, 0, 0], ch=[-10, 0, 0], hd=[-12, 0, 0], hR=[-.44, -.22, 1.88, -.10, -.14, 1, 0], hL=[.50, -.22, 1.88, -.6, -.7, .55, 0], eR=[-1, .2, -.2], eL=[1, .2, -.2], g=[0, 1], fR=[-.19, .03, 0, 0, -28], fL=[.19, -.13, 0, 0, 22])
    C['cast3'] = dict(hit=14, src='handL', poses=play([(0, 's', {}),
        (7, 's', dict(root=[0, -.04, -.17, 12, 0, 0], sp=[8, 0, 0], ch=[14, 0, 0], hd=[-4, 0, 0], hR=[-.33, -.34, .98, -.15, -.55, 1, 0], hL=[.30, -.38, .92, -.5, -1, -.1, 0], g=[0, .5], fR=[-.19, .07, 0, 12, -26], fL=[.18, -.22, 0, 0, 14])), (13, 'o', dict(high, root=[0, .03, .012, -8, 0, 0])), (15, 's', high), (20, 'l', dict(high, root=[0, .03, -.004, -5, 0, 0])), (28, 's', {})], G, 29))
    fr = []                                                                     # channel: leaning into a steady stream
    for f in range(30):
        a = 2 * pi * f / 30; p = arr(more(G, root=[0, -.05, -.10, 6, 0, -14], sp=[4, 0, -6], ch=[7, 0, -14], hd=[-10, 0, 28], hR=[-.40, -.22, 1.24, -.16, -.30, 1, 0], hL=[.12, -.56, 1.52, -.95, -.25, .15, 0], eL=[.7, .3, -.7], g=[0, 1], w=[0, -45], fR=[-.18, .13, 0, 16, -28], fL=[.17, -.33, 0, 0, 8])); p['root'][1] += .012 * sin(2 * a); p['ch'][2] += 2 * sin(a); p['hL'][0] += .018 * sin(a); p['hL'][2] += .014 * sin(2 * a); p['hR'][2] += .02 * cos(a); p['hd'][0] += sin(2 * a); p['g'][1] -= .08 * abs(sin(2 * a)); fr.append(p)
    C['channel'] = dict(poses=fr, loop=True, src='handL')
    # blows with the main hand
    C['swing1'] = dict(hit=7, poses=play([(0, 's', {}),
        (4, 'o', dict(root=[0, .06, -.04, -4, 0, -26], sp=[-4, 0, -10], ch=[-6, 4, -26], hd=[2, 0, 54], hR=[-.40, .08, 1.66, -.25, .55, 1, 0], eR=[-1, .3, 0], hL=[.27, -.38, 1.26, -.3, -1, .2, 0], up=[8, 0])),
        (7, 'i', dict(root=[0, -.14, -.10, 7, 0, 14], sp=[6, 0, 10], ch=[12, -4, 24], hd=[-8, 0, -40], hR=[-.02, -.54, 1.20, .35, -1, -.15, 0], hL=[.40, -.02, 1.12, -.2, -1, .2, 0], fR=[-.18, .10, 0, 30, -18], fL=[.18, -.36, 0, 0, 8])),
        (9, 'o', dict(root=[0, -.14, -.11, 9, 0, 20], sp=[7, 0, 12], ch=[16, -6, 32], hd=[-10, 0, -52], hR=[.24, -.38, 1.00, .95, -.45, -.35, 0], eR=[-.6, .2, -.7], hL=[.42, .05, 1.10, -.2, -1, .2, 0], fR=[-.18, .10, 0, 32, -18], fL=[.18, -.36, 0, 0, 8])), (16, 's', {})], G, 17))
    C['swing2'] = dict(hit=6, poses=play([(0, 's', {}),                            # back-hand from the left
        (4, 'o', dict(root=[0, .0, -.07, 3, 0, 20], sp=[3, 0, 10], ch=[5, 0, 30], hd=[-4, 0, -46], hR=[.20, -.30, 1.34, .95, .10, .45, 0], eR=[-.5, -.2, -.5], hL=[.42, -.02, 1.15, -.2, -1, .2, 0])),
        (6, 'i', dict(root=[0, -.12, -.09, 6, 0, -8], sp=[4, 0, -4], ch=[8, 2, -8], hd=[-8, 0, 16], hR=[-.24, -.58, 1.30, -.15, -1, .10, 0], hL=[.38, -.14, 1.18, -.2, -1, .2, 0], fR=[-.18, .08, 0, 22, -18], fL=[.18, -.33, 0, 0, 8])),
        (9, 'o', dict(root=[0, -.12, -.09, 4, 0, -24], sp=[2, 0, -12], ch=[2, 4, -34], hd=[-6, 0, 60], hR=[-.60, -.18, 1.36, -.90, -.10, .30, 0], hL=[.28, -.30, 1.20, -.2, -1, .2, 0], fR=[-.18, .08, 0, 22, -18], fL=[.18, -.33, 0, 0, 8])), (16, 's', {})], G, 17))
    C['stab'] = dict(hit=6, poses=play([(0, 's', {}),
        (3, 'o', dict(root=[0, .07, -.07, 0, 0, -30], sp=[2, 0, -10], ch=[2, 0, -22], hd=[-2, 0, 56], hR=[-.34, .14, 1.20, *tc(-62, 0, -1, .08), 0], eR=[-.5, 1, .2], hL=[.24, -.44, 1.28, -.3, -1, .2, 0])),
        (6, 'i', dict(root=[0, -.20, -.13, 8, 0, 14], sp=[5, 0, 10], ch=[8, 0, 20], hd=[-10, 0, -40], hR=[-.13, -.66, 1.36, *tc(44, 0, -1, 0), 0], eR=[-.6, .4, -.6], hL=[.42, .06, 1.12, -.2, -1, .2, 0], fR=[-.18, .14, 0, 34, -18], fL=[.18, -.42, 0, 0, 8])),
        (8, 'l', dict(root=[0, -.20, -.13, 8, 0, 14], sp=[5, 0, 10], ch=[8, 0, 20], hd=[-10, 0, -40], hR=[-.13, -.63, 1.35, *tc(44, 0, -1, 0), 0], eR=[-.6, .4, -.6], hL=[.42, .06, 1.12, -.2, -1, .2, 0], fR=[-.18, .14, 0, 34, -18], fL=[.18, -.42, 0, 0, 8])), (14, 's', {})], G, 15))
    two_ = lambda R, d, k=-.20: dict(hR=[*R, *d, 0], hL=[*(V(*R) + norm(V(*d)) * k), *d, 0])
    SM = more(G, **two_((-.20, -.34, 1.16), (-.15, -.45, 1)), g=[0, 0], eL=[.9, .3, -.3])
    C['smash'] = dict(hit=11, poses=play([(0, 's', {}),
        (7, 'o', dict(two_((-.06, .0, 1.92), (0, .75, .6)), root=[0, .09, .0, -7, 0, -4], sp=[-7, 0, 0], ch=[-14, 0, -6], hd=[6, 0, 8], eR=[-1, -.1, .2], eL=[1, -.1, .2], g=[0, 0], up=[10, 10], fR=[-.18, .05, 0, 10, -24])),
        (8, 'l', dict(two_((-.06, .01, 1.94), (0, .80, .5)), root=[0, .09, .01, -8, 0, -4], sp=[-7, 0, 0], ch=[-15, 0, -6], hd=[6, 0, 8], eR=[-1, -.1, .2], eL=[1, -.1, .2], g=[0, 0], up=[10, 10], fR=[-.18, .05, 0, 10, -24])),
        (11, 'i', dict(two_((-.03, -.56, 1.08), (0, -1, -.22)), root=[0, -.16, -.17, 14, 0, 0], sp=[10, 0, 0], ch=[18, 0, 2], hd=[-26, 0, 0], eR=[-.9, .2, -.4], eL=[.9, .2, -.4], g=[0, 0], fR=[-.19, .14, 0, 34, -18], fL=[.18, -.40, 0, 0, 10])),
        (14, 'o', dict(two_((-.03, -.53, .98), (0, -1, -.36)), root=[0, -.16, -.18, 15, 0, 0], sp=[11, 0, 0], ch=[20, 0, 2], hd=[-28, 0, 0], eR=[-.9, .2, -.4], eL=[.9, .2, -.4], g=[0, 0], fR=[-.19, .14, 0, 34, -18], fL=[.18, -.40, 0, 0, 10])), (23, 's', {})], G, 24))
    # a long staff in both hands: from the right, from the left, straight ahead; and a kick out of a jump
    lo = dict(fR=[-.18, .14, 0, 30, -18], fL=[.18, -.38, 0, 0, 8]); st = lambda R, d, **k: dict(two_(R, d, -.24), g=[0, 0], **k); SP = more(G, **st((-.22, -.30, 1.14), (-.30, -.62, .72)))
    C['pole1'] = dict(hit=6, poses=play([(0, 's', {}),
        (3, 'o', st((-.30, .02, 1.36), (-.86, .30, .42), root=[0, .05, -.04, -3, 0, -28], sp=[-3, 0, -10], ch=[-4, 0, -24], hd=[0, 0, 54], eR=[-.8, .6, -.2], eL=[.5, -.3, -.8])),
        (6, 'i', st((-.06, -.46, 1.20), (-.10, -1, .04), root=[0, -.14, -.10, 7, 0, 10], sp=[5, 0, 8], ch=[10, 0, 16], hd=[-8, 0, -30], eR=[-.9, .2, -.5], eL=[.8, .2, -.6], **lo)),
        (9, 'o', st((.14, -.38, 1.10), (.96, -.34, -.06), root=[0, -.14, -.11, 8, 0, 24], sp=[6, 0, 12], ch=[12, 0, 28], hd=[-10, 0, -54], eR=[-.8, 0, -.7], eL=[.7, .6, -.5], **lo)), (15, 's', {})], SP, 16))
    C['pole2'] = dict(hit=6, poses=play([(0, 's', {}),
        (3, 'o', st((.10, -.34, 1.36), (.92, -.16, .40), root=[0, .0, -.06, 2, 0, 24], sp=[2, 0, 10], ch=[3, 0, 28], hd=[-4, 0, -52], eR=[-.8, 0, -.7], eL=[.6, .7, -.4])),
        (6, 'i', st((-.10, -.46, 1.22), (.10, -1, .02), root=[0, -.14, -.10, 6, 0, -6], sp=[4, 0, -4], ch=[9, 0, -8], hd=[-8, 0, 16], eR=[-.9, .2, -.5], eL=[.8, .2, -.6], **lo)),
        (9, 'o', st((-.30, -.32, 1.16), (-.95, -.30, .06), root=[0, -.13, -.10, 5, 0, -26], sp=[3, 0, -12], ch=[4, 0, -30], hd=[-6, 0, 60], eR=[-.9, .5, -.3], eL=[.5, -.4, -.8], **lo)), (15, 's', {})], SP, 16))
    C['pole3'] = dict(hit=5, poses=play([(0, 's', {}),
        (3, 'o', st((-.26, .12, 1.18), (.10, -1, .12), root=[0, .07, -.08, -2, 0, -32], sp=[0, 0, -10], ch=[0, 0, -20], hd=[-2, 0, 58], eR=[-.5, 1, -.1], eL=[.7, .1, -.7])),
        (5, 'i', st((-.05, -.60, 1.28), (.03, -1, .10), root=[0, -.20, -.13, 9, 0, 8], sp=[6, 0, 6], ch=[10, 0, 10], hd=[-14, 0, -22], eR=[-.8, .2, -.6], eL=[.8, .3, -.6], fR=[-.18, .18, 0, 36, -18], fL=[.18, -.44, 0, 0, 8])),
        (7, 'l', st((-.05, -.57, 1.27), (.03, -1, .10), root=[0, -.20, -.13, 9, 0, 8], sp=[6, 0, 6], ch=[10, 0, 10], hd=[-14, 0, -22], eR=[-.8, .2, -.6], eL=[.8, .3, -.6], fR=[-.18, .18, 0, 36, -18], fL=[.18, -.44, 0, 0, 8])), (13, 's', {})], SP, 14))
    air = dict(root=[0, .06, .10, -30, 0, -52], sp=[-4, 0, -4], ch=[4, 0, -6], hd=[18, 0, 56], hR=[-.44, .22, 1.24, -.55, .35, .75, 0], eR=[-.6, .8, 0], hL=[.20, -.34, 1.34, -.3, -1, .4, 0], fR=[-.05, -.86, .98, -62, 0], fL=[.10, .06, .52, 46, 10], g=[0, 0])
    C['kick'] = dict(hit=5, poses=play([(0, 's', {}), (2, 'o', dict(root=[0, .02, -.16, 12, 0, -14], fR=[-.14, -.02, .10, 20, -10])), (5, 'i', air), (12, 'l', dict(air, fR=[-.05, -.84, .94, -60, 0], root=[0, .06, .08, -28, 0, -52])), (16, 'o', dict(root=[0, -.12, -.20, 14, 0, 4], fR=[-.16, -.40, 0, 0, -10], fL=[.18, .14, 0, 24, 12])), (22, 's', {})], G, 23))
    # a bow: the left hand holds it (weaponL), the right hand draws
    a = -66; d = V(*tc(a * .72, 0, -1, .03)); o = V(.20, -.02, 1.50); bow = o + d * .52; dr = lambda k: [*(bow - d * k + V(0, 0, .01)), -d[1] * .35, d[0] * .35, 1, 0]
    SH = more(G, root=[0, .02, -.05, 0, 0, a * .55], sp=[0, 0, a * .15], ch=[-1, 0, a * .30], hd=[0, 2, -a * .95], hL=[*bow, *norm(V(d[0] * .0 + .10, d[1] * .0, 1)), 0], hR=dr(.14), eR=[-.7, .8, .25], eL=[.3, .7, -.6], fR=[-.17, .17, 0, 0, -62], fL=[.16, -.20, 0, 0, -8], g=[.2, 0])
    low = more(G, hL=[.34, -.30, 1.10, .15, -.45, 1, 0], g=[.2, 0])
    C['shoot'] = dict(hit=11, src='weaponL', poses=play([(0, 's', low), (4, 's', {}), (9, 'o', dict(hR=dr(.56), g=[.1, 0])), (10, 'l', dict(hR=dr(.58), g=[.1, 0])), (11, 'l', dict(hR=dr(.64), g=[.7, 0], ch=[-3, 0, a * .30 - 6])), (14, 'o', dict(hR=dr(.72), g=[.8, 0], ch=[-3, 0, a * .30 - 8])), (21, 's', low)], SH, 22))
    # a roll: over the shoulder in .45 s and back on the feet
    tuck = dict(sp=[22, 0, 0], ch=[24, 0, 0], hd=[34, 0, 0], hR=[-.24, -.34, 1.02, -.3, -.5, 1, 0], hL=[.24, -.34, .98, -.3, -1, .2, 0], g=[0, .1]); fr = []
    for f in range(15):
        t = f / 14; e = t * t * (3 - 2 * t) * .35 + t * .65; k = sin(pi * min(1, t * 1.02)) ** .7; p = play([(0, 's', {}), (4, 'o', tuck), (10, 'l', tuck), (14, 's', {})], G, 15)[f]; p['roll'] = np.array([e * 360]); p['curl'] = np.array([k]); fr.append(p)
    C['dodge'] = dict(poses=fr)
    C['hit'] = dict(poses=play([(0, 's', {}), (2, 'o', dict(root=[0, .07, -.07, -8, 3, 6], sp=[-4, 0, 4], ch=[10, 4, 14], hd=[16, 6, 6], hR=[-.44, -.16, 1.08, -.45, -.5, 1, 0], hL=[.24, -.26, 1.26, -.5, -1, .3, 0], up=[10, 10], fR=[-.18, .14, 0, 8, -24])), (9, 's', {})], G, 10))
    lie = dict(root=[.02, .52, -.845, -88, 0, 8], sp=[2, 0, 0], ch=[0, 0, 4], hd=[6, 0, 26], hR=[-.62, .00, 1.42, -.55, -.15, .6, 0], hL=[.60, -.02, 1.22, .5, -.5, .6, 0], eR=[-.3, .1, -1], eL=[.3, .1, -1], fR=[-.20, -.40, .06, -74, -24], fL=[.22, -.36, .06, -70, 28], g=[.3, .6], up=[0, 0])
    knees = dict(root=[0, .10, -.47, 2, 2, 4], sp=[8, 0, 0], ch=[14, 2, 6], hd=[26, 4, 4], hR=[-.40, -.22, .98, -.5, -.6, .7, 0], hL=[.10, -.24, 1.16, -.6, -1, .1, 0], fR=[-.16, .46, .02, 62, -8], fL=[.16, .42, .02, 62, 8])
    C['death'] = dict(poses=play([(0, 's', {}), (5, 'o', dict(root=[0, .08, -.10, -7, 4, 10], sp=[6, 0, 4], ch=[16, 2, 12], hd=[22, 0, 6], hR=[-.44, -.18, 1.08, -.5, -.6, .8, 0], hL=[.10, -.22, 1.24, -.5, -1, .1, 0], fR=[-.17, .18, 0, 10, -20], fL=[.17, -.10, 0, 0, 14])), (14, 'i', knees), (18, 's', dict(knees, root=[0, .11, -.49, -4, 3, 4], hd=[10, 2, 6])),
        (22, 's', dict(knees, root=[0, .22, -.52, -28, 3, 6], sp=[4, 0, 0], ch=[6, 0, 4], hd=[18, 0, 10], hR=[-.54, -.10, 1.12, -.6, -.4, .6, 0], hL=[.46, -.14, 1.14, .1, -.8, .3, 0], fR=[-.18, .12, .0, 10, -14], fL=[.19, .0, .0, 4, 18])), (28, 'i', dict(lie, root=[.02, .50, -.86, -88, 0, 8], hd=[16, 0, 20])), (30, 'o', dict(lie, root=[.02, .51, -.82, -84, 0, 8], hd=[2, 0, 24])), (34, 's', lie)], G, 40))
    C['revive'] = dict(poses=play([(0, 's', lie), (5, 's', dict(lie, hd=[22, 0, 10], ch=[8, 0, 2])), (15, 's', dict(root=[0, .26, -.60, -14, 0, 2], sp=[16, 0, 0], ch=[18, 0, -4], hd=[8, 0, 4], hR=[-.44, -.16, .98, -.3, -.5, 1, 0], hL=[.46, .0, .82, -.2, -1, .1, 0], eL=[.6, .9, .2], fR=[-.18, -.02, 0, 0, -20], fL=[.20, -.20, 0, 0, 20], g=[0, .7])),
        (22, 's', dict(root=[0, .05, -.40, 12, 0, -4], sp=[8, 0, 0], ch=[10, 0, -2], hd=[4, 0, 6], hR=[-.40, -.28, 1.16, -.05, -.30, 1, 0], hL=[.28, -.34, .92, -.3, -1, .1, 0], fR=[-.17, .30, .01, 58, -10], fL=[.17, -.26, 0, 0, 10])), (31, 'o', dict(root=[0, 0, -.01, -5, 0, -8], sp=[-4, 0, 0], ch=[-9, 0, -4], hd=[-8, 0, 12], hR=[-.42, -.24, 1.30, -.08, -.22, 1, 0], hL=[.40, -.20, 1.16, -.2, -1, .4, 0], g=[0, .8])), (40, 's', {})], G, 41))
    mouth = dict(hL=[.07, -.235, 1.70, -.86, -.15, .50, 0], eL=[.85, .0, -.55], g=[0, .05], w=[0, 0]); C['drink'] = dict(hit=9, poses=play([(0, 's', {}), (4, 'o', dict(hL=[.26, -.16, 1.10, -.5, -1, .6, 0], g=[0, .05])), (9, 's', dict(mouth, hd=[-16, 0, 16], ch=[-4, 0, -6], sp=[-2, 0, -3])), (18, 'l', dict(mouth, hL=[.07, -.215, 1.735, -.86, .05, .50, 0], hd=[-26, 0, 14], ch=[-7, 0, -6], sp=[-3, 0, -3])), (26, 's', {})], G, 27))
    proud = dict(root=[0, 0, .0, -3, 0, -4], sp=[-3, 0, 0], ch=[-7, 0, -2], hd=[-5, 0, 6], fR=[-.19, .0, 0, 0, -26], fL=[.17, -.15, 0, 0, 16])
    C['show'] = dict(hit=30, poses=play([(0, 's', calm), (12, 's', dict(root=[0, .04, -.10, 4, 0, -24], sp=[4, 0, -8], ch=[6, 0, -14], hd=[4, 0, 30], hR=[-.38, -.10, .98, -.45, -.5, 1, 0], hL=[.18, -.34, 1.18, -.6, -1, .2, 0], g=[0, .4])),
        (24, 's', dict(proud, hR=[-.34, -.40, 1.62, .15, -.50, 1, 0], eR=[-1, .1, -.5], hL=[.44, -.12, 1.20, -.3, -1, .5, 0], g=[0, .8])), (30, 'o', dict(proud, hR=[-.33, -.28, 1.84, -.08, -.18, 1, 0], eR=[-1, .1, -.3], hL=[.48, -.12, 1.28, -.3, -1, .6, 0], g=[0, 1], hd=[-12, 0, -4])),
        (46, 'l', dict(proud, hR=[-.33, -.27, 1.85, -.10, -.14, 1, 0], eR=[-1, .1, -.3], hL=[.48, -.11, 1.30, -.3, -1, .6, 0], g=[0, 1], hd=[-13, 0, -2], root=[0, 0, .003, -4, 0, -3])), (60, 's', dict(hR=[-.42, -.26, 1.12, -.06, -.25, 1, 0], hL=[.34, -.24, 1.08, -.3, -1, .2, 0], hd=[2, 0, 14])), (74, 's', {})], G, 75))
    return C

def build(only=None):
    C = clips()
    for name, c in C.items():
        if only and name not in only: continue
        c['W'] = []
        for p in c['poses']:
            if 'roll' in p:                                                    # the whole body turns over, with the knees pulled up
                k = float(p['curl'][0]); a = float(p['roll'][0]); q = {x: np.array(y, float) for x, y in p.items()}; q['root'][:3] = [0, 0, -.045 * (1 - k)]; lg = lambda x: [x, -.42, .40, -20, 0]; q['fR'] = q['fR'] * (1 - k) + np.array(lg(-.13)) * k; q['fL'] = q['fL'] * (1 - k) + np.array(lg(.13)) * k
                W = pose(q); pv = V(0, -.16, .98); T = about(pv, rx(a), V(0, .16 * k, -.56 * k)); W = {b: T @ m for b, m in W.items()}
            else: W = pose(p)
            c['W'].append(W)
        cloth(c['W'], bool(c.get('loop')), not c.get('loop') and name not in ('death', 'revive'))
    return C


Cv = np.array([[1, 0, 0, 0], [0, 0, 1, 0], [0, -1, 0, 0], [0, 0, 0, 1]], float)
def write():
    C = build(); js, data, start = {}, [], 0
    for n, c in C.items():
        k = len(c['W']); e = dict(start=start, frames=k, loop=bool(c.get('loop')), hit=c.get('hit', -1))
        for q in ('stride', 'src'):
            if q in c: e[q] = c[q]
        js[n] = e; start += k
        for W in c['W']:
            for b in BONES: data.append((Cv @ W[b] @ Cv.T)[:3].reshape(12))
    R = {'champion': dict(bones=BONES, split=SPLIT, fps=FPS, clips=js, frames=start, offset=0)}; os.makedirs(OUT, exist_ok=True); np.array(data, '<f4').tofile(os.path.join(OUT, 'rigs.bin'))
    s = json.dumps(R, separators=(',', ':')).replace('},"', '},\n"'); open(os.path.join(OUT, 'rigs.json'), 'w', newline='\n').write(s + '\n'); print(f'champion: {len(BONES)} bones, split {SPLIT}, {start} frames, {len(js)} clips, {start * len(BONES) * 48 // 1024} KB')
if __name__ == '__main__': write()
