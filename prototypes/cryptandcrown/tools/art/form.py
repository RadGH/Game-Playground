"""Shape kit for the heroes: smooth painted surfaces with two bones per point.

A Form collects points and faces. Points know their two bones and how much of the second one they follow (worked out by a
`region`, a function in champion.py), faces know their place in the texture, points know a colour that is multiplied with it.
Units are metres, Z is up, people face -Y, their right hand is at -X.
"""
import json, math, os
import numpy as np
from hk_math import V, norm, rx, ry, rz, aim

HERE = os.path.dirname(os.path.abspath(__file__))
_L = {}
def lay():
    if not _L: _L.update(json.load(open(os.path.join(HERE, 'heroes-layout.json'))))
    return _L

def lin(c):
    """A colour as people write it ('#a04030' or 0..1 numbers) to light amounts."""
    if isinstance(c, str): c = c.lstrip('#'); c = [int(c[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    c = np.asarray(c, float); return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
def mixc(a, b, t): return lin(a) * (1 - t) + lin(b) * t
def smooth(x, a, b):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

def spline(pts, n, closed=False):
    """n points along a soft curve (Catmull-Rom) through pts (any number of columns)."""
    P = np.array(pts, float); m = len(P)
    if m < 3: return P[0] + (P[-1] - P[0]) * np.linspace(0, 1, n)[:, None]
    Q = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]]); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P[:, :3], axis=0), axis=1) + 1e-9)]; out = []
    for s in np.linspace(0, d[-1], n):
        i = min(m - 2, max(0, np.searchsorted(d, s, 'right') - 1)); t = (s - d[i]) / (d[i + 1] - d[i]); a, b, c, e = Q[i:i + 4]
        out.append(.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - e) * t * t + (-a + 3 * b - 3 * c + e) * t ** 3))
    return np.array(out)
def table(rows):
    """rows of (key, values...) -> function key -> values, soft in between."""
    A = np.array(rows, float); A = A[np.argsort(A[:, 0])]; x, Y = A[:, 0], A[:, 1:]; h = np.diff(x); s = np.diff(Y, axis=0) / h[:, None]
    m = np.zeros_like(Y); m[0], m[-1] = s[0], s[-1]
    for i in range(1, len(x) - 1):
        ok = s[i - 1] * s[i] > 0; w1, w2 = 2 * h[i] + h[i - 1], h[i] + 2 * h[i - 1]
        with np.errstate(divide='ignore', invalid='ignore'): m[i] = np.where(ok, (w1 + w2) / (w1 / s[i - 1] + w2 / s[i]), 0)
    def f(k):
        k = np.clip(np.asarray(k, float), x[0], x[-1]); i = np.clip(np.searchsorted(x, k, 'right') - 1, 0, len(x) - 2); t = ((k - x[i]) / h[i])[..., None]; H = h[i][..., None]
        return (2 * t ** 3 - 3 * t ** 2 + 1) * Y[i] + (t ** 3 - 2 * t ** 2 + t) * H * m[i] + (-2 * t ** 3 + 3 * t ** 2) * Y[i + 1] + (t ** 3 - t ** 2) * H * m[i + 1]
    return f

