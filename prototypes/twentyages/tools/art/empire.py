"""What an empire sees in its first hours: town buildings, better walls and towers, and the soldiers of the middle ages up to the first guns."""
import math, contextlib
from kitmath import V, norm, rx, ry, rz
import kit
from kit import Model, circle
from gear import *
from buildings import *
import buildings as D, creatures as C, people as P, heroes as H, rigs
from people import B, side, HANDR, HANDL, basic, skirt, belt, head, hair, helm, pad, hood, arm, torso
from fortress import fan, breast, tassets, pauldron
from power import slab, stack, pipe, lamp, hall, sign, warning
from places import crystal, tent, books

@contextlib.contextmanager
def swapped(**k):
    old = Model.SWAP; Model.SWAP = dict(old, **k)
    try: yield
    finally: Model.SWAP = old
@contextlib.contextmanager
def tinted(**k):
    """Multiply these textures by a colour (0..1 each) for the parts made inside this block."""
    old = Model.TINT; Model.TINT = dict(old, **k)
    try: yield
    finally: Model.TINT = old
def variant(fn, name, extra=None, **k):
    """The same model in other materials, under another name, with a few parts added."""
    def make():
        with swapped(**k): r = fn()
        m = r[0] if isinstance(r, tuple) else r; m.name = name
        if extra: extra(m)
        return r
    return make

# ---------------------------------------------------------------- town buildings (4 x 4 m)
def theatre():
    m = Model('theatre'); m.box((3.92, 3.92, .20), 'marble', (0, 0, .10), faces='xXyYZ', top='paving'); m.box((3.2, .9, .16), 'marble', (0, -1.42, .28)); x0, x1, y0, y1 = -1.62, 1.62, -.55, 1.80
    m.walls(x0, x1, y0, y1, .2, 2.7, 'plaster'); corners(m, x0, x1, y0, y1, .2, 2.7, .22, 'marble'); m.box((3.6, 2.7, .16), 'marble', (0, .62, 2.74)); m.gable(0, .65, 2.8, 3.3, 2.4, .95, 'troof', over=.16, thick=.15, sag=.02, gwall='plaster', rows=2, ends='marble', ridge='gold')
    for x in (-1.40, -.62, .62, 1.40): m.loft([(x, -1.52, .36, .19), (x, -1.52, .48, .15), (x, -1.52, 2.30, .125), (x, -1.52, 2.42, .19)], 'marble', n=8)
    m.box((3.3, 1.25, .20), 'marble', (0, -1.18, 2.52)); m.gable(0, -1.10, 2.62, 1.55, 3.2, .85, 'troof', axis='y', over=.10, thick=.13, sag=0, gwall='marble', rows=1, ends='gold', ridge=None)
    for s in (-1, 1):                                              # the two masks, and curtains drawn back
        with m.at((s * .30, -1.92, 2.92), ry(s * 12)):
            m.plate([(-.17, .20), (-.17, -.02), (0, -.24), (.17, -.02), (.17, .20)][::1], .07, 'white' if s < 0 else 'gold'); [m.box((.07, .03, .045), 'void', (e * .075, -.09, .07), faces='yxXzZ') for e in (-1, 1)]; [m.box((.075, .03, .04), 'void', (e * .045, -.09, -.10), faces='yxXzZ') for e in (0,)]; [m.box((.035, .03, .07), 'void', (e * .06, -.09, -.115 if s < 0 else -.07), faces='yxXzZ') for e in (-1, 1)]
        m.loft([(s * .56, -.62, .36, .22, .07), (s * .50, -.62, 1.1, .12, .06), (s * .34, -.62, 2.1, .30, .07)], 't_cloth', n=6); hanging(m, s * 1.02, -.60, 2.30, w=.42, h=1.3)
    door(m, 0, -.56, .30, w=1.0, h=1.6, tile='doorstrong', frame='gold', step=False, arch=True)
    for s in (-1, 1): [window(m, s * 1.64, y, 1.55, 'X' if s > 0 else 'x', .5, .95, arch=True, sill='marble') for y in (.1, 1.15)]; m.loft([(s * 1.72, -1.75, .2, .13), (s * 1.72, -1.75, .95, .09)], 'marble', n=6); flames(m, s * 1.72, -1.75, .95, .13, .4)
    [window(m, x, 1.82, 1.55, 'Y', .5, .95, arch=True, sill='marble') for x in (-.95, 0, .95)]; flag(m, 0, .65, 3.7, 1.1, .85, fh=.5); return m

def church():
    m = Model('church'); m.box((3.4, 3.9, .16), 'rock', (0, 0, .08), faces='xXyYZ', top='paving'); x0, x1, y0, y1 = -1.05, 1.05, -.75, 1.75
    m.walls(x0, x1, y0, y1, .16, 2.05, 'stone'); m.gable(0, .5, 2.05, 2.5, 2.1, 1.5, 'troof', axis='y', over=.16, thick=.15, sag=.04, gwall='stone', rows=2, ends='marble', ridge='trim')
    for s in (-1, 1):
        for y in (-.62, .45, 1.6): m.box((.42, .24, 1.75), 'stone', (s * 1.20, y, 1.0), taper=(.45, .8), shear=(-s * .08, 0), faces='xXyYZ', top='rock')
        for y in (-.08, 1.02):
            f = 'X' if s > 0 else 'x'; window(m, s * 1.08, y, 1.20, f, .44, 1.05, arch=True, sill='marble')
    with m.at((0, 1.78, 1.9), rz(180)): m.plate(circle(.52, 10), .08, 'marble'); m.plate(circle(.42, 10), .12, 'windowlit', edge='')
    # the bell tower with its tall spire
    m.box((1.30, 1.10, 3.3), 'stone', (0, -1.22, 1.75), faces='xXyY', full=False); m.box((1.46, 1.26, .14), 'marble', (0, -1.22, 2.35)); m.box((1.46, 1.26, .16), 'marble', (0, -1.22, 3.42))
    for x, y in ((-.52, -1.64), (.52, -1.64), (-.52, -.80), (.52, -.80)): m.box((.20, .20, .72), 'marble', (x, y, 3.82), faces='xXyY')
    m.loft([(0, -1.22, 3.58, .27), (0, -1.22, 3.72, .20), (0, -1.22, 3.98, .15), (0, -1.22, 4.08, 0)], 'gold', n=8); m.spire((0, -1.22), [(4.18, .92), (4.66, .52), (6.6, 0)], 'troof', n=4, sq=9)
    for a in range(0, 180, 45):                                    # a golden sun on the tip
        with m.at((0, -1.22, 6.72), ry(a)): m.loft([(0, 0, -.27, 0), (0, 0, 0, .06), (0, 0, .27, 0)], 'gold', n=4)
    m.ball((0, -1.22, 6.72), (.12, .08, .12), 'gold', n=8, rows=1)
    door(m, 0, -1.78, .10, w=.72, h=1.35, tile='doorstrong', arch=True, frame='marble', step=False)
    with m.at((0, -1.80, 2.86)): m.plate(circle(.32, 10), .08, 'marble'); m.plate(circle(.25, 10), .12, 'windowlit', edge='')
    [hanging(m, s * .46, -1.82, 2.28, w=.26, h=.95) for s in (-1, 1)]
    for x, y in ((-1.42, -1.45), (-1.42, -1.05), (1.42, -1.25)): m.box((.24, .10, .36), 'rock', (x, y, .30), taper=(.7, 1))
    return m

def tavern():
    m = Model('tavern'); ground(m, 1.96, 'cobble', 8, .05, sq=6); x0, x1, y0, y1 = -1.55, .95, -.75, 1.65; m.walls(x0, x1, y0, y1, 0, 1.55, 'stone')
    a, b, c, d = x0 - .16, x1 + .16, y0 - .22, y1 + .1; m.walls(a, b, c, d, 1.55, 2.75, 'plaster'); frame_wall(m, a, b, c, d, 1.55, 2.75, (-.65, .25)); m.gable((a + b) / 2, (c + d) / 2, 2.75, b - a, d - c, 1.65, 'troof', over=.26, thick=.17, sag=.22, gwall='plaster', rows=2)
    door(m, -.62, y0 - .02, .05, w=.82, h=1.30, arch=True, frame='beam'); window(m, .32, y0 - .02, .92, w=.62, h=.55); [window(m, x, c - .02, 2.12, w=.46, h=.55, shutters='t_plain') for x in (-1.12, .55)]; window(m, -.26, c - .02, 2.12, w=.46, h=.55)
    for f, x in (('x', a - .02), ('X', b + .02)): [window(m, x, y, 2.15, f, .46, .55) for y in (0, .95)]; window(m, x, .45, 3.35, f, .42, .5)
    chimney(m, -1.15, 1.05, 2.8, 4.75, .52, 'brick')
    # a big mug hangs over the street
    m.beam((.98, c, 2.62), (.98, -1.72, 2.62), .10); m.beam((.98, c, 2.25), (.98, -1.25, 2.60), .07)
    with m.at((.98, -1.42, 2.12), rz(90)): m.beam((0, 0, .32), (0, 0, .50), .03, tile='irondark'); m.plate(circle(.40, 10), .09, 't_plate', edge='gold', back='t_plate')
    for s in (-1, 1): m.box((.03, .30, .32), 'wood', (.98 + s * .07, -1.44, 2.10)); m.box((.04, .34, .10), 'white', (.98 + s * .075, -1.44, 2.29)); m.box((.03, .07, .20), 'wood', (.98 + s * .07, -1.24, 2.10))
    # the yard: barrels on their sides, a table with mugs
    for x, y, z in ((1.45, .55, .30), (1.45, 1.15, .30), (1.45, .85, .78)): m.loft([(x - .38, y, z, .23), (x, y, z, .28), (x + .38, y, z, .23)], 'staves', n=8, auto=True, capt='wood')
    m.loft([(1.35, -.95, .60, .42), (1.35, -.95, .68, .42)], 'planks', n=8, capt='wood'); m.beam((1.35, -.95, .0), (1.35, -.95, .6), .14); [m.loft([(1.35 + x, -.95 + y, .68, .06), (1.35 + x, -.95 + y, .82, .06)], 'wood', n=6, capt='white') for x, y in ((-.15, .1), (.15, -.12))]
    [m.loft([(x, y, 0, .13), (x, y, .36, .15)], 'wood', n=6) for x, y in ((.92, -1.32), (1.72, -1.42), (1.80, -.55))]; barrel(m, -1.62, -1.32, r=.24, h=.62); hanging(m, -1.30, c - .1, 1.62, w=.36, h=.75); lamp(m, -1.55, -1.75, 0, 1.3, 'glowyellow'); return m

