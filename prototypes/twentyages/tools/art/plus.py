"""The expansion's buildings and landmarks. Fronts face -Y. No skeletons."""
import math
import numpy as np
from kitmath import V, norm, rx, ry, rz, aim
from kit import Model, circle
from gear import *
from buildings import *
from nature import lump, trunk
from places import crystal, books
from empire import tinted
from sea import flap, lantern

def ringpts(n, r, ph=0): return [(math.cos(ph + 2 * math.pi * i / n) * r, math.sin(ph + 2 * math.pi * i / n) * r) for i in range(n)]
def column(m, x, y, z0, z1, r=.16, tile='marble', cap='marble', n=7):
    m.box((r * 2.7, r * 2.7, r * .9), cap, (x, y, z0 + r * .45), faces='xXyYZ'); m.loft([(x, y, z0 + r * .9, r), (x, y, z1 - r * .9, r * .82)], tile, n=n, caps=(False, False)); m.box((r * 2.7, r * 2.7, r * .9), cap, (x, y, z1 - r * .45), taper=(1.1, 1.1), faces='xXyY')
def paved(m, r, z0, z1, tile='marble', top='paving', k=2):
    """A square step with its top laid in k x k slabs."""
    m.box((r * 2, r * 2, z1 - z0), tile, (0, 0, (z0 + z1) / 2), faces='xXyY', taper=(.985, .985)); s = r * .985
    for i in range(k):
        for j in range(k): x, y, w = -s + 2 * s * i / k, -s + 2 * s * j / k, 2 * s / k; m.sheet([(x, y, z1), (x + w, y, z1), (x + w, y + w, z1), (x, y + w, z1)], top)
def dome(m, x, y, z, r, h, tile='gold', n=12, ribs=None, wrap=4):
    R = [(0, .98), (.16, 1.06), (.38, 1.0), (.60, .80), (.80, .50), (.94, .22)]; m.loft([(x, y, z + h * a, r * b) for a, b in R] + [(x, y, z + h, 0)], tile, n=n, caps=(False, False), wrap=wrap, phase=0)
    if ribs:
        for k in range(0, n, 2): a = 2 * math.pi * k / n - math.pi / 2; P = [V(x + math.cos(a) * r * b * 1.02, y + math.sin(a) * r * b * 1.02, z + h * t) for t, b in R]; [m.beam(p, q, .10 * r ** .5, .10 * r ** .5, ribs, caps=False, up=(math.cos(a), math.sin(a), .3)) for p, q in zip(P, P[1:])]
def sun(m, x, y, z, k=.3):
    m.ball((x, y, z), (k * .42, k * .30, k * .42), 'gold', n=7, rows=1)
    for a in range(0, 180, 45):
        with m.at((x, y, z), ry(a)): m.loft([(0, 0, -k, 0), (0, 0, 0, k * .2), (0, 0, k, 0)], 'gold', n=4)
def jag(m, x, y, h, r, lean=(0, 0), tile='rock', n=5, z=0, ph=None):
    ph = m.rng.uniform(0, 6) if ph is None else ph; m.loft([(x, y, z - .02, r), (x + lean[0] * .3, y + lean[1] * .3, z + h * .38, r * .86), (x + lean[0] * .75, y + lean[1] * .75, z + h * .76, r * .46), (x + lean[0], y + lean[1], z + h, 0)], tile, n=n, caps=(False, False), phase=ph)
def planks(m, x, y, z, L=1.3, w=.5, n=3, turn=0):
    with m.at((x, y, z), rz(turn)): [m.box((L - .06 * (i % 2), w, .09), 'planks', (0, .02 * (i % 2), .05 + .105 * i), full=False) for i in range(n)]
def bones(m, x, y, turn=0, L=.7):
    with m.at((x, y, .08), rz(turn)): m.loft([(-L / 2, 0, 0, .09), (-L / 2 + .09, 0, 0, .045), (L / 2 - .09, 0, 0, .045), (L / 2, 0, 0, .09)], 'bone', n=5, auto=True)
def beastskull(m, x, y, z, k=1.0, turn=0, tilt=0):
    with m.at((x, y, z), rz(turn) @ rx(tilt), k):
        m.loft([(0, .25, .25, .20, .18), (0, .0, .27, .30, .24), (0, -.35, .20, .18, .15), (0, -.62, .14, .12, .09)], 'bone', n=8, auto=True, up=(0, 0, 1))
        for s in (-1, 1): m.ball((s * .17, -.17, .33), (.09, .09, .08), 'void', n=6, rows=1); m.tube([(s * .22, .12, .38), (s * .55, .15, .50), (s * .72, -.05, .78)], [.09, .07, 0], 'horn', n=5); [m.loft([(s * .09, y_, .10, .035), (s * .09, y_ - .02, -.06, 0)], 'bone', n=4) for y_ in (-.56, -.42)]

# ---------------------------------------------------------------- the wonder: 8 x 8 m, 14 m tall
def wonder():
    m = Model('wonder')
    for i, (r, z0, z1) in enumerate(((3.95, 0, .34), (3.55, .34, .68), (3.15, .68, 1.02))): paved(m, r, z0, z1, 'plaster', 'paving', 3)
    m.box((2.0, 1.1, .34), 'plaster', (0, -3.28, .51), faces='xXyYZ', taper=(1, .7), shear=(0, .1))
    Z0, Z1 = 1.02, 4.20
    for i in range(6):                                             # the colonnade
        q = -2.75 + 1.10 * i
        for x, y in ((q, -2.75), (q, 2.75)) + (((-2.75, q), (2.75, q)) if 0 < i < 5 else ()): column(m, x, y, Z0, Z1, .20, 'plaster', 'plaster' if 0 < i < 5 else 'gold')
    m.walls(-1.95, 1.95, -1.95, 1.95, Z0, Z1, 'plaster')
    for s, f in ((-1, 'x'), (1, 'X')): [hanging(m, s * 2.0, y, 3.95, f, .85, 2.0) for y in (-1.0, 1.0)]; window(m, s * 1.97, 0, 2.5, f, .7, 1.7, arch=True, sill='gold')
    for x in (-1.25, 1.25): hanging(m, x, -2.02, 3.95, w=.72, h=2.1); hanging(m, x, 2.02, 3.95, 'Y', .72, 2.1)
    door(m, 0, -1.97, Z0, w=1.25, h=2.3, tile='doorstrong', arch=True, frame='gold', step=False); window(m, 0, 1.97, 2.5, 'Y', .8, 1.9, arch=True, sill='gold')
    m.box((6.25, 6.25, .34), 'plaster', (0, 0, Z1 + .17), faces='xXyYZ'); m.box((6.45, 6.45, .16), 'trim', (0, 0, Z1 + .40), faces='xXyY', full=True); m.box((6.45, 6.45, .02), 'paving', (0, 0, Z1 + .48), faces='Z')
    for s, r in ((-1, 0), (1, 180)):                               # gables with a golden sun, front and back
        with m.at((0, s * 3.10, Z1 + .48), rz(r)): m.plate([(-1.9, 0), (1.9, 0), (0, 1.15)], .22, 'plaster'); m.beam((-2.05, -.02, .03), (0, -.02, 1.27), .16, .32, 'gold'); m.beam((2.05, -.02, .03), (0, -.02, 1.27), .16, .32, 'gold'); sun(m, 0, -.14, .46, .36); m.ball((0, -.04, 1.30), .17, 'gold', n=6, rows=1)
    # the drum with its lit windows
    z2 = Z1 + .48; m.loft([(0, 0, z2, 2.45), (0, 0, z2 + .45, 2.30)], 'stone', n=12, caps=(False, True), phase=0, capt='plaster'); m.loft([(0, 0, z2 + .45, 2.02), (0, 0, z2 + 1.95, 2.02)], 'plaster', n=12, caps=(False, False), phase=0); m.loft([(0, 0, z2 + 1.95, 2.02), (0, 0, z2 + 2.9, 2.02)], 'plaster', n=12, caps=(False, False), phase=0)
    for k in range(12):
        a = 30 * k + 15
        with m.at((0, 0, 0), rz(a)):
            with m.at((0, -1.98, z2 + 1.60)): m.plate([(-.25, -.85), (.25, -.85), (.25, .50), (0, .82), (-.25, .50)], .08, 'windowlit', edge='gold', back='')
        with m.at((0, 0, 0), rz(a + 15)): m.loft([(0, -2.08, z2 + .45, .13), (0, -2.08, z2 + 2.9, .11)], 'plaster', n=5, caps=(False, False))
    z3 = z2 + 2.9; m.loft([(0, 0, z3, 2.30), (0, 0, z3 + .22, 2.40)], 'plaster', n=12, phase=0); m.loft([(0, 0, z3 + .20, 2.30), (0, 0, z3 + .50, 2.22)], 't_plain', n=12, caps=(False, False), phase=0); m.loft([(0, 0, z3 + .50, 2.28), (0, 0, z3 + .62, 2.28)], 'gold', n=12, phase=0, wrap=6)
    dome(m, 0, 0, z3 + .60, 2.0, 2.45, 'gold', 12, 'plaster')
    z4 = z3 + 2.90; m.loft([(0, 0, z4, .72), (0, 0, z4 + .18, .72)], 'plaster', n=8); m.loft([(0, 0, z4 + .18, .40), (0, 0, z4 + .95, .40)], 'glowyellow', n=8, caps=(False, False)); [m.beam((x, y, z4 + .15), (x, y, z4 + 1.0), .10, tile='plaster', caps=False) for x, y in ringpts(8, .46)]
    m.loft([(0, 0, z4 + .95, .64), (0, 0, z4 + 1.08, .64)], 'gold', n=8); m.spire((0, 0), [(z4 + 1.08, .60), (z4 + 1.45, .28), (z4 + 2.15, .05)], 'troof', n=8, lip=.05); sun(m, 0, 0, z4 + 2.35, .42)
    for x in (-2.72, 2.72):                                        # four slim corner towers
        for y in (-2.72, 2.72):
            m.loft([(x, y, z2, .46), (x, y, z2 + 1.9, .40)], 'plaster', n=8, caps=(False, False)); m.loft([(x, y, z2 + 1.9, .54), (x, y, z2 + 2.06, .54)], 'gold', n=8); m.loft([(x, y, z2 + 2.06, .36), (x, y, z2 + 2.6, .36)], 'windowlit', n=8, caps=(False, False), wrap=4); m.loft([(x, y, z2 + 2.6, .50), (x, y, z2 + 2.7, .50)], 'plaster', n=8); dome(m, x, y, z2 + 2.68, .42, .72, 't_plate', 8, None, 2); m.loft([(x, y, z2 + 3.34, .06), (x, y, z2 + 3.85, 0)], 'gold', n=4)
    for s in (-1, 1): m.loft([(s * 2.35, -3.38, .34, .20), (s * 2.35, -3.38, .95, .14)], 'plaster', n=7); m.loft([(s * 2.35, -3.38, .95, .16), (s * 2.35, -3.38, 1.15, .30)], 'gold', n=8, capt='coal'); flames(m, s * 2.35, -3.38, 1.12, .24, .7)
    return m

