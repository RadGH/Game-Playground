"""Pack `graves`: the moor outside the town: gravestones, family crypts, fences, trees, cliffs and what people left behind. Ids start with moor-.

Pieces that join (fence, stone wall, cliff) fill square tiles and meet at the MIDDLE of a tile's sides: fence and stone wall on a 2 m tile, cliffs on a 4 m tile.
A straight piece runs along x; a corner joins its +x side to its +y side (cliff corners: see cliff()). Turn them by 90 degrees to fit.
"""
from world_parts import *
TILE2, TILE4 = dict(on='tile', size=[2, 2]), dict(on='tile', size=[4, 4])
def info(m, **k): m.info.update(**k); return m

# ---------------------------------------------------------------- gravestones
def bevelled(m, O, t, tile, side, b=.03, picture=None, back=None):
    """An upright stone from an outline (x, z) anticlockwise as seen from the front, with worn edges; picture: a tile laid whole over the front."""
    O = [V(*p) for p in O]; c = sum(O) / len(O); w = max(p[0] for p in O) - min(p[0] for p in O); h = max(p[1] for p in O); n = len(O); inn = [p + (c - p) * min(.4, b * 1.6 / max(.05, np.linalg.norm(c - p))) for p in O]; low = [p[1] < .02 for p in O]; inn = [V(i[0], p[1]) if l else i for i, p, l in zip(inn, O, low)]
    fo, fi, bo, bi = ([m.pt((p[0], y, p[1])) for p in L] for L, y in ((O, -t / 2 + b), (inn, -t / 2), (O, t / 2 - b), (inn, t / 2)))
    def uv(p, k): 
        if k and k not in MAT: return m.uvp(k, .5 + p[0] / w, p[1] / h)
        return m.uvp(k, .5 + p[0] / MAT[k], min(1, p[1] / MAT[k]) if h <= MAT[k] else p[1] / h)
    m._tile = tile; m.face(fi, [uv(p, picture or tile) for p in inn]); m.face(bi[::-1], [uv(p, back or tile) for p in inn][::-1])
    for i in range(n):
        j = (i + 1) % n
        if low[i] and low[j]: continue
        m.quad([fo[i], fo[j], fi[j], fi[i]], [m.v[q] for q in (fo[i], fo[j], fi[j], fi[i])], side); m.quad([bo[j], bo[i], bi[i], bi[j]], [m.v[q] for q in (bo[j], bo[i], bi[i], bi[j])], side); m.quad([bo[i], bo[j], fo[j], fo[i]], [m.v[q] for q in (bo[i], bo[j], fo[j], fo[i])], side)
def arc(r, z, n, a0=0., a1=math.pi, cx=0, sx=1): return [(cx + math.cos(a0 + (a1 - a0) * i / n) * r * sx, z + math.sin(a0 + (a1 - a0) * i / n) * r) for i in range(n + 1)]
def turfs(m, w, d, n=6, h=.20, tile='drygrass'):
    """Grass that grows round the foot of a stone."""
    for i in range(n): a = TAU * i / n + m.rng.uniform(-.3, .3); blades(m, (math.cos(a) * w, math.sin(a) * d), .08, h * m.rng.uniform(.7, 1.2), 5, tile, .030, .55)
def grave(k):
    def fn():
        m = Model(f'grave-{k}'); g = m.rng; tilt = [(0, 0), (-7, 4), (3, -3), (9, -6), (0, 0), (-4, 8), (2, 1), (0, 0)][k - 1]; d = .55
        with m.at((0, 0, -.05), rx(tilt[0]) @ ry(tilt[1])):
            if k == 1: bevelled(m, [(-.34, 0), (.34, 0)] + arc(.34, .72, 7), .16, 'gstone', 'gstone', .03, 'grave_crown')
            if k == 2: bevelled(m, [(-.38, 0), (.38, 0), (.38, .78), (.30, .86), (.24, .86), (0, 1.14), (-.24, .86), (-.30, .86), (-.38, .78)], .17, 'bstone', 'bstone', .03, 'grave_candle')
            if k == 3: m.block((.86, .36, .20), 'gstone', (0, 0, 0), .04, rough=.01); bevelled(m, [(-.32, .18), (.32, .18), (.32, .88)] + arc(.22, .88, 5) + [(-.32, .88)], .17, 'gstone', 'gstone', .03, 'grave_rose')
            if k == 4: bevelled(m, [(-.30, 0), (.30, 0), (.31, .66), (.17, .80), (.10, .70), (-.05, .88), (-.18, .80), (-.30, .62)], .15, 'bstone', 'bstone', .03, 'grave_star')
            if k == 5: m.block((.66, .66, .22), 'gstone', (0, 0, 0), .05, rough=.01); m.block((.46, .46, .14), 'cstone', (0, 0, .21), .04); m.block((.32, .32, .78), 'gstone', (0, 0, .34), .04, taper=.72); m.loft([(0, 0, 1.11, .17), (0, 0, 1.15, .20), (0, 0, 1.20, .17), (0, 0, 1.38, 0)], 'cstone', n=4, sq=9, caps=(False, False))
            if k == 6: bevelled(m, [(-.25, 0), (.25, 0), (.27, .66), (.20, .84), (.02, .92), (-.16, .88), (-.27, .72)], .20, 'mossrock', 'mossrock', .05)
            if k == 7:
                for s in (-.46, .46): bevelled(m, [(s - .40, 0), (s + .40, 0)] + arc(.40, .62, 6, cx=s), .16, 'bstone', 'bstone', .03) if False else None
                bevelled(m, [(-.66, 0), (.66, 0), (.66, .62)] + arc(.31, .66, 5, cx=.34)[1:-1] + [(.0, .74)] + arc(.31, .66, 5, cx=-.34)[1:-1] + [(-.66, .62)], .18, 'gstone', 'gstone', .035); [m.sheet([(s * .34 - .25, -.096, .16), (s * .34 + .25, -.096, .16), (s * .34 + .25, -.096, .74), (s * .34 - .25, -.096, .74)], t) for s, t in ((-1, 'grave_rose'), (1, 'grave_candle'))]
            if k == 8:                                             # a slab that lies on the grave
                m.block((.92, 1.86, .18), 'bstone', (0, -.5, .03), .04, rough=.01); m.block((.74, 1.66, .10), 'gstone', (0, -.5, .20), .03, rough=.006); m.sheet([(-.33, -1.0, .303), (.33, -1.0, .303), (.33, -.30, .303), (-.33, -.30, .303)], 'grave_crown'); m.sheet([(-.18, .0, .303), (.18, .0, .303), (.18, .26, .303), (-.18, .26, .303)], 'rose')
        if k != 8: turfs(m, .40 + (k == 7) * .25, .16 + (k in (3, 5)) * .18, 5 + (k % 3))
        else: turfs(m, .52, 1.0, 7); m.info.update(footprint=[.95, 1.9], solid=False)
        if k in (1, 3): candle(m, .22, -.34, 0, .12, .035); candle(m, .30, -.30, 0, .07, .035); m.info['light'] = warm(.25, -.34, .25, 2)
        if k not in (8,): m.info['footprint'] = [[.72, .3], [.8, .3], [.86, .4], [.66, .3], [.68, .68], [.6, .3], [1.36, .3]][k - 1]
        return m
    return fn
def stonecross(k):
    """Old standing stones in the shape of a cross inside a ring, the sign of the crossroads (not of a church)."""
    def fn():
        m = Model(f'cross-{k}'); t = .2; m.block((.80, .56, .24), 'gstone', (0, 0, -.02), .05, rough=.012)
        with m.at((0, 0, .18), rx((0, -6)[k - 1]) @ ry((0, 7)[k - 1]), (1, .86)[k - 1]):
            m.block((.26, t, .80), 'cstone', (0, 0, 0), .03, taper=.86); z = 1.06; n = 12; Q = []
            for r in (.36, .25): Q.append(([m.pt((math.cos(TAU * i / n) * r, -.07, z + math.sin(TAU * i / n) * r)) for i in range(n)], [m.pt((math.cos(TAU * i / n) * r, .07, z + math.sin(TAU * i / n) * r)) for i in range(n)]))
            (oF, oB), (iF, iB) = Q
            for i in range(n):
                j = (i + 1) % n
                for q in ((oF[i], oF[j], iF[j], iF[i]), (oB[j], oB[i], iB[i], iB[j]), (oB[i], oB[j], oF[j], oF[i]), (iF[i], iF[j], iB[j], iB[i])): m.quad(list(q), [m.v[a] for a in q], 'gstone')
            for a in ((0, 90, 180) if k == 1 else (0, 90)):
                with m.at((0, 0, z), ry(a)): m.loft([(0, 0, .0, .10, .10), (0, 0, .30, .10, .10), (0, 0, .44, .155, .105)], 'cstone', n=4, sq=9, caps=(False, True))
            m.plate([(x * .17, z + y * .17) for x, y in circle(1, 8)], .25, 'rose', edge='gstone')
        turfs(m, .46, .34, 6); m.info['footprint'] = [.8, .56]; return m
    return fn
