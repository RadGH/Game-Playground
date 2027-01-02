"""Pack `fen`: act 2 outdoors: a drowned land under pale mist. Ids start with fen-. Fronts look south (-y).
Ground pieces stand at z = 0 on the ground the game gives them. Pieces that belong to the WATER (level = 'water' in the manifest) are made for a world where the water lies at z = -0.25:
place them at z = 0 and they float or stand in the bed. The plank road (boardwalk, bridge) runs along x, deck top exactly z = 0.35."""
from fen_kit import *
TREE = dict(minao=.55)
def grow(m, q=.55): m.minao = q; return m
def water(m, **k): m.sunk = True; m.soft = k.pop('soft', .9); return info(m, level='water', **k)

# ---------------------------------------------------------------- trees
def willow(k):
    """Pollard willows: a fat hollow trunk cut off at head height every few winters, a knot of boughs on top, silver leaves that hang in curtains."""
    def fn():
        m = grow(Model(f'willow-{k}', 60)); g = np.random.default_rng(60 + k); H, r, R, top, nb, lean = {1: (3.3, .68, 2.9, 3.6, 8, (.35, .1)), 2: (4.3, .72, 3.5, 4.4, 9, (-.5, .2)), 3: (2.6, .58, 2.5, 2.9, 7, (.9, -.2)), 4: (5.2, .80, 3.9, 5.0, 9, (.2, -.3))}[k]; leaf = 'leaf_willow' if k != 3 else 'leaf_willow2'
        P = [V(lean[0] * t ** 1.5 + math.sin(t * 5 + k) * .10, lean[1] * t ** 1.5, H * t - .02) for t in (0, .2, .55, .85, 1)]; trunk(m, P, [r * q for q in (1.15, .90, .80, .92, 1.12)], 'barkmoss' if k % 2 else 'bark', 6, 9, 2.1, .8); h = P[-1]; lump(m, h + V(0, 0, -.05), r * 1.28, 'bark', 9, 2, .2, (1, 1, .62), flat=False)
        m.ball((P[1][0] + .05, P[1][1] - r * .80, H * .40), (.17, .12, .42), 'void', n=7, rows=2)                                         # the hollow
        E = []
        for i in range(nb): a = TAU * i / nb + g.uniform(-.2, .2); c, s = math.cos(a), math.sin(a); q = g.uniform(.72, 1.08); t = top * g.uniform(.62, 1.0) * (.72 if i % 3 == 0 else .9); p = [h + V(c * r * .6, s * r * .6, .15), h + V(c * R * .26 * q, s * R * .26 * q, t * .58), h + V(c * R * .62 * q, s * R * .62 * q, t * .82)]; m.tube(p, [r * .30, r * .20, r * .06], 'bark', n=4, caps=(False, False)); E.append((a, p[1], p[2], q))
        cz = h + V(0, 0, top * .66); q = 1.04
        with tinted(**{leaf: (q, q, q)}): lump(m, cz, R * .44, leaf, 8, 2, .28, (1, 1, .85), flat=False, size=1.5)
        for a, p, e, z in E:
            c, s = math.cos(a), math.sin(a); b = g.uniform(.84, 1.06)
            with tinted(**{leaf: (b, b, b * .98)}): lump(m, e + V(0, 0, .05), R * .27 * z, leaf, 6, 1, .3, (1.2, 1.1, .75), flat=False, size=1.4)
            for da, w, l, out in ((-.27, .80, 1.0, .74), (.05, .72, .74, 1.10), (.30, .84, .92, .90), (.12, .9, .45, .45)):
                L = min((e[2] - .5) * .98, top * 1.08) * l * g.uniform(.80, 1.05); d = V(math.cos(a + da), math.sin(a + da), 0); f = g.uniform(.78, 1.10)
                with tinted(**{leaf: (f, f, f * .97)}): drape(m, h + V(math.cos(a + da), math.sin(a + da), 0) * R * .52 * z * out + V(0, 0, e[2] - h[2] + R * .20 if out > .5 else min(e[2] - h[2] + R * .52, top * .66 + R * .22)), d, L, w * R / 3, leaf, .30, 2, .10, 2, .55)
        for _ in range(2): a = g.uniform(0, TAU); blades(m, (math.cos(a) * r * 1.8, math.sin(a) * r * 1.8), .2, .5, 3, 'sedge', .035)
        return info(m, footprint=[round(r * 2.3, 2)] * 2)
    return fn
def alder(k):
    """Slim alders, two or three stems from one foot, dark leaves."""
    def fn():
        m = grow(Model(f'alder-{k}', 60)); g = np.random.default_rng(80 + k); S = {1: [((0, 0), 7.2, .24, (.3, .1)), ((.35, .12), 5.6, .17, (1.2, .5))], 2: [((0, 0), 8.6, .27, (-.3, .2)), ((-.34, .1), 6.9, .19, (-1.4, -.2)), ((.2, -.25), 5.4, .15, (1.0, -.9))], 3: [((0, 0), 5.8, .22, (.9, -.2))]}[k]
        for (x, y), H, r, l in S:
            P = [V(x + l[0] * t ** 1.5 + math.sin(t * 6 + x * 9) * .07, y + l[1] * t ** 1.5, H * t - .02) for t in (0, .18, .5, .8, 1)]; trunk(m, P, [r * q for q in (1.2, .95, .72, .42, .12)], 'alderbark', 4, 6, 2.1, .4); f = lambda t: V(*[np.interp(t, (0, .18, .5, .8, 1), [q[j] for q in P]) for j in range(3)])
            n = 6 if r > .2 else 4
            for i in range(n):
                t = .40 + .58 * i / (n - 1); a = i * 2.4 + k; p = f(t); o = (1.25 - .85 * t) * H * .22; e = p + V(math.cos(a) * o, math.sin(a) * o, o * .45); m.tube([p, (p + e) / 2 + V(0, 0, -.05), e], [r * .36, r * .24, r * .1], 'alderbark', n=3, caps=(False, False)) if i < n - 1 else None; R = H * (.165 - .055 * t) * g.uniform(.9, 1.15); b = .80 + .26 * t
                with tinted(leaf_alder=(b, b, b * .96)): lump(m, e if i < n - 1 else p, R, 'leaf_alder', 7, 2, .28, (1.15, 1.05, .78), flat=False, tufts=7, leaf=.55, droop=.35, size=1.4)
        for a in (.6, 2.9, 4.6): blades(m, (math.cos(a) * .5, math.sin(a) * .5), .15, .4, 3, 'sedge', .03)
        return info(m, footprint=[.6 + .25 * (len(S) > 1), .6])
    return fn
def deadtree(k):
    """Drowned oaks: silver, bare, hung with moss."""
    def fn():
        m = grow(Model(f'dead-tree-{k}', 60)); g = np.random.default_rng(21 + k); tips = []; H, r, l = ((5.0, .52, (.5, .2)), (3.4, .46, (-1.3, .2)))[k - 1]; P = [V(l[0] * t ** 1.5 + math.sin(t * 5) * .14, l[1] * t, H * t - .02) for t in (0, .16, .42, .72, 1)]; trunk(m, P, [r * q for q in (1.15, .90, .74, .62, .44)], 'deadbark', 6, 8, 2.3, .8)
        for i in range(5): a = TAU * i / 5 + g.uniform(-.3, .3); t = (.55, .72, .9, 1, 1)[i]; p = V(*[np.interp(t, (0, .16, .42, .72, 1), [q[j] for q in P]) for j in range(3)]); branchy(m, p, V(math.cos(a), math.sin(a), .65), (2.3, 2.0)[k - 1] * g.uniform(.85, 1.15), r * .44, 2, 'deadbark', g, .05, tips)
        tips.sort(key=lambda p: -math.hypot(p[0], p[1]))
        for i, p in enumerate(tips[:16]): d = V(p[0], p[1], 0) if i % 2 else V(-p[1], p[0], 0); L = min(p[2] * .55, g.uniform(.8, 1.9)); b = g.uniform(.8, 1.1); M = tinted(hangmoss=(b, b, b)); M.__enter__(); drape(m, p + V(0, 0, .06), d, L, g.uniform(.35, .6), 'hangmoss', .06, 2, .02, 2, .15); M.__exit__()
        mosspads(m, [(P[2][0], P[2][1] - r * .4, P[2][2])], .3); boulder(m, (r * 1.7, -r * 1.2, 0), .2, n=6, rows=2); return info(m, footprint=[round(r * 2.3, 2)] * 2)
    return fn

# ---------------------------------------------------------------- plants
def reeds(k):
    def fn():
        m = grow(Model(f'reeds-{k}', 60), .5); R, h, n, t = ((.75, 2.0, 34, 'reed'), (.55, 1.6, 27, 'reed'), (.95, 2.25, 34, 'reed'), (.65, 1.9, 31, 'reeddry'))[k - 1]; reedblades(m, R, h, n, t, .046, .20, 5)
        m.sunk = True; return info(m, solid=False, footprint=[round(R * 1.6, 1)] * 2)
    return fn
def bulrush(k):
    def fn():
        m = grow(Model(f'bulrush-{k}', 60), .5); n, c, R = ((13, 4, .6), (11, 4, .38))[k - 1]; blades(m, (0, 0), R * 1.5, 1.45, n, 'sedge', .045, .34)
        for i in range(c): a = i * 2.4; q = R * .5 * math.sqrt((i + .5) / c) * 1.6; x, y = math.cos(a) * q, math.sin(a) * q; H = m.rng.uniform(1.45, 1.95); m.tube([(x * .7, y * .7, 0), (x, y, H)], .012, 'sedge', n=3, caps=(False, False)); m.loft([(x, y, H - .02, .03), (x, y, H + .04, .05), (x, y, H + .24, .05), (x, y, H + .29, .012), (x, y, H + .42, 0)], 'bulrush', n=5, caps=(False, False))
        m.sunk = True; return info(m, solid=False, footprint=[R * 1.8, R * 1.8])
    return fn
