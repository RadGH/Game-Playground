"""The last ages: tanks, aircraft, robots, modern soldiers, defence towers, coils, laser walls and the factories that make them."""
import math
from kitmath import V, norm, rx, ry, rz
import rigs
from kit import Model, circle
from gear import *
import people as P
from people import B, side, HANDR, HANDL, basic, hair, pad
from buildings import facing, door, window, hanging, flag, corners, ground, barrel, crate, sack
from power import slab, stack, pipe, pylon, lamp, hall, sign, warning, cross, bomb
from empire import swapped, tinted, variant, assassin, ids_of
T = {b: i for i, b in enumerate(rigs.TKB)}; TK = rigs.TANK
OLIVE, SAND, STEEL, WHITE, DARK, BLUE = (.62, .68, .40), (.92, .80, .55), (.66, .72, .80), (.97, .97, 1.0), (.36, .37, .44), (.55, .68, .86)
def Yrod(m, x, z, y0, y1, r0, r1=None, tile='irondark', n=8, **k): m.loft([(x, y0, z, r0), (x, y1, z, r0 if r1 is None else r1)], tile, n=n, auto=True, **k)
def Xrod(m, y, z, x0, x1, r, tile='irondark', n=8, **k): m.loft([(x0, y, z, r), (x1, y, z, r)], tile, n=n, auto=True, **k)

# ---------------------------------------------------------------- tanks
def tracks(m, x=.66, w=.30, L=1.24, h=.31, z=.34, skirt=None):
    for s in (-1, 1):
        with m.on(0): m.loft([(s * (x - w / 2), 0, z, L, h), (s * (x + w / 2), 0, z, L, h)], 'track', n=14, auto=True, up=(0, 0, 1), sq=3.4, wrap=7, capt='void')
        for k in ('wF', 'wM', 'wB'):
            y = TK[k][1]
            with m.on(T[k]): m.loft([(s * (x + w / 2 - .02), y, .32, .235), (s * (x + w / 2 + .035), y, .32, .215)], 'irondark', n=8, auto=True, capt='iron'); m.box((.03, .34, .07), 'irondark', (s * (x + w / 2 + .045), y, .32), faces='xXyYzZ')
        if skirt:
            with m.on(0): m.box((w + .10, L * 2 + .06, .06), skirt, (s * x, 0, z + h + .035)); m.box((.05, L * 1.9, .20), skirt, (s * (x + w / 2 + .07), 0, z + h - .06), taper=(1, 1.03))
def hull(m, tile='panel', w=.54, top='panel', long=1.16):
    with m.on(0):
        O = [(-long - .04, .42), (-long + .22, .24), (long - .06, .24), (long + .02, .46), (long - .10, .80), (-long + .52, .80)]          # its side, from the front clockwise
        for s in (-1, 1): q = [(s * w, y, z) for y, z in O]; m.face([m.pt(p) for p in (q if s > 0 else q[::-1])], [m.uvp(tile, (p[1] + long) / 2 / long, (p[2] - .2) / .65) for p in (q if s > 0 else q[::-1])])
        for a, b in zip(O, O[1:] + O[:1]): m.sheet([(-w, a[0], a[1]), (w, a[0], a[1]), (w, b[0], b[1]), (-w, b[0], b[1])][::-1], top)
        m.box((w * 1.2, .34, .05), 'irondark', (0, long - .36, .82)); [m.box((w * 1.1, .03, .03), 'iron', (0, long - .46 + .09 * i, .855)) for i in range(3)]
        for s in (-1, 1): m.ball((s * w * .72, -long + .13, .62), .065, 'glowyellow', n=6, rows=1); m.tube([(s * w * .5, long - .05, .60), (s * w * .5, long + .12, .62), (s * w * .5, long + .18, .74)], .05, 'irondark', n=5)
        m.box((.26, .22, .10), 'panel', (-.20, -long + .60, .85), taper=(.9, .8)); m.box((.18, .02, .05), 'lens', (-.20, -long + .485, .86), faces='yxXzZ')
def gun(m, L=1.15, r=.062, x=0, z=None, brake=True, tile='irondark', y=None, trim='iron'):
    z = TK['gun'][2] if z is None else z; y = TK['gun'][1] if y is None else y
    with m.on(T['gun']):
        Yrod(m, x, z, y + .12, y - .18, r * 1.9, r * 1.6, 'irondark'); Yrod(m, x, z, y - .16, y - L, r, r * .92, tile, capt='void'); Yrod(m, x, z, y - L * .55, y - L * .70, r * 1.35, None, trim)
        if brake: m.box((r * 3.4, r * 3.0, r * 2.2), 'irondark', (x, y - L + r, z)); Yrod(m, x, z, y - L - .05, y - L - .06, r * .8, None, 'void', n=6)
def aerial(m, x, y, z, h=.8, tip=True):
    m.beam((x, y, z), (x, y + .04, z + h), .02, tile='irondark')
    if tip: m.sheet([(x, y + .04, z + h - .24), (x, y + .36, z + h - .20), (x, y + .36, z + h - .08), (x, y + .04, z + h - .02)], 't_plate', two=True)
def turret(m, kind='round', trim='gold'):
    with m.on(T['turret']):
        cy, z = .08, .80
        if kind == 'round': m.loft([(0, cy, z, .40, .44), (0, cy, z + .10, .46, .52), (0, cy - .02, z + .30, .40, .44), (0, cy, z + .40, .22, .26)], 't_plate', n=10, sq=2.3)
        elif kind == 'box': m.box((.86, 1.0, .36), 't_plate', (0, cy, z + .20), taper=(.80, .78)); m.box((.60, .30, .24), 'panel', (0, cy + .60, z + .20)); [m.box((.10, .62, .20), 'panel', (s * .46, cy, z + .16)) for s in (-1, 1)]
        elif kind == 'wedge':
            Q = [(-.30, cy - .72), (.30, cy - .72), (.52, cy - .10), (.46, cy + .62), (-.46, cy + .62), (-.52, cy - .10)]
            for (a, b), (c, d) in zip(Q, Q[1:] + Q[:1]): k = .80; m.sheet([(a, b, z), (c, d, z), (c * k, cy + (d - cy) * k, z + .36), (a * k, cy + (b - cy) * k, z + .36)], 't_plate')
            m.loft([(0, cy, z + .35, .40, .50), (0, cy + .05, z + .42, .30, .38)], 'panel', n=6)
        elif kind == 'sleek': m.loft([(0, cy - .70, z + .16, .16, .06), (0, cy - .30, z + .19, .42, .17), (0, cy + .25, z + .20, .46, .20), (0, cy + .68, z + .18, .28, .13)], 't_plate', n=8, auto=True, up=(0, 0, 1), sq=2.8)
        if kind in ('round', 'box', 'wedge'):
            m.loft([(.18, cy + .14, z + .36, .17), (.18, cy + .14, z + .48, .15)], 'irondark', n=8, capt='panel'); m.box((.10, .02, .05), 'lens', (.18, cy - .02, z + .43), faces='yxXzZ'); aerial(m, -.30, cy + .34, z + .30)
def mg(m, x, y, z, bone, L=.42):
    with m.on(bone): m.box((.09, .22, .09), 'irondark', (x, y, z)); Yrod(m, x, z + .01, y - .08, y - L, .022, None, 'iron', n=5); m.box((.10, .10, .10), 'hazard', (x + .09, y + .02, z)); m.beam((x, y, z - .16), (x, y, z), .05, tile='irondark')
def tank(name, col=OLIVE, kind='round', guns=((1.15, .062, 0),), skirt=None, extra=None, top='panel'):
    def make():
        m = Model(name)
        with tinted(panel=col, camo=col):
            hull(m, 'camo' if top == 'camo' else 'panel', top=top); tracks(m, skirt=skirt); turret(m, kind)
            for L, r, x in guns: gun(m, L, r, x)
            if extra: extra(m)
        return m, 'tank', 'shoot'
    return make
def improved(m):
    mg(m, -.18, .10, 1.36, T['turret']); 
    with m.on(0): [m.box((.20, .16, .14), 'crate', (s * .64, .86, .78)) for s in (-1, 1)]; m.box((.90, .05, .30), 'hazard', (0, -1.24, .42), shear=(0, .10))
def aa(m):
    with m.on(T['turret']):
        m.box((.62, .74, .34), 't_plate', (0, .10, .98), taper=(.85, .85)); m.loft([(0, .30, 1.14, .06), (0, .30, 1.42, .05)], 'irondark', n=6); m.loft([(0, .30, 1.42, .04), (0, .24, 1.47, .26), (0, .20, 1.50, .30)], 'iron', n=8, auto=True, capt='panel')
    with m.on(T['gun']):
        with m.at((0, -.05, 1.12), rx(-38)):
            for s in (-1, 1):
                m.box((.20, .52, .30), 'panel', (s * .46, 0, 0))
                for z in (-.075, .075): Yrod(m, s * .46, z, -.24, -1.10, .036, None, 'irondark', n=6, capt='void'); Yrod(m, s * .46, z, -.98, -1.12, .052, None, 'iron', n=6, capt='void')
def assault(m):
    mg(m, -.20, .16, 1.36, T['turret'])
    with m.on(T['turret']):
        for s in (-1, 1): m.box((.22, .50, .24), 'irondark', (s * .60, .12, 1.06)); [m.loft([(s * (.60 + a * .055), -.13, 1.06 + b * .06, .042), (s * (.60 + a * .055), -.22, 1.06 + b * .06, 0)], 'p_red', n=5, auto=True) for a in (-1, 1) for b in (-1, 1)]
    with m.on(0): m.box((1.0, .07, .22), 'panel', (0, -1.20, .52), shear=(0, .12)); [m.box((.14, .30, .10), 'panel', (s * .22, -.72, .82)) for s in (-1, 1)]
def coilgun(m, L=1.25, r=.09, tile='panel', glow='water', rings=4, z=None):
    z = TK['gun'][2] if z is None else z; y = TK['gun'][1]
    with m.on(T['gun']):
        for s in (-1, 1): m.box((.055, L, .15), tile, (s * r * 1.15, y - L / 2 + .1, z), taper=(1, 1))
        Yrod(m, 0, z, y + .05, y - L + .02, r * .55, None, glow, n=6)
        for i in range(rings): Yrod(m, 0, z, y - .22 - i * (L - .34) / max(1, rings - 1), y - .29 - i * (L - .34) / max(1, rings - 1), r * 1.75, None, 'irondark', n=8)
        m.ball((0, y - L + .08, z), r * .95, glow, n=7, rows=2)
def laser(m):
    coilgun(m, 1.30, .095, 'panel', 'p_red')
    with m.on(T['turret']): [m.box((.07, .62, .04), 'p_red', (s * .20, .18, 1.185)) for s in (-1, 1)]; m.loft([(0, .56, 1.05, .16), (0, .82, 1.05, .12)], 'irondark', n=8, auto=True, capt='p_red')
    with m.on(0): [m.box((.03, 1.5, .05), 'p_red', (s * .885, 0, .56)) for s in (-1, 1)]
def oldlaser(m):
    with m.on(T['gun']):
        Yrod(m, 0, 1.05, -.15, -1.10, .075, .06, 'bronze'); [Yrod(m, 0, 1.05, -.42 - .20 * i, -.47 - .20 * i, .14, None, 'redmetal') for i in range(4)]; m.ball((0, -1.18, 1.05), .13, 'p_red', n=7, rows=2); m.loft([(0, -1.06, 1.05, .07), (0, -1.14, 1.05, .16)], 'bronze', n=8, auto=True, caps=(True, False))
    with m.on(T['turret']): [m.loft([(s * .30, .62, .86, .13), (s * .30, .62, 1.20, .13), (s * .30, .62, 1.26, .06)], 'redmetal', n=7) for s in (-1, 1)]; m.tube([(-.30, .62, 1.26), (-.20, .40, 1.40), (0, .10, 1.24)], .035, 'bronze', n=5)
def biggun(name, col, L, r, tilt, shield=True, extra=None, barrels=1, glow=None):
    """A gun on tracks: a long barrel that points up."""
    def make():
        m = Model(name)
        with tinted(panel=col, camo=col):
            hull(m); tracks(m, skirt='panel')
            with m.on(T['turret']):
                m.loft([(0, .18, .80, .46), (0, .18, .92, .42)], 'irondark', n=10)
                for s in (-1, 1): m.box((.10, .74, .56), 't_plate', (s * .34, .16, 1.10), taper=(1, .45))
                if shield: 
                    for s in (-1, 1): m.box((.42, .06, .64), 't_plate', (s * .42, -.20, 1.16), taper=(.8, 1), shear=(0, .10))
                m.box((.62, .34, .30), 'panel', (0, .78, .98)); aerial(m, .28, .86, 1.10)
            with m.on(T['gun']), m.at((0, .16, 1.22), rx(-tilt)):
                for i in range(barrels):
                    x = (i - (barrels - 1) / 2) * r * 3
                    Yrod(m, x, 0, .55, -.22, r * 1.75, r * 1.6, 'panel'); Yrod(m, x, 0, -.18, -L, r, r * .82, 'irondark', capt='void'); m.loft([(x, -L + .16, 0, r * 1.5), (x, -L - .02, 0, r * 1.35)], 'iron', n=8, auto=True, capt='void'); Yrod(m, x, 0, -L * .40, -L * .47, r * 1.3, None, glow or 'gold')
                Yrod(m, 0, r * 2.1, .30, -L * .36, r * .5, None, 'iron', n=6)
            if extra: extra(m)
        return m, 'tank', 'shoot'
    return make