# ---------------------------------------------------------------- town
def granary():
    m = Model('granary'); ground(m, 1.96, 'dirt', 8, .04, sq=6); x0, x1, y0, y1 = -1.70, .55, -.95, 1.45; zf = .75
    for x in (x0 + .15, (x0 + x1) / 2, x1 - .15):
        for y in (y0 + .15, (y0 + y1) / 2, y1 - .15): m.loft([(x, y, 0, .15), (x, y, .52, .11)], 'rock', n=6, caps=(False, False)); m.loft([(x, y, .50, .24), (x, y, .60, .20)], 'rock', n=7)
    m.box((x1 - x0 + .3, y1 - y0 + .3, .16), 'beam', ((x0 + x1) / 2, (y0 + y1) / 2, .68)); m.walls(x0, x1, y0, y1, zf, 2.15, 'planks'); corners(m, x0, x1, y0, y1, zf, 2.2, .2)
    m.gable((x0 + x1) / 2, (y0 + y1) / 2, 2.15, 2.4, 2.25, 1.35, 'troof', axis='y', over=.26, thick=.17, sag=-.12, gwall='planks', rows=2); xc = (x0 + x1) / 2
    door(m, xc, y0 - .02, zf, w=.95, h=1.1, double=True, step=False); window(m, xc, y0 - .04, 2.62, w=.42, h=.42, lit=False); hanging(m, x0 - .06, .25, 2.05, 'x', .55, 1.0)
    for i in range(3): m.box((.85, .22, .22 * (3 - i)), 'planks', (xc, y0 - .32 - .22 * i, .11 * (3 - i)), faces='xXyYZ')
    X, Y = 1.28, .62; [m.loft([(X + a, Y + b, 0, .09), (X + a, Y + b, .8, .08)], 'wood', n=5, caps=(False, False)) for a, b in ((-.38, -.38), (.38, -.38), (-.38, .38), (.38, .38))]       # the silo
    m.loft([(X, Y, .55, .30), (X, Y, .95, .64)], 'staves', n=10, caps=(True, False)); m.loft([(X, Y, .95, .64), (X, Y, 2.1, .66)], 'staves', n=10, caps=(False, False)); m.loft([(X, Y, 2.1, .66), (X, Y, 3.2, .64)], 'staves', n=10, caps=(False, False)); m.spire((X, Y), [(3.1, .84), (3.5, .50), (4.05, 0)], 'thatch', n=10, lip=.08); m.ball((X, Y, 4.05), .09, 'gold', n=5, rows=1)
    m.beam((.55, .62, 2.55), (.95, .62, 2.55), .22, .22, 'planks'); m.loft([(X, Y - .62, 1.05, .10), (X, Y - .78, .85, .09)], 'irondark', n=6, auto=True); m.loft([(X, Y - .92, 0, .42), (X, Y - .92, .22, .20), (X, Y - .92, .34, 0)], 'hay', n=8)
    sack(m, 1.60, -.95, .03, .22); sack(m, 1.22, -1.15, .03, .22); sack(m, 1.44, -1.02, .38, .20); hay(m, 1.35, -1.62, .03, turn=10); barrel(m, -1.68, -1.45); [m.ball((.70 + .13 * i, -1.55, .15), .12, 'p_yellow', n=5, rows=1) for i in range(2)]; return m

def bank():
    m = Model('bank'); paved(m, 1.95, 0, .22, 'marble'); m.box((3.3, 3.2, .20), 'marble', (0, .28, .32), faces='xXyYZ'); m.box((2.1, .34, .11), 'marble', (0, -1.50, .275), faces='xXyYZ')
    x0, x1, y0, y1 = -1.42, 1.42, -.55, 1.72; m.walls(x0, x1, y0, y1, .42, 2.75, 'stone'); [m.box((.26, .26, 2.33), 'plaster', (x, y, 1.58), faces='xXyY') for x in (x0, x1) for y in (y0, y1)]
    for x in (-1.32, -.60, .60, 1.32): column(m, x, -1.14, .42, 2.72, .165, 'plaster', 'gold')
    m.box((3.30, 3.20, .22), 'plaster', (0, .28, 2.84)); m.box((3.40, 3.30, .12), 'trim', (0, .28, 2.99), faces='xXyY', full=True); m.gable(0, .28, 2.98, 3.1, 3.05, .95, 'troof', axis='y', over=.12, thick=.15, sag=0, gwall='plaster', rows=1, ends='gold', ridge='trim')
    with m.at((0, -1.40, 3.42)): m.plate(circle(.36, 12), .12, 'gold'); m.plate(circle(.27, 12), .18, 'bronze', edge='gold'); m.box((.09, .05, .34), 'gold', (0, -.10, 0)); m.box((.26, .05, .08), 'gold', (0, -.10, .09)); m.box((.26, .05, .08), 'gold', (0, -.10, -.09))          # a great coin
    with m.at((0, -.58, 1.38)): m.plate(circle(.80, 14), .12, 'gold'); m.plate(circle(.68, 14), .22, 'plate', edge='irondark'); m.ball((0, -.14, 0), (.16, .08, .16), 'gold', n=8, rows=1); [m.beam((math.cos(a) * .10, -.16, math.sin(a) * .10), (math.cos(a) * .44, -.16, math.sin(a) * .44), .07, .06, 'gold') for a in (math.pi / 2 + k * 2 * math.pi / 3 for k in range(3))]; [m.ball((math.cos(a) * .56, -.11, math.sin(a) * .56), .06, 'gold', n=5, rows=1) for a in (k * math.pi / 3 for k in range(6))]      # the vault door
    for s, f in ((-1, 'x'), (1, 'X')):
        for y in (.15, 1.15):
            window(m, s * 1.43, y, 1.60, f, .46, .95, lit=True, arch=True, sill='gold'); [m.beam((s * 1.50, y + d, 1.12), (s * 1.50, y + d, 2.05), .05, tile='irondark') for d in (-.11, .11)]
    [hanging(m, s * 1.02, -.66, 2.58, w=.40, h=1.45) for s in (-1, 1)]; [window(m, x, 1.73, 1.6, 'Y', .46, .95, arch=True, sill='gold') for x in (-.7, .7)]
    for s in (-1, 1): m.box((.42, .42, .36), 'marble', (s * 1.66, -1.66, .38)); m.ball((s * 1.66, -1.66, .72), .20, 'gold', n=8, rows=2)
    return m

