"""Pack `sluice`: the old pump works under the fen. Ids start with sluice-. The SAME 2 m grid, heights and names as pack `crypt` (see world_crypt.py), so the same code draws it:
floors fill cells, walls stand on the lines between cells, piers on the corner points; full walls 3.2 m, `-low` twins 0.5 m. Brick, wet stone, iron and green glass instead of bones and candles.
Channels: water is drawn at z = -0.35 by the game, their bed lies at -1.1 and is left out of the models. Straight = floor to the front (-Y), water behind it."""
from fen_kit import *
import world_crypt as C
from world_crypt import H, LOW, T, EDGE, CORNER, TILE, FLAGS, slabs, bed, LAYS, flat, plinth, coping, frieze, faces, cut, wallinfo
from fen_land import eelbasket, waterwheel
def ren(q):
    """Act 1's builders write crypt- names into the manifest; here they belong to the sluices."""
    if isinstance(q, str): return q.replace('crypt-', 'sluice-').replace('-urn-', '-pot-')
    if isinstance(q, dict): return {k: ren(v) for k, v in q.items()}
    if isinstance(q, (list, tuple)): return type(q)(ren(v) for v in q)
    return q
def drums(kind):
    def fn():
        with swapped(pale='gstone'): return C.pillar(kind)()
    return fn
def wet(fn):
    """Built with green fire, and its names put right."""
    def go():
        with swapped(fire='marsh', coal='marsh', crownstone='wavestone'): m = fn()
        m.info = ren(m.info); q = m.info.get('light'); q.update(color=green(0, 0, 0, 1)['color']) if q and q['color'] == '#ffb45e' else None; return m              # green flames, green light
    return go

# ---------------------------------------------------------------- iron parts
def pipe(m, pts, r, tile='castiron', n=10, flanges=()):
    """A cast pipe along a line, with flanges (points, direction)."""
    m.tube(pts, r, tile, n=n, caps=(True, True), capt='void')
    for p, d in flanges: flange(m, p, d, r)
def flange(m, p, d, r, t=.05, tile='rust', bolts=True):
    p, d = V(*p), norm(V(*d)); q = r * 1.32
    with m.at(p, aim(d)):
        m.loft([(0, 0, -t, q), (0, 0, t, q)], tile, n=12); [m.box((.035, .035, t * 2 + .04), 'irondark', (math.cos(a) * r * 1.17, math.sin(a) * r * 1.17, 0)) for a in np.arange(6) * TAU / 6] if bolts else None
def handwheel(m, c, r, axis=(0, -1, 0), tile='rust', spokes=5):
    with m.at(c, aim(norm(V(*axis)))):
        m.tube([(math.cos(a) * r, math.sin(a) * r, 0) for a in np.linspace(0, TAU, 15 if r > .2 else 9)], r * .085 + .01, tile, n=6 if r > .2 else 4, caps=(False, False)); m.loft([(0, 0, -.05, r * .20), (0, 0, .06, r * .17)], 'irondark', n=8)
        for a in np.arange(spokes) * TAU / spokes: m.beam((0, 0, 0), (math.cos(a) * r, math.sin(a) * r, 0), .05, .035, tile, caps=False)
def gear(m, c, r, axis=(0, -1, 0), teeth=16, t=.10, tile='bronze', turn=0., holes=5):
    """A cog wheel: rim with teeth, spokes, hub."""
    with m.at(c, aim(norm(V(*axis))) @ rz(turn)):
        n = teeth; ri = r * .78
        for i in range(n):
            a0, a1 = TAU * i / n, TAU * (i + 1) / n; p = lambda a, q, z: (math.cos(a) * q, math.sin(a) * q, z); m.sheet([p(a0, ri, t / 2), p(a0, r, t / 2), p(a1, r, t / 2), p(a1, ri, t / 2)], tile); m.sheet([p(a0, r, -t / 2), p(a1, r, -t / 2), p(a1, r, t / 2), p(a0, r, t / 2)], 'irondark'); m.sheet([p(a1, ri, -t / 2), p(a0, ri, -t / 2), p(a0, ri, t / 2), p(a1, ri, t / 2)], 'irondark'); m.sheet([p(a0, ri, -t / 2), p(a1, ri, -t / 2), p(a1, r, -t / 2), p(a0, r, -t / 2)], tile)
            am = (a0 + a1) / 2; w = TAU * r / n * .48
            with m.at((math.cos(am) * (r + .035 + r * .03), math.sin(am) * (r + .035 + r * .03), 0), rz(math.degrees(am))): m.box((.07 + r * .06, w, t * .9), tile, faces='XyYzZ', taper=(1, 1))
        for a in np.arange(holes) * TAU / holes: m.beam((0, 0, 0), (math.cos(a) * ri, math.sin(a) * ri, 0), r * .16 + .02, t * .6, tile, caps=False)
        m.loft([(0, 0, -t * .8, r * .2 + .02), (0, 0, t * .9, r * .18 + .02)], 'irondark', n=9); m.loft([(0, 0, t * .9, r * .09), (0, 0, t * 1.4, r * .07)], 'bronze', n=7)
def cagelamp(m, x, y, z, s=1.):
    """A bulb of green glass in an iron cage, foot at z."""
    with m.at((x, y, z), None, s):
        m.loft([(0, 0, -.06, .10), (0, 0, 0, .12), (0, 0, .03, .08)], 'irondark', n=8); m.loft([(0, 0, .02, .07), (0, 0, .10, .105), (0, 0, .24, .10), (0, 0, .33, .04)], 'marsh', n=7, caps=(False, True))
        for a in np.arange(4) * TAU / 4 + .4: m.tube([(math.cos(a) * .11, math.sin(a) * .11, 0), (math.cos(a) * .15, math.sin(a) * .15, .16), (math.cos(a) * .10, math.sin(a) * .10, .34), (0, 0, .41)], .014, 'rust', n=3, caps=(False, False))
        m.tube([(math.cos(a) * .15, math.sin(a) * .15, .16) for a in np.linspace(0, TAU, 9)], .013, 'rust', n=3, caps=(False, False)); m.loft([(0, 0, .36, .12), (0, 0, .46, .03)], 'irondark', n=6)
