"""Pack `stonewell`: the town of act 1: warm windows against a cold land. Ids start with town-. Fronts look south (-y).
Buildings are put together from walls() / frame() / win() / door_() below, so a new house is a dozen lines. Storeys are 2.9-3 m, doors 0.95 x 2.05 m.
Palisade pieces fill 4 m tiles and meet in the middle of a tile's sides; the gate is 12 m wide (three tiles).
"""
from world_parts import *
from world_graves import lantern, cart_body, wheel, turfs, blades, arc
TILE4 = dict(on='tile', size=[4, 4])
def info(m, **k): m.info.update(**k); return m

# ---------------------------------------------------------------- building parts
def walls(m, x0, x1, y0, y1, z0, z1, tile='field', s0=0, sides='yXYx'):
    for k, a, b in (('y', (x0, y0), (x1, y0)), ('X', (x1, y0), (x1, y1)), ('Y', (x1, y1), (x0, y1)), ('x', (x0, y1), (x0, y0))):
        if k in sides: course(m, a, b, z0, z1, tile, s0 + 'yXYx'.index(k) * 3.1, z0)
def frame(m, W, H, posts=(), braces=(), rail=None, t=.15):
    """Dark timber on a plastered wall; drawn on the plane y = 0, looking to -y, W wide and H high (use inside `with facing(...)`)."""
    bar = lambda a, b, w=t: m.beam((a[0], -.015, a[1]), (b[0], -.015, b[1]), .10, w, caps=False, up=(0, -1, 0) if abs(a[0] - b[0]) < .01 else (0, 0, 1)) if abs(a[0] - b[0]) >= .01 else m.beam((a[0], -.015, a[1]), (b[0], -.015, b[1]), w, .10, caps=False, up=(0, 1, 0))
    bar((-W / 2, t / 2), (W / 2, t / 2)); bar((-W / 2, H - t / 2), (W / 2, H - t / 2))
    for x in posts: bar((x, t), (x, H - t))
    for a, b in braces: diag(m, a, b, t * .9)
    if rail: [bar((a, z), (b, z)) for a, b, z in rail]
def diag(m, a, b, w):
    """A slanting board on the wall."""
    a, b = V(a[0], 0, a[1]), V(b[0], 0, b[1]); d = norm(b - a); n = V(-d[2], 0, d[0]) * w / 2; f, k = -.05, .02; P = [a - n, b - n, b + n, a + n]; P = P if (b - a)[0] > 0 else P[::-1]; F = [V(p[0], f, p[2]) for p in P]; L = np.linalg.norm(b - a); o = m.rng.uniform(0, 5); U = [(o, 0), (o + L, 0), (o + L, 1), (o, 1)]; U = U if (b - a)[0] > 0 else [(o, 0), (o + L, 0), (o + L, 1), (o, 1)]
    m.face([m.pt(p) for p in F], [m.uvp('beam', *u) for u in U])
    for i, j in ((0, 1), (2, 3)): m.face([m.pt((P[i][0], k, P[i][2])), m.pt((P[j][0], k, P[j][2])), m.pt(F[j]), m.pt(F[i])], [m.uvp('beam', *u) for u in ((0, 0), (L, 0), (L, .5), (0, .5))])
def win(m, x, z, w=.85, h=1.05, tile='windowlit', shut='doorgreen', box=False, sill='beam', wide=.09):
    """A window on the plane y = 0; z = its foot."""
    m.sheet([(x - w / 2, -.035, z), (x + w / 2, -.035, z), (x + w / 2, -.035, z + h), (x - w / 2, -.035, z + h)], tile, full=True)
    for s in (-1, 1): m.box((wide, .13, h), 'beam', (x + s * (w / 2 + wide / 2), -.035, z + h / 2), faces='xXy')
    m.box((w + wide * 2 + .06, .16, wide + .02), 'beam', (x, -.04, z + h + wide / 2), faces='xXyZz'); m.box((w + wide * 2 + .14, .24, .08), sill, (x, -.07, z - .04), faces='xXyZz')
    if shut:
        for s in (-1, 1):
            with m.at((x + s * (w / 2 + wide), -.05, z), rz(s * 12)): m.box((w * .50, .04, h), shut, (s * w * .25, -.02, h / 2), faces='xXyZ', full=True)
    if box: flowerbox(m, x, -.20, z - .10, w + .1)
def flowerbox(m, x, y, z, w=.9):
    m.block((w, .20, .17), 'wood', (x, y, z - .06), .015)
    for i in range(3): lump(m, (x + (i - 1) * w * .30, y - .01, z + .13), .13, ('leaf_moss', 'heather', 'leaf_gold')[i], 5, 1, .25, (1.1, .8, .8), tufts=5, leaf=.8, droop=-.3, size=.7)
def door_(m, x, z=0, w=.98, h=2.08, tile='door', step='gstone', hood=None, lamp=True):
    """A door on the plane y = 0 with a timber frame, a stone step and a lantern."""
    m.box((w, .06, h), tile, (x, -.03, z + h / 2), faces='y', full=True)
    for s in (-1, 1): m.box((.15, .20, h), 'beam', (x + s * (w / 2 + .075), -.05, z + h / 2), faces='xXy')
    m.box((w + .46, .24, .19), 'beam', (x, -.06, z + h + .095), faces='xXyZz'); m.block((w + .5, .62, .16), step, (x, -.30, 0), .04, rough=.008)
    if hood:
        for s in (-1, 1): m.beam((x + s * (w / 2 + .12), -.06, z + h - .25), (x + s * (w / 2 + .12), -.72, z + h + .34), .09, .09)
        P = [(x - w / 2 - .42, -.95, z + h + .28), (x + w / 2 + .42, -.95, z + h + .28), (x + w / 2 + .42, -.0, z + h + .72), (x - w / 2 - .42, -.0, z + h + .72)]; m.sheet(P, hood, full=True); Q = [V(*p) - V(0, 0, .07) for p in P]; m.sheet([Q[1], Q[0], Q[3], Q[2]], 'planks'); m.sheet([Q[0], Q[1], P[1], P[0]], 'beam'); m.sheet([Q[1], Q[2], P[2], P[1]], 'beam'); m.sheet([Q[3], Q[0], P[0], P[3]], 'beam')
    if lamp: m.tube([(x + w / 2 + .34, 0, z + 1.98), (x + w / 2 + .34, -.26, z + 2.02)], .018, 'irondark', n=4); lantern(m, x + w / 2 + .34, -.24, z + 2.02, .85, True)
def chimney(m, x, y, z0, z1, w=.75, d=.65, tile='field'):
    walls(m, x - w / 2, x + w / 2, y - d / 2, y + d / 2, z0, z1, tile); m.block((w + .16, d + .16, .15), 'gstone', (x, y, z1), .04, rough=.008); [m.loft([(x + s * w * .22, y, z1 + .15, .12), (x + s * w * .22, y, z1 + .48, .10)], 'clay', n=7, capt='void') for s in (-1, 1)]
def corner(m, W, D, z0, z1, t=.20, jut=.03):
    for x in (-1, 1):
        for y in (-1, 1): m.box((t, t, z1 - z0), 'beam', (x * (W / 2 - t / 2 + jut), y * (D / 2 - t / 2 + jut), (z0 + z1) / 2), faces='xXyY')
def plinth(m, W, D, h=.34, out=.10, cx=0, cy=0): m.block((W + out * 2, D + out * 2, h), 'gstone', (cx, cy, 0), .05, rough=.006, side='mossrock')
def jetty(m, W, D, z, n=7, axis='x', out=.34):
    """Joist ends under an upper storey that hangs over the lower one."""
    for i in range(n):
        u = -W / 2 + .2 + i * (W - .4) / (n - 1)
        for s in (-1, 1): m.box((.15, .46, .16), 'beam', (u, s * (D / 2 + out / 2 - .10), z - .08), faces='xXyYz')
def under(m, W, D, z): m.face([m.pt(p) for p in ((-W / 2, D / 2, z), (W / 2, D / 2, z), (W / 2, -D / 2, z), (-W / 2, -D / 2, z))], [m.uvp('planks', *u) for u in ((0, 0), (W, 0), (W, 1), (0, 1))])
def gableframe(m, W, H, n=3, attic=True):
    """Timbers on the triangle under a roof, on the plane y = 0 (foot z = 0)."""
    top = lambda x: H * (1 - abs(x) / (W / 2)); z1 = H * .46; a = (W / 2) * (1 - z1 / H) - .12; m.beam((-a, -.02, z1), (a, -.02, z1), .10, .15, caps=False)
    for x in ((-W * .16, W * .16) if attic else (0,)): m.beam((x, -.02, 0), (x, -.02, top(x) * .46 if attic else top(x) - .15), .15, .10, caps=False, up=(0, 1, 0))
    for s in (-1, 1): diag(m, (s * W * .40, .05), (s * W * .22, z1 - .05), .13)
def dormer(m, x, y, z, w=1.25, h=1.0, roof='slate', back=1.6):
    """A roof window that looks to -y; z = its foot, y = its front, back = how deep it runs into the roof."""
    with m.at((x, y, z)):
        m.sheet([(-w / 2, 0, -.5), (w / 2, 0, -.5), (w / 2, 0, h), (-w / 2, 0, h)], 'plaster'); m.sheet([(w / 2, 0, -.5), (w / 2, back, -.5), (w / 2, back, h), (w / 2, 0, h)], 'plaster'); m.sheet([(-w / 2, back, -.5), (-w / 2, 0, -.5), (-w / 2, 0, h), (-w / 2, back, h)], 'plaster'); win(m, 0, .12, .62, .74, 'windowlead', None)
        m.gable(0, back / 2, h, back, w, .62, roof, axis='y', over=.16, thick=.07, sag=.0, gwall='plaster', rows=1)
def steeple(m, x, y, rings, tile):
    """A square pointed roof with even rows of slates; rings = (height, half width) from the eaves up. Ridges are covered with lead."""
    for (z0, a), (z1, b) in zip(rings, rings[1:]):
        for k in range(4):
            with m.at((x, y, 0), rz(90 * k)): m.sheet([(-a, -a, z0), (a, -a, z0), (b, -b, z1), (-b, -b, z1)], tile)
    for k in range(4):
        with m.at((x, y, 0), rz(90 * k)): [m.beam((a - .01, -a + .01, z0 + .02), (b - .01, -b + .01, z1 + .02), .11, .09, 'irondark', caps=False) for (z0, a), (z1, b) in zip(rings, rings[1:])]
    z, a = rings[0]; m.box((a * 2, a * 2, .14), 'beam', (x, y, z - .07), faces='xXyYz', tiles=dict(z='planks'))
def pumpkin(m, x, y, z, r=.19):
    m.loft([(x, y, z, r * .45), (x, y, z + r * .25, r * .92), (x, y, z + r * .75, r), (x, y, z + r * 1.2, r * .80), (x, y, z + r * 1.38, r * .30)], 'pumpkin', n=10, caps=(False, True)); m.loft([(x, y, z + r * 1.3, .03), (x + .02, y, z + r * 1.75, .02)], 'stem', n=5)
