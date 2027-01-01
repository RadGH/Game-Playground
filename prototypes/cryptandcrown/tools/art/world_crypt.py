"""Pack `crypt`: a kit of floors, walls, doors and stairs on a 2 m grid, and everything that stands in a crypt.

How the kit fits: floor tiles fill cells of 2 x 2 m. Walls stand on the LINES between cells: a wall is 2 m long along x, centred on that line, and shows a finished
face on both sides. A pier (wall-corner-in / -corner-out / wall-end) stands on every corner point where the direction changes, where a wall ends or where walls
cross; piers are square, so they need no turning and hide every joint. Full walls are 3.2 m, their `-low` twins 0.5 m.
"""
from world_parts import *

H, LOW, T = 3.2, .5, .26                                           # wall height, cut height, half the thickness of the wall's core
FLAGS = ('flag_a', 'flag_b', 'flag_c', 'flag_d'); EDGE = dict(on='edge', size=[2, 2]); CORNER = dict(on='corner', size=[2, 2]); TILE = dict(on='tile', size=[2, 2])
# ---------------------------------------------------------------- floors
def slabs(m, L, skip=(), thick=.10, bev=.022, tiles=FLAGS, sink=.022, rough=.0):
    """Flagstones from rectangles (x0, y0, x1, y1) in quarters of the cell; tops between -sink and 0."""
    for i, (a, b, c, d) in enumerate(L):
        if i in skip: continue
        x0, x1, y0, y1 = (-1 + q / 2 for q in (a, c, b, d)); z = -m.rng.uniform(0, sink); t = tiles[int(m.rng.integers(len(tiles)))]; g = .008
        with m.at(((x0 + x1) / 2, (y0 + y1) / 2, z - thick), rx(m.rng.uniform(-.25, .25)) @ ry(m.rng.uniform(-.25, .25))): m.block((x1 - x0 - g, y1 - y0 - g, thick), t, bev=bev, rough=rough)
def bed(m, z=-.055): m.sheet([(-1, -1, z), (1, -1, z), (1, 1, z), (-1, 1, z)], 'wallfill')
LAYS = [[(0, 0, 2, 2), (2, 0, 4, 1), (2, 1, 3, 3), (3, 1, 4, 2), (0, 2, 1, 4), (1, 2, 2, 3), (3, 2, 4, 4), (1, 3, 3, 4)],
        [(0, 0, 1, 2), (1, 0, 3, 1), (3, 0, 4, 2), (1, 1, 2, 2), (2, 1, 3, 2), (0, 2, 2, 4), (2, 2, 4, 3), (2, 3, 3, 4), (3, 3, 4, 4)],
        [(0, 0, 2, 1), (2, 0, 4, 2), (0, 1, 1, 2), (1, 1, 2, 2), (0, 2, 1, 4), (1, 2, 3, 4), (3, 2, 4, 3), (3, 3, 4, 4)],
        [(0, 0, 1, 1), (1, 0, 2, 2), (2, 0, 4, 1), (0, 1, 1, 3), (2, 1, 4, 3), (1, 2, 2, 3), (0, 3, 2, 4), (2, 3, 3, 4), (3, 3, 4, 4)]]
def floor(i, tiles=FLAGS):
    def fn():
        m = Model(f'floor-{i}'); bed(m); slabs(m, LAYS[i], tiles=tiles if i != 3 else FLAGS + ('flag_moss', 'flag_moss')); flat(m); return m
    return fn
def flat(m, **k): m.info.update(solid=False, footprint=[2, 2], cell=TILE, **k); m.sunk = True; m.soft = .25
def floor_grate():
    """Rusty bars over a shaft."""
    m = Model('grate'); R = [(0, 0, 2, 1), (2, 0, 4, 1), (0, 1, 1, 3), (3, 1, 4, 3), (0, 3, 1, 4), (1, 3, 4, 4)]; slabs(m, R, sink=.01); q = .5
    for a, b in (((-q, -q), (-q, q)), ((-q, q), (q, q)), ((q, q), (q, -q)), ((q, -q), (-q, -q))): m.sheet([(*b, -.9), (*a, -.9), (*a, -.06), (*b, -.06)][::1], 'wallfill')
    m.sheet([(-q, -q, -.9), (q, -q, -.9), (q, q, -.9), (-q, q, -.9)], 'void')
    for s in (-1, 1): m.box((1.02, .07, .05), 'rust', (0, s * .475, -.03), faces='yYZ'); m.box((.07, .90, .05), 'rust', (s * .475, 0, -.03), faces='xXZ')
    for k in range(6): m.loft([(-.36 + k * .144, -.47, -.022, .022), (-.36 + k * .144, .47, -.022, .022)], 'rust', n=5, auto=True, caps=(False, False))
    for y in (-.16, .16): m.box((.90, .05, .025), 'rust', (0, y, -.055), faces='yYZ')
    flat(m); return m
def floor_drain():
    """Slabs that lean to a round drain, dark with old blood, with gutters that lead to it."""
    m = Model('drain'); bed(m, -.07); slabs(m, [(0, 0, 1.8, 1.8), (2.2, 0, 4, 1.8), (0, 2.2, 1.8, 4), (2.2, 2.2, 4, 4)], tiles=('flag_c', 'flag_blood', 'flag_b', 'flag_a'), sink=.008)
    for a in range(4):
        with m.at((0, 0, 0), rz(90 * a)): m.sheet([(-.095, -1, -.045), (.095, -1, -.045), (.095, -.2, -.05), (-.095, -.2, -.05)], 'wallfill')
    m.loft([(0, 0, -.06, .34), (0, 0, .004, .33), (0, 0, .012, .30), (0, 0, .002, .24), (0, 0, -.045, .22)], 'rust', n=12, capt='void')
    for k in range(4): a = k * math.pi / 4; m.beam((math.cos(a) * .23, math.sin(a) * .23, -.008), (-math.cos(a) * .23, -math.sin(a) * .23, -.008), .03, .02, 'rust', caps=False)
    flat(m); return m
def floor_carpet(end=False):
    """Carpet runs along y, 1.4 m wide; `-end` has the fringe at the front (-Y)."""
    def fn():
        m = Model('carpet' + str(end)); bed(m); w = .70; slabs(m, [(0, 0, .8, 2), (0, 2, .8, 4), (3.2, 0, 4, 1.4), (3.2, 1.4, 4, 4)] + ([(.8, 0, 3.2, .6)] if end else []), sink=.016); y0 = -.62 if end else -1; z = .004
        m.sheet([(-.6, -1, -.03), (.6, -1, -.03), (.6, 1, -.03), (-.6, 1, -.03)], 'flag_b')
        N = 3; Y = np.linspace(y0, 1, N + 1); X = (-w, -w * .42, w * .42, w); h = lambda x, y: z + .010 * math.sin(x * 7 + y * 4) * (abs(y) < .9) + .012
        for j in range(N):
            for i in range(3):
                x0, x1, a, b = X[i], X[i + 1], Y[j], Y[j + 1]; P = [V(x0, a, h(x0, a)), V(x1, a, h(x1, a)), V(x1, b, h(x1, b)), V(x0, b, h(x0, b))]; I = [m.pt(p) for p in P]; u = [(0, 0), (1, 0), (1, 1), (0, 1)] if i < 2 else [(1, 0), (0, 0), (0, 1), (1, 1)]; m.face(I, [m.uvp('carpet' if i == 1 else 'carpet_edge', *q) for q in u])
        for s in (-1, 1): m.sheet([(s * w, y0 if s > 0 else 1, -.03), (s * w, 1 if s > 0 else y0, -.03), (s * w, 1 if s > 0 else y0, .012), (s * w, y0 if s > 0 else 1, .012)], 'carpet')
        if end:
            m.sheet([(-w, y0, -.03), (w, y0, -.03), (w, y0, .012), (-w, y0, .012)], 'carpet')
            for k in range(14): x = -w + .05 + k * .1; a = m.rng.uniform(-.03, .03); m.face([m.pt((x - .035, y0, .012)), m.pt((x + a, y0 - .11, .006)), m.pt((x + .035, y0, .012))], [m.uvp('gold', *u) for u in ((0, 1), (.5, 0), (1, 1))])
        flat(m); return m
    return fn
def floor_broken():
    m = Model('broken'); bed(m, -.075); L = LAYS[1]; slabs(m, L, skip=(3, 4, 6), tiles=('flag_crack', 'flag_a', 'flag_crack'), sink=.03)
    for (x, y, z, a, b, t, w) in ((.02, -.22, -.055, 7, -5, 12, .36), (-.30, -.24, -.06, -8, 4, -8, .30), (.36, -.25, -.05, 3, 9, 20, .34), (.72, .24, -.05, 6, 7, 8, .44), (.26, .26, -.06, -7, -6, -10, .40)):
        with m.at((x, y, z), rz(t) @ rx(a) @ ry(b)): m.block((w, w * .82, .07), 'flag_crack', (0, 0, -.03), .015, rough=.03)
    for k in range(9): x, y = m.rng.uniform(-.55, .9), m.rng.uniform(-.45, .5); boulder(m, (x, y, -.06), m.rng.uniform(.035, .075), 'rock', n=5, rows=1)
    flat(m); return m

# ---------------------------------------------------------------- walls
def plinth(m, x0, x1, ends=False, sides='yY'): 
    for s, f in ((-1, 'y'), (1, 'Y')):
        if f in sides: row(m, x0, x1, s * (T + .035), 0, .11, .30, 2, 'cstone', bev=.045, rough=.004, sides=f, ends=ends, top='flag_b')
def coping(m, x0=-1, x1=1, n=2, z=3.0, d=.68, h=.2): row(m, x0, x1, 0, z, d, h, n, 'cstone', top=FLAGS, bev=.045, rough=.008, uneven=.015)
def frieze(m, a=-1, b=1, sides='yY'):
    for s, f in ((-1, 'y'), (1, 'Y')):
        if f in sides:
            y = s * (T + .045); p, q = ((a, y), (b, y)) if s < 0 else ((b, y), (a, y)); band(m, p, q, 2.70, 3.0, 'frieze', 0); P = [(a, y, 2.70), (a, s * T, 2.66), (b, s * T, 2.66), (b, y, 2.70)]; m.sheet(P if s < 0 else P[::-1], 'flag_b')
def faces(m, a=-1, b=1, z0=.28, z1=2.72, v=0, ends='xX'):
    course(m, (a, -T), (b, -T), z0, z1, 'crypt', v * 2 + a + 1); course(m, (b, T), (a, T), z0, z1, 'crypt', v * 2 + 6 + 1 - b)
    if 'X' in ends: course(m, (1, -T), (1, T), 0, 3.0, 'crypt', 0)
    if 'x' in ends: course(m, (-1, T), (-1, -T), 0, 3.0, 'crypt', 0)
def wallinfo(m, low=None, d=.7, **k): m.info.update(solid=True, footprint=[2, d], cell=EDGE, **k); m.info.update(low=low) if low else None; m.soft = 1.0
def wall(v, low=False):
    def fn():
        m = Model(f'wall-{v}-{low}')
        if low: cut(m, v); wallinfo(m); return m
        plinth(m, -1, 1); faces(m, v=v); frieze(m); coping(m); raised(m, T, 9, v=v); wallinfo(m, 'crypt-wall%s-low' % ('' if v == 0 else '-' + 'abc'[v])); return m
    return fn
def cut(m, v=0, a=-1, b=1, h=LOW, n=3):
    """The wall cut down to 0.5 m: a low coping of worn stones with the dark core showing between them."""
    plinth(m, a, b); course(m, (a, -T), (b, -T), .28, .40, 'crypt', v * 2 + a + 1); course(m, (b, T), (a, T), .28, .40, 'crypt', v * 2 + 6 + 1 - b)
    for s in (-1, 1): row(m, a, b, s * .165, .36, .27, h - .36, n, 'cstone', top=FLAGS, bev=.03, rough=.006, uneven=.03)
    m.sheet([(a, -.06, h - .07), (b, -.06, h - .07), (b, .06, h - .07), (a, .06, h - .07)], 'wallfill')
def pier(kind, low=False):
    """Square stone pier for corners, ends and crossings."""
    def fn():
        m = Model(f'pier-{kind}-{low}'); r = .36; h = LOW + .12 if low else 3.05; m.block((.90, .90, .26), 'flag_b', (0, 0, 0), .05, top='flag_d', rough=.004); m.block((.80, .80, .12), 'flag_a', (0, 0, .24), .05, rough=.003)
        z = .34; n = 0; q = .40
        while z < h - .02:
            e = min(q, h - z); big = (n % 2 == 0) == (kind == 'out'); s = .78 if (kind == 'out' and n % 2 == 0) else .72
            if kind == 'in': s = .70
            if kind == 'end' and not low and z > 2.3: s = .70
            m.block((s, s, e), ('flag_a', 'flag_c', 'flag_d', 'flag_b')[n % 4], (0, 0, z), .03 if kind != 'in' else .09, rough=.006, top='flag_b'); z += e; n += 1
        if low: m.block((.66, .66, .05), 'wallfill', (0, 0, h - .025), .02, rough=.012)
        else:
            if kind == 'out':                                      # a carved panel on each side, half way up
                for f in 'yXYx':
                    with facing(m, 0, 0, 0, f): m.block((.46, .05, .62), 'crownstone', (0, -.40, 1.75), .012, faces='xXyZ')
            if kind == 'end':
                for f in 'yXYx':
                    with facing(m, 0, 0, 0, f): m.block((.40, .06, .40), 'rose', (0, -.375, 1.62), .012, faces='xXyZ')
            m.block((.86, .86, .12), 'flag_a', (0, 0, h), .04, rough=.004); m.block((.98, .98, .16), 'cstone', (0, 0, h + .11), .055, top='flag_c', rough=.006)
            if kind != 'in': m.loft([(0, 0, h + .26, .36), (0, 0, h + .36, .20), (0, 0, h + .40, .17)], 'cstone', n=8 if kind == 'end' else 4, sq=2 if kind == 'end' else 9, caps=(False, True))
        m.info.update(solid=True, footprint=[.9, .9], cell=CORNER); m.soft = 1.0
        if not low: m.info['low'] = {'in': 'crypt-wall-corner-in-low', 'out': 'crypt-wall-corner-out-low', 'end': 'crypt-wall-end-low'}[kind]
        return m
    return fn
