"""Batch 2: what heroes build, the obelisk, rebel buildings, and small things that lie on the ground."""
import math
from kitmath import V, norm, rx, ry, rz, aim
from kit import Model, circle
from gear import *
from buildings import *
from nature import lump

def crystal(m, x, y, z, r, h, tile='magic', n=6, low=.35):
    m.loft([(x, y, z, r * .55), (x, y, z + h * low, r), (x, y, z + h, 0)], tile, n=n, caps=(False, False))
def books(m, x, y, z=0, n=3):
    for i in range(n):
        with m.at((x, y, z + .06 + .11 * i), rz(m.rng.uniform(-30, 30))): m.box((.36, .26, .10), ('p_red', 'l_brown', 'p_blue', 'gold')[i % 4]); m.box((.33, .275, .07), 'parch', (.0, -.01, 0), faces='yX')
def anvil(m, x, y, turn=0):
    with m.at((x, y, 0), rz(turn)): m.loft([(0, 0, 0, .20), (0, 0, .36, .18)], 'bark', n=7, capt='rings'); m.box((.20, .16, .16), 'irondark', (0, 0, .44), taper=(1.1, 1.1)); m.box((.44, .20, .12), 'iron', (0, 0, .57)); m.loft([(-.20, 0, .57, .08, .05), (-.42, 0, .60, 0, 0)], 'iron', n=5, auto=True)
def tent(m, x, y, w=1.6, L=1.8, h=1.5, turn=0, tile='t_stripe'):
    with m.at((x, y, 0), rz(turn)):
        for s in (-1, 1):
            P = [V(s * w / 2, -L / 2, .02), V(s * w / 2, L / 2, .02), V(0, L / 2, h), V(0, -L / 2, h)]; P = P if s > 0 else [P[1], P[0], P[3], P[2]]; m.sheet(P, tile); m.sheet([p * V(.96, 1, .98) for p in (P[1], P[0], P[3], P[2])], 'canvas')
        m.sheet([(w / 2 * .97, L / 2 - .03, 0), (-w / 2 * .97, L / 2 - .03, 0), (-.01, L / 2 - .03, h * .98), (.01, L / 2 - .03, h * .98)], 'canvas')
        m.face([m.pt((-w / 2 * .97, -L / 2 + .25, .0)), m.pt((w / 2 * .97, -L / 2 + .25, 0)), m.pt((0, -L / 2 + .25, h * .98))], [m.uvp('void', .5, .5)] * 3)
        for s in (-1, 1):                                          # door flaps, a face for each side
            for k, d in ((-s, .02), (s, .035)): m.face([m.pt(p) for p in ((0, -L / 2 + d, h * .98), (s * w * .485, -L / 2 + d, 0), (s * w * .20, -L / 2 - .10 + d, 0))][::k], [m.uvp('canvas', *u) for u in ((.5, 1), (0, 0), (.5, 0))][::k])
        for y2 in (-L / 2, L / 2): m.beam((0, y2, 0), (0, y2, h + .22), .07)
        m.beam((0, -L / 2 - .1, h + .02), (0, L / 2 + .1, h + .02), .07)

# ---------------------------------------------------------------- built by heroes
def hideout():
    m = Model('hideout'); ground(m, 3.95, 'dirt', 8, .05, sq=9)
    # a den under a mossy mound of boulders
    lump(m, (0, 1.15, .95), 2.45, 'mossrock', 11, 3, .10, (1.05, .92, .88), flat=True, size=2.4)
    for c, r, s in (((-2.35, .55, .4), .95, (1, 1, 1.0)), ((2.45, .75, .45), 1.0, (1, 1, 1.05)), ((1.75, 2.75, .4), .95, (1, 1, .9)), ((-1.95, 2.65, .4), 1.0, (1, 1, .9))): lump(m, c, r, 'mossrock', 7, 2, .14, s, flat=True)
    m.walls(-1.30, 1.30, -1.55, .9, 0, 2.05, 'stone', 'yxX'); m.gable(0, -.55, 2.05, 2.1, 2.6, 1.20, 'troof', axis='y', over=.30, thick=.18, sag=.08, gwall='planks', rows=2)
    for s in (-1, 1): log(m, (s * 1.38, -1.85, 0), (s * 1.38, -1.85, 2.15), .17, 7)
    m.beam((-1.7, -1.85, 2.16), (1.7, -1.85, 2.16), .24); door(m, 0, -1.58, .04, w=1.15, h=1.60, tile='doorstrong', arch=True, frame='rock')
    with m.at((0, -1.92, 2.62)): m.plate(circle(.36, 9, ph=.35), .07, 'gold'); m.plate(circle(.30, 9, ph=.35), .13, 't_shield', edge='', uvbox=((-.30, -.30), (.30, .30)))
    for s in (-1, 1): hanging(m, s * 1.02, -1.60, 1.95, w=.44, h=1.05); 
    # sharpened logs in front, open in the middle
    for s in (-1, 1):
        for i in range(8): x, y = s * (1.45 + i * .33), -3.75 + .035 * i * i * .6; h = 1.35 + .12 * (i % 2); m.loft([(x, y, 0, .165), (x, y, h, .15)], 'bark', n=6, caps=(False, False)); m.loft([(x, y, h, .15), (x, y, h + .30, 0)], 'wood', n=6, caps=(False, False))
        m.beam((s * 1.3, -3.95, .85), (s * 3.75, -3.55, .85), .10, .13); post(m, s * 1.18, -3.74, 0, 2.15, .22); m.loft([(s * 1.18, -3.74, 2.15, .13), (s * 1.18, -3.74, 2.32, .22)], 'irondark', n=6, capt='coal'); flames(m, s * 1.18, -3.74, 2.28, .18, .5)
    # lookout on stilts
    X, Y = 2.75, -2.05
    for a in (-1, 1):
        for b in (-1, 1): m.beam((X + a * .62, Y + b * .62, 0), (X + a * .52, Y + b * .52, 3.05), .13)
    m.box((1.45, 1.45, .12), 'planks', (X, Y, 2.05), full=True); [m.beam((X - .7, Y + s * .56, 2.55), (X + .7, Y + s * .56, 2.55), .07) for s in (-1, 1)]; [m.beam((X + s * .56, Y - .7, 2.55), (X + s * .56, Y + .7, 2.55), .07) for s in (-1, 1)]; m.spire((X, Y), [(2.98, 1.02), (3.35, .62), (3.95, 0)], 'troof', n=4, sq=9); flag(m, X, Y, 3.85, 1.1, .8, fh=.48, turn=200)
    logpile(m, -2.75, -1.55, L=1.5, r=.14, rows=(3, 2)); crate(m, -1.75, -2.35, s=.6, turn=12); barrel(m, -2.35, -2.55, r=.25, h=.65)
    for k in range(7): a = k * .9; m.ball((-.55 + math.cos(a) * .42, -2.75 + math.sin(a) * .42, .08), .12, 'rock', n=5, rows=1)
    [log(m, (-.55 + math.cos(a) * .32, -2.75 + math.sin(a) * .32, .05), (-.55, -2.75, .42), .055, 5) for a in (.3, 1.9, 3.4, 5.0)]; flames(m, -.55, -2.75, .08, .24, .75)
    return m