def lily(k):
    def fn():
        m = Model(f'lily-{k}', 60); g = np.random.default_rng(5 + k); L = {1: [(0, 0, .40), (.62, .22, .30), (-.50, .40, .34), (.18, -.62, .27), (-.48, -.38, .22)], 2: [(0, 0, .34), (.52, -.22, .27), (-.20, .50, .24)], 3: [(0, 0, .30), (-.52, .10, .36), (.35, .48, .28), (.56, -.30, .22), (-.15, -.55, .30)]}[k]; z = WATER + .015
        for i, (x, y, r) in enumerate(L):
            a = g.uniform(0, TAU); n = 8; c = m.pt((x, y, z + .012 + i * .007)); w = .30; A = [a + w + (TAU - 2 * w) * j / n for j in range(n + 1)]; P = [m.pt((x + math.cos(q) * r, y + math.sin(q) * r, z + .018 + i * .007 + .016 * (j % 2))) for j, q in enumerate(A)]; b = g.uniform(.82, 1.12); M = tinted(lilypad=(b, b, b)); M.__enter__(); [m.face([c, P[j], P[j + 1]], [m.uvp('lilypad', *q) for q in ((.5, .5), (.5 + math.cos(A[j]) * .47, .5 + math.sin(A[j]) * .47), (.5 + math.cos(A[j + 1]) * .47, .5 + math.sin(A[j + 1]) * .47))]) for j in range(n)]; M.__exit__()
        for fx, fy, s in {1: [(.30, -.16, 1.)], 2: [], 3: [(-.22, .36, 1.1)]}[k]:
            for ring, (r, h, n) in enumerate(((.17, .07, 6), (.10, .13, 5))):
                for j in range(n): a = j * TAU / n + ring * .5; p = V(fx, fy, z + .03); d = V(math.cos(a), math.sin(a), 0); x = V(-d[1], d[0], 0) * r * .42 * s; I = [m.pt(p), m.pt(p + d * r * .6 * s - x + V(0, 0, h * .6 * s)), m.pt(p + d * r * s + V(0, 0, h * s)), m.pt(p + d * r * .6 * s + x + V(0, 0, h * .6 * s))]; u = [m.uvp('petal', *q) for q in ((.5, 0), (0, .5), (.5, 1), (1, .5))]; m.face(I[::-1], u[::-1]); m.face([m.back(q) for q in I], u)
            m.ball((fx, fy, z + .08), .035 * s, 'gold', n=5, rows=1)
        m.bare = True; m.sunk = True; return info(m, solid=False, footprint=[1.2, 1.2], level='water')
    return fn
def fern(k):
    def fn():
        m = grow(Model(f'fern-{k}', 60)); n, L = ((14, 1.05), (10, .72))[k - 1]
        for i in range(n):
            a = TAU * i / n + m.rng.uniform(-.2, .2); l = L * m.rng.uniform(.75, 1.1); d = V(math.cos(a), math.sin(a), 0); x = V(-d[1], d[0], 0) * l * .125; h = l * m.rng.uniform(.35, .85); P = [V(0, 0, .02) + d * .04, d * l * .42 + V(0, 0, h), d * l * .95 + V(0, 0, h * .55)]; I = [m.pt(P[0] - x * .2), m.pt(P[0] + x * .2), m.pt(P[1] + x), m.pt(P[1] - x), m.pt(P[2])]; B = [m.back(j) for j in I]; u = [(.35, 0), (.65, 0), (1, .5), (0, .5), (.5, 1)]
            for f in ((0, 1, 2, 3), (3, 2, 4)): U = [m.uvp('frond', *u[q]) for q in f]; m.face([I[q] for q in f], U); m.face([B[q] for q in f][::-1], U[::-1])
        return info(m, solid=False, footprint=[L * 1.2, L * 1.2])
    return fn
def tuft(k):
    def fn(): m = grow(Model(f'sedge-tuft-{k}', 60)); blades(m, (0, 0), (.42, .30, .36)[k - 1], (.75, .5, .62)[k - 1], (19, 15, 18)[k - 1], ('sedge', 'sedge', 'drygrass')[k - 1], .042, .6); m.sunk = True; return info(m, solid=False, footprint=[.8, .8])
    return fn
def mushrooms():
    m = Model('mushrooms', 60); g = m.rng; m.loft([(0, .12, -.02, .30), (.0, .12, .16, .27), (.03, .12, .24, .25)], 'barkmoss', n=8, capt='rings')
    for x, y, z, h, r in ((-.05, .10, .22, .22, .13), (.14, .18, .22, .14, .09), (-.17, .22, .22, .11, .07), (.32, -.14, 0, .20, .11), (-.34, -.10, 0, .15, .09), (-.20, -.26, 0, .10, .06), (.14, -.30, 0, .09, .055)): t = V(x + g.uniform(-.02, .02), y - .01, z + h); m.tube([(x, y, z), (x, y, z + h * .5), t], [r * .34, r * .24, r * .26], 'stem', n=5, caps=(False, False)); lump(m, t + V(0, 0, r * .12), r, 'cap', 8, 2, .04, (1, 1, .62), flat=False, size=.3)
    mosspads(m, [(.22, .10, .02), (-.25, .05, .02)], .14); return info(m, solid=False, footprint=[.8, .7])

# ---------------------------------------------------------------- dead wood, stones
def fallen(k):
    def fn():
        m = Model(f'log-{k}', 55); g = m.rng
        if k == 1:
            m.loft([(-1.75, .0, .32, .36), (-1.0, .04, .30, .33), (.2, -.04, .28, .30), (1.3, .05, .26, .26), (1.85, .02, .25, .24)], 'barkmoss', n=9, auto=True, caps=(False, True), capt='rings'); m.loft([(-1.74, 0, .32, .36), (-1.74, 0, .32, .27), (-1.2, .03, .31, .24)], 'rings', n=9, auto=True, caps=(False, True), capt='void', tiles=['ropewood', 'void'])
            for p, q, r in (((.5, .0, .45), (.72, .35, 1.0), .09), ((-.4, -.1, .45), (-.55, -.55, .78), .07), ((1.2, .1, .4), (1.5, .6, .5), .06)): m.tube([p, q], [r, r * .7], 'bark', n=5, caps=(False, True), capt='rings')
            mosspads(m, [(-.9, .0, .58), (.1, -.05, .53), (.9, .05, .48)], .26); [lump(m, (x, -.30, z), .09, 'cap', 6, 1, .1, (1.2, .8, .4), flat=False, size=.3) for x, z in ((-.2, .34), (.05, .42), (-.32, .46))]; [blades(m, (x, y), .15, .35, 4, 'sedge', .03) for x, y in ((-1.3, .45), (.3, -.42), (1.6, -.3))]; return info(m, footprint=[3.6, .8])
        with m.at((-.55, 0, 0), rz(12)): m.loft([(-.75, 0, .24, .27), (.1, .02, .23, .25), (.62, 0, .22, .23)], 'bark', n=8, auto=True, capt='rings')
        with m.at((.72, -.12, 0), rz(-24)): m.loft([(-.45, 0, .20, .22), (.5, 0, .18, .19)], 'barkmoss', n=8, auto=True, capt='rings')
        mosspads(m, [(-.8, .0, .44), (.7, -.1, .36)], .2); boulder(m, (.05, .35, 0), .17, n=6, rows=2); blades(m, (.1, -.35), .2, .35, 6, 'sedge', .03); return info(m, footprint=[2.3, .9])
    return fn
def boulder_(k):
    def fn():
        m = Model(f'boulder-{k}', 50); L = {1: [(0, 0, .95, (1.1, .9, .85), 'mossrock'), (1.0, -.35, .42, (1, 1, .8), 'rock'), (-.95, -.30, .32, (1.1, 1, .7), 'mossrock')], 2: [(0, 0, .62, (1, 1, .9), 'mossrock'), (.60, .22, .32, (1, 1, .8), 'rock')], 3: [(0, 0, .75, (1.5, .9, .55), 'mossrock'), (.85, .35, .5, (1, .9, .9), 'mossrock')], 4: [(0, 0, .36, (1.1, 1, .8), 'rock'), (.42, -.12, .22, (1, 1, .8), 'mossrock'), (-.32, -.22, .18, (1, 1, .7), 'rock')]}[k]
        for x, y, r, s, t in L: boulder(m, (x, y, 0), r, t, s, 9 if r > .5 else 7, rows=3 if r > .3 else 2)
        if k < 4: mosspads(m, [(-.1, .05, (1.02, .74, .52)[k - 1])], (.42, .28, .36)[k - 1]); blades(m, ((1.0, .6, .9)[k - 1], .3), .2, .45, 6, 'sedge', .035)
        return info(m, footprint=[(2.1, 1.3, 2.2, .8)[k - 1], (1.7, 1.2, 1.3, .7)[k - 1]])
    return fn
def stump():
    m = Model('stump', 55); trunk(m, [(0, 0, -.02), (0, 0, .30), (.02, .02, .62)], [.50, .40, .38], 'barkmoss', 6, 9, 2.0, .36); m.loft([(.02, .02, .61, .38), (.02, .02, .64, .30)], 'ropewood', n=9, capt='rings'); m.loft([(-.24, .2, .55, .12), (-.27, .24, .95, .06), (-.24, .22, 1.12, 0)], 'bark', n=5, caps=(False, False)); mosspads(m, [(.18, -.12, .62)], .16); [lump(m, (x, y, z), .08, 'cap', 6, 1, .1, (1.2, 1, .45), flat=False, size=.3) for x, y, z in ((.40, -.12, .25), (.36, -.24, .36))]; blades(m, (-.5, -.4), .2, .35, 6, 'sedge', .03); return info(m, footprint=[1.0, 1.0])

# ---------------------------------------------------------------- plank road
def road(m, x0=-2, x1=2, skip=(), n=15, posts=(-1, 1), y=1.5, moss=.12, beams=True):
    planks(m, x0, x1, -y, y, DECK, n, 'woodgrey', moss=moss, skip=skip)
    if beams: [m.beam((x0, s * y * .74, DECK - .17), (x1, s * y * .74, DECK - .17), .16, .20, caps=False) for s in (-1, 1)]
    for x in posts: [pile(m, x, s * (y * .74 + .17), DECK - .075, cap=False) for s in (-1, 1)]; m.beam((x + .16, -y * .96, DECK - .33), (x + .16, y * .96, DECK - .33), .12, .14, 'woodgrey')