def stall(m, x, y, turn, goods, tile='t_stripe', w=1.35, d=.95):
    with m.at((x, y, 0), rz(turn)):
        for sx in (-1, 1): m.beam((sx * w / 2, -d / 2, 0), (sx * w / 2, -d / 2, 1.35), .08); m.beam((sx * w / 2, d / 2, 0), (sx * w / 2, d / 2, 1.80), .08)
        m.box((w - .06, .58, .55), 'planks', (0, -.10, .29), top='wood', full=True); a, b = [(-w * .58, -d * .72, 1.24), (w * .58, -d * .72, 1.24)], [(w * .58, d * .62, 1.84), (-w * .58, d * .62, 1.84)]
        m.sheet(a + b, tile); m.sheet([(p[0], p[1], p[2] - .03) for p in (a[1], a[0], b[1], b[0])], 'canvas'); n = 6
        for i in range(n): q = -w * .58 + w * 1.16 * i / n; e = w * 1.16 / n; [m.sheet([(q + (e if k else 0), -d * .72 + .004 * k, 1.08), (q + (0 if k else e), -d * .72 + .004 * k, 1.08), (q + (0 if k else e), -d * .72 + .004 * k, 1.25), (q + (e if k else 0), -d * .72 + .004 * k, 1.25)], 't_plain' if i % 2 else 'white') for k in (0, 1)]
        for i, t in enumerate(goods):
            q = -w * .34 + w * .68 * i / max(1, len(goods) - 1); m.box((.30, .42, .12), 'crate', (q, -.10, .62)); [m.ball((q + u, -.10 + v, .72), .085, t, n=5, rows=1) for u, v in ((-.07, -.10), (.07, -.08), (-.06, .08), (.08, .09))]
def marketplace():
    m = Model('marketplace'); ground(m, 1.97, 'cobble', 8, .06, sq=9)
    stall(m, -1.12, .98, 25, ('p_red', 'leaf_lime', 'p_yellow')); stall(m, 1.12, .98, -25, ('c_purple', 'gold', 'p_blue')); stall(m, -1.25, -.95, 72, ('bone', 'c_linen')); stall(m, 1.25, -.95, -72, ('p_yellow', 'cabbage'))
    m.loft([(0, 0, .05, .52), (0, 0, .42, .48)], 'stone', n=8, caps=(False, False)); m.loft([(0, 0, .40, .54), (0, 0, .50, .52)], 'marble', n=8, capt='water'); m.loft([(0, 0, .45, .16), (0, 0, 1.15, .11), (0, 0, 1.25, .24)], 'marble', n=8, capt='water'); m.loft([(0, 0, 1.2, .08), (0, 0, 1.55, .10), (0, 0, 1.75, 0)], 'gold', n=6)
    for x, y, s, t in ((.15, 1.62, .40, 10), (.52, 1.55, .34, 40), (-.42, -1.60, .38, 20)): crate(m, x, y, s=s, turn=t)
    barrel(m, .45, -1.62); sack(m, -.05, -1.72, 0, .17); sack(m, -.32, 1.66, 0, .17); flag(m, 0, 0, 1.3, 1.9, .95, fh=.6); return m

def apartment():
    m = Model('apartment'); slab(m, 1.95, .14); x0, x1, y0, y1 = -1.60, 1.60, -1.15, 1.60; m.walls(x0, x1, y0, y1, .14, 4.6, 'brick'); corners(m, x0, x1, y0, y1, .14, 4.65, .24, 'rock')
    for z in (1.62, 3.12): ring_beam(m, x0, x1, y0, y1, z, .16, .12, 'marble')
    m.box((3.5, 3.05, .20), 'marble', (0, .225, 4.70)); m.box((3.1, 2.6, .12), 't_plate', (0, .225, 4.84), top='t_plate', full=True)
    for z in (.95, 2.40, 3.88):
        for x in (-1.02, 1.02): window(m, x, y0 - .02, z, w=.56, h=.80, sill='marble')
        if z > 1: window(m, 0, y0 - .02, z, w=.50, h=.80, sill='marble'); [m.box((.80, .42, .07), 'rock', (s * 1.02, y0 - .22, z - .47)) for s in (-1, 1)]; [m.box((.80, .04, .26), 'irondark', (s * 1.02, y0 - .42, z - .30)) for s in (-1, 1)]; [m.ball((s * 1.02 + d, y0 - .36, z - .12), .10, t, n=5, rows=1) for s in (-1, 1) for d, t in ((-.2, 'leaf_lime'), (.15, 'p_red'))]
        for f, x in (('x', x0 - .02), ('X', x1 + .02)): [window(m, x, y, z, f, .5, .72, sill='marble') for y in (-.45, .75)]
        [window(m, x, y1 + .02, z, 'Y', .5, .72, sill='marble') for x in (-.8, .8)]
    door(m, 0, y0 - .02, .14, w=.80, h=1.20, tile='doorstrong', frame='marble', step=True); m.box((1.15, .60, .09), 't_plate', (0, y0 - .30, 1.50))
    m.loft([(.85, .85, 5.15, .36), (.85, .85, 5.80, .36)], 'staves', n=9); m.loft([(.85, .85, 5.80, .42), (.85, .85, 6.15, 0)], 't_plate', n=9, caps=(True, False)); [m.beam((.85 + a * .24, .85 + b * .24, 4.86), (.85 + a * .24, .85 + b * .24, 5.18), .07, tile='irondark') for a in (-1, 1) for b in (-1, 1)]
    chimney(m, -1.05, .95, 4.8, 5.5, .42, 'brick'); hanging(m, 0, y0 - .10, 4.55, w=.56, h=.78); lamp(m, -1.65, -1.70, .1, 1.25, 'glowyellow'); return m

def villa():
    m = Model('villa'); ground(m, 1.97, 'grass', 8, .08, sq=9); m.box((3.3, 2.6, .18), 'paving', (.10, .45, .15)); x0, x1, y0, y1 = -1.40, 1.55, -.30, 1.60
    m.walls(x0, x1, y0, y1, .2, 1.75, 'plaster'); corners(m, x0, x1, y0, y1, .2, 1.8, .16, 'marble'); m.gable(.075, .65, 1.75, 2.95, 1.9, .80, 'troof', over=.28, thick=.15, sag=.02, gwall='plaster', rows=2, ridge='trim', ends='white')
    m.walls(-1.35, -.20, -.10, 1.05, 1.75, 2.85, 'plaster'); m.spire((-.775, .475), [(2.85, .86), (3.5, 0)], 'troof', n=4, sq=9); [window(m, x, y, 2.42, f, .42, .55, arch=True, sill='marble') for x, y, f in ((-.775, -.12, 'y'), (-1.37, .47, 'x'), (-.18, .47, 'X'))]
    for x in (-.10, .72, 1.52): m.loft([(x, -.92, .22, .11), (x, -.92, 1.42, .085), (x, -.92, 1.52, .13)], 'marble', n=7)
    m.sheet([(-.32, -1.10, 1.50), (1.75, -1.10, 1.50), (1.75, -.28, 1.86), (-.32, -.28, 1.86)], 'troof', full=True); m.sheet([(1.75, -1.10, 1.46), (-.32, -1.10, 1.46), (-.32, -.28, 1.82), (1.75, -.28, 1.82)], 'planks'); m.beam((-.34, -1.10, 1.50), (1.77, -1.10, 1.50), .10, .10, 'marble')
    door(m, .72, -.32, .22, w=.72, h=1.22, arch=True, frame='marble', step=False); window(m, -.75, -.32, 1.02, w=.60, h=.75, arch=True, shutters='t_plain', sill='marble'); [window(m, 1.57, y, 1.0, 'X', .5, .75, arch=True, sill='marble') for y in (.2, 1.05)]; [window(m, x, 1.62, 1.0, 'Y', .5, .75, arch=True, sill='marble') for x in (-.7, .75)]
    m.box((1.12, .78, .10), 'marble', (-1.12, -1.35, .13)); m.box((.92, .58, .03), 'water', (-1.12, -1.35, .195), faces='Z')
    for x, y in ((.45, -1.70), (.95, -1.70), (1.45, -1.70)): m.box((.46, .26, .36), 'leaf_oak', (x, y, .24))
    for x, y in ((1.75, -1.15), (-1.72, .4)): m.loft([(x, y, .05, .05), (x, y, .3, .05)], 'bark', n=5); m.loft([(x, y, .28, .16), (x, y, .75, .20), (x, y, 1.75, 0)], 'pine', n=6)
    flag(m, -.775, .475, 3.4, .95, .7, fh=.42); return m