def school():
    m = Model('school'); ground(m, 1.96, 'cobble', 8, .05, sq=9); x0, x1, y0, y1 = -1.65, 1.35, -.45, 1.65; plinth(m, x0, x1, y0, y1, .30); m.walls(x0, x1, y0, y1, .30, 2.0, 'plaster'); frame_wall(m, x0, x1, y0, y1, .30, 2.0, (), False)
    m.gable(-.15, .60, 2.0, 3.0, 2.1, 1.30, 'troof', over=.24, thick=.16, sag=.08, gwall='plaster', rows=2); [window(m, x, y0 - .02, 1.20, w=.62, h=.85) for x in (-1.12, .88)]; [window(m, x, y1 + .02, 1.20, 'Y', .62, .85) for x in (-1.0, -.1, .8)]; window(m, x0 - .02, .6, 1.25, 'x', .62, .85); window(m, x1 + .02, .6, 1.25, 'X', .62, .85)
    # porch tower with the bell
    X, Y = -.10, -.70; m.walls(X - .52, X + .52, Y - .42, Y + .5, .05, 3.15, 'brick'); corners(m, X - .52, X + .52, Y - .42, Y + .5, .05, 3.15, .14, 'marble'); door(m, X, Y - .44, .05, w=.62, h=1.25, arch=True, frame='marble', step='small')
    with m.at((X, Y - .46, 2.25)): m.plate(circle(.30, 10), .07, 'marble'); m.plate(circle(.24, 10), .11, 'white', edge=''); m.beam((0, -.08, 0), (0, -.08, .18), .035, tile='void'); m.beam((0, -.08, 0), (.12, -.08, -.04), .035, tile='void')
    m.box((1.24, 1.12, .12), 'marble', (X, Y + .04, 3.20)); [m.box((.13, .13, 1.06), 'beam', (X + a * .48, Y + .04 + b * .42, 3.79), faces='xXyY') for a in (-1, 1) for b in (-1, 1)]; m.loft([(X, Y + .04, 3.42, .36), (X, Y + .04, 3.56, .28), (X, Y + .04, 3.96, .20), (X, Y + .04, 4.10, 0)], 'gold', n=9, caps=(True, False), capt='void'); m.ball((X, Y + .04, 3.40), .09, 'irondark', n=5, rows=1); m.beam((X - .48, Y + .04, 4.16), (X + .48, Y + .04, 4.16), .09)
    m.spire((X, Y + .04), [(4.28, .78), (4.58, .42), (5.2, 0)], 'troof', n=4, sq=9); m.ball((X, Y + .04, 5.22), .09, 'gold', n=6, rows=1)
    # the yard: a slate on an easel, a bench, books
    with m.at((1.22, -1.30, 0), rz(-18)): [m.beam((s * .42, .12, 0), (s * .30, 0, 1.35), .07) for s in (-1, 1)]; m.beam((0, .50, 0), (0, .05, 1.2), .07); m.box((.98, .07, .68), 'beam', (0, -.02, .92)); m.box((.86, .09, .56), 'coal_hide', (0, -.025, .92), faces='y'); m.beam((-.28, -.075, .84), (.20, -.075, .84), .025, .05, 'white'); m.beam((-.28, -.075, 1.02), (.30, -.075, 1.02), .025, .05, 'white')
    m.box((1.05, .30, .08), 'planks', (-1.22, -1.45, .40)); [m.box((.10, .26, .34), 'beam', (-1.22 + s * .40, -1.45, .20), faces='xXyY') for s in (-1, 1)]; books(m, -1.38, -1.45, .44, 2); m.ball((-.85, -1.45, .53), .10, 'p_red', n=6, rows=1); flag(m, 1.72, -1.72, 0, 2.5, .85, fh=.5); hanging(m, X, Y - .50, 3.10, w=.38, h=.42) ; return m

def sawblade(m, x, y, z, r=.62, teeth=12):
    with m.at((x, y, z), rz(90)):
        O = []
        for i in range(teeth): a = 2 * math.pi * i / teeth; O += [(r * math.cos(a), r * math.sin(a)), (r * .84 * math.cos(a + .36), r * .84 * math.sin(a + .36))]
        m.plate(O, .05, 'blade', edge='irondark', uvbox=((-r * 1.6, -r * 1.6), (r * 1.6, r * 1.6))); m.plate(circle(r * .28, 8), .12, 'irondark')
def sawmill():
    m = Model('sawmill'); ground(m, 1.96, 'dirt', 8, .04, sq=6); x0, x1, y0, y1 = -1.75, .95, -.10, 1.70
    for x in (x0, (x0 + x1) / 2, x1): post(m, x, y0, 0, 1.95, .19); post(m, x, y1, 0, 1.95, .19)
    m.walls(x0, x1, y0, y1, 0, 1.0, 'planks', 'Yx'); m.sheet([(x0 + .03, y0, 0), (x0 + .03, y1, 0), (x0 + .03, y1, 1.0), (x0 + .03, y0, 1.0)], 'planks'); m.sheet([(x0, y1 - .03, 0), (x1, y1 - .03, 0), (x1, y1 - .03, 1.0), (x0, y1 - .03, 1.0)], 'planks')
    ring_beam(m, x0, x1, y0, y1, 1.95, .2, .2); m.gable((x0 + x1) / 2, (y0 + y1) / 2, 2.0, x1 - x0, y1 - y0, 1.0, 'troof', over=.26, thick=.17, sag=.05, gwall='planks', rows=2)
    with m.at((-.40, -1.0, 0)):                                    # the saw bench stands out in front, blade up
        m.box((2.5, .66, .14), 'planks', (0, 0, .62), full=True); [m.beam((s * 1.08, t * .25, 0), (s * 1.08, t * .25, .6), .12) for s in (-1, 1) for t in (-1, 1)]
    with m.at((-.38, -1.0, .78), rz(90)): sawblade(m, 0, 0, .08, .86)
    log(m, (-1.72, -1.0, .88), (-.50, -1.0, .88), .20, 8); m.box((1.15, .36, .10), 'planks', (.38, -1.0, .76)); m.box((1.0, .30, .09), 'planks', (.42, -1.02, .86))
    logpile(m, 1.52, .60, L=2.1, r=.17, rows=(2, 1), axis='y'); logpile(m, -.35, .85, L=2.0, r=.16, rows=(4, 3, 2)); planks(m, 1.45, -1.25, .03, 1.15, .62, 5, 82)
    m.loft([(-1.35, -1.62, .03, .34), (-1.35, -1.62, .14, .18), (-1.35, -1.62, .22, 0)], 'hay', n=8); flag(m, x1, y0, 1.95, 1.9, .85, fh=.5); hanging(m, -.40, y0 - .26, 1.98, w=.62, h=.62, pole=False); return m

def well():
    m = Model('well'); ground(m, .97, 'cobble', 9, .04, sq=2.6); m.loft([(0, 0, 0, .66), (0, 0, .62, .60)], 'stone', n=10, caps=(False, False)); m.loft([(0, 0, .60, .68), (0, 0, .74, .68)], 'rock', n=10, caps=(True, False))
    for (xa, ya), (xb, yb) in zip(ringpts(10, .68), ringpts(10, .68)[1:] + ringpts(10, .68)[:1]): k = .66; m.sheet([(xa, ya, .74), (xb, yb, .74), (xb * k, yb * k, .74), (xa * k, ya * k, .74)], 'rock'); m.sheet([(xa * k, ya * k, .74), (xb * k, yb * k, .74), (xb * k, yb * k, .42), (xa * k, ya * k, .42)], 'cobble')
    m.loft([(0, 0, .36, .46), (0, 0, .44, .46)], 'water', n=10, caps=(False, True)); [m.beam((s * .60, 0, .60), (s * .60, 0, 1.85), .15) for s in (-1, 1)]; m.loft([(-.62, 0, 1.42, .085), (.62, 0, 1.42, .085)], 'wood', n=7, auto=True, capt='rings'); m.loft([(-.18, 0, 1.42, .13), (.18, 0, 1.42, .13)], 'rope', n=7, auto=True); m.beam((0, -.10, 1.40), (0, -.10, 1.06), .04, tile='rope', caps=False); m.loft([(0, -.10, .84, .12), (0, -.10, 1.08, .15)], 'staves', n=8, capt='water')
    m.beam((.62, 0, 1.42), (.80, 0, 1.42), .06, tile='iron'); m.beam((.80, 0, 1.45), (.80, -.05, 1.15), .06, tile='iron'); m.gable(0, 0, 1.82, 1.36, .95, .55, 'troof', over=.20, thick=.12, sag=.03, gwall='planks', rows=1); m.loft([(-.62, -.72, .03, .13), (-.62, -.72, .30, .16)], 'staves', n=7, capt='water'); return m