def deckinfo(m, size=(4, 3), **k): m.sunk = True; m.soft = .5; return info(m, solid=False, footprint=list(size), deck=DECK, cell=dict(on='tile', size=list(size)), level='water', **k)
def boardwalk(kind):
    def fn():
        m = Model('boardwalk-' + kind, 40)
        if kind == 'whole': road(m); pile(m, -1, -1.60, .62, r=.10); pile(m, 1, 1.60, .56, r=.10); coil(m, -1, -1.60, .44, .11, 2); return deckinfo(m)
        if kind == 'broken':
            road(m, skip=(5, 6, 8, 9), moss=.35, beams=False); [m.beam((-2, s * 1.11, .18), (2 if s < 0 else .0, s * 1.11, .18), .16, .20, caps=s > 0) for s in (-1, 1)]; m.beam((.55, 1.11, .18), (2, 1.11, .18), .16, .20)
            with m.at((-.42, .75, .20), rx(-32) @ rz(8)): m.block((.25, 1.5, .07), 'boardsmoss', (0, 0, -.05), .012)
            with m.at((.35, -.55, .02), rx(40) @ rz(-14)): m.block((.25, 1.7, .07), 'woodgrey', (0, 0, -.03), .012)
            with m.at((.12, -1.0, .28), rx(5) @ rz(4)): m.block((.26, .95, .07), 'woodgrey', (0, 0, 0), .012)
            with m.at((.9, -2.0, -.24), rz(64) @ rx(3)): m.block((.25, 1.6, .06), 'boardsmoss', (0, 0, 0), .012)
            return deckinfo(m, blocks=[[-.72, -.45, .62, 1.5]])
        road(m, -2, .8, n=11, posts=(-1.2, .5))                     # the last piece: a ramp down to the land at +x
        with m.at((.8, 0, DECK), ry(14.5)):
            for i in range(5): m.block((.235, 2.9 - .1 * (i % 2), .07), 'boardsmoss' if i == 3 else 'woodgrey', (.13 + i * .247, .02 * (-1) ** i, -.07), .012)
            [m.beam((0, s * 1.1, -.16), (1.26, s * 1.1, -.14), .14, .15) for s in (-1, 1)]
        for s in (-1, 1): pile(m, .78, s * 1.58, 1.15, r=.12); coil(m, .78, s * 1.58, .78, .13, 2)
        return deckinfo(m, ramp=[.8, 2.0])
    return fn
def postlantern(lit=True):
    def fn():
        m = Model(f'post-lantern-{lit}')
        with m.at((0, 0, 0), ry(5 if lit else 15) @ rx(-3 if lit else 6)):
            m.loft([(0, 0, -.9, .12), (0, 0, .1, .12), (.02, 0, 1.2, .10), (0, 0, 2.75, .085), (0, 0, 2.84, .05)], 'alderbark', n=7, capt='rings'); m.beam((-.16, 0, 2.52), (.66, 0, 2.60), .09, .10, 'woodgrey'); m.beam((.06, 0, 2.02), (.42, 0, 2.50), .06, .06, 'woodgrey'); [m.loft([(0, 0, z, .125), (0, 0, z + .05, .13), (0, 0, z + .10, .12)], 'rope', n=7, caps=(False, False)) for z in (1.9, 2.0)]; mosspads(m, [(0, 0, 2.80)], .10)
            if lit: chain(m, (.56, 0, 2.54), (.56, 0, 2.40), 2, .035); lantern(m, .56, 0, 2.42, 1.55, True)
            else: chain(m, (.56, 0, 2.54), (.56, 0, 2.05), 4, .03); drape(m, (.25, 0, 2.58), (0, -1, 0), .7, .35, 'hangmoss', .03, 2, 0, 1)
        if not lit:
            with m.at((.95, -.45, .12), rz(30) @ ry(78)): lantern(m, 0, 0, -.2, 1.4, False, False)
        for a in (1, 3, 5): blades(m, (math.cos(a) * .3, math.sin(a) * .3), .15, .5, 3, 'sedge', .035)
        m.sunk = True; m.soft = .8; x = .56 * math.cos(math.radians(5)) + 2.1 * math.sin(math.radians(5)); return info(m, footprint=[.4, .4], **(dict(light=green(x, -.1, 1.95, 9)) if lit else {}))
    return fn

# ---------------------------------------------------------------- boats and fishing
def rowboat(kind):
    def fn():
        m = Model('rowboat-' + kind, 50)
        if kind == 'afloat':
            hull(m, 3.9, 1.45, .55, z=-.45, seats=(.28, .52, .74), ribs=5, tint=(.50, .68, .64), dry=True); oar(m, (-.9, .15, .12), (1.35, .32, .16)); coil(m, 1.05, 0, -.18, .16, 2); m.loft([(-1.45, .1, -.19, .13), (-1.45, .1, .10, .17)], 'staves', n=8, capt='water'); rope(m, (1.95, 0, .42), (2.5, -.2, -.5), .12); return water(m, footprint=[3.9, 1.45])
        with m.at((0, 0, -.26), rx(17) @ ry(-9)): hull(m, 3.9, 1.45, .55, z=-.35, seats=(.28, .74), ribs=5, tint=(.50, .55, .46)); mosspads(m, [(-1.5, .5, .32), (.9, -.55, .34)], .22)
        blades(m, (1.2, .6), .25, .7, 7, 'sedge', .04); blades(m, (-1.0, -.75), .25, .8, 7, 'reed', .04); return water(m, footprint=[3.7, 1.5])
    return fn
def wreck():
    """Half of a river barge, 8 m, her ribs bare where she broke."""
    m = Model('wreck', 50)
    with m.at((0, 0, -.35), rx(-9) @ ry(5) @ rz(0)):
        sec = hull(m, 13.5, 3.9, 1.75, z=-.55, n=7, t0=.50, t1=1., bow=.06, sheer=.9, rise=.25, tint=(.52, .55, .52), rimr=.08, wall=.10, ribs=4)  # bow at +x
        for i, t in enumerate((.48, .44, .40, .355)):               # bare ribs
            x, P = sec(t); 
            for s in (-1, 1):
                if (i, s) in ((3, 1), (2, -1)): continue
                k = (1, .9, .75, .6)[i]; Q = [(x, s * y, z) for y, z in P]; Q[3] = tuple(V(*Q[2]) + (V(*Q[3]) - V(*Q[2])) * k); m.tube(Q, [.10, .10, .09, .06], 'woodgrey', n=5)
        m.beam((-2.6, 0, -.50), (.4, 0, -.50), .26, .24, 'beam'); z = 1.05
        for i in range(6):
            x, P = sec(.66 + i * .05, .1); w = P[3][0]
            if i != 3: plank(m, (x, 0, P[3][1] - .18), (.60, w * 1.96, .06), 0, ('woodgrey', 'boardsmoss')[i % 3 == 1])
        m.loft([(2.1, 0, .6, .17), (2.0, .1, 3.0, .15), (1.8, .15, 3.7, .13)], 'woodgrey', n=8, capt='rings'); rope(m, (1.85, .15, 3.5), (6.5, 0, 2.15), .25); rope(m, (1.85, .15, 3.5), (.6, -1.9, 1.35), .15); hang(m, [[(2.0, .1, 3.3), (3.1, .06, 2.98), (4.2, 0, 2.72)], [(2.05, .1, 2.2), (3.0, -.15, 2.1), (3.7, .1, 2.2)], [(2.1, .05, 1.55), (2.7, .1, 1.75), (3.2, 0, 1.7)]], 'canvas')
        mosspads(m, [(4.0, -.9, 1.4), (5.2, .5, 1.75), (1.0, -1.85, 1.28)], .32)
    with m.at((-2.2, -1.7, -.30), rz(20) @ rx(8)): barrel(m, 0, 0, -.3, .32, .85)
    for x, y, t in ((-3.3, .9, 30), (-2.4, 1.9, -12), (.9, -2.5, 8)): plank(m, (x, y, WATER + .04), (1.7, .24, .06), t, 'boardsmoss', 3)
    for x, y in ((3.2, -2.1), (-1.5, 2.0), (5.5, 1.3)): blades(m, (x, y), .4, 1.3, 9, 'reed', .05)
    return water(m, footprint=[8.2, 4.0], blocks=[[-.3, -1.9, 4.0, 1.9], [4.0, -1.3, 6.2, 1.3], [-2.6, -.3, -.3, .3]])
def eelbasket(m, a, b, r=.24):
    a, b = V(*a), V(*b); f = lambda t: a + (b - a) * t; m.loft([(*f(0), r * 1.25), (*f(.10), r * .92), (*f(.45), r), (*f(.80), r * .62), (*f(1), r * .28)], 'basket', n=9, auto=True, wrap=2, caps=(True, True), capt='void'); [m.loft([(*f(t - .012), q), (*f(t), q + .025), (*f(t + .012), q)], 'ropewood', n=9, auto=True, caps=(False, False)) for t, q in ((.03, r * 1.15), (.45, r), (.80, r * .62))]
def eeltrap(k):
    def fn():
        m = Model(f'eel-trap-{k}')
        if k == 1: eelbasket(m, (-.65, 0, .28), (.65, .05, .20)); rope(m, (-.55, .1, .5), (-.75, -.5, .02), .02); coil(m, -.72, -.55, 0, .16, 2); return info(m, footprint=[1.4, .6])
        for a, b in (((-.7, -.28, .26), (.6, -.24, .20)), ((.65, .30, .26), (-.6, .28, .20)), ((-.62, .03, .66), (.66, .02, .60))): eelbasket(m, a, b)
        eelbasket(m, (.95, -.15, .02), (1.0, -.1, 1.25)); [m.ball((x, y, .09), .10, 'bulrush', n=7, rows=2) for x, y in ((-.9, -.62), (-.66, -.70))]; return info(m, footprint=[2.0, 1.1])
    return fn