def mansion():
    m = Model('mansion'); m.box((3.92, 3.92, .14), 'paving', (0, 0, .07)); 
    for s in (-1, 1):                                              # two wings step forward
        x = s * 1.32; m.walls(x - .55, x + .55, -1.0, 1.65, .14, 2.85, 'brick'); corners(m, x - .55, x + .55, -1.0, 1.65, .14, 2.9, .18, 'marble'); m.gable(x, .325, 2.85, 2.65, 1.1, 1.05, 'troof', axis='y', over=.14, thick=.14, sag=.02, gwall='brick', rows=1, ends='white', ridge='trim')
        for z in (.98, 2.22): window(m, x, -1.03, z, w=.60, h=.85, sill='marble', arch=z > 2); [window(m, x + s * .57, y, z, 'X' if s > 0 else 'x', .48, .80, sill='marble') for y in (-.4, .45, 1.2)]
        with m.at((x, -1.12, 3.28)): m.plate(circle(.20, 8), .08, 'white')
        chimney(m, s * .62, 1.15, 3.0, 4.75, .40, 'brick'); hanging(m, s * .70, -.62, 2.75, w=.30, h=1.1)
    m.walls(-.80, .80, -.45, 1.75, .14, 3.0, 'plaster', 'yY'); m.gable(0, .65, 3.0, 1.7, 2.2, 1.25, 'troof', over=.10, thick=.15, sag=.02, gwall='plaster', rows=2, ends='white', ridge='trim'); m.box((1.7, .14, .12), 'marble', (0, -.48, 1.62)); [window(m, x, 1.77, z, 'Y', .46, .75, sill='marble') for x in (-1.32, -.4, .4, 1.32) for z in (.98, 2.22)]
    for x in (-.62, .62): m.loft([(x, -1.05, .14, .14), (x, -1.05, 1.72, .11), (x, -1.05, 1.82, .17)], 'marble', n=8)
    m.box((1.62, .85, .14), 'marble', (0, -.82, 1.90)); m.box((1.55, .05, .22), 'white', (0, -1.20, 2.08)); door(m, 0, -.47, .14, w=.95, h=1.40, tile='doorstrong', frame='marble', step=True, double=True); window(m, 0, -.47, 2.45, w=.70, h=.85, arch=True, sill='marble')
    m.loft([(0, .65, 4.15, .30), (0, .65, 4.55, .28)], 'white', n=8, caps=(False, False)); m.spire((0, .65), [(4.55, .40), (4.85, .26), (5.2, 0)], 't_plate', n=8, eave='gold'); m.ball((0, .65, 5.26), .07, 'gold', n=6, rows=1)
    for s in (-1, 1): m.box((.95, .30, .34), 'leaf_oak', (s * 1.30, -1.68, .28)); m.loft([(s * .62, -1.62, .1, .16), (s * .62, -1.62, .30, .20)], 'marble', n=6, capt='leaf_lime'); m.ball((s * .62, -1.62, .45), .19, 'leaf_lime', n=6, rows=2)
    return m

def fire_department():
    m = Model('fire-department'); slab(m, 1.95, .14); x0, x1, y0, y1 = -1.75, .85, -.85, 1.65; m.walls(x0, x1, y0, y1, .14, 2.45, 'brick'); corners(m, x0, x1, y0, y1, .14, 2.5, .20, 'white'); m.box((2.8, 2.7, .18), 'white', (-.45, .40, 2.52)); m.gable(-.45, .40, 2.6, 2.6, 2.5, .95, 'troof', over=.12, thick=.15, sag=.02, gwall='brick', rows=2, ends='white', ridge='trim')
    for x in (-1.12, .22): m.box((.98, .08, 1.45), 'redmetal', (x, y0 - .03, .90), faces='yxXZ'); m.box((1.14, .10, .14), 'white', (x, y0 - .05, 1.70)); [m.box((.06, .10, 1.5), 'white', (x + s * .54, y0 - .05, .90)) for s in (-1, 0, 1)]; [m.box((.30, .03, .24), 'windowlit', (x + s * .26, y0 - .085, 1.32), faces='y') for s in (-1, 1)]; [m.box((.92, .02, .05), 'gold', (x, y0 - .075, z), faces='yzZ') for z in (.50, .85)]
    sign(m, -.45, y0 - .04, 2.12, 'y', 't_shield', .30, 'gold')
    # the lookout and hose tower, with a bell and red lamps
    X, Y = 1.32, .95; m.box((1.0, 1.1, 4.2), 'brick', (X, Y, 2.24), faces='xXyY', full=False); corners(m, X - .5, X + .5, Y - .55, Y + .55, .14, 4.4, .15, 'white'); m.box((1.24, 1.34, .16), 'white', (X, Y, 4.42)); [m.beam((X + a * .48, Y + b * .52, 4.5), (X + a * .48, Y + b * .52, 5.15), .10, tile='white') for a in (-1, 1) for b in (-1, 1)]
    m.loft([(X, Y, 4.62, .26), (X, Y, 4.78, .18), (X, Y, 5.0, .12), (X, Y, 5.08, 0)], 'gold', n=8); m.spire((X, Y), [(5.15, .84), (5.95, 0)], 'troof', n=4, sq=9); [window(m, x, y, z, f, .36, .62, sill='white') for z in (1.7, 3.3) for x, y, f in ((X, Y - .57, 'y'), (X + .52, Y, 'X'), (X, Y + .57, 'Y'))]; hanging(m, X, Y - .60, 2.95, w=.40, h=.80)
    for s in (-1, 1): m.ball((-.45 + s * 1.15, y0 - .12, 2.72), .11, 'p_red', n=6, rows=2)
    # ladder on a trestle, a water barrel, a coil of hose
    for s in (-1, 1): m.beam((1.38 + s * .16, -1.78, .16), (1.38 + s * .16, -.10, 1.70), .07, tile='wood')
    for i in range(6): t = (i + .7) / 6.6; y, z = -1.78 + 1.68 * t, .16 + 1.54 * t; m.beam((1.22, y, z), (1.54, y, z), .05, tile='wood', caps=False)
    barrel(m, -1.62, -1.55, .12, r=.24, h=.62); m.loft([(-.45, -1.52, .14, .28), (-.45, -1.52, .30, .28)], 'rope', n=9, capt='rings'); return m

def hut_ruin():
    m = Model('hut-ruin'); ground(m, 1.8, 'coal', 9, .04); q = [(-1.2, 1.2), (1.2, 1.2), (1.2, -1.2), (-1.2, -1.2)]
    for a, b, h0, h1 in ((q[0], q[1], 1.25, .55), (q[1], q[2], .55, .22), (q[2], (.45, -1.2), .30, .45), ((-.45, -1.2), q[3], .95, .60), (q[3], q[0], .75, 1.35)):
        A, C_ = V(*a, 0), V(*b, 0); d = norm(C_ - A); n = V(-d[1], d[0], 0) * .14; T = [(0, 1), (.36, .72), (.62, 1.18), (1, 1)]; hh = [h0 + (h1 - h0) * t for t, _ in T]; hh = [h * k for h, (_, k) in zip(hh, T)]
        for i in range(3):
            p0, p1 = A + (C_ - A) * T[i][0], A + (C_ - A) * T[i + 1][0]; z0, z1 = V(0, 0, hh[i]), V(0, 0, hh[i + 1])
            for s in (1, -1): Q = [p1 + n * s, p0 + n * s, p0 + n * s + z0, p1 + n * s + z1]; m.sheet(Q if s > 0 else [Q[1], Q[0], Q[3], Q[2]], 'plaster' if i % 2 else 'stone')
            m.sheet([p0 - n + z0, p1 - n + z1, p1 + n + z1, p0 + n + z0], 'coal')
        for p, h in ((A, hh[0]), (C_, hh[3])): m.box((.34, .34, h), 'stone', (p[0], p[1], h / 2), top='coal')
    for a, b, w in (((-1.15, 1.15, .1), (-.05, .15, 1.75), .17), ((1.1, .85, .05), (-.30, .35, 1.70), .16), ((-.9, -.9, .1), (.75, .55, .42), .17), ((.9, -.95, .06), (-.25, -.15, .30), .15), ((-.7, .9, .12), (.95, .15, .72), .14)): m.beam(a, b, w, tile='deadbark')
    m.box((1.1, .75, .08), 'thatch', (.35, -.45, .30), taper=(.8, .8)); m.box((.75, .55, .07), 'thatch', (-.55, .45, .42), taper=(.8, .8)); [m.ball((x, y, .12), r, 'rock', n=5, rows=1) for x, y, r in ((1.45, -.7, .20), (-1.5, -1.2, .16), (.3, -1.55, .18), (.62, -1.48, .12), (1.45, 1.35, .15))]; flames(m, -.12, .42, .15, .20, .55); return m