def puddle(m, x, y, r, z=.012, n=9): m.loft([(x, y, z - .01, r), (x, y, z, r * .9)], 'water', n=n, caps=(False, True))
def pour(m, x, y, z0, z1, w=.3, out=.25):
    """Water that shoots out of a wall at y (to -y) and falls."""
    P = [(0, z1), (-out * .6, z1 - .05), (-out, z1 - (z1 - z0) * .35), (-out * 1.15, z0)]; W = (w * .8, w, w * .9, w * 1.1)
    S = [(0, 1, 0, 1.)] if w < .3 else [(-.34, .30, .03, .84), (.02, .44, -.02, 1.05), (.38, .26, .05, .92)]                            # a wide gush is three strands that part on the way down
    for q, f, o, g in S:
        with tinted(fall=(.80 * g, .92 * g, .90 * g)):
            for i in range(3): (a, b), (c, d) = P[i], P[i + 1]; u, v = W[i] / 2 * f, W[i + 1] / 2 * f * (1, .9, .72)[i]; e0, e1 = x + q * W[i], x + q * W[i + 1] * 1.08; m.sheet([(e1 - v, y + c - o * i, d), (e1 + v, y + c - o * i, d), (e0 + u, y + a - o * max(0, i - 1), b), (e0 - u, y + a - o * max(0, i - 1), b)], 'fall', two=True)
    puddle(m, x, y - out * 1.2, w * 1.3)
    with tinted(fall=(.72, .84, .82)): m.loft([(x, y - out * 1.15, .012, w * .62), (x, y - out * 1.15, .035, w * .40), (x, y - out * 1.15, .03, w * .1)], 'fall', n=9)

# ---------------------------------------------------------------- floors
def floor(i):
    def fn(): m = Model(f'sfloor-{i}'); bed(m); slabs(m, LAYS[i], tiles=(FLAGS, FLAGS, FLAGS + ('flag_moss',), FLAGS + ('flag_moss', 'flag_moss'))[i]); flat(m); return m
    return fn
def floor_drain():
    m = C.floor_drain(); m.sheet([(-.21, -.21, -.035), (.21, -.21, -.035), (.21, .21, -.035), (-.21, .21, -.035)], 'water'); return m
def floor_broken():
    """Slabs that have sunk; water stands in the hole."""
    m = C.floor_broken(); m.sheet([(-.60, -.50, -.040), (.50, -.50, -.040), (.96, .30, -.040), (-.5, .30, -.040)], 'water'); return m

# ---------------------------------------------------------------- walls
def wall(v, low=False):
    """0: brick. b: two iron tie plates hold it together. c: a drain spout that drips and has painted the wall green."""
    def fn():
        m = C.wall(v, low)()
        if low: return m
        if v == 1:
            for x in (-.5, .5):
                for a in (45, -45):
                    with m.at((x, -T - .085, 1.62), ry(a)): m.box((.62, .035, .11), 'irondark', faces='xXyzZ')
                with m.at((x, -T - .09, 1.62), rx(90)): m.loft([(0, 0, 0, .12), (0, 0, .05, .11), (0, 0, .09, .04)], 'irondark', n=8, caps=(False, True))
            m.box((1.5, .03, .07), 'irondark', (0, -T - .075, 1.62), faces='xXyzZ')
        if v == 2:
            with m.at((.25, 0, 0)):
                m.tube([(0, -T + .05, 1.72), (0, -T - .24, 1.66)], .13, 'castiron', n=9, caps=(False, True), capt='void'); flange(m, (0, -T - .05, 1.715), (0, -1, -.2), .13, .03)
                m.sheet([(-.17, -T - .072, .30), (.19, -T - .072, .30), (.11, -T - .072, 1.60), (-.10, -T - .072, 1.60)], 'slime'); m.sheet([(-.035, -T - .20, .02), (.035, -T - .20, .02), (.03, -T - .23, 1.58), (-.03, -T - .23, 1.58)], 'fall', two=True); puddle(m, 0, -T - .42, .26)
        return m
    return fn
def wall_lamp(low=False):
    """Instead of the torch: a green lamp in an iron cage on a bracket; its feed pipe runs up the wall. Cut down: the lamp stands on the coping."""
    def fn():
        m = Model('swall-lamp' + str(low))
        if low: cut(m, 1); cagelamp(m, 0, 0, .52, 1.25); wallinfo(m, light=green(0, 0, .9, 6)); return m
        plinth(m, -1, 1); faces(m, v=1); frieze(m); coping(m); m.block((.56, .10, .96), 'flag_d', (0, -T - .02, 1.20), .03, faces='xXyZ', rough=.004); m.block((.70, .16, .10), 'cstone', (0, -T - .03, 1.12), .03, faces='xXyZ'); raised(m, T, 8, v=1, keep=lambda a, b, c, d: a > .36 or b < -.36)
        y = -T - .07; m.block((.20, .05, .42), 'irondark', (0, y - .02, 1.42), .015, faces='xXyZ'); m.tube([(0, y, 1.52), (0, y - .20, 1.46), (0, y - .30, 1.62)], .034, 'rust', n=6); cagelamp(m, 0, y - .30, 1.68, 1.35); m.tube([(.0, y - .02, 1.84), (.0, y - .02, 2.5), (.10, y - .02, 2.62), (1, y + .02, 2.62)], .03, 'castiron', n=6); wallinfo(m, 'crypt-wall-torch-low', d=1.0, light=green(0, -.75, 1.95, 8)); return m
    return fn