def sign(m, x, y, z, tile, side=1, w=.72, lit=False):
    """A painted board on an iron arm that sticks out of a wall at y to -y."""
    m.tube([(x, y, z), (x, y - 1.02, z)], .024, 'irondark', n=5); m.tube([(x, y, z - .38), (x, y - .30, z - .28), (x, y - .62, z - .02)], .018, 'irondark', n=4); [m.box((.014, .014, .14), 'irondark', (x, y - q, z - .07), faces='xXyY') for q in (.24, .86)]
    with m.at((x, y - .55, z - .14 - w * .42), rz(90)): m.box((w, .07, w * .84), tile, faces='xXyYzZ', tiles=dict(x='beam', X='beam', z='beam', Z='beam'), full=True)

# ---------------------------------------------------------------- five houses
def house1():
    """Small, 6.4 x 5 m: one storey of stone under deep thatch."""
    m = Model('house-1', 45); W, D, H = 6.4, 5.0, 2.55; plinth(m, W, D, .22); walls(m, -W / 2, W / 2, -D / 2, D / 2, .2, H, 'field')
    for x in (-1, 1):
        for y in (-1, 1):
            for k in range(6): m.block((.44 if k % 2 else .30, .30 if k % 2 else .44, .37), 'gstone', (x * (W / 2 - .11), y * (D / 2 - .11), .21 + k * .38), .03, rough=.006, faces='xXyYZ')
    with facing(m, 0, -D / 2, 0): door_(m, .55, .14, tile='doorgreen', hood='shingle'); win(m, -1.55, 1.0, 1.0, .95, box=True); win(m, 2.25, 1.0, .72, .95, shut=None)
    with facing(m, 0, D / 2, 0, 'Y'): win(m, 1.4, 1.05, .8, .9); win(m, -1.4, 1.05, .8, .9, 'windowdark')
    with facing(m, W / 2, 0, 0, 'X'): win(m, -.9, 1.05, .8, .9)
    with tinted(thatch=(.80, .74, .64), hay=(.80, .74, .64)):        # straw gone grey in the weather
        m.gable(0, 0, H, W, D, 2.65, 'thatch', over=.55, thick=.30, sag=.16, gwall='plaster', rows=3, ridge=None, ends='ropewood', kick=.10)
        X = np.linspace(-W / 2 - .62, W / 2 + .62, 9); zr = lambda x: H + 2.86 + .012 * x * x                         # the ridge: a thick roll of straw, bound with cords
        for s in (-1, 1):
            for x0, x1 in zip(X, X[1:]):
                A = lambda x: (x, s * .62, zr(x) - .36); B = lambda x: (x, s * .30, zr(x) + .06); C = lambda x: (x, 0, zr(x) + .17); D_ = lambda x: (x, s * .60, zr(x) - .48)
                for lo, hi, t in ((D_, A, 'ropewood'), (A, B, 'thatch'), (B, C, 'thatch')): q = [lo(x0), lo(x1), hi(x1), hi(x0)]; m.sheet(q if s < 0 else [q[1], q[0], q[3], q[2]], t)
        for x in (X[0], X[-1]): e = -1 if x < 0 else 1; q = [(x, -.62, zr(x) - .48), (x, .62, zr(x) - .48), (x, .30, zr(x) + .06), (x, 0, zr(x) + .17), (x, -.30, zr(x) + .06)]; m.face([m.pt(p) for p in (q if e > 0 else q[::-1])], [m.uvp('hay', .5 + p[1] * .7, .5 + p[2] - zr(x)) for p in (q if e > 0 else q[::-1])])
        for x in X[1:-1]: [m.beam((x, s * .64, zr(x) - .33), (x, s * .31, zr(x) + .08), .045, .03, 'rope', caps=False) or m.beam((x, s * .31, zr(x) + .08), (x, 0, zr(x) + .19), .045, .03, 'rope', caps=False) for s in (-1, 1)]
    for f, x in (('X', W / 2), ('x', -W / 2)):
        with facing(m, x, 0, H, f): gableframe(m, D, 2.5); win(m, 0, .42, .62, .66, 'windowlead' if f == 'X' else 'windowdark', None)
    chimney(m, -W / 2 - .10, 1.0, 0, 5.9, .95, .85); m.block((1.15, 1.05, .2), 'gstone', (-W / 2 - .1, 1.0, 0), .05)
    logs(m, 2.0, D / 2 + .42, 0, 1.5, .10, (5, 4, 3)); barrel(m, -2.85, -D / 2 - .42); sack(m, -2.3, -D / 2 - .42, 0, .22); turfs(m, W / 2 + .2, D / 2 + .2, 16, .35); return info(m, footprint=[7.2, 5.2], light=warm(1.4, -2.95, 1.9, 7))
def house2():
    """Small, 5.6 x 6 m, its gable to the street: a stone foot, a plastered half storey with timber, red shingles."""
    m = Model('house-2', 45); W, D, H, G = 5.2, 5.8, 2.75, 1.25; plinth(m, W, D); walls(m, -W / 2, W / 2, -D / 2, D / 2, .3, H, 'ashlar'); W2, D2 = W + .55, D + .55; Z = H + G
    jetty(m, W, D, H, 6); under(m, W2, D2, H); walls(m, -W2 / 2, W2 / 2, -D2 / 2, D2 / 2, H, Z, 'plaster'); corner(m, W2, D2, H, Z)
    for f, x, y, w in (('y', 0, -D2 / 2, W2), ('Y', 0, D2 / 2, W2), ('X', W2 / 2, 0, D2), ('x', -W2 / 2, 0, D2)):
        with facing(m, x, y, H, f): frame(m, w, G, (-w / 6, w / 6), (((-w / 2 + .2, .2), (-w / 6 - .15, G - .2)), ((w / 2 - .2, .2), (w / 6 + .15, G - .2))))
    with facing(m, 0, -D / 2, 0): door_(m, -1.25, .22, hood=None); win(m, 1.05, 1.05, 1.25, 1.05, box=True)
    with facing(m, W / 2, 0, 0, 'X'): win(m, -1.3, 1.1, .8, .95); win(m, 1.3, 1.1, .8, .95)
    with facing(m, -W / 2, 0, 0, 'x'): win(m, .9, 1.1, .8, .95)
    with facing(m, 0, D / 2, 0, 'Y'): win(m, 0, 1.1, .8, .95, 'windowdark')
    R = 3.0; m.gable(0, 0, Z, D2, W2, R, 'shingle', axis='y', over=.42, thick=.13, sag=.16, gwall='plaster', rows=2)
    for f, y in (('y', -D2 / 2), ('Y', D2 / 2)):
        with facing(m, 0, y, Z, f): gableframe(m, W2, R); win(m, 0, .22, .85, .95, 'windowlit' if f == 'y' else 'windowdark', 'doorgreen' if f == 'y' else None, box=f == 'y')
    chimney(m, W / 2 - .7, 1.6, H + 1, 7.0); [crate(m, *p) for p in ((2.2, -D / 2 - .55, 0, .62, 8), (2.1, -D / 2 - .52, .62, .44, 30))]; barrel(m, -W / 2 - .42, 1.7); turfs(m, W / 2 + .25, D / 2 + .2, 14, .35); return info(m, footprint=[5.8, 6.3], light=warm(-.4, -3.3, 2, 7))
def house3():
    """Big, 8.4 x 6.2 m, two full storeys, slate, two roof windows."""
    m = Model('house-3', 45); W, D, H, G = 8.0, 5.8, 2.9, 2.7; plinth(m, W, D); walls(m, -W / 2, W / 2, -D / 2, D / 2, .3, H, 'field'); W2, D2 = W + .5, D + .6; Z = H + G
    jetty(m, W, D, H, 9); under(m, W2, D2, H); walls(m, -W2 / 2, W2 / 2, -D2 / 2, D2 / 2, H, Z, 'plaster'); corner(m, W2, D2, H, Z)
    with facing(m, 0, -D2 / 2, H): frame(m, W2, G, (-2.95, -1.45, .0, 1.45, 2.95), (((-W2 / 2 + .2, .2), (-3.05, G - .25)), ((W2 / 2 - .2, .2), (3.05, G - .25))), [(-1.45, 0, .78), (0, 1.45, .78)]); [win(m, x, .95, .85, 1.15, t, 'doorgreen' if abs(x) > 1 else None, box=abs(x) > 2) for x, t in ((-2.2, 'windowlit'), (-.72, 'windowlead'), (.72, 'windowlead'), (2.2, 'windowlit'))]
    with facing(m, 0, D2 / 2, H, 'Y'): frame(m, W2, G, (-2.6, -.9, .9, 2.6), (((-W2 / 2 + .2, .2), (-2.7, G - .25)), ((W2 / 2 - .2, .2), (2.7, G - .25)))); [win(m, x, .95, .85, 1.1, t, None) for x, t in ((-1.75, 'windowlit'), (1.75, 'windowdark'))]
    for f, x in (('X', W2 / 2), ('x', -W2 / 2)):
        with facing(m, x, 0, H, f): frame(m, D2, G, (-1.1, 1.1), (((-D2 / 2 + .2, .2), (-1.2, G - .25)), ((D2 / 2 - .2, .2), (1.2, G - .25)))); win(m, 0, .95, .9, 1.1)
    with facing(m, 0, -D / 2, 0): door_(m, 0, .22, 1.05, 2.1, 'door', hood='slate'); win(m, -2.5, 1.05, 1.3, 1.1); win(m, 2.5, 1.05, 1.3, 1.1)
    with facing(m, 0, D / 2, 0, 'Y'): door_(m, 1.5, .22, tile='doorgreen', lamp=False); win(m, -1.8, 1.1, .8, .95, shut=None)
    with facing(m, W / 2, 0, 0, 'X'): win(m, 0, 1.1, .8, .95, shut=None)
    R = 3.1; m.gable(0, 0, Z, W2, D2, R, 'slate', over=.45, thick=.13, sag=.14, gwall='plaster', rows=2); [dormer(m, s * 2.1, -D2 / 2 + .55, Z + .62, 1.25, .95, 'slate', 1.9) for s in (-1, 1)]
    for f, x in (('X', W2 / 2), ('x', -W2 / 2)):
        with facing(m, x, 0, Z, f): gableframe(m, D2, R); win(m, 0, .30, .75, .85, 'windowlead', None)
    chimney(m, 2.9, 1.5, Z + .5, 9.5); chimney(m, -3.3, .8, Z + .5, 9.2, .65, .6); turfs(m, W / 2 + .2, D / 2 + .2, 16, .35); bench(m, 2.5, -D / 2 - .55); return info(m, footprint=[8.5, 6.5], light=warm(.9, -3.5, 2, 8))
