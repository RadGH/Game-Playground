"""The Ship Battles fleet: eleven ships to buy, the weapons that stand on their decks, the Kraken, mines and rockets.
The water's surface is Z = 0, bows point to -Y, no skeletons (the game rocks them). Where weapons stand on each deck is in js/sim/modes/ships-data.js (`mounts`)."""
import math
import numpy as np
from kitmath import V, norm, rx, ry, rz, aim
from kit import Model, circle
from gear import *
from buildings import facing, door, window, flag, barrel, crate, sack, flames
from empire import tinted
from sea import hull, tier, sail, mast, square, shroud, flap, ports, lantern, anchor, rodx, rody, side, castle_deck

def rudder(m, y, z, w=.34, tile='planks'): m.beam((0, y, z), (0, y + .28, -.55), .10, w, tile)
def sprit(m, a, b, r=.10, tile='wood'): m.tube([a, b], [r, r * .45], tile, n=6)
def jib(m, a, b, c, tile='canvas'): flap(m, [a, b, c], [(0, 0), (1, 0), (1, 1)], tile)
def gaff(m, y, z0, z1, L, tile='t_cloth', swing=.35):
    """A fore-and-aft sail behind its mast, swung out a little, with its boom and gaff."""
    P = [(0, y + .08, z0), (swing, y + L, z0 + .12), (swing * .9, y + L * .74, z1 + .55), (0, y + .08, z1)]; flap(m, P, [(0, 0), (1, 0), (1, 1), (0, 1)], tile); m.tube([P[0], P[1]], [.06, .05], 'wood', n=5); m.tube([P[3], P[2]], [.05, .04], 'wood', n=5)
def fanned(m, y, z0, z1, w, tile='c_red', n=5):
    """A battened sail: panels between bamboo ribs, wider at the top."""
    for i in range(n):
        a, b = i / n, (i + 1) / n; q = lambda t: (w * (.72 + .36 * math.sin(t * 2.2)), z0 + (z1 - z0) * t); (wa, za), (wb, zb) = q(a), q(b); off = -.16
        flap(m, [(-wa * .42, y + off, za), (wa * .58, y + off - .10, za), (wb * .58, y + off - .10, zb), (-wb * .42, y + off, zb)], [(0, a), (1, a), (1, b), (0, b)], tile); m.tube([(-wa * .46, y + off - .03, za), (wa * .62, y + off - .13, za)], .045, 'p_yellow', n=5)
    m.tube([(-w * .44, y - .19, z1), (w * .60, y - .29, z1)], .055, 'p_yellow', n=5)

def ship_sloop():
    m = Model('ship-sloop')
    hull(m, [(-2.7, .05, 1.10, .62, .28), (-2.0, .52, .88, .46, .45), (-.7, .84, .72, .36, .55), (.7, .86, .72, .36, .55), (1.9, .72, .86, .46, .48), (2.55, .52, 1.02, .58, .36)], band='t_hem', bandat=.56, paint=(.94, .84, .74))
    sprit(m, (0, -2.45, 1.0), (0, -3.55, 1.45), .08); mast(m, -.55, .3, 4.5, .10, pennant=.8); gaff(m, -.55, 1.15, 3.35, 2.45, 't_cloth'); jib(m, (0, -3.4, 1.42), (.18, -.95, 1.15), (0, -.60, 4.1), 't_stripe'); shroud(m, -.55, 3.7, .82, .74, (-.1,), .04)
    for s in (-1, 1): m.box((.10, 1.0, .12), 'trim', (s * .84, 1.0, .78)); anchor(m, s * .58, -1.85, .84, s)
    barrel(m, -.45, 1.55, .42, .17, .42); crate(m, .38, 1.60, .42, .36, 14); m.box((.84, .10, .34), 'planks', (0, 2.40, .78)); m.tube([(0, 2.25, .9), (.12, 1.72, 1.05)], .04, 'wood', n=5); lantern(m, 0, 2.52, 1.02, .8); rudder(m, 2.5, .85, .28); return m

def ship_merchant():
    m = Model('ship-merchant')
    hull(m, [(-3.7, .08, 1.75, 1.10, .4), (-3.0, .88, 1.36, .78, .65), (-1.5, 1.38, 1.12, .58, .75), (.5, 1.46, 1.08, .58, .78), (2.3, 1.32, 1.26, .66, .7), (3.5, .96, 1.62, 1.0, .5)], band='p_yellow', bandat=.74, paint=(.56, .74, .62))
    tier(m, [(2.05, 1.30, 1.20, 1.22, 2.05, 1.72), (3.6, 1.0, 1.50, .98, 2.30, 1.90)], band='t_hem', bandat=.55); [window(m, x, 3.66, 1.72, 'Y', .30, .36, sill='trim') for x in (-.5, 0, .5)]
    sprit(m, (0, -3.45, 1.7), (0, -4.5, 2.25)); mast(m, -1.15, .6, 5.5, .13, top=4.35, pennant=1.0); square(m, -1.15, 4.15, 3.2, 2.3, 't_stripe', .08, .55); shroud(m, -1.15, 4.2, 1.34, 1.15, (0, .4), .045); mast(m, 1.65, .6, 4.7, .11, pennant=.7); square(m, 1.65, 4.25, 2.3, 1.7, 'canvas', .07, .38)
    for x, y, z, k, t in ((-.62, .25, .6, .62, 5), (.10, .20, .6, .58, -7), (.72, .35, .6, .50, 12), (-.25, .24, 1.20, .50, 16)): crate(m, x, y, z, k, t)
    for x, y in ((-.95, -.35), (.95, -.40)): barrel(m, x, y, .6, .21, .56)
    m.box((.74, .56, .12), 't_cloth', (.15, .22, 1.24), taper=(.9, .9)); sack(m, .55, -2.3, .72, .22); sack(m, -.5, -2.25, .72, .20); [m.ball((x, 2.6, 1.84), .10, 'gold', n=5, rows=1) for x in (-.4, -.2, .2)]; lantern(m, 0, 3.62, 2.36, 1.2); rudder(m, 3.55, 1.3, .36); anchor(m, -1.0, -2.7, 1.3, -1); return m

