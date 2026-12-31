"""Trees, rocks, plants and old stones."""
import math
import numpy as np
from kitmath import V, norm, rx, ry, rz, aim
from kit import Model, circle
from buildings import flames, crate as crate_, barrel, sack

def lump(m, c, r, tile, n=7, rows=3, rough=.10, squash=(1, 1, 1), lean=(0, 0), flat=False, size=None, tufts=0):
    """An uneven ball, for leaves and boulders. Leaves are laid on flat, face by face, so they keep one size all over."""
    c = V(*c); ids = []; g = m.rng; off = g.uniform(0, 6.28); leafy = tile.startswith('leaf'); size = size or (1.45 if leafy else 1.2 * r + .5); f0 = len(m.f)
    if leafy: rough = max(rough, .13)
    lv = [(-.62, .62), (-.12, 1.0), (.45, .88), (.82, .50)] if rows == 3 else [(-.5, .80), (.25, .98), (.78, .55)]
    for i, (z, q) in enumerate(lv):
        ids.append([m.pt(c + V(math.cos(off + i * .4 + 2 * math.pi * k / n) * r * q * w * squash[0] + lean[0] * z * r, math.sin(off + i * .4 + 2 * math.pi * k / n) * r * q * w * squash[1] + lean[1] * z * r, (z + g.uniform(-.07, .07)) * r * squash[2])) for k, w in ((k, 1 + g.uniform(-rough, rough)) for k in range(n))])
    def add(I):
        P = [m.v[i] for i in I]; nn = norm(np.cross(P[1] - P[0], P[2] - P[0])); q = sum(P) / 3
        if leafy:
            x = norm(np.cross(V(0, 0, 1), nn)) if abs(nn[2]) < .95 else V(1, 0, 0); y = np.cross(nn, x); U = np.array([[(p - q) @ x / size, (p - q) @ y / size] for p in P]); lo, hi = U.min(0), U.max(0); o = [g.uniform(-lo[a], max(-lo[a], 1 - hi[a])) for a in (0, 1)]
            # high faces take the light half of the tile, low ones the dark half
            o[1] = -lo[1] + max(0, 1 - (hi[1] - lo[1])) * min(1, max(0, .5 + (q[2] - c[2]) / (r * 1.6) + g.uniform(-.15, .15))); uv = [m.uvp(tile, u[0] + o[0], u[1] + o[1]) for u in U]
        elif nn[2] > .62: uv = [m.uvp(tile, .5 + (p[0] - c[0]) / (2.3 * r), .84 + (p[1] - c[1]) / (r * 7)) for p in P]
        else: x = norm(np.cross(V(0, 0, 1), nn)) if abs(nn[2]) < .95 else V(1, 0, 0); s = [(p - q) @ x / size + .5 for p in P]; uv = [m.uvp(tile, a, max(.02, min(.95, .42 + (p[2] - c[2]) / (r * squash[2] * 2.4)))) for a, p in zip(s, P)]
        m.face(list(I), uv)
    N = len(lv); top = m.pt(c + V(lean[0] * r, lean[1] * r, r * squash[2]))
    for i in range(N - 1):
        for k in range(n): k2 = (k + 1) % n; a, b, c2, d = ids[i][k], ids[i][k2], ids[i + 1][k2], ids[i + 1][k]; add((a, b, c2)); add((a, c2, d))
    for k in range(n): add((ids[-1][k], ids[-1][(k + 1) % n], top))
    if not flat:
        bot = m.pt(c + V(0, 0, -.75 * r * squash[2]))
        for k in range(n): add((ids[0][(k + 1) % n], ids[0][k], bot))
    for t in range(tufts):                                         # sprigs that break up the round outline
        a = off + 2.4 * t; z = -.45 + 1.05 * ((t * .618) % 1); q = math.sqrt(1 - z * z); d = V(math.cos(a) * q, math.sin(a) * q, z); p = c + d * r * V(*squash) * .93; tip = p + (d + V(0, 0, -.35)) * r * .42; x = norm(np.cross(V(0, 0, 1), d)) * r * .30; h = V(0, 0, .16 * r)
        i = [m.pt(p - x), m.pt(p + x), m.pt(tip), m.pt(p + h + d * .02)]; add((i[0], i[2], i[3])); add((i[2], i[1], i[3]))