def paladin(m):
    with m.on(T['turret']): m.box((1.0, 1.04, .50), 't_plate', (0, .30, 1.08), taper=(.82, .86)); m.loft([(.22, .20, 1.32, .16), (.22, .20, 1.44, .14)], 'irondark', n=8, capt='panel'); aerial(m, -.34, .60, 1.30)
    with m.on(0): [m.box((.14, .50, .16), 'crate', (s * .60, .62, .78)) for s in (-1, 1)]
def spades(m):
    with m.on(0):
        for s in (-1, 1): m.beam((s * .34, 1.10, .60), (s * .44, 1.46, .10), .10, tile='irondark'); m.box((.34, .08, .34), 'panel', (s * .44, 1.46, .17))
        [Yrod(m, x, .90, .72, 1.12, .07, None, 'redmetal', n=6) for x in (-.18, 0, .18)]
def plasma_mortar():
    m = Model('plasma-mortar-team')
    with tinted(panel=STEEL):
        with m.on(0): m.box((1.0, 1.9, .16), 'panel', (0, 0, .56), full=True); m.box((.70, 1.6, .20), 'irondark', (0, 0, .42)); m.box((1.02, .10, .34), 't_plate', (0, -.95, .74), shear=(0, .08)); [m.box((.06, 1.9, .14), 'hazard', (s * .52, 0, .56)) for s in (-1, 1)]
        for k in ('wF', 'wB'):
            for s in (-1, 1):
                with m.on(T[k]): Xrod(m, TK[k][1], .32, s * .50, s * .72, .31, 'void', n=10); Xrod(m, TK[k][1], .32, s * .70, s * .745, .19, 'iron'); m.box((.03, .32, .08), 'irondark', (s * .75, TK[k][1], .32))
        with m.on(T['turret']): m.loft([(0, -.10, .64, .40), (0, -.10, .78, .32)], 'irondark', n=8); [m.box((.09, .36, .44), 'panel', (s * .26, -.10, .92), taper=(1, .5)) for s in (-1, 1)]
        with m.on(T['gun']), m.at((0, -.10, 1.05), rx(-58)):
            m.loft([(0, .34, 0, .18), (0, .24, 0, .26), (0, -.30, 0, .24), (0, -.72, 0, .22), (0, -.80, 0, .28), (0, -.86, 0, .28)], 'panel', n=9, auto=True, capt='magic'); [Yrod(m, 0, 0, y, y - .08, .285, None, 'magic', n=9) for y in (.10, -.12, -.34)]
    for x, y, t, look in ((-.30, .52, 155, 'face_l'), (.32, .62, 200, 'face_d')):          # the two gunners standing behind it
        with m.on(0), m.at((x, y, .64), rz(t), .62):
            m.loft([(0, 0, 0, .17, .15), (0, 0, .62, .20, .16)], 'c_dark', n=6); m.loft([(0, 0, .56, .24, .18), (0, 0, 1.05, .29, .21), (0, 0, 1.18, .16, .14)], 't_cloth', n=7, sq=2.6); m.loft([(0, 0, 1.14, .13), (0, 0, 1.30, .20), (0, 0, 1.56, .20)], 'skin_l' if look == 'face_l' else 'skin_d', n=8, front=look, up=(0, 1, 0)); m.loft([(0, 0, 1.46, .245), (0, 0, 1.62, .23), (0, 0, 1.74, .10)], 'irondark', n=8)
            for s in (-1, 1): m.tube([(s * .30, 0, 1.08), (s * .36, -.14, .86), (s * .22, -.36, .92)], [.09, .075, .06], 't_cloth', n=5)
    with m.on(0): m.loft([(-.36, .10, .64, .13), (-.36, .10, .92, .13)], 'magic', n=7, capt='irondark')
    return m, 'tank', 'shoot'
def repair_truck():
    m = Model('repair-vehicle')
    for k in ('wF', 'wM', 'wB'):
        for s in (-1, 1):
            with m.on(T[k]): Xrod(m, TK[k][1], .32, s * .46, s * .70, .31, 'void', n=10); Xrod(m, TK[k][1], .32, s * .68, s * .725, .18, 'iron'); m.box((.03, .30, .08), 'irondark', (s * .73, TK[k][1], .32))
    with tinted(panel=(1.0, .72, .20)), m.on(0):
        m.box((.80, 2.5, .16), 'irondark', (0, .05, .52)); m.box((1.16, .72, .52), 'panel', (0, -.84, .88)); m.box((1.10, .62, .44), 't_plate', (0, -.80, 1.34), taper=(.86, .72)); m.box((.86, .04, .26), 'lens', (0, -1.09, 1.34), shear=(0, .06), faces='yxXzZ'); [m.box((.04, .34, .24), 'lens', (s * .525, -.80, 1.34), faces='xXyYzZ') for s in (-1, 1)]
        m.box((1.10, .12, .16), 'hazard', (0, -1.24, .62)); [m.ball((s * .40, -1.21, .90), .085, 'glowyellow', n=6, rows=1) for s in (-1, 1)]; m.loft([(0, -.74, 1.56, .08), (0, -.74, 1.68, .06)], 'fire', n=6)
        m.box((1.20, 1.55, .12), 'panel', (0, .50, .68)); [m.box((.10, 1.5, .34), 't_plate', (s * .56, .50, .90)) for s in (-1, 1)]; m.box((.38, .44, .36), 'redmetal', (-.26, .22, .92)); m.loft([(.28, .92, .74, .15), (.28, .92, 1.16, .15)], 'iron', n=7)
        with m.at((.0, 1.255, .92)): m.box((1.0, .05, .26), 'hazard', faces='yxXYzZ')
    with tinted(panel=(1.0, .72, .20)), m.on(T['turret']):                                # a crane arm with a hook
        m.loft([(0, .34, .74, .20), (0, .34, 1.10, .16)], 'irondark', n=8); m.beam((0, .30, 1.05), (0, .98, 1.86), .16, .16, 'panel'); m.beam((0, .98, 1.80), (0, .10, 2.36), .12, .12, 'panel'); m.ball((0, .98, 1.84), .11, 'irondark', n=7, rows=1); m.beam((0, .13, 2.34), (0, .13, 1.96), .025, tile='irondark'); m.tube([(0, .13, 1.98), (0, .03, 1.90), (0, .10, 1.80), (0, .20, 1.86)], [.03, .035, .03, .01], 'iron', n=5)
    return m, 'tank', 'shoot'
# ---------------------------------------------------------------- aircraft
R = rigs.FLY
def blades(m, n=4, L=1.55, tile='irondark', tip='hazard', c=None):
    c = c or R['copter']['rotor']
    with m.on(1):
        m.loft([(c[0], c[1], c[2] - .16, .07), (c[0], c[1], c[2] + .06, .11), (c[0], c[1], c[2] + .12, .05)], 'iron', n=7)
        for i in range(n):
            with m.at(c, rz(360 / n * i)): m.box((.17, L * .82, .035), tile, (0, -L * .47, .02), full=True); m.box((.17, L * .14, .04), tip, (0, -L * .93, .02))
def tailrotor(m, n=3, r=.36):
    c = R['copter']['tail']
    with m.on(2):
        Xrod(m, c[1], c[2], .06, c[0] + .05, .05, 'iron', n=6)
        for i in range(n):
            with m.at(c, rx(360 / n * i)): m.box((.03, .08, r), 'irondark', (0, 0, r * .55))
def copter(name, col=OLIVE, k=1.0, nose='round', pods=None, bombs=0, blade=4, extra=None, wide=1.0, tile='panel', atomic=False):
    def make():
        m = Model(name); w = wide
        with tinted(panel=col, camo=col):
            with m.on(0):
                if nose == 'round':
                    m.loft([(0, -1.18, .98, .20, .20), (0, -.92, 1.02, .42 * w, .40), (0, -.35, 1.12, .50 * w, .50), (0, .38, 1.18, .44 * w, .46), (0, .82, 1.30, .22, .26)], tile, n=10, auto=True, up=(0, 0, 1), sq=2.5); m.loft([(0, -1.23, 1.10, .14, .14), (0, -.98, 1.22, .37 * w, .28), (0, -.56, 1.33, .43 * w, .31), (0, -.42, 1.35, .40 * w, .28)], 'lens', n=10, auto=True, up=(0, 0, 1))
                else:                                              # two seats, one behind the other, and a thin nose
                    m.loft([(0, -1.45, .92, .10, .10), (0, -1.15, .98, .24, .22), (0, -.40, 1.12, .34 * w, .40), (0, .40, 1.18, .34 * w, .40), (0, .84, 1.30, .20, .24)], tile, n=8, auto=True, up=(0, 0, 1), sq=2.9); m.loft([(0, -1.12, 1.15, .10, .05), (0, -.86, 1.32, .19, .18), (0, -.56, 1.44, .21, .18)], 'lens', n=7, auto=True, up=(0, 0, 1)); m.loft([(0, -.60, 1.44, .12, .10), (0, -.38, 1.58, .21, .20), (0, .0, 1.60, .20, .14)], 'lens', n=7, auto=True, up=(0, 0, 1))
                    with m.at((0, -1.18, .74)): m.ball((0, 0, 0), .12, 'irondark', n=7, rows=2); Yrod(m, 0, -.02, -.05, -.42, .035, None, 'iron', n=6, capt='void')
                m.loft([(0, .60, 1.30, .22, .24), (0, 1.35, 1.38, .13, .13), (0, 2.02, 1.42, .08, .09)], tile, n=8, auto=True, up=(0, 0, 1)); m.loft([(0, 1.90, 1.36, .035, .16), (0, 2.06, 1.62, .03, .13), (0, 2.20, 1.94, .025, .10)], 't_plate', n=6, up=(1, 0, 0), auto=True); m.box((.86, .22, .05), 't_plate', (0, 1.72, 1.40))
                m.loft([(0, -.42, 1.60, .22, .10), (0, -.20, 1.70, .28, .18), (0, .42, 1.68, .24, .16), (0, .62, 1.58, .10, .08)], 't_plate', n=8, auto=True, up=(0, 0, 1)); m.loft([(0, .02, 1.72, .12), (0, .02, 1.84, .07)], 'irondark', n=7)
                for s in (-1, 1):
                    Yrod(m, s * .30, 1.68, -.02, .54, .10, .085, 'irondark', n=7, capt='void'); m.tube([(s * .42, -.88, .22), (s * .46, -.74, .10), (s * .46, .62, .10)], .042, 'irondark', n=5); [m.beam((s * .30, y, .74), (s * .46, y, .12), .045, tile='irondark') for y in (-.50, .36)]
                    m.box((.03, .40, .44), 'panel', (s * .495 * w, -.10, 1.12), faces='xXyYzZ') if nose == 'round' else None
                    if pods:
                        m.box((.52, .34, .06), 't_plate', (s * .66, .08, 1.06)); [(Yrod(m, s * x, .92, .36, -.36, .13, None, 'panel', capt='void'), [m.loft([(s * x + a, -.34, .92 + b, .035), (s * x + a, -.46, .92 + b, 0)], 'p_red', n=4, auto=True) for a, b in ((-.05, 0), (.05, .03))]) for x in ((.80,) if pods == 1 else (.62, .92))]
                    for i in range(bombs): y = -.42 + .48 * i; m.loft([(s * .56, y - .24, .72, 0), (s * .56, y - .14, .72, .10), (s * .56, y + .12, .72, .11), (s * .56, y + .26, .72, .04)], 'hazard' if i % 2 else 'platedark', n=7, auto=True); m.box((.20, .10, .02), 'irondark', (s * .56, y + .24, .72)); m.box((.05, .10, .16), 'irondark', (s * .52, y, .86))
                if atomic: m.loft([(0, -.62, .52, 0), (0, -.46, .52, .17), (0, .18, .52, .20), (0, .46, .52, .09)], 'glowyellow', n=9, auto=True); [Yrod(m, 0, .52, y, y + .08, .215, None, 'irondark', n=9) for y in (-.32, .10)]; [m.box((t[0], .16, t[1]), 'irondark', (0, .46, .52)) for t in ((.36, .03), (.03, .30))]
            blades(m, blade); tailrotor(m)
            if extra: extra(m)
        return m, 'copter', 'shoot'
    return make
def twin_guns(m):
    with m.on(0): [(m.box((.12, .34, .14), 'irondark', (s * .54, -.52, .90)), Yrod(m, s * .54, .90, -.66, -1.10, .035, None, 'iron', n=6, capt='void')) for s in (-1, 1)]
def eyes(m):
    """The scout carries no gun: a big round camera under the nose and a dish on the back."""
    with m.on(0): m.ball((0, -1.02, .62), .20, 'irondark', n=9, rows=3); m.loft([(0, -1.18, .60, .13), (0, -1.27, .59, .10)], 'lens', n=9, auto=True); m.loft([(0, .66, 1.62, .04), (0, .66, 1.86, .04)], 'iron', n=6); m.loft([(0, .66, 1.86, .05), (0, .60, 1.98, .26)], 't_plate', n=10)
