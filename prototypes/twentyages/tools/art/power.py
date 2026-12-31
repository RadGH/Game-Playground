"""Late buildings that used to borrow another model: power plants, hospital, missile silo, black hole device; the bomb, the missile, and a piece of road."""
import math
from kitmath import V, norm, rx, ry, rz
from kit import Model, circle
from gear import *
from buildings import *
from people import B, side, HANDR, HANDL
from places import crystal

def slab(m, r=1.95, z=.16, tile='concrete'):
    """A concrete base with cut corners, joints and a dark foot."""
    m.loft([(0, 0, 0, r, r), (0, 0, z, r * .985, r * .985)], tile, n=4, sq=40, caps=(False, False)); k = 2; s = r * .985
    for i in range(k):
        for j in range(k): x, y = -s + i * s, -s + j * s; m.sheet([(x, y, z), (x + s, y, z), (x + s, y + s, z), (x, y + s, z)], tile)
def stack(m, x, y, h, r=.34, tile='brick', bands=('hazard',), n=8, smoke=True, z0=0):
    m.loft([(x, y, z0, r * 1.35), (x, y, z0 + .35, r * 1.2)], 'concrete', n=n); m.loft([(x, y, z0 + .35, r * 1.12), (x, y, h * .55, r * .92)], tile, n=n, caps=(False, False)); m.loft([(x, y, h * .55, r * .92), (x, y, h, r * .78)], tile, n=n, caps=(False, False))
    m.loft([(x, y, h - .10, r * .95), (x, y, h + .06, r * .95)], 'irondark', n=n, capt='coal')
    for i, b in enumerate(bands): z = h - .55 - .55 * i; m.loft([(x, y, z, r * .90), (x, y, z + .28, r * .865)], b, n=n, caps=(False, False), wrap=3)
def pipe(m, pts, r=.10, tile='iron', ring='irondark'):
    m.tube(pts, r, tile, n=6)
    for p, q in ((pts[0], pts[1]), (pts[-1], pts[-2])): p, q = V(*p), V(*q); d = norm(q - p); m.tube([p, p + d * .10], r * 1.45, ring, n=6)
def pylon(m, x, y, h=2.2, turn=0):
    """A steel mast with insulators."""
    with m.at((x, y, 0), rz(turn)):
        m.beam((-.16, 0, 0), (-.03, 0, h), .07, tile='irondark'); m.beam((.16, 0, 0), (.03, 0, h), .07, tile='irondark'); m.beam((-.42, 0, h * .86), (.42, 0, h * .86), .07, tile='irondark')
        for i in range(2): z = h * (.25 + .28 * i); m.beam((-.13, 0, z), (.10, 0, z + .4), .04, tile='iron')
        for s in (-1, 1): m.loft([(s * .36, 0, h * .86, .05), (s * .36, 0, h * .86 + .08, .09), (s * .36, 0, h * .86 + .16, .05), (s * .36, 0, h * .86 + .24, .08), (s * .36, 0, h * .86 + .32, 0)], 'water', n=6)
def lamp(m, x, y, z=0, h=1.1, tile='p_red'): m.beam((x, y, z), (x, y, z + h), .06, tile='irondark'); m.ball((x, y, z + h + .05), .08, tile, n=6, rows=1)
def hall(m, x0, x1, y0, y1, z0, h, tile, roof='t_plate', trim='irondark', over=.07):
    """A flat-roofed hall: walls, corner posts, and a team coloured roof with a raised rim."""
    m.walls(x0, x1, y0, y1, z0, h, tile); corners(m, x0, x1, y0, y1, z0, h, .16, trim); cx, cy, w, d = (x0 + x1) / 2, (y0 + y1) / 2, x1 - x0 + over * 2, y1 - y0 + over * 2
    m.box((w, d, .16), trim, (cx, cy, h + .08), full=True); m.box((w - .22, d - .22, .10), roof, (cx, cy, h + .19), top=roof, taper=(.96, .96), full=True)
def sign(m, x, y, z, face, tile, r=.28, rim='white'):
    with facing(m, x, y, z, face): m.plate(circle(r, 10), .07, rim); m.plate(circle(r * .80, 10), .11, tile, edge='')
