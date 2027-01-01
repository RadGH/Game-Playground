"""Bodies under the clothes: trunk, arms, hands, legs, feet and heads. Two builds, `w` and `m`, on the same joints.

Everything worn is made from the same functions (trunk, sleeve, legtube, foot), a little further out, so it always fits.
Distances `off` are metres outside the skin:  shirt .006  coat .016  armour .030  belt .040.
"""
import math
import numpy as np
from hk_math import V, norm, rx, ry, rz, aim
from form import Form, lin, table, smooth, spline, lay
import champion as R, faces
from faces import FACES, skull, eye_at, V0, CHIN, HH
J = R.J

def ink(mat, c):
    """The colour to multiply a greyish texture with so that it comes out as colour c."""
    L = lay(); a = np.array((L['cells'].get(mat) or L['strips'][mat])['avg']); return np.minimum(1.25, lin(c) / np.maximum(a, .05))
TR = dict(  # height: half width, front, back
 m=table([(.84, .150, .095, .100), (.92, .166, .108, .122), (1.00, .172, .112, .126), (1.08, .164, .112, .110), (1.16, .156, .112, .100), (1.25, .176, .126, .108), (1.34, .202, .140, .126), (1.42, .214, .136, .134), (1.49, .192, .112, .122), (1.535, .136, .080, .100), (1.565, .076, .056, .076), (1.60, .062, .050, .066), (1.66, .060, .048, .064)]),
 w=table([(.84, .152, .092, .104), (.92, .172, .104, .128), (1.00, .174, .106, .126), (1.08, .152, .100, .100), (1.15, .134, .096, .088), (1.24, .144, .108, .094), (1.34, .172, .124, .108), (1.42, .188, .118, .114), (1.49, .172, .094, .106), (1.535, .122, .068, .084), (1.565, .064, .050, .066), (1.60, .052, .045, .058), (1.66, .051, .044, .057)]))
def ease(off, z): return off * (1 - .55 * smooth(z, 1.50, 1.60))
def trunk(b, z, az, off=0., sq=2.25, bust=1.):
    """A ring of points round the trunk at height z (one number, or one per point); az in degrees, 0 = front, + = left."""
    az = np.radians(np.asarray(az, float)); z = np.broadcast_to(np.asarray(z, float), az.shape); t = TR[b](z); w, f, k = t[..., 0], t[..., 1], t[..., 2]; s, c = np.sin(az), np.cos(az); q = 1 / (np.abs(s) ** sq + np.abs(c) ** sq) ** (1 / sq); o = np.broadcast_to(ease(np.asarray(off, float), z), az.shape); d = np.where(c > 0, f, k) + o; x, y = s * q * (w + o), -c * q * d
    if b == 'w' and bust: y = y - bust * (.040 * np.exp(-((np.abs(x) - .070) / .050) ** 2) + .012 * np.exp(-(x / .05) ** 2)) * np.exp(-((z - 1.365) / .066) ** 2) * (c > 0) * np.clip(c * 2, 0, 1)
    if b == 'm': y = y - (.012 * np.exp(-((np.abs(x) - .078) / .055) ** 2) * np.exp(-((z - 1.40) / .050) ** 2)) * (c > 0)
    y = y + .010 * np.exp(-(x / .022) ** 2) * (c < 0) * np.exp(-((z - 1.25) / .16) ** 2)                     # the hollow of the back
    return np.stack([x, y + .008, z], -1)
AR = dict(m=table([(-.28, .030), (-.18, .062), (-.05, .083), (.15, .082), (.45, .066), (.75, .056), (1.0, .052), (1.18, .058), (1.4, .055), (1.75, .040), (2.0, .034)]),
          w=table([(-.28, .026), (-.18, .052), (-.05, .068), (.15, .066), (.45, .054), (.75, .046), (1.0, .043), (1.18, .048), (1.4, .046), (1.75, .034), (2.0, .030)]))
