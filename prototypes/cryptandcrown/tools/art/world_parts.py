"""Small parts the three world packs share: walls in courses, leaves, flames, candles, bones, barrels, chains. Fronts face -Y."""
import math
import numpy as np
from world_kit import Model, V, norm, rx, ry, rz, aim, circle, LAY, MAT, fold

TAU = 2 * math.pi
class tinted:
    """with tinted(pale=(.8, .8, .9)): ... colours a tile while these parts are built."""
    def __init__(s, **k): s.k = k
    def __enter__(s): s.o = Model.TINT; Model.TINT = {**s.o, **s.k}
    def __exit__(s, *a): Model.TINT = s.o
TURN = dict(y=0, X=90, Y=180, x=-90)
def facing(m, x, y, z, face='y'): return m.at((x, y, z), rz(TURN[face]))
def warm(x, y, z, r=6, color='#ffb45e'): return dict(color=color, x=round(x, 2), y=round(y, 2), z=round(z, 2), r=r)

# ---------------------------------------------------------------- walls in courses
def course(m, a, b, z0, z1, tile='crypt', s0=0., base=.3):
    """A wall face from a to b (2D, left to right as seen from outside). The rows of stone always lie at the same heights, whatever piece is built."""
    hi = LAY['strips'][tile]['high']; L = math.hypot(b[0] - a[0], b[1] - a[1]); k = max(0, math.floor((z0 - base) / hi + 1e-6))
    while z0 < z1 - 1e-6:
        top = min(z1, base + (k + 1) * hi); t0, t1 = max(0, (z0 - base) / hi - k), (top - base) / hi - k; s = s0 + 4 * (k % 2); I = [m.pt((*a, z0)), m.pt((*b, z0)), m.pt((*b, top)), m.pt((*a, top))]; m._tile = tile
        m.face(I, [m.uvp(tile, s, t0), m.uvp(tile, s + L, t0), m.uvp(tile, s + L, t1), m.uvp(tile, s, t1)]); z0 = top; k += 1
def poly(m, pts, y, side, tile='crypt', s0=0., base=.3):
    """A flat piece of wall with any outline: points (x, z) anticlockwise as seen from the front; side -1 = looks to -Y, 1 = looks to +Y. Must lie within one repeat of the strip."""
    hi = LAY['strips'][tile]['high']; k = max(0, math.floor((min(p[1] for p in pts) - base) / hi + 1e-6)); Q = pts if side < 0 else pts[::-1]; s = s0 + 4 * (k % 2); m.face([m.pt((x, y, z)) for x, z in Q], [m.uvp(tile, s + (x + 1 if side < 0 else 1 - x), max(0, (z - base) / hi - k)) for x, z in Q])
def raised(m, T, n=5, tile='crypt', v=0, rows=(1, 7), side=None, keep=None, base=.3, out=(.03, .06), W=1):
    """Pulls painted stones out of a wall (x -W..W, faces at y = -T and +T) as real blocks with the same picture on them, so the wall is not flat. keep(x0, x1, z0, z1) may refuse a stone."""
    L = LAY['strips'][tile]; N = len(L['blocks']); hi = L['high']; rh = hi / N; done = set(); g = m.rng
    for _ in range(n * 8):
        if len(done) >= n: return
        r = int(g.integers(*rows)); s = side or (-1 if len(done) % 2 == 0 else 1); k = r // N; s0 = v * 2 + 4 * (k % 2) + (0 if s < 0 else 6); row = L['blocks'][N - 1 - r % N]; q = [(a - s0 % L['len'], b - s0 % L['len']) for a, b in row if a - s0 % L['len'] > .01 and b - s0 % L['len'] < 2 * W - .01]
        if not q: continue
        a, b = q[int(g.integers(len(q)))]; key = (r, s, round(a, 2))
        z0, z1 = base + r * rh, base + (r + 1) * rh; x0, x1 = (a - W, b - W) if s < 0 else (W - b, W - a)
        if key in done or (keep and not keep(x0, x1, z0, z1)): continue
        done.add(key); d = g.uniform(*out); e = .012; t0, t1 = (r % N) / N, (r % N + 1) / N; u0, u1 = s0 + a, s0 + b; X = lambda u: (u - s0 - W) * (-s); f = lambda u, z, dd: m.pt((X(u), s * (T + dd), z)); c = .022; U = lambda u, z: m.uvp(tile, u, t0 + (z - z0) / hi)
        A = [(u0 + e, z0 + e), (u1 - e, z0 + e), (u1 - e, z1 - e), (u0 + e, z1 - e)]; B = [(u0 + e + c, z0 + e + c), (u1 - e - c, z0 + e + c), (u1 - e - c, z1 - e - c), (u0 + e + c, z1 - e - c)]; lo, mi, up = [f(*p, -.01) for p in A], [f(*p, d * .6) for p in A], [f(*p, d) for p in B]; m.face(up, [U(*p) for p in B])
        for i in range(4): j = (i + 1) % 4; m.face([mi[i], mi[j], up[j], up[i]], [U(*A[i]), U(*A[j]), U(*B[j]), U(*B[i])]); (i != 0) and m.face([lo[i], lo[j], mi[j], mi[i]], [U(*B[i]), U(*B[j]), U(*A[j]), U(*A[i])])