def hole(m, x0, x1, z0, z1, v=0, side='yY', Z0=.28, Z1=2.72, deep=True):
    """Wall faces round an opening."""
    for a, b, c, d in ((-1, x0, Z0, Z1), (x1, 1, Z0, Z1), (x0, x1, Z0, z0), (x0, x1, z1, Z1)):
        if d - c < .01 or b - a < .01: continue
        if 'y' in side: course(m, (a, -T), (b, -T), c, d, 'crypt', v * 2 + a + 1)
        if 'Y' in side: course(m, (b, T), (a, T), c, d, 'crypt', v * 2 + 6 + 1 - b)
def wall_torch(low=False):
    def fn():
        m = Model('wall-torch' + str(low))
        if low:                                                    # the light stays when the wall is cut: an iron fire bowl on top of it
            cut(m, 1); z = .44; [m.beam((math.cos(a) * .15, math.sin(a) * .15, z), (math.cos(a) * .12, math.sin(a) * .12, z + .20), .025, tile='irondark') for a in (.5, 2.6, 4.7)]; m.loft([(0, 0, z + .12, .09), (0, 0, z + .20, .18), (0, 0, z + .27, .20), (0, 0, z + .27, .17), (0, 0, z + .24, .16)], 'rust', n=9, capt='coal'); flames(m, 0, 0, z + .24, .15, .48); wallinfo(m, light=warm(0, 0, 1.1, 6)); return m
        plinth(m, -1, 1); faces(m, v=1); frieze(m); coping(m); m.block((.52, .10, .86), 'flag_d', (0, -T - .02, 1.20), .03, faces='xXyZ', rough=.004); m.block((.66, .16, .10), 'cstone', (0, -T - .03, 1.12), .03, faces='xXyZ'); raised(m, T, 8, v=1, keep=lambda a, b, c, d: a > .36 or b < -.36); sconce(m, 0, -T - .07, 1.72, .50); wallinfo(m, 'crypt-wall-torch-low', d=.9, light=warm(0, -.6, 2.2, 7)); return m
    return fn
def wall_niche(low=False):
    """Two burial niches; the lower one holds a coffin, the upper one the bones of somebody older. The front stands 0.25 m out of the wall."""
    def fn():
        m = Model('wall-niche' + str(low)); F = -.52; B = .17
        def shelf(z, h): m.block((1.86, B - F, h), 'flag_a', (0, (F + B) / 2, z), .03, faces='xXyZ', top='flag_b', rough=.003)
        def room(z0, z1): m.sheet([(-.80, B, z0), (.80, B, z0), (.80, B, z1), (-.80, B, z1)], 'wallfill'); m.sheet([(-.80, F + .04, z0), (-.80, B, z0), (-.80, B, z1), (-.80, F + .04, z1)], 'wallfill'); m.sheet([(.80, B, z0), (.80, F + .04, z0), (.80, F + .04, z1), (.80, B, z1)], 'wallfill'); m.sheet([(-.80, B, z1), (.80, B, z1), (.80, F + .04, z1), (-.80, F + .04, z1)], 'void')
        def box_(z):
            with m.at((0, -.16, z), rz(-90) @ np.eye(3), .74): coffin_body(m, closed=True)
        plinth(m, -1, 1, sides='Y'); shelf(0, .34)
        if low:
            box_(.34) if False else None; m.block((1.86, B - F, .16), 'cstone', (0, (F + B) / 2, .34), .04, top='flag_b', rough=.008); course(m, (1, T), (-1, T), .28, .40, 'crypt', 6); row(m, -1, 1, .24, .34, .16, .16, 3, 'cstone', top=FLAGS, bev=.03, rough=.006); wallinfo(m, d=1.0); return m
        course(m, (1, T), (-1, T), .28, 2.72, 'crypt', 8); course(m, (-1, T), (-1, -T), 0, 3, 'crypt', 0); course(m, (1, -T), (1, T), 0, 3, 'crypt', 0); course(m, (-1, -T), (1, -T), 2.5, 2.72, 'crypt', 0); frieze(m); coping(m)
        for s in (-1, 1): 
            course(m, (s * 1 if s < 0 else .93, -T), (-.93 if s < 0 else 1, -T), .28, 2.5, 'crypt', 0 if s < 0 else 1.93)
            for z0, z1 in ((.34, 1.30), (1.46, 2.26)): m.block((.15, .24, z1 - z0), 'flag_d' if z0 < 1 else 'flag_c', (s * .855, F + .12, z0), .03, rough=.003)
            m.sheet([(s * .93, F + .2, .3), (s * .93, -T, .3), (s * .93, -T, 2.3), (s * .93, F + .2, 2.3)] if s > 0 else [(s * .93, -T, .3), (s * .93, F + .2, .3), (s * .93, F + .2, 2.3), (s * .93, -T, 2.3)], 'flag_b')
        room(.34, 1.30); shelf(1.30, .16); room(1.46, 2.26); m.block((1.96, .34, .24), 'cstone', (0, F + .13, 2.26), .05, rough=.005); m.block((.50, .08, .22), 'crownstone', (0, F - .05, 2.27), .01, faces='xXyZ')
        box_(.34)
        with m.at((0, -.17, 1.46), None, .92): skeleton(m, .03)
        m.block((1.45, .46, .03), 'sack', (0, -.17, 1.46), .01); candle(m, .68, -.42, 1.46, .13, .03); candle(m, .60, -.45, 1.46, .07, .03); candle(m, -.70, -.43, .34, .16, .035); wallinfo(m, 'crypt-wall-niche-low', d=1.0, light=warm(0, -.9, 1.5, 3)); return m
    return fn
def wall_window(low=False):
    def fn():
        m = Model('wall-window' + str(low)); x, z0, z1 = .36, 1.38, 2.30
        if low: cut(m, 2); wallinfo(m); return m
        plinth(m, -1, 1); hole(m, -x, x, z0, z1, 2); frieze(m); coping(m); course(m, (1, -T), (1, T), 0, 3, 'crypt', 0); course(m, (-1, T), (-1, -T), 0, 3, 'crypt', 0); D = .68
        m.block((.98, D + .06, .15), 'cstone', (0, 0, z0 - .12), .04, rough=.004); [m.block((.17, D, z1 - z0 - .03), 'flag_d', (s * (x + .065), 0, z0 + .03), .035, rough=.004) for s in (-1, 1)]
        m.block((1.08, D + .02, .20), 'cstone', (0, 0, z1 - .02), .045, rough=.004); m.sheet([(-x, T, z1 - .02), (x, T, z1 - .02), (x, -T, z1 - .02), (-x, -T, z1 - .02)], 'wallfill')
        for k in range(4): X = -x + .12 + k * .16; m.tube([(X, 0, z0), (X + m.rng.uniform(-.01, .01), 0, (z0 + z1) / 2), (X, 0, z1)], .02, 'rust', n=5, caps=(False, False))
        for z in (z0 + .30, z0 + .62): m.box((.66, .05, .035), 'rust', (0, 0, z), faces='yYZz')
        candle(m, .22, -.27, z0 + .03, .14, .03); candle(m, .12, -.29, z0 + .03, .08, .028); raised(m, T, 7, v=2, keep=lambda a, b, c, d: a > .56 or b < -.56 or d < 1.2); wallinfo(m, 'crypt-wall-window-low', d=.8, light=warm(.15, -.5, 1.8, 2.5)); return m
    return fn
def wall_cracked(low=False):
    """Roots have pushed this wall open: a hole full of earth, fallen stones, a broken top."""
    def fn():
        m = Model('wall-cracked' + str(low)); R = lambda pts, rs: m.tube(pts, rs, 'barkmoss', n=5, caps=(False, True))
        if low: cut(m, 3); [boulder(m, (x, y, 0), r, 'rock', n=6, rows=2) for x, y, r in ((.2, -.50, .17), (-.2, -.46, .11), (.5, -.44, .10))]; R([(.1, .2, .48), (.15, -.12, .55), (.3, -.34, .40), (.42, -.46, .12), (.75, -.58, .0)], [.07, .07, .06, .05, .015]); R([(-.3, 0, .5), (-.45, -.3, .45), (-.55, -.44, .1), (-.85, -.55, 0)], [.05, .05, .04, .01]); wallinfo(m, d=1.1); return m
        plinth(m, -1, 1); course(m, (1, T), (-1, T), .28, 2.72, 'crypt', 6); course(m, (1, -T), (1, T), 0, 3, 'crypt', 0); course(m, (-1, T), (-1, -T), 0, 3, 'crypt', 0); frieze(m, sides='Y')
        # front face with a ragged hole: fans from the hole's rim to the frame, one fan below and one above the change of rows at 1.9 m
        O = [(-.42, 1.02), (.02, .84), (.44, 1.10), (.56, 1.55), (.40, 1.9), (.22, 2.22), (-.16, 2.34), (-.46, 2.12), (-.36, 1.9), (-.56, 1.46)]
        for a, b, k in ((.28, 1.9, O[:5]), (1.9, 2.72, O[4:9])):
            if a < 1: ring = [(-1, .28), (0, .28), (1, .28), (1, 1.5), (1, 1.9)]; rim = [O[0], O[1], O[2], O[3], O[4]]; Q = list(zip(ring, ring[1:], rim[1:], rim)) + [((-1, 1.46), (-1, .28), O[0], O[9]), ((-1, 1.9), (-1, 1.46), O[9], O[8])]
            else: ring = [(1, 1.9), (1, 2.72), (-.16, 2.72), (-1, 2.72), (-1, 1.9)]; rim = [O[4], O[5], O[6], O[7], O[8]]; Q = list(zip(ring, ring[1:], rim[1:], rim))
            for q in Q: poly(m, list(q), -T, -1, 'crypt', 6)
        n = len(O); C = [(x * .62, .10 + .05 * math.sin(i * 2), 1.58 + (z - 1.58) * .62) for i, (x, z) in enumerate(O)]
        for i in range(n): j = (i + 1) % n; m.sheet([(O[j][0], -T, O[j][1]), (O[i][0], -T, O[i][1]), C[i], C[j]][::-1], 'wallfill')
        c = m.pt((0, .14, 1.55)); ids = [m.pt(p) for p in C]; [m.face([ids[i], ids[(i + 1) % n], c], [m.uvp('soil', *u) for u in ((0, 0), (1, 0), (.5, 1))]) for i in range(n)]
        frieze(m, .35, 1, 'y'); frieze(m, -1, -.5, 'y'); [course(m, (-.5, -T), (.35, -T), 2.70, 3.0, 'crypt', 1)]; coping(m, -1, -.34, 1); coping(m, .30, 1, 1)
        with m.at((-.04, .03, 2.94), rx(-9) @ ry(7)): m.block((.60, .58, .17), 'flag_crack', bev=.05, rough=.03)
        R([(.0, .10, 1.9), (.06, -.26, 1.95), (.14, -.38, 1.4), (.06, -.42, .7), (.30, -.50, .12), (.72, -.66, -.02)], [.07, .09, .08, .065, .05, .012]); R([(-.1, .1, 1.5), (-.20, -.30, 1.52), (-.30, -.38, 1.0), (-.46, -.44, .35), (-.80, -.62, -.02)], [.05, .065, .055, .045, .01]); R([(.1, .1, 1.3), (.24, -.3, 1.30), (.40, -.36, .8), (.42, -.44, .2), (.48, -.72, 0)], [.05, .05, .04, .03, .01]); R([(.05, .1, 2.2), (-.05, -.2, 3.1), (-.02, -.37, 3.18), (.0, -.40, 2.5), (-.1, -.33, 2.0)], [.05, .06, .06, .045, .01]); R([(.10, -.37, 1.5), (.36, -.34, 1.75), (.66, -.31, 1.7), (.85, -.29, 1.45)], [.04, .035, .025, .008])
        for x, y, r in ((.22, -.62, .17), (-.18, -.56, .12), (.55, -.50, .11), (-.52, -.70, .08), (.05, -.82, .07)): boulder(m, (x, y, 0), r, 'rock', n=6, rows=2)
        wallinfo(m, 'crypt-wall-cracked-low', d=1.3); return m
    return fn