def wall_niche(low=False):
    """A keeper's recess: a vaulted hole in the brick with a valve below and his shelf above: pots, a lamp, a forgotten boot."""
    def fn():
        m = Model('swall-niche' + str(low)); r, sp, B, F = .62, 1.55, .14, -T
        if low:
            plinth(m, -1, 1, sides='Y'); cut(m, 0); m.block((1.36, .22, .46), 'cstone', (0, -T - .05, 0), .04, rough=.006, top='flag_b'); wallinfo(m, d=1.0); return m
        plinth(m, -1, 1, sides='Y'); [plinth(m, a, b, sides='y') for a, b in ((-1, -r - .14), (r + .14, 1))]; course(m, (1, T), (-1, T), .28, 2.72, 'crypt', 8); course(m, (1, -T), (1, T), 0, 3, 'crypt', 0); course(m, (-1, T), (-1, -T), 0, 3, 'crypt', 0); frieze(m); coping(m)
        n = 8; A = [(math.cos(math.pi * i / n) * r, sp + math.sin(math.pi * i / n) * r) for i in range(n + 1)]; course(m, (-1, -T), (-r, -T), .28, sp, 'crypt', 0); course(m, (r, -T), (1, -T), .28, sp, 'crypt', 1 + r)
        for (x0, a), (x1, b) in zip(A, A[1:]): hi = LAY['strips']['crypt']['high']; P = [(x1, b), (x0, a), (x0, 2.72), (x1, 2.72)]; m.face([m.pt((x, -T, z)) for x, z in P], [m.uvp('crypt', x + 1, (z - 1.5) / hi * .98) for x, z in P]); m.sheet([(x0, B, a), (x1, B, b), (x1, F, b), (x0, F, a)][::-1], 'brick')
        for s in (-1, 1): P = [(s, sp), (s * r, sp), (s * r, 2.72), (s, 2.72)][::s]; m.face([m.pt((x, -T, z)) for x, z in P[::-1]], [m.uvp('crypt', x + 1, (z - 1.5) / 1.6 * .98) for x, z in P[::-1]]); q = [(s * r, F, .12), (s * r, B, .12), (s * r, B, sp), (s * r, F, sp)]; m.sheet(q if s < 0 else q[::-1], 'brick', full=True)
        with tinted(brick=(.55, .58, .58)): m.face([m.pt((x, B, z)) for x, z in [(-r, .12), (r, .12)] + A], [m.uvp('brick', .5 + x / 1.5, (z - .1) / 2.3) for x, z in [(-r, .12), (r, .12)] + A])
        m.block((r * 2 + .3, .60, .14), 'cstone', (0, -T + .08, 0), .03, rough=.004); [m.box((.17, .16, .46), ('cstone', 'flag_c')[i % 2], (s * (r + .07), -T - .03, .375 + i * .47), faces='xXy') for s in (-1, 1) for i in range(3)]
        for i in range(7): t = 180 * (i + .5) / 7; c, s = math.cos(math.radians(t)), math.sin(math.radians(t)); M = m.at((c * (r + .09), -T - .04, sp + s * (r + .09)), ry(90 - t)); M.__enter__(); m.box((.33, .18, .22), 'cstone' if i % 2 else 'flag_c', taper=(1.2, 1)); M.__exit__()
        m.block((r * 2 - .02, .40, .07), 'boards', (0, -.05, 1.24), .01); m.tube([(-.34, .0, .12), (-.34, -.02, .78), (.1, -.02, .80), (r, -.02, .80)], .075, 'castiron', n=8, caps=(False, False)); flange(m, (.12, -.02, .80), (1, 0, 0), .075, .03); handwheel(m, (.12, -.24, .80), .17); m.beam((.12, -.02, .80), (.12, -.24, .80), .04, .04, 'irondark')
        for x, q, h, t in ((-.42, .09, .28, 'eelpot'), (-.18, .07, .20, 'clay'), (.02, .08, .30, 'bronze')): m.loft([(x, -.04, 1.31, q * .7), (x, -.04, 1.31 + h * .45, q), (x, -.04, 1.31 + h * .8, q * .45), (x, -.04, 1.31 + h, q * .6)], t, n=6, capt='void')
        cagelamp(m, .36, -.08, 1.35, .9); wallinfo(m, 'crypt-wall-niche-low', d=.9, light=green(.36, -.5, 1.7, 5)); return m
    return fn
def wall_window(low=False):
    def fn():
        m = C.wall_window(low)()
        if not low: m.sheet([(-.34, -T - .075, .35), (-.02, -T - .075, .35), (-.08, -T - .075, 1.24), (-.28, -T - .075, 1.24)], 'slime')
        return m
    return fn
class notubes:
    """While it lasts, roots are not built (act 1's cracked wall is full of them)."""
    def __enter__(s): s.o = Model.tube; Model.tube = lambda m, p, r, t, *a, **k: None if t == 'barkmoss' else s.o(m, p, r, t, *a, **k)
    def __exit__(s, *a): Model.tube = s.o
def wall_cracked(low=False):
    """The fen has pushed this wall in: water pours out of the hole."""
    def fn():
        with notubes(), swapped(soil='void'): m = C.wall_cracked(low)()
        if low: pour(m, .1, -T, .02, .42, .42, .22); return m
        pour(m, .04, -T + .06, .02, 1.00, .62, .40); m.sheet([(-.22, -T + .1, .98), (.30, -T + .1, .98), (.30, .05, 1.10), (-.22, .05, 1.10)], 'fall'); puddle(m, .05, -.82, .62, .014, 12)
        m.sheet([(-.62, -T - .012, .30), (-.34, -T - .012, .30), (-.40, -T - .012, .98), (-.52, -T - .012, .98)], 'slime'); drape(m, (.42, -T - .03, 1.15), (0, -1, 0), .8, .30, 'hangmoss', .04, 2, 0, 1); drape(m, (-.44, -T - .03, 2.2), (0, -1, 0), .9, .32, 'hangmoss', .04, 2, 0, 1); return m
    return fn
def stairs_down():
    m = C.stairs_down(); [m.sheet([(s * .855 * 1, a, -2.3), (s * .855, b, -2.3), (s * .855, b, -.1), (s * .855, a, -.1)], 'slime') for s, a, b in ((-1, .5, .9), (1, .2, -.25))]; return m

