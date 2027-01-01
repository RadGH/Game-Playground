"""Finishing and looking: soft shading for a Form, and a small software camera for contact sheets (numba, one picture at a time, no Blender needed).

finish(form, around)  -> plain arrays (points, normals, texture places, colours, bones): what goes into the .glb
shoot(items, ...)     -> a picture of such arrays posed by rigs.bin, lit like the game: a warm sun with shadows, a cool sky
"""
import json, math, os
import numpy as np
import numba as nb
from PIL import Image, ImageDraw, ImageFont
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.normpath(os.path.join(HERE, '../../assets/models')); SHOT = os.path.normpath(os.path.join(HERE, '../../shots/art'))
nb.set_num_threads(min(8, nb.get_num_threads()))

def rays(n):
    o = []
    for i in range(n): u = (i + .5) / n; r = math.sqrt(u); a = i * 2.399963; o.append((r * math.cos(a), r * math.sin(a), math.sqrt(1 - u)))
    return np.array(o)
@nb.njit(parallel=True, fastmath=True, cache=True)
def _ao(P, N, A, E1, E2, C, R2, D, reach):
    """For each point: how open the sky above it is (0..1)."""
    n, m, k = len(P), len(A), len(D); out = np.zeros(n)
    for i in nb.prange(n):
        nx, ny, nz = N[i]; px, py, pz = P[i]
        if abs(nx) < .8: ax, ay, az = 0., nz, -ny
        else: ax, ay, az = -nz, 0., nx
        l = math.sqrt(ax * ax + ay * ay + az * az); ax /= l; ay /= l; az /= l; bx, by, bz = ny * az - nz * ay, nz * ax - nx * az, nx * ay - ny * ax
        near = [0]; near.clear()
        for t in range(m):
            dx, dy, dz = C[t, 0] - px, C[t, 1] - py, C[t, 2] - pz; rr = reach + R2[t]
            if dx * dx + dy * dy + dz * dz < rr * rr: near.append(t)
        s = 0.
        for q in range(k):
            a, b, c = D[q]; dx, dy, dz = ax * a + bx * b + nx * c, ay * a + by * b + ny * c, az * a + bz * b + nz * c; best = reach
            for t in near:
                e1x, e1y, e1z = E1[t]; e2x, e2y, e2z = E2[t]; hx, hy, hz = dy * e2z - dz * e2y, dz * e2x - dx * e2z, dx * e2y - dy * e2x; det = e1x * hx + e1y * hy + e1z * hz
                if abs(det) < 1e-12: continue
                f = 1 / det; sx, sy, sz = px - A[t, 0], py - A[t, 1], pz - A[t, 2]; u = f * (sx * hx + sy * hy + sz * hz)
                if u < 0 or u > 1: continue
                qx, qy, qz = sy * e1z - sz * e1y, sz * e1x - sx * e1z, sx * e1y - sy * e1x; v = f * (dx * qx + dy * qy + dz * qz)
                if v < 0 or u + v > 1: continue
                d = f * (e2x * qx + e2y * qy + e2z * qz)
                if 1e-4 < d < best: best = d
            s += min(1., best / reach) ** 1.2
        out[i] = s / k
    return out
@nb.njit(cache=True)
def _normals(W, FN, FA, start, lst, cf, cv, crease):
    out = np.zeros((len(cf), 3))
    for c in range(len(cf)):
        f = cf[c]; w = W[cv[c]]; co = crease[f]; x = y = z = 0.
        for j in range(start[w], start[w + 1]):
            g = lst[j]; d = FN[f, 0] * FN[g, 0] + FN[f, 1] * FN[g, 1] + FN[f, 2] * FN[g, 2]
            if d >= min(co, crease[g]) - 1e-9: a = FA[g]; x += FN[g, 0] * a; y += FN[g, 1] * a; z += FN[g, 2] * a
        l = math.sqrt(x * x + y * y + z * z)
        if l < 1e-12: x, y, z = FN[f]; l = 1.
        out[c, 0], out[c, 1], out[c, 2] = x / l, y / l, z / l
    return out
