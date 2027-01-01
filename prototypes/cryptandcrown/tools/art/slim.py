"""Brings a finished piece down to its triangle budget and keeps what the eye sees: shape at rest AND bent, paint, shade and folds.

Every point gets a place in 11 dimensions (rest place, picture place, colour, place in a deep crouch). Points slide onto a neighbour, the
cheapest first, where the cost is how far that moves the surface in all of them (quadric error). No new points are made, so normals, bones and
picture places stay exactly what the builder gave.
"""
import heapq
import numpy as np
import numba as nb

@nb.njit(cache=True)
def _quads(X, T, W):
    n, d = X.shape; A = np.zeros((n, d, d)); B = np.zeros((n, d)); C = np.zeros(n)
    for t in range(len(T)):
        p, q, r = X[T[t, 0]], X[T[t, 1]], X[T[t, 2]]; e1 = q - p; l = np.sqrt((e1 * e1).sum())
        if l < 1e-9: continue
        e1 = e1 / l; e2 = r - p; e2 = e2 - e1 * (e1 * e2).sum(); l = np.sqrt((e2 * e2).sum())
        if l < 1e-9: continue
        e2 = e2 / l; a = (p * e1).sum(); b = (p * e2).sum(); w = W[t]
        for v in range(3):
            i = T[t, v]; C[i] += w * ((p * p).sum() - a * a - b * b)
            for j in range(d):
                B[i, j] += w * (a * e1[j] + b * e2[j] - p[j])
                for k in range(d): A[i, j, k] += w * ((1. if j == k else 0.) - e1[j] * e1[k] - e2[j] * e2[k])
    return A, B, C
@nb.njit(cache=True)
def _lines(X, E, k, A, B, C):
    """Open edges (hems, lids) hold on to their own line."""
    n, d = X.shape
    for t in range(len(E)):
        p = X[E[t, 0]]; e1 = X[E[t, 1]] - p; l2 = (e1 * e1).sum()
        if l2 < 1e-18: continue
        e1 = e1 / np.sqrt(l2); a = (p * e1).sum(); w = k * l2
        for v in range(2):
            i = E[t, v]; C[i] += w * ((p * p).sum() - a * a)
            for j in range(d):
                B[i, j] += w * (a * e1[j] - p[j])
                for q in range(d): A[i, j, q] += w * ((1. if j == q else 0.) - e1[j] * e1[q])
@nb.njit(cache=True)
def _err(A, B, C, i, j, x):
    d = len(x); s = C[i] + C[j]
    for a in range(d):
        s += 2 * x[a] * (B[i, a] + B[j, a]); q = 0.
        for b in range(d): q += (A[i, a, b] + A[j, a, b]) * x[b]
        s += x[a] * q
    return max(s, 0.)
def _n(a, b, c):
    ux, uy, uz = b[0] - a[0], b[1] - a[1], b[2] - a[2]; vx, vy, vz = c[0] - a[0], c[1] - a[1], c[2] - a[2]; x, y, z = uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx; l = (x * x + y * y + z * z) ** .5; return x, y, z, l
