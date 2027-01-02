"""Pack `snow`: the open country of act 3: the Cold Stair, the Glass Lake and the King's Road with the castle outworks. Ids start with snow-. Fronts look south (-y), feet at z = 0.
Cliff pieces: 4 m long, 4 m high; the high ground lies behind them (+y) at z = 4, the rock looks to the front. Outworks: wall pieces 4 m long along x, the gatehouse fills 12 m."""
from snow_kit import *
import world_crypt as C
import world_graves as G
def soft_(m, s=.9, **k): m.soft = s; return info(m, **k)

# ---------------------------------------------------------------- pines
def pine(k):
    """1 tall and full, 2 slim, 3 bare (lightning, old age), 4 fallen over the way."""
    def fn():
        m = Model(f'pine-{k}', 50); m.minao = .5; g = np.random.default_rng(70 + k); H = (10.5, 8.6, 8.8, 9.0)[k - 1]; r = (.34, .25, .34, .30)[k - 1]; lean = ((.25, .1), (-.2, .15), (.5, -.1), (0, 0))[k - 1]
        ax = lambda z: V(lean[0] * (z / H) ** 1.6, lean[1] * (z / H) ** 1.6, z)
        if k in (1, 2):
            trunk(m, [tuple(ax(z)) for z in (0, 1.2, H * .5, H * .96)], [r * 1.15, r * .88, r * .5, .05], 'bark', roots=5, n=7, spread=1.9, rise=.5); n = (8, 7)[k - 1]; R0 = (3.0, 2.05)[k - 1]; z0 = (1.9, 1.5)[k - 1]
            for i in range(n): t = i / (n - 1); z = z0 + (H - .25 - z0) * (t ** .88); R = R0 * (1 - t) ** .85 + .42; h = (H - z0) / n * (1.55 - .35 * t); c = ax(min(H, z + h * .75)); tier(m, tuple(c), R, h, n=8 if t < .5 else 6 if t < .9 else 5, droop=.26)
            drift(m, .1, -.1, r * 4.6, .32, n=9); return soft_(m, 2.2, footprint=[.9, .9])
        if k == 3:
            trunk(m, [tuple(ax(z)) for z in (0, 1.2, H * .55, H * .9)], [r * 1.2, r * .9, r * .55, .10], 'deadbark', roots=5, n=7, spread=1.9, rise=.5); t = ax(H * .9); m.loft([(*t, .10), (*(t + V(.04, 0, .5)), .04), (*(t + V(.02, .03, .85)), 0)], 'deadbark', n=5, caps=(False, False))
            for i in range(19):
                z = 1.9 + (H - 2.9) * (i / 18) ** .95; a = i * 2.4 + g.uniform(-.3, .3); L = (2.15 * (1 - (z / H) ** 1.5) + .35) * g.uniform(.55, 1.15); d = V(math.cos(a), math.sin(a), 0); p = ax(z); q = p + d * L * .55 + V(0, 0, -.06 * L); e = p + d * L + V(0, 0, -.30 * L); m.tube([p, q, e], [.070 * (1.3 - z / H), .045 * (1.3 - z / H), .008], 'deadbark', n=4, caps=(False, False))
                if L > .8: ridge(m, tuple(p + d * .12 + V(0, 0, .03)), tuple(q + V(0, 0, .02)), .13, .10); s = V(-d[1], d[0], 0); [m.tube([p + (q - p) * f, p + (q - p) * f + (d * .5 + s * o) * L * .30 + V(0, 0, -.08)], [.022, .005], 'deadbark', n=3, caps=(False, False)) for f, o in ((.7, 1), (.95, -1))]
                elif i % 3 == 0: tier(m, tuple(p), .55, .4, 4, .3)
            tier(m, tuple(ax(H * .80)), .95, .7, 5, .3); drift(m, .1, -.1, 1.25, .30, n=9); return soft_(m, 2., footprint=[.9, .9])
        # the fallen one lies along x, its root plate at -x
        with m.at((-3.6, 0, .78), ry(83)):
            m.tube([(0, 0, 0), (0, 0, 3), (0, 0, 6.4), (0, 0, 8.3)], [r, r * .85, r * .45, .03], 'bark', n=7, caps=(True, False), capt='mud')
            for i in range(6): t = i / 5; z = 2.7 + 5.2 * t; tier(m, (0, 0, z + .7), 1.5 * (1 - t) + .38, 1.25 - .3 * t, 7 if t < .6 else 5, droop=.10)
            for i in range(9): a = i * 2.4; d = V(math.cos(a), math.sin(a), 0); m.tube([(0, 0, .15), tuple(d * .75 + V(0, 0, -.12)), tuple(d * g.uniform(1.0, 1.45) + V(0, 0, -.35 * (i % 3)))], [.15, .09, .015], 'bark', n=4, caps=(False, False))
            m.loft([(0, 0, -.18, .50), (0, 0, .05, .85), (0, 0, .22, .45)], 'mud', n=8)
        for i, p in enumerate(m.v): m.v[i] = V(p[0], p[1], max(p[2], -.05 + .0))
        for x0, x1 in ((-3.3, -2.2), (-2.1, -1.1)): ridge(m, (x0, 0, 1.06 - .11 * (x0 + 3.6)), (x1, 0, 1.06 - .11 * (x1 + 3.6)), .42, .16)
        drift(m, -3.9, .2, 1.2, .35, .8, 1.4); [drift(m, x, y, r_, .30) for x, y, r_ in ((-.4, -1.35, 1.0), (1.6, 1.1, 1.1), (3.4, -.4, .8))]; return soft_(m, 1.6, footprint=[8.6, 2.2], blocks=[[-4.4, -1.1, -3.2, 1.1], [-3.2, -.45, .2, .45], [-.3, -1.2, 2.8, 1.2]])
    return fn

# ---------------------------------------------------------------- rocks and ice
def boulder_(k):
    def fn():
        m = Model(f'boulder-{k}', 46); L = {1: [(0, 0, .85, 1.0, .85), (.75, -.35, .36, 1, .8)], 2: [(0, 0, 1.25, 1.15, .95), (-1.15, -.4, .55, 1, .8), (1.0, -.7, .35, 1.1, .7)], 3: [(0, 0, .55, 1.3, .7), (-.55, .2, .30, 1, .8)], 4: [(-.2, .1, 1.05, .8, 1.9), (.75, -.25, .6, 1, 1.1)]}[k]
        for x, y, r, sx, sz in L:
            f0 = len(m.f); boulder(m, (x, y, 0), r, 'rock', (sx, 1, sz), 9 if r > .5 else 7, rows=3 if r > .5 else 2, rough=.18); snowtop(m, f0, .05 + .07 * r, .5, r * sz * .5)
        q = L[0]; drift(m, q[0] + .3, q[1] + .15, q[2] * 1.55, q[2] * .28, 1.1, .95, 9); b = max(.9, q[2] * 2 * q[3]); return soft_(m, 1.0, footprint=[round(b, 1), round(q[2] * 1.9, 1)])
    return fn
LV = [(.955, .02, 0), (.86, .14, 0), (.74, .09, 0), (.60, .20, 0), (.575, .22, 1), (.37, .20, 1), (.20, .32, 1), (.175, .34, 2), (.0, .42, 2)]   # height, how far out, number of ledges above it
def cliff(kind, seed=0, mat='strata'):
    """straight: the high ground (z = 4) is on the +y half, rock looks to -y. out: high only in the +x +y quarter. in: low only in the -x -y quarter. end: like straight, runs out to nothing at -x; end-r: at +x."""
    def fn():
        m = Model(f'cliff-{kind}-{seed}-{mat}', 44); g = m.rng; ice = mat == 'ice'; A = np.linspace(0, math.pi / 2, 7); run = kind in ('straight', 'end', 'end-r')
        if run: P = [V(x, 0) for x in (-2, -1.4, -.7, 0, .75, 1.4, 2)]; N_ = [V(0, -1)] * 7
        elif kind == 'out': P = [V(0, 2), V(0, 1.45)] + [V(.9 - .9 * math.cos(a), .9 - .9 * math.sin(a)) for a in A] + [V(1.45, 0), V(2, 0)]; N_ = [V(-1, 0)] * 2 + [V(-math.cos(a), -math.sin(a)) for a in A] + [V(0, -1)] * 2
        else: P = [V(-2, 0), V(-1.45, 0)] + [V(-.9 + .9 * math.sin(a), -.9 + .9 * math.cos(a)) for a in A] + [V(0, -1.45), V(0, -2)]; N_ = [V(0, -1)] * 2 + [V(-math.sin(a), -math.cos(a)) for a in A] + [V(-1, 0)] * 2
        n = len(P); S = [0]
        for a, b in zip(P, P[1:]): S.append(S[-1] + max(.3, np.linalg.norm(b - a)))
        mid_ = S[-1] / 2; S = [abs(s - mid_) / mid_ for s in S]                # the picture is mirrored in the middle, so every end shows the same column of it
        fall = lambda x: min(1, max(0., (x + 2) / 3.0)) ** .75; hh = [CH * (fall(p[0]) if kind == 'end' else fall(-p[0]) if kind == 'end-r' else 1) for p in P]
        ends = lambda i: i in (0, n - 1); K = [0 if ends(i) else g.uniform(-.14, .24) * (.5 if kind == 'in' else 1) for i in range(n)]; L1 = [.30 if ends(i) else g.choice([.04, .22, .48, .62]) * (.6 if kind == 'in' else 1) for i in range(n)]; L2 = [.32 if ends(i) else g.choice([.06, .30, .55]) * (.6 if kind == 'in' else 1) for i in range(n)]; DZ = [[0, 0] if ends(i) else list(g.uniform(-.09, .09, 2)) for i in range(n)]; GR = []
        for j, (z, o, lev) in enumerate(LV):
            row_ = []
            for i in range(n):
                jit = 0 if ends(i) or j == 0 else g.uniform(-.06, .07); dz = 0 if j in (0, 8) else DZ[i][0] if j < 6 else DZ[i][1]; out = o + (K[i] * min(1, j / 3)) + (L1[i] if lev > 0 else 0) + (L2[i] if lev > 1 else 0) + jit; q = P[i] + N_[i] * out * min(1, hh[i] / CH * 1.5); row_.append(m.pt((*q, max(-.06, hh[i] * (z + dz) - (.06 if j == 8 else 0)))))
            GR.append(row_)
        for j in range(8):
            led = j in (3, 6)
            for i in range(n - 1):
                if hh[i] < .05 and hh[i + 1] < .05: continue
                q = [GR[j + 1][i], GR[j + 1][i + 1], GR[j][i + 1], GR[j][i]]
                if led: t = 'snow'; U = [(.1 + .12 * i, .1), (.22 + .12 * i, .1), (.22 + .12 * i, .4), (.1 + .12 * i, .4)]
                else:
                    t = mat; s0, s1 = S[i], S[i + 1]; z0, z1 = LV[j][0] * CH / 2, LV[j + 1][0] * CH / 2; t0, t1 = z0 % 1, z1 % 1; t0 = t0 if t0 > t1 else 1; U = [(s0, t1), (s1, t1), (s1, t0), (s0, t0)]
                k = 1.10 - .045 * j + .07 * (i % 2)
                with tinted(**({} if led else {t: (k * .92, k * .97, k * 1.06)})):
                    for f in (((0, 1, 2), (0, 2, 3)) if (i + j) % 2 else ((0, 1, 3), (1, 2, 3))): m.face([q[c] for c in f], [m.uvp(t, *U[c]) for c in f])
        # the snow on top: level with the high ground at the back, a cushion at the edge, a blue underside
        put = lambda off, dz, wob=0., dw=0.: [m.pt((*(p + o * (off + (0 if ends(i) else g.uniform(-wob, wob) * (.3 if i in (1, n - 2) else 1))) * min(1, h / CH * 1.6)), max(-.05, h + (dz + (0 if ends(i) else g.uniform(-dw, dw))) * min(1, h / 1.5)))) for i, (p, o, h) in enumerate(zip(P, N_, hh))]
        back, mid, top, lip, under = put(-.85 if kind == 'out' else -1.2, 0), put(-.5, .05), put(-.05, .09, .03, .03), put(.24, -.02, .09, .03), put(.06, -.26, .0, .08)
        for i in range(n - 1):
            if hh[i] < .05 and hh[i + 1] < .05: continue
            for R0, R1, t0, t1, tl in ((mid, back, .5, 1, 'snow'), (top, mid, .2, .5, 'snow'), (lip, top, .0, .2, 'snow'), (under, lip, .2, .5, 'snowblue')): s0, s1 = S[i], S[i + 1]; m.face([R0[i], R0[i + 1], R1[i + 1], R1[i]], [m.uvp(tl, *u) for u in ((s0, t0), (s1, t0), (s1, t1), (s0, t1))])
        for i in range(1, n - 2):
            if hh[i] > 2.5 and hh[i + 1] > 2.5 and g.random() < (.9 if ice else .45): a, b = (P[q] + N_[q] * .16 for q in (i, i + 1)); icicles(m, (*a, hh[i] - .10), (*b, hh[i + 1] - .10), 5, 1.1 if ice else .7, .05)
        for i in range(1, n - 1):
            if hh[i] < 1.4: continue
            o = .42 + K[i] + L1[i] + L2[i]
            if i % 3 == 1: q = P[i] + N_[i] * (o + .34); boulder(m, (*q, .10), g.uniform(.36, .50), 'rock', n=7, rows=2)
        def bank(i):                                                 # snow blown against the foot of the rock
            e = ends(i); q = 1 if e else g.uniform(.75, 1.3); k = min(1, hh[i] / 2.); o = .42 + K[i] + (.62 if e else L1[i] + L2[i]); return [m.pt((*(P[i] + N_[i] * u), z)) for u, z in ((o - .12, .44 * q * k), (o + .28 * q * k, .24 * q * k), (o + .80 * q * k, -.03))]
        R_ = [bank(i) for i in range(n)]
        for i in range(n - 1):
            for j in (0, 1): m.face([R_[i][j + 1], R_[i + 1][j + 1], R_[i + 1][j], R_[i][j]], [m.uvp('snow', *u) for u in ((S[i], .2 - .2 * j), (S[i + 1], .2 - .2 * j), (S[i + 1], .4 - .2 * j), (S[i], .4 - .2 * j))])
        if ice and seed:                                            # a brook that froze as it fell
            for x, w, y in ((-.55, .34, .55), (.0, .46, .70), (.55, .36, .52), (.95, .22, .44), (-.98, .20, .42)):
                with tinted(icewhite=(.86, .95, 1.0)): m.loft([(x * 1.25, -y - .55, -.03, w * 1.7, w * 1.3), (x * 1.15, -y - .42, .35, w * 1.15, w), (x * 1.05, -y - .18, 1.5, w * .85, w * .8), (x, -y + .05, 2.7, w * .95, w * .8), (x * .95, -y + .25, 3.75, w * 1.05, w * .8), (x * .9, -y + .60, 4.08, w * .9, w * .7)], 'icewhite', n=7, caps=(False, True), capt='ice', wrap=1)
            m.loft([(0, -1.35, -.02, 1.7, 1.0), (0, -1.35, .03, 1.6, .9)], 'icewhite', n=12, caps=(False, True))
        B = [[-2, -.7, 2, .5]] if run else [[-.7, -.7, 2, .5], [-.7, -.7, .5, 2]] if kind == 'out' else [[-2, -.7, .5, .5], [-.7, -2, .5, .5]]
        if kind == 'end': B = [[-1.3, -.6, 2, .5]]
        if kind == 'end-r': B = [[-2, -.6, 1.3, .5]]
        return soft_(m, 1.4, footprint=[4, 1.2] if run else [4, 4], blocks=B, cell=TILE4, ground=CH)
    return fn