def warning(m, x, y, z, face='y', k=.30):
    with facing(m, x, y, z, face): m.plate([(-k, -k * .8), (k, -k * .8), (0, k)], .05, 'irondark'); m.plate([(-k * .72, -k * .62), (k * .72, -k * .62), (0, k * .66)], .08, 'glowyellow', edge=''); m.box((k * .16, .03, k * .55), 'void', (0, -.09, -.02 * k), faces='yxX')
def cross(m, x, y, z, face='y', k=.34, tile='glowgreen'):
    with facing(m, x, y, z, face): m.plate(circle(k * 1.35, 12), .08, 'white'); m.box((k * .52, .06, k * 1.7), tile, (0, -.10, 0), faces='yxXzZ'); m.box((k * 1.7, .06, k * .52), tile, (0, -.105, 0), faces='yxXzZ')

def small_power():
    m = Model('small-power-plant'); ground(m, 1.98, 'dirt', 8, .04, sq=9); x0, x1, y0, y1 = -1.75, .45, -.35, 1.65
    m.walls(x0, x1, y0, y1, 0, 1.95, 'brick'); corners(m, x0, x1, y0, y1, 0, 1.95, .20, 'beam'); m.gable((x0 + x1) / 2, .65, 1.95, 2.2, 2.0, 1.05, 'troof', over=.22, thick=.17, sag=.07, gwall='brick', rows=2)
    door(m, -1.15, -.38, .03, w=.80, h=1.42, tile='doorstrong', step='small'); window(m, -.20, -.38, 1.10, w=.55, h=.62); window(m, -1.78, .65, 1.15, 'x', .7, .65); hanging(m, -.35, 1.70, 1.85, 'Y', .8, 1.25)
    # the boiler, lying on two cradles, with a fire door
    m.loft([(.62, .62, .82, .10), (.62, .62, .82, .52), (.86, .62, .82, .58), (1.62, .62, .82, .58), (1.80, .62, .82, .48), (1.80, .62, .82, 0)], 'redmetal', n=10, auto=True, caps=(False, False)); [m.loft([(x, .62, .82, .61), (x + .09, .62, .82, .61)], 'gold', n=10, auto=True) for x in (.90, 1.45)]; [m.box((.20, 1.05, .40), 'rock', (x, .62, .20)) for x in (.85, 1.55)]
    stack(m, 1.30, .85, 3.55, .22, 'irondark', ('t_plate',), n=7, z0=1.2); pipe(m, [(.42, .45, 1.55), (.80, .45, 1.62), (.80, .45, 1.30)], .08, 'bronze')
    # the flywheel and its coil
    with m.at((.62, -.98, .78)):
        c = [(math.cos(a) * .58, 0, math.sin(a) * .58) for a in (k * math.pi / 6 for k in range(13))]
        for a, b in zip(c, c[1:]): m.beam(a, b, .13, .13, 'iron', caps=False, up=(0, 1, 0))
        for k in range(3): a = k * math.pi / 3; m.beam((math.cos(a) * .55, 0, math.sin(a) * .55), (-math.cos(a) * .55, 0, -math.sin(a) * .55), .08, .06, 't_plain', up=(0, 1, 0))
        m.loft([(0, -.16, 0, .13), (0, .16, 0, .13)], 'gold', n=7, auto=True)
    for s in (-.26, .26): m.box((.18, .16, .80), 'beam', (.62, -.98 + s, .40), taper=(.7, 1))
    m.loft([(1.42, -1.0, 0, .30), (1.42, -1.0, .16, .28)], 'irondark', n=8); m.loft([(1.42, -1.0, .16, .22), (1.42, -1.0, 1.05, .22)], 'bronze', n=8, caps=(False, False)); m.loft([(1.42, -1.0, 1.05, .27), (1.42, -1.0, 1.15, .27)], 'irondark', n=8); m.ball((1.42, -1.0, 1.36), .20, 'glowyellow', n=8, rows=2)
    m.ball((-1.35, -1.35, .06), (.36, .28, .26), 'coal', n=7, rows=1); barrel(m, -.62, -1.40, r=.22, h=.56); flag(m, 1.82, 1.80, 0, 2.6, .85, fh=.55, turn=200); return m

