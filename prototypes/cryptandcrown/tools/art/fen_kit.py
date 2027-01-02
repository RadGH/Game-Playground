"""Parts all three packs of act 2 share: boats, decks on posts, reed roofs, roofs with holes, drapes of leaves. Everything of world_parts is here too.
Heights outdoors: water -0.25, dry ground +0.1 .. +0.5, shallows -0.55, river bed -1.4. Posts reach -1.6 (fen) or -2 (Reedholm)."""
import os
os.environ['ART_SET'] = 'fen'
import world_kit
from world_parts import *
from world_kit import GRAIN
assert 'copper' in LAY['strips'], 'world_kit was loaded for act 1 before fen_kit'
ALIAS = dict(crownstone='heronstone', rose='wheelstone', carches='wavestone', cknot='wavestone', arches='wavestone', knot='heronstone', bstone='gstone', flag_blood='flag_moss', birch='alderbark', coffin='boards', thorn='deadbark', gem='marsh', soulfire='marsh', leaf_gold='leaf_rust', leaf_brown='leaf_rust', hay='reeddry', palemoss='mossrock', soil='mud', sign_tavern='sign_eel', stripe_red='stripe_rust', stripe_blue='stripe_teal', clayband='eelpot')
for k, v in ALIAS.items(): LAY['cells'].setdefault(k, LAY['cells'][v])          # names the builders of act 1 ask for
MAT.update(tarred=1.0, boardsmoss=1.0, alderbark=1.0, castiron=.8, slime=1.2, mud=1.2, basket=.8, wattle=1.2, reed=.9, reeddry=.9, sedge=.9, hangmoss=1.0, bulrush=.4, eels=.8, fish=.8, fall=1.2, water=1.5, net=1.0, c_teal=.9, c_linen=.9, c_rust=.9, c_ochre=.9, c_dark=.9, sack=.8, eelpot=.8)
MAT.pop('clayband', None); world_kit.GRAIN = GRAIN + ('tarred', 'boardsmoss')
WATER, GREEN, WARM = -.25, '#7dffb4', '#ffb45e'
TILE4, DECK = dict(on='tile', size=[4, 4]), .35
from world_graves import lantern, arc, bevelled, turfs, wheel, branchy
from world_stonewell import walls, frame, diag, win, door_, chimney, corner, gableframe, steeple, sign, table, bench, anvil, awning, archwin, flowerbox
def info(m, **k): m.info.update(**k); return m
class swapped:
    """with swapped(lantern='lanternwarm'): ... other textures while these parts are built."""
    def __init__(s, **k): s.k = k
    def __enter__(s): s.o = Model.SWAP; Model.SWAP = {**s.o, **s.k}
    def __exit__(s, *a): Model.SWAP = s.o
def green(x, y, z, r=6): return warm(x, y, z, r, GREEN)
PAINT = dict(teal=(.50, .80, .78), ochre=(.97, .80, .50), rust=(.88, .52, .42), cream=(1, .97, .86), moss=(.66, .80, .56), blue=(.56, .72, .86), bare=(.72, .68, .58))

# ---------------------------------------------------------------- surfaces
def skin(m, G, tile, out=True, s0=0., rows=None):
    """A bent surface from rows of points: G[i][j], i runs along the grain (to the right as seen from outside), j upwards. Strips run on along i."""
    I = [[m.pt(p) for p in r] for r in G]; tl = Model.SWAP.get(tile, tile); strip = tl in LAY['strips']; hi = LAY['strips'][tl]['high'] if strip else MAT.get(tl, 1.)
    for j in range(len(G[0]) - 1):
        s = s0 + j * 1.3; o = m.rng.uniform(0, .3)
        for i in range(len(G) - 1):
            p = [V(*G[i][j]), V(*G[i + 1][j]), V(*G[i + 1][j + 1]), V(*G[i][j + 1])]; a = max(np.linalg.norm(p[1] - p[0]), np.linalg.norm(p[2] - p[3])); b = max(np.linalg.norm(p[3] - p[0]), np.linalg.norm(p[2] - p[1]))
            if strip: t = min(1, b / hi); u = [(s, 0), (s + a, 0), (s + a, t), (s, t)]; s += a
            else: x, y = min(1, a / hi), min(1, b / hi); q = o if o + x <= 1 else 0; u = [(q, 0), (q + x, 0), (q + x, y), (q, y)]
            f = [I[i][j], I[i + 1][j], I[i + 1][j + 1], I[i][j + 1]]; u = [m.uvp(tile, *v) for v in u]; m.face(f if out else f[::-1], u if out else u[::-1])