def netrack():
    m = Model('net-rack'); X = 1.5
    for s in (-1, 1): m.beam((s * X, -.45, -.02), (s * X, .0, 2.1), .09, .09, 'woodgrey'); m.beam((s * X, .45, -.02), (s * X, .0, 2.1), .09, .09, 'woodgrey'); m.beam((s * X, -.28, .8), (s * X, .28, .8), .06, .07, 'woodgrey')
    m.beam((-X - .25, 0, 2.08), (X + .25, 0, 2.08), .10, .10, 'woodgrey'); f = lambda x, t, y: (x, y * (.05 + .42 * t) + .05 * math.sin(x * 5 + t * 3), 2.15 - 1.75 * t - .10 * math.sin(x * 3.1) * t)
    for y in (-1, 1): hang(m, [[f(x, t, y) for x in np.linspace(-1.3, 1.1, 5)] for t in (0, .33, .7, 1)], 'net')
    for x in (-1.1, -.5, .1, .7): m.ball((x, -.50, .42), .07, 'bulrush', n=6, rows=2)
    return info(m, footprint=[3.3, 1.0], blocks=[[-1.65, -.45, 1.65, .45]])
def fishline(m, a, b, n=5, tile='eels', L=.55):
    rope(m, a, b, .08, .014, 5); a, b = V(*a), V(*b)
    for i in range(n): t = (i + .7) / (n + .4); p = a + (b - a) * t - V(0, 0, .08 * math.sin(math.pi * t)); l = L * m.rng.uniform(.75, 1.1); m.loft([(*(p), .018), (p[0], p[1], p[2] - l * .25, .085, .045), (p[0] + .02, p[1], p[2] - l * .7, .070, .035), (p[0] + .01, p[1], p[2] - l, 0)][::-1], tile, n=5, caps=(False, False))
def rack(m, W=2.2):
    for s in (-1, 1): m.beam((s * W / 2, -.35, -.02), (s * W / 2, .05, 1.9), .07, .07, 'woodgrey'); m.beam((s * W / 2, .35, -.02), (s * W / 2, -.05, 1.9), .07, .07, 'woodgrey')
    m.beam((-W / 2 - .15, 0, 1.84), (W / 2 + .15, 0, 1.84), .07, .07, 'woodgrey')
def hut():
    """The hermit's hut: a round house of reed on posts, 5 m wide, with a porch and a warm window."""
    m = Model('hut', 50); R, z = 2.05, .35; planks(m, -2.5, 2.5, -2.9, 2.3, z, 17, 'woodgrey', moss=.1, bev=.012)
    for x in (-2.1, 0, 2.1):
        for y in (-2.5, -.3, 1.9): pile(m, x, y, z - .08, cap=False, r=.13)
    [m.beam((-2.5, y, z - .17), (2.5, y, z - .17), .16, .18) for y in (-2.5, -.3, 1.9)]; cy = .35; n = 12; H = 2.3
    m.loft([(0, cy, z, R), (0, cy, z + .9, R)], 'wattle', n=n, caps=(False, False), wrap=6); m.loft([(0, cy, z + .9, R), (0, cy, z + H, R * .98)], 'reeddry', n=n, caps=(False, False), wrap=6); [m.loft([(0, cy, z + h - .05, R + .02), (0, cy, z + h, R + .06), (0, cy, z + h + .05, R + .02)], 'ropewood', n=n, caps=(False, False)) for h in (.9, 1.7)]
    for i in range(n): a = TAU * i / n + math.pi / n - math.pi / 2; m.beam((math.cos(a) * (R + .02), cy + math.sin(a) * (R + .02), z), (math.cos(a) * (R + .02), cy + math.sin(a) * (R + .02), z + H), .12, .12, caps=False)
    with facing(m, 0, cy - R * .985, 0): door_(m, 0, z, .92, 1.95, 'doorgreen', step='woodgrey', lamp=False)
    for a, t in ((48, 'windowlit'), (-50, 'windowlead')):
        with m.at((math.sin(math.radians(a)) * R * .97, cy - math.cos(math.radians(a)) * R * .97, 0), rz(a)): win(m, 0, z + .95, .62, .66, t, None)
    reedcone(m, 0, cy, z + H - .05, R, 2.7, 12, .62); m.loft([(.95, cy + .6, z + 3.4, .15), (.95, cy + .6, z + 4.5, .13)], 'clay', n=7, capt='void')
    for x in (-2.35, 2.35): pile(m, x, -2.75, 1.5, r=.09)
    fishline(m, (-2.35, -2.75, 1.45), (-1.35, cy - 1.75, 2.35), 4, 'fish', .4); m.beam((2.35, -2.75, 1.42), (2.35, -2.2, 1.42), .06, .06, 'woodgrey'); lantern(m, 2.35, -2.35, 1.40, 1.1, True); eelbasket(m, (1.3, -2.35, z + .26), (2.2, -2.0, z + .2), .2); barrel(m, -2.0, -1.55, z, .28, .75); [lump(m, (x, cy - .2 + y, z + h), .3, 'moss', 6, 1, .25, (1.3, 1, .35)) for x, y, h in ((-1.5, -.6, 3.05), (.5, -1.3, 3.25))]; m.block((1.3, .5, .07), 'woodgrey', (0, -3.1, .10), .012); mosspads(m, [(-2.3, 1.9, z)], .3)
    return water(m, footprint=[5.0, 5.6], deck=.35, blocks=[[-2.1, -1.75, 2.1, 2.45]], light=warm(1.5, -1.7, 1.6, 7), soft=1.2)
def heronstone():
    """The way shrine of the fen: a tall pale stone with a heron, a bowl with a green light that never goes out."""
    m = Model('heron-stone'); m.block((2.1, 1.7, .22), 'mossrock', (0, .1, 0), .06, rough=.02); m.block((1.6, 1.15, .20), 'gstone', (0, .15, .20), .05, rough=.01)
    with m.at((0, .28, .36), rx(-2) @ ry(1.5)): bevelled(m, [(-.62, 0), (.62, 0), (.66, 1.3), (.56, 2.25), (.30, 2.62), (-.10, 2.74), (-.44, 2.46), (-.60, 1.6)], .42, 'pale', 'gstone', .05); m.sheet([(-.46, -.222, .62), (.46, -.222, .62), (.46, -.222, 1.86), (-.46, -.222, 1.86)], 'heronstone', full=True); m.sheet([(-.30, -.222, 1.96), (.30, -.222, 1.96), (.30, -.222, 2.24), (-.30, -.222, 2.24)], 'wavestone', full=True)
    m.loft([(0, -.34, .38, .20), (0, -.34, .46, .12), (0, -.34, .70, .10), (0, -.34, .80, .24), (0, -.34, .92, .30), (0, -.34, .92, .25), (0, -.34, .86, .2)], 'gstone', n=10, capt='marsh'); flames(m, 0, -.34, .88, .12, .42, 'marsh'); [candle(m, x, y, z, h, .035) for x, y, z, h in ((-.62, -.28, .40, .14), (-.50, -.36, .40, .09), (.62, -.25, .40, .17), (.85, -.5, .22, .10))]
    mosspads(m, [(.0, .3, 3.02), (-.85, .2, .22), (.9, .6, .2)], .24); [blades(m, (x, y), .25, .5, 5, 'sedge', .035) for x, y in ((-1.15, -.3), (1.2, .3), (.2, 1.1))]; m.tube([(-.66, .05, 1.9), (0, -.05, 1.86), (.66, .05, 1.92)], .025, 'rope', n=4); [hang(m, [[(x - .07, -.03, 1.87), (x + .07, -.03, 1.87)], [(x - .05, -.06, 1.60), (x + .06, -.05, 1.56)]], t) for x, t in ((-.56, 'c_teal'), (.55, 'c_ochre'))]
    return info(m, footprint=[2.0, 1.6], light=green(0, -.5, 1.3, 6))
def ringstone(k):
    def fn():
        m = Model(f'stone-ring-{k}', 50); O, t, tilt = {1: ([(-.52, 0), (.52, 0), (.56, 1.2), (.42, 2.3), (.10, 2.62), (-.34, 2.4), (-.54, 1.3)], .5, (3, -4)), 2: ([(-.70, 0), (.70, 0), (.74, 1.0), (.50, 1.55), (-.10, 1.72), (-.66, 1.35)], .55, (-6, 5)), 3: ([(-.40, 0), (.40, 0), (.44, 1.6), (.30, 2.9), (.0, 3.12), (-.28, 2.85), (-.42, 1.5)], .42, (1, 7))}[k]
        with m.at((0, 0, -.08), rx(tilt[0]) @ ry(tilt[1])): bevelled(m, O, t, 'gstone', 'mossrock', .08); h = max(p[1] for p in O); m.sheet([(-.28, -t / 2 - .012, h * .36), (.28, -t / 2 - .012, h * .36), (.28, -t / 2 - .012, h * .36 + .56), (-.28, -t / 2 - .012, h * .36 + .56)], ('wavestone', 'wheelstone', 'heronstone')[k - 1], full=True); mosspads(m, [(0, 0, h - .06)], .26)
        [boulder(m, (x, y, 0), r, n=6, rows=2) for x, y, r in ((.62, -.35, .20), (-.66, .22, .17))]; [blades(m, (x, y), .2, .5, 5, 'sedge', .035) for x, y in ((-.5, -.4), (.55, .35))]; return info(m, footprint=[1.2, .7])
    return fn

# ---------------------------------------------------------------- fences, banks
def ropefence(end=False):
    """Posts 2 m apart with two slack ropes; 4 m long, joins at x = -2 and +2 (the end piece stops at x = 0)."""
    def fn():
        m = Model(f'rope-fence-{end}'); X = (-2, 0) if end else (-2, 0, 2)
        for x in ((-1, 0) if end else (-1, 1)): r = .13 if (end and x == 0) else .09; h = 1.25 if (end and x == 0) else 1.05; pile(m, x, 0, h, -.9, r, 'alderbark', n=7, lean=(m.rng.uniform(-.06, .06), m.rng.uniform(-.06, .06)))
        for z in (.52, .92):
            if end: rope(m, (-2, -.10, z - .06), (-1, -.10, z), .03, .022, 3); rope(m, (-1, -.10, z), (0, -.12, z), .13)
            else: rope(m, (-2, -.10, z - .06), (-1, -.10, z), .03, .022, 3); rope(m, (-1, -.10, z), (1, -.10, z), .16, .022, 6); rope(m, (1, -.10, z), (2, -.10, z - .06), .03, .022, 3)
            for x in ((-1, 0) if end else (-1, 1)): m.loft([(x, 0, z - .03, .125), (x, 0, z, .135), (x, 0, z + .03, .125)], 'rope', n=7, caps=(False, False))
        m.sunk = True; m.soft = .5; return info(m, footprint=[4, .3], cell=dict(on='tile', size=[4, 4]), **(dict(blocks=[[-2, -.15, .15, .15]]) if end else {}))
    return fn