ARMP = np.array([V(.128, .012, 1.535), J['sh'] + V(.004, 0, .004), J['sh'] + (J['el'] - J['sh']) * .5, J['el'], (J['el'] + J['wr']) / 2, J['wr'], J['wr'] + (J['wr'] - J['el']) * .2]); ARMT = [-.28, 0, .5, 1, 1.5, 2, 2.2]
_armc = table([(t, *p) for t, p in zip(ARMT, ARMP)])
def armc(t): return _armc(np.asarray(t, float))
def armr(b, t): return AR[b](np.asarray(t, float))[..., 0]
LG = dict(m=table([(.99, .086), (.90, .096), (.78, .090), (.65, .078), (.56, .070), (.50, .066), (.42, .072), (.34, .072), (.24, .058), (.15, .046), (.10, .046)]),
          w=table([(.99, .088), (.90, .098), (.78, .089), (.65, .074), (.56, .065), (.50, .061), (.42, .067), (.34, .066), (.24, .052), (.15, .041), (.10, .041)]))
_legc = table([(.99, .092, .004), (.80, .106, -.004), (.60, .116, -.012), (.535, .118, -.012), (.46, .119, -.004), (.36, .121, .010), (.24, .124, .014), (.10, .125, .016)])
def legc(z): z = np.asarray(z, float); c = _legc(z); return np.stack([c[..., 0], c[..., 1], z], -1)
def legr(b, z): return LG[b](np.asarray(z, float))[..., 0]

def rings(P, D, rx_, n, a0=0, sq=2.0, ref=(0, -1, 0), wave=None):
    """Rings of n points square to the directions D; the first point faces `ref`. rx_ = radius, or (side, front) per ring."""
    a = np.radians(a0) + 2 * np.pi * np.arange(n) / n; G = np.zeros((len(P), n, 3))
    for i, (p, d) in enumerate(zip(P, D)):
        d = norm(d); f = norm(V(*ref) - (V(*ref) @ d) * d); s = np.cross(d, f) * -1; r = rx_[i]; r = (r, r) if np.ndim(r) == 0 else r; q = 1 / (np.abs(np.cos(a)) ** sq + np.abs(np.sin(a)) ** sq) ** (1 / sq); k = np.ones(n) if wave is None else wave(i, a); G[i] = p + np.outer(np.cos(a) * q * r[1] * k, f) + np.outer(np.sin(a) * q * r[0] * k, s)
    return G
def dirs(P): m = len(P); return np.array([norm(P[min(i + 1, m - 1)] - P[max(i - 1, 0)]) for i in range(m)])
def sleeve(m, b, ts, off, mat, n=12, rep=(2, 2), wave=None, col=None, u=None, sq=2.0, drop=None, extra=None, mats=None):
    """A tube round the left arm from ts[0] to ts[-1] (0 shoulder, 1 elbow, 2 wrist). off = metres outside the skin, one per ring. Returns its rings."""
    ts = np.asarray(ts, float); P = armc(ts); D = dirs(P); off = np.broadcast_to(off, ts.shape); r = armr(b, ts) + off
    if drop is not None: P = P + np.outer(np.broadcast_to(drop, ts.shape), V(0, 0, -1))
    ex = np.zeros(ts.shape) if extra is None else np.broadcast_to(extra, ts.shape); P = P + np.outer(ex * .75, V(0, 1, 0)); rr = [(q + e * .15, q + e * .75) for q, e in zip(r, ex)]; G = rings(P, D, rr, n, sq=sq, wave=wave); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; L = L / L[-1]
    m.grid(G[::-1], mat, np.linspace(0, rep[0], n + 1) if u is None else u, (1 - L[::-1]) * rep[1], close=True, flip=False, col=None if col is None else np.asarray(col)[::-1] if np.ndim(col) == 3 else col, mats=mats); return G