def trunk(m, pts, rs, tile='bark', roots=4, n=6):
    m.tube(pts, rs, tile, n=n, caps=(False, False)); r = rs[0]
    for k in range(roots): a = k * 2 * math.pi / roots + .5; m.loft([(math.cos(a) * r * .55, math.sin(a) * r * .55, .42, r * .42), (math.cos(a) * r * 1.7, math.sin(a) * r * 1.7, .0, r * .22)], tile, n=4, auto=True, caps=(False, False))

def tree(i):
    def fn():
        m = Model(f'tree-{i}', 70); m.minao = .42
        if i == 1:                                                 # broad oak
            trunk(m, [(0, 0, 0), (.05, 0, .9), (-.05, .05, 2.0), (0, 0, 2.9)], [.42, .29, .26, .2]); m.tube([(-.02, 0, 1.7), (-.9, .1, 2.6)], [.17, .11], 'bark', n=5, caps=(False, False)); m.tube([(0, .03, 1.9), (.85, -.2, 2.7)], [.16, .1], 'bark', n=5, caps=(False, False))
            for c, r, s in (((0, .15, 4.35), 1.55, (1, 1, .86)), ((-1.25, .05, 3.35), 1.12, (1, 1, .85)), ((1.2, -.15, 3.45), 1.18, (1, 1, .85)), ((.1, -1.05, 3.25), 1.02, (1, 1, .8))): lump(m, c, r, 'leaf_oak', 7, 3 if r > 1.3 else 2, squash=s, tufts=7 if r > 1.3 else 5)
        if i == 2:                                                 # tall lime, in tiers
            trunk(m, [(0, 0, 0), (-.04, 0, 1.0), (.05, 0, 2.2)], [.34, .23, .18])
            for c, r, s in (((0, 0, 2.85), 1.38, (1, 1, .82)), ((.12, .05, 4.25), 1.12, (1, 1, .95)), ((-.02, 0, 5.45), .78, (1, 1, 1.15))): lump(m, c, r, 'leaf_lime', 7, 3 if r > 1.3 else 2, squash=s, tufts=8)
        if i == 3:                                                 # wind-bent tree with flat pads of leaves
            trunk(m, [(0, 0, 0), (.25, 0, .9), (.15, .05, 1.9), (.65, 0, 3.0)], [.36, .24, .2, .13]); m.tube([(.15, .05, 1.8), (-.95, .1, 2.75)], [.15, .09], 'bark', n=5, caps=(False, False))
            for c, r, s in (((.75, 0, 3.75), 1.5, (1.1, 1, .58)), ((-1.05, .15, 3.05), 1.1, (1.1, 1, .55)), ((.15, -.65, 3.0), .82, (1, 1, .55)), ((.35, .25, 4.55), .95, (1, 1, .6))): lump(m, c, r, 'leaf_teal', 7, 3 if r > 1.2 else 2, squash=s, tufts=5)
        if i == 4:                                                 # golden birch
            trunk(m, [(0, 0, 0), (.06, 0, 1.5), (-.03, 0, 3.0)], [.24, .17, .13], 'birch', roots=3); m.tube([(.05, 0, 1.6), (.75, .1, 2.6)], [.10, .06], 'birch', n=4, caps=(False, False))
            for c, r, s in (((-.05, 0, 4.35), 1.18, (1, 1, 1.18)), ((.72, -.1, 3.15), .92, (1, 1, .95)), ((-.72, .1, 3.0), .92, (1, 1, .95)), ((.0, -.62, 2.75), .70, (1, 1, .8))): lump(m, c, r, 'leaf_gold', 7, 3 if r > 1 else 2, squash=s, tufts=5)
        return m
    return fn

def skirt_cone(m, c, z0, z1, r, tile, n=9, droop=.22):
    """One tier of a fir: a cone whose lower edge zigzags."""
    x, y = c; off = m.rng.uniform(0, 6.28); lo = []; mid = []
    for k in range(n * 2):
        a = off + math.pi * k / n; out = k % 2 == 0; q = r * (1.0 if out else .74) * m.rng.uniform(.94, 1.06); lo.append(m.pt((x + math.cos(a) * q, y + math.sin(a) * q, z0 - (droop if out else -.06))))
    top = m.pt((x, y, z1)); inn = m.pt((x, y, z0 + .25))
    for k in range(n * 2):
        k2 = (k + 1) % (n * 2); m.face([lo[k], lo[k2], top], [m.uvp(tile, .05 if k % 2 == 0 else .45, .0), m.uvp(tile, .45 if k % 2 == 0 else .05, .0), m.uvp(tile, .25, 1)])
    for k in range(0, n * 2, 2): m.face([lo[(k + 2) % (n * 2)], lo[(k + 1) % (n * 2)], lo[k], inn], [m.uvp(tile, .9, 0), m.uvp(tile, .7, 0), m.uvp(tile, .5, 0), m.uvp(tile, .7, .15)])