def house4():
    """Big, 7 x 7.4 m, tall gable to the street, a lean-to for wood on its east side."""
    m = Model('house-4', 45); W, D, H, G = 6.2, 7.0, 2.9, 2.65; plinth(m, W, D); walls(m, -W / 2, W / 2, -D / 2, D / 2, .3, H, 'ashlar'); W2, D2 = W + .6, D + .6; Z = H + G
    jetty(m, W, D, H, 7); under(m, W2, D2, H); walls(m, -W2 / 2, W2 / 2, -D2 / 2, D2 / 2, H, Z, 'plaster'); corner(m, W2, D2, H, Z)
    with facing(m, 0, -D2 / 2, H): frame(m, W2, G, (-2.1, -.75, .75, 2.1), (((-W2 / 2 + .2, .2), (-2.2, G - .25)), ((W2 / 2 - .2, .2), (2.2, G - .25)))); win(m, -1.42, .95, .8, 1.15, shut=None); win(m, 1.42, .95, .8, 1.15, shut=None); win(m, 0, .9, 1.0, 1.25, 'windowlead', None, box=True)
    with facing(m, 0, D2 / 2, H, 'Y'): frame(m, W2, G, (-1.1, 1.1), (((-W2 / 2 + .2, .2), (-1.2, G - .25)), ((W2 / 2 - .2, .2), (1.2, G - .25)))); win(m, 0, .95, .85, 1.1, 'windowdark')
    for f, x in (('X', W2 / 2), ('x', -W2 / 2)):
        with facing(m, x, 0, H, f): frame(m, D2, G, (-2.2, -.7, .7, 2.2), (((-D2 / 2 + .2, .2), (-2.3, G - .25)), ((D2 / 2 - .2, .2), (2.3, G - .25)))); [win(m, q, .95, .8, 1.1, t) for q, t in ((-1.45, 'windowlit'), (1.45, 'windowlead'))]
    with facing(m, 0, -D / 2, 0): door_(m, 1.35, .22, tile='doorgreen'); win(m, -1.2, 1.0, 1.7, 1.2, 'windowlead', 'doorgreen')
    with facing(m, -W / 2, 0, 0, 'x'): win(m, 1.6, 1.1, .8, .95); win(m, -1.6, 1.1, .8, .95)
    R = 3.7; m.gable(0, 0, Z, D2, W2, R, 'shingle', axis='y', over=.45, thick=.13, sag=.18, gwall='plaster', rows=2)
    for f, y in (('y', -D2 / 2), ('Y', D2 / 2)):
        with facing(m, 0, y, Z, f): gableframe(m, W2, R); win(m, 0, .32, .9, 1.05, 'windowlit' if f == 'y' else 'windowdark', None); (f == 'y') and [m.beam((0, .1, 2.65), (0, -1.0, 2.65), .13, .13), m.tube([(0, -.85, 2.6), (0, -.85, 1.9)], .016, 'rope', n=3)]
    x0 = W / 2; [m.box((.14, .14, 2.05), 'beam', (x0 + 1.6, y, 1.02), faces='xXyY') for y in (-1.6, .6, 2.8)]; m.beam((x0 + 1.6, -1.8, 2.1), (x0 + 1.6, 3.0, 2.1), .14, .14); P = [(x0 + 1.95, -1.95, 2.10), (x0 + 1.95, 3.15, 2.10), (x0 + .0, 3.15, 2.84), (x0 + .0, -1.95, 2.84)]; m.sheet(P, 'shingle', full=True); m.sheet([(p[0], p[1], p[2] - .08) for p in (P[1], P[0], P[3], P[2])], 'planks', full=True); m.sheet([(P[0][0], P[0][1], 2.02), (P[1][0], P[1][1], 2.02), P[1], P[0]], 'beam'); m.sheet([(P[3][0], P[3][1], 2.76), (P[0][0], P[0][1], 2.02), P[0], P[3]], 'beam')
    logs(m, x0 + .7, 1.7, 0, 1.9, .10, (6, 5, 4, 3, 2), axis='y'); logs(m, x0 + .7, -.5, 0, 1.3, .10, (5, 4, 3), axis='y'); chimney(m, -1.5, 1.6, Z + 1.4, 10.0); turfs(m, W / 2 + .2, D / 2 + .2, 12, .35); return info(m, footprint=[8.6, 7.6], blocks=[[-3.4, -3.8, 3.4, 3.8], [3.1, -1.9, 4.9, 3.0]], light=warm(2.15, -3.9, 2, 8))
def house5():
    """Big, L-shaped: a long house of 9 m with a cross wing that comes forward, slate."""
    m = Model('house-5', 45); H, G = 2.8, 1.95; Z = H + G; plinth(m, 9, 5.0, cy=1.0); plinth(m, 4.2, 2.4, cx=-2.3, cy=-2.5); walls(m, -4.5, 4.5, -1.5, 3.5, .3, H, 'field'); walls(m, -4.4, -.2, -3.6, -1.5, .3, H, 'field', 2, 'yXx')
    with m.at((0, 1.0, 0)): walls(m, -4.5, 4.5, -2.5, 2.5, H, H + 1.5, 'plaster'); corner(m, 9, 5, H, H + 1.5)
    with facing(m, 0, -1.5, H): frame(m, 9, 1.5, (1.2, 2.6, 3.8)); win(m, 1.9, .28, .7, .85, 'windowlead', None); win(m, 3.2, .28, .7, .85, 'windowlit', None)
    with facing(m, 0, 3.5, H, 'Y'): frame(m, 9, 1.5, (-3.2, -1.6, 0, 1.6, 3.2), (((-4.3, .2), (-3.3, 1.3)), ((4.3, .2), (3.3, 1.3)))); win(m, -2.4, .28, .7, .85, 'windowlit', None); win(m, .8, .28, .7, .85, 'windowdark', None)
    for f, x in (('X', 4.5), ('x', -4.5)):
        with facing(m, x, 1, H, f): frame(m, 5, 1.5, (-1, 1), (((-2.3, .2), (-1.1, 1.3)), ((2.3, .2), (1.1, 1.3))))
    m.gable(0, 1.0, H + 1.5, 9, 5.0, 2.9, 'slate', over=.42, thick=.13, sag=.12, gwall='plaster', rows=2)
    for f, x in (('X', 4.5), ('x', -4.5)):
        with facing(m, x, 1, H + 1.5, f): gableframe(m, 5, 2.9); win(m, 0, .25, .8, .9, 'windowlead', None)
    with m.at((-2.3, -2.3, 0)):
        under(m, 4.7, 3.0, H); walls(m, -2.35, 2.35, -1.5, 1.5, H, Z, 'plaster'); corner(m, 4.7, 3.0, H, Z); jetty(m, 4.2, 2.6, H, 5)
        with facing(m, 0, -1.5, H): frame(m, 4.7, G, (-1.0, 1.0), (((-2.15, .2), (-1.1, G - .25)), ((2.15, .2), (1.1, G - .25)))); win(m, 0, .42, 1.35, 1.1, 'windowlead', 'doorgreen', box=True)
        for f, x in (('X', 2.35), ('x', -2.35)):
            with facing(m, x, 0, H, f): frame(m, 3.0, G, (0,), ()); win(m, -.72 if f == 'X' else .72, .5, .7, .95, 'windowlit', None)
        m.gable(0, .75, Z, 4.5, 4.7, 2.2, 'slate', axis='y', over=.40, thick=.13, sag=.12, gwall='plaster', rows=2)
        with facing(m, 0, -1.5, Z): gableframe(m, 4.7, 2.2); win(m, 0, .22, .7, .8, 'windowlit', None)
    with facing(m, 0, -1.5, 0): door_(m, 1.1, .22, hood='slate'); win(m, 3.0, 1.0, 1.3, 1.1, box=True)
    with facing(m, 0, -3.6, 0): win(m, -2.3, 1.0, 1.5, 1.15)
    with facing(m, 4.5, 1, 0, 'X'): win(m, 0, 1.1, .9, 1.0)
    with facing(m, 0, 3.5, 0, 'Y'): [win(m, x, 1.1, .8, .95, t, None) for x, t in ((-2.5, 'windowlit'), (2.5, 'windowdark'))]; door_(m, 0, .22, lamp=False)
    chimney(m, 3.0, 2.0, H + 2.4, 9.0); barrel(m, 4.05, -2.0); bench(m, 2.95, -2.15, 1.2); turfs(m, 4.8, 3.5, 12, .35); return info(m, footprint=[9.3, 7.6], blocks=[[-4.6, -1.6, 4.6, 3.6], [-4.7, -3.9, .1, -1.5]], light=warm(2.0, -2.2, 2, 8))