def statue():
    m = Model('statue'); m.box((1.9, 1.9, .20), 'marble', (0, 0, .10), faces='xXyYZ', top='paving'); m.box((1.5, 1.5, .18), 'marble', (0, 0, .29), faces='xXyYZ'); m.box((1.12, 1.12, 1.05), 'marble', (0, 0, .90), taper=(.92, .92), faces='xXyYZ'); m.box((1.26, 1.26, .14), 'gold', (0, 0, 1.45))
    for r in (0, 90, 180, 270):
        with m.at((0, 0, .88), rz(r)), m.at((0, -.56, 0)): m.plate([(-.26, -.30), (0, -.40), (.26, -.30), (.26, .32), (-.26, .32)], .05, 't_banner', edge='gold', uvbox=((-.26, -.34), (.26, .32)))
    T = 'bronze'                                                   # the crowned figure rests both hands on a planted sword
    with m.at((0, 0, 1.50), scale=1.32):
        m.loft([(0, .04, 0, .42, .36), (0, .04, .10, .40, .34), (0, .03, .75, .27, .22), (0, .02, 1.02, .30, .20), (0, .02, 1.28, .36, .21), (0, .02, 1.42, .18, .14)], T, n=8, sq=2.4, tr=(0, 1)); m.loft([(0, .01, .80, .285, .225), (0, .01, .90, .28, .22)], 'gold', n=8, sq=2.4, caps=(False, False))
        m.loft([(0, -.01, 1.40, .10, .10), (0, -.02, 1.48, .165, .165), (0, -.01, 1.72, .19, .19), (0, 0, 1.84, .12, .12)], T, n=8, sq=2.3); m.loft([(0, -.14, 1.30, .04, .03), (0, -.16, 1.46, .13, .08), (0, -.13, 1.56, .165, .08)], T, n=6); m.box((.05, .06, .12), T, (0, -.20, 1.62)); [m.box((.07, .03, .035), 'void', (s * .08, -.185, 1.67)) for s in (-1, 1)]
        m.loft([(0, 0, 1.76, .215), (0, 0, 1.86, .225)], 'gold', n=10, caps=(False, True)); [m.loft([(x, y, 1.84, .055), (x * 1.08, y * 1.08, 2.02, 0)], 'gold', n=4, caps=(False, False)) for x, y in ringpts(7, .20, .4)]
        for s in (-1, 1): m.tube([(s * .33, .02, 1.32), (s * .42, -.08, 1.06), (s * .07, -.36, .98)], [.12, .10, .075], T, n=6); m.loft([(s * .35, .02, 1.22, .19, .17), (s * .33, .02, 1.36, .14, .13), (s * .30, .02, 1.42, 0, 0)], 'gold', n=7)
        with m.at((0, -.38, .98), rx(180)): sword(m, 1.02, .085, 'blade', 'gold', 'gold', hilt=.42)
        with m.at((0, .16, 0)): m.loft([(0, .16, .02, .50, .10), (0, .10, .60, .40, .10), (0, .02, 1.34, .30, .08)], T, n=7, sq=2.6)
    return m

def leafy(m, x, y, h, r, tile):
    with m.at((x, y, 0)): trunk(m, [(0, 0, 0), (.05, 0, h * .32), (0, 0, h * .62)], [.17, .12, .10], roots=3, n=5); lump(m, (0, 0, h * .66), r, tile, 7, 2, squash=(1, 1, .85), tufts=4); lump(m, (.08, 0, h * .66 + r * .88), r * .66, tile, 6, 2, squash=(1, 1, .85), tufts=3)
def park():
    m = Model('park'); k = 3; s = 1.92
    for i in range(k):
        for j in range(k): x, y, w = -s + 2 * s * i / k, -s + 2 * s * j / k, 2 * s / k; m.sheet([(x, y, .06), (x + w, y, .06), (x + w, y + w, .06), (x, y + w, .06)], 'grass')
    for a, b in (((-s, -s), (s, -s)), ((s, -s), (s, s)), ((s, s), (-s, s)), ((-s, s), (-s, -s))): m.beam((*a, .07), (*b, .07), .12, .14, 'marble')
    m.loft([(.55, .38, .05, 1.10, .86), (.55, .38, .16, 1.04, .80)], 'cobble', n=12, caps=(False, False)); m.loft([(.55, .38, .16, 1.04, .80), (.55, .38, .162, .90, .67)], 'rock', n=12, caps=(False, False)); m.loft([(.55, .38, .10, .92, .69), (.55, .38, .145, .92, .69)], 'water', n=12, caps=(False, True))
    for x, y, r in ((.95, .62, .15), (.20, .15, .13), (.80, .10, .10)): m.loft([(x, y, .15, r), (x, y, .175, r * .96)], 'lily', n=7, caps=(False, True))
    m.ball((.95, .62, .20), .06, 'p_white', n=5, rows=1); m.loft([(.55, .38, .14, .20), (.55, .38, .55, .12), (.55, .38, .62, .32), (.55, .38, .72, .36)], 'marble', n=8, capt='water'); m.loft([(.55, .38, .70, .10), (.55, .38, 1.10, .04)], 'water', n=6)                          # a little fountain
    leafy(m, -1.25, 1.12, 3.3, .78, 'leaf_lime'); leafy(m, 1.38, 1.40, 2.6, .55, 'leaf_gold')
    with m.at((-.55, -1.02, .05), rz(8)):                           # the bench
        m.box((1.20, .36, .08), 'planks', (0, 0, .42)); m.box((1.20, .07, .38), 'planks', (0, .20, .68), shear=(0, .05)); [m.box((.09, .34, .40), 'irondark', (s_ * .48, .02, .20)) for s_ in (-1, 1)]
    for cx, cy, n_, L in ((-1.35, -.15, 4, 1.0), (.25, -1.62, 5, 1.3)):
        ax = L > 1.1; m.box((L, .36, .16) if ax else (.36, L, .16), 'soil', (cx, cy, .13), faces='xXyYZ'); [m.ball((cx + (L * (i / (n_ - 1) - .5) * .8 if ax else .05 * (-1) ** i), cy + (.05 * (-1) ** i if ax else L * (i / (n_ - 1) - .5) * .8), .30), (.12, .12, .11), ('p_red', 'p_yellow', 'p_white', 'p_red', 'p_yellow')[i], n=5, rows=1) for i in range(n_)]
    lantern(m, -1.62, -1.62, .05, 1.0); m.beam((-1.62, -1.62, .05), (-1.62, -1.62, 1.55), .08, tile='irondark'); m.loft([(-1.62, -1.62, 1.5, .09), (-1.62, -1.62, 1.72, .13)], 'glowyellow', n=6); m.loft([(-1.62, -1.62, 1.72, .17), (-1.62, -1.62, 1.88, 0)], 'irondark', n=6)
    hanging(m, -1.62, -1.68, 1.42, w=.34, h=.55); return m

def beacon():
    m = Model('beacon'); m.box((1.9, 1.9, .22), 'rock', (0, 0, .11), faces='xXyYZ', top='paving'); m.loft([(0, 0, .2, .80), (0, 0, .7, .66)], 'stone', n=8, caps=(False, False)); m.loft([(0, 0, .7, .64), (0, 0, 2.1, .55)], 'stone', n=8, caps=(False, False)); m.loft([(0, 0, 2.1, .55), (0, 0, 3.5, .48)], 'stone', n=8, caps=(False, False)); m.loft([(0, 0, 3.05, .525), (0, 0, 3.35, .51)], 't_plain', n=8, caps=(False, False))
    m.loft([(0, 0, 3.45, .50), (0, 0, 3.75, .84), (0, 0, 3.90, .84)], 'rock', n=8, capt='paving'); [m.box((.28, .20, .24), 'rock', (x, y, 4.0), faces='xXyYZ') for x, y in ringpts(4, .70, math.pi / 4)]
    for k in range(4): x, y = ringpts(4, .46)[k]; m.beam((x, y, 3.88), (x * .55, y * .55, 4.50), .08, tile='irondark')
    m.loft([(0, 0, 4.35, .26), (0, 0, 4.52, .58), (0, 0, 4.72, .66)], 'irondark', n=8, capt='coal'); m.loft([(0, 0, 4.66, .69), (0, 0, 4.76, .69)], 'gold', n=8, caps=(True, False)); flames(m, 0, 0, 4.66, .56, 1.45); door(m, 0, -.72, .22, w=.56, h=1.1, arch=True, frame='rock', step='small')
    hanging(m, 0, -.66, 3.0, w=.56, h=1.35); [window(m, s * .58, 0, 2.3, 'X' if s > 0 else 'x', .22, .5, sill='rock') for s in (-1, 1)]; logpile(m, .72, -.72, .2, L=.5, r=.08, rows=(2, 1)); return m