def cliffstairs():
    """A flight of 16 steps hewn through the cliff, walked from the front (y = -4.4, z = 0) up to the high ground (y = 0, z = 4); stands in a row of straight pieces."""
    m = Model('cliff-stairs', 44); m.minao = .6; g = m.rng; n = 16; y0 = -4.4; run = -y0 / n; W = 1.25
    for i in range(n):
        a = y0 + i * run; z = (i + 1) * CH / n; cut = [-W - .05, *(np.array([-.42, .42]) + g.uniform(-.22, .22, 2)), W + .05]
        for x0, x1 in zip(cut, cut[1:]):
            k = g.uniform(.95, 1.3)
            with tinted(cstone=(k, k, k * 1.04), pale=(k * .8, k * .82, k * .86)): m.box((x1 - x0 - .012, run + .04, .28), 'cstone', ((x0 + x1) / 2, a + run / 2 + .02, z - .14 - g.uniform(0, .006)), faces='yZ', top='pale')
        for s in (-1, 1):                                           # snow lies in the corners of the steps, where nobody treads
            w = g.uniform(.22, .62); m.sheet([(s * (W + .05), a + .02, z + .012), (s * (W + .05) - s * w * .7, a + .07, z + .012), (s * (W + .05) - s * w, a + run, z + .05), (s * (W + .05), a + run, z + .13)][::s], 'snow', two=True)
    [m.face([m.pt(p) for p in ((x0, -.02, CH - .005), (x1, -.02, CH - .005), (x1, 1.2, CH), (x0, 1.2, CH))], [m.uvp('snow', *u) for u in ((abs(x0) / 2, .2), (abs(x1) / 2, .2), (abs(x1) / 2, 1), (abs(x0) / 2, 1))]) for x0, x1 in ((-W - .05, 0), (0, W + .05))]; top = lambda y: min(CH, max(0, (y - y0) / -y0 * CH)) + (.62 if y < -.4 else .0) - (.62 * (1 - max(0, -y / 1.3)) if -1.3 < y < -.4 else 0)
    Y = [y0 - .45, -3.7, -2.85, -2.0, -1.2, -.45, 0]
    for s in (-1, 1):
        xi = [W + g.uniform(-.05, .08) for _ in Y]; xo = [2.0 if y > -1.3 else 2.0 + g.uniform(-.10, .10) for y in Y]; xo[0] = 1.75; h = [max(.25, top(y)) + (g.uniform(-.14, .16) if 0 < i < 5 else 0) for i, y in enumerate(Y)]; h[-1] = CH + .06
        for i in range(6):
            a, b = Y[i], Y[i + 1]; f = lambda x, y, z: (s * x, y, z)
            for r in range(3):                                     # both sides of the arm in beds, like the cliff
                c, d = r / 3, (r + 1) / 3; k = .86 + .09 * r
                with tinted(strata=(k * .92, k * .97, k * 1.06)):
                    q = [f(xi[i], a, h[i] * c - .03), f(xi[i + 1], b, h[i + 1] * c - .03), f(xi[i + 1], b, h[i + 1] * d), f(xi[i], a, h[i] * d)]; m.sheet(q if s < 0 else [q[1], q[0], q[3], q[2]], 'strata'); q = [f(xo[i], a, h[i] * c - .03), f(xo[i + 1], b, h[i + 1] * c - .03), f(xo[i + 1], b, h[i + 1] * d), f(xo[i], a, h[i] * d)]; m.sheet(q if s > 0 else [q[1], q[0], q[3], q[2]], 'strata')
            xm = lambda j: (xi[j] + xo[j]) / 2; bump = .12 if i < 5 else .03
            A = [f(xi[i] - .07, a, h[i] - .02), f(xi[i + 1] - .07, b, h[i + 1] - .02), f(xm(i + 1), b, h[i + 1] + (.12 if i < 5 else .0)), f(xm(i), a, h[i] + .12), f(xo[i + 1] + (.07 if i < 5 else 0), b, h[i + 1] - .02), f(xo[i] + .07, a, h[i] - .02)]; q = [A[0], A[1], A[2], A[3]]; m.sheet(q if s < 0 else q[::-1], 'snow'); q = [A[3], A[2], A[4], A[5]]; m.sheet(q if s < 0 else q[::-1], 'snow')
        q = [(s * xi[0], Y[0], -.03), (s * xo[0], Y[0], -.03), (s * xo[0], Y[0], h[0]), (s * xi[0], Y[0], h[0])]; m.sheet(q if s > 0 else [q[1], q[0], q[3], q[2]], 'strata'); q = [(s * 1.18, 0, CH), (s * 2.0, 0, CH + .06), (s * 2.0, 1.2, CH), (s * 1.18, 1.2, CH)]; U = [m.uvp('snow', *u) for u in ((.6, .2), (1, .2), (1, 1), (.6, 1))]; I = [m.pt(p) for p in q]; m.face(I if s > 0 else I[::-1], U if s > 0 else U[::-1]); drift(m, s * 1.8, y0 - .5, .8, .42); boulder(m, (s * 2.1, y0 + .5, 0), .38, 'rock', n=7, rows=2)
    return soft_(m, 1.2, solid=False, footprint=[4, 6], blocks=[[-2.1, -4.9, -1.2, .2], [1.2, -4.9, 2.1, .2]], cell=TILE4, ground=CH, ramp=[y0, 0, 0, CH])
def icicle_row():
    """Two metres of icicles; the line they hang from is z = 0. For ledges, eaves, arches."""
    m = Model('icicles', 30); m.loose = True; m.minao = .7; icicles(m, (-1, 0, 0), (1, 0, 0), 15, .75, .05); icicles(m, (-.9, .07, 0), (.9, .07, 0), 9, .40, .04); return info(m, solid=False, footprint=[2, .2], hang=True)
def drift_(k):
    """A drift with a crest: a long slope on the windward side (-x), a short steep one to the lee."""
    def fn():
        m = Model(f'drift-{k}', 70); A, B, H, c = ((1.5, .9, .42, .1), (2.3, 1.2, .62, -.2), (3.2, 1.5, .85, .3))[k - 1]; X = np.linspace(-A, A, 9); Y = np.linspace(-B, B, 6); g = m.rng; ph = g.uniform(0, 6)
        def f(x, y):
            v = y / B; u = x / A - .22 * math.sin(v * 2 + ph) * .8; top = .30; q = (u + 1) / (top + 1) if u < top else (1 - u) / (1 - top); q = max(0, min(1, q)); e = max(0, 1 - v * v); return H * (q * q * (3 - 2 * q)) * e ** .8 - .04
        I = [[m.pt((x * (1 - .38 * (y / B) ** 2), y * (1 - .25 * (x / A) ** 2), f(x, y))) for y in Y] for x in X]
        for i in range(8):
            for j in range(5):
                q = [I[i][j], I[i + 1][j], I[i + 1][j + 1], I[i][j + 1]]; zs = [m.v[a][2] for a in q]
                if max(zs) < -.03: continue
                t = 'snow'; kk = (X[i] / A - .05) * 1.4; S = max(3.4, A * 2.1); kk = max(0, min(.5, kk)); m.TINT = {'snow': (1 - .62 * kk, 1 - .36 * kk, 1 - .05 * kk)}; U = [m.uvp(t, .5 + m.v[a][0] / S, .5 + m.v[a][1] / S) for a in q]; [m.face([q[a] for a in T], [U[a] for a in T]) for T in (((0, 1, 2), (0, 2, 3)) if (i + j) % 2 else ((0, 1, 3), (1, 2, 3)))]
        m.TINT = {}; m.minao = .7; return soft_(m, .6, solid=False, footprint=[round(A * 1.8, 1), round(B * 1.6, 1)])
    return fn