def legtube(m, b, zs, off, mat, n=12, rep=(2, 2), wave=None, col=None, extra=None, sq=2.0):
    zs = np.asarray(zs, float); P = legc(zs); off = np.broadcast_to(off, zs.shape); r = legr(b, zs) + off; a = 2 * np.pi * np.arange(n) / n; G = np.zeros((len(zs), n, 3)); q = 1 / (np.abs(np.cos(a)) ** sq + np.abs(np.sin(a)) ** sq) ** (1 / sq)
    for i in range(len(zs)): k = np.ones(n) if wave is None else wave(i, a); e = 0 if extra is None else np.broadcast_to(extra, zs.shape)[i]; G[i] = P[i] + np.stack([np.sin(a) * q * r[i] * k, -np.cos(a) * q * (r[i] * k + e), np.zeros(n)], 1)
    o = np.argsort(zs); L = (zs[o] - zs.min()) / (zs.max() - zs.min()); m.grid(G[o], mat, np.linspace(0, rep[0], n + 1), L * rep[1], close=True, col=None if col is None else (np.asarray(col)[o] if np.ndim(col) == 3 else col)); return G[o]
FOOT = [(.000, .070, -.196, .054), (.022, .080, -.208, .060), (.050, .078, -.200, .058), (.078, .072, -.160, .052), (.105, .066, -.085, .048), (.135, .062, -.048, .046)]
def foot(m, prof, mat, n=16, rep=(2, 1), col=None, sole=None, sq=2.5, mats=None):
    """Rings of a left shoe from the ground up: (height, heel, toe, half width)."""
    a = 2 * np.pi * np.arange(n) / n; G = np.zeros((len(prof), n, 3))
    for i, (z, h, t, w) in enumerate(prof):
        yc, hl = (h + t) / 2, (h - t) / 2; c, s = np.cos(a), np.sin(a); q = 1 / (np.abs(c) ** sq + np.abs(s) ** sq) ** (1 / sq); y = yc - c * q * hl; f = smooth(-y, -.02, .16); hw = w * (1 - .20 * smooth(y, -.02, .07)); G[i] = np.stack([.125 + .020 * f + s * q * hw, y, np.full(n, z)], 1)
    L = np.r_[0, np.cumsum([max(.01, math.dist(G[i][4], G[i + 1][4])) for i in range(len(prof) - 1)])]; m.grid(G, mat, np.linspace(0, rep[0], n + 1), L / L[-1] * rep[1], close=True, col=col, mats=mats); m.fan(G[0][::-1], sole or mat, mid=G[0].mean(0), col=col if col is not None and np.ndim(col) == 1 else None); return G

# ---------------------------------------------------------------- hands
H_, A_, N_ = R.HDIR, R.HAX, R.HN
HS = R.HS
def hp(h, a, n): return J['wr'] + (H_ * h + A_ * a + N_ * n) * HS
FING = [(.0335, 1.00, .0118), (.0112, 1.08, .0124), (-.0112, 1.02, .0120), (-.0330, .88, .0108)]
def hand(m, mat='skin', col=None, off=0., tip=None, tipcol=None, n=5, fine=True):
    """The left hand in a loose fist round the place where a handle lies."""
    col = None if col is None else np.asarray(col, float); d = None if col is None else lambda k: col * k
    with m.on(R.hand):
        P = [hp(h, a, q) for h, a, q in ((-.022, 0, 0), (.006, 0, .000), (.040, .002, -.001), (.084, 0, .000), (.099, 0, .005))]; r = [(.031, .025), (.033, .024), (.043, .022), (.0458, .0195), (.040, .011)]
        KS = [1.0, 1.05, 1.17, HS, HS]; G = np.zeros((5, 10, 3)); a = 2 * np.pi * np.arange(10) / 10; q = 1 / (np.abs(np.cos(a)) ** 2.5 + np.abs(np.sin(a)) ** 2.5) ** .4
        for i in range(5): G[i] = P[i] + np.outer(np.cos(a) * q * (r[i][0] * KS[i] + off), A_) + np.outer(np.sin(a) * q * (r[i][1] * KS[i] + off), N_)
        m.grid(G[::-1], mat, np.linspace(0, 1, 11), np.linspace(.5, 1, 5), close=True, col=col, flip=(np.cross(A_, N_) @ H_) < 0 and False or True if (np.cross(A_, N_) @ H_) > 0 else False); m.fan(G[-1] if (np.cross(A_, N_) @ H_) > 0 else G[-1][::-1], mat, col=col)
    for i, (a0, k, r0) in enumerate(FING):
        r1 = r0 * HS + off; path = [(.076, 0), (.101, .0015), (.1215, .018), (.1185, .042), (.100, .0555), (.082, .0505)]; c = (.088, .026); pts = [hp(c[0] + (h - c[0]) * (1 if j < 2 else .96 + .06 * k), a0 * (1.02 - .05 * j / 5), c[1] + (q - c[1]) * (1 if j < 2 else .96 + .05 * k)) for j, (h, q) in enumerate(path)]; pts = pts if k > .95 else pts[:5] + [hp(.088, a0 * .97, .0525)]
        with m.on(R.fingers): m.tube(pts, [r1 * 1.02, r1 * 1.10, r1 * 1.05, r1 * 1.0, r1 * .92, r1 * .60], mat, n=n, rep=(.5, .5), caps=(False, True), up=A_, col=col)
        if fine and mat == 'skin':                                             # a nail
            t, u = pts[-1], pts[-2]; d_ = norm(t - u); o = norm(u - hp(c[0], a0, c[1]))
    with m.on(R.hand): m.tube([hp(.008, .022, .006), hp(.030, .044, .014), hp(.056, .055, .030), hp(.080, .050, .048), hp(.094, .040, .057)], [q * HS + off for q in (.0175, .0168, .0150, .0138, .0088)], mat, n=n, rep=(.5, .5), caps=(False, True), up=N_, col=col)