# ---------------------------------------------------------------- channels
def channel(kind):
    """Edge of open water. straight: floor to the front (-Y), water behind. out: floor in the quarter x < 0, y < 0. in: water in the quarter x > 0, y > 0. open (`-open`): only water, no model needed."""
    def fn():
        m = Model('channel-' + kind); m.sunk = True; B = -1.15
        def edge(a, b):
            """Edge stones from a to b with the floor on the right hand, and the brick side of the channel under them."""
            a, b = V(*a, 0), V(*b, 0); d = norm(b - a); L = np.linalg.norm(b - a); o = V(-d[1], d[0], 0)                       # o points to the water
            with m.at(a, np.array([d, o, (0, 0, 1)]).T):
                n = max(1, round(L / .66)); w = L / n
                for i in range(n): m.block((w - .012, .36, .16), ('cstone', 'flag_moss', 'cstone')[i % 3], ((i + .5) * w, -.13, -.145), .03, rough=.004)
                [m.sheet([((i + 1) * L / k, .0, z0), (i * L / k, .0, z0), (i * L / k, .0, z1), ((i + 1) * L / k, .0, z1)], t, full=True) for k in (max(1, round(L)),) for i in range(k) for z0, z1, t in ((B, -.52, 'slime'), (-.52, -.13, 'brick'))]
        if kind == 'straight':
            m.sheet([(-1, -1, -.055), (1, -1, -.055), (1, -.25, -.055), (-1, -.25, -.055)], 'wallfill'); slabs(m, [(0, 0, 1.5, 1.38), (1.5, 0, 2.6, 1.38), (2.6, 0, 4, 1.38)]); edge((-1, 0), (1, 0)); b = [[-1, 0, 1, 1]]
            m.beam((.62, -.13, .0), (.62, -.13, .10), .07, .07, 'rust'); m.tube([(.62 + math.cos(a) * .10, .03 - .0, -.20 + math.sin(a) * .10) for a in np.linspace(0, TAU, 9)], .018, 'rust', n=4, caps=(False, False))      # mooring ring
        elif kind == 'out':
            m.sheet([(-1, -1, -.055), (-.25, -1, -.055), (-.25, -.25, -.055), (-1, -.25, -.055)], 'wallfill'); slabs(m, [(0, 0, 1.38, 1.38)]); edge((-1, 0), (-.0, 0)); edge((0, -.31), (0, -1)); b = [[-1, 0, 1, 1], [0, -1, 1, 0]]
        else:
            m.sheet([(-1, -1, -.055), (1, -1, -.055), (1, -.25, -.055), (-1, -.25, -.055)], 'wallfill'); m.sheet([(-1, -.25, -.055), (-.25, -.25, -.055), (-.25, 1, -.055), (-1, 1, -.055)], 'wallfill'); slabs(m, [(0, 0, 1.38, 1.38), (1.38, 0, 4, 1.38), (0, 1.38, 1.38, 4)]); edge((-.31, 0), (1, 0)); edge((0, 1), (0, 0)); b = [[0, 0, 1, 1]]
        m.info.update(solid=False, footprint=[2, 2], cell=TILE, blocks=b, water=-.35, bed=-1.1); m.soft = .3; return m
    return fn
def channel_bridge():
    """Oak planks over the water, one cell long (walked along y) and 1.7 m wide; top exactly 0. Lay as many behind each other as the channel is wide."""
    m = Model('channel-bridge', 40)
    Y = np.linspace(-1, 1, 8)
    for a, b in zip(Y, Y[1:]):
        g = m.rng.uniform(.86, 1.08)
        with tinted(boards=(g, g, g)): m.block((1.74 - m.rng.uniform(0, .05), b - a - .012, .08), 'boards', (0, (a + b) / 2, -.08), .012)
    for s in (-1, 1): m.beam((s * .72, -1, -.17), (s * .72, 1, -.17), .14, .18, 'irondark'); m.beam((s * .84, -1, .005), (s * .84, 1, .005), .06, .05, 'rust', caps=False); [nails(m, [(s * .72, y, .0)], .025, 'rust') for y in (Y[:-1] + Y[1:]) / 2]
    m.sunk = True; m.soft = .4; m.info.update(solid=False, footprint=[2, 2], cell=TILE, blocks=[[-1, -1, -.88, 1], [.88, -1, 1, 1]], deck=0, water=-.35, bed=-1.1); return m

# ---------------------------------------------------------------- pipes and machines
PZ = ((.66, .125), (.30, .155)); PY = -.60                          # the two pipes along a wall: height, radius; distance from the wall's line
def support(m, x, y=PY): m.block((.12, .34, .12), 'cstone', (x, y, 0), .02); [m.box((.07, .05, .82), 'irondark', (x, y + q, .41), faces='xXyYZ') for q in (-.19, .19)]; m.box((.07, .43, .05), 'irondark', (x, y, .84))
def pipe_wall():
    """Two pipes along a wall, 2 m, low enough for cut walls too. Lies on the wall's own line; joins at x = -1 and +1."""
    m = Model('pipe-wall', 50)
    for (z, r), t in zip(PZ, ('castiron', 'verdigris')): pipe(m, [(-1, PY, z), (1, PY, z)], r, t, flanges=[((0 if r > .13 else .5, PY, z), (1, 0, 0))])
    support(m, -.62); m.info.update(footprint=[2, .5], cell=EDGE, blocks=[[-1, PY - .22, 1, -.3]]); return m
def pipe_elbow():
    """The same two pipes turning a corner, for a CELL whose walls stand at its back (+Y) and right (+X) side: from x = -1 to y = -1."""
    m = Model('pipe-elbow', 50); c = 1 + PY
    for (z, r), t in zip(PZ, ('castiron', 'verdigris')): q = .34; pipe(m, [(-1, c, z), (c - q, c, z), (c - q * .32, c - q * .10, z), (c - q * .10, c - q * .32, z), (c, c - q, z), (c, -1, z)], r, t, flanges=[((c - q - .04, c, z), (1, 0, 0)), ((c, c - q - .04, z), (0, 1, 0))])
    support(m, -.62, c); m.info.update(footprint=[2, 2], cell=TILE, blocks=[[-1, c - .2, c + .2, c + .3], [c - .2, -1, c + .3, c + .2]]); return m