def radome(m):
    with m.on(1): c = R['copter']['rotor']; m.ball((c[0], c[1], c[2] + .20), (.18, .18, .10), 't_plate', n=8, rows=2)
def shark(m):
    with m.on(0): [m.box((.02, .26, .10), 'white', (s * .20, -1.12, .86)) for s in (-1, 1)]

def jet(name, col=STEEL, kind='delta', guns='missile', glow='water', trim='t_plate', k=1.0):
    def make():
        m = Model(name)
        def wing(Q, z, t, tile, dz=0):
            """One flat wing on each side: Q runs from the root front, to the tip front, tip back, root back."""
            for s in (-1, 1):
                a = [V(s * x, y, z + dz * (x - Q[0][0]) + t) for x, y in Q]; b = [p - V(0, 0, 2 * t) for p in a]; f = 1 if s > 0 else -1
                m.sheet([a[0], a[1], a[2], a[3]][::f], tile, full=True); m.sheet([b[0], b[1], b[2], b[3]][::-f], 'panel', full=True)
                for i, j in ((0, 1), (1, 2), (2, 3)): m.sheet([b[i], b[j], a[j], a[i]][::f], 'irondark')
        with tinted(panel=col), m.on(0):
            if kind == 'delta':
                m.loft([(0, -1.62, .66, 0, 0), (0, -1.20, .68, .11, .10), (0, -.55, .72, .22, .20), (0, .30, .72, .30, .20), (0, 1.08, .72, .22, .17)], 'panel', n=8, auto=True, up=(0, 0, 1), sq=2.4); wing([(.18, -.45), (1.32, .72), (1.32, .96), (.18, .90)], .70, .03, trim); fins = [(.24, .62, 0)]; en = [0]
            elif kind == 'swept':
                m.loft([(0, -1.75, .66, 0, 0), (0, -1.25, .68, .12, .11), (0, -.55, .74, .22, .23), (0, .30, .74, .34, .22), (0, 1.12, .72, .30, .16)], 'panel', n=8, auto=True, up=(0, 0, 1), sq=2.6); wing([(.24, -.30), (1.50, .64), (1.50, .92), (.24, .52)], .72, .03, trim, .04); wing([(.24, .78), (.78, 1.12), (.78, 1.28), (.24, 1.18)], .72, .025, trim); wing([(.12, -1.05), (.50, -.80), (.50, -.70), (.12, -.78)], .74, .02, trim); fins = [(.26, .72, 14), ]; en = [-.16, .16]
            elif kind == 'apex':
                m.loft([(0, -1.80, .68, 0, 0), (0, -1.10, .70, .18, .09), (0, -.40, .74, .40, .19), (0, .40, .74, .46, .20), (0, 1.06, .72, .36, .14)], 'panel', n=8, auto=True, up=(0, 0, 1), sq=2.3); wing([(.30, -.90), (1.62, .30), (1.40, .98), (.30, .72)], .72, .035, trim, -.10); wing([(.30, .62), (.95, 1.24), (.80, 1.42), (.24, 1.10)], .74, .03, 'panel', .42); fins = [(.36, .62, 26)]; en = [-.22, 0, .22]
                m.sheet([(.30, -.85, .765), (1.60, .27, .640), (1.58, .36, .643), (.30, -.68, .765)], glow); m.sheet([(-.30, -.68, .765), (-1.58, .36, .643), (-1.60, .27, .640), (-.30, -.85, .765)], glow)
            else:                                                  # a heavy flying wing
                m.loft([(0, -1.10, .72, .10, .07), (0, -.70, .76, .34, .20), (0, .10, .78, .46, .28), (0, .92, .74, .30, .14)], 'panel', n=8, auto=True, up=(0, 0, 1), sq=2.4); wing([(.30, -.72), (1.95, .55), (1.95, .86), (.30, .95)], .74, .05, trim, .02); fins = [(.62, .48, 10)]; en = [-.66, -.30, .30, .66]
            m.loft([(0, -1.02 if kind != 'heavy' else -.88, .80, .07, .04), (0, -.70, .90, .15, .13), (0, -.38, .95, .15, .11), (0, -.10, .92, .07, .05)], 'lens', n=7, auto=True, up=(0, 0, 1))
            for x, y, a in fins:
                for s in ((-1, 1) if a else (0,)):
                    with m.at((s * x, y, .82), ry(s * a)):
                        q = [(0, 0, 0), (0, .52, 0), (0, .66, .58), (0, .36, .58)]
                        for d in (-1, 1): g = [V(d * .02, p[1], p[2]) for p in q]; m.sheet(g[::1] if d > 0 else [g[1], g[0], g[3], g[2]], 't_plate')
                        for i, j in ((0, 3), (3, 2), (2, 1)): p0, p1 = V(*q[i]), V(*q[j]); m.sheet([p0 + V(-.02, 0, 0), p0 + V(.02, 0, 0), p1 + V(.02, 0, 0), p1 + V(-.02, 0, 0)], 'irondark', two=True)
            for x in en: ye = 1.02 if kind != 'heavy' else .80; m.loft([(x, ye - .20, .72, .13), (x, ye + .16, .72, .115)], 'irondark', n=8, auto=True, capt='fire'); m.loft([(x, ye + .15, .72, .085), (x, ye + .62, .72, 0)], glow, n=6, auto=True)
            if kind != 'heavy': [m.box((.13, .50, .20), 'irondark', (s * .30, -.18, .66), taper=(1, .8)) for s in (-1, 1)]
            if guns == 'missile':
                for s in (-1, 1):
                    for x in ((.62, .92) if kind != 'delta' else (.72,)): m.loft([(s * x, -.20, .58, 0), (s * x, -.08, .58, .05), (s * x, .52, .58, .05)], 'white', n=6, auto=True); m.box((.18, .12, .015), 'p_red', (s * x, .46, .58)); m.box((.04, .20, .10), 'irondark', (s * x, .22, .66))
            elif guns == 'laser':
                for s in (-1, 1): Yrod(m, s * 1.0, .62, .45, -.30, .06, .05, 'irondark', n=6, capt=glow); m.ball((s * 1.0, -.34, .62), .055, glow, n=6, rows=1); Yrod(m, s * .20, .58, -.40, -1.02, .035, None, 'iron', n=5, capt=glow)
            else:
                for s in (-1, 1):
                    for x in (.52, .96, 1.36): y = .10 + (x - .5) * .5; m.loft([(s * x, y - .32, .52, 0), (s * x, y - .20, .52, .09), (s * x, y + .16, .52, .10), (s * x, y + .32, .52, .04)], 'platedark' if x != .96 else 'hazard', n=7, auto=True); m.box((.18, .10, .02), 'irondark', (s * x, y + .28, .52)); m.box((.04, .14, .12), 'irondark', (s * x, y, .65))
        return m, 'jet', 'shoot'
    return make
def bomber(name, col, glow='fire', big=False):
    """A slow, wide aeroplane with propellers (or jets) and a bomb under its belly."""
    def make():
        m = Model(name)
        with tinted(panel=col), m.on(0):
            m.loft([(0, -1.45, .90, .12, .12), (0, -1.18, .94, .27, .27), (0, -.30, .98, .33, .34), (0, .60, 1.0, .25, .27), (0, 1.62, 1.06, .09, .10)], 'panel', n=10, auto=True, up=(0, 0, 1)); m.loft([(0, -1.47, .93, .09, .09), (0, -1.36, .96, .19, .19), (0, -1.20, 1.0, .245, .245)], 'lens', n=10, auto=True, up=(0, 0, 1)); m.loft([(0, -.98, 1.20, .10, .07), (0, -.74, 1.30, .17, .13), (0, -.46, 1.28, .10, .07)], 'lens', n=7, auto=True, up=(0, 0, 1))
            for s in (-1, 1):
                Q = [(.22, -.55), (1.95, -.10), (1.95, .22), (.22, .28)]; a = [V(s * x, y, 1.08 + .05 * x) for x, y in Q]; b = [p - V(0, 0, .10 - .03 * i % 2) for i, p in enumerate(a)]; f = 1 if s > 0 else -1; m.sheet(a[::f], 't_plate', full=True); m.sheet(b[::-f], 'panel', full=True); [m.sheet([b[i], b[j], a[j], a[i]][::f], 'irondark') for i, j in ((0, 1), (1, 2), (2, 3))]
                m.box((.74, .30, .05), 't_plate', (s * .38, 1.50, 1.10)); 
                for x in ((.78, 1.36) if big else (1.0,)):
                    y = -.55 + .26 * x * .5; m.loft([(s * x, y - .12, 1.08, .10), (s * x, y, 1.08, .17), (s * x, y + .62, 1.10, .10)], 'panel', n=8, auto=True, capt='irondark'); m.loft([(s * x, y - .24, 1.08, 0), (s * x, y - .12, 1.08, .07)], 'p_red', n=6, auto=True); [m.box((.07, .03, .72) if i else (.72, .03, .07), 'irondark', (s * x, y - .16, 1.08)) for i in (0, 1)]; m.loft([(s * x, y + .60, 1.10, .07), (s * x, y + .90, 1.10, 0)], glow, n=6, auto=True)
            with m.at((0, 0, 0)): m.loft([(0, 1.36, 1.10, .04, .20), (0, 1.52, 1.42, .035, .16), (0, 1.66, 1.78, .03, .11)], 't_plate', n=6, auto=True, up=(1, 0, 0))
            m.loft([(0, -.78, .52, 0), (0, -.62, .52, .19), (0, .10, .52, .23), (0, .42, .52, .10)], 'glowyellow' if not big else 'glowgreen', n=10, auto=True); [Yrod(m, 0, .52, y, y + .09, .245, None, 'platedark', n=10) for y in (-.45, .02)]; [m.box(t, 'irondark', (0, .42, .52)) for t in ((.46, .18, .03), (.03, .18, .40))]; [m.box((.05, .10, .22), 'irondark', (0, y, .72)) for y in (-.36, .06)]
            sign_at(m, big)
        return m, 'jet', 'shoot'
    return make
def sign_at(m, big):
    for s in (-1, 1):
        with m.at((s * .335, -.15, 1.02), rz(90 * s)): m.plate(circle(.17, 8), .02, 'glowyellow'); m.plate([(-.09, -.07), (.09, -.07), (0, .11)], .04, 'void', edge='')
def airship():
    m = Model('airship'); c = R['airship']['tail']
    with m.on(0):
        m.loft([(0, -2.55, 2.1, 0, 0), (0, -2.30, 2.1, .42, .42), (0, -1.55, 2.12, .86, .84), (0, -.30, 2.14, 1.06, 1.02), (0, 1.05, 2.12, .84, .82), (0, 2.05, 2.1, .38, .38), (0, 2.45, 2.1, .16, .16)], 't_canvas', n=12, auto=True, up=(0, 0, 1)); 
        for y, r in ((-1.62, .855), (-.30, 1.075), (1.02, .855)): m.loft([(0, y - .05, 2.13, r, r * .97), (0, y + .05, 2.13, r, r * .97)], 'gold', n=12, auto=True, up=(0, 0, 1), caps=(False, False))
        m.loft([(0, -2.62, 2.1, 0), (0, -2.40, 2.1, .30)], 'gold', n=10, auto=True)
        for a in (0, 90, 180, 270):
            with m.at((0, 1.70, 2.1), ry(a)): m.plate([(-.03, .30), (.03, .30), (.03, 1.34), (-.03, 1.18)], .80, 't_plate', edge='t_plate')
        m.loft([(0, -1.35, .62, .10, .16), (0, -1.0, .52, .34, .26), (0, .35, .50, .36, .28), (0, .85, .60, .18, .18)], 'planks', n=8, auto=True, up=(0, 0, 1), sq=3); m.box((.74, 1.5, .08), 'wood', (0, -.25, .80)); m.box((.62, 1.0, .40), 'planks', (0, -.10, 1.02)); m.box((.70, 1.1, .08), 't_plain', (0, -.10, 1.25))
        for s in (-1, 1):
            [m.box((.04, .26, .22), 'windowlit', (s * .315, y, 1.02), faces='xXyYzZ') for y in (-.38, .16)]; [m.beam((s * .32, y, .82), (s * .52, y * 1.2, 1.36), .03, tile='rope') for y in (-.80, .0, .50)]; m.loft([(s * .52, -.20, .62, .10), (s * .52, .36, .62, .10)], 'bronze', n=7, auto=True); [m.box((.05, .03, .52), 'wood', (s * .52, .40, .62)), m.box((.52, .03, .05), 'wood', (s * .52, .40, .62))]
            m.ball((s * .20, -1.24, .72), .07, 'glowyellow', n=6, rows=1)
        m.box((.30, .05, .20), 'windowlit', (0, -.62, 1.02), faces='yxXzZ')
    with m.on(2):
        Yrod(m, 0, 2.1, 2.42, 2.62, .09, None, 'bronze', n=7)
        for a in (0, 90, 180, 270):
            with m.at(c, ry(a) @ rz(18)): m.box((.16, .03, .62), 'wood', (0, 0, .36))
    return m, 'airship', 'shoot'