def forge():
    m = Model('forge'); ground(m, 1.98, 'rock', 8, .04, sq=9); x0, x1, y0, y1 = -1.75, 1.75, -.10, 1.72
    m.walls(x0, x1, y0, y1, 0, 1.95, 'stone', 'xXY'); m.sheet([(x0, 1.35, 0), (x1, 1.35, 0), (x1, 1.35, 1.95), (x0, 1.35, 1.95)], 'stone')
    for x in (x0, x1): post(m, x, y0, 0, 2.0, .24); m.box((.38, .38, .24), 'rock', (x, y0, .12))
    m.beam((-1.92, y0, 2.0), (1.92, y0, 2.0), .24, .24); m.gable(0, .81, 2.06, 3.5, 1.85, 1.10, 'troof', over=.22, thick=.18, sag=.08, gwall='planks', rows=2)
    # the furnace: a fat stone chimney with a glowing mouth
    m.loft([(-.95, .55, 0, .88), (-.95, .55, 1.0, .76)], 'stone', n=4, sq=9, caps=(False, False)); m.loft([(-.95, .55, 1.0, .76), (-.95, .55, 2.4, .46), (-.95, .55, 4.05, .40)], 'stone', n=4, sq=9, caps=(False, False)); m.box((1.0, 1.0, .20), 'rock', (-.95, .55, 4.08)); m.box((.60, .60, .06), 'coal', (-.95, .55, 4.20))
    with m.at((-.95, -.335, 0)): m.plate([(-.36, .28), (.36, .28), (.36, .78), (0, 1.04), (-.36, .78)], .10, 'fire', edge='rock'); m.box((.95, .22, .12), 'rock', (0, -.06, .24)); flames(m, 0, -.10, .28, .22, .42)
    anvil(m, .42, -.95, 12); barrel(m, 1.35, -.60, r=.24, h=.58); m.loft([(1.35, -.60, .585, .19), (1.35, -.60, .59, .19)], 'water', n=8, caps=(False, True))
    with m.at((1.45, -1.35, 0)): rack(m, 0, 0, -8, 2)
    m.box((.85, .40, .08), 'planks', (.95, .95, .82), full=True); [m.box((.26, .12, .08), 'iron', (.70 + .28 * i, .92, .90), taper=(.8, .8)) for i in range(3)]; logpile(m, -1.45, -1.40, L=.75, r=.10, rows=(3, 2)); m.ball((-.55, -1.45, .06), (.34, .28, .20), 'coal', n=7, rows=1)
    hanging(m, 1.82, .8, 1.85, 'X', .75, 1.2); hanging(m, -1.82, .8, 1.85, 'x', .75, 1.2); wallshield(m, .75, -.26, 2.02, r=.32, rim='gold'); crossed(m, .75, -.24, 2.02, .62); flag(m, 1.82, -1.82, 0, 2.6, .85, fh=.55, turn=200)
    return m

def library():
    m = Model('library'); m.box((3.9, 3.8, .24), 'stone', (0, .05, .12), faces='xXyYZ', top='paving', full=True); x0, x1, y0, y1 = -1.65, 1.65, -.75, 1.70
    m.walls(x0, x1, y0, y1, .24, 2.45, 'stone'); m.gable(0, .475, 2.45, 3.3, 2.45, 1.45, 'troof', over=.22, thick=.18, sag=.10, gwall='stone', rows=2, ridge='trim', ends='marble')
    m.walls(-.75, .75, -1.25, -.7, .24, 2.75, 'stone', 'yxX'); m.gable(0, -.55, 2.75, 1.4, 1.5, .95, 'troof', axis='y', over=.18, thick=.14, sag=.05, gwall='stone', rows=1, ridge='trim', ends='marble')
    door(m, 0, -1.28, .16, w=.92, h=1.45, arch=True, frame='marble')
    with m.at((0, -1.42, 2.72), rx(-14)):                          # an open book over the door
        for s in (-1, 1): 
            with m.at((s * .27, 0, 0), rz(s * 16)): m.box((.54, .10, .66), 'l_brown'); m.box((.48, .12, .58), 'parch', (0, -.02, 0)); [m.box((.34, .01, .035), 'l_dark', (0, -.085, .16 - .13 * i), faces='y') for i in range(3)]
        m.box((.07, .16, .70), 'gold')
    for s in (-1, 1): window(m, s * 1.20, -.78, 1.45, w=.50, h=1.25, arch=True, sill='marble'); hanging(m, s * 1.70, 1.25, 2.25, 'X' if s > 0 else 'x', .55, 1.1); window(m, s * 1.67, .25, 1.45, 'X' if s > 0 else 'x', .62, 1.3, arch=True, sill='marble'); m.loft([(s * .98, -1.55, .24, .16), (s * .98, -1.55, 1.25, .12)], 'marble', n=6); m.loft([(s * .98, -1.55, 1.25, .14), (s * .98, -1.55, 1.36, .22)], 'gold', n=6, capt='coal'); flames(m, s * .98, -1.55, 1.34, .14, .40)
    window(m, 0, 1.72, 1.6, 'Y', .7, 1.3, arch=True, sill='marble'); books(m, 1.55, -1.40, .24, 4); books(m, -1.60, -1.35, .24, 3); flag(m, 1.80, -1.75, .2, 2.5, .8, fh=.5, turn=200)
    # a small round reading tower at the back
    round_tower(m, -1.35, 1.35, .58, 3.55, 1.35, n=8, z0=.2, over=.16)
    return m