def nugget(m, x, y, z, r=.13): lump(m, (x, y, z), r, 'gold', 5, 2, .16, flat=False, size=.4)
def gold_mine():
    m = Model('gold-mine'); ground(m, 1.96, 'dirt', 8, .04, sq=6); m.smooth = 30
    lump(m, (.15, .75, .75), 1.12, 'rock', 8, 3, .12, (1.12, .92, 1.30), flat=True); lump(m, (-1.12, .95, .45), .78, 'mossrock', 7, 3, .14, (1, .95, 1.15), flat=True); lump(m, (1.35, .92, .35), .60, 'rock', 7, 3, .14, (.95, 1.1, 1.25), flat=True); lump(m, (-.05, 1.25, 1.7), .55, 'mossrock', 6, 2, .15, (1.1, .9, 1.2), flat=True)
    # the timbered mouth
    m.box((1.15, .9, 1.35), 'beam', (0, -.28, .675), faces='xX'); m.box((1.02, .06, 1.32), 'void', (0, -.42, .68), faces='y'); [m.box((.07, .46, 1.32), 'coal_hide', (s * .50, -.66, .68), faces='xX') for s in (-1, 1)]
    for s in (-1, 1): m.beam((s * .66, -.84, 0), (s * .56, -.84, 1.52), .20, .20); m.beam((s * .60, -.30, 0), (s * .56, -.30, 1.5), .16); m.box((.16, .75, .10), 'planks', (s * .33, -.55, 1.60)) 
    m.beam((-.90, -.86, 1.56), (.90, -.86, 1.56), .24, .24); m.gable(0, -.55, 1.60, .75, 1.35, .55, 'troof', axis='y', over=.20, thick=.12, sag=0, gwall='planks', rows=1); nugget(m, 0, -.99, 1.86, .17); lantern(m, .66, -1.02, .95, .9)
    for x, y, z, r in ((-.95, .22, .80, .15), (1.02, .18, .72, .15), (.72, .02, 1.45, .14), (-.55, .18, 1.78, .14), (-1.55, .42, .45, .12), (.35, .45, 2.12, .13), (1.62, .45, .62, .11)): nugget(m, x, y, z, r)
    for s in (-1, 1): m.beam((s * .24, -.5, .09), (s * .30, -1.90, .09), .07, .07, 'iron')
    [m.box((.85, .14, .06), 'beam', (0, -.95 - .32 * i, .05), faces='xXyYZ') for i in range(3)]
    with m.at((.04, -1.42, .10), rz(4)):                            # the ore cart
        for s in (-1, 1):
            for y in (-.18, .18):
                with m.at((s * .30, y, .12), rz(90)): m.plate(circle(.13, 8), .06, 'irondark')
        m.box((.54, .66, .40), 'planks', (0, 0, .42), taper=(1.22, 1.18), faces='xXyY', full=True); m.box((.68, .80, .07), 'irondark', (0, 0, .61), faces='xXyY'); m.box((.62, .74, .04), 'coal_hide', (0, 0, .60), faces='Z'); [nugget(m, x, y, z, .16) for x, y, z in ((-.15, -.18, .68), (.16, -.08, .70), (-.05, .18, .70), (.15, .24, .67), (.0, .0, .82))]
    with m.at((-1.25, -.95, 0), rz(30)), m.at((0, 0, .66), rx(165)): pick(m, .72)
    barrel(m, -1.50, -.62, .03, .2, .52); flag(m, 1.62, -1.45, 0, 2.3, .8, fh=.48); nugget(m, 1.15, -1.35, .12, .16); nugget(m, 1.35, -1.05, .10, .13); return m

def lumber_camp():
    m = Model('lumber-camp'); ground(m, 1.96, 'dirt', 8, .04, sq=6); x0, x1, y0, y1 = -1.65, .65, -.30, 1.60
    for x in (x0, x1): post(m, x, y0, 0, 1.75, .17); post(m, x, y1, 0, 1.75, .17)
    ring_beam(m, x0, x1, y0, y1, 1.75, .17, .18); [m.beam((x, y0, 1.25), (x + (.4 if x < 0 else -.4), y0, 1.72), .11) for x in (x0, x1)]; m.gable((x0 + x1) / 2, (y0 + y1) / 2, 1.80, x1 - x0, y1 - y0, .95, 't_canvas', over=.26, thick=.12, sag=.10, gwall=None, rows=2, ridge='beam')
    logpile(m, -.50, .95, L=1.95, r=.165, rows=(4, 3, 2)); logpile(m, 1.38, .55, L=2.0, r=.18, rows=(3, 2, 1), axis='y'); planks(m, -1.05, -.05, .03, 1.0, .42, 4)
    m.loft([(-.35, -1.10, .03, .36), (-.35, -1.10, .12, .29), (-.35, -1.10, .48, .28)], 'bark', n=8, capt='rings')
    with m.at((-.30, -1.10, .46), rz(50) @ rx(-28)), m.at((0, 0, .62), rx(180)): axe(m, .80, .25, 'iron')
    for s in (-1, 1): m.beam((.95 + s * .48, -1.55, 0), (.95 + s * .48, -.90, .76), .09); m.beam((.95 + s * .48, -.90, 0), (.95 + s * .48, -1.55, .76), .09)
    log(m, (.05, -1.22, .60), (1.82, -1.22, .60), .17, 8); m.box((.012, .8, .17), 'blade', (.95, -1.22, .82)); [m.box((.05, .06, .28), 'wood', (.95, -1.22 + s * .42, .86)) for s in (-1, 1)]
    for x, y, t in ((-.85, -1.5, 30), (.05, -1.62, -20), (-.95, -.95, 80)):
        with m.at((x, y, .09), rz(t)): m.box((.34, .12, .12), 'wood')
    m.loft([(-1.60, -1.35, 0, .30), (-1.60, -1.35, .10, .22), (-1.60, -1.35, .30, .21)], 'bark', n=7, capt='rings'); flag(m, x0, y0, 1.7, 1.75, .85, fh=.5); return m

def village_hall():
    m = Model('village-hall'); ground(m, 1.96, 'dirt', 8, .04, sq=6); x0, x1, y0, y1 = -1.72, 1.72, -.85, 1.35; plinth(m, x0, x1, y0, y1, .28, out=.10); m.walls(x0, x1, y0, y1, .28, 1.66, 'planks')
    for x in (x0, -.62, .62, x1): log(m, (x, y0 - .03, .1), (x, y0 - .03, 1.72), .13, 6); log(m, (x, y1 + .03, .1), (x, y1 + .03, 1.72), .13, 6)
    m.gable(0, .25, 1.66, 3.44, 2.2, 1.85, 'thatch', over=.36, thick=.28, sag=.12, gwall='planks', rows=3, ridge='thatch')
    for e in (-1, 1):
        for s in (-1, 1): m.tube([(e * 2.08, .25 + s * .42, 3.26), (e * 2.10, .25 - s * .20, 4.03), (e * 2.14, .25 - s * .42, 4.29)], [.09, .09, .04], 'wood', n=5)
        window(m, e * 1.73, .25, 2.4, 'X' if e > 0 else 'x', .44, .44); hanging(m, e * 1.80, .25, 1.95, 'X' if e > 0 else 'x', .62, 1.05, pole=False)
    for s in (-1, 1): log(m, (s * .62, -1.62, 0), (s * .62, -1.62, 1.69), .13, 7)          # the porch
    m.gable(0, -1.10, 1.62, 1.30, 1.45, 1.0, 'troof', axis='y', over=.16, thick=.14, sag=.04, gwall='planks', rows=2); m.box((1.5, .9, .14), 'planks', (0, -1.25, .10)); door(m, 0, y0 - .04, .16, w=.90, h=1.25, double=True, step=False)
    with m.at((0, -1.80, 2.08)): m.plate(circle(.28, 9), .07, 'gold'); m.plate(circle(.23, 9), .12, 't_shield', edge='', uvbox=((-.23, -.23), (.23, .23)))
    for s in (-1, 1): wallshield(m, s * 1.18, y0 - .12, .92, r=.27); m.loft([(s * 1.0, -1.72, 0, .07), (s * 1.0, -1.72, .85, .06)], 'wood', n=5); m.loft([(s * 1.0, -1.72, .82, .09), (s * 1.0, -1.72, .96, .16)], 'irondark', n=6, capt='coal'); flames(m, s * 1.0, -1.72, .94, .14, .42)
    barrel(m, 1.66, -1.35, .03, .2, .52); logpile(m, -1.62, -1.42, L=.55, r=.09, rows=(2, 1)); flag(m, 0, .25, 3.56, 1.35, .95, fh=.55); return m

