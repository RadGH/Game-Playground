"""Trees, plants and rocks for the other climates of the random maps, and the friendly refugee camp. All props: no skeletons, feet at z = 0."""
import math
import numpy as np
from kitmath import V, norm, rx, ry, rz, aim
from kit import Model, circle
from nature import lump, trunk, skirt_cone
from empire import tinted
from buildings import log, barrel, crate, sack, post, flames

# ---------------------------------------------------------------- helpers
def rgb(r, g, b): return (r, g, b)
def blade(m, pts, ws, tile, a=None, fold=.22, s=(0, 1)):
    """A long leaf along pts: two halves folded at the middle rib, a face for each side. ws = half widths (0 = a tip). a = the way it leans, in radians."""
    P = [V(*p) for p in pts]; d = P[-1] - P[0]; a = math.atan2(d[1], d[0]) if a is None else a; side = np.cross(V(math.cos(a), math.sin(a), 0), V(0, 0, 1)); n = len(P); R = []
    for i, (p, w) in enumerate(zip(P, ws)):
        t = norm(P[min(i + 1, n - 1)] - P[max(i - 1, 0)]); nn = norm(np.cross(side, t)); R.append((p - side * w - nn * w * fold, p, p + side * w - nn * w * fold))
    for flip in (0, 1):
        ids = [[m.pt(q) for q in r] if w else [m.pt(r[1])] * 3 for r, w in zip(R, ws)]
        for i in range(n - 1):
            t0, t1 = i / (n - 1), (i + 1) / (n - 1)
            for k in (0, 1):
                u0, u1 = s[0] + (s[1] - s[0]) * k / 2, s[0] + (s[1] - s[0]) * (k + 1) / 2; f = [ids[i][k], ids[i][k + 1], ids[i + 1][k + 1], ids[i + 1][k]]; u = [m.uvp(tile, u0, t0), m.uvp(tile, u1, t0), m.uvp(tile, u1, t1), m.uvp(tile, u0, t1)]
                m.face(f[::-1] if flip else f, u[::-1] if flip else u)
def arch(c, a, L, rise, drop, n=3, z0=0):
    """Points of a leaf that goes up and out from c, then bends down."""
    return [(c[0] + math.cos(a) * L * t, c[1] + math.sin(a) * L * t, c[2] + z0 + rise * 2.2 * t - (rise * 1.2 + drop) * t * t) for t in (i / n for i in range(n + 1))]
def layered(m, c, prof, n=8, rough=.14, tile='strata', size=1.5, lean=(0, 0), squash=(1, 1), topz=.06, cap=None):
    """A rock built up in layers. prof: (height, radius) from the ground up; the corners wander but stay above each other."""
    g = m.rng; off = g.uniform(0, 6.28); w = [g.uniform(1 - rough, 1 + rough) for _ in range(n)]; ids = []; loc = []
    for z, r in prof:
        row = [V(c[0] + lean[0] * z + math.cos(off + 2 * math.pi * k / n) * r * w[k] * squash[0] * g.uniform(.96, 1.04), c[1] + lean[1] * z + math.sin(off + 2 * math.pi * k / n) * r * w[k] * squash[1] * g.uniform(.96, 1.04), c[2] + z) for k in range(n)]; loc.append(row); ids.append([m.pt(p) for p in row])
    H = prof[-1][0]
    for i in range(len(prof) - 1):
        t0, t1 = prof[i][0] / size, prof[i + 1][0] / size; b = math.floor(t0 + 1e-6); t0, t1 = t0 - b, min(1, t1 - b)
        if t1 - t0 < .05: t0 = max(0, t1 - .12)
        for k in range(n):
            k2 = (k + 1) % n; s = (k * .37) % .45; l = min(.55, np.linalg.norm(loc[i][k2] - loc[i][k]) / size); m.face([ids[i][k], ids[i][k2], ids[i + 1][k2], ids[i + 1][k]], [m.uvp(tile, s, t0), m.uvp(tile, s + l, t0), m.uvp(tile, s + l, t1), m.uvp(tile, s, t1)])
    top = m.pt(V(c[0] + lean[0] * H, c[1] + lean[1] * H, c[2] + H + topz)); ct = cap or tile
    for k in range(n): a, b = off + 2 * math.pi * k / n, off + 2 * math.pi * (k + 1) / n; m.face([ids[-1][k], ids[-1][(k + 1) % n], top], [m.uvp(ct, .5 + .3 * math.cos(a), .80 + .10 * math.sin(a)), m.uvp(ct, .5 + .3 * math.cos(b), .80 + .10 * math.sin(b)), m.uvp(ct, .5, .80)])
def leaves(m, parts, rows_big=1.25):
    """Crown clumps: (centre, radius, squash, colour, tufts)."""
    for c, r, s, col, t in parts:
        with tinted(leafgrey=col): lump(m, c, r, 'leafgrey', 7, 3 if r > rows_big else 2, squash=s, tufts=t)
def limb(m, p, q, tile, n=5): m.tube(p, q, tile, n=n, caps=(False, False))