def tri_soup(V, F): return np.array([[V[f[0]], V[f[i]], V[f[i + 1]]] for f in F for i in range(1, len(f) - 1)])
def finish(m, around=(), reach=.30, floor=True, dark=.36, cull=True):
    V = np.array(m.v); nf = len(m.f); FN = np.zeros((nf, 3)); FA = np.zeros(nf)
    for i, f in enumerate(m.f):
        P = V[list(f)]; n = np.zeros(3)
        for a in range(len(f)): n += np.cross(P[a], P[(a + 1) % len(f)])
        l = np.linalg.norm(n); FN[i] = n / l if l > 1e-14 else (0, 0, 1); FA[i] = l / 2
    _, W = np.unique(np.round(V, 5), axis=0, return_inverse=True); W = W.ravel(); cf = np.array([i for i, f in enumerate(m.f) for _ in f]); cv = np.array([v for f in m.f for v in f]); wv = W[cv]; o = np.argsort(wv, kind='stable'); start = np.searchsorted(wv[o], np.arange(W.max() + 2)); N = _normals(W, FN, FA, start, cf[o], cf, cv, np.cos(np.radians(np.array(m.crease, float))))
    cen = np.array([V[list(f)].mean(0) for f in m.f]); S = [tri_soup(V, m.f)] + [s for s in around]
    if floor: S.append(np.array([[(-9, -9, -.002), (9, -9, -.002), (0, 12, -.002)]], float))
    T = np.concatenate(S); A, E1, E2 = T[:, 0], T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]; C = T.mean(1); R2 = np.linalg.norm(T - C[:, None], axis=2).max(1)
    X = V[cv]; d = cen[cf] - X; L = np.linalg.norm(d, axis=1, keepdims=True); Q = X + d * np.minimum(.12, .012 / np.maximum(L, 1e-6)) + N * .0025; ao = _ao(Q, N, A, E1, E2, C, R2, rays(44), reach)
    # corners of ridges catch light (worn metal edges)
    nb_ = np.zeros(W.max() + 1); ct = np.zeros(W.max() + 1); k = 0
    for f in m.f:
        q = len(f)
        for a in range(q):
            i, j = f[a], f[(a + 1) % q]; e = V[j] - V[i]; l = np.linalg.norm(e)
            if l > 1e-9: e = e / l; nb_[W[i]] += -(N[k + a] @ e); ct[W[i]] += 1; nb_[W[j]] += N[k + (a + 1) % q] @ e; ct[W[j]] += 1
        k += q
    cx = np.clip(nb_ / np.maximum(ct, 1), -.5, 1)[wv]; gl = np.array(m.shine, float)[cf]
    if cull:
        short = _ao(Q, N, A, E1, E2, C, R2, rays(20), .035); okf = np.zeros(nf); np.maximum.at(okf, cf, short); mid = _ao(cen + FN * .002, FN, A, E1, E2, C, R2, rays(20), .035); keepf = (np.maximum(okf, mid) > .42)
    else: keepf = np.ones(nf, bool)
    a = dark + (1 - dark) * np.minimum(1, ao * 1.16) ** 1.15; up = .84 + .20 * (N[:, 2] * .5 + .5); low = .84 + .16 * np.clip(X[:, 2] / .7, 0, 1) if floor else 1.; k = a * up * low * (1 + np.clip(cx, 0, .6) * (.25 + 1.1 * gl)) * (1 + np.clip(cx, -.4, 0) * .6)
    col = np.array(m.c)[cv] * np.stack([k ** .96, k ** 1.05, k ** 1.0], 1); uv = np.array([c for u in m.uv for c in u]); w = np.array(m.w)[cv]
    K = np.round(np.hstack([X, N * .5, uv, np.clip(col, 0, 1) * .6, w]), 4); _, ix, inv = np.unique(K, axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); tri = []; k = 0
    for fi, f in enumerate(m.f):
        if keepf[fi]: tri += [(inv[k], inv[k + i], inv[k + i + 1]) for i in range(1, len(f) - 1)]
        k += len(f)
    used, tr = np.unique(np.array(tri), return_inverse=True); tri = tr.reshape(-1, 3); ix = ix[used]
    w = w[ix]; w[w[:, 2] <= 0, 1] = w[w[:, 2] <= 0, 0]
    return dict(p=X[ix].astype('f4'), n=N[ix].astype('f4'), uv=uv[ix].astype('f4'), c=np.clip(col[ix], 0, 1).astype('f4'), w=w.astype('f4'), t=np.array(tri, 'i4'))