def open_grave():
    """A grave dug this morning: banks of earth round a black pit (all of it above z = 0, so it works on ground without a hole), with a heap, a spade and a lantern that still burns."""
    m = Model('open-grave'); m.sunk = True; m.soft = .6; x, y, d, Z = .48, 1.05, .015, .34
    for a, b in (((x, -y), (-x, -y)), ((-x, -y), (-x, y)), ((-x, y), (x, y)), ((x, y), (x, -y))): (ax, ay), (bx, by) = a, b; m.sheet([(ax, ay, d), (bx, by, d), (bx, by, Z), (ax, ay, Z)], 'soil')
    m.sheet([(-x, -y, d), (x, -y, d), (x, y, d), (-x, y, d)], 'void'); n = 7; g = m.rng
    R = [(x, -y), (x, 0), (x, y), (0, y), (-x, y), (-x, 0), (-x, -y), (0, -y)]; A = [m.pt((p[0], p[1], Z)) for p in R]; B = [m.pt((p[0] * 1.28 + g.uniform(-.04, .04), p[1] * 1.14 + g.uniform(-.04, .04), Z - .02)) for p in R]; C = [m.pt((p[0] * 1.85 + g.uniform(-.06, .06), p[1] * 1.42 + g.uniform(-.06, .06), -.02)) for p in R]
    for i in range(8):
        j = (i + 1) % 8
        for P, Q in ((A, B), (B, C)): m.quad([Q[i], Q[j], P[j], P[i]], [m.v[q] for q in (Q[i], Q[j], P[j], P[i])], 'soil')
    lump(m, (1.25, .15, -.02), .62, 'soil', 9, 2, .16, (.85, 1.5, .85)); [boulder(m, (1.25 + a, .2 + b, .0), .09, 'rock', n=5, rows=1) for a, b in ((-.5, -.7), (.45, -.6), (.2, .95))]
    with m.at((1.22, -.10, .34), rz(20) @ rx(-14)): m.tube([(0, 0, .0), (0, 0, 1.0)], .022, 'wood', n=5); m.box((.24, .05, .05), 'wood', (0, 0, 1.0)); m.block((.24, .03, .34), 'iron', (0, 0, -.26), .008)
    for s in (-1, 1): plank(m, (s * .0 + (-.1 if s < 0 else .15), s * 1.16, Z + .04), (1.5, .17, .04), s * 4)
    lantern(m, -.85, -.95, 0); coffinish = None; return info(m, solid=False, footprint=[1.5, 2.7], blocks=[[-.5, -1.05, .5, 1.05], [.75, -.7, 1.75, 1.0]], light=warm(-.85, -.95, .35, 4))
def lantern(m, x, y, z, s=1., hang_=False, lit=True):
    """An iron lantern 0.42 m high; z is its foot, or the top of its ring when it hangs."""
    with m.at((x, y, z - .46 * s if hang_ else z), None, s):
        m.block((.22, .22, .04), 'irondark', bev=.01); m.box((.15, .15, .22), 'lantern' if lit else 'windowdark', (0, 0, .15), faces='xXyY', full=True); m.loft([(0, 0, .26, .16), (0, 0, .29, .155), (0, 0, .37, .05), (0, 0, .41, .03)], 'irondark', n=4, sq=9, caps=(True, True)); m.tube([(-.05, 0, .39), (0, 0, .46), (.05, 0, .39)], .010, 'irondark', n=3, caps=(False, False))
        for a in (-1, 1):
            for b in (-1, 1): m.box((.025, .025, .24), 'irondark', (a * .085, b * .085, .15), faces='xXyY')
def mausoleum(k):
    """A family crypt 3 m wide: 1 has a gabled stone roof and a shut door, 2 a round roof, an iron gate and candles inside."""
    def fn():
        m = Model(f'mausoleum-{k}'); W, D, H = 1.45, 1.75, 2.5; m.block((W * 2 + .7, D * 2 + .7, .22), 'mossrock', bev=.06, rough=.01); m.block((W * 2 + .30, D * 2 + .30, .16), 'gstone', (0, 0, .21), .04); m.block((1.5, .42, .20), 'gstone', (0, -D - .48, 0), .05, rough=.01)
        z0 = .36
        for a, b, s0 in (((W, -D), (W, D), 2), ((W, D), (-W, D), 5), ((-W, D), (-W, -D), 7)): course(m, a, b, z0, H, 'ashlar', s0, 0)
        for a, b in ((-W, -.52), (.52, W)): course(m, (a, -D), (b, -D), z0, H, 'ashlar', a + 3, 0)
        r = .52; zs = 1.75; n = 6; A = [(math.cos(math.pi * i / n) * r, zs + math.sin(math.pi * i / n) * r) for i in range(n + 1)]
        for (x0, a0), (x1, a1) in zip(A, A[1:]): m.face([m.pt((x1, -D, a1)), m.pt((x0, -D, a0)), m.pt((x0, -D, H)), m.pt((x1, -D, H))], [m.uvp('ashlar', x + 3, min(1, (z - 1.2) / 1.2)) for x, z in ((x1, a1), (x0, a0), (x0, H), (x1, H))])
        for (x0, a0), (x1, a1) in zip(A, A[1:]): q = V((x0 + x1) / 2, 0, (a0 + a1) / 2 - zs); t = math.degrees(math.atan2(q[2], q[0]));  exec('') if False else None
        for i in range(n): t = 180 * (i + .5) / n; c = math.cos(math.radians(t)), math.sin(math.radians(t)); m_ = m.at((c[0] * (r + .12), -D - .05, zs + c[1] * (r + .12)), ry(90 - t)); m_.__enter__(); m.box((.30 + .02 * (i % 2), .30, .26), 'cstone', taper=(1.28, 1)); m_.__exit__()
        for s in (-1, 1): m.block((.26, .30, zs - .36), 'cstone', (s * (r + .12), -D - .05, .36), .03); 
        for s in (-1, 1):                                          # corner piers
            for q in (-1, 1): m.block((.34, .34, H - .36), 'gstone', (s * W, q * D, .36), .04); m.block((.44, .44, .14), 'cstone', (s * W, q * D, .36), .03)
        m.block((W * 2 + .55, D * 2 + .55, .20), 'cstone', (0, 0, H), .05); z = H + .19
        if k == 1:
            m.plate([(-.6, .36), (.6, .36), (.6, 2.3), (-.6, 2.3)], .06, 'void') if False else None
            with m.at((0, -D + .14, .36)): m.plate([(-r, 0), (r, 0)] + [(a, b - .36) for a, b in A], .08, 'cryptdoor', edge='ropewood')
            e, R = W + .42, 1.15
            for s in (-1, 1):
                for j in range(3):
                    a, b = j / 3, (j + 1) / 3; P = [(s * e * (1 - a), -D - .34, z + R * a + .10), (s * e * (1 - a), D + .34, z + R * a + .10), (s * e * (1 - b) - s * .0, D + .34, z + R * b + .04), (s * e * (1 - b), -D - .34, z + R * b + .04)]; P = P if s > 0 else P[::-1]; P = P if s > 0 else [P[0], P[1], P[2], P[3]]
                    Q = [V(*p) for p in P]; 
                    if s < 0: Q = [Q[2], Q[3], Q[0], Q[1]]
                    for c in range(4): u0, u1 = c / 4, (c + 1) / 4; S = [Q[0] + (Q[1] - Q[0]) * u0, Q[0] + (Q[1] - Q[0]) * u1, Q[3] + (Q[2] - Q[3]) * u1, Q[3] + (Q[2] - Q[3]) * u0]; m.sheet(S, ('gstone', 'mossrock', 'gstone', 'gstone', 'bstone')[(c * 2 + j + (s > 0)) % 5])
                    L = [Q[0], Q[1], Q[1] - V(0, 0, .12), Q[0] - V(0, 0, .12)]; m.sheet([L[3], L[2], L[1], L[0]], 'cstone')
            for q in (-1, 1): y = q * (D + .30); P = [(-e, z), (e, z), (0, z + R + .04)]; P = P if q < 0 else P[::-1]; m.face([m.pt((x, y, h)) for x, h in P], [m.uvp('ashlar', x + 2, (h - z) / 1.3) for x, h in P]); [m.beam((s * (e + .04), y - q * .0, z + .06), (0, y, z + R + .12), .20, .17, 'cstone') for s in (-1, 1)]
            m.beam((0, -D - .42, z + R + .12), (0, D + .42, z + R + .12), .20, .18, 'cstone')
            with m.at((0, -D - .33, z + .28)): m.plate([(-.24, -.18), (.24, -.18), (.24, .30), (-.24, .30)], .08, 'crownstone', edge='cstone')
        else:
            m.sheet([(-r, -D + .5, .36), (r, -D + .5, .36), (r, -D + .5, 2.3), (-r, -D + .5, 2.3)], 'wallfill')
            for s in (-1, 1): m.sheet([(s * r, -D + (.5 if s < 0 else 0), .36), (s * r, -D + (0 if s < 0 else .5), .36), (s * r, -D + (0 if s < 0 else .5), 2.0), (s * r, -D + (.5 if s < 0 else 0), 2.0)][::-1], 'wallfill')
            for x, h in ((-.25, .22), (-.05, .32), (.12, .15), (.28, .26)): candle(m, x, -D + .36, .37, h, .045, fl=.11)
            for i in range(5): x = -.4 + i * .2; m.tube([(x, -D + .08, .36), (x, -D + .08, zs + math.sqrt(r * r - x * x))], .018, 'rust', n=4, caps=(False, False))
            for zz in (.6, 1.6): m.box((1.04, .04, .05), 'irondark', (0, -D + .08, zz))
            e = W + .22; n2 = 8; B = [(math.cos(math.pi * i / n2) * e, z + math.sin(math.pi * i / n2) * 1.05) for i in range(n2 + 1)]
            for i in range(n2):
                for c in range(4): y0, y1 = -D - .2 + c * (2 * D + .4) / 4, -D - .2 + (c + 1) * (2 * D + .4) / 4; (x0, a0), (x1, a1) = B[i], B[i + 1]; m.sheet([(x0, y0, a0), (x0, y1, a0), (x1, y1, a1), (x1, y0, a1)], ('gstone', 'mossrock', 'gstone')[(i * 2 + c) % 3])
            for q in (-1, 1): y = q * (D + .19); m.face([m.pt((x, y, h)) for x, h in (B if q > 0 else B[::-1])][::-1], [m.uvp('ashlar', x + 2, min(1, (h - z) / 1.2)) for x, h in (B if q > 0 else B[::-1])][::-1]); [m.beam((B[i][0] * 1.02, y, B[i][1] + .03), (B[i + 1][0] * 1.02, y, B[i + 1][1] + .03), .24, .16, 'cstone') for i in range(n2)]
            with m.at((0, -D - .22, z + .45)): m.plate([(-.27, -.27), (.27, -.27), (.27, .27), (-.27, .27)], .06, 'rose', edge='cstone')
            m.loft([(0, 0, z + 1.0, .28), (0, 0, z + 1.15, .22), (0, 0, z + 1.24, .30), (0, 0, z + 1.45, .24), (0, 0, z + 1.7, 0)], 'cstone', n=8, caps=(False, False)); m.info['light'] = warm(0, -D - .3, 1.1, 5)
        turfs(m, W + .45, D + .45, 12, .28); return info(m, footprint=[3.6, 4.2])
    return fn