# ---------------------------------------------------------------- snow
def snow_pine(i):
    def fn():
        m = Model(f'snow-pine-{i}', 40); m.minao = .5
        trunk(m, [(0, 0, 0), (0, 0, 1.5)], [.32, .2], roots=3, n=5)
        T = ((.85, 2.7, 1.85), (2.0, 3.9, 1.48), (3.15, 5.1, 1.12), (4.25, 6.3, .78)) if i == 1 else ((1.25, 2.95, 1.45), (2.4, 4.0, 1.12), (3.45, 5.3, .80))
        for k, (a, b, r) in enumerate(T):
            x, y = .05 * (-1) ** k, .04 * (k % 3 - 1)
            with tinted(pine=(.72, .88, .92)): skirt_cone(m, (x, y), a, b, r, 'pine', 7)
            # a thick pad of snow over the tier, its rim running up and down
            n = 7; off = m.rng.uniform(0, 6.28); h = b - a; lo, up = [], []; w = [(.93 if q % 2 else .74) * m.rng.uniform(.95, 1.05) for q in range(n)]
            for q in range(n): g = off + 2 * math.pi * q / n; z = a + (1 - w[q]) * h; c, s = math.cos(g) * r * w[q], math.sin(g) * r * w[q]; lo.append(m.pt((x + c, y + s, z - .10))); up.append(m.pt((x + c * .93, y + s * .93, z + .24)))
            top = m.pt((x, y, b + .10)) if k < len(T) - 1 else m.pt((x, y, b + .14))
            for q in range(n): j = (q + 1) % n; m.face([lo[q], lo[j], up[j], up[q]], [m.uvp('snow', *u) for u in ((.5, 0), (.9, 0), (.9, .3), (.5, .3))]); m.face([up[q], up[j], top], [m.uvp('snow', *u) for u in ((.1, .4), (.7, .4), (.4, 1))])
        return m
    return fn
def snow_tree():
    m = Model('snow-tree', 50); trunk(m, [(0, 0, 0), (.1, 0, 1.1), (-.08, .05, 2.3), (.10, 0, 3.6), (.05, -.1, 4.9)], [.44, .34, .28, .17, 0], 'deadbark', 3, 5)
    B = ([(.02, .02, 1.6), (.95, -.15, 2.35), (1.65, -.1, 3.3)], [(-.05, .05, 2.1), (-1.0, .15, 2.85), (-1.75, .1, 3.25)], [(.08, 0, 2.9), (.25, -.85, 3.5), (.45, -1.15, 4.1)], [(.05, 0, 2.6), (-.15, .9, 3.3), (-.1, 1.3, 3.9)], [(.1, 0, 3.4), (.75, .1, 4.1), (.85, .2, 4.7)])
    for p in B: limb(m, p, [.22, .16, 0], 'deadbark', 4)
    for p in B:                                                    # snow lying along the top of every branch
        q = [V(*v) for v in p]; q = [q[0] * .6 + q[1] * .4, q[1], q[1] * .35 + q[2] * .65]; m.tube([v + V(0, 0, h) for v, h in zip(q, (.17, .19, .11))], [.17, .22, .07], 'snow', n=4, caps=(False, True))
    lump(m, (.05, .03, 2.44), .36, 'snow', 5, 2, .12, (1.15, 1.15, .7), flat=True)
    lump(m, (0, 0, .04), .68, 'snow', 7, 2, .14, (1, 1, .34), flat=True)
    return m
def snow_rock(i):
    def fn():
        m = Model(f'snow-rock-{i}', 34); C = dict(rock=(.72, .80, .94))
        with tinted(**C):
            if i == 1: lump(m, (0, 0, .42), .92, 'rock', 7, 3, .14, (1.1, .9, .85), flat=True); lump(m, (.90, -.45, .18), .42, 'rock', 6, 2, .15, flat=True)
            else: lump(m, (0, 0, .85), .80, 'rock', 6, 3, .15, (.9, .8, 1.38), (.15, .1), flat=True); lump(m, (-.72, .1, .35), .55, 'rock', 6, 2, .15, (.9, .9, 1.3), flat=True)
        if i == 1: lump(m, (.02, 0, .90), .86, 'snow', 7, 2, .08, (1.1, .92, .58), flat=True); lump(m, (.90, -.45, .46), .40, 'snow', 6, 2, .05, (1, 1, .5), flat=True)
        else: lump(m, (.14, .09, 1.62), .62, 'snow', 7, 2, .12, (.95, .88, .75), flat=True); lump(m, (-.72, .1, .82), .44, 'snow', 6, 2, .12, (1, 1, .6), flat=True)
        return m
    return fn
def ice_crystal():
    m = Model('ice-crystal', 18); lump(m, (0, 0, .05), .85, 'snow', 8, 2, .12, (1, 1, .32), flat=True)
    for x, y, r, h, tx, ty in ((0, 0, .36, 2.5, 4, 3), (.42, -.18, .26, 1.65, 12, 24), (-.42, -.10, .28, 1.8, 8, -24), (.08, .42, .24, 1.5, -24, 6), (-.08, -.48, .20, 1.05, 30, -6)):
        with m.at((x, y, 0), rx(tx) @ ry(ty)), tinted(lens=(.74, .93, 1.0)): m.loft([(0, 0, .0, r * .8), (0, 0, h * .68, r), (0, 0, h, 0)], 'lens', n=6, caps=(False, False), wrap=3)
    return m

# ---------------------------------------------------------------- autumn
RED, ORANGE, GOLD, RUST = (1, .20, .09), (1, .42, .10), (1, .70, .18), (.86, .29, .10)
def maple(i):
    def fn():
        m = Model(f'maple-{i}', 70); m.minao = .45
        if i == 1:
            trunk(m, [(0, 0, 0), (.06, 0, 1.0), (-.04, 0, 2.5)], [.42, .29, .22], roots=3); limb(m, [(0, 0, 1.6), (-1.0, .1, 2.6)], [.17, .11], 'bark', 4); limb(m, [(0, 0, 1.7), (1.0, -.1, 2.7)], [.16, .1], 'bark', 4)
            leaves(m, (((0, .1, 4.45), 1.62, (1, 1, .88), RED, 6), ((-1.32, .05, 3.35), 1.20, (1, 1, .85), ORANGE, 4), ((1.28, -.1, 3.45), 1.22, (1, 1, .85), RUST, 4), ((.05, -1.12, 3.2), 1.05, (1, 1, .8), ORANGE, 4)))
        else:
            trunk(m, [(0, 0, 0), (-.05, 0, 1.1), (.05, 0, 2.5)], [.34, .24, .18], roots=3)
            leaves(m, (((0, 0, 3.05), 1.48, (1, 1, .84), ORANGE, 6), ((.12, .05, 4.55), 1.24, (1, 1, .95), (1, .55, .12), 6), ((-.02, 0, 5.85), .84, (1, 1, 1.1), GOLD, 5)))
        return m
    return fn