def dyke():
    """4 m of bank: a front of woven willow between stakes (looks to -y), earth and grass behind it that falls to +y. Joins at x = -2 and +2."""
    m = Model('dyke'); H = .95; Y = [-.50, .25, 1.0, 1.7, 2.3]; prof = {-.50: H - .03, .25: H + .07, 1.0: H - .12, 1.7: .42, 2.3: -.04}; X = np.linspace(-2, 2, 5); g = m.rng; J = {(x, y): (g.uniform(-.05, .06) if abs(x) < 1.9 and -.4 < y < 2.2 else 0) for x in X for y in Y}; mound(m, X, Y, lambda x, y: prof.get(y, 0) + J.get((x, y), 0), 'turf')
    for z0, z1 in ((0, H / 2), (H / 2, H)): [m.sheet([(a, -.52, z0), (b, -.52, z0), (b, -.52, z1), (a, -.52, z1)], 'wattle') for a, b in ((-2, -1), (-1, 0), (0, 1), (1, 2))]
    for i, x in enumerate((-1.5, -.5, .5, 1.5)): m.loft([(x, -.58, -.02, .07), (x + g.uniform(-.03, .03), -.56, H + .18 + .08 * (i % 2), .06)], 'alderbark', n=6, capt='rings')
    m.tube([(-2, -.55, H), (-.7, -.56, H + .01), (.8, -.55, H - .01), (2, -.55, H)], .05, 'ropewood', n=5, caps=(False, False)); [blades(m, (x, y), .2, .42, 6, t, .035) for x, y, t in ((-1.2, .1, 'sedge'), (.4, .6, 'turf'), (1.4, .0, 'sedge'))]; mosspads(m, [(-.2, -.2, H)], .25)
    for s in (-1, 1): [m.sheet([(s * 2, a, -.1), (s * 2, b, -.1), (s * 2, b, prof[b]), (s * 2, a, prof[a])][::-s], 'turf') for a, b in zip(Y, Y[1:])]      # closed ends
    return info(m, footprint=[4, 1.6], cell=dict(on='tile', size=[4, 4]), blocks=[[-2, -.65, 2, 1.2]])
def bridge():
    """Plank bridge, 7 m along x, 3 m wide, a low hump in the middle; both ends meet the plank road at z = 0.35."""
    m = Model('bridge', 45); f = lambda x: DECK + .50 * (1 - (x / 3.5) ** 2); n = 24; X = np.linspace(-3.5, 3.5, n + 1); g = m.rng
    for i in range(n):
        x = (X[i] + X[i + 1]) / 2; a = math.degrees(math.atan2(f(X[i + 1]) - f(X[i]), X[i + 1] - X[i])); q = g.uniform(.86, 1.08)
        with tinted(woodgrey=(q, q, q * .96)), m.at((x, 0, (f(X[i]) + f(X[i + 1])) / 2), ry(-a)): m.block((X[i + 1] - X[i] - .010, 3.0 - g.uniform(0, .05), .08), 'boardsmoss' if i in (4, 17) else 'woodgrey', (0, 0, -.08), .012)
    for s in (-1, 1):
        B = np.linspace(-3.5, 3.5, 7); [m.beam((a, s * 1.2, f(a) - .22), (b, s * 1.2, f(b) - .22), .20, .26, caps=False) for a, b in zip(B, B[1:])]; P = (-3.1, -1.1, 1.1, 3.1)
        for x in P: pile(m, x, s * 1.56, f(x) + 1.05, r=.11); m.beam((x, s * 1.5, f(x) + .1), (x + (.7 if x < 0 else -.7), s * 1.5, f(x) + .95), .05, .07, 'woodgrey') if abs(x) < 2 else None
        for a, b in zip(P, P[1:]): m.beam((a, s * 1.5, f(a) + .92), (b, s * 1.5, f(b) + .92), .08, .11, 'woodgrey'); rope(m, (a, s * 1.55, f(a) + .5), (b, s * 1.55, f(b) + .5), .10)
    for x in (-1.1, 1.1): m.beam((x, -1.5, -.12), (x, 1.5, .28), .09, .12, 'woodgrey'); m.beam((x + .1, 1.5, -.12), (x + .1, -1.5, .28), .09, .12, 'woodgrey')
    m.sunk = True; m.soft = .6; return info(m, solid=True, footprint=[7, 3.3], deck=DECK, hump=.5, cell=dict(on='tile', size=[7, 3]), blocks=[[-3.5, -1.72, 3.5, -1.42], [-3.5, 1.42, 3.5, 1.72]], level='water')

# ---------------------------------------------------------------- Nether Wick
def innerends(m, L, W, z, rise, cy=0, axis='x'):
    with tinted(planks=(.42, .44, .42)): [gend(m, s * (L / 2 - .1), W, z, rise - .05, 'planks', -s, cy) for s in (-1, 1)]
def sunkdoor(m, x, top=.72, w=1.0): m.box((w, .05, top + 1.2), 'void', (x, -.02, (top - 1.2) / 2), faces='y'); [m.box((.15, .18, top + 1.2), 'beam', (x + s * (w / 2 + .07), -.05, (top - 1.2) / 2), faces='xXy') for s in (-1, 1)]; m.box((w + .5, .22, .2), 'beam', (x, -.06, top + .1), faces='xXyZz')
def sunkhouse(k):
    """The drowned houses: the water stands at the window sills. Walls go down to -1.6."""
    def fn():
        m = Model(f'sunk-house-{k}', 45); B = -1.6
        if k == 1:                                                  # timber house, slates, two holes, the chimney still up
            W, D, H, R = 7.0, 5.2, 1.75, 2.9
            with m.at((0, 0, 0), ry(1.5) @ rx(1)):
                walls(m, -W / 2, W / 2, -D / 2, D / 2, B, -.05, 'field'); walls(m, -W / 2, W / 2, -D / 2, D / 2, -.05, H, 'plaster'); corner(m, W, D, -.05, H); inside(m, -W / 2 + .1, W / 2 - .1, -D / 2 + .1, D / 2 - .1, -.7, H)
                with facing(m, 0, -D / 2, -.05): frame(m, W, H + .05, (-2.1, -.8, .8, 2.1), (((-W / 2 + .2, .2), (-2.2, 1.6)),)); win(m, -1.45, .18, .95, 1.1, 'windowdark', 'doorgreen'); win(m, 2.9, .18, .8, 1.1, 'windowdark', None); sunkdoor(m, .0, .78)
                with facing(m, 0, D / 2, -.05, 'Y'): frame(m, W, H + .05, (-1.2, 1.2), ()); win(m, -2.2, .18, .9, 1.1, 'windowdark', None); win(m, 2.0, .18, .9, 1.1, 'windowdark', None)
                for f, x in (('X', W / 2), ('x', -W / 2)):
                    with facing(m, x, 0, -.05, f): frame(m, D, H + .05, (-.9, .9), ()); win(m, 0, .2, .9, 1.05, 'windowdark', None)
                    gend(m, x, D, H, R, 'plaster', 1 if f == 'X' else -1)
                    with facing(m, x, 0, H, f): gableframe(m, D, R)
                innerends(m, W, D, H, R); holedroof(m, 0, 0, H, W, D, R, 'slate', holes=((-1, 3, 1), (-1, 4, 1), (-1, 4, 2), (-1, 3, 0), (1, 1, 1), (1, 1, 2), (1, 2, 1)), nx=7); chimney(m, -2.2, 1.0, 2.6, 5.9); mosspads(m, [(-2.2, -1.7, 2.95), (1.9, -2.3, 2.2), (-1, 2.0, 2.55)], .4)
            plank(m, (1.5, -3.5, WATER + .05), (1.9, .26, .06), 25, 'boardsmoss', 4); return water(m, footprint=[7.2, 5.4], soft=1.4)
        if k == 2:                                                  # gable to the front, sunk on one side
            W, D, H, R = 5.2, 6.4, 1.9, 3.1
            with m.at((0, 0, -.15), ry(7) @ rx(-2)):
                walls(m, -W / 2, W / 2, -D / 2, D / 2, B - .6, H, 'field'); inside(m, -W / 2 + .1, W / 2 - .1, -D / 2 + .1, D / 2 - .1, -.8, H)
                with facing(m, 0, -D / 2, 0): sunkdoor(m, -1.1, .95); win(m, 1.05, .25, 1.0, 1.1, 'windowdark', 'doorgreen')
                with facing(m, W / 2, 0, 0, 'X'): win(m, -1.5, .25, .9, 1.1, 'windowdark', None); win(m, 1.5, .25, .9, 1.1, 'windowdark', 'doorgreen')
                with facing(m, -W / 2, 0, 0, 'x'): win(m, 0, .25, .9, 1.1, 'windowdark', None)
                with m.at((0, 0, 0), rz(90)):
                    with tinted(clap=PAINT['teal']): [gend(m, s * D / 2, W, H, R, 'clap', s) for s in (-1, 1)]
                    innerends(m, D, W, H, R)
                with facing(m, 0, -D / 2, H): gableframe(m, W, R, attic=False); win(m, 0, .35, .8, .95, 'windowdark', None)
                holedroof(m, 0, 0, H, D, W, R, 'shingle', 'y', holes=((-1, 1, 1), (-1, 1, 2), (-1, 2, 2), (1, 3, 1), (1, 4, 1), (1, 4, 0), (1, 3, 2), (1, 4, 2)), nx=6); mosspads(m, [(-1.6, -1.8, 3.1), (1.7, 1.6, 2.9), (1.2, -2.0, 3.6)], .4)
            [blades(m, (x, y), .4, 1.2, 8, 'reed', .05) for x, y in ((3.0, -2.0), (-2.9, 2.7))]; return water(m, footprint=[5.6, 6.6], soft=1.4)
        if k == 3:                                                  # the big one: two storeys, half the roof gone, a green light upstairs
            W, D, H, R = 8.4, 5.8, 3.5, 3.0
            with m.at((0, 0, 0), rx(-2)):
                walls(m, -W / 2, W / 2, -D / 2, D / 2, B, .9, 'ashlar'); m.block((W + .2, D + .2, .18), 'beam', (0, 0, .82), .03)
                with tinted(clap=PAINT['rust']): walls(m, -W / 2, W / 2, -D / 2, D / 2, 1.0, H, 'clap'); [gend(m, s * W / 2, D, H, R, 'clap', s) for s in (-1, 1)]
                corner(m, W, D, 1.0, H); inside(m, -W / 2 + .1, W / 2 - .1, -D / 2 + .1, D / 2 - .1, .9, H); innerends(m, W, D, H, R)
                for i in range(9):
                    if i not in (5, 6): plank(m, (-3.8 + i * .95, 0, 1.05), (.9, D - .3, .08), 0, 'woodgrey', m.rng.uniform(-2, 2))
                with facing(m, 0, -D / 2, 0): sunkdoor(m, -.2, .62, 1.3); [win(m, x, -.1, 1.0, .8, 'windowdark', None) for x in (-2.8, 2.5)]; [win(m, x, 1.5, .95, 1.25, t, 'doorgreen' if s else None) for x, t, s in ((-3.0, 'windowdark', 1), (-1.1, 'lantern', 0), (.9, 'windowdark', 0), (2.9, 'windowdark', 1))]
                with facing(m, 0, D / 2, 0, 'Y'): [win(m, x, 1.5, .9, 1.2, 'windowdark', None) for x in (-2.8, 0, 2.8)]
                for f, x in (('X', W / 2), ('x', -W / 2)):
                    with facing(m, x, 0, 0, f): [win(m, q, 1.5, .85, 1.2, 'windowdark', None) for q in (-1.5, 1.5)]
                    with facing(m, x, 0, H, f): win(m, 0, .35, .8, .9, 'windowdark', None)
                H_ = [(s, i, j) for s in (-1, 1) for i in (4, 5, 6) for j in (0, 1, 2) if not (i == 4 and j == 0) and not (s == 1 and i == 6 and j < 1)]; holedroof(m, 0, 0, H, W, D, R, 'slate', holes=H_, nx=8); chimney(m, 2.8, 1.2, 1.0, 7.2, .9, .8); mosspads(m, [(-2.9, -2.0, 4.6), (-1.2, -.8, 5.7), (-2, 1.6, 4.9)], .45)
            return water(m, footprint=[8.6, 6.0], light=green(-1.1, -3.4, 2.1, 6), soft=1.5)
        with m.at((0, 0, -.55), ry(-3) @ rx(2)):                    # only a roof looks out
            W, D, H, R = 6.4, 5.0, 0, 2.7
            with tinted(plaster=(.8, .86, .78)): [gend(m, s * W / 2, D, H, R, 'plaster', s) for s in (-1, 1)]; walls(m, -W / 2, W / 2, -D / 2, D / 2, -1, 0, 'plaster')
            innerends(m, W, D, H, R); inside(m, -W / 2 + .1, W / 2 - .1, -D / 2 + .1, D / 2 - .1, -1, 0)
            for f, x in (('X', W / 2), ('x', -W / 2)):
                with facing(m, x, 0, H, f): win(m, 0, .75, .7, .8, 'windowdark', None)
            holedroof(m, 0, 0, H, W, D, R, 'shingle', holes=((-1, 2, 1), (-1, 2, 2), (-1, 3, 2), (1, 4, 1)), nx=6, over=.35); mosspads(m, [(1.5, -1.2, 1.6), (-2.2, -1.5, 1.2), (.6, 1.0, 1.9), (2.4, 1.4, 1.3)], .45)
            heron(m, 1.9, 0, R + .27, .95, 20)
        [blades(m, (x, y), .4, 1.1, 8, 'reed', .05) for x, y in ((-3.6, -1.4), (3.5, 1.9))]; return water(m, footprint=[6.8, 5.6], soft=1.3)
    return fn