# ---------------------------------------------------------------- places in the wild
def old_shrine():
    m = Model('old-shrine', 32); ground(m, 1.94, 'cobble', 10, .05, sq=2.3); T = 'mossrock'
    for i, a in enumerate((20, 68, 112, 160, 205, 335)):            # the ring; its front lies open
        x, y = math.cos(math.radians(a)) * 1.52, math.sin(math.radians(a)) * 1.52; h = (2.25, 2.35, 2.35, 2.2, 1.0, 1.75)[i]
        with m.at((x, y, 0), rz(a + 90) @ rx((0, 0, 0, 4, 0, -7)[i])):
            m.box((.58, .36, h), 'rock' if i % 2 else T, (0, 0, h / 2), taper=(.82, .85), faces='xXyYZ', shear=(.03, 0))
            if i in (0, 3, 5): m.box((.30, .05, .58), 'rune', (0, .165, h * .60), faces='YxXZ')
    for a, b in ((20, 68), (112, 160)):                             # lintels over two pairs, one still level
        p, q = (V(math.cos(math.radians(t)) * 1.50, math.sin(math.radians(t)) * 1.50, 2.38) for t in (a, b)); d = norm(q - p) * .26; m.beam(p - d, q + d, .42, .32, T)
    with m.at((-.95, -1.42, .16), rz(24) @ ry(4)): m.box((1.35, .42, .32), 'rock', taper=(.95, .9))                                     # one has fallen
    m.loft([(0, 0, .04, .66), (0, 0, .24, .60)], 'rock', n=8, capt='paving'); m.loft([(0, 0, .24, .34), (0, 0, .62, .26), (0, 0, .74, .40), (0, 0, .84, .40)], T, n=7, capt='rune'); crystal(m, 0, 0, 1.0, .26, 1.15, 'magic', 6, .40); m.loft([(0, 0, 1.0, .143), (0, 0, .86, 0)][::-1], 'magic', n=6, caps=(False, False))
    for a, r, h in ((.5, .34, .42), (2.4, .36, .34), (4.3, .34, .46)): crystal(m, math.cos(a) * r, math.sin(a) * r, .78, .08, h, 'magic', 5)
    for x, y, s in ((.95, -1.25, .17), (1.25, -1.0, .11), (-.35, 1.45, .14)): lump(m, (x, y, s * .6), s, 'rock', 5, 2, .15, flat=True)
    return m

def lair():
    m = Model('lair', 30); ground(m, 3.9, 'dirt', 10, .04, sq=2.6); D = 'rock'
    with tinted(rock=(.66, .60, .62), mossrock=(.72, .70, .68)):
        lump(m, (0, 1.9, 1.4), 2.25, D, 9, 3, .13, (1.25, .85, 1.25), flat=True); lump(m, (-2.35, 1.5, .9), 1.35, 'mossrock', 8, 3, .15, (1, 1, 1.25), flat=True); lump(m, (2.45, 1.6, .8), 1.25, D, 8, 3, .15, (1, 1, 1.35), flat=True)
        # a ring of slabs round the mouth
        Q = [(-1.75, 0, .78, 1.9, (.10, .1)), (1.75, 0, .78, 1.75, (-.10, .1))]; A = [(-1.60, .0), (-1.62, 1.35), (-1.0, 2.35), (0, 2.85), (1.05, 2.45), (1.62, 1.45), (1.60, 0)]
        for (x0, z0), (x1, z1) in zip(A, A[1:]): c = V((x0 + x1) / 2, -.55, (z0 + z1) / 2); d = norm(V(x1 - x0, 0, z1 - z0)); L = math.hypot(x1 - x0, z1 - z0) + .55; m.loft([(*(c - d * L / 2 + V(0, .2, 0)), .34, .55), (*(c + V(0, -.15, 0)), .52, .80), (*(c + d * L / 2 + V(0, .2, 0)), .34, .55)], D, n=6, auto=True, up=(0, 1, 0))
        for x, y, h, r, l in ((-2.55, -.55, 2.9, .62, (-.35, .1)), (2.60, -.45, 3.2, .66, (.35, .1)), (-3.25, .55, 2.1, .55, (-.25, 0)), (3.25, .6, 1.9, .52, (.2, 0)), (-1.15, 1.1, 5.0, .85, (-.35, .2)), (.55, 1.3, 5.9, 1.0, (.25, .25)), (1.95, 1.5, 4.4, .75, (.45, .1)), (-2.6, 2.4, 3.6, .8, (-.3, .3)), (0, 3.1, 4.0, .8, (0, .35)), (2.6, 2.9, 2.6, .7, (.3, .2)), (-3.0, -1.9, 1.1, .38, (-.1, -.1)), (3.05, -1.85, 1.3, .40, (.12, -.1))): jag(m, x, y, h, r, l, D if h > 2.5 else 'mossrock')
    for i, (x, l) in enumerate(((-.95, .62), (-.45, .85), (.05, .60), (.55, .95), (1.0, .55))): z = 2.45 - abs(x) * .45; m.loft([(x, -.72, z - l, 0), (x, -.72, z, .17)], 'bone', n=5, caps=(False, False))           # stone fangs
    for x, h in ((-1.05, .55), (1.1, .48)): m.loft([(x, -.95, .0, .17), (x, -.95, h, 0)], 'bone', n=5, caps=(False, False))
    with m.at((0, -.12, 0)): m.plate([(-1.6, 0), (1.6, 0), (1.6, 1.4), (1.0, 2.4), (0, 2.85), (-1.0, 2.4), (-1.6, 1.4)], .06, 'void', edge='', back='')
    for s in (-1, 1): m.ball((s * .30, -.24, .92), (.17, .05, .11), 'glowyellow', n=6, rows=1)           # something looks out
    beastskull(m, -1.55, -2.35, 0, 1.25, 28); beastskull(m, 0, -.98, 2.75, 1.15, 0, 18)
    for x, y, t, L in ((.75, -2.1, 20, .8), (1.25, -2.65, -50, .7), (-.35, -2.75, 75, .65), (2.15, -2.3, 10, .6), (-2.5, -2.9, -25, .7)): bones(m, x, y, t, L)
    for i in range(3):                                              # ribs in the dust
        for s in (-1, 1): m.tube([(1.35 + s * .08, -1.55 - .30 * i, .04), (1.35 + s * .42, -1.55 - .30 * i, .34), (1.35 + s * .16, -1.55 - .30 * i, .70)], [.05, .05, 0], 'bone', n=4)
    return m

def treasure_chest():
    m = Model('treasure-chest'); w, d = .58, .36
    m.box((w * 2, d * 2, .52), 'planks', (0, 0, .28), faces='xXyY', full=True, taper=(1.04, 1.04)); m.box((w * 2 + .05, d * 2 + .03, .03), 'gold', (0, 0, .525), faces='Z')
    for x in (-w + .07, 0, w - .07): m.box((.13, d * 2 + .07, .56), 'gold', (x, 0, .28), faces='xXyY', taper=(1, 1.04))
    m.box((w * 2 + .06, d * 2 + .06, .08), 'gold', (0, 0, .05), faces='xXyYZ'); [m.beam((-w, s * d * 1.04, .53), (w, s * d * 1.04, .53), .07, .07, 'gold') for s in (-1, 1)]; [m.beam((s * w * 1.04, -d, .53), (s * w * 1.04, d, .53), .07, .07, 'gold') for s in (-1, 1)]
    m.box((.24, .08, .26), 'gold', (0, -d - .05, .36)); m.box((.06, .03, .11), 'void', (0, -d - .10, .34), faces='y')
    with m.at((0, d, .55), rx(-68)):                                # the lid stands open
        P = [(-.72, 0), (-.60, .24), (-.36, .34), (-.12, .24), (0, 0)]
        for (a, b), (c, e) in zip(P, P[1:]): m.sheet([(-w, a, b), (w, a, b), (w, c, e), (-w, c, e)], 'planks', full=True); m.sheet([(w * .96, a * .97, b * .9), (-w * .96, a * .97, b * .9), (-w * .96, c * .97, e * .9), (w * .96, c * .97, e * .9)], 'c_red'); [m.beam((x, a, b + .01), (x, c, e + .01), .13, .05, 'gold', caps=False) for x in (-w + .07, 0, w - .07)]
        for s in (-1, 1): q = [m.pt((s * w, a, b)) for a, b in P]; m.face(q if s < 0 else q[::-1], [m.uvp('wood', .5 + a, b) for a, b in (P if s < 0 else P[::-1])]); q = [m.pt((s * w * .95, a, b)) for a, b in P]; m.face(q[::-1] if s < 0 else q, [m.uvp('wood', .5 + a, b) for a, b in (P[::-1] if s < 0 else P)])
    r = m.rng                                                      # a heap of coins and gems
    m.loft([(0, 0, .48, .50, .30), (-.03, 0, .62, .34, .20), (0, .02, .70, .12, .08)], 'gold', n=9, sq=2.6, caps=(False, True), wrap=3)
    for x, y, z, t in ((-.30, -.14, .62, 20), (.18, -.18, .62, -30), (.34, .05, .60, 50), (-.10, .10, .70, 10), (.05, -.05, .73, 70)):
        with m.at((x, y, z), rx(r.uniform(20, 70)) @ rz(t)): m.loft([(0, 0, -.018, .10), (0, 0, .018, .10)], 'gold', n=5)
    for x, y, z, t in ((-.14, -.20, .67, 'p_red'), (.28, -.12, .68, 'magic'), (-.34, .06, .66, 'glowgreen')): m.loft([(x, y, z - .06, 0), (x, y, z + .02, .075), (x, y, z + .07, .045)], t, n=6)
    return m