def band(m, a, b, z0, z1, tile, s0=0.):
    """A strip (frieze, coping, beam) laid along a wall face, whole height of the strip."""
    L = math.hypot(b[0] - a[0], b[1] - a[1]); m.face([m.pt((*a, z0)), m.pt((*b, z0)), m.pt((*b, z1)), m.pt((*a, z1))], [m.uvp(tile, s0, 0), m.uvp(tile, s0 + L, 0), m.uvp(tile, s0 + L, 1), m.uvp(tile, s0, 1)])
def row(m, x0, x1, y, z, d, h, n, tile, top=None, bev=.03, rough=.006, sides='yY', uneven=.0, gap=0, ends=True):
    """A row of n cut stones from x0 to x1, centred on y."""
    q = m.rng.uniform(.8, 1.2, n); q = np.cumsum(np.r_[0, q / q.sum()]) * (x1 - x0) + x0
    for i in range(n): f = sides + 'Z' + ('x' if i or ends else '') + ('X' if i < n - 1 or ends else ''); m.block((q[i + 1] - q[i] - gap, d, h + (m.rng.uniform(-uneven, 0) if uneven else 0)), tile if isinstance(tile, str) else tile[i % len(tile)], ((q[i] + q[i + 1]) / 2, y, z), bev, top=top if isinstance(top, (str, type(None))) else top[int(m.rng.integers(len(top)))], rough=rough, faces=f)