# ---------------------------------------------------------------- fence and stone wall (2 m tiles, joined in the middle of the sides)
def fpost(m, x, y, h=1.12, t=0, w=.13):
    with m.at((x, y, -.02), rz(t) @ rx(m.rng.uniform(-3, 3)) @ ry(m.rng.uniform(-3, 3))): m.block((w, w, h), 'woodgrey', bev=.02, taper=.9); m.loft([(0, 0, h - .03, w * .62), (0, 0, h + .09, 0)], 'woodgrey', n=4, sq=9, caps=(False, False))
def rails(m, a, b, zs=(.38, .80), sag=.02):
    a, b = V(*a, 0), V(*b, 0); d = norm(b - a); o = V(-d[1], d[0], 0) * .075
    for i, z in enumerate(zs): m.beam(a + V(0, 0, z) - o, b + V(0, 0, z) - o, .045, .13, 'woodgrey')
def fence(kind):
    def fn():
        m = Model('fence-' + kind); k = dict(footprint=[2, .3], cell=TILE2)
        if kind == 'straight': rails(m, (-1, 0), (1, 0)); fpost(m, -.5, 0); fpost(m, .5, 0)
        elif kind == 'corner': rails(m, (0, 0), (1, 0)); rails(m, (0, 1), (0, 0)); fpost(m, 0, 0, 1.2, 0, .16); fpost(m, .62, .0); fpost(m, 0, .62); k.update(footprint=[1.2, 1.2], blocks=[[-.12, -.12, 1, .12], [-.12, -.12, .12, 1]])
        elif kind == 'end': rails(m, (-1, 0), (.06, 0)); fpost(m, -.5, 0); fpost(m, 0, 0, 1.25, 0, .16); k.update(blocks=[[-1, -.12, .12, .12]])
        elif kind == 'broken':
            fpost(m, -.5, 0); m.beam((-1, -.075, .38), (.1, -.075, .36), .045, .13, 'woodgrey'); m.beam((-1, -.075, .80), (.35, -.13, .10), .045, .13, 'woodgrey'); m.beam((1, -.075, .80), (.55, -.075, .78), .045, .13, 'woodgrey'); m.beam((1, -.075, .38), (.2, -.12, .05), .045, .13, 'woodgrey')
            with m.at((.5, 0, 0), ry(24) @ rx(10)): m.block((.13, .13, .95), 'woodgrey', (0, 0, -.05), .02)
            plank(m, (.2, -.42, .03), (.9, .13, .045), 24); blades(m, (.1, .05), .25, .4, 7, 'drygrass', .03); k.update(solid=False)
        else:
            for s in (-1, 1): fpost(m, s * .86, 0, 1.35, 0, .17)
            with m.at((-.78, -.0, 0), rz(-64 if kind == 'gate-open' else 0)):
                for z in (.30, .62, .94): m.beam((0, 0, z), (1.54, 0, z), .04, .11, 'woodgrey')
                for x in (.06, 1.48): m.beam((x, -.035, .18), (x, -.035, 1.06), .10, .04, 'woodgrey')
                m.beam((.08, -.035, .28), (1.46, -.035, .96), .04, .09, 'woodgrey'); [m.box((.30, .03, .06), 'rust', (.12, -.066, z)) for z in (.30, .94)]
            for s in (-1, 1): m.beam((s * .9, -.075, .38), (s, -.075, .38), .045, .13, 'woodgrey'); m.beam((s * .9, -.075, .80), (s, -.075, .80), .045, .13, 'woodgrey')
            if kind == 'gate-open': k.update(blocks=[[-1, -.12, -.74, .12], [.74, -.12, 1, .12]], solid=True)
            else: k['open'] = 'moor-fence-gate-open'
        return info(m, **k)
    return fn
def wallrun(m, a, b, h=.92, ends=(False, False), s0=0, tops=None, cap=True):
    """A dry stone wall from a to b (along x or y): two faces, a row of stones on top."""
    a, b = V(*a), V(*b); L = np.linalg.norm(b - a); ang = math.degrees(math.atan2(b[1] - a[1], b[0] - a[0])); t = .24
    with m.at(((a + b)[0] / 2, (a + b)[1] / 2, 0), rz(ang)):
        x = L / 2; course(m, (-x, -t), (x, -t), 0, h, 'field', s0, 0); course(m, (x, t), (-x, t), 0, h, 'field', s0 + 5, 0); course(m, (x, -t), (x, t), 0, h, 'field', 3, 0); course(m, (-x, t), (-x, -t), 0, h, 'field', 4, 0)
        if cap: row(m, -x, x, 0, h - .02, .60, .17, max(2, round(L / .48)), 'gstone', top=('mossrock', 'gstone', 'gstone', 'bstone'), bev=.05, rough=.018, uneven=.05)