HEADK = 1.055; HEADZ = 1.604 - CHIN * HEADK                                    # heads are drawn a little big and sit low on the neck
def headspace(m): return m.at((0, 0, HEADZ), None, HEADK)
# ---------------------------------------------------------------- pieces of the bare body
def skincol(F): return ink('skin', F['skin'])
def body_torso(b, cloth='#d9cfbb', trim='#8a7a62'):
    m = Form('torso', R.torso); az = np.linspace(-180, 180, 19)[:-1]; zs = [.84, .92, 1.0, 1.08, 1.16, 1.25, 1.34, 1.42, 1.485, 1.53, 1.552]
    def w(i): return .006 + .006 * (np.sin(np.radians(az) * 5 + zs[i] * 9) ** 2) * (i < 8)
    G = np.array([trunk(b, z, az, w(i)) for i, z in enumerate(zs)]); m.grid(G, 'linen', np.linspace(0, 4, 19), np.linspace(0, 3, 11), close=True, col=ink('linen', cloth)); m.fan(G[0][::-1], 'linen', col=ink('linen', cloth)); m.ribbon(np.vstack([trunk(b, 1.550, np.linspace(0, 360, 19), .010)]), .022, .004, 'seam', [V(math.sin(a), -math.cos(a), .6) for a in np.radians(np.linspace(0, 360, 19))], col=ink('seam', trim), caps=False); return m
def body_arms(b, F, cloth='#d9cfbb'):
    m = Form('arms', R.arm)
    with m.both(R.SWAP):
        sleeve(m, b, [.30, .6, .85, 1.0, 1.15, 1.4, 1.7, 1.95, 2.08], 0, 'skin', 10, col=skincol(F)); G = sleeve(m, b, [-.28, -.18, -.05, .15, .35, .52], [.004, .006, .008, .010, .014, .020], 'linen', 12, col=ink('linen', cloth), wave=lambda i, a: 1 + .05 * i / 5 * np.sin(a * 5)); sleeve(m, b, [.52, .40], [.020, .004], 'linen', 12, col=ink('linen', '#8d8470'))
    return m
def body_hands(b, F):
    m = Form('hands', R.hand)
    with m.both(R.SWAP): hand(m, 'skin', skincol(F))
    return m
def body_legs(b, cloth='#8d7d66'):
    m = Form('legs', R.leg)
    with m.both(R.SWAP): legtube(m, b, [.995, .90, .80, .70, .60, .52, .44, .34, .24, .15, .10], .004, 'linen', 12, (2, 4), col=ink('linen', cloth), wave=lambda i, a: 1 + .035 * np.sin(a * 4 + i * 1.7))
    return m
def body_feet(b, F):
    m = Form('feet', R.leg)
    with m.both(R.SWAP): foot(m, [(z, h - .004, t + .004, w - .006) for z, h, t, w in FOOT], 'linen', col=ink('linen', '#a89878'))
    return m