# ---------------------------------------------------------------- tavern, smithy, chapel
def tavern():
    """The Crooked Crown: 12 x 8 m, two storeys, a porch with a balcony, a big sign and a light in every window."""
    m = Model('tavern', 45); W, D, H, G = 11.6, 7.4, 3.1, 2.7; Z = H + G; plinth(m, W, D); walls(m, -W / 2, W / 2, -D / 2, D / 2, .3, H, 'field'); W2, D2 = W + .5, D + .5; jetty(m, W, D, H, 11); under(m, W2, D2, H); walls(m, -W2 / 2, W2 / 2, -D2 / 2, D2 / 2, H, Z, 'plaster'); corner(m, W2, D2, H, Z, .24)
    with facing(m, 0, -D2 / 2, H): frame(m, W2, G, (-4.4, -2.9, -1.35, 1.35, 2.9, 4.4), (((-W2 / 2 + .2, .2), (-4.5, G - .25)), ((W2 / 2 - .2, .2), (4.5, G - .25)))); [win(m, x, .9, .95, 1.2, box=True) for x in (-3.65, 3.65)]; win(m, -2.1, .9, .85, 1.2, 'windowlead', None); win(m, 2.1, .9, .85, 1.2, 'windowlead', None); m.box((1.0, .05, 2.1), 'doorgreen', (0, -.03, 1.12), faces='y', full=True); [m.box((.14, .14, 2.15), 'beam', (s * .57, -.04, 1.1), faces='xXy') for s in (-1, 1)]; m.box((1.3, .16, .14), 'beam', (0, -.05, 2.24), faces='xXyZ')
    with facing(m, 0, D2 / 2, H, 'Y'): frame(m, W2, G, (-4, -2, 0, 2, 4), (((-W2 / 2 + .2, .2), (-4.1, G - .25)), ((W2 / 2 - .2, .2), (4.1, G - .25)))); [win(m, x, .95, .85, 1.1, t, None) for x, t in ((-3, 'windowlit'), (-1, 'windowdark'), (1, 'windowlit'), (3, 'windowlead'))]
    for f, x in (('X', W2 / 2), ('x', -W2 / 2)):
        with facing(m, x, 0, H, f): frame(m, D2, G, (-2.3, -.8, .8, 2.3), (((-D2 / 2 + .2, .2), (-2.4, G - .25)), ((D2 / 2 - .2, .2), (2.4, G - .25)))); [win(m, q, .9, .9, 1.15) for q in (-1.55, 1.55)]
        with facing(m, W / 2 if f == 'X' else -W / 2, 0, 0, f): [win(m, q, 1.05, 1.1, 1.15, shut=None) for q in (-1.8, 1.8)]
    with facing(m, 0, -D / 2, 0): door_(m, 0, .22, 1.35, 2.25, 'door', lamp=False); [win(m, x, .95, 1.7, 1.35, 'windowlead', 'doorgreen') for x in (-3.4, 3.4)]
    with facing(m, 0, D / 2, 0, 'Y'): door_(m, 3, .22, lamp=False); [win(m, x, 1.1, .9, 1.0, shut=None) for x in (-3, 0)]
    # porch and balcony
    y = -D2 / 2 - 1.55
    for x in (-2.2, 2.2): m.block((.42, .42, .3), 'gstone', (x, y, 0), .04); m.box((.20, .20, H - .25), 'beam', (x, y, (H + .15) / 2 + .1), faces='xXyY'); m.beam((x, y, H - .75), (x * .62, y, H - .08), .12, .12); m.beam((x, y, H - .75), (x, y + .7, H - .08), .12, .12)
    m.box((4.9, 1.9, .16), 'planks', (0, y + .72, H + .06), faces='xXyzZ'); m.beam((-2.45, y - .05, H - .08), (2.45, y - .05, H - .08), .16, .2)
    for a, b in (((-2.35, y - .12), (2.35, y - .12)), ((-2.35, y - .12), (-2.35, -D2 / 2)), ((2.35, y - .12), (2.35, -D2 / 2))):
        a, b = V(*a), V(*b); L = np.linalg.norm(b - a); m.beam((*a, H + 1.08), (*b, H + 1.08), .11, .10); m.beam((*a, H + .30), (*b, H + .30), .07, .07); n = round(L / .36)
        for i in range(1, n): p = a + (b - a) * i / n; m.box((.06, .06, .78), 'wood', (*p, H + .69), faces='xXyY')
    for x in (-2.35, 2.35): m.box((.15, .15, 1.15), 'beam', (x, y - .12, H + .66), faces='xXyYZ')
    R = 3.9; m.gable(0, 0, Z, W2, D2, R, 'shingle', over=.5, thick=.15, sag=.22, gwall='plaster', rows=3); [dormer(m, x, -D2 / 2 + .6, Z + .62, 1.35, 1.0, 'shingle', 2.0) for x in (-3.6, 0, 3.6)]
    for f, x in (('X', W2 / 2), ('x', -W2 / 2)):
        with facing(m, x, 0, Z, f): gableframe(m, D2, R); win(m, 0, .35, 1.0, 1.1, 'windowlit', None)
    chimney(m, -4.6, 1.4, Z + .8, 11.2, 1.0, .9); chimney(m, 3.6, 1.8, Z + 1.0, 10.8); sign(m, 2.95, -D2 / 2, 2.78, 'sign_tavern', w=.95); lantern(m, -1.55, y + .05, H - .18, 1.1, True); lantern(m, 1.55, y + .05, H - .18, 1.1, True)
    for p in ((-5.3, -D / 2 - .5), (-4.65, -D / 2 - .55)): barrel(m, *p); 
    None; bench(m, 4.4, -D / 2 - 1.0, 1.5); table(m, 4.4, -D / 2 - 1.75); bench(m, 4.4, -D / 2 - 2.5, 1.5); turfs(m, W / 2 + .2, D / 2 + .2, 16, .35)
    return info(m, footprint=[12.1, 8.0], blocks=[[-6.05, -3.95, 6.05, 3.95], [-2.45, y - .25, -1.95, y + .25], [1.95, y - .25, 2.45, y + .25], [3.5, -6.4, 5.3, -4.5]], light=warm(0, y, 2.6, 10))
def table(m, x, y, L=1.6):
    m.block((L, .72, .07), 'boards', (x, y, .70), .015)
    for s in (-1, 1): m.box((.10, .60, .70), 'wood', (x + s * L * .36, y, .35), faces='xXyY')
    for a, b in ((-.4, .1), (.3, -.15), (.5, .15)): m.loft([(x + a, y + b, .77, .055), (x + a, y + b, .90, .06)], 'staves', n=6, capt='stem'); 
    candle(m, x, y, .77, .12, .03)
def bench(m, x, y, L=1.5):
    m.block((L, .34, .07), 'wood', (x, y, .42), .015); [m.box((.09, .28, .42), 'wood', (x + s * L * .36, y, .21), faces='xXyY') for s in (-1, 1)]
def smithy():
    """Brannoc's forge: a stone house with an open work roof in front of it, 8 x 8 m: forge, bellows, anvil, trough and a rack of arms."""
    m = Model('smithy', 45); W, D, H = 7.6, 4.2, 2.9; cy = 1.9; plinth(m, W, D, cy=cy); walls(m, -W / 2, W / 2, cy - D / 2, cy + D / 2, .3, H, 'field')
    for x in (-1, 1):
        for y in (-1, 1):
            for k in range(7): m.block((.44 if k % 2 else .30, .30 if k % 2 else .44, .36), 'gstone', (x * (W / 2 - .11), cy + y * (D / 2 - .11), .32 + k * .367), .03, rough=.006)
    m.gable(0, cy, H, W, D, 2.4, 'slate', over=.35, thick=.13, sag=.08, gwall='plaster', rows=2); yf = cy - D / 2
    for f, x in (('X', W / 2), ('x', -W / 2)):
        with facing(m, x, cy, 0, f): win(m, 0, 1.1, .9, 1.0, shut=None)
        with facing(m, x, cy, H, f): gableframe(m, D, 2.4); win(m, 0, .2, .65, .7, 'windowlead', None)
    with facing(m, 0, yf, 0): door_(m, 2.5, .22, lamp=False); win(m, .7, 1.05, 1.1, 1.0, shut=None)
    with facing(m, 0, cy + D / 2, 0, 'Y'): win(m, 0, 1.1, .9, 1.0)
    # open roof in front: only as deep as the forge, so the fire is seen from above
    y1 = -2.1; P = [(-W / 2 - .2, y1 - .25, 2.72), (W / 2 + .2, y1 - .25, 2.72), (W / 2 + .2, yf + .0, 3.34), (-W / 2 - .2, yf + .0, 3.34)]
    for i in range(2):
        t0, t1 = i / 2, (i + 1) / 2; f = lambda a, b, t: V(*a) + (V(*b) - V(*a)) * t; m.sheet([f(P[0], P[3], t0), f(P[1], P[2], t0), f(P[1], P[2], t1), f(P[0], P[3], t1)], 'slate', full=True)
    Q = [V(*p) - V(0, 0, .10) for p in P]; m.sheet([Q[1], Q[0], Q[3], Q[2]], 'planks', full=True); m.sheet([Q[0], Q[1], P[1], P[0]], 'beam'); m.sheet([Q[1], Q[2], P[2], P[1]], 'beam'); m.sheet([Q[3], Q[0], P[0], P[3]], 'beam'); m.beam((-W / 2 - .1, y1, 2.60), (W / 2 + .1, y1, 2.60), .20, .22)
    for x in (-W / 2 + .1, 0, W / 2 - .1): m.block((.40, .40, .25), 'gstone', (x, y1, 0), .04); m.box((.20, .20, 2.3), 'beam', (x, y1, 1.38), faces='xXyY'); [m.beam((x, y1, 1.95), (x + s * .62, y1, 2.52), .11, .11) for s in (-1, 1) if abs(x + s * .62) < W / 2]
    for i in range(6): x = -W / 2 + .3 + i * (W - .6) / 5; m.beam((x, y1 + .1, 2.72), (x, yf, 3.18), .10, .12, caps=False)
    # forge against the house wall
    fx, fy = -2.2, yf - .75; walls(m, fx - 1.0, fx + 1.0, fy - .65, fy + .72, 0, .80, 'ashlar', 1); m.block((2.14, 1.5, .14), 'gstone', (fx, fy + .03, .78), .04, rough=.006); lump(m, (fx, fy - .05, .93), .50, 'ember', 9, 1, .15, (1.25, .85, .30), size=.9); flames(m, fx, fy, .98, .30, .55)
    for s in (-1, 1): m.box((.16, .9, .9), 'brick', (fx + s * .88, fy + .28, 1.36))
    m.loft([(fx, fy + .28, 1.75, 1.35, .72), (fx, fy + .28, 1.95, 1.35, .72), (fx, fy + .36, 2.75, .58, .46), (fx, fy + .36, 3.30, .58, .46)], 'brick', n=4, sq=9, caps=(True, False), capt='coal'); walls(m, fx - .41, fx + .41, fy + .04, fy + .69, 3.0, 6.1, 'field'); m.block((1.0, .82, .14), 'gstone', (fx, fy + .36, 6.1), .04)
    for p, r in (((fx + 1.55, fy + .1, .95), 0),): 
        with m.at(p): m.loft([(-.42, 0, 0, .05, .05), (-.30, 0, 0, .12, .10), (.0, 0, .0, .30, .20), (.45, 0, .02, .34, .26), (.50, 0, .02, .30, .22)], 'leather', n=8, auto=True); m.beam((.45, 0, .1), (.95, 0, .35), .05, .05, 'wood'); [m.beam((q, -.3, -.95), (q, -.3, -.1), .07, .07, 'wood') or m.beam((q, .3, -.95), (q, .3, -.1), .07, .07, 'wood') for q in (.05, .45)]
    anvil(m, -.9, -2.95); m.block((1.15, .52, .46), 'boardsgrey', (1.0, -3.0, 0), .03); m.box((.98, .38, .01), 'water', (1.0, -3.0, .47), faces='Z')
    with m.at((2.7, -2.75, 0), rz(-78)):                                    # rack with swords and a shield
        m.beam((0, -.75, 0), (0, -.75, 1.35), .09, .09, 'wood'); m.beam((0, .75, 0), (0, .75, 1.35), .09, .09, 'wood'); m.beam((0, -.8, 1.15), (0, .8, 1.15), .08, .08, 'wood'); m.beam((0, -.8, .35), (0, .8, .35), .08, .08, 'wood')
        for i in range(4): q = -.52 + i * .30; m.loft([(-.10, q, .18, 0), (-.10, q, .32, .008, .032), (-.06, q, 1.08, .008, .038)], 'iron', n=4, caps=(False, False)); m.box((.04, .20, .04), 'bronze', (-.06, q, 1.10)); m.loft([(-.06, q, 1.10, .018), (-.055, q, 1.30, .022)], 'leather', n=5)
        with m.at((-.14, .62, .62), rz(-90) @ rx(-8)): m.plate(circle(.30, 10), .05, 'wood', edge='iron', dome=.06)
    barrel(m, -3.35, -2.75); [m.beam((-3.35 + a, -2.75 + b, .5), (-3.35 + a * 2.2, -2.75 + b * 2.2, 1.5), .03, .03, 'irondark') for a, b in ((.08, .05), (-.1, .02), (0, -.1))]; sign(m, W / 2 - .1, y1 - .1, 2.60, 'sign_smith', w=.82); turfs(m, W / 2, 3.6, 10, .3)
    return info(m, footprint=[7.8, 7.2], blocks=[[-3.9, -.25, 3.9, 4.05], [-3.3, -1.7, -1.1, -.2], [-1.4, -3.15, -.6, -2.75], [.4, -3.3, 1.6, -2.7], [1.85, -3.1, 3.55, -2.4], [-3.95, -3.05, -3.0, -1.9], [-.25, -2.3, .25, -1.9], [3.5, -2.3, 3.95, -1.9]], light=warm(-2.2, -1.6, 1.6, 9, '#ff9a48'))