def training_grounds():
    m = Model('training-grounds'); ground(m, 1.97, 'dirt', 8, .06, sq=9); r = 1.86
    for a, b in (((-r, r), (r, r)), ((-r, r), (-r, -r)), ((r, r), (r, -r)), ((-r, -r), (-.6, -r)), ((.6, -r), (r, -r))): fence(m, a, b, .72, 1.0, .11, 2)
    m.loft([(0, -.15, .04, .92), (0, -.15, .10, .90)], 'sandrock', n=10, capt='sandrock'); [m.ball((math.cos(a) * .95, -.15 + math.sin(a) * .95, .08), .11, 'rock', n=5, rows=1) for a in (i * math.pi / 5 for i in range(10))]
    dummy(m, -.42, .02, 20); dummy(m, .45, -.05, -20); target(m, -1.30, 1.28, 22); target(m, 1.32, 1.28, -22); rack(m, -1.45, -.40, 90)
    m.walls(-.62, .62, .98, 1.70, .05, 1.45, 'planks'); corners(m, -.62, .62, .98, 1.70, .05, 1.5, .13); m.gable(0, 1.34, 1.45, 1.25, .75, .60, 'troof', over=.24, thick=.12, sag=.05, gwall='planks', rows=1); m.box((.85, .05, .62), 'void', (0, .96, .85), faces='y'); m.box((1.0, .20, .08), 'beam', (0, .92, .52)); wallshield(m, 0, .94, 1.72, 'y', .20)
    m.beam((1.05, -1.35, .30), (1.70, -.05, .30), .12, tile='bark'); [m.beam((x, y - .16, 0), (x, y + .16, .36), .07) for x, y in ((1.12, -1.22), (1.62, -.18))]; crossed(m, -1.2, -1.50, .35, .8)
    for s in (-1, 1): post(m, s * .62, -1.86, 0, 1.9, .17); flag(m, s * 1.80, 1.80, 0, 2.3, .72, fh=.46, turn=-20 if s > 0 else 200)
    m.beam((-.72, -1.86, 1.85), (.72, -1.86, 1.85), .17); hanging(m, 0, -1.92, 1.78, w=.62, h=.62, pole=False); return m

def dark_grounds():
    """The assassins' school: a black hall under a curved roof, inside a ring of spikes."""
    m = Model('dark-grounds'); ground(m, 1.97, 'coal', 8, .06, sq=7); x0, x1, y0, y1 = -1.15, 1.15, -.35, 1.45; m.box((2.7, 2.2, .26), 'rock', (0, .55, .16), faces='xXyYZ', top='paving')
    with swapped(planks='shingle'): m.walls(x0, x1, y0, y1, .28, 1.65, 'planks')
    corners(m, x0, x1, y0, y1, .28, 1.7, .20, 'irondark'); m.spire((0, .55), [(1.58, 1.88), (1.86, 1.30), (2.30, .82)], 'troof', n=4, sq=9, eave='irondark'); m.walls(-.62, .62, -.07, 1.17, 2.2, 2.85, 'shingle'); m.spire((0, .55), [(2.80, 1.22), (3.05, .78), (3.95, 0)], 'troof', n=4, sq=9, eave='irondark')
    for R, z in ((1.32, 1.66), (.86, 2.86)):                        # horns on every corner of the roofs
        for a in (-1, 1):
            for b in (-1, 1): m.tube([(a * R, .55 + b * R, z), (a * (R + .16), .55 + b * (R + .16), z + .10), (a * (R + .20), .55 + b * (R + .20), z + .42)], [.07, .06, 0], 'horn', n=5)
    door(m, 0, -.38, .28, w=.80, h=1.15, tile='doorstrong', frame='irondark', step=False); [m.box((.40, .05, .26), 'magic', (s * .78, -.38, 1.12), faces='yxXzZ') for s in (-1, 1)]; [m.box((.05, .45, .26), 'magic', (s * 1.17, .55, 1.12), faces='yYxXzZ') for s in (-1, 1)]; m.box((.5, .05, .22), 'magic', (0, -.08, 2.55), faces='yxXzZ')
    H.skull(m, (0, -.50, 1.62), 1.3, 'magic')
    for i in range(18):                                            # the ring of spikes, open at the front
        a = math.radians(-90 + 28 + (360 - 56) * i / 17); x, y = math.cos(a) * 1.78, math.sin(a) * 1.78; m.loft([(x, y, 0, .10), (x * 1.0, y * 1.0, .55, .085), (x * 1.06, y * 1.06, 1.05 + .16 * (i % 2), 0)], 'deadbark', n=5, caps=(False, False))
    for s in (-1, 1): m.loft([(s * .72, -1.62, .05, .16), (s * .72, -1.62, .75, .10), (s * .72, -1.62, .85, .19)], 'irondark', n=6, capt='coal'); m.loft([(s * .72, -1.62, .84, .13), (s * .74, -1.62, 1.02, .15), (s * .70, -1.62, 1.42, 0)], 'magic', n=6); dummy(m, s * 1.15, -.88, s * -25)
    flag(m, 0, .55, 3.85, 1.0, .85, fh=.5); return m

def pool():
    m = Model('swimming-pool'); m.box((3.92, 3.92, .20), 'paving', (0, 0, .10)); m.box((2.7, 2.2, .16), 'white', (-.35, .10, .26)); m.box((2.4, 1.9, .03), 'water', (-.35, .10, .345), faces='Z'); [m.box((2.4, .05, .02), 't_plain', (-.35, y, .36), faces='Z') for y in (-.25, .42)]
    for s in (-1, 1): m.beam((1.0, .10 + s * .16, .2), (1.0, .10 + s * .16, 1.0), .06, tile='iron')
    m.box((.95, .36, .07), 't_plain', (.78, .10, 1.02)); 
    for x, y, t in ((1.52, 1.15, 0), (1.52, -.75, 0)): m.box((.46, 1.05, .08), 'c_white', (x, y, .42)); m.box((.46, .42, .08), 'c_white', (x, y + .50, .60), shear=(0, .12)); [m.beam((x + a * .18, y + b * .40, .2), (x + a * .18, y + b * .40, .40), .06, tile='wood') for a in (-1, 1) for b in (-1, 1)]
    m.beam((1.52, .25, .2), (1.52, .25, 1.75), .07, tile='white'); m.loft([(1.52, .25, 1.50, .72), (1.52, .25, 1.88, 0)], 't_stripe', n=8, caps=(True, False), capt='canvas'); m.walls(-1.7, -.5, 1.42, 1.92, .2, 1.35, 'plaster'); m.gable(-1.1, 1.67, 1.35, 1.2, .5, .32, 'troof', over=.10, thick=.10, sag=0, gwall='plaster', rows=1); door(m, -1.1, 1.40, .2, w=.5, h=.95, step=False)
    [m.ball((x, y, .38), .15, 'leaf_lime', n=6, rows=2) for x, y in ((-1.80, -1.75), (-1.35, -1.80), (1.75, -1.75))]; flag(m, .1, 1.75, .2, 2.2, .72, fh=.46); return m

def lantern():
    m = Model('lantern'); m.loft([(0, 0, 0, .52), (0, 0, .22, .44)], 'stone', n=8, caps=(False, True), capt='rock'); m.loft([(0, 0, .2, .20), (0, 0, .45, .13), (0, 0, 2.6, .10)], 'irondark', n=6); m.loft([(0, 0, 1.45, .17), (0, 0, 1.55, .17)], 'gold', n=6); m.beam((-.62, 0, 2.55), (.62, 0, 2.55), .10, tile='irondark')
    for s in (-1, 1): m.beam((s * .15, 0, 2.15), (s * .45, 0, 2.52), .06, tile='irondark'); m.beam((s * .55, 0, 2.5), (s * .55, 0, 2.32), .04, tile='irondark'); m.loft([(s * .55, 0, 1.84, .13), (s * .55, 0, 2.18, .17)], 'glowyellow', n=6); m.loft([(s * .55, 0, 2.17, .21), (s * .55, 0, 2.36, .04)], 't_plate', n=6, caps=(True, True)); m.loft([(s * .55, 0, 1.76, .07), (s * .55, 0, 1.85, .16)], 'irondark', n=6); [m.beam((s * .55 + math.cos(a) * .15, math.sin(a) * .15, 1.84), (s * .55 + math.cos(a) * .19, math.sin(a) * .19, 2.18), .025, tile='irondark', caps=False) for a in (0, 2.09, 4.19)]
    m.loft([(0, 0, 2.6, .12), (0, 0, 2.95, 0)], 'gold', n=6); hanging(m, 0, -.14, 2.42, w=.40, h=.95, pole=False); hanging(m, 0, .14, 2.42, 'Y', w=.40, h=.95, pole=False); m.box((.42, .24, .96), 'irondark', (0, 0, 1.94), taper=(1, 1)); return m