def drape(m, p, d, L, w, tile, reach=.45, tips=2, lift=.12, rows=2, neck=1.):
    """A curtain of hanging leaves (or moss) from p: first out along d, then down for L metres, ending in points. Seen from both sides."""
    d = norm(V(d[0], d[1], 0)); x = V(-d[1], d[0], 0) * w / 2; g = m.rng; C = tips + 1; R = []
    for i in range(rows + 1): t = i / rows; q = V(*p) + d * L * reach * math.sin(t * 1.35) + V(0, 0, lift * L * math.sin(t * 3.1) - L * .74 * t ** 1.5); R.append([q + x * (2 * j / tips - 1) * (1 - .14 * t) * (neck if i == 0 else 1) + d * (.10 * w * ((j % 2) * 2 - 1)) for j in range(C)])
    A = [[m.pt(q) for q in r] for r in R]; B = [[m.back(i) for i in r] for r in A]; e = .26 / 1
    for i in range(rows):
        for j in range(tips):
            u = [(j / tips, 1 - (i + 1) / (rows + .7)), ((j + 1) / tips, 1 - (i + 1) / (rows + .7)), ((j + 1) / tips, 1 - i / (rows + .7)), (j / tips, 1 - i / (rows + .7))]; f = lambda K: [K[i + 1][j], K[i + 1][j + 1], K[i][j + 1], K[i][j]]; U = [m.uvp(tile, *q) for q in u]; m.face(f(A), U); m.face(f(B)[::-1], U[::-1])
    for j in range(tips): q = (R[-1][j] + R[-1][j + 1]) / 2 + V(0, 0, -L * e * g.uniform(.7, 1.25)) + d * L * .02; a = m.pt(q); b = m.back(a); U = [m.uvp(tile, *v) for v in (((j + .5) / tips, 0), ((j + 1) / tips, .26), (j / tips, .26))]; m.face([a, A[-1][j + 1], A[-1][j]], U); m.face([B[-1][j], B[-1][j + 1], b], [U[2], U[1], U[0]])

# ---------------------------------------------------------------- decks on posts
def pile(m, x, y, z1, z0=-1.6, r=.11, tile="alderbark", cap=True, n=7, lean=(0, 0), wl=WATER):
    """A round post rammed into the river bed, dark and mossy at the water line."""
    L = z1 - z0; f = lambda z: (x + lean[0] * (z - z0) / L, y + lean[1] * (z - z0) / L, z); Z = [z0, wl + .10, z1]; m.loft([(*f(Z[0]), r * 1.05), (*f(Z[1]), r * 1.05)], 'slime', n=n, caps=(False, False)); m.loft([(*f(Z[1]), r * 1.05), (*f(Z[2] - .03), r), (*f(Z[2]), r * .82)], tile, n=n, caps=(False, cap), capt='rings')