def icespike(k):
    def fn():
        m = Model(f'ice-spike-{k}', 26); g = m.rng; L = {1: [(0, 0, 1.5, .26, 8, 40), (.34, .1, .9, .18, 24, 10), (-.28, .16, .75, .16, 22, 170), (.05, -.3, .6, .14, 26, 270)], 2: [(0, 0, 2.6, .40, 5, 100), (.55, .05, 1.7, .28, 17, 5), (-.5, .15, 1.45, .26, 19, 165), (.1, -.45, 1.1, .22, 24, 285), (-.35, -.4, .7, .15, 32, 230)], 3: [(0, 0, 1.0, .20, 30, 10), (.3, 0, .8, .16, 42, 0), (-.25, .1, .9, .17, 38, 180), (0, .25, .7, .14, 42, 90), (.02, -.25, .75, .14, 44, 268), (.2, .18, .6, .12, 50, 45), (-.2, -.2, .55, .12, 52, 225)]}[k]
        for i, (x, y, h, r, tilt, a) in enumerate(L):
            with m.at((x, y, -.06), rz(a) @ ry(tilt)):
                q = g.uniform(.85, 1.1)
                with tinted(icewhite=(.66 * q, .84 * q, q), icicle=(.92, 1, 1)): m.loft([(0, 0, 0, r), (0, 0, h * .38, r * .86), (r * .15, 0, h * .78, r * .42)], 'icewhite', n=5, caps=(False, False)); m.loft([(r * .15, 0, h * .78, r * .42), (r * .2, 0, h, 0)], 'icicle', n=5, caps=(False, False))
        [drift(m, x * 1.5, y * 1.6, .36 + .12 * k, .16, n=7) for x, y, *_ in L[:3]]; w = (1.0, 1.7, 1.3)[k - 1]; return soft_(m, .8, footprint=[w, w * .9])
    return fn
def iceplate():
    """A place where the lake has broken: black water, a dozen plates pushed over each other. Lies flat on the ice."""
    m = Model('ice-plate', 40); m.sunk = True; n = 11; g = m.rng; O = [(math.cos(TAU * i / n) * 1.55 * g.uniform(.86, 1.12), math.sin(TAU * i / n) * 1.45 * g.uniform(.86, 1.12)) for i in range(n)]
    m.face([m.pt((x, y, .012)) for x, y in O], [m.uvp('icedeep', .5 + x / 3.8, .5 + y / 3.8) for x, y in O])
    for i in range(n):                                             # the rim: a raised white edge
        (a, b), (c, d) = O[i], O[(i + 1) % n]; q = 1.13; m.sheet([(a * q, b * q, .004), (c * q, d * q, .004), (c, d, .05), (a, b, .05)], 'frost'); m.sheet([(a, b, .05), (c, d, .05), (c * .97, d * .97, .013), (a * .97, b * .97, .013)], 'ice')
    for x, y, r, tx, ty, a in ((-.62, -.45, .62, 9, 6, 10), (.58, -.62, .55, -12, 8, 50), (.72, .48, .60, 7, -14, 120), (-.30, .70, .58, -10, -7, 200), (.06, .02, .46, 16, 5, 300), (-1.02, .22, .34, -18, 10, 30), (.1, -1.02, .32, 20, -6, 80)):
        k = 6; P = [(math.cos(TAU * i / k) * r * g.uniform(.78, 1.15), math.sin(TAU * i / k) * r * g.uniform(.78, 1.15)) for i in range(k)]
        with m.at((x, y, .07 + .16 * r), rz(a) @ rx(tx) @ ry(ty)): T = [m.pt((p, q, .05)) for p, q in P]; B = [m.pt((p * .96, q * .96, -.10)) for p, q in P]; m.face(T, [m.uvp('icewhite', .5 + p / 1.7, .5 + q / 1.7) for p, q in P]); [m.face([B[i], B[(i + 1) % k], T[(i + 1) % k], T[i]], [m.uvp('ice', *u) for u in ((0, 0), (.4, 0), (.4, .15), (0, .15))]) for i in range(k)]
    return soft_(m, .5, solid=False, footprint=[3.2, 3.0], water=0)
def soldier(k):
    """One of the army under the lake, seen through the ice. Flat: lay it on any ice at z = 0; his head is at +y."""
    def fn():
        m = Model(f'ice-soldier-{k}', 40); m.sunk = True; m.minao = .9; w, h, z = .60, 1.20, .010; g = m.rng
        n = 18; O = [V(math.cos(TAU * i / n) * w * (1 if i % 9 == 0 else g.uniform(.82, 1)), math.sin(TAU * i / n) * h * g.uniform(.90, 1)) for i in range(n)]; O = [V(math.copysign(abs(x / w) ** .72 * w, x), math.copysign(abs(y / h) ** .86 * h, y)) if abs(y) > .01 else V(x, 0) for x, y in O]   # an opening in the white ice, as crooked as a melt hole
        for t, half, y0 in (('a', O[:10], 0), ('b', O[9:] + O[:1], -h)): m.face([m.pt((*p, z)) for p in half], [m.uvp(f'frozen_{k}{t}', (p[0] + w) / (2 * w), (p[1] - y0) / h) for p in half])
        ring = lambda q, d, z_: [m.pt((*(p * q + norm(p) * d * g.uniform(.5, 1.3)), z_)) for p in O]; I = [m.pt((*p, z)) for p in O]; A_ = ring(1, .10, .008); B_ = [m.pt((*(p * 1. + norm(p) * (g.uniform(.45, .62) if i % 3 == 0 else g.uniform(.16, .30))), .002)) for i, p in enumerate(O)]
        for i in range(n):
            j = (i + 1) % n
            for R0, R1, tl, tt in ((A_, I, 'icedeep', (1.25, 1.25, 1.2)), (B_, A_, 'ice', (.62, .70, .78))):
                with tinted(**{tl: tt}): m.face([R0[i], R0[j], R1[j], R1[i]], [m.uvp(tl, .5 + m.v[q][0] / 2.6, .5 + m.v[q][1] / 3.4) for q in (R0[i], R0[j], R1[j], R1[i])])
        for i in range(7):                                          # cracks run out from it
            a = TAU * i / 7 + g.uniform(-.3, .3); p = V(math.cos(a) * w * .95, math.sin(a) * h * .95); d = V(math.cos(a + g.uniform(-.5, .5)), math.sin(a + g.uniform(-.5, .5))); s = V(-d[1], d[0]) * .022; q = p + d * g.uniform(.5, .8); e = q + (d + s * g.uniform(-18, 18)) * g.uniform(.3, .6); m.face([m.pt((*v, .016)) for v in (p - s, q - s * .6, q + s * .6, p + s)], [m.uvp('icewhite', *u) for u in ((0, 0), (.4, 0), (.4, .05), (0, .05))]); m.face([m.pt((*v, .016)) for v in (q - s * .6, e, q + s * .6)], [m.uvp('icewhite', *u) for u in ((0, 0), (.4, .02), (0, .05))])
        return soft_(m, .2, solid=False, footprint=[1.8, 3.0])
    return fn
def icehole():
    """A hole cut for fishing: a rim of chopped ice, black water, a rod on a forked stick, a bucket."""
    m = Model('ice-hole', 45); m.sunk = True; m.loft([(0, 0, .0, .78), (0, 0, .10, .66), (0, 0, .11, .56), (0, 0, .015, .50)], 'icewhite', n=11, caps=(False, False), wrap=2); m.loft([(0, 0, .012, .52), (0, 0, .016, .50)], 'icedeep', n=11, caps=(False, True)); g = m.rng
    for i in range(9): a = i * 2.4; boulder(m, (math.cos(a) * .80, math.sin(a) * .76, 0), g.uniform(.07, .15), 'icewhite', n=5, rows=1)
    m.tube([(.95, -.1, 0), (.84, -.08, .42)], .02, 'bark', n=4); m.tube([(1.55, -.2, .12), (.84, -.08, .44), (.12, .02, .92)], [.022, .016, .006], 'bark', n=4); m.tube([(.12, .02, .92), (.05, .02, .02)], .004, 'void', n=3, caps=(False, False)); m.loft([(-1.05, .35, 0, .13), (-1.05, .35, .28, .17)], 'staves', n=9, capt='icedeep'); m.loft([(-.95, -.35, .04, .03), (-.80, -.35, .05, .05), (-.60, -.36, .05, .02), (-.52, -.36, .05, .06, .01)], 'iron', n=5, auto=True); return soft_(m, .5, solid=True, footprint=[1.5, 1.4], blocks=[[-.7, -.65, .7, .65]], water=0)

# ---------------------------------------------------------------- small growth
def bush(k):
    """A thorn bush in a shell of ice."""
    def fn():
        m = Model(f'bush-{k}', 50); g = np.random.default_rng(20 + k); tips = []; m.minao = .6
        for i in range(3 + (k == 1)): a = i * 2.4; branchy(m, V(math.cos(a) * .06, math.sin(a) * .06, 0), V(math.cos(a) * .75, math.sin(a) * .75, 1.1), (.48, .62)[k - 1], .030, 2, 'frost' if i % 3 == 0 else 'deadbark', g, .02, tips)
        for i, t in enumerate(tips[:18]):
            if i % 3 == 0: m.ball(tuple(t), .035, 'icicle', n=4, rows=1)
        drift(m, 0, 0, .55 + .1 * k, .20); return soft_(m, .8, solid=False, footprint=[.9 + .2 * k, .9 + .2 * k])
    return fn
def tuft(k):
    def fn():
        m = Model(f'tuft-{k}', 60); m.minao = .7; blades(m, (0, 0), (.16, .24)[k - 1], (.42, .55)[k - 1], (9, 13)[k - 1], 'drygrass', .024, .55); drift(m, .03, .02, (.28, .40)[k - 1], .07, n=6); return soft_(m, .4, solid=False, footprint=[.5, .5])
    return fn

# ---------------------------------------------------------------- along the road
def milepost():
    """A stone with a crown and an iron ring, half drifted over."""
    m = Model('mile-post', 45); m.block((.62, .52, .18), 'gstone', bev=.05, rough=.015)
    with m.at((0, 0, .15), rx(-3) @ ry(4)): m.block((.44, .34, 1.35), 'gstone', bev=.06, taper=.88, rough=.012); m.block((.32, .03, .32), 'crownstone', (0, -.16, .82), .008, faces='xXyZz'); [m.box((.26 - .05 * i, .02, .035), 'void', (0, -.172, .62 - i * .11), faces='y') for i in range(3)]; cap(m, -.19, .19, -.15, .15, 1.35, .13)
    drift(m, .25, .25, .75, .34); drift(m, -.35, -.15, .4, .16); return soft_(m, .8, footprint=[.6, .5])
