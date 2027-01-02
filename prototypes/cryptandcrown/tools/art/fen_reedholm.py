"""Pack `reedholm`: the town of act 2, a village on posts in the fen: reed roofs, painted boards, warm windows and green lamps. Ids start with reed-. Fronts look south (-y).
TWO HEIGHTS. Houses, stalls, lamps, rails: foot at z = 0 = the top of the deck (the game lifts them by 0.35); their posts go down to -2, the water is at -0.60 for them.
Pieces with level = 'water' (boardwalk-square, boardwalk-corner, jetty, barge, rowboat-tied, raft-shop) are made for a world where the water lies at -0.25: place them at z = 0, their deck is at 0.35.
Everything is built with warm lantern glass (see `reed`); `glass_green()` switches a lamp back to marsh green."""
from fen_kit import *
from world_stonewell import dormer
import world_stonewell as town
from fen_land import fishline, eelbasket, rack
WL = -.60                                                          # the water as seen from a piece that stands on the deck
def glass_green(): return swapped(lantern='lantern')
def leg(m, x, y, z1=-.02, r=.13, **k): pile(m, x, y, z1, -2.0, r, wl=WL, **{'cap': False, **k})
def done(m, **k): m.sunk = True; m.soft = k.pop('soft', .9); return info(m, **k)

# ---------------------------------------------------------------- building parts
def platform(m, x0, x1, y0, y1, top=.05, nx=3, ny=3, n=None):
    """The floor a house stands on: planks, edge beams and its own legs in the water. Only 5 cm above the town's deck."""
    planks(m, x0, x1, y0, y1, top, n or round((x1 - x0) / .36), 'woodgrey', moss=.06)
    for y in (y0 + .22, y1 - .22): m.beam((x0, y, top - .18), (x1, y, top - .18), .18, .22)
    for x in np.linspace(x0 + .25, x1 - .25, nx):
        for y in np.linspace(y0 + .22, y1 - .22, ny): leg(m, x, y, top - .10)
def body(m, x0, x1, y0, y1, z0, z1, tint, tile='clap', s0=0, post=.18):
    """Boarded walls with a heavy timber at every corner."""
    with tinted(**{tile: PAINT.get(tint, (1, 1, 1))}): walls(m, x0, x1, y0, y1, z0, z1, tile, s0)
    with m.at(((x0 + x1) / 2, (y0 + y1) / 2, 0)): corner(m, x1 - x0, y1 - y0, z0, z1, post)
def belt(m, x0, x1, y0, y1, z, h=.16, out=.07): m.block((x1 - x0 + out * 2, y1 - y0 + out * 2, h), 'beam', ((x0 + x1) / 2, (y0 + y1) / 2, z), .02)
def rail_(m, a, b, z=0., h=1.0, gap=1.3, rope_=True, ends=(1, 1)):
    """A railing from a to b: posts, a hand rail, a rope and a low board."""
    a, b = V(*a), V(*b); L = np.linalg.norm(b - a); n = max(1, round(L / gap)); P = [a + (b - a) * i / n for i in range(n + 1)]
    for i, p in enumerate(P):
        if (i > 0 or ends[0]) and (i < n or ends[1]): m.box((.11, .11, h), 'wood', (*p, z + h / 2), faces='xXyYZ')
    m.beam((*a, z + h - .03), (*b, z + h - .03), .13, .08, 'woodgrey'); m.beam((*a, z + .28), (*b, z + .28), .06, .11, 'woodgrey')
    if rope_: [rope(m, (*p, z + h * .68), (*q, z + h * .68), .07, .020, 3) for p, q in zip(P, P[1:])]
def balcony(m, x0, x1, y0, y1, z, braces=True, n=None, rail=True):
    """A balcony in front of a wall at y1, reaching out to y0."""
    planks(m, x0, x1, y0, y1, z, n or round((x1 - x0) / .36), 'woodgrey'); m.beam((x0, y0 + .08, z - .15), (x1, y0 + .08, z - .15), .13, .17)
    if rail: rail_(m, (x0 + .06, y0 + .06), (x1 - .06, y0 + .06), z); [rail_(m, (x, y0 + .06), (x, y1), z, gap=3, ends=(0, 0)) for x in (x0 + .06, x1 - .06)]
    if braces: [m.beam((x, y1, z - 1.0), (x, y0 + .12, z - .2), .11, .13) for x in np.linspace(x0 + .25, x1 - .25, max(2, round((x1 - x0) / 2.2)))]
def netdrape(m, x, y, z, w=1.5, L=1.1):
    """A fishing net thrown over a rail, hanging down to the front."""
    hang(m, [[(x + w * (i / 4 - .5) * (1 - .12 * t), y - .04 - .10 * math.sin(t * 2.4) - .03 * math.sin(i * 2.2), z - L * t * (1 - .18 * abs(i - 2) / 2) + .04 * (t == 0)) for i in range(5)] for t in (0, .4, 1)], 'net'); [m.ball((x + w * q, y - .14, z - L * .86), .06, 'bulrush', n=6, rows=2) for q in (-.28, .05, .3)]
def stairs(m, x, y0, y1, z0, z1, w=1.0, n=None):
    """Open plank stairs along y from (y0, z0) up to (y1, z1)."""
    n = n or round((z1 - z0) / .21); [m.beam((x + s * w / 2, y0, z0 + .02), (x + s * w / 2, y1, z1 - .12), .07, .24, 'wood') for s in (-1, 1)]
    for i in range(n): t = (i + .6) / n; m.block((w, abs(y1 - y0) / n + .06, .05), 'woodgrey', (x, y0 + (y1 - y0) * t, z0 + (z1 - z0) * (i + 1) / (n + 1) - .05), .01)
def stovepipe(m, x, y, z0, z1, r=.12):
    m.loft([(x, y, z0, r), (x, y, z1, r)], 'rust', n=8, caps=(False, False)); [m.loft([(x, y, z, r + .005), (x, y, z + .03, r + .03), (x, y, z + .06, r + .005)], 'irondark', n=8, caps=(False, False)) for z in np.arange(z0 + .5, z1 - .2, .8)]; m.loft([(x, y, z1 + .14, r * 2.0), (x, y, z1 + .30, .02)], 'irondark', n=8, caps=(True, False)); [m.beam((x + math.cos(a) * r, y + math.sin(a) * r, z1 - .05), (x + math.cos(a) * r * 1.3, y + math.sin(a) * r * 1.3, z1 + .16), .02, .02, 'irondark') for a in (0, 2.1, 4.2)]
def roofmoss(m, pts, r=.42):
    """Cushions of moss on a roof of boards (the reed roofs have theirs painted on)."""
    mosspads(m, pts, r)
def lamp_(m, x, y, z, s=1.2, arm=None):
    """A hanging lantern; arm = the y of the wall its iron arm comes out of."""
    if arm is not None: m.tube([(x, arm, z + .02), (x, y, z + .06)], .022, 'irondark', n=4); m.tube([(x, arm, z - .25), (x, (arm + y) / 2, z - .02)], .015, 'irondark', n=3)
    lantern(m, x, y, z, s, True)

# ---------------------------------------------------------------- five houses
def house1():
    """Small, 6 x 4.6 m: teal boards under a deep reed roof, a porch with the day's catch."""
    m = Model('house-1', 45); W, D, H = 5.8, 4.2, 2.6; platform(m, -3.4, 3.4, -3.5, 2.5, nx=3, ny=3); y0, y1 = -2.0, 2.2; cy = .1; body(m, -W / 2, W / 2, y0, y1, .05, H, 'teal'); belt(m, -W / 2, W / 2, y0, y1, .05, .2)
    with facing(m, 0, y0, 0): door_(m, .7, .05, .96, 2.02, 'door', step='woodgrey', lamp=False); win(m, -1.35, .95, 1.1, 1.0, 'windowlit', 'doorgreen', box=True); win(m, 2.25, 1.0, .6, .9, 'windowlead', None)
    with facing(m, 0, y1, 0, 'Y'): win(m, 1.3, 1.0, .85, .95); win(m, -1.4, 1.0, .85, .95, 'windowdark')
    for f, x in (('X', W / 2), ('x', -W / 2)):
        with facing(m, x, cy, 0, f): win(m, 0, 1.0, .9, .95, 'windowlit' if f == 'x' else 'windowlead', 'doorgreen')
    reedroof(m, 0, cy, H, W, D, 2.55, 'x', over=.55, gtint=PAINT['teal'])
    for f, x in (('X', W / 2), ('x', -W / 2)):
        with facing(m, x, cy, H, f): gableframe(m, D, 2.5); win(m, 0, .36, .62, .66, 'windowlit', None)
    for x in (-3.15, -1.05, 1.75, 3.15): m.box((.15, .15, 2.1), 'beam', (x, -3.3, 1.1), faces='xXyYZ')
    P = [(-3.45, -3.6, 2.06), (3.45, -3.6, 2.06), (3.45, -2.25, 2.62), (-3.45, -2.25, 2.62)]; m.sheet(P, 'shingle', full=True); Q = [V(*p) - V(0, 0, .07) for p in P]; m.sheet([Q[1], Q[0], Q[3], Q[2]], 'planks', full=True); m.sheet([Q[0], Q[1], P[1], P[0]], 'beam', full=True); [m.beam((s * 3.46, -3.62, 2.02), (s * 3.46, -2.2, 2.60), .07, .12) for s in (-1, 1)]; m.beam((-3.3, -3.3, 2.0), (3.3, -3.3, 2.0), .14, .16)
    rail_(m, (-3.15, -3.3), (-1.05, -3.3), .05, .95, 2.1, ends=(0, 0)); fishline(m, (1.75, -3.42, 1.98), (3.15, -3.42, 1.98), 4, 'eels', .6); lamp_(m, -.1, -2.55, 2.10, 1.15, y0); bench(m, -2.1, -2.35, 1.3); eelbasket(m, (2.3, -2.65, .30), (3.1, -2.45, .26), .2); stovepipe(m, 1.9, .9, 3.2, 5.6)
    return done(m, footprint=[6.9, 6.1], blocks=[[-2.95, -2.05, 2.95, 2.3], [-3.3, -3.4, -.9, -2.0], [1.65, -3.45, 3.3, -2.05]], light=warm(.3, -2.7, 1.8, 7))