# ---------------------------------------------------------------- nature
def lump(m, c, r, tile, n=7, rows=3, rough=.12, squash=(1, 1, 1), lean=(0, 0), flat=True, size=None, tufts=0, leaf=.40, droop=.35):
    """An uneven ball for leaves and boulders; the texture is laid on face by face, so it keeps one size. tufts: pointed sprigs that break up the outline."""
    c = V(*c); ids = []; g = m.rng; off = g.uniform(0, TAU); leafy = tile.startswith('leaf') or tile in ('heather',); size = size or (1.25 if leafy else MAT.get(tile, 1.1) * 1.3)
    lv = {3: [(-.62, .62), (-.12, 1.0), (.45, .88), (.82, .50)], 2: [(-.5, .80), (.25, .98), (.78, .55)], 1: [(-.3, .95), (.5, .75)]}[rows]
    if flat: lv = [(max(z, -c[2] / (r * squash[2]) - .02), q) for z, q in lv]
    for i, (z, q) in enumerate(lv): ids.append([m.pt(c + V(math.cos(off + i * .4 + TAU * k / n) * r * q * w * squash[0] + lean[0] * z * r, math.sin(off + i * .4 + TAU * k / n) * r * q * w * squash[1] + lean[1] * z * r, (z + g.uniform(-.07, .07)) * r * squash[2])) for k, w in ((k, 1 + g.uniform(-rough, rough)) for k in range(n))])
    def add(I):
        P = [m.v[i] for i in I]; nn = norm(np.cross(P[1] - P[0], P[2] - P[0])); q = sum(P) / 3; x = norm(np.cross(V(0, 0, 1), nn)) if abs(nn[2]) < .95 else V(1, 0, 0); y = np.cross(nn, x); U = np.array([[(p - q) @ x / size, (p - q) @ y / size] for p in P]); k = max(1, np.ptp(U[:, 0]) / .98, np.ptp(U[:, 1]) / .98); U = U / k; lo, hi = U.min(0), U.max(0); o = [g.uniform(-lo[a], max(-lo[a], 1 - hi[a])) for a in (0, 1)]
        if leafy: o[1] = -lo[1] + max(0, 1 - (hi[1] - lo[1])) * min(1, max(0, .5 + (q[2] - c[2]) / (r * 1.6) + g.uniform(-.2, .2)))
        if not leafy and tile != 'gold':                           # one picture over the whole stone, from the side a face looks to, so it runs on over the edges
            b = max(size * .9, 2.25 * r * max(squash)); d = int(np.argmax(np.abs(nn) * (1, 1, 1.25))); U = [((p - c)[(1, 0, 0)[d]] / b + .5, (p - c)[(2, 2, 1)[d]] / b + .5) for p in P]; o = (0, 0)
        m.face(list(I), [m.uvp(tile, u[0] + o[0], u[1] + o[1]) for u in U])
    N = len(lv); top = m.pt(c + V(lean[0] * r, lean[1] * r, r * squash[2]))
    for i in range(N - 1):
        for k in range(n): k2 = (k + 1) % n; a, b, c2, d = ids[i][k], ids[i][k2], ids[i + 1][k2], ids[i + 1][k]; (add((a, b, c2)), add((a, c2, d))) if (i + k) % 2 else (add((a, b, d)), add((b, c2, d)))
    for k in range(n): add((ids[-1][k], ids[-1][(k + 1) % n], top))
    if not flat:
        bot = m.pt(c + V(0, 0, -.75 * r * squash[2]))
        for k in range(n): add((ids[0][(k + 1) % n], ids[0][k], bot))
    for t in range(tufts): a = off + 2.4 * t; z = -.50 + 1.25 * ((t * .618) % 1); q = math.sqrt(max(.05, 1 - z * z)); sprig(m, c + V(math.cos(a) * q, math.sin(a) * q, z) * r * V(*squash) * .90, V(math.cos(a) * q, math.sin(a) * q, z - droop), r * leaf * g.uniform(.8, 1.25), tile)
def sprig(m, p, d, L, tile):
    """A pointed bunch of leaves: a folded diamond that stands out from a crown, seen from above and below."""
    d = norm(d); x = norm(np.cross(V(0, 0, 1), d)) * L * (.62 if tile.startswith('leaf') else .42); h = norm(np.cross(d, x)) * L * .20; a, b, t, k = p - x, p + x, p + d * L, p + d * L * .35 + h; i = [m.pt(a), m.pt(b), m.pt(t), m.pt(k)]; o = m.rng.uniform(0, .45, 2); u = [(0, 0), (.5, 0), (.25, .5), (.25, .2)]; f = lambda *q: m.face([i[j] for j in q], [m.uvp(tile, o[0] + u[j][0], o[1] + u[j][1]) for j in q]); f(0, 3, 2)if False else f(0, 2, 3) if (np.cross(t - a, k - a) @ h) > 0 else f(0, 3, 2); f(2, 1, 3) if (np.cross(b - t, k - t) @ h) > 0 else f(2, 3, 1); f(0, 1, 2) if (np.cross(b - a, t - a) @ h) < 0 else f(0, 2, 1)
def limb(m, p, q, tile, n=5, caps=(False, False)): m.tube(p, q, tile, n=n, caps=caps)
def trunk(m, pts, rs, tile='bark', roots=5, n=8, spread=2.0, rise=.55):
    m.tube(pts, rs, tile, n=n, caps=(False, False)); r = rs[0]
    for k in range(roots): a = k * TAU / roots + m.rng.uniform(-.25, .25); q = m.rng.uniform(.85, 1.2); m.loft([(math.cos(a) * r * .45, math.sin(a) * r * .45, rise, r * .42), (math.cos(a) * r * 1.15 * q, math.sin(a) * r * 1.15 * q, rise * .36, r * .30), (math.cos(a + .2) * r * spread * q, math.sin(a + .2) * r * spread * q, -.03, r * .12)], tile, n=5, auto=True, caps=(False, False))