def arch(low=False, W=1, pal='cstone'):
    """Door frame in the wall: an opening 1.2 m wide and 2.5 m high (wide: 4 m long, opening 2.8 m). Doors and gates use the same origin."""
    def fn():
        m = Model(f'arch-{W}-{low}'); X = W; r = .6 if W == 1 else 1.4; spring = 1.9 if W == 1 else 1.55; k = .5 if W == 1 else .55; D = .40; top = spring + (r if W == 1 else r * .78); hs = 1 if W == 1 else .78
        for s in (-1, 1):
            a, b = (-X, -r) if s < 0 else (r, X)
            if low: m.block((.20, D * 2, LOW + .06), 'flag_c', (s * (r + .10), 0, 0), .04, rough=.005, top='flag_b'); plinth(m, a if s < 0 else b - (X - r - .2), (a + X - r - .2) if s < 0 else b); [row(m, a if s < 0 else r + .2, -r - .2 if s < 0 else b, q * .165, .30, .27, .2, 1, 'cstone', top=FLAGS, bev=.03, rough=.006) for q in (-1, 1)]; continue
            plinth(m, a if s < 0 else r + .22, -r - .22 if s < 0 else b); course(m, (a, -T), (b, -T), .28, spring, 'crypt', a + X); course(m, (b, T), (a, T), .28, spring, 'crypt', 6 + X - b); course(m, (s * X, -T) if s > 0 else (s * X, T), (s * X, T) if s > 0 else (s * X, -T), 0, 3, 'crypt', 0)
            z = 0; i = 0
            while z < spring - .01: e = min((.42, .34, .46)[i % 3], spring - z); m.block((.24 if i % 2 else .30, D * 2, e), ('flag_c', 'flag_a', 'flag_d')[i % 3], (s * (r + (.12 if i % 2 else .15)), 0, z), .03, rough=.004); z += e; i += 1
        if low: m.info.update(solid=True, footprint=[2 * W, .8], cell=dict(on='edge', size=[2 * W, 2]), blocks=[[-X, -.4, -r, .4], [r, -.4, X, .4]]); return m
        n = 8 if W == 1 else 12; A = [math.pi * i / n for i in range(n + 1)]; pt = lambda a, q=0: (math.cos(a) * (r + q), spring + math.sin(a) * (r + q) * hs)
        for i in range(n):                                         # the wall above the arch, then its ring of wedge stones
            p, q = pt(A[i]), pt(A[i + 1])
            for side, y in ((-1, -T), (1, T)):
                P = [(q[0], q[1]), (p[0], p[1]), (p[0], 2.72), (q[0], 2.72)]; lo = .3 + 1.6 * (1 if spring >= 1.9 else 0)
                if W == 1: poly(m, P, y, side, 'crypt', 2)
                else:
                    hi = LAY['strips']['crypt']['high']; Q = P if side < 0 else P[::-1]; m.face([m.pt((x, y, z)) for x, z in Q], [m.uvp('crypt', (x + X) * (1 if side < 0 else -1) + 12, (z - 1.5) / 1.6 * .98) for x, z in Q])
        for s_ in (-1, 1): a, b = (-X, -r) if s_ < 0 else (r, X); course(m, (a, -T), (b, -T), spring, 2.72, 'crypt', a + X + (2 if W == 1 else 0)); course(m, (b, T), (a, T), spring, 2.72, 'crypt', 6 + X - b)
        k2 = 7 if W == 1 else 11
        for i in range(k2):
            a0, a1 = math.pi * i / k2, math.pi * (i + 1) / k2; key = i == k2 // 2; o = .34 if key else .24; z = pt((a0 + a1) / 2, 0); P = [pt(a0 + .01), (pt(a0 + .01, o)), pt(a1 - .01, o), pt(a1 - .01)]; m.plate(P, D * 2 + (.10 if key else (.0 if i % 2 else .03)), 'crownstone' if key else ('flag_c', 'flag_a', 'flag_d')[i % 3], edge='flag_b')
        frieze(m, -X, X); row(m, -X, X, 0, 3.0, .68, .2, 2 * W, 'cstone', top=FLAGS, bev=.045, rough=.008, uneven=.015)
        m.info.update(solid=True, footprint=[2 * W, .8], cell=dict(on='edge', size=[2 * W, 2]), low='crypt-arch%s-low' % ('' if W == 1 else '-wide'), blocks=[[-X, -.4, -r, .4], [r, -.4, X, .4]], opening=[round(2 * r, 2), round(top, 2)]); m.soft = 1.0; return m
    return fn

# ---------------------------------------------------------------- doors
def archdoor(r=.585, s=1.9, h=2.48, n=6): return [(-r, .02), (r, .02)] + [(r * math.cos(math.pi * i / n), s + (h - s) * math.sin(math.pi * i / n)) for i in range(n + 1)]
def door(open_=False, gate=False):
    def fn():
        m = Model(f'door-{open_}-{gate}'); r = .585
        with m.at((-r, 0, 0), rz(-104 if open_ else 0)), m.at((r, 0, 0)):
            if gate:
                for k in range(6): x = -.49 + k * .196; z = 1.9 + .575 * math.sqrt(max(0, 1 - (x / r) ** 2)); m.tube([(x, 0, .05), (x, 0, z)], .022, 'rust', n=6); m.loft([(x, 0, 1.05, .022), (x, 0, 1.10, .045), (x, 0, 1.15, .022)], 'irondark', n=5, caps=(False, False))
                for z in (.16, .98, 1.86): m.box((1.15, .055, .06), 'irondark', (0, 0, z))
                m.tube([(r * .985 * math.cos(a), 0, 1.88 + .59 * math.sin(a)) for a in np.linspace(0, math.pi, 9)], .03, 'irondark', n=5); [m.box((.05, .055, 1.9), 'irondark', (s * .56, 0, .97), faces='xXyYZ') for s in (-1, 1)]; m.block((.16, .11, .22), 'rust', (.46, 0, .92), .02); m.box((.03, .115, .06), 'void', (.46, 0, 1.0), faces='yY')
            else:
                m.plate(archdoor(), .10, 'coffin', edge='ropewood')
                for s in (-1, 1):
                    for z in (.50, 1.9): m.box((1.02, .024, .12), 'irondark', (-.06, s * .060, z), faces='xXZzyY'); m.loft([(.44, s * .060, z, .085, .012), (.52, s * .060, z, .0)], 'irondark', n=4, auto=True) if False else None; nails(m, [(x, s * .074, z) for x in (-.45, -.15, .15, .38)], .03, 'rust')
                    m.loft([(.40, s * .05, 1.12, .055), (.40, s * .09, 1.12, .04)], 'irondark', n=7, auto=True); m.tube([(.40 + .085 * math.cos(a), s * .09, 1.03 + .085 * math.sin(a)) for a in np.linspace(0, TAU, 9)], .014, 'irondark', n=4, caps=(False, False))
        m.info.update(solid=not open_, footprint=[1.2, .2] if not open_ else [.2, 1.2], cell=EDGE); n = 'crypt-gate' if gate else 'crypt-door'
        if not open_: m.info['open'] = n + '-open'
        return m
    return fn

# ---------------------------------------------------------------- stairs
def step(m, y0, y1, z, W=.86, t='flag_a', h=.25): m.block((W * 2, y1 - y0 + .03, h), t, (0, (y0 + y1) / 2, z - h), .03, rough=.004, faces='yZ')
def stairs_down():
    """Two cells long (y = -2 to +2), walked from the front (-Y) down to the back; the floor tiles of those two cells are left out."""
    m = Model('stairs-down'); n = 10
    for i in range(n): step(m, -1.98 + i * .36, -1.98 + (i + 1) * .36, -.02 - i * .24, t=FLAGS[i % 4], h=.26)
    for s in (-1, 1):
        a, b = ((s * .86, -2), (s * .86, 2)); p, q = (b, a) if s > 0 else (a, b); [course(m, *((p, q) if True else (q, p)), -2.8 + 0, -.0, 'crypt', 0, base=-2.9)]; row_y(m, s, -2, 2); 
        m.block((.34, .34, .95), 'flag_d', (s * .87, -1.86, 0), .04, rough=.004, top='flag_c'); m.loft([(s * .87, -1.86, .95, .12), (s * .87, -1.86, 1.02, .16), (s * .87, -1.86, 1.06, .13)], 'bronze', n=8, capt='coal'); flames(m, s * .87, -1.86, 1.03, .10, .34)
    course(m, (-.86, 1.99), (.86, 1.99), -2.9, .0, 'crypt', 2, base=-2.9); m.plate([(-.55, -2.9), (.55, -2.9), (.55, -1.5), (.3, -1.1), (0, -.95), (-.3, -1.1), (-.55, -1.5)], .03, 'void', z=0) if False else None
    with m.at((0, 1.95, 0)): m.plate([(-.55, -2.6), (.55, -2.6), (.55, -1.35), (.34, -.95), (0, -.78), (-.34, -.95), (-.55, -1.35)], .05, 'void', edge='wallfill'); 
    m.block((2.0, .26, .5), 'cstone', (0, 1.87, 0), .05, rough=.006, top='flag_b'); m.sheet([(-.86, 1.60, -2.45), (.86, 1.60, -2.45), (.86, 2, -2.45), (-.86, 2, -2.45)], 'flag_b')
    m.info.update(solid=False, footprint=[2, 4], cell=dict(on='tile', size=[2, 4]), blocks=[[-1, -2, -.7, 2], [.7, -2, 1, 2], [-1, 1.7, 1, 2]], light=warm(0, -1.9, 1.5, 4), exit=dict(x=0, y=.4, to='down')); m.sunk = True; m.soft = 1.2; return m
def row_y(m, s, y0, y1):
    with m.at((s * .87, (y0 + y1) / 2, 0), rz(90)): row(m, y0, y1, 0, 0, .26, .42, 4, 'cstone', top=FLAGS, bev=.045, rough=.006, uneven=.02)
def stairs_up():
    """Two cells long, walked from the front (-Y) up to a lit doorway at the back."""
    m = Model('stairs-up'); n = 9
    for i in range(n): step(m, -1.9 + i * .36, -1.9 + (i + 1) * .36, .22 * (i + 1), t=FLAGS[i % 4], h=.24)
    m.sheet([(-.86, 1.30, 1.98), (.86, 1.30, 1.98), (.86, 1.8, 1.98), (-.86, 1.8, 1.98)], 'flag_b')
    for s in (-1, 1):
        for k in range(4): y0 = -1.95 + k * .97; z = .55 + k * .62; c = ((s * .87, y0), (s * .87, y0 + .97)); w = .15; x0, x1 = s * .87 - w, s * .87 + w; course(m, (x0, y0 + .97), (x0, y0), 0, z + .02, 'crypt', k * .97); course(m, (x1, y0), (x1, y0 + .97), 0, z + .02, 'crypt', k * .97); course(m, (x0, y0), (x1, y0), max(0, z - .62), z + .02, 'crypt', 0); m.block((.38, 1.0, .17), 'cstone', (s * .87, y0 + .485, z), .045, rough=.005, top=FLAGS[k])
        m.block((.40, .36, 4.1), 'flag_c', (s * .80, 1.80, 0), .05, rough=.004)
    with m.at((0, 1.93, 0)): m.plate([(-.62, 1.96), (.62, 1.96), (.62, 3.5), (.4, 3.9), (0, 4.1), (-.4, 3.9), (-.62, 3.5)], .05, 'daylight', edge='')
    m.block((2.1, .44, .30), 'cstone', (0, 1.80, 4.1), .06, top='flag_b', rough=.005); m.block((.55, .08, .26), 'crownstone', (0, 1.55, 4.12), .01, faces='xXyZ'); course(m, (1, 1.98), (-1, 1.98), 0, 4.1, 'crypt', 2)
    for s in (-1, 1): m.plate([(s * .6, 3.55), (s * .6, 4.1), (0, 4.1), (s * .1, 4.02), (s * .36, 3.88)][::s], .30, 'flag_d', edge='flag_b') if False else None
    m.info.update(solid=False, footprint=[2, 4], cell=dict(on='tile', size=[2, 4]), blocks=[[-1, -2, -.7, 2], [.7, -2, 1, 2], [-1, 1.7, 1, 2]], light=dict(color='#cfe0e6', x=0, y=1.2, z=3.1, r=6), exit=dict(x=0, y=.4, to='up')); m.soft = 1.0; return m

# ---------------------------------------------------------------- pillars
def pillar(kind):
    def fn():
        m = Model('pillar-' + kind)
        if kind == 'square':
            m.block((1.06, 1.06, .24), 'flag_b', bev=.05, rough=.004); m.block((.90, .90, .16), 'flag_d', (0, 0, .23), .05); z = .38
            for i, e in enumerate((.95, .95, .95)): m.block((.72, .72, e), ('arches', 'knot', 'arches')[i], (0, 0, z), .05, side='flag_b'); z += e - .005; m.block((.78, .78, .10), 'cstone', (0, 0, z - .05), .03) if i < 2 else None
            m.block((.88, .88, .16), 'flag_a', (0, 0, z), .05); m.block((1.08, 1.08, .24), 'cstone', (0, 0, z + .15), .07, top='flag_c', rough=.005); m.info.update(footprint=[1.06, 1.06]); return m
        h = 3.3; m.loft([(0, 0, 0, .58), (0, 0, .16, .58), (0, 0, .20, .55)], 'flag_b', n=8); N = 12
        m.loft([(0, 0, .18, .50), (0, 0, .26, .53), (0, 0, .34, .50), (0, 0, .38, .43), (0, 0, .44, .41)], 'cstone', n=N, caps=(False, False))
        def drum(z, e, t, last=False): g = m.rng.uniform(-.008, .008, 2); old = MAT[t]; MAT[t] = 2.5; m.loft([(g[0], g[1], z, .375), (g[0], g[1], z + .02, .40), (g[0], g[1], z + e - .02, .395), (g[0], g[1], z + e, .37)], t, n=N, caps=(False, last), wrap=2, phase=math.pi + m.rng.uniform(-.6, .6)); MAT[t] = old
        if kind == 'broken':
            drum(.43, .62, 'pale'); drum(1.05, .55, 'pale'); ids = m.loft([(0, 0, 1.60, .39), (.01, 0, 1.86, .39)], 'pale', n=N, caps=(False, False)); c = m.pt((.02, .0, 1.84)); q = [m.pt((.39 * math.cos(a) * .98, .39 * math.sin(a) * .98, 1.86 + .22 * math.sin(a * 1.7 + 1) + (.08 if i % 2 else -.04))) for i, a in enumerate(math.pi / N + TAU * k / N - math.pi / 2 for k in range(N))]
            for i in range(N): j = (i + 1) % N; m.face([ids[1][i], ids[1][j], q[j], q[i]], [m.uvp('pale', *u) for u in ((.2, .2), (.4, .2), (.4, .4), (.2, .4))]); m.face([q[i], q[j], c], [m.uvp('wallfill', *u) for u in ((.1, .1), (.5, .1), (.3, .5))])
            with m.at((.95, -.35, .37), rz(24) @ ry(90)): m.loft([(0, 0, -.45, .36), (0, 0, -.42, .385), (0, 0, .42, .385), (.02, 0, .46, .33)], 'pale', n=10, capt='wallfill', wrap=2)
            for x, y, r, t in ((-.75, -.35, .20, 'pale'), (-.55, -.72, .13, 'rock'), (.15, -.85, .15, 'pale'), (.45, -.95, .08, 'rock'), (.3, .75, .16, 'pale')): boulder(m, (x, y, 0), r, t, n=6, rows=2)
            m.info.update(footprint=[1.16, 1.16], blocks=[[-.58, -.58, .58, .58], [.5, -.85, 1.4, .12]]); return m
        z = .43
        for i, e in enumerate((.62, .58, .66, .60)): drum(z, e, 'pale'); z += e
        m.loft([(0, 0, z - .01, .41), (0, 0, z + .05, .45), (0, 0, z + .11, .41)], 'cstone', n=N, caps=(False, False)); m.loft([(0, 0, z + .10, .40), (0, 0, z + .26, .46), (0, 0, z + .38, .58)], 'cknot', n=N, caps=(False, True), wrap=3)
        for k in range(8):                                         # stone leaves under the top slab
            a = k * math.pi / 4 + .39; m.loft([(math.cos(a) * .41, math.sin(a) * .41, z + .10, .075), (math.cos(a) * .53, math.sin(a) * .53, z + .28, .085), (math.cos(a) * .66, math.sin(a) * .66, z + .30, .03)], 'pale', n=4, auto=True, caps=(False, True))
        m.block((1.16, 1.16, .20), 'cstone', (0, 0, z + .37), .06, top='flag_d', rough=.005); m.info.update(footprint=[1.1, 1.1]); return m
    return fn