def anvil(m, x, y):
    m.loft([(x, y, 0, .30), (x, y, .48, .27)], 'bark', n=9, capt='rings'); m.block((.34, .24, .07), 'irondark', (x, y, .48), .02); m.block((.20, .15, .14), 'irondark', (x, y, .54), .03); m.block((.48, .20, .13), 'iron', (x, y, .67), .025); m.loft([(x - .22, y, .745, .065), (x - .36, y, .76, .045), (x - .50, y, .775, 0)], 'iron', n=6, auto=True, caps=(False, False)); m.beam((x + .05, y - .12, .84), (x + .16, y + .22, .84), .03, .03, 'wood'); m.box((.16, .07, .07), 'irondark', (x + .05, y - .12, .84))
def chapel():
    """The chapel of the candle: a stone nave of 6.4 x 9 m with coloured windows and a bell tower of 15 m at the front."""
    m = Model('chapel', 45); W, H = 6.2, 4.4; y0, y1 = -2.0, 7.0; plinth(m, W, y1 - y0, .4, .16, cy=(y0 + y1) / 2); walls(m, -W / 2, W / 2, y0, y1, .36, H, 'ashlar'); m.gable(0, (y0 + y1) / 2, H, y1 - y0, W, 3.6, 'slate', axis='y', over=.35, thick=.15, sag=.06, gwall='ashlar', rows=2, ends='beam')
    for s in (-1, 1):
        for i in range(4):
            y = y0 + .3 + i * 2.8; x0, x1 = sorted((s * (W / 2 - .02), s * (W / 2 + .62))); walls(m, x0, x1, y - .28, y + .28, 0, 2.1, 'ashlar', i * 1.3, 'yY' + ('X' if s > 0 else 'x')); xi, xo = s * (W / 2 - .02), s * (W / 2 + .70); q = [(xo, y - .34, 2.08), (xo, y + .34, 2.08), (xi, y + .34, 3.35), (xi, y - .34, 3.35)]; m.sheet(q if s > 0 else [q[1], q[0], q[3], q[2]], 'cstone'); [m.sheet((a, b, c, d) if s * k > 0 else (b, a, d, c), 'gstone') for k in (-1, 1) for a, b, c, d in [((xi, y - k * .34, 1.94), (xo, y - k * .34, 1.94), (xo, y - k * .34, 2.08), (xi, y - k * .34, 3.35))]]; m.sheet([(xo, y - s * .34, 1.94), (xo, y + s * .34, 1.94), (xo, y + s * .34, 2.08), (xo, y - s * .34, 2.08)], 'gstone')
        for i in range(3):
            with facing(m, s * W / 2, y0 + 1.7 + i * 2.8, 1.3, 'X' if s > 0 else 'x'): archwin(m, 0, 0, .9, 2.1)
    with facing(m, 0, y1, 1.3, 'Y'): archwin(m, 0, .2, 1.5, 2.8)
    T, cy = 2.0, -3.3; plinth(m, T * 2, T * 2, .42, .18, cy=cy); walls(m, -T, T, cy - T, cy + T, .36, 9.0, 'ashlar', 4)
    for x in (-1, 1):
        for y in (-1, 1): px, py = x * (T - .06), cy + y * (T - .06); walls(m, px - .34, px + .34, py - .34, py + .34, 0, 4.2, 'ashlar', x + y * 2); m.block((.78, .78, .14), 'cstone', (px, py, 4.2), .05); walls(m, px - .26, px + .26, py - .26, py + .26, 4.3, 9.0, 'ashlar', x * 2 + y)
    for z in (4.2, 6.9): m.block((T * 2 + .30, T * 2 + .30, .20), 'cstone', (0, cy, z), .06)
    f = cy - T                                                     # portal
    with facing(m, 0, f, 0):
        O = [(-.72, .36), (.72, .36)] + arc(.72, 1.95, 8); m.face([m.pt((x, -.05, z)) for x, z in O], [m.uvp('door', .5 + x / 1.5, (z - .36) / 2.4) for x, z in O])
        for i in range(9): t = 180 * (i + .5) / 9; c, s = math.cos(math.radians(t)), math.sin(math.radians(t)); M = m.at((c * .86, -.10, 1.95 + s * .86), ry(90 - t)); M.__enter__(); m.box((.27, .30, .30), 'cstone', taper=(1.3, 1)); M.__exit__()
        for s in (-1, 1): m.block((.30, .32, 1.62), 'cstone', (s * .87, -.10, .36), .04)
        m.block((2.6, 1.3, .18), 'gstone', (0, -.55, 0), .05, rough=.01); m.block((2.1, .75, .17), 'gstone', (0, -.30, .17), .05, rough=.008); archwin(m, 0, 4.75, .8, 1.6); m.plate([(x * .48, 3.62 + z * .48) for x, z in circle(1, 10)], .14, 'rose', edge='cstone')
        for s in (-1, 1): lantern(m, s * 1.42, -.24, 2.15, 1.0, True); m.tube([(s * 1.42, 0, 2.15), (s * 1.42, -.26, 2.15)], .02, 'irondark', n=4)
    for k, x, y in (('y', 0, cy - T), ('Y', 0, cy + T), ('X', T, cy), ('x', -T, cy)):     # bell openings
        with facing(m, x, y, 7.25, k): O = [(-.62, 0), (.62, 0)] + arc(.62, .95, 6); m.face([m.pt((a, -.04, b)) for a, b in O], [m.uvp('void', .5, .5)] * len(O)); [m.box((.14, .16, .98), 'cstone', (s * .69, -.04, .48), faces='xXy') for s in (-1, 1)]; m.box((1.6, .22, .12), 'cstone', (0, -.06, -.06), faces='xXyZz'); [(lambda M: (M.__enter__(), m.box((.32, .16, .16), 'cstone'), M.__exit__()))(m.at((math.cos(t) * .70, -.04, .95 + math.sin(t) * .70), ry(90 - math.degrees(t)))) for t in (math.pi * (i + .5) / 6 for i in range(6))]
    for y in (cy - T - .09, ): m.loft([(0, y, 7.30, .38), (0, y, 7.38, .42), (0, y, 7.66, .29), (0, y, 7.98, .24), (0, y, 8.10, .10)], 'bronze', n=10, caps=(True, True), capt='bronze'); m.box((.09, .09, .5), 'beam', (0, y, 8.3), faces='xXy')
    m.block((T * 2 + .5, T * 2 + .5, .24), 'cstone', (0, cy, 9.0), .07); steeple(m, 0, cy, [(9.22, T + .62), (9.95, T - .22), (11.0, T * .66), (12.1, T * .44), (13.2, T * .23), (14.3, .04)], 'slate')
    m.tube([(0, cy, 14.1), (0, cy, 15.0)], [.05, .025], 'bronze', n=5); m.loft([(0, cy, 14.75, 0), (0, cy, 14.9, .14), (0, cy, 15.1, .11), (0, cy, 15.45, 0)], 'gold', n=6, caps=(False, False)); turfs(m, W / 2 + .7, 4.9, 10, .35)
    return info(m, footprint=[7.2, 12.8], blocks=[[-3.6, -2.1, 3.6, 7.2], [-2.3, -5.6, 2.3, -1.2]], light=warm(0, -6.1, 2.2, 8))
def archwin(m, x, z, w, h):
    """A tall window of coloured glass in a stone frame on the plane y = 0."""
    r = w / 2; O = [(-r, 0), (r, 0)] + arc(r, h - r, 6); m.face([m.pt((x + a, -.03, z + b)) for a, b in O], [m.uvp('stained', .5 + a / w, b / h) for a, b in O])
    for s in (-1, 1): m.box((.15, .16, h - r), 'cstone', (x + s * (r + .06), -.05, z + (h - r) / 2), faces='xXy')
    for i in range(5): t = math.pi * (i + .5) / 5; M = m.at((x + math.cos(t) * (r + .07), -.05, z + h - r + math.sin(t) * (r + .07)), ry(90 - math.degrees(t))); M.__enter__(); m.box((r * .68 + .04, .18, .17), 'cstone', faces='xXyzZ'); M.__exit__()
    m.box((w + .50, .26, .13), 'cstone', (x, -.09, z - .06), faces='xXyZz')

# ---------------------------------------------------------------- palisade and gate
def stake(m, x, y, h, r=.17, tile='bark'): m.loft([(x, y, -.02, r), (x, y, h - .42, r * .95), (x, y, h, .02)], m.rng.choice(['deadbark', 'bark', 'barkmoss'], p=[.66, .20, .14]), n=7, caps=(False, False), capt='rings')
def palisade(kind):
    """Sharp logs 3.4 m high, two cross beams on the inner (+y) side."""
    def run(m, a, b, fa=0, fb=0):
        a, b = V(*a), V(*b); L = np.linalg.norm(b - a); n = round(L / .335); d = (b - a) / L; o = V(-d[1], d[0])
        for i in range(n): p = a + d * (i + .5) * L / n; stake(m, p[0], p[1], 3.35 + m.rng.uniform(-.22, .24), .175 * m.rng.uniform(.95, 1.06))
        for z in (1.0, 2.35): m.beam((*(a + o * .22), z), (*(b + o * .22), z), .12, .18)
    def fn():
        m = Model('palisade-' + kind, 50); k = dict(footprint=[4, .6], cell=TILE4)
        if kind == 'straight': run(m, (-2, 0), (2, 0))
        elif kind == 'corner': run(m, (0, 2), (0, 0)) ; run(m, (.1, 0), (2, 0)); m.loft([(0, 0, 0, .30), (0, 0, 3.7, .28), (0, 0, 4.2, .0)], 'deadbark', n=8, caps=(False, False)); k.update(footprint=[2.3, 2.3], blocks=[[-.3, -.3, 2, .3], [-.3, -.3, .3, 2]])
        elif kind == 'end': run(m, (-2, 0), (-.1, 0)); m.loft([(0, 0, 0, .30), (0, 0, 3.5, .28), (0, 0, 3.62, .2)], 'deadbark', n=8, caps=(False, True), capt='rings'); k.update(blocks=[[-2, -.3, .3, .3]])
        else:
            run(m, (-2, 0), (2, 0)); m.beam((0, -.15, 2.2), (0, -.62, 2.45), .09, .09, 'wood'); m.tube([(0, -.58, 2.0), (0, -.62, 2.75)], .05, 'ropewood', n=6); m.loft([(0, -.62, 2.68, .05), (0, -.62, 2.78, .11), (0, -.62, 2.86, .12)], 'irondark', n=8, caps=(False, True), capt='coal'); flames(m, 0, -.62, 2.8, .11, .55); k['light'] = warm(0, -.9, 3.0, 9)
        m.sunk = False; return info(m, **k)
    return fn