def pine(i):
    def fn():
        m = Model(f'pine-{i}', 35); m.minao = .42; t = 'pine' if i == 1 else 'pine2'
        trunk(m, [(0, 0, 0), (0, 0, 1.6)] if i == 1 else [(0, 0, 0), (.08, 0, 1.4), (0, 0, 3.0)], [.32, .2] if i == 1 else [.27, .2, .13], roots=4 if i == 1 else 3)
        T = ((1.15, 3.0, 1.75), (2.25, 4.1, 1.42), (3.35, 5.2, 1.08), (4.4, 6.5, .72)) if i == 1 else ((2.0, 3.35, 1.25), (2.95, 4.3, 1.02), (3.9, 5.6, .72))
        for k, (a, b, r) in enumerate(T): skirt_cone(m, (.05 * (-1) ** k, .04 * (k % 3 - 1)), a, b, r, t, 8 if k < 2 else 7)
        return m
    return fn
def dead_tree():
    m = Model('dead-tree', 50); trunk(m, [(0, 0, 0), (.1, 0, 1.0), (-.08, .05, 2.1), (.12, 0, 3.2), (.02, -.1, 4.2)], [.36, .25, .2, .12, .0], 'deadbark', 5, 6)
    for p in ([(.02, .02, 1.5), (.75, -.1, 2.2), (1.05, -.05, 3.05), (1.0, .1, 3.5)], [(-.05, .05, 2.0), (-.75, .15, 2.55), (-1.25, .1, 2.6), (-1.55, .05, 3.0)], [(.08, 0, 2.8), (.1, -.65, 3.3), (.25, -.85, 3.8)], [(.80, -.1, 2.3), (1.4, -.3, 2.55)], [(-.8, .15, 2.58), (-.95, .45, 3.1)]): q = [.15, .10, .06, 0] if len(p) == 4 else [.10, .06, 0] if len(p) == 3 else [.06, 0]; m.tube(p, q, 'deadbark', n=5, caps=(False, False))
    return m
def stump():
    m = Model('stump', 50); m.loft([(0, 0, 0, .46), (0, 0, .18, .36), (.02, 0, .52, .34)], 'bark', n=8, capt='rings')
    for k in range(5): a = k * 1.257 + .3; m.loft([(math.cos(a) * .25, math.sin(a) * .25, .25, .13), (math.cos(a) * .72, math.sin(a) * .72, 0, .06)], 'bark', n=4, auto=True, caps=(False, False))
    m.loft([(-.28, -.24, .22, .02), (-.36, -.32, .26, .11), (-.36, -.32, .31, .02)], 'cap', n=6); m.loft([(-.40, -.02, .36, .02), (-.46, -.03, .39, .08), (-.46, -.03, .43, .02)], 'cap', n=5)
    return m
def rock(i):
    def fn():
        m = Model(f'rock-{i}', 28); T = 'mossrock'
        if i == 1: lump(m, (0, 0, .42), .85, T, 7, 3, .16, (1.05, .85, .82), (.1, 0), flat=True); lump(m, (.72, -.42, .16), .38, 'rock', 6, 2, .16, (1, 1, .8), flat=True)
        if i == 2: lump(m, (0, 0, .8), .75, T, 6, 3, .16, (.85, .75, 1.55), (.18, .1), flat=True); lump(m, (-.62, .12, .35), .5, 'rock', 6, 3, .16, (.85, .85, 1.35), (-.15, 0), flat=True); lump(m, (.42, -.52, .15), .34, T, 6, 2, .16, flat=True)
        if i == 3:
            for c, r, s in (((0, 0, .30), .62, (1.35, 1, .72)), ((.85, .30, .18), .40, (1, 1, .8)), ((-.80, -.22, .20), .42, (1, 1.1, .8)), ((.25, -.72, .10), .26, (1, 1, .8))): lump(m, c, r, 'rock' if r < .41 else T, 6, 3 if r > .5 else 2, .16, s, flat=True)
        return m
    return fn