# ---------------------------------------------------------------- tombs
def coffin_body(m, closed=True, tile='coffin', skel=False, lid=True):
    """Six-sided coffin along y, 2.0 m long, head at +Y, foot at z = 0."""
    O = [(-.24, -.98), (.24, -.98), (.36, .45), (.26, .98), (-.26, .98), (-.36, .45)]; h = .40; n = 6
    def ring(k, z): return [m.pt((x * k, y * (1 - (1 - k) * .4), z)) for x, y in O]
    lo, up = ring(.90, 0), ring(1, h)
    for i in range(n): j = (i + 1) % n; L = math.dist(O[i], O[j]); m.quad([lo[i], lo[j], up[j], up[i]], [V(0, 0, 0), V(L, 0, 0), V(L, 0, h), V(0, 0, h)], tile)
    if closed: lidplate(m, h)
    else:
        inn, bot = ring(.88, h), ring(.84, .08)
        for i in range(n): j = (i + 1) % n; L = math.dist(O[i], O[j]); m.quad([up[i], up[j], inn[j], inn[i]], [V(0, 0, 0), V(L, 0, 0), V(L, 0, .05), V(0, 0, .05)], 'ropewood'); m.quad([inn[i], inn[j], bot[j], bot[i]], [V(0, 0, 0), V(L, 0, 0), V(L, 0, .3), V(0, 0, .3)], 'rugdark')
        m.face(bot, [m.uvp('c_linen', .5 + x, .5 + y * .5) for x, y in O])
def lidplate(m, z, t=.09):
    O = [(-.26, -1.02), (.26, -1.02), (.39, .46), (.28, 1.02), (-.28, 1.02), (-.39, .46)]; a = [m.pt((*p, z)) for p in O]; b = [m.pt((*p, z + t * .6)) for p in O]; c = [m.pt((x * .80, y * .93, z + t)) for x, y in O]
    for i in range(6): j = (i + 1) % 6; L = math.dist(O[i], O[j]); m.quad([a[i], a[j], b[j], b[i]], [V(0, 0, 0), V(L, 0, 0), V(L, 0, .05), V(0, 0, .05)], 'ropewood'); m.quad([b[i], b[j], c[j], c[i]], [V(0, 0, 0), V(L, 0, 0), V(L, 0, .09), V(0, 0, .09)], 'coffin')
    m.face(c, [m.uvp('coffin', .5 + y * .5, .5 + x * 1.1) for x, y in [(x * .8, y * .93) for x, y in O]]); m.block((.40, .40, .022), 'coffinlid', (0, .22, z + t - .002), .008, side='bronze'); m.block((.16, .80, .016), 'bronze', (0, -.42, z + t - .002), .006); nails(m, [(x * .9, y * .96, z + t * .8) for x, y in O], .022, 'bronze')
def coffin(kind):
    def fn():
        m = Model('coffin-' + kind)
        if kind == 'standing':                                     # leans against a wall at +Y
            with m.at((0, -.06, .02), rx(81)), m.at((0, 1.0, -.25)): coffin_body(m)
            m.info.update(footprint=[.8, .7])
            return m
        coffin_body(m, kind == 'closed')
        if kind == 'open':
            with m.at((0, 0, .08), rz(90)): skeleton(m, 0)
            with m.at((.53, -.06, .285), rz(4) @ ry(44)): lidplate(m, .0)
            m.info.update(footprint=[1.3, 2.1])
        else: m.info.update(footprint=[.8, 2.05], open='crypt-coffin-open')
        return m
    return fn
def tomb_base(m, L=2.3, W=1.15, h=.78, dark=False):
    """Chest tomb along x: a stepped foot, carved panels between corner posts."""
    m.block((L + .24, W + .24, .14), 'flag_b', bev=.04, rough=.004); m.block((L + .06, W + .06, .10), 'pale', (0, 0, .13), .04)
    m.walls(-L / 2 + .06, L / 2 - .06, -W / 2 + .05, W / 2 - .05, .2, h, 'flag_b') if False else None
    n = 4; w = (L - .22) / n; pz, ph = .22, h - .22
    for s, f in ((-1, 'y'), (1, 'Y')):
        for i in range(n): x = -L / 2 + .11 + w * (i + .5); m.sheet([(x - w / 2, s * (W / 2 - .05), pz), (x + w / 2, s * (W / 2 - .05), pz), (x + w / 2, s * (W / 2 - .05), h), (x - w / 2, s * (W / 2 - .05), h)] if s < 0 else [(x + w / 2, s * (W / 2 - .05), pz), (x - w / 2, s * (W / 2 - .05), pz), (x - w / 2, s * (W / 2 - .05), h), (x + w / 2, s * (W / 2 - .05), h)], ('carches', 'cknot')[i % 2] if i in (0, 3) else 'carches')
    for s in (-1, 1):
        y = (W - .22) / 2; P = [(s * (L / 2 - .05), -s * -y * -1 if False else (-y if s > 0 else y), pz), (s * (L / 2 - .05), (y if s > 0 else -y), pz), (s * (L / 2 - .05), (y if s > 0 else -y), h), (s * (L / 2 - .05), (-y if s > 0 else y), h)]; [m.sheet([P[0] + (P[1] - P[0]) * a, P[0] + (P[1] - P[0]) * (a + .5), P[3] + (P[2] - P[3]) * (a + .5), P[3] + (P[2] - P[3]) * a], 'cknot') for P in [[V(*p) for p in P]] for a in (0, .5)]
        for q in (-1, 1): m.block((.18, .18, ph), 'pale', (s * (L / 2 - .07), q * (W / 2 - .07), pz), .035, faces='xXyY')
def tomb_lid(m, L=2.3, W=1.15, z=.78, t=.20): m.block((L + .10, W + .10, .08), 'cstone', (0, 0, z), .03); m.block((L + .02, W + .02, t - .06), 'cstone', (0, 0, z + .07), .06, rough=.003)
def sarcophagus(kind):
    def fn():
        m = Model('sarcophagus-' + kind); m.minao = .45; tomb_base(m)
        if kind == 'closed':
            tomb_lid(m); [m.block((.48, .46, .10), t, (x, 0, .98), .04, side='pale') for x, t in ((-.49, 'cknot'), (0, 'crownstone'), (.49, 'cknot'))]; m.info.update(footprint=[2.54, 1.39], open='crypt-sarcophagus-open')
        if kind == 'open':
            z = .78; L, W = 2.3, 1.15                              # rim, inside, bones, and the lid pushed off to the back
            for s in (-1, 1): m.block((L + .04, .17, .09), 'pale', (0, s * (W / 2 - .06), z), .025); m.block((.17, W - .28, .088), 'pale', (s * (L / 2 - .06), 0, z), .02)
            x, y = L / 2 - .15, W / 2 - .15; m.sheet([(x, y, .3), (-x, y, .3), (-x, y, z + .02), (x, y, z + .02)][::-1], 'wallfill'); m.sheet([(-x, -y, .3), (x, -y, .3), (x, -y, z + .02), (-x, -y, z + .02)][::-1], 'wallfill'); m.sheet([(x, -y, .3), (x, y, .3), (x, y, z + .02), (x, -y, z + .02)][::-1], 'wallfill'); m.sheet([(-x, y, .3), (-x, -y, .3), (-x, -y, z + .02), (-x, y, z + .02)][::-1], 'wallfill'); m.sheet([(-x, -y, .36), (x, -y, .36), (x, y, .36), (-x, y, .36)], 'c_dark'); skeleton(m, .38)
            with m.at((.16, .98, .46), rz(5) @ rx(-58)): m.block((2.34, 1.16, .15), 'pale', (0, 0, -.07), .05, rough=.003); [m.block((.48, .46, .06), t, (x, 0, .075), .02, side='pale') for x, t in ((-.49, 'cknot'), (0, 'crownstone'), (.49, 'cknot'))]
            for p in ((-.6, -.95, .09), (-.35, -1.05, .06)): boulder(m, (p[0], p[1], 0), p[2], 'pale', n=5, rows=1)
            m.info.update(footprint=[2.54, 1.9])
        if kind == 'knight': tomb_lid(m); effigy(m, .97); m.info.update(footprint=[2.54, 1.39])
        return m
    return fn
def effigy(m, z):
    """A knight carved on his own tomb: head at +X on a cushion, hands on his sword, a hound at his feet."""
    P = 'pale'; m.loft([(.84, 0, z + .01, .18, .27), (.84, 0, z + .08, .21, .30), (.84, 0, z + .13, .15, .24)], P, n=8, sq=5)
    m.loft([(.72, 0, z + .17, .08), (.78, 0, z + .21, .115), (.90, 0, z + .22, .125), (1.00, 0, z + .20, .09), (1.04, 0, z + .18, 0)], P, n=8, auto=True, caps=(True, False))            # helm
    m.box((.10, .15, .02), 'void', (.825, 0, z + .335), faces='Z') if False else None; m.beam((.76, 0, z + .325), (1.0, 0, z + .32), .035, .05, P); m.block((.05, .17, .035), 'wallfill', (.83, 0, z + .305), .008)                                                   # crest, visor slit
    m.loft([(.70, 0, z + .13, .17, .10), (.62, 0, z + .15, .27, .15), (.36, 0, z + .16, .25, .16), (.12, 0, z + .13, .20, .12), (-.06, 0, z + .13, .23, .12)], P, n=10, auto=True, up=(0, 0, 1)) # chest, waist
    m.loft([(-.02, 0, z + .13, .24, .125), (-.30, 0, z + .12, .27, .11), (-.42, 0, z + .11, .29, .10)], 'pale', n=10, auto=True, up=(0, 0, 1))                                          # skirt of the surcoat
    for s in (-1, 1):
        m.ball((.58, s * .25, z + .16), (.10, .09, .10), P, n=7, rows=2); m.tube([(.56, s * .27, z + .14), (.32, s * .31, z + .12), (.26, s * .20, z + .28), (.30, s * .04, z + .34)], [.07, .06, .05, .045], P, n=6)
        m.tube([(-.36, s * .12, z + .10), (-.58, s * .12, z + .14), (-.84, s * .11, z + .09)], [.085, .075, .05], P, n=6); m.ball((-.58, s * .12, z + .17), (.06, .065, .05), P, n=6, rows=1); m.loft([(-.84, s * .11, z + .02, .05), (-.88, s * .12, z + .12, .05), (-.87, s * .13, z + .22, .03)], P, n=6)
    m.ball((.30, 0, z + .35), (.06, .075, .055), P, n=6, rows=2); m.block((.06, .30, .04), P, (.20, 0, z + .28), .01); m.loft([(.44, 0, z + .36, .035), (.38, 0, z + .35, .02), (.20, 0, z + .30, .02)], P, n=6, auto=True)
    m.plate([(-.05, -.62), (.05, -.62), (.05, .2), (-.05, .2)], .03, P) if False else None; m.loft([(.20, 0, z + .28, .045, .015), (-.30, 0, z + .25, .04, .015), (-.66, 0, z + .24, .0)], P, n=4, auto=True, up=(0, 0, 1))
    m.loft([(-1.06, -.24, z + .05, .05), (-1.05, -.08, z + .09, .10), (-1.05, .12, z + .09, .10), (-1.04, .24, z + .10, .06)], P, n=7, auto=True); m.ball((-1.02, .29, z + .13), (.075, .085, .07), P, n=6, rows=2); m.tube([(-1.0, .27, z + .18), (-1.0, .24, z + .24)], [.03, 0], P, n=4)