def stonewall(kind):
    def fn():
        m = Model('wall-' + kind, 50); k = dict(footprint=[2, .6], cell=TILE2)
        if kind == 'straight': wallrun(m, (-1, 0), (1, 0))
        elif kind == 'corner': wallrun(m, (.24, 0), (1, 0), s0=1); wallrun(m, (0, .24), (0, 1), s0=2); m.block((.62, .62, 1.06), 'gstone', (0, 0, 0), .05, rough=.01, top='mossrock'); m.block((.74, .74, .18), 'gstone', (0, 0, 1.04), .05, top='gstone', rough=.015); k.update(blocks=[[-.35, -.35, 1, .3], [-.35, -.35, .3, 1]], footprint=[1.4, 1.4])
        elif kind == 'end': wallrun(m, (-1, 0), (-.2, 0), s0=1); m.block((.62, .62, 1.06), 'gstone', (0, 0, 0), .05, rough=.01); m.block((.74, .74, .18), 'gstone', (0, 0, 1.04), .05, rough=.015); m.ball((0, 0, 1.37), .20, 'gstone', n=8, rows=3); k.update(blocks=[[-1, -.3, .36, .36]])
        elif kind == 'broken':
            wallrun(m, (-1, 0), (-.45, 0), s0=1); wallrun(m, (.62, 0), (1, 0), s0=3); wallrun(m, (-.45, 0), (-.05, 0), .58, s0=2, cap=False); wallrun(m, (-.05, 0), (.62, 0), .30, s0=4, cap=False)
            for x, y, r in ((-.25, 0, .22), (.15, .02, .2), (.42, -.04, .18), (.2, -.48, .17), (-.1, -.58, .12), (.5, -.52, .13), (.35, .46, .16), (-.3, .44, .10)): boulder(m, (x, y, {-.25: .52, .15: .22, .42: .24}.get(x, 0)), r, 'mossrock' if r > .15 else 'gstone', n=7, rows=2)
            blades(m, (.3, -.3), .25, .35, 7, 'drygrass', .03)
        else:                                                     # gate: two piers with an iron leaf
            for s in (-1, 1): m.block((.60, .60, 1.72), 'gstone', (s * .80, 0, 0), .05, rough=.01); m.block((.76, .76, .18), 'cstone', (s * .80, 0, 1.70), .05); m.loft([(s * .8, 0, 1.87, .22), (s * .8, 0, 1.97, .16), (s * .8, 0, 2.08, .20), (s * .8, 0, 2.28, 0)], 'cstone', n=8, caps=(False, False))
            op = kind == 'gate-open'
            with m.at((-.49, 0, 0), rz(-82 if op else 0)):
                for i in range(6): x = .06 + i * .172; h = 1.25 + .28 * math.sin(math.pi * i / 5); m.tube([(x, 0, .08), (x, 0, h)], .016, 'rust', n=4); m.loft([(x, 0, h - .02, .034), (x, 0, h + .12, 0)], 'irondark', n=4, caps=(False, False))
                for z in (.18, 1.10): m.box((.96, .035, .05), 'irondark', (.49, 0, z))
            k.update(blocks=[[-1.1, -.3, -.5, .3], [.5, -.3, 1.1, .3]]) if op else k.update(open='moor-wall-gate-open')
        return info(m, **k)
    return fn

# ---------------------------------------------------------------- posts, people's things
def lamp(lit=True):
    def fn():
        m = Model(f'lamp-{lit}'); m.block((.44, .44, .26), 'gstone', bev=.05, rough=.01)
        with m.at((0, 0, .2), ry(0 if lit else 7) @ rx(0 if lit else -4)):
            m.block((.17, .17, 2.75), 'wood' if lit else 'woodgrey', (0, 0, 0), .025, taper=.85); m.beam((-.12, 0, 2.52), (.66, 0, 2.52), .09, .10, 'wood' if lit else 'woodgrey'); m.beam((.05, 0, 2.05), (.42, 0, 2.48), .06, .06, 'wood' if lit else 'woodgrey'); m.block((.24, .24, .08), 'irondark', (0, 0, 2.74), .02); m.loft([(0, 0, 2.82, .10), (0, 0, 2.98, 0)], 'irondark', n=4, sq=9, caps=(False, False))
            if lit: chain(m, (.56, 0, 2.48), (.56, 0, 2.38), 2, .03); lantern(m, .56, 0, 2.38, 1.25, True)
            else: chain(m, (.56, 0, 2.48), (.56, 0, 2.12), 3, .03); web(m, (.04, .0, 2.46), (.04, .0, 2.1), (.44, .0, 2.46), 4)
        if not lit: 
            with m.at((.72, -.35, .09), rz(30) @ ry(80)): lantern(m, 0, 0, -.2, 1.25, False, False)
        turfs(m, .26, .26, 5); m.info['footprint'] = [.45, .45]
        if lit: m.info['light'] = warm(.56, 0, 2.05, 8)
        return m
    return fn
def branchy(m, p, d, L, r, depth, tile, g, droop=.12, tips=None):
    """A bare bough that forks; tips collects the ends."""
    d = norm(d); side = norm(np.cross(d, V(g.normal(), g.normal(), g.normal()))); q = p + d * L * .5 + side * L * .10; d2 = norm(d + V(0, 0, droop) - side * .25); e = q + d2 * L * .5; n = 5 if r > .12 else 4 if r > .05 else 3; m.tube([p, q, e], [r, r * .72, r * (.48 if depth else .08)], tile, n=n, caps=(False, False))
    if depth == 0:
        if tips is not None: tips.append(e)
        return
    for i in range(2 if depth > 1 or g.random() < .6 else 3):
        a = g.uniform(0, TAU); x = norm(np.cross(d2, V(0, 0, 1) if abs(d2[2]) < .9 else V(1, 0, 0))); y = np.cross(d2, x); s = (x * math.cos(a + i * math.pi) + y * math.sin(a + i * math.pi)) * g.uniform(.45, .85); branchy(m, e if i else p + (q - p) * .0 + (e - p) * .78, d2 + s, L * g.uniform(.58, .78), r * .50, depth - 1, tile, g, droop, tips)
def tree(k):
    """1 big oak, rust; 2 pale birch, gold; 3 wind-bent, brown; 4 tall and dead; 5 dead, twisted, with a hollow."""
    def fn():
        m = Model(f'tree-{k}', 60); m.minao = .55; g = np.random.default_rng(40 + k); tips = []
        H, r, T, leaf, n = {1: (4.6, .62, 'bark', 'leaf_rust', 5), 2: (5.6, .26, 'birch', 'leaf_gold', 5), 3: (3.4, .46, 'barkmoss', 'leaf_brown', 4), 4: (5.2, .50, 'deadbark', None, 5), 5: (2.9, .58, 'deadbark', None, 5)}[k]; lean = {1: (.3, .1), 2: (.25, -.15), 3: (1.5, .3), 4: (-.35, .2), 5: (.5, -.4)}[k]
        P = [V(lean[0] * t ** 1.6 + math.sin(t * 5 + k) * .14 * (k != 2), lean[1] * t ** 1.6 + math.cos(t * 4 + k) * .10, H * t - .02) for t in (0, .16, .42, .72, 1)]; trunk(m, P, [r * q for q in (1.16, .92, .76, .66, .50)], T, 5 if k != 2 else 4, 8 if k != 2 else 7, 2.0, .7 if k != 2 else .35)
        for i in range(n):
            a = TAU * i / n + g.uniform(-.3, .3); t = (.62, .78, .92, 1, 1)[i] if n == 5 else (.7, .85, 1, 1)[i]; p = V(*[np.interp(t, (0, .16, .42, .72, 1), [q[j] for q in P]) for j in range(3)]); up = {1: .55, 2: 1.1, 3: .30, 4: .9, 5: .55}[k]; d = V(math.cos(a) + (.9 if k == 3 else 0), math.sin(a), up + .5 * (t == 1)); branchy(m, p, d, {1: 2.5, 2: 1.9, 3: 2.0, 4: 2.1, 5: 1.9}[k] * g.uniform(.85, 1.15), r * {2: .40}.get(k, .46), 2 if k in (4, 5) else 1, T, g, .10 if k != 3 else -.05, tips)
        if leaf:
            tips.sort(key=lambda p: -p[2]); C = []
            for p in tips:                                         # leaves on two thirds of the boughs, clumps well apart, so the bare wood shows
                if len(C) >= {1: 8, 2: 7, 3: 7}[k] or any(np.linalg.norm(p - c) < {1: 1.15, 2: .75, 3: .9}[k] for c in C): continue
                C.append(p); R = {1: 1.25, 2: .80, 3: 1.0}[k] * g.uniform(.62, 1.15); q = .80 + .24 * min(1, max(0, (p[2] - H * .8) / (H * .8))) + g.uniform(-.05, .05)
                with tinted(**{leaf: (q * 1.02, q, q * .96)}): lump(m, p + V(0, 0, R * .05), R, leaf, 7, 2, .30, (1.1, 1, .60 if k != 2 else .9), flat=False, tufts=12, leaf=.66, droop=.45, size=1.5)
        if k == 5: m.ball((P[1][0] + .02, P[1][1] - r * .84, 1.0), (.16, .08, .28), 'void', n=7, rows=2)
        for _ in range(3): a = g.uniform(0, TAU); blades(m, (math.cos(a) * r * 1.9, math.sin(a) * r * 1.9), .15, .35, 3, 'drygrass', .03)
        return info(m, footprint=[round(r * 2.3, 2)] * 2)
    return fn