def fallen_log():
    m = Model('fallen-log', 48); m.loft([(-1.65, .10, .42, .42), (.2, -.05, .40, .38), (1.6, .08, .36, .32)], 'bark', n=7, auto=True, capt='rings', wrap=2)
    m.tube([(.55, -.05, .6), (.85, -.40, 1.2)], [.15, .09], 'bark', n=5, capt='rings'); m.tube([(-.7, 0, .55), (-.95, .45, .95)], [.14, .09], 'bark', n=5, capt='rings')
    with tinted(leafgrey=(.55, .72, .22)): lump(m, (-.55, -.02, .70), .46, 'leafgrey', 6, 2, .14, (1.6, .8, .34), flat=True)
    for k, (x, y, r) in enumerate(((.2, -.42, .15), (.0, -.46, .11))): m.loft([(x, y, .0, r * .4), (x, y, .20 + .1 * (1 - k), r * .3)], 'stem', n=5, caps=(False, False)); m.loft([(x, y, .18 + .1 * (1 - k), r), (x, y, .32 + .1 * (1 - k), 0)], 'cap', n=6, caps=(False, False))
    for x, y, r, c in ((-1.0, -.72, .42, RED),):
        with tinted(leafgrey=c): lump(m, (x, y, .03), r, 'leafgrey', 5, 2, .15, (1, 1, .42), flat=True, size=.9)
    return m

# ---------------------------------------------------------------- desert
def ribbed(m, rings, n=8): m.loft(rings, 'cactus', n=n, auto=True, tiles=['cactus'] * (len(rings) - 1), wrap=n / 4, caps=(False, False))
def bloom(m, x, y, z, r, t='p_red'): m.loft([(x, y, z - .04, r * .35), (x, y, z + r * .7, r), (x, y, z + r * .55, 0)], t, n=4, caps=(False, False))
def cactus_(i):
    def fn():
        m = Model(f'cactus-{i}', 60)
        if i == 1:
            ribbed(m, [(0, 0, 0, .44), (0, 0, 2.1, .50), (0, 0, 4.05, .40), (0, 0, 4.5, 0)])
            ribbed(m, [(.30, 0, 1.55, .24), (.98, 0, 1.68, .28), (1.16, 0, 2.3, .28), (1.16, 0, 3.15, .24), (1.16, 0, 3.42, 0)], 5); ribbed(m, [(-.30, 0, 2.05, .22), (-.90, 0, 2.18, .25), (-1.05, 0, 2.7, .25), (-1.05, 0, 3.55, .21), (-1.05, 0, 3.8, 0)], 5)
            bloom(m, 0, 0, 4.44, .24); bloom(m, 1.16, 0, 3.36, .18)
        else:
            for x, y, r, h, t in ((0, .12, .66, 1.35, 'p_red'), (.80, -.28, .48, .92, 'p_yellow'), (-.66, -.42, .50, .84, None)):
                ribbed(m, [(x, y, 0, r * .72), (x, y, h * .42, r), (x, y, h * .82, r * .72), (x, y, h, 0)], 8)
                if t: bloom(m, x, y, h - .02, r * .36, t)
        return m
    return fn
def palm(i):
    def fn():
        m = Model(f'palm-{i}', 62); m.minao = .55
        P = [(0, 0, 0), (.10, 0, 1.3), (.06, 0, 3.0), (.22, 0, 4.9)] if i == 1 else [(-.5, 0, 0), (.05, 0, 1.0), (.75, .05, 2.3), (1.05, .05, 3.9)]
        m.tube(P, [.38, .25, .21, .18], 'palmbark', n=6, caps=(False, False), tiles=['palmbark'] * 3, wrap=1); m.loft([(P[0][0], 0, 0, .52), (P[0][0], 0, .30, .33)], 'palmbark', n=6, caps=(False, False))
        c = V(*P[-1]); g = [(.52, .80, .26), (.66, .90, .30)]; N = 12
        for k in range(N):                                         # two rings of broad fronds
            a = k * 2 * math.pi / N + .2; up = k % 2; L = (2.15 if up else 2.55) * m.rng.uniform(.94, 1.06)
            with tinted(frond=g[up]): blade(m, arch(c, a, L, 1.05 if up else .62, .45 if up else 1.45, 3), [.12, .42, .40, 0], 'frond', a, .42)
        for k in range(3): a = k * 2.1 + .5; m.ball(c + V(math.cos(a) * .24, math.sin(a) * .24, -.16), .19, 'l_dark', n=5, rows=1)
        return m
    return fn
def dry_bush():
    m = Model('dry-bush', 60)
    with tinted(leafgrey=(.86, .62, .30)): lump(m, (0, 0, .28), .36, 'leafgrey', 6, 2, .16, (1.1, 1, .9), flat=True, size=.9)
    for k in range(10):
        a = k * .628 + .2; L = 1.10 if k % 2 else .78
        with tinted(strands=((.95, .74, .36), (.80, .56, .28))[k % 2]): blade(m, arch((math.cos(a) * .12, math.sin(a) * .12, .05), a, L, .78, .05, 2), [.10, .18, 0], 'strands', a, .3)
    return m
