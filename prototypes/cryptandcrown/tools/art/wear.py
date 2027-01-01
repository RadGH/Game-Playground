"""Tailor's shop: the parts clothes and armour are made of. Everything follows the body functions in body.py, so it fits both builds.

A surface is a function S(a, t) -> points (a = across 0..1, t = down 0..1), so trims, seams, straps and buttons can be laid on it with `line`.
How far things stand off the skin (metres), so nothing pokes through its neighbour:
  legs .004 | boots .014 | trunk of a chest piece .010-.024 | sleeves .008-.016 | gloves .020 over tight sleeves | belt .036 | plates .030 | straps + .004
"""
import math
import numpy as np
from hk_math import V, norm, rx, ry, rz, aim
from form import Form, lin, smooth, spline, table, lay
import body as B, champion as R
from body import ink, trunk, sleeve, legtube, foot, armc, armr, legc, legr
J = R.J

def grad(c0, c1, n, m=None):
    """Colours from c0 (first row) to c1 (last row), for `grid`."""
    t = np.linspace(0, 1, n)[:, None, None]; return np.asarray(c0) * (1 - t) + np.asarray(c1) * t
def crest(x, k, ph=0., sharp=.75):
    """Folds: 1 on a ridge, 0 in the valley, k of them round the circle (x in turns)."""
    return 1 - np.abs(np.sin(np.pi * (k * x + ph))) ** sharp

# ---------------------------------------------------------------- surfaces
def on_trunk(b, off, z0, z1, a0=-180, a1=180, bust=1.):
    """S(a, t) on the trunk: a from az a0 to a1, t from z1 (top) down to z0."""
    def S(a, t): a, t = np.broadcast_arrays(np.asarray(a, float), np.asarray(t, float)); return trunk(b, z1 + (z0 - z1) * t, a0 + (a1 - a0) * a, off, bust=bust)
    return S
def on_skirt(b, off, top, bot, hem=(.300, .275), gap=(0, 0), k=11, amp=.05, pw=.66, ph=0., mid=0., rag=None, back=.0, twist=.15):
    """S(a, t) for everything that hangs from the waist. gap = half opening in front (degrees) at the top and at the hem."""
    def S(a, t):
        a, t = np.broadcast_arrays(np.asarray(a, float), np.asarray(t, float)); g = gap[0] + (gap[1] - gap[0]) * t; az = mid + g + (360 - 2 * g) * a; r = np.radians(az); tw, td = B.TR[b](top)[0] + off, (B.TR[b](top)[1] + B.TR[b](top)[2]) / 2 + off; q = np.maximum(t, 0) ** pw; w, d = tw + (hem[0] - tw) * q, td + (hem[1] - td) * q; f = crest(az / 360, k, ph + twist * t) ; f2 = np.sin(r * 3 + 1.3 + ph) * .25 + .75; w_ = 1 + amp * f2 * (f - .42) * smooth(t, .02, .75); s, c = np.sin(r), np.cos(r); e = 2.2 - .2 * t; n = 1 / (np.abs(s) ** e + np.abs(c) ** e) ** (1 / e); z = top + (bot - top) * t
        if rag is not None: z = z + rag(a) * smooth(t, .6, 1)
        return np.stack([s * n * w * w_, -c * n * d * w_ + .008 + back * t * (c < 0), z], -1)
    S.fold = lambda a, t: 1 + 2.6 * amp ** .5 * .9 * (crest((mid + gap[0] + (360 - 2 * gap[0]) * np.asarray(a)) / 360, k, ph + twist * np.asarray(t)) - .52) * smooth(t, .03, .6); return S