VS = [0, .035, V0, .105, .15, .19, .220, .2435, .2560, .2700, .2930, .3200, .3430, .3630, .3850, .4150, .4600, .5050, .5450, .5850, .6300, .7000, .7800, .8600, .9300, .9780, 1.0]
def head(F, b='m', ears=True):
    """Face, skull, eyes with lids, ears, brows and neck."""
    m = Form('head', R.rigid('head'), sharp=70); th = np.array([-t for t in faces.TH[:0:-1]] + list(faces.TH)); u = faces.u_of(th); vs = np.array(VS); UU, VV = np.meshgrid(u, vs); P, _, _ = skull(UU, VV, F); tile = 'face-' + F['tile']
    sc = skincol(F)
    with headspace(m): m.grid(P, tile, np.clip(u, 0, 1), vs)
    with m.on(R.torso):                                                     # the neck, down into the collar
        az = np.linspace(-180, 180, 15)[:-1]; zs = [1.47, 1.525, 1.56, 1.60, 1.648, 1.70]; G = np.array([trunk(b, z, az, -.004 if z < 1.54 else 0) for z in zs]); G[:, :, 1] -= np.array([0, 0, .002, .008, .010, .006])[:, None]; G[-1] = G[-1] * (.9, .9, 1); m.grid(G, 'skin', np.linspace(0, 2, 15), np.linspace(0, 1, 6), close=True, col=np.array([sc * k for k in (1, 1, 1, .95, .82, .7)])[:, None, :])
        if b == 'm': m.ball((0, -.052, 1.585), (.010, .010, .014), 'skin', 6, 4, col=sc * .97)
    dark = ink('skin', F['shadow'])
    with headspace(m):
        for sd in (-1, 1):
            c, r = eye_at(F, sd); n = 12; rg = [0, .30, .56, .80, .98]                    # eyeball: a dome of rings, looking a touch outwards of straight
            G = np.array([[c + r * V(math.sin(q * 1.35) * math.cos(t), -math.cos(q * 1.35), math.sin(q * 1.35) * math.sin(t)) for t in 2 * np.pi * np.arange(n) / n] for q in rg]); k = .72; x0 = c[0] + sd * .0008 - sd * .0; uv = lambda p: (.5 + (p[0] - x0) / r * .5 * k * 1.25, .5 + (p[2] - c[2] + .0004) / r * .5 * k * 1.25); base = m.pts(G.reshape(-1, 3), np.ones(3) * .96)
            for i in range(4):
                for j in range(n): j2 = (j + 1) % n; I = [(i, j), (i, j2), (i + 1, j2), (i + 1, j)]; I = I if i else I[1:]; q = [base + a * n + b_ for a, b_ in I][::-1]; m.face(q if i else q, [m.uvat(F['iris'], *np.clip(uv(G[a, b_]), 0, 1)) for a, b_ in I][::-1])
            # lids: shells over the ball, almond shaped, with a thick dark edge
            al = np.radians(np.array([-72, -58, -42, -24, 0, 24, 42, 58, 72])); w_ = np.cos(al / math.radians(74) * math.pi / 2); q = al * sd; tilt = F['slant'] * .95 * al - .05                       # al: - = to the nose
            eu = np.radians(31 * (1 - F['lid']) * F['eye'] ** .5) * np.maximum(w_, 0) ** .62 + tilt * .6 + math.radians(1); el = -np.radians(23) * np.maximum(w_, 0) ** .72 + tilt * .6; S = lambda k, e: np.stack([c[0] + r * k * np.sin(q) * np.cos(e), c[1] - r * k * np.cos(q) * np.cos(e), c[2] + r * k * np.sin(e)], -1)
            big = np.broadcast_to
            U = np.array([S(1.00, eu - .02), S(1.13, eu - .02), S(1.17, eu + .20), S(1.15, np.maximum(eu + .45, .80)), S(1.02, np.maximum(eu + .7, 1.15))]); Lw = np.array([S(1.00, el + .02), S(1.10, el + .01), S(1.12, el - .22), S(1.06, el - .55), S(.95, el - .85)]); lash = lin(F['browc']) * .8 * F['liner'] + sc * .28 * (1 - F['liner']) * np.array([1, .7, .6])
            uc = np.array([lash, lash, sc * .80 * (1, .92, .92), sc * .90 * (1, .95, .95), sc * .72 * (1, .88, .9)])[:, None, :]; lc = np.array([sc * (.95, .68, .66), sc * (.92, .74, .72) * (1 - .35 * F['liner']), sc * .97, sc * .92, sc * .80])[:, None, :]; fl = sd < 0
            m.grid(U, 'skin', np.linspace(0, .5, 9), np.linspace(0, .3, 5), col=big(uc, (5, 9, 3)), flip=fl); m.grid(Lw, 'skin', np.linspace(0, .5, 9), np.linspace(0, .3, 5), col=big(lc, (5, 9, 3)), flip=not fl)
            if F['liner'] >= .9:                                                 # lashes, a small wing at the outer corner
                e1, e2 = S(1.13, eu - .02), S(1.36, eu + .10); k = slice(3, 9); A = np.array([e1[k], e2[k]]); m.grid(A, 'flat', col=lin(F['browc']) * .7, flip=fl); m.grid(A - V(0, 0, .0008), 'flat', col=lin(F['browc']) * .5, flip=not fl)
            # the brow stands out a little
            bx = np.linspace(.0165, .0685, 7); bs = faces.SB + .010 + F['browa'] * .55 * (bx - .030) - 5.5 * np.maximum(0, bx - .050) ** 1.4; bw = .0145 * F['browt'] * np.array([.75, 1, 1, .95, .8, .55, .18]); rows = []
            for o, h in ((-1, -.001), (-.35, .0042), (.45, .0038), (1, -.001)):
                pts = []
                for x_, s_, w2 in zip(bx, bs, bw): s2 = s_ + o * w2; w3 = faces.W(s2)[0] * F['wide']; y = -faces.Fd(s2)[0] * (1 - min(.999, (x_ / w3)) ** 2.25) ** (1 / 2.25) - faces.sculpt(x_, s2, F); pts.append((sd * x_, y - h * (1 + .35 * F['age']), CHIN + s2 * HH * F['long'] - (F['long'] - 1) * HH * .5))
                rows.append(pts)
            m.grid(np.array(rows), 'hair', np.linspace(0, .5, 7), np.linspace(0, .2, 4), col=ink('hair', F['browc']) * 1.15, flip=fl)
            if ears: ear(m, F, sd, sc)
    return m