def sand_rock(i):
    def fn():
        m = Model(f'sand-rock-{i}', 30)
        with tinted(strata=(1, .80, .50)):
            if i == 1: layered(m, (0, 0, 0), [(0, 1.15), (.42, 1.10), (.50, .92), (.95, .95), (1.04, .70), (1.40, .62)], 8, .16, squash=(1.15, .85)); layered(m, (1.15, -.55, 0), [(0, .50), (.34, .46), (.48, .30)], 6, .15)
            else: layered(m, (0, 0, 0), [(0, .85), (.55, .72), (.66, .56), (1.35, .60), (1.45, .78), (1.95, .72), (2.10, .48)], 7, .15, lean=(.10, 0)); layered(m, (-.95, -.25, 0), [(0, .52), (.50, .46), (.58, .36), (.95, .34)], 6, .15)
        return m
    return fn

# ---------------------------------------------------------------- savanna
def acacia(i):
    def fn():
        m = Model(f'acacia-{i}', 66); m.minao = .48; A, B, C = (.56, .74, .24), (.68, .80, .28), (.48, .66, .24)
        with tinted(deadbark=(.92, .76, .60)):
            if i == 1:
                trunk(m, [(0, 0, 0), (.12, 0, 1.0), (.0, 0, 2.0)], [.34, .24, .22], 'deadbark', 3); [limb(m, p, [.19, .14, .09], 'deadbark', 5) for p in ([(0, 0, 1.8), (-.8, .1, 3.0), (-1.3, .1, 4.2)], [(0, 0, 1.8), (.75, -.1, 3.1), (1.0, 0, 5.0)])]
            else: trunk(m, [(0, 0, 0), (.35, 0, 1.2), (.25, 0, 2.4), (.7, 0, 4.2)], [.32, .22, .19, .11], 'deadbark', 3); limb(m, [(.3, 0, 2.0), (-.6, .1, 2.9), (-1.1, .1, 3.3)], [.16, .12, .08], 'deadbark', 5)
        if i == 1: leaves(m, (((.70, .05, 5.15), 2.05, (1.12, 1.02, .21), A, 3), ((-1.45, .1, 4.30), 1.45, (1.08, 1, .22), C, 3), ((.25, -1.05, 4.45), 1.05, (1.15, 1, .24), B, 0)))
        else: leaves(m, (((.80, 0, 4.45), 2.0, (1.1, 1.05, .22), B, 3), ((-1.25, .1, 3.45), 1.30, (1.12, 1, .23), A, 3)))
        return m
    return fn
def red_rock(i):
    def fn():
        m = Model(f'red-rock-{i}', 30)
        for k, a in enumerate((((0, 0, 0), [(0, 1.05), (.55, .86), (.66, .62), (1.25, .58), (1.36, .84), (1.85, .92), (1.95, .74), (2.40, .58)], 8), ((1.05, -.50, 0), [(0, .48), (.40, .42), (.48, .32), (.80, .28)], 6)) if i == 1 else (((0, 0, 0), [(0, 1.35), (.40, 1.28), (.50, 1.08), (.90, 1.05), (1.0, .82), (1.30, .76)], 9), ((-1.15, -.70, 0), [(0, .50), (.35, .44), (.45, .30)], 6))):
            with tinted(strata=((1, .42, .22), (.92, .50, .28))[k]): layered(m, *a[:2], a[2], .15, squash=(1, 1) if i == 1 else (1.15, .85))
        return m
    return fn
def termite_mound():
    m = Model('termite-mound', 46)
    with tinted(sandrock=(1, .66, .46)):
        for x, y, r, h, l, n in ((0, 0, .72, 2.5, .10, 7), (.58, -.15, .48, 1.55, .12, 6), (-.52, .1, .50, 1.75, -.12, 6), (.05, -.55, .42, 1.05, 0, 5)):
             m.loft([(x + l * h * t, y, h * t, r * q * m.rng.uniform(.93, 1.07)) for t, q in (((0, 1.05), (.30, .74), (.55, .66), (.82, .38)) if n == 7 else ((0, 1.05), (.45, .72), (.82, .40)))] + [(x + l * h, y, h, 0)], 'sandrock', n=n, caps=(False, False))
    for x, y, z in ((.04, -.44, 1.20), (-.58, -.32, .78)): m.ball((x, y, z), (.12, .09, .15), 'void', n=4, rows=1)
    return m

# ---------------------------------------------------------------- marsh
def willow():
    m = Model('willow', 66); m.minao = .46; A, B = (.58, .76, .30), (.72, .86, .38); trunk(m, [(0, 0, 0), (.12, 0, 1.3), (0, 0, 3.6)], [.50, .36, .24], roots=3)
    leaves(m, (((0, 0, 4.45), 1.85, (1.05, 1.05, .68), A, 0), ((.1, -.05, 5.2), 1.15, (1, 1, .66), B, 4)))
    for k in range(10):                                            # curtains of leaves, hanging from the crown to above the ground
        a = k * 2 * math.pi / 10; q = m.rng.uniform(.92, 1.08); lo = (.75, 1.35, 1.0)[k % 3]; c, s = math.cos(a), math.sin(a)
        with tinted(strands=(A, B)[k % 2]): blade(m, [(c * 1.70, s * 1.70, 4.75), (c * 2.45 * q, s * 2.45 * q, 3.35), (c * 2.35 * q, s * 2.35 * q, lo)], [.58, .84, .30], 'strands', a, .26)
    return m