def satellite():
    m = Model('satellite')
    with tinted(panel=WHITE), m.on(0):
        m.box((.62, .92, .62), 'gold', (0, 0, .80)); m.box((.66, .22, .66), 't_plate', (0, -.10, .80)); m.loft([(0, .44, .80, .24), (0, .66, .80, .15)], 'irondark', n=8, auto=True, capt='fire'); m.beam((0, 0, 1.10), (0, -.14, 1.36), .08, tile='iron')
        with m.at((0, -.16, 1.44), rx(38)): m.loft([(0, 0, -.06, .10), (0, 0, .02, .34), (0, 0, .15, .54)], 'panel', n=12, caps=(True, False)); m.loft([(0, 0, .15, .54), (0, 0, .05, .34), (0, 0, -.02, .0)], 'panel', n=12, caps=(False, False)); m.beam((0, 0, -.02), (0, 0, .36), .035, tile='irondark'); m.ball((0, 0, .38), .06, 'p_red', n=6, rows=1)
        for s in (-1, 1):
            Xrod(m, 0, .80, s * .30, s * .56, .045, 'iron', n=6)
            for i in range(2): x = s * (.92 + .74 * i); m.box((.68, .92, .04), 'solar', (x, 0, .80), full=True); m.box((.04, .98, .06), 'irondark', (x - s * .36, 0, .80))
            m.box((.04, .98, .06), 'irondark', (s * 2.02, 0, .80))
        m.loft([(0, -.46, .78, .14), (0, -.66, .78, .18)], 'irondark', n=8, auto=True, capt='lens'); m.beam((.2, .2, .5), (.34, .34, .12), .03, tile='iron')
    return m, 'jet', 'shoot'
def energy_shield():
    m = Model('energy-shield')
    with m.on(0):
        m.ball((0, 0, 1.0), .26, 'magic', n=8, rows=3); m.loft([(0, 0, .52, .07), (0, 0, .74, .16)], 'irondark', n=7)
        for ring, (el, n) in enumerate(((-18, 8), (18, 8), (54, 5))):
            for i in range(n):
                a = 360 / n * (i + .5 * ring)
                with m.at((0, 0, 1.0), rz(a) @ rx(-el)), m.at((0, -.86, 0)): m.plate(circle(.215, 6), .035, 'water', edge='t_plain')
    return m, 'jet', 'shoot'

# ---------------------------------------------------------------- soldiers
def rifle(m, L=.95, metal='irondark', body='c_dark', mag=True, scope=False, glow=None, big=False):
    """-Y is up, the barrel points along +Z."""
    k = 1.35 if big else 1; m.box((.055 * k, .13 * k, .42), metal, (0, .01, .08)); m.box((.05 * k, .12 * k, .24), body, (0, .06, -.24), shear=(0, 0)); m.box((.055 * k, .10 * k, .30), body, (0, 0, .42)); m.loft([(0, -.015, .55, .022 * k), (0, -.015, L, .020 * k)], 'iron', n=6); m.loft([(0, -.015, L - .12, .036 * k), (0, -.015, L, .034 * k)], metal, n=6, capt=glow or 'void'); m.box((.04, .13, .05), metal, (0, .10, -.04))
    if mag: m.box((.045 * k, .20 * k, .09), metal, (0, .15 * k, .16), shear=(0, 0))
    if big: m.loft([(-.04, .17, .16, .10), (.04, .17, .16, .10)], metal, n=8, auto=True, capt='t_plain')
    if scope: m.loft([(0, -.12, .0, .036), (0, -.12, .32, .034), (0, -.12, .38, .046)], metal, n=6, capt='lens'); [m.box((.03, .06, .04), metal, (0, -.075, z)) for z in (.06, .28)]
    else: m.box((.03, .07, .10), metal, (0, -.08, .10))
    if glow: [m.box((.075 * k, .03, .06), glow, (0, -.045, .30 + .09 * i)) for i in range(3)]; m.loft([(0, .0, .56, .05), (0, .0, .64, .05)], glow, n=6)
def soldier(name, cloth=OLIVE, skin='l', face='face_l', vest='t_plate', headgear='helmet', wpn=None, extra=None, armour=False, boots='l_dark', sleeve='camo', pants='camo', k=1.0, w=1.0):
    def make():
        m = Model(name)
        with tinted(camo=cloth, panel=cloth), m.at(scale=k):
            basic(m, skin, face, shirt='camo', sleeve=sleeve, fore='l_dark' if not armour else 'panel', pants=pants, boots=boots, glove='l_dark', cuff='irondark' if armour else 'c_dark', beltt='l_dark', buckle='iron', knee='irondark' if not armour else 'panel', w=w)
            with m.on(B['chest']):
                m.loft([(0, -.006, .84, .228 * w, .180), (0, -.010, .98, .258 * w, .198), (0, -.012, 1.12, .296 * w, .216), (0, 0, 1.23, .235, .19)], vest, n=8, sq=3, caps=(False, False))
                if armour: m.box((.30, .06, .20), 'panel', (0, -.21, 1.09), taper=(1.1, 1)); m.box((.10, .03, .05), 'water', (0, -.248, 1.09), faces='yxXzZ')
                else: [m.box((.11, .07, .12), 'l_dark', (x, -.215, .91)) for x in (-.13, 0, .13)]; m.box((.13, .02, .07), 'white', (.12, -.232, 1.10), faces='yxXzZ')
                m.box((.36, .17, .36), 'l_dark' if not armour else 'panel', (0, .25, 1.05), taper=(.9, .9)); m.loft([(-.20, .27, 1.28, .075), (.20, .27, 1.28, .075)], 't_cloth', n=6, auto=True) if not armour else [m.box((.07, .03, .22), 'water', (s * .09, .345, 1.05)) for s in (-1, 1)]
            for s in (-1, 1): pad(m, s, 'irondark' if not armour else 't_plate', .14 if not armour else .17, .06, None if not armour else 'panel')
            with m.on(B['head']):
                if headgear == 'helmet': m.loft([(0, .0, 1.55, .262, .262), (0, .01, 1.62, .258, .258), (0, .0, 1.76, .205, .21), (0, 0, 1.83, .09, .09), (0, 0, 1.845, 0, 0)], 'camo', n=9, caps=(True, False)); m.loft([(0, 0, 1.60, .266, .266), (0, 0, 1.65, .262, .262)], 'irondark', n=9, caps=(False, False)); m.box((.14, .06, .08), 'lens', (0, -.265, 1.645))
                elif headgear == 'beret': hair(m, 'h_black', 'short', None); m.loft([(0, 0, 1.64, .22, .22), (.05, .01, 1.72, .29, .27), (.09, .02, 1.79, .18, .17), (.09, .02, 1.815, 0, 0)], 't_cloth', n=9, caps=(True, False)); m.box((.08, .03, .09), 'gold', (-.08, -.235, 1.70))
                elif headgear == 'band': hair(m, 'h_black', 'short', 'short'); m.loft([(0, 0, 1.60, .228, .222), (0, 0, 1.68, .226, .22)], 't_cloth', n=8, caps=(False, False)); m.tube([(0, .20, 1.64), (.06, .34, 1.56), (.10, .38, 1.34)], [.04, .05, 0], 't_cloth', n=4)
                elif headgear == 'diver': m.loft([(0, .02, 1.60, .235, .235), (0, .01, 1.74, .20, .20), (0, 0, 1.82, .08, .08), (0, 0, 1.835, 0, 0)], 'c_dark', n=9, caps=(True, False)); m.box((.34, .08, .15), 't_plain', (0, -.215, 1.56)); m.box((.28, .04, .10), 'lens', (0, -.255, 1.56), faces='yxXzZ'); m.tube([(.20, -.14, 1.40), (.26, -.10, 1.60), (.25, -.04, 1.92)], .03, 'p_red', n=5)
                elif headgear == 'visor': m.loft([(0, -.01, 1.30, .19, .19), (0, -.01, 1.48, .262, .262), (0, 0, 1.68, .245, .25), (0, 0, 1.82, .10, .11), (0, 0, 1.835, 0, 0)], 'panel', n=9, caps=(True, False)); m.box((.38, .07, .12), 'water', (0, -.235, 1.55), taper=(.9, 1)); m.box((.05, .30, .06), 't_plate', (0, -.04, 1.84)); [Xrod(m, 0, 1.52, s * .24, s * .30, .07, 'irondark', n=7) for s in (-1, 1)]
                elif headgear == 'ghillie': hood_leaf(m)
                elif headgear == 'dark': P.hood(m, 'platedark', k=1.06); m.box((.32, .05, .09), 'water', (0, -.225, 1.54), faces='yxXzZ')
                elif headgear == 'fire': m.loft([(0, .04, 1.60, .31, .36), (0, .04, 1.64, .30, .35), (0, 0, 1.68, .235, .24), (0, 0, 1.82, .17, .19), (0, 0, 1.90, .05, .08)], 'glowyellow', n=9); m.box((.05, .42, .08), 'gold', (0, .0, 1.88)); m.box((.17, .05, .17), 'p_red', (0, -.235, 1.76), taper=(.8, 1))
            if extra: extra(m)
            if wpn: hold(m, HANDR, B['weaponR'], wpn)
        return m, 'gunner', 'shoot'
    return make
def hood_leaf(m):
    P.hood(m, 'f_moss', k=1.10); [m.ball((math.sin(a) * .22, .04 - math.cos(a) * .18, z), .10, 'leaf_oak' if i % 2 else 'leaf_lime', n=5, rows=1) for i, (a, z) in enumerate(((-1.4, 1.62), (1.3, 1.66), (2.4, 1.72), (-2.4, 1.70), (.4, 1.86), (3.1, 1.52)))]
def belts(m):
    with m.on(B['chest']): [m.beam((s * .24, -.20, 1.21), (-s * .20, -.225, .86), .075, .03, 'gold', up=(0, -1, 0)) for s in (-1, 1)]
def medic(m):
    with m.on(B['back']): m.box((.24, .02, .07), 'glowgreen', (0, .345, 1.06)); m.box((.07, .024, .24), 'glowgreen', (0, .345, 1.06))
    with m.on(B['head']): [m.box(q, 'glowgreen', (0, 0, 1.822)) for q in ((.36, .11, .06), (.11, .36, .062))]          # a green cross (the red one is a protected emblem), on top where the camera sees it
    with m.on(B['hips']): m.box((.12, .28, .24), 'white', (.27, .0, .70)); m.box((.02, .16, .05), 'glowgreen', (.335, 0, .70)); m.box((.022, .05, .16), 'glowgreen', (.335, 0, .70))
def tanks2(m, tile='glowyellow'):
    with m.on(B['back']): [m.loft([(s * .10, .36, .80, .06), (s * .10, .36, .86, .10), (s * .10, .36, 1.24, .10), (s * .10, .36, 1.32, .04)], tile, n=7) for s in (-1, 1)]
def elite(m):
    tanks2(m, 't_plain'); belts(m); [pad(m, s, 't_plate', .17, .07, 'gold') for s in (-1, 1)]
def cloakleaf(m): cape(m, 'f_moss', .30, .85, z=1.25, y=.30, flare=1.5, inner='leaf_oak')
def cloakdark(m): cape(m, 'platedark', .30, .88, z=1.25, y=.30, flare=1.5, inner='void')
def fireman():
    m = soldier('fireman', (1.0, .80, .30), vest='t_cloth', headgear='fire', sleeve='t_cloth', boots='irondark')()[0]
    with m.on(B['hips']): m.loft([(0, .02, .52, .27, .24), (0, .01, .80, .23, .175)], 't_cloth', n=8, sq=2.6, caps=(True, False), capt='void'); m.loft([(0, .02, .55, .277, .247), (0, .02, .62, .268, .236)], 'hazard', n=8, sq=2.6, caps=(False, False), wrap=4)
    with m.on(B['chest']): m.loft([(0, -.006, 1.0, .272, .206), (0, -.006, 1.06, .284, .212)], 'glowyellow', n=8, sq=3, caps=(False, False))
    tanks2(m); hold(m, HANDR, B['weaponR'], axe, .78, .22, 'p_red', 'wood'); return m, 'human', 'attack'
def genesis():
    r = assassin('genesis-assassin', 'platedark', 'irondark', 'magic', 'magic'); m = r[0]
    with m.on(B['head']): m.box((.30, .05, .055), 'magic', (0, -.232, 1.53), faces='yxXzZ')
    with m.on(B['back']): [m.box((.06, .05, .40), 'magic', (s * .10, .235, 1.02)) for s in (-1, 1)]
    return r