def bush():
    m = Model('bush', 70)
    for c, r in (((0, .05, .42), .55), ((.46, -.12, .30), .40), ((-.44, -.10, .30), .42)): lump(m, c, r, 'leaf_oak', 7, 2, .12, (1, 1, .9), flat=True, size=1.0, tufts=3)
    for x, y, z in ((.12, -.48, .52), (-.25, -.40, .66), (.55, -.42, .42), (-.55, -.45, .38), (.28, -.2, .92), (-.08, .1, .96)): m.ball((x, y, z), .07, 'p_red', n=5, rows=1)
    return m
def mushrooms():
    m = Model('mushrooms', 60)
    for x, y, h, r, t in ((0, 0, .52, .30, 6), (.36, -.16, .34, .21, 14), (-.30, -.20, .28, .18, -14), (.12, -.40, .18, .12, 5)):
        with m.at((x, y, 0), ry(t)): m.loft([(0, 0, 0, r * .42), (0, 0, h * .8, r * .28)], 'stem', n=6, caps=(False, False)); m.loft([(0, 0, h * .74, r * .3), (0, 0, h * .70, r), (0, 0, h * .92, r * .86), (0, 0, h * 1.12, r * .42), (0, 0, h * 1.16, 0)], 'cap', n=8, tiles=['stem', 'cap', 'cap', 'cap'], caps=(False, False))
    return m
def flowers():
    m = Model('flowers', 60)
    for i in range(6): a = i * 1.05; x, y = math.cos(a) * .2, math.sin(a) * .2; m.face([m.pt(p) for p in ((x * .3 - y * .3, y * .3 + x * .3, 0), (x * .3 + y * .3, y * .3 - x * .3, 0), (x * 2.2, y * 2.2, .28))], [m.uvp('grass', 0, 0), m.uvp('grass', 1, 0), m.uvp('grass', .5, 1)]); m.face([m.pt(p) for p in ((x * .3 + y * .3, y * .3 - x * .3, 0), (x * .3 - y * .3, y * .3 + x * .3, 0), (x * 2.2, y * 2.2, .28))], [m.uvp('grass', 0, 0), m.uvp('grass', 1, 0), m.uvp('grass', .5, 1)])
    for x, y, h, t in ((0, .05, .46, 'p_red'), (.24, -.10, .36, 'p_yellow'), (-.22, -.08, .38, 'p_blue'), (.05, -.28, .28, 'p_white'), (-.15, .24, .34, 'p_yellow')):
        m.loft([(x, y, 0, .018), (x, y, h, .014)], 'grass', n=3, caps=(False, False)); m.loft([(x, y, h - .05, .02), (x, y, h + .02, .125), (x, y, h + .05, .045)], t, n=6, caps=(False, True), capt='p_yellow' if t != 'p_yellow' else 'cap')
    return m
def lilypads():
    m = Model('lily-pads', 60)
    for x, y, r, a in ((0, 0, .46, .3), (.70, -.28, .32, 2), (-.58, -.38, .36, 4), (.20, .62, .28, 5)):
        c = m.pt((x, y, .035)); pts = [m.pt((x + math.cos(a + .35 + k * 5.6 / 8) * r, y + math.sin(a + .35 + k * 5.6 / 8) * r, .05 if k % 2 else .035)) for k in range(9)]
        for k in range(8): m.face([c, pts[k], pts[k + 1]], [m.uvp('lily', .5, .5), m.uvp('lily', .5 + .48 * math.cos(k * .7), .5 + .48 * math.sin(k * .7)), m.uvp('lily', .5 + .48 * math.cos(k * .7 + .7), .5 + .48 * math.sin(k * .7 + .7))])
    for k in range(7): a = k * .898; m.loft([(.06 * math.cos(a), .06 * math.sin(a), .05, .05), (.15 * math.cos(a), .15 * math.sin(a), .15, .055), (.17 * math.cos(a), .17 * math.sin(a), .25, 0)], 'p_white' if k % 2 else 'p_red', n=3, caps=(False, False))
    m.ball((0, 0, .13), .06, 'p_yellow', n=5, rows=1)
    return m
