"""Pack `hearth`: Last Hearth, the last town below the pass, built in and round the yard of a mountain inn. Ids start with hearth-. Fronts look south (-y), feet at z = 0.
Stone below, round logs above, wide roofs under deep snow, a light in every window. Buildings are put together from stone_() / logs_() / gallery() / roof() (snow_kit), so a new house is a dozen lines."""
from snow_kit import *
import world_stonewell as town
from world_stonewell import win, door_, plinth, corner, walls, table, bench, sign, archwin, steeple, stake, TILE4
def done(m, soft=1., **k): m.soft = soft; return info(m, **k)

# ---------------------------------------------------------------- building parts
def stone_(m, x0, x1, y0, y1, z1, tile='field', s0=0, sides='yXYx', out=.10):
    """The stone storey: a foot, walls, big corner stones."""
    m.block((x1 - x0 + out * 2, y1 - y0 + out * 2, .30), 'gstone', ((x0 + x1) / 2, (y0 + y1) / 2, 0), .05, rough=.006); walls(m, x0, x1, y0, y1, .26, z1, tile, s0, sides); n = int((z1 - .28) / .44)
    for x, kx in ((x0, 'x'), (x1, 'X')):
        for y, ky in ((y0, 'y'), (y1, 'Y')):
            if kx not in sides or ky not in sides: continue
            for k in range(n): a = k % 2; w, d = (.52, .32) if a else (.32, .52); q = 1 if x == x0 else -1; r = 1 if y == y0 else -1; m.block((w, d, .43), ('gstone', 'cstone')[(k // 2) % 2], (x + q * (w / 2 - .04), y + r * (d / 2 - .04), .29 + k * .44), .03, faces=kx + ky)
def logs_(m, x0, x1, y0, y1, z0, z1, s0=0, sides='yXYx', floor=True):
    """A storey of round logs: the ends cross at the corners and stick out."""
    walls(m, x0, x1, y0, y1, z0, z1, 'clap', s0, sides); n = max(2, round((z1 - z0) / .42))
    for x in (x0, x1):
        for y in (y0, y1):
            sx, sy = (-1 if x == x0 else 1), (-1 if y == y0 else 1)
            for k in range(n):
                z = z0 + (k + .5) * (z1 - z0) / n
                if k % 2: m.tube([(x - sx * .1, y - sy * .09, z), (x + sx * .24, y - sy * .09, z)], .135, 'bark', n=6, caps=(False, True), capt='rings')
                else: m.tube([(x - sx * .09, y - sy * .1, z), (x - sx * .09, y + sy * .24, z)], .135, 'bark', n=6, caps=(False, True), capt='rings')
    if floor: town.under(m, x1 - x0, y1 - y0, z0) if abs(x0 + x1) < .01 and abs(y0 + y1) < .01 else m.sheet([(x0, y1, z0), (x1, y1, z0), (x1, y0, z0), (x0, y0, z0)], 'planks')
def beams(m, x0, x1, y, z, n, out=.45, s=-1):
    """Joist ends under a storey or gallery that hangs over."""
    for i in range(n): x = x0 + (x1 - x0) * i / (n - 1); m.box((.16, out + .2, .17), 'beam', (x, y + s * (out / 2), z - .085), faces='xXyYz')
def rail(m, a, b, z, h=1.0, gap=.42, snow=True):
    """A railing with boards cut in a pattern, snow on its hand rail."""
    a, b = V(*a, 0), V(*b, 0); L = np.linalg.norm(b - a); n = max(2, round(L / gap)); m.beam(a + V(0, 0, z + h), b + V(0, 0, z + h), .12, .10); m.beam(a + V(0, 0, z + .16), b + V(0, 0, z + .16), .08, .08)
    ang = math.degrees(math.atan2(*(b - a)[:2][::-1]))
    for i in range(n):
        p = a + (b - a) * (i + .5) / n
        with m.at((*p[:2], z + .55), rz(ang)): m.box((L / n * .60, .045, h - .34), 'boards', faces='xXyY')
    if snow: ridge(m, tuple(a + (b - a) * .04 + V(0, 0, z + h + .05)), tuple(a + (b - a) * .96 + V(0, 0, z + h + .05)), .16, .09)
def gallery(m, x0, x1, y, z, deep=1.3, posts=3, roof_z=None, foot=None, sides=(True, True)):
    """A wooden gallery along a front at y, hanging to -y; roof_z = its posts go up to there, foot = posts to the ground."""
    y1 = y - deep; m.box((x1 - x0, deep, .10), 'planks', ((x0 + x1) / 2, y - deep / 2, z - .05), faces='xXyzZ'); m.beam((x0, y1 + .06, z - .17), (x1, y1 + .06, z - .17), .16, .18); beams(m, x0 + .15, x1 - .15, y, z - .10, max(3, round((x1 - x0) / 1.3)), deep - .1); X = np.linspace(x0 + .07, x1 - .07, posts)
    for a, b in zip(X, X[1:]): rail(m, (a + .07, y1 + .07), (b - .07, y1 + .07), z)
    for x, k in ((x0 + .07, sides[0]), (x1 - .07, sides[1])): k and rail(m, (x, y), (x, y1 + .14), z, gap=.45)
    for x in X:
        m.box((.15, .15, (roof_z or z + 1.15) - z + .2), 'beam', (x, y1 + .07, (z - .2 + (roof_z or z + 1.15)) / 2), faces='xXyYZ')
        if foot is None: m.beam((x, y - .02, z - 1.15), (x, y1 + .25, z - .2), .13, .13)
        else: m.block((.36, .36, .26), 'gstone', (x, y1 + .07, 0), .04); m.box((.19, .19, z - .4), 'beam', (x, y1 + .07, (z + .0) / 2 + .0), faces='xXyY'); [m.beam((x, y1 + .07, z - .85), (x + s * .55, y1 + .07, z - .22), .11, .11) for s in (-1, 1) if x0 < x + s * .55 < x1]
    cap(m, x0 + .2, x0 + (x1 - x0) * .36, y1 + .15, y1 + .45, z, .10, 0)
def chim(m, x, y, z0, z1, w=.85, d=.75):
    walls(m, x - w / 2, x + w / 2, y - d / 2, y + d / 2, z0, z1, 'field'); m.block((w + .18, d + .18, .16), 'gstone', (x, y, z1), .04); [m.loft([(x + s * w * .23, y, z1 + .15, .14), (x + s * w * .23, y, z1 + .50, .12)], 'clay', n=7, capt='void') for s in (-1, 1)]; cap(m, x - w / 2 - .08, x + w / 2 + .08, y - d / 2 - .08, y - d / 2 + .14, z1 + .16, .10, 0); cap(m, x - w / 2 - .08, x + w / 2 + .08, y + d / 2 - .14, y + d / 2 + .08, z1 + .16, .12, 0)
def dorm(m, x, y, z, w=1.35, h=1.05, back=2.0, tile='windowlit'):
    """A roof window to -y under its own snow."""
    with m.at((x, y, z)):
        for q in (((-w / 2, 0), (w / 2, 0)), ((w / 2, 0), (w / 2, back)), ((-w / 2, back), (-w / 2, 0))): (a, b), (c, d) = q; m.sheet([(a, b, -.6), (c, d, -.6), (c, d, h), (a, b, h)], 'boardup')
        win(m, 0, .10, .72, .82, tile, None)
    roof(m, x, y + back / 2, z + h, back, w, .68, 'shingle', 'y', over=.20, thick=.07, sag=0, rows=1, deep=.20, bare=.0, nx=2, ice=False, gwall='boardup'); icicles(m, (x - w / 2 - .15, y - .22, z + h - .02), (x - w / 2 - .1, y + .9, z + h - .02), 4, .35); icicles(m, (x + w / 2 + .12, y - .22, z + h - .02), (x + w / 2 + .12, y + .9, z + h - .02), 4, .35)
def gableface(m, W, rise, tile='windowlit', w=.95, h=1.1, z=.35):
    """Window, tie beam and a carved board under a gable, on the plane y = 0."""
    k = 1 - (z + h + .30) / rise; m.beam((-W / 2 * k, -.02, z + h + .28), (W / 2 * k, -.02, z + h + .28), .12, .16, caps=False); win(m, 0, z, w, h, tile, 'doorred' if tile == 'windowlit' else None)
def finial(m, x, y, z, k=1.):
    """Crossed gable boards, carved."""
    for s in (-1, 1): m.beam((x - s * .10 * k, y, z - .15), (x + s * .48 * k, y, z + .62 * k), .07, .15)
def outstairs(m, x, y0, y1, z, w=1.0):
    """A wooden stair from y0 (ground) to y1 (z) along +y."""
    n = round(z / .24); [m.box((w, (y1 - y0) / n + .05, .06), 'planks', (x, y0 + (i + .5) * (y1 - y0) / n, (i + 1) * z / n - .03), faces='xXyzZ') for i in range(n)]
    for s in (-1, 1): m.beam((x + s * w / 2, y0 - .1, .05), (x + s * w / 2, y1, z - .05), .08, .24); m.beam((x + s * w / 2, y0 + .1, 1.05), (x + s * w / 2, y1, z + 1.0), .09, .09); [m.box((.09, .09, 1.05), 'beam', (x + s * w / 2, y0 + (y1 - y0) * t, z * t + .55), faces='xXyY') for t in (.03, .5)]
    cap(m, x - w / 2, x - .1, y0 + .02, y0 + .26, z / n, .07, 0)

# ---------------------------------------------------------------- the inn
def inn():
    """The Last Hearth: 15 x 11 m, three floors: a long house with a gallery along its whole front and a cross wing that comes forward at the west; stairs to the gallery, a big sign, a light in every window."""
    m = Model('inn', 45); H, Z = 3.1, 5.85; xa, xb, ya, yb = -6.8, 6.8, -2.6, 4.2; wx0, wx1, wy = -6.9, -1.9, -5.4
    stone_(m, xa, xb, ya, yb, H); stone_(m, wx0 - .05, wx1, wy, ya + .5, H, s0=3, sides='yXx')
    logs_(m, xa - .1, xb + .1, ya - .1, yb + .1, H, Z, 1); logs_(m, wx0 - .15, wx1 + .1, wy - .25, ya, H, Z + .4, 2, 'yXx')
    # long roof and the roof of the wing
    roof(m, 0, (ya + yb) / 2, Z, 13.8, yb - ya + .2, 3.7, 'shingle', 'x', over=.75, thick=.16, sag=.16, deep=.34, bare=.22, xs=(-7.6, -6.3, -5.0, -3.6, -2.2, -.9, .25, 2.15, 3.45, 5.45, 6.5, 7.6))
    roof(m, (wx0 + wx1) / 2, -2.35, Z + .4, 6.6, wx1 - wx0 + .25, 2.75, 'shingle', 'y', over=.80, thick=.15, sag=.10, deep=.32, nx=7, bare=.24); finial(m, (wx0 + wx1) / 2, wy - 1.0, Z + 3.35)
    gallery(m, wx1 + .1, xb + .1, ya - .1, H + .05, 1.5, 5, Z - .08, True, (False, True)); outstairs(m, 7.45, -6.2, ya - .9, H + .05, 1.05); m.box((1.15, .95, .10), 'planks', (7.45, ya - .55, H), faces='xXyYzZ'); m.box((.16, .16, H), 'beam', (7.9, ya - .2, H / 2), faces='xXyY')
    # ground floor
    with facing(m, 0, ya, 0): door_(m, 1.2, .20, 1.4, 2.25, 'doorred', lamp=False); win(m, -.55, 1.0, 1.1, 1.25, shut=None); win(m, 3.3, 1.0, 1.3, 1.25, shut=None); win(m, 5.4, 1.0, 1.3, 1.25, shut=None)
    with facing(m, (wx0 + wx1) / 2, wy, 0): [win(m, x, .95, 1.45, 1.35, 'windowlit', 'doorred') for x in (-1.15, 1.15)]
    with facing(m, wx1, -4.0, 0, 'X'): win(m, 0, 1.0, 1.0, 1.2, shut=None)
    with facing(m, xb, .8, 0, 'X'): [win(m, x, 1.05, 1.0, 1.15) for x in (-1.7, 1.7)]
    with facing(m, xa, .8, 0, 'x'): [win(m, x, 1.05, 1.0, 1.15) for x in (-1.9, 1.7)]
    with facing(m, 0, yb, 0, 'Y'): door_(m, 2, .2, lamp=False); [win(m, x, 1.1, .9, 1.0, t, None) for x, t in ((-4.5, 'windowlit'), (-1, 'windowlead'), (4.9, 'windowlit'))]
    # upper floor
    with facing(m, 0, ya - .1, H): m.box((1.0, .05, 2.05), 'door', (.4, -.03, 1.1), faces='y', full=True); [m.box((.13, .14, 2.1), 'beam', (.4 + s * .56, -.05, 1.1), faces='xXy') for s in (-1, 1)]; [win(m, x, .8, .95, 1.15, shut='doorred') for x in (2.4, 5.0)]
    with facing(m, (wx0 + wx1) / 2, wy - .25, H): [win(m, x, .85, .95, 1.25, 'windowlit', 'doorred') for x in (-1.3, 1.3)]; m.block((1.5, .05, .46), 'boardsgrey', (0, -.05, 2.34), 0) if False else None
    with facing(m, (wx0 + wx1) / 2, wy - .25, Z + .4): gableface(m, 5.2, 2.75, w=.95, h=1.0, z=.25)
    with facing(m, xb + .1, .8, H, 'X'): [win(m, x, .85, .9, 1.15, t, 'doorred') for x, t in ((-1.6, 'windowlit'), (1.6, 'windowlead'))]
    with facing(m, xb + .1, .8, Z, 'X'): gableface(m, 7, 3.7, w=1.1, h=1.25, z=.4)
    with facing(m, xa - .1, .8, H, 'x'): [win(m, x, .85, .9, 1.15, t, None) for x, t in ((-1.6, 'windowlit'), (1.6, 'windowlit'))]
    with facing(m, xa - .1, .8, Z, 'x'): gableface(m, 7, 3.7, w=1.1, h=1.25, z=.4)
    with facing(m, 0, yb + .1, H, 'Y'): [win(m, x, .85, .9, 1.1, t, None) for x, t in ((-4.6, 'windowlit'), (-1.5, 'windowdark'), (1.6, 'windowlit'), (4.7, 'windowlead'))]
    dorm(m, 1.2, ya + .45, Z + .85); dorm(m, 4.5, ya + .45, Z + .85); chim(m, 2.9, 2.0, Z + 1.6, 10.9, 1.15, .95); chim(m, -4.3, 2.3, Z + 1.4, 10.6)
    sign(m, wx1 - .15, wy - .22, 3.35, 'sign_inn', w=1.15); [lantern(m, x, ya - 1.5, 2.72, 1.25, True) for x in (.35, 2.15, 5.3)]; lantern(m, wx0 + .25, wy - .45, 2.75, 1.25, True); m.tube([(wx0 + .25, wy, 2.76), (wx0 + .25, wy - .48, 2.78)], .02, 'irondark', n=4)
    bench(m, 4.3, ya - .42, 1.6); [barrel(m, *p) for p in ((-1.25, -3.0), (-1.3, -3.65))]; pad(m, -1.3, -3.65, .80, .24, .09); logs(m, xa - .55, 1.5, 0, 2.2, .11, (6, 5, 4, 3), axis='y'); ridge(m, (xa - .55, .6, .78), (xa - .55, 2.4, .78), .8, .13)
    snowfoot(m, xa, xb, wy, yb, 16, .7, .36, ((-1.9, -9, 3, ya + .3), (3, -5.6, 8.2, -2.9))); return done(m, 1.5, footprint=[15.2, 11.2], blocks=[[-7.1, -2.8, 7.1, 4.5], [-7.2, -5.7, -1.7, -2.6], [6.8, -6.3, 8.1, -2.6], *[[x - .2, -4.3, x + .2, -3.9] for x in (.3, 2.5, 4.6)]], light=warm(1.2, -4.2, 2.6, 12))
def stable():
    """The stable of the inn, 9 x 6 m: three stalls open to the front, hay in the loft under the roof, a trough with a skin of ice."""
    m = Model('stable', 45); W, D, H = 8.6, 5.0, 2.9; x0, x1, y0, y1 = -W / 2, W / 2, -1.9, 3.1; m.block((W + .3, D + .3, .16), 'gstone', (0, .6, 0), .04); walls(m, x0, x1, y0, y1, .1, H, 'clap', sides='XYx'); m.box((W - .2, D - .2, .02), 'hay', (0, .6, .17), faces='Z')
    with tinted(planks=(.55, .5, .48)): m.sheet([(x0 + .05, y1 - .08, .1), (x1 - .05, y1 - .08, .1), (x1 - .05, y1 - .08, H), (x0 + .05, y1 - .08, H)], 'planks'); [m.sheet(q, 'planks') for q in ([(x0 + .08, y0, .1), (x0 + .08, y1, .1), (x0 + .08, y1, H), (x0 + .08, y0, H)], [(x1 - .08, y1, .1), (x1 - .08, y0, .1), (x1 - .08, y0, H), (x1 - .08, y1, H)])]; m.sheet([(x0, y1, H), (x1, y1, H), (x1, y0, H), (x0, y0, H)], 'planks')
    for i, x in enumerate(np.linspace(x0 + .12, x1 - .12, 4)):
        m.block((.38, .38, .3), 'gstone', (x, y0, 0), .04); m.box((.24, .24, H - .2), 'beam', (x, y0, H / 2 + .08), faces='xXyY'); [m.beam((x, y0, H - .75), (x + s * .6, y0, H - .08), .13, .13) for s in (-1, 1) if x0 < x + s * .6 < x1]
        if 0 < i < 3: m.box((.10, 3.4, 1.35), 'boards', (x, y0 + 1.75, .86), faces='xXyYZ'); m.beam((x, y0, 1.58), (x, y0 + 3.5, 1.58), .14, .12)
    m.beam((x0 - .1, y0, H + .05), (x1 + .1, y0, H + .05), .24, .26); X = np.linspace(x0 + .25, x1 - .25, 4)
    for i in (0, 2): m.beam((X[i] + .1, y0 - .02, .62), (X[i + 1] - .1, y0 - .02, .62), .09, .11, 'wood'); m.beam((X[i] + .1, y0 - .02, 1.12), (X[i + 1] - .1, y0 - .02, 1.12), .09, .11, 'wood')
    for i in range(3): x = (X[i] + X[i + 1]) / 2; m.block((1.5, .5, .5), 'boards', (x, y1 - .5, .35), .03); lump(m, (x, y1 - .5, .88), .42, 'hay', 8, 1, .2, (1.6, .6, .55), size=.9)
    roof(m, 0, .6, H + .1, W, D, 3.0, 'shingle', 'x', over=.75, thick=.15, sag=.16, deep=.32, nx=9, bare=.25)
    for f, x in (('X', x1), ('x', x0)):
        with facing(m, x, .6, H + .1, f): m.box((1.2, .05, 1.25), 'void', (0, -.02, .95), faces='y'); [m.box((.12, .14, 1.35), 'beam', (s * .66, -.04, .95), faces='xXy') for s in (-1, 1)]; m.box((1.5, .16, .13), 'beam', (0, -.05, 1.64), faces='xXyZz'); lump(m, (0, .05, .50), .45, 'hay', 8, 1, .2, (1.2, .6, .6), size=.9); m.beam((0, .1, 2.1), (0, -1.0, 2.1), .13, .13)
    logs_x = x0 - .5; m.block((1.7, .6, .55), 'boardsgrey', (-2.9, y0 - .85, 0), .03); m.box((1.5, .42, .01), 'icewhite', (-2.9, y0 - .85, .556), faces='Z'); lump(m, (3.1, y0 - .95, .32), .62, 'hay', 9, 2, .2, (1.3, 1, .7), size=.9); lantern(m, 1.45, y0 - .22, H - .25, 1.15, True); m.tube([(1.45, y0, H - .24), (1.45, y0 - .24, H - .24)], .018, 'irondark', n=4); [m.beam((3.9, y0 - .5 + .1 * i, .0), (3.6, y0 - .15, 1.5), .035, .035, 'wood') for i in (0, 3)]
    sack(m, 1.5, y0 - .5, 0, .24); snowfoot(m, x0, x1, y0, y1, 10, .65, .32, ((-2, -9, 2.4, y0 + .4),)); return done(m, 1.3, footprint=[9.2, 6.8], blocks=[[x0 - .1, y1 - .3, x1 + .1, y1 + .1], [x0 - .15, y0 - .15, x0 + .2, y1], [x1 - .2, y0 - .15, x1 + .15, y1], [-1.6, y0 - .2, -1.15, 1.7], [1.15, y0 - .2, 1.6, 1.7], [x0, y0 - .2, -1.3, y0 + .15], [1.3, y0 - .2, x1, y0 + .15], [-3.8, y0 - 1.2, -2.0, y0 - .5], [2.3, y0 - 1.6, 4.0, y0 - .4]], light=warm(1.45, y0 - .5, 2.4, 9))
def smithy():
    """The forge of the town, its work roof and its house deep in snow, 8 x 8 m: same plan as act 1's."""
    with swapped(plaster='boardup', ember='coal', water='icedeep', turf='snow'): m = town.smithy()
    snowslab(m, 0, 1.9, 2.9, 7.6, 4.2, 2.4, 'x', .35, .13, .08, deep=.28, nx=8); leansnow(m, [(-4.0, -2.35, 2.74), (4.0, -2.35, 2.74), (4.0, -.2, 3.36), (-4.0, -.2, 3.36)], .18, 7, .22); icicles(m, (-3.6, -2.36, 2.64), (3.6, -2.36, 2.64), 16, .5); [cap(m, x - .5, x + .5, y - .4, y + .4, z, .1, 0) for x, y, z in ((-2.2, -.59, 6.24),)]; snowfoot(m, -3.8, 3.8, -.1, 4.0, 10, .65, .34, ((-4.5, -4, 4.5, .6),)); pad(m, -3.35, -2.75, .78, .2, .06); m.soft = 1.2; return m
def chapel():
    """The chapel: 7 x 10 m, all of wood, three roofs over each other, a turret with the bell, gilded beasts on the gables."""
    m = Model('chapel', 45); W, D = 4.6, 7.0; cy = .9; y0, y1 = cy - D / 2, cy + D / 2; AW = 6.8; stone_(m, -AW / 2, AW / 2, y0 - .4, y1 + .4, .75, 'ashlar'); walls(m, -AW / 2 + .15, AW / 2 - .15, y0 - .25, y1 + .25, .7, 2.5, 'boardup')
    for s in (-1, 1):                                              # low roofs of the aisles
        x0, x1 = s * (AW / 2 + .5), s * (W / 2 - .05); za, zb = 2.35, 3.85; q = [(x0, y0 - .75, za), (x0, y1 + .75, za), (x1, y1 + .75, zb), (x1, y0 - .75, zb)]; q = q if s > 0 else [q[1], q[0], q[3], q[2]]; m.sheet(q, 'shingle', full=True); m.sheet([tuple(V(*p) - V(0, 0, .12)) for p in (q[1], q[0], q[3], q[2])], 'planks', full=True); m.beam((x0, y0 - .75, za - .05), (x0, y1 + .75, za - .05), .10, .20); [m.beam((x0, y, za - .05), (x1, y, zb - .05), .10, .22) for y in (y0 - .75, y1 + .75)]; leansnow(m, q, .22, 6, .28); icicles(m, (x0, y0 - .4, za - .12), (x0, y1 + .4, za - .12), 16, .5)
        for i in range(3):
            with facing(m, s * (AW / 2 - .15), cy + (i - 1) * 2.1, 1.0, 'X' if s > 0 else 'x'): win(m, 0, .1, .7, .95, 'stained', None)
    for y, s in ((y0 - .25, -1), (y1 + .25, 1)):                   # the ends of the aisles close up to the nave
        P = [(-AW / 2 + .15, 2.46), (AW / 2 - .15, 2.46), (W / 2 + .1, 3.62), (-W / 2 - .1, 3.62)]; Q = P if s < 0 else P[::-1]; m.sheet([(x, y, z) for x, z in Q], 'boardup'); m.beam((-AW / 2 + .15, y + s * .02, 2.48), (AW / 2 - .15, y + s * .02, 2.48), .12, .16); ya, yb = sorted((y + s * .06, y - s * .27)); cap(m, -W / 2 - .05, W / 2 + .05, ya, yb, 3.60, .14, .03)
    H = 5.6; walls(m, -W / 2, W / 2, y0, y1, 3.2, H, 'boardup', 2); corner(m, W, 0, 3.2, H, .2) if False else [m.box((.24, .24, H - .7), 'beam', (x * (W / 2), y, (H + .7) / 2), faces='xXyY') for x in (-1, 1) for y in (y0, y1)]
    for s in (-1, 1):
        for i in range(4):
            with facing(m, s * W / 2, cy + (i - 1.5) * 1.65, 4.2, 'X' if s > 0 else 'x'): win(m, 0, .05, .55, .75, 'windowlit', None)
    roof(m, 0, cy, H, D, W, 3.9, 'shingle', 'y', over=.55, thick=.14, sag=.10, deep=.28, nx=7, bare=.26)
    for f, y in (('y', y0), ('Y', y1)):
        with facing(m, 0, y, H, f): m.beam((-1.3, -.02, 1.55), (1.3, -.02, 1.55), .12, .18, caps=False); m.plate([(x * .55, .78 + z * .55) for x, z in circle(1, 12)], .12, 'stained', edge='beam'); m.box((1.5, .06, .34), 'beast', (0, -.05, 1.95), faces='yYzZxX', full=True)
        with facing(m, 0, y, 0, f): win(m, 0, 4.0, 1.0, 1.15, 'stained', None)
    for y, s in ((y0 - .72, -1), (y1 + .72, 1)): m.tube([(0, y, H + 3.75), (0, y + s * .25, H + 4.3), (0, y + s * .75, H + 4.65), (0, y + s * 1.05, H + 4.5)], [.13, .11, .09, .03], 'dullgold', n=6)
    # turret on the ridge
    zt = H + 3.2; T = .95; walls(m, -T, T, cy - T, cy + T, zt, zt + 1.5, 'boardup', 1); m.block((T * 2 + .3, T * 2 + .3, .16), 'wood', (0, cy, zt + 1.46), .03)
    for a in range(4):
        with m.at((0, cy, zt + 1.6), rz(90 * a)): m.box((.18, .18, 1.35), 'beam', (T - .1, -T + .1, .67), faces='xXyY'); m.beam((-T, -T + .1, .28), (T, -T + .1, .28), .08, .10)
    m.loft([(0, cy, zt + 1.95, .42), (0, cy, zt + 2.03, .46), (0, cy, zt + 2.34, .32), (0, cy, zt + 2.68, .26), (0, cy, zt + 2.80, .10)], 'bronze', n=10, capt='bronze'); z = zt + 2.95; steeple(m, 0, cy, [(z, T + .42), (z + .55, T - .12), (z + 1.5, T * .52), (z + 2.9, .05)], 'shingle')
    for a in range(4):                                             # snow on the cap, slid off in its lower third
        with m.at((0, cy, 0), rz(90 * a)): A, B = T * .80, T * .53; m.sheet([(-A, -A - .05, z + .68), (A, -A - .05, z + .68), (B, -B - .10, z + 1.5), (-B, -B - .10, z + 1.5)], 'snowroof'); m.sheet([(-B, -B - .10, z + 1.5), (B, -B - .10, z + 1.5), (.05, -.09, z + 2.8), (-.05, -.09, z + 2.8)], 'snowroof'); m.sheet([(-A, -A + .1, z + .60), (A, -A + .1, z + .60), (A, -A - .05, z + .68), (-A, -A - .05, z + .68)], 'snowblue')
    m.tube([(0, cy, z + 2.8), (0, cy, z + 3.6)], [.05, .02], 'dullgold', n=5); m.ball((0, cy, z + 3.3), .13, 'dullgold', n=7, rows=3)
    # porch
    yp = y0 - 1.9; [m.block((.4, .4, .3), 'gstone', (s * 1.15, yp, 0), .04) or m.box((.22, .22, 2.3), 'beam', (s * 1.15, yp, 1.4), faces='xXyY') for s in (-1, 1)]; [m.beam((s * 1.15, yp, 2.55), (s * 1.15, y0 - .2, 2.55), .18, .2) for s in (-1, 1)]; roof(m, 0, (yp + y0) / 2, 2.6, 1.9, 2.5, 1.35, 'shingle', 'y', over=.35, thick=.10, sag=.03, rows=1, deep=.22, nx=3, bare=.2); m.block((2.7, 1.9, .16), 'gstone', (0, yp + .7, 0), .05)
    with facing(m, 0, yp, 2.6): m.box((1.1, .05, .5), 'knot', (0, -.12, .48), faces='yYzZxX', full=True)
    with facing(m, 0, y0 - .25, 0): door_(m, 0, .30, 1.3, 2.05, 'doorred', lamp=False)
    for s in (-1, 1): lantern(m, s * 1.15, yp - .28, 2.2, 1.1, True); m.tube([(s * 1.15, yp, 2.21), (s * 1.15, yp - .3, 2.21)], .018, 'irondark', n=4)
    snowfoot(m, -AW / 2, AW / 2, y0 - .4, y1 + .4, 12, .7, .36, ((-1.8, -9, 1.8, y0 + .4),)); return done(m, 1.4, footprint=[7.0, 10.0], blocks=[[-3.5, y0 - .5, 3.5, y1 + .5], [-1.4, yp - .2, -.9, yp + .2], [.9, yp - .2, 1.4, yp + .2]], light=warm(0, yp - .6, 2.1, 9))

# ---------------------------------------------------------------- three houses
def house1():
    """6.4 x 7 m, its gable to the street: stone below, logs above, a balcony under the gable."""
    m = Model('house-1', 45); W, D, H, Z = 5.6, 6.2, 2.75, 5.0; stone_(m, -W / 2, W / 2, -D / 2, D / 2, H); logs_(m, -W / 2 - .1, W / 2 + .1, -D / 2 - .1, D / 2 + .1, H, Z); roof(m, 0, 0, Z, D + .2, W + .2, 2.7, 'shingle', 'y', over=.95, thick=.15, sag=.12, deep=.34, nx=8, bare=.25); finial(m, 0, -D / 2 - 1.05, Z + 2.85); gallery(m, -2.7, 2.7, -D / 2 - .1, H + .15, .95, 3)
    with facing(m, 0, -D / 2, 0): door_(m, 1.3, .2, tile='doorgreen'); win(m, -1.2, 1.0, 1.25, 1.1, shut='doorgreen')
    with facing(m, 0, -D / 2 - .1, H): win(m, -1.5, .85, .85, 1.1, shut=None); win(m, 1.5, .85, .85, 1.1, shut=None); m.box((.9, .05, 1.95), 'door', (0, -.03, 1.12), faces='y', full=True); [m.box((.12, .14, 2.0), 'beam', (s * .51, -.05, 1.12), faces='xXy') for s in (-1, 1)]
    with facing(m, 0, -D / 2 - .1, Z): gableface(m, W, 2.7, w=.8, h=.9, z=.3)
    with facing(m, 0, D / 2 + .1, Z, 'Y'): gableface(m, W, 2.7, 'windowlead', w=.8, h=.9, z=.3)
    for f, s in (('X', 1), ('x', -1)):
        with facing(m, s * W / 2, 0, 0, f): [win(m, x, 1.05, .8, .95, shut=None) for x in (-1.6, 1.4)]
        with facing(m, s * (W / 2 + .1), 0, H, f): [win(m, x, .8, .75, .95, t, 'doorgreen') for x, t in ((-1.5, 'windowlit'), (1.5, 'windowlead'))]
    with facing(m, 0, D / 2, 0, 'Y'): win(m, 0, 1.05, .9, 1.0)
    chim(m, 1.3, 1.6, Z + .8, 8.6); barrel(m, -2.55, -D / 2 - .5); pad(m, -2.55, -D / 2 - .5, .80, .25, .1); snowfoot(m, -W / 2, W / 2, -D / 2, D / 2, 10, .65, .36, ((.3, -5, 2.4, -2),)); return done(m, 1.3, footprint=[6.4, 7.0], blocks=[[-3.0, -3.3, 3.0, 3.3]], light=warm(2.1, -3.7, 2, 8))
def house2():
    """9 x 6 m, one floor and half snowed in: at the back the drift reaches the eaves; two roof windows, a wood store under the west eaves."""
    m = Model('house-2', 45); W, D, H = 8.0, 5.0, 2.7; stone_(m, -W / 2, W / 2, -D / 2, D / 2, H); roof(m, 0, 0, H, W, D, 3.1, 'slate', 'x', over=.7, thick=.15, sag=.18, deep=.38, bare=.24, xs=(-4.65, -3.8, -2.85, -.95, 0, .95, 2.85, 3.8, 4.65)); dorm(m, -1.9, -D / 2 + .55, H + .75, 1.3, .95, 1.8); dorm(m, 1.9, -D / 2 + .55, H + .75, 1.3, .95, 1.8)
    with facing(m, 0, -D / 2, 0): door_(m, 0, .2, tile='doorred', step='gstone'); win(m, -2.5, 1.0, 1.25, 1.1, shut='doorred'); win(m, 2.5, 1.0, 1.25, 1.1, shut='doorred')
    for f, s in (('X', 1), ('x', -1)):
        with facing(m, s * W / 2, 0, 0, f): win(m, .8 if s > 0 else 1.2, 1.1, .8, .95, shut=None)
        with facing(m, s * W / 2, 0, H, f): gableface(m, D, 3.1, 'windowlit' if s > 0 else 'windowlead', w=.85, h=.95, z=.35)
    for x, y, r, h, sx, sy in ((-2.4, 3.3, 2.3, 2.1, 1.1, .75), (.9, 3.4, 2.7, 2.6, 1.15, .75), (3.6, 2.9, 1.8, 1.5, 1, .9), (-4.3, 2.3, 1.4, 1.1, .9, 1)): drift(m, x, y, r, h, sx, sy, 10)
    chim(m, 2.9, .9, H + 1.2, 7.3); logs(m, -W / 2 - .48, -.9, 0, 2.2, .11, (4, 4, 4, 4, 3), axis='y'); cap(m, -W / 2 - .95, -W / 2 - .08, -2.0, .2, 1.0, .14, 0); bench(m, 1.35, -D / 2 - .5, 1.2) if False else None; barrel(m, 1.25, -D / 2 - .45); snowfoot(m, -W / 2, W / 2, -D / 2, D / 2, 9, .65, .34, ((-1, -5, 1.6, -2),)); return done(m, 1.3, footprint=[9.2, 7.0], blocks=[[-4.9, -2.7, 4.2, 3.9]], light=warm(.95, -3.0, 2, 8))
def house3():
    """The house of the fur trader, 8 x 8 m, two floors and a loft, gallery round its front corner, skins drying on the wall, a lean-to on the east side."""
    m = Model('house-3', 45); W, D, H, Z = 6.4, 7.0, 2.9, 5.5; stone_(m, -W / 2, W / 2, -D / 2, D / 2, H, 'field'); logs_(m, -W / 2 - .15, W / 2 + .15, -D / 2 - .15, D / 2 + .15, H, Z); roof(m, 0, 0, Z, D + .3, W + .3, 3.2, 'shingle', 'y', over=.95, thick=.15, sag=.14, deep=.36, bare=.24, xs=(-4.5, -3.5, -2.4, -1.3, -.3, .9, 2.6, 3.5, 4.5)); finial(m, 0, -D / 2 - 1.08, Z + 3.35); gallery(m, -3.1, 3.1, -D / 2 - .15, H + .15, 1.05, 4)
    with facing(m, 0, -D / 2, 0): door_(m, -1.3, .2, tile='door'); win(m, 1.2, 1.0, 1.7, 1.2, 'windowlit', 'doorgreen')
    with facing(m, 0, -D / 2 - .15, H): [win(m, x, .85, .9, 1.15, t, None) for x, t in ((-2.0, 'windowlit'), (2.0, 'windowlit'))]; m.box((.95, .05, 2.0), 'doorgreen', (0, -.03, 1.15), faces='y', full=True); [m.box((.12, .14, 2.05), 'beam', (s * .54, -.05, 1.15), faces='xXy') for s in (-1, 1)]
    with facing(m, 0, -D / 2 - .15, Z): gableface(m, W, 3.2, w=1.0, h=1.05, z=.4)
    with facing(m, 0, D / 2 + .15, Z, 'Y'): gableface(m, W, 3.2, 'windowlead', w=.9, h=1.0, z=.4)
    with facing(m, 0, D / 2, 0, 'Y'): win(m, 1, 1.05, .9, 1.0); win(m, -1.2, 1.05, .9, 1.0, 'windowdark')
    with facing(m, -W / 2, 0, 0, 'x'): [hang(m, [[(x - .5, -.08, 2.5), (x, -.10, 2.55), (x + .5, -.08, 2.5)], [(x - .62, -.12, 1.8), (x, -.15, 1.8), (x + .62, -.12, 1.8)], [(x - .35, -.1, 1.0), (x, -.12, .8), (x + .4, -.1, 1.05)]], t) for x, t in ((-2.1, 'fur'), (-.4, 'furdark'), (1.3, 'fur'))]; m.beam((-2.8, -.1, 2.56), (2.1, -.1, 2.56), .08, .08, 'wood')
    for f, s in (('X', 1), ('x', -1)):
        with facing(m, s * (W / 2 + .15), 0, H, f): [win(m, x, .85, .8, 1.05, t, 'doorgreen') for x, t in ((-1.9, 'windowlit'), (1.7, 'windowlead'))]
    x = W / 2; q = [(x + 1.9, -2.3, 2.0), (x + 1.9, 2.9, 2.0), (x - .02, 2.9, 2.85), (x - .02, -2.3, 2.85)]; m.sheet(q, 'shingle', full=True); m.sheet([tuple(V(*p) - V(0, 0, .10)) for p in (q[1], q[0], q[3], q[2])], 'planks', full=True); m.beam((x + 1.9, -2.3, 1.95), (x + 1.9, 2.9, 1.95), .10, .18); [m.beam((x + 1.9, y, 1.95), (x, y, 2.80), .10, .20) for y in (-2.3, 2.9)]; leansnow(m, q, .24, 5, .2); [m.box((.16, .16, 1.9), 'beam', (x + 1.65, y, .95), faces='xXyY') for y in (-2.0, .3, 2.6)]; logs(m, x + .75, 1.5, 0, 2.0, .11, (6, 5, 5, 4), axis='y'); crate(m, x + .6, -1.2, 0, .75, 8); icicles(m, (x + 1.92, -2.1, 1.86), (x + 1.92, 2.7, 1.86), 12, .4)
    chim(m, -1.4, 1.7, Z + 1.1, 9.8); snowfoot(m, -W / 2, W / 2, -D / 2, D / 2, 10, .7, .36, ((-2.3, -6, -.3, -2), (2.5, -3, 6, 3.2))); return done(m, 1.3, footprint=[8.6, 7.8], blocks=[[-3.4, -3.7, 3.4, 3.7], [3.2, -2.4, 5.2, 3.0]], light=warm(-.5, -4.0, 2, 8))

# ---------------------------------------------------------------- the yard
def shed(k):
    """Wood for the winter: 1 stacked under a small roof, 2 a round stack with the chopping block."""
    def fn():
        m = Model(f'woodpile-{k}', 45)
        if k == 1:
            for x in (-1.45, 1.45): m.beam((x, .45, 0), (x, .45, 1.55), .12, .12); m.beam((x, -.45, 0), (x, -.45, 1.95), .12, .12)
            q = [(-1.7, .8, 1.52), (-1.7, -.8, 2.02), (1.7, -.8, 2.02), (1.7, .8, 1.52)]; q = [q[3], q[0], q[1], q[2]]; m.sheet(q, 'shingle', full=True); m.sheet([tuple(V(*p) - V(0, 0, .08)) for p in (q[1], q[0], q[3], q[2])], 'planks', full=True); m.beam((-1.7, -.8, 1.98), (1.7, -.8, 1.98), .08, .14); [m.beam((x, .8, 1.48), (x, -.8, 1.98), .08, .16) for x in (-1.7, 1.7)]; leansnow(m, q, .22, 5, .15)
            for j in range(9): [m.tube([(-1.32 + i * .24 + (j % 2) * .1, -.40 + m.rng.uniform(-.04, .03), .12 + j * .155), (-1.32 + i * .24 + (j % 2) * .1, .30, .12 + j * .155)], .10 + m.rng.uniform(-.012, .01), 'bark', n=5, caps=(True, False), capt='rings') for i in range(11 + (j + 1) % 2)]
            drift(m, 1.5, .5, .7, .35); drift(m, -1.5, -.4, .5, .2); return done(m, .8, footprint=[3.3, 1.5])
        for j in range(8):
            r = .95 - .01 * j if j < 5 else .95 - .22 * (j - 4)
            for i in range(14 if j < 5 else 12 - 2 * (j - 5)): a = TAU * (i + .5 * (j % 2)) / (14 if j < 5 else 12 - 2 * (j - 5)); c, s = math.cos(a), math.sin(a); m.tube([(c * r, s * r, .11 + j * .18), (c * .35, s * .35, .11 + j * .18)], .115, 'bark', n=5, caps=(True, False), capt='rings')
        drift(m, 0, 0, .82, .55, z=1.18, n=9); m.loft([(1.75, -.7, 0, .30), (1.75, -.7, .48, .28)], 'bark', n=9, capt='rings'); m.beam((1.70, -.78, .46), (2.0, -.45, 1.0), .04, .04, 'wood'); m.box((.07, .26, .14), 'iron', (1.72, -.76, .55)); [m.tube([(1.3 + i * .35, -1.35 + .1 * i, .09), (1.5 + i * .35, -1.1 - .15 * i, .09)], .09, 'bark', n=5, capt='rings') for i in range(3)]; drift(m, -.7, .7, .9, .35); return done(m, .8, footprint=[2.3, 2.2], blocks=[[-1.05, -1.05, 1.05, 1.05], [1.45, -1.0, 2.05, -.4]])
    return fn
def well():
    """The well of the yard under a shingle roof, its rope wheel and bucket; ice hangs from the rim."""
    m = Model('well', 45); m.sunk = True; m.loft([(0, 0, 0, 1.55), (0, 0, .16, 1.52)], 'gstone', n=12, capt='gstone'); m.loft([(0, 0, .15, 1.08), (0, 0, .92, 1.02)], 'field', n=12, caps=(False, False), wrap=3); m.loft([(0, 0, .90, 1.10), (0, 0, 1.05, 1.10), (0, 0, 1.05, .78), (0, 0, .30, .76)], 'cstone', n=12, caps=(False, False)); m.loft([(0, 0, .34, .78), (0, 0, .36, .70)], 'icedeep', n=12, caps=(False, True))
    for s in (-1, 1): m.box((.22, .22, 2.6), 'beam', (s * 1.18, 0, 1.45), faces='xXyY'); [m.beam((s * 1.18, 0, 2.0), (s * 1.18, q * .75, 2.68), .12, .12) for q in (-1, 1)]; m.beam((s * 1.18, -1.0, 2.74), (s * 1.18, 1.0, 2.74), .15, .16)
    roof(m, 0, 0, 2.80, 2.7, 2.1, 1.25, 'shingle', 'x', over=.35, thick=.10, sag=.05, rows=1, deep=.26, nx=5, bare=.2); m.tube([(-1.35, 0, 1.75), (1.5, 0, 1.75)], .09, 'bark', n=7, capt='rings'); m.loft([(-.35, 0, 1.75, .13), (.35, 0, 1.75, .13)], 'rope', n=8, auto=True, wrap=2); m.beam((1.5, 0, 1.75), (1.5, -.42, 1.75), .06, .06, 'irondark'); m.tube([(1.5, -.42, 1.75), (1.72, -.42, 1.75)], .035, 'wood', n=5); m.tube([(.05, -.12, 1.75), (.05, -.12, 1.28)], .014, 'rope', n=3); m.loft([(.05, -.12, .96, .13), (.05, -.12, 1.24, .17)], 'staves', n=8, capt='icedeep'); icicles(m, (-.95, -.55, .93), (.3, -1.06, .93), 8, .4, .03)
    lantern(m, -1.18, -.36, 2.25, 1.0, True); m.tube([(-1.18, 0, 2.26), (-1.18, -.38, 2.26)], .016, 'irondark', n=4); drift(m, .8, 1.1, .9, .4); drift(m, -1.2, .8, .6, .3); return done(m, .9, footprint=[3.0, 3.0], blocks=[[-1.4, -1.15, 1.4, 1.15]], light=warm(-1.18, -.7, 2.0, 7))
def marketsledge():
    """The merchant's sledge: a painted house on runners, its side open as a counter, furs, pots and candles, an awning over it."""
    m = Model('market-sledge', 45); L, W = 3.6, 1.7; z = .62
    for s in (-1, 1): m.tube([(-1.75, s * .72, .06), (1.7, s * .72, .06), (2.2, s * .72, .26), (2.35, s * .72, .72)], [.06, .07, .06, .04], 'wood', n=6); [m.beam((x, s * .72, .06), (x, s * .62, z), .11, .11, 'wood') for x in (-1.3, 0, 1.3)]
    m.beam((2.33, -.72, .68), (2.33, .72, .68), .07, .07, 'wood'); m.box((L, W, .13), 'beam', (0, 0, z)); H = 1.7; y0 = -W / 2; top = z + .07 + H
    with tinted(doorred=(1.05, 1, 1)):
        m.box((L, .08, H), 'boards', (0, W / 2 - .04, z + .07 + H / 2), faces='yY'); [m.box((.08, W, H), 'boards', (s * (L / 2 - .04), 0, z + .07 + H / 2), faces='xX') for s in (-1, 1)]; m.box((L, .08, .62), 'boards', (0, y0 + .04, z + .38), faces='yYZ'); [m.box((.36, .08, H), 'boards', (s * (L / 2 - .18), y0 + .04, z + .07 + H / 2), faces='xXyY') for s in (-1, 1)]
    for x in (-1, 1):
        for y in (-1, 1): m.box((.14, .14, H), 'beam', (x * (L / 2 - .02), y * (W / 2 - .02), z + .07 + H / 2), faces='xXyY')
    with facing(m, L / 2, 0, z, 'X'): m.box((.95, .05, .95), 'sign_merchant', (0, -.02, 1.0), faces='yxXzZ', full=True)
    with facing(m, -L / 2, 0, z, 'x'): win(m, 0, .75, .6, .65, 'windowlit', 'doorred')
    m.box((L - .7, .5, .06), 'boards', (0, y0 - .2, z + .72)); [m.beam((s * 1.1, y0, z + .35), (s * 1.1, y0 - .38, z + .68), .05, .05, 'wood') for s in (-1, 1)]; m.box((L - .7, .5, .05), 'wood', (0, .55, z + 1.12)); roof(m, 0, 0, top, L, W, .78, 'shingle', 'x', over=.28, thick=.08, sag=.03, rows=1, deep=.26, nx=6, bare=.12)
    town.awning(m, L - .2, 1.1, top - .42, top - .02, 'stripe_red', y0 - .62, .2, 5); [m.beam((s * (L / 2 - .2), y0 - 1.15, 0), (s * (L / 2 - .2), y0 - 1.15, top - .42), .06, .06, 'wood') for s in (-1, 1)]
    for x, t in ((-1.05, 'fur'), (-.55, 'furdark'), (.95, 'fur')): m.block((.46, .42, .13), t, (x, y0 - .2, z + .75), .05, rough=.01); m.block((.42, .38, .10), 'furdark' if t == 'fur' else 'fur', (x, y0 - .2, z + .87), .04, rough=.01)
    for x, t, h in ((-.1, 'clay', .28), (.15, 'runeglow', .22), (.4, 'bronze', .30)): m.loft([(x, y0 - .2, z + .75, .07), (x, y0 - .2, z + .75 + h * .55, .09), (x, y0 - .2, z + .75 + h * .8, .035), (x, y0 - .2, z + .75 + h, .04)], t, n=7)
    for i in range(6): m.block((.24, .22, .18 + .1 * (i % 3)), ('pages', 'crate', 'dullgold', 'leather', 'c_blue', 'c_red')[i], (-1.15 + i * .45, .55, z + 1.15), .02)
    hang(m, [[(1.35, y0 - .05, top - .1), (1.75, y0 - .05, top - .1)], [(1.33, y0 - .09, top - .6), (1.78, y0 - .09, top - .65)], [(1.45, y0 - .07, top - 1.0), (1.65, y0 - .07, top - 1.05)]], 'fur'); lantern(m, 1.4, y0 - .75, top - .42, 1.1, True); lantern(m, -1.4, y0 - .75, top - .42, 1.1, True); crate(m, -2.1, -1.1, 0, .52, 20); cap(m, -2.32, -1.88, -1.32, -.88, .52, .09, 0); sack(m, -2.15, -.35, 0, .24); m.ball((-2.3, .5, .2), (.3, .4, .22), 'furdark', n=8, rows=2); drift(m, .6, 1.1, .9, .3, 1.4, .6)
    return done(m, .9, footprint=[4.4, 2.5], blocks=[[-2.45, -1.35, 2.4, 1.0]], light=warm(0, -1.9, 2.0, 9))
def snowon(fn, h=.07, up=.8, zmin=.25, drifts=(), **k):
    """A small thing from act 1 with snow on all that looks up."""
    def go():
        m = fn(); g0 = len(m.f); snowtop(m, 0, h, up, zmin); [drift(m, *d) for d in drifts]; m.soft = .8; m.info.update(k); return m
    return go
def noticeboard():
    m = town.board(); snowslab(m, 0, 0, 2.14, 2.0, .42, .34, 'x', .16, .05, 0, deep=.16, nx=4, ice=False, bare=0); icicles(m, (-1, -.34, 2.1), (1, -.34, 2.1), 9, .25, .02); drift(m, -.8, .15, .6, .3); drift(m, .9, .1, .45, .2); m.soft = .8; return m
def lanternpost():
    """A timber post with an arm and two lanterns under a little roof, 3.6 m."""
    m = Model('lantern-post', 45); m.block((.5, .5, .3), 'gstone', bev=.05, rough=.008); m.box((.20, .20, 3.1), 'beam', (0, 0, 1.8), faces='xXyY'); m.beam((-.95, 0, 3.0), (.95, 0, 3.0), .13, .15); [m.beam((0, 0, 2.35), (s * .62, 0, 2.94), .09, .10) for s in (-1, 1)]; roof(m, 0, 0, 3.28, 1.9, .55, .36, 'shingle', 'x', over=.14, thick=.05, sag=0, rows=1, deep=.18, nx=3, bare=0, ice=False)
    for s in (-1, 1): m.tube([(s * .78, 0, 2.94), (s * .78, 0, 2.80)], .012, 'irondark', n=3); lantern(m, s * .78, 0, 2.80, 1.35, True)
    icicles(m, (-.4, -.40, 3.22), (.9, -.40, 3.22), 6, .25, .02); drift(m, .1, .1, .6, .26); return done(m, .8, footprint=[.6, .6], light=warm(0, -.2, 2.4, 10))
def string():
    m = town.lampstring(); [drift(m, s * 3.5, .08, .55, .24) or pad(m, s * 3.5, 0, 3.92, .12, .08, 6) for s in (-1, 1)]; return m
def firebowl():
    """A wide iron bowl of fire on a stone ring: people stand round it."""
    m = Model('fire-bowl', 45); m.loft([(0, 0, 0, .78), (0, 0, .30, .70)], 'field', n=10, caps=(False, False), wrap=2); m.loft([(0, 0, .28, .74), (0, 0, .36, .74)], 'cstone', n=10); [m.beam((math.cos(a) * .42, math.sin(a) * .42, .32), (math.cos(a) * .5, math.sin(a) * .5, .66), .07, .07, 'irondark') for a in (.5, 2.6, 4.7)]; m.loft([(0, 0, .52, .22), (0, 0, .62, .55), (0, 0, .82, .76), (0, 0, .87, .76), (0, 0, .82, .66)], 'rust', n=12, capt='coal'); [m.tube([(math.cos(a) * .5, math.sin(a) * .5, .85), (math.cos(a + 2.8) * .35, math.sin(a + 2.8) * .35, 1.0)], .065, 'bark', n=6, capt='coal') for a in (.2, 2.2, 4.1)]; flames(m, 0, 0, .84, .52, 1.25); return done(m, .8, footprint=[1.6, 1.6], light=warm(0, 0, 1.5, 12, '#ff9d48'))
def heap(k):
    """Snow shovelled up beside a path; 2: with the shovel in it."""
    def fn():
        m = Model(f'snow-heap-{k}', 70); L = ((-1.1, .1, .8, .62), (.1, 0, 1.0, .85), (1.2, .08, .75, .55)) if k == 1 else ((-.5, 0, .95, .8), (.5, .15, .8, .6)); [drift(m, x, y, r, h, 1.15, .85, 9, turn=20 * i) for i, (x, y, r, h) in enumerate(L)]; [boulder(m, (x, y, -.02), r, 'snow', n=6, rows=1) for x, y, r in ((-.9, -.75, .18), (.4, -.85, .22), (1.3, -.65, .15))[:k + 1]]
        if k == 2: m.beam((.25, -.1, .55), (.55, -.45, 1.55), .045, .045, 'wood'); m.beam((.44, -.53, 1.55), (.66, -.37, 1.55), .05, .05, 'wood'); m.box((.34, .04, .42), 'boardsgrey', (.20, -.04, .48), faces='xXyYZ')
        return done(m, .7, solid=False, footprint=[3.6 if k == 1 else 2.2, 1.5])
    return fn
def fence():
    """Four metres of rail fence: three posts, two split rails, snow on them. Ends meet at x = -2 and 2."""
    m = Model('fence', 45); g = m.rng
    for x in (-1.85, 0, 1.85): m.loft([(x, 0, 0, .10), (x + g.uniform(-.03, .03), 0, 1.25, .085)], 'bark', n=6, caps=(False, False)); pad(m, x, 0, 1.23, .11, .11, 6); drift(m, x + .1, .05, .42, .17, n=6)
    for z in (.52, .98): m.beam((-2.0, -.06, z), (.05, -.06, z + .02), .07, .13, 'woodgrey'); m.beam((-.05, .03, z), (2.0, .03, z + .0), .07, .13, 'woodgrey'); ridge(m, (-1.7, -.06, z + .065), (-.15, -.06, z + .085), .10, .07); ridge(m, (.15, .03, z + .065), (1.65, .03, z + .065), .10, .07)
    return done(m, .7, footprint=[4, .3], cell=TILE4)
def gatearch():
    """The gate of the town, 8 m along x with a way of 4 m: two stone piers, a beam with the sign of the inn, a snowed roof over it, lanterns."""
    m = Model('gate-arch', 45)
    for s in (-1, 1):
        x = s * 2.75; m.block((1.6, 1.6, .34), 'gstone', (x, 0, 0), .06, rough=.01); walls(m, x - .65, x + .65, -.65, .65, .3, 2.7, 'field', s + 2); m.block((1.5, 1.5, .2), 'cstone', (x, 0, 2.68), .05); m.box((.30, .30, 1.75), 'beam', (x - s * .25, 0, 3.7), faces='xXyY'); m.beam((x - s * .25, 0, 3.55), (x - s * 1.15, 0, 4.42), .18, .18); cap(m, x + (.05 if s > 0 else -.7), x + (.7 if s > 0 else -.05), -.7, .7, 2.88, .14, 0)
        lantern(m, x - s * .35, -.95, 2.35, 1.35, True); m.beam((x - s * .35, -.6, 2.42), (x - s * .35, -1.0, 2.42), .07, .07); x2 = s * 3.4; walls(m, min(x2, s * 4), max(x2, s * 4), -.3, .3, 0, 1.55, 'field', 2, 'yY' + ('X' if s > 0 else 'x')); m.block((.62, .74, .14), 'cstone', (s * 3.7, 0, 1.54), .04); cap(m, s * 3.7 - .28, s * 3.7 + .28, -.34, .34, 1.68, .12, 0); drift(m, x + s * .5, -1.0, .8, .42); drift(m, x + s * .3, .9, .9, .45)
    m.beam((-3.3, 0, 4.5), (3.3, 0, 4.5), .32, .34); [m.beam((x, -.7, 4.72), (x, .7, 4.72), .16, .16) for x in (-2.9, -1.0, 1.0, 2.9)]; roof(m, 0, 0, 4.8, 6.6, 1.4, 1.0, 'shingle', 'x', over=.38, thick=.10, sag=.05, rows=1, deep=.28, nx=8, bare=.14); [m.box((.03, .03, .3), 'irondark', (x, -.02, 4.2), faces='xXyY') for x in (-.5, .5)]
    with m.at((0, -.02, 3.62)): m.box((1.5, .10, .95), 'sign_inn', faces='xXyYzZ', tiles=dict(x='beam', X='beam', z='beam', Z='beam'), full=True); m.box((1.6, .14, .08), 'beam', (0, 0, .5)); m.box((1.6, .14, .08), 'beam', (0, 0, -.5)); cap(m, -.75, .75, -.07, .07, .54, .08, 0)
    return done(m, 1.2, footprint=[8, 1.8], blocks=[[-4, -.8, -2.0, .8], [2.0, -.8, 4, .8]], light=warm(0, -1.2, 2.6, 10), cell=dict(on='tile', size=[8, 4]))
def snowman():
    """Somebody gave him a helmet of the king's guard, and a spear."""
    m = Model('snowman', 60); m.ball((0, 0, .42), (.52, .50, .46), 'snow', n=11, rows=4); m.ball((.02, 0, 1.02), (.37, .36, .34), 'snow', n=10, rows=4); m.ball((.0, -.02, 1.47), (.25, .25, .24), 'snow', n=10, rows=4); [m.ball((s * .09, -.245, 1.52), .030, 'coal', n=5, rows=1) for s in (-1, 1)]; m.loft([(0, -.24, 1.45, .035), (.02, -.50, 1.43, 0)], 'c_ochre', n=5, auto=True, caps=(False, False)); [m.ball((x, -.235 + .02 * abs(x) * 10, 1.37 + abs(x) * .25), .018, 'coal', n=4, rows=1) for x in (-.08, -.03, .03, .08)]; [m.ball((.02, -.355, z), .032, 'coal', n=5, rows=1) for z in (.92, 1.10)]
    m.loft([(0, 0, 1.55, .275), (0, 0, 1.62, .265), (0, 0, 1.78, .20), (0, 0, 1.88, .05)], 'iron', n=10, caps=(False, True)); m.loft([(0, 0, 1.53, .29), (0, 0, 1.59, .285)], 'dullgold', n=10, caps=(False, False)); m.box((.05, .04, .20), 'iron', (0, -.275, 1.48)); m.loft([(0, 0, 1.86, .04), (0, 0, 2.02, 0)], 'dullgold', n=5)
    m.loft([(0, -.01, 1.22, .30), (0, -.01, 1.32, .27)], 'c_red', n=10, caps=(False, False)); hang(m, [[(.10, -.28, 1.28), (.24, -.24, 1.28)], [(.12, -.38, 1.05), (.26, -.36, 1.05)], [(.10, -.38, .82), (.25, -.36, .80)]], 'c_red')
    for s in (-1, 1): e = (s * .88, -.18, 1.30 if s > 0 else 1.05); m.tube([(s * .30, 0, 1.08), e], [.028, .016], 'deadbark', n=4); [m.tube([e, (e[0] + s * .10, e[1] + q, e[2] + .10)], .010, 'deadbark', n=3) for q in (-.08, .06)]
    m.tube([(-.90, -.20, 0), (-.86, -.17, 2.1)], .024, 'wood', n=5); m.loft([(-.86, -.17, 2.08, .03), (-.86, -.17, 2.18, .06, .015), (-.86, -.17, 2.42, 0)], 'iron', n=4); drift(m, 0, .05, .85, .14); return done(m, .7, footprint=[1.0, 1.0], blocks=[[-.5, -.5, .5, .5]])
def signpost(kind):
    def fn():
        m = Model('sign-' + kind, 45); m.loft([(0, 0, 0, .14), (0, 0, 2.75, .11)], 'bark', n=8, caps=(False, False)); pad(m, 0, 0, 2.73, .13, .14, 7); m.beam((-.15, 0, 2.55), (1.12, 0, 2.58), .09, .11, 'wood'); m.beam((.08, 0, 2.05), (.5, 0, 2.52), .06, .07, 'wood'); [m.box((.016, .016, .2), 'irondark', (.60 + s * .32, 0, 2.45), faces='xXyY') for s in (-1, 1)]; ridge(m, (.2, 0, 2.62), (1.08, 0, 2.63), .12, .09)
        with m.at((.60, 0, 1.97)): m.box((.90, .08, .80), 'sign_' + kind, faces='xXyYzZ', tiles=dict(x='beam', X='beam', z='beam', Z='beam'), full=True); [m.box((.98, .12, .07), 'beam', (0, 0, h)) for h in (-.43, .43)]
        drift(m, .05, .05, .5, .24); return done(m, .7, footprint=[.4, .4])
    return fn
def stall():
    """The fur trader's rack: skins on a frame, rolls of fur on a table, a small awning."""
    m = Model('fur-stall', 45); [m.tube([(x, .55, 0), (x, .5, 2.35)], .06, 'bark', n=6) for x in (-1.35, 0, 1.35)]; [m.tube([(-1.5, .5, z), (1.5, .5, z)], .045, 'bark', n=5) for z in (1.15, 2.25)]
    for x, t in ((-.95, 'fur'), (-.25, 'furdark'), (.42, 'fur'), (1.05, 'furdark')): hang(m, [[(x - .26, .43, 2.25), (x, .41, 2.28), (x + .26, .43, 2.25)], [(x - .32, .37, 1.6), (x, .33, 1.6), (x + .32, .37, 1.6)], [(x - .16, .40, .95), (x, .36, .78), (x + .18, .40, 1.0)]], t)
    m.block((2.4, .8, .08), 'boards', (0, -.35, .78), .02); [m.box((.12, .7, .78), 'wood', (s * 1.0, -.35, .39), faces='xXyY') for s in (-1, 1)]
    for i, (x, t) in enumerate(((-.85, 'furdark'), (-.45, 'fur'), (.9, 'fur'))): m.loft([(x, -.68, 1.0, .14), (x, -.02, 1.0, .14)], t, n=8, auto=True, capt='leather')
    m.block((.55, .5, .12), 'fur', (.25, -.35, .86), .05, rough=.015); m.block((.5, .46, .11), 'furdark', (.25, -.35, .97), .05, rough=.015); m.ball((-1.2, -1.0, .16), (.34, .30, .2), 'furdark', n=8, rows=2); crate(m, 1.45, -.9, 0, .5, 15); lantern(m, 1.35, .28, 2.2, .95, True); m.tube([(1.35, .5, 2.22), (1.35, .26, 2.22)], .014, 'irondark', n=3); ridge(m, (-1.4, .5, 2.28), (1.4, .5, 2.28), .12, .10); drift(m, -1.3, .7, .6, .25); return done(m, .8, footprint=[3.2, 1.8], light=warm(1.2, -.2, 1.9, 6))
def graves():
    """Four fresh graves of the gravedigger: boards and a helmet, one still open."""
    m = Model('graves', 45)
    for i, x in enumerate((-2.1, -.7, .7)): drift(m, x, -.2, .62, .26, .75, 1.5, 9); m.box((.42, .07, .95), 'boardsgrey', (x, .78, .45), faces='xXyYZ'); m.beam((x - .28, .75, .68), (x + .28, .75, .68), .06, .09, 'wood'); ridge(m, (x - .2, .78, .92), (x + .2, .78, .92), .1, .07)
    m.loft([(-.7, -.2, .26, .17), (-.7, -.2, .36, .15), (-.7, -.2, .46, .03)], 'iron', n=8); m.box((.95, 1.9, .02), 'void', (2.1, -.2, .02), faces='Z'); [m.beam(a, b, .22, .10, 'mud') for a, b in (((1.55, -1.2, .05), (1.55, .8, .05)), ((2.65, -1.2, .05), (2.65, .8, .05)), ((1.5, -1.2, .05), (2.7, -1.2, .05)), ((1.5, .8, .05), (2.7, .8, .05)))]; lump(m, (3.2, -.1, .1), .55, 'mud', 8, 2, .2, (.8, 1.5, .8)); m.beam((3.1, -.5, .5), (3.35, -.9, 1.6), .045, .045, 'wood'); m.box((.3, .05, .34), 'iron', (3.05, -.42, .42), faces='xXyYZ'); return done(m, .7, footprint=[6.2, 2.4], blocks=[[-2.6, -1.1, 3.6, .9]])
PACK = {'hearth-inn': inn, 'hearth-stable': stable, 'hearth-smithy': smithy, 'hearth-chapel': chapel, 'hearth-house-1': house1, 'hearth-house-2': house2, 'hearth-house-3': house3, 'hearth-woodpile-1': shed(1), 'hearth-woodpile-2': shed(2), 'hearth-well': well, 'hearth-market-sledge': marketsledge, 'hearth-fur-stall': stall, 'hearth-notice-board': noticeboard, 'hearth-lantern-post': lanternpost, 'hearth-lantern-string': string, 'hearth-fire-bowl': firebowl, 'hearth-bench': snowon(town.bench_, .06, .8, .3, ((.5, .2, .5, .16),)), 'hearth-barrels': snowon(town.barrels, .07, .8, .4, ((-.5, .3, .6, .25),)), 'hearth-crates': snowon(town.crates, .07, .9, .3, ((.3, .4, .7, .3),)), 'hearth-stash': snowon(town.stash, .05, .93, 99), 'hearth-snow-heap-1': heap(1), 'hearth-snow-heap-2': heap(2), 'hearth-fence': fence, 'hearth-gate-arch': gatearch, 'hearth-snowman': snowman, 'hearth-graves': graves, **{f'hearth-sign-{k}': signpost(k) for k in ('smith', 'merchant', 'inn', 'mercenary')}}
if __name__ == '__main__':
    import sys, traceback
    for k, f in PACK.items():
        if len(sys.argv) > 1 and not any(a in k for a in sys.argv[1:]): continue
        try: m = f(); print(f'{k}: {m.tris()}', end='  ')
        except Exception: print('\n!!', k); traceback.print_exc(limit=-3)