def coal_power():
    m = Model('coal-power-plant'); slab(m, 1.95, .12); hall(m, -1.75, .75, -.25, 1.70, .12, 2.15, 'brick'); hall(m, -1.75, -.55, .10, 1.55, 2.3, 3.05, 'brick')
    for x, y, h in ((1.32, 1.35, 5.1), (1.32, .35, 4.7)): stack(m, x, y, h, .36, 'brick', ('hazard', 't_plate'), z0=.1)
    [window(m, x, -.28, 1.45, w=.42, h=.85, sill='concrete') for x in (-.45, .15)]; door(m, -1.18, -.28, .12, w=.85, h=1.45, tile='doorstrong', frame='irondark', step=False); [window(m, -1.78, y, 1.40, 'x', .5, .9, sill='concrete') for y in (.35, 1.10)]; hanging(m, -.45, 1.74, 2.1, 'Y', .9, 1.4)
    pipe(m, [(.72, .35, 1.75), (1.15, .35, 1.75)], .13); pipe(m, [(.72, 1.35, 1.75), (1.15, 1.35, 1.75)], .13)
    # coal goes up the belt into the hall
    m.ball((1.25, -1.35, .10), (.62, .48, .55), 'coal', n=8, rows=2); m.beam((1.05, -1.20, .45), (.20, -.35, 2.05), .40, .10, 'l_dark'); [m.beam((1.05 + s * .17, -1.20 + s * .17, .52), (.20 + s * .17, -.35 + s * .17, 2.12), .06, .14, 'irondark') for s in (-1, 1)]; [m.beam((.62 + d, -.77 + d, .1), (.62, -.77, 1.25), .08, tile='irondark') for d in (-.18, .18)]
    warning(m, -.15, -.30, .62, 'y', .22); lamp(m, -1.80, -1.75, .1, 1.3, 'glowyellow'); lamp(m, .10, -1.78, .1, 1.3, 'glowyellow'); crate(m, -1.10, -1.35, .12, .50, 12); barrel(m, -.45, -1.40, .12, .22, .56); return m

def tower_cooling(m, x, y, r, h):
    R = [(0, 1.0), (.30, .80), (.62, .64), (.84, .66), (1.0, .74)]
    for (a, k), (b, q) in zip(R, R[1:]): m.loft([(x, y, .12 + a * h, r * k), (x, y, .12 + b * h, r * q)], 'concrete', n=12, caps=(False, False), wrap=4)
    m.loft([(x, y, .12 + h * .965, r * .755), (x, y, .12 + h * 1.01, r * .775)], 't_plate', n=12, caps=(True, False)); m.loft([(x, y, .12 + h * 1.0, r * .757), (x, y, .12 + h * 1.05, r * .52), (x, y, .12 + h * 1.08, 0)], 'white', n=12, caps=(False, False)); m.loft([(x, y, .10, r * 1.06), (x, y, .34, r * .985)], 'irondark', n=12, caps=(False, True))
def nuclear_power():
    m = Model('nuclear-power-plant'); slab(m); tower_cooling(m, -.95, .95, .92, 3.7); tower_cooling(m, .98, 1.02, .86, 3.3)
    # the reactor under its dome
    X, Y = -.90, -.90; m.loft([(X, Y, .14, .84), (X, Y, 1.05, .80)], 'concrete', n=10, caps=(False, False), wrap=3); m.loft([(X, Y, 1.0, .86), (X, Y, 1.14, .86)], 'hazard', n=10, wrap=6); m.loft([(X, Y, 1.14, .78), (X, Y, 1.50, .66), (X, Y, 1.76, .40), (X, Y, 1.86, 0)], 't_plate', n=10, caps=(False, False)); m.loft([(X, Y, 1.80, .09), (X, Y, 2.0, .09)], 'irondark', n=6); m.ball((X, Y, 2.08), .10, 'glowgreen', n=6, rows=1)
    for k in range(3):
        a = math.radians(-90 + 45 * (k - 1)); x, y = X + math.cos(a) * .80, Y + math.sin(a) * .80
        with m.at((x, y, .62), rz(math.degrees(a) + 90)): m.box((.34, .08, .46), 'glowgreen', faces='yxXZz'); m.box((.44, .05, .56), 'irondark', (0, .02, 0), faces='yxXZz')
    hall(m, .20, 1.70, -1.45, -.35, .14, 1.35, 'concrete'); [window(m, x, -1.48, .85, w=.34, h=.42, sill='irondark') for x in (.95, 1.40)]; door(m, .52, -1.48, .14, w=.55, h=.98, tile='doorstrong', frame='irondark', step=False); sign(m, 1.74, -.90, .80, 'X', 't_shield', .30, 'gold')
    pipe(m, [(-.12, -.80, .72), (.24, -.80, .72)], .13); pipe(m, [(-.90, -.20, .62), (-.90, .20, .62)], .14, 't_plate'); pipe(m, [(.95, -.38, .62), (.95, .22, .62)], .12, 't_plate'); warning(m, 1.78, -1.80, .75, 'y', .24); m.beam((1.78, -1.78, .1), (1.78, -1.78, .70), .06, tile='irondark'); lamp(m, -1.80, -1.80, .1, .9, 'p_red'); flag(m, 0, .05, .1, 2.6, .85, fh=.55, turn=-20); return m