def mangrove():
    m = Model('mangrove', 64); m.minao = .48; G = (.36, .62, .26)
    with tinted(bark=(.92, .84, .80)):
        m.tube([(0, 0, 1.35), (.10, 0, 2.3), (-.02, 0, 3.4)], [.30, .24, .18], 'bark', n=6, caps=(True, False)); limb(m, [(.05, 0, 2.2), (.85, -.1, 3.1)], [.15, .09], 'bark', 4)
        for k in range(8): a = k * math.pi / 4 + .2; L = 1.45 if k % 2 else 1.10; c, s = math.cos(a), math.sin(a); limb(m, [(c * .08, s * .08, 1.95 if k % 2 else 1.60), (c * L * .70, s * L * .70, 1.15), (c * L, s * L, 0)], [.15, .13, .10], 'bark', 4)
    leaves(m, (((-.05, .05, 4.25), 1.48, (1.1, 1.1, .78), G, 6), ((1.10, -.15, 3.55), 1.05, (1, 1, .75), (.46, .70, .28), 4), ((-1.10, -.15, 3.55), 1.0, (1, 1, .75), (.46, .70, .28), 4)))
    return m
def reeds():
    m = Model('reeds', 60)
    for k in range(15):
        a = k * 2.4; r = .10 + .48 * ((k * .618) % 1); c, s = math.cos(a), math.sin(a); h = 1.25 + .65 * ((k * .37) % 1)
        with tinted(frond=((.50, .72, .26), (.70, .78, .32), (.40, .60, .24))[k % 3]): blade(m, [(c * r, s * r, 0), (c * r * 1.9, s * r * 1.9, h)], [.21, 0], 'frond', a, .15)
    for x, y, h, t in ((.05, .10, 2.05, 4), (-.38, -.12, 1.70, -9), (.42, -.10, 1.80, 10), (.0, -.48, 1.45, 2)):
        with m.at((x, y, 0), ry(t)): m.loft([(0, 0, 0, .040), (0, 0, h, .030)], 'grass', n=3, caps=(False, False)); m.loft([(0, 0, h - .50, .04), (0, 0, h - .40, .115), (0, 0, h - .04, 0)], 'l_dark', n=5, caps=(False, False))
    return m
def swamp_stump():
    m = Model('swamp-stump', 46)
    with tinted(bark=(.80, .78, .66)):
        ids = m.loft([(0, 0, 0, .68), (0, 0, .30, .52), (.03, 0, .95, .46)], 'bark', n=8, caps=(False, False), wrap=2); q = [.45, .05, .62, .10, -.18, .15, .50, .0]
        for k, i in enumerate(ids[-1]): m.v[i] = m.v[i] + V(0, 0, q[k])
        inn = [m.pt(m.v[i] * V(.74, .74, 1) + V(0, 0, -.03)) for i in ids[-1]]; bot = m.pt((0, 0, .55))
        for k in range(8): j = (k + 1) % 8; m.face([ids[-1][k], ids[-1][j], inn[j], inn[k]], [m.uvp('wood', *u) for u in ((0, 0), (.5, 0), (.5, .3), (0, .3))]); m.face([inn[k], inn[j], bot], [m.uvp('void', .5, .5)] * 3)
        for k in range(5): a = k * 1.257 + .2; L = 1.15 + .25 * (k % 2); m.loft([(math.cos(a) * .36, math.sin(a) * .36, .40, .20), (math.cos(a) * L, math.sin(a) * L, 0, .07)], 'bark', n=4, auto=True, caps=(False, False))
    with tinted(leafgrey=(.46, .62, .20)): lump(m, (.34, -.28, .55), .34, 'leafgrey', 6, 2, .15, (1, .8, .9), flat=True, size=.9)
    for x, y, z, r in ((-.42, -.30, .62, .20), (-.40, -.22, .90, .15)): m.loft([(x, y, z - .02, r), (x, y, z + .12, 0)], 'glowyellow', n=6)
    return m

# ---------------------------------------------------------------- jungle
def buttress(m, k, r=1.25, h=1.9, t=.11, tile='bark'):
    """A thin upright root, wide at the foot and running up into the trunk."""
    with m.at((0, 0, 0), rz(k)): m.plate([(.05, 0), (r, 0), (r * .55, h * .28), (.26, h), (.05, h)], t * 2, tile, back=tile, edge=tile)
def jungle_tree(i):
    def fn():
        m = Model(f'jungle-tree-{i}', 66); m.minao = .46; A, B, C = (.30, .66, .20), (.42, .76, .24), (.24, .55, .22)
        with tinted(bark=(.98, .90, .82)):
            m.tube([(0, 0, 0), (.06, 0, 2.2), (-.05, 0, 4.6)] if i == 1 else [(0, 0, 0), (-.08, 0, 2.0), (.10, 0, 4.0)], [.36, .27, .20], 'bark', n=6, caps=(False, False)); [buttress(m, k * 90 + (20 if i == 1 else 50), 1.25 if k % 2 else 1.0, 2.1 if k % 2 else 1.6) for k in range(4)]
            limb(m, [(0, 0, 3.4), (1.2, -.1, 4.4)] if i == 1 else [(0, 0, 2.9), (-1.1, .1, 3.9)], [.15, .09], 'bark', 4)
        if i == 1: leaves(m, (((-.1, .05, 6.35), 1.85, (1.05, 1.05, .52), B, 5), ((1.45, -.15, 5.05), 1.25, (1.05, 1, .52), A, 3), ((-1.25, .0, 5.0), 1.22, (1.05, 1, .52), C, 3), ((.05, -.95, 5.15), 1.0, (1.1, 1, .5), A, 0)))
        else:
            leaves(m, (((.1, 0, 4.75), 1.72, (1.05, 1.05, .56), A, 0), ((-1.35, .1, 4.25), 1.05, (1.05, 1, .55), C, 3)))
            for k in range(8):                                     # a star of very broad leaves on top
                a = k * math.pi / 4 + .3
                with tinted(frond=(B, (.54, .82, .28))[k % 2]): blade(m, arch((.1 + .2 * math.cos(a), .2 * math.sin(a), 5.35), a, 1.9 if k % 2 else 1.55, .75 if k % 2 else 1.1, .75, 2), [.18, .62, 0], 'frond', a, .28)
        return m
    return fn