def planks(m, x0, x1, y0, y1, top, n, tile='woodgrey', along='y', th=.07, gap=.014, jag=.03, skip=(), sink=.010, bev=.012, moss=0., ends=True):
    """A deck of n planks side by side from x0 to x1, each running from y0 to y1 (along='x': swapped). The highest plank is exactly at `top`."""
    q = m.rng.uniform(.85, 1.15, n); q = np.cumsum(np.r_[0, q / q.sum()]) * (x1 - x0) + x0
    for i in range(n):
        if i in skip: continue
        a, b = q[i] + gap / 2, q[i + 1] - gap / 2; e0, e1 = (y0 + m.rng.uniform(0, jag), y1 - m.rng.uniform(0, jag)) if jag else (y0, y1); z = top - th - (m.rng.uniform(0, sink) if i % 3 else 0); g = m.rng.uniform(.86, 1.08); t = tile
        c = (g * .88, g * .95, g * .78) if moss and m.rng.random() < moss else (g, g * .99, g * .95)     # a green, damp plank here and there
        with tinted(**{t: c}): m.block((b - a, e1 - e0, th) if along == 'y' else (e1 - e0, b - a, th), t, ((a + b) / 2, (e0 + e1) / 2, z) if along == 'y' else ((e0 + e1) / 2, (a + b) / 2, z), bev)
def rope(m, a, b, sag=.15, r=.022, n=5, tile='rope'): a, b = V(*a), V(*b); m.tube([a + (b - a) * i / n - V(0, 0, sag * math.sin(math.pi * i / n)) for i in range(n + 1)], r, tile, n=4, caps=(False, False))
def coil(m, x, y, z, r=.2, n=3):
    for i in range(n): m.loft([(x, y, z + i * .05, r - i * .012), (x, y, z + .03 + i * .05, r + .02 - i * .012), (x, y, z + .06 + i * .05, r - i * .012)], 'rope', n=9, caps=(False, i == n - 1), capt='rugdark')

# ---------------------------------------------------------------- boats
def hull(m, L, W, H, z=-.5, n=9, tile='planks', inner='clap', bow=.05, stern=.62, t0=0., t1=1., floor=.08, sheer=.28, rise=.35, rim='wood', wall=.05, seats=(), ribs=0, hollow=True, tint=(.62, .64, .60), fat=2.4, rimr=.035, itint=(.60, .62, .56), dry=False):
    """A boat along x, bow at +x. z = its underside, H = depth amidships. bow/stern: width left at the ends (1 = as wide as the middle). t0..t1: part of the length that is built (a wreck)."""
    if dry: floor = WATER + .05 - z                                # the floor inside lies above the water outside
    T = np.linspace(t0, t1, n + 1)
    def sec(t, k=0.):
        u = 2 * t - 1; f = 1 - abs(u) ** fat * (1 - (bow if u > 0 else stern)); w = max(.02, W / 2 * f - k); lo = z + H * rise * abs(u) ** 3.2 + (floor if k else 0); up = z + H + sheer * abs(u) ** 2.3; x = (t - .5) * L * (1 - (k / L if abs(u) > .9 else 0)); return x, [(0, lo), (w * .66, lo + .01), (w * .93, lo + (up - lo) * .42), (w, up)]
    S = [sec(t) for t in T]; N = [sec(t, wall) for t in T]
    with tinted(**{tile: tint}):
        for s in (-1, 1):
            skin(m, [[(x, s * y, q) for y, q in P] for x, P in S], tile, s < 0, 0 if s < 0 else 3.3)
            if hollow: M = tinted(**{inner: itint}); M.__enter__(); skin(m, [[(x, s * y, q) for y, q in P] for x, P in N], inner, s > 0, 5); M.__exit__()
        for i, sg, on in ((0, -1, t0 == 0 and stern > .1), (-1, 1, t1 == 1 and bow > .1)):
            if on:
                for A, o in ((S[i], 1), (N[i], -1)) if hollow else ((S[i], 1),): x, P = A; Q = [(x, y, q) for y, q in P] + [(x, -y, q) for y, q in P[:0:-1]]; Q = Q if sg * o > 0 else Q[::-1]; h = max(p[2] for p in Q) - min(p[2] for p in Q); lo = min(p[2] for p in Q); m.face([m.pt(p) for p in Q], [m.uvp(tile if o > 0 else inner, (p[1] + W) * (1 if o > 0 else .4), min(1, (p[2] - lo) / max(h, 1))) for p in Q])
    if rim:
        for s in (-1, 1): R = [(x, s * (P[3][0] - wall * .4), P[3][1]) for x, P in S]; [m.beam(a, b, rimr * 2.4, rimr * 1.8, 'beam', caps=False) for a, b in zip(R, R[1:])]
        if t1 == 1: x, P = S[-1]; (m.beam((x + .02, 0, P[0][1] - .02), (x + .05, 0, P[3][1] + .12), .09, .09, rim) if bow <= .1 else m.beam((x, -P[3][0], P[3][1]), (x, P[3][0], P[3][1]), .09, .09, rim))
        if t0 == 0 and stern > .1: x, P = S[0]; m.beam((x, -P[3][0], P[3][1]), (x, P[3][0], P[3][1]), .09, .08, rim)
    at = sec
    for t in seats: x, P = sec(t, wall); w = P[3][0] * .97; m.block((.26, w * 2, .045), rim or 'wood', (x, 0, P[3][1] - .17), .01, faces='xXyYZz')
    for i in range(ribs):
        t = t0 + (t1 - t0) * (i + .7) / (ribs + .4); x, P = sec(t, wall * .9)
        for s in (-1, 1): m.tube([(x, s * y, q + .01) for y, q in P[1:]], [wall * .7, wall * .8, wall * .7], rim or 'wood', n=4)
    return at