def house2():
    """Its gable to the front, 5 x 6 m, two floors: dark tarred boards below, ochre above, a balcony with nets."""
    m = Model('house-2', 45); W, D, H, Z = 4.8, 5.6, 2.7, 5.05; platform(m, -2.9, 2.9, -3.3, 3.3); y0, y1 = -2.5, 3.1; cy = .3
    body(m, -W / 2, W / 2, y0, y1, .05, H, 'bare', 'planks'); W2 = W + .5; Y0, Y1 = y0 - .1, y1 + .25; belt(m, -W2 / 2, W2 / 2, Y0, Y1, H - .02, .2, .02); body(m, -W2 / 2, W2 / 2, Y0, Y1, H + .16, Z, 'ochre')
    with facing(m, 0, y0, 0): door_(m, -1.15, .05, .96, 2.02, 'doorgreen', step='woodgrey', lamp=False); win(m, 1.05, .95, 1.2, 1.05, 'windowlit', 'doorgreen')
    with facing(m, 0, Y0, H + .16): m.box((.95, .05, 2.0), 'door', (-.9, -.02, 1.02), faces='y', full=True); [m.box((.12, .14, 2.05), 'beam', (-.9 + s * .54, -.03, 1.02), faces='xXy') for s in (-1, 1)]; m.box((1.3, .16, .14), 'beam', (-.9, -.04, 2.10), faces='xXyZz'); win(m, 1.05, .85, .9, 1.05, 'windowlit', 'doorgreen')
    with facing(m, 0, Y1, H + .16, 'Y'): win(m, 0, .75, .9, 1.0, 'windowlead')
    for f, x in (('X', W2 / 2), ('x', -W2 / 2)):
        with facing(m, x, cy, H + .16, f): win(m, -1.4, .75, .85, 1.0, 'windowlit'); win(m, 1.4, .75, .85, 1.0, 'windowlead')
        with facing(m, W / 2 if f == 'X' else -W / 2, cy, 0, f): win(m, 0, 1.0, .8, .9, 'windowlit', None)
    balcony(m, -2.55, 2.55, -3.9, Y0, H + .16, braces=False); [m.box((.17, .17, H), 'beam', (x, -3.72, H / 2), faces='xXyY') or leg(m, x, -3.72, 0) for x in (-2.35, 2.35)]; [m.beam((x, -3.72, H - .7), (x * .68, -3.72, H - .02), .10, .12) for x in (-2.35, 2.35)]; netdrape(m, .9, -3.90, H + 1.16)
    R = 3.0; reedroof(m, 0, (Y0 + Y1) / 2, Z, Y1 - Y0, W2, R, 'y', over=.55, gtint=PAINT['ochre'])
    for f, y in (('y', Y0), ('Y', Y1)):
        with facing(m, 0, y, Z, f): gableframe(m, W2, R); win(m, 0, .40, .75, .85, 'windowlit', None)
    lamp_(m, -.25, -3.0, 2.2, 1.15, y0); barrel(m, 2.1, -2.95, .05, .28, .78); chimney(m, 1.3, 1.9, Z + .9, 8.9, .65, .6, 'field')
    return done(m, footprint=[5.8, 7.2], blocks=[[-2.5, -2.6, 2.5, 3.3], [-2.5, -3.85, -2.2, -3.55], [2.2, -3.85, 2.5, -3.55], [1.75, -3.3, 2.45, -2.6]], light=warm(-.25, -3.2, 1.9, 7))
def house3():
    """Big, 8 x 5.6 m, two floors, rust red below and cream above; a balcony over the whole front, stairs at its side."""
    m = Model('house-3', 45); W, D, H, Z = 7.6, 5.0, 2.8, 5.2; platform(m, -4.2, 4.2, -3.9, 2.9, nx=4); y0, y1 = -2.2, 2.8; cy = .3
    body(m, -W / 2, W / 2, y0, y1, .05, H, 'rust'); belt(m, -W / 2, W / 2, y0, y1, .05, .2); belt(m, -W / 2, W / 2, y0, y1, H, .2); body(m, -W / 2, W / 2, y0, y1, H + .2, Z, 'cream', 'plaster')
    with facing(m, 0, y0, H + .2): frame(m, W, Z - H - .2, (-2.2, -.75, .75, 2.2), (((-W / 2 + .2, .2), (-2.35, 2.0)), ((W / 2 - .2, .2), (2.35, 2.0)))); m.box((.95, .05, 1.95), 'door', (0, -.05, .98), faces='y', full=True); [win(m, x, .8, .85, 1.0, 'windowlit', 'doorgreen') for x in (-1.5, 1.5)]
    with facing(m, 0, y1, H + .2, 'Y'): frame(m, W, Z - H - .2, (-1.3, 1.3)); [win(m, x, .7, .9, 1.0, t, None) for x, t in ((-2.4, 'windowlit'), (0, 'windowlead'), (2.4, 'windowlit'))]
    with facing(m, 0, y0, 0): door_(m, 0, .05, 1.0, 2.05, 'doorgreen', step='woodgrey', lamp=False); [win(m, x, .95, 1.25, 1.1, 'windowlit', 'doorgreen', box=True) for x in (-2.2, 2.2)]
    for f, x in (('X', W / 2), ('x', -W / 2)):
        with facing(m, x, cy, H + .2, f): frame(m, D, Z - H - .2, (-1, 1)); win(m, 0, .7, .9, 1.0)
        with facing(m, x, cy, 0, f): win(m, .5 if f == 'X' else -.5, 1.0, .9, 1.0, 'windowlead')
    balcony(m, -W / 2, W / 2, -3.7, y0, H + .2, braces=False); [m.box((.17, .17, H), 'beam', (x, -3.5, H / 2), faces='xXyY') for x in (-3.5, -1.3, 1.3, 3.5)]; [m.beam((x, -3.5, H - .65), (x + s * .6, -3.5, H + .02), .10, .12) for x in (-3.5, -1.3, 1.3, 3.5) for s in (-1, 1) if abs(x + s * .6) < 3.8]; netdrape(m, -2.4, -3.70, H + 1.2, 1.7); hang(m, [[(x, -3.72 - .03 * (i % 2), H + 1.22 - .9 * t) for i, x in enumerate((1.6, 1.95, 2.3, 2.6))] for t in (0, .5, 1)], 'c_teal')
    R = 2.9; reedroof(m, 0, cy, Z, W, D, R, 'x', over=.6, gtint=PAINT['cream'], gwall='plaster')
    for f, x in (('X', W / 2), ('x', -W / 2)):
        with facing(m, x, cy, Z, f): gableframe(m, D, R); win(m, 0, .36, .75, .85, 'windowlit', None)
    stairs(m, W / 2 + .62, 2.3, -2.3, .05, H + .2, .95); planks(m, W / 2, W / 2 + 1.15, -3.7, -2.25, H + .2, 3); rail_(m, (W / 2 + 1.09, -3.64), (W / 2 + 1.09, -2.3), H + .2, gap=1.4); rail_(m, (W / 2, -3.64), (W / 2 + 1.09, -3.64), H + .2, gap=1.2, ends=(0, 0)); m.box((.16, .16, H), 'beam', (W / 2 + 1.0, -3.55, H / 2), faces='xXyY'); leg(m, W / 2 + 1.0, -3.55, 0); [leg(m, W / 2 + 1.0, y, 0) for y in (0, 2.3)]
    planks(m, 4.2, 5.0, -3.9, 2.9, .05, 2)
    lamp_(m, .95, -2.75, 2.25, 1.2, y0); lamp_(m, -3.45, -3.95, H + .0, 1.0, -3.5); chimney(m, -2.3, 1.5, Z + .9, 9.2, .8, .7, 'field'); barrel(m, 3.2, -2.65, .05, .28, .78); crate(m, -3.2, -2.7, .05, .55, 8)
    return done(m, footprint=[9.2, 6.8], blocks=[[-3.9, -2.3, 3.9, 2.9], [3.8, -2.4, 4.95, 2.5], [-3.7, -3.65, -3.3, -3.3], [-1.45, -3.65, -1.15, -3.3], [1.15, -3.65, 1.45, -3.3], [3.35, -3.65, 3.65, -3.3], [2.9, -2.95, 3.5, -2.3], [-3.5, -3.0, -2.9, -2.3]], light=warm(.95, -2.9, 1.9, 8))
def house4():
    """A round house, 6 m: woven walls in clay, a ring of windows upstairs and a tall reed hat."""
    m = Model('house-4', 50); n = 14; R, H, Z = 2.45, 2.5, 4.5; platform(m, -3.1, 3.1, -3.4, 2.9); k = math.cos(math.pi / n)
    m.loft([(0, 0, .05, R), (0, 0, .95, R)], 'wattle', n=n, caps=(False, False), wrap=7); m.loft([(0, 0, .95, R), (0, 0, H, R)], 'plaster', n=n, caps=(False, False), wrap=7); m.loft([(0, 0, .90, R + .02), (0, 0, .95, R + .08), (0, 0, 1.03, R + .08), (0, 0, 1.06, R + .02)], 'ropewood', n=n, caps=(False, False))
    m.loft([(0, 0, H, R + .55), (0, 0, H + .12, R + .55)], 'planks', n=n, caps=(True, True), capt='planks')
    with tinted(clap=PAINT['blue']):
        for i in range(n): a0, a1 = TAU * (i - .5) / n - math.pi / 2, TAU * (i + .5) / n - math.pi / 2; r = R - .15; m.sheet([(math.cos(a0) * r, math.sin(a0) * r, H + .12), (math.cos(a1) * r, math.sin(a1) * r, H + .12), (math.cos(a1) * r, math.sin(a1) * r, Z), (math.cos(a0) * r, math.sin(a0) * r, Z)], 'clap', full=False)
    for i in range(n): a = TAU * (i + .5) / n - math.pi / 2; c, s = math.cos(a), math.sin(a); m.beam((c * (R + .01), s * (R + .01), .05), (c * (R + .01), s * (R + .01), H), .12, .12, caps=False); m.beam((c * (R - .14), s * (R - .14), H + .12), (c * (R - .14), s * (R - .14), Z), .11, .11, caps=False)
    ring = [(math.cos(TAU * (i + .5) / n - math.pi / 2) * (R + .47), math.sin(TAU * (i + .5) / n - math.pi / 2) * (R + .47)) for i in range(n)]
    for i in range(n): a, b = ring[i], ring[(i + 1) % n]; m.box((.08, .08, .92), 'wood', (*a, H + .55), faces='xXyYZ'); m.beam((*a, H + .98), (*b, H + .98), .10, .07, 'woodgrey'); rope(m, (*a, H + .62), (*b, H + .62), .05, .018, 2)
    with facing(m, 0, -R * k, 0): door_(m, 0, .05, .94, 2.0, 'door', step='woodgrey', lamp=False)
    for q in (-3, -2, 2, 3, 5, 7):
        a = 360 * q / n
        with m.at((math.sin(math.radians(a)) * R * k, -math.cos(math.radians(a)) * R * k, 0), rz(a)): win(m, 0, 1.12, .62, .85, 'windowlit' if q != 5 else 'windowdark', None)
    for q in range(0, n, 2):
        a = 360 * q / n; r = (R - .15) * k
        with m.at((math.sin(math.radians(a)) * r, -math.cos(math.radians(a)) * r, 0), rz(a)): win(m, 0, H + .75, .58, .80, 'windowlit' if q % 4 == 0 else 'windowlead', None)
    reedcone(m, 0, 0, Z - .02, R - .15, 3.3, n, .72); stovepipe(m, 1.1, .8, Z + 1.0, Z + 3.0); netdrape(m, -1.1, -R - .36, H + .98, 1.3, .9); heron(m, .05, 0, Z + 3.62, .9, 30)
    lamp_(m, .85, -2.95, 2.18, 1.15, -2.35); eelbasket(m, (-2.2, -2.95, .30), (-1.35, -3.0, .26), .2); barrel(m, 2.1, -2.75, .05, .27, .76); [leg(m, s * 2.9, -3.2, .9, r=.10, cap=True) for s in (-1, 1)]
    return done(m, footprint=[6.3, 6.4], blocks=[[-2.45, -1.6, 2.45, 1.6], [-1.6, -2.4, 1.6, 2.4], [1.8, -3.05, 2.4, -2.4], [-2.4, -3.25, -1.2, -2.5]], light=warm(.85, -3.1, 1.9, 7))