def sunkchimney():
    """A chimney is all that is left of this house; storks have built on it."""
    m = Model('sunk-chimney')
    with m.at((0, 0, 0), ry(4) @ rx(-3)):
        walls(m, -.75, .75, -.55, .55, -1.9, .9, 'crypt'); m.block((1.62, 1.22, .14), 'cstone', (0, 0, .88), .04, rough=.01); walls(m, -.5, .5, -.42, .42, 1.0, 4.3, 'crypt', 2); m.block((1.22, 1.06, .16), 'cstone', (0, 0, 4.3), .05, rough=.01)
        m.box((.8, .05, .62), 'void', (0, -.56, .30), faces='y'); m.block((1.1, .12, .14), 'cstone', (0, -.56, .62), .03)
        for i in range(22): a = i * 2.4; t = a + 1.4; x, y = math.cos(a) * .48, math.sin(a) * .48; z = 4.52 + .05 * (i % 5); m.tube([(x - math.cos(t) * .36, y - math.sin(t) * .36, z), (x + math.cos(t) * .36, y + math.sin(t) * .36, z + .08)], .032, 'bark', n=3)
        m.loft([(0, 0, 4.45, .36), (0, 0, 4.62, .50), (0, 0, 4.74, .50), (0, 0, 4.70, .38), (0, 0, 4.58, .15)], 'sedge', n=10, caps=(False, True)); heron(m, .05, .05, 4.60, .95, 35)
    for x, y, r in ((1.1, -.5, .45), (-1.0, .35, .5), (.3, .95, .4)): boulder(m, (x, y, -.5), r, 'mossrock')
    return water(m, footprint=[1.8, 1.4])
def churchtower():
    """The tower of Nether Wick: it leans, its copper cap is green, and the bell still hangs in it. 14 m."""
    m = Model('church-tower', 45); T = 2.0
    with m.at((0, 0, 0), ry(5.5) @ rx(-2.5)):
        walls(m, -T, T, -T, T, -2.1, 7.6, 'ashlar')
        for x in (-1, 1):
            for y in (-1, 1): px, py = x * (T - .05), y * (T - .05); walls(m, px - .36, px + .36, py - .36, py + .36, -2.1, 3.4, 'ashlar', x + y * 2); m.block((.84, .84, .16), 'cstone', (px, py, 3.4), .05); m.block((.74, .74, 2.35), 'gstone', (x * (T - .32), y * (T - .32), 7.7), .05, side='pale')
        for z in (3.5, 7.55): m.block((T * 2 + .34, T * 2 + .34, .22), 'cstone', (0, 0, z), .06)
        m.sheet([(-T, -T, 7.79), (T, -T, 7.79), (T, T, 7.79), (-T, T, 7.79)], 'woodgrey')
        for k in range(4):                                          # four open arches round the bell
            with m.at((0, 0, 0), rz(90 * k)):
                n = 6; r = T - .69; A = [(math.cos(math.pi * i / n) * r, 9.05 + math.sin(math.pi * i / n) * r * .62) for i in range(n + 1)]
                for (x0, a), (x1, b) in zip(A, A[1:]): m.sheet([(x1, -T + .02, b), (x0, -T + .02, a), (x0, -T + .02, 10.05), (x1, -T + .02, 10.05)], 'gstone'); m.sheet([(x0, -T + .02, a), (x1, -T + .02, b), (x1, -T + .55, b), (x0, -T + .55, a)], 'gstone'); m.sheet([(x0, -T + .55, a), (x1, -T + .55, b), (x1, -T + .55, 10.05), (x0, -T + .55, 10.05)], 'wallfill')
                m.block((r * 2, .22, .62), 'pale', (0, -T + .22, 7.78), .04); m.block((T * 2 + .5, .6, .24), 'cstone', (0, -T + .05, 10.0), .06) if k % 2 == 0 else m.block((T * 2 - .7, .6, .236), 'cstone', (0, -T + .05, 10.0), .06)
        m.beam((-T + .4, 0, 9.75), (T - .4, 0, 9.75), .2, .24); m.loft([(0, 0, 8.42, .62), (0, 0, 8.52, .66), (0, 0, 8.95, .46), (0, 0, 9.35, .36), (0, 0, 9.55, .12)], 'bronze', n=14, caps=(True, True), capt='void', wrap=3); m.loft([(0, 0, 8.25, .09), (0, 0, 8.45, .06)], 'irondark', n=6)
        for z0, a, z1, b in ((10.22, T + .42, 10.9, T - .25), (10.9, T - .25, 12.0, T * .5), (12.0, T * .5, 13.9, .05)):
            for k in range(4):
                with m.at((0, 0, 0), rz(90 * k)): copperface(m, a, z0, b, z1); m.beam((a - .01, -a + .01, z0 + .02), (b - .01, -b + .01, z1 + .02), .13, .11, 'verdigris', caps=False)
        m.box((T * 2 + .84, T * 2 + .84, .14), 'verdigris', (0, 0, 10.17), faces='xXyYz'); m.tube([(0, 0, 13.7), (0, 0, 14.7)], .035, 'verdigris', n=5)
        with m.at((0, 0, 14.5), rz(35), (1, 1, 1)): m.beam((-.45, 0, 0), (.45, 0, 0), .03, .03, 'gold'); m.plate([(.45, -.10), (.72, 0), (.45, .10)], .03, 'gold'); m.plate([(-.60, -.14), (-.42, -.05), (-.42, .05), (-.60, .14)], .03, 'gold')
        f = -T
        with facing(m, 0, f, 0): archwin(m, 0, 1.3, 1.0, 1.9); archwin(m, 0, 4.9, .8, 1.6)
        for q, x in (('X', T), ('x', -T)):
            with facing(m, x, 0, 0, q): archwin(m, 0, 4.9, .8, 1.6)
        [m.block((.5, .28, .36), 'gstone', (x, -T, z), .05, rough=.03) for x, z in ((-1.2, 2.1), (.9, 2.6), (-.9, 6.6))]
        mosspads(m, [(-1.9, -1.9, 3.56), (1.9, -2.05, 3.56), (-1.2, -2.0, 7.75)], .34)
        for x, z, L in ((-1.5, 7.55, 2.2), (1.3, 3.5, 1.5), (.55, 7.55, 1.2), (-.9, 3.5, 1.0)): drape(m, (x, -T - .10, z), (0, -1, 0), L, .8, 'leaf_moss', .03, 2, 0, 1)
    for s in (-1, 1):                                              # what is left of the nave behind the tower
        for y0, y1, h in ((2.3, 3.5, 2.3), (3.5, 4.5, 1.2), (4.5, 5.6, .5)): walls(m, s * 1.9 - .3, s * 1.9 + .3, y0, y1, -1.7, h if s < 0 else h * .7, 'ashlar', y0); m.block((.68, y1 - y0 + .02, .16), 'mossrock', (s * 1.9, (y0 + y1) / 2, (h if s < 0 else h * .7) - .02), .05, rough=.02)
    for x, y, r in ((1.9, -2.9, .6), (-2.7, -1.6, .5), (.4, 4.5, .6), (2.9, 1.2, .5)): boulder(m, (x, y, -.55), r, 'mossrock')
    return water(m, footprint=[4.8, 8.6], blocks=[[-2.5, -2.5, 2.5, 2.5], [-2.3, 2.5, -1.5, 5.6], [1.5, 2.5, 2.3, 5.6]], soft=1.6)