# ---------------------------------------------------------------- urns and things that break
def urnshape(m, k, top=1.0, t=None):
    prof = {1: [(0, .13), (.03, .14), (.07, .10), (.22, .24), (.40, .27), (.54, .20), (.62, .12), (.68, .12), (.72, .165), (.75, .16)], 2: [(0, .16), (.04, .17), (.08, .14), (.30, .22), (.62, .24), (.80, .18), (.86, .15), (.92, .19), (.95, .185)], 3: [(0, .11), (.03, .12), (.10, .19), (.26, .28), (.36, .26), (.42, .17), (.46, .19), (.48, .18)]}[k]
    tt = {1: ['clay', 'clay', 'clay', 'clayband', 'clay', 'clay', 'clay', 'clay', 'clay'], 2: ['clay', 'clay', 'clay', 'clayband', 'clay', 'clay', 'clay', 'clay'], 3: ['clay', 'clay', 'clay', 'clayband', 'clay', 'clay', 'clay']}[k]
    P = [(0, 0, z, r) for z, r in prof if z <= top]; n = 12
    if top < 1: return P, tt
    r = prof[-1][1]; z = prof[-1][0]; m.loft(P + [(0, 0, z - .01, r * .74), (0, 0, z - .09, r * .66)], 'clay', n=n, tiles=tt + ['clay', 'clay', 'void'], caps=(False, True), capt='void')
    if k == 1:
        for s in (-1, 1): m.tube([(s * .12, 0, .66), (s * .25, 0, .68), (s * .27, 0, .55), (s * .22, 0, .46)], .022, 'clay', n=5, caps=(False, False))
    if k == 3: m.loft([(0, 0, .46, .20), (0, 0, .49, .19), (0, 0, .54, .08), (0, 0, .56, .03), (0, 0, .60, .045), (0, 0, .62, 0)], 'clay', n=n)
def urn(k):
    def fn(): m = Model(f'urn-{k}'); urnshape(m, k); m.info.update(footprint=[.5, .5], breaks='crypt-urn-broken', bits=[f'crypt-urn-bit-{i}' for i in range(1, 6)]); return m
    return fn
def shard(m, r=.24, a0=0, a1=1.2, z0=0, z1=.25, t='clay', jag=.05):
    """A curved piece of pot, seen from both sides."""
    n = 3; A = np.linspace(a0, a1, n + 1); lo = [V(math.cos(a) * r, math.sin(a) * r, z0 + m.rng.uniform(0, jag)) for a in A]; hi = [V(math.cos(a) * r * .9, math.sin(a) * r * .9, z1 - m.rng.uniform(0, jag * 1.6)) for a in A]; k = .90; lo2, hi2 = [p * V(k, k, 1) for p in lo], [p * V(k, k, 1) for p in hi]; I = [[m.pt(p) for p in q] for q in (lo, hi, lo2, hi2)]
    for i in range(n):
        u = [(i / n, 0), ((i + 1) / n, 0), ((i + 1) / n, 1), (i / n, 1)]; f = lambda ids, tt, uv=u: m.face(ids, [m.uvp(tt, *q) for q in uv])
        f([I[0][i], I[0][i + 1], I[1][i + 1], I[1][i]], t); f([I[2][i + 1], I[2][i], I[3][i], I[3][i + 1]], 'clay'); f([I[1][i], I[1][i + 1], I[3][i + 1], I[3][i]], 'clay'); f([I[0][i + 1], I[0][i], I[2][i], I[2][i + 1]], 'clay')
    for i, q in ((0, 1), (n, 0)): J = [I[0][i], I[1][i], I[3][i], I[2][i]]; m.face(J if q else J[::-1], [m.uvp('clay', *u) for u in ((0, 0), (0, 1), (.2, 1), (.2, 0))])
def urn_broken():
    m = Model('urn-broken'); P, tt = urnshape(m, 1, .07); m.loft(P + [(0, 0, .07, .085)], 'clay', n=10, capt='void'); shard(m, .22, .3, 2.2, .06, .34, 'clayband'); shard(m, .20, 3.4, 4.9, .06, .22)
    for x, y, t, a, b in ((.34, -.18, 40, 80, 10), (-.30, -.26, 160, 84, -8), (.10, -.42, 250, 78, 5), (-.38, .15, 90, 95, 0)):
        with m.at((x, y, .035), rz(t) @ rx(a)), m.at((-.2, 0, -.1)): shard(m, .22, -.45, .45, 0, .17, ('clay', 'clayband')[t % 20 > 5])
    m.loft([(0, 0, 0, .17), (0, 0, .05, .10), (0, 0, .08, 0)], 'soil', n=7, caps=(False, False)); m.info.update(solid=False, footprint=[.7, .7]); return m
def bit(kind, i):
    """One flying piece, centred on its own middle. `at` in the manifest = where it starts in the whole thing."""
    def fn():
        m = Model(f'bit-{kind}-{i}'); m.sunk = m.loose = True
        if kind == 'urn':
            a = [(0, .05, .28), (1.25, .05, .30), (2.5, .28, .52), (3.8, .30, .55), (5.0, .55, .74)][i - 1]; r = .24 if a[1] < .5 else .16; at = (math.cos(a[0] + .6) * r * .9, math.sin(a[0] + .6) * r * .9, (a[1] + a[2]) / 2)
            with m.at((-at[0], -at[1], -at[2])): shard(m, r, a[0], a[0] + 1.2, a[1], a[2], ('clay', 'clay', 'clayband', 'clayband', 'clay')[i - 1])
        if kind == 'crate':
            s = .35; at = [(0, -s, .35), (s, 0, .35), (0, s, .35), (-s, 0, .35), (0, 0, .68), (.1, .05, .1)][i - 1]; rot = [np.eye(3), rz(90), rz(180), rz(-90), rx(-90), rx(-80)][i - 1]
            with m.at((0, 0, 0), rot):
                for k in range(3): w = .22; x = (k - 1) * .225; h = .66 * m.rng.uniform(.75, 1); m.box((w, .035, h), 'ropewood', (x, 0, m.rng.uniform(-.04, .04)), shear=(m.rng.uniform(-.03, .03), 0))
                m.box((.68, .05, .09), 'wood', (0, -.035, .18)); m.box((.60, .05, .09), 'wood', (-.03, -.035, -.20))
        if kind == 'barrel':
            if i <= 4:
                a = (i - 1) * math.pi / 2 + .3; at = (math.cos(a) * .27, math.sin(a) * .27, .41); 
                with m.at((0, 0, 0), rz(math.degrees(a) + 90)):
                    for k in (-1, 0, 1): 
                        with m.at((k * .125, .012 * k * k, 0), rz(-k * 14)): m.loft([(0, .035, -.40, .055, .016), (0, 0, 0, .066, .018), (0, .035, .38 - .05 * abs(k), .055, .016)], 'ropewood', n=4, sq=9, phase=math.pi / 4)
            elif i == 5: at = (0, 0, .80); m.loft([(0, 0, -.02, .25), (0, 0, .02, .25)], 'wood', n=9, capt='boards')
            else: at = (0, 0, .41); m.loft([(0, 0, -.035, .305), (0, 0, .035, .31), (0, 0, .035, .29), (0, 0, -.035, .285), (0, 0, -.035, .305)], 'irondark', n=12, caps=(False, False))
        m.info.update(solid=False, at=[round(float(q), 2) for q in at]); m.soft = .3; return m
    return fn
def crate_(k):
    def fn(): m = Model(f'crate{k}'); crate(m, 0, 0, 0, .72 if k == 1 else .56, 0); m.info.update(footprint=[.72, .72] if k == 1 else [.56, .56], bits=[f'crypt-crate-bit-{i}' for i in range(1, 7)]); return m
    return fn
def barrel_(): m = Model('barrel'); barrel(m, 0, 0); m.info.update(footprint=[.62, .62], bits=[f'crypt-barrel-bit-{i}' for i in range(1, 7)]); return m

# ---------------------------------------------------------------- bones
def bone_heap(k):
    def fn():
        m = Model(f'bone-heap-{k}'); g = m.rng; R = .75 if k == 1 else .48; lump(m, (0, 0, -.01), R * .66, 'soil', 11, 2, .25, (1, 1, .30))
        for i in range(22 if k == 1 else 12):
            a = i * 2.4; q = R * math.sqrt((i + .5) / (22 if k == 1 else 12)) * .95; h = .17 * (1 - q / R) * (1 if k == 1 else .7) + .045; x, y = math.cos(a) * q, math.sin(a) * q; t = g.uniform(0, TAU); l = g.uniform(.13, .22); bone(m, (x - math.cos(t) * l, y - math.sin(t) * l, h + g.uniform(-.02, .03)), (x + math.cos(t) * l, y + math.sin(t) * l, h + g.uniform(0, .06)), g.uniform(.017, .025), 3)
        for x, y, z, t, l in (((.05, -.05, .17, 15, -12), (.42, -.28, .05, 50, 10), (-.40, -.30, .05, -40, -15), (-.10, .30, .12, -10, 20), (.15, -.50, .03, 5, 0)) if k == 1 else ((.0, -.05, .11, -15, -10), (.28, -.18, .04, 60, 0))): skull(m, x, y, z, .125, t, l)
        ribs(m, -.05, -.02, .13, .9, 120) if k == 1 else None; m.info.update(solid=False, footprint=[1.5, 1.5] if k == 1 else [1, 1]); return m
    return fn
def skull_shelf():
    m = Model('skull-shelf'); W, D = 1.7, .42                      # back against a wall at +Y
    for s in (-1, 1): m.block((.16, D, 2.05), 'flag_d', (s * (W / 2 - .08), 0, 0), .03, rough=.004)
    m.sheet([(-W / 2 + .1, D / 2 - .03, 0), (W / 2 - .1, D / 2 - .03, 0), (W / 2 - .1, D / 2 - .03, 2.0), (-W / 2 + .1, D / 2 - .03, 2.0)], 'wallfill'); m.block((W + .12, D + .10, .16), 'cstone', (0, 0, 2.03), .04, rough=.004); m.block((W - .3, D - .04, .12), 'flag_b', (0, 0, 0), .02)
    for j, z in enumerate((.12, .62, 1.10, 1.56)):
        if j: m.block((W - .28, D - .04, .07), 'flag_b', (0, 0, z - .07), .015)
        x = -.58
        while x < .62: 
            if m.rng.random() > .12: skull(m, x, -.06 + m.rng.uniform(-.03, .03), z, .125 * m.rng.uniform(.92, 1.08), m.rng.uniform(-22, 22), m.rng.uniform(-6, 6), n=6, jaw=False)
            x += .195
    for x, h in ((-.5, .16), (-.40, .09), (.46, .12)): candle(m, x, -.04, 2.19, h, .035)
    m.info.update(footprint=[1.85, .52], light=warm(0, -.3, 2.4, 2.5)); return m
def candles(k):
    def fn():
        m = Model(f'candles-{k}'); L = {1: [(0, 0, .30), (.11, -.05, .20), (-.10, -.06, .24), (.03, -.13, .12), (-.05, .11, .16)], 2: [(0, .05, .36), (.14, -.02, .26), (-.13, .0, .18), (.06, -.14, .14), (-.08, -.13, .22), (.20, -.15, .09), (-.22, -.10, .10), (.12, .14, .17)], 3: [(0, 0, .16), (.10, .04, .10)]}[k]
        R = {1: .15, 2: .23, 3: .10}[k]; lump(m, (.0, -.01, -.005), R, 'wax', 9, 1, .22, (1, 1, .14), size=.4)
        for x, y, h in L: candle(m, x, y, .008, h, m.rng.uniform(.032, .046), fl=.11)
        m.info.update(solid=False, footprint=[.5, .5], light=warm(0, 0, .5, {1: 3, 2: 3.5, 3: 2}[k])); return m
    return fn
def brazier():
    m = Model('brazier')
    for k in range(3):
        a = k * TAU / 3 + .5; c, s = math.cos(a), math.sin(a); m.tube([(c * .36, s * .36, .02), (c * .22, s * .22, .35), (c * .16, s * .16, .66), (c * .27, s * .27, .92)], [.03, .028, .026, .024], 'irondark', n=5); m.ball((c * .37, s * .37, .04), .05, 'rust', n=6, rows=2)
    m.loft([(0, 0, .58, .14), (0, 0, .62, .17), (0, 0, .66, .14)], 'rust', n=9, caps=(False, False)); m.loft([(0, 0, .76, .10), (0, 0, .82, .26), (0, 0, .96, .36), (0, 0, 1.02, .38), (0, 0, 1.02, .34), (0, 0, .96, .32)], 'rust', n=12, capt='coal', wrap=2)
    for k in range(6): a = k * TAU / 6; m.loft([(math.cos(a) * .37, math.sin(a) * .37, 1.0, .03), (math.cos(a) * .40, math.sin(a) * .40, 1.14, 0)], 'irondark', n=4, caps=(False, False))
    flames(m, 0, 0, .95, .30, .78); m.info.update(footprint=[.8, .8], light=warm(0, 0, 1.6, 8)); return m
def chandelier():
    """Hangs: z = 0 is the floor, the ring is at 2.45 m, its chain goes up to 5 m."""
    m = Model('chandelier'); z = 2.45; R = .62; n = 12; chain(m, (0, 0, z + .78), (0, 0, 5.0), r=.05, n=15)
    m.loft([(0, 0, z, R), (0, 0, z + .07, R), (0, 0, z + .07, R - .07), (0, 0, z, R - .07), (0, 0, z, R)], 'rust', n=n, caps=(False, False), wrap=1)
    for k in range(4): a = k * math.pi / 2 + math.pi / 4; m.beam((math.cos(a) * (R - .03), math.sin(a) * (R - .03), z + .05), (0, 0, z + .74), .028, tile='irondark')
    m.beam((-R + .05, 0, z + .035), (R - .05, 0, z + .035), .045, .03, 'irondark'); m.beam((0, -R + .05, z + .035), (0, R - .05, z + .035), .04, .025, 'irondark'); m.ball((0, 0, z + .76), .07, 'rust', n=7, rows=2)
    for k in range(8): a = k * math.pi / 4; x, y = math.cos(a) * (R + .05), math.sin(a) * (R + .05); m.loft([(x, y, z + .01, .03), (x, y, z + .08, .075), (x, y, z + .10, .07)], 'irondark', n=6); candle(m, x, y, z + .09, .15 + .04 * (k % 3), .03, fl=.12)
    m.info.update(solid=False, footprint=[1.4, 1.4], light=warm(0, 0, 2.5, 8)); m.sunk = True; return m