def oar(m, a, b, blade=.5):
    a, b = V(*a), V(*b); d = norm(b - a); m.tube([a, b - d * blade], [.022, .026], 'wood', n=5); M = m.at(b - d * blade / 2, aim(d)); M.__enter__(); m.box((.16, .03, blade), 'wood'); M.__exit__()

# ---------------------------------------------------------------- roofs
def reedroof(m, cx, cy, z, L, W, rise, axis='x', over=.5, thick=.30, sag=.14, gwall='clap', gtint=None, rows=3, ridge=True, tone=(1, 1, 1), kick=.10):
    """A deep roof of reed with a bound roll along the ridge."""
    with m.at((cx, cy, 0), np.eye(3) if axis == 'x' else rz(90)):
        tt = dict(thatch=tone, reeddry=tone); 
        if gtint: tt[gwall] = gtint
        with tinted(**tt):
            m.gable(0, 0, z, L, W, rise, 'thatch', over=over, thick=thick, sag=sag, gwall=gwall, rows=rows, ridge=None, ends='ropewood', kick=kick)
            if not ridge: return
            e = L / 2 + over + .06; n = max(3, round(L / 1.1)); X = np.linspace(-e, e, n + 1); zr = lambda x: z + rise + .18 + .016 * x * x; A = [(-.60, -.50), (-.58, -.34), (-.30, .06), (0, .16), (.30, .06), (.58, -.34), (.60, -.50)]
            k = min(1, rise / (W / 2) / 1.0); A = [(y / max(.75, k), h) for y, h in A]
            for i in range(6): a, b = A[i], A[i + 1]; [m.sheet([(x0, a[0], zr(x0) + a[1]), (x1, a[0], zr(x1) + a[1]), (x1, b[0], zr(x1) + b[1]), (x0, b[0], zr(x0) + b[1])], 'ropewood' if i in (0, 5) else 'thatch') for x0, x1 in zip(X, X[1:])]
            for x, s in ((X[0], -1), (X[-1], 1)): Q = [(x, y, zr(x) + h) for y, h in A]; Q = Q[::-1] if s > 0 else Q; Q = Q[::-1]; m.face([m.pt(p) for p in Q[::-1]] if s > 0 else [m.pt(p) for p in Q[::-1]], [m.uvp('reeddry', .5 + p[1] * .6, .6 + p[2] - zr(x)) for p in Q[::-1]])
            for x in X[1:-1]: [m.beam((x, s * A[1][0] * -1.02, zr(x) - .32), (x, s * A[2][0] * -1.02, zr(x) + .085), .05, .03, 'rope', caps=False) or m.beam((x, s * A[2][0] * -1.02, zr(x) + .085), (x, 0, zr(x) + .185), .05, .03, 'rope', caps=False) for s in (-1, 1)]