def ship_brig():
    m = Model('ship-brig')
    hull(m, [(-3.9, .06, 1.50, 1.0, .4), (-3.0, .70, 1.25, .78, .65), (-1.4, 1.04, 1.02, .60, .75), (.7, 1.08, 1.0, .60, .78), (2.6, .94, 1.18, .68, .68), (3.8, .62, 1.50, .95, .45)], band='t_hem', bandat=.68, paint=(.74, .58, .48))
    for s in (-1, 1): ports(m, (-1.7, -.5, .7, 1.9), (.96, 1.03, 1.05, .98), .60, s, lid='gold', barrel=None, size=.20)
    m.loft([(0, -3.35, .10, .24, .26), (0, -3.95, .04, .18, .18), (0, -4.45, .05, .09, .10), (0, -4.75, .08, 0, 0)], 'bronze', n=6, auto=True, up=(0, 0, 1)); sprit(m, (0, -3.65, 1.45), (0, -4.9, 2.1)); jib(m, (0, -4.7, 2.05), (.16, -2.35, 1.95), (0, -1.75, 4.6))
    for y, h, w in ((-1.5, 5.9, 2.9), (1.25, 6.3, 3.0)): mast(m, y, .6, h, .13, top=h - 1.5, pennant=.9); square(m, y, h - 1.7, w, 2.1, 't_banner' if y < 0 else 'canvas', .08, .46, back='t_cloth'); square(m, y, h - .35, w * .7, 1.05, 't_cloth', .06, .26); shroud(m, y, h - 1.6, 1.0, 1.05, (0,), .045)
    m.box((.8, .8, .10), 'beam', (0, -.15, .66)); [m.box((.74, .05, .04), 'void', (0, -.40 + .18 * i, .72), faces='Z') for i in range(4)]; lantern(m, 0, 3.75, 1.55, 1.1); m.box((.9, .10, .40), 'planks', (0, 3.15, 1.18)); rudder(m, 3.75, 1.2); anchor(m, -.84, -2.6, 1.15, -1); anchor(m, .84, -2.6, 1.15, 1); return m

def ship_galley():
    m = Model('ship-galley')
    hull(m, [(-4.2, .07, 1.30, .92, .32), (-3.2, .58, .98, .64, .5), (-1.5, .94, .82, .50, .6), (1.2, .98, .82, .50, .6), (3.0, .80, .98, .58, .52), (4.1, .44, 1.45, .92, .36)], band='c_purple', bandat=.58, paint=(.86, .72, .60))
    m.loft([(0, -3.8, .12, .24, .26), (0, -4.45, .08, .20, .18), (0, -4.95, .10, .12, .12), (0, -5.35, .14, 0, 0)], 'bronze', n=6, auto=True, up=(0, 0, 1))
    for s in (-1, 1): m.ball((s * .38, -3.72, .92), (.05, .15, .12), 'white', n=6, rows=2); m.ball((s * .42, -3.74, .92), (.03, .06, .06), 'void', n=5, rows=1)            # painted eyes on the bow
    for o in (-.16, 0, .16): m.tube([(o * .5, 4.0, 1.35), (o * .8, 4.5, 2.05), (o, 4.3, 2.8), (o * 1.7, 3.7, 3.05)], [.08, .085, .07, 0], 'gold' if o else 't_plain', n=4)
    mast(m, -.9, .5, 5.0, .12, pennant=1.0); m.tube([(-.10, -3.0, 3.0), (.10, 1.9, 5.6)], [.06, .05], 'wood', n=5); flap(m, [(-.08, -2.8, 3.05), (.42, 1.35, 1.65), (.10, 1.75, 5.45)], [(0, 0), (1, 0), (1, 1)], 't_stripe'); shroud(m, -.9, 4.2, .9, .84, (.2,), .04)
    for s in (-1, 1):
        m.beam((s * 1.10, -2.5, .68), (s * 1.10, 2.6, .68), .18, .14, 'beam')
        for i in range(9): y = -2.3 + .56 * i; m.beam((s * 1.05, y, .66), (s * 2.25, y + .32, .03), .055, .055, 'wood', caps=False); m.beam((s * 1.94, y + .237, .19), (s * 2.42, y + .365, -.06), .05, .20, 'planks')
        for i in range(8):
            with facing(m, s * 1.07, -2.02 + .56 * i, .94, 'X' if s > 0 else 'x'): m.plate(circle(.20, 7), .06, 't_plain', edge='gold', back='planks')
    m.box((.42, 4.6, .10), 'planks', (0, .2, .70), faces='xXyYZ')
    for s in (-1, 1): m.beam((s * .55, 2.65, .6), (s * .55, 2.65, 1.75), .08); m.beam((s * .42, 3.75, .9), (s * .42, 3.75, 1.85), .08)
    m.gable(0, 3.2, 1.72, 1.25, 1.10, .34, 't_cloth', axis='y', over=.12, thick=.05, sag=0, rows=1, ridge=None, ends='gold'); rudder(m, 3.95, 1.1, .30); return m

def ship_frigate():
    m = Model('ship-frigate')
    hull(m, [(-4.8, .07, 1.75, 1.25, .4), (-3.9, .74, 1.50, 1.0, .7), (-2.0, 1.14, 1.28, .82, .9), (.6, 1.20, 1.24, .82, .95), (3.0, 1.08, 1.42, .90, .85), (4.6, .74, 1.72, 1.15, .55)], band='p_white', bandat=.50, rail='trim', paint=(.50, .56, .74), flare=.88)
    for s in (-1, 1): ports(m, (-2.9, -1.8, -.7, .4, 1.5, 2.6), (.98, 1.10, 1.15, 1.16, 1.13, 1.06), .82, s, lid='t_plain', barrel=None, size=.22)
    tier(m, [(2.5, 1.10, 1.30, 1.05, 2.15, 1.80), (4.75, .78, 1.55, .76, 2.50, 2.05)], band='t_hem', bandat=.55); [window(m, x, 4.82, 1.90, 'Y', .28, .38, sill='trim') for x in (-.40, 0, .40)]
    m.loft([(0, -4.55, 1.25, .12, .16), (0, -5.05, 1.50, .10, .12), (0, -5.10, 1.95, .13, .13), (0, -5.0, 2.20, 0, 0)], 'gold', n=6, auto=True); sprit(m, (0, -4.5, 1.75), (0, -6.0, 2.65), .11); jib(m, (0, -5.8, 2.6), (.18, -3.5, 2.35), (0, -2.9, 5.6)); jib(m, (0, -5.1, 2.4), (.05, -3.2, 2.0), (0, -2.8, 4.6), 't_cloth')
    for y, h, w, t in ((-2.6, 6.9, 2.9, 'canvas'), (.15, 7.9, 3.3, 't_banner'), (2.75, 6.5, 2.4, 'canvas')): mast(m, y, .9, h, .14, top=h - 2.0, pennant=1.0); square(m, y, h - 2.25, w, 2.15, t, .08, .5, back='t_cloth' if t[0] == 't' else None); square(m, y, h - .5, w * .74, 1.35, 't_cloth' if y == .15 else 'canvas', .06, .3); shroud(m, y, h - 2.1, 1.1, 1.35, (.1,), .045)
    for s in (-1, 1): lantern(m, s * .6, 4.72, 2.52, 1.0); anchor(m, s * .92, -3.55, 1.35, s)
    rudder(m, 4.65, 1.3, .36); return m