def shrine():
    """A wayside shrine of the pass: four timbers under a small snowed roof, a bronze bell, candles and ribbons on the altar stone."""
    m = Model('shrine', 45); m.block((2.1, 1.8, .22), 'gstone', bev=.06, rough=.012); X, Y, Z = .78, .62, 2.35
    for x in (-1, 1):
        for y in (-1, 1): m.beam((x * (X + .10), y * (Y + .08), .18), (x * X, y * Y, Z), .15, .15, 'beam'); m.block((.28, .28, .14), 'cstone', (x * (X + .10), y * (Y + .08), .20), .03)
    for y in (-1, 1): m.beam((-X - .25, y * Y, Z), (X + .25, y * Y, Z), .14, .18); m.box((1.1, .04, .26), 'knot', (0, y * (Y + .09), Z - .02), faces='yY', full=True)
    for x in (-1, 1): m.beam((x * X, -Y - .2, Z + .16), (x * X, Y + .2, Z + .16), .14, .14)
    roof(m, 0, 0, Z + .20, 1.8, 1.5, .95, 'shingle', 'x', over=.30, thick=.08, sag=.06, gwall='boardup', rows=1, deep=.20, nx=4, bare=.15); m.beam((-X, 0, Z + .05), (X, 0, Z + .05), .12, .14); m.tube([(0, 0, Z - .02), (0, 0, Z - .18)], .03, 'irondark', n=5)
    m.loft([(0, 0, Z - .72, .27), (0, 0, Z - .67, .29), (0, 0, Z - .50, .20), (0, 0, Z - .28, .16), (0, 0, Z - .18, .06)], 'bronze', n=10, caps=(True, True), capt='bronze'); m.tube([(0, 0, Z - .6), (0, 0, Z - .84)], [.02, .045], 'irondark', n=5); m.tube([(0, -.02, Z - .82), (.02, -.1, 1.35)], .010, 'rope', n=3)
    m.block((.95, .50, .58), 'cstone', (0, .22, .20), .05, rough=.01); cap(m, -.47, -.15, .05, .46, .78, .07)
    for x, y, h in ((.10, .10, .14), (.24, .16, .09), (.36, .07, .18), (.02, .22, .06)): candle(m, x, y, .78, h, .03)
    for x, t in ((-.55, 'flag_red'), (.5, 'flag_blue'), (-.2, 'flag_yellow')): hang(m, [[(x - .05, -Y - .1, Z - .1), (x + .05, -Y - .1, Z - .1)], [(x - .04, -Y - .14, Z - .45), (x + .06, -Y - .12, Z - .42)], [(x - .07, -Y - .10, Z - .80), (x + .0, -Y - .12, Z - .74)]], t)
    drift(m, -1.0, .6, .8, .4); drift(m, .95, .8, .7, .35); return soft_(m, 1., footprint=[2.1, 1.8], blocks=[[-1, -.75, -.72, -.5], [.72, -.75, 1, -.5], [-1, .0, 1, .9]], light=warm(.2, -.2, 1.2, 5))
def prayerflags():
    """Little flags on a line between two poles, 6 m apart."""
    m = Model('prayer-flags', 50); H = 2.9; g = m.rng
    for s in (-1, 1): m.tube([(s * 3, 0, -.02), (s * 3.05, 0, H)], [.07, .05], 'bark', n=6, caps=(False, True)); stones(m, [(s * 3 + .16, -.1, .16), (s * 3 - .15, .08, .15), (s * 3, .2, .13)]); drift(m, s * 3, .1, .5, .2); pad(m, s * 3.05, 0, H, .07, .07, 5); hang(m, [[(s * 3.05, -.02, H - .1), (s * 3.05 + .03, -.03, H - .5)], [(s * 3.05 - s * .25, -.14, H - .22), (s * 3.05 - s * .22, -.16, H - .55)], [(s * 3.05 - s * .5, -.1, H - .18), (s * 3.05 - s * .42, -.13, H - .4)]], 'flag_red' if s < 0 else 'flag_blue')
    f = lambda t: V(-3.05 + 6.1 * t, -.02, H - .08 - .62 * math.sin(math.pi * t)); [m.beam(tuple(f(i / 8)), tuple(f((i + 1) / 8)), .018, .018, 'rope', caps=False) for i in range(8)]
    for i in range(13):
        t = (i + .8) / 14; p = f(t); w = .13; L = g.uniform(.32, .42); b = g.uniform(.05, .22); tl = ('flag_red', 'c_linen', 'flag_blue', 'flag_yellow', 'c_green')[i % 5]; hang(m, [[tuple(p + V(-w, 0, 0)), tuple(p + V(w, 0, .0))], [tuple(p + V(-w * .96, -b * .5, -L * .55)), tuple(p + V(w * .98, -b * .6, -L * .5))], [tuple(p + V(-w * .85, -b, -L * g.uniform(.9, 1.05))), tuple(p + V(w * .9, -b * 1.2, -L * g.uniform(.85, 1)))]], tl)
    return soft_(m, .8, footprint=[6.3, .4], blocks=[[-3.2, -.2, -2.85, .2], [2.85, -.2, 3.2, .2]])
def ropebridge():
    """Four metres of hanging bridge along x, 2 m wide; the planks are at z = 0 and end at x = -2 and 2, where the next piece goes on."""
    m = Model('rope-bridge', 45); m.sunk = True; g = m.rng; n = 13; X = np.linspace(-2, 2, n + 1); dip = lambda x: -.05 * (1 - (x / 2) ** 2)
    for i in range(n):
        x = (X[i] + X[i + 1]) / 2; k = g.uniform(.82, 1.08)
        with m.at((x, 0, dip(x)), rx(g.uniform(-1.2, 1.2)) @ rz(g.uniform(-1.5, 1.5))), tinted(woodgrey=(k, k, k)):
            m.block((X[i + 1] - X[i] - .035, 1.86 + g.uniform(-.06, .06), .06), 'woodgrey', (0, 0, -.06), .010)
            if i % 4 == 1: m.block((.24, g.uniform(.5, .9), .05), 'snow', (0, g.choice([-.45, .5]), -.005), .035)
    for s in (-1, 1):
        L = [(x, s * .80, dip(x) - .09) for x in X[::2]] + [(2, s * .8, -.09)]; [m.beam(a, b, .055, .055, 'rope', caps=False) for a, b in zip(L, L[1:])]; H = lambda x: 1.05 - .10 * (1 - (x / 2) ** 2); Q = np.linspace(-2, 2, 7); [m.beam((a, s * 1.0, H(a)), (b, s * 1.0, H(b)), .06, .06, 'rope', caps=False) for a, b in zip(Q, Q[1:])]; [m.beam((a, s * .98, H(a) * .52), (b, s * .98, H(b) * .52), .035, .035, 'rope', caps=False) for a, b in zip(Q, Q[1:])]
        for a, b in zip(Q, Q[1:]): x = (a + b) / 2; m.beam((x, s * 1.0, H(x)), (x, s * .84, -.08), .028, .028, 'rope', caps=False)
        ridge(m, (Q[1], s * 1.0, H(Q[1]) + .02), (Q[2], s * 1.0, H(Q[2]) + .02), .08, .05); ridge(m, (Q[3], s * 1.0, H(Q[3]) + .02), (Q[5], s * 1.0, H(Q[5]) + .03), .08, .05); icicles(m, (-1.2, s * .8, -.10), (1.4, s * .8, -.10), 7, .35, .025)
    return soft_(m, .6, solid=False, footprint=[4, 2.1], blocks=[[-2, -1.1, 2, -.93], [-2, .93, 2, 1.1]], deck=0, cell=dict(on='tile', size=[4, 2]))
def bridgeposts():
    """The end of a rope bridge: two thick posts and the anchor ropes. The bridge goes on at x = 0 to the +x side; turn it round for the other end."""
    m = Model('rope-bridge-post', 45); m.sunk = True
    for s in (-1, 1):
        m.loft([(-.18, s * 1.05, -.3, .17), (-.20, s * 1.05, 1.5, .15), (-.20, s * 1.05, 1.62, .11)], 'bark', n=8, caps=(False, True), capt='rings'); pad(m, -.20, s * 1.05, 1.60, .15, .13, 6); [m.loft([(-.2, s * 1.05, z, .185), (-.2, s * 1.05, z + .05, .20), (-.2, s * 1.05, z + .10, .185)], 'rope', n=8, caps=(False, False)) for z in (.98, 1.08, .50)]
        m.beam((-.2, s * 1.05, 1.08), (0, s * 1.0, 1.05), .06, .06, 'rope', caps=False); m.beam((-.2, s * 1.05, .55), (0, s * .98, .546), .035, .035, 'rope', caps=False); m.beam((-.25, s * 1.08, 1.05), (-1.7, s * 1.35, .05), .05, .05, 'rope', caps=False); m.tube([(-1.62, s * 1.34, .32), (-1.78, s * 1.36, -.1)], .06, 'bark', n=5); drift(m, -.3, s * 1.25, .55, .28); stones(m, [(-1.5, s * 1.5, .22), (-1.95, s * 1.25, .17)])
    m.block((.30, 2.1, .12), 'wood', (-.14, 0, -.12), .02); return soft_(m, .7, solid=True, footprint=[2, 3], blocks=[[-.42, -1.25, .0, -.86], [-.42, .86, .0, 1.25]], deck=0)
def cairn(k):
    def fn():
        m = Model(f'cairn-{k}', 46); g = m.rng
        if k == 1: z = 0; [(boulder(m, (g.uniform(-.06, .06), g.uniform(-.06, .06), z), r, 'rock', (1.25, 1.1, .52), 8, rows=2), ) and None for z, r in ((0, .52), (.34, .44), (.62, .36), (.86, .28), (1.05, .20), (1.19, .13))]; pad(m, 0, 0, 1.33, .11, .07, 6); drift(m, .2, .15, .85, .28)
        else:
            stones(m, [(math.cos(i * 1.05) * .55, math.sin(i * 1.05) * .5, .34) for i in range(6)]); [boulder(m, (math.cos(i * 1.57) * .28, math.sin(i * 1.57) * .28, .36), .29, 'rock', n=7, rows=2) for i in range(4)]; boulder(m, (0, 0, .70), .27, 'rock', n=7, rows=2); m.tube([(.04, 0, .5), (.10, .02, 2.35)], [.04, .03], 'bark', n=5); hang(m, [[(.10, .0, 2.25), (.10, .0, 1.80)], [(.45, -.10, 2.18), (.43, -.12, 1.82)], [(.80, -.02, 2.20), (.66, -.06, 1.92)]], 'flag_red'); drift(m, -.2, .3, .95, .34); drift(m, 0, .02, .28, .12, z=.92); G.skull(m, .32, -.36, .55, .12, 20) if hasattr(G, 'skull') else skull(m, .32, -.36, .55, .12, 20)
        return soft_(m, .8, footprint=[1.1, 1.0])
    return fn
def campfire(lit=False):
    """A ring of stones in trodden snow, crossed logs, a kettle on three poles. The unlit and the lit one have the same foot."""
    def fn():
        m = Model('campfire', 45); m.sunk = True; m.loft([(0, 0, .002, 1.15), (0, 0, .012, .95)], 'dirtsnow', n=12, caps=(False, False)); m.loft([(0, 0, .012, .95), (0, 0, .016, .2)], 'mud', n=12, caps=(False, True)); campstones(m, .58, 10, .15)
        for i in range(5):
            a = TAU * i / 5 + .2; d = V(math.cos(a), math.sin(a)); m.tube([(d[0] * .50, d[1] * .50, .06), (d[0] * .05, d[1] * .05, .30)], [.065, .05], 'bark', n=6, caps=(True, True), capt='rings')
            if not lit and i % 2: ridge(m, (d[0] * .46, d[1] * .46, .11), (d[0] * .15, d[1] * .15, .29), .11, .05)
        m.loft([(0, 0, .01, .36), (0, 0, .09, .24)], 'coal' if lit else 'ash', n=8, caps=(False, True)); T = (0, 0, 1.72)
        for a in (.5, 2.6, 4.7): m.tube([(math.cos(a) * .98, math.sin(a) * .98, 0), (math.cos(a + 3.14) * .09, math.sin(a + 3.14) * .09, 1.86)], .028, 'bark', n=5)
        m.tube([T, (0, 0, 1.18)], .012, 'irondark', n=3); m.tube([(math.cos(t) * .17, 0, 1.0 + math.sin(t) * .17) for t in np.linspace(0, math.pi, 6)], .010, 'irondark', n=3); m.loft([(0, 0, .74, .10), (0, 0, .80, .18), (0, 0, .95, .19), (0, 0, 1.02, .15)], 'irondark', n=9, capt='void')
        if lit: flames(m, 0, 0, .12, .30, .68)
        else: pad(m, 0, .0, .10, .2, .05)
        log(m, (-1.55, -.85, .17), (-1.15, .75, .17), .17); ridge(m, (-1.55, -.7, .30), (-1.25, .5, .30), .22, .09); return soft_(m, .7, footprint=[1.3, 1.3], blocks=[[-.65, -.65, .65, .65], [-1.75, -.9, -1.0, .8]], **(dict(light=warm(0, 0, .8, 10, '#ff9d48')) if lit else dict(on='snow-campfire-lit')))
    return fn