def house5():
    """Big and crooked, L-shaped: a long house of moss green boards with a wing on high legs that looks out over the water."""
    m = Model('house-5', 45); H, Z = 2.7, 4.3; platform(m, -4.7, 4.7, -3.9, 3.6, nx=4)
    body(m, -4.2, 4.2, -1.0, 3.4, .05, H, 'moss'); belt(m, -4.2, 4.2, -1.0, 3.4, .05, .2)
    with facing(m, 0, -1.0, 0): door_(m, .55, .05, 1.0, 2.05, 'door', step='woodgrey', lamp=False, hood='shingle'); win(m, 2.6, .95, 1.3, 1.05, 'windowlit', 'doorgreen', box=True)
    with facing(m, 0, 3.4, 0, 'Y'): [win(m, x, 1.0, .9, 1.0, t) for x, t in ((-2.6, 'windowlit'), (0, 'windowdark'), (2.6, 'windowlit'))]
    with facing(m, 4.2, 1.2, 0, 'X'): win(m, 0, 1.0, 1.0, 1.0)
    reedroof(m, 0, 1.2, H, 8.4, 4.4, 2.75, 'x', over=.55, gtint=PAINT['moss'])
    for f, x in (('X', 4.2), ('x', -4.2)):
        with facing(m, x, 1.2, H, f): gableframe(m, 4.4, 2.7); win(m, 0, .36, .7, .8, 'windowlit', None)
    x0, x1, y0, y1 = -4.1, -.9, -3.5, -.2; c = (x0 + x1) / 2                    # the wing, up on posts over an open store
    for x in (x0 + .1, x1 - .1): m.box((.2, .2, 2.5), 'beam', (x, y0 + .1, 1.3), faces='xXyY'); m.beam((x, y0 + .1, 1.8), (x + (.6 if x < c else -.6), y0 + .1, 2.5), .11, .12); m.beam((x, y0 + .1, 1.8), (x, y0 + .75, 2.5), .11, .12)
    belt(m, x0, x1, y0, y1, 2.5, .2); body(m, x0, x1, y0, y1, 2.7, 4.85, 'cream'); m.sheet([(x0, y1, 2.5), (x1, y1, 2.5), (x1, y0, 2.5), (x0, y0, 2.5)], 'planks')
    with facing(m, c, y0, 2.7): win(m, 0, .7, 1.5, 1.15, 'windowlead', 'doorgreen', box=True)
    for f, x in (('X', x1), ('x', x0)):
        with facing(m, x, (y0 + y1) / 2 - .5, 2.7, f): win(m, 0, .7, .85, 1.05, 'windowlit', None)
    reedroof(m, c, .25, 4.85, 7.0 - 0.0, x1 - x0, 2.1, 'y', over=.45, gtint=PAINT['cream'], rows=2)
    barrel(m, -3.5, -2.9, .05, .29, .8); crate(m, -2.6, -1.6, .05, .7, 6); crate(m, -1.8, -1.55, .05, .55, 24)
    fishline(m, (x0 + .2, y0 + .05, 2.35), (x1 - .2, y0 + .05, 2.35), 5, 'eels', .55); rail_(m, (1.9, -3.7), (4.5, -3.7), .05, .95); rail_(m, (4.5, -3.7), (4.5, -1.2), .05, .95, ends=(0, 1)); bench(m, 3.2, -1.75, 1.5); chimney(m, 2.4, 2.2, H + 1.0, 7.4, .8, .7, 'field'); lamp_(m, 1.45, -1.5, 2.15, 1.2, -1.0); netdrape(m, 3.3, -3.72, 1.0, 1.4, .7)
    return done(m, footprint=[9.5, 7.6], blocks=[[-4.3, -1.1, 4.3, 3.5], [-4.15, -3.6, -.85, -1.0], [1.8, -3.8, 4.6, -3.55], [4.35, -3.8, 4.6, -1.2], [2.4, -2.0, 4.0, -1.5]], light=warm(1.45, -1.9, 1.9, 8))

# ---------------------------------------------------------------- tavern, smokehouse, smithy, chapel
def tavern():
    """The Upturned Barge: an old river barge, keel to the sky, is its roof. 13 x 8 m."""
    m = Model('tavern', 45); X, y0, y1 = 4.9, -2.7, 2.9; platform(m, -6.4, 6.4, -4.9, 3.7, nx=5, ny=4); T = 3.35
    walls(m, -X, X, y0, y1, .05, .95, 'field'); belt(m, -X, X, y0, y1, .93, .16, .05); body(m, -X, X, y0, y1, 1.08, T + .55, 'teal', post=.24)
    for x in (-3.3, -1.1, 1.1, 3.3): [m.box((.18, .14, T - .5), 'beam', (x, y, 1.08 + (T - .5) / 2), faces='xXyY') for y in (y0 - .03, y1 + .03)]
    with facing(m, 0, y0, 0): door_(m, 0, .05, 1.3, 2.25, 'door', step='woodgrey', lamp=False); [win(m, x, 1.25, 1.35, 1.25, 'windowlit', 'doorgreen', box=True) for x in (-2.2, 2.2)]; [win(m, x, 1.25, .9, 1.25, 'windowlead', None) for x in (-4.1, 4.1)]
    with facing(m, 0, y1, 0, 'Y'): [win(m, x, 1.3, 1.0, 1.1, t) for x, t in ((-4.0, 'windowlit'), (-2.2, 'windowlead'), (0, 'windowlit'), (2.2, 'windowdark'), (4.0, 'windowlit'))]
    for f, x in (('X', X), ('x', -X)):
        with facing(m, x, .1, 0, f): [win(m, q, 1.25, 1.1, 1.2, 'windowlit', 'doorgreen') for q in (-1.3, 1.3)]
    KT = T + 2.75                                                  # the barge: keel up, its gunwale is the eaves
    with m.at((0, .1, KT), None, (1, 1, -1)): sec = hull(m, 14.0, 7.9, 2.55, z=0, n=14, bow=.10, stern=.55, fat=4.2, sheer=.35, rise=.20, tint=(.98, 1.0, .88), rimr=.085, wall=.12, tile='planks', inner='planks', itint=(.45, .45, .42))
    K = lambda x: KT + .05 - 2.55 * .20 * abs(2 * x / 14) ** 3.2; Q = np.linspace(-6.9, 6.9, 9); [m.beam((a, .1, K(a)), (b, .1, K(b)), .26, .30, 'beam') for a, b in zip(Q, Q[1:])]
    for x in (-4.6, -2.3, 0, 2.3, 4.6):                            # the ribs that still hold her together
        _, P = sec(x / 14 + .5); [m.beam((x, .1 + s * (a[0] + .03), KT - a[1] + .03), (x, .1 + s * (b[0] + .03), KT - b[1] + .03), .16, .07, 'wood', caps=False) for s in (-1, 1) for a, b in zip(P[1:], P[2:])]
    for x in (-3.45, 3.45): dormer(m, x, y0 - .98, T + .90, 1.4, .95, 'shingle', 2.0)
    with m.at((-7.0, .1, KT - .9)): m.plate([(-.9, -.9), (0, -.9), (0, .9), (-.5, .75), (-.8, .1)], .12, 'woodgrey', edge='irondark')    # her rudder
    for x, y in ((5.9, -1.5), (5.9, 1.7), (-5.9, -3.0), (-5.9, 3.0)): m.box((.2, .2, T - .1), 'beam', (x, y, T / 2), faces='xXyY'); m.beam((x, y, T - .8), (x - math.copysign(.6, x), y, T + .1), .11, .12)
    chimney(m, -1.6, 1.4, KT - 1.0, KT + 1.7, 1.0, .8, 'field'); stovepipe(m, 2.1, 1.5, KT - 1.2, KT + .9, .14)
    sign(m, 1.75, y0, 3.12, 'sign_eel', w=.95); [lamp_(m, x, y0 - .65, 2.85, 1.35, y0) for x in (-1.1, 1.1)]; lamp_(m, 5.9, -1.9, T - .2, 1.2, -1.5); lamp_(m, -5.9, -3.35, T - .2, 1.2, -3.0)
    for x in (-3.9, 3.9): table(m, x, -4.1); bench(m, x, -3.45, 1.5); bench(m, x, -4.7, 1.5) if x < 0 else None
    barrel(m, -5.5, -1.9, .05); barrel(m, -5.5, -1.2, .05); barrel(m, -5.5, -1.55, .85, .27, .74); rail_(m, (-6.25, -4.75), (-1.6, -4.75), .05, .95); rail_(m, (-6.25, -4.75), (-6.25, -3.2), .05, .95, ends=(0, 1)); roofmoss(m, [(-4.9, -1.5, KT - .22), (3.2, 1.9, KT - .12), (.6, -1.9, KT - .10), (4.9, -1.2, KT - .22), (-3.0, 2.0, KT - .1)], .55)
    return done(m, footprint=[13.2, 8.8], blocks=[[-5.0, -2.85, 5.0, 3.0], [-4.9, -4.9, -2.9, -3.1], [2.9, -4.6, 4.9, -3.1], [-6.35, -4.9, -1.5, -4.65], [-6.0, -2.3, -5.0, -.8], [5.75, -1.65, 6.05, -1.35], [-6.05, -3.15, -5.75, -2.85]], light=warm(0, -3.8, 2.4, 11), soft=1.2)