def sunkfence():
    m = Model('sunk-fence')
    for x, h, a in ((-1.5, .55, 5), (-.3, .42, -12), (.9, .60, 8), (1.9, .30, 20)):
        with m.at((x, 0, -.4), ry(a) @ rx(a * .6)): m.block((.13, .13, h + 1.2), 'woodgrey', (0, 0, -.8), .02, taper=.9)
    m.beam((-1.9, -.08, .12), (-.2, -.08, -.02), .05, .13, 'woodgrey'); m.beam((-.35, -.08, .10), (1.0, -.08, .30), .05, .13, 'boardsmoss'); m.beam((.9, -.08, .02), (2.1, -.10, -.35), .05, .13, 'woodgrey'); plank(m, (-.6, -.75, WATER + .02), (1.4, .13, .05), 18, 'boardsmoss'); blades(m, (.3, .2), .3, .8, 9, 'reed', .045); return water(m, footprint=[4, .4], solid=True)
def gardenbed():
    """A bed of cabbages gone wild behind a low woven edge."""
    m = Model('garden-bed'); W, D, h = 2.6, 1.5, .34
    for a, b, k in (((-W / 2, -D / 2), (W / 2, -D / 2), 2), ((W / 2, -D / 2), (W / 2, D / 2), 1), ((W / 2, D / 2), (-W / 2, D / 2), 2), ((-W / 2, D / 2), (-W / 2, -D / 2), 1)):
        a, b = V(*a), V(*b); [m.sheet([(*(a + (b - a) * i / k), 0), (*(a + (b - a) * (i + 1) / k), 0), (*(a + (b - a) * (i + 1) / k), h), (*(a + (b - a) * i / k), h)], 'wattle') for i in range(k)]; [pile(m, *(a + (b - a) * i / (k * 2)), h + .10, 0, .045, n=5) for i in range(k * 2)]; m.tube([(*a, h), (*b, h)], .035, 'ropewood', n=4)
    X, Y = np.linspace(-W / 2 + .02, W / 2 - .02, 4), np.linspace(-D / 2 + .02, D / 2 - .02, 3); mound(m, X, Y, lambda x, y: h - .08 + (.07 if abs(x) < 1 and abs(y) < .5 else 0), 'mud')
    for i, (x, y) in enumerate(((-.9, -.35), (-.3, -.38), (.35, -.30), (.95, -.38), (-.85, .35), (-.1, .32), (.9, .30))): r = m.rng.uniform(.13, .20); lump(m, (x, y, h + r * .45), r, 'leaf_alder', 7, 1, .15, (1, 1, .8), tufts=6, leaf=1.0, droop=-.3, size=.7); m.ball((x, y, h + r * .75), r * .62, 'cabbage', n=7, rows=2)
    blades(m, (.4, .4), .25, .6, 9, 'drygrass', .03); blades(m, (-.5, .0), .2, .5, 7, 'sedge', .03); return info(m, footprint=[2.7, 1.6])
def scarecrowboat():
    """Somebody put the scarecrow in a boat when the water came."""
    m = Model('scarecrow-boat', 50); hull(m, 3.2, 1.3, .5, z=-.44, seats=(.25,), ribs=4, tint=(.70, .62, .46), dry=True); x = .25
    with m.at((x, 0, -.3), rx(4) @ ry(-6)):
        m.beam((0, 0, 0), (0, 0, 2.15), .08, .08, 'woodgrey'); m.beam((0, -.85, 1.55), (0, .85, 1.62), .06, .06, 'woodgrey')
        with m.at((0, 0, 0), rz(0)):
            m.loft([(0, 0, .62, .34, .30), (0, 0, 1.0, .24, .24), (0, 0, 1.5, .22, .30), (0, 0, 1.70, .10, .12)], 'c_rust', n=9, caps=(True, True))
            for s in (-1, 1): m.loft([(0, s * .20, 1.57, .12), (0, s * .62, 1.57, .11), (0, s * .72, 1.55, .13)], 'c_rust', n=6, auto=True, capt='reeddry'); [m.loft([(0, s * .72, 1.55, .03), (.06 * q, s * .95, 1.50 + .07 * q, 0)], 'reeddry', n=3, auto=True) for q in (-1, 0, 1)]
            m.ball((0, 0, 1.90), (.17, .17, .19), 'sack', n=8, rows=3); [m.ball((.155, s * .07, 1.93), .025, 'void', n=5, rows=1) for s in (-1, 1)]; m.loft([(0, 0, 1.98, .36), (0, 0, 2.02, .34), (0, 0, 2.04, .19), (.02, 0, 2.22, .15), (.08, 0, 2.36, .03)], 'reeddry', n=10)
            [m.loft([(.1 * q, .12 * q, .66, .05), (.14 * q, .22 * q, .42, 0)], 'reeddry', n=3, auto=True) for q in (-1.5, -.6, .6, 1.5)]
    heron(m, -1.25, 0, .09, .8, -70); [m.ball((.9 + .2 * i, .1 * (-1) ** i, -.25), (.13, .13, .11), 'cabbage', n=7, rows=2) for i in range(2)]; return water(m, footprint=[3.2, 1.3])
def rockheron():
    m = Model('rock-heron'); pile(m, 0, 0, .55, r=.14); mosspads(m, [(.02, .02, .54)], .12); heron(m, 0, 0, .58, 1., 25); m.loft([(0, 0, -.1, .15), (0, 0, -.05, .165), (0, 0, 0, .15)], 'rope', n=7, caps=(False, False)); return water(m, footprint=[.35, .35])
def raft():
    m = Model('raft', 50)
    for i in range(6): y = -.95 + i * .38; m.loft([(-1.45 - .1 * (i % 2), y, -.30, .19), (1.45 + .08 * (i % 3), y, -.30, .175)], 'bark' if i % 2 else 'barkmoss', n=7, auto=True, capt='rings')
    for x in (-1.0, 1.0): m.beam((x, -1.15, -.07), (x, 1.15, -.07), .14, .10, 'woodgrey'); [m.loft([(x - .09, -.95 + i * .38, -.30, .205), (x + .09, -.95 + i * .38, -.30, .205)], 'rope', n=7, auto=True, caps=(False, False)) for i in (1, 3, 5)]
    barrel(m, .30, .35, -.11, .31, .82); barrel(m, -.38, .25, -.11, .31, .82); rope(m, (-.72, .25, .35), (.62, .35, .35), -.0, .02); coil(m, .55, -.55, -.12, .2, 2); oar(m, (-1.3, -.7, .0), (1.2, -.5, .05)); return water(m, footprint=[3.0, 2.3])