def runner(m, x0, x1, y, up=.34, z=.05, t='wood'): m.tube([(x0, y, z), (x1 - .5, y, z), (x1 - .12, y, z + up * .45), (x1, y, z + up)], [.04, .045, .04, .03], t, n=5)
def sledge(k):
    """1: an army sledge tipped over, its load in the snow. 2: one with its bow through the ice, only ribs left."""
    def fn():
        m = Model(f'sledge-{k}', 45)
        if k == 1:
            with m.at((0, 0, .50), rz(14) @ rx(-38)):
                for s in (-1, 1): runner(m, -1.25, 1.55, s * .48, z=-.32); [m.beam((x, s * .48, -.30), (x, s * .44, .02), .07, .07, 'wood') for x in (-1.0, 0, .9)]
                planks(m, -1.3, 1.1, -.58, .58, .09, 7, 'boardsgrey'); [m.beam((-1.3, s * .58, .25), (1.1, s * .58, .25), .05, .05, 'wood') for s in (-1, 1)]; [m.beam((x, s * .58, .05), (x, s * .58, .28), .05, .05, 'wood') for x in (-1.25, -.1, 1.05) for s in (-1, 1)]; crate(m, -.55, .15, .09, .55, 6)
            crate(m, 1.0, -1.05, 0, .52, 30); sack(m, .25, -1.15, 0, .22); sack(m, -.35, -1.35, 0, .19); cap(m, .74, 1.26, -1.31, -.79, .52, .09); drift(m, .2, .75, 1.35, .48, 1.2, .7); drift(m, -1.2, -.6, .7, .28); m.loft([(-.9, -1.3, .05, .30), (-.9, -1.3, .10, .28)], 'wood', n=9) ; return soft_(m, .9, footprint=[3.1, 2.4], blocks=[[-1.5, -.8, 1.5, .9], [.7, -1.35, 1.3, -.75]])
        with m.at((0, 0, .30), rz(-20) @ ry(17)):
            for s in (-1, 1): runner(m, -1.7, 1.9, s * .55, .4, z=-.1); [m.tube([(x, s * .55, -.06), (x - .05, s * .72, .35), (x - .1, s * .66, .80 + .06 * i)], [.05, .05, .02], 'wood', n=5) for i, x in enumerate((-1.3, -.75, -.2, .35)) if (i, s) != (2, 1)]
            [m.beam((x, -.58, -.03), (x, .58, -.03), .08, .08, 'wood') for x in (-1.3, -.75, -.2, .35, .9)]; planks(m, -1.5, -.15, -.5, .5, .07, 4, 'boardsgrey', skip=(2,)); hang(m, [[(-1.45, -.68, .85), (-1.0, -.70, .9), (-.35, -.7, .88)], [(-1.5, -.85, .45), (-.95, -.88, .5), (-.4, -.86, .42)], [(-1.4, -.95, .1), (-.9, -1.0, .2), (-.5, -.9, .0)]], 'canvas')
        for x, y, r in ((1.5, -.4, .32), (1.75, .15, .38), (1.2, -.75, .25), (1.45, .45, .28)):
            with m.at((x, y, .10), rz(r * 400) @ rx(24)): m.block((r * 2, r * 1.5, .14), 'icewhite', bev=.03, rough=.05, side='ice')
        drift(m, -1.0, .6, 1.0, .5, 1.3, .7); drift(m, -.3, -.3, .55, .2); return soft_(m, .9, footprint=[3.6, 1.7])
    return fn
def tentwreck():
    """An army tent the storm has thrown down: one pole still stands, the cloth lies over the rest, full of snow."""
    m = Model('tent-wreck', 50); m.minao = .75; P = [[(-1.9, -1.1, .03), (-.8, -1.35, .05), (.5, -1.3, .04), (1.7, -1.0, .03)], [(-1.75, -.35, .35), (-.75, -.45, .85), (.5, -.5, .48), (1.6, -.3, .22)], [(-1.6, .25, .62), (-.72, .2, 1.95), (.55, .15, .75), (1.55, .3, .35)], [(-1.8, 1.0, .05), (-.7, 1.25, .30), (.6, 1.2, .25), (1.8, 1.05, .03)]]; hang(m, P[::-1], 'canvas')
    m.tube([(-.74, .18, 0), (-.70, .2, 2.25)], .05, 'bark', n=6); m.tube([(1.55, .3, .30), (.2, .95, .12), (-.4, 1.5, .05)], .045, 'bark', n=5); m.tube([(.9, -1.5, .05), (2.1, -.5, .35)], .04, 'bark', n=5)
    for a, b in (((-.7, .2, 2.05), (-2.6, -.8, 0)), ((-.7, .2, 2.05), (-.4, -2.1, 0)), ((-1.8, 1.0, .05), (-2.5, 1.6, 0))): m.beam(a, b, .022, .022, 'rope', caps=False); m.tube([(b[0], b[1], .22), (b[0] * 1.02, b[1] * 1.02, -.02)], .025, 'wood', n=4)
    drift(m, .9, .45, 1.1, .35, 1.1, .7, z=.28); drift(m, -1.6, 1.0, .9, .4); drift(m, 1.7, -.6, .7, .25); hang(m, [[(-.7, .18, 2.22), (-.7, .18, 1.9)], [(-.35, .1, 2.15), (-.38, .1, 1.95)], [(-.05, .15, 2.12), (-.15, .12, 2.0)]], 'c_blue'); barrel(m, -1.1, -1.75, 0, .26, .7); pad(m, -1.1, -1.75, .70, .24, .09); m.block((1.5, .6, .10), 'furdark', (1.0, -1.75, 0), .04, rough=.03); return soft_(m, .9, footprint=[3.7, 2.6])
def cart():
    """A supply cart frozen to the ground up to its axles, a banner pole still on it."""
    m = Model('cart', 45)
    with m.at((0, 0, .60), rz(-8) @ ry(-5)):
        G.cart_body(m, 1.25, 2.3, .48, 'boardsgrey'); m.beam((-.1, -.80, -.12), (-.1, .80, -.12), .11, .11, 'woodgrey'); [G.wheel(m, (-.1, s * .76, -.08), .56) for s in (-1, 1)]; [m.beam((1.1, s * .42, -.03), (2.7, s * .34, -.42), .08, .08, 'woodgrey') for s in (-1, 1)]; cap(m, -1.08, .1, -.50, .50, .25, .22, 0); crate(m, .60, .15, .0, .55, 12); cap(m, .34, .86, -.12, .42, .55, .10); icicles(m, (-1.1, -.64, -.02), (1.1, -.64, -.02), 11, .42, .03); m.tube([(-1.05, .5, .1), (-1.5, .62, 2.2)], .035, 'bark', n=5); hang(m, [[(-1.47, .60, 2.1), (-1.33, .57, 1.45)], [(-1.9, .45, 2.0), (-1.72, .42, 1.55)], [(-2.3, .6, 2.05), (-1.95, .55, 1.72)]], 'c_red')
    for s in (-1, 1): m.loft([(0, s * .78, -.02, .62, .22), (0, s * .78, .22, .46, .17), (0, s * .78, .36, .22, .10)], 'icewhite', n=8)
    drift(m, -.3, .9, 1.3, .55, 1.2, .6); drift(m, 1.0, -.7, .7, .25); return soft_(m, .9, footprint=[2.8, 1.8], blocks=[[-1.4, -.95, 1.4, .95]])
def fishhut():
    """A fisher's hut on runners out on the ice: one lit window, a stove pipe, nets and a line of fish."""
    m = Model('fish-hut', 45); W, D, H = 2.5, 2.1, 1.95; b = .24
    for s in (-1, 1): runner(m, -1.5, 1.75, s * .72, .30, .07)
    m.box((W + .1, D + .1, .12), 'beam', (0, 0, b), faces='xXyYz'); walls(m, -W / 2, W / 2, -D / 2, D / 2, b + .04, b + H, 'boardup'); corner(m, W, D, b, b + H, .12); roof(m, 0, 0, b + H, W, D, .85, 'shingle', 'x', over=.30, thick=.08, sag=.05, rows=1, deep=.22, nx=4, bare=.2)
    with facing(m, 0, -D / 2, b): door_(m, .52, .04, .78, 1.62, 'doorgreen', step='wood', lamp=False); win(m, -.58, .70, .62, .62, 'windowlit', None)
    with facing(m, -W / 2, 0, b, 'x'): win(m, 0, .8, .5, .5, 'windowlit', None)
    m.loft([(.7, .45, b + H + .3, .09), (.7, .45, b + H + 1.35, .09)], 'rust', n=7, caps=(False, True), capt='void'); m.loft([(.7, .45, b + H + 1.45, .16), (.7, .45, b + H + 1.58, .02)], 'irondark', n=7); lantern(m, 1.12, -D / 2 - .22, b + 1.72, .8, True); m.tube([(1.12, -D / 2, b + 1.74), (1.12, -D / 2 - .24, b + 1.74)], .016, 'irondark', n=4)
    m.beam((W / 2, .6, b + 1.5), (W / 2 + 1.1, .6, b + 1.35), .05, .05, 'wood'); m.beam((W / 2 + 1.05, .6, 0), (W / 2 + 1.05, .6, b + 1.45), .06, .06, 'wood')
    for i in range(5): x = W / 2 + .2 + i * .18; m.loft([(x, .6, 1.58 - i * .03, .012), (x, .6, 1.45 - i * .03, .05, .025), (x, .6, 1.28 - i * .03, .045, .02), (x, .6, 1.18 - i * .03, .015), (x, .6, 1.10 - i * .03, .06, .01)], 'iron', n=5)
    snowfoot(m, -W / 2, W / 2, -D / 2 - .1, D / 2 + .1, 7, .45, .24, skip=((-.1, -2, 1.1, -.8),)); return soft_(m, 1., footprint=[2.7, 2.3], light=warm(-.4, -1.4, 1.4, 6))
def ladder():
    """A ladder of 4.4 m that leans against a cliff or wall at y = 0; its foot is at y = -1.1."""
    m = Model('ladder', 45); a, b = V(0, -1.1, -.02), V(0, .08, 4.55)
    for s in (-1, 1): m.tube([a + V(s * .30, 0, 0), b + V(s * .25, 0, 0)], [.05, .04], 'bark', n=5)
    for i in range(13): t = (i + .7) / 13.4; p = a + (b - a) * t; m.tube([p + V(-.34, 0, 0), p + V(.34, 0, 0)], .028, 'woodgrey', n=5); (i % 3 == 1) and ridge(m, tuple(p + V(-.2, 0, .025)), tuple(p + V(.15, 0, .025)), .07, .04)
    drift(m, 0, -1.15, .55, .2); return soft_(m, .8, footprint=[.8, 1.4], blocks=[[-.4, -1.3, .4, .1]])