_ms = table([(0, .070, 1.590), (.16, .125, 1.588), (.32, .200, 1.606), (.45, .265, 1.580), (.58, .322, 1.505), (.72, .372, 1.420), (.86, .418, 1.325), (1, .455, 1.235), (1.15, .485, 1.14)])
_mf = table([(0, .064, 1.560), (.16, .088, 1.535), (.32, .118, 1.500), (.45, .140, 1.462), (.58, .158, 1.415), (.72, .172, 1.355), (.86, .182, 1.285), (1, .190, 1.205), (1.15, .196, 1.11)])
_mb = table([(0, .078, 1.590), (.16, .104, 1.560), (.32, .128, 1.515), (.45, .146, 1.465), (.58, .160, 1.405), (.72, .172, 1.335), (.86, .182, 1.255), (1, .190, 1.165), (1.15, .196, 1.06)])
def on_shoulders(off, a0, a1, low=1., k=9, amp=.03, rag=None, ph=0., start=0.):
    """S(a, t) for collars, shoulder capes and hood skirts: from the neck over the shoulders. low = how far down (1 = half way down the upper arm)."""
    def S(a, t):
        a, t = np.broadcast_arrays(np.asarray(a, float), np.asarray(t, float)); az = np.radians(a0 + (a1 - a0) * a); q = start + (low - start) * t
        if rag is not None: q = q + rag(a) * smooth(t, .6, 1)
        s, c = np.sin(az), np.cos(az); sd = _ms(q); fb = np.where((c > 0)[..., None], _mf(q), _mb(q)); w = s * s; e = 2.3; n = 1 / (np.abs(s) ** e + np.abs(c) ** e) ** (1 / e); f = 1 + amp * (crest(az / 2 / np.pi, k, ph) - .4) * smooth(q, .35, 1)
        return np.stack([s * n * (sd[..., 0] + off) * f, -c * n * (fb[..., 0] + off) * f + .006, sd[..., 1] * w + fb[..., 1] * (1 - w) + off * .8], -1)
    S.fold = lambda a, t: 1 + 2. * amp ** .5 * (crest((a0 + (a1 - a0) * np.asarray(a)) / 360, k, ph) - .48) * smooth(start + (low - start) * np.asarray(t), .3, .8); return S
def on_back(off, low, wide=(.155, .36), k=5, amp=.030, rag=None, top=1.535, curl=1., ph=.3):
    """S(a, t) for a cloak hanging down the back (region `cape`)."""
    yk = table([(.10, .372), (.30, .352), (.75, .296), (1.06, .232), (1.36, .176), (1.50, .140), (1.56, .104)])
    def S(a, t):
        a, t = np.broadcast_arrays(np.asarray(a, float), np.asarray(t, float)); x = 1 - 2 * a; z = top + (low - top) * t; w = wide[0] + (wide[1] - wide[0]) * smooth(t, 0, 1) ** .55; r = 0 if rag is None else rag(a) * smooth(t, .6, 1); f = (crest(a, k, ph) - .4) * amp * smooth(t, .04, .6)
        return np.stack([x * w * (1 + .02 * np.sin(t * 7)), yk(z)[..., 0] + off - curl * (.075 + .05 * t) * np.abs(x) ** 2.4 + f, z + r - .012 * np.abs(x) * (t < .05)], -1)
    S.fold = lambda a, t: 1 + 3.2 * amp ** .5 * (crest(np.asarray(a), k, ph) - .48) * smooth(t, .04, .5); return S