def smokehouse():
    """The eel fire, the heart of Reedholm: a ring of posts with a reed roof that is open in the middle, a glowing pit below and the eels in the smoke."""
    m = Model('smokehouse', 48); n = 8; R = 2.35
    m.loft([(0, 0, 0, 1.55), (0, 0, .12, 1.52)], 'gstone', n=16, capt='gstone', wrap=4); m.loft([(0, 0, .10, 1.18), (0, 0, .62, 1.10)], 'brick', n=16, caps=(False, False), wrap=5); m.loft([(0, 0, .60, 1.20), (0, 0, .74, 1.18), (0, 0, .74, .86), (0, 0, .50, .84)], 'cstone', n=16, caps=(False, False), wrap=5)
    m.loft([(0, 0, .52, .86), (0, 0, .62, .55), (0, 0, .70, .0)], 'coal', n=14, caps=(False, False)); [flames(m, math.cos(a) * r, math.sin(a) * r, .58, .24, h) for a, r, h in ((0, 0, .95), (.6, .45, .65), (2.3, .5, .7), (3.9, .42, .6), (5.2, .5, .72))]; [log(m, (math.cos(a) * .72, math.sin(a) * .72, .70), (math.cos(a) * .05, math.sin(a) * .05, .82), .075) for a in (.2, 1.5, 2.9, 4.1, 5.4)]
    P = [(math.cos(TAU * (i + .5) / n) * R, math.sin(TAU * (i + .5) / n) * R) for i in range(n)]
    for i, (x, y) in enumerate(P):
        q = P[(i + 1) % n]; m.box((.17, .17, 2.75), 'beam', (x, y, 1.38), faces='xXyY'); m.block((.36, .36, .16), 'gstone', (x, y, 0), .03); m.beam((x, y, 2.74), (*q, 2.74), .16, .18); d = V(q[0] - x, q[1] - y); d = d / np.linalg.norm(d)
        m.beam((x, y, 2.15), (x + d[0] * .5, y + d[1] * .5, 2.68), .09, .10); m.beam((q[0], q[1], 2.15), (q[0] - d[0] * .5, q[1] - d[1] * .5, 2.68), .09, .10)
        a, b = V(x, y) * .62, V(*q) * .62; rope(m, (*a, 2.62), (*b, 2.62), .05, .018, 3); m.beam((x, y, 2.72), (*(a * .93), 2.66), .08, .09)
        if i not in (5,): fishline(m, (*a, 2.60), (*b, 2.60), 3, 'eels', .72)
        if i in (4, 5, 6): continue                                 # the side to the south has no roof: the fire is seen from there
        ro, ri, zo, zi = 1.28, .52, 2.62, 3.75                     # one side of the ring roof, with its lining
        A, B, C, D_ = (x * ro, y * ro, zo), (q[0] * ro, q[1] * ro, zo), (q[0] * ri, q[1] * ri, zi), (x * ri, y * ri, zi); m1, m2 = (V(*A) + V(*D_)) / 2 + V(0, 0, -.06), (V(*B) + V(*C)) / 2 + V(0, 0, -.06)
        m.sheet([A, B, m2, m1], 'thatch', full=True); m.sheet([m1, m2, C, D_], 'thatch', full=True); dn = V(0, 0, -.2); m.sheet([V(*B) + dn, V(*A) + dn, V(*D_) + dn, V(*C) + dn], 'planks'); m.sheet([V(*A) + dn, V(*B) + dn, B, A], 'ropewood', full=True); m.sheet([V(*C) + dn, V(*D_) + dn, D_, C], 'ropewood', full=True); m.beam(V(*D_) + V(0, 0, .02), V(*C) + V(0, 0, .02), .12, .10, 'ropewood')
    logs(m, 2.2, 1.9, 0, 1.0, .09, (5, 4, 3, 2)); m.block((1.5, .42, .07), 'boards', (-.0, -2.75, .74), .012); [m.box((.08, .36, .74), 'wood', (s * .6, -2.75, .37), faces='xXyY') for s in (-1, 1)]; [m.loft([(x - .3, -2.75 + y, .84, .0), (x - .1, -2.75 + y, .85, .05), (x + .15, -2.75 + y + .03, .85, .045), (x + .36, -2.75 + y, .84, 0)], 'eels', n=6, auto=True, caps=(False, False)) for x, y in ((-.3, .08), (.22, -.02), (-.15, -.12))]; barrel(m, -2.2, -2.1, 0, .28, .78)
    return done(m, footprint=[5.8, 5.8], blocks=[[-1.5, -1.5, 1.5, 1.5], [-.85, -3.0, .85, -2.5], [1.6, 1.4, 2.8, 2.5]] + [[round(x - .15, 2), round(y - .15, 2), round(x + .15, 2), round(y + .15, 2)] for x, y in P], light=warm(0, 0, 1.6, 14, '#ff9a48'), soft=.8)
def smithy():
    """The floating forge: nobody may light a furnace on planks, so it stands on a pontoon of stone. 9 x 7.4 m."""
    m = Model('smithy', 45); walls(m, -4.5, 4.5, -3.7, 3.7, -2.0, -.04, 'ashlar'); m.block((9.3, 7.7, .16), 'gstone', (0, 0, -.12), .05, rough=.004); [m.sheet([(-4.4 + 8.8 * i / 6, -3.55 + 7.1 * j / 5, .05), (-4.4 + 8.8 * (i + 1) / 6, -3.55 + 7.1 * j / 5, .05), (-4.4 + 8.8 * (i + 1) / 6, -3.55 + 7.1 * (j + 1) / 5, .05), (-4.4 + 8.8 * i / 6, -3.55 + 7.1 * (j + 1) / 5, .05)], ('flag_a', 'flag_b', 'flag_c', 'flag_d', 'flag_moss')[int(m.rng.integers(0, 22)) % 5], full=True) for i in range(6) for j in range(5)]
    for i in range(7): [m.block((1.27, .34, .05), 'cstone', (-3.9 + i * 1.3, s * 3.72, .04), .02, rough=.004) for s in (-1, 1)]
    for s in (-1, 1): [m.loft([(s * 4.7, y, -.55, .0), (s * 4.7, y, -.5, .16), (s * 4.7, y, -.2, .18), (s * 4.7, y, -.15, .0)], 'rope', n=8, caps=(False, False)) for y in (-2, 0, 2)]
    y0, y1, H = .7, 3.4, 2.7; body(m, -4.0, 1.4, y0, y1, .06, H, 'rust')
    with facing(m, 0, y0, 0): door_(m, .55, .06, .96, 2.0, 'door', step='gstone', lamp=False); win(m, -.95, 1.0, .9, .95, 'windowlit', None)
    with facing(m, 0, y1, 0, 'Y'): win(m, 2.3, 1.0, .9, .95, 'windowlit'); win(m, .1, 1.0, .9, .95, 'windowlead')
    with facing(m, -4.0, 2.05, 0, 'x'): win(m, 0, 1.0, .9, .95)
    reedroof(m, -1.3, 2.05, H, 5.4, 2.7, 1.75, 'x', over=.45, gtint=PAINT['rust'], rows=2)
    fx, fy = 2.95, 1.7                                             # the furnace: a bottle of brick with an iron belt, fire in its mouth
    m.loft([(fx, fy, .06, 1.35), (fx, fy, 1.5, 1.32), (fx, fy, 2.4, 1.05), (fx, fy, 3.3, .62), (fx, fy, 4.9, .48), (fx, fy, 5.1, .56), (fx, fy, 5.3, .54)], 'brick', n=12, wrap=4, capt='coal', caps=(False, True)); [m.loft([(fx, fy, z - .05, r + .01), (fx, fy, z - .04, r + .06), (fx, fy, z + .05, r + .06), (fx, fy, z + .06, r)], 'irondark', n=12, caps=(False, False)) for z, r in ((1.45, 1.32), (3.3, .62))]; flames(m, fx, fy, 5.25, .22, .45)
    with facing(m, fx, fy - 1.28, 0): O = [(-.55, .55), (.55, .55)] + arc(.55, 1.15, 7); m.face([m.pt((x, -.06, z)) for x, z in O], [m.uvp('fire', .5 + x / 1.4, (z - .5) / 1.5) for x, z in O]); [m.block((.24, .34, .66), 'cstone', (s * .66, -.02, .50), .03) for s in (-1, 1)]; [(lambda M: (M.__enter__(), m.box((.30, .34, .26), 'cstone', taper=(1.25, 1)), M.__exit__()))(m.at((math.cos(t) * .67, -.02, 1.15 + math.sin(t) * .67), ry(90 - math.degrees(t)))) for t in (math.pi * (i + .5) / 7 for i in range(7))]
    m.block((1.7, .75, .50), 'gstone', (fx, fy - 1.65, .06), .04, rough=.006); lump(m, (fx, fy - 1.6, .58), .36, 'coal', 9, 1, .15, (1.3, .7, .35), size=.9); flames(m, fx, fy - 1.55, .62, .18, .5)
    with m.at((fx + 1.1, fy - 1.7, .75), rz(140)): m.loft([(-.55, 0, 0, .05, .05), (-.35, 0, 0, .14, .11), (.0, 0, .0, .30, .20), (.45, 0, .02, .34, .26), (.50, 0, .02, .30, .22)], 'leather', n=8, auto=True); [m.beam((q, s * .28, -.69), (q, s * .28, -.08), .07, .07, 'wood') for q in (.05, .45) for s in (-1, 1)]
    with m.at((0, 0, .06)): anvil(m, .9, -1.6)
    m.block((1.3, .6, .5), 'boardsgrey', (-.7, -2.5, .06), .03); m.box((1.12, .44, .01), 'water', (-.7, -2.5, .565), faces='Z')
    for x in (-3.9, -1.3): m.box((.16, .16, 2.3), 'beam', (x, -2.3, 1.2), faces='xXyY')
    P = [(-4.2, -2.6, 2.28), (-1.0, -2.6, 2.28), (-1.0, .62, 2.80), (-4.2, .62, 2.80)]; m.sheet(P, 'shingle', full=True); Q = [V(*p) - V(0, 0, .09) for p in P]; m.sheet([Q[1], Q[0], Q[3], Q[2]], 'planks', full=True); m.sheet([Q[0], Q[1], P[1], P[0]], 'beam', full=True); m.sheet([Q[1], Q[2], P[2], P[1]], 'beam', full=True); m.sheet([Q[3], Q[0], P[0], P[3]], 'beam', full=True); m.beam((-4.1, -2.3, 2.2), (-1.1, -2.3, 2.2), .15, .16)
    with m.at((-2.7, -.2, .06), rz(-90)):                          # work bench and arms under the lean-to
        m.beam((0, -.95, 0), (0, -.95, 1.45), .09, .09, 'wood'); m.beam((0, .95, 0), (0, .95, 1.45), .09, .09, 'wood'); [m.beam((0, -1.0, z), (0, 1.0, z), .08, .08, 'wood') for z in (.35, 1.2)]
        for i in range(5): q = -.7 + i * .33; m.loft([(.10, q, .18, 0), (.10, q, .32, .008, .032), (.06, q, 1.10, .008, .038)], 'iron', n=4, caps=(False, False)); m.box((.04, .20, .04), 'bronze', (.06, q, 1.12)); m.loft([(.06, q, 1.12, .018), (.055, q, 1.34, .022)], 'leather', n=5)
    barrel(m, -3.7, -1.5, .06); crate(m, -3.55, -3.0, .06, .55, 12); M = tinted(rock=(.30, .30, .34)); M.__enter__(); lump(m, (3.6, -2.6, .18), .46, 'rock', 9, 2, .25, (1, .9, .6), size=.8); M.__exit__(); logs(m, 2.0, -3.0, .06, 1.1, .09, (4, 3, 2)); sign(m, -1.15, -2.55, 2.18, 'sign_smith', w=.8); lamp_(m, -2.6, -2.62, 2.16, 1.1); lamp_(m, 1.25, .2, 2.15, 1.1, y0)
    return done(m, footprint=[9.3, 7.7], blocks=[[-4.1, .6, 1.5, 3.5], [1.6, -.1, 4.3, 3.1], [.3, -1.9, 1.5, -1.3], [-1.4, -2.9, 0, -2.1], [-3.8, -.45, -1.6, .1], [-4.05, -3.35, -3.1, -1.1], [1.4, -3.3, 2.6, -2.7], [3.1, -3.1, 4.1, -2.1]], light=warm(fx, -.6, 1.3, 11, '#ff9a48'), deck=0., soft=1.2)