# ---------------------------------------------------------------- the castle outworks
WH, WT = 4.0, .62                                                  # height of the walk, half the thickness of the wall
def merlons(m, a, b, z, n, d=.46, h=.86, w=.62, ends=(True, True)):
    """Battlements from a to b (2D): n stones with snow on them, a low parapet between."""
    a, b = V(*a), V(*b); L = np.linalg.norm(b - a); t = math.degrees(math.atan2(*(b - a)[::-1]))
    with m.at((*((a + b) / 2), z), rz(t)):
        m.block((L, d * .86, .34), 'cstone', bev=.03, rough=.004, faces='yYZ'); g = m.rng
        for i in range(n): x = -L / 2 + (i + .5) * L / n; m.block((L / n * w, d, h), 'gstone', (x, 0, 0), faces='xXyY'); cap(m, x - L / n * w / 2, x + L / n * w / 2, -d / 2, d / 2, h, .13)
        for i in range(n - 1): x = -L / 2 + (i + 1) * L / n; (g.random() < .7) and cap(m, x - L / n * (1 - w) / 2 + .03, x + L / n * (1 - w) / 2 - .03, -d * .4, d * .4, .34, g.uniform(.08, .2), 0)
def bx(m, size, tile, c, faces='xXyYZ'): m.box(size, tile, (c[0], c[1], c[2] + size[2] / 2), faces=faces)
def slit(m, x, z, h=1.0):
    """An arrow slit on the plane y = 0."""
    m.box((.16, .04, h), 'void', (x, -.02, z + h / 2), faces='y'); [bx(m, (.20, .12, h * .5 - .02), 'cstone', (x + s * .18, -.03, z + k * h * .5), 'xXyZ') for s in (-1, 1) for k in (0, 1)]; bx(m, (.66, .16, .16), 'cstone', (x, -.04, z + h), 'xXyzZ'); bx(m, (.66, .20, .12), 'cstone', (x, -.05, z - .12), 'xXyzZ'); cap(m, x - .28, x + .28, -.14, -.02, z, .05, 0)
def outwall(kind):
    """4 m of castle wall along x, 4 m to the walk, 4.9 m to the battlements. Front (-y) is the outside."""
    def fn():
        m = Model('wall-' + kind, 45); x0, x1 = (-2, 2) if kind != 'end' else (-1.3, 2); s0 = {'a': 0, 'b': 4, 'end': 8}[kind] + x0 + 2
        for s in (-1, 1): a, b = ((x0, -WT), (x1, -WT)) if s < 0 else ((x1, WT), (x0, WT)); course(m, a, b, .46, WH - .22, 'ashlar', s0 if s < 0 else 12 - s0 - (x1 - x0), base=.3)
        m.block((x1 - x0, WT * 2 + .34, .30), 'gstone', ((x0 + x1) / 2, 0, 0), .04, faces='yYZ' + ('x' if kind == 'end' else ''), rough=.0); m.block((x1 - x0, WT * 2 + .18, .22), 'cstone', ((x0 + x1) / 2, 0, .27), .06, faces='yYZ' + ('x' if kind == 'end' else ''))
        m.block((x1 - x0, WT * 2 + .30, .24), 'cstone', ((x0 + x1) / 2, 0, WH - .24), .05, faces='yYZ' + ('x' if kind == 'end' else ''), top='flag_b'); merlons(m, (x0, -WT + .08), (x1, -WT + .08), WH, 3); cap(m, x0 + .0, x1 - .0, -.25, WT - .02, WH, .07, 0, .0)
        for x in np.arange(x0 + .5, x1, 1.0): m.block((.22, .30, .30), 'cstone', (x, -WT - .12, WH - .52), .04, faces='xXyzZ')
        if kind == 'a': cap(m, -1.6, -.2, -WT - .16, -WT + .05, .48, .10, 0); drift(m, 1.0, -WT - .2, .9, .42, 1.3, .6)
        if kind == 'b':
            with facing(m, .0, -WT, 0): slit(m, 0, 1.55)
            with facing(m, .0, WT, 0, 'Y'): slit(m, 0, 1.55)
            drift(m, -1.0, -WT - .2, .8, .35, 1.3, .6)
        icicles(m, (x0 + .3, -WT - .13, WH - .20), (x1 - .3, -WT - .13, WH - .20), 9, .55, .035)
        if kind == 'end':
            walls(m, -2, -1.1, -.95, .95, 0, WH + 1.0, 'ashlar', 3); m.block((1.2, 2.2, .22), 'cstone', (-1.55, 0, WH + 1.0), .05, rough=.005); cap(m, -2.1, -1.0, -1.05, 1.05, WH + 1.22, .18); m.block((1.15, 2.15, .36), 'gstone', (-1.55, 0, 0), .05); drift(m, -1.9, -1.1, .8, .4); return soft_(m, 1.4, footprint=[4.1, 1.9], blocks=[[-2.1, -1.05, -1.0, 1.05], [-1.1, -.7, 2, .7]], cell=TILE4)
        return soft_(m, 1.4, footprint=[4, 1.6], cell=TILE4)
    return fn
def flagpole(m, x, y, z, h=2.6, tile='c_red'):
    m.tube([(x, y, z), (x, y, z + h)], [.045, .03], 'wood', n=5); m.ball((x, y, z + h + .05), .07, 'dullgold', n=6, rows=2); hang(m, [[(x, y, z + h - .05), (x, y, z + h - .95)], [(x + .5, y - .10, z + h - .12), (x + .48, y - .12, z + h - .92)], [(x + 1.0, y + .05, z + h - .06), (x + .96, y + .02, z + h - .80)], [(x + 1.5, y - .05, z + h - .2), (x + 1.2, y - .04, z + h - .48)]], tile)
def bannercloth(m, x, z, w=1.1, L=2.2, y=-.06):
    """The king's banner hanging down a wall on the plane y = 0, torn at its foot."""
    m.beam((x - w / 2 - .12, y, z), (x + w / 2 + .12, y, z), .06, .06, 'wood'); [m.ball((x + s * (w / 2 + .14), y, z), .05, 'dullgold', n=5, rows=1) for s in (-1, 1)]; X = [x - w / 2, x - w / 6, x + w / 6, x + w / 2]; wob = lambda i, j: y - .03 - .035 * math.sin(i * 1.9 + j * 1.2); R = [[(X[i], wob(i, j), z - L * .5 * j / 2) for i in range(4)] for j in range(3)]; B = [[(X[i], wob(i, j + 2), z - L * (.5 + (.30 * j / 1 if j < 2 else .5) * (1 if j < 2 else (.82, 1.0, .70, .94)[i]))) for i in range(4)] for j in range(3)]; hang(m, R, 'banner_a'); hang(m, B, 'banner_b')
def tower():
    """A square tower, 5.4 m wide and 9 m high, with battlements. Its wall pieces join at the middle of its sides."""
    m = Model('tower', 45); T = 2.5; H = 8.2; plinth_(m, T); walls(m, -T, T, -T, T, .46, H, 'ashlar'); quoins(m, T, H)
    for z in (4.0, H - .26): m.block((T * 2 + .34, T * 2 + .34, .26), 'cstone', (0, 0, z), .06, top='snow')
    for x in np.arange(-2, 2.1, .8):
        for s in (-1, 1): m.block((.24, .34, .36), 'cstone', (x, s * (T + .14), H - .60), .04, faces='xXyYz'); m.block((.34, .24, .36), 'cstone', (s * (T + .14), x, H - .60), .04, faces='xXyYz')
    E = T + .08
    for a, b in (((-E, -E), (E, -E)), ((E, -E), (E, E)), ((E, E), (-E, E)), ((-E, E), (-E, -E))): merlons(m, a, b, H, 4)
    cap(m, -T + .3, T - .3, -T + .3, T - .3, H, .10, 0, .03); drift(m, 1.1, 1.2, 1.3, .45, z=H + .05)
    for f, x, y in (('y', 0, -T), ('Y', 0, T), ('X', T, 0), ('x', -T, 0)):
        with facing(m, x, y, 0, f): slit(m, 0, 5.3); (f in 'yY') and slit(m, -1.1, 1.9); (f in 'yY') and slit(m, 1.1, 1.9)
    with facing(m, 0, -T - .17, 0): bannercloth(m, 0, 4.9 + .0, 1.3, 2.6) if False else None
    flagpole(m, -1.2, .8, H, 3.2); icicles(m, (-2.4, -T - .16, 4.0), (2.4, -T - .16, 4.0), 16, .6, .04); snowfoot(m, -T - .2, T + .2, -T - .2, T + .2, 9, .7, .42); return soft_(m, 1.6, footprint=[5.3, 5.3])
def plinth_(m, T, D=None, cx=0, cy=0, h=.46):
    D = D or T; m.block((T * 2 + .5, D * 2 + .5, .32), 'gstone', (cx, cy, 0), .05, rough=.008); m.block((T * 2 + .28, D * 2 + .28, .20), 'cstone', (cx, cy, .30), .06)
def quoins(m, T, H, cx=0, cy=0, D=None, z0=.48, step_=.78):
    """Big corner stones."""
    D = D or T; n = int((H - z0 - .3) / step_)
    for x in (-1, 1):
        for y in (-1, 1):
            for k in range(n): a = k % 2 == (x * y > 0); m.block((.72 if a else .44, .44 if a else .72, step_ - .02), ('gstone', 'cstone')[k % 2], (cx + x * (T - (.33 if a else .19)), cy + y * (D - (.19 if a else .33)), z0 + k * step_), .04, faces=('X' if x > 0 else 'x') + ('Y' if y > 0 else 'y'))