def solar_power():
    m = Model('solar-power-plant'); slab(m, 1.95, .10)
    for i in range(3):
        for j in range(2):
            x, y = -1.30 + 1.02 * i, -.95 + 1.25 * j
            if i == 2 and j == 1: continue
            m.beam((x, y + .10, .1), (x, y + .10, .85), .11, tile='irondark')
            with m.at((x, y + .06, .92), rx(33)): m.box((.96, 1.12, .07), 't_plate', full=True); m.sheet([(-.43, -.51, .05), (.43, -.51, .05), (.43, .51, .05), (-.43, .51, .05)], 'solar')
    # control house with a storage bank and a big tracking dish
    hall(m, .52, 1.75, .70, 1.72, .10, 1.45, 'white'); door(m, .85, .67, .10, w=.46, h=.98, tile='doorstrong', frame='irondark', step=False); window(m, 1.38, .67, .92, w=.42, h=.42, sill='irondark'); hanging(m, 1.12, 1.76, 1.4, 'Y', .7, .95)
    m.loft([(1.14, 1.20, 1.60, .10), (1.14, 1.20, 2.15, .07)], 'irondark', n=6)
    with m.at((1.14, 1.20, 2.25), rx(38)): m.loft([(0, 0, 0, .12), (0, 0, .10, .42), (0, 0, .24, .66)], 't_plate', n=10, caps=(True, False)); m.loft([(0, 0, .22, .60), (0, 0, .235, .60)], 'solar', n=10, caps=(False, True)); m.beam((0, 0, .2), (0, 0, .62), .04, tile='iron'); m.ball((0, 0, .66), .09, 'glowyellow', n=6, rows=1)
    for i in range(3): m.box((.24, .38, .52), 'irondark', (1.02 + .32 * i, -1.55, .36), top='iron'); m.box((.10, .02, .10), 'glowgreen', (1.02 + .32 * i, -1.75, .46), faces='y')
    pipe(m, [(1.35, -1.32, .22), (1.35, .20, .22), (1.35, .68, .22)], .05, 'bronze'); pylon(m, 1.70, -.35, 1.9, 60); flag(m, -1.82, 1.82, .1, 2.3, .85, fh=.55, turn=-20); return m

def fusion():
    m = Model('fusion-reactor'); slab(m); n = 12; R = 1.12; Z = 1.05
    m.loft([(0, 0, .14, 1.75), (0, 0, .42, 1.62)], 'platedark', n=12, wrap=4, capt='irondark'); m.loft([(0, 0, .40, 1.64), (0, 0, .48, 1.62)], 'hazard', n=12, wrap=8, caps=(False, True), capt='irondark')
    P = [V(math.cos(2 * math.pi * k / n) * R, math.sin(2 * math.pi * k / n) * R, Z) for k in range(n)]
    for k in range(n):                                             # the ring: every other piece is a coil, the gaps glow
        a, b = P[k], P[(k + 1) % n]; d = b - a
        m.tube([a + d * .02, b - d * .02], .36, 't_plate', n=8, caps=(False, False)) if k % 2 == 0 else m.tube([a, b], .30, 'magic', n=8, caps=(False, False))
        if k % 2 == 0: [m.tube([a + d * t, a + d * (t + .16)], .43, 'gold', n=8) for t in (.02, .82)]
        if k % 2 == 0: c = (a + b) / 2; m.beam((c[0] * 1.02, c[1] * 1.02, .44), (c[0], c[1], .80), .26, .30, 'irondark')
    m.loft([(0, 0, .44, .52), (0, 0, .75, .40)], 'irondark', n=8); m.loft([(0, 0, .75, .30), (0, 0, 2.35, .30)], 'water', n=8, caps=(False, False)); [m.loft([(0, 0, z, .40), (0, 0, z + .12, .40)], 'gold', n=8) for z in (.95, 1.45, 1.95)]
    m.loft([(0, 0, 2.30, .46), (0, 0, 2.55, .50), (0, 0, 2.80, .30)], 't_plate', n=8); m.ball((0, 0, 3.08), .27, 'magic', n=8, rows=3)
    for k in range(4): a = math.pi / 4 + k * math.pi / 2; c, s = math.cos(a), math.sin(a); m.tube([(c * 2.25, s * 2.25, .15), (c * 2.05, s * 2.05, 1.7), (c * 1.35, s * 1.35, 2.75), (c * .42, s * .42, 2.62)], [.17, .15, .12, .08], 'platedark', n=5); m.ball((c * 2.05, s * 2.05, 1.75), .15, 'p_red', n=6, rows=1); hanging(m, c * 1.98, s * 1.98, 1.45, 'y', .42, .75, pole=False) if s < 0 else None
    door(m, 0, -1.72, .14, w=.66, h=.55, tile='doorstrong', frame='irondark', step=False); return m