def relic():
    m = Model('relic'); m.loft([(0, 0, 0, .46), (0, 0, .12, .44)], 'rock', n=8, capt='marble'); m.loft([(0, 0, .12, .30), (0, 0, .22, .22), (0, 0, .48, .19), (0, 0, .58, .30)], 'marble', n=8, caps=(False, False)); m.loft([(0, 0, .58, .36), (0, 0, .66, .36)], 'gold', n=8, capt='c_purple'); m.ball((0, 0, .68), (.30, .30, .09), 'c_purple', n=8, rows=1)
    z = .76; n = 10; R = .29
    for rr, f in ((R, 1), (R - .003, -1)):                           # the crown: a band with five tall points
        P = ringpts(n, rr, math.pi / 2); tops = [z + (.46 if i % 2 == 0 else .22) for i in range(n)]
        for i in range(n):
            j = (i + 1) % n; k = 1.16; lo = [(*P[i], z), (*P[j], z)]; hi = [(P[j][0] * (k if tops[j] > z + .3 else 1.06), P[j][1] * (k if tops[j] > z + .3 else 1.06), tops[j]), (P[i][0] * (k if tops[i] > z + .3 else 1.06), P[i][1] * (k if tops[i] > z + .3 else 1.06), tops[i])]; q = lo + hi; q = q if f > 0 else [q[2], q[1], q[0], q[3]]; m.face([m.pt(p) for p in q], [m.uvp('gold', *u) for u in (((0, 0), (1, 0), (1, 1), (0, 1)) if f > 0 else ((1, 1), (1, 0), (0, 0), (0, 1)))])
    m.loft([(0, 0, z - .02, R + .03), (0, 0, z + .09, R + .03)], 'trim', n=n, caps=(False, False), phase=math.pi / 2 + math.pi / 2); [m.ball((x * 1.15, y * 1.15, z + .44), .055, 'gold', n=5, rows=1) for x, y in ringpts(5, R, math.pi / 2)]
    for i, (x, y) in enumerate(ringpts(5, R + .035, -math.pi / 2)): m.ball((x, y, z + .05), .045, ('magic', 'p_red', 'glowgreen', 'glowgreen', 'p_red')[i], n=5, rows=1)
    crystal(m, 0, 0, z + .16, .135, .50, 'magic', 6, .45); m.loft([(0, 0, z + .02, 0), (0, 0, z + .16, .075)], 'magic', n=6, caps=(False, False)); return m

def flag_post():
    m = Model('flag-post'); m.loft([(0, 0, 0, .82), (0, 0, .16, .78)], 'rock', n=8, capt='paving'); m.loft([(0, 0, .16, .42), (0, 0, .62, .32)], 'stone', n=8, capt='rock'); m.loft([(0, 0, .6, .12), (0, 0, 5.6, .075)], 'wood', n=7, caps=(False, False)); [m.loft([(0, 0, z, .15), (0, 0, z + .10, .15)], 'gold', n=7) for z in (.62, 3.35)]; m.ball((0, 0, 5.68), (.17, .17, .20), 'gold', n=7, rows=2)
    W, H, zt = 2.35, 1.55, 5.45; n = 5                              # a big waving flag
    with m.at((.08, 0, zt - H), rz(-18)):
        f = lambda u: V(u * W, .17 * math.sin(u * 6.2) * (.35 + u), -.16 * u); G = [(f(i / n), f(i / n) + V(0, 0, H * (1 - .10 * i / n))) for i in range(n + 1)]
        for i in range(n):
            (a, b), (c, d) = G[i], G[i + 1]; u, v = i / n, (i + 1) / n; flap(m, [a, c, d, b], [(u, 0), (v, 0), (v, 1), (u, 1)], 't_banner')
    for s in (-1, 1): m.beam((s * .55, -.45, .12), (0, 0, 2.3), .04, tile='rope', caps=False)
    return m