# ---------------------------------------------------------------- robots
def robot(name, col, glow, wpn, bulk=1.0, extra=None, headk=1.0):
    def make():
        m = Model(name); w = bulk
        with tinted(panel=col):
            with m.on(B['hips']): m.loft([(0, .0, .62, .15, .13), (0, .0, .72, .20 * w, .16), (0, 0, .82, .17, .14)], 'irondark', n=8, sq=3); m.box((.20, .06, .24), 't_plate', (0, -.17, .66), taper=(1.15, 1))
            with m.on(B['chest']):
                m.loft([(0, 0, .80, .13, .12), (0, 0, .92, .14, .13)], 'track', n=8, wrap=2); m.loft([(0, 0, .88, .19 * w, .16), (0, -.02, 1.02, .30 * w, .22), (0, -.01, 1.20, .33 * w, .23), (0, 0, 1.30, .20, .17)], 'panel', n=8, sq=3.4)
                m.box((.34 * w, .08, .20), 't_plate', (0, -.225, 1.12), taper=(1.15, 1)); m.loft([(0, -.24, 1.12, .085), (0, -.30, 1.12, .07)], 'irondark', n=8, auto=True, capt=glow); m.box((.38 * w, .20, .36), 'irondark', (0, .26, 1.10), taper=(.85, .8)); [m.loft([(s * .10, .30, 1.22, .06), (s * .13, .36, 1.44, .055)], 'iron', n=6, capt='fire') for s in (-1, 1)]
            with m.on(B['head']), m.at((0, 0, 1.30), scale=headk): m.loft([(0, 0, -.04, .09), (0, 0, .08, .09)], 'irondark', n=6); m.box((.30, .30, .24), 'panel', (0, -.01, .18), taper=(.86, .82)); m.box((.27, .05, .075), glow, (0, -.165, .20), faces='yxXzZ'); m.box((.20, .06, .08), 'irondark', (0, -.15, .09)); m.box((.07, .30, .07), 't_plate', (0, -.01, .32)); [Xrod(m, 0, .18, s * .15, s * .20, .07, 'irondark', n=7) for s in (-1, 1)]; m.beam((.16, .06, .22), (.19, .10, .48), .025, tile='iron')
            for s, S in ((-1, 'R'), (1, 'L')):
                sh, e, h, hp, kn, an = (side(q, s) for q in ('sh', 'el', 'ha', 'hip', 'kn', 'an'))
                with m.on(B['arm' + S]): m.loft([(sh[0] + s * .05, 0, sh[2] - .08, .13 * w, .16), (sh[0] + s * .07, 0, sh[2] + .06, .15 * w, .18), (sh[0] + s * .04, 0, sh[2] + .15, .10, .12)], 't_plate', n=8, sq=3); m.tube([sh, e], [.07, .06], 'irondark', n=6); m.ball(e, .075, 'iron', n=7, rows=1)
                with m.on(B['fore' + S]): m.tube([e - (0, 0, .03), (e + h) / 2, h + (0, 0, .04)], [.07, .105 * w, .085], 'panel', n=7); m.box((.11, .13, .12), 'irondark', h - (0, 0, .02))
                with m.on(B['thigh' + S]): m.tube([hp + (0, 0, .03), kn + (0, 0, .03)], [.105 * w, .075], 'panel', n=7); m.ball(hp, .10, 'irondark', n=7, rows=1)
                with m.on(B['shin' + S]): m.ball(kn, .085, 'iron', n=7, rows=1); m.loft([(an[0], an[1], .08, .075, .085), (kn[0], kn[1] + .02, kn[2] - .14, .11 * w, .12), (kn[0], kn[1], kn[2] - .02, .07, .08)], 'panel', n=7, sq=3); m.box((.10, .05, .14), 't_plate', (kn[0], kn[1] - .10, kn[2] - .02), taper=(.8, 1))
                with m.on(B['foot' + S]): m.box((.19, .34, .10), 'irondark', (an[0], an[1] - .06, .05), taper=(.8, .8)); m.box((.13, .12, .10), 'panel', (an[0], an[1] - .01, .12))
            if extra: extra(m)
            hold(m, HANDR, B['weaponR'], wpn)
        return m, 'gunner', 'shoot'
    return make
def autocannon(n=1, glow=None, L=.95):
    def f(m):
        m.box((.13, .17, .40), 'irondark', (0, 0, .06)); m.box((.10, .12, .16), 'panel', (0, .02, -.20)); m.loft([(-.07, .16, .08, .12), (.07, .16, .08, .12)], 'irondark', n=8, auto=True, capt='hazard')
        for i in range(n): a = 2 * math.pi * i / n; x, y = (math.cos(a) * .055, math.sin(a) * .055) if n > 1 else (0, 0); m.loft([(x, y, .24, .034 if n > 1 else .055), (x, y, L, .030 if n > 1 else .05)], 'iron', n=6, capt=glow or 'void')
        for z in (.36, L - .12): m.loft([(0, 0, z, .11), (0, 0, z + .07, .11)], 't_plain' if z < .5 else 'irondark', n=8)
        if glow: m.loft([(0, 0, L - .04, .07), (0, 0, L + .04, .10)], 'irondark', n=8, capt=glow); [m.box((.15, .19, .04), glow, (0, 0, -.02 + .10 * i)) for i in range(3)]
    return f
def rockets(m):
    with m.on(B['back']):
        for s in (-1, 1):
            with m.at((s * .34, .16, 1.46), rx(-12)): m.box((.24, .40, .22), 't_plate'); [m.loft([(a * .055, -.19, b * .05, .042), (a * .055, -.27, b * .05, 0)], 'p_red', n=5, auto=True) for a in (-1, 1) for b in (-1, 1)]
            m.beam((s * .16, .20, 1.24), (s * .30, .18, 1.40), .07, tile='irondark')
def shoulderguns(m):
    rockets(m)
    with m.on(B['chest']): [m.loft([(s * .30, -.02, 1.30, .07), (s * .42, .02, 1.52, 0)], 'gold', n=5, auto=True) for s in (-1, 1)]
def destroyer_bits(m):
    with m.on(B['back']): [m.loft([(s * .16, .26, 1.16, .05, .10), (s * .44, .36, 1.52, .04, .13), (s * .52, .40, 1.86, 0, 0)], 't_plate', n=5, auto=True, up=(0, 1, 0)) for s in (-1, 1)]; m.ball((0, .38, 1.14), .12, 'magic', n=8, rows=2)
    with m.on(B['head']): m.loft([(0, -.10, 1.66, .03, .05), (0, .10, 1.84, .02, .05), (0, .26, 1.80, 0, 0)], 'magic', n=5, auto=True, up=(1, 0, 0))
def zapper():
    """A little walking machine with a coil on its back (it uses the spider's skeleton, with four legs)."""
    m = Model('zapper', 45); L = rigs.spider_legs(1.0); bz = .44; S = {b: i for i, b in enumerate(rigs.SPB)}
    with tinted(panel=(.90, .92, 1.0)):
        with m.on(S['body']): m.loft([(0, .06, bz - .16, .26, .24), (0, .06, bz + .02, .42, .40), (0, .06, bz + .18, .36, .34), (0, .06, bz + .26, .20, .19)], 'panel', n=8, sq=2.8); m.loft([(0, .06, bz + .0, .435, .415), (0, .06, bz + .08, .425, .405)], 't_plate', n=8, sq=2.8, caps=(False, False)); [m.loft([(0, .10, bz + z, r), (0, .10, bz + z + .07, r)], 'bronze', n=9) for z, r in ((.30, .20), (.44, .18), (.58, .16), (.72, .14))]; m.loft([(0, .10, bz + .24, .09), (0, .10, bz + .92, .07)], 'irondark', n=7); m.ball((0, .10, bz + 1.02), .18, 'water', n=8, rows=3)
        with m.on(S['fangs']): m.box((.34, .16, .20), 'irondark', (0, -.36, bz + .02), taper=(.9, 1)); m.box((.24, .04, .09), 'water', (0, -.45, bz + .04), faces='yxXzZ'); [m.tube([(s * .14, -.40, bz - .06), (s * .22, -.60, bz - .10), (s * .12, -.74, bz - .10)], [.035, .035, .01], 'iron', n=5) for s in (-1, 1)]
        for key, (a, e, f, d) in L.items():
            if key[1] in '12': continue
            with m.on(S['leg' + key]): m.tube([a + d * .14, e], [.055, .06], 'irondark', n=6); m.ball(e, .10, 't_plate', n=7, rows=1)
            with m.on(S['foot' + key]): m.tube([e, e * .5 + f * .5 + d * .04, V(f[0], f[1], .04)], [.07, .075, .03], 'panel', n=6); m.loft([(f[0], f[1], .0, .09), (f[0], f[1], .06, .05)], 'irondark', n=6)
    return m, 'spider', 'attack'

# ---------------------------------------------------------------- towers (2 x 2 cells)
def pylon_base(m, h=2.2, body='panel', trim='irondark', glow=None, col=WHITE, plaza='concrete', n=8):
    m.loft([(0, 0, 0, .98), (0, 0, .30, .96)], plaza, n=8, sq=6, caps=(False, True)); m.loft([(0, 0, .30, .84), (0, 0, .46, .80)], trim, n=n)
    with tinted(panel=col): m.loft([(0, 0, .44, .70), (0, 0, h * .60, .56), (0, 0, h - .22, .54)], body, n=n, caps=(False, False), wrap=4); m.loft([(0, 0, h - .26, .54), (0, 0, h - .06, .82), (0, 0, h + .10, .82)], body, n=n, wrap=4, capt=trim)
    m.loft([(0, 0, h + .02, .86), (0, 0, h + .14, .86)], trim, n=n, capt='concrete')
    if glow: m.loft([(0, 0, h * .62, .575), (0, 0, h * .62 + .09, .575)], glow, n=n, caps=(False, False))
    door(m, 0, -.66, .30, w=.50, h=.86, tile='doorstrong', frame=trim, step=False)
    for f, x, y in (('X', .60, 0), ('x', -.60, 0), ('Y', 0, .60)): hanging(m, x, y, h - .34, f, .50, 1.0)
def tower(name, top, h=2.2, **k):
    def make(): m = Model(name); pylon_base(m, h, **k); top(m, h + .14); return m
    return make
def cradle(m, z, w=.36, h=.46): m.loft([(0, 0, z, .46), (0, 0, z + .12, .40)], 'irondark', n=9); [m.box((.10, .46, h), 't_plate', (s * w, 0, z + .10 + h / 2), taper=(1, .5)) for s in (-1, 1)]; Xrod(m, 0, z + h - .02, -w - .08, w + .08, .06, 'iron', n=6)
def rocketry(m, z):
    cradle(m, z, .18)
    with m.at((0, 0, z + .58), rx(-30)):
        for s in (-1, 1): m.box((.50, .96, .44), 't_plate', (s * .50, 0, 0)); m.box((.54, .12, .48), 'irondark', (s * .50, .20, 0)); [(m.loft([(s * .50 + a * .125, -.44, b * .115, .075), (s * .50 + a * .125, -.52, b * .115, .07)], 'irondark', n=7, auto=True), m.loft([(s * .50 + a * .125, -.50, b * .115, .055), (s * .50 + a * .125, -.70, b * .115, 0)], 'p_red', n=6, auto=True)) for a in (-1, 1) for b in (-1, 1)]
def lasertop(m, z):
    cradle(m, z, .30, .56)
    with m.at((0, 0, z + .60), rx(-6)): m.loft([(0, .62, 0, .14), (0, .50, 0, .24), (0, -.20, 0, .22), (0, -.40, 0, .15)], 't_plate', n=9, auto=True); [Yrod(m, 0, 0, y, y - .07, .26, None, 'gold', n=9) for y in (.30, .02)]; Yrod(m, 0, 0, -.38, -.92, .09, .075, 'irondark'); [Yrod(m, 0, 0, y, y - .05, .15, None, 'iron') for y in (-.52, -.68)]; m.ball((0, -.96, 0), .12, 'p_red', n=8, rows=2); [m.loft([(s * .20, .30, .10, .05), (s * .34, .46, .52, 0)], 'p_red', n=5, auto=True) for s in (-1, 1)]
def gatling(m, z):
    cradle(m, z, .34, .56)
    with m.at((0, 0, z + .62), rx(-8)): m.loft([(0, .66, 0, .16), (0, .54, 0, .27), (0, .06, 0, .27)], 't_plate', n=9, auto=True); [Yrod(m, .13 * math.cos(a), .13 * math.sin(a), .06, -1.0, .055, None, 'iron', n=6, capt='void') for a in (i * math.pi / 3 for i in range(6))]; [Yrod(m, 0, 0, y, y - .09, .22, None, 'irondark', n=10) for y in (-.12, -.52, -.88)]; m.loft([(.30, .30, -.14, .19), (.56, .30, -.14, .19)], 'hazard', n=9, auto=True, capt='irondark')
def sandbags(m, z, r=.76, n=11, gap=1):
    for lay in range(2):
        for i in range(n - gap - lay * 0): a = 2 * math.pi * (i + .5 + gap / 2 + lay * .5) / n - math.pi / 2; m.loft([(math.cos(a - .29) * r, math.sin(a - .29) * r, z + .09 + .16 * lay, .10, .075), (math.cos(a) * r, math.sin(a) * r, z + .09 + .16 * lay, .135, .10), (math.cos(a + .29) * r, math.sin(a + .29) * r, z + .09 + .16 * lay, .10, .075)], 'c_linen', n=5, auto=True, up=(0, 0, 1))
def machinegun(m, z):
    sandbags(m, z); m.loft([(0, .05, z, .10), (0, .05, z + .62, .07)], 'irondark', n=7)
    with m.at((0, .05, z + .72), rx(-5)): [(m.box((.13, .50, .18), 'irondark', (s * .17, 0, 0)), Yrod(m, s * .17, .01, -.22, -.92, .042, None, 'iron', n=6, capt='void'), Yrod(m, s * .17, .01, -.34, -.58, .07, None, 'irondark', n=7), m.box((.14, .20, .22), 'hazard', (s * .32, .02, -.02))) for s in (-1, 1)]; [m.box((.36, .05, .50), 't_plate', (s * .34, -.20, .10), taper=(.7, 1), shear=(0, .08)) for s in (-1, 1)]