# ---------------------------------------------------------------- the camera
_tex = {}
def texture(path=None):
    path = path or os.path.join(OUT, 'heroes-atlas.png'); key = (path, os.path.getmtime(path))
    if key not in _tex:
        a = np.array(Image.open(path).convert('RGBA'), 'f4') / 255; a[..., :3] = np.where(a[..., :3] <= .04045, a[..., :3] / 12.92, ((a[..., :3] + .055) / 1.055) ** 2.4); L = [a]
        while L[-1].shape[0] > 32: b = L[-1]; L.append((b[::2, ::2] + b[1::2, ::2] + b[::2, 1::2] + b[1::2, 1::2]) / 4)
        _tex[key] = L
    return _tex[key]
@nb.njit(fastmath=True, cache=True)
def _depth(S, T, Z):
    h, w = Z.shape
    for t in range(len(T)):
        a, b, c = S[T[t, 0]], S[T[t, 1]], S[T[t, 2]]; ar = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
        if abs(ar) < 1e-9: continue
        for y in range(max(0, int(min(a[1], b[1], c[1]))), min(h - 1, int(max(a[1], b[1], c[1])) + 1) + 1):
            for x in range(max(0, int(min(a[0], b[0], c[0]))), min(w - 1, int(max(a[0], b[0], c[0])) + 1) + 1):
                px, py = x + .5, y + .5; u = ((b[0] - px) * (c[1] - py) - (b[1] - py) * (c[0] - px)) / ar; v = ((c[0] - px) * (a[1] - py) - (c[1] - py) * (a[0] - px)) / ar; q = 1 - u - v
                if u < 0 or v < 0 or q < 0: continue
                z = u * a[2] + v * b[2] + q * c[2]
                if z < Z[y, x]: Z[y, x] = z
@nb.njit(fastmath=True, cache=True)
def _raster(S, T, N, UV, C, P, Z, GA, GN, GP, tex, lod):
    h, w = Z.shape; th = tex.shape[0]
    for t in range(len(T)):
        i, j, k = T[t]; a, b, c = S[i], S[j], S[k]; ar = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
        if ar >= -1e-9: continue
        for y in range(max(0, int(min(a[1], b[1], c[1]))), min(h - 1, int(max(a[1], b[1], c[1])) + 1) + 1):
            for x in range(max(0, int(min(a[0], b[0], c[0]))), min(w - 1, int(max(a[0], b[0], c[0])) + 1) + 1):
                px, py = x + .5, y + .5; u = ((b[0] - px) * (c[1] - py) - (b[1] - py) * (c[0] - px)) / ar; v = ((c[0] - px) * (a[1] - py) - (c[1] - py) * (a[0] - px)) / ar; q = 1 - u - v
                if u < 0 or v < 0 or q < 0: continue
                z = u * a[2] + v * b[2] + q * c[2]
                if z >= Z[y, x]: continue
                Z[y, x] = z; tu = (u * UV[i, 0] + v * UV[j, 0] + q * UV[k, 0]) % 1.0 * th - .5; tv = (1 - (u * UV[i, 1] + v * UV[j, 1] + q * UV[k, 1])) * th - .5; x0, y0 = int(math.floor(tu)), int(math.floor(tv)); fx, fy = tu - x0, tv - y0; x1, y1 = (x0 + 1) % th, min(th - 1, max(0, y0 + 1)); x0 %= th; y0 = min(th - 1, max(0, y0))
                for e in range(4):
                    g = (tex[y0, x0, e] * (1 - fx) + tex[y0, x1, e] * fx) * (1 - fy) + (tex[y1, x0, e] * (1 - fx) + tex[y1, x1, e] * fx) * fy
                    GA[y, x, e] = g * (u * C[i, e] + v * C[j, e] + q * C[k, e]) if e < 3 else g
                for e in range(3): GN[y, x, e] = u * N[i, e] + v * N[j, e] + q * N[k, e]; GP[y, x, e] = u * P[i, e] + v * P[j, e] + q * P[k, e]