def ship_mortar():
    m = Model('ship-mortar')
    hull(m, [(-3.6, .30, 1.25, .92, .45), (-3.0, .98, 1.10, .78, .7), (-1.5, 1.34, 1.0, .70, .85), (.6, 1.36, 1.0, .70, .85), (2.4, 1.20, 1.18, .78, .75), (3.5, .86, 1.45, 1.0, .5)], band='c_dark', bandat=.60, rail='irondark', paint=(.60, .52, .46))
    for s in (-1, 1):
        for y in (-2.3, -.7, .9, 2.4): m.box((.10, .18, .86), 'irondark', (s * (1.36 - .10 * abs(y) * .55), y, .62)); m.ball((s * (1.42 - .10 * abs(y) * .55), y, .88), .06, 'iron', n=5, rows=1)
    m.box((1.9, 2.1, .16), 'beam', (0, -1.75, .80)); m.box((1.7, 1.9, .10), 'irondark', (0, -1.75, .90)); m.loft([(0, -1.75, .92, .74), (0, -1.75, 1.04, .70)], 'irondark', n=12, capt='iron')         # the iron bed of the great mortar
    mast(m, .75, .7, 5.6, .14, top=4.3, pennant=.9); square(m, .75, 4.1, 2.9, 2.0, 't_banner', .08, .42, back='t_cloth'); mast(m, 2.55, .7, 4.5, .11, pennant=.7); gaff(m, 2.55, 1.75, 3.15, 1.55, 't_cloth', .28); shroud(m, .75, 4.0, 1.26, 1.05, (.1,), .05)
    for i, (x, y) in enumerate(((-.9, 1.5), (-.62, 1.62), (-.76, 1.55), (.85, 1.5), (.6, 1.66))): m.ball((x, y, .86 + (.24 if i == 2 else 0)), .15, 'irondark', n=6, rows=2)
    barrel(m, .72, .05, .7, .2, .5, ); barrel(m, .98, .25, .7, .18, .46); m.box((1.1, .12, .5), 'planks', (0, 3.0, 1.22)); lantern(m, 0, 3.45, 1.5, 1.1); rudder(m, 3.45, 1.1, .36); return m

def ship_galleon():
    m = Model('ship-galleon')
    hull(m, [(-5.0, .10, 2.05, 1.55, .45), (-4.1, .98, 1.80, 1.28, .8), (-2.2, 1.46, 1.62, 1.08, 1.05), (.6, 1.56, 1.58, 1.08, 1.1), (3.0, 1.46, 1.76, 1.16, 1.0), (5.0, 1.12, 2.10, 1.4, .65)], band='c_red', bandat=.46, flare=.90, rail='gold', paint=(.66, .50, .40))
    for s in (-1, 1): ports(m, (-3.2, -2.1, -1.0, .1, 1.2, 2.3, 3.4), (1.22, 1.38, 1.47, 1.50, 1.50, 1.46, 1.38), .80, s, lid='gold', barrel=None); ports(m, (-1.6, -.5, .6), (1.50, 1.54, 1.55), 1.28, s, lid='gold', barrel=None, size=.18)
    tier(m, [(-4.6, .48, 1.75, .56, 2.65, 2.30), (-3.9, 1.0, 1.72, 1.02, 2.58, 2.25), (-2.9, 1.30, 1.65, 1.24, 2.58, 2.25)], band='t_hem', bandat=.38, rail='gold')
    tier(m, [(1.9, 1.48, 1.62, 1.38, 3.00, 2.55), (3.5, 1.40, 1.75, 1.26, 3.20, 2.70), (5.3, 1.14, 1.75, 1.08, 3.50, 2.90)], band='t_hem', bandat=.60, rail='gold'); tier(m, [(3.5, 1.24, 2.85, 1.16, 4.05, 3.68), (5.5, 1.08, 3.0, 1.0, 4.45, 3.95)], band='gold', bandat=.84, rail='gold')
    for z, w, y in ((2.2, .72, 5.34), (3.25, .68, 5.42)): [window(m, x, y, z, 'Y', .42, .54, sill='gold') for x in (-w, 0, w)]
    for s in (-1, 1): [window(m, s * (1.42 - .09 * i), 2.7 + 1.1 * i, 2.08 + .08 * i, 'X' if s > 0 else 'x', .36, .44, sill='gold') for i in (0, 1)]; lantern(m, s * .84, 5.45, 4.35, 1.4)
    lantern(m, 0, 5.55, 4.5, 1.9); door(m, 0, 1.88, 1.12, w=.66, h=1.05, step=False); sprit(m, (0, -4.7, 2.05), (0, -6.2, 3.05), .14)
    m.tube([(0, -4.95, 1.5), (0, -5.5, 1.75), (0, -5.55, 2.25), (0, -5.3, 2.5)], [.17, .15, .13, .05], 'gold', n=6); [m.ball((s * .12, -5.52, 2.30), .05, 'void', n=4, rows=1) for s in (-1, 1)]; flap(m, [(0, -5.95, 3.0), (.2, -3.8, 2.95), (0, -3.1, 6.2)], [(0, 0), (1, 0), (1, 1)], 'canvas')
    for y, z0, h, w in ((-2.75, 1.9, 7.4, 3.3), (.25, 1.0, 8.7, 4.0), (3.35, 2.6, 7.4, 2.6)): mast(m, y, z0, h, .16, top=h - 2.25, pennant=1.2); square(m, y, h - 2.45, w, 2.5 if y != 3.35 else 1.7, 't_banner' if y == .25 else 't_cloth', .10, .58, back='t_cloth'); square(m, y, h - .5, w * .72, 1.5, 'canvas', .07, .34); shroud(m, y, h - 2.3, 1.4, 1.65 if y < 3 else 2.9, (.1,), .05)
    anchor(m, -1.2, -3.75, 1.6, -1); anchor(m, 1.2, -3.75, 1.6, 1); rudder(m, 5.2, 1.6, .44); return m