def cloth(m, S, mat, na, nt, col, lining=None, rep=(4, 2), close=False, thick=.007, ts=None, hemcol=None, edges=True, lrows=4, as_=None, shade=.72):
    """A piece of cloth over S: outside, lining, and a rolled edge all round. Rows darken a little towards the top folds."""
    a = np.linspace(0, 1, na + 1) if as_ is None else np.asarray(as_, float); na = len(a) - 1; t = np.linspace(0, 1, nt + 1) if ts is None else np.asarray(ts, float); T, A = np.meshgrid(t[::-1], a[:-1] if close else a, indexing='ij'); P = S(A, T); col = np.asarray(col, float)
    c = col if col.ndim == 3 else np.broadcast_to(col, (len(t), P.shape[1], 3)).copy()
    if col.ndim != 3: c = c * (1 - .0 * T)[..., None]
    if hasattr(S, 'fold'): c = c * np.clip(S.fold(A, T), .45, 1.25)[..., None]
    m.grid(P, mat, a * rep[0], (1 - t[::-1]) * rep[1], close=close, col=c)
    if lining:
        lm, lc = lining; tl = np.linspace(t.max(), t.min(), lrows + 1); T2, A2 = np.meshgrid(tl, a[:-1] if close else a, indexing='ij'); e = 1e-3; Q = S(A2, T2); N = np.cross(S(A2 + e, T2) - S(A2 - e, T2), S(A2, np.clip(T2 - e, 0, 1)) - S(A2, np.clip(T2 + e, 0, 1))); N /= np.linalg.norm(N, axis=-1, keepdims=True) + 1e-12; Q = Q - N * thick
        m.grid(Q, lm, a * rep[0], (1 - tl) * rep[1], close=close, col=np.asarray(lc) * shade, flip=True); hc = col.reshape(-1, 3)[0] if hemcol is None else hemcol
        if edges:
            with m.edge(75):
                n = P.shape[1]; m.grid(np.array([Q[0], P[0]]), mat, a * rep[0], [0, .05], close=close, col=hc)                                 # the hem
                if not close:
                    Ql = np.array([S(a0, t[::-1]) - 0 for a0 in (a[0], a[-1])]); g = lambda i: np.array([np.interp(t[::-1], tl[::-1], Q[::-1, i, q]) for q in range(3)]).T; m.grid(np.stack([g(0), P[:, 0]], 1), mat, [0, .05], np.linspace(0, rep[1], len(t)), col=hc); m.grid(np.stack([P[:, -1], g(-1)], 1), mat, [0, .05], np.linspace(0, rep[1], len(t)), col=hc)
    return P
def normal(S, a, t, e=2e-3):
    a, t = np.asarray(a, float), np.asarray(t, float); n = np.cross(S(a + e, t) - S(a - e, t), S(a, t - e) - S(a, t + e)); return n / (np.linalg.norm(n, axis=-1, keepdims=True) + 1e-12)
def line(m, S, path, wid, mat, col=None, thick=.0035, lift=.003, n=None, caps=False, under=False):
    """Lays a band (trim, strap, seam) along path = [(a, t), ...] on a surface."""
    A = np.array(path, float); A = spline(np.hstack([A, np.zeros((len(A), 1))]), n)[:, :2] if n and len(A) > 2 else (A if not n else np.stack([np.linspace(A[0, i], A[-1, i], n) for i in (0, 1)], 1)); P = S(A[:, 0], A[:, 1]); N = normal(S, A[:, 0], A[:, 1]); m.ribbon(P + N * (lift + thick * .4), wid, thick, mat, N, col=None if col is None else np.asarray(col), caps=caps, under=under); return P, N
def band(m, S, t0, t1, mat, na, col=None, lift=.004, a0=0., a1=1., close=False, u0=0., back=True, rows=1):
    """A strip that follows a surface between two heights (hems, cuffs, yokes). Nearly the surface itself, a little further out."""
    a = np.linspace(a0, a1, na + 1); aa = a[:-1] if close else a; rw = []
    for t, l in [(t1, -.002)] + [(t1 + (t0 - t1) * i / rows, lift) for i in range(rows + 1)]: T = np.full(len(aa), t); rw.append(S(aa, T) + normal(S, aa, np.clip(T, .01, .99)) * l)
    P = np.array(rw); mid = S(a, np.full(na + 1, (t0 + t1) / 2)); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(mid, axis=0), axis=1))]; L = L / L[-1] * max(.1, round(L[-1] / .1) * .1) if close else L
    with m.edge(60): m.grid(P, mat, L + u0, np.r_[0, np.linspace(.03, 1, rows + 1)], close=close, col=None if col is None else np.asarray(col))
def spot(S, a, t, lift=0.):
    """(place, turn) to put a thing on a surface so that its front (-Y) looks outwards and its Z points up the cloth."""
    p = S(np.array([a]), np.array([t]))[0]; n = normal(S, np.array([a]), np.array([t]))[0]; up = norm(S(np.array([a]), np.array([t - .01]))[0] - p); x = norm(np.cross(up, n) * -1); x = norm(np.cross(n, up)) * -1; z = norm(np.cross(x, -n)); return p + n * lift, np.stack([x, -n, z], 1)