def blades(m, c, r, h, n, tile, w=.05, lean=.5, up=.2):
    """Tall grass: n folded blades that bend outwards; two thin faces each, seen from both sides."""
    for i in range(n):
        a = TAU * i / n * 1.618 * 1.3 + m.rng.uniform(-.3, .3); q = r * math.sqrt((i + .5) / n); b = V(c[0] + math.cos(a) * q * .5, c[1] + math.sin(a) * q * .5, 0); H = h * m.rng.uniform(.65, 1.1); L = lean * H * (.3 + q / r * .8); d = V(math.cos(a), math.sin(a), 0); x = V(-d[1], d[0], 0) * w * m.rng.uniform(.8, 1.2); mid = b + d * L * .35 + V(0, 0, H * .62); tip = b + d * L + V(0, 0, H)
        i0, i1, i2, i3, i4 = m.pt(b - x), m.pt(b + x), m.pt(mid + x * .8), m.pt(mid - x * .8), m.pt(tip); s = m.rng.uniform(0, .8)
        j0, j1, j2, j3, j4 = (m.pt(m.R.T @ (m.v[i] - m.T) / 1) if False else m.back(i) for i in (i0, i1, i2, i3, i4)); bk = {i0: j0, i1: j1, i2: j2, i3: j3, i4: j4}
        for f in ((i0, i1, i2, i3), (i3, i2, i4)): u = [(s, 0), (s + .18, 0), (s + .18, .6), (s, .6)] if len(f) == 4 else [(s, .6), (s + .18, .6), (s + .09, 1)]; m.face(list(f), [m.uvp(tile, *v) for v in u]); m.face([bk[q] for q in f][::-1], [m.uvp(tile, *v) for v in u][::-1])
def boulder(m, c, r, tile='mossrock', squash=(1, 1, .8), n=8, lean=(0, 0), rows=3, rough=.16): lump(m, (c[0], c[1], c[2] + r * squash[2] * .30), r, tile, n, rows, rough, squash, lean, True)

# ---------------------------------------------------------------- fire and light
def flame(m, x, y, z, h=.4, r=.1, tile='fire', n=5, turn=0):
    with m.at((x, y, z), rz(turn)): m.loft([(0, 0, 0, r * .45), (r * .15, 0, h * .24, r), (-r * .2, 0, h * .58, r * .58), (r * .25, 0, h, 0)], tile, n=n, caps=(True, False))
def flames(m, x, y, z, r=.3, h=.8, tile='fire'):
    for dx, dy, q, k, t in ((0, 0, 1, 1, 0), (.55, .15, .62, .64, 40), (-.5, .30, .66, .72, 90), (.05, -.55, .60, .56, 160), (-.25, -.45, .5, .42, 210)): flame(m, x + dx * r, y + dy * r, z, h * k, r * .62 * q, tile, 5, t)
def candle(m, x, y, z=0, h=.18, r=.032, lit=True, n=5, fl=.085):
    w = m.rng.uniform(-.006, .006, 2); m.loft([(x, y, z, r * 1.55), (x, y, z + .025, r * 1.05), (x + w[0], y + w[1], z + h, r * .85)], 'wax', n=n)
    if lit: flame(m, x + w[0], y + w[1], z + h, fl, .020 + r * .18, n=4)
def chain(m, a, b, n=None, r=.045, tile='irondark', sag=0):
    """Chain links from a to b, every second one turned a quarter."""
    a, b = V(*a), V(*b); L = np.linalg.norm(b - a); n = n or max(2, round(L / (r * 3.0)))
    P = [a + (b - a) * i / n + V(0, 0, -sag * math.sin(math.pi * i / n)) for i in range(n + 1)]
    for i in range(n):
        p, q = P[i], P[i + 1]; l = np.linalg.norm(q - p)
        with m.at((p + q) / 2, aim(q - p) @ rz(90 * (i % 2))): 
            for s in (-1, 1): m.box((r * .42, r * .5, l * 1.16), tile, (s * r * .62, 0, 0), faces=('x' if s < 0 else 'X') + 'yY')
            for s in (-1, 1): m.box((r * 1.66, r * .5, r * .42), tile, (0, 0, s * l * .58), faces=('z' if s < 0 else 'Z') + 'yY')