def gallows():
    """The hanging tree: dead, one thick bough, an iron cage with bones and a cut rope."""
    m = Model('gallows', 60); m.minao = .55; g = np.random.default_rng(77); T = 'deadbark'; P = [V(0, 0, -.02), V(.05, .05, .8), V(-.12, .1, 2.2), V(-.05, .05, 3.9), V(-.3, .2, 5.2)]; trunk(m, P, [.66, .52, .44, .38, .28], T, 6, 8, 2.1, .8)
    m.tube([(-.1, .08, 3.5), (1.1, 0, 4.05), (2.4, -.05, 4.2), (3.5, 0, 4.0)], [.30, .24, .17, .07], T, n=6, caps=(False, True)); branchy(m, V(2.4, -.05, 4.2), V(.5, .3, 1), 1.1, .08, 1, T, g)
    for a, z in ((150, 4.0), (215, 4.8), (80, 5.1), (300, 5.2), (20, 5.2)): branchy(m, V(-.15, .1, z), V(math.cos(math.radians(a)), math.sin(math.radians(a)), .75), 2.0, .17, 2 if a in (150, 300) else 1, T, g)
    chain(m, (2.5, -.05, 4.1), (2.5, -.05, 3.25), 6, .05); x, z = 2.5, 1.55
    for i in range(6): a = TAU * i / 6; c, s = math.cos(a), math.sin(a); m.tube([(x, -.05, z + 1.72), (x + c * .26, -.05 + s * .26, z + 1.5), (x + c * .30, -.05 + s * .30, z + .6), (x + c * .20, -.05 + s * .20, z)], .018, 'rust', n=3, caps=(False, False))
    for zz, r in ((1.5, .27), (.95, .31), (.45, .30)): m.loft([(x, -.05, z + zz - .03, r), (x, -.05, z + zz + .03, r)], 'irondark', n=8, caps=(False, False))
    m.loft([(x, -.05, z - .02, .22), (x, -.05, z + .03, .22)], 'rust', n=8); skull(m, x, -.12, z + .95, .125, 20, 12)
    with m.at((x, .0, z + .42), rx(70)): ribs(m, 0, 0, 0, .95, 0, 3)
    bone(m, (x - .1, -.1, z + .06), (x + .12, .05, z + .42), .02, 4); bone(m, (x + .1, -.12, z + .05), (x - .08, .02, z + .40), .02, 4)
    m.tube([(1.45, 0, 4.05), (1.46, .0, 3.4), (1.43, .02, 2.95)], .025, 'rope', n=4); m.loft([(1.45, 0, 3.92, .26), (1.45, 0, 4.0, .27)], 'rope', n=7, caps=(False, False)) if False else None
    [blades(m, (math.cos(a) * 1.1, math.sin(a) * 1.1), .15, .35, 4, 'drygrass', .03) for a in (1, 2.4, 4, 5.3)]; return info(m, footprint=[1.5, 1.5])
def thornbush(k):
    def fn():
        m = Model(f'thorns-{k}', 60); g = m.rng; R = (1.0, .65)[k - 1]; lump(m, (0, 0, .0), R * .30, 'leaf_brown', 7, 1, .25, (1.3, 1, .7), tufts=9, leaf=1.0, droop=-.2, size=.9)
        for i in range((22, 13)[k - 1]):
            a = i * 2.4; c, s = math.cos(a), math.sin(a); q = R * g.uniform(.15, .7); l = R * g.uniform(.3, .8); h = R * g.uniform(.35, 1.0); p = V(c * q * .4, s * q * .4, 0); e = V(c * (q + l), s * (q + l), g.uniform(.02, .35)); mid = (p + e) / 2 + V(-s * .15, c * .15, h); m.tube([p, (p + mid) / 2 + V(0, 0, h * .16), mid, e], [.042, .036, .028, .006], 'thorn', n=3, caps=(False, False))
            for t in (.5, .75): w = mid + (e - mid) * (t - .5) * 1.6; d = norm(V(g.normal(), g.normal(), .8)); m.loft([(*w, .016), (*(w + d * .11), 0)], 'thorn', n=3, auto=True, caps=(False, False))
        return info(m, footprint=[R * 1.7, R * 1.6])
    return fn
def heather(k):
    def fn():
        m = Model(f'heather-{k}', 60); g = m.rng; m.minao = .55
        for i, (x, y, r) in enumerate((((0, 0, .36), (.42, .16, .26), (-.30, .28, .24), (.10, -.34, .22)), ((0, 0, .26), (.25, .12, .17)))[k - 1]): lump(m, (x, y, r * .25), r, 'heather', 7, 2, .2, (1.1, 1, .85), tufts=8, leaf=.55, droop=-.5, size=.8)
        blades(m, (0, 0), (.6, .36)[k - 1], .42, (12, 7)[k - 1], 'drygrass', .022); return info(m, solid=False, footprint=[1.2, 1.1] if k == 1 else [.7, .6])
    return fn
def tallgrass(k): 
    def fn(): m = Model(f'grass-{k}', 60); m.minao = .55; blades(m, (0, 0), (.55, .30, .42)[k - 1], (.85, .55, .70)[k - 1], (44, 22, 34)[k - 1], ('drygrass', 'drygrass', 'turf')[k - 1], .045, .6); return info(m, solid=False, footprint=[1.1, 1.1] if k == 1 else [.7, .7])
    return fn
def mushrooms():
    m = Model('mushrooms', 60)
    for x, y, h, r in ((0, 0, .26, .13), (.17, .07, .17, .09), (-.14, .10, .14, .08), (.06, -.17, .11, .07), (-.20, -.10, .08, .05), (.26, -.09, .07, .05)): t = V(x + m.rng.uniform(-.02, .02), y + m.rng.uniform(-.02, .02), h); m.tube([(x, y, 0), (x, y, h * .5), t], [r * .34, r * .24, r * .26], 'stem', n=5, caps=(False, False)); lump(m, t + V(0, 0, r * .12), r, 'cap', 8, 2, .04, (1, 1, .62), flat=False, size=.3)
    turfs(m, .25, .22, 5, .14); return info(m, solid=False, footprint=[.5, .4])
def stone(k):
    def fn():
        m = Model(f'boulder-{k}', 38); S = {1: [(0, 0, 1.05, (1.25, 1, .95), 'mossrock')], 2: [(0, 0, .62, (1.1, 1, .8), 'rock'), (.72, -.25, .30, (1, 1.1, .8), 'mossrock')], 3: [(0, 0, .34, (1.2, 1, .75), 'mossrock'), (-.38, .2, .18, (1, 1, .8), 'rock'), (.30, -.28, .13, (1, 1, .8), 'rock')], 4: [(0, .1, .80, (.62, .5, 2.0), 'mossrock'), (.55, -.35, .36, (1.2, 1, .8), 'rock'), (-.55, -.2, .24, (1, 1, .8), 'mossrock')]}[k]
        for x, y, r, q, t in S: lump(m, (x, y, r * q[2] * .28), r, t, 9 if r > .5 else 7, 3 if r > .5 else 2, .17, q, (m.rng.uniform(-.1, .1), m.rng.uniform(-.1, .1)), True)
        turfs(m, S[0][2] * 1.1 * S[0][3][0], S[0][2] * 1.05 * S[0][3][1], 7, .3); return info(m, footprint=[[2.5, 2.0], [1.9, 1.2], [1.0, .7], [1.5, 1.1]][k - 1])
    return fn