def chapel():
    """The chapel of the heron: a small nave of cream boards under reed; over its door a bell hangs under an upturned boat."""
    m = Model('chapel', 45); W, H = 4.6, 3.3; y0, y1 = -2.2, 4.0; cy = (y0 + y1) / 2; platform(m, -2.9, 2.9, -4.3, 4.5); body(m, -W / 2, W / 2, y0, y1, .05, H, 'cream', post=.22); belt(m, -W / 2, W / 2, y0, y1, .05, .26)
    for f, x in (('X', W / 2), ('x', -W / 2)):
        with facing(m, x, cy, 0, f): [(archwin(m, q, .95, .75, 1.8)) for q in (-1.9, 0, 1.9)]; [m.box((.17, .16, H - .1), 'beam', (q, -.04, H / 2), faces='xXy') for q in (-.95, .95)]
    with facing(m, 0, y1, 0, 'Y'): archwin(m, 0, 1.0, 1.2, 2.3)
    R = 3.1; reedroof(m, 0, cy, H, y1 - y0, W, R, 'y', over=.55, gtint=PAINT['cream'])
    with facing(m, 0, y1, H, 'Y'): gableframe(m, W, R)
    T = 1.25; ty = -2.55                                            # the bell tower in front, on four legs; the porch is under it
    for x in (-T, T):
        for y in (ty - T, ty + T): m.box((.26, .26, 6.9), 'beam', (x, y, 3.45), faces='xXyYZ'); leg(m, x, y, 0, r=.16)
    with tinted(clap=PAINT['teal']): walls(m, -T, T, ty - T, ty + T, 2.9, 5.0, 'clap')
    belt(m, -T, T, ty - T, ty + T, 2.78, .2, .16); belt(m, -T, T, ty - T, ty + T, 4.95, .2, .16); m.sheet([(-T, ty + T, 2.78), (T, ty + T, 2.78), (T, ty - T, 2.78), (-T, ty - T, 2.78)], 'planks')
    for s in (-1, 1): m.beam((s * T, ty - T, 2.1), (s * .55, ty - T, 2.75), .13, .13); m.beam((s * T, ty - T, 2.1), (s * T, ty - T + .7, 2.75), .13, .13); [m.beam((s * T, ty + q * T, 5.95), (s * .6, ty + q * T, 6.7), .11, .11) for q in (-1, 1)]; rail_(m, (s * T, ty - T), (s * T, ty + T), 5.15, .6, 3, False, (0, 0))
    [rail_(m, (-T, ty + q * T), (T, ty + q * T), 5.15, .6, 3, False, (0, 0)) for q in (-1, 1)]
    with facing(m, 0, ty - T, 0): archwin(m, 0, 3.15, .8, 1.5)
    m.beam((-T, ty, 6.55), (T, ty, 6.55), .18, .2); m.loft([(0, ty, 5.42, .46), (0, ty, 5.52, .50), (0, ty, 5.85, .36), (0, ty, 6.2, .28), (0, ty, 6.38, .10)], 'bronze', n=12, caps=(True, True), capt='void', wrap=3); m.loft([(0, ty, 5.28, .07), (0, ty, 5.48, .05)], 'irondark', n=6)
    with m.at((0, ty, 8.15), rz(90), (1, 1, -1)): hull(m, 4.9, 3.5, 1.3, z=0, n=10, bow=.05, stern=.05, fat=2.6, sheer=.55, rise=.3, tint=(.52, .74, .70), rimr=.055, wall=.07, tile='planks', inner='planks')
    Q = np.linspace(-2.4, 2.4, 7); K = lambda y: 8.19 - 1.3 * .3 * abs(y / 2.45) ** 3.2; [m.beam((0, ty + a, K(a)), (0, ty + b, K(b)), .14, .16, 'beam') for a, b in zip(Q, Q[1:])]; m.tube([(0, ty, 8.2), (0, ty, 8.75)], .04, 'verdigris', n=5); heron(m, 0, ty, 8.72, .95, 0)
    with facing(m, 0, y0, 0): door_(m, 0, .05, 1.15, 2.2, 'doorgreen', step='woodgrey', lamp=False)
    with glass_green(): [lamp_(m, s * T, ty - T - .35, 2.3, 1.25, ty - T) for s in (-1, 1)]
    [candle(m, s * 1.0, -2.75 + i * .16, .05, h, .035) for s in (-1, 1) for i, h in enumerate((.22, .14, .30))]; flowertub(m, -1.9, -3.3, .05); flowertub(m, 1.9, -3.3, .05); rope(m, (0, ty + .1, 5.4), (.25, ty + .2, 2.8), .0, .02, 2)
    return done(m, footprint=[5.8, 8.8], blocks=[[-2.4, -2.3, 2.4, 4.1]] + [[x - .2, y - .2, x + .2, y + .2] for x in (-T, T) for y in (ty - T,)] + [[-2.3, -3.7, -1.5, -2.9], [1.5, -3.7, 2.3, -2.9]], light=green(0, -4.3, 2.0, 9), soft=1.2)

# ---------------------------------------------------------------- deck and quay
def deckinfo(m, size, **k): return done(m, soft=.5, solid=False, footprint=list(size), deck=DECK, cell=dict(on='tile', size=list(size)), level='water', **k)
def wleg(m, x, y, z1=DECK - .09, **k): pile(m, x, y, z1, -2.0, k.pop('r', .14), **{'cap': False, **k})
def square():
    """4 x 4 m of town deck, top exactly 0.35; the same on all four sides."""
    m = Model('boardwalk-square', 40); planks(m, -2, 2, -2, 2, DECK, 12, 'woodgrey', jag=0, sink=.006, bev=.010); [m.beam((-2, y, DECK - .16), (2, y, DECK - .16), .18, .18, caps=False) for y in (-1.35, 1.35)]; [wleg(m, x, y) for x in (-1, 1) for y in (-1.35, 1.35)]; return deckinfo(m, (4, 4))
def cornertile():
    """The same tile where the town ends: its corner at +x, -y is cut off and has a post with a rope."""
    m = Model('boardwalk-corner', 40); c = 1.5; n = 12; X = np.linspace(-2, 2, n + 1); g = m.rng
    for a, b in zip(X, X[1:]):
        y = lambda x: -2 + max(0, x - (2 - c)); q = g.uniform(.86, 1.08); O = [(a + .007, y(a) if a >= 2 - c - .01 else -2), (b - .007, y(b)), (b - .007, 2), (a + .007, 2)]
        with tinted(woodgrey=(q, q * .99, q * .95)):
            m.sheet([(*p, DECK) for p in (O[1], O[2], O[3], O[0])], 'woodgrey'); m.sheet([(*O[0], DECK - .07), (*O[1], DECK - .07), (*O[1], DECK), (*O[0], DECK)], 'woodgrey')
    m.beam((.35, -2.02, DECK - .10), (2.02, -.35, DECK - .10), .12, .20); m.beam((-2, -1.35, DECK - .16), (.95, -1.35, DECK - .16), .18, .18, caps=False); m.beam((-2, 1.35, DECK - .16), (2, 1.35, DECK - .16), .18, .18, caps=False); [wleg(m, x, y) for x, y in ((-1, -1.35), (.6, -1.35), (-1, 1.35), (1, 1.35), (1.45, -.5))]; pile(m, 1.36, -1.36, 1.15, -2, .13); coil(m, 1.36, -1.36, .80, .14, 2); rope(m, (1.45, -1.45, .88), (1.9, -2.2, -.4), .1); return deckinfo(m, (4, 4), blocks=[[1.0, -2, 2, -1.0]])