def whirlwind(m, z):
    m.loft([(0, 0, z, .26), (0, 0, z + 1.40, .10)], 'irondark', n=8)
    for j in range(4):
        r, zz = .86 - .15 * j, z + .16 + .32 * j; m.loft([(0, 0, zz, r * .34), (0, 0, zz + .09, r * .34)], 'gold', n=8)
        for i in range(5):
            with m.at((0, 0, zz), rz(72 * i + 27 * j)): m.sheet([(r * .22, -.10, -.02), (r, -.02, .06), (r * .94, .24, .16), (r * .22, .12, .08)], 't_plate', two=True); m.beam((r * .24, -.10, -.02), (r, -.02, .06), .05, tile='water')
    m.ball((0, 0, z + 1.50), .17, 'water', n=8, rows=2)
def antiair(m, z):
    cradle(m, z, .24, .50)
    with m.at((0, 0, z + .56), rx(-42)): m.box((.40, .56, .36), 't_plate'); [(m.box((.16, .48, .30), 'irondark', (s * .36, 0, 0)), [(Yrod(m, s * .36, b * .085, -.22, -1.12, .038, None, 'iron', n=6, capt='void'), Yrod(m, s * .36, b * .085, -1.0, -1.14, .055, None, 'irondark', n=6, capt='void')) for b in (-1, 1)]) for s in (-1, 1)]
    m.beam((.58, .40, z), (.58, .40, z + .90), .06, tile='irondark')
    with m.at((.58, .40, z + .98), rx(50)): m.loft([(0, 0, 0, .06), (0, 0, .08, .26)], 'panel', n=9, caps=(True, True), capt='irondark'); m.ball((0, 0, .20), .045, 'p_red', n=5, rows=1)
def oldantiair(m):
    with m.at((0, 0, 0)): z = 1.40; sandbags(m, z, .74); m.loft([(0, .05, z, .16), (0, .05, z + .50, .10)], 'irondark', n=7)
    with m.at((0, .05, z + .62), rx(-40)): m.box((.34, .44, .24), 'iron'); [(Yrod(m, s * .13, .02, -.18, -1.10, .05, .042, 'irondark', n=7, capt='void'), Yrod(m, s * .13, .02, -.98, -1.12, .068, None, 'bronze', n=7, capt='void')) for s in (-1, 1)]; [m.loft([(s * .24, .08, 0, .17), (s * .29, .08, 0, .17)], 'wheel', n=9, auto=True) for s in (-1, 1)]; m.box((.62, .05, .34), 't_plate', (0, -.24, .06))
def low_antiair():
    m = Model('low-tech-anti-air-tower'); m.loft([(0, 0, 0, .98), (0, 0, .22, .95)], 'stone', n=4, sq=30); 
    for x in (-.74, .74):
        for y in (-.74, .74): m.box((.20, .20, 1.10), 'beam', (x, y, .75))
    m.walls(-.70, .70, -.70, .70, .2, 1.24, 'planks'); m.box((1.86, 1.86, .16), 'wood', (0, 0, 1.30), full=True, top='planks'); door(m, 0, -.71, .20, w=.52, h=.86, tile='door', step=False)
    for f, x, y in (('X', .74, 0), ('x', -.74, 0), ('Y', 0, .74)): hanging(m, x, y, 1.16, f, .52, .80)
    oldantiair(m); return m
def flak(m, z):
    cradle(m, z, .40, .62)
    with m.at((0, .05, z + .66), rx(-48)): m.loft([(0, .46, 0, .20), (0, .30, 0, .28), (0, -.30, 0, .25)], 'irondark', n=9, auto=True); Yrod(m, 0, 0, -.28, -1.10, .15, .13, 'iron', capt='void'); m.loft([(0, -1.0, 0, .17), (0, -1.16, 0, .22)], 'irondark', n=9, auto=True, capt='void'); [Yrod(m, s * .17, .16, .10, -.60, .05, None, 'gold', n=6) for s in (-1, 1)]
    for s in (-1, 1): m.box((.44, .06, .66), 't_plate', (s * .40, -.40, z + .40), taper=(.7, 1), shear=(0, .10))
    [m.loft([(x, y, z, .07), (x, y, z + .28, .07), (x, y, z + .42, 0)], 'gold', n=6) for x, y in ((.62, .50), (.46, .64), (-.60, .52))]
def combust(m, z):
    for s in (-1, 1): m.loft([(s * .42, .28, z, .24), (s * .42, .28, z + .62, .24), (s * .42, .28, z + .76, .10)], 'p_red', n=9); m.loft([(s * .42, .28, z + .30, .25), (s * .42, .28, z + .40, .25)], 'hazard', n=9, caps=(False, False), wrap=4)
    m.loft([(0, -.10, z, .32), (0, -.10, z + .50, .22)], 'irondark', n=8)
    with m.at((0, -.10, z + .62), rx(-4)): m.loft([(0, .30, 0, .16), (0, -.20, 0, .20), (0, -.55, 0, .13), (0, -.74, 0, .22)], 'bronze', n=9, auto=True, capt='fire'); m.loft([(0, -.72, 0, .14), (0, -.92, 0, .17), (0, -1.28, .10, 0)], 'fire', n=7, auto=True)
    for s in (-1, 1): m.tube([(s * .42, .28, z + .74), (s * .34, .16, z + .92), (s * .08, .14, z + .70)], .05, 'iron', n=6)
def implosion(m, z):
    m.loft([(0, 0, z, .40), (0, 0, z + .26, .24)], 'irondark', n=8)
    for i in range(4): a = math.pi / 2 * i + math.pi / 4; c, s = math.cos(a), math.sin(a); m.tube([(c * .34, s * .34, z + .04), (c * .72, s * .72, z + .42), (c * .70, s * .70, z + 1.0), (c * .30, s * .30, z + 1.36)], [.12, .11, .085, .01], 't_plate', n=6); m.ball((c * .73, s * .73, z + .72), .085, 'gold', n=6, rows=1)
    m.ball((0, 0, z + .74), .32, 'magic', n=10, rows=4); 
    with m.at((0, 0, z + .74), rx(24) @ ry(18)): m.loft([(0, 0, -.03, .48), (0, 0, .03, .48)], 'void', n=14, caps=(False, False)); m.loft([(0, 0, .03, .40), (0, 0, -.03, .40)], 'void', n=14, caps=(False, False)); [m.sheet([(math.cos(a) * r0, math.sin(a) * r0, zz), (math.cos(a) * r1, math.sin(a) * r1, zz), (math.cos(b) * r1, math.sin(b) * r1, zz), (math.cos(b) * r0, math.sin(b) * r0, zz)], 'void') for zz, r0, r1 in ((.03, .40, .48), (-.03, .48, .40)) for a, b in ((2 * math.pi * i / 14, 2 * math.pi * (i + 1) / 14) for i in range(14))]
def horn(m, k=1.0):
    """A loudspeaker horn that points forward."""
    with m.at((0, 0, 0), rx(90), k):
        m.loft([(0, 0, -.40, 0), (0, 0, -.34, .15), (0, 0, -.06, .17), (0, 0, .20, .13), (0, 0, .44, .24), (0, 0, .64, .45)], 't_plate', n=10, caps=(False, False)); m.loft([(0, 0, .58, .43), (0, 0, .69, .46)], 'gold', n=10, caps=(False, False)); m.loft([(0, 0, .69, .46), (0, 0, .67, .40)], 'gold', n=10, caps=(False, False)); m.loft([(0, 0, .67, .40), (0, 0, .46, .20), (0, 0, .36, 0)], 'irondark', n=10, caps=(False, False)); m.ball((0, 0, .50), .13, 'water', n=7, rows=2)
def concussion(m, z):
    cradle(m, z, .24, .50)
    with m.at((0, .10, z + .62), rx(-6)): horn(m, 1.12)
def concussion2(m, z):
    m.loft([(0, 0, z, .34), (0, 0, z + .9, .22)], 'irondark', n=8)
    for a in (0, 120, 240):
        with m.at((0, 0, z + .46), rz(a)), m.at((0, -.24, 0)): horn(m, .80)
    m.loft([(0, 0, z + .86, .30), (0, 0, z + .98, .30)], 'gold', n=8); m.loft([(0, 0, z + .96, .12), (0, 0, z + 1.30, .08)], 'irondark', n=7); m.ball((0, 0, z + 1.40), .17, 'water', n=8, rows=2)

def coil(name, h, rings, tier):
    def make():
        m = Model(name); m.loft([(0, 0, 0, .98), (0, 0, .28, .95)], 'concrete', n=8, sq=6); m.loft([(0, 0, .28, .74), (0, 0, .62, .50)], 'irondark', n=8); [m.box((.36, .06, .40) if f in 'yY' else (.06, .36, .40), 't_plate', (x, y, .50)) for f, x, y in (('y', 0, -.68), ('Y', 0, .68), ('X', .68, 0), ('x', -.68, 0))]
        m.loft([(0, 0, .55, .22), (0, 0, h, .13)], 'iron', n=8)
        for i in range(rings): z = .72 + (h - .95) * i / (rings - 1); r = .46 - .20 * i / (rings - 1); m.loft([(0, 0, z, r * .92), (0, 0, z + .05, r), (0, 0, z + .10, r * .92)], 'bronze' if tier < 2 else 'gold', n=10)
        k = (.30, .36, .40)[tier]; m.loft([(0, 0, h - .06, k * 1.35), (0, 0, h + .05, k * 1.55), (0, 0, h + .16, k * 1.35)], 'iron', n=12); m.ball((0, 0, h + .16 + k * .7), k, ('water', 'water', 'magic')[tier], n=10, rows=4)
        if tier:
            for i in range(4 if tier > 1 else 3):
                a = 2 * math.pi * i / (4 if tier > 1 else 3) + math.pi / 4; c, s = math.cos(a), math.sin(a); H = h + (.50 if tier > 1 else -.30); m.tube([(c * .78, s * .78, .24), (c * .82, s * .82, H * .55), (c * .66, s * .66, H)], [.10, .08, .05], 't_plate', n=6); m.ball((c * .66, s * .66, H + .06), .12, 'water' if tier < 2 else 'magic', n=7, rows=2); [m.loft([(c * .81, s * .81, zz, .13), (c * .81, s * .81, zz + .07, .13)], 'bronze' if tier < 2 else 'gold', n=7) for zz in (.8, 1.3)]
        if tier > 1:
            for i in range(8): a = math.pi / 4 * i; m.loft([(math.cos(a) * .58, math.sin(a) * .58, h + .05, .05), (math.cos(a) * .84, math.sin(a) * .84, h + .12, 0)], 'magic', n=4, auto=True)
        return m
    return make
def light_generator():
    m = Model('light-generator'); m.loft([(0, 0, 0, .98), (0, 0, .26, .95)], 'concrete', n=8, sq=6)
    with tinted(panel=WHITE): m.loft([(0, 0, .26, .80), (0, 0, .70, .62), (0, 0, .86, .44)], 'panel', n=8, wrap=4)
    m.loft([(0, 0, .60, .69), (0, 0, .68, .66)], 'glowyellow', n=8, caps=(False, False)); [m.box((.40, .06, .30) if f else (.06, .40, .30), 't_plate', (x, y, .42)) for f, x, y in ((1, 0, -.79), (1, 0, .79), (0, .79, 0), (0, -.79, 0))]
    for i in range(3): a = 2 * math.pi * i / 3 + .5; c, s = math.cos(a), math.sin(a); m.tube([(c * .36, s * .36, .84), (c * .62, s * .62, 1.30), (c * .60, s * .60, 1.90), (c * .28, s * .28, 2.42)], [.09, .08, .07, .03], 't_plate', n=6)
    m.ball((0, 0, 1.62), .42, 'glowyellow', n=10, rows=4); m.loft([(0, 0, .84, .16), (0, 0, 1.26, .08)], 'gold', n=8); m.loft([(0, 0, 2.34, .32), (0, 0, 2.44, .32)], 'gold', n=9); m.loft([(0, 0, 2.44, .10), (0, 0, 2.90, 0)], 'glowyellow', n=6)
    return m

# ---------------------------------------------------------------- laser walls
def emitter(m, x, h=1.9):
    with tinted(panel=WHITE): m.box((.24, .40, h), 'panel', (x, 0, h / 2), taper=(.8, .7))
    m.box((.27, .44, .14), 't_plate', (x, 0, h * .97)); [m.box((.26, .20, .10), 'p_red', (x, 0, .52 + .42 * i)) for i in range(3)]
def lbase(m):
    m.box((2.0, .72, .20), 'concrete', (0, 0, .10), full=True, faces='xXyYZ'); m.box((2.0, .46, .16), 'irondark', (0, 0, .28), faces='xXyYZ'); [m.box((2.0, .05, .08), 'hazard', (0, s * .25, .29), full=True) for s in (-1, 1)]