def reedcone(m, x, y, z, r, h, n=12, over=.5, tone=(1, 1, 1)):
    """A round roof of reed in three skirts."""
    with tinted(thatch=tone, reeddry=tone):
        Z = [(0, r + over), (h * .36, r * .70), (h * .70, r * .36), (h, .09)]; m.loft([(x, y, z - .24, r + over - .06), (x, y, z, r + over)], 'ropewood', n=n, caps=(True, False), capt='planks')
        for i in range(3): (a, p), (b, q) = Z[i], Z[i + 1]; m.loft([(x, y, z + a - (.05 if i else 0), p * (1.07 if i else 1)), (x, y, z + b, q)], 'thatch', n=n, caps=(False, False))
        m.loft([(x, y, z + h - .22, .17), (x, y, z + h - .05, .13), (x, y, z + h + .02, .17), (x, y, z + h + .38, .03)], 'reeddry', n=7, tiles=['rope', 'reeddry', 'reeddry'], caps=(False, True))
def holedroof(m, cx, cy, z, L, W, rise, tile, axis='x', holes=(), nx=6, over=.3, rows=3, th=.10, jag=.12, sagx=.22, rafters=True, ridge=True):
    """An old roof in panels; holes = (side -1/1, column, row) of panels that have fallen in, row 0 at the eaves. Rafters show in the holes; the ridge sags."""
    with m.at((cx, cy, z), np.eye(3) if axis == 'x' else rz(90)):
        X = np.linspace(-L / 2 - over, L / 2 + over, nx + 1); hw = W / 2 + over; k = rise / (W / 2); g = m.rng; holes = set(holes); zsag = lambda x: -sagx * (1 - (2 * x / (L + 2 * over)) ** 2)
        for s in (-1, 1):
            P = {}
            for i, x in enumerate(X):
                for j in range(rows + 1): t = j / rows; near = any((s, i - a, j - b) in holes for a in (0, 1) for b in (0, 1)) and 0 < i < nx; dx, dt = (g.uniform(-jag, jag), g.uniform(-.06, .06)) if near and j < rows else (0, 0); P[i, j] = V(x + dx, s * hw * (1 - t - dt), rise + .16 - hw * k * (1 - t - dt) + zsag(x) * t)
            dn = V(0, 0, -th)
            for i in range(nx):
                for j in range(rows):
                    if (s, i, j) in holes: continue
                    q = [P[i, j], P[i + 1, j], P[i + 1, j + 1], P[i, j + 1]]; q = q if s < 0 else [q[1], q[0], q[3], q[2]]; m.sheet(q, tile, full=True); m.sheet([p + dn for p in (q[1], q[0], q[3], q[2])], 'planks', full=True)
                    for a, b, out in (((i, j), (i + 1, j), (s, i, j - 1)), ((i + 1, j), (i + 1, j + 1), (s, i + 1, j)), ((i, j + 1), (i, j), (s, i - 1, j)), ((i + 1, j + 1), (i, j + 1), (s, i, j + 1))):
                        edge = out in holes or out[1] in (-1, nx) or out[2] == -1
                        if edge: p, r = (P[a], P[b]) if s < 0 else (P[b], P[a]); m.sheet([p + dn, r + dn, r, p], 'beam', full=True)
            if rafters:
                for i in range(1, nx):
                    if any((s, a, j) in holes for a in (i - 1, i) for j in range(rows)): x = X[i]; m.beam((x, s * hw * .99, rise - hw * k * .99 - .02), (x, 0, rise - .02 + zsag(x)), .10, .13, 'beam')
                for j in (1, 2):
                    for i in range(nx):
                        if (s, i, j) in holes or (s, i, j - 1) in holes: t = j / rows; m.beam((X[i] - .1, s * hw * (1 - t), rise + .05 - hw * k * (1 - t) + zsag(X[i]) * t), (X[i + 1] - g.uniform(0, .4), s * hw * (1 - t), rise + .05 - hw * k * (1 - t) + zsag(X[i + 1]) * t), .07, .05, 'woodgrey')
        if ridge: [m.beam((X[i] - .03, 0, rise + .20 + zsag(X[i])), (X[i + 1] + .03, 0, rise + .20 + zsag(X[i + 1])), .22, .16, 'beam') for i in range(nx)]