def jetty_():
    """A landing stage, 8 m along x and 2.4 m wide; joins the deck at x = -4, boats tie up at the other sides."""
    m = Model('jetty', 40); planks(m, -4, 4, -1.2, 1.2, DECK, 24, 'woodgrey', moss=.1); [m.beam((-4, s * .9, DECK - .17), (4, s * .9, DECK - .17), .16, .20) for s in (-1, 1)]
    for x in (-2.6, 0, 2.6): [wleg(m, x, s * 1.02) for s in (-1, 1)]; m.beam((x + .16, -1.15, DECK - .35), (x + .16, 1.15, DECK - .35), .12, .14, 'woodgrey')
    for x, y, h in ((-1.3, -1.36, 1.05), (1.5, 1.36, 1.0), (3.85, -1.36, 1.2), (3.85, 1.36, 1.1)): pile(m, x, y, h, -2, .12); coil(m, x, y, h - .36, .13, 2)
    for s in (-.28, .28): m.beam((4.06, s, -1.1), (4.06, s, .72), .07, .07, 'wood')
    [m.beam((4.06, -.28, z), (4.06, .28, z), .06, .05, 'wood') for z in (-.7, -.4, -.1, .18)]; coil(m, 2.9, .75, DECK, .22, 3); rope(m, (1.5, 1.36, .75), (2.2, 2.3, -.4), .15); crate(m, -3.3, .75, DECK, .5, 10); return deckinfo(m, (8, 2.4), blocks=[[-3.6, .45, -3.0, 1.1]])
def rail():
    """4 m of railing; stands on the deck, joins at x = -2 and +2."""
    m = Model('rail', 40)
    for x in (-1, 1): m.box((.14, .14, 1.06), 'wood', (x, 0, .53), faces='xXyYZ'); m.box((.17, .17, .06), 'rope', (x, 0, .72), faces='xXyYzZ')
    m.beam((-2, 0, 1.02), (2, 0, 1.02), .15, .09, 'woodgrey', caps=False); m.beam((-2, 0, .24), (2, 0, .24), .06, .13, 'woodgrey', caps=False); [rope(m, a, b, d, .024, n) for a, b, d, n in (((-1, 0, .74), (1, 0, .74), .12, 5), ((-2, 0, .68), (-1, 0, .74), .0, 1), ((1, 0, .74), (2, 0, .68), 0, 1))]; return done(m, footprint=[4, .2], cell=dict(on='tile', size=[4, 4]))
def raillamp():
    m = Model('rail-post-lantern', 45); m.box((.20, .20, 2.5), 'beam', (0, 0, 1.25), faces='xXyYZ'); [m.loft([(0, 0, z, .135), (0, 0, z + .05, .15), (0, 0, z + .10, .135)], 'rope', n=8, caps=(False, False)) for z in (.95, 1.05, 2.0)]; m.beam((0, .12, 2.36), (0, -.72, 2.42), .09, .10, 'wood'); m.beam((0, -.06, 1.95), (0, -.46, 2.36), .06, .07, 'wood'); chain(m, (0, -.60, 2.36), (0, -.60, 2.26), 2, .03)
    with glass_green(): lantern(m, 0, -.60, 2.28, 1.5, True)
    m.loft([(0, 0, 2.5, .15), (0, 0, 2.58, .16), (0, 0, 2.74, .03)], 'irondark', n=8, caps=(True, True)); return done(m, footprint=[.3, .3], light=green(0, -.6, 1.95, 8))
def gate():
    """The way into Reedholm: two posts as thick as a man, each with a carved heron, a beam between them, lanterns. 6 m wide, 4.4 m free."""
    m = Model('gate', 48); X = 2.6
    for s in (-1, 1):
        leg(m, s * X, 0, 0, r=.36); m.loft([(s * X, 0, 0, .40), (s * X, 0, .3, .36), (s * X, 0, 2.6, .30), (s * X, 0, 4.1, .27)], 'deadbark', n=10, wrap=2, caps=(False, True), capt='rings'); [m.loft([(s * X, 0, z, .345), (s * X, 0, z + .07, .375), (s * X, 0, z + .14, .345)], 'rope', n=10, caps=(False, False)) for z in (.55, .70, 2.75)]
        with m.at((s * X, -.335, 1.05)): m.block((.56, .10, 1.35), 'heronstone', (0, 0, 0), .02, side='wood')
        m.loft([(s * X, 0, 4.08, .34), (s * X, 0, 4.2, .36), (s * X, 0, 4.3, .22)], 'cstone', n=10, caps=(True, True)); heron(m, s * X, .02, 4.28, 1.7, -s * 28, 'pale')
        m.beam((s * (X - .2), 0, 2.75), (s * (X - 1.0), 0, 3.5), .15, .17); m.beam((s * X, .25, 0), (s * X, 1.3, -.1), .16, .18) ; m.beam((s * X, .2, 1.9), (s * X, 1.25, .0), .14, .16)
        lamp_(m, s * (X - .62), -.34, 3.10, 1.5); m.tube([(s * (X - .62), 0, 3.2), (s * (X - .62), -.34, 3.14)], .03, 'irondark', n=4)
    m.beam((-X - .75, 0, 3.66), (X + .75, 0, 3.66), .30, .36); m.beam((-X - .1, 0, 3.98), (X + .1, 0, 3.98), .14, .16, 'wood'); Q = np.linspace(-X + .3, X - .3, 9); rope(m, (-X + .3, -.17, 3.5), (X - .3, -.17, 3.5), .32, .025, 8)
    for i in range(7): t = (i + 1) / 8; x = (-X + .3) * (1 - t) + (X - .3) * t; z = 3.5 - .32 * math.sin(math.pi * t); hang(m, [[(x - .11, -.18, z), (x + .11, -.18, z)], [(x - .02, -.20, z - .36), (x + .02, -.20, z - .36)]], ('c_teal', 'c_ochre', 'c_rust', 'c_linen')[i % 4])
    m.block((1.5, .10, .42), 'wavestone', (0, -.20, 3.46), .02, side='wood')
    return done(m, footprint=[6, .9], blocks=[[-X - .42, -.42, -X + .42, 1.35], [X - .42, -.42, X + .42, 1.35]], light=warm(0, -.5, 2.7, 10))

# ---------------------------------------------------------------- boats
def barge():
    """The travelling barge, 12 m along x with her bow at +x: a cabin with a round roof, a mast with a lantern, room for passengers on deck."""
    m = Model('barge', 48); L, W, Hh = 12.0, 3.7, 1.35; z = -.72; sec = hull(m, L, W, Hh, z=z, n=14, bow=.06, stern=.60, fat=3.4, sheer=.50, rise=.40, tint=(.46, .60, .58), rimr=.07, wall=.09, dry=True)
    top = DECK; X = np.linspace(-5.6, 5.0, 31); g = m.rng
    for a, b in zip(X, X[1:]):                                     # deck planks cut to the line of the hull
        w = min(np.interp(top, [q[1] for q in P[1:]], [q[0] for q in P[1:]]) for P in (sec(a / L + .5, .09)[1], sec(b / L + .5, .09)[1])) - .01; q = g.uniform(.86, 1.08)
        with tinted(woodgrey=(q, q * .99, q * .95)): m.box((b - a - .012, w * 2, .07), 'woodgrey', ((a + b) / 2, 0, top - .035), faces='xXyYZ')
    N = [sec(t) for t in np.linspace(.03, .97, 15)]                                    # a painted strake along both sides
    for s in (-1, 1): [m.beam((a[0], s * (a[1][3][0] + .03), a[1][3][1] - .20), (b[0], s * (b[1][3][0] + .03), b[1][3][1] - .20), .09, .13, 'c_ochre', caps=False) for a, b in zip(N, N[1:])]
    x0, x1, w, H = -4.1, .3, 1.25, top + 1.62                       # the cabin
    with tinted(clap=PAINT['cream']): walls(m, x0, x1, -w, w, top, H, 'clap')
    with m.at(((x0 + x1) / 2, 0, 0)): corner(m, x1 - x0, w * 2, top, H, .14)
    belt(m, x0, x1, -w, w, top, .12, .05); n = 7; B = [(math.cos(math.pi * i / n) * (w + .22), H - .02 + math.sin(math.pi * i / n) * .72) for i in range(n + 1)]; e0, e1 = x0 - .3, x1 + .55
    for (a, b), (c, d) in zip(B, B[1:]): xs = np.linspace(e0, e1, 4); [m.sheet([(q, a, b), (p, a, b), (p, c, d), (q, c, d)], 'stripe_teal') for p, q in zip(xs, xs[1:])]; m.sheet([(e0, a * .96, b - .05), (e1, a * .96, b - .05), (e1, c * .96, d - .05), (e0, c * .96, d - .05)], 'planks')
    with tinted(clap=PAINT['cream']):
        for s, x in ((-1, x0), (1, x1)): P = B if s > 0 else B[::-1]; m.face([m.pt((x, a * .95, b - .03)) for a, b in P], [m.uvp('clap', s * a + 3, (b - H) / .8) for a, b in P])
    for x in (e0, e1): [m.beam((x, *B[i]), (x, *B[i + 1]), .07, .10) for i in range(n)]
    for f, y in (('y', -w), ('Y', w)):
        with facing(m, (x0 + x1) / 2, y, top, f): [win(m, q, .55, .72, .68, 'windowlit', 'doorgreen') for q in (-1.35, 0, 1.35)]
    with facing(m, x1, 0, top, 'X'): m.box((.85, .05, 1.55), 'door', (0, -.03, .80), faces='y', full=True); [m.box((.10, .13, 1.6), 'beam', (s * .48, -.03, .8), faces='xXy') for s in (-1, 1)]; m.box((1.1, .14, .12), 'beam', (0, -.04, 1.63), faces='xXyZz')
    stovepipe(m, -3.3, .5, H + .5, H + 1.35, .10); m.beam((1.55, 0, top - .1), (1.55, 0, 5.1), .17, .17, 'wood'); m.beam((1.55, 0, 4.5), (3.3, 0, 4.15), .09, .09, 'wood'); [rope(m, (1.55, 0, 4.9), (x, y, z_), .0, .018, 1) for x, y, z_ in ((5.5, 0, 1.05), (1.0, 1.72, .68), (1.0, -1.72, .68))]; lamp_(m, 3.1, 0, 4.12, 1.5)
    m.loft([(1.55, 0, 5.08, .12), (1.55, 0, 5.2, .12), (1.55, 0, 5.38, 0)], 'verdigris', n=8, caps=(True, False)); hang(m, [[(1.6, 0, 5.0), (2.1, .05, 4.97), (2.6, -.04, 4.9)], [(1.6, 0, 4.62), (2.1, .07, 4.68), (2.6, -.02, 4.84)]], 'c_rust')
    m.tube([(-5.0, .0, top + 1.0), (-6.0, .0, .9), (-6.5, 0, .3)], [.045, .05, .05], 'wood', n=6); m.plate([(-6.95, -1.1), (-6.2, -1.1), (-6.25, .42), (-6.75, .36)], .07, 'boardsgrey', edge='beam') 
    for x, y in ((2.6, .95), (3.3, .75)): crate(m, x, y, top, .55, 12)
    barrel(m, 2.7, -.95, top, .27, .74); coil(m, 4.3, 0, top, .24, 3); m.block((1.3, .36, .40), 'boards', (.9, 1.0, top), .02); m.block((1.3, .36, .40), 'boards', (.9, -1.0, top), .02); lump(m, (-4.9, .55, top + .05), .36, 'net', 8, 2, .15, (1.2, 1, .7), size=.9)
    with glass_green(): m.tube([(5.55, 0, .9), (6.05, 0, 1.35)], .03, 'irondark', n=4); lantern(m, 6.05, 0, 1.36, 1.1, True)
    return done(m, level='water', deck=DECK, footprint=[12.4, 3.8], blocks=[[-4.2, -1.35, .4, 1.35], [1.4, -.15, 1.7, .15], [2.3, .45, 3.6, 1.25], [2.4, -1.25, 3.0, -.65]], light=warm(3.1, 0, 3.6, 9), soft=.9)