def laser_straight():
    m = Model('laser-wall-straight'); lbase(m); [emitter(m, s * .86) for s in (-1, 1)]; [m.loft([(-.80, 0, .52 + .42 * i, .05), (.80, 0, .52 + .42 * i, .05)], 'p_red', n=6, auto=True, caps=(False, False)) for i in range(3)]; return m
def laser_post():
    m = Model('laser-wall-post'); m.loft([(0, 0, 0, 1.0), (0, 0, .24, .99)], 'concrete', n=4, sq=40)
    with tinted(panel=WHITE): m.box((1.02, 1.02, 1.72), 'panel', (0, 0, 1.08), taper=(.72, .72))
    m.box((.92, .92, .16), 't_plate', (0, 0, 1.98)); m.loft([(0, 0, 2.04, .24), (0, 0, 2.30, .12)], 'irondark', n=8); m.ball((0, 0, 2.44), .20, 'p_red', n=8, rows=3)
    for a in (0, 90, 180, 270):
        with m.at((0, 0, 0), rz(a)): m.box((.16, .10, 1.10), 'p_red', (0, -.46, 1.05), shear=(0, .05), faces='yxXzZ'); m.box((.44, .52, .22), 'irondark', (0, -.72, .34), taper=(.8, 1))
    return m
def laser_gate(opened=False):
    def make():
        m = Model('laser-wall-gate-' + ('open' if opened else 'closed'))
        with tinted(panel=WHITE): [m.box((.36, .80, 2.3), 'panel', (s * .82, 0, 1.15), taper=(.8, .8)) for s in (-1, 1)]
        for s in (-1, 1): m.box((.36, .74, .14), 't_plate', (s * .82, 0, 2.34)); m.ball((s * .82, 0, 2.50), .13, 'glowgreen' if opened else 'p_red', n=7, rows=2); [m.box((.06, .30, .10), 'glowgreen' if opened else 'p_red', (s * .645, 0, .45 + .42 * i)) for i in range(4)]
        m.box((1.30, .30, .16), 'irondark', (0, 0, 2.12)); m.box((1.30, .50, .05), 'hazard', (0, 0, .03), full=True)
        if not opened: [m.loft([(-.64, 0, .45 + .42 * i, .05), (.64, 0, .45 + .42 * i, .05)], 'p_red', n=6, auto=True, caps=(False, False)) for i in range(4)]
        return m
    return make

# ---------------------------------------------------------------- factories (4 x 4 cells)
def rollup(m, x, y, z, w=1.0, h=1.1, face='y'):
    with facing(m, x, y, z, face): m.box((w + .18, .10, h + .10), 'irondark', (0, -.02, h / 2 + .05)); m.box((w, .08, h), 'iron', (0, -.06, h / 2)); [m.box((w, .03, .04), 'irondark', (0, -.11, h * (i + 1) / 5)) for i in range(4)]; m.box((w + .18, .06, .12), 'hazard', (0, -.09, h + .12), full=True)
def gear(m, x, y, z, face, r=.34, tile='gold'):
    with facing(m, x, y, z, face): Q = []; [Q.extend([(math.cos(a + d) * k, math.sin(a + d) * k) for d, k in ((0, r * .78), (.12, r), (.42, r), (.54, r * .78))]) for a in (i * math.pi / 4 for i in range(8))]; m.plate(Q, .09, tile); m.plate(circle(r * .34, 8), .13, 'irondark', edge='')
def factory():
    m = Model('factory'); slab(m); m.walls(-1.7, .95, -.95, 1.6, .16, 1.85, 'brick'); corners(m, -1.7, .95, -.95, 1.6, .16, 1.85, .18, 'irondark')
    for i in range(3):                                             # a saw-toothed roof with windows to the north
        y0 = -.98 + .86 * i; y1 = y0 + .87; a, b = -1.78, 1.03
        m.sheet([(a, y0, 1.85), (b, y0, 1.85), (b, y1, 2.52), (a, y1, 2.52)], 't_plate', full=True); m.sheet([(b, y1, 1.85), (a, y1, 1.85), (a, y1, 2.52), (b, y1, 2.52)], 'window', full=True); m.sheet([(b, y0, 1.85), (b, y1, 1.85), (b, y1, 2.52), (b, y0 + .001, 1.86)], 'brick'); m.sheet([(a, y1, 1.85), (a, y0, 1.85), (a, y0 + .001, 1.86), (a, y1, 2.52)], 'brick'); m.beam((a, y1, 2.52), (b, y1, 2.52), .10, tile='irondark')
    m.box((2.86, 2.70, .12), 'irondark', (-.375, .325, 1.82)); rollup(m, -.85, -.96, .16, 1.10, 1.15); [window(m, .35, -.97, 1.02, w=.62, h=.58, sill='irondark')]; [window(m, -1.72, y, 1.05, 'x', .60, .58, sill='irondark') for y in (-.3, .9)]
    stack(m, 1.42, 1.25, 3.7, .30, 'brick', ('t_plain', 'white')); stack(m, 1.42, .45, 3.1, .26, 'brick', ('t_plain',)); pipe(m, [(1.42, -.10, .62), (1.42, -.62, .62), (.95, -.62, .62)], .11); m.loft([(1.42, -.10, .16, .30), (1.42, -.10, .80, .30), (1.42, -.10, .94, .14)], 'iron', n=9); [crate(m, x, y, .16, .42, t) for x, y, t in ((1.05, -1.40, 8), (1.52, -1.30, -12))]; gear(m, .35, -1.0, 1.60, 'y', .24); hanging(m, .98, .35, 1.70, 'X', .6, 1.0); return m
def bomb_factory():
    m = Model('bomb-factory'); slab(m); hall(m, -1.65, .75, -.55, 1.65, .16, 1.70, 'concrete'); rollup(m, -.95, -.56, .16, 1.0, 1.10); window(m, .15, -.58, 1.02, w=.6, h=.5, sill='irondark')
    m.loft([(-.45, .55, 1.86, .62), (-.45, .55, 2.02, .50)], 'irondark', n=10)                   # the big round bomb on the roof
    m.ball((-.45, .55, 2.52), .60, 'platedark', n=12, rows=5); m.loft([(-.45, .55, 3.04, .20), (-.45, .55, 3.22, .20)], 'gold', n=8); m.tube([(-.45, .55, 3.20), (-.40, .55, 3.40), (-.24, .50, 3.52)], .045, 'rope', n=5); m.ball((-.20, .49, 3.56), .12, 'fire', n=6, rows=2); warning(m, -.45, -.06, 2.50, 'y', .26)
    stack(m, 1.30, 1.25, 3.0, .28, 'concrete', ('hazard',)); m.loft([(1.30, .35, .16, .34), (1.30, .35, 1.10, .34), (1.30, .35, 1.30, .12)], 'p_red', n=10); m.loft([(1.30, .35, .56, .35), (1.30, .35, .74, .35)], 'hazard', n=10, caps=(False, False), wrap=5); pipe(m, [(1.30, .02, .90), (1.30, -.30, .90), (.75, -.30, .90)], .08)
    for i, x in enumerate((-.10, .42, .94, 1.46)): m.loft([(x, -1.30, .16, .17), (x, -1.30, .66, .17), (x, -1.30, .92, .06), (x, -1.30, .98, 0)], 'hazard' if i % 2 else 'platedark', n=8)
    m.box((2.1, .56, .08), 'planks', (.68, -1.30, .17)); hanging(m, -1.68, .55, 1.55, 'x', .6, 1.0); return m
def zapper_factory():
    m = Model('zapper-factory'); slab(m)
    with tinted(panel=WHITE): hall(m, -1.65, 1.0, -.60, 1.65, .16, 1.65, 'panel')
    rollup(m, -.32, -.61, .16, 1.05, 1.05); [m.box((.36, .05, .12), 'water', (x, -.63, 1.32), faces='yxXzZ') for x in (-1.25, .66)]
    for x, y, h in ((-1.0, .95, 1.30), (.35, .95, 1.30)): m.loft([(x, y, 1.84, .34), (x, y, 2.0, .24)], 'irondark', n=9); m.loft([(x, y, 1.9, .10), (x, y, 1.9 + h, .08)], 'iron', n=7); [m.loft([(x, y, 2.05 + .20 * i, .27 - .025 * i), (x, y, 2.13 + .20 * i, .27 - .025 * i)], 'bronze', n=10) for i in range(5)]; m.ball((x, y, 1.98 + h), .26, 'water', n=9, rows=3)
    m.tube([(-1.0, .95, 3.30), (-.62, .90, 3.46), (-.40, .98, 3.20), (-.10, .92, 3.48), (.35, .95, 3.30)], .045, 'water', n=5)
    m.loft([(1.42, 1.0, .16, .36), (1.42, 1.0, 1.05, .36), (1.42, 1.0, 1.22, .20)], 'iron', n=10); [m.loft([(1.42, 1.0, z, .38), (1.42, 1.0, z + .09, .38)], 'water', n=10, caps=(False, False)) for z in (.45, .80)]; pipe(m, [(1.42, .64, .55), (1.42, .20, .55), (1.0, .20, .55)], .08); pylon(m, 1.38, -.55, 2.1, 90); [crate(m, x, -1.40, .16, .42, t) for x, t in ((-1.35, 6), (1.0, -10))]; hanging(m, -1.68, .5, 1.5, 'x', .6, 1.0); return m
def robotic_facility():
    m = Model('robotic-facility'); slab(m)
    with tinted(panel=WHITE):
        hall(m, -1.65, .65, -.35, 1.65, .16, 1.95, 'panel'); m.loft([(-.50, .65, 2.14, .70), (-.50, .65, 2.40, .66), (-.50, .65, 2.66, .44), (-.50, .65, 2.76, .16)], 'panel', n=12); m.loft([(-.50, .65, 2.20, .715), (-.50, .65, 2.32, .70)], 'water', n=12, caps=(False, False))
        rollup(m, -.50, -.36, .16, 1.15, 1.25); gear(m, -.50, -.42, 1.72, 'y', .24, 't_plain')
        x, y = 1.25, .55; m.loft([(x, y, .16, .42), (x, y, .36, .34)], 'irondark', n=10); m.loft([(x, y, .34, .24), (x, y, .80, .20)], 't_plate', n=8)              # the robot arm outside
        m.ball((x, y, .92), .22, 'irondark', n=8, rows=2); m.beam((x, y, .95), (x, y + .42, 2.10), .22, .22, 'panel'); m.ball((x, y + .42, 2.12), .18, 'irondark', n=8, rows=2); m.beam((x, y + .42, 2.12), (x, y - .85, 2.36), .17, .17, 'panel'); m.ball((x, y - .85, 2.36), .13, 'irondark', n=7, rows=2); m.beam((x, y - .85, 2.36), (x, y - .92, 1.86), .11, .11, 'panel'); [m.tube([(x + s * .04, y - .92, 1.86), (x + s * .19, y - .92, 1.70), (x + s * .08, y - .92, 1.50)], [.05, .05, .015], 'iron', n=5) for s in (-1, 1)]
        m.box((.64, .64, .08), 'hazard', (x, y - .95, .20)); m.loft([(x, y - .95, .24, .15, .12), (x, y - .95, .62, .22, .15), (x, y - .95, .74, .12, .10)], 'panel', n=7, sq=3); m.box((.26, .22, .20), 'panel', (x, y - .95, .86)); m.box((.20, .03, .06), 'water', (x, y - 1.075, .88), faces='yxXzZ')
    [m.box((.42, .06, .40), 'water', (xx, -.38, 1.10), faces='yxXzZ') for xx in (-1.38, .38)]; hanging(m, -1.68, .65, 1.7, 'x', .6, 1.1); lamp(m, 1.70, -1.70, .16); lamp(m, -1.70, -1.70, .16); return m
def advanced_lab():
    m = Model('advanced-lab'); slab(m)
    with tinted(panel=WHITE):
        hall(m, -1.65, 1.65, .15, 1.65, .16, 1.45, 'panel'); m.loft([(-.55, .0, .16, 1.02), (-.55, .0, 1.05, 1.0)], 'panel', n=12, wrap=6, caps=(False, False)); m.loft([(-.55, 0, 1.0, 1.06), (-.55, 0, 1.16, 1.06)], 't_plate', n=12); m.loft([(-.55, 0, 1.14, .96), (-.55, 0, 1.50, .88), (-.55, 0, 1.86, .64), (-.55, 0, 2.04, .30), (-.55, 0, 2.08, 0)], 'lens', n=12, caps=(False, False))
        for i in range(6): a = math.pi / 3 * i; c, s = math.cos(a), math.sin(a); m.tube([(-.55 + c * .98, s * .98, 1.14), (-.55 + c * .90, s * .90, 1.52), (-.55 + c * .66, s * .66, 1.89), (-.55, 0, 2.11)], .035, 'iron', n=4)
        m.loft([(-.55, 0, 2.05, .16), (-.55, 0, 2.22, .12)], 'irondark', n=8); m.ball((-.55, 0, 2.34), .15, 'magic', n=8, rows=2)
        m.loft([(1.05, .85, 1.60, .30), (1.05, .85, 1.95, .16)], 'irondark', n=8)
        with m.at((1.05, .85, 2.10), rz(-20) @ rx(42)): m.loft([(0, 0, -.06, .12), (0, 0, .04, .46), (0, 0, .24, .74)], 'panel', n=12, caps=(True, False)); m.loft([(0, 0, .24, .74), (0, 0, .08, .46), (0, 0, .0, 0)], 'panel', n=12, caps=(False, False)); m.beam((0, 0, 0), (0, 0, .52), .04, tile='irondark'); m.ball((0, 0, .56), .08, 'p_red', n=6, rows=1)
    door(m, -.55, -1.02, .16, w=.62, h=.84, tile='window', frame='irondark', step=False); [window(m, x, .13, .90, w=.44, h=.5, sill='irondark') for x in (.85, 1.32)]; m.loft([(1.15, -.80, .16, .30), (1.15, -.80, .30, .26)], 'irondark', n=8); m.loft([(1.15, -.80, .30, .20), (1.15, -.80, 1.05, .20)], 'glowgreen', n=9); m.loft([(1.15, -.80, 1.05, .26), (1.15, -.80, 1.18, .22)], 'irondark', n=8); pipe(m, [(1.15, -.55, .5), (1.15, -.2, .5), (1.15, .15, .5)], .07); hanging(m, 1.68, .9, 1.35, 'X', .6, .95); hanging(m, -1.68, .9, 1.35, 'x', .6, .95); return m