def bones():
    m = Model('bones', 60); m.loft([(0, -.62, .12, .13, .10), (0, -.50, .20, .20, .17), (0, -.28, .24, .21, .19), (0, -.12, .18, .12, .12)], 'bone', n=7, auto=True, up=(0, 0, 1)); [m.ball((s * .10, -.60, .24), (.055, .04, .06), 'void', n=5, rows=1) for s in (-1, 1)]; [m.tube([(s * .16, -.32, .34), (s * .34, -.36, .46), (s * .36, -.54, .60)], [.055, .045, 0], 'horn', n=5) for s in (-1, 1)]
    m.tube([(0, .0, .07), (.05, .5, .10), (0, 1.0, .05)], [.05, .06, .03], 'bone', n=5)
    for i in range(4):
        for s in (-1, 1): y = .18 + i * .2; h = .42 - .05 * abs(i - 1); m.tube([(0, y, .10), (s * .30, y - .03, h), (s * .42, y - .06, h * .55), (s * .34, y - .08, .02)], [.035, .035, .03, .012], 'bone', n=4, caps=(False, False))
    return m
def brazier():
    m = Model('brazier')
    for k in range(3): a = k * 2.094 + .5; m.beam((math.cos(a) * .36, math.sin(a) * .36, 0), (math.cos(a) * .20, math.sin(a) * .20, .95), .06, tile='irondark')
    m.loft([(0, 0, .72, .16), (0, 0, .95, .34), (0, 0, 1.08, .38)], 'irondark', n=8, capt='coal'); m.loft([(0, 0, 1.03, .40), (0, 0, 1.10, .41)], 'bronze', n=8, caps=(False, False)); flames(m, 0, 0, 1.05, .30, .80)
    return m
def crates():
    m = Model('crates'); crate_(m, -.35, .15, 0, .70, 8); crate_(m, .45, .25, 0, .58, -14); crate_(m, -.25, .18, .70, .48, 28); barrel(m, .25, -.42, 0, .25, .68); sack(m, -.38, -.52, 0, .22)
    return m
def ruin_column():
    m = Model('ruin-column', 40); m.box((1.15, 1.15, .28), 'marble', (0, 0, .14), taper=(.94, .94), faces='xXyYZ'); m.loft([(0, 0, .28, .46), (0, 0, .42, .40)], 'marble', n=9, caps=(False, False)); m.loft([(0, 0, .42, .37), (0, 0, 1.45, .35)], 'marble', n=9, caps=(False, False)); 
    ids = m.loft([(.02, 0, 1.45, .36), (.02, 0, 2.55, .33)], 'marble', n=9, caps=(False, True), capt='rock')
    for k, i in enumerate(ids[1]): m.v[i] = m.v[i] + V(0, 0, .30 * math.sin(k * 1.3) + .1)
    m.loft([(-.75, -.55, .30, .30), (-.10, -.98, .28, .29)], 'marble', n=8, auto=True, capt='rock'); m.box((.42, .34, .28), 'marble', (.72, -.52, .13)); m.loft([(.50, .02, .28, .02), (.42, .0, 1.1, .05), (.36, -.1, 1.9, .03)], 'leaf_oak', n=4, caps=(False, False))
    return m
def ruin_arch():
    m = Model('ruin-arch', 35)
    for s, h in ((-1, 2.3), (1, 2.3)): m.box((.85, .85, .35), 'stone', (s * 1.25, 0, .17), taper=(.92, .92), top='rock', faces='xXyYZ', full=False); m.walls(s * 1.25 - .33, s * 1.25 + .33, -.33, .33, .35, h, 'stone'); m.box((.82, .82, .18), 'marble', (s * 1.25, 0, h + .05))
    N = 7
    for i in range(N):
        a0, a1 = math.pi * (1 - i / N), math.pi * (1 - (i + .94) / N)
        if i == 5: continue
        o, q = 1.55, .92; z = 2.42; P = [(math.cos(a0) * o, z + math.sin(a0) * o), (math.cos(a0) * q, z + math.sin(a0) * q), (math.cos(a1) * q, z + math.sin(a1) * q), (math.cos(a1) * o, z + math.sin(a1) * o)]
        if i == 6: P = [(p[0] + .02, p[1] - .02) for p in P]
        m.plate(P, .62, 'marble', edge='rock')
    with m.at((.55, -.85, .30), rz(25) @ ry(38)): m.box((.62, .55, .60), 'marble')
    m.box((.38, .30, .24), 'marble', (-.55, -.62, .10)); lump(m, (-1.30, .05, 2.62), .32, 'leaf_oak', 6, 2, .15, (1.3, 1.2, .5), flat=True); m.loft([(-1.62, -.36, 2.55, .10), (-1.60, -.38, 1.7, .07), (-1.52, -.36, 1.0, .02)], 'leaf_oak', n=4, caps=(False, False)); lump(m, (1.72, -.35, .14), .34, 'mossrock', 6, 2, .15, flat=True)
    return m