def altar():
    m = Model('altar'); m.block((2.5, 1.25, .16), 'flag_b', bev=.04, rough=.004); m.block((1.9, .78, .76), 'rose', (0, 0, .15), .05, side='flag_b') if False else None; [m.block((.60, .74, .74), ('arches', 'crownstone', 'arches')[i], ((i - 1) * .60, 0, .15), .03, side='flag_b', faces='yYxXZ') for i in range(3)]; m.block((2.15, .98, .15), 'cstone', (0, 0, .88), .05, rough=.004)
    z = 1.031; w, y0 = .44, -.50                                   # a cloth that hangs over the front edge
    P = [[(x, .45, z + .004) for x in (-w, 0, w)], [(x, y0 - .008, z + .004) for x in (-w, 0, w)], [(x * 1.02, y0 - .035, z - .30) for x in (-w, 0, w)], [(x, y0 - .03, z - .62 + (0 if x else -.10)) for x in (-w, 0, w)]]
    g = [[m.pt(p) for p in r] for r in P]; v = [1, .72, .36, 0]
    for i in range(3):
        for j in range(2): u = [(j / 2, v[i + 1]), ((j + 1) / 2, v[i + 1]), ((j + 1) / 2, v[i]), (j / 2, v[i])]; m.face([g[i + 1][j], g[i + 1][j + 1], g[i][j + 1], g[i][j]], [m.uvp('c_red', *q) for q in u])
    for s in (-1, 1): m.loft([(s * .80, .1, z - .003, .10), (s * .80, .1, z + .03, .05), (s * .80, .1, z + .22, .035), (s * .80, .1, z + .25, .08), (s * .80, .1, z + .27, .075)], 'bronze', n=8); candle(m, s * .80, .1, z + .26, .24, .035, fl=.13); candle(m, s * .66, -.20, z - .003, .12, .035); candle(m, s * .92, -.24, z - .003, .17, .035)
    skull(m, .30, -.02, z + .004, .125, 15); m.loft([(-.05, .02, z + .004, .09), (-.05, .02, z + .03, .035), (-.05, .02, z + .14, .03), (-.05, .02, z + .20, .11), (-.05, .02, z + .31, .125), (-.05, .02, z + .31, .10), (-.05, .02, z + .24, .07)], 'gold', n=10, capt='void')
    m.info.update(footprint=[2.5, 1.25], light=warm(0, -.2, 1.7, 5)); return m
def book_stand():
    m = Model('book-stand'); m.loft([(0, 0, 0, .30), (0, 0, .10, .27), (0, 0, .15, .16)], 'pale', n=8); m.loft([(0, 0, .14, .12), (0, 0, .50, .08), (0, 0, .90, .10), (0, 0, .98, .16)], 'pale', n=8, caps=(False, True))
    with m.at((0, -.02, 1.06), rx(28)):
        m.block((.72, .50, .05), 'wood', (0, 0, -.06), .015); m.box((.72, .04, .07), 'wood', (0, -.25, .01)); m.block((.62, .42, .03), 'book', (0, .015, -.008), .01, side='leather')
        for s in (-1, 1):                                          # two bowed stacks of pages
            X = [0, .10, .22, .29]; Z = [.045, .085, .072, .045]
            for a in range(3): x0, x1 = s * X[a], s * X[a + 1]; P = [(x0, -.18, Z[a]), (x1, -.18, Z[a + 1]), (x1, .21, Z[a + 1]), (x0, .21, Z[a])]; u = [(.5 + .5 * s * X[a] / .29, 0), (.5 + .5 * s * X[a + 1] / .29, 0), (.5 + .5 * s * X[a + 1] / .29, 1), (.5 + .5 * s * X[a] / .29, 1)]; I = [m.pt(p) for p in P]; f = (I, u) if s > 0 else (I[::-1], u[::-1]); m.face(f[0], [m.uvp('pages', *q) for q in f[1]])
            e = [(s * X[i], -.18, Z[i]) for i in range(4)] + [(s * .29, -.18, .02), (0, -.18, .02)]; m.face([m.pt(p) for p in (e[::-1] if s > 0 else e)], [m.uvp('c_linen', .3 + p[0], .3 + p[2] * 3) for p in (e[::-1] if s > 0 else e)]); m.sheet([(s * .29, -.18 if s > 0 else .21, .02), (s * .29, .21 if s > 0 else -.18, .02), (s * .29, .21 if s > 0 else -.18, .045), (s * .29, -.18 if s > 0 else .21, .045)], 'c_linen')
        m.box((.03, .50, .006), 'c_red', (.03, -.05, .088), faces='xXyYZ') if False else None
    candle(m, .26, .20, 1.13, .14, .03); m.info.update(footprint=[.72, .6], light=warm(.2, .1, 1.5, 2.5)); return m
def statue(k):
    """Praying figures of pale stone on a base: 1 stands with bowed head, 2 kneels."""
    def fn():
        m = Model(f'statue-{k}', 55); m.minao = .42; P = 'pale'; m.block((1.0, 1.0, .18), 'flag_b', bev=.04, rough=.004); m.block((.84, .84, .46), 'cknot' if k == 1 else 'carches', (0, 0, .17), .04, side='pale', top='pale'); m.block((.94, .94, .10), 'pale', (0, 0, .62), .035); z = .71
        folds = lambda h, r0, r1, n=14, d=.10: [(0, 0, h, r0, r1)]
        def robe(rings, n=16, amp=.07):
            """A robe with folds: rings whose corners go in and out by turns."""
            ids = []; L = 0
            for i, (x, y, h, a, b) in enumerate(rings): ids.append([m.pt((x + math.cos(t) * a * q, y + math.sin(t) * b * q, h)) for t, q in ((TAU * j / n + math.pi / 2, 1 + (amp if j % 2 else -amp) * (1 - i / len(rings)) ) for j in range(n))])
            for i in range(len(ids) - 1):
                for j in range(n): q = (j + 1) % n; s0, s1 = (j / n * 3) % 1, 0; s1 = s0 + 3 / n; s0, s1 = (s0, s1) if s1 <= 1 else (0, 3 / n); m.face([ids[i][j], ids[i][q], ids[i + 1][q], ids[i + 1][j]], [m.uvp(P, s0, i / len(ids)), m.uvp(P, s1, i / len(ids)), m.uvp(P, s1, (i + 1) / len(ids)), m.uvp(P, s0, (i + 1) / len(ids))])
            return ids
        if k == 1:
            robe([(0, 0, z, .36, .32), (0, 0, z + .25, .31, .27), (0, .01, z + .75, .24, .19), (0, .02, z + 1.05, .25, .18), (0, .02, z + 1.28, .29, .18), (0, .0, z + 1.42, .20, .15), (0, -.02, z + 1.48, .10, .10)]); hz, hy = z + 1.56, -.07
            for s in (-1, 1): m.tube([(s * .27, .02, z + 1.28), (s * .33, -.10, z + 1.00), (s * .20, -.27, z + 1.02), (s * .03, -.33, z + 1.20)], [.10, .11, .12, .05], P, n=7); m.loft([(s * .20, -.25, z + 1.00, .11), (s * .24, -.22, z + .76, .09), (s * .25, -.20, z + .66, .02)], P, n=6)
            hand = (0, -.35, z + 1.22)
        else:
            robe([(0, .10, z, .38, .44), (0, .10, z + .18, .34, .40), (0, .10, z + .36, .27, .28), (0, .08, z + .62, .24, .20), (0, .04, z + .84, .28, .18), (0, .0, z + .98, .19, .15), (0, -.03, z + 1.03, .10, .10)]); hz, hy = z + 1.10, -.10; m.loft([(0, -.10, z, .28, .22), (0, -.14, z + .22, .25, .20), (0, -.05, z + .36, .20, .14)], P, n=10)
            for s in (-1, 1): m.tube([(s * .25, .02, z + .84), (s * .31, -.14, z + .58), (s * .18, -.34, z + .64), (s * .03, -.40, z + .84)], [.10, .11, .11, .05], P, n=7)
            hand = (0, -.42, z + .86)
        for s in (-1, 1): m.loft([(s * .025, hand[1], hand[2] - .06, .035, .05), (s * .025, hand[1] - .01, hand[2] + .06, .03, .045), (s * .012, hand[1] - .04, hand[2] + .17, .012, .02)], P, n=6)
        with m.at((0, hy, hz), rx(20 if k == 1 else 26)):            # hood with the face deep inside
            m.loft([(0, .05, -.15, .17, .15), (0, .04, .0, .165, .17), (0, .05, .13, .14, .16), (0, .09, .22, .07, .09), (0, .13, .26, 0)], P, n=10, caps=(False, False)); m.loft([(0, -.10, -.13, .09, .05), (0, -.12, .0, .115, .055), (0, -.10, .11, .09, .05)], 'cstone', n=8, caps=(True, True)); m.ball((0, -.135, -.025), (.07, .055, .10), P, n=7, rows=3); m.box((.022, .04, .06), P, (0, -.185, -.03), faces='xXyzZ')
        if k == 1: m.info.update(footprint=[1, 1])
        else: m.info.update(footprint=[1, 1.1], light=warm(.3, -.45, 1.2, 2.5)); candle(m, .33, -.33, .71, .12, .035); candle(m, .25, -.38, .71, .07, .035)
        return m
    return fn
def throne():
    m = Model('throne'); m.block((2.1, 1.9, .18), 'flag_b', bev=.045, rough=.004); m.block((1.7, 1.55, .17), 'flag_d', (0, .08, .17), .045, rough=.004); z = .33
    m.block((1.0, .80, .40), 'crownstone', (0, .05, z), .04, side='flag_b'); m.block((1.08, .88, .09), 'cstone', (0, .03, z + .39), .03); m.block((.78, .66, .10), 'c_red', (0, -.02, z + .47), .045)
    with m.at((0, .47, z + .30), rx(-6)):
        m.plate([(-.50, 0), (.50, 0), (.50, 1.35), (.30, 1.58), (0, 1.72), (-.30, 1.58), (-.50, 1.35)], .18, 'pale', edge='pale'); m.plate([(-.34, .25), (.34, .25), (.34, 1.22), (0, 1.45), (-.34, 1.22)], .23, 'c_red', edge='gold', back='crownstone')
        for s in (-1, 1): m.block((.18, .24, 1.55), 'cstone', (s * .55, 0, -.05), .03); m.loft([(s * .55, 0, 1.50, .13), (s * .55, 0, 1.56, .15), (s * .55, 0, 1.62, .06), (s * .55, 0, 1.90, 0)], 'bronze', n=6, caps=(False, False))
        for x, h in ((-.24, .22), (0, .32), (.24, .22)): m.loft([(x, 0, 1.62 - abs(x) * .35, .07), (x, 0, 1.72 - abs(x) * .35, .05), (x, 0, 1.70 - abs(x) * .35 + h, 0)], 'gold', n=5, caps=(False, False))
    for s in (-1, 1): m.block((.20, .84, .10), 'pale', (s * .50, .0, z + .78), .03); m.block((.16, .16, .34), 'pale', (s * .50, -.28, z + .46), .03); skull(m, s * .50, -.40, z + .80, .15, n=8); m.loft([(s * .78, -.62, .34, .07), (s * .78, -.62, .36, .03), (s * .78, -.62, .9, .022), (s * .78, -.62, .93, .07)], 'irondark', n=6); candle(m, s * .78, -.62, .92, .18, .04, fl=.12)
    m.info.update(footprint=[2.1, 1.9], light=warm(0, -.8, 1.5, 5)); return m

# ---------------------------------------------------------------- iron and webs
def chains(k):
    def fn():
        m = Model(f'chains-{k}')
        if k == 1:                                                 # shackles on a wall at +Y (y = 0 is the wall's face)
            for s in (-1, 1): m.block((.16, .04, .16), 'rust', (s * .35, -.02, 2.0), .012); m.ball((s * .35, -.05, 2.08), .04, 'irondark', n=6, rows=1); chain(m, (s * .35, -.07, 2.06), (s * .30, -.10, 1.30), r=.035); m.tube([(s * .30 + .075 * math.cos(a), -.11 + .05 * math.sin(a), 1.22) for a in np.linspace(0, TAU, 9)], .018, 'rust', n=4, caps=(False, False))
            m.info.update(solid=False, footprint=[1, .2])
        else:                                                      # hangs from the dark above, with a hook
            chain(m, (0, 0, 1.75), (0, 0, 5.0), r=.055, n=18); m.tube([(0, 0, 1.78), (0, 0, 1.62), (.09, 0, 1.50), (.02, 0, 1.40), (-.09, 0, 1.46), (-.11, 0, 1.56)], [.03, .03, .03, .028, .022, .0], 'rust', n=5); m.info.update(solid=False, footprint=[.3, .3]); m.sunk = True
        return m
    return fn
def cobweb(k):
    """1: high in a corner (walls at +X and +Y of the origin). 2: low in a corner. 3: across a 1.2 m doorway's upper corner."""
    def fn():
        m = Model(f'cobweb-{k}'); m.minao = .9
        if k == 1: web(m, (0, 0, 2.95), (-1.0, -.02, 2.9), (-.02, -1.0, 2.8), 5); web(m, (-.01, -.01, 2.9), (-.02, -.75, 2.85), (-.02, -.05, 1.9), 4); web(m, (-.01, -.01, 2.9), (-.8, -.02, 2.8), (-.05, -.02, 2.0), 4)
        if k == 2: web(m, (0, 0, .05), (-.75, -.02, .04), (-.02, -.05, .85), 4); web(m, (0, 0, .05), (-.02, -.8, .04), (-.05, -.02, .8), 4); web(m, (0, 0, .30), (-.55, -.02, .25), (-.02, -.55, .3), 4)
        if k == 3: web(m, (.58, 0, 2.35), (-.25, 0, 2.42), (.58, 0, 1.25), 5, r=.005)
        m.info.update(solid=False, footprint=[1, 1]); m.sunk = True; m.bare = True; return m
    return fn