def steel_town_hall():
    """A steel citadel: eight-sided keep under a great dome, four towers, a gate with lit doors."""
    m = Model('steel-town-hall'); m.box((7.8, 7.6, .30), 'concrete', (0, 0, .15), faces='xXyYZ', top='concrete'); 
    for i in range(3):
        for j in range(3): m.sheet([(-3.9 + 2.6 * i, -3.8 + 2.533 * j, .305), (-1.3 + 2.6 * i, -3.8 + 2.533 * j, .305), (-1.3 + 2.6 * i, -1.267 + 2.533 * j, .305), (-3.9 + 2.6 * i, -1.267 + 2.533 * j, .305)], 'concrete')
    x0, x1, y0, y1 = -2.75, 2.75, -1.75, 2.85
    with swapped(stone='plate'):
        for f, a, b in (('y', x0, x1), ('Y', x0, x1), ('x', y0, y1), ('X', y0, y1)):     # riveted steel walls, bay by bay
            n = 4; e = (b - a) / n
            for i in range(n):
                q0, q1 = a + e * i, a + e * (i + 1)
                if f == 'y': Q = lambda z0, z1: [(q0, y0, z0), (q1, y0, z0), (q1, y0, z1), (q0, y0, z1)]
                elif f == 'Y': Q = lambda z0, z1: [(q1, y1, z0), (q0, y1, z0), (q0, y1, z1), (q1, y1, z1)]
                elif f == 'x': Q = lambda z0, z1: [(x0, q1, z0), (x0, q0, z0), (x0, q0, z1), (x0, q1, z1)]
                else: Q = lambda z0, z1: [(x1, q0, z0), (x1, q1, z0), (x1, q1, z1), (x1, q0, z1)]
                m.sheet(Q(.3, 1.7), 'platedark'); m.sheet(Q(1.7, 3.1), 'platedark')
                w = (q0 + q1) / 2
                if f == 'y' and abs(w) < 1.5: continue
                p = dict(y=(w, y0 - .03), Y=(w, y1 + .03), x=(x0 - .03, w), X=(x1 + .03, w))[f]; window(m, *p, 2.15, f, .52, .95, sill='iron'); m.beam((*((w - e / 2, y0 - .08) if f == 'y' else (w - e / 2, y1 + .08) if f == 'Y' else (x0 - .08, w - e / 2) if f == 'x' else (x1 + .08, w - e / 2)), .3), (*((w - e / 2, y0 - .08) if f == 'y' else (w - e / 2, y1 + .08) if f == 'Y' else (x0 - .08, w - e / 2) if f == 'x' else (x1 + .08, w - e / 2)), 3.2), .20, tile='iron')
    m.box((5.8, 4.9, .24), 'iron', (0, .55, 3.2)); m.box((5.5, 4.6, .16), 't_plate', (0, .55, 3.38), top='t_plate')
    # the drum and dome
    m.loft([(0, .55, 3.4, 1.95), (0, .55, 4.35, 1.85)], 'platedark', n=12, caps=(False, False), wrap=6); m.loft([(0, .55, 4.30, 2.02), (0, .55, 4.50, 2.02)], 'gold', n=12)
    for i in range(8):
        a = math.radians(45 * i + 22.5)
        with m.at((math.sin(a) * 1.90, .55 - math.cos(a) * 1.90, 3.88), rz(math.degrees(a))): m.box((.50, .10, .56), 'iron', faces='yxXzZ'); m.box((.38, .05, .44), 'windowlit', (0, -.05, 0), faces='y')
    m.loft([(0, .55, 4.48, 1.86), (0, .55, 5.10, 1.66), (0, .55, 5.70, 1.18), (0, .55, 6.05, .60)], 't_plate', n=12, caps=(False, True))
    for i in range(6):
        a = math.radians(60 * i + 30); c, s = math.cos(a), math.sin(a); Q = [(c * r, .55 + s * r, z) for r, z in ((1.92, 4.48), (1.71, 5.12), (1.22, 5.74), (.60, 6.10))]
        for p, q in zip(Q, Q[1:]): m.beam(p, q, .13, .10, 'gold', caps=False)
    m.loft([(0, .55, 6.0, .52), (0, .55, 6.5, .46)], 'glowyellow', n=8); m.loft([(0, .55, 6.48, .62), (0, .55, 6.95, .12)], 'iron', n=8); flag(m, 0, .55, 6.9, 1.7, 1.25, fh=.78, turn=-25)
    for sx, sy in ((-1, -1), (1, -1), (-1, 1), (1, 1)):            # corner towers with lamps
        X, Y = sx * 3.05, (-2.05 if sy < 0 else 3.05); m.loft([(X, Y, .3, .74), (X, Y, .7, .66), (X, Y, 4.0, .60)], 'iron', n=8, sq=3, caps=(False, False)); 
        for z in (1.5, 2.7): m.loft([(X, Y, z, .70), (X, Y, z + .14, .70)], 'irondark', n=8, sq=3)
        m.loft([(X, Y, 3.95, .80), (X, Y, 4.45, .80)], 'platedark', n=8, sq=3); m.loft([(X, Y, 4.45, .84), (X, Y, 4.56, .84)], 'gold', n=8, sq=3); m.loft([(X, Y, 4.56, .62), (X, Y, 5.0, .42), (X, Y, 5.2, .10)], 't_plate', n=8); m.beam((X, Y, 5.1), (X, Y, 5.75), .07, tile='irondark'); m.ball((X, Y, 5.8), .12, 'p_red', n=6, rows=2)
        if sy < 0: hanging(m, X, Y - .72, 3.55, w=.68, h=1.7)
    # the gate
    m.box((2.7, 1.5, 3.3), 'platedark', (0, -2.35, 1.95), faces='xXyYZ'); [m.box((.34, 1.7, 3.6), 'iron', (s * 1.42, -2.35, 2.1), faces='xXyYZ') for s in (-1, 1)]; m.gable(0, -2.35, 3.6, 1.6, 2.7, 1.0, 'troof', axis='y', over=.10, thick=.16, sag=0, gwall='brick', rows=1, ends='gold', ridge='trim')
    m.box((1.7, .10, 2.2), 'irondark', (0, -3.12, 1.40), faces='yxXZ'); [m.box((.66, .08, 1.85), 'doorstrong', (s * .36, -3.18, 1.24), faces='yxXZ') for s in (-1, 1)]; m.box((1.5, .07, .20), 'glowyellow', (0, -3.18, 2.33), faces='yxXzZ'); m.box((2.5, .60, .16), 'iron', (0, -3.45, .38)); m.box((2.9, .40, .10), 'hazard', (0, -3.62, .32))
    with m.at((0, -3.14, 3.18)): m.plate(circle(.46, 12), .10, 'gold'); m.plate(circle(.38, 12), .16, 't_shield', edge='', uvbox=((-.38, -.38), (.38, .38)))
    for i in range(8):                                             # teeth: the badge sits in a gear
        with m.at((0, -3.16, 3.18), ry(45 * i)): m.box((.16, .10, .14), 'gold', (0, 0, .50))
    for s in (-1, 1): lamp(m, s * 2.1, -3.5, .3, 1.5, 'glowyellow'); stack(m, s * 2.1, 2.35, 4.9, .30, 'brick', (), 8, True, 3.3)
    return m

# ---------------------------------------------------------------- walls and towers
def straps(m):
    if 'post' in m.name:
        for z in (.55, 1.55): m.loft([(0, 0, z, .985), (0, 0, z + .16, .985)], 'irondark', n=4, sq=40, caps=(True, True))
        for a in (-1, 1):
            for b in (-1, 1): m.loft([(a * .82, b * .82, 2.72, .13), (a * .84, b * .84, 3.20, 0)], 'iron', n=4)
    elif 'straight' in m.name:
        for s in (-1, 1):
            for z in (.62, 1.38): m.beam((-1, s * .40, z), (1, s * .40, z), .13, .07, 'irondark', caps=False)
            for x in (-.62, .62): m.box((.15, .09, 1.45), 'iron', (x, s * .43, 1.06))
        for x in (-.5, 0, .5): m.loft([(x, 0, 1.78, .075), (x, 0, 2.55, 0)], 'iron', n=4)
    else:
        for s in (-1, 1): [m.box((.42, 1.0, .14), 'irondark', (s * .80, 0, z)) for z in (.65, 1.55)]
        for x in (-.5, 0, .5): m.loft([(x, 0, 2.46, .075), (x, 0, 2.95, 0)], 'iron', n=4)
def steelwall(m):
    if 'post' in m.name: m.loft([(0, 0, 2.38, .34), (0, 0, 2.95, .26)], 'irondark', n=8); m.ball((0, 0, 3.05), .20, 'glowyellow', n=8, rows=2)
    elif 'straight' in m.name:
        for s in (-1, 1): m.beam((-1, s * .42, 1.05), (1, s * .42, 1.05), .14, .10, 'hazard', caps=False)
def walls_of(tier, extra, **sw): return {f'{tier}-wall-{p}': variant(getattr(D, 'strong_' + f), f'{tier}-wall-{p}', extra, **sw) for p, f in (('post', 'post'), ('straight', 'straight'), ('gate-closed', 'gate_closed'), ('gate-open', 'gate_open'))}
def ids_of(tier): return {f'{tier}-wall': {'same': f'{tier}-wall-straight'}, f'{tier}-gate': {'same': f'{tier}-wall-gate-closed'}, f'{tier}-gate-open': {'same': f'{tier}-wall-gate-open'}}

def reinforced_tower():
    m = Model('reinforced-guard-tower'); n = 4
    for a, b, r0, r1 in ((0, .5, .97, .92), (.5, 1.9, .88, .85), (1.9, 3.3, .85, .82)): m.loft([(0, 0, a, r0), (0, 0, b, r1)], 'stone', n=n, sq=9, caps=(False, False))
    for z in (1.0, 2.1): m.loft([(0, 0, z, .90), (0, 0, z + .16, .90)], 'irondark', n=n, sq=9)
    for sx in (-1, 1):
        for sy in (-1, 1): m.box((.20, .20, 2.8), 'iron', (sx * .80, sy * .80, 1.85), faces='xXyY')
    m.box((2.0, 2.0, .20), 'irondark', (0, 0, 3.38)); m.walls(-.94, .94, -.94, .94, 3.46, 4.55, 'stone'); corners(m, -.94, .94, -.94, .94, 3.4, 4.65, .20, 'iron'); m.box((2.05, 2.05, .12), 'irondark', (0, 0, 4.62))
    for f, x, y in (('y', 0, -.96), ('X', .96, 0), ('Y', 0, .96), ('x', -.96, 0)):
        with facing(m, x, y, 4.08, f): m.box((.20, .05, .72), 'void', faces='y'); [m.box((.10, .10, .78), 'iron', (s * .17, -.02, 0)) for s in (-1, 1)]; [m.box((.30, .06, .30), 'platedark', (s * .52, -.03, 0)) for s in (-1, 1)]
    for f, x, y in (('y', 0, -.94), ('X', .94, 0), ('x', -.94, 0)): hanging(m, x, y, 2.98, f, .60, 1.2)
    m.spire((0, 0), [(4.68, 1.22), (5.15, .74), (6.25, 0)], 'troof', n=4, sq=9, eave='irondark'); m.loft([(0, 0, 6.15, .10), (0, 0, 6.6, 0)], 'iron', n=4); flag(m, 0, 0, 6.2, .95, .75, fh=.45); door(m, 0, -.90, .05, w=.62, h=.90, tile='doorstrong', frame='iron', step=False); return m