def hospital():
    m = Model('hospital'); m.box((3.92, 3.92, .14), 'concrete', (0, 0, .07), faces='xXyYZ', top='paving', full=True); x0, x1, y0, y1 = -1.70, 1.70, -.30, 1.70
    m.walls(x0, x1, y0, y1, .14, 2.45, 'plaster'); corners(m, x0, x1, y0, y1, .14, 2.45, .18, 'white'); ring_beam(m, x0, x1, y0, y1, 1.30, .14, .12, 't_plate') ; m.gable(0, .70, 2.45, 3.4, 2.0, 1.10, 'troof', over=.18, thick=.16, sag=.03, gwall='plaster', rows=2, ends='white', ridge='white')
    # the entrance wing stands forward, with the green cross on its gable
    m.walls(-.68, .68, -1.0, -.25, .14, 2.65, 'plaster', 'yxX'); m.gable(0, -.35, 2.65, 1.5, 1.36, .85, 'troof', axis='y', over=.16, thick=.14, sag=.02, gwall='plaster', rows=1, ends='white', ridge='white'); cross(m, 0, -1.04, 2.45, 'y', .32)
    door(m, 0, -1.03, .14, w=.90, h=1.25, tile='doorstrong', frame='white', step=False, double=True); m.box((1.55, .62, .10), 't_plate', (0, -1.30, 1.66)); [m.beam((s * .68, -1.54, .14), (s * .68, -1.54, 1.62), .09, tile='white') for s in (-1, 1)]
    for s in (-1, 1): [window(m, s * 1.20, -.33, z, w=.44, h=.62, sill='white') for z in (.86, 1.90)]; [window(m, s * 1.73, y, z, 'X' if s > 0 else 'x', .44, .62, sill='white') for y in (.25, 1.15) for z in (.86, 1.90)]
    [window(m, x, 1.73, 1.90, 'Y', .44, .62, sill='white') for x in (-1.1, 1.1)]; cross(m, 0, 1.74, 1.75, 'Y', .30)
    # beds of herbs, a bench, a stretcher
    for s in (-1, 1): m.box((.85, .40, .20), 'wood', (s * 1.32, -.75, .22), top='leaf_lime'); [m.ball((s * 1.32 + d, -.75, .38), .10, t, n=5, rows=1) for d, t in ((-.25, 'p_red'), (0, 'white'), (.25, 'p_yellow'))]
    m.box((.42, 1.15, .07), 'c_white', (-1.35, -1.42, .52), full=True); m.box((.30, .24, .09), 't_plain', (-1.35, -1.05, .59)); [m.beam((-1.35 + s * .21, -2.0 + .02, .48), (-1.35 + s * .21, -.82, .48), .05, tile='wood') for s in (-1, 1)]; [m.beam((-1.35 + s * .18, y, .14), (-1.35 + s * .18, y, .48), .05, tile='irondark') for s in (-1, 1) for y in (-1.85, -1.0)]
    lamp(m, 1.75, -1.75, .1, 1.3, 'glowyellow'); flag(m, 1.05, -1.75, .1, 2.4, .85, fh=.55, turn=200); return m