_rig = {}
def rig(name='champion'):
    f = os.path.join(OUT, 'rigs.json'); key = os.path.getmtime(f)
    if _rig.get('k') != key: _rig.clear(); _rig.update(k=key, j=json.load(open(f)), d=np.fromfile(os.path.join(OUT, 'rigs.bin'), '<f4'))
    return _rig['j'][name], _rig['d']
def posed(me, clip=None, frame=0, rigname='champion'):
    p, n = me['p'].astype(float), me['n'].astype(float)
    if clip is None: return p, n
    r, d = rig(rigname); c = r['clips'][clip]; f = c['hit'] if frame == 'hit' else frame; nb_ = len(r['bones']); at = r['offset'] + (c['start'] + f) * nb_ * 12; M = d[at:at + nb_ * 12].reshape(nb_, 3, 4).astype(float); w = me['w']; m = w[:, 2][:, None, None]; M = M[w[:, 0].astype(int)] * (1 - m) + M[w[:, 1].astype(int)] * m
    G = np.stack([p[:, 0], p[:, 2], -p[:, 1], np.ones(len(p))], 1); q = np.einsum('nij,nj->ni', M, G); g = np.stack([n[:, 0], n[:, 2], -n[:, 1]], 1); k = np.einsum('nij,nj->ni', M[:, :, :3], g); k /= np.maximum(np.linalg.norm(k, axis=1, keepdims=True), 1e-9); return np.stack([q[:, 0], -q[:, 2], q[:, 1]], 1), np.stack([k[:, 0], -k[:, 2], k[:, 1]], 1)