def gate():
    """The town gate, 12 m wide: two log towers with shingle hats, a bridge between them, both wings of the gate open to the town, two fire baskets."""
    m = Model('gate', 48); X = 4.1; w = 1.35; Zt = 5.6
    for s in (-1, 1):
        x = s * X; m.block((w * 2 + .5, w * 2 + .5, .9), 'gstone', (x, 0, 0), .06, side='mossrock', rough=.01); walls(m, x - w, x + w, -w, w, .88, 3.6, 'field', s + 2); m.block((w * 2 + .5, w * 2 + .5, .18), 'wood', (x, 0, 3.58), .03); walls(m, x - w - .12, x + w + .12, -w - .12, w + .12, 3.76, Zt - .95, 'planks')
        for a in (-1, 1):
            for b in (-1, 1): m.box((.24, .24, Zt - 3.5), 'beam', (x + a * (w + .05), b * (w + .05), (Zt + 3.9) / 2), faces='xXyY')
        for f, px, py in (('y', x, -w - .17), ('Y', x, w + .17), ('X', x + w + .17, 0), ('x', x - w - .17, 0)):
            with facing(m, px, py, 0, f): m.box((w * 2 + .5, .12, .16), 'beam', (0, 0, Zt - .92), faces='xXyYZz'); m.box((w * 2 + .5, .12, .16), 'beam', (0, 0, Zt + .32), faces='xXyYz')
        steeple(m, x, 0, [(Zt + .36, w + .72), (Zt + .95, w + .02), (Zt + 1.95, w * .52), (Zt + 3.0, .04)], 'shingle'); m.tube([(x, 0, Zt + 2.9), (x, 0, Zt + 4.1)], .035, 'wood', n=5); hang(m, [[(x + .03, 0, Zt + 4.0), (x + .45, .05, Zt + 3.95), (x + .95, -.03, Zt + 3.85)], [(x + .03, 0, Zt + 3.45), (x + .45, .07, Zt + 3.42), (x + .80, -.02, Zt + 3.45)]], 'c_wine')
        with facing(m, x, -w, 0): win(m, 0, 2.1, .5, .85, 'windowlead', None)
        lantern(m, x - s * (w + .0), -w - .35, 3.5, 1.3, True); m.tube([(x - s * w, -w, 3.5), (x - s * w, -w - .38, 3.5)], .025, 'irondark', n=4)
        # leaf of the gate, opened inwards
        with m.at((s * (X - w - .28), .15, 0), rz(90 + s * 14)):
            m.box((2.3, .14, 3.0), 'boards', (1.18, 0, 1.62), faces='yYxXZ'); [m.box((2.36, .22, .22), 'beam', (1.18, 0, z)) for z in (.45, 1.65, 2.85)]; [m.box((.8, .24, .12), 'rust', (.42, 0, z)) for z in (.45, 2.85)]
    gx = X - w - .2; m.beam((-gx - .3, -.9, 3.72), (gx + .3, -.9, 3.72), .30, .34); m.beam((-gx - .3, .9, 3.72), (gx + .3, .9, 3.72), .30, .34); m.box((gx * 2 + .2, 2.0, .12), 'planks', (0, 0, 3.94), faces='zZyY')
    for y in (-.95, .95): m.beam((-gx, y, 4.95), (gx, y, 4.95), .12, .12); [m.box((.12, .12, 1.0), 'beam', (x, y, 4.45), faces='xXyY') for x in (-1.8, -.6, .6, 1.8)]; m.box((gx * 2, .06, .55), 'planks', (0, y, 4.35), faces='yYZ')
    with m.at((0, -1.12, 4.45)): m.plate([(-.62, .55), (-.62, -.10), (0, -.72), (.62, -.10), (.62, .55)], .10, 'sign_crown', edge='beam')
    for s in (-1, 1):                                              # short palisade that joins the next tile
        for i in range(2): stake(m, s * (5.67 + i * .33), 0, 3.4 + .1 * i)
        [m.beam((s * 5.45, .22, z), (s * 6, .22, z), .12, .18) for z in (1.0, 2.35)]
    return info(m, footprint=[12, 3.4], blocks=[[-6, -1.6, -2.5, 1.6], [2.5, -1.6, 6, 1.6], [-2.9, 0, -1.9, 2.5], [1.9, 0, 2.9, 2.5]], light=warm(0, -1.9, 3.1, 10), cell=dict(on='tile', size=[12, 4]))

# ---------------------------------------------------------------- market
def awning(m, W, D, z0, z1, tile, y=0, fringe=.24, n=4):
    """A cloth roof that falls to the front, with a hem; seen from above and below."""
    f = lambda a, t: V(-W / 2 + W * a, y - D / 2 + D * t, z0 + (z1 - z0) * t - .10 * math.sin(math.pi * t) - .03 * math.cos(a * n * TAU)); R = 3
    hang(m, [[f(i / (n * 2), 1 - j / R) for i in range(n * 2 + 1)] for j in range(R + 1)][::1], tile); hang(m, [[f(i / (n * 2), 0) + V(0, -.02, 0) for i in range(n * 2 + 1)], [f(i / (n * 2), 0) + V(0, -.05, -fringe * (1 if i % 2 else .55)) for i in range(n * 2 + 1)]], tile)