def button(m, S, a, t, r=.011, mat='gold', col=None, h=.007):
    p, M = spot(S, a, t, .002)
    with m.at(p, M @ rx(90)), m.metal(): m.lathe([(0, r), (h * .6, r * .92), (h, r * .5), (h * 1.05, 0)], mat, 7, col=col)

# ---------------------------------------------------------------- hardware
def gem(m, r=.02, col='#58c8ff', mat='gem', setting='gold', scol=None, n=6, deep=.6):
    """A cut stone in a setting, looking along +Z."""
    if setting:
        with m.metal(): m.lathe([(-.002, r * 1.45), (r * .30, r * 1.38), (r * .42, r * 1.12), (r * .2, r * .95)], setting, 10, rep=(1, .3), col=scol)
    with m.edge(20): m.lathe([(r * .15, r), (r * deep * .8, r * .78), (r * deep * 1.1, r * .30), (r * deep * 1.12, 0)], mat, n, col=lin(col))
def buckle(m, w=.06, h=.055, mat='gold', col=None, t=.006):
    with m.metal(), m.at((0, 0, 0), rx(90)):
        m.ring((0, 0, 0), (w / 2, h / 2), t, mat, 10, 5, rep=(1, .3), sq=5); m.tube([(-w / 2, 0, .002), (w * .46, 0, .006)], t * .7, mat, 5, rep=(.3, .3), col=col)
def pouch(m, w=.075, h=.085, d=.045, mat='leather', col=None, flap=None, clasp='gold'):
    """A belt pouch hanging at the origin, its front to -Y."""
    c = ink(mat, col) if isinstance(col, str) else col; f = ink(mat, flap) if isinstance(flap, str) else (c if flap is None else flap)
    m.lathe([(-h, w * .36, d * .30), (-h * .92, w * .50, d * .46), (-h * .45, w * .56, d * .56), (-h * .10, w * .46, d * .44), (0, w * .42, d * .36)], mat, 10, rep=(1, .5), caps=(True, True), sq=3, col=c)
    G = []
    for z, y, k in ((.004, d * .36, .44), (.006, -d * .30, .46), (-h * .14, -d * .56, .54), (-h * .42, -d * .66, .53), (-h * .58, -d * .63, .32)): G.append([(x * w * k, y, z) for x in (-1, -.5, 0, .5, 1)])
    G = np.array(G)[::-1]; m.grid(G, mat, np.linspace(0, .4, 5), np.linspace(0, .6, 5), col=f); m.grid(G + V(0, .004, -.003), mat, np.linspace(0, .4, 5), np.linspace(0, .6, 5), col=f * .5, flip=True)
    with m.at((0, -d * .66, -h * .48), rx(90)), m.metal(): m.lathe([(0, .011), (.006, .010), (.009, 0)], clasp, 6)
def rivets(m, S, pts, r=.006, mat='steel', col=None):
    for a, t in pts:
        p, M = spot(S, a, t, .002)
        with m.at(p, M @ rx(90)), m.metal(.5): m.lathe([(-.002, r), (r * .5, r * .8), (r * .9, 0)], mat, 5, rep=(.2, .1), col=col)
def strapped(m, S, a, t, w=.022, l=.05, tilt=90, mat='leather', col='#4a2f20', metal='gold'):
    """A small strap with a buckle, across a seam."""
    p, M = spot(S, a, t, .004)
    with m.at(p, M @ ry(tilt)):
        m.ribbon([(0, .0, -l / 2), (0, -.006, 0), (0, .0, l / 2)], w, .003, mat, (0, -1, 0), (.2, .4), col=ink(mat, col))
        with m.at((0, -.009, 0)): buckle(m, w * 1.35, w * 1.1, metal, t=.0032)
def toggle(m, S, a, t, mat='bone', col=None, l=.05):
    """A bone toggle with its two cord loops."""
    p, M = spot(S, a, t, .007)
    with m.at(p, M):
        m.tube([(-l * .55, 0, .002), (-l * .25, -.006, .0045), (l * .25, -.006, .003), (l * .55, 0, .002)], [.0045, .0095, .0095, .0045], mat, 6, rep=(.3, .3), up=(0, 0, 1))
        for s in (-1, 1): m.tube([(s * .002, -.012, 0), (s * .030, -.001, .010), (s * .056, .002, 0), (s * .030, -.001, -.010), (s * .002, -.012, -.002)], .0028, 'leather', 4, rep=(.1, .4), col=ink('leather', '#3a2a20'))