def temple():
    m = Model('temple')
    for i in range(3): a = 1.96 - .20 * i; m.box((a * 2, a * 2 - .1, .18), 'marble', (0, 0, .09 + .18 * i), faces='xXyYZ')
    m.walls(-.98, .98, -.35, 1.28, .54, 2.55, 'plaster'); door(m, 0, -.38, .54, w=.95, h=1.5, tile='doorstrong', arch=True, frame='trim', step=False)
    for x, y in [(x, -1.22) for x in (-1.25, -.44, .44, 1.25)] + [(s * 1.25, y) for s in (-1, 1) for y in (-.35, .52, 1.32)]:
        m.box((.42, .42, .12), 'marble', (x, y, .60)); m.loft([(x, y, .66, .165), (x, y, 2.42, .135)], 'white', n=7, caps=(False, False)); m.loft([(x, y, 2.40, .14), (x, y, 2.55, .24)], 'gold', n=4, sq=9, caps=(False, False))
    m.box((3.05, 3.05, .26), 'marble', (0, .05, 2.68)); m.box((3.12, 3.12, .09), 'trim', (0, .05, 2.60), faces='xXyY', full=True)
    m.gable(0, .05, 2.80, 2.95, 2.95, .95, 'troof', axis='y', over=.14, thick=.16, sag=.0, gwall='plaster', rows=1, ridge='trim', ends='marble')
    with m.at((0, -1.55, 3.25)): m.plate(circle(.36, 10), .08, 'gold'); m.plate(circle(.29, 10), .15, 't_shield', edge='', uvbox=((-.29, -.29), (.29, .29)))
    m.loft([(0, -1.62, 4.08, .08), (0, -1.62, 4.20, .16), (0, -1.62, 4.34, .10)], 'gold', n=7); flames(m, 0, -1.62, 4.30, .15, .50)
    for s in (-1, 1): m.loft([(s * 1.62, -1.62, .18, .16), (s * 1.62, -1.62, .85, .12)], 'white', n=6); m.loft([(s * 1.62, -1.62, .85, .14), (s * 1.62, -1.62, 1.0, .26)], 'gold', n=7, capt='coal'); flames(m, s * 1.62, -1.62, .97, .18, .55); hanging(m, s * .84, -1.32, 2.45, w=.42, h=1.15, pole=False)
    for s in (-1, 1): hanging(m, s * 1.0, .10, 2.35, 'X' if s > 0 else 'x', .5, 1.2)
    return m