def rocket(m, r=.36, h=2.6, z=0, n=10, fins=True, body='white'):
    m.loft([(0, 0, z, r * .62), (0, 0, z + .12, r * .80)], 'irondark', n=n); m.loft([(0, 0, z + .12, r), (0, 0, z + h * .34, r)], 't_plate', n=n, caps=(True, False), wrap=2); m.loft([(0, 0, z + h * .34, r), (0, 0, z + h * .68, r)], body, n=n, caps=(False, False), wrap=2); m.loft([(0, 0, z + h * .60, r * 1.02), (0, 0, z + h * .68, r * 1.02)], 'hazard', n=n, caps=(False, False), wrap=5)
    m.loft([(0, 0, z + h * .68, r), (0, 0, z + h * .84, r * .78), (0, 0, z + h * .95, r * .38), (0, 0, z + h, 0)], 'p_red', n=n, caps=(False, False))
    if fins:
        for k in range(4):
            with m.at((0, 0, z), rz(45 + 90 * k)): m.box((.06, r * .9, h * .24), 't_plate', (0, -r * 1.35, h * .12 + .02), shear=(0, r * .55), taper=(1, .45))
def missile_silo():
    m = Model('missile-silo'); slab(m); X, Y = -.30, .30
    m.loft([(X, Y, .14, 1.50), (X, Y, .62, 1.38)], 'concrete', n=12, wrap=4, caps=(False, False)); m.loft([(X, Y, .60, 1.40), (X, Y, .72, 1.40)], 'hazard', n=12, wrap=10, caps=(False, False))
    n = 12; O = [(X + math.cos(a) * 1.40, Y + math.sin(a) * 1.40, .72) for a in (2 * math.pi * k / n for k in range(n))]; I = [(X + (p[0] - X) * .66, Y + (p[1] - Y) * .66, .72) for p in O]; J = [(p[0], p[1], .16) for p in I]
    for k in range(n): q = (k + 1) % n; m.sheet([O[k], O[q], I[q], I[k]], 'platedark'); m.sheet([J[q], J[k], I[k], I[q]], 'irondark')
    m.loft([(X, Y, .15, .92), (X, Y, .17, .92)], 'void', n=12, caps=(False, True))
    with m.at((X, Y, .18)): rocket(m, .46, 3.1)
    for s in (-1, 1):                                              # two halves of the lid, swung open
        with m.at((X + s * 1.02, Y, .78), ry(s * 62)):
            H = [(math.cos(a) * .95, math.sin(a) * .95) for a in (math.radians(-90 + 30 * k) for k in range(7))]; H = [(s * x, y) for x, y in H][::s]; H = [(x, y) for x, y in H]
            top, bot = [(x, y, .14) for x, y in H], [(x, y, 0) for x, y in H]; c1, c0 = (0, 0, .14), (0, 0, 0)
            for a in range(6): m.face([m.pt(top[a]), m.pt(top[a + 1]), m.pt(c1)], [m.uvp('t_plate', .5 + top[a][0] / 2, .5 + top[a][1] / 2), m.uvp('t_plate', .5 + top[a + 1][0] / 2, .5 + top[a + 1][1] / 2), m.uvp('t_plate', .5, .5)]); m.face([m.pt(bot[a + 1]), m.pt(bot[a]), m.pt(c0)], [m.uvp('irondark', .5 + bot[a + 1][0] / 2, .5 + bot[a + 1][1] / 2), m.uvp('irondark', .5 + bot[a][0] / 2, .5 + bot[a][1] / 2), m.uvp('irondark', .5, .5)]); m.sheet([bot[a], bot[a + 1], top[a + 1], top[a]], 'hazard')
            m.sheet([bot[6], bot[0], top[0], top[6]], 'irondark')
    hall(m, .72, 1.78, -1.75, -.95, .14, 1.20, 'concrete'); door(m, 1.02, -1.78, .14, w=.44, h=.85, tile='doorstrong', frame='irondark', step=False); m.box((.46, .06, .22), 'glowgreen', (1.48, -1.78, .85), faces='yxXzZ')
    m.beam((1.45, -1.30, 1.3), (1.45, -1.30, 1.85), .08, tile='irondark')
    with m.at((1.45, -1.30, 1.95), rz(-25) @ rx(50)): m.loft([(0, 0, 0, .10), (0, 0, .08, .32), (0, 0, .20, .46)], 'white', n=9, caps=(True, False)); m.loft([(0, 0, .17, .41), (0, 0, .185, .41)], 'iron', n=9, caps=(False, True)); m.beam((0, 0, .15), (0, 0, .45), .04, tile='irondark'); m.ball((0, 0, .47), .06, 'p_red', n=5, rows=1)
    warning(m, X - .75, -1.62, .62, 'y', .30); m.beam((X - .75, -1.60, .1), (X - .75, -1.60, .55), .07, tile='irondark'); [lamp(m, x, y, .1, .9) for x, y in ((-1.80, -1.80), (-1.80, 1.80), (1.80, 1.80))]; flag(m, 1.78, .10, .1, 2.5, .85, fh=.55, turn=200); return m