def heli_pad():
    m = Model('heli-pad'); slab(m, 1.95, .22); z = .22; n = 20; q = lambda r, i: (math.cos(2 * math.pi * i / n) * r, .0 + math.sin(2 * math.pi * i / n) * r, z + .012)
    for i in range(n): m.sheet([q(1.28, i), q(1.46, i), q(1.46, i + 1), q(1.28, i + 1)], 'glowyellow'); m.sheet([q(.02, i), q(1.28, i), q(1.28, i + 1), q(.02, i + 1)], 'irondark')
    f = lambda x0, x1, y0, y1: m.sheet([(x0, y0, z + .024), (x1, y0, z + .024), (x1, y1, z + .024), (x0, y1, z + .024)], 'white'); f(-.55, -.32, -.72, .72); f(.32, .55, -.72, .72); f(-.32, .32, -.12, .12)
    for x in (-1.72, 1.72):
        for y in (-1.72, 1.72):
            if (x, y) == (1.72, 1.72): continue
            m.loft([(x, y, z, .12), (x, y, z + .16, .10)], 'irondark', n=7); m.ball((x, y, z + .22), .10, 'p_red' if x * y > 0 else 'glowgreen', n=7, rows=2)
    m.box((3.94, .10, .14), 'hazard', (0, -1.94, .16), full=True); m.box((.86, .60, 1.05), 'concrete', (1.44, 1.62, .74)); m.box((.98, .72, .10), 't_plate', (1.44, 1.62, 1.30)); m.box((.66, .06, .34), 'windowlit', (1.44, 1.31, .92), faces='yxXzZ'); m.beam((1.70, 1.75, 1.3), (1.70, 1.75, 2.5), .05, tile='irondark')
    m.loft([(1.66, 1.75, 2.44, .15), (1.20, 1.75, 2.38, .09)], 't_stripe', n=7, auto=True, caps=(True, True)); [barrel(m, x, 1.66, z, .17, .46) for x in (-1.35, -.98)]; crate(m, -.55, 1.66, z, .36, 9); return m
def shopping_mall():
    m = Model('shopping-mall'); slab(m, 1.95, .14, 'paving'); hall(m, -1.75, 1.75, -.55, 1.70, .14, 1.60, 'plaster', trim='plate')
    with tinted(panel=WHITE): m.box((1.50, .50, 2.05), 'panel', (0, -.62, 1.16)); m.box((1.62, .60, .14), 't_plate', (0, -.62, 2.24))
    m.box((1.14, .08, 1.20), 'window', (0, -.88, .78), full=True); [m.box((.07, .12, 1.30), 'iron', (x, -.90, .78)) for x in (-.58, 0, .58)]; m.box((1.30, .10, .36), 't_banner', (0, -.90, 1.80), full=True)
    with m.at((0, -.62, 2.31)): m.box((.62, .24, .56), 'p_yellow', (0, 0, .30), taper=(.86, 1)); m.tube([(-.16, 0, .56), (-.14, 0, .84), (.14, 0, .84), (.16, 0, .56)], .035, 'rope', n=5); m.box((.24, .03, .24), 'p_red', (0, -.13, .28))
    for s in (-1, 1):
        for i, x in enumerate((1.02, 1.48)):
            m.box((.40, .06, .70), 'windowlit', (s * x, -.57, .64), faces='yxXzZ', full=True)
        m.sheet([(s * 1.25 - .48, -1.02, 1.04), (s * 1.25 + .48, -1.02, 1.04), (s * 1.25 + .48, -.56, 1.34), (s * 1.25 - .48, -.56, 1.34)], 't_stripe', two=True, full=True); m.beam((s * 1.25 - .48, -1.02, 1.04), (s * 1.25 + .48, -1.02, 1.04), .05, tile='iron'); m.loft([(s * 1.55, -1.50, .14, .24), (s * 1.55, -1.50, .40, .28)], 'concrete', n=8, capt='soil'); m.ball((s * 1.55, -1.50, .66), .30, 'leaf_lime', n=7, rows=3); [window(m, s * 1.77, y, .95, 'X' if s > 0 else 'x', .70, .6, sill='marble') for y in (0, .95)]
        m.box((.44, .44, .26), 'iron', (s * 1.1, .9, 1.94)); m.loft([(s * 1.1, .9, 2.06, .16), (s * 1.1, .9, 2.12, .16)], 'irondark', n=8)
    with m.at((0, .75, 1.86)): m.loft([(0, -.62, 0, .46), (0, .62, 0, .46)], 'lens', n=10, auto=True, capt='iron'); [m.loft([(0, y, 0, .49), (0, y + .06, 0, .49)], 'iron', n=10, auto=True) for y in (-.64, -.03, .58)]
    return m

G = lambda **k: (lambda m: rifle(m, **k))
MODERN = {
    'small-tank': tank('small-tank', OLIVE, 'round', ((.85, .050, 0),)), 'improved-small-tank': tank('improved-small-tank', SAND, 'round', ((1.0, .056, 0),), extra=improved, top='camo'), 'tank': tank('tank', OLIVE, 'box', ((1.30, .066, 0),), skirt='panel', top='camo'),
    'aa-tank': tank('aa-tank', SAND, None, (), skirt='panel', extra=aa), 'assault-tank': tank('assault-tank', DARK, 'wedge', ((1.25, .060, -.13), (1.25, .060, .13)), skirt='t_plate', extra=assault), 'laser-tank': tank('laser-tank', WHITE, 'sleek', (), skirt='panel', extra=laser), 'low-tech-laser-tank': tank('low-tech-laser-tank', (.80, .62, .42), 'round', (), skirt='panel', extra=oldlaser),
    'paladin-cannon': biggun('paladin-cannon', STEEL, 1.75, .085, 20, False, paladin), 'artillery': biggun('artillery', OLIVE, 1.50, .085, 34), 'long-range-artillery': biggun('long-range-artillery', DARK, 2.15, .085, 38, True, spades, 1, 'p_red'), 'plasma-mortar-team': plasma_mortar, 'repair-vehicle': repair_truck, 'scout': copter('scout', (1.0, .80, .34), blade=3, extra=eyes),
    'helicopter': copter('helicopter', OLIVE, pods=1, tile='camo'), 'low-tech-helicopter': copter('low-tech-helicopter', (.90, .74, .46), blade=2, extra=twin_guns), 'bombing-helicopter': copter('bombing-helicopter', STEEL, bombs=2, wide=1.12), 'assault-helicopter': copter('assault-helicopter', DARK, nose='thin', pods=2, extra=radome),
    'atomic-bomber-helicopter': copter('atomic-bomber-helicopter', DARK, atomic=True, wide=1.12, blade=5), 'advanced-atomic-bomber': bomber('advanced-atomic-bomber', STEEL, 'fire'), 'nuclear-bomber': bomber('nuclear-bomber', DARK, 'glowgreen', True),
    'light-fighter': jet('light-fighter', WHITE, 'delta', 'missile', 'water'), 'storm-fighter': jet('storm-fighter', STEEL, 'swept', 'missile', 'water'), 'apex-fighter': jet('apex-fighter', DARK, 'apex', 'laser', 'magic'), 'bombard-fighter': jet('bombard-fighter', OLIVE, 'heavy', 'bombs', 'fire'), 'airship': airship, 'satellite': satellite, 'energy-shield': energy_shield,
}
TROOPS = {
    'commando': soldier('commando', OLIVE, 't', 'face_t', headgear='band', wpn=G(L=1.0)), 'trained-commando': soldier('trained-commando', (.50, .56, .36), 'd', 'face_d', headgear='beret', wpn=G(L=1.12, big=True), extra=belts, w=1.08), 'combat-medic': soldier('combat-medic', WHITE, headgear='helmet', wpn=G(L=.78, mag=False), extra=medic, vest='t_cloth'),
    'seal': soldier('seal', (.30, .36, .46), face='face_mean', headgear='diver', wpn=G(L=.90), extra=lambda m: tanks2(m, 'iron')), 'elite-seal': soldier('elite-seal', (.20, .22, .28), 't', 'face_mean', headgear='diver', wpn=G(L=1.05, big=True), extra=elite, w=1.06), 'laser-soldier': soldier('laser-soldier', WHITE, headgear='visor', armour=True, boots='irondark', wpn=G(L=1.05, glow='p_red', mag=False), w=1.06),
    'sniper': soldier('sniper', OLIVE, face='face_mean', headgear='ghillie', wpn=G(L=1.40, scope=True), extra=cloakleaf), 'stealth-sniper': soldier('stealth-sniper', (.30, .30, .40), face='face_mean', headgear='dark', wpn=G(L=1.45, scope=True, glow='water', mag=False), extra=cloakdark), 'fireman': fireman, 'genesis-assassin': genesis,
    'colossus-i': robot('colossus-i', (.80, .84, .90), 'water', autocannon(1), 1.0), 'colossus-ii': robot('colossus-ii', (.95, .76, .40), 'glowyellow', autocannon(3), 1.10, rockets), 'colossus-iii': robot('colossus-iii', (.42, .42, .50), 'p_red', autocannon(6, None, 1.08), 1.20, shoulderguns), 'robotic-destroyer': robot('robotic-destroyer', (.34, .30, .46), 'magic', autocannon(1, 'magic', 1.15), 1.12, destroyer_bits), 'zapper': zapper,
}
DEFENCE = {
    'rocketry-tower': tower('rocketry-tower', rocketry), 'laser-tower': tower('laser-tower', lasertop, 2.5, glow='p_red'), 'gatling-tower': tower('gatling-tower', gatling, col=OLIVE), 'machine-gun-tower': tower('machine-gun-tower', machinegun, 1.9, body='concrete'), 'whirlwind-tower': tower('whirlwind-tower', whirlwind, 1.7, glow='water'), 'anti-air-tower': tower('anti-air-tower', antiair, col=STEEL),
    'low-tech-anti-air-tower': low_antiair, 'flak-tower': tower('flak-tower', flak, 1.9, body='concrete'), 'combust-tower': tower('combust-tower', combust, 2.0, body='brick'), 'implosion-tower': tower('implosion-tower', implosion, 2.0, glow='magic', col=(.50, .46, .62)), 'concussion-tower': tower('concussion-tower', concussion, col=(.95, .86, .64)), 'advanced-concussion-tower': tower('advanced-concussion-tower', concussion2, 2.2, glow='water'),
    'tesla-coil': coil('tesla-coil', 2.7, 6, 0), 'advanced-tesla-coil': coil('advanced-tesla-coil', 3.1, 7, 1), 'ultimate-tesla-coil': coil('ultimate-tesla-coil', 3.4, 8, 2), 'light-generator': light_generator,
    'laser-wall-post': laser_post, 'laser-wall-straight': laser_straight, 'laser-wall-gate-closed': laser_gate(), 'laser-wall-gate-open': laser_gate(True), **ids_of('laser'),
}
PLANTS = {'factory': factory, 'bomb-factory': bomb_factory, 'zapper-factory': zapper_factory, 'robotic-facility': robotic_facility, 'advanced-lab': advanced_lab, 'heli-pad': heli_pad, 'shopping-mall': shopping_mall}
SCALE = {'small-tank': .82, 'improved-small-tank': .90, 'assault-tank': 1.12, 'laser-tank': 1.25, 'low-tech-laser-tank': 1.1, 'paladin-cannon': 1.12, 'artillery': 1.05, 'long-range-artillery': 1.15, 'repair-vehicle': 1.0, 'low-tech-helicopter': .92, 'scout': .74, 'assault-helicopter': 1.1, 'atomic-bomber-helicopter': 1.15, 'advanced-atomic-bomber': 1.15, 'nuclear-bomber': 1.55, 'storm-fighter': 1.1, 'apex-fighter': 1.2, 'bombard-fighter': 1.2, 'airship': 1.35, 'light-fighter': .95,
         'laser-soldier': 1.08, 'elite-seal': 1.06, 'colossus-i': 1.6, 'colossus-ii': 1.8, 'colossus-iii': 2.05, 'robotic-destroyer': 1.85}