# ---------------------------------------------------------------- big pieces
ZT = [1.030, 1.075, 1.125, 1.18, 1.24, 1.30, 1.355, 1.405, 1.455, 1.50, 1.532, 1.553]
def bodice(m, b, off, mat, col, zs=ZT, n=24, rep=(4, 3), wrinkle=.004, a0=-180, a1=180, taper=.0, lining=None, mats=None):
    """Cloth or leather round the trunk, from the hips to the neck."""
    full = a1 - a0 >= 360; zs = np.array(zs, float); az = np.linspace(a0, a1, n + 1); aa = az[:-1] if full else az; o = lambda z: off + wrinkle * np.sin(np.radians(aa) * 7 + z * 31) * np.exp(-((z - 1.14) / .07) ** 2) + wrinkle * .6 * np.sin(np.radians(aa) * 4 + z * 20)
    P = np.array([trunk(b, z, aa, o(z)) for z in zs])
    with m.on(R.torso): m.grid(P, mat, np.linspace(0, rep[0], n + 1), (zs - zs[0]) / (zs[-1] - zs[0]) * rep[1], close=full, col=col, mats=mats)
    return on_trunk(b, off + .001, zs[0], zs[-1], a0, a1)
def arms(m, b, mat, col, ts, off, n=12, rep=(2, 3), fold=.03, k=5, cuff=None, lining=None, **kw):
    """Both sleeves. cuff = (strip or cell, width in t, colour)."""
    ts = np.asarray(ts, float); off = np.broadcast_to(off, ts.shape)
    with m.on(R.arm), m.both(R.SWAP):
        G = sleeve(m, b, ts, off, mat, n, rep, col=col, wave=lambda i, a: 1 + fold * np.sin(a * k + ts[i] * 9) * (.4 + .6 * min(1, ts[i])) + fold * .7 * math.exp(-((ts[i] - 1) / .16) ** 2) * np.cos(a * 2), **kw); inner = np.array([G[-1] * .0 + G[-1].mean(0) + (G[-1] - G[-1].mean(0)) * .86, G[-1]]); m.grid(inner, mat, np.linspace(0, rep[0], n + 1), [0, .08], close=True, col=col, flip=False)
        if lining:
            lm, lc = lining; q = len(ts) // 2; H = np.array([g.mean(0) + (g - g.mean(0)) * .90 for g in G[q:]]); m.grid(H[::-1], lm, np.linspace(0, rep[0], n + 1), np.linspace(0, 1, len(H)), close=True, col=lc, flip=True)
        if cuff: cm, cw, cc = cuff; t1, o1 = ts[-1], off[-1]; o0 = float(np.interp(t1 - cw, ts, off)); sleeve(m, b, [t1 + .012, t1 + .012, t1 - cw, t1 - cw], [o1 - .002, o1 + .0055, o0 + .0055, o0 - .002], cm, n, (1, 1), col=cc, **({'u': np.linspace(0, .3, n + 1)} if cm in lay()['strips'] else {}))
    return G
def collar(m, b, h=.06, off=.014, flare=.020, mat='wool', col=None, lin_=None, a0=-155, a1=155, mid=180, trim=None, n=16, z0=1.535, tcol=None, peak=.0):
    """A standing collar, open in front."""
    def S(a, t): a, t = np.broadcast_arrays(np.asarray(a, float), np.asarray(t, float)); az = mid + a0 + (a1 - a0) * a; q = 1 - t; e = np.abs(2 * a - 1); return trunk(b, z0 + .0 * q, az, off) + np.stack([np.sin(np.radians(az)) * flare * q ** 1.5, -np.cos(np.radians(az)) * flare * q ** 1.5, (h * (1 - .30 * e ** 4) + peak * np.exp(-((e - .78) / .14) ** 2)) * q], -1)
    with m.on(R.mixed('chest', 'neck', .45)):
        cloth(m, S, mat, n, 3, col, lining=(mat, col if lin_ is None else lin_), rep=(2, .5), edges=True, lrows=2, shade=.9)
        if trim: line(m, S, [(i / 14, .07) for i in range(15)], .013, trim, tcol, lift=.0005, thick=.005)
    return S