def imperial_tower():
    m = Model('imperial-guard-tower'); n = 8
    for a, b, r0, r1 in ((0, .5, .98, .94), (.5, 2.2, .86, .80), (2.2, 3.9, .80, .76)): m.loft([(0, 0, a, r0), (0, 0, b, r1)], 'plaster', n=n, sq=2.4, caps=(False, False), wrap=4)
    for z in (.5, 2.15): m.loft([(0, 0, z, .92), (0, 0, z + .14, .92)], 'gold', n=n, sq=2.4)
    m.loft([(0, 0, 3.6, .80), (0, 0, 3.95, 1.0), (0, 0, 4.12, 1.0)], 'plaster', n=n, sq=2.4, wrap=4); m.loft([(0, 0, 4.10, 1.04), (0, 0, 4.22, 1.04)], 'gold', n=n, sq=2.4, capt='planks')
    for i in range(8): a = math.radians(45 * i + 22.5); m.loft([(math.cos(a) * .86, math.sin(a) * .86, 4.2, .11), (math.cos(a) * .86, math.sin(a) * .86, 5.05, .09)], 'plaster', n=6, caps=(False, False))
    m.loft([(0, 0, 4.2, .42), (0, 0, 5.05, .42)], 'glowyellow', n=8, caps=(False, False)); m.loft([(0, 0, 5.02, 1.03), (0, 0, 5.16, 1.03)], 'gold', n=n, sq=2.4); m.loft([(0, 0, 5.14, .96), (0, 0, 5.60, .82), (0, 0, 5.98, .48), (0, 0, 6.15, .14)], 't_plate', n=10); m.loft([(0, 0, 6.1, .12), (0, 0, 6.35, .16), (0, 0, 7.0, 0)], 'gold', n=6)
    for f, x, y in (('y', 0, -.85), ('X', .85, 0), ('x', -.85, 0), ('Y', 0, .85)): hanging(m, x, y, 3.45, f, .62, 1.55)
    for s in (-1, 1): m.box((.26, .26, 1.0), 'plaster', (s * .62, -.86, .5)); m.ball((s * .62, -.86, 1.12), .16, 'gold', n=6, rows=2)
    door(m, 0, -.93, .05, w=.64, h=1.15, tile='doorstrong', arch=True, frame='gold', step=False); return m
def barrel_gun(m, L=1.5, r=.17, tile='irondark', trim='gold', bore=.6):
    """A cannon barrel along -Y, from the middle of its trunnions."""
    m.loft([(0, L * .38, 0, 0), (0, L * .36, 0, r * .55), (0, L * .32, 0, r * 1.15), (0, 0, 0, r * 1.05), (0, -L * .45, 0, r * .80), (0, -L * .52, 0, r * 1.0), (0, -L * .60, 0, r * .95)], tile, n=8, auto=True, caps=(False, False)); m.loft([(0, -L * .595, 0, r * .95), (0, -L * .60, 0, r * bore)], trim, n=8, auto=True, caps=(False, False)); m.loft([(0, -L * .50, 0, r * bore), (0, -L * .598, 0, r * bore)], 'void', n=8, auto=True, caps=(True, True))
    for y in (L * .27, .02, -L * .28): k = 1.22 if y > 0 else .98; m.loft([(0, y + .04, 0, r * k), (0, y - .04, 0, r * k)], trim, n=8, auto=True)
    m.ball((0, L * .42, 0), r * .42, trim, n=6, rows=1)
def cannon_tower():
    m = Model('cannon-tower'); n = 8
    for a, b, r0, r1 in ((0, .5, .98, .93), (.5, 1.6, .90, .86), (1.6, 2.7, .86, .84)): m.loft([(0, 0, a, r0), (0, 0, b, r1)], 'stone', n=n, sq=2.6, caps=(False, False))
    m.loft([(0, 0, 2.45, .86), (0, 0, 2.75, 1.0), (0, 0, 3.0, 1.0)], 'platedark', n=n, sq=2.6, wrap=5, capt='planks'); m.loft([(0, 0, 2.96, 1.03), (0, 0, 3.08, 1.03)], 'gold', n=n, sq=2.6, capt='planks'); [m.loft([(0, 0, z, .94), (0, 0, z + .14, .94)], 'irondark', n=n, sq=2.6) for z in (.95, 1.75)]
    m.loft([(0, 0, 3.05, .62), (0, 0, 3.25, .55)], 'irondark', n=10); [m.box((.13, .78, .62), 't_plate', (s * .30, .02, 3.52), taper=(1, .55)) for s in (-1, 1)]; m.loft([(-.42, 0, 3.72, .08), (.42, 0, 3.72, .08)], 'gold', n=6, auto=True)
    with m.at((0, -.05, 3.74), rx(-8)): barrel_gun(m, 1.75, .25)
    [m.ball((x, y, 3.20), .12, 'irondark', n=6, rows=2) for x, y in ((.62, .42), (.45, .66), (.70, .18))]; m.loft([(-.58, .52, 3.08, .15), (-.58, .52, 3.45, .17)], 'redmetal', n=7, capt='irondark'); door(m, 0, -.92, .05, w=.64, h=1.15, tile='doorstrong', arch=True, frame='iron', step=False)
    for f, x, y in (('X', .90, 0), ('x', -.90, 0), ('Y', 0, .90), ('y', 0, -.90)): hanging(m, x, y, 2.38, f, .58, 1.1 if f != 'y' else .85)
    flag(m, -.66, -.30, 3.05, 1.7, .72, fh=.45); return m

# ---------------------------------------------------------------- soldiers
def assassin(name='assassin', cloth='c_dark', trim='l_dark', blade='blade', glow=None):
    m = Model(name); basic(m, 'l', 'face_mean', shirt=cloth, sleeve=cloth, fore='l_dark', pants=cloth, boots='l_dark', glove='l_dark', cuff=trim, w=.94, beltt='t_plain', buckle=glow or 'iron')
    with m.on(B['chest']):
        for s in (-1, 1): m.beam((s * .22, -.185, 1.20), (-s * .18, -.20, .86), .075, .03, 'l_brown', up=(0, -1, 0))
        m.loft([(0, -.005, 1.16, .26, .205), (0, 0, 1.30, .19, .18)], 't_cloth', n=8, caps=(False, False)); [m.box((.035, .03, .13), 'iron', (-.10 + .10 * i, -.235, 1.02 - .0 * i)) for i in range(3)]
    with m.on(B['hips']): m.box((.20, .03, .44), 't_hem', (0, -.20, .58), shear=(0, .04), taper=(.8, 1)); m.box((.20, .03, .44), 't_hem', (0, .20, .58), shear=(0, -.03), taper=(.8, 1))
    with m.on(B['head']): hood(m, cloth, k=1.04); m.loft([(0, -.015, 1.30, .175, .18), (0, -.025, 1.40, .212, .214), (0, -.025, 1.485, .214, .216)], 't_cloth', n=8, sq=2.3, caps=(False, False))
    for s in (-1, 1): pad(m, s, 'l_dark', .125, .08, trim)
    with m.on(B['back']): m.tube([(.10, .21, 1.28), (.20, .34, 1.12), (.26, .46, .86), (.24, .50, .62)], [.05, .07, .06, 0], 't_cloth', n=4); m.tube([(.06, .21, 1.28), (.04, .36, 1.10), (.06, .50, .90)], [.05, .06, 0], 't_cloth', n=4)
    def dagger(m): m.loft([(0, 0, -.10, .03), (0, 0, .08, .028)], 'l_dark', n=5); m.box((.05, .20, .045), trim if trim != 'l_dark' else 'iron', (0, 0, .10)); m.loft([(0, 0, .10, .018, .055), (0, -.02, .34, .022, .070), (0, -.09, .64, 0, 0)], blade, n=4, auto=True, up=(1, 0, 0))
    hold(m, HANDR, B['weaponR'], dagger); hold(m, HANDL, B['weaponL'], dagger); return m, 'human', 'attack'

def knight():
    m = Model('knight'); basic(m, 'l', 'face_l', shirt='chain', sleeve='chain', fore='plate', pants='plate', boots='iron', glove='iron', cuff='gold', knee='gold', w=1.08, armk=1.08, beltt='l_dark', buckle='gold', headless=True)
    with m.on(B['chest']): breast(m, 'plate', 'gold', front='t_tabard')
    with m.on(B['hips']): skirt(m, 't_hem', flare=.32, bottom=.42); [m.box((.17, .05, .26), 'plate', (s * .24, -.10, .68), taper=(.9, 1)) for s in (-1, 1)]
    for s in (-1, 1): pad(m, s, 'plate', .185, .10, 'gold', layers=2)
    with m.on(B['head']):
        m.loft([(0, 0, 1.275, .165, .17), (0, -.01, 1.36, .218, .226), (0, -.01, 1.62, .226, .232), (0, 0, 1.76, .19, .195), (0, 0, 1.80, 0)], 'plate', n=10, sq=2.4, caps=(True, False)); m.box((.38, .06, .05), 'void', (0, -.222, 1.545)); m.box((.05, .05, .44), 'gold', (0, -.245, 1.50)); m.box((.40, .05, .045), 'gold', (0, -.235, 1.595)); [m.box((.03, .03, .035), 'void', (s * x, -.236, z)) for s in (-1, 1) for x in (.07, .13) for z in (1.38, 1.45)]
        for s in (-1, 1):                                          # golden wings on the helmet
            for i in range(3): m.loft([(s * .22, .03 + .05 * i, 1.58, .035, .05), (s * (.31 + .01 * i), .06 + .08 * i, 1.74 - .02 * i, .025, .05), (s * .30, .10 + .12 * i, 2.02 - .10 * i, 0, 0)], 'gold', n=4)
    cape(m, 't_hem', .30, .98, z=1.26, y=.19); hold(m, HANDR, B['weaponR'], sword, 1.18, .10, 'blade', 'gold', fancy=True); shield(m, HANDL, B['weaponL'], KITE(.27, .44), 't_shield', 'gold', .07, None); return m, 'human', 'attack'