def black_hole():
    m = Model('black-hole-device'); m.loft([(0, 0, 0, 1.95), (0, 0, .28, 1.80)], 'platedark', n=8, sq=9, wrap=4, capt='irondark'); m.loft([(0, 0, .28, 1.42), (0, 0, .62, 1.18)], 'irondark', n=12, wrap=4, capt='platedark'); m.loft([(0, 0, .60, 1.24), (0, 0, .70, 1.22)], 'hazard', n=12, wrap=10, caps=(False, True), capt='platedark'); m.loft([(0, 0, .69, .92), (0, 0, .74, .80)], 'magic', n=12)
    Z = 2.45
    for k in range(4):                                             # four claws in team colours hold it in place
        a = math.pi / 4 + k * math.pi / 2; c, s = math.cos(a), math.sin(a); Q = [(1.50, .28), (1.92, 1.25), (1.95, 2.45), (1.62, 3.50), (1.05, 4.10)]
        for (r0, z0), (r1, z1), w0, w1, t in zip(Q, Q[1:], (.27, .24, .21, .16), (.24, .21, .16, .05), ('platedark', 't_plate', 't_plate', 'platedark')): m.tube([(c * r0, s * r0, z0), (c * r1, s * r1, z1)], [w0, w1], t, n=6)
        for r0, z0 in Q[1:4]: m.ball((c * r0, s * r0, z0), .27, 'gold', n=7, rows=1)
        m.ball((c * 1.02, s * 1.02, 4.14), .13, 'magic', n=6, rows=1); m.box((.44, .44, .34), 'irondark', (c * 1.62, s * 1.62, .40), taper=(.8, .8))
    m.ball((0, 0, Z), .62, 'void', n=12, rows=4)
    with m.at((0, 0, Z), rx(24) @ ry(-12)):                         # the disc of light falling into it
        n = 16
        for r0, r1, z, t in ((.70, 1.02, .03, 'glowyellow'), (1.02, 1.36, 0, 'fire'), (1.36, 1.62, -.03, 'magic')):
            for k in range(n):
                a, b = 2 * math.pi * k / n, 2 * math.pi * (k + 1) / n; P = [(math.cos(a) * r1, math.sin(a) * r1, z), (math.cos(b) * r1, math.sin(b) * r1, z), (math.cos(b) * r0, math.sin(b) * r0, z), (math.cos(a) * r0, math.sin(a) * r0, z)]; m.sheet(P, t); m.sheet([(x, y, zz - .02) for x, y, zz in (P[1], P[0], P[3], P[2])], t)
    for x, y, f in ((0, -1.86, 'y'), (1.86, 0, 'X'), (0, 1.86, 'Y'), (-1.86, 0, 'x')):
        with facing(m, x, y, 0, f): m.box((.95, .22, .62), 'platedark', (0, .05, .31), taper=(.9, .6)); m.box((.60, .05, .22), 'glowgreen' if f in 'yY' else 'p_red', (0, -.05, .36), faces='yxXzZ')
    return m