def pipe_big():
    """A main as high as a man's chest, 2 m along x; joins itself at x = -1 and +1."""
    m = Model('pipe-big', 50); r = .56; z = .76; m.tube([(-1, 0, z), (1, 0, z)], r, 'castiron', n=16, caps=(True, True), capt='void'); flange(m, (-.5, 0, z), (1, 0, 0), r, .06); [m.block((.30, 1.1, .46), 'cstone', (x, 0, 0), .05, rough=.006) for x in (.45,)]
    with m.at((.45, 0, z)): m.loft([(-.06, 0, 0, r + .02), (.06, 0, 0, r + .02)], 'rust', n=16, auto=True, caps=(False, False))
    m.sheet([(.02, -r * .72, .30), (.30, -r * .72, .30), (.25, -r - .012, .85), (.06, -r - .012, .85)], 'slime'); mosspads(m, [(.1, -.1, z + r - .03)], .22); m.info.update(footprint=[2, 1.5], cell=TILE); return m
def valve_wheel():
    """The big valve: a stub of pipe out of the floor, a body with flanges, a wheel one needs both hands for."""
    m = Model('valve-wheel', 50); m.block((.9, .8, .14), 'cstone', bev=.04, rough=.006); m.loft([(0, .08, .12, .22), (0, .08, .55, .22)], 'castiron', n=12, caps=(False, False)); flange(m, (0, .08, .20), (0, 0, 1), .22); flange(m, (0, .08, .60), (0, 0, 1), .22); m.loft([(0, .08, .62, .22), (0, .08, .78, .33), (0, .08, 1.10, .33), (0, .08, 1.28, .20), (0, .08, 1.36, .12)], 'verdigris', n=12)
    m.loft([(0, -.20, .95, .15), (0, -.34, .95, .13), (0, -.38, .95, .06)], 'castiron', n=9, auto=True); m.tube([(0, -.2, .95), (0, -.60, .95)], .035, 'iron', n=6); handwheel(m, (0, -.56, .95), .44); m.loft([(0, .08, 1.34, .05), (0, .08, 1.5, .05)], 'bronze', n=7); m.ball((0, .08, 1.54), .07, 'bronze', n=8, rows=2); m.tube([(.33, .08, .95), (.55, .08, .95), (.62, .08, .8), (.62, .08, .05)], .07, 'castiron', n=8); flange(m, (.62, .08, .10), (0, 0, 1), .07, .03); m.info.update(footprint=[1.1, 1.1]); return m
def water_wheel():
    """A wheel of 4 m between two brick piers, its flat side to the front; it turned the whole works."""
    m = Model('swater-wheel', 45); z = 2.12
    with m.at((0, 0, 0), rz(90)): waterwheel(m, 0, 0, z, 2.0, .80, n=14)
    for s in (-1, 1): walls(m, -.42, .42, s * .78 - .20, s * .78 + .20, 0, 1.82, 'crypt', s + 2); m.block((1.0, .54, .16), 'cstone', (0, s * .78, 1.80), .04, rough=.006); m.block((1.06, .56, .22), 'cstone', (0, s * .78, 0), .04, rough=.006); m.block((.46, .34, .34), 'irondark', (0, s * .78, 1.95), .04); m.box((.56, .40, .06), 'rust', (0, s * .78, 2.0))
    gear(m, (0, -1.16, z), .46, teeth=14, turn=6); m.beam((0, -1.2, z), (0, .9, z), .16, .16, 'irondark'); [mosspads(m, [p], .2) for p in ((.3, .8, 1.94), (-1.2, .1, 3.62))]; drape(m, (.7, -.44, 3.9), (0, -1, 0), .8, .4, 'hangmoss', .03, 2, 0, 1); m.info.update(footprint=[4.1, 2.4], blocks=[[-2, -.5, 2, .5], [-.55, -1.3, .55, 1.1]], turns=dict(y=0, z=z)); return m
def pump():
    """A beam pump: cylinder, piston rod, the rocking beam on its post and a spout."""
    m = Model('pump', 48); m.block((2.1, 1.0, .18), 'cstone', bev=.05, rough=.006); m.loft([(-.60, 0, .16, .34), (-.60, 0, .24, .34), (-.60, 0, .26, .28), (-.60, 0, 1.18, .28), (-.60, 0, 1.20, .35), (-.60, 0, 1.28, .35), (-.60, 0, 1.36, .12)], 'castiron', n=14); [m.loft([(-.60, 0, z, .285), (-.60, 0, z + .03, .31), (-.60, 0, z + .06, .285)], 'bronze', n=14, caps=(False, False)) for z in (.45, .8)]
    m.tube([(-.60, 0, 1.3), (-.60, 0, 1.95)], .04, 'iron', n=6); m.beam((.28, -.2, .16), (.28, -.05, 1.85), .13, .13, 'rust'); m.beam((.28, .2, .16), (.28, .05, 1.85), .13, .13, 'rust'); m.loft([(.28, -.16, 1.86, .09), (.28, .16, 1.86, .09)], 'bronze', n=9, auto=True)
    with m.at((.28, 0, 1.92), ry(-4)): m.plate([(-1.0, -.06), (-.3, -.14), (.3, -.14), (1.02, -.05), (1.02, .05), (.3, .14), (-.3, .14), (-1.0, .06)], .13, 'verdigris', edge='irondark'); m.ball((1.05, 0, -.03), (.16, .15, .16), 'irondark', n=8, rows=3)
    m.tube([(1.28, 0, 1.9), (1.26, 0, 1.0)], .025, 'iron', n=5); m.beam((1.26, -.22, 1.0), (1.26, .22, 1.0), .05, .05, 'wood'); m.tube([(-.60, -.24, .62), (-.60, -.52, .62), (-.60, -.60, .52)], .10, 'castiron', n=9, capt='void'); flange(m, (-.60, -.36, .62), (0, 1, 0), .10, .03); m.loft([(-.60, -.78, 0, .20), (-.60, -.78, .30, .25)], 'staves', n=10, capt='water'); m.info.update(footprint=[2.3, 1.3], blocks=[[-1.05, -.5, 1.05, .5], [-.9, -1.05, -.3, -.5]]); return m