def slim(a, want, bent=None, keep=None, uvk=.55, colk=.030, bk=.6):
    """a = a piece from studio.finish; want = most triangles; bent = its points in another pose; keep(p) = weight per point (more = keep detail)."""
    T = a['t']; n = len(a['p'])
    if len(T) <= want: return a
    p = a['p'].astype(float); X = np.hstack([p, a['uv'] * uvk, a['c'] * colk, (p if bent is None else bent) * bk]).astype(float); k = np.ones(n) if keep is None else keep(p)
    e = np.linalg.norm(np.cross(p[T[:, 1]] - p[T[:, 0]], p[T[:, 2]] - p[T[:, 0]]), axis=1) / 2; A, B, C = _quads(X, T, (e + 2e-6) * k[T].mean(1))
    _, pid = np.unique(np.round(p, 4), axis=0, return_inverse=True); pid = pid.ravel(); np_ = pid.max() + 1; tri = [list(map(int, t)) for t in T]; alive = [True] * len(tri); ft = [set() for _ in range(np_)]; P = np.zeros((np_, 3)); P[pid] = p; P = P.tolist(); pl = pid.tolist(); drop = 0
    up = list(range(np_))                                                   # small separate things (gems, buckles, skulls) count for more, or they melt first
    def root(x):
        while up[x] != x: up[x] = up[up[x]]; x = up[x]
        return x
    for t in tri: r0 = root(pl[t[0]]); up[root(pl[t[1]])] = r0; up[root(pl[t[2]])] = r0
    rt = np.array([root(x) for x in pl]); _, comp = np.unique(rt, return_inverse=True); lo = np.full((comp.max() + 1, 3), 9.); hi = -lo; np.minimum.at(lo, comp, p); np.maximum.at(hi, comp, p); big = np.clip((.30 / (np.linalg.norm(hi - lo, axis=1) + 1e-6)) ** 1.5, .8, 26)[comp]; A *= big[:, None, None]; B *= big[:, None]; C *= big
    for i, t in enumerate(tri):
        if len({pl[v] for v in t}) < 3: alive[i] = False; drop += 1; continue
        for v in t: ft[pl[v]].add(i)
    cnt = {}
    for i, t in enumerate(tri):
        if alive[i]:
            for x, y in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])): q = (min(pl[x], pl[y]), max(pl[x], pl[y])); cnt.setdefault(q, []).append((x, y))
    E = [v[0] for v in cnt.values() if len(v) == 1]
    if E: _lines(X, np.array(E), .30, A, B, C)
    cor = [set() for _ in range(np_)]
    for i, t in enumerate(tri):
        if alive[i]: [cor[pl[v]].add(v) for v in t]
    nor = a['n'].astype(float); live = len(tri) - drop; X_ = X; stamp = [0] * np_
    def cost(u, v):
        """Slide place u onto v: (price, which corner goes onto which) or None."""
        both = ft[u] & ft[v]
        if not both or len(both) > 2 or not cor[v]: return None
        m = {}
        for f in both:
            t = tri[f]; x = next(q for q in t if pl[q] == u); y = next(q for q in t if pl[q] == v)
            if x not in m: m[x] = y
        nu, nv, edge = {}, set(), 0
        for f in ft[u]:
            for q in tri[f]:
                if pl[q] == u:
                    if q not in m: m[q] = min(cor[v], key=lambda y: _err(A, B, C, q, y, X_[y]) + 2e-9 * (1 - nor[q] @ nor[y]))      # a seam: take the best fitting corner there
                else: nu[pl[q]] = nu.get(pl[q], 0) + 1
        for f in ft[v]: nv.update(pl[q] for q in tri[f])
        if len((set(nu) & nv) - {v}) != len(both): return None
        if any(c == 1 for c in nu.values()) and len(both) != 1: return None                       # a point on an open edge only moves along the edge
        pv = P[v]
        for f in ft[u] - both:
            c = [P[pl[q]] for q in tri[f]]; o = _n(*c); w = _n(*[pv if pl[q] == u else P[pl[q]] for q in tri[f]])
            if w[3] < 1e-9 or o[0] * w[0] + o[1] * w[1] + o[2] * w[2] < .35 * o[3] * w[3]: return None
        s = 0.
        for x, y in m.items(): s += _err(A, B, C, x, y, X_[y]) + 2e-8 * max(0., .6 - float(nor[x] @ nor[y])) ** 2
        return s, m
    heap = []
    def push(u):
        stamp[u] += 1
        for v in {pl[q] for f in ft[u] for q in tri[f]} - {u}:
            r = cost(u, v)
            if r: heapq.heappush(heap, (r[0], u, v, stamp[u]))
    for u in range(np_): push(u)
    while live > want and heap:
        c0, u, v, st = heapq.heappop(heap)
        if st != stamp[u] or not ft[u]: continue
        r = cost(u, v)
        if r is None: continue
        if r[0] > c0 * 1.02 + 1e-15: heapq.heappush(heap, (r[0], u, v, st)); continue
        for x, y in r[1].items(): A[y] += A[x]; B[y] += B[x]; C[y] += C[x]
        for f in list(ft[u]):
            t = tri[f]
            if any(pl[q] == v for q in t):
                alive[f] = False; live -= 1
                for q in t: ft[pl[q]].discard(f)
            else: tri[f] = [r[1].get(q, q) for q in t]; ft[v].add(f)
        cor[v] = {q for f in ft[v] for q in tri[f] if pl[q] == v}; ft[u] = set(); stamp[u] += 1
        for w in {pl[q] for f in ft[v] for q in tri[f]} | {v}: push(w)
    T2 = np.array([t for t, k_ in zip(tri, alive) if k_]); used, inv = np.unique(T2, return_inverse=True)
    o = {k_: q[used] for k_, q in a.items() if k_ != 't'}; o['t'] = inv.reshape(-1, 3).astype('i4'); o['uv'] = np.clip(o['uv'], 0, 1); return o