def shoot(cells, out, cols, cell, px, pitch=12, ground='#6f7f52', ss=2, lift=None, title=None, font=15, sun=(-.42, -.62, .80), night=False):
    """cells: list of dicts(meshes=[...], clip, frame, turn, label, at, center, zoom). cell = (w, h) metres on screen."""
    rows = math.ceil(len(cells) / cols); W, H = cols * int(cell[0] * px), rows * int(cell[1] * px); w, h = W * ss, H * ss; tx = texture(); pt = math.radians(pitch); R_ = np.array([1., 0, 0]); U_ = np.array([0, math.sin(pt), math.cos(pt)]); F_ = np.array([0, math.cos(pt), -math.sin(pt)])
    img = np.zeros((h, w, 3), 'f4'); img[:] = [((int(ground[i:i + 2], 16) / 255 + .055) / 1.055) ** 2.4 for i in (1, 3, 5)]; g = lambda c: np.array([((int(c[i:i + 2], 16) / 255 + .055) / 1.055) ** 2.4 for i in (1, 3, 5)]); gcol = g(ground); cw, ch = int(cell[0] * px) * ss, int(cell[1] * px) * ss; sun = np.array(sun) / np.linalg.norm(sun)
    for ci, c in enumerate(cells):
        z = c.get('zoom', 1.); lod = max(0, min(len(tx) - 1, int(round(math.log2(max(1, 750 / (px * ss * z))) - .2)))); pk = px * ss * z; cen = np.array(c.get('center', (0, 0, cell[1] * .5 / math.cos(pt) * .94 if lift is None else lift)), float); yaw = math.radians(c.get('turn', -25)); Ry = np.array([[math.cos(yaw), -math.sin(yaw), 0], [math.sin(yaw), math.cos(yaw), 0], [0, 0, 1]])
        Ps, Ns, UVs, Cs, Ts, o = [], [], [], [], [], 0
        for me in c['meshes']:
            p, n = posed(me, c.get('clip'), c.get('frame', 0), c.get('rig', 'champion')); k = np.ones(3) * np.array(c.get('scale', 1.)); k = k[[0, 2, 1]]; Ps.append((p * k) @ Ry.T); Ns.append(n @ Ry.T); UVs.append(me['uv']); Cs.append(me['c']); Ts.append(me['t'] + o); o += len(p)
        if not Ps: continue
        P, N, UV, C, T = np.concatenate(Ps), np.concatenate(Ns), np.concatenate(UVs).astype('f8'), np.concatenate(Cs).astype('f8'), np.concatenate(Ts); cc = Ry @ (cen * (1, 1, 1)) if 'center' in c else cen
        S = np.stack([(P - cc) @ R_ * pk + cw / 2, -((P - cc) @ U_) * pk + ch / 2, (P - cc) @ F_], 1); Z = np.full((ch, cw), 1e9); GA = np.zeros((ch, cw, 4)); GN = np.zeros((ch, cw, 3)); GP = np.zeros((ch, cw, 3))
        _raster(S, T, N, UV, C, P, Z, GA, GN, GP, tx[lod].astype('f8'), lod); hit = Z < 1e8
        # ground
        yy, xx = np.mgrid[0:ch, 0:cw] + .5; sx, sy = (xx - cw / 2) / pk, -(yy - ch / 2) / pk; O = cc + sx[..., None] * R_ + sy[..., None] * U_; t = -O[..., 2] / F_[2] if abs(F_[2]) > 1e-3 else np.full(O.shape[:2], 1e9); gp = O + t[..., None] * F_; isg = (~hit) & (t > -50) & (t < 60); GP[isg] = gp[isg]; GN[isg] = (0, 0, 1); GA[isg, :3] = gcol
        # shadows
        sz = 900; sc = sz / 3.4; a1 = np.cross(sun, [0, 0, 1.]); a1 /= np.linalg.norm(a1); a2 = np.cross(a1, sun); mid = P.mean(0); SS = np.stack([(P - mid) @ a1 * sc + sz / 2, (P - mid) @ a2 * sc + sz / 2, -(P - mid) @ sun], 1); SZ = np.full((sz, sz), 1e9); _depth(SS, T, SZ); q = GP + GN * .007 - mid; u, v, dd = q @ a1 * sc + sz / 2, q @ a2 * sc + sz / 2, -(q @ sun); sh = np.zeros((ch, cw))
        for ox in (-1.6, -.5, .5, 1.6):
            for oy in (-1.6, -.5, .5, 1.6): iu, iv = np.clip((u + ox).astype(int), 0, sz - 1), np.clip((v + oy).astype(int), 0, sz - 1); sh += (SZ[iv, iu] > dd - .006)
        sh /= 16; n = GN / np.maximum(np.linalg.norm(GN, axis=2, keepdims=True), 1e-9); nl = np.clip(n @ sun, 0, 1) * sh; sky = n[..., 2] * .5 + .5; view = np.clip(1 + n @ F_, 0, 1) ** 3
        kS, kA, kB = (np.array([1.0, .90, .74]) * 2.1, np.array([.50, .58, .74]) * .86, np.array([.42, .36, .30]) * .70) if not night else (np.array([.35, .42, .7]) * .5, np.array([.2, .25, .4]) * .5, np.array([.5, .3, .2]) * .3)
        L = nl[..., None] * kS + sky[..., None] * kA + (1 - sky[..., None]) * kB; c3 = GA[..., :3] * L + GA[..., :3] * view[..., None] * np.array([.7, .8, 1.]) * .8 * hit[..., None] + GA[..., :3] * GA[..., 3:4] * 1.35 * hit[..., None]; c3[~hit & ~isg] = gcol * 1.2; r, q_ = ci // cols, ci % cols; img[r * ch:(r + 1) * ch, q_ * cw:(q_ + 1) * cw] = c3
    img = img.reshape(H, ss, W, ss, 3).mean((1, 3)); img = np.clip(img, 0, None); img = np.where(img > .8, .8 + (1 - np.exp(-(img - .8) * 2.2)) * .2, img); s = np.where(img <= .0031308, img * 12.92, 1.055 * img ** (1 / 2.4) - .055); im = Image.fromarray((np.clip(s, 0, 1) * 255).astype('uint8')); d = ImageDraw.Draw(im); f = ImageFont.truetype('C:/Windows/Fonts/segoeuib.ttf', font)
    for i, c in enumerate(cells):
        if c.get('label'): d.text(((i % cols + .5) * cell[0] * px, (i // cols + 1) * cell[1] * px - 4), c['label'], font=f, fill=(255, 255, 255), stroke_width=2, stroke_fill=(30, 30, 24), anchor='mb')
    path = out if os.path.isabs(out) else os.path.join(SHOT, out); im.save(path); return path