def ship_rocket():
    m = Model('ship-rocket')
    hull(m, [(-4.3, .62, 1.85, 1.35, .4), (-3.4, .98, 1.45, .95, .65), (-1.6, 1.24, 1.14, .72, .8), (.6, 1.30, 1.08, .72, .82), (2.6, 1.24, 1.28, .80, .72), (4.3, 1.02, 1.85, 1.2, .5)], band='c_red', bandat=.66, rail='p_yellow', paint=(.72, .46, .38))
    tier(m, [(2.35, 1.22, 1.25, 1.22, 2.25, 1.85), (4.55, 1.05, 1.70, 1.10, 2.65, 2.15)], band='p_yellow', bandat=.70, tile='planks')
    with facing(m, 0, -4.36, 1.42, 'y'): m.plate(circle(.36, 10), .07, 't_shield', edge='gold', back='planks')
    for s in (-1, 1): m.ball((s * .86, -3.72, 1.30), (.06, .20, .17), 'white', n=6, rows=2); m.ball((s * .90, -3.76, 1.30), (.05, .09, .09), 'void', n=5, rows=1); m.tube([(s * .62, -4.2, 1.8), (s * .78, -4.6, 2.25), (s * .66, -4.55, 2.55)], [.09, .08, .03], 'gold', n=5)
    for y, z0, h, w in ((-2.35, .9, 5.0, 2.7), (.55, .8, 6.1, 3.5), (3.2, 2.0, 5.0, 2.1)): mast(m, y, z0, h, .12, pennant=.8); fanned(m, y, z0 + .95 if y < 3 else 2.75, h - .45, w, 't_cloth' if y == .55 else 'c_red', 5)
    for s in (-1, 1):                                             # racks of spare rockets along both sides
        for y in (-.95, 1.75): m.box((.20, .84, .10), 'beam', (s * 1.02, y, .88)); [m.loft([(s * 1.02, y - .30 + .2 * i, .90, .07), (s * 1.02, y - .30 + .2 * i, 1.28, .07), (s * 1.02, y - .30 + .2 * i, 1.46, 0)], 'p_red' if i % 2 else 'p_yellow', n=5) for i in range(4)]
        lantern(m, s * .95, 4.50, 2.66, 1.2)
    rudder(m, 4.4, 1.5, .50); return m

def paddle(m, s, y, z, R, w=.52):
    x = s * 1.62
    for a in range(8): q = a * math.pi / 4; c, n = math.cos(q), math.sin(q); m.beam((x, y, z), (x, y + c * R * .92, z + n * R * .92), .06, .06, 'irondark', caps=False); m.beam((x - w * .5, y + c * R * .86, z + n * R * .86), (x + w * .5, y + c * R * .86, z + n * R * .86), .22, .05, 'p_red', up=(0, -n, c))
    P = [(-R - .12, 0), (R + .12, 0), *[((R + .14) * math.cos(t), (R + .14) * math.sin(t)) for t in np.linspace(.35, math.pi - .35, 6)]]
    with facing(m, x + s * (w * .5 + .05), y, z + .16, 'X' if s > 0 else 'x'): m.plate(P, .08, 't_plate', edge='irondark', back='platedark'); m.plate(circle(.26, 8, 0, R * .5), .16, 'gold', back='')
    O = [(R + .14) * V(math.cos(t), math.sin(t)) for t in np.linspace(0, math.pi, 7)]
    for a, b in zip(O, O[1:]): P = [(x - s * (w * .5 + .1), y + a[0], z + .16 + a[1]), (x + s * (w * .5 + .08), y + a[0], z + .16 + a[1]), (x + s * (w * .5 + .08), y + b[0], z + .16 + b[1]), (x - s * (w * .5 + .1), y + b[0], z + .16 + b[1])]; m.sheet(P if s > 0 else P[::-1], 'platedark', two=True)
def ship_ironclad():
    m = Model('ship-ironclad')
    hull(m, [(-4.9, .12, 1.35, .98, .5), (-3.9, .88, 1.12, .78, .8), (-1.8, 1.30, .98, .68, .95), (1.6, 1.32, .98, .68, .95), (3.7, 1.04, 1.08, .74, .8), (4.8, .58, 1.28, .90, .5)], tile='platedark', deck='planks', rail='iron', under='redmetal', flare=.94, rw=.10, band='t_plate', bandat=.62)
    m.loft([(0, -4.5, .10, .28, .34), (0, -5.3, .02, .16, .20), (0, -5.75, .02, 0, 0)], 'iron', n=6, auto=True, up=(0, 0, 1)); [paddle(m, s, .55, .55, .98) for s in (-1, 1)]
    m.box((1.7, 2.9, .74), 'plate', (0, 1.15, 1.05), taper=(.90, .94), top='planks'); m.box((1.15, 1.05, .62), 'platedark', (0, .10, 1.72), taper=(.92, .92), top='t_plate'); m.box((1.0, .05, .22), 'windowlit', (0, -.445, 1.80), faces='yzZ'); [m.box((.05, .62, .22), 'windowlit', (s * .565, .10, 1.80), faces='xXzZ') for s in (-1, 1)]
    for s in (-1, 1): m.loft([(s * .46, 1.55, 1.40, .28), (s * .46, 1.55, 3.05, .25)], 'irondark', n=9, caps=(False, False)); m.loft([(s * .46, 1.55, 2.35, .275), (s * .46, 1.55, 2.70, .27)], 't_plain', n=9, caps=(False, False)); m.loft([(s * .46, 1.55, 3.05, .33), (s * .46, 1.55, 3.22, .35)], 'gold', n=9, capt='coal')
    for s in (-1, 1): [m.ball((s * 1.24, y, .72), .07, 'gold', n=5, rows=1) for y in (-2.7, -2.0, -1.3, 2.3, 3.0)]
    mast(m, -1.0, .7, 4.4, .10, 'irondark', pennant=1.2); m.beam((-.7, -1.0, 3.5), (.7, -1.0, 3.5), .06, .06, 'irondark'); flag(m, 0, 4.5, .95, 1.9, 1.2, fh=.62, turn=75); lantern(m, 0, -4.35, 1.3, 1.1); m.beam((0, 4.7, .8), (0, 4.9, -.6), .08, .40, 'irondark'); return m