def gear_rack():
    """The works of a gate in an iron frame: three cog wheels that mesh. Back to a wall at +Y."""
    m = Model('gear-rack', 48); W = 2.0; Z = 2.25
    for s in (-1, 1): m.block((.34, .62, .12), 'cstone', (s * W / 2, 0, 0), .03); m.box((.14, .14, Z), 'castiron', (s * W / 2, .1, Z / 2 + .05), faces='xXyY'); m.beam((s * W / 2, .1, .55), (s * W / 2, -.26, .1), .08, .09, 'rust')
    [m.beam((-W / 2 - .1, .1, z), (W / 2 + .1, .1, z), .12, .13, 'castiron') for z in (.35, Z)]; m.beam((-W / 2, .12, 1.25), (W / 2, .12, 1.25), .10, .10, 'rust')
    gear(m, (-.32, -.06, 1.25), .58, teeth=18, turn=0); gear(m, (.55, -.06, 1.52), .27, teeth=9, turn=12, holes=0, tile='irondark'); gear(m, (.50, -.06, .76), .40, teeth=12, tile='verdigris', turn=5)
    for x, z in ((-.32, 1.25), (.55, 1.52), (.50, .76)): m.beam((x, -.1, z), (x, .16, z), .07, .07, 'irondark')
    m.beam((-.32, -.20, 1.25), (-.62, -.20, 1.72), .05, .04, 'rust'); m.loft([(-.62, -.16, 1.72, .03), (-.62, -.40, 1.72, .03)], 'wood', n=6, auto=True); cagelamp(m, W / 2, .1, Z + .12, 1.0); m.info.update(footprint=[2.3, .7], light=green(W / 2, 0, Z + .2, 4)); return m
def chain_hoist():
    """A hoist on two legs: a pulley, two chains, a hook with a net of eel pots."""
    m = Model('chain-hoist', 48); X = 1.15; Z = 2.75
    for s in (-1, 1): m.beam((s * X, -.62, 0), (s * X * .92, -.03, Z), .13, .13, 'wood'); m.beam((s * X, .62, 0), (s * X * .92, .03, Z), .13, .13, 'wood'); m.beam((s * X * .97, -.38, 1.05), (s * X * .97, .38, 1.05), .08, .09, 'rust'); [m.block((.24, .24, .08), 'irondark', (s * X, q * .62, 0), .02) for q in (-1, 1)]
    m.beam((-X - .2, 0, Z), (X + .2, 0, Z), .18, .20, 'beam'); [m.box((.22, .24, .24), 'irondark', (s * X * .92, 0, Z)) for s in (-1, 1)]; m.beam((0, 0, Z - .1), (0, 0, Z - .3), .05, .05, 'rust'); gear(m, (0, 0, Z - .42), .17, teeth=8, t=.12, holes=0); chain(m, (-.17, 0, Z - .42), (-.17, 0, 1.45), 10, .04); chain(m, (.17, 0, Z - .42), (.17, .06, .55), 14, .032)
    m.tube([(-.17, 0, 1.46), (-.17, 0, 1.36), (-.07, 0, 1.28), (-.14, 0, 1.18), (-.26, 0, 1.24)], [.03, .035, .035, .03, .012], 'iron', n=6); lump(m, (-.16, 0, .62), .42, 'net', 9, 3, .10, (1, 1, 1.05), flat=False, size=1.0); [m.beam((-.16 + math.cos(a) * .30, math.sin(a) * .30, .86), (-.15, 0, 1.24), .025, .025, 'rope', caps=False) for a in (.4, 2, 3.5, 5)]; m.info.update(footprint=[2.6, 1.5], blocks=[[-1.35, -.75, -.9, .75], [.9, -.75, 1.35, .75], [-.55, -.4, .25, .4]]); return m

# ---------------------------------------------------------------- pots and small things
def pot(k): return C.urn(k)
def pot_bit(i): return C.bit('urn', i)
def net_pile():
    m = Model('net-pile'); lump(m, (0, 0, 0), .62, 'net', 11, 2, .2, (1.15, .9, .5), size=1.0); lump(m, (.42, -.28, 0), .36, 'net', 9, 2, .2, (1.1, 1, .5), size=.9); [m.ball((x, y, z), .07, 'bulrush', n=6, rows=2) for x, y, z in ((-.4, -.35, .2), (.1, -.5, .14), (.55, .1, .25), (-.1, .1, .42))]; eelbasket(m, (-.75, .25, .22), (.1, .42, .5), .2); coil(m, -.62, -.42, 0, .19, 3); m.info.update(solid=False, footprint=[1.7, 1.3]); return m
def chandelier():
    """A cart wheel with six green lamps. Hangs: z = 0 is the floor, the wheel is at 2.45 m, its chain goes up to 5 m (as crypt-chandelier)."""
    m = Model('schandelier', 48); z = 2.45; R = .62; n = 12; chain(m, (0, 0, z + .78), (0, 0, 5.0), r=.05, n=15)
    m.loft([(0, 0, z, R), (0, 0, z + .09, R), (0, 0, z + .09, R - .10), (0, 0, z, R - .10), (0, 0, z, R)], 'wood', n=n, caps=(False, False)); m.loft([(0, 0, z + .01, R + .012), (0, 0, z + .08, R + .012)], 'rust', n=n, caps=(False, False)); m.loft([(0, 0, z - .03, .11), (0, 0, z + .14, .10)], 'irondark', n=8)
    for a in np.arange(6) * TAU / 6: m.beam((math.cos(a) * .09, math.sin(a) * .09, z + .045), (math.cos(a) * (R - .06), math.sin(a) * (R - .06), z + .045), .07, .06, 'wood', caps=False)
    for a in np.arange(4) * TAU / 4 + .5: m.beam((math.cos(a) * (R - .05), math.sin(a) * (R - .05), z + .06), (0, 0, z + .76), .024, tile='irondark')
    m.ball((0, 0, z + .77), .07, 'rust', n=7, rows=2); [cagelamp(m, math.cos(a) * (R - .03), math.sin(a) * (R - .03), z + .13, .62) for a in np.arange(6) * TAU / 6 + .26]; m.info.update(solid=False, hang=True, footprint=[1.4, 1.4], light=green(0, 0, 2.5, 9)); m.sunk = True; return m