def breast(m, b, off, mat, col=None, z0=1.20, z1=1.47, a=62, trim='goldtrim', tcol=None, n=14, ridge=.012, back=True, rep=(1, 1), dip=.035, bust=.75, tw=.022):
    """A breastplate and a back plate with rolled edges. back=.020: a close, plain back plate, for under a cloak."""
    res = None
    for side_ in (0, 180) if back else (0,):
        def S(q, t):
            q, t = np.broadcast_arrays(np.asarray(q, float), np.asarray(t, float)); u = 2 * q - 1; z = z1 + (z0 - z1) * t; z = z - dip * (1 - np.abs(u) ** 2) * (1 - t) ** 3 - .035 * (1 - u * u) * t ** 3; aw = a * (1 - .32 * smooth(1 - t, .62, 1.0)) ; P = trunk(b, z, side_ + u * aw, off if side_ == 0 or back is True else back, bust=bust); r = ridge * np.exp(-(u / .22) ** 2) * np.sin(np.pi * np.clip(t, 0, 1)) ** .7; return P + np.stack([0 * r, -r if side_ == 0 else r, 0 * r], -1)
        with m.on(R.torso), m.metal(), m.edge(35):
            cloth(m, S, mat, n, 6, np.ones(3) if col is None else col, lining=(mat, (np.ones(3) if col is None else col) * .4), rep=rep, lrows=2, thick=.010)
            if trim and (side_ == 0 or back is True): [line(m, S, p, tw, trim, tcol, n=k, lift=.001, thick=.005, caps=False) for p, k in (([(x, .03) for x in np.linspace(0, 1, 9)], None), ([(x, .97) for x in np.linspace(0, 1, 11)], None), ([(.03, y) for y in np.linspace(0, 1, 7)], None), ([(.97, y) for y in np.linspace(0, 1, 7)], None))]
        if side_ == 0: res = S
    return res
def pauldron(m, sides, r=.115, layers=3, mat='steel', col=None, trim='goldtrim', tcol=None, drop=.055, out=.0, lift=.0, n=10, spread=100, rise=.0, follow=.5, tip=0., trimw=.018, sq=2.0, lin_=.35):
    """Overlapping shoulder plates, built for the left side; sides = 'L', 'R' or 'LR'."""
    c = np.ones(3) if col is None else np.asarray(col, float); ax = norm(J['el'] - J['sh']); ax = norm(ax + V(.35, 0, .1)); o = J['sh'] + V(-.012 + out, -.002, .002 + lift)
    def one():
        for i in reversed(range(layers)):
            k0, k1 = i, i + 1.25; R0, R1 = r * (1.0 + .045 * i) + .004, r * (1.05 + .045 * i) + .006 * (i + 1); F = np.stack([norm(np.cross(ax, V(0, 1, 0))), V(0, 1, 0), ax], 1)                # x = up and out, y = back, z = down the arm
            def S(a, t, i=i):
                a, t = np.broadcast_arrays(np.asarray(a, float), np.asarray(t, float)); w = math.radians(spread * (1 - .05 * i)); th = w * (2 * a - 1)
                if i == 0: ph = np.radians(20 + 70 * t); rad, z = R0 * np.sin(ph) ** .85, -R0 * (.78 + rise) * np.cos(ph) + drop * .35 * t
                else: z = drop * (i - .55) + (drop * 1.25) * t; rad = R0 + (R1 - R0) * t ** 2 + .004
                pk = tip * np.exp(-((a - .5) / .16) ** 2) * t ** 2; x, y = np.cos(th) * rad, np.sin(th) * rad * 1.04; P = np.stack([x + pk, y, z + pk * .6], -1) @ F.T + o; return P
            with m.metal(), m.edge(40): cloth(m, S, mat, n, 4 if i == 0 else 2, c * (1 - .06 * i), lining=(mat, c * lin_), rep=(1, .5), lrows=1, thick=.006)
            if trim: line(m, S, [(x, .93) for x in np.linspace(0.02, .98, n + 1)], trimw, trim, tcol, lift=.0005, thick=.0045, caps=True)
    with m.on(R.pad(follow)):
        if sides == 'LR':
            with m.both(R.SWAP): one()
        elif sides == 'L': one()
        else:
            a = (len(m.v), len(m.f)); one(); nv, nf = len(m.v), len(m.f); m.mirrored(*a, R.SWAP); k = nv - a[0]                       # keep only the copy
            m.f[a[1]:nf] = []; m.uv[a[1]:nf] = []; m.shine[a[1]:nf] = []; m.crease[a[1]:nf] = []