def ship_raven():
    """The Night Raven: black sails, a raven with spread wings at the bow, cold lights."""
    m = Model('ship-raven'); D = 'charbark'
    with tinted(planks=(.34, .33, .42), beam=(.30, .29, .38), trim=(.42, .40, .52)):
        hull(m, [(-5.3, .07, 2.05, 1.45, .4), (-4.3, .76, 1.72, 1.15, .75), (-2.2, 1.18, 1.42, .92, .95), (.6, 1.24, 1.36, .92, 1.0), (3.2, 1.14, 1.60, 1.0, .9), (5.2, .82, 2.10, 1.4, .55)], band='c_dark', bandat=.64, rail='beam')
        for s in (-1, 1): ports(m, (-3.1, -2.0, -.9, .2, 1.3, 2.4), (.99, 1.12, 1.18, 1.20, 1.18, 1.12), .86, s, lid='iron', barrel=None, size=.22)
        tier(m, [(2.5, 1.16, 1.50, 1.12, 2.55, 2.12), (5.4, .86, 1.85, .88, 3.20, 2.55)], band='c_purple', bandat=.62); tier(m, [(4.0, .98, 2.45, .94, 3.45, 3.08), (5.6, .86, 2.75, .84, 3.90, 3.30)], band='c_dark', bandat=.5)
    for z, y in ((2.25, 5.50), (3.0, 5.60)): [window(m, x, y, z, 'Y', .28, .42, sill='iron') for x in (-.44, 0, .44)]
    # the raven: body, head with beak, two wings swept back along the bow
    m.loft([(0, -4.75, 1.45, .17, .22), (0, -5.25, 1.62, .25, .30), (0, -5.68, 1.98, .21, .24), (0, -5.92, 2.38, .16, .17), (0, -6.12, 2.60, .17, .17), (0, -6.34, 2.58, .11, .12)], 'c_dark', n=7, auto=True, up=(0, 0, 1)); m.loft([(0, -6.28, 2.60, .10, .10), (0, -6.60, 2.53, .06, .07), (0, -6.90, 2.36, 0, 0)], 'irondark', n=5, auto=True, up=(0, 0, 1)); [m.ball((s * .145, -6.16, 2.68), .05, 'glowgreen', n=5, rows=1) for s in (-1, 1)]
    for s in (-1, 1):
        for k, (l, h, z) in enumerate(((2.9, 1.50, 2.35), (2.5, .98, 2.08), (2.0, .50, 1.84), (1.45, .16, 1.62))): A = V(s * .24, -5.35, z - .22); B = V(s * (.95 + .10 * k), -5.35 + l * .80, z + h * .55); flap(m, [A, A + V(s * .34, .55, .30 - .05 * k), B, A + V(s * .40, 1.0, -.16)], [(0, 0), (.4, 1), (1, 1), (.5, 0)], 'c_dark' if k % 2 else 'c_grey', edge=True)
    for y, z0, h, w, torn in ((-2.9, 1.1, 7.6, 3.2, [1.0, .78, .97, .70, 1.0, .82, .95]), (.1, 1.0, 9.0, 3.9, [.84, 1.0, .74, .96, .80, 1.0, .76]), (3.25, 2.2, 7.5, 2.7, [.95, .74, 1.0, .82, .94, .70, 1.0])):
        mast(m, y, z0, h, .15, D, top=h - 2.3); square(m, y, h - 2.5, w, 2.8 if y < 3 else 2.0, 'c_dark', .09, .58, cols=6, torn=torn); square(m, y, h - .6, w * .70, 1.55, 'c_dark' if y != .1 else 'c_purple', .07, .32, cols=6, torn=torn[::-1]); shroud(m, y, h - 2.35, 1.14, 1.5 if y < 3 else 2.4, (.1,), .05); P = [V(.02, y, h - .42), V(.10, y + .7, h - .30), V(.02, y + 1.5, h - .12), V(.06, y + .7, h - .02), V(.02, y, h)]; flap(m, P, [(.5, .5)] * 5, 't_plain')
    for s, y, z in ((-1, 5.5, 3.72), (1, 5.5, 3.72), (-1, -4.0, 1.75), (1, -4.0, 1.75)): x = s * .74; m.beam((x, y, z), (x, y, z + .32), .05, tile='irondark'); m.loft([(x, y, z + .28, .10), (x, y, z + .56, .14)], 'glowgreen', n=6); m.loft([(x, y, z + .56, .18), (x, y, z + .76, 0)], 'irondark', n=6)
    sprit(m, (0, -4.9, 2.1), (0, -6.0, 3.25), .10, D); flap(m, [(0, -5.9, 3.2), (.2, -4.0, 2.7), (0, -3.15, 6.4)], [(0, 0), (1, 0), (1, 1)], 'c_dark'); m.beam((0, 5.3, 1.6), (0, 5.55, -.65), .10, .44, D); return m