def gatehouse():
    """The castle gate, 12 m along x: two towers, a hall over a passage of 4 m. The portcullis and the chains are separate (same origin). Outside is the front (-y)."""
    m = Model('gatehouse', 45); H = 8.6; T = 2.0; D = 2.5; P0 = 4.25
    for s in (-1, 1):
        x = s * 4; plinth_(m, T, D, x); walls(m, x - T, x + T, -D, D, .46, H, 'ashlar', s + 2); quoins(m, T, H, x, 0, D); m.block((T * 2 + .32, D * 2 + .32, .26), 'cstone', (x, 0, H - .24), .06); m.block((T * 2 + .24, D * 2 + .24, .22), 'cstone', (x, 0, 4.6), .05, top='snow'); E, F = T + .06, D + .06
        for a, b in (((x - E, -F), (x + E, -F)), ((x + E, -F), (x + E, F)), ((x + E, F), (x - E, F)), ((x - E, F), (x - E, -F))): merlons(m, a, b, H, 3 if a[1] == b[1] else 4)
        cap(m, x - T + .3, x + T - .3, -D + .3, D - .3, H, .10, 0, .03); drift(m, x + .4, .9, 1.1, .4, z=H + .05)
        with facing(m, x, -D, 0): bannercloth(m, 0, 4.35, 1.5, 3.1, -.20); slit(m, 0, 5.9)
        with facing(m, x, D, 0, 'Y'): slit(m, 0, 5.9); m.box((.95, .06, 1.95), 'door', (0, -.02, 1.45), faces='y', full=True); [m.block((.2, .24, 1.95), 'cstone', (q * .57, -.06, .48), .03) for q in (-1, 1)]; m.block((1.5, .3, .24), 'cstone', (0, -.08, 2.42), .04); m.block((1.5, .8, .24), 'gstone', (0, -.4, .25), .04)
        with facing(m, s * 6, 0, 0, 'X' if s > 0 else 'x'): slit(m, 0, 5.9)
        icicles(m, (x - 1.9, -D - .12, 4.62), (x + 1.9, -D - .12, 4.62), 12, .65, .04); [drift(m, x + q, -D - .35, .75, .42, 1.2, .7) for q in (-1.2, 1.3)]; drift(m, x + s * .6, D + .4, .9, .4)
    # passage: arches at both ends, a vault between, the hall above
    n = 8; r = 2.0; sp = 2.5; A = [(math.cos(math.pi * i / n) * r, sp + math.sin(math.pi * i / n) * r * .82) for i in range(n + 1)]; Y0, Y1 = -1.9, 1.9
    for (xa, za), (xb, zb) in zip(A, A[1:]):
        for y, sg in ((Y0, -1), (Y1, 1)): q = [(xb, zb), (xa, za), (xa, 4.6), (xb, 4.6)]; q = q if sg < 0 else q[::-1]; m.face([m.pt((x, y, z)) for x, z in q], [m.uvp('ashlar', x + 6, min(1, max(0, (z - 2.5) / 2.1))) for x, z in q])
        with tinted(ashlar=(.55, .58, .64)): L = math.hypot(xb - xa, zb - za); q = [(xa, Y0, za), (xb, Y0, zb), (xb, Y1, zb), (xa, Y1, za)]; m.face([m.pt(p) for p in q], [m.uvp('ashlar', *u) for u in ((xa + 3, 0), (xa + 3 + L, 0), (xa + 3 + L, .9), (xa + 3, .9))])
    for y, sg in ((Y0, -1), (Y1, 1)):
        for i in range(11): t = math.pi * (i + .5) / 11; M = m.at((math.cos(t) * (r + .05), y + sg * .06, sp + math.sin(t) * (r + .05) * .82), ry(90 - math.degrees(t))); M.__enter__(); m.box((.56, .20, .50 if i != 5 else .66), ('cstone', 'gstone')[i % 2], faces='xXyYzZ', taper=(1.12, 1)); M.__exit__()
    walls(m, -2.05, 2.05, Y0, Y1, 4.6, 7.0, 'ashlar', 1, 'yY'); m.block((4.1, Y1 * 2 + .24, .22), 'cstone', (0, 0, 7.0), .05, faces='yYZ'); merlons(m, (-2.0, Y0 + .1), (2.0, Y0 + .1), 7.2, 4, h=.7); merlons(m, (2.0, Y1 - .1), (-2.0, Y1 - .1), 7.2, 4, h=.7); cap(m, -1.95, 1.95, -1.6, 1.6, 7.2, .10, 0)
    with facing(m, 0, Y0, 0): win(m, -.95, 5.15, .7, 1.0, 'windowblue', None, sill='cstone'); win(m, .95, 5.15, .7, 1.0, 'windowblue', None, sill='cstone'); m.block((1.0, .16, 1.0), 'crownstone', (0, -.03, 5.05), .03, faces='xXyZz')
    for s in (-1, 1): m.block((.16, .50, 4.0), 'cstone', (s * 1.94, -1.2, .0), .02, faces='xXyYZ'); m.tube([(s * 2.35, -D, 3.1), (s * 2.35, -D - .32, 3.14)], .035, 'irondark', n=4) ; firebowl(m, s * 2.35, -D - .36, 2.95, .24)
    return soft_(m, 1.8, footprint=[12, 5.4], blocks=[[-6.2, -2.7, -1.95, 2.7], [1.95, -2.7, 6.2, 2.7]], opening=[4, 4.1], cell=dict(on='tile', size=[12, 4]), light=warm(0, -3.0, 3.2, 10), portcullis=dict(y=-1.2, lift=3.6))
def firebowl(m, x, y, z, r=.26, tile='fire', coal='coal'):
    """An iron basket of fire; z = its foot."""
    m.loft([(x, y, z, r * .3), (x, y, z + r * .5, r * .9), (x, y, z + r * .9, r), (x, y, z + r * .95, r * .88)], 'rust', n=8, capt=coal); tile and flames(m, x, y, z + r * .8, r * .75, r * 2.6, tile)
def portcullis():
    """The iron gate of the gatehouse: same origin, stands in its grooves at y = -1.2. The game lifts it by 3.6 m."""
    m = Model('portcullis', 40); y = -1.2; m.bare = True; n = 8
    for i in range(n): x = -1.72 + i * 3.44 / (n - 1); top = 4.25; m.box((.10, .10, top - .28), 'irondark', (x, y, (top + .28) / 2), faces='xXyYZ'); m.loft([(x, y, .02, 0), (x, y, .28, .07)], 'irondark', n=4, sq=9, caps=(False, False))
    for z in (.62, 1.38, 2.14, 2.90, 3.66): m.box((3.72, .07, .11), 'rust', (0, y - .06, z), faces='xXyYzZ'); [m.ball((-1.72 + i * 3.44 / (n - 1), y - .105, z), .035, 'iron', n=5, rows=1) for i in range(n)]
    for z in (.62, 1.38, 2.9): ridge(m, (-1.5, y - .07, z + .05), (1.4, y - .07, z + .05), .09, .05)
    return soft_(m, .8, footprint=[3.8, .3], blocks=[[-2, -1.45, 2, -.95]], opens='lift')
def ballista():
    """A great crossbow on a turning post, loaded; it shoots to the front (-y)."""
    m = Model('ballista', 45)
    for a in (45, 135, 225, 315): c, s = math.cos(math.radians(a)), math.sin(math.radians(a)); m.beam((0, 0, .18), (c * 1.05, s * 1.05, .10), .17, .16, 'wood'); m.beam((c * .85, s * .85, .16), (0, 0, .86), .09, .10, 'wood'); m.block((.28, .28, .09), 'irondark', (c * 1.02, s * 1.02, 0), .02)
    m.loft([(0, 0, .15, .17), (0, 0, .95, .14)], 'wood', n=8); m.loft([(0, 0, .88, .24), (0, 0, 1.0, .24)], 'irondark', n=10); z = 1.14
    with m.at((0, 0, z), rx(-4)):
        m.block((.34, 3.0, .22), 'boards', (0, .25, -.08), .03); m.box((.07, 2.7, .03), 'irondark', (0, .15, .15), faces='xXyYZ'); [m.box((.05, 2.7, .09), 'wood', (s * .10, .15, .18), faces='xXyYZ') for s in (-1, 1)]
        for s in (-1, 1):
            m.block((.34, .40, .62), 'boards', (s * .34, -1.05, -.22), .03); m.loft([(s * .36, -1.05, -.30, .13), (s * .36, -1.05, .48, .13)], 'rope', n=8, capt='irondark', wrap=2); [m.box((.48, .48, .06), 'irondark', (s * .36, -1.05, q)) for q in (-.25, .42)]; m.tube([(s * .40, -1.05, .10), (s * 1.0, -.90, .12), (s * 1.55, -.52, .12)], [.09, .075, .045], 'wood', n=6); [m.loft([(s * x, y - .0, .11, .088), (s * (x + .05), y + .02, .11, .088)], 'irondark', n=6, auto=True, caps=(False, False)) for x, y in ((.72, -.97), (1.2, -.77))]; m.beam((s * 1.53, -.53, .12), (0, .78, .17), .028, .028, 'rope', caps=False)
        m.box((.9, .2, .10), 'irondark', (0, -1.05, .45)); m.loft([(0, -1.55, .22, 0), (0, -1.38, .22, .075, .03), (0, -1.22, .22, .03)], 'iron', n=4, auto=True); m.tube([(0, -1.25, .22), (0, .78, .20)], .03, 'woodgrey', n=6); [m.sheet([(0, .45, .22), (0, .78, .22), (math.cos(t) * .11, .80, .22 + math.sin(t) * .11), (math.cos(t) * .09, .55, .22 + math.sin(t) * .09)], 'c_red', two=True) for t in (.5, 2.6, -1.57)]
        m.loft([(-.28, 1.45, .0, .09), (.28, 1.45, .0, .09)], 'wood', n=7, auto=True); [m.beam((s * .30, 1.45, 0), (s * .30, 1.45 + .30 * math.cos(a), .34 * math.sin(a)), .035, .035, 'irondark') for s in (-1, 1) for a in (.4, 2.5, 4.6)]; m.beam((0, 1.4, .06), (0, .82, .17), .03, .03, 'rope'); cap(m, -.15, .15, 1.0, 1.35, .14, .08, 0); cap(m, -.38, .38, -1.14, -.96, .50, .08, 0)
    for i in range(3): m.tube([(1.15, -.45 + i * .16, .06 + .07 * (i == 1)), (1.25, 1.35 + i * .1, .06 + .07 * (i == 1))], .03, 'woodgrey', n=5); m.loft([(1.15, -.45 + i * .16, .06, .05), (1.14, -.72 + i * .16, .06, 0)], 'iron', n=4, auto=True)
    drift(m, -.7, .8, .8, .28); drift(m, 1.2, .7, .55, .14); return soft_(m, .9, footprint=[2.2, 2.6], blocks=[[-.9, -1.0, .9, 1.5]], muzzle=dict(x=0, y=-1.7, z=1.45))
def winch(free=False):
    """The windlass that holds one of the gate chains: drum, two cranks, the chain goes up to a pulley on a post. `-free`: knocked loose, the chain lies in a heap."""
    def fn():
        m = Model('winch', 45); m.block((2.1, 1.3, .16), 'boardsgrey', (0, 0, 0), .03)
        for s in (-1, 1): m.beam((s * .72, -.42, .12), (s * .72, 0, 1.15), .15, .15, 'wood'); m.beam((s * .72, .42, .12), (s * .72, 0, 1.15), .15, .15, 'wood'); m.box((.20, .24, .26), 'irondark', (s * .72, 0, 1.0))
        z = .98; m.loft([(-.60, 0, z, .24), (.60, 0, z, .24)], 'wood', n=10, auto=True); [m.loft([(s * .56, 0, z, .36), (s * .63, 0, z, .36)], 'irondark', n=12, auto=True) for s in (-1, 1)]
        for s in (-1, 1): m.beam((s * .66, 0, z), (s * 1.02, 0, z), .07, .07, 'iron'); a = (.6 if not free else 2.0) * s; e = (math.cos(a) * .46, math.sin(a) * .46); m.beam((s * .98, -e[0], z - e[1]), (s * .98, e[0], z + e[1]), .06, .06, 'irondark'); [m.tube([(s * .98, k * e[0], z + k * e[1]), (s * 1.28, k * e[0], z + k * e[1])], .035, 'wood', n=6) for k in (-1, 1)]
        m.beam((0, .95, 0), (0, .95, 3.2), .20, .20, 'wood'); m.beam((0, .95, 3.1), (0, .05, 3.1), .14, .16, 'wood'); m.beam((0, .95, 2.3), (0, .35, 3.05), .10, .10, 'wood'); m.loft([(-.06, .12, 2.86, .17), (.06, .12, 2.86, .17)], 'irondark', n=10, auto=True); cap(m, -.07, .07, .05, .95, 3.18, .10)
        if free: [m.tube([(x, y, .20 + .03 * i), (x + .18 * math.cos(i), y + .18 * math.sin(i), .26 + .03 * i), (x + .3 * math.cos(i + 1), y + .2, .20)], .045, 'irondark', n=4) for i, (x, y) in enumerate(((-.2, -.35), (.1, -.42), (-.05, -.3), (.2, -.28), (-.3, -.45)))]; chain(m, (.1, -.24, z + .02), (.1, -.38, .22), 6, .06); chain(m, (.0, -.5, .05), (.5, -1.25, .04), 7, .055)
        else:
            [m.loft([(x - .035, 0, z, .275), (x, 0, z, .31), (x + .035, 0, z, .275)], 'rust', n=10, auto=True, caps=(False, False)) for x in np.linspace(-.44, .2, 7)]; chain(m, (.1, .02, z + .28), (0, -.05, 2.86), 14, .06); chain(m, (0, .30, 2.86), (0, 1.6, 4.6), 15, .06)
        drift(m, -1.1, .5, .6, .25); return soft_(m, .9, footprint=[2.2, 2.0], blocks=[[-1.2, -.65, 1.2, 1.1]], **({} if free else dict(open='snow-winch-free')))
    return fn