def stall(k):
    """Market stalls 2.8 x 1.9 m: 1 fruit, 2 cloth, 3 bread and pots."""
    def fn():
        m = Model(f'stall-{k}'); W, D = 2.7, 1.5; tile = ('stripe_red', 'stripe_blue', 'canvas')[k - 1]
        for x in (-1, 1): m.beam((x * W / 2, -D / 2 - .1, 0), (x * W / 2, -D / 2 - .1, 2.12), .10, .10, 'wood'); m.beam((x * W / 2, D / 2, 0), (x * W / 2, D / 2, 2.72), .10, .10, 'wood'); m.beam((x * W / 2, -D / 2 - .1, 2.08), (x * W / 2, D / 2, 2.68), .07, .07, 'wood')
        m.beam((-W / 2 - .1, -D / 2 - .1, 2.12), (W / 2 + .1, -D / 2 - .1, 2.12), .08, .08, 'wood'); m.beam((-W / 2 - .1, D / 2, 2.72), (W / 2 + .1, D / 2, 2.72), .08, .08, 'wood'); awning(m, W + .35, D + .36, 2.26, 2.98, tile, .02)
        m.box((W - .1, .9, .08), 'boards', (0, -.28, .84)); m.box((W - .2, .05, .72), 'boards', (0, -.66, .44), faces='yY'); [m.box((.05, .8, .8), 'boards', (s * (W / 2 - .1), -.28, .42), faces='xX') for s in (-1, 1)]
        if k == 1:
            for x, t in ((-.95, 'apples'), (-.32, 'cabbage'), (.32, 'turnips'), (.95, 'pumpkin')):
                with m.at((x, -.33, .90), rx(12)): m.box((.56, .66, .16), 'wood', (0, 0, .08), faces='xXyY'); m.sheet([(-.25, -.30, .15), (.25, -.30, .15), (.25, .30, .15), (-.25, .30, .15)], t, full=True); [m.ball((-.15 + .15 * (i % 3) + .07 * (i // 3 % 2), -.20 + .19 * (i // 3), .19 + m.rng.uniform(0, .03)), .092, t, n=6, rows=2) for i in range(8)]
            crate(m, -1.0, -1.15, 0, .46, 8); [pumpkin(m, x, y, 0) for x, y in ((.7, -1.2), (1.08, -1.08))]; sack(m, 1.15, .45, 0, .22)
        if k == 2:
            for i, t in enumerate(('c_red', 'c_blue', 'c_linen', 'c_green', 'c_ochre')): x = -1.0 + i * .5; m.loft([(x, -.62, 1.0, .10), (x, .02, 1.0, .10)], t, n=7, auto=True, capt='rings'); (i % 2 == 0) and m.loft([(x + .18, -.58, 1.16, .09), (x + .18, 0, 1.16, .09)], ('c_ochre', 'c_green', 'c_blue')[i // 2], n=7, auto=True, capt='rings')
            for x, t in ((-.8, 'c_wine'), (.1, 'c_green')): hang(m, [[(x, D / 2 - .1, 2.5), (x + .35, D / 2 - .15, 2.5), (x + .7, D / 2 - .1, 2.5)], [(x, D / 2 - .1, 1.1), (x + .35, D / 2 - .02, 1.08), (x + .7, D / 2 - .12, 1.1)]], t)
        if k == 3:
            for i in range(7): x = -1.05 + (i % 4) * .32; y = -.45 + (i // 4) * .25; m.ball((x, y, .95), (.15, .10, .08), 'bread', n=7, rows=2)
            for x, r, h in ((.45, .13, .26), (.78, .10, .34), (1.08, .14, .20)): m.loft([(x, -.3, .88, r * .7), (x, -.3, .88 + h * .45, r), (x, -.3, .88 + h * .85, r * .55), (x, -.3, .88 + h, r * .7)], 'clay', n=8, capt='void')
            barrel(m, 1.0, -1.15, 0, .26, .7); [m.loft([(x, .55, 0, .14), (x, .55, .3, .22), (x, .55, .5, .12), (x, .55, .56, .15)], 'clay', n=8, capt='void') for x in (-.7, -.2)]
        lantern(m, W / 2 - .25, -D / 2 - .05, 2.08, .8, True); return info(m, footprint=[2.9, 1.9], light=warm(W / 2 - .25, -.9, 1.8, 5))
    return fn
def wagon():
    """The merchant's wagon: a painted house on wheels with its side open as a counter."""
    m = Model('wagon'); L, W = 3.5, 1.7; z = .85; m.box((L, W, .14), 'beam', (0, 0, z))
    for x in (-1.15, 1.15): m.beam((x, -W / 2 - .12, .52), (x, W / 2 + .12, .52), .10, .10, 'wood'); [wheel(m, (x, s * (W / 2 + .14), .55), .55) for s in (-1, 1)]; m.box((.16, W * .7, .34), 'wood', (x, 0, .68))
    H = 1.75; y0 = -W / 2; m.box((L, .08, H), 'boards', (0, W / 2 - .04, z + .07 + H / 2), faces='yY'); [m.box((.08, W, H), 'boards', (s * (L / 2 - .04), 0, z + .07 + H / 2), faces='xX') for s in (-1, 1)]; m.box((L, .08, .62), 'boards', (0, y0 + .04, z + .38), faces='yYZ'); [m.box((.35, .08, H), 'boards', (s * (L / 2 - .17), y0 + .04, z + .07 + H / 2), faces='xXyY') for s in (-1, 1)]
    for x in (-1, 1):
        for y in (-1, 1): m.box((.13, .13, H), 'beam', (x * (L / 2 - .02), y * (W / 2 - .02), z + .07 + H / 2), faces='xXyY')
    m.box((L - .7, .46, .06), 'boards', (0, y0 - .18, z + .72)); [m.beam((s * 1.1, y0, z + .35), (s * 1.1, y0 - .36, z + .68), .05, .05, 'wood') for s in (-1, 1)]; m.box((L - .7, .5, .05), 'wood', (0, .55, z + 1.15))
    top = z + .07 + H; n = 6; B = [(math.cos(math.pi * i / n) * (W / 2 + .24), top + math.sin(math.pi * i / n) * .62) for i in range(n + 1)]
    for i in range(n): (a, b), (c, d) = B[i], B[i + 1]; m.sheet([(L / 2 + .3, a, b), (-L / 2 - .3, a, b), (-L / 2 - .3, c, d), (L / 2 + .3, c, d)], 'c_wine' if i % 2 else 'canvas'); m.sheet([(-L / 2 - .3, a * .97, b - .05), (L / 2 + .3, a * .97, b - .05), (L / 2 + .3, c * .97, d - .05), (-L / 2 - .3, c * .97, d - .05)], 'canvas')
    for s in (-1, 1): P = [m.pt((s * (L / 2 - .02), y, h)) for y, h in (B if s > 0 else B[::-1])]; m.face(P, [m.uvp('sign_merchant', .5 + y / 2.2, .12 + (h - top) * 1.1) for y, h in (B if s > 0 else B[::-1])]); [m.beam((s * (L / 2 + .3), *B[i]), (s * (L / 2 + .3), *B[i + 1]), .07, .09) for i in range(n)]
    awning(m, L - .2, 1.15, top - .42, top + .02, 'stripe_red', y0 - .62, .2, 5); [m.beam((s * (L / 2 - .2), y0 - 1.15, 0), (s * (L / 2 - .2), y0 - 1.15, top - .42), .06, .06, 'wood') for s in (-1, 1)]
    for x, t in ((-1.0, 'apples'), (.95, 'turnips')): m.loft([(x, y0 - .18, z + .75, .15), (x, y0 - .18, z + .86, .20)], 'ropewood', n=8, capt=t); [m.ball((x + math.cos(a) * .09, y0 - .18 + math.sin(a) * .09, z + .90), .075, t, n=6, rows=3) for a in (0, 1.6, 3.1, 4.7)]
    for i, (x, h) in enumerate(((-.5, .3), (-.25, .22), (.05, .34), (.35, .25))): m.loft([(x, y0 - .18, z + .75, .07), (x, y0 - .18, z + .75 + h * .6, .08), (x, y0 - .18, z + .75 + h * .8, .03), (x, y0 - .18, z + .75 + h, .035)], ('soulfire', 'clay', 'gem', 'bronze')[i], n=7)
    for i in range(6): x = -1.1 + i * .43; m.block((.22, .2, .2 + .1 * (i % 3)), ('book', 'crate', 'gold', 'leather', 'c_blue', 'book')[i], (x, .55, z + 1.18), .02)
    for s in (-1, 1): m.beam((L / 2, s * .4, z - .1), (L / 2 + 1.5, s * .32, .12), .08, .08, 'wood')
    lantern(m, 1.45, y0 - .5, top - .35, .95, True); crate(m, -1.9, -1.2, 0, .5, 20); barrel(m, 1.95, -1.25, 0, .25, .68)
    return info(m, footprint=[4.0, 2.4], light=warm(1.2, -1.7, 2.1, 7))
def board():
    m = Model('notice-board'); [m.beam((s * .85, 0, -.02), (s * .85, 0, 2.2), .15, .15, 'beam') for s in (-1, 1)]; m.box((1.75, .08, 1.15), 'boards', (0, 0, 1.38)); m.box((1.0, .02, 1.0), 'notices', (-.38, -.052, 1.38), faces='y', full=True); m.box((.62, .02, .8), 'pages', (.46, -.052, 1.42), faces='y', full=True); [m.beam((-.95, -.02, z), (.95, -.02, z), .12, .12) for z in (.78, 1.98)]; m.gable(0, 0, 2.14, 2.0, .42, .34, 'shingle', over=.16, thick=.05, sag=0, rows=1, ridge=None); lantern(m, 1.06, -.12, 1.95, .8, True); turfs(m, .95, .15, 6, .25); return info(m, footprint=[2.1, .5], light=warm(1.06, -.3, 1.7, 4))
def stash():
    """The stash: a chest as big as a cow, gold and oak, on a stone step. Everybody must see it from across the square."""
    m = Model('stash'); m.block((2.7, 1.9, .16), 'gstone', bev=.05, rough=.008); m.block((2.4, 1.6, .12), 'flag_a', (0, 0, .15), .04); z = .27; W, D, H = 1.9, 1.1, .75
    for x in (-1, 1):
        for y in (-1, 1): m.ball((x * (W / 2 - .05), y * (D / 2 - .05), z + .08), (.15, .15, .12), 'gold', n=8, rows=2)
    z += .10; m.block((W, D, H), 'coffin', (0, 0, z), .03)
    for zz in (z, z + H - .13): m.block((W + .10, D + .10, .13), 'gold', (0, 0, zz), .025)
    for x in (-.55, .55): m.block((.18, D + .08, H - .24), 'gold', (x, 0, z + .12), .02, faces='yY') 
    for x in (-1, 1):
        for y in (-1, 1): m.block((.18, .18, H - .2), 'bronze', (x * (W / 2 - .03), y * (D / 2 - .03), z + .1), .02, faces='xXyY')
    n = 9; r = D / 2; A = [(-math.cos(math.pi * i / n) * r, math.sin(math.pi * i / n) * r * .86) for i in range(n + 1)]; top = z + H
    def shell(x0, x1, k, t):
        for i in range(n): (a, b), (c, d) = A[i], A[i + 1]; m.sheet([(x0, a * k, top + b * k), (x1, a * k, top + b * k), (x1, c * k, top + d * k), (x0, c * k, top + d * k)], t)
        for s, x in ((-1, x0), (1, x1)): P = [(x, a * k, top + b * k) for a, b in A][::-s]; m.face([m.pt(p) for p in P], [m.uvp(t, .5 + p[1] * .8, (p[2] - top)) for p in P])
    shell(-W / 2, W / 2, 1, 'coffin'); [shell(x - .10, x + .10, 1.055, 'gold') for x in (-W / 2 + .06, -.55, .55, W / 2 - .06)]
    m.block((.42, .12, .44), 'gold', (0, -D / 2 - .06, top - .28), .03); m.sheet([(-.15, -D / 2 - .122, top - .22), (.15, -D / 2 - .122, top - .22), (.15, -D / 2 - .122, top + .08), (-.15, -D / 2 - .122, top + .08)], 'crownstone'); [m.ball((x, -r * .72, top + r * .60), .07, 'gem', n=6, rows=2) for x in (-.28, .28)]
    with m.at((0, 0, top + r * .86)): m.loft([(0, 0, -.02, .20), (0, 0, .07, .18), (0, 0, .20, .22)], 'gold', n=10, caps=(False, False)); [m.loft([(math.cos(a) * .20, math.sin(a) * .20, .10, .085, .05), (math.cos(a) * .235, math.sin(a) * .235, .38, 0)], 'gold', n=5, caps=(False, False)) for a in np.arange(6) * TAU / 6 + .3]
    for s in (-1, 1): m.tube([(s * (W / 2 + .05), -.18, z + .5), (s * (W / 2 + .16), -.1, z + .42), (s * (W / 2 + .16), .1, z + .42), (s * (W / 2 + .05), .18, z + .5)], .03, 'bronze', n=5); post(m, s * 1.15, .62, .27, 1.5, .13, 'beam', 'bronze'); m.tube([(s * 1.15, .62, 1.3), (s * 1.15, .30, 1.34)], .02, 'irondark', n=4); lantern(m, s * 1.15, .34, 1.34, .85, True)
    return info(m, footprint=[2.7, 1.9], light=warm(0, -1.0, 1.5, 6))
def signpost(kind):
    def fn():
        m = Model('sign-' + kind); m.block((.40, .40, .2), 'gstone', bev=.05, rough=.01); m.box((.15, .15, 2.75), 'beam', (0, 0, 1.45), faces='xXyYZ'); m.loft([(0, 0, 2.82, .13), (0, 0, 3.0, 0)], 'irondark', n=4, sq=9, caps=(True, False))
        with m.at((0, 0, 0), rz(90)): m.tube([(0, .1, 2.6), (0, -1.0, 2.6)], .028, 'irondark', n=5); m.tube([(0, 0, 2.15), (0, -.3, 2.30), (0, -.66, 2.58)], .02, 'irondark', n=4)
        with m.at((.56, 0, 2.02)): m.box((.84, .08, .76), 'sign_' + kind, faces='xXyYzZ', tiles=dict(x='beam', X='beam', z='beam', Z='beam'), full=True); [m.box((.016, .016, .2), 'irondark', (s * .30, 0, .46), faces='xXyY') for s in (-1, 1)]; m.box((.92, .12, .07), 'beam', (0, 0, .41)); m.box((.92, .12, .07), 'beam', (0, 0, -.41))
        turfs(m, .25, .25, 4, .22); return info(m, footprint=[.4, .4])
    return fn
def fountain():
    """The old king's well, heart of the square: an eight-sided basin of 4 m with his statue; the water still runs."""
    m = Model('fountain', 48); n = 8; R = 1.85; m.loft([(0, 0, 0, 2.55), (0, 0, .16, 2.52)], 'gstone', n=n, capt='gstone')
    for i in range(n):
        a = TAU * i / n; L = 2 * R * math.tan(math.pi / n); M = m.at((math.cos(a) * R, math.sin(a) * R, .15), rz(math.degrees(a) + 90)); M.__enter__(); m.block((L + .12, .30, .58), 'gstone', (0, 0, 0), .03, rough=.004); m.sheet([(-.34, -.153, .10), (.34, -.153, .10), (.34, -.153, .50), (-.34, -.153, .50)], ('carches', 'cknot')[i % 2]) if i % 1 == 0 else None; m.block((L + .30, .46, .12), 'cstone', (0, 0, .57), .04, rough=.004); M.__exit__()
    m.loft([(0, 0, .40, 1.75), (0, 0, .58, 1.75)], 'water', n=n, caps=(False, True)); m.block((1.1, 1.1, 1.35), 'gstone', (0, 0, .2), .08, taper=.84); m.block((1.15, 1.15, .14), 'cstone', (0, 0, 1.53), .05); z = 1.66
    for a in range(4):
        with m.at((0, 0, 0), rz(90 * a)): m.block((.34, .10, .34), 'crownstone', (0, -.52, .95), .02); m.tube([(0, -.55, 1.12), (0, -.72, 1.12)], .035, 'bronze', n=5); m.tube([(0, -.72, 1.12), (0, -.88, 1.08), (0, -1.00, .92), (0, -1.06, .58)], [.014, .018, .022, .030], 'web', n=5); m.ball((0, -1.06, .58), (.13, .13, .03), 'web', n=8, rows=1)
    old = MAT['pale']; MAT['pale'] = 2.2; P = 'pale'               # the king: cloak, crown, both hands on a sword
    m.loft([(0, .04, z, .40, .36), (0, .04, z + .35, .34, .30), (0, .03, z + .95, .27, .21), (0, .02, z + 1.35, .34, .20), (0, .0, z + 1.55, .24, .16), (0, -.01, z + 1.62, .11, .11)], P, n=12); m.loft([(0, .10, z + 1.50, .30, .16), (0, .24, z + .8, .40, .16), (0, .30, z + .02, .48, .22)], P, n=10, caps=(True, False))
    for s in (-1, 1): m.tube([(s * .31, .0, z + 1.42), (s * .40, -.14, z + 1.15), (s * .24, -.30, z + 1.04), (s * .05, -.37, z + 1.09 - s * .03)], [.10, .09, .08, .06], P, n=7); m.loft([(s * .33, .0, z + 1.34, .13), (s * .33, .0, z + 1.50, .14), (s * .28, .0, z + 1.58, .05)], P, n=8)
    m.loft([(0, -.38, z + .02, .0), (0, -.38, z + .15, .065, .016), (0, -.38, z + .95, .08, .020)], 'iron', n=4, caps=(False, True)); m.block((.44, .07, .07), 'bronze', (0, -.38, z + .94), .02); m.tube([(0, -.38, z + .97), (0, -.38, z + 1.18)], .028, 'leather', n=6); m.ball((0, -.38, z + 1.21), .05, 'bronze', n=7, rows=3); [m.ball((s * .045, -.375, z + 1.09 - s * .03), (.07, .065, .055), P, n=7, rows=3) for s in (-1, 1)]; m.loft([(0, .0, z + .88, .31, .245), (0, .0, z + .97, .30, .235)], 'bronze', n=12, caps=(False, False)); [m.ball((s * .045, -.140, z + 1.835), (.02, .012, .014), 'void', n=5, rows=2) for s in (-1, 1)]; m.box((.15, .04, .022), P, (0, -.132, z + 1.865))
    m.loft([(0, -.02, z + 1.62, .09, .10), (0, -.03, z + 1.74, .115, .13), (0, -.01, z + 1.88, .12, .135), (0, .0, z + 1.96, .08, .09)], P, n=9); m.loft([(0, -.09, z + 1.60, .05, .04), (0, -.13, z + 1.70, .09, .05), (0, -.12, z + 1.76, .07, .04)], P, n=7); m.box((.024, .04, .06), P, (0, -.150, z + 1.81)); m.loft([(0, -.01, z + 1.90, .135, .15), (0, -.01, z + 1.99, .145, .16)], 'gold', n=10, caps=(False, False)); [m.loft([(math.cos(a) * .135, -.01 + math.sin(a) * .15, z + 1.93, .055), (math.cos(a) * .15, -.01 + math.sin(a) * .165, z + 2.10, 0)], 'gold', n=4, caps=(False, False)) for a in np.arange(6) * TAU / 6]
    MAT['pale'] = old
    for a in (.4, 1.9, 3.5, 5.2): candle(m, math.cos(a) * 1.85, math.sin(a) * 1.85, .84, .12, .035)
    return info(m, footprint=[4.3, 4.3], light=warm(0, -1.9, 1.3, 6))

# ---------------------------------------------------------------- small things
def lampost():
    m = Model('lamp'); m.block((.5, .5, .3), 'cstone', bev=.05, rough=.006); m.loft([(0, 0, .28, .11), (0, 0, .5, .075), (0, 0, 2.6, .055)], 'irondark', n=8); [m.loft([(0, 0, z, .07), (0, 0, z + .05, .10), (0, 0, z + .10, .07)], 'bronze', n=8, caps=(False, False)) for z in (.5, 2.5)]
    for s in (-1, 1): m.tube([(0, 0, 2.62), (s * .22, 0, 2.86), (s * .46, 0, 2.84), (s * .46, 0, 2.72)], .026, 'irondark', n=5); lantern(m, s * .46, 0, 2.74, 1.2, True)
    m.loft([(0, 0, 2.6, .05), (0, 0, 2.95, .06), (0, 0, 3.2, 0)], 'bronze', n=6, caps=(False, False)); return info(m, footprint=[.5, .5], light=warm(0, 0, 2.3, 9))
def lampstring():
    """Two poles 7 m apart with a rope of seven lanterns and small flags."""
    m = Model('lantern-string'); X = 3.5; f = lambda t: V(-X + 2 * X * t, 0, 3.6 - .85 * math.sin(math.pi * t))
    for s in (-1, 1): m.block((.38, .38, .2), 'gstone', (s * X, 0, 0), .04, rough=.01); m.box((.14, .14, 3.7), 'beam', (s * X, 0, 1.95), faces='xXyYZ'); m.ball((s * X, 0, 3.86), .10, 'bronze', n=7, rows=2)
    m.tube([f(i / 14) for i in range(15)], .016, 'rope', n=3)
    for i in range(1, 8): p = f(i / 8); lantern(m, p[0], 0, p[2] + .01, .75, True)
    for i in range(8): p, q = f((i + .32) / 8), f((i + .68) / 8); hang(m, [[p, q], [p * .5 + q * .5 + V(-.02, .03, -.30), p * .5 + q * .5 + V(.02, .03, -.30)]], ('c_wine', 'c_ochre', 'c_blue')[i % 3])
    return info(m, footprint=[7.3, .4], blocks=[[-3.7, -.2, -3.3, .2], [3.3, -.2, 3.7, .2]], light=warm(0, 0, 2.4, 9))
def barrels(): m = Model('barrels'); barrel(m, -.34, 0); barrel(m, .34, .05); barrel(m, .02, -.55, 0, .27, .72); (lambda M: (M.__enter__(), barrel(m, 0, 0, -.4, .28, .8), M.__exit__()))(m.at((.05, .02, 1.10), rz(20) @ ry(90))); return info(m, footprint=[1.35, 1.2])
def crates(): m = Model('crates'); crate(m, -.42, .05, 0, .75, 4); crate(m, .40, .10, 0, .66, -12); crate(m, -.25, .05, .75, .55, 22); crate(m, .15, -.66, 0, .48, 30); sack(m, .62, -.55, 0, .21); return info(m, footprint=[1.6, 1.5])
def bench_():
    m = Model('bench'); bench(m, 0, 0, 1.7); m.box((1.7, .06, .26), 'wood', (0, .17, .82)); [m.beam((s * .6, .14, .1), (s * .6, .20, .98), .08, .07, 'wood') for s in (-1, 1)]; return info(m, footprint=[1.7, .5])
def flowers(): m = Model('flowerbox'); m.block((1.3, .46, .42), 'wood', bev=.025); m.box((1.14, .32, .01), 'soil', (0, 0, .425), faces='Z'); [lump(m, (-.45 + i * .3, .02 * (-1) ** i, .48), .19, ('heather', 'leaf_gold', 'leaf_moss', 'leaf_rust')[i], 6, 1, .25, (1, 1, .85), tufts=7, leaf=.8, droop=-.5, size=.8) for i in range(4)]; return info(m, footprint=[1.3, .46])
def laundry():
    m = Model('laundry'); X = 1.9; [(m.beam((s * X, 0, 0), (s * X, 0, 2.15), .09, .09, 'wood'), m.beam((s * X, -.35, 2.0), (s * X, .35, 2.0), .07, .07, 'wood')) for s in (-1, 1)]
    for y, L in ((-.3, (('c_linen', -1.5, .9, 1.0), ('c_blue', -.35, .55, .75), ('c_linen', .45, 1.1, 1.15))), (.3, (('c_green', -1.3, .7, .8), ('sack', -.3, 1.2, .95), ('c_wine', 1.05, .5, .7)))):
        f = lambda x: 2.0 - .14 * math.cos(x / X * math.pi / 2); m.tube([(x, y, f(x)) for x in np.linspace(-X, X, 7)], .010, 'rope', n=3, caps=(False, False))
        for t, x, w, h in L: hang(m, [[(x + w * i / 3, y + .05 * math.sin(i * 2 + j + x) * j, f(x + w * i / 3) - .01 - h * j / 2) for i in range(4)] for j in range(3)], t)
    m.loft([(.2, -.75, 0, .22), (.2, -.75, .26, .30)], 'ropewood', n=9, capt='c_linen'); return info(m, footprint=[4, .9], blocks=[[-2, -.15, -1.8, .15], [1.8, -.15, 2, .15]])
def woodpile():
    m = Model('woodpile'); logs(m, 0, 0, 0, 1.1, .10, (9, 9, 9, 8, 7), axis='y'); [m.beam((s * 1.02, q * .35, 0), (s * 1.02, q * .35, 1.25), .08, .08, 'wood') for s in (-1, 1) for q in (-1, 1)]; m.loft([(1.65, -.3, 0, .28), (1.65, -.3, .5, .26)], 'bark', n=9, capt='rings'); m.beam((1.6, -.28, .52), (1.95, -.05, 1.02), .035, .045, 'wood'); m.box((.05, .24, .14), 'iron', (1.62, -.26, .53)); return info(m, footprint=[3.0, 1.1], blocks=[[-1.1, -.55, 1.1, .55], [1.4, -.55, 1.9, -.05]])
def cart():
    m = Model('cart')
    with m.at((0, 0, .72)): cart_body(m, 1.2, 2.1, .44, 'boards'); m.beam((-.1, -.78, -.17), (-.1, .78, -.17), .10, .10, 'wood'); [wheel(m, (-.1, s * .74, -.17), .55) for s in (-1, 1)]; [m.beam((1.0, s * .42, -.05), (2.6, s * .34, -.18), .07, .07, 'wood') for s in (-1, 1)]; lump(m, (-.2, 0, .02), .62, 'hay', 9, 2, .15, (1.35, .85, .8)); [pumpkin(m, x, y, .06) for x, y in ((.72, -.25), (.70, .22))]
    [m.beam((1.55, s * .38, 0), (1.55, s * .38, .60), .06, .06, 'wood') for s in (-1, 1)]; return info(m, footprint=[2.2, 1.7])

PACK = {'town-house-1': house1, 'town-house-2': house2, 'town-house-3': house3, 'town-house-4': house4, 'town-house-5': house5, 'town-tavern': tavern, 'town-smithy': smithy, 'town-chapel': chapel, 'town-gate': gate, 'town-palisade': palisade('straight'), 'town-palisade-corner': palisade('corner'), 'town-palisade-end': palisade('end'), 'town-palisade-torch': palisade('torch'),
        'town-wagon': wagon, 'town-stall-1': stall(1), 'town-stall-2': stall(2), 'town-stall-3': stall(3), 'town-notice-board': board, 'town-stash': stash, **{f'town-sign-{k}': signpost(k) for k in ('smith', 'merchant', 'tavern', 'mercenary')}, 'town-fountain': fountain, 'town-lamp': lampost, 'town-lantern-string': lampstring,
        'town-barrels': barrels, 'town-crates': crates, 'town-bench': bench_, 'town-flowerbox': flowers, 'town-laundry': laundry, 'town-woodpile': woodpile, 'town-cart': cart}
if __name__ == '__main__':
    for k, f in PACK.items(): m = f(); print(f'{k}: {m.tris()}', end='  ')