def storage_crate():
    m = Model('storage-crate'); ground(m, 1.95, 'dirt', 8, .04, sq=9)
    m.box((2.5, 1.9, 1.35), 'crate', (-.25, .55, .72), faces='xXyYZ'); [m.beam((-.25 + a * 1.25, .55 + b * .95, 0), (-.25 + a * 1.25, .55 + b * .95, 1.45), .16) for a in (-1, 1) for b in (-1, 1)]
    for z in (.10, 1.38): m.beam((-1.58, -.42, z), (1.08, -.42, z), .15); m.beam((-1.58, 1.52, z), (1.08, 1.52, z), .15); m.beam((-1.50, -.4, z), (-1.50, 1.5, z), .15); m.beam((1.0, -.4, z), (1.0, 1.5, z), .15)
    with m.at((-.25, 1.45, 1.46), rx(-18)): m.box((2.7, 2.05, .12), 'planks', (0, -1.0, .06), full=True); [m.box((.16, 2.1, .16), 'irondark', (x, -1.0, .06)) for x in (-.85, .85)]
    m.sheet([(-.75, -.52, .45), (.25, -.52, .45), (.25, -.52, 1.30), (-.75, -.52, 1.30)], 't_banner'); m.box((.24, .10, .28), 'gold', (-.25, -.50, 1.42))
    crate(m, 1.40, -.55, 0, .80, 10); crate(m, 1.35, -.50, .80, .52, -16); crate(m, -1.45, -1.35, 0, .65, -10); barrel(m, .35, -1.30, 0, .28, .72); barrel(m, 1.55, .55, 0, .26, .68); sack(m, -.55, -1.20, 0, .24); sack(m, -.15, -1.45, 0, .20); [m.box((.30, .14, .10), 'gold', (-1.45 + .1 * (i % 2), -1.35 + .12 * (i // 2 - .5), .70), taper=(.8, .8)) for i in range(3)]; flag(m, 1.80, 1.75, 0, 2.6, .85, fh=.55, turn=200)
    return m

def spike_trap():
    m = Model('spike-trap', 30)
    for s in (-1, 1): m.beam((-1.55, s * 1.45, .10), (1.55, s * 1.45, .10), .20); m.beam((s * 1.45, -1.55, .10), (s * 1.45, 1.55, .10), .20)
    m.sheet([(-1.4, -1.4, .07), (1.4, -1.4, .07), (1.4, 1.4, .07), (-1.4, 1.4, .07)], 'void')
    for i in range(3): m.beam((-1.4, -.92 + .92 * i, .11), (1.4, -.92 + .92 * i, .11), .22, .08)
    for i in range(4):
        for j in range(3): x, y = -1.05 + .70 * i, -.92 + .92 * j; h = m.rng.uniform(.62, .85); m.loft([(x, y, .10, .10), (x + m.rng.uniform(-.06, .06), y + m.rng.uniform(-.06, .06), h, 0)], 'blade', n=5, caps=(False, False))
    for a in (-1, 1):
        for b in (-1, 1): m.box((.34, .34, .26), 'irondark', (a * 1.45, b * 1.45, .13), taper=(.8, .8), top='t_plain')
    return m

def land_mine():
    m = Model('land-mine', 35); m.loft([(0, 0, 0, .72), (0, 0, .10, .74), (0, 0, .24, .56)], 'platedark', n=12, wrap=4); m.loft([(0, 0, .235, .46), (0, 0, .275, .44)], 't_plate', n=12, wrap=3); m.loft([(0, 0, .27, .24), (0, 0, .33, .22), (0, 0, .42, .13)], 'irondark', n=8); m.ball((0, 0, .43), (.12, .12, .10), 'p_red', n=7, rows=2)
    for k in range(6): a = k * math.pi / 3; c, s = math.cos(a), math.sin(a); m.loft([(c * .60, s * .60, .16, .05), (c * .80, s * .80, .27, .035)], 'iron', n=5, auto=True, capt='gold')
    return m

def healing_ward():
    m = Model('healing-ward', 50); m.loft([(0, 0, 0, .26), (0, 0, .08, .20)], 'mossrock', n=7); m.loft([(0, 0, .05, .11), (0, 0, .60, .10), (0, 0, 1.12, .12)], 'wood', n=6)
    m.loft([(0, 0, .62, .15), (0, 0, .78, .17), (0, 0, .92, .14)], 'wood', n=6); [m.box((.05, .03, .06), 'glowgreen', (s * .065, -.155, .80)) for s in (-1, 1)]; m.box((.12, .03, .03), 'void', (0, -.155, .70))
    for s in (-1, 1): m.tube([(s * .08, 0, 1.10), (s * .24, 0, 1.18), (s * .27, 0, 1.40), (s * .13, 0, 1.58)], [.045, .042, .03, 0], 'horn', n=5)
    m.ball((0, 0, 1.36), .135, 'glowgreen', n=8, rows=3); m.loft([(0, 0, .52, .135), (0, 0, .60, .135)], 't_plain', n=6, caps=(False, False))
    with m.at((0, -.13, 0)): m.plate([(-.09, .22), (0, .14), (.09, .22), (.09, .54), (-.09, .54)], .02, 't_hem')
    with m.at((0, .13, 0)): m.plate([(-.09, .22), (0, .14), (.09, .22), (.09, .54), (-.09, .54)], .02, 't_hem')
    for k in range(5): a = k * 1.257; m.loft([(math.cos(a) * .16, math.sin(a) * .16, .04, .05, .02), (math.cos(a) * .34, math.sin(a) * .34, .22, 0, 0)], 'leaf_lime', n=4, auto=True)
    return m

# ---------------------------------------------------------------- the ten tower levels share three looks
def tower_wood():
    m = Model('tower-level-1'); ground(m, 1.72, 'dirt', 9, .04, sq=2.6); legs4(m, 1.18, .82, 3.3, .22); m.box((2.35, 2.35, .16), 'planks', (0, 0, 3.36), full=True)
    for f, x, y in (('y', 0, -1.12), ('X', 1.12, 0), ('Y', 0, 1.12), ('x', -1.12, 0)):
        with facing(m, x, y, 3.78, f): m.box((2.24, .09, .68), 'planks', full=False, faces='yYZ')
        hanging(m, x * 1.06, y * 1.06, 4.02, f, .66, 1.05)
    for a in (-1, 1):
        for b in (-1, 1): post(m, a * 1.08, b * 1.08, 3.4, 5.0, .16); m.box((.52, .52, .24), 'rock', (a * 1.14, b * 1.14, .12), taper=(.8, .8))
    m.spire((0, 0), [(4.86, 1.62), (5.30, .98), (6.05, 0)], 'troof', n=4, sq=9); flag(m, 0, 0, 5.95, 1.15, .95, fh=.58)
    # the big crossbow
    m.beam((0, -1.35, 4.32), (0, .55, 4.32), .14); m.tube([(-.85, -.75, 4.34), (-.42, -1.08, 4.34), (.42, -1.08, 4.34), (.85, -.75, 4.34)], [.03, .055, .055, .03], 'wood', n=5); m.loft([(0, -1.35, 4.42, .045), (0, -1.75, 4.42, 0)], 'blade', n=4, auto=True)
    for i in range(8): z = .35 + i * .40; m.beam((-.24, -1.22 + .04 * i, z), (.24, -1.22 + .04 * i, z), .055, caps=False)
    for s in (-1, 1): m.beam((s * .24, -1.26, 0), (s * .24, -.94, 3.4), .07, caps=False)
    return m
def tower_stone():
    m = Model('tower-level-4')
    for a, b, r0, r1 in ((0, .55, 1.70, 1.55), (.55, 2.0, 1.50, 1.38), (2.0, 3.6, 1.38, 1.30)): m.loft([(0, 0, a, r0), (0, 0, b, r1)], 'stone', n=8, caps=(False, False))
    m.loft([(0, 0, .55, 1.56), (0, 0, .62, 1.52)], 'rock', n=8, caps=(False, True)); m.loft([(0, 0, 3.35, 1.32), (0, 0, 3.75, 1.58), (0, 0, 4.0, 1.58)], 'stone', n=8, caps=(False, True), capt='planks'); m.loft([(0, 0, 3.66, 1.62), (0, 0, 3.76, 1.62)], 'trim', n=8, caps=(True, True))
    for k in range(8):
        a = k * math.pi / 4 + math.pi / 8
        with m.at((math.cos(a) * 1.46, math.sin(a) * 1.46, 4.22), rz(math.degrees(a) + 90)): m.box((.62, .26, .48), 'stone', faces='xXyYZ', top='rock', full=True)
    door(m, 0, -1.42, .05, w=.85, h=1.45, tile='doorstrong', arch=True, frame='marble', step='small')
    for k, f in enumerate('XYx'): x, y = ((1.36, 0), (0, 1.36), (-1.36, 0))[k]; hanging(m, x, y, 3.15, f, .85, 1.65)
    hanging(m, 0, -1.40, 3.25, w=.85, h=1.15)
    for a in (-1, 1): m.beam((a * .55, .15, 4.0), (a * .55, .15, 5.75), .15); m.beam((a * .55, -.55, 4.0), (a * .55, -.55, 5.55), .15)
    m.gable(0, -.20, 5.50, 1.25, 1.20, .72, 'troof', over=.30, thick=.13, sag=.05, gwall='planks', rows=1); m.beam((0, -1.65, 4.80), (0, .5, 4.72), .17); m.tube([(-1.0, -.80, 4.82), (-.5, -1.22, 4.82), (.5, -1.22, 4.82), (1.0, -.80, 4.82)], [.035, .07, .07, .035], 'iron', n=5); m.loft([(0, -1.6, 4.92, .055), (0, -2.05, 4.94, 0)], 'blade', n=4, auto=True); flag(m, 0, -.20, 6.3, 1.1, .95, fh=.58)
    return m
def tower_crystal():
    m = Model('tower-level-7'); m.box((3.5, 3.5, .30), 'stone', (0, 0, .15), faces='xXyYZ', top='paving', full=True)
    for a, b, r0, r1 in ((.3, .9, 1.45, 1.28), (.9, 2.6, 1.24, 1.08), (2.6, 4.3, 1.08, .98)): m.loft([(0, 0, a, r0), (0, 0, b, r1)], 'stone', n=8, caps=(False, False))
    m.loft([(0, 0, .88, 1.32), (0, 0, 1.0, 1.32)], 'trim', n=8, caps=(True, True)); m.loft([(0, 0, 4.0, 1.0), (0, 0, 4.4, 1.38), (0, 0, 4.65, 1.38)], 'marble', n=8, caps=(False, True), capt='paving'); m.loft([(0, 0, 4.42, 1.42), (0, 0, 4.54, 1.42)], 'trim', n=8, caps=(True, True))
    for a in (-1, 1):
        for b in (-1, 1): m.loft([(a * 1.38, b * 1.38, .3, .30), (a * 1.38, b * 1.38, 2.0, .24)], 'stone', n=6, caps=(False, False)); m.spire((a * 1.38, b * 1.38), [(1.95, .40), (2.9, 0)], 't_plate', n=6, eave='gold', under='void', lip=.08); m.ball((a * 1.38, b * 1.38, 2.92), .08, 'gold', n=5, rows=1)
    door(m, 0, -1.26, .3, w=.80, h=1.4, tile='doorstrong', arch=True, frame='trim', step=False)
    for x, y, f in ((0, -1.12, 'y'), (1.12, 0, 'X'), (0, 1.12, 'Y'), (-1.12, 0, 'x')): hanging(m, x, y, 3.75, f, .78, 1.60 if f != 'y' else 1.35)
    # four golden arms hold a floating crystal
    for k in range(4): a = math.pi / 4 + k * math.pi / 2; c, s = math.cos(a), math.sin(a); m.tube([(c * 1.10, s * 1.10, 4.6), (c * 1.32, s * 1.32, 5.35), (c * 1.05, s * 1.05, 6.10), (c * .62, s * .62, 6.45)], [.13, .115, .085, 0], 'gold', n=5)
    m.loft([(0, 0, 4.95, 0), (0, 0, 5.65, .58), (0, 0, 6.85, 0)], 'magic', n=7, caps=(False, False)); m.loft([(0, 0, 4.64, .55), (0, 0, 4.72, .48)], 'glowyellow', n=8)
    for k in range(3): a = k * 2.09 + .5; crystal(m, math.cos(a) * .92, math.sin(a) * .92, 5.15 + .3 * k, .11, .42)
    return m

# ---------------------------------------------------------------- map buildings
def gold_factory():
    m = Model('gold-factory'); ground(m, 1.98, 'rock', 8, .04, sq=9); x0, x1, y0, y1 = -1.75, .95, -.35, 1.72
    m.walls(x0, x1, y0, y1, 0, 2.2, 'brick'); corners(m, x0, x1, y0, y1, 0, 2.2, .24, 'trim'); m.gable((x0 + x1) / 2, (y0 + y1) / 2, 2.2, 2.7, 2.07, 1.15, 'troof', over=.20, thick=.18, sag=.04, gwall='brick', rows=2, ridge='trim')
    m.loft([(1.38, 1.05, 0, .56), (1.38, 1.05, 1.4, .46)], 'brick', n=8, caps=(False, False)); m.loft([(1.38, 1.05, 1.4, .46), (1.38, 1.05, 3.1, .38), (1.38, 1.05, 4.5, .34)], 'brick', n=8, caps=(False, False)); m.loft([(1.38, 1.05, 4.35, .42), (1.38, 1.05, 4.6, .42)], 'gold', n=8, capt='coal'); m.loft([(1.38, 1.05, 2.4, .46), (1.38, 1.05, 2.55, .45)], 'gold', n=8, caps=(True, True))
    door(m, -1.05, -.38, .03, w=.95, h=1.5, tile='doorstrong', step='small'); 
    with m.at((.28, -.40, 0)): m.plate([(-.40, .30), (.40, .30), (.40, .95), (0, 1.25), (-.40, .95)], .12, 'fire', edge='rock'); m.box((1.0, .30, .14), 'rock', (0, -.08, .23))
    # molten gold pours into a mould
    m.beam((.28, -.55, .42), (.28, -1.15, .30), .20, .08, 'glowyellow'); m.box((.75, .42, .26), 'irondark', (.28, -1.32, .15)); m.box((.62, .30, .02), 'glowyellow', (.28, -1.32, .285))
    for i, (x, y, z) in enumerate(((1.10, -1.25, 0), (1.45, -1.25, 0), (1.80, -1.25, 0), (1.27, -1.25, .14), (1.62, -1.25, .14), (1.45, -1.25, .28), (1.10, -.75, 0), (1.45, -.75, 0), (1.27, -.75, .14))): m.box((.32, .40, .14), 'gold', (x, y, z + .10), taper=(.82, .88))
    hanging(m, -1.05, -.55, 2.15, w=.6, h=.42, pole=False); hanging(m, -1.82, .7, 2.0, 'x', .85, 1.35); hanging(m, -.4, 1.78, 2.0, 'Y', .85, 1.35); window(m, -.30, -.38, 1.62, w=.40, h=.50, sill='rock'); 
    with m.at((-.40, -.62, 2.85)): m.plate(circle(.36, 10), .12, 'gold'); m.plate(circle(.26, 10), .18, 't_plain', edge='')
    crate(m, -1.60, -1.35, s=.55, turn=10); m.ball((-1.60, -1.35, .55), (.24, .24, .14), 'gold', n=7, rows=1); m.ball((-.75, -1.45, .05), (.36, .30, .26), 'coal', n=7, rows=1); flag(m, 1.82, 1.80, 0, 2.6, .85, fh=.55, turn=200)
    return m

def equipment_camp():
    m = Model('equipment-camp'); ground(m, 1.98, 'dirt', 8, .04, sq=9); tent(m, -.92, .80, 1.75, 1.9, 1.75, 8); tent(m, 1.05, 1.02, 1.45, 1.5, 1.45, -12, 't_canvas')
    # armour on a stand
    X, Y = .25, -.65; m.beam((X, Y, 0), (X, Y, 1.40), .08); m.beam((X - .34, Y, 1.12), (X + .34, Y, 1.12), .07); m.loft([(X, Y, .62, .20, .15), (X, Y, .92, .26, .18), (X, Y, 1.14, .24, .17), (X, Y, 1.20, .11, .10)], 'plate', n=8, sq=2.6, front='t_shield'); m.loft([(X, Y, 1.30, .14), (X, Y, 1.46, .145), (X, Y, 1.58, .09), (X, Y, 1.64, 0)], 'iron', n=7, caps=(True, False)); [m.ball((X + s * .31, Y, 1.12), (.13, .13, .10), 'plate', n=6, rows=1) for s in (-1, 1)]
    rack(m, 1.35, -.70, -14, 3); rack(m, -1.35, -.95, 12, 2); wallshield(m, -1.35, -1.12, .62, r=.27, rim='gold')
    with m.at((-1.35, -1.08, .62), rz(180)): m.plate(circle(.29, 10), .03, 'planks')
    crate(m, -.55, -1.50, s=.55, turn=14); crate(m, 1.62, -1.52, s=.48, turn=-10); barrel(m, .98, -1.55, r=.22, h=.56)
    with m.at((-.55, -1.50, .60), rz(24)): sword_flat(m)
    anvil(m, .20, -1.55, -20); flag(m, -1.82, -1.80, 0, 2.9, .95, fh=.62)
    return m
def sword_flat(m):
    with m.at((-.35, 0, .02), ry(90)): sword(m, .85, .08)

def obelisk():
    m = Model('obelisk-of-power', 35)
    for i, a in enumerate((2.95, 2.45, 1.95)): m.box((a * 2, a * 2, .26), 'stone', (0, 0, .13 + .26 * i), faces='xXyYZ', top='paving', full=True)
    m.box((2.2, 2.2, .55), 'marble', (0, 0, 1.05), taper=(.9, .9)); m.loft([(0, 0, 1.28, 1.06), (0, 0, 1.42, 1.06)], 'trim', n=4, sq=40, caps=(False, True), capt='gold')
    m.loft([(0, 0, 1.40, .86), (0, 0, 3.6, .72)], 'rune', n=4, sq=40, caps=(False, False), wrap=4); m.loft([(0, 0, 3.6, .72), (0, 0, 5.9, .58)], 'rune', n=4, sq=40, caps=(False, False), wrap=4); m.loft([(0, 0, 3.52, .775), (0, 0, 3.68, .765)], 'gold', n=4, sq=40, caps=(True, True)); m.loft([(0, 0, 5.85, .66), (0, 0, 6.0, .66), (0, 0, 7.05, 0)], 'gold', n=4, sq=40, caps=(True, False))
    m.loft([(0, 0, 7.12, 0), (0, 0, 7.42, .20), (0, 0, 7.95, 0)], 'magic', n=6, caps=(False, False))
    for a in (-1, 1):
        for b in (-1, 1):
            x, y = a * 2.25, b * 2.25; m.box((.75, .75, .40), 'stone', (x, y, .70), full=True, top='marble'); m.loft([(x, y, .9, .22), (x, y, 1.9, .16)], 'marble', n=6, caps=(False, False)); m.loft([(x, y, 1.85, .17), (x, y, 2.0, .30)], 'gold', n=6, capt='gold'); crystal(m, x, y, 2.02, .22, .85); t = math.degrees(math.atan2(b, a)) + 90
            with m.at((x, y, 0), rz(t)), m.at((0, -.24, 0)): m.plate([(-.17, 1.05), (0, .92), (.17, 1.05), (.17, 1.80), (-.17, 1.80)], .03, 't_hem')
    for x, y, f in ((0, -2.0, 'y'), (2.0, 0, 'X'), (0, 2.0, 'Y'), (-2.0, 0, 'x')):
        with facing(m, x, y, 0, f): [m.box((1.3, .32, .26 * (2 - i)), 'stone', (0, -.45 - .32 * i, .13 * (2 - i)), faces='xXyZ', top='paving', full=True) for i in range(2)]
        hanging(m, x * .56, y * .56, 1.36, f, .7, .50, pole=False)
    return m

# ---------------------------------------------------------------- rebels: black timber, iron and bone
def rebel_guard_tower():
    m = Model('rebel-guard-tower'); ground(m, 1.80, 'dirt', 9, .04, sq=2.6); r = 1.35
    for k in range(12):                                            # a ring of leaning black trunks
        a = k * math.pi / 6; c, s = math.cos(a), math.sin(a); h = 1.15 + .25 * (k % 2)
        if k == 9: continue
        m.loft([(c * 1.55, s * 1.55, 0, .17), (c * 1.66, s * 1.66, h, .13)], 'deadbark', n=5, caps=(False, False)); m.loft([(c * 1.66, s * 1.66, h, .13), (c * 1.72, s * 1.72, h + .38, 0)], 'irondark', n=5, caps=(False, False))
    m.loft([(0, 0, 0, 1.15), (0, 0, 1.9, .95)], 'stone', n=6, caps=(False, False)); m.loft([(0, 0, 1.9, .95), (0, 0, 3.7, .84)], 'planks', n=6, caps=(False, False))
    for k in range(6): a = k * math.pi / 3 - math.pi / 2 + math.pi / 6; c, s = math.cos(a), math.sin(a); m.beam((c * 1.18, s * 1.18, 0), (c * .92, s * .92, 3.8), .16, tile='deadbark'); m.beam((c * .85, s * .85, 3.1), (c * 1.35, s * 1.35, 3.85), .12, tile='deadbark')
    m.loft([(0, 0, 3.75, 1.45), (0, 0, 3.92, 1.45)], 'planks', n=6, capt='planks')
    for k in range(6):
        a = k * math.pi / 3 - math.pi / 2; c, s = math.cos(a), math.sin(a)
        with m.at((c * 1.25, s * 1.25, 0), rz(math.degrees(a) + 90)): m.box((1.30, .10, .62), 'planks', (0, 0, 4.22), faces='yYZxX'); m.box((.62, .06, .62), 't_banner', (0, -.07, 4.18), faces='yxXz'); m.loft([(-.62, -.02, 4.45, .06), (-.66, -.10, 5.0, 0)], 'irondark', n=4)
    for k in range(3): a = k * 2.094 + .5; m.beam((math.cos(a) * .9, math.sin(a) * .9, 3.9), (math.cos(a) * .75, math.sin(a) * .75, 5.4), .13, tile='deadbark')
    m.spire((0, 0), [(5.22, 1.50), (5.60, .88), (6.55, 0)], 'troof', n=6); door(m, 0, -1.02, .02, w=.75, h=1.35, tile='doorstrong', step=False); m.loft([(0, 0, 6.4, .05), (0, 0, 7.1, 0)], 'irondark', n=4)
    from heroes import skull
    for s in (-1, 1): m.tube([(s * .16, -1.28, 2.32), (s * .42, -1.30, 2.45), (s * .55, -1.34, 2.78)], [.06, .05, 0], 'horn', n=5)
    m.at((0, -1.05, 2.25)).__enter__(); skull(m, (0, 0, 0), 2.2, 'void'); m.R, m.T = m.stack.pop(); flag(m, 0, 0, 6.3, 1.1, .85, fh=.5, knob='irondark')
    return m

def rebel_barracks():
    m = Model('rebel-barracks'); ground(m, 1.98, 'dirt', 8, .04, sq=9); x0, x1, y0, y1 = -1.70, 1.70, -.35, 1.65
    m.walls(x0, x1, y0, y1, 0, 1.65, 'planks'); [m.beam((x, y, 0), (x, y, 1.75), .24, tile='deadbark') for x in (x0, x1) for y in (y0, y1)]; m.gable(0, .65, 1.70, 3.4, 2.0, 1.55, 'shingle', over=.22, thick=.20, sag=.18, gwall='planks', rows=2, ends='beam')
    # hides and a band of team cloth over the roof
    for s in (-1, 1): 
        f = (lambda x, t: V(x, .65 + s * (1.22 - 1.22 * t), 1.70 + .20 + 1.55 * t - .20 * math.sin(math.pi * t) + .16))
        for i in range(2): a, b = i / 2, (i + 1) / 2; Q = [f(-.42, a), f(.42, a), f(.42, b), f(-.42, b)]; Q = Q if s < 0 else [Q[1], Q[0], Q[3], Q[2]]; m.sheet(Q, 't_cloth')
    for e in (-1, 1):
        for i in range(3): m.tube([(e * 1.60 - e * .55 * i, .65, 3.30), (e * 1.72 - e * .55 * i, .60, 3.75), (e * 1.86 - e * .55 * i, .50, 4.05)], [.10, .075, 0], 'irondark', n=5)
    door(m, 0, -.38, .02, w=1.10, h=1.42, tile='doorstrong', step=False, frame='beam'); from heroes import skull
    m.at((0, -.68, 2.02)).__enter__(); skull(m, (0, 0, 0), 2.0, 'fire'); m.R, m.T = m.stack.pop(); [m.tube([(s * .16, -.62, 2.10), (s * .42, -.66, 2.18), (s * .55, -.72, 2.50)], [.06, .05, 0], 'horn', n=5) for s in (-1, 1)]
    for s in (-1, 1):
        hanging(m, s * 1.15, -.45, 1.60, w=.62, h=1.15); m.loft([(s * .82, -1.05, 0, .10), (s * .82, -1.05, .95, .08)], 'deadbark', n=5); m.loft([(s * .82, -1.05, .93, .12), (s * .82, -1.05, 1.12, .24)], 'irondark', n=6, capt='coal'); flames(m, s * .82, -1.05, 1.08, .18, .55); hanging(m, s * 1.76, .65, 1.55, 'X' if s > 0 else 'x', .8, 1.1)
        for i in range(4): y = -1.80 + i * .36; m.loft([(s * 1.80, y, 0, .13), (s * 1.84, y, .85 + .16 * (i % 2), .11)], 'deadbark', n=5, caps=(False, False)); m.loft([(s * 1.84, y, .85 + .16 * (i % 2), .11), (s * 1.86, y, 1.25 + .16 * (i % 2), 0)], 'irondark', n=5, caps=(False, False))
    rack(m, -1.18, -1.52, 10, 3); crate(m, 1.15, -1.55, s=.5, turn=14); flag(m, 1.80, -.36, 0, 3.3, .9, fh=.6, turn=200, knob='irondark')
    return m

# ---------------------------------------------------------------- things that lie on the ground (about knee high, so they can be seen from the game's camera)
def item_rock():
    m = Model('item-rock', 28); [lump(m, c, r, 'rock', 6, 2, .15, (1, 1, .85), flat=True) for c, r in (((-.12, .02, .14), .24), ((.20, -.08, .10), .17), ((.05, .24, .10), .16))]; lump(m, (.0, .02, .34), .15, 'rock', 6, 2, .15, flat=True); return m
def item_wood():
    m = Model('item-wood'); logpile(m, 0, 0, 0, .85, .095, (3, 2), n=6); [m.tube([(x, -.32, .02), (x, -.22, .30), (x, 0, .38), (x, .22, .30), (x, .32, .02)], .022, 'rope', n=3, caps=(False, False)) for x in (-.22, .22)]; return m
def item_iron():
    m = Model('item-iron'); [m.box((.46, .19, .13), 'iron', p, taper=(.84, .76)) for p in ((0, -.22, .065), (0, 0, .065), (0, .22, .065))]
    with m.at((0, 0, .195), rz(90)): [m.box((.46, .19, .13), 'iron', (0, y, 0), taper=(.84, .76)) for y in (-.11, .11)]
    return m
def item_herb():
    m = Model('item-herb', 60)
    for k in range(7): a = k * .898; c, s = math.cos(a), math.sin(a); r = .34 if k % 2 else .26; P = [(c * .03 - s * .07, s * .03 + c * .07, .03), (c * .03 + s * .07, s * .03 - c * .07, .03), (c * r * .7 + s * .09, s * r * .7 - c * .09, .28), (c * r * 1.2, s * r * 1.2, .24), (c * r * .7 - s * .09, s * r * .7 + c * .09, .28)]; ids = [m.pt(p) for p in P]; back = [m.pt(p) for p in P]; U = [m.uvp('leaf_lime', *u) for u in ((.3, 0), (.7, 0), (1, .6), (.5, 1), (0, .6))]; m.face(ids, U); m.face(back[::-1], U[::-1])
    for x, y, h in ((0, 0, .52), (.12, .06, .40), (-.10, .07, .43)): m.loft([(x * .4, y * .4, .02, .018), (x, y, h, .014)], 'stem', n=3, caps=(False, False)); m.loft([(x, y, h - .04, .02), (x, y, h + .03, .09), (x, y, h + .08, .03)], 'p_blue', n=6, capt='p_yellow')
    return m
def item_firestone():
    m = Model('item-firestone', 25); lump(m, (0, 0, .09), .27, 'rock', 7, 2, .15, (1, 1, .6), flat=True)
    for x, y, r, h, t in ((0, 0, .13, .58, 0), (.15, -.06, .085, .36, 24), (-.14, .03, .09, .40, -20), (.02, .15, .075, .30, -6)):
        with m.at((x, y, .10), ry(t)): crystal(m, 0, 0, 0, r, h, 'fire', 5, .5)
    return m
def item_gem():
    m = Model('item-gem', 20); m.loft([(0, 0, .08, .06), (0, 0, .36, .27), (0, 0, .50, .20), (0, 0, .55, .10)], 'magic', n=6, caps=(False, True), capt='white', phase=.2)
    m.loft([(0, 0, 0, .22), (0, 0, .06, .20), (0, 0, .11, .10)], 'gold', n=8, caps=(False, False))
    for k in range(3): a = k * 2.094 + .72; c, s = math.cos(a), math.sin(a); m.tube([(c * .12, s * .12, .06), (c * .27, s * .27, .22), (c * .29, s * .29, .38)], [.035, .03, 0], 'gold', n=4)
    return m
def item_chest():
    m = Model('item-chest'); m.box((.72, .46, .30), 'planks', (0, 0, .16), full=True); P = [(-.23, .31), (-.21, .43), (-.10, .51), (.10, .51), (.21, .43), (.23, .31)]
    for (a, z0), (b, z1) in zip(P, P[1:]): m.sheet([(-.36, a, z0), (.36, a, z0), (.36, b, z1), (-.36, b, z1)], 'planks')
    for s in (-1, 1): I = [m.pt((s * .36, a, z)) for a, z in P]; m.face(I, [m.uvp('beam', .2 * i, .5) for i in range(6)]) if s < 0 else m.face(I[::-1], [m.uvp('beam', .2 * i, .5) for i in range(6)])
    for x in (-.27, .27): m.box((.07, .49, .32), 'gold', (x, 0, .165), faces='yYxX'); [m.beam((x, a * 1.05, z0 + .01), (x, b * 1.05, z1 + .01), .07, .03, 'gold', caps=False, up=(0, 0, 1)) for (a, z0), (b, z1) in zip(P, P[1:])]
    m.box((.15, .05, .17), 'gold', (0, -.25, .33)); m.box((.04, .02, .06), 'void', (0, -.28, .31)); return m
def item_bag():
    m = Model('item-bag', 55); m.loft([(0, 0, 0, .20), (0, 0, .12, .29), (0, 0, .28, .26), (.01, 0, .40, .09), (.02, 0, .52, .17)], 'l_tan', n=8, capt='l_dark'); m.loft([(.01, 0, .37, .115), (.01, 0, .425, .115)], 'gold', n=8, caps=(False, False)); [m.ball((x, y, .035), (.06, .06, .035), 'gold', n=6, rows=1) for x, y in ((.30, -.16), (.18, -.30), (-.26, -.22))]; return m

HERO_BUILDS = {'hideout': hideout, 'forge': forge, 'library': library, 'temple': temple, 'storage-crate': storage_crate, 'spike-trap': spike_trap, 'land-mine': land_mine, 'healing-ward': healing_ward, 'tower-level-1': tower_wood, 'tower-level-4': tower_stone, 'tower-level-7': tower_crystal,
               'gold-factory': gold_factory, 'equipment-camp': equipment_camp, 'obelisk-of-power': obelisk, 'rebel-guard-tower': rebel_guard_tower, 'rebel-barracks': rebel_barracks}
for a, base in ((2, 1), (3, 1), (5, 4), (6, 4), (8, 7), (9, 7), (10, 7)): HERO_BUILDS[f'tower-level-{a}'] = {'same': f'tower-level-{base}', 'scale': 1 + round(.05 * (a - base), 2)}
HERO_BUILDS['rebel-improved-guard-tower'] = {'same': 'rebel-guard-tower', 'scale': 1.06}; HERO_BUILDS['rebel-long-range-tower'] = {'same': 'rebel-guard-tower', 'scale': 1.12}
ITEMS = {'item-rock': item_rock, 'item-wood': item_wood, 'item-iron': item_iron, 'item-herb': item_herb, 'item-firestone': item_firestone, 'item-gem': item_gem, 'item-chest': item_chest, 'item-bag': item_bag}