# ---------------------------------------------------------------- cliffs: 3.5 m high, 4 m tiles
CH = 3.5
def cliff(kind):
    """The high ground lies at z = 3.5. straight: high on the +y half, rock looks to -y. out: high only in the +x +y quarter. in: low only in the -x -y quarter. slope: like straight, but runs out to nothing at -x."""
    def fn():
        m = Model('cliff-' + kind, 46); g = m.rng; A = np.linspace(0, math.pi / 2, 6)
        if kind in ('straight', 'slope'): P = [V(x, 0) for x in (-2, -1.35, -.7, 0, .7, 1.35, 2)]; N_ = [V(0, -1)] * 7
        elif kind == 'out': P = [V(0, 2), V(0, 1.45)] + [V(.9 - .9 * math.cos(a), .9 - .9 * math.sin(a)) for a in A] + [V(1.45, 0), V(2, 0)]; N_ = [V(-1, 0)] * 2 + [V(-math.cos(a), -math.sin(a)) for a in A] + [V(0, -1)] * 2
        else: P = [V(-2, 0), V(-1.45, 0)] + [V(-.9 + .9 * math.sin(a), -.9 + .9 * math.cos(a)) for a in A] + [V(0, -1.45), V(0, -2)]; N_ = [V(0, -1)] * 2 + [V(-math.sin(a), -math.cos(a)) for a in A] + [V(-1, 0)] * 2
        n = len(P); lv = [(.965, -.02), (.90, .10), (.80, .02), (.60, .26), (.46, .17), (.24, .46), (.0, .58)]; S = [0]
        for a, b in zip(P, P[1:]): S.append(S[-1] + max(.3, np.linalg.norm(b - a)))
        hh = [CH * (min(1, max(.0, (p[0] + 2) / 3.2)) ** .8 if kind == 'slope' else 1) for p in P]; G = []
        for j, (z, o) in enumerate(lv):
            r_ = []
            for i in range(n):
                e = i in (0, n - 1); k = 0 if e or j == 0 else g.uniform(-.16, .20); dz = 0 if e or j in (0, 6) else g.uniform(-.09, .09); q = P[i] + N_[i] * (o + k) * (min(1, hh[i] / CH * 1.4)); r_.append(m.pt((*q, max(-.06, hh[i] * (z + dz * .8) - (.06 if j == 6 else 0)))))
            G.append(r_)
        for j in range(6):
            for i in range(n - 1):
                s0, s1 = fold(S[i] / 2), fold(S[i + 1] / 2); s1 = s1 if abs(s1 - s0) > .1 else s0 + (.3 if s0 < .6 else -.3); z0, z1 = lv[j][0] * CH / 2, lv[j + 1][0] * CH / 2; t0, t1 = z0 % 1, z1 % 1; t0 = t0 if t0 > t1 else 1; q = [G[j + 1][i], G[j + 1][i + 1], G[j][i + 1], G[j][i]]
                if hh[i] < .05 and hh[i + 1] < .05: continue
                with tinted(strata=(1.06 - .05 * j,) * 3): m.uvp('strata', 0, 0); U = [(s0, t1), (s1, t1), (s1, t0), (s0, t0)]; a, b = (0, 1, 2), (0, 2, 3); 
                with tinted(strata=(1.0 + .05 * (j % 2) - .035 * j,) * 3):
                    for f in ((a, b) if (i + j) % 2 else ((0, 1, 3), (1, 2, 3))): m.face([q[c] for c in f], [m.uvp('strata', *U[c]) for c in f])
        back = [m.pt((*(p - o * (.85 if kind == 'out' else 1.15)), h + .0)) for p, o, h in zip(P, N_, hh)]; mid = [m.pt((*(p - o * .5), h + (.05 if 0 < i < n - 1 else .03))) for i, (p, o, h) in enumerate(zip(P, N_, hh))]; lip = [m.pt((*(p + o * (.10 + (0 if i in (0, n - 1) else g.uniform(0, .09)))), h - .04)) for i, (p, o, h) in enumerate(zip(P, N_, hh))]; drop = [m.pt((*(p + o * .13), h - (.30 if i in (0, n - 1) else g.uniform(.18, .46)))) for i, (p, o, h) in enumerate(zip(P, N_, hh))]
        for i in range(n - 1):
            if hh[i + 1] < .3: continue
            for R0, R1, t0, t1 in ((mid, back, .5, 1), (lip, mid, 0, .5)): q = [R0[i], R0[i + 1], R1[i + 1], R1[i]]; s0, s1 = (i % 2) * .5, (i % 2) * .5 + .5; m.face(q, [m.uvp('turf', *u) for u in ((s0, t0), (s1, t0), (s1, t1), (s0, t1))])
            q = [drop[i], drop[i + 1], lip[i + 1], lip[i]]; m.face(q, [m.uvp('drygrass', *u) for u in (((i % 2) * .5, .1), ((i % 2) * .5 + .5, .1), ((i % 2) * .5 + .5, .9), ((i % 2) * .5, .9))])
        for i in range(1, n - 1, 1):
            if hh[i] < 1: continue
            if i % 2: q = P[i] + N_[i] * (.85 + g.uniform(0, .2)); boulder(m, (*q, 0), g.uniform(.20, .38), ('rock', 'mossrock')[i % 4 // 2], n=7, rows=2); 
            q = P[i] - N_[i] * .08; M = m.at((*q, hh[i])); M.__enter__(); blades(m, (0, 0), .22, .42, 5, 'drygrass', .03, .7); M.__exit__()
        H2 = [[-2, -.5, 2, .5]] if kind in ('straight', 'slope') else [[-.5, -.5, 2, .5], [-.5, -.5, .5, 2]] if kind == 'out' else [[-2, -.5, .5, .5], [-.5, -2, .5, .5]]; return info(m, footprint=[4, 1] if kind in ('straight', 'slope') else [4, 4], blocks=H2, cell=TILE4, ground=CH)
    return fn

# ---------------------------------------------------------------- bigger things
def wheel(m, c, r=.52, turn=0, tilt=0, t=.09):
    with m.at(c, rz(turn) @ rx(tilt)): n = 12; m.plate(circle(r, n), t, 'wheel', edge='irondark'); m.loft([(0, -t * 1.3, 0, .09), (0, t * 1.3, 0, .09)], 'rust', n=6, auto=True)
def cart_body(m, W=1.15, L=1.9, h=.42, t='boardsgrey'):
    m.block((L, W, .07), t, (0, 0, -.07), .01)
    for s in (-1, 1): m.box((L, .05, h), t, (0, s * (W / 2 - .02), h / 2)); [m.box((.07, .05, h + .12), 'woodgrey', (x, s * (W / 2 + .03), h / 2)) for x in (-L * .42, 0, L * .42)]
    m.box((.05, W - .08, h), t, (-L / 2 + .025, 0, h / 2))
def cart_broken():
    m = Model('cart-broken')
    with m.at((0, 0, .50), rz(12) @ rx(-17) @ ry(8)):
        cart_body(m); m.beam((-.1, -.68, -.16), (-.1, .72, -.16), .10, .10, 'woodgrey'); wheel(m, (-.1, .74, -.10), .52)
        for s in (-1, 1): m.beam((.9, s * .38, -.05), (2.4, s * .30, -.32), .07, .07, 'woodgrey')
        sack(m, -.55, -.15, 0, .22); sack(m, -.50, .28, 0, .20)
    wheel(m, (-.35, -1.25, .07), .52, 20, 80); plank(m, (.75, -1.05, .04), (.8, .16, .05), 35); crate(m, 1.15, -.95, 0, .42, 25); [m.ball((x, y, .07), .075, 'apples', n=6, rows=2) for x, y in ((.5, -.75), (.3, -.95), (.75, -.70), (.62, -.55))]; blades(m, (-.9, .8), .3, .4, 8, 'drygrass', .03); return info(m, footprint=[2.3, 1.7])
def shrine():
    """A road shrine: a stone house on a pillar with a lady's candle-lit niche, flowers and gifts."""
    m = Model('shrine'); m.block((1.10, .90, .22), 'mossrock', bev=.06, rough=.012); m.block((.84, .68, .16), 'gstone', (0, 0, .21), .04); m.block((.52, .46, .62), 'gstone', (0, .04, .36), .04, taper=.92); m.block((.86, .66, .12), 'cstone', (0, 0, .97), .04); z = 1.08
    m.box((.10, .46, .62), 'cstone', (-.32, .03, z + .31)); m.box((.10, .46, .62), 'cstone', (.32, .03, z + .31)); m.box((.56, .08, .62), 'cstone', (0, .22, z + .31), faces='y', tiles=dict(y='wallfill')); m.box((.74, .06, .62), 'cstone', (0, .28, z + .31)); m.block((.88, .70, .08), 'cstone', (0, .02, z + .61), .03); R = z + .69
    for s in (-1, 1): m.sheet([(s * .50, -.36 * s, R), (s * .50, .42 * s + (0 if s > 0 else .0), R), (0, .42 * s, R + .40), (0, -.36 * s, R + .40)], 'slate') if False else None
    m.gable(0, .03, R, .62, .78, .40, 'slate', axis='y', over=.10, thick=.05, sag=.0, gwall='ashlar', ends='cstone' if False else 'beam', rows=1, ridge=None)
    m.loft([(0, .08, z, .11), (0, .08, z + .22, .07), (0, .08, z + .34, .09), (0, .08, z + .40, .04)], 'pale', n=8); m.ball((0, .05, z + .45), .06, 'pale', n=7, rows=3)
    for x, y, h, q in ((-.20, -.06, .14, z), (.19, -.09, .10, z), (.10, -.14, .07, z), (-.12, -.15, .06, z), (-.36, -.28, .12, .37), (.34, -.26, .16, .37), (.26, -.30, .08, .37), (-.44, -.38, .10, .21)): candle(m, x, y, q, h, .03)
    for x, t in ((-.12, 'heather'), (.08, 'leaf_gold'), (.0, 'c_red')): lump(m, (x, -.31, .40), .07, t, 5, 1, .2, size=.5); 
    turfs(m, .6, .5, 8, .25); return info(m, footprint=[1.1, .9], light=warm(0, -.35, 1.3, 5))
def scarecrow():
    m = Model('scarecrow'); m.beam((0, 0, -.02), (0, 0, 1.75), .09, .09, 'woodgrey'); m.beam((-.78, 0, 1.38), (.78, 0, 1.44), .07, .07, 'woodgrey')
    m.loft([(0, 0, .70, .30, .20), (0, 0, .95, .22, .15), (0, 0, 1.25, .25, .15), (0, 0, 1.46, .22, .12), (0, 0, 1.54, .09, .08)], 'c_rags', n=9, caps=(True, False))
    for s in (-1, 1): m.loft([(s * .14, 0, 1.42, .11), (s * .45, 0, 1.40, .11), (s * .66, -.01, 1.38, .15)], 'c_rags', n=7, auto=True, caps=(False, True), capt='hay'); [m.loft([(s * .66, 0, 1.39, .02), (s * (.86 + .02 * i), (i - 2) * .05, 1.30 + .05 * (i % 3), 0)], 'hay', n=3, auto=True, caps=(False, False)) for i in range(5)]
    for i in range(9): a = TAU * i / 9; m.sheet([(math.cos(a) * .28, math.sin(a) * .19, .74), (math.cos(a + .7) * .28, math.sin(a + .7) * .19, .74), (math.cos(a + .5) * .32, math.sin(a + .5) * .22, .42 + .08 * (i % 3)), (math.cos(a + .2) * .32, math.sin(a + .2) * .22, .46)][::-1], 'hay' if i % 2 else 'c_rags', two=True)
    with m.at((0, 0, 1.52), rx(8) @ ry(-8)):
        m.ball((0, -.01, .17), (.17, .165, .19), 'sack', n=9, rows=3); [m.ball((s * .065, -.155, .20), (.03, .02, .04), 'void', n=5, rows=1) for s in (-1, 1)]; m.box((.13, .015, .02), 'void', (0, -.165, .10)); m.loft([(0, 0, .24, .34), (0, 0, .27, .33), (0, .01, .30, .17), (.02, .03, .48, .11), (.05, .06, .66, .0)], 'leather', n=10, caps=(True, False))
    crow(m, .58, 0, 1.47, 40); blades(m, (0, 0), .25, .4, 9, 'drygrass', .03); return info(m, footprint=[.5, .5])
def crow(m, x, y, z, turn=0, s=1., up=0):
    """A crow, 0.42 m long, looking to -Y before the turn."""
    with m.at((x, y, z), rz(turn), s), tinted(feather=(.52, .55, .66)):
        m.loft([(0, .24, .10, 0), (0, .12, .14, .065, .055), (0, .0, .17, .085, .08), (0, -.10, .235, .062, .062), (0, -.14, .29, .05, .052), (0, -.19, .305, .032, .03), (0, -.21, .30, 0)], 'feather', n=7, auto=True, caps=(False, False)); m.loft([(0, -.19, .30, .022), (0, -.27, .28, 0)], 'void', n=4, auto=True, caps=(False, False)); m.plate([(0, 0), (.07, -.02), (.05, .06)], .01, 'feather') if False else None
        m.sheet([(-.045, .33, .075), (.045, .33, .075), (.035, .14, .14), (-.035, .14, .14)], 'feather', two=True)
        for q in (-1, 1):
            if up: (m.sheet([(q * .05, -.08, .22), (q * .05, .10, .20), (q * .25, .13, .33), (q * .25, -.07, .35)], 'feather', two=True), m.sheet([(q * .25, -.07, .35), (q * .25, .13, .33), (q * .50, .20, .30), (q * .44, .05, .33)], 'feather', two=True))
            else: m.sheet([(q * .083, -.07, .22), (q * .072, .10, .20), (q * .035, .27, .115), (q * .088, .03, .12)], 'feather', two=True)
            m.box((.01, .01, .11), 'void', (q * .03, .0, .055), faces='xXyY'); m.ball((q * .038, -.175, .315), .008, 'gem', n=4, rows=1)
def crows_post():
    m = Model('crows'); 
    with m.at((0, 0, 0), ry(3)): m.block((.16, .16, 1.95), 'woodgrey', (0, 0, -.03), .025, taper=.9); m.beam((-.72, 0, 1.62), (.66, 0, 1.56), .09, .10, 'woodgrey'); m.beam((0, 0, 1.2), (.38, 0, 1.53), .06, .06, 'woodgrey'); crow(m, 0, 0, 1.92, 20); crow(m, -.5, 0, 1.66, -55); crow(m, .48, 0, 1.63, 120, .9, 1)
    crow(m, -.55, -.45, 0, 70, .95); turfs(m, .16, .16, 5, .3); return info(m, footprint=[.3, .3])
def watchtower():
    """A round tower, burnt and broken long ago: 6.5 m across, 7 m high where it still stands, open to the south."""
    m = Model('watchtower', 50); n = 14; R, r = 3.05, 2.45; T = [0, .9, 2.2, 3.6, 5.2, 6.9, 7.0, 6.1, 6.4, 5.0, 3.9, 2.6, 1.3, 0]; g = m.rng          # height at every corner, going round from the south
    A = [TAU * (i + .5) / n - math.pi / 2 for i in range(n)]; O = [V(math.cos(a), math.sin(a)) for a in A]; top = lambda i: T[i]
    for i in range(n - 1):
        j = i + 1; h0, h1 = T[i], T[j]
        for q, rev, s0 in ((R, 0, i * 1.3), (r, 1, i * 1.1 + 3)):
            z = 0
            while z < max(h0, h1) - .01:                           # one band of 1.2 m after another, the last one cut off at a slant
                z2 = z + 1.2; a0, a1 = min(z2, max(h0, z)), min(z2, max(h1, z)); P = [(i, z), (j, z), (j, a1), (i, a0)]; P = P[::-1] if rev else P; L = 2 * q * math.sin(math.pi / n)
                if a0 - z > .01 or a1 - z > .01: m.face([m.pt((*(O[k] * q), h)) for k, h in P], [m.uvp('field', s0 + (L if k == j else 0), (h - z) / 1.2) for k, h in P])
                z = z2
        k = 2                                                      # broken top, in steps
        for s in range(k): a, b = s / k, (s + 1) / k; p0, p1 = O[i] * (1 - a) + O[j] * a, O[i] * (1 - b) + O[j] * b; za, zb = h0 + (h1 - h0) * a, h0 + (h1 - h0) * b; c = (p0 + p1) / 2; M = m.at((*(c * (R + r) / 2), min(za, zb) - .26), rz(math.degrees(math.atan2(c[1], c[0])) + 90)); M.__enter__(); w = g.uniform(.5, .74); m.block((w, .68, abs(zb - za) * .7 + g.uniform(.30, .48)), ('gstone', 'gstone', 'mossrock', 'gstone', 'bstone')[int(g.integers(5))], (0, 0, 0), .07, rough=.05); M.__exit__()
    for z, w in ((0, .30),): m.loft([(0, 0, 0, R + .20), (0, 0, .35, R + .14), (0, 0, .42, R + .02)], 'mossrock', n=n, caps=(False, False), phase=math.pi / n * 0) if False else None
    for a, h in ((20, 2.95), (60, 2.95), (100, 2.95), (140, 2.95)): c = V(math.cos(math.radians(a)), math.sin(math.radians(a))); d = V(-c[1], c[0]); m.beam((*(c * 2.5), h), (*(c * (1.0 if a != 100 else .1)), h - (.0 if a != 60 else .5)), .22, .24, 'beam')
    for a, z in ((75, 4.6), (110, 1.5)):                          # arrow slits
        for q, t in ((R, 1), (r, -1)): c = V(math.cos(math.radians(a)), math.sin(math.radians(a))); M = m.at((*(c * q * .985), z), rz(a + 90 + (0 if t > 0 else 180))); M.__enter__(); m.box((.20, .10, .95), 'void', (0, 0, .5), faces='yxXZz'); m.block((.5, .14, .16), 'gstone', (0, 0, 1.0), .03); m.block((.5, .14, .14), 'gstone', (0, 0, -.14), .03); M.__exit__()
    for x, y, q in ((-2.5, -2.1, .50), (-1.7, -2.9, .36), (-3.3, -1.3, .32), (2.3, -2.6, .40), (1.5, -2.2, .28), (.4, .6, .40), (-.6, .2, .28), (1.1, 1.2, .34), (-2.3, -3.5, .22), (3.1, -2.0, .22), (-1.0, -1.7, .2)): boulder(m, (x, y, 0), q, ('mossrock', 'gstone')[int(q * 100) % 2], n=7, rows=2)
    m.beam((-1.4, -1.0, .1), (1.3, .9, 1.5), .24, .24, 'beam'); m.beam((.4, -.9, .1), (-1.6, 1.3, 1.1), .20, .20, 'beam'); [blades(m, p, .4, .55, 9, 'drygrass', .035) for p in ((-2.8, -2.9), (1.9, -3.1), (0, 1.5), (3.4, .9), (-3.3, .7))]
    B = []
    for i in range(1, n - 1): c, d = (O[i] * (R + r) / 2), .55; B.append([round(float(v), 2) for v in (c[0] - d, c[1] - d, c[0] + d, c[1] + d)])
    return info(m, footprint=[6.3, 6.3], blocks=B)
def bridge():
    """A little stone bridge, 4 m wide and 7 m long; the road runs along y and climbs 0.55 m. The brook runs below along x, at z = -0.9."""
    m = Model('bridge', 40); m.sunk = True; m.soft = .8; W = 2.0; n = 8; Y = np.linspace(-3.5, 3.5, n + 1); z = lambda y: .58 * math.cos(y / 3.5 * math.pi / 2) ** 1.2 + .02 if abs(y) < 3.499 else .0; BY, BZ = 1.55, -1.1
    under = lambda y: BZ + math.sqrt(max(0, 1 - (y / BY) ** 2)) * 1.25 if abs(y) < BY else None
    for i in range(n):
        a, b = Y[i], Y[i + 1]
        for k in range(4): x0, x1 = -1.66 + k * .83, -1.66 + (k + 1) * .83; m.sheet([(x0, a, z(a)), (x1, a, z(a)), (x1, b, z(b)), (x0, b, z(b))], 'cobble')
    Y2 = sorted({round(float(v), 3) for v in list(Y) + [BY * math.sin(t) for t in np.linspace(-math.pi / 2, math.pi / 2, 9)]})
    for s in (-1, 1):
        for a, b in zip(Y2, Y2[1:]):                              # side walls with the arch cut out
            c = (a + b) / 2; lo = lambda y: under(y) if abs(c) < BY else -1.1; la = lo(a) if lo(a) is not None else BZ; lb = lo(b) if lo(b) is not None else BZ; P = [(a, la), (b, lb), (b, z(b) + .62), (a, z(a) + .62)]; P = P if s > 0 else P[::-1]
            m.face([m.pt((s * (W + .02), y, h)) for y, h in P], [m.uvp('field', y + 4, min(1, max(0, (h + 1.1) / 2.4))) for y, h in P])
            if abs(c) < BY: Q = [(-W * s, a, la), (-W * s, b, lb)]; (s > 0) and m.sheet([(-W, a, la), (W, a, la), (W, b, lb), (-W, b, lb)][::-1], 'gstone')
        for a, b in zip(Y, Y[1:]): P = [(s * 1.66, a, z(a)), (s * 1.66, b, z(b)), (s * 1.66, b, z(b) + .62), (s * 1.66, a, z(a) + .62)]; P = P if s < 0 else [P[1], P[0], P[3], P[2]]; m.face([m.pt(p) for p in P][::-1] if False else [m.pt(p) for p in P][::1], [m.uvp('field', p[1] + 4, (p[2] - z(p[1])) * .7) for p in P]); c = (a + b) / 2; M = m.at((s * 1.84, c, (z(a) + z(b)) / 2 + .60), rx(math.degrees(math.atan2(z(b) - z(a), b - a)))); M.__enter__(); m.block((.50, abs(b - a) - .01, .15), ('gstone', 'bstone')[int(abs(c * 3)) % 2], (0, 0, 0), .04, rough=.006); M.__exit__()
        for q in (-1, 1): m.block((.62, .62, 1.05), 'gstone', (s * 1.84, q * 3.5, -.05), .05, rough=.01); m.block((.74, .74, .16), 'cstone', (s * 1.84, q * 3.5, .98), .05)
        for i in range(7):                                         # ring of wedge stones over the arch
            t = math.pi * (i + .5) / 7; y, h = math.cos(t) * (BY + .10), BZ + math.sin(t) * 1.35; M = m.at((s * (W + .02), y, h), rx(math.degrees(t) - 90)); M.__enter__(); m.box((.14, .62, .26), 'cstone', faces='xXyYzZ'); M.__exit__()
    return info(m, solid=False, footprint=[4.1, 7.6], blocks=[[-2.1, -3.8, -1.55, 3.8], [1.55, -3.8, 2.1, 3.8]])
def haystack():
    m = Model('hay', 60); m.loft([(0, 0, 0, 1.02), (0, 0, .45, 1.14), (0, 0, 1.05, .98), (.03, 0, 1.55, .58), (.05, .02, 1.95, .12)], 'hay', n=10, caps=(False, True), wrap=3); g = m.rng
    for i in range(20): a = i * 2.4; z = g.uniform(.05, 1.5); r = 1.10 - max(0, z - .6) * .52; p = V(math.cos(a) * r, math.sin(a) * r, z); d = norm(V(math.cos(a), math.sin(a), g.uniform(-.9, .1))); m.loft([(*(p - d * .12), .07), (*(p + d * .26), 0)], 'hay', n=3, auto=True, caps=(False, False))
    m.tube([(.5, -1.15, .0), (.18, -.62, 1.9)], .022, 'wood', n=5); m.beam((0, 0, 1.8), (.02, 0, 2.3), .07, .07, 'woodgrey'); m.block((.8, .45, .40), 'hay', (1.35, -.55, 0), .05, rough=.02); [m.box((.05, .47, .42), 'rope', (1.35 + s * .2, -.55, .20), faces='yYZ') for s in (-1, 1)]; return info(m, footprint=[2.3, 2.3], blocks=[[-1.1, -1.1, 1.1, 1.1], [.95, -.8, 1.75, -.3]])
def well():
    m = Model('well', 45); R, n = .86, 10; 
    for i in range(n): a = TAU * (i + .5) / n; [(lambda M: (M.__enter__(), m.block((.60, .30, .40), ('mossrock', 'gstone', 'bstone')[(i + k) % 3], (0, 0, k * .39), .05, rough=.012), M.__exit__()))(m.at((math.cos(a + k * .3) * R, math.sin(a + k * .3) * R, 0), rz(math.degrees(a + k * .3) + 90))) for k in range(2)]
    m.loft([(0, 0, .30, .73), (0, 0, .36, .73)], 'water', n=10, caps=(False, True)); m.loft([(0, 0, .80, .72), (0, 0, .30, .72)], 'wallfill', n=10, caps=(False, False))
    for s in (-1, 1): m.beam((s * .92, 0, .0), (s * .88, 0, 2.15), .14, .14, 'beam')
    m.beam((-1.0, 0, 1.55), (1.16, 0, 1.55), .13, .13, 'wood'); m.tube([(1.12, 0, 1.55), (1.16, 0, 1.28), (1.34, 0, 1.28)], .025, 'irondark', n=4); m.loft([(-.16, 0, 1.55, .11), (.16, 0, 1.55, .11)], 'rope', n=8, auto=True); m.tube([(0, -.10, 1.5), (0, -.10, 1.18)], .016, 'rope', n=4); m.loft([(0, -.10, .84, .11), (0, -.10, 1.10, .145)], 'staves', n=8, capt='void')
    m.gable(0, 0, 2.1, 1.9, 1.25, .62, 'shingle', axis='x', over=.16, thick=.06, sag=.04, rows=1, ridge='beam'); turfs(m, 1.08, 1.08, 9, .28); return info(m, footprint=[2.1, 2.1])

PACK = {**{f'moor-grave-{k}': grave(k) for k in range(1, 9)}, 'moor-cross-1': stonecross(1), 'moor-cross-2': stonecross(2), 'moor-mausoleum-1': mausoleum(1), 'moor-mausoleum-2': mausoleum(2), 'moor-open-grave': open_grave,
        **{f'moor-fence-{k}' if k != 'straight' else 'moor-fence': fence(k) for k in ('straight', 'corner', 'end', 'broken', 'gate', 'gate-open')}, **{f'moor-wall-{k}' if k != 'straight' else 'moor-wall': stonewall(k) for k in ('straight', 'corner', 'end', 'broken', 'gate', 'gate-open')},
        'moor-lamp': lamp(True), 'moor-lamp-dead': lamp(False), 'moor-gallows-tree': gallows, **{f'moor-tree-{k}': tree(k) for k in range(1, 6)}, 'moor-thorns-1': thornbush(1), 'moor-thorns-2': thornbush(2), 'moor-heather-1': heather(1), 'moor-heather-2': heather(2), **{f'moor-grass-{k}': tallgrass(k) for k in (1, 2, 3)}, 'moor-mushrooms': mushrooms,
        **{f'moor-boulder-{k}': stone(k) for k in range(1, 5)}, 'moor-cliff': cliff('straight'), 'moor-cliff-in': cliff('in'), 'moor-cliff-out': cliff('out'), 'moor-cliff-slope': cliff('slope'),
        'moor-cart-broken': cart_broken, 'moor-shrine': shrine, 'moor-scarecrow': scarecrow, 'moor-watchtower': watchtower, 'moor-bridge': bridge, 'moor-crows': crows_post, 'moor-hay': haystack, 'moor-well': well}
if __name__ == '__main__':
    for k, f in PACK.items(): m = f(); print(f'{k}: {m.tris()}', end='  ')