def ear(m, F, sd, sc):
    w = faces.W(.44)[0] * F['wide']; c = V(sd * (w - .004), .012, CHIN + .415 * HH)
    with m.at(c, rz(sd * -13) @ rx(-8), (sd * .86, .9, .9)):                              # x = out of the head, y = backwards
        a = np.radians(np.linspace(-62, 232, 11)); rim = np.array([V(.010 + .008 * max(0, math.sin(q + .5)), .020 - .019 * math.cos(q) * (1 if math.sin(q) > 0 else .72), .012 + .033 * math.sin(q) * (1 if math.sin(q) > 0 else 1.05)) for q in a]); m.tube(rim, [.0048] + [.0062] * 8 + [.0066, .0060], 'skin', n=5, rep=(.3, .6), col=sc * (1.0, .93, .92), up=(1, 0, 0))
        cen = V(-.002, .016, .006); R1 = np.vstack([rim, ]); n0 = m.pts(np.vstack([R1, cen]), np.vstack([np.tile(sc * (.95, .80, .78), (11, 1)), sc * (.60, .42, .40)]))
        for i in range(11): j = (i + 1) % 11; m.face([n0 + i, n0 + j, n0 + 11][::1], [m.uvat('skin', .2, .2), m.uvat('skin', .4, .2), m.uvat('skin', .3, .4)]); m.face([n0 + j, n0 + i, n0 + 11], [m.uvat('skin', .2, .2), m.uvat('skin', .4, .2), m.uvat('skin', .3, .4)])
        m.ball((.006, .004, -.004), (.005, .007, .008), 'skin', 5, 4, col=sc * (.97, .88, .87))