def banana_plant():
    m = Model('banana-plant', 60)
    with tinted(strands=(.72, .80, .34)): m.loft([(0, 0, 0, .28), (0, 0, 1.55, .15)], 'strands', n=6, caps=(False, False))
    for k in range(7):
        a = k * 2 * math.pi / 7 + .3; up = k % 2
        with tinted(frond=(.50, .82, .24) if up else (.38, .70, .22)): blade(m, arch((0, 0, 1.35), a, 1.35 if up else 1.65, 1.15 if up else .75, .35 if up else .8, 3), [.10, .40, .42, 0], 'frond', a, .32)
    for k in range(3): a = k * 2.09; m.loft([(.30 + math.cos(a) * .05, -.34 + math.sin(a) * .05, 1.02, .04), (.30 + math.cos(a) * .16, -.34 + math.sin(a) * .16, 1.16, .07), (.30 + math.cos(a) * .15, -.34 + math.sin(a) * .15, 1.36, 0)], 'p_yellow', n=3, caps=(False, False))
    m.tube([(.05, -.06, 1.5), (.30, -.34, .92)], [.05, .09], 'l_dark', n=4, caps=(True, False))
    return m
def fern():
    m = Model('fern', 60)
    for k in range(9):
        a = k * 2 * math.pi / 9 + .1; up = k % 2
        with tinted(frond=(.44, .80, .24) if up else (.28, .62, .20)): blade(m, arch((math.cos(a) * .05, math.sin(a) * .05, .02), a, .72 if up else 1.08, .95 if up else .62, .0 if up else .06, 3), [.06, .22, .18, 0], 'frond', a, .35)
    return m

# ---------------------------------------------------------------- ashland
def ash_tree(i):
    def fn():
        m = Model(f'ash-tree-{i}', 46); t = lambda p, r, n=6: m.tube(p, r, 'charbark', n=n, caps=(False, False), tiles=['charbark'] * (len(p) - 1), wrap=1)
        if i == 1:
            t([(0, 0, 0), (.15, 0, 1.2), (-.10, .05, 2.5), (.18, 0, 3.9), (.05, -.1, 5.4)], [.48, .36, .29, .18, 0], 7); B = ([(.02, .02, 1.8), (1.0, -.15, 2.6), (1.45, -.1, 3.7), (1.35, .05, 4.4)], [(-.05, .05, 2.3), (-1.0, .2, 3.0), (-1.8, .15, 3.3), (-2.05, .1, 4.0)], [(.1, 0, 3.2), (.15, -.85, 3.9), (.4, -1.1, 4.7)], [(.1, 0, 3.0), (-.1, .8, 3.7), (.05, 1.1, 4.5)])
        else:
            t([(0, 0, 0), (-.18, 0, 1.0), (.0, 0, 2.0)], [.52, .40, .36], 7); B = ([(-.02, 0, 1.8), (-.75, .05, 3.0), (-.65, 0, 4.1), (-1.05, .1, 5.2)], [(.02, 0, 1.8), (.80, 0, 2.8), (1.45, -.1, 3.3), (1.75, 0, 4.3)], [(-.7, .05, 2.9), (-1.45, -.2, 3.4), (-1.85, -.25, 4.0)], [(.75, 0, 2.7), (.7, -.7, 3.5), (.95, -.85, 4.2)], [(.1, .1, 1.8), (.2, .8, 2.7), (.05, 1.0, 3.6)])
        for p in B: t(p, [.26, .18, .11, 0] if len(p) == 4 else [.19, .12, 0], 5)
        for k in range(4): a = k * 1.57 + .5; m.loft([(math.cos(a) * .24, math.sin(a) * .24, .45, .20), (math.cos(a) * .88, math.sin(a) * .88, 0, .09)], 'charbark', n=4, auto=True, caps=(False, False))
        return m
    return fn
def basalt(i):
    def fn():
        m = Model(f'basalt-{i}', 20); r = .36; dx, dy = r * 1.76, r * 1.53
        H = {(0, 0): 2.6, (1, 0): 2.1, (-1, 0): 1.75, (0, 1): 2.25, (-1, 1): 1.5, (0, -1): 1.35, (1, -1): .95, (-1, -1): .6} if i == 1 else {(0, 0): 1.15, (1, 0): 1.45, (-1, 0): .75, (0, 1): 1.6, (1, 1): .95, (0, -1): .55, (1, -1): .85, (2, 0): .6}
        for (a, b), h in H.items():
            x, y = a * dx + (dx / 2 if b % 2 else 0), b * dy; c = m.rng.uniform(.38, .50)
            with tinted(rock=(c, c, c * 1.12)): ids = m.loft([(x, y, 0, r), (x, y, h, r)], 'rock', n=6, phase=math.pi / 6, caps=(False, False), wrap=1.5)
            with tinted(rock=(.58, .58, .66)): m.face(ids[-1], [m.uvp('rock', .5 + .45 * math.cos(k * 1.047), .5 + .45 * math.sin(k * 1.047)) for k in range(6)])
        return m
    return fn