def sconce(m, x, y, z, h=.55):
    """Wall torch in an iron bracket; the wall is at y."""
    m.block((.14, .05, .34), 'irondark', (x, y - .024, z - .18), .015, faces='xXyZ'); m.tube([(x, y - .03, z - .08), (x, y - .18, z - .12), (x, y - .25, z + .02)], .022, 'irondark', n=5); m.loft([(x, y - .25, z - .02, .05), (x, y - .25, z + .05, .085), (x, y - .25, z + .09, .088)], 'rust', n=7, caps=(False, False))
    m.loft([(x, y - .25, z - .30, .022), (x, y - .25, z + .12, .038), (x, y - .25, z + .24, .055)], 'ropewood', n=6, capt='coal'); flames(m, x, y - .25, z + .20, .085, h)

# ---------------------------------------------------------------- bones
def skull(m, x, y, z=0, s=.12, turn=0, tilt=0, n=7, jaw=True):
    with m.at((x, y, z), rz(turn) @ rx(tilt), s / .12):
        m.loft([(0, -.010, .0, .052, .050), (0, -.012, .045, .070, .078), (0, 0, .10, .080, .092), (0, .008, .145, .066, .076), (0, .01, .172, 0)], 'bone', n=n, front='skull', caps=(True, False), sq=2.2)
        if jaw: m.box((.082, .055, .032), 'bone', (0, -.055, .004), faces='xXyZ')
def bone(m, a, b, r=.020, n=5, tile='bone'):
    a, b = V(*a), V(*b); d = b - a; m.loft([(*(a - d * .02), r * .9), (*(a + d * .05), r * 1.75), (*(a + d * .16), r), (*(a + d * .84), r), (*(a + d * .95), r * 1.75), (*(b + d * .02), r * .9)], tile, n=n, auto=True)
def ribs(m, x, y, z, s=1, turn=0, n=4, tile='bone'):
    with m.at((x, y, z), rz(turn), s):
        m.tube([(0, -.02, .06), (0, .22, .09), (0, .48, .05)], [.024, .028, .018], tile, n=4)
        for i in range(n):
            for q in (-1, 1): w = .15 - .012 * i; m.tube([(0, .05 + i * .10, .08), (q * w, .03 + i * .10, .16), (q * w * 1.1, .0 + i * .10, .05)], [.015, .014, .006], tile, n=3, caps=(False, False))
def skeleton(m, z=0, tile='bone', L=1.6):
    """A dead man on his back, head at +X, about 1.6 m, arms crossed."""
    skull(m, L / 2 - .10, 0, z + .03, .12, turn=-90, tilt=-70)
    with m.at((L / 2 - .24, 0, z), rz(90)): ribs(m, 0, 0, 0, 1)
    for s in (-1, 1): bone(m, (.34, s * .17, z + .06), (.10, s * .19, z + .06), .016, 4); bone(m, (.10, s * .19, z + .07), (.34, s * .02, z + .19), .014, 4); bone(m, (-.02, s * .08, z + .05), (-.40, s * .10, z + .07), .021, 4); bone(m, (-.42, s * .10, z + .06), (-.76, s * .08, z + .04), .018, 4)
    m.ball((0, 0, z + .05), (.07, .12, .045), tile, n=6, rows=1)

# ---------------------------------------------------------------- wood and cloth
def barrel(m, x, y, z=0, r=.30, h=.82, top='boards', n=10): m.loft([(x, y, z, r * .84), (x, y, z + h * .25, r * .97), (x, y, z + h * .5, r), (x, y, z + h * .75, r * .97), (x, y, z + h, r * .84)], 'staves', n=n, caps=(False, False), wrap=2); m.loft([(x, y, z + h, r * .84), (x, y, z + h, r * .74), (x, y, z + h - .05, r * .74)], 'wood', n=n, caps=(False, True), capt=top)
def crate(m, x, y, z=0, s=.7, turn=0, h=None):
    with m.at((x, y, z), rz(turn)): m.block((s, s, h or s), 'crate', bev=s * .035, side='ropewood')