def bell():
    """The Bell Warden's bell: 2.2 m of cracked bronze in an oak frame, 4.6 m high. Nobody has rung it for two hundred years."""
    m = Model('bell', 40); W, D, Hh = 2.05, 1.15, 4.0
    for s in (-1, 1):
        for q in (-1, 1): m.beam((s * W, q * D, .22), (s * W * .88, q * .24, Hh), .30, .30, 'beam'); m.block((.52, .52, .24), 'flag_b', (s * W, q * D, 0), .05, rough=.006)
        m.beam((s * W * 1.0, -D - .1, .36), (s * W * 1.0, D + .1, .36), .26, .24, 'beam'); m.beam((s * W * .945, -.62, 2.1), (s * W * .945, .62, 2.1), .22, .22, 'beam'); m.beam((s * W * .97, 0, .45), (s * W * .88, 0, Hh), .22, .22, 'beam')
        m.beam((s * W * .90, 0, 2.9), (s * .95, 0, Hh + .02), .20, .20, 'beam')
        for z in (.36, 2.1): [m.box((.30, .12, .30), 'rust', (s * W * (1.0 if z < 1 else .945), q * (D if z < 1 else .62), z)) for q in (-1, 1)] if z < 0 else None
    m.beam((-W - .25, 0, Hh + .16), (W + .25, 0, Hh + .16), .42, .44, 'beam')
    for s in (-1, 1): m.box((.16, .47, .50), 'rust', (s * 1.5, 0, Hh + .16)); m.box((.14, .47, .50), 'rust', (s * .34, 0, Hh + .16)); nails(m, [(s * 1.5, -.25, Hh + .30), (s * 1.5, -.25, Hh + .02)], .045)
    top = Hh - .06; n = 20; prof = [(top - .02, .16), (top - .10, .42), (top - .22, .56), (top - .50, .63), (top - 1.05, .70), (top - 1.45, .80), (top - 1.72, .95), (top - 1.92, 1.12), (top - 2.02, 1.14), (top - 2.06, 1.10)]; tt = ['bronze', 'verdigris', 'verdigris', 'verdigris', 'verdigris', 'bronze', 'verdigris', 'bronze', 'bronze']
    gap = 5                                                        # the column that is broken open at the lip
    R = [[m.pt((math.cos(TAU * k / n - math.pi / 2 - TAU * (gap + .2) / n * 0) * r, math.sin(TAU * k / n - math.pi / 2) * r, z)) for k in range(n)] for z, r in prof]; I = [[m.pt((math.cos(TAU * k / n - math.pi / 2) * (r - .09), math.sin(TAU * k / n - math.pi / 2) * (r - .09), z)) for k in range(n)] for z, r in prof[3:]]
    broke = {(5, 1), (6, 1), (7, 1), (8, 1), (7, 0), (8, 0), (6, 2) if False else (8, 2)}
    for i in range(len(prof) - 1):
        for k in range(n):
            j = (k + 1) % n; s = [(k / n * 3) % 1, 0]; s[1] = s[0] + 3 / n; s = s if s[1] <= 1.001 else [0, 3 / n]; t0, t1 = 1 - i / 9, 1 - (i + 1) / 9
            if (i, k) in broke: continue
            m.face([R[i + 1][k], R[i + 1][j], R[i][j], R[i][k]], [m.uvp(tt[i], s[0], t1), m.uvp(tt[i], s[1], t1), m.uvp(tt[i], s[1], t0), m.uvp(tt[i], s[0], t0)])
            if i >= 3: a = i - 3; m.face([I[a][k], I[a][j], I[a + 1][j], I[a + 1][k]], [m.uvp('irondark', s[0], t0), m.uvp('irondark', s[1], t0), m.uvp('irondark', s[1], t1), m.uvp('irondark', s[0], t1)])
    for k in range(n):
        if (8, k) not in broke: j = (k + 1) % n; m.face([I[-1][k], I[-1][j], R[-1][j], R[-1][k]], [m.uvp('bronze', *u) for u in ((0, 0), (.3, 0), (.3, .2), (0, .2))])
    for i, k in broke:                                             # the thickness of the metal along the break
        for di, dk, e in ((0, -1, 'l'), (0, 1, 'r'), (-1, 0, 't')):
            o = (i + di, (k + dk) % n)
            if o in broke or not 0 <= o[0] < 9: continue
            j = (k + 1) % n; a = i - 3; q = dict(l=(R[i][k], R[i + 1][k], I[a + 1][k], I[a][k]), r=(R[i + 1][j], R[i][j], I[a][j], I[a + 1][j]), t=(R[i][j], R[i][k], I[a][k], I[a][j]))[e]; m.face(list(q), [m.uvp('bronze', *u) for u in ((0, 0), (.3, 0), (.3, .12), (0, .12))])
    for i in range(2):                                             # a dark crack runs up from the break
        P = [(1.5, top - 1.45, .80), (1.25, top - 1.2, .74), (1.75, top - .95, .69), (1.45, top - .62, .65)]
        for (k0, z0, r0), (k1, z1, r1) in zip(P, P[1:]): f = lambda k, z, r, o=0: (math.cos(TAU * (k + o) / n - math.pi / 2) * (r + .012), math.sin(TAU * (k + o) / n - math.pi / 2) * (r + .012), z); w = .09 * (1 - i) ; m.sheet([f(k0, z0, r0, -w), f(k0, z0, r0, w), f(k1, z1, r1, w * .7), f(k1, z1, r1, -w * .7)], 'void') if i == 0 else None
    for z, r in ((top - .30, .60), (top - 1.38, .785), (top - 1.52, .835)): m.loft([(0, 0, z - .03, r - .01), (0, 0, z, r + .035), (0, 0, z + .03, r - .01)], 'gold' if r < .7 else 'bronze', n=n, caps=(False, False), phase=0, wrap=3)
    for k in range(4): a = k * math.pi / 2 + .78; x, y = math.cos(a) * .665, math.sin(a) * .665; 
    for a in (-90, 30, 150):
        with m.at((0, 0, top - .78), rz(a + 90)), m.at((0, -.685, 0), rx(-7)): m.block((.40, .06, .40), 'crownstone', (0, 0, -.2), .015, side='bronze', faces='xXyZ')
    for s in (-1, 1): m.tube([(s * .10, 0, top - .05), (s * .16, 0, top + .06), (s * .08, 0, top + .12)], .05, 'bronze', n=6)
    m.tube([(0, 0, top - .4), (.05, 0, top - 1.9)], [.04, .06], 'rust', n=6); m.ball((.05, 0, top - 2.02), (.17, .17, .20), 'rust', n=9, rows=3)
    for x, y, r, t in ((.50, -1.30, .24, 30), (.9, -1.05, .16, -30)):
        with m.at((x, y, .05), rz(t) @ rx(80)): m.plate([(-r, -r * .7), (r * .9, -r), (r, r * .6), (-r * .2, r)], .08, 'verdigris', edge='bronze')
    m.tube([(W - .35, -.1, Hh + .1), (W - .36, -.2, 2.2), (W - .3, -.25, .9), (W - .2, -.35, .35)], .03, 'rope', n=5); m.info.update(footprint=[4.6, 2.9], blocks=[[-2.35, -1.45, -1.75, 1.45], [1.75, -1.45, 2.35, 1.45], [-1.15, -1.15, 1.15, 1.15]]); return m

# ---------------------------------------------------------------- the pit
def pit(kind):
    """Rim of a bottomless hole. straight: floor to the front (-Y), pit behind. out: the floor is one quarter (x < 0, y < 0). in: the pit is one quarter (x > 0, y > 0)."""
    def fn():
        m = Model('pit-' + kind); m.sunk = True; Z = -2.6
        def rim(path):
            """Broken slabs along the corner points of path, the pit on the left of it, one wall of rock below them."""
            Q = [V(*p) for p in path]
            for a, b in zip(Q, Q[1:]):
                d = norm(b - a); L = np.linalg.norm(b - a); n = max(1, round(L / .62)); q = m.rng.uniform(.8, 1.2, n); q = np.cumsum(np.r_[0, q / q.sum()]) * L
                for i in range(n):
                    c = a + d * (q[i] + q[i + 1]) / 2; t = m.rng.uniform(.0, .13)
                    with m.at((c[0], c[1], -.13 - m.rng.uniform(.002, .02)), rz(math.degrees(math.atan2(d[1], d[0]))) @ rx(-m.rng.uniform(0, 3))): m.block((q[i + 1] - q[i] - .01, .40 + t, .13), ('flag_crack', 'flag_a', 'flag_d')[i % 3], (0, t / 2 - .16, 0), .03, rough=.010)
            P, O = [], []
            for i, (a, b) in enumerate(zip(Q, Q[1:])):
                k = max(2, round(np.linalg.norm(b - a) / .5)); d = norm(b - a); o = V(-d[1], d[0])
                for j in range(k + (i == len(Q) - 2)): P.append(a + (b - a) * j / k); O.append(o)
                if i: z = -k - (i == len(Q) - 2); O[z] = O[z - 1] + o                       # the corner moves along both sides
            lv = [(-.10, .0), (-.55, .13), (-1.2, .05), (-1.9, .20), (Z, .14)]; e = len(P) - 1; ids = [[m.pt((*(p + o * (u + (m.rng.uniform(-.07, .07) if 0 < i < e and j else 0))), z)) for i, (p, o) in enumerate(zip(P, O))] for j, (z, u) in enumerate(lv)]
            for j in range(4):
                with tinted(strata=(1 - .24 * j,) * 3):
                    for i in range(e): s0, s1 = (i % 4) / 4, (i % 4 + 1) / 4; m.face([ids[j + 1][i + 1], ids[j + 1][i], ids[j][i], ids[j][i + 1]], [m.uvp('strata', *v) for v in ((s1, 1 - (j + 1) / 4), (s0, 1 - (j + 1) / 4), (s0, 1 - j / 4), (s1, 1 - j / 4))])
        rim(dict(straight=[(1, 0), (-1, 0)], out=[(0, -1), (0, 0), (-1, 0)], **{'in': [(1, 0), (0, 0), (0, 1)]})[kind][::-1])
        bed_ = dict(straight=[(-1, -1, 1, -.35)], out=[(-1, -1, -.35, -.35)], **{'in': [(-1, -1, 1, -.35), (-1, -.35, -.35, 1), (-.35, -.35, 0, 0)]})[kind]
        for a, b, c, d in bed_:
            nx, ny = max(1, round((c - a) / .66)), max(1, round((d - b) / .66))
            for i in range(nx):
                for j in range(ny): x0, x1, y0, y1 = a + (c - a) * i / nx, a + (c - a) * (i + 1) / nx, b + (d - b) * j / ny, b + (d - b) * (j + 1) / ny; m.block((x1 - x0 - .01, y1 - y0 - .01, .1), FLAGS[int(m.rng.integers(4))], ((x0 + x1) / 2, (y0 + y1) / 2, -.1 - m.rng.uniform(0, .02)), .022)
        m.info.update(solid=False, footprint=[2, 2], cell=TILE, blocks=dict(straight=[[-1, 0, 1, 1]], out=[[0, -1, 1, 1], [-1, 0, 0, 1]], **{'in': [[0, 0, 1, 1]]})[kind]); m.soft = .5; return m
    return fn

# ---------------------------------------------------------------- chests and the way-stone
def coins(m, x, y, z, r, n):
    """Loose coins lying on a heap."""
    for i in range(n):
        a = i * 2.4; q = math.sqrt((i + .5) / n); c, s = math.cos(a) * q, math.sin(a) * q
        with m.at((x + c * r * 1.3, y + s * r * .85, z + r * .44 * math.sqrt(max(0, 1 - q * q * .9)) + .004), rz(math.degrees(a)) @ ry(q * 30 + m.rng.uniform(-10, 10))): m.loft([(0, 0, 0, .030), (0, 0, .010, .030)], 'gold', n=6, caps=(False, True))