def ash_vent():
    m = Model('ash-vent', 40); n = 8; g = m.rng; w = [g.uniform(.86, 1.14) for _ in range(n)]; R = []
    for z, r in ((0, 1.65), (.42, 1.15), (.95, .74), (1.12, .58), (.72, .40)): R.append([m.pt((math.cos(k * 2 * math.pi / n) * r * w[k], math.sin(k * 2 * math.pi / n) * r * w[k], z * (1 if z < .9 else g.uniform(.92, 1.10)))) for k in range(n)])
    c = m.pt((0, 0, .70))
    for i in range(4):
        for k in range(n):
            j = (k + 1) % n; tile = ('charbark', 'rock', 'rock', 'fire')[i]
            with tinted(rock=(.50, .46, .50)): m.face([R[i][k], R[i][j], R[i + 1][j], R[i + 1][k]], [m.uvp(tile, *u) for u in (((0, 0), (.5, 0), (.5, .5), (0, .5)) if tile != 'fire' else ((0, .1), (1, .1), (1, .5), (0, .5)))])
    for k in range(n): m.face([R[4][k], R[4][(k + 1) % n], c], [m.uvp('fire', *u) for u in ((.2, .7), (.8, .7), (.5, 1))])
    for k in (1, 5, 7): m.tube([m.v[R[i][k]] + V(0, 0, .02) for i in (3, 2, 1, 0)], [.10, .15, .13, .06], 'fire', n=3, caps=(False, False))      # glowing streams that follow the edges of the cone
    for x, y, r in ((1.35, -.95, .34),):
        with tinted(rock=(.46, .44, .48)): lump(m, (x, y, .08), r, 'rock', 5, 2, .15, flat=True)
    return m

# ---------------------------------------------------------------- the refugee camp
def cloth_quad(m, P, tile, two=True): m.sheet(P, tile); two and m.sheet([P[1], P[0], P[3], P[2]], 'canvas')
def camp_tent_1():
    """A ridge tent, patched, with its front open."""
    m = Model('camp-tent-1', 40); w, L, h = 1.35, 1.45, 1.95; rows = ((w + .12, .02), (w * .55, h * .62 - .06), (0, h))
    for s in (-1, 1):
        for (a, z0), (b, z1), t in zip(rows, rows[1:], ('c_linen', 'canvas')):
            P = [V(s * a, -L, z0), V(s * a, L, z0), V(s * b, L, z1), V(s * b, -L, z1)]; P = P if s > 0 else [P[1], P[0], P[3], P[2]]; m.sheet(P, t); m.sheet([P[1], P[0], P[3], P[2]], 'l_tan')
        m.sheet([V(*p) for p in (((1.13, -.55, .62), (1.13, .15, .62), (.84, .15, 1.10), (.84, -.55, 1.10)) if s > 0 else ((-1.06, .75, .78), (-1.06, .1, .78), (-.84, .1, 1.12), (-.84, .75, 1.12)))], 'c_green' if s > 0 else 'c_red')
        m.beam((s * .30, -L - .02, 0), (0, -L - .02, h + .22), .075); m.beam((s * (w + .12), -L * .8, .05), (s * (w + .55), -L * .8, .0), .05); m.beam((s * (w + .12), L * .8, .05), (s * (w + .55), L * .8, .0), .05)
        m.sheet([(s * .98, -L - .10, .02), (s * .98 + .42, -L - .02, .02), (s * .10 + .05, -L - .02, h * .92), (s * .10 - .05, -L - .02, h * .92)] if s > 0 else [(-1.40, -L - .02, .02), (-.98, -L - .10, .02), (-.05, -L - .02, h * .92), (-.15, -L - .02, h * .92)], 'canvas')
    m.sheet([(w, L - .03, 0), (-w, L - .03, 0), (-w * .55, L - .03, h * .60), (w * .55, L - .03, h * .60)], 'canvas', two=True); [m.face([m.pt(p) for p in ((w * .55, L - .03, h * .60), (-w * .55, L - .03, h * .60), (0, L - .03, h * .98))][::k], [m.uvp('canvas', *u) for u in ((0, 0), (1, 0), (.5, 1))][::k]) for k in (1, -1)]
    m.beam((0, -L - .22, h + .02), (0, L + .12, h + .02), .08); m.beam((0, L, 0), (0, L, h), .08); m.box((1.2, 1.9, .05), 'c_green', (0, -.3, .03), faces='xXyYZ'); m.box((.62, .34, .14), 'c_linen', (-.15, .5, .12), faces='xXyYZ')
    return m
def camp_tent_2():
    """A round tent with a striped roof and a flag."""
    m = Model('camp-tent-2', 30); n = 10; R = [[m.pt((math.cos(a) * r, math.sin(a) * r, z)) for a in (2 * math.pi * k / n - math.pi / 2 - math.pi / n for k in range(n))] for r, z in ((1.50, 0), (1.42, 1.02), (1.68, .92), (.70, 1.90))]; top = m.pt((0, 0, 2.65))
    for k in range(n):
        j = (k + 1) % n; t = 'c_green' if k % 2 else 'canvas'
        m.face([R[0][k], R[0][j], R[1][j], R[1][k]], [m.uvp('l_dark' if k == 0 else 'canvas' if k % 2 else 'c_linen', *u) for u in ((0, 0), (1, 0), (1, 1), (0, 1))]); m.face([R[2][k], R[2][j], R[3][j], R[3][k]], [m.uvp(t, *u) for u in ((0, 0), (1, 0), (.8, .6), (.2, .6))]); m.face([R[3][k], R[3][j], top], [m.uvp(t, *u) for u in ((.2, .6), (.8, .6), (.5, 1))])
    for s in (-1, 1): m.sheet([(s * .46 - .14, -1.56, 0), (s * .46 + .14, -1.56, 0), (s * .36 + .12, -1.50, .98), (s * .36 - .12, -1.50, .98)], 'canvas', two=True)
    m.beam((0, 0, 2.5), (0, 0, 3.25), .07); blade(m, [(.03, 0, 3.05), (.45, -.08, 3.02), (.85, .03, 2.98)], [.19, .17, .03], 'c_red', math.pi / 2, 0)
    for k in range(5): a = k * 1.257 + .35; m.beam((math.cos(a) * 1.62, math.sin(a) * 1.62, .92), (math.cos(a) * 2.05, math.sin(a) * 2.05, 0), .04, caps=False)
    crate(m, 1.35, -1.25, s=.42, turn=18)
    return m