def cleric_unit(name='cleric', robe='c_white', front='c_white', trim='gold', gem='glowyellow', mail=False):
    m = Model(name); H.robed(m, 'l', 'face_l', robe=robe, front=front, sleeve='chain' if mail else robe, cuff=trim, beltt=trim, buckle=gem, hem='t_plain', bottom=.12, flare=.33)
    with m.on(B['hips']): m.box((.21, .035, .56), 't_hem', (0, -.262, .50), shear=(0, .085), taper=(.8, 1))
    with m.on(B['chest']): H.mantle(m, 't_cloth', trim, r=.35); m.ball((0, -.25, 1.12), (.06, .035, .06), trim, n=8, rows=1)
    if mail: [pad(m, s, 'plate', .16, .09, trim) for s in (-1, 1)]
    with m.on(B['head']):
        if mail: helm(m, 'plate', trim, 'cap', None)
        else: hair(m, 'h_grey', 'short', 'short'); H.crown_band(m, trim, 1.62, gem, 1.10)
        for i in range(7): a = math.radians(-75 + 25 * i); m.loft([(math.sin(a) * .27, .15, 1.62 + math.cos(a) * .27, .028), (math.sin(a) * .42, .15, 1.62 + math.cos(a) * .42, 0)], trim, n=4, auto=True)
        Q = [(math.sin(a) * .28, .15, 1.62 + math.cos(a) * .28) for a in (math.radians(-90 + 30 * i) for i in range(7))]; [m.beam(a, b, .04, .04, trim, caps=False, up=(0, 1, 0)) for a, b in zip(Q, Q[1:])]
    def staff(m):
        H.pole(m, .95, .62, 'wood', .03, trim); c = [(0, math.sin(a) * .15, 1.12 - math.cos(a) * .15) for a in (math.pi / 4 * i for i in range(9))]; [m.beam(a, b, .045, .045, trim, caps=False) for a, b in zip(c, c[1:])]; m.ball((0, 0, 1.12), .085, gem, n=6, rows=2)
        for a in range(0, 360, 90): r = math.radians(a + 45); m.loft([(0, math.sin(r) * .16, 1.12 + math.cos(r) * .16, .035), (0, math.sin(r) * .28, 1.12 + math.cos(r) * .28, 0)], trim, n=4, auto=True)
    hold(m, HANDR, B['weaponR'], staff)
    if mail: shield(m, HANDL, B['weaponL'], ROUND(.27, 9), 't_shield', trim, .06, None)
    else:
        with m.on(B['weaponL']), m.at(HANDL + V(0, -.10, .06)): m.box((.22, .08, .28), 'l_dark'); m.box((.20, .09, .25), 'parch', (.012, 0, 0)); m.box((.06, .11, .16), trim)
    return m, 'human', 'cast'

def longgun(m, L=1.05, stock='wood', metal='irondark', trim='gold', scope=False, blade=True, wide=1.0):
    """Held like a sword: the grip is in the hand, the barrel points along +Z; -Y is down (towards the trigger side)."""
    m.loft([(0, .16, -.40, .045, .115), (0, .12, -.22, .042, .085), (0, .03, -.02, .038, .055), (0, .02, .30, .042, .055), (0, .02, L * .62, .036, .042)], stock, n=5, sq=3); m.loft([(0, -.035, .02, .034 * wide), (0, -.035, L, .027 * wide)], metal, n=6, capt='void'); m.loft([(0, -.035, L - .03, .040 * wide), (0, -.035, L + .03, .046 * wide)], trim, n=6, capt='void')
    for z in (.34, L * .60): m.loft([(0, -.005, z, .056, .066), (0, -.005, z + .05, .056, .066)], trim, n=6)
    m.box((.05, .05, .13), metal, (-.05, -.04, .08)); m.box((.03, .08, .05), trim, (-.05, -.10, .05)); m.box((.05, .13, .03), trim, (0, .165, -.415))
    if scope: m.loft([(0, -.13, .02, .040), (0, -.13, .10, .034), (0, -.13, .36, .034), (0, -.13, .44, .048)], 'irondark', n=6, capt='lens'); [m.box((.03, .06, .04), 'irondark', (0, -.08, z)) for z in (.12, .32)]
    if blade: m.loft([(0, .03, L + .0, .014, .028), (0, .03, L + .30, 0, 0)], 'blade', n=4)
def musketeer(name='musketeer', coat='c_dark', hat='l_dark', trim='gold', scope=False, armour=None, L=1.05):
    m = Model(name); basic(m, 'l', 'face_l', shirt='t_cloth', sleeve='t_cloth', fore='t_cloth', pants='c_white', boots='l_dark', glove='skin_l', cuff='white', beltt='l_dark', buckle=trim, bootcuff='l_brown')
    with m.on(B['chest']):
        m.loft([(0, -.004, .80, .224, .176), (0, -.004, .95, .238, .178), (0, -.008, 1.10, .290, .206), (0, 0, 1.23, .23, .19)], 't_cloth', n=8, sq=2.7, caps=(False, False), front=armour or 'c_white')
        for s in (-1, 1): m.beam((s * .22, -.205, 1.20), (-s * .20, -.215, .84), .07, .03, 'c_white' if not armour else 'l_dark', up=(0, -1, 0)); m.box((.035, .02, .24), trim, (s * .135, -.222, 1.03), faces='yxX')
        m.loft([(0, 0, 1.21, .17, .165), (0, 0, 1.31, .185, .185)], 'white', n=8, caps=(False, False)); m.box((.14, .12, .13), 'l_dark', (.24, -.02, .80))
    with m.on(B['hips']): m.loft([(0, .05, .40, .29, .25), (0, .01, .80, .222, .168)], 't_hem', n=8, sq=2.5, caps=(True, False), capt='void')
    for s in (-1, 1): pad(m, s, armour or trim, .125, .05, None if armour else 'white')
    with m.on(B['head']):
        hair(m, 'h_brown', 'short', None); m.tube([(0, .18, 1.40), (0, .27, 1.30), (0, .25, 1.10)], [.05, .06, .02], 'h_brown', n=5)
        Q = [(math.sin(a) * r, -math.cos(a) * r - .0) for a, r in ((math.radians(60 * i), .40 if i % 2 == 0 else .215) for i in range(6))]      # a three-cornered hat
        m.loft([(0, 0, 1.665, .20, .20), (0, 0, 1.80, .185, .185), (0, 0, 1.87, .12, .12)], hat, n=8, caps=(False, True))
        for (x, y), (u, v) in zip(Q, Q[1:] + Q[:1]): a, b = (x * .62, y * .62, 1.67), (u * .62, v * .62, 1.67); zx, zu = (1.72 if math.hypot(x, y) > .28 else 1.86), (1.72 if math.hypot(u, v) > .28 else 1.86); o, p = (x, y, zx), (u, v, zu); m.sheet([o, p, b, a], hat); m.sheet([(p[0], p[1], p[2] - .012), (o[0], o[1], o[2] - .012), (a[0], a[1], a[2] - .012), (b[0], b[1], b[2] - .012)], hat); m.beam(o, p, .035, .035, trim, caps=False)
        m.plate([(.13, 1.74), (.20, 1.74), (.26, 2.04), (.17, 2.0)], .03, 't_plume', edge='')
    if L > 1.1 and not scope:
        with m.on(B['back']): m.box((.36, .16, .30), 'l_brown', (0, .27, 1.05)); m.loft([(-.21, .27, 1.26, .08), (.21, .27, 1.26, .08)], 'c_grey', n=5, auto=True, capt='rings')
    hold(m, HANDR, B['weaponR'], longgun, L, 'wood', 'irondark', trim, scope); return m, 'gunner', 'shoot'
def sharpshooter():
    m = musketeer('sharpshooter', scope=True, L=1.28, armour='l_stud')[0]
    cape(m, 'c_green', .26, .62, z=1.24, y=.18, flare=1.5, inner='c_dark'); return m, 'gunner', 'shoot'

def rider(m, face='face_l', skin='skin_l', body='l_stud', sleeve='c_green', fore='l_brown', pants='c_brown', boots='l_dark'):
    C.rider_legs(m, pants, boots)
    with C.riding(), m.at((0, rigs.RDY, rigs.RDZ)):
        with m.on(B['chest']): torso(m, body); m.loft([(0, -.004, .82, .218, .172), (0, -.004, .93, .234, .174), (0, -.006, 1.09, .272, .202), (0, 0, 1.21, .225, .186)], 't_cloth', n=8, sq=2.7, caps=(False, False), front='t_tabard'); belt(m)
        with m.on(B['hips']): m.loft([(0, .01, .60, .27, .27), (0, .01, .80, .215, .158)], 't_hem', n=8, sq=2.5, caps=(False, False))
        with m.on(B['head']): head(m, face, skin, ears=False)
        for s in (-1, 1): arm(m, s, sleeve, fore, skin, None)