def belt(m, b, z=1.105, h=.060, off=.038, mat='strap', col=None, tilt=0., n=28, sag=0.):
    """A belt round the waist; returns its surface for buckles and pouches (a: 0 = back .. .5 = front .. 1)."""
    def S(a, t): a, t = np.broadcast_arrays(np.asarray(a, float), np.asarray(t, float)); az = -180 + 360 * a; zz = z + h / 2 - h * t - tilt * np.sin(np.radians(az)) - sag * np.maximum(0, np.cos(np.radians(az))) ** 2; return trunk(b, zz, az, off + .002 * np.sin(np.pi * t))
    with m.on(R.torso): band(m, S, 0, 1, mat, n, col, lift=.0, close=True); a = np.linspace(0, 1, n + 1)[:-1]; I = lambda t, o: S(a, np.full(n, t)) - normal(S, a, np.full(n, np.clip(t, .05, .95))) * o; m.grid(np.array([I(0, 0), I(0, .016)]), 'leather', np.linspace(0, 6, n + 1), [0, .05], close=True, col=np.ones(3) * .25); m.grid(np.array([I(1, .016), I(1, 0)]), 'leather', np.linspace(0, 6, n + 1), [0, .05], close=True, col=np.ones(3) * .2)
    return S
def boots(m, b, top=.50, mat='leather', col='#6b4326', sole='#2e2019', off=.014, cuff=None, toe=None, heel=.022, rep=(2, 2), prof=None, shaft=None, wr=.03, n=14, flare=.012):
    """Both boots: shoe, sole with a heel, and a shaft up to `top`."""
    c = ink(mat, col) if isinstance(col, str) else col; k = .010; P = prof or [(z + .016, h + k * .5, t - k * .8, w + k * .7) for z, h, t, w in B.FOOT]; sc = ink('worn', sole)
    with m.on(R.leg), m.both(R.SWAP):
        foot(m, P, mat, 16, (2, 1), col=c); foot(m, [(.0, P[0][1] + .004, P[0][2] - .004, P[0][3] + .004), (.018, P[1][1] + .007, P[1][2] - .008, P[1][3] + .008), (.030, P[1][1] + .004, P[1][2] - .004, P[1][3] + .004), (.032, P[1][1] - .010, P[1][2] + .012, P[1][3] - .010)], 'worn', 16, (2, .3), col=sc, sole='worn')
        zs = np.r_[.105, np.linspace(.15, top, 7 if shaft is None else shaft)]; of = np.array([off + .008 + .002 * math.sin(i * 2.1) + flare * (i / (len(zs) - 1)) ** 3 for i in range(len(zs))]); G = legtube(m, b, zs, of, mat, n, rep, col=c, wave=lambda i, a: 1 + wr * np.sin(a * 2 + i * 2.2) * np.exp(-((zs[i] - .19) / .09) ** 2)); I = G[-1].mean(0) + (G[-1] - G[-1].mean(0)) * .84; m.grid(np.array([G[-1], I, I - V(0, 0, .03)]), mat, np.linspace(0, rep[0], n + 1), [0, .05, .1], close=True, col=c * .55)
        if cuff:
            ch, cm, cc, co = cuff; z = np.array([top - ch, top - ch * .96, top - ch * .4, top + .004, top + .006]); legtube(m, b, z, np.array([-.002, .012, .012, .010, -.004]) + off + .010 + flare * .6 + co * np.array([0, 1, .6, .3, 0]), cm, n, (1, 1) if cm not in lay()['strips'] else (.3, 1), col=cc)
        if toe:
            tm, tc = toe
            with m.metal(): foot(m, [(.030, -.150, P[1][2] - .009, P[1][3] - .001), (.062, -.150, P[2][2] - .010, P[2][3]), (.084, -.146, P[2][2] + .018, P[2][3] - .010), (.094, -.140, P[3][2] + .002, P[3][3] * .6)], tm, 12, (1, .6), col=tc)