def camp_well():
    m = Model('camp-well', 40); m.loft([(0, 0, 0, .92), (0, 0, .78, .84)], 'stone', n=10, caps=(False, False)); m.loft([(0, 0, .74, .94), (0, 0, .90, .92), (0, 0, .90, .62), (0, 0, .55, .60)], 'rock', n=10, caps=(False, True), capt='water')
    for s in (-1, 1): post(m, s * .78, 0, 0, 2.25, .15)
    m.beam((-.9, 0, 1.72), (.9, 0, 1.72), .15, tile='wood'); m.tube([(.9, 0, 1.72), (1.05, 0, 1.72), (1.05, -.25, 1.60), (1.2, -.25, 1.60)], .04, 'irondark', n=4); m.gable(0, 0, 2.20, 1.55, 1.25, .62, 'shingle', over=.20, thick=.09, sag=.04, rows=1)
    m.tube([(.05, 0, 1.68), (.05, 0, 1.25)], .03, 'rope', n=4); m.loft([(.05, 0, .96, .13), (.05, 0, 1.26, .18)], 'staves', n=6, capt='water'); m.loft([(-.85, -.85, 0, .17), (-.85, -.85, .34, .22)], 'staves', n=7, capt='water'); lump(m, (.85, -.62, .05), .24, 'mossrock', 5, 2, .14, flat=True)
    return m
def camp_cart():
    """A hand cart with a family's whole household on it."""
    m = Model('camp-cart', 42); m.box((1.25, 2.1, .12), 'planks', (0, .15, .78), full=True)
    for s in (-1, 1): m.box((.08, 2.1, .36), 'planks', (s * .62, .15, 1.0), faces='xXyYZ'); m.beam((s * .42, -.8, .78), (s * .38, -2.05, .60), .09); m.loft([(s * .70, .25, .60, .60), (s * .84, .25, .60, .60)], 'irondark', n=12, auto=True, capt='wheel'); m.beam((s * .45, -.85, .75), (s * .45, -.95, 0), .08)
    m.beam((-.42, -1.98, .61), (.42, -1.98, .61), .08); m.box((1.25, .08, .36), 'planks', (0, 1.18, 1.0), faces='xXyYZ'); m.beam((-.9, .25, .60), (.9, .25, .60), .10)
    crate(m, -.25, .75, .84, .62, 8); sack(m, .33, .72, .84, .26); sack(m, .25, .15, .84, .24); barrel(m, -.28, .02, .84, .24, .58); m.loft([(-.55, -.55, 1.0, .17), (.55, -.55, 1.0, .17)], 'c_red', n=7, auto=True, capt='c_linen'); m.loft([(-.40, .72, 1.58, .14), (.15, .78, 1.58, .14)], 'c_green', n=6, auto=True, capt='c_linen')
    return m
def camp_fence():
    """4 m of rough paling along X. The rails run to x = -2 and +2 exactly, so copies join."""
    m = Model('camp-fence', 40); g = m.rng
    for z, t in ((.42, .0), (.86, .0)): m.box((4.0, .09, .13), 'beam', (0, .0, z), full=True)
    for k in range(4): x = -1.5 + k; r = .10; m.loft([(x, .02, 0, r * 1.05), (x + g.uniform(-.03, .03), .02, 1.12 + .12 * (k % 2), r)], 'bark', n=6, capt='rings')
    for k in range(8):
        x = -1.75 + k * .5; h = g.uniform(.82, 1.06); w = .15; a = g.uniform(-3, 3)
        with m.at((x, -.075, 0), ry(a)): m.plate([(-w, 0.03), (w, 0.03), (w, h), (0, h + .14), (-w, h)], .05, 'wood', edge='wood')
    return m

BIOMES = {'snow-pine-1': snow_pine(1), 'snow-pine-2': snow_pine(2), 'snow-tree': snow_tree, 'snow-rock-1': snow_rock(1), 'snow-rock-2': snow_rock(2), 'ice-crystal': ice_crystal,
          'maple-1': maple(1), 'maple-2': maple(2), 'fallen-log': fallen_log,
          'cactus-1': cactus_(1), 'cactus-2': cactus_(2), 'palm-1': palm(1), 'palm-2': palm(2), 'dry-bush': dry_bush, 'sand-rock-1': sand_rock(1), 'sand-rock-2': sand_rock(2),
          'acacia-1': acacia(1), 'acacia-2': acacia(2), 'red-rock-1': red_rock(1), 'red-rock-2': red_rock(2), 'termite-mound': termite_mound,
          'willow': willow, 'mangrove': mangrove, 'reeds': reeds, 'swamp-stump': swamp_stump,
          'jungle-tree-1': jungle_tree(1), 'jungle-tree-2': jungle_tree(2), 'banana-plant': banana_plant, 'fern': fern,
          'ash-tree-1': ash_tree(1), 'ash-tree-2': ash_tree(2), 'basalt-1': basalt(1), 'basalt-2': basalt(2), 'ash-vent': ash_vent}
CAMP = {'camp-tent-1': camp_tent_1, 'camp-tent-2': camp_tent_2, 'camp-well': camp_well, 'camp-cart': camp_cart, 'camp-fence': camp_fence}