def lamp_stand():
    m = Model('lamp-stand', 50); m.loft([(0, 0, 0, .28), (0, 0, .06, .26), (0, 0, .12, .10), (0, 0, .2, .055)], 'castiron', n=10); m.loft([(0, 0, .18, .05), (0, 0, 1.45, .04)], 'castiron', n=8, caps=(False, False)); [m.loft([(0, 0, z, .05), (0, 0, z + .03, .08), (0, 0, z + .06, .05)], 'bronze', n=8, caps=(False, False)) for z in (.5, 1.0, 1.4)]; m.loft([(0, 0, 1.44, .05), (0, 0, 1.52, .15), (0, 0, 1.55, .15)], 'rust', n=9); cagelamp(m, 0, 0, 1.60, 1.35); m.info.update(footprint=[.55, .55], light=green(0, 0, 1.85, 8)); return m
def work_bench():
    """The keeper's bench: vice, tools, a cog he never finished, a lamp."""
    m = Model('work-bench', 45); m.block((2.1, .85, .10), 'boards', (0, 0, .82), .015); [m.box((.13, .13, .82), 'wood', (x * .92, y * .32, .41), faces='xXyY') for x in (-1, 1) for y in (-1, 1)]; m.box((1.85, .66, .05), 'wood', (0, 0, .24)); [m.beam((-.92, y * .32, .70), (.92, y * .32, .70), .07, .12, 'wood') for y in (-1, 1)]
    m.box((2.0, .05, .70), 'boards', (0, .42, 1.25), faces='xXyYZ'); [m.beam((x, .36, 1.48), (x + d, .36, 1.48 - L), .045, .035, t) for x, d, L, t in ((-.75, 0, .36, 'iron'), (-.55, .03, .42, 'rust'), (-.35, 0, .32, 'iron'), (-.1, .04, .40, 'wood'))]; m.box((.16, .05, .08), 'irondark', (-.1, .35, 1.47)); handwheel(m, (.35, .34, 1.28), .17, tile='verdigris')
    with m.at((.72, -.1, .97)): gear(m, (0, 0, 0), .22, (0, 0, 1), 10, .07)
    m.block((.20, .26, .16), 'irondark', (-.72, -.30, .92), .02); m.block((.24, .07, .10), 'iron', (-.72, -.42, 1.06), .01); m.block((.24, .07, .10), 'iron', (-.72, -.30, 1.06), .01); m.tube([(-.72, -.44, 1.0), (-.72, -.60, 1.0)], .025, 'iron', n=5); m.beam((-.84, -.60, 1.0), (-.60, -.60, 1.0), .025, .025, 'rust'); m.box((.42, .32, .012), 'pages', (.1, -.12, .927), full=True); cagelamp(m, .45, .2, .97, .85); crate(m, -.4, .0, .27, .36, 8); coil(m, .45, 0, .27, .16, 3); m.info.update(footprint=[2.1, .95], light=green(.45, -.1, 1.25, 5)); return m
def sacks(): m = Model('sacks'); [sack(m, *p) for p in ((-.28, .05, 0, .27), (.27, .10, 0, .25), (.02, -.34, 0, .22), (.0, .08, .40, .23))]; m.info.update(footprint=[1.1, .95]); return m
def lock_gate():
    """A lock gate 6 m wide and 3.4 m high: two leaves of oak that meet in the middle, balance beams, ladders of iron, water weeping through the joints. Shut; fills three cells."""
    m = Model('lock-gate', 45); X, Z = 2.62, 3.1
    for s in (-1, 1):
        walls(m, s * 2.82 - .30, s * 2.82 + .30, -.55, .55, 0, 3.3, 'crypt', s + 2); m.block((.76, 1.26, .2), 'cstone', (s * 2.82, 0, 3.28), .05, rough=.006); m.block((.76, 1.26, .28), 'cstone', (s * 2.82, 0, 0), .05, rough=.006)
        for i in range(5): w = X / 5; x = s * (i + .5) * w; g = m.rng.uniform(.84, 1.08); M = tinted(tarred=(g * 1.35, g * 1.35, g * 1.3)); M.__enter__(); m.block((w - .012, .16, Z), 'tarred', (x, 0, 0), .015, faces='xXyYZ'); M.__exit__()
        for z in (.35, 1.25, 2.15, 2.95): m.box((X - .02, .30, .20), 'beam', (s * X / 2, 0, z), faces='xXyYzZ')
        for z in (.35, 2.15): m.box((.85, .34, .11), 'rust', (s * (X - .42), 0, z)); [m.loft([(s * (X - q), -.17, z, .035), (s * (X - q), -.20, z, .02)], 'irondark', n=6, auto=True) for q in (.15, .42, .7)]
        for y in (-1, 1): m.beam((s * .15, y * .11, .45), (s * (X - .1), y * .11, 2.05), .07, .17, 'beam', up=(0, 1, 0))
        m.beam((s * .1, 0, 3.20), (s * X, 0, 3.20), .24, .24, 'beam'); gear(m, (s * 1.3, -.24, 2.58), .24, teeth=10, t=.08, holes=0, tile='verdigris'); m.beam((s * 1.3, -.24, 2.58), (s * 1.3, 0, 2.58), .06, .06, 'irondark'); m.box((.08, .06, 2.5), 'rust', (s * 1.02, -.20, 1.6), faces='xXyYzZ')
    for x, z1, w in ((0, 1.15, .16), (-1.55, .33, .22), (1.05, 1.15, .14), (2.1, .33, .2)): pour(m, x, -.155, .01, z1, w, .10)
    m.sheet([(-.10, -.157, .3), (.10, -.157, .3), (.06, -.157, 2.6), (-.06, -.157, 2.6)], 'slime'); m.info.update(footprint=[6.2, 1.26], blocks=[[-3.15, -.63, 3.15, .63]], cell=dict(on='edge', size=[6, 2])); return m