def sluicehouse():
    """The pump house over the sluices, built into its bank: the way down. The arch stands open and dark; the floor falls away in steps behind it."""
    m = Model('sluice-house', 45); f = -3.0; W, H = 6.0, 4.1; r, sp = 1.35, 1.75
    hf = lambda x, y: max(-.06, 3.0 - .98 * max(0, abs(x) - 2.6) ** 1.55 - .62 * max(0, abs(y - .5) - .9) ** 2.1 + .10 * math.sin(x * 2.1 + y * 1.3) * (abs(x) < 4.5 and -2 < y < 3))
    X, Y = np.arange(-5.5, 5.6, 1.1) * .88, np.arange(0, 7) - 2.5; mound(m, X, Y, hf, 'turf', skip=lambda x, y: abs(x) < 2.3 and y < 1.6 or (x < -3 and y < .7))
    # front wall with the arch
    n = 10; A = [(math.cos(math.pi * i / n) * r, sp + math.sin(math.pi * i / n) * r) for i in range(n + 1)]; w = W / 2
    for a, b in ((-w, -r), (r, w)): course(m, (a, f), (b, f), 0, H, 'crypt', a + 4, 0)
    for (x0, a), (x1, b) in zip(A, A[1:]): hi = 1.6; [m.face([m.pt((x, f, z)) for x, z in Q], [m.uvp('crypt', x + 4, (z - zb) / hi) for x, z in Q]) for zb, Q in (((1.6, [(x1, b), (x0, a), (x0, 3.2), (x1, 3.2)]), (3.2, [(x1, 3.2), (x0, 3.2), (x0, H), (x1, H)])))]
    for i in range(11): t = 180 * (i + .5) / 11; c, s = math.cos(math.radians(t)), math.sin(math.radians(t)); M = m.at((c * (r + .17), f - .06, sp + s * (r + .17)), ry(90 - t)); M.__enter__(); m.box((.38, .40, .40), 'pale' if i % 2 else 'cstone', taper=(1.25, 1)) if i != 5 else m.box((.46, .52, .56), 'cstone', taper=(1.25, 1)); M.__exit__()
    for s in (-1, 1): [m.block((.44 if q % 2 else .34, .42, .44), ('cstone', 'pale')[q % 2], (s * (r + .19), f - .04, q * .437), .03, rough=.005) for q in range(4)]; walls(m, s * w - .36, s * w + .36, f - .30, f + .5, 0, H + .25, 'crypt', s + 3); m.block((.90, .98, .18), 'cstone', (s * w, f + .1, H + .24), .05)
    with m.at((0, f - .33, sp + r + .62)): m.block((.92, .10, .92), 'heronstone', (0, 0, -.25), .02, side='pale')
    # dark way in: side walls, steps down, black end
    d = f + 2.6
    for s in (-1, 1): q = [(s * r, d if s < 0 else f, -1.6), (s * r, f if s < 0 else d, -1.6), (s * r, f if s < 0 else d, sp + .1), (s * r, d if s < 0 else f, sp + .1)]; m.sheet([q[1], q[0], q[3], q[2]], 'brick', full=True)
    for (x0, a), (x1, b) in zip(A, A[1:]): m.sheet([(x0, f, a), (x1, f, b), (x1, d, b), (x0, d, a)], 'brick')
    m.sheet([(-r, d, -1.6), (r, d, -1.6), (r, d, sp + r), (-r, d, sp + r)], 'void'); m.sheet([(-r, f + .7, .07), (r, f + .7, .07), (r, d, .07), (-r, d, .07)], 'void'); m.block((r * 2, .62, .10), 'flag_c', (0, f + .40, 0), .03); m.block((r * 2 + .9, .8, .1), 'flag_b', (0, f - .35, 0), .03)
    # iron gate, both leaves open
    for s in (-1, 1):
        with m.at((s * (r - .03), f - .08, 0), rz(s * 78 + 0), (-s, 1, 1)):
            for i in range(6): x = .08 + i * .235; h = sp + .2 + 1.05 * math.sqrt(max(0, 1 - ((1.33 - x) / 1.36) ** 2)) * 1.0; m.tube([(x, 0, .12), (x, 0, h)], .026, 'rust', n=5); m.loft([(x, 0, h - .02, .05), (x, 0, h + .16, 0)], 'irondark', n=4, caps=(False, False))
            [m.box((1.32, .05, .07), 'irondark', (.68, 0, z)) for z in (.25, 1.1, 1.9)]
    # roof
    m.block((W + .5, 4.0, .2), 'cstone', (0, f + 1.9, H), .05); R = 2.0; [gend(m, s * W / 2, 3.6, H + .18, R, 'crypt', s, f + 1.9) for s in (-1, 1)]; course(m, (w, f), (w, f + 3.6), 0, H, 'crypt', 1, 0); course(m, (-w, f + 3.6), (-w, f), 0, H, 'crypt', 7, 0); course(m, (w, f + 3.6), (-w, f + 3.6), 2, H, 'crypt', 3, 2)
    m.gable(0, f + 1.9, H + .18, W, 3.6, R, 'slate', over=.35, thick=.14, sag=.06, rows=2, ridge='irondark'); chimney(m, 1.9, f + 2.6, H + .8, H + 3.3, .8, .7, 'crypt')
    for s in (-1, 1): m.tube([(s * 2.15, f, 2.75), (s * 2.15, f - .42, 2.85)], .03, 'irondark', n=5); lantern(m, s * 2.15, f - .40, 2.84, 1.7, True)
    with facing(m, 0, f, 0): [m.sheet([(x - .3, -.012, .1), (x + .3, -.012, .1), (x + .22, -.012, 2.0), (x - .2, -.012, 2.0)], 'slime') for x in (-2.55, 2.6)]
    waterwheel(m, -4.05, f + 1.55, 1.45, 1.75, .85, 'x'); walls(m, -4.85, -4.62, f + .4, f + 2.7, -1.6, 1.1, 'crypt'); m.block((.5, 2.5, .16), 'cstone', (-4.74, f + 1.55, 1.08), .04); m.block((.34, .34, .30), 'irondark', (-4.74, f + 1.55, 1.30), .04); m.beam((-4.9, f + 1.55, 1.45), (-3.0, f + 1.55, 1.45), .2, .2, 'wood')
    for s in (-1, 1): m.beam((-4.05 + s * .42, f + 2.4, 3.42), (-4.05 + s * .42, f + 6.4, 3.50), .08, .34, 'woodgrey')
    m.box((.8, 4.0, .06), 'boardsmoss', (-4.05, f + 4.4, 3.34)); m.sheet([(-4.43, f + 2.4, 3.50), (-3.67, f + 2.4, 3.50), (-3.67, f + 6.4, 3.56), (-4.43, f + 6.4, 3.56)], 'water'); [m.beam((-4.05 + s * .35, f + y, -1.0), (-4.05 + s * .35, f + y, 3.34), .14, .14) for s in (-1, 1) for y in (3.6, 5.9)]; m.sheet([(-4.38, f + 2.38, 1.5), (-3.72, f + 2.38, 1.5), (-3.72, f + 2.40, 3.5), (-4.38, f + 2.40, 3.5)], 'fall')
    for x, y, t, h in ((-2.2, 2.2, 'sedge', .6), (3.9, -1.4, 'sedge', .6), (2.5, 2.4, 'turf', .5), (4.6, .6, 'reed', 1.2), (-4.9, 2.2, 'reed', 1.3), (.3, 2.9, 'sedge', .6)): blades(m, (x, y), .3, h, 8, t, .045)
    mosspads(m, [(-2.6, f - .2, 4.5), (2.9, f - .25, 4.5), (-1.5, f + 1.0, 4.95), (1.0, f + .6, 4.75)], .36); [drape(m, (x, f - .1, z), (0, -1, 0), L, .9, 'leaf_moss', .04, 2, 0, 1) for x, z, L in ((-1.9, H, 1.1), (.9, H, .7), (2.3, H, 1.5))]
    m.sunk = True; m.soft = 1.5; return info(m, footprint=[9.6, 7.0], blocks=[[-4.9, -2.6, -3.0, 3.5], [-3.4, -3.35, -1.4, 3.5], [1.4, -3.35, 3.4, 3.5], [3.4, -2.0, 4.6, 3.0], [-1.4, -.4, 1.4, 3.5]], light=green(0, f - 1.2, 2.6, 9), exit=dict(x=0, y=-2.4, to='down'))
def waterwheel(m, x, y, z, R=2.0, W=.9, axis='x', n=12):
    """An upright wheel that turns about an axle along x."""
    with m.at((x, y, z)):
        c = lambda a, r: (math.cos(a) * r, math.sin(a) * r)
        for s in (-1, 1):
            X = s * W / 2
            for i in range(n):
                a0, a1 = TAU * i / n, TAU * (i + 1) / n; (y0, z0), (y1, z1), (y2, z2), (y3, z3) = c(a0, R), c(a1, R), c(a1, R * .84), c(a0, R * .84); q = [(X + .03, y0, z0), (X + .03, y1, z1), (X + .03, y2, z2), (X + .03, y3, z3)]; m.sheet(q, 'woodgrey'); m.sheet([(X - .03, p[1], p[2]) for p in q[::-1]], 'woodgrey'); e = [(X - .03, y0, z0), (X - .03, y1, z1), (X + .03, y1, z1), (X + .03, y0, z0)]; m.sheet(e, 'ropewood')
            for i in range(6): a = TAU * i / 6; m.beam((X, *c(a, .12)), (X, *c(a, R * .88)), .09, .11, 'wood')
        for i in range(n):
            a = TAU * (i + .5) / n; y0, z0 = c(a, R * .86); y1, z1 = c(a - .10, R * 1.02)
            m.sheet([(-W / 2, y0, z0), (W / 2, y0, z0), (W / 2, y1, z1), (-W / 2, y1, z1)], 'boardsmoss' if i % 4 == 0 else 'boardsgrey', two=True)
        m.loft([(-W / 2 - .12, 0, 0, .20), (W / 2 + .12, 0, 0, .20)], 'irondark', n=9, auto=True, capt='rust')

P = {}
for k in (1, 2, 3, 4): P[f'willow-{k}'] = willow(k)
for k in (1, 2, 3): P[f'alder-{k}'] = alder(k)
for k in (1, 2): P[f'dead-tree-{k}'] = deadtree(k)
for k in (1, 2, 3, 4): P[f'reeds-{k}'] = reeds(k)
for k in (1, 2): P[f'bulrush-{k}'] = bulrush(k)
for k in (1, 2, 3): P[f'lily-{k}'] = lily(k)
for k in (1, 2): P[f'fern-{k}'] = fern(k)
for k in (1, 2, 3): P[f'sedge-tuft-{k}'] = tuft(k)
P.update({'mushrooms': mushrooms, 'log-1': fallen(1), 'log-2': fallen(2)}); P.update({f'boulder-{k}': boulder_(k) for k in (1, 2, 3, 4)})
P.update({'stump': stump, 'boardwalk': boardwalk('whole'), 'boardwalk-broken': boardwalk('broken'), 'boardwalk-end': boardwalk('end'), 'post-lantern': postlantern(), 'post-lantern-dead': postlantern(False), 'rowboat': rowboat('afloat'), 'rowboat-sunk': rowboat('sunk'), 'wreck': wreck, 'eel-trap-1': eeltrap(1), 'eel-trap-2': eeltrap(2), 'net-rack': netrack, 'hut': hut, 'heron-stone': heronstone})
P.update({f'stone-ring-{k}': ringstone(k) for k in (1, 2, 3)}); P.update({'rope-fence': ropefence(), 'rope-fence-end': ropefence(True), 'dyke': dyke, 'bridge': bridge}); P.update({f'sunk-house-{k}': sunkhouse(k) for k in (1, 2, 3, 4)})
P.update({'sunk-chimney': sunkchimney, 'church-tower': churchtower, 'sunk-fence': sunkfence, 'garden-bed': gardenbed, 'scarecrow-boat': scarecrowboat, 'sluice-house': sluicehouse, 'rock-heron': rockheron, 'raft': raft})
PACK = {'fen-' + k: v for k, v in P.items()}