def rowboat():
    m = Model('rowboat-tied', 50); hull(m, 3.9, 1.45, .55, z=-.45, seats=(.28, .74), ribs=5, tint=(.82, .56, .42), dry=True); oar(m, (-1.1, .30, .10), (1.3, .25, .14)); oar(m, (-1.0, .48, .10), (1.35, .42, .14)); m.loft([(.05, -.1, -.20, .28), (.05, -.1, .02, .34)], 'ropewood', n=9, capt='fish'); lump(m, (-.85, -.2, -.14), .32, 'net', 8, 1, .15, (1.2, 1, .5), size=.9)
    pile(m, 2.65, .35, 1.0, -2, .11); coil(m, 2.65, .35, .55, .12, 2); rope(m, (1.95, 0, .40), (2.55, .35, .62), .12, .022, 4); return done(m, level='water', footprint=[3.9, 1.5])
def raftshop():
    """The peddler's raft, 5.4 x 3.8 m: a counter under a striped cloth, shelves behind it, his bed roll and his whole stock."""
    m = Model('raft-shop', 48); 
    for i in range(9): y = -1.75 + i * .44; m.loft([(-2.65 - .12 * (i % 2), y, -.22, .225), (2.65 + .1 * (i % 3), y, -.22, .21)], 'bark' if i % 3 else 'barkmoss', n=7, auto=True, capt='rings')
    z = .12; planks(m, -2.45, 2.45, -1.75, 1.75, z, 13, 'boards', jag=.05); [m.beam((x, -1.95, .0), (x, 1.95, .0), .14, .12, 'woodgrey') for x in (-2.52, 2.52)]
    for x in (-2.1, 2.1): m.beam((x, -.95, z), (x, -.95, 2.25), .10, .10, 'wood'); m.beam((x, 1.5, z), (x, 1.5, 2.85), .10, .10, 'wood'); m.beam((x, -.95, 2.2), (x, 1.5, 2.80), .07, .07, 'wood')
    with m.at((0, 0, 0)): awning(m, 4.7, 3.1, 2.30, 3.02, 'stripe_teal', .15, .26, 6)
    m.block((3.5, .62, .07), 'boards', (-.2, -.72, z + .84), .015); m.box((3.4, .05, .84), 'boards', (-.2, -.98, z + .42), faces='yY'); [m.box((.05, .5, .84), 'boards', (x, -.74, z + .42), faces='xX') for x in (-1.9, 1.5)]; hang(m, [[(-1.2, -1.04, z + .92), (-.2, -1.05, z + .92), (.8, -1.04, z + .92)], [(-1.15, -1.06, z + .3), (-.2, -1.09, z + .12), (.75, -1.06, z + .3)]], 'c_rust')
    for i, (x, r, h, t) in enumerate(((-1.7, .09, .30, 'marsh'), (-1.42, .07, .24, 'clay'), (-1.15, .10, .34, 'eelpot'), (-.1, .08, .26, 'bronze'), (.2, .07, .30, 'marsh'), (1.2, .11, .3, 'eelpot'))): b = z + .91; m.loft([(x, -.72, b, r * .7), (x, -.72, b + h * .45, r), (x, -.72, b + h * .82, r * .42), (x, -.72, b + h, r * .5)], t, n=8, capt='void')
    m.block((.46, .34, .09), 'leather', (-.62, -.72, z + .91), .02); m.block((.30, .24, .16), 'gold', (.72, -.72, z + .91), .02)
    m.box((3.9, .06, 1.9), 'boards', (0, 1.52, z + .95), faces='yYZ'); [m.box((3.8, .34, .05), 'wood', (0, 1.32, z + h)) for h in (.62, 1.15, 1.68)]; [m.block((.24, .22, .16 + .1 * (i % 3)), ('crate', 'leather', 'c_teal', 'sack', 'c_ochre', 'eelpot', 'bronze')[(i * 3) % 7], (-1.7 + (i % 7) * .55, 1.30, z + .645 + .53 * (i // 7)), .03) for i in range(20)]
    barrel(m, 2.05, -1.35, z, .25, .68); crate(m, -2.0, -1.35, z, .46, 10); sack(m, 1.9, .2, z, .24); sack(m, 1.95, .75, z, .22); [eelbasket(m, (-2.25, .1 + .3 * i, z + .22), (-1.7, .1 + .3 * i, z + .20), .17) for i in range(2)]; lamp_(m, -1.5, -1.38, 2.16, 1.15); lamp_(m, 1.5, -1.38, 2.16, 1.15); pile(m, 2.85, 1.9, 1.5, -2, .11); coil(m, 2.85, 1.9, .5, .13, 2); pile(m, -2.95, 1.9, 1.3, -2, .11); coil(m, -2.95, 1.9, .5, .13, 2)
    return done(m, level='water', deck=.12, footprint=[5.6, 4.0], light=warm(0, -1.6, 1.9, 7))

# ---------------------------------------------------------------- market and small things
def stall(k):
    """Market stalls 2.9 x 1.9 m: 1 eels and fish, 2 cloth and pots."""
    def fn():
        m = Model(f'stall-{k}'); W, D = 2.7, 1.5
        for x in (-1, 1): m.beam((x * W / 2, -D / 2 - .1, 0), (x * W / 2, -D / 2 - .1, 2.12), .10, .10, 'wood'); m.beam((x * W / 2, D / 2, 0), (x * W / 2, D / 2, 2.72), .10, .10, 'wood'); m.beam((x * W / 2, -D / 2 - .1, 2.08), (x * W / 2, D / 2, 2.68), .07, .07, 'wood')
        m.beam((-W / 2 - .1, -D / 2 - .1, 2.12), (W / 2 + .1, -D / 2 - .1, 2.12), .08, .08, 'wood'); m.beam((-W / 2 - .1, D / 2, 2.72), (W / 2 + .1, D / 2, 2.72), .08, .08, 'wood'); awning(m, W + .35, D + .36, 2.26, 2.98, ('stripe_teal', 'stripe_rust')[k - 1], .02)
        m.box((W - .1, .9, .08), 'boards', (0, -.28, .84)); m.box((W - .2, .05, .72), 'boards', (0, -.66, .44), faces='yY'); [m.box((.05, .8, .8), 'boards', (s * (W / 2 - .1), -.28, .42), faces='xX') for s in (-1, 1)]
        if k == 1:
            for x, t in ((-.92, 'fish'), (-.28, 'eels'), (.36, 'fish')):
                with m.at((x, -.33, .90), rx(12)): m.box((.58, .66, .16), 'wood', (0, 0, .08), faces='xXyY'); m.sheet([(-.26, -.30, .14), (.26, -.30, .14), (.26, .30, .14), (-.26, .30, .14)], t, full=True); [m.loft([(-.20, -.2 + .13 * i, .17, 0), (-.06, -.2 + .13 * i, .18, .055, .035), (.1, -.2 + .13 * i, .18, .045, .03), (.22, -.2 + .13 * i, .17, .03, .005)], t, n=6, auto=True, caps=(False, True)) for i in range(4)]
            m.loft([(1.0, -.3, .88, .16), (1.0, -.3, 1.05, .22)], 'ropewood', n=9, capt='cabbage'); fishline(m, (-1.3, .68, 2.5), (1.3, .68, 2.5), 7, 'eels', .7); barrel(m, 1.05, -1.15, 0, .27, .7); eelbasket(m, (-1.2, -1.15, .24), (-.45, -1.1, .2), .18)
        else:
            for i, t in enumerate(('c_teal', 'c_ochre', 'c_linen', 'c_rust')): x = -1.05 + i * .34; m.loft([(x, -.62, 1.0, .10), (x, .02, 1.0, .10)], t, n=7, auto=True, capt='rings')
            for x, r, h, t in ((.42, .13, .30, 'eelpot'), (.74, .10, .40, 'clay'), (1.06, .14, .26, 'eelpot')): m.loft([(x, -.3, .88, r * .7), (x, -.3, .88 + h * .45, r), (x, -.3, .88 + h * .85, r * .55), (x, -.3, .88 + h, r * .7)], t, n=8, capt='void')
            for x, t in ((-.95, 'c_ochre'), (-.05, 'c_teal')): hang(m, [[(x, D / 2 - .1, 2.5), (x + .35, D / 2 - .15, 2.5), (x + .7, D / 2 - .1, 2.5)], [(x, D / 2 - .1, 1.1), (x + .35, D / 2 - .02, 1.08), (x + .7, D / 2 - .12, 1.1)]], t)
            [m.loft([(x, -1.12, 0, r * .8), (x, -1.12, r * 1.1, r), (x, -1.12, r * 2, r * .55), (x, -1.12, r * 2.3, r * .7)], t, n=9, capt='void') for x, r, t in ((-1.0, .22, 'eelpot'), (-.5, .17, 'clay'))]; coil(m, 1.0, -1.15, 0, .22, 4)
        lantern(m, W / 2 - .25, -D / 2 - .05, 2.08, .9, True); return done(m, footprint=[2.9, 1.9], light=warm(W / 2 - .25, -.9, 1.8, 5))
    return fn
def notice():
    """One thick mooring post with a board and a little hat of reed."""
    m = Model('notice-post'); m.loft([(0, .12, 0, .17), (0, .12, 2.3, .14)], 'alderbark', n=8, capt='rings'); m.box((1.35, .08, 1.05), 'boards', (0, -.06, 1.42)); m.box((.72, .02, .92), 'notices', (-.27, -.112, 1.42), faces='y', full=True); m.box((.46, .02, .66), 'pages', (.38, -.112, 1.48), faces='y', full=True); [m.beam((-.74, -.05, z), (.74, -.05, z), .12, .10) for z in (.88, 1.97)]; m.gable(0, .02, 2.12, 1.6, .5, .36, 'thatch', over=.16, thick=.09, sag=.02, rows=1, ridge='ropewood', gwall='planks')
    [m.loft([(0, .12, z, .18), (0, .12, z + .05, .20), (0, .12, z + .1, .18)], 'rope', n=8, caps=(False, False)) for z in (.5, .6)]; lantern(m, .86, -.1, 1.95, .9, True); m.beam((.7, -.05, 1.97), (.92, -.08, 1.99), .04, .04, 'irondark'); return done(m, footprint=[1.6, .6], light=warm(.86, -.3, 1.7, 4))
def stash(): m = town.stash(); return info(m)
def bench_(): m = town.bench_(); return info(m)
def string():
    """Two poles 7 m apart with a rope of seven lanterns, green and warm in turn, and small flags."""
    m = Model('lantern-string'); X = 3.5; f = lambda t: V(-X + 2 * X * t, 0, 3.6 - .85 * math.sin(math.pi * t))
    for s in (-1, 1): m.loft([(s * X, 0, 0, .13), (s * X, 0, 3.75, .085)], 'alderbark', n=7, capt='rings'); coil(m, s * X, 0, 3.45, .11, 2); coil(m, s * X, 0, 0, .18, 2)
    m.tube([f(i / 14) for i in range(15)], .016, 'rope', n=3)
    for i in range(1, 8):
        with swapped(lantern='lantern' if i % 2 == 0 else 'lanternwarm'): lantern(m, f(i / 8)[0], 0, f(i / 8)[2] + .01, .85, True)
    for i in range(8): p, q = f((i + .32) / 8), f((i + .68) / 8); hang(m, [[p, q], [p * .5 + q * .5 + V(-.02, .03, -.30), p * .5 + q * .5 + V(.02, .03, -.30)]], ('c_teal', 'c_ochre', 'c_rust')[i % 3])
    return done(m, footprint=[7.3, .4], blocks=[[-3.7, -.2, -3.3, .2], [3.3, -.2, 3.7, .2]], light=warm(0, 0, 2.4, 9))
def eelrack(): m = Model('eel-rack'); rack(m, 2.4); fishline(m, (-1.15, -.02, 1.80), (1.15, -.02, 1.80), 8, 'eels', .85); m.loft([(.5, -.6, 0, .24), (.5, -.6, .22, .30)], 'ropewood', n=9, capt='eels'); m.loft([(-.5, 0, 0, .34), (-.5, 0, .14, .40), (-.5, 0, .14, .30)], 'irondark', n=10, capt='coal'); return done(m, footprint=[2.8, 1.0], light=warm(-.5, -.1, .4, 3, '#ff9a48'))
def netdrying():
    """A net hung between two tall poles, mended by somebody who left a stool."""
    m = Model('net-drying'); X = 2.0
    for s in (-1, 1): m.loft([(s * X, 0, 0, .09), (s * X, 0, 2.7, .065)], 'alderbark', n=6, capt='rings'); m.beam((s * X, 0, 1.3), (s * (X + .7), .0, 0), .06, .06, 'woodgrey')
    rope(m, (-X, 0, 2.5), (X, 0, 2.5), .18, .02, 6); f = lambda x, t: (x * (1 - .10 * t), -.05 - .30 * math.sin(t * 1.5) + .06 * math.sin(x * 4 + t * 3), 2.5 - .18 * math.cos(x / X * math.pi / 2) - 2.15 * t * (1 - .10 * abs(math.sin(x * 2)))); [hang(m, [[f(x, t) for x in np.linspace(a, b, 4)] for t in (0, .33, .66, 1)], 'net') for a, b in ((-1.8, 0), (0, 1.8))]; [m.ball((x, -.42, .30), .07, 'bulrush', n=6, rows=2) for x in (-1.4, -.8, -.2, .5, 1.1, 1.5)]
    m.loft([(.7, -.95, .36, .19), (.7, -.95, .42, .19)], 'wood', n=8, capt='rings'); [m.beam((.7 + math.cos(a) * .18, -.95 + math.sin(a) * .18, 0), (.7 + math.cos(a) * .1, -.95 + math.sin(a) * .1, .38), .045, .045, 'wood') for a in (0, 2.1, 4.2)]; return done(m, footprint=[4.2, 1.0], blocks=[[-2.1, -.5, 2.1, .2]])
def barrels(): m = town.barrels(); return info(m)
def crates(): m = town.crates(); return info(m)
def baskets(): m = Model('basket-pile'); [eelbasket(m, *q) for q in (((-.75, .25, .28), (.55, .30, .22)), ((.70, -.22, .28), (-.6, -.25, .22)), ((-.62, .02, .68), (.66, .04, .60)))]; m.loft([(.95, .35, 0, .26), (.95, .35, .30, .34)], 'ropewood', n=10, capt='fish'); m.loft([(-1.0, -.45, 0, .22), (-1.0, -.45, .26, .28)], 'ropewood', n=10, capt='cabbage'); return done(m, footprint=[2.3, 1.1])
def flowertub(m, x, y, z): m.loft([(x, y, z, .28), (x, y, z + .42, .36)], 'staves', n=10, capt='mud'); [lump(m, (x + math.cos(a) * .17, y + math.sin(a) * .17, z + .52), .19, t, 6, 1, .25, (1, 1, .85), tufts=6, leaf=.8, droop=-.5, size=.8) for a, t in ((0, 'heather'), (2.1, 'leaf_rust'), (4.2, 'leaf_moss'))]
def tub(): m = Model('flower-tub'); flowertub(m, 0, 0, 0); blades(m, (0, 0), .12, .95, 6, 'sedge', .035); return done(m, footprint=[.8, .8])
def signpost(kind):
    def fn():
        m = Model('sign-' + kind); m.loft([(0, 0, 0, .15), (0, 0, 2.75, .11), (0, 0, 2.85, .07)], 'alderbark', n=8, capt='rings'); coil(m, 0, 0, .9, .15, 2); m.beam((-.15, 0, 2.55), (1.12, 0, 2.60), .09, .10, 'wood'); m.beam((.08, 0, 2.05), (.5, 0, 2.52), .06, .07, 'wood'); [m.box((.016, .016, .2), 'irondark', (.60 + s * .32, 0, 2.47), faces='xXyY') for s in (-1, 1)]
        with m.at((.60, 0, 1.98)): m.box((.90, .08, .80), 'sign_' + kind, faces='xXyYzZ', tiles=dict(x='beam', X='beam', z='beam', Z='beam'), full=True); [m.box((.98, .12, .07), 'beam', (0, 0, h)) for h in (-.43, .43)]
        with glass_green(): lantern(m, -.12, -.20, 2.5, .8, True)
        return done(m, footprint=[.4, .4])
    return fn
def ferrybell():
    """Ring it and the barge comes: a bell in a frame of two bent posts."""
    m = Model('ferry-bell'); [m.tube([(s * .62, 0, 0), (s * .60, 0, 1.3), (s * .46, 0, 2.1)], [.10, .09, .08], 'alderbark', n=7) for s in (-1, 1)]; m.beam((-.72, 0, 2.12), (.72, 0, 2.12), .14, .16, 'beam'); m.loft([(0, 0, 1.38, .30), (0, 0, 1.45, .33), (0, 0, 1.68, .24), (0, 0, 1.92, .18), (0, 0, 2.02, .07)], 'bronze', n=12, caps=(True, True), capt='void', wrap=2); m.loft([(0, 0, 1.27, .05), (0, 0, 1.44, .035)], 'irondark', n=6); rope(m, (0, -.02, 1.32), (.06, -.05, .62), .0, .022, 2); m.ball((.06, -.05, .60), .05, 'rope', n=6, rows=2)
    m.gable(0, 0, 2.2, 1.5, .55, .34, 'thatch', over=.12, thick=.09, sag=.0, rows=1, ridge='ropewood', gwall='planks'); m.block((.52, .06, .40), 'wavestone', (0, -.10, .30), .02, side='wood'); m.beam((-.6, 0, .48), (.6, 0, .48), .08, .10, 'wood'); return done(m, footprint=[1.5, .5])

def reed(fn):
    """Every piece is built with warm lantern glass."""
    def go():
        with swapped(lantern='lanternwarm'): return fn()
    return go
P = {'house-1': house1, 'house-2': house2, 'house-3': house3, 'house-4': house4, 'house-5': house5, 'tavern': tavern, 'smokehouse': smokehouse, 'smithy': smithy, 'chapel': chapel, 'jetty': jetty_, 'boardwalk-square': square, 'boardwalk-corner': cornertile, 'rail': rail, 'rail-post-lantern': raillamp, 'gate': gate, 'barge': barge, 'rowboat-tied': rowboat,
     'stall-1': stall(1), 'stall-2': stall(2), 'raft-shop': raftshop, 'notice-post': notice, 'stash-trunk': stash, 'bench': bench_, 'lantern-string': string, 'eel-rack': eelrack, 'net-drying': netdrying, 'barrels': barrels, 'crates': crates, 'basket-pile': baskets, 'flower-tub': tub, **{f'sign-{k}': signpost(k) for k in ('smith', 'merchant', 'mercenary')}, 'ferry-bell': ferrybell}
PACK = {'reed-' + k: reed(f) for k, f in P.items()}