def shinplate(m, b, z0=.17, z1=.47, off=.034, mat='steel', col=None, trim='goldtrim', tcol=None, knee=True, spread=82, kcol=None):
    """Greaves with a knee cup."""
    c = np.ones(3) if col is None else col
    def S(a, t):
        a, t = np.broadcast_arrays(np.asarray(a, float), np.asarray(t, float)); z = z1 + (z0 - z1) * t; w = math.radians(spread) * (2 * a - 1); r = legr(b, z) + off + .008 * np.exp(-((2 * a - 1) / .25) ** 2); p = legc(z); return np.stack([p[..., 0] + np.sin(w) * r, p[..., 1] - np.cos(w) * r, z + .03 * (1 - (2 * a - 1) ** 2) * (1 - t) ** 2], -1)
    with m.on(R.sides(lambda P, s, S_: R._pick(P, [(np.ones(len(P), bool), 'shin' + S_, 'shin' + S_, 0)]))), m.both(R.SWAP), m.metal(), m.edge(40):
        cloth(m, S, mat, 8, 5, c, lining=(mat, c * .35), rep=(1, 1), lrows=1, thick=.006)
        if trim: line(m, S, [(x, .04) for x in np.linspace(0, 1, 9)], .018, trim, tcol, lift=0.); line(m, S, [(x, .96) for x in np.linspace(0, 1, 9)], .016, trim, tcol, lift=0.)
        if knee:
            k = J['kn'] + V(0, -.058 - off * .55, .012)
            with m.at(k, rx(90)): m.lathe([(.002, 0, 0), (0, .068, .074), (.018, .062, .068), (.036, .040, .044), (.046, .012, .012), (.047, 0, 0)], mat, 9, (1, 1), col=c if kcol is None else kcol); (m.ring((0, 0, .002), (.068, .074), .006, trim if trim in lay()['cells'] else 'gold', 10, 4, rep=(1, .2)) if trim else None)
def cloak(m, mat, col, low=.28, lining=None, na=16, nt=9, off=.0, trim=None, tcol=None, rag=None, wide=(.155, .36), k=5, amp=.03, rep=(4, 5), trimw=.05, top=1.535):
    S = on_back(off, low, wide, k, amp, rag, top)
    with m.on(R.cape):
        cloth(m, S, mat, na, nt, col, lining=lining or (mat, np.asarray(col).reshape(-1, 3)[0] * .6), rep=rep, lrows=6)
        if trim: h = trimw / (top - low); band(m, S, 1 - h * 1.25, 1 - h * .25, trim, na, tcol, lift=.003)
    return S
def shouldercape(m, a0, a1, low=1., mat='wool', col=None, lining=None, na=16, nt=7, off=.016, k=9, amp=.05, trim=None, tcol=None, rag=None, rep=(4, 1.5), ph=0., start=0., tw=.030):
    S = on_shoulders(off, a0, a1, low, k, amp, rag, ph, start)
    with m.on(R.mantle):
        h = tw / (.42 * (low - start)); cloth(m, S, mat, na, nt, col, lining=lining or (mat, np.asarray(col).reshape(-1, 3)[0] * .55), rep=rep, lrows=2, close=False, ts=np.r_[np.linspace(0, 1 - h * 1.2, nt), 1 - h * .2, 1] if trim else None)
        if trim: band(m, S, 1 - h * 1.2, 1 - h * .2, trim, na, tcol, lift=.004)
    return S
def ragged(seed, n=26, deep=.06):
    """A torn lower edge."""
    r = np.random.default_rng(seed); y = r.uniform(-deep, deep * .5, n + 1); y[::2] += deep * .35; x = np.linspace(0, 1, n + 1); return lambda a: np.interp(np.asarray(a) % 1.0001, x, y)