def ferry_wreck():
    """The old ferry, 6.4 m, lies on her side on the floor; she drifted in when the gate broke."""
    m = Model('ferry-boat-wreck', 50)
    with m.at((0, .1, .62), rx(24) @ ry(3)):
        sec = hull(m, 6.4, 2.1, .95, z=-.55, n=10, bow=.06, stern=.55, t0=.0, t1=1, seats=(.30, .72), ribs=5, tint=(.56, .66, .60), wall=.06, rimr=.05, sheer=.38); m.beam((.4, 0, -.4), (.4, 0, 1.9), .13, .13, 'wood'); m.loft([(.4, 0, 1.88, .065), (.45, .03, 2.02, .03), (.42, -.02, 2.12, 0)], 'ropewood', n=5, caps=(False, False)); rope(m, (.4, 0, 1.7), (3.1, 0, .85), .25, .022, 6)
    for x, y, t in ((-1.2, -1.35, 20), (.9, -1.5, -14), (2.2, -1.15, 40)): plank(m, (x, y, .03), (1.3, .2, .05), t, 'boardsgrey', 2)
    boulder(m, (-1.6, -.75, 0), .32, 'mossrock'); boulder(m, (1.5, -.8, 0), .28, 'mossrock'); lump(m, (-.9, -.35, .5), .38, 'net', 9, 2, .2, (1.3, 1, .5), size=.9); drape(m, (-2.1, -.95, 1.0), (0, -1, 0), .8, .5, 'hangmoss', .05, 2, 0, 1); drape(m, (1.9, -.95, 1.15), (0, -1, 0), .9, .5, 'hangmoss', .05, 2, 0, 1); puddle(m, .2, -1.1, .9, .012, 12); oar(m, (-.6, -1.75, .04), (1.5, -1.9, .05)); m.info.update(footprint=[6.6, 2.8], blocks=[[-3.2, -1.0, 3.2, 1.3]]); return m
def anchor():
    """A barge anchor of 2.2 m leaning on a mooring stone, its chain in a heap."""
    m = Model('anchor', 50); m.loft([(.1, .45, 0, .30), (.1, .45, .55, .27), (.1, .45, .62, .34), (.1, .45, .78, .30)], 'cstone', n=10)
    with m.at((0, -.42, .10), rx(-24) @ ry(6)):
        m.loft([(0, 0, 0, .085), (0, 0, 1.0, .07), (0, 0, 1.95, .055)], 'rust', n=8); m.tube([(math.cos(a) * .15, 0, 2.08 + math.sin(a) * .15) for a in np.linspace(0, TAU, 11)], .032, 'irondark', n=5, caps=(False, False)); m.beam((-.52, 0, 1.72), (.52, 0, 1.72), .09, .09, 'wood'); [m.ball((s * .55, 0, 1.72), .07, 'rust', n=6, rows=2) for s in (-1, 1)]
        for s in (-1, 1): m.tube([(0, 0, .03), (s * .34, 0, .08), (s * .60, 0, .32), (s * .68, 0, .55)], [.09, .08, .065, .05], 'rust', n=7); M = m.at((s * .62, 0, .46), ry(s * 20)); M.__enter__(); m.plate([(-.16, -.10), (.16, -.10), (.02, .26)], .07, 'irondark'); M.__exit__()
    [chain(m, a, b, n, .05) for a, b, n in (((.55, .0, .05), (1.05, -.3, .06), 6), ((1.05, -.3, .07), (.65, -.55, .05), 5), ((.65, -.55, .07), (1.15, -.05, .08), 6))]; m.info.update(footprint=[1.9, 1.5]); return m

B = lambda k, n: {f'sluice-{k}-bit-{i}': wet(C.bit('urn' if k == 'pot' else k, i)) for i in range(1, n + 1)}
PACK = {**{f'sluice-floor-{i + 1}': floor(i) for i in range(4)}, 'sluice-floor-grate': C.floor_grate, 'sluice-floor-drain': floor_drain, 'sluice-floor-broken': floor_broken,
        'sluice-wall': wall(0), 'sluice-wall-b': wall(1), 'sluice-wall-c': wall(2), 'sluice-wall-low': wall(0, True), 'sluice-wall-b-low': wall(1, True), 'sluice-wall-c-low': wall(2, True),
        **{f'sluice-wall-{n}{"-low" if l else ""}': C.pier(k, l) for k, n in (('in', 'corner-in'), ('out', 'corner-out'), ('end', 'end')) for l in (False, True)},
        **{f'sluice-wall-{n}{"-low" if l else ""}': f(l) for n, f in (('torch', wall_lamp), ('niche', wall_niche), ('window', wall_window), ('cracked', wall_cracked)) for l in (False, True)},
        'sluice-stairs-down': stairs_down, 'sluice-stairs-up': C.stairs_up, 'sluice-pillar-round': drums('round'), 'sluice-pillar-square': C.pillar('square'), 'sluice-pillar-broken': drums('broken'),
        'sluice-channel': channel('straight'), 'sluice-channel-in': channel('in'), 'sluice-channel-out': channel('out'), 'sluice-channel-bridge': channel_bridge,
        'sluice-pipe-wall': pipe_wall, 'sluice-pipe-elbow': pipe_elbow, 'sluice-pipe-big': pipe_big, 'sluice-valve-wheel': valve_wheel, 'sluice-water-wheel': water_wheel, 'sluice-pump': pump, 'sluice-gear-rack': gear_rack, 'sluice-chain-hoist': chain_hoist,
        'sluice-barrel': C.barrel_, **B('barrel', 6), 'sluice-crate-1': C.crate_(1), 'sluice-crate-2': C.crate_(2), **B('crate', 6), **{f'sluice-pot-{k}': pot(k) for k in (1, 2, 3)}, 'sluice-pot-broken': C.urn_broken, **B('pot', 5),
        'sluice-net-pile': net_pile, 'sluice-bones': C.bone_heap(2), 'sluice-chandelier': chandelier, 'sluice-lamp-stand': lamp_stand, 'sluice-work-bench': work_bench, 'sluice-sacks': sacks, 'sluice-lock-gate': lock_gate, 'sluice-ferry-boat-wreck': ferry_wreck, 'sluice-anchor': anchor}
PACK = {k: wet(f) if '-bit-' not in k else f for k, f in PACK.items()}