def ship_dragon():
    """The Dragon Ship: an armoured roof full of spikes, a dragon's head that breathes fire, fins for oars."""
    m = Model('ship-dragon'); G = (.46, .78, .42); S = [(-4.3, .86, 1.30, .95, .5), (-3.2, 1.30, 1.10, .80, .8), (-1.2, 1.62, 1.0, .74, .9), (1.2, 1.64, 1.0, .74, .9), (3.2, 1.36, 1.14, .82, .8), (4.5, .98, 1.50, 1.1, .5)]
    hull(m, S, band='t_hem', bandat=.66, rail='gold', paint=(.66, .42, .36)); st = [(y, w * .99, top, w) for y, w, top, _, _ in S]; A = np.linspace(0, math.pi, 7)
    with tinted(scales=G):                                        # the scaled roof
        rows = [[V(math.cos(t) * w, y, top + math.sin(t) * w * .62) for t in A] for y, w, top, _ in st]
        for a, b in zip(rows, rows[1:]):
            for i in range(6): m.sheet([a[i], b[i], b[i + 1], a[i + 1]], 'scales')
        for r, k in ((rows[0], 1), (rows[-1], -1)): c = r[0] * .5 + r[-1] * .5; [m.face([m.pt(p) for p in ((c, r[i + 1], r[i]) if k > 0 else (c, r[i], r[i + 1]))], [m.uvp('planks', .5, .1), m.uvp('planks', .9, .8), m.uvp('planks', .1, .8)]) for i in range(6)]
        neck = [(0, -3.9, 1.5, .44, .46), (0, -4.7, 2.0, .38, .40), (0, -5.15, 2.75, .33, .34), (0, -5.35, 3.45, .34, .32), (0, -5.75, 3.80, .42, .36)]; m.loft(neck, 'scales', n=8, auto=True, up=(0, 0, 1)); m.loft([(0, -5.55, 3.86, .40, .34), (0, -6.10, 3.86, .36, .26), (0, -6.75, 3.74, .24, .17), (0, -6.95, 3.72, .14, .10)], 'scales', n=8, auto=True, up=(0, 0, 1))   # neck, head and snout
        with m.at((0, -5.60, 3.50), rx(14)): m.loft([(0, 0, 0, .28, .12), (0, -.65, -.03, .24, .10), (0, -1.15, 0, .12, .06)], 'scales', n=7, auto=True, up=(0, 0, 1))
        for q in ([(0, 4.3, 1.5), (0, 5.2, 1.7), (0, 5.75, 2.5), (0, 5.45, 3.3), (0, 5.0, 3.5)],): m.tube(q, [.34, .28, .20, .13, .03], 'scales', n=7)
    for s in (-1, 1):
        m.tube([(s * .24, -5.55, 4.10), (s * .42, -5.15, 4.50), (s * .40, -4.70, 4.85)], [.10, .08, 0], 'horn', n=5); m.ball((s * .30, -6.00, 4.02), (.09, .12, .10), 'glowyellow', n=6, rows=2); m.tube([(s * .18, -6.75, 3.70), (s * .55, -7.10, 3.45), (s * .75, -6.85, 3.10)], [.05, .04, 0], 'gold', n=4)
        for i in range(3): m.loft([(s * .20, -6.15 - .24 * i, 3.66, .045), (s * .20, -6.15 - .24 * i, 3.46, 0)], 'bone', n=4)
        for i in range(7): y = -2.7 + .9 * i; w = 1.60 - .035 * (y - .1) ** 2; m.beam((s * (w - .1), y, .62), (s * (w + 1.15), y + .34, .02), .07, .07, 'wood', caps=False); m.beam((s * (w + .75), y + .23, .22), (s * (w + 1.34), y + .39, -.08), .06, .30, 'p_red')
        for y in (-2.4, -1.1, .2, 1.5, 2.8): w = 1.60 - .035 * (y - .1) ** 2; m.box((.10, .34, .30), 'void', (s * (w * .985), y, 1.18)); m.box((.14, .44, .06), 'gold', (s * (w * .99), y, 1.38))
    m.loft([(0, -6.75, 3.60, .14), (0, -7.02, 3.58, .05)], 'fire', n=6, auto=True, up=(0, 0, 1))
    for y in np.linspace(-3.0, 3.2, 8):
        w = 1.64 - .035 * (y - .1) ** 2
        for t in (.8, 1.57, 2.34): p = V(math.cos(t) * w, y, 1.02 + math.sin(t) * w * .62); d = V(math.cos(t) * .5, 0, 1); m.loft([(*(p - d * .03), .10), (*(p + d * (.46 if t == 1.57 else .30)), 0)], 'iron', n=4, auto=True)
    mast(m, -.45, 1.9, 6.3, .13, pennant=1.1); fanned(m, -.45, 2.75, 5.9, 3.5, 't_cloth', 5); mast(m, 2.35, 1.9, 5.1, .11, pennant=.8); fanned(m, 2.35, 2.65, 4.8, 2.4, 'c_red', 4); return m

# ---------------------------------------------------------------- what stands on the decks. Muzzles point to -Y, the foot is at Z = 0
def carriage(m, w=.34, L=.62, tile='beam'):
    for s in (-1, 1): m.box((.08, L, .20), tile, (s * w / 2, .05, .20)); [m.loft([(s * (w / 2 + .03), y, .10, .10), (s * (w / 2 + .11), y, .10, .10)], 'wood', n=7, auto=True) for y in (-.16, .26)]
    m.box((w, .12, .10), tile, (0, .22, .16))
def tubegun(m, z, y0, y1, r0, r1, tile='irondark', muzzle=1.3, rings=('gold',), x=0):
    m.loft([(x, y0 + .10, z, 0), (x, y0 + .06, z, r0 * .5), (x, y0, z, r0), (x, y0 + (y1 - y0) * .55, z, (r0 + r1) / 2), (x, y1 + .05, z, r1), (x, y1, z, r1 * muzzle)], tile, n=8, auto=True, capt='void')
    for i, t in enumerate(rings): y = y0 + (y1 - y0) * (.16 + .34 * i); r = r0 + (r1 - r0) * (.16 + .34 * i); m.loft([(x, y + .03, z, r * 1.14), (x, y - .03, z, r * 1.14)], t, n=8, auto=True)
def gun_cannon(): m = Model('gun-cannon'); carriage(m); tubegun(m, .36, .36, -.78, .15, .10, rings=('gold', 'gold')); return m
def gun_swivel():
    m = Model('gun-swivel'); m.loft([(0, 0, 0, .16), (0, 0, .08, .10), (0, 0, .46, .07)], 'wood', n=6)
    for s in (-1, 1): m.beam((0, 0, .44), (s * .12, 0, .60), .05, tile='iron'); tubegun(m, .64, .28, -.52, .075, .055, 'bronze', x=s * .085, rings=())
    m.tube([(0, .28, .64), (0, .55, .56)], .035, 'wood', n=5); return m
def gun_short(): m = Model('gun-short'); carriage(m, .46, .56, 'planks'); tubegun(m, .40, .30, -.50, .23, .21, 'irondark', 1.18, ('p_red',)); [m.ball((s * .44, .28, .11), .11, 'iron', n=6, rows=2) for s in (-1, 1)]; return m
def gun_long(): m = Model('gun-long'); carriage(m, .32, .90); tubegun(m, .40, .50, -1.50, .14, .085, 'bronze', 1.35, ('irondark', 'irondark', 'irondark')); return m
def gun_mortar():
    m = Model('gun-mortar'); m.box((.84, .84, .16), 'beam', (0, 0, .08)); [m.box((.10, .46, .34), 'irondark', (s * .33, .05, .30)) for s in (-1, 1)]
    with m.at((0, .08, .34), rx(-58)): tubegun(m, 0, .22, -.66, .27, .25, 'irondark', 1.16, ('gold', 'gold'))
    return m