def horse_archer(name='horse-archer', heavy=False):
    m = Model(name); C.horse(m, **(dict(hide='h_grey', mane='h_black', sock='h_grey') if heavy else dict(hide='h_blond', mane='white', sock='white'))); rider(m, body='chain' if heavy else 'l_stud', sleeve='chain' if heavy else 'c_green')
    with C.riding(), m.at((0, rigs.RDY, rigs.RDZ)):
        with m.on(B['head']): (helm(m, 'iron', 'gold', 'nasal', None) if heavy else hood(m, 't_cloth', k=1.02)); m.plate([(.14, 1.66), (.20, 1.64), (.34, 1.98), (.22, 1.92)], .02, 't_plume' if heavy else 'white', edge='')
        for s in (-1, 1): pad(m, s, 'iron' if heavy else 'l_dark', .145, .08, 'gold' if heavy else None)
        with m.on(B['back']): quiver(m, (.10, .24, 1.10), ry(24), 'l_brown', 4)
        bow(m, HANDL, B['weaponL'], .52, 'wood' if not heavy else 'horn', 'gold' if heavy else 'bone', .04, .20, .5); hold(m, HANDR, B['weaponR'], arrow, .66)
    if heavy: barding(m)
    return m, 'horsebow', 'shoot'
def barding(m, tile='plate', trim='gold'):
    """Horse armour: a chest guard, a plated neck and a face plate."""
    R = C.R
    with m.on(R['body']): m.loft([(0, -.30, 1.06, .272, .31), (0, -.52, 1.10, .262, .315), (0, -.70, 1.14, .14, .18)], tile, n=8, auto=True, up=(0, 0, 1), sq=2.3, caps=(False, True)); m.loft([(0, -.28, 1.06, .285, .322), (0, -.34, 1.07, .285, .322)], trim, n=8, auto=True, up=(0, 0, 1), sq=2.3)
    with m.on(R['neck']): m.loft([(0, -.45, 1.22, .155, .255), (0, -.62, 1.44, .128, .195)], tile, n=6, auto=True, up=(0, 1, 0), caps=(False, False))
    with m.on(R['head']): m.sheet([(.05, -1.24, 1.56), (-.05, -1.24, 1.56), (-.095, -.92, 1.90), (.095, -.92, 1.90)][::-1], tile); m.loft([(0, -.95, 1.90, .04), (0, -1.05, 2.10, 0)], trim, n=4)
def cavalier(name='cavalier', heavy=False):
    m = Model(name); C.horse(m, **(dict(hide='h_black', mane='h_red', sock='h_black') if heavy else dict(hide='f_white', mane='h_grey', sock='h_grey'))); rider(m, body='plate' if heavy else 'chain', sleeve='chain', fore='plate' if heavy else 'chain', pants='plate' if heavy else 'c_dark', boots='iron' if heavy else 'l_dark')
    with C.riding(), m.at((0, rigs.RDY, rigs.RDZ)):
        with m.on(B['head']): m.loft([(0, 0, 1.29, .16, .17), (0, -.01, 1.36, .216, .222), (0, -.01, 1.62, .222, .228), (0, 0, 1.75, .15, .16), (0, 0, 1.80, 0)], 'plate' if heavy else 'iron', n=9, sq=2.4, caps=(True, False)); m.box((.34, .06, .045), 'void', (0, -.218, 1.54)); m.box((.045, .05, .40), 'gold', (0, -.238, 1.50)); m.tube([(0, -.02, 1.78), (0, .02, 1.98), (0, .20, 1.98), (0, .34, 1.72)], [.04, .07, .07, 0], 't_plume', n=5)
        for s in (-1, 1): pad(m, s, 'plate' if heavy else 'iron', .165, .09, 'gold', layers=2 if heavy else 1)
        def lance(m): m.loft([(0, 0, -.45, .04), (0, 0, -.06, .05), (0, 0, .06, .05), (0, 0, .10, .13), (0, 0, .30, .055), (0, 0, 1.30, .03)], 't_plate' if heavy else 'wood', n=6); m.loft([(0, 0, 1.28, .05), (0, 0, 1.55, 0)], 'blade', n=4); m.plate([(.03, .95), (.34, 1.05), (.03, 1.20)], .012, 't_plain', edge='')
        hold(m, HANDR, B['weaponR'], lance); shield(m, HANDL, B['weaponL'], HEATER(.24, .30), 't_shield', 'gold', .05, None); cape(m, 't_hem', .24, .62, flare=1.3)
    if heavy: barding(m, 'plate', 'gold')
    return m, 'horse', 'attack'

# ---------------------------------------------------------------- guns on wheels
def field_gun(name='small-cannon', k=1.0, steel=False):
    m = Model(name); M = rigs.MACH; metal, trim = ('irondark', 'gold') if not steel else ('platedark', 'gold')
    for s in (-1, 1): C.wheel(m, (s * .52 * k, -.72, .36), .36, 1, .12)
    with m.on(1): m.loft([(-.66 * k, -.72, .36, .055), (.66 * k, -.72, .36, .055)], 'irondark', n=6, auto=True)
    for s in (-1, 1): C.wheel(m, (s * .40 * k, .72, .36), .36, 2, .10)
    with m.on(2): m.loft([(-.52 * k, .72, .36, .05), (.52 * k, .72, .36, .05)], 'irondark', n=6, auto=True)
    with m.on(0):
        for s in (-1, 1): m.beam((s * .26 * k, -.95, .50), (s * .24 * k, .95, .46), .13, .24, 'beam' if not steel else 'irondark'); m.box((.13, .72, .34), 't_plate', (s * .27 * k, -.38, .76), taper=(1, .6))
        m.box((.62 * k, .30, .10), 'planks', (0, .78, .62), full=True); [m.ball((x, .78, .74), .115, 'irondark', n=6, rows=2) for x in (-.19, 0, .19)]; m.box((.50 * k, .34, .30), 'crate', (0, .36, .62))
        m.beam((.34 * k, .92, .5), (.34 * k, .92, 1.65), .05)
        with m.at((.34 * k, .92, 0), rz(78)): m.plate([(.02, 1.22), (.52, 1.32), (.52, 1.44), (.02, 1.60)], .025, 't_hem')
        with m.at((0, -.38, .96), rx(-9)): barrel_gun(m, 1.45 * k ** .6, .19 * k, metal, trim)
        m.loft([(-.34 * k, -.38, .95, .06), (.34 * k, -.38, .95, .06)], trim, n=6, auto=True)
        if steel:
            with m.at((0, -.62, 0), rx(-6)):
                for s in (-1, 1): m.plate([(.24, .55), (.62, .55), (.68, 1.0), (.50, 1.36), (.24, 1.30)] if s > 0 else [(-.62, .55), (-.24, .55), (-.24, 1.30), (-.50, 1.36), (-.68, 1.0)], .06, 't_plate', edge='gold', back='irondark')
    return m, 'fieldgun', 'shoot'
def ironclad(m):
    with m.on(0):
        for s in (-1, 1):
            m.box((.06, 1.5, .34), 'platedark', (s * .53, .0, .62)); [m.loft([(s * .55, y, .62, .05), (s * .72, y, .62, 0)], 'iron', n=4, auto=True) for y in (-.45, 0, .45)]
        for s in (-1, 1): m.loft([(s * .26, -1.18, .56, .05), (s * .26, -1.52, .60, 0)], 'iron', n=4, auto=True)

VAR = variant
SOLDIERS = {
    'assassin': assassin, 'trained-assassin': lambda: assassin('trained-assassin', 'c_red', 'gold'), 'master-assassin': lambda: assassin('master-assassin', 'c_purple', 'gold', 'water', 'magic'), 'grand-master-assassin': lambda: assassin('grand-master-assassin', 'platedark', 'gold', 'magic', 'magic'),
    'knight': knight, 'grand-master-swordsman': VAR(P.master_swordsman, 'grand-master-swordsman', lambda m: cape(m, 't_hem', .28, .95, z=1.26, y=.19), iron='gold', plate='plate', h_grey='h_red'), 'composite-archer': VAR(P.improved_archer, 'composite-archer', None, wood='horn', chain='l_stud', iron='gold', c_green='c_dark'),
    'cleric': cleric_unit, 'light-priest': lambda: cleric_unit('light-priest', 'c_linen', 'c_linen', 'bronze', 'glowyellow'), 'combat-priest': lambda: cleric_unit('combat-priest', 'c_red', 'c_red', 'gold', 'fire', True),
    'musketeer': musketeer, 'elite-musketeer': lambda: musketeer('elite-musketeer', armour='plate', L=1.15), 'sharpshooter': sharpshooter,
    'horse-archer': horse_archer, 'heavy-horse-archer': lambda: horse_archer('heavy-horse-archer', True), 'cavalier': cavalier, 'heavy-cavalier': lambda: cavalier('heavy-cavalier', True),
    'heavy-catapult': VAR(C.catapult, 'heavy-catapult', ironclad, rope='irondark', wood='irondark'), 'steel-war-catapult': VAR(C.catapult, 'steel-war-catapult', ironclad, beam='irondark', wood='iron', rope='gold', l_tan='redmetal', rock='irondark'),
    'small-cannon': field_gun, 'cannon': lambda: field_gun('cannon', 1.22, True),
}
CIVIC = {'theatre': theatre, 'church': church, 'tavern': tavern, 'marketplace': marketplace, 'apartment': apartment, 'villa': villa, 'mansion': mansion, 'fire-department': fire_department, 'hut-ruin': hut_ruin, 'training-grounds': training_grounds, 'dark-grounds': dark_grounds, 'swimming-pool': pool, 'lantern': lantern, 'steel-town-hall': steel_town_hall,
         'reinforced-guard-tower': reinforced_tower, 'imperial-guard-tower': imperial_tower, 'cannon-tower': cannon_tower}
WALLS2 = {**walls_of('reinforced', straps), **ids_of('reinforced'), **walls_of('steel', steelwall, stone='platedark', rock='irondark', marble='iron', planks='irondark', doorstrong='plate'), **ids_of('steel')}