def portal():
    m = Model('portal', 30); m.box((1.95, 1.5, .18), 'rock', (0, 0, .09), faces='xXyYZ', top='paving'); m.box((1.6, 1.1, .12), 'marble', (0, 0, .24), faces='xXyYZ', top='paving'); zc, R = 1.62, .98
    n = 11
    for i in range(n):                                             # the arch, stone by stone, broken only at the foot
        a0, a1 = math.radians(-58 + 296 * i / n), math.radians(-58 + 296 * (i + 1) / n); am = (a0 + a1) / 2; w = R * (a1 - a0) * .94; big = i == n // 2
        with m.at((math.cos(am) * R * .90, 0, zc + math.sin(am) * R * .98), ry(90 - math.degrees(am))): m.box((w, .46 if not big else .58, .30 if not big else .42), 'rock' if i % 2 else 'mossrock', taper=(1.16, 1)); (m.box((.16, .52, .16), 'rune', (0, 0, 0), faces='yY') if not big else [m.ball((0, s * .30, .02), (.10, .05, .12), 'glowyellow', n=6, rows=1) for s in (-1, 1)])
    for f in (1, -1):                                              # a whirl of light, seen from both sides
        k = 14; rr = [0, .24, .47, .72]; 
        with m.at((0, 0, zc), rz(0 if f > 0 else 180)):
            for j in range(3):
                for i in range(k):
                    tw = lambda q, r: 2 * math.pi * q / k + r * 1.7; P = [V(math.cos(tw(q, r)) * r, -.05 - .10 * (.72 - r), math.sin(tw(q, r)) * r) for q, r in ((i, rr[j + 1]), (i + 1, rr[j + 1]), (i + 1, rr[j]), (i, rr[j]))]; t = ('water' if (i // 2 + j) % 2 else 'magic') if j else 'white'
                    if j == 0: P = P[:2] + [V(0, -.12, 0)]
                    P = P[::-1] if norm(np.cross(P[1] - P[0], P[2] - P[0]))[1] > 0 else P; m.face([m.pt(p) for p in P], [m.uvp(t, *u) for u in ((.1, .1), (.9, .1), (.9, .9), (.1, .9))[:len(P)]])
    for s in (-1, 1): m.box((.34, .62, .66), 'mossrock', (s * .76, 0, .60), taper=(.85, .9), faces='xXyYZ'); crystal(m, s * .84, -.58, .18, .09, .42, 'magic', 5)
    return m

def felled_stump():
    m = Model('felled-stump', 45); m.loft([(0, 0, 0, .40), (0, 0, .14, .31), (0, 0, .40, .29)], 'bark', n=8, caps=(False, False))
    m.loft([(0, 0, .40, .29), (0, .03, .44, .25)], 'rings', n=8, caps=(False, True), capt='rings')
    with m.at((0, .19, 0)): m.plate([(-.17, .36), (.15, .36), (.09, .54), (.02, .47), (-.06, .62)], .05, 'wood')                # the splinter left where the trunk broke away
    for a in (.3, 2.4, 4.5): m.loft([(math.cos(a) * .24, math.sin(a) * .24, .16, .09), (math.cos(a) * .58, math.sin(a) * .58, 0, .04)], 'bark', n=4, auto=True, caps=(False, False))
    for x, y, t in ((-.50, -.42, 20), (.18, -.62, 75), (.56, -.30, -30), (.62, .34, 50)):
        with m.at((x, y, .035), rz(t) @ ry(14)): m.box((.19, .10, .05), 'wood', faces='xyYZ')
    return m

def supply_crate():
    m = Model('supply-crate', 40); k = .96; h = k / 2; m.box((1.16, .16, .10), 'beam', (-.02, -.36, .05)); m.box((1.16, .16, .10), 'beam', (-.02, .36, .05)); z0 = .10
    m.box((k, k, k * .92), 'crate', (0, 0, z0 + k * .46)); zt = z0 + k * .92
    for s in (-1, 1): [m.beam((a[0], a[1], z0), (a[0], a[1], zt + .02), .05, tile='rope', caps=False) for a in ((s * (h + .015), .0), (.0, s * (h + .015)))]
    m.beam((-h - .03, 0, zt + .02), (h + .03, 0, zt + .02), .06, tile='rope'); m.beam((0, -h - .03, zt + .02), (0, h + .03, zt + .02), .06, tile='rope'); m.ball((0, 0, zt + .05), (.10, .10, .07), 'rope', n=6, rows=1)
    # the parachute has come down over the right back corner and lies on the ground beside it
    n = 12; cx, cy = .36, .30; r = m.rng; J = [1 + (.14 if i % 2 else -.10) + .05 * r.uniform(-1, 1) for i in range(n)]; prof = [(.12, zt + .14), (.40, zt + .06), (.60, zt - .50), (.94, .0)]; a = [2 * math.pi * (i + .5) / n for i in range(n)]
    P = [[V(cx + math.cos(q) * rr * (1 if j < 1 else J[i]), cy + math.sin(q) * rr * (1 if j < 1 else J[i]), z - (.05 if i % 2 == 0 and 0 < j < 3 else 0)) for i, q in enumerate(a)] for j, (rr, z) in enumerate(prof)]
    for j in range(3):
        for i in range(n): i2 = (i + 1) % n; m.sheet([P[j + 1][i], P[j + 1][i2], P[j][i2], P[j][i]], 'c_red' if (i // 2) % 2 else 'canvas')
    m.loft([(cx, cy, zt + .15, .13), (cx, cy, zt + .20, .10)], 'c_red', n=8)
    for i in (6, 7, 8, 9): q = V(-.42 + .13 * (i - 6), -h - .03, zt + .02); m.beam(V(*P[1][i]) + V(0, 0, .02), q if i > 7 else V(-h - .03, -.30 + .25 * (i - 6), zt + .02), .025, tile='rope', caps=False)
    return m

def rift():
    m = Model('rift', 24); r = m.rng; zc = 1.72; n = 16; J = [(1.16, .86, 1.02, .80)[i % 4] * r.uniform(.94, 1.06) for i in range(n)]
    O = lambda k, e=1.0, lift=0: [(math.cos(2 * math.pi * i / n) * .74 * k * (1 + (J[i] - 1) * e) + .07 * math.sin(4 * math.pi * i / n) * k, math.sin(2 * math.pi * i / n) * 1.34 * k * (1 + (J[i] - 1) * e)) for i in range(n)]
    with m.at((0, 0, zc), ry(7)): [m.plate(O(k, e), t, tile, edge='fire', back=tile) for k, e, t, tile in ((1.0, 1.0, .05, 'redmetal'), (.84, .8, .10, 'fire'), (.66, .6, .15, 'glowyellow'), (.55, .5, .20, 'maw'), (.30, .5, .24, 'void'))]
    for i, (x, y, h, rad, l) in enumerate(((-.62, .05, .95, .30, (-.22, 0)), (.60, -.06, .78, .30, (.24, 0)), (-.28, -.40, .46, .24, (-.05, -.12)), (.26, .42, .52, .25, (.05, .12)), (.30, -.50, .30, .18, (.06, -.06)), (-.42, .48, .36, .20, (-.08, .08)))): jag(m, x, y, h, rad, l, 'rock')
    for x, y, z, s in ((-.98, .0, 1.35, .12), (1.00, .05, 1.75, .14), (.82, -.10, 2.55, .09), (-.82, .08, 2.45, .11)): m.loft([(x, y, z - s, 0), (x + .02, y, z, s * .8), (x, y, z + s * 1.2, 0)], 'rock', n=5)            # stones torn loose, hanging in the air
    for a, L in ((-1.25, .88), (-2.2, .85), (-.35, .88), (1.2, .86), (2.5, .86)): c, q = math.cos(a), math.sin(a); p = V(-q, c, 0) * .055; k = V(c * L * .55, q * L * .55, .015) + p * 1.4; m.sheet([V(c * .2, q * .2, .02) - p, V(c * L, q * L, .012), k, V(c * .2, q * .2, .02) + p], 'fire')                      # glowing cracks in the ground
    return m

def village_hut_a():
    """Round, with a tall straw cone."""
    m = Model('village-hut-a', 50); ground(m, 1.90, 'dirt', 9, .04, sq=2.4); m.loft([(0, .15, 0, 1.28), (0, .15, 1.22, 1.20)], 'plaster', n=9, caps=(False, False)); m.loft([(0, .15, 0, 1.36), (0, .15, .26, 1.31)], 'rock', n=9, caps=(False, True))
    for k in range(9): a = 2 * math.pi * k / 9 - math.pi / 2 + math.pi / 9; c, q = math.cos(a), math.sin(a); m.beam((c * 1.30, .15 + q * 1.30, .2), (c * 1.22, .15 + q * 1.22, 1.28), .12, caps=False)
    m.spire((0, .15), [(1.05, 1.74), (1.75, 1.20), (2.45, .62), (3.0, .20)], 'thatch', n=10, eave='thatch', lip=.15); m.loft([(0, .15, 2.96, .26), (0, .15, 3.10, .18), (0, .15, 3.34, .03)], 'rope', n=7)
    door(m, 0, -1.10, .0, w=.72, h=1.15, step=True); [m.beam((s * .62, -1.72, 0), (s * .58, -1.66, 1.28), .09) for s in (-1, 1)]; m.sheet([(-.74, -1.78, 1.18), (.74, -1.78, 1.18), (.66, -1.05, 1.62), (-.66, -1.05, 1.62)], 'hay'); m.sheet([(.74, -1.78, 1.16), (-.74, -1.78, 1.16), (-.66, -1.05, 1.60), (.66, -1.05, 1.60)], 'hay')
    barrel(m, 1.32, -1.12, .03, .19, .5); sack(m, 1.52, -.72, .03, .17); logpile(m, -1.45, -.95, L=.7, r=.10, rows=(3, 2), axis='y'); return m

def village_hut_b():
    """Long and low, a straw roof nearly down to the ground, a stone hearth at one end."""
    m = Model('village-hut-b', 50); ground(m, 1.92, 'dirt', 9, .04, sq=3); x0, x1, y0, y1 = -1.30, 1.22, -.70, 1.25; m.walls(x0, x1, y0, y1, 0, 1.25, 'planks'); corners(m, x0, x1, y0, y1, 0, 1.3, .17, 'wood')
    m.gable((x0 + x1) / 2, .275, 1.25, x1 - x0, y1 - y0, 1.35, 'thatch', over=.30, thick=.24, sag=.10, gwall='planks', rows=2, ridge='thatch'); door(m, -.35, y0 - .02, 0, w=.74, h=1.12, step=False); window(m, .62, y0 - .02, .78, w=.48, h=.44); window(m, x0 - .02, .28, 1.52, 'x', .38, .38)
    m.box((.62, .74, 1.2), 'stone', (1.58, .30, .6), taper=(1, .9), faces='xXyYZ'); m.box((.32, .46, 1.95), 'stone', (1.72, .30, 2.15), faces='xXyY'); m.box((.42, .56, .12), 'rock', (1.72, .30, 3.16)); m.box((.22, .34, .02), 'void', (1.72, .30, 3.23), faces='Z')
    for x in (.35, 1.45): m.beam((x, -1.55, 0), (x, -1.55, 1.0), .08)
    m.beam((.28, -1.55, .96), (1.52, -1.55, .96), .05, tile='rope'); [flap(m, [V(x, -1.55, .96 - h), V(x + w, -1.55, .96 - h), V(x + w, -1.55, .95), V(x, -1.55, .95)], [(0, 0), (1, 0), (1, 1), (0, 1)], t) for x, w, h, t in ((.44, .34, .50, 'c_linen'), (.84, .22, .36, 'c_red'), (1.12, .28, .55, 'c_green'))]       # washing on a line
    barrel(m, -1.58, -.95, .03, .18, .46); sack(m, -1.32, -1.28, .03, .17); hay(m, -1.35, 1.58, .03, s=(.6, .4, .36)); return m

PLUS = {'felled-stump': felled_stump, 'supply-crate': supply_crate, 'rift': rift, 'village-hut-a': village_hut_a, 'village-hut-b': village_hut_b, 'wonder': wonder, 'granary': granary, 'bank': bank, 'school': school, 'sawmill': sawmill, 'well': well, 'statue': statue, 'park': park, 'beacon': beacon, 'gold-mine': gold_mine, 'lumber-camp': lumber_camp, 'old-shrine': old_shrine,
        'village-hall': village_hall, 'lair': lair, 'treasure-chest': treasure_chest, 'relic': relic, 'flag-post': flag_post, 'portal': portal}
CELLS = {**{k: 4 for k in PLUS}, 'wonder': 8, 'lair': 8, 'well': 2, 'statue': 2, 'beacon': 2, 'flag-post': 2, 'portal': 2, 'treasure-chest': 2, 'relic': 2, 'felled-stump': 2, 'supply-crate': 4, 'rift': 2}