def gun_rockets():
    m = Model('gun-rockets'); m.loft([(0, .05, 0, .28), (0, .05, .18, .22)], 'irondark', n=8)
    with m.at((0, .05, .46), rx(-26)):
        m.box((.72, .84, .44), 'crate', faces='xXyYzZ', tiles={'y': 'void'}); m.box((.78, .08, .50), 'gold', (0, .20, 0), faces='xXzZ')
        for i in (-1, 0, 1):
            for j in (-1, 1): m.loft([(i * .22, -.10, j * .11, .07), (i * .22, -.52, j * .11, .07), (i * .22, -.72, j * .11, 0)], 'p_red' if (i + j) % 2 else 'p_white', n=6, auto=True)
    return m
def gun_flame():
    m = Model('gun-flame'); m.loft([(0, .30, .05, .24), (0, .30, .52, .24), (0, .30, .66, .10)], 'redmetal', n=8); m.loft([(0, .30, .26, .255), (0, .30, .34, .255)], 'gold', n=8, caps=(False, False)); m.tube([(0, .26, .62), (0, .02, .66), (0, -.22, .54)], .06, 'bronze', n=6); m.loft([(0, -.18, .55, .09), (0, -.56, .52, .10), (0, -.72, .51, .19)], 'bronze', n=8, auto=True, capt='fire'); m.beam((0, -.20, 0), (0, -.20, .48), .09, tile='irondark'); return m
def spiked(m, c, r, n=6):
    m.ball(c, r, 'irondark', n=8, rows=3); m.loft([(c[0], c[1], c[2] - r * .14, r * 1.02), (c[0], c[1], c[2] + r * .14, r * 1.02)], 'p_red', n=8, caps=(False, False))
    for i in range(n): a = i * math.tau / n + .26; d = V(math.cos(a), math.sin(a), .35); p = V(*c) + d / np.linalg.norm(d) * r * .9; m.loft([(*p, r * .15), (*(p + d * r * .42), r * .10)], 'gold', n=4, auto=True)
    m.loft([(c[0], c[1], c[2] + r * .9, r * .15), (c[0], c[1], c[2] + r * 1.32, r * .10)], 'gold', n=5)
def gun_mines(): m = Model('gun-mines'); [m.beam((s * .22, -.40, .46), (s * .22, .62, .12), .08, .08, 'irondark') for s in (-1, 1)]; [m.beam((s * .22, -.38, 0), (s * .22, -.38, .46), .08, tile='irondark') for s in (-1, 1)]; spiked(m, (0, -.18, .58), .20, 5); spiked(m, (0, .28, .42), .20, 5); return m
def gun_harpoon():
    m = Model('gun-harpoon'); m.loft([(0, 0, 0, .24), (0, 0, .30, .14), (0, 0, .46, .12)], 'irondark', n=7); m.beam((0, .55, .54), (0, -.55, .58), .15, .13, 'wood'); m.tube([(-.62, -.10, .58), (0, -.42, .60), (.62, -.10, .58)], [.035, .065, .035], 'iron', n=5); m.tube([(0, .30, .66), (0, -1.05, .72)], .035, 'iron', n=5); m.loft([(0, -.98, .72, .13, .05), (0, -1.34, .735, 0, 0)], 'blade', n=4, auto=True); m.loft([(-.20, .46, .24, .17), (.20, .46, .24, .17)], 'rope', n=8, auto=True); return m
def gun_coil():
    m = Model('gun-coil'); m.loft([(0, 0, 0, .34), (0, 0, .14, .30)], 'irondark', n=8); m.loft([(0, 0, .14, .12), (0, 0, .92, .08)], 'bronze', n=7)
    for i in range(4): m.loft([(0, 0, .22 + .17 * i, .25 - .035 * i), (0, 0, .30 + .17 * i, .25 - .035 * i)], 'gold' if i % 2 else 'iron', n=9)
    m.ball((0, 0, 1.06), .19, 'magic', n=8, rows=3); return m
def gun_frost():
    m = Model('gun-frost'); m.loft([(0, .05, 0, .30), (0, .05, .24, .20)], 'irondark', n=8); tubegun(m, .46, .32, -.50, .17, .12, 'iron', 1.5, ('p_blue', 'p_blue'))
    for x, y, z, h, t in ((0, .26, .58, .44, 0), (-.13, .12, .55, .34, 18), (.13, .14, .55, .32, -18), (-.08, .38, .52, .26, 10)):
        with m.at((x, y, z), ry(t)): m.loft([(0, 0, 0, .075), (0, 0, h * .65, .06), (0, 0, h, 0)], 'snow', n=5)
    return m
def gun_torpedo():
    m = Model('gun-torpedo'); [m.box((.62, .12, .22), 'irondark', (0, y, .11)) for y in (-.36, .36)]
    for s in (-1, 1): m.loft([(s * .17, .62, .34, .14), (s * .17, -.66, .34, .14)], 'iron', n=8, auto=True, capt='void'); m.loft([(s * .17, -.50, .34, .10), (s * .17, -.78, .34, .09), (s * .17, -.92, .34, 0)], 'p_red', n=7, auto=True); m.loft([(s * .17, .12, .34, .155), (s * .17, .02, .34, .155)], 'gold', n=8, auto=True)
    return m
def gun_fire():
    m = Model('gun-fire'); carriage(m, .50, .78); tubegun(m, .44, .40, -.95, .21, .15, 'redmetal', 1.45, ('gold', 'gold')); m.loft([(0, -.90, .44, .15), (0, -1.12, .46, .09), (0, -1.30, .50, 0)], 'fire', n=6, auto=True); [m.tube([(s * .20, .30, .46), (s * .32, -.05, .58), (s * .18, -.42, .56)], .04, 'bronze', n=5) for s in (-1, 1)]; return m
def gun_storm():
    m = gun_rockets(); m.name = 'gun-storm'
    for s in (-1, 1): m.loft([(s * .44, .22, .10, .07), (s * .44, .22, .92, .05)], 'bronze', n=6); [m.loft([(s * .44, .22, z, .12), (s * .44, .22, z + .07, .12)], 'gold', n=7) for z in (.42, .62)]; m.ball((s * .44, .22, 1.02), .13, 'magic', n=7, rows=2)
    return m