def sack(m, x, y, z=0, r=.24, tile='sack'): w = m.rng.uniform(-.03, .03, 2); m.loft([(x, y, z, r * .85), (x, y, z + r * .55, r * 1.05), (x + w[0], y + w[1], z + r * 1.3, r * .82), (x + w[0], y, z + r * 1.75, r * .30), (x + w[0], y, z + r * 1.85, r * .24), (x + w[0], y, z + r * 2.15, r * .44)], tile, n=8, wrap=1)
def post(m, x, y, z0, z1, w=.16, tile='beam', cap=None, bev=.02):
    m.block((w, w, z1 - z0), tile, (x, y, z0), bev, top='wood')
    if cap: m.loft([(x, y, z1, w * .75), (x, y, z1 + w * .25, w * .75), (x, y, z1 + w * .9, 0)], cap, n=4, sq=9, caps=(True, False))
def log(m, a, b, r=.11, n=7, tile='bark'): m.loft([(*a, r), (*b, r * .94)], tile, n=n, auto=True, capt='rings')
def logs(m, x, y, z=0, L=1.0, r=.10, rows=(5, 4, 3), axis='x'):
    for j, c in enumerate(rows):
        for i in range(c): o = (i - (c - 1) / 2) * r * 2.02; zz = z + r + j * r * 1.74; q = m.rng.uniform(-.05, .05); k = m.rng.uniform(.9, 1.05); log(m, (x - L / 2 + q, y + o, zz) if axis == 'x' else (x + o, y - L / 2 + q, zz), (x + L / 2 + q, y + o, zz) if axis == 'x' else (x + o, y + L / 2 + q, zz), r * k, 6)
def hang(m, P, tile, thick=.02, two=True):
    """A hanging cloth from corner rows: P[i][j], rows from the top down. Seen from both sides."""
    R, C = len(P), len(P[0]); g = [[m.pt(p) for p in r] for r in P]; w = [[m.pt(V(*p)) for p in r] for r in P] if two else None
    for i in range(R - 1):
        for j in range(C - 1):
            u = [(j / (C - 1), 1 - (i + 1) / (R - 1)), ((j + 1) / (C - 1), 1 - (i + 1) / (R - 1)), ((j + 1) / (C - 1), 1 - i / (R - 1)), (j / (C - 1), 1 - i / (R - 1))]; m.face([g[i + 1][j], g[i + 1][j + 1], g[i][j + 1], g[i][j]], [m.uvp(tile, *q) for q in u])
            if two: m.face([w[i][j], w[i][j + 1], w[i + 1][j + 1], w[i + 1][j]], [m.uvp(tile, *q) for q in u[::-1]])
def web(m, o, a, b, n=4, sag=.16, r=.006):
    """A cobweb between two edges that meet in o: threads from o outwards and cross threads that sag. a, b: the far ends."""
    o, a, b = V(*o), V(*a), V(*b); T = [a + (b - a) * i / n for i in range(n + 1)]; T = [o + (t - o) * (1 - .18 * math.sin(math.pi * i / n)) for i, t in enumerate(T)]
    def thread(p, q, w=r): d = norm(q - p); nn = norm(np.cross(a - o, b - o)); x = np.cross(d, nn) * w; I = [m.pt(p - x), m.pt(p + x), m.pt(q + x * .6), m.pt(q - x * .6)]; u = [(0, 0), (.1, 0), (.1, 1), (0, 1)]; m.face(I, [m.uvp('web', *v) for v in u]); m.face([m.back(i) for i in I[::-1]], [m.uvp('web', *v) for v in u])
    for t in T: thread(o, t, r * 1.2)
    for k in (.28, .48, .68, .88):
        for i in range(n): p, q = o + (T[i] - o) * k, o + (T[i + 1] - o) * k; c = (p + q) / 2 + (o - (p + q) / 2) * sag; thread(p, c); thread(c, q)
def plank(m, c, size, turn=0, tile='woodgrey', tilt=0, bev=.01, roll=0):
    with m.at(c, rz(turn) @ ry(tilt) @ rx(roll)): m.block(size, tile, (0, 0, -size[2] / 2), bev, faces='xXyYZ' if not (tilt or roll) else 'xXyYZ')
def nails(m, pts, r=.02, tile='irondark'):
    for p in pts: m.ball(p, r, tile, n=5, rows=1)