def gend(m, x, W, z, rise, tile, s, cy=0, holes=True):
    """The wall under the end of a roof (ridge along x), at x; s = 1 looks to +x."""
    P = [(-W / 2, 0), (W / 2, 0), (0, rise)]; P = P if s > 0 else [P[1], P[0], P[2]]; hi = LAY['strips'][tile]['high']; n = max(1, round(rise / hi)); h = rise / n
    for r in range(n): a, b = r * h, (r + 1) * h; w0, w1 = W / 2 * (1 - a / rise), W / 2 * (1 - b / rise); q = [(x, cy - s * w0, z + a), (x, cy + s * w0, z + a), (x, cy + s * w1, z + b), (x, cy - s * w1, z + b)]; q = q if w1 > .01 else q[:3]; m.face([m.pt(p) for p in q], [m.uvp(tile, s * p[1] + 5 + r * 2, (p[2] - z - a) / h) for p in q])
def inside(m, x0, x1, y0, y1, z0, z1, tile='boardsgrey', dark=(.45, .47, .46)):
    """The inner side of four walls, for houses one can look into from above."""
    with tinted(**{tile: dark}): 
        for a, b in (((x1, y0), (x0, y0)), ((x0, y0), (x0, y1)), ((x0, y1), (x1, y1)), ((x1, y1), (x1, y0))): m.sheet([(*a, z0), (*b, z0), (*b, z1), (*a, z1)], tile, full=True)
def reedblades(m, R, h, n, tile, w=.045, lean=.2, heads=5):
    """A stand of reeds: slim stalks, dense, some with a feathery head."""
    g = m.rng
    for i in range(n):
        a = i * 2.39996; q = R * math.sqrt((i + .5) / n); o = V(math.cos(a), math.sin(a), 0); b = o * q * .8; H = h * g.uniform(.62, 1.04) * (1.05 - .25 * q / R); d = norm(o + V(g.uniform(-.6, .6), g.uniform(-.6, .6), 0)) * H * lean * g.uniform(.3, 1.3); f = g.uniform(0, TAU); x = V(math.cos(f), math.sin(f), 0) * w * g.uniform(.8, 1.2); mid = b + d * .35 + V(0, 0, H * .58); tip = b + d + V(0, 0, H); I = [m.pt(b - x * .45), m.pt(b + x * .45), m.pt(mid + x), m.pt(mid - x), m.pt(tip)]; B = [m.back(j) for j in I]; s = g.uniform(0, .8); k = g.uniform(.78, 1.12)
        with tinted(**{tile: (k, k, k * .95)}):
            for F, u in (((0, 1, 2, 3), ((s, 0), (s + .16, 0), (s + .16, .6), (s, .6))), ((3, 2, 4), ((s, .6), (s + .16, .6), (s + .08, 1)))): U = [m.uvp(tile, *v) for v in u]; m.face([I[j] for j in F], U); m.face([B[j] for j in F][::-1], U[::-1])
        if i < heads:
            with tinted(reeddry=(.74, .58, .50)): m.loft([(*(tip - V(0, 0, .10) - d * .05), .012), (*(tip + d * .10 + V(0, 0, .12)), .055), (*(tip + d * .32 + V(0, 0, .22)), 0)], 'reeddry', n=3, caps=(False, False))