def bomb():
    """A bomb that walks to its target: iron ball, short legs, angry eyes, a lit fuse."""
    m = Model('bomb', 50)
    with m.on(B['chest']):
        m.ball((0, .02, 1.02), (.47, .45, .47), 'irondark', n=12, rows=4); m.loft([(0, .02, .93, .478, .458), (0, .02, 1.11, .478, .458)], 't_plate', n=12, caps=(False, False), wrap=4)
        for s in (-1, 1): m.loft([(s * .145, -.385, 1.20, .115, .115), (s * .150, -.455, 1.205, .085, .085)], 'white', n=8, auto=True); m.loft([(s * .140, -.44, 1.19, .045), (s * .140, -.475, 1.19, .035)], 'void', n=6, auto=True); m.beam((s * .05, -.47, 1.27), (s * .26, -.42, 1.36), .07, .08, 'irondark', up=(0, -1, 0))
        with m.at((0, -.385, .82), rx(-24)): m.box((.34, .06, .10), 'white', faces='yxXzZ'); [m.box((.02, .06, .10), 'void', (-.10 + .066 * i, 0, 0), faces='y') for i in range(4)]
        m.loft([(0, .02, 1.44, .17), (0, .02, 1.56, .15)], 'iron', n=8); m.tube([(0, .02, 1.55), (.03, .03, 1.70), (.12, .05, 1.80), (.22, .04, 1.79)], .035, 'rope', n=5); m.loft([(.22, .04, 1.72, .05), (.25, .04, 1.82, .12), (.27, .05, 2.02, 0)], 'fire', n=6); [m.ball((s * .47, .02, 1.02), (.05, .05, .05), 'gold', n=5, rows=1) for s in (-1, 1)]
    for s in (-1, 1):
        S = 'R' if s < 0 else 'L'; a, e, h = side('sh', s), side('el', s), side('ha', s); k, q, p = side('kn', s), side('an', s), side('hip', s)
        with m.on(B['arm' + S]): m.tube([a + V(s * .06, 0, -.10), e], [.06, .06], 'iron', n=6)
        with m.on(B['fore' + S]): m.tube([e, h], [.06, .06], 'iron', n=6); m.ball(h, (.12, .12, .13), 'l_tan', n=7, rows=2)
        with m.on(B['thigh' + S]): m.tube([p, k], [.08, .07], 'iron', n=6)
        with m.on(B['shin' + S]): m.tube([k, q], [.07, .09], 'l_brown', n=6)
        with m.on(B['foot' + S]): m.loft([(q[0], q[1] - .08, 0, .115, .20), (q[0], q[1] - .03, .17, .095, .13)], 'l_brown', n=7, sq=2.8)
    return m, 'human', 'attack'
def nuclear_missile():
    m = Model('nuclear-missile'); rocket(m, .42, 3.0, 0, 12); warning(m, 0, -.42, 1.50, 'y', .24); return m

def road():
    """A short bend of cobbled road, for the build button's picture. The roads in the game are drawn on the ground."""
    m = Model('road', 50); n = 4; C = V(-.96, -.96, 0); r0, r1 = .60, 1.62; A = [math.radians(90 * i / n) for i in range(n + 1)]; at = lambda r, a, z: (C[0] + math.cos(a) * r, C[1] + math.sin(a) * r, z)
    for i in range(n):
        a, b = A[i], A[i + 1]; m.sheet([at(r1 + .26, a, 0), at(r1 + .26, b, 0), at(r1, b, .10), at(r1, a, .10)], 'dirt'); m.sheet([at(r0 - .26, b, 0), at(r0 - .26, a, 0), at(r0, a, .10), at(r0, b, .10)], 'dirt')
        q = (r0 + r1) / 2; m.sheet([at(q, a, .16), at(r1, a, .12), at(r1, b, .12), at(q, b, .16)], 'cobble'); m.sheet([at(r0, a, .12), at(q, a, .16), at(q, b, .16), at(r0, b, .12)], 'cobble')
    for r, c in ((r1 + .06, 8), (r0 - .04, 4)):
        for i in range(c):
            a = math.radians(90 * (i + .5) / c)
            with m.at(at(r, a, .10), rz(math.degrees(a) + 90)): m.box((90 / c * math.pi / 180 * r * .90, .17, .22), 'rock', taper=(.88, .8))
    return m

LATE = {'small-power-plant': small_power, 'coal-power-plant': coal_power, 'nuclear-power-plant': nuclear_power, 'solar-power-plant': solar_power, 'fusion-reactor': fusion, 'power-plants': {'same': 'small-power-plant'}, 'hospital': hospital, 'missile-silo': missile_silo, 'black-hole-device': black_hole, 'bomb': bomb, 'nuclear-missile': nuclear_missile, 'road': road}