def chest(grade, open_=False):
    """1: old wood and iron. 2: red leather, bronze, a crown. 3: a king's gold chest with claws and gems."""
    def fn():
        m = Model(f'chest-{grade}-{open_}'); W, D, hh = ((.95, .60, .42), (1.10, .68, .48), (1.28, .80, .55))[grade - 1]; body, band_, lidt = (('boards', 'rust', 'boards'), ('leather', 'bronze', 'leather'), ('c_wine', 'gold', 'gold'))[grade - 1]; z = .06 if grade < 3 else .16
        m.block((W, D, hh), body if grade < 3 else 'pale', (0, 0, z), .025, faces='xXyY') if grade < 3 else m.block((W, D, hh), 'c_wine', (0, 0, z), .025, faces='xXyY')
        for s in (-1, 1):
            for q in (-1, 1):
                if grade < 3: m.block((.13, .13, z + .05), band_, (s * (W / 2 - .05), q * (D / 2 - .05), 0), .015)
                else: m.loft([(s * (W / 2 + .05), q * (D / 2 + .05), .0, .07), (s * (W / 2 + .03), q * (D / 2 + .03), .05, .085), (s * (W / 2 - .04), q * (D / 2 - .04), .13, .06), (s * (W / 2 - .04), q * (D / 2 - .04), .20, .09)], 'gold', n=7)
                m.block((.10, .10, hh), band_, (s * (W / 2 - .03), q * (D / 2 - .03), z), .012, faces='xXyY')
        for zz in (z, z + hh - .08): m.box((W + .03, D + .03, .08), band_, (0, 0, zz + .04), faces='xXyY')
        r = D / 2; n = 7; th = .05
        def lid():
            """Half-round lid, hinge at the back; built closed with its foot at z = 0."""
            A = [math.pi * i / n for i in range(n + 1)]; out = [(-math.cos(a) * r, math.sin(a) * r * .72) for a in A]; x = W / 2
            def shell(x0, x1, k, t, lift=0):
                for i in range(n): (y0, z0), (y1, z1) = out[i], out[i + 1]; P = [V(x0, y0 * k, z0 * k + lift), V(x1, y0 * k, z0 * k + lift), V(x1, y1 * k, z1 * k + lift), V(x0, y1 * k, z1 * k + lift)]; I = [m.pt(p) for p in P]; m.face(I, [m.uvp(t, *u) for u in ((0, i / n), (min(1, (x1 - x0)), i / n), (min(1, (x1 - x0)), (i + 1) / n), (0, (i + 1) / n))])
            shell(-x, x, 1, lidt if grade < 3 else 'c_wine'); w = .10
            for cx in ((-x + .05, x - .05) if grade == 1 else (-x + .05, 0, x - .05)):
                shell(cx - w / 2, cx + w / 2, 1.05, band_)
                for e in (-1, 1): X = cx + e * w / 2; [m.sheet([(X, out[i][0] * 1.05, out[i][1] * 1.05), (X, out[i][0], out[i][1]), (X, out[i + 1][0], out[i + 1][1]), (X, out[i + 1][0] * 1.05, out[i + 1][1] * 1.05)][::-e], band_) for i in range(n)]
            for e in (-1, 1): P = [(e * x, y, q) for y, q in out][::-e]; m.face([m.pt(p) for p in P], [m.uvp(body if grade < 3 else 'c_wine', .5 + p[1], .1 + p[2]) for p in P])
            if open_: shell_in = [V(-x + .05, p[0] * .86, p[1] * .84) for p in out]; [m.sheet([(x - .05, out[i][0] * .86, out[i][1] * .84), (-x + .05, out[i][0] * .86, out[i][1] * .84), (-x + .05, out[i + 1][0] * .86, out[i + 1][1] * .84), (x - .05, out[i + 1][0] * .86, out[i + 1][1] * .84)], 'rugdark' if grade < 2 else 'c_wine') for i in range(n)]; [m.face([m.pt((e * (x - .05), p[0] * .86, p[1] * .84)) for p in out][::e], [m.uvp('rugdark' if grade < 2 else 'c_wine', .5 + p[0], .1 + p[1]) for p in out][::e]) for e in (-1, 1)]; [m.sheet(q, band_) for q in ([(-x, -r, 0), (-x, -r * .86, 0), (x, -r * .86, 0), (x, -r, 0)], [(-x, r, 0), (x, r, 0), (x, r * .86, 0), (-x, r * .86, 0)][::-1], [(-x, -r, 0), (-x, r, 0), (-x + .05, r * .86, 0), (-x + .05, -r * .86, 0)], [(x, r, 0), (x, -r, 0), (x - .05, -r * .86, 0), (x - .05, r * .86, 0)])]
            m.block((.20, .07, .22), band_, (0, -r - .02, -.10), .02); m.ball((0, -r - .065, .03), .035, 'irondark' if grade < 3 else 'gem', n=6, rows=2)
            if grade == 3: [m.ball((s * W * .25, -r * .72, r * .52), .05, 'gem', n=6, rows=2) for s in (-1, 1)]; m.loft([(0, 0, r * .74, .14), (0, 0, r * .80, .12), (0, 0, r * 1.0, .15)], 'gold', n=10, caps=(False, False)); [m.loft([(math.cos(a) * .14, math.sin(a) * .14, r * .96, .035), (math.cos(a) * .165, math.sin(a) * .165, r * 1.2, 0)], 'gold', n=4, caps=(False, False)) for a in np.arange(5) * TAU / 5 + .3]
        top = z + hh
        if not open_:
            with m.at((0, 0, top)): lid()
        else:
            with m.at((0, r, top), rx(-104)), m.at((0, -r, 0)): lid()
            x, y = W / 2 - .05, D / 2 - .05; f = top - .10 if grade > 1 else top - .22
            for P in ([(x, y, f), (-x, y, f), (-x, y, top), (x, y, top)], [(-x, -y, f), (x, -y, f), (x, -y, top), (-x, -y, top)], [(x, -y, f), (x, y, f), (x, y, top), (x, -y, top)], [(-x, y, f), (-x, -y, f), (-x, -y, top), (-x, y, top)]): m.sheet(P[::-1], 'rugdark')
            m.sheet([(-W / 2, -D / 2, top), (W / 2, -D / 2, top), (x, -y, top), (-x, -y, top)], band_); m.sheet([(W / 2, D / 2, top), (-W / 2, D / 2, top), (-x, y, top), (x, y, top)], band_); m.sheet([(W / 2, -D / 2, top), (W / 2, D / 2, top), (x, y, top), (x, -y, top)], band_); m.sheet([(-W / 2, D / 2, top), (-W / 2, -D / 2, top), (-x, -y, top), (-x, y, top)], band_); m.sheet([(-x, -y, f), (x, -y, f), (x, y, f), (-x, y, f)], 'rugdark')
            if grade == 1: lump(m, (-.15, 0, f), .16, 'gold', 7, 2, .12, (1.4, 1, .5)); coins(m, -.15, 0, f, .17, 9); sack(m, .22, .03, f, .11)
            else:
                lump(m, (0, 0, f - .02), D * .42, 'gold', 9, 2, .10, (1.45, .95, .42)); coins(m, 0, 0, f, D * .40, 16); [m.ball((a, b, f + .14), .045, 'gem', n=5, rows=1) for a, b in ((-.2, -.08), (.12, .05), (.3, -.1))]
                if grade == 3: m.loft([(-.28, .1, f + .05, .07), (-.28, .1, f + .2, .03), (-.28, .1, f + .25, .09), (-.28, .1, f + .36, .10)], 'gold', n=8, capt='void'); [m.loft([(.2 + .012 * i, -.05 + .02 * i, f + .17 + .022 * i, .045), (.2 + .012 * i, -.05 + .02 * i, f + .19 + .022 * i, .045)], 'gold', n=8) for i in range(4)]
        m.info.update(footprint=[round(W + .1, 2), round(D + .1, 2)]); m.info.update(open=f'crypt-chest-{grade}-open') if not open_ else None; return m
    return fn
def waystone(on=False):
    """Waypoint, 4 m across: a low round platform with a ring of eight carved stones; cold blue runes when it is awake. People walk onto it."""
    def fn():
        m = Model('waystone' + str(on), 40); R = 'runes_on' if on else 'runes'; n = 16; m.loft([(0, 0, -.02, 1.75), (0, 0, .10, 1.72), (0, 0, .13, 1.68)], 'flag_b', n=n, caps=(False, False), wrap=6)
        def ring(r0, r1, z0, z1, tile, k, per=1, joint=.02):
            for i in range(k):
                a0, a1 = TAU * i / k + joint / r1, TAU * (i + 1) / k - joint / r1; P = [(r1, a0), (r1, a1), (r0, a1), (r0, a0)]; zz = [z0, z0, z1, z1]; t = tile if isinstance(tile, str) else tile[i % len(tile)]; m.face([m.pt((r * math.cos(a), r * math.sin(a), z)) for (r, a), z in zip(P, zz)], [m.uvp(t, *u) for u in ((0, 0), (1, 0), (1, 1), (0, 1))])
        m.loft([(0, 0, .115, 1.68), (0, 0, .115, 1.0)], 'wallfill', n=n, caps=(False, False)); ring(1.22, 1.68, .13, .14, R, 12); ring(.78, 1.20, .145, .15, ('flag_a', 'flag_c', 'flag_d'), 10); ring(.02, .76, .155, .16, ('flag_d', 'flag_a'), 8); m.loft([(0, 0, .10, 1.0), (0, 0, .12, .7)], 'wallfill', n=n, caps=(False, True))
        m.loft([(0, 0, .15, .38), (0, 0, .175, .37), (0, 0, .18, .35)], 'rose', n=12, capt='rose')
        if on: m.loft([(0, 0, .172, .46), (0, 0, .182, .44), (0, 0, .182, .39), (0, 0, .172, .37)], 'soulfire', n=12, caps=(False, False))
        for i in range(8):
            a = TAU * i / 8 + math.pi / 8
            if i in (5,): pass
            h = (1.15, .92, 1.25, .80, 1.05, 1.3, .55, 1.1)[i]
            with m.at((math.cos(a) * 1.86, math.sin(a) * 1.86, 0), rz(math.degrees(a) - 90) @ rx((4, -3, 5, 2, -2, 6, 9, 3)[i])):    # the inner side of every stone carries a rune panel
                m.block((.50, .30, h), 'mossrock' if i % 3 == 0 else 'cstone', (0, 0, -.04), .06, taper=.84, rough=.02)
                m.plate([(-.15, h * .22), (.15, h * .22), (.14, h * .80), (-.14, h * .80)], .33 - .03 * 0, R, edge='cstone', back=R)
        m.info.update(solid=False, footprint=[4.3, 4.3], blocks=[[round(math.cos(a) * 1.86 - .25, 2), round(math.sin(a) * 1.86 - .25, 2), round(math.cos(a) * 1.86 + .25, 2), round(math.sin(a) * 1.86 + .25, 2)] for a in (TAU * i / 8 + math.pi / 8 for i in range(8))])
        if on: m.info['light'] = dict(color='#6fdcf2', x=0, y=0, z=.9, r=6)
        else: m.info['on'] = 'crypt-waystone-on'
        m.soft = .7; return m
    return fn

PACK = {'crypt-floor-1': floor(0), 'crypt-floor-2': floor(1), 'crypt-floor-3': floor(2), 'crypt-floor-4': floor(3), 'crypt-floor-grate': floor_grate, 'crypt-floor-drain': floor_drain, 'crypt-floor-carpet': floor_carpet(), 'crypt-floor-carpet-end': floor_carpet(True), 'crypt-floor-broken': floor_broken,
        'crypt-wall': wall(0), 'crypt-wall-b': wall(1), 'crypt-wall-c': wall(2), 'crypt-wall-low': wall(0, True), 'crypt-wall-b-low': wall(1, True), 'crypt-wall-c-low': wall(2, True),
        'crypt-wall-corner-in': pier('in'), 'crypt-wall-corner-in-low': pier('in', True), 'crypt-wall-corner-out': pier('out'), 'crypt-wall-corner-out-low': pier('out', True), 'crypt-wall-end': pier('end'), 'crypt-wall-end-low': pier('end', True),
        'crypt-wall-niche': wall_niche(), 'crypt-wall-niche-low': wall_niche(True), 'crypt-wall-torch': wall_torch(), 'crypt-wall-torch-low': wall_torch(True), 'crypt-wall-window': wall_window(), 'crypt-wall-window-low': wall_window(True), 'crypt-wall-cracked': wall_cracked(), 'crypt-wall-cracked-low': wall_cracked(True),
        'crypt-arch': arch(), 'crypt-arch-low': arch(True), 'crypt-arch-wide': arch(False, 2), 'crypt-arch-wide-low': arch(True, 2), 'crypt-door': door(), 'crypt-door-open': door(True), 'crypt-gate': door(False, True), 'crypt-gate-open': door(True, True),
        'crypt-pillar-round': pillar('round'), 'crypt-pillar-square': pillar('square'), 'crypt-pillar-broken': pillar('broken'), 'crypt-stairs-down': stairs_down, 'crypt-stairs-up': stairs_up,
        'crypt-sarcophagus': sarcophagus('closed'), 'crypt-sarcophagus-open': sarcophagus('open'), 'crypt-sarcophagus-knight': sarcophagus('knight'), 'crypt-coffin': coffin('closed'), 'crypt-coffin-open': coffin('open'), 'crypt-coffin-standing': coffin('standing'),
        'crypt-urn-1': urn(1), 'crypt-urn-2': urn(2), 'crypt-urn-3': urn(3), 'crypt-urn-broken': urn_broken, 'crypt-crate-1': crate_(1), 'crypt-crate-2': crate_(2), 'crypt-barrel': barrel_, **{f'crypt-urn-bit-{i}': bit('urn', i) for i in range(1, 6)}, **{f'crypt-crate-bit-{i}': bit('crate', i) for i in range(1, 7)}, **{f'crypt-barrel-bit-{i}': bit('barrel', i) for i in range(1, 7)},
        'crypt-bones-1': bone_heap(1), 'crypt-bones-2': bone_heap(2), 'crypt-skull-shelf': skull_shelf, 'crypt-candles-1': candles(1), 'crypt-candles-2': candles(2), 'crypt-candles-3': candles(3), 'crypt-brazier': brazier, 'crypt-chandelier': chandelier, 'crypt-altar': altar, 'crypt-book-stand': book_stand, 'crypt-statue-1': statue(1), 'crypt-statue-2': statue(2), 'crypt-throne': throne,
        'crypt-chains-wall': chains(1), 'crypt-chains-hook': chains(2), 'crypt-cobweb-high': cobweb(1), 'crypt-cobweb-low': cobweb(2), 'crypt-cobweb-door': cobweb(3), 'crypt-bell': bell, 'crypt-pit': pit('straight'), 'crypt-pit-in': pit('in'), 'crypt-pit-out': pit('out'),
        **{f'crypt-chest-{g}' + ('-open' if o else ''): chest(g, o) for g in (1, 2, 3) for o in (False, True)}, 'crypt-waystone': waystone(), 'crypt-waystone-on': waystone(True)}
if __name__ == '__main__':
    for k, f in PACK.items(): m = f(); print(f'{k}: {m.tris()}', end='  ')