def gun_cluster():
    m = Model('gun-cluster'); m.box((.96, .96, .16), 'beam', (0, 0, .08)); m.loft([(0, .05, .16, .40), (0, .05, .30, .36)], 'irondark', n=9)
    for x, y in ((-.20, -.10), (.20, -.10), (0, .24)):
        with m.at((x, y + .05, .34), rx(-64)): tubegun(m, 0, .14, -.56, .17, .16, 'irondark', 1.18, ('p_red',))
    spiked(m, (0, .05, .86), .14, 5); return m
def gun_chain():
    m = gun_harpoon(); m.name = 'gun-chain'
    for x, y, z, h, t in ((-.13, .30, .62, .42, 22), (.13, .30, .62, .42, -22), (0, .46, .60, .50, 0)):
        with m.at((x, y, z), ry(t)): m.loft([(0, 0, 0, .08), (0, 0, h * .65, .06), (0, 0, h, 0)], 'snow', n=5)
    m.loft([(0, -1.15, .72, .17, .09), (0, -1.55, .74, 0, 0)], 'snow', n=5, auto=True); return m
def gun_great():
    m = Model('gun-great'); m.loft([(0, .05, 0, .44), (0, .05, .22, .38)], 'irondark', n=10); [m.box((.10, .80, .36), 'plate', (s * .24, .10, .36)) for s in (-1, 1)]; tubegun(m, .54, .56, -1.75, .22, .13, 'plate', 1.5, ('gold', 'gold', 'gold')); m.ball((0, .62, .54), .15, 'magic', n=7, rows=2); return m
def sea_mine(): m = Model('sea-mine'); spiked(m, (0, 0, .10), .46, 7); return m
def shot_rocket():
    m = Model('shot-rocket'); m.loft([(0, .42, 0, .10), (0, -.30, 0, .11), (0, -.62, 0, 0)], 'p_white', n=7, auto=True, capt='fire'); m.loft([(0, -.22, 0, .118), (0, -.36, 0, .105), (0, -.64, 0, 0)], 'p_red', n=7, auto=True); [m.box((.03, .24, .22) if i % 2 else (.22, .24, .03), 'p_red', ((0, .36, s * .13) if i % 2 else (s * .13, .36, 0))) for i in range(2) for s in (-1, 1)]; return m
def shot_torpedo(): m = Model('shot-torpedo'); m.loft([(0, .70, -.06, .05), (0, .46, -.06, .15), (0, -.46, -.06, .16), (0, -.74, -.06, 0)], 'iron', n=8, auto=True); m.loft([(0, -.36, -.06, .168), (0, -.50, -.06, .155), (0, -.76, -.06, 0)], 'p_red', n=8, auto=True); m.box((.03, .24, .36), 'gold', (0, .58, -.06)); return m

def kraken():
    """The great squid: a domed head with burning eyes and eight arms that rise from the water."""
    m = Model('kraken'); R = m.rng
    with tinted(slimegrey=(.66, .30, .48), scales=(.72, .34, .50)):
        m.loft([(0, .2, -1.0, 1.35, 1.45), (0, .2, .2, 1.75, 1.85), (0, .35, 1.4, 1.70, 1.80), (0, .75, 2.5, 1.30, 1.45), (0, 1.30, 3.4, .72, .85), (0, 1.75, 3.95, 0, 0)], 'slimegrey', n=12)
        for s in (-1, 1): flap(m, [(s * .55, 1.25, 3.25), (s * 1.75, 1.95, 3.05), (s * 1.25, 1.15, 1.95)], [(0, 0), (1, 1), (1, 0)], 'scales', t=.14, edge=True)
        for i in range(8):
            a = math.tau * (i + .5) / 8; c, n = math.cos(a), math.sin(a); lift = 2.1 + 1.0 * float(R.random()); k = 3.1 + .5 * float(R.random()); w = .5 * (1 if i % 2 else -1); T = lambda r, z, o: (c * r - n * o, n * r + c * o, z)
            m.tube([T(1.2, -.9, 0), T(k * .80, -.45, 0), T(k, .55, w * .1), T(k + .15, 1.35, w * .35), T(k - .15, lift, w * .8), T(k - .75, lift + .35, w * 1.35), T(k - 1.05, lift + .02, w * 1.5)], [.46, .42, .36, .29, .21, .13, .04], 'slimegrey', n=6)
            for q, (r, z, o, s) in enumerate(((k - .28, .62, w * .1, .12), (k - .14, 1.22, w * .30, .10), (k - .34, lift - .28, w * .66, .08))): m.ball(T(r, z, o), s, 'skin_l', n=5, rows=1)
    for s in (-1, 1): m.ball((s * .92, -1.32, .92), (.30, .26, .36), 'white', n=8, rows=3); m.ball((s * .97, -1.50, .92), (.20, .14, .27), 'glowyellow', n=7, rows=3); m.ball((s * .99, -1.61, .92), (.06, .06, .21), 'void', n=5, rows=2); m.tube([(s * .55, -1.62, 1.28), (s * .95, -1.62, 1.44), (s * 1.34, -1.36, 1.30)], [.10, .13, .07], 'irondark', n=5)
    m.loft([(0, -1.55, .30, .36, .24), (0, -2.02, .12, .22, .17), (0, -2.22, -.12, 0, 0)], 'horn', n=6, auto=True, up=(0, 0, 1)); return m

SHIPS = {'ship-sloop': ship_sloop, 'ship-merchant': ship_merchant, 'ship-brig': ship_brig, 'ship-galley': ship_galley, 'ship-frigate': ship_frigate, 'ship-mortar': ship_mortar, 'ship-galleon': ship_galleon, 'ship-rocket': ship_rocket, 'ship-ironclad': ship_ironclad, 'ship-raven': ship_raven, 'ship-dragon': ship_dragon}
GUNS = {'gun-cannon': gun_cannon, 'gun-swivel': gun_swivel, 'gun-short': gun_short, 'gun-long': gun_long, 'gun-mortar': gun_mortar, 'gun-rockets': gun_rockets, 'gun-flame': gun_flame, 'gun-mines': gun_mines, 'gun-harpoon': gun_harpoon, 'gun-coil': gun_coil, 'gun-frost': gun_frost, 'gun-torpedo': gun_torpedo, 'gun-fire': gun_fire, 'gun-storm': gun_storm, 'gun-cluster': gun_cluster, 'gun-chain': gun_chain, 'gun-great': gun_great}
FLEET = {**SHIPS, **GUNS, 'sea-mine': sea_mine, 'shot-rocket': shot_rocket, 'shot-torpedo': shot_torpedo, 'kraken': kraken}