def copperface(m, a, z0, b, z1, tile='copper'):
    """One side of a pointed square roof (looks to -y): half width a at z0, b at z1. The seams run straight up, as on a real one."""
    n = max(1, round(math.hypot(z1 - z0, a - b)))
    for i in range(n): f = lambda t: (a + (b - a) * t, z0 + (z1 - z0) * t); (p, u), (q, w) = f(i / n), f((i + 1) / n); m.face([m.pt((-p, -p, u)), m.pt((p, -p, u)), m.pt((q, -q, w)), m.pt((-q, -q, w))], [m.uvp(tile, 5 + x, t) for x, t in ((-p, 0), (p, 0), (q, 1), (-q, 1))])
def heron(m, x, y, z, s=1., turn=0, stone=None):
    """A heron on thin legs, 1 m high, looking to -y."""
    G, D, B = (stone,) * 3 if stone else ('c_linen', 'flag_c', 'gold')
    with m.at((x, y, z), rz(turn), s), tinted(**({} if stone else dict(flag_c=(.72, .80, .92), c_linen=(.95, 1, 1)))):
        for q in (-1, 1): m.tube([(q * .035, .02, 0), (q * .035, .05, .22), (q * .035, .0, .46)], [.010, .014, .014], 'woodgrey' if not stone else G, n=4); m.box((.05, .13, .012), 'woodgrey' if not stone else G, (q * .035, -.03, .008))
        m.loft([(0, -.12, .56, .03), (0, -.07, .54, .09, .10), (0, .08, .50, .10, .11), (0, .24, .44, .06, .07), (0, .38, .37, .0)], D, n=8, auto=True, up=(1, 0, 0)); m.tube([(0, -.08, .56), (0, -.17, .66), (0, -.11, .78), (0, -.07, .88), (0, -.11, .97)], [.055, .036, .028, .026, .036], G, n=6); m.ball((0, -.13, .985), (.035, .055, .034), G, n=7, rows=2); m.loft([(0, -.17, .985, .016), (0, -.34, .955, 0)], B, n=4, auto=True); m.loft([(0, -.10, 1.01, .018), (0, .06, .99, 0)], 'c_dark' if not stone else G, n=4, auto=True)
def mound(m, X, Y, hf, tile='turf', skip=None, flip=False):
    """Ground from a height function on a grid; the texture is mirrored from cell to cell so it runs on without a seam."""
    I = [[m.pt((x, y, hf(x, y))) for y in Y] for x in X]
    for i in range(len(X) - 1):
        for j in range(len(Y) - 1):
            if skip and skip((X[i] + X[i + 1]) / 2, (Y[j] + Y[j + 1]) / 2): continue
            z = [m.v[I[a][b]][2] for a in (i, i + 1) for b in (j, j + 1)]
            if max(z) < -.03 + min(0, hf(0, 99)) * 0 and max(z) < -1.5: continue
            k = MAT.get(tile, 1.1); a, b = min(1, (X[i + 1] - X[i]) / k), min(1, (Y[j + 1] - Y[j]) / k); u0, u1, v0, v1 = (0, a, 0, b); u0, u1 = (u0, u1) if i % 2 == 0 else (u1, u0); v0, v1 = (v0, v1) if j % 2 == 0 else (v1, v0); q = [I[i][j], I[i + 1][j], I[i + 1][j + 1], I[i][j + 1]]; u = [m.uvp(tile, *p) for p in ((u0, v0), (u1, v0), (u1, v1), (u0, v1))]; [m.face([q[a] for a in T], [u[a] for a in T]) for T in (((0, 1, 2), (0, 2, 3)) if (i + j) % 2 else ((0, 1, 3), (1, 2, 3)))]   # triangles: bent squares would shade themselves
def mosspads(m, pts, r=.35, tile='moss'):
    for x, y, z in pts: lump(m, (x, y, z), r * m.rng.uniform(.7, 1.3), tile, 7, 1, .3, (1.2, 1, .28), size=1.4)