def brazier(lit=False):
    """A fire basket on a tripod of spears, 1.5 m."""
    def fn():
        m = Model('brazier', 45)
        for a in (.3, 2.4, 4.5): c, s = math.cos(a), math.sin(a); m.tube([(c * .46, s * .46, 0), (-c * .16, -s * .16, 1.42)], .026, 'irondark', n=5)
        m.loft([(0, 0, .62, .20), (0, 0, .65, .20)], 'irondark', n=8); m.loft([(0, 0, .82, .10), (0, 0, .95, .30), (0, 0, 1.16, .38), (0, 0, 1.20, .38), (0, 0, 1.18, .32)], 'rust', n=10, capt='coal' if lit else 'ash'); [m.beam((math.cos(a) * .12, math.sin(a) * .12, .84), (math.cos(a) * .41, math.sin(a) * .41, 1.24), .03, .03, 'irondark') for a in np.arange(6) * TAU / 6]; [m.tube([(-.25, q * .1, 1.18), (.22, q * -.12, 1.30)], .05, 'bark', n=5) for q in (-1, 1)]
        if lit: flames(m, 0, 0, 1.15, .30, .85)
        else: pad(m, 0, 0, 1.24, .28, .09)
        drift(m, .1, .1, .6, .12); return soft_(m, .8, footprint=[.9, .9], **(dict(light=warm(0, 0, 1.6, 10)) if lit else dict(on='snow-brazier-lit')))
    return fn
def beacon(lit=False):
    """A beacon: a stack of logs in an iron cage on a stone foot, 3.6 m; lit, the flames reach 6 m."""
    def fn():
        m = Model('beacon', 45); m.loft([(0, 0, 0, 1.15), (0, 0, .50, 1.05)], 'field', n=12, caps=(False, False), wrap=3); m.loft([(0, 0, .48, 1.16), (0, 0, .62, 1.16)], 'cstone', n=12); m.loft([(0, 0, .6, .75), (0, 0, 1.25, .62)], 'field', n=10, caps=(False, False), wrap=3); m.loft([(0, 0, 1.24, .74), (0, 0, 1.36, .74)], 'cstone', n=10)
        for j in range(5):
            for i in (-1, 0, 1):
                with m.at((0, 0, 1.46 + j * .24), rz(90 * (j % 2) + 7 * j)): log(m, (-.75 + .05 * j, i * .36, 0), (.75 - .05 * j, i * .36, 0), .115, 6)
        for a in np.arange(6) * TAU / 6: c, s = math.cos(a), math.sin(a); m.tube([(c * .70, s * .70, 1.3), (c * .92, s * .92, 2.2), (c * .98, s * .98, 2.95)], .035, 'irondark', n=4)
        for z, r in ((1.95, .87), (2.75, .975)): m.tube([(math.cos(a) * r, math.sin(a) * r, z) for a in np.linspace(0, TAU, 13)], .03, 'rust', n=4, caps=(False, False))
        if lit: flames(m, 0, 0, 2.3, .78, 2.6); flames(m, .1, .1, 1.7, .9, 1.6)
        else: [pad(m, x, y, 2.50, .34, .14) for x, y in ((-.3, .2), (.3, -.25))]; pad(m, .25, .32, 2.50, .25, .1)
        cap(m, -.9, -.2, -1.0, -.75, .62, .08, 0); snowfoot(m, -1, 1, -1, 1, 6, .5, .3); return soft_(m, 1., footprint=[2.3, 2.3], **(dict(light=warm(0, 0, 3.2, 16, '#ff9d48')) if lit else dict(on='snow-beacon-lit')))
    return fn
def bannerpole():
    """The king's colours on a pole of 4.6 m with a cross bar, torn by the wind."""
    m = Model('banner-pole', 45); m.tube([(0, 0, -.02), (0, 0, 4.5)], [.075, .05], 'wood', n=6); m.loft([(0, 0, 4.48, .05), (0, 0, 4.6, .10), (0, 0, 4.72, .05), (0, 0, 5.0, 0)], 'dullgold', n=6); bannercloth(m, 0, 4.15, 1.15, 2.5, -.10); stones(m, [(.2, -.1, .2), (-.18, -.12, .18), (-.05, .2, .22)]); drift(m, .05, .1, .65, .28); return soft_(m, 1., footprint=[.5, .5])
def barricade():
    """Sharpened stakes lashed to a beam, 4 m long, points to the front."""
    m = Model('barricade', 45); g = m.rng
    for x in (-1.5, 0, 1.5): m.beam((x - .45, .35, 0), (x + .12, .1, .95), .10, .10, 'wood'); m.beam((x + .45, .35, 0), (x - .12, .1, .95), .10, .10, 'wood')
    m.tube([(-2, .1, .82), (2, .1, .85)], .09, 'bark', n=7, capt='rings'); ridge(m, (-1.7, .12, .90), (-.3, .12, .90), .15, .08); ridge(m, (.4, .12, .91), (1.8, .12, .91), .15, .08)
    for i in range(9): x = -1.85 + i * .46 + g.uniform(-.06, .06); a, b = V(x + .1, .75, -.02), V(x - .05, -.95 + g.uniform(-.1, .1), 1.55 + g.uniform(-.15, .15)); d = norm(b - a); m.tube([a, b - d * .35], .062, 'bark', n=6, caps=(False, False)); m.loft([(*(b - d * .35), .062), (*b, 0)], 'ropewood', n=6, auto=True, caps=(False, False))
    drift(m, -1.1, .5, .9, .4, 1.2, .7); drift(m, 1.2, .4, .8, .3, 1.2, .7); return soft_(m, .8, footprint=[4, 1.6], blocks=[[-2, -.7, 2, .75]])
def spears():
    """Spears left standing in the snow, one with a helmet, a shield leaning on them."""
    m = Model('spears', 45)
    for i, (x, y, a, b, h) in enumerate(((-.35, .1, 6, -8, 2.3), (.05, .2, -5, 4, 2.5), (.42, 0, 3, 12, 2.2), (.25, -.35, 16, 5, 2.0), (-.6, -.3, 10, -22, 1.7))):
        with m.at((x, y, -.05), rx(a) @ ry(b)): m.tube([(0, 0, 0), (0, 0, h - .3)], .022, 'wood', n=5); m.loft([(0, 0, h - .32, .03), (0, 0, h - .22, .06, .015), (0, 0, h, 0)], 'iron', n=4); (i == 1) and m.loft([(0, 0, h - .55, .16), (0, 0, h - .42, .15), (0, 0, h - .30, .09), (0, 0, h - .25, 0)], 'iron', n=8); (i == 2) and hang(m, [[(0, 0, h - .4), (0, 0, h - .7)], [(.25, -.06, h - .45), (.22, -.07, h - .68)], [(.45, .0, h - .5), (.30, -.02, h - .62)]], 'c_blue')
    with m.at((-.1, -.18, .42), rz(-8) @ rx(-16)): m.plate([(math.cos(t) * .42, math.sin(t) * .42) for t in np.arange(12) * TAU / 12], .05, 'shield_b', edge='irondark', dome=.06, back='boards')
    drift(m, 0, .05, .9, .28); drift(m, .5, -.4, .4, .14); return soft_(m, .7, footprint=[1.4, .9])
def waystone(on=False):
    """The way stone of acts 1 and 2 (same foot), dug out of the snow."""
    def fn():
        m = C.waystone(on)(); m.info = {k: v.replace('crypt-', 'snow-') if isinstance(v, str) else v for k, v in m.info.items()}; g = m.rng
        for i in range(8):
            a = TAU * i / 8 + math.pi / 8; h = (1.15, .92, 1.25, .80, 1.05, 1.3, .55, 1.1)[i]; r = 1.86 - .03 * (1 if i % 2 else -1); cap(m, math.cos(a) * r - .17, math.cos(a) * r + .17, math.sin(a) * r - .15, math.sin(a) * r + .15, h - .07, .11, .0)
            if i % 2 == 0: a += .39; drift(m, math.cos(a) * 2.1, math.sin(a) * 2.1, .62, .22)
        return m
    return fn
PACK = {**{f'snow-pine-{k}': pine(k) for k in (1, 2, 3, 4)}, **{f'snow-boulder-{k}': boulder_(k) for k in (1, 2, 3, 4)}, 'snow-cliff': cliff('straight', 1), 'snow-cliff-b': cliff('straight', 2), 'snow-cliff-in': cliff('in'), 'snow-cliff-out': cliff('out'), 'snow-cliff-end': cliff('end'), 'snow-cliff-end-r': cliff('end-r'), 'snow-cliff-stairs': cliffstairs, 'snow-ice-cliff-1': cliff('straight', 0, 'ice'), 'snow-ice-cliff-2': cliff('straight', 1, 'ice'), 'snow-icicles': icicle_row,
        **{f'snow-drift-{k}': drift_(k) for k in (1, 2, 3)}, 'snow-bush-1': bush(1), 'snow-bush-2': bush(2), 'snow-tuft-1': tuft(1), 'snow-tuft-2': tuft(2), 'snow-mile-post': milepost, 'snow-shrine': shrine, 'snow-prayer-flags': prayerflags, 'snow-rope-bridge': ropebridge, 'snow-rope-bridge-post': bridgeposts, 'snow-cairn-1': cairn(1), 'snow-cairn-2': cairn(2), 'snow-campfire': campfire(), 'snow-campfire-lit': campfire(True), 'snow-sledge-1': sledge(1), 'snow-sledge-2': sledge(2), 'snow-tent-wreck': tentwreck, 'snow-cart': cart,
        **{f'snow-ice-spike-{k}': icespike(k) for k in (1, 2, 3)}, 'snow-ice-plate': iceplate, **{f'snow-ice-soldier-{k}': soldier(k) for k in (1, 2, 3)}, 'snow-fish-hut': fishhut, 'snow-ice-hole': icehole, 'snow-ladder': ladder, 'snow-wall': outwall('a'), 'snow-wall-b': outwall('b'), 'snow-wall-end': outwall('end'), 'snow-tower': tower, 'snow-gatehouse': gatehouse, 'snow-portcullis': portcullis, 'snow-ballista': ballista, 'snow-winch': winch(), 'snow-winch-free': winch(True), 'snow-brazier': brazier(), 'snow-brazier-lit': brazier(True), 'snow-beacon': beacon(), 'snow-beacon-lit': beacon(True), 'snow-banner-pole': bannerpole, 'snow-barricade': barricade, 'snow-spears': spears, 'snow-waystone': waystone(), 'snow-waystone-on': waystone(True)}
if __name__ == '__main__':
    import sys, traceback
    for k, f in PACK.items():
        if len(sys.argv) > 1 and not any(a in k for a in sys.argv[1:]): continue
        try: m = f(); print(f'{k}: {m.tris()}', end='  ')
        except Exception: print('\n!!', k); traceback.print_exc(limit=-3)