class Form:
    def __init__(s, name, region=None, sharp=48):
        s.name, s.sharp = name, sharp; s.v, s.w, s.c, s.f, s.uv, s.shine, s.crease = [], [], [], [], [], [], []
        s.R, s.T, s.stack = np.eye(3), np.zeros(3), []; s.region = region; s.tint = np.ones(3); s.ao = 1.0; s.meta = {}
        s.rng = np.random.default_rng(sum(ord(c) * 31 ** i for i, c in enumerate(name)) % 2 ** 32); s.keep = False; s.gloss = 0.0
    # -------- where we are
    def at(s, pos=(0, 0, 0), rot=None, scale=1.0): return _Ctx(s, 'move', (pos, rot, scale))
    def on(s, region): return _Ctx(s, 'region', region)
    def dye(s, c): return _Ctx(s, 'tint', lin(c) if c is not None else np.ones(3))
    def edge(s, deg): return _Ctx(s, 'sharp', deg)
    def metal(s, k=1.0): return _Ctx(s, 'gloss', k)
    def pts(s, P, col=None):
        P = np.asarray(P, float).reshape(-1, 3) @ s.R.T + s.T; n0 = len(s.v); w = s.region(P) if s.region else np.zeros((len(P), 3)); s.v.extend(P); s.w.extend(w)
        C = np.broadcast_to(s.tint if col is None else col, (len(P), 3)); s.c.extend(C); return n0
    def face(s, idx, uv):
        if np.linalg.det(s.R) < 0: idx, uv = idx[::-1], uv[::-1]
        s.f.append(tuple(idx)); s.uv.append(uv); s.shine.append(s.gloss); s.crease.append(s.sharp)
    # -------- texture places
    def uvat(s, mat, u, v):
        """u, v in 0..1 inside a cell (v = 1 at the top), or metres, 0..1 on a strip."""
        L = lay(); z = L['size']
        if mat in L['strips']: k = L['strips'][mat]; return (u / k['len'], 1 - (k['y'] + 1 + (k['h'] - 2) * (1 - v)) / z)
        k = L['cells'][mat]; return ((k['x'] + .75 + (k['w'] - 1.5) * u) / z, 1 - (k['y'] + .75 + (k['h'] - 1.5) * (1 - v)) / z)
    def quaduv(s, mat, U, Vv):
        """Corners of one face; the picture repeats, but a single face never crosses the picture's edge."""
        if mat in lay()['strips']: return [s.uvat(mat, u, min(1, max(0, v))) for u, v in zip(U, Vv)]
        mu, mv = math.floor(sum(U) / len(U)), math.floor(sum(Vv) / len(Vv)); return [s.uvat(mat, min(1, max(0, u - mu)), min(1, max(0, v - mv))) for u, v in zip(U, Vv)]
    # -------- the one surface everything is made of
    def grid(s, P, mat, u=None, v=None, close=False, col=None, flip=False, skip=None, mats=None):
        """P[rows][cols] points. Seen from outside, columns run left to right (anticlockwise from above) and rows from bottom to top."""
        P = np.asarray(P, float); nr, nc = P.shape[:2]; u = np.linspace(0, 1, nc + (1 if close else 0)) if u is None else np.asarray(u, float); v = np.linspace(0, 1, nr) if v is None else np.asarray(v, float)
        if col is not None: col = np.broadcast_to(np.asarray(col, float), (nr, nc, 3)).reshape(-1, 3)
        n0 = s.pts(P, col); ids = np.arange(n0, n0 + nr * nc).reshape(nr, nc); U = u if u.ndim == 2 else np.broadcast_to(u, (nr, len(u))); W = v if v.ndim == 2 else np.broadcast_to(v[:, None], (nr, U.shape[1]))
        for i in range(nr - 1):
            for k in range(nc if close else nc - 1):
                if skip is not None and skip(i, k): continue
                k2 = (k + 1) % nc; q = [(i, k, k), (i, k2, k + 1), (i + 1, k2, k + 1), (i + 1, k, k)]; m = mats(i, k) if mats else mat
                I = [int(ids[a, b]) for a, b, _ in q]; X = [P[a, b] for a, b, _ in q]; uv = s.quaduv(m, [U[a, c] for a, _, c in q], [W[a, c] for a, _, c in q])
                keep = [j for j in range(4) if np.abs(X[j] - X[(j + 1) % 4]).max() > 1e-6]                 # a side shrunk to a point
                if len(keep) < 3: continue
                I = [I[j] for j in keep]; uv = [uv[j] for j in keep]
                if flip: I, uv = I[::-1], uv[::-1]
                s.face(I, uv)
        return ids
    def fan(s, ring, mat, mid=None, flip=False, col=None, r=.45, up=None):
        """Closes a ring of points (anticlockwise seen from outside) with a middle point."""
        R = np.asarray(ring, float); n = len(R); c = R.mean(0) if mid is None else V(*mid); n0 = s.pts(np.vstack([R, c]), col)
        for k in range(n):
            a, b = 2 * math.pi * k / n, 2 * math.pi * (k + 1) / n; uv = [s.uvat(mat, .5 + r * math.cos(t), .5 + r * math.sin(t)) if mat in lay()['cells'] else s.uvat(mat, t * .02, .5) for t in (a, b)] + [s.uvat(mat, .5, .5)]; I = [n0 + k, n0 + (k + 1) % n, n0 + n]
            if flip: I, uv = I[::-1], uv[::-1]
            s.face(I, uv)
    # -------- rings along a path
    def tube(s, pts, r, mat, n=8, rep=(1, 1), caps=(True, True), up=(0, 1, 0), sq=2.0, soft=None, col=None, phase=0., mid=None, flat=None, twist=0, capm=None):
        """Round (or flat: r = (across, thick)) bar through pts. soft = number of rings on a smooth curve through them."""
        R = np.array([(q, q) if np.isscalar(q) else tuple(q) for q in (r if hasattr(r, '__len__') and not np.isscalar(r) and (len(r) == len(pts)) else [r] * len(pts))], float); P = np.array(pts, float)
        if soft: A = spline(np.hstack([P, R]), soft); P, R = A[:, :3], np.maximum(A[:, 3:], 0)
        m = len(P); D = np.array([norm(P[min(i + 1, m - 1)] - P[max(i - 1, 0)]) for i in range(m)]); F = []; u0 = V(*up)
        for i, d in enumerate(D):
            if i == 0: f = aim(d, up); x = f[:, 0]
            else: x = norm(x - (x @ d) * d); f = np.stack([x, np.cross(d, x), d], 1)
            F.append(f)
        a = phase + 2 * math.pi * np.arange(n) / n; ca, sa = np.cos(a), np.sin(a); k = 1 / (np.abs(ca) ** sq + np.abs(sa) ** sq) ** (1 / sq); G = np.zeros((m, n, 3))
        for i in range(m):
            tw = math.radians(twist) * i / max(1, m - 1); c, q = (np.cos(a + tw) * k, np.sin(a + tw) * k); G[i] = P[i] + np.outer(c * R[i, 0], F[i][:, 0]) + np.outer(q * R[i, 1], F[i][:, 1])
        L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; L = L / (L[-1] or 1); strip = mat in lay()['strips']; c = None
        if col is not None: c = np.asarray(col, float); c = c[:, None, :] if c.ndim == 2 else c
        s.grid(G, mat, np.linspace(0, rep[0], n + 1), L * rep[1], close=True, col=c)
        cm = capm or mat
        if caps[0] and R[0].max() > 1e-6: s.fan(G[0][::-1], cm, col=None if c is None else c.reshape(-1, 3)[0])
        if caps[1] and R[-1].max() > 1e-6: s.fan(G[-1], cm, mid=mid, col=None if c is None else c.reshape(-1, 3)[-1])
        return G
    def lathe(s, prof, mat, n=12, rep=(1, 1), caps=(False, False), sq=2.0, col=None, mats=None, wave=None):
        """Rings round the Z axis: prof = (z, r) or (z, rx, ry), from the bottom up."""
        a = 2 * math.pi * np.arange(n) / n - math.pi / 2; ca, sa = np.cos(a), np.sin(a); k = 1 / (np.abs(ca) ** sq + np.abs(sa) ** sq) ** (1 / sq); G = np.array([[(ca[j] * k[j] * p[1], sa[j] * k[j] * p[-1], p[0]) for j in range(n)] for p in prof], float)
        if wave is not None: G = wave(G, a)
        d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.array([(p[0], p[1]) for p in prof], float), axis=0), axis=1))]; s.grid(G, mat, np.linspace(0, rep[0], n + 1), d / (d[-1] or 1) * rep[1], close=True, col=col, mats=mats)
        if caps[0] and prof[0][1] > 1e-6: s.fan(G[0][::-1], mat)
        if caps[1] and prof[-1][1] > 1e-6: s.fan(G[-1], mat)
        return G
    def ball(s, c, r, mat, n=10, rows=6, rep=(1, 1), col=None, rot=None):
        r = V(*r) if hasattr(r, '__len__') else V(r, r, r)
        with s.at(c, rot, r): return s.lathe([(-math.cos(math.pi * i / rows), math.sin(math.pi * i / rows) if 0 < i < rows else 0) for i in range(rows + 1)], mat, n, rep, col=col)
    def ring(s, c, r, t, mat, n=12, m=5, rep=(2, 1), axis=(0, 0, 1), sq=2.0, a0=0, a1=360, flat=1.0):
        """A ring (or part of one) of thickness t round c. flat stretches the band along the axis."""
        full = a1 - a0 >= 360; k = n if full else n + 1; B = aim(axis); rr = r if hasattr(r, '__len__') else (r, r); G = np.zeros((m, k, 3))
        for j in range(k):
            a = math.radians(a0 + (a1 - a0) * j / n); e = V(math.cos(a), math.sin(a), 0); q = 1 / (abs(e[0]) ** sq + abs(e[1]) ** sq) ** (1 / sq)
            for i in range(m): b = 2 * math.pi * i / m + math.pi / m; G[i, j] = V(*c) + B @ (V(e[0] * q * rr[0], e[1] * q * rr[1], 0) + e * t * math.cos(b) + V(0, 0, t * flat * math.sin(b)))
        G = np.concatenate([G, G[:1]]); s.grid(G, mat, np.linspace(0, rep[0], n + 1), np.linspace(0, rep[1], m + 1), close=full)
        if not full: s.fan(G[:-1, 0], mat); s.fan(G[:-1, -1][::-1], mat)
    def box(s, size, mat, c=(0, 0, 0), taper=(1, 1), bevel=.18, rep=(1, 1), rot=None, col=None):
        """A box with cut edges."""
        x, y, z = (q / 2 for q in size); b = min(x, y) * bevel
        def rg(k, zz, ins): X, Y = x * k[0] - ins, y * k[1] - ins; B = min(b, X * .9, Y * .9); return [(-X + B, -Y, zz), (X - B, -Y, zz), (X, -Y + B, zz), (X, Y - B, zz), (X - B, Y, zz), (-X + B, Y, zz), (-X, Y - B, zz), (-X, -Y + B, zz)]
        zb = min(b, z * .6); mid = lambda t: (1 + (taper[0] - 1) * t, 1 + (taper[1] - 1) * t)
        with s.at(c, rot):
            G = np.array([rg(mid(0), -z, b * .8), rg(mid(0), -z + zb, 0), rg(mid(1), z - zb, 0), rg(mid(1), z, b * .8)])
            w = np.r_[0, np.cumsum([math.dist(G[1][i], G[1][(i + 1) % 8]) for i in range(8)])]; w = w / w[-1] * 4 * rep[0]; s.grid(G, mat, np.round(w * 4) / 4, [0, .1, .9, 1], close=True, col=col); s.fan(G[0][::-1], mat, col=col); s.fan(G[-1], mat, col=col)
    def plate(s, outline, thick, mat, edge=None, dome=0., rep=1.0, bev=.0, rings=1, col=None, edgecol=None, back=True, uvbox=None, bend=0.):
        """A flat cut-out with thickness. outline = (x, z) points anticlockwise seen from the front (-Y); dome lifts the middle, bend curls the sides back."""
        O = np.array(outline, float); c = O.mean(0); lo, hi = (O.min(0), O.max(0)) if uvbox is None else (V(*uvbox[0]), V(*uvbox[1])); sz = (hi - lo).max() if uvbox is None else 1; n = len(O); e = edge or mat; rx_ = max(1e-6, np.abs(O[:, 0]).max())
        def uv(p): q = ((p - lo) / (sz if uvbox is None else (hi - lo))) * rep; return s.uvat(mat, min(1, max(0, q[0])), min(1, max(0, q[1]))) if mat in lay()['cells'] else s.uvat(mat, p[0], q[1])
        def Y(p, k): return bend * (p[0] / rx_) ** 2
        for sd in ((-1, 1) if back else (-1,)):
            lv = [(1.0, 0.)] + ([(1 - bev, 1.)] if bev else []) + [((1 - bev) * (1 - j / rings), 1.) for j in range(1, rings)]; prev = None
            for q, (k, h) in enumerate(lv):
                P = c + (O - c) * k; y = [-thick / 2 * (1 if (h or not bev) else .35) * 1 - (dome if sd < 0 else dome * .0) * (1 - k ** 2) for _ in P]; I = s.pts([(p[0], sd * -yy + Y(p, k), p[1]) if sd > 0 else (p[0], yy + Y(p, k), p[1]) for p, yy in zip(P, y)], col if q or edgecol is None else edgecol)
                if prev is not None:
                    for j in range(n): j2 = (j + 1) % n; a = [prev[0] + j, prev[0] + j2, I + j2, I + j]; t = [uv(prev[1][j]), uv(prev[1][j2]), uv(P[j2]), uv(P[j])]; s.face(a if sd < 0 else a[::-1], t if sd < 0 else t[::-1])
                prev = (I, P)
            m = s.pts([(c[0], (-thick / 2 - dome) if sd < 0 else thick / 2, c[1])], col)
            for j in range(n): j2 = (j + 1) % n; a = [prev[0] + j, prev[0] + j2, m]; t = [uv(prev[1][j]), uv(prev[1][j2]), uv(c)]; s.face(a if sd < 0 else a[::-1], t if sd < 0 else t[::-1])
        h = thick / 2 * (.35 if bev else 1); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.vstack([O, O[:1]]), axis=0), axis=1))]
        ec = edgecol if edgecol is not None else col; I = s.pts([(p[0], -h + Y(p, 1), p[1]) for p in O] + [(p[0], h + Y(p, 1), p[1]) for p in O], ec)
        for j in range(n): j2 = (j + 1) % n; s.face([I + j2, I + j, I + n + j, I + n + j2], s.quaduv(e, [d[j + 1] * 2, d[j] * 2, d[j] * 2, d[j + 1] * 2], [1, 1, 0, 0]))
    def ribbon(s, L, wid, thick, mat, nrm, rep=(1, 1), taper=None, col=None, soft=None, caps=True, under=True):
        """A flat band (straps, trims, locks) along the line L. nrm = outward direction (one, or one per point); wid may change along it."""
        P = np.array(L, float)
        if soft: P = spline(P, soft)
        m = len(P); N = np.array(nrm, float); N = np.broadcast_to(N, (m, 3)) if N.ndim == 1 else (N if len(N) == m else spline(N, m)); w = np.broadcast_to(wid, m) if np.ndim(wid) == 0 else np.interp(np.linspace(0, 1, m), np.linspace(0, 1, len(wid)), wid); G = np.zeros((m, 6, 3))
        for i in range(m):
            d = norm(P[min(i + 1, m - 1)] - P[max(i - 1, 0)]); x = norm(np.cross(N[i], d)); z = np.cross(d, x); h = w[i] / 2; t = thick
            G[i] = [P[i] - x * h, P[i] - x * h * .82 - z * t, P[i] + x * h * .82 - z * t, P[i] + x * h, P[i] + x * h * .8 + z * t, P[i] - x * h * .8 + z * t]
        l = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
        if mat in lay()['strips']:                                  # the strip's picture runs along the band
            H = np.transpose(G, (1, 0, 2)); vs = [0, .1, .9, 1, .9, .1, 0]; H = np.concatenate([H, H[:1]]);
            if not under: H, vs = H[3:], vs[3:]
            s.grid(H, mat, l, vs, flip=True, col=None if col is None else np.transpose(np.broadcast_to(np.asarray(col, float).reshape(-1, 1, 3), (m, 7, 3)), (1, 0, 2))[:len(H)])
        elif not under: H = np.concatenate([G[:, 3:], G[:, :1]], 1); s.grid(H, mat, np.array([1, .9, .1, 0]) * rep[0], l / (l[-1] or 1) * rep[1], col=None if col is None else np.broadcast_to(np.asarray(col, float).reshape(-1, 1, 3), (m, 4, 3)))
        else: s.grid(G, mat, np.array([0, .1, .9, 1, .9, .1, 0]) * rep[0], l / (l[-1] or 1) * rep[1], close=True, col=None if col is None else np.broadcast_to(np.asarray(col, float).reshape(-1, 1, 3), (m, 6, 3)))
        if caps: s.fan(G[0][::-1], mat if mat in lay()['cells'] else 'leather'); s.fan(G[-1], mat if mat in lay()['cells'] else 'leather')
    def tris(s): return sum(len(f) - 2 for f in s.f)
    def mirrored(s, n0v, n0f, swap):
        """Copies everything made since (n0v, n0f) to the other side. swap = bone -> bone on the other side."""
        k = len(s.v) - n0v
        for i in range(n0v, n0v + k): s.v.append(s.v[i] * V(-1, 1, 1)); w = s.w[i]; s.w.append(np.array([swap[int(w[0])], swap[int(w[1])], w[2]])); s.c.append(s.c[i])
        for j in range(n0f, len(s.f)): s.f.append(tuple(q + k for q in s.f[j][::-1])); s.uv.append(s.uv[j][::-1]); s.shine.append(s.shine[j]); s.crease.append(s.crease[j])
    def both(s, swap): return _Both(s, swap)

class _Ctx:
    def __init__(s, m, kind, val): s.m, s.kind, s.val = m, kind, val
    def __enter__(s):
        m = s.m
        if s.kind == 'move':
            pos, rot, sc = s.val; m.stack.append((m.R, m.T)); S = np.diag(np.ones(3) * sc) if np.isscalar(sc) else np.diag(V(*sc)); m.T = m.R @ V(*pos) + m.T; m.R = m.R @ (rot if rot is not None else np.eye(3)) @ S
        else: s.old = getattr(m, s.kind); setattr(m, s.kind, s.val)
    def __exit__(s, *a):
        if s.kind == 'move': s.m.R, s.m.T = s.m.stack.pop()
        else: setattr(s.m, s.kind, s.old)
class _Both:
    def __init__(s, m, swap): s.m, s.swap = m, swap
    def __enter__(s): s.a = (len(s.m.v), len(s.m.f))
    def __exit__(s, *a): s.m.mirrored(*s.a, s.swap)
