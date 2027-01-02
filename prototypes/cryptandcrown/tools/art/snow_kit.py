"""Parts all three packs of act 3 share: snow caps, snowed roofs, drifts, icicles, pines, cold and warm fires. Everything of world_parts and fen_kit is here too.
Snow pieces use few triangles and big soft shapes; the blue tile `snowblue` lies under every lip and on every shaded side, so snow is never one white surface."""
import os
os.environ['ART_SET'] = 'snow'
import world_kit
from world_kit import LAY, MAT
assert 'snowroof' in LAY['strips'], 'world_kit was loaded for another act before snow_kit'
ALIAS = dict(heronstone='crownstone', wheelstone='crownstone', wavestone='arches', flag_moss='flag_worn', alderbark='deadbark', leaf_rust='drygrass', reeddry='hay', mossrock='snowrock', sign_eel='sign_inn', stripe_rust='stripe_red', stripe_teal='stripe_blue', eelpot='clayband', turf='snow', verdigris='dullgold', soulfire='runeglow', sign_tavern='sign_inn', flag_blood='flag_crack', soil='mud', barkmoss='barksnow', thorn='deadbark', palemoss='pale', cryptdoor='door', carches='arches', gem='runeglow', c_wine='c_red', c_rags='c_dark', bread='food', pumpkin='food', apples='food', turnips='food', cabbage='food', feather='c_dark', rose='knot', cknot='knot', sign_crown='crownstone')
for k, v in ALIAS.items(): LAY['cells'].setdefault(k, LAY['cells'][v])          # names the builders of acts 1 and 2 ask for
import fen_kit                                                     # its shapes (planks, ropes, drapes, hulls, roofs with holes) work with any picture
os.environ['ART_SET'] = 'snow'
from fen_kit import *
from world_kit import fold
MAT.update(snow=1.6, snowblue=1.6, snowrock=1.5, dirtsnow=1.5, ice=1.6, icewhite=1.6, icedeep=1.6, frost=1.1, icicle=1.0, mud=1.2, flag_worn=1.0, barksnow=1.0, dullgold=.5, fur=.8, furdark=.8, coins=.7, boards=1.0, coffin=1.0, c_red=1., c_blue=1., c_green=1., rugdark=1., steel=.7)
[MAT.pop(k, None) for k in ('clayband', 'eelpot', 'fall', 'water', 'rose', 'cknot')]
COLD, COLDFIRE = '#c0f8e2', dict(fire='marsh', coal='ash')         # the king's fire: pale green-white
CH = 4.0                                                           # height of a cliff
def cold(x, y, z, r=6): return warm(x, y, z, r, COLD)

# ---------------------------------------------------------------- snow lying on things
def cap(m, x0, x1, y0, y1, z, h=.10, out=.03, rough=.02, tile='snow'):
    """A cushion of snow on a flat top."""
    w, d = x1 - x0 + out * 2, y1 - y0 + out * 2; b = min(h * .75, w * .3, d * .3); m.block((w, d, h), 'snowblue', ((x0 + x1) / 2, (y0 + y1) / 2, z), b, top=tile, side=tile, rough=min(rough, b * .4))
def pad(m, x, y, z, r, h=.10, n=7, sx=1, sy=1):
    """The same, round."""
    q = m.rng.uniform(.9, 1.1); m.loft([(x, y, z - .01, r * sx, r * sy), (x, y, z + h * .55, r * 1.02 * sx, r * 1.02 * sy), (x, y, z + h * q, r * .62 * sx, r * .62 * sy)], 'snow', n=n, caps=(False, True), tiles=['snowblue', 'snow'])
def ridge(m, a, b, w=.10, h=.07, tile='snow'):
    """A line of snow on a rail, a rope or a bough: two sloping faces and two ends."""
    a, b = V(*a), V(*b); d = norm(b - a); s = norm(np.cross(d, V(0, 0, 1))) * w / 2; u = V(0, 0, h); L = np.linalg.norm(b - a); I = [m.pt(p) for p in (a - s, b - s, b + s, a + s, a + u + d * h, b + u - d * h)]; k = min(1, L / 1.6); U = lambda *q: [m.uvp(tile, *v) for v in q]
    m.face([I[3], I[2], I[5], I[4]], U((0, 0), (k, 0), (k, .1), (0, .1))) ; m.face([I[1], I[0], I[4], I[5]], U((0, .3), (k, .3), (k, .4), (0, .4))); m.face([I[0], I[3], I[4]], U((0, 0), (.1, 0), (.05, .1))); m.face([I[2], I[1], I[5]], U((0, 0), (.1, 0), (.05, .1)))
def drift(m, x, y, r, h, sx=1., sy=1., n=8, z=0, turn=0, tile='snow'):
    """A soft heap; flat and wide."""
    with m.at((x, y, z), rz(turn)):
        o = m.rng.uniform(0, 1); R = [[], [], []]; g = m.rng
        for k in range(n):
            a = TAU * k / n + o; q = g.uniform(.86, 1.14)
            for i, (e, f) in enumerate(((1.0, -.03), (.70, .36), (.36, .80))): R[i].append(m.pt((math.cos(a) * r * e * q * sx, math.sin(a) * r * e * q * sy, f * h if i else -.03)))
        t = m.pt((0, 0, h)); S = max(3.2, r * 2.4); uv = lambda i: m.uvp(tile, .5 + (m.v[i] - m.v[t])[0] / S, .5 + (m.v[i] - m.v[t])[1] / S)
        for i in range(2):
            for k in range(n): j = (k + 1) % n; f = (R[i][k], R[i][j], R[i + 1][j], R[i + 1][k]); m.face([f[0], f[1], f[2]], [uv(q) for q in f[:3]]); m.face([f[0], f[2], f[3]], [uv(q) for q in (f[0], f[2], f[3])])
        for k in range(n): f = (R[2][k], R[2][(k + 1) % n], t); m.face(f, [uv(q) for q in f])
def icicles(m, a, b, n=8, L=.45, r=.035, tile='icicle'):
    """A fringe along the line a - b, hanging down; three-sided, every one another length."""
    a, b = V(*a), V(*b)
    for i in range(n):
        t = (i + m.rng.uniform(.2, .8)) / n; p = a + (b - a) * t; q = m.rng.uniform(.35, 1.05) * L * (1 if i % 3 else 1.25); w = r * (.6 + .7 * q / L); I = [m.pt(p + V(math.cos(k * TAU / 3) * w, math.sin(k * TAU / 3) * w, .01)) for k in range(3)]; e = m.pt(p - V(0, 0, q))
        for k in range(3): m.face([I[(k + 1) % 3], I[k], e], [m.uvp(tile, (k + 1) / 3, 1), m.uvp(tile, k / 3, 1), m.uvp(tile, (k + .5) / 3, max(0, 1 - q / .8))])
def profile(W, rise, over, thick=.14, sag=.12, kick=0., rows=2):
    """Height of the top of Model.gable's roof over the distance y from the ridge."""
    hw = W / 2; k = rise / hw; tw = over / (hw + over); lift = max(0, thick * .9 + .10 - thick * .5 + max(0, sag) * math.sin(math.pi * tw)); P = []
    for i in range(rows + 1): t = i / rows; P.append(((hw + over) * (1 - t), rise + thick * .5 - (hw + over) * k * (1 - t) - sag * math.sin(math.pi * t) + kick * (1 - t) ** 3 + lift))
    return lambda y: float(np.interp(abs(y), [p[0] for p in P[::-1]], [p[1] for p in P[::-1]]))
def snowslab(m, cx, cy, z, L, W, rise, axis='x', over=.3, thick=.14, sag=.12, kick=0., deep=.24, nx=9, bare=.28, ice=True, inset=.10, sides=(-1, 1), xs=None):
    """Deep snow on a roof made by Model.gable with the same numbers. Here and there it has slid off and shows the tiles (bare = how far up at most). Icicles at the eaves.
    xs = where its columns stand; keep them out of dormers, or a corner inside one makes a dark stripe."""
    f = profile(W, rise, over, thick, sag, kick); hw = W / 2 + over; g = m.rng; X = np.linspace(-L / 2 - over - .05 + inset, L / 2 + over + .05 - inset, nx + 1) if xs is None else xs
    with m.at((cx, cy, z), np.eye(3) if axis == 'x' else rz(90)):
        cols = []
        for i, x in enumerate(X):
            row = []; 
            for s in (-1, 1):
                e = g.uniform(-.02, .05) if s not in sides or g.random() > .55 else g.uniform(.3, 1) * bare; y0 = hw * (1 - max(e, 0)) + (.10 if e <= 0.05 else 0); d = deep * g.uniform(.8, 1.15); yt = y0 - .16; base = lambda y: f(min(abs(y), hw)) - (abs(y) - hw) * (rise / (W / 2)) * (abs(y) > hw)
                S = [(s * (y0 - .06), base(y0 - .06) - .05), (s * (y0 + .03), base(y0) + d * .45), (s * yt, base(yt) + d), (s * hw * .42, base(hw * .42) + d * g.uniform(.95, 1.2))]; row += S if s < 0 else S[::-1]
                if s < 0: row.append((0, f(0) + .16 + deep * g.uniform(.5, .75)))
            cols.append([(x, y, h) for y, h in row])
        for j0, j1, t in ((0, 1, 'snowblue'), (1, 7, 'snowroof'), (7, 8, 'snowblue')): skin(m, [r[j0:j1 + 1] for r in cols], t, True, 1.7)
        for r, s in ((cols[0], -1), (cols[-1], 1)):
            for a, b in zip(r, r[1:]): lo = lambda p: (p[0], p[1], min(p[2], f(min(abs(p[1]), hw)) - .05)); q = [lo(a), lo(b), b, a]; m.sheet(q if s > 0 else [q[1], q[0], q[3], q[2]], 'snowblue')
        if ice:
            for s in sides:
                k = 0 if s < 0 else 8
                for a, b in zip(cols, cols[1:]):
                    if abs(a[k][1]) > hw - .2 and abs(b[k][1]) > hw - .2 and g.random() < .8: icicles(m, (a[k][0] + .1, s * (hw - .02), f(hw) - thick * .6), (b[k][0] - .1, s * (hw - .02), f(hw) - thick * .6), 4, .50)
def roof(m, cx, cy, z, L, W, rise, tile='shingle', axis='x', over=.45, thick=.14, sag=.14, gwall='boardup', rows=2, deep=.26, bare=.28, nx=9, ice=True, kick=0., ends='beam', sides=(-1, 1), xs=None):
    """A pitched roof with its snow."""
    m.gable(cx, cy, z, L, W, rise, tile, axis=axis, over=over, thick=thick, sag=sag, gwall=gwall, rows=rows, kick=kick, ends=ends); snowslab(m, cx, cy, z, L, W, rise, axis, over, thick, sag, kick, deep, nx, bare, ice, sides=sides, xs=xs)
def leansnow(m, P, d=.16, nx=4, bare=.1):
    """Snow on one flat slope: P = bottom left, bottom right, top right, top left."""
    P = [V(*p) for p in P]; g = m.rng; n = norm(np.cross(P[1] - P[0], P[3] - P[0])); C = []
    for i in range(nx + 1):
        t = i / nx; a, b = P[0] + (P[1] - P[0]) * t, P[3] + (P[2] - P[3]) * t; u = norm(b - a); q = a + (b - a) * (g.uniform(0, bare)); C.append([q - n * .02, q - u * .05 + n * d * .5, q + u * .14 + n * d * g.uniform(.9, 1.1), b - u * .05 + n * d * .9, b + n * .0])
    skin(m, [r[:2] for r in C], 'snowblue'); skin(m, [r[1:] for r in C], 'snow')
    for r, s in ((C[0], 1), (C[-1], -1)): q = [m.pt(p) for p in r]; m.face(q[::-1] if s < 0 else q, [m.uvp('snowblue', .2 + .12 * i, .5 if i in (1, 2, 3) else .4) for i in range(5)][::-s if s < 0 else 1])
def snowfoot(m, x0, x1, y0, y1, n=10, r=.55, h=.30, skip=()):
    """Drifts blown against the foot of a building."""
    L = [(x0, y0, x1, y0), (x1, y0, x1, y1), (x1, y1, x0, y1), (x0, y1, x0, y0)]; per = [abs(a - c) + abs(b - d) for a, b, c, d in L]; tot = sum(per)
    for i in range(n):
        s = (i + m.rng.uniform(.2, .8)) / n * tot; k = 0
        while s > per[k]: s -= per[k]; k += 1
        a, b, c, d = L[k]; t = s / per[k]; x, y = a + (c - a) * t, b + (d - b) * t
        if any(q[0] < x < q[2] and q[1] < y < q[3] for q in skip): continue
        drift(m, x, y, r * m.rng.uniform(.8, 1.5), h * m.rng.uniform(.7, 1.3), 1.5 if k % 2 == 0 else .75, .75 if k % 2 == 0 else 1.5, 7)

def snowtop(m, f0=0, h=.08, up=.55, zmin=.15, tile='snow', S=2.2):
    """Snow on everything since face number f0 that looks upwards: the same faces again, a hand higher, with a blue rim. Call it outside m.at()."""
    F = []
    for f in m.f[f0:]:
        P = [m.v[i] for i in f]; n = norm(np.cross(P[1] - P[0], P[2] - P[0]))
        if n[2] > up and sum(P)[2] / len(P) > zmin: F.append(f)
    key = lambda i: tuple(np.round(m.v[i], 3)); E = {}; N = {}
    for f in F:
        for a, b in zip(f, f[1:] + f[:1]): E[key(a), key(b)] = (a, b)
    edge = {k for a, b in E if (b, a) not in E for k in (a, b)}; uv = lambda p: m.uvp(tile, fold(p[0] / S + .5), fold(p[1] / S + .5))
    def new(i):
        k = key(i)
        if k not in N: N[k] = m.pt(m.v[i] + V(0, 0, h * (.55 if k in edge else 1.15)))
        return N[k]
    for f in F: q = [new(i) for i in f]; m.face(q, [uv(m.v[i]) for i in q])
    for (ka, kb), (a, b) in E.items():
        if (kb, ka) not in E: m.face([a, b, N[kb], N[ka]], [m.uvp('snowblue', *u) for u in ((.1, .3), (.5, .3), (.5, .45), (.1, .45))])

# ---------------------------------------------------------------- pines
def tier(m, c, r, h, n=8, droop=.35, snow=True, load=1.):
    """One skirt of boughs: n pointed boughs that hang down, heavy with snow on top, dark below. c = where it joins the trunk (top)."""
    g = m.rng; o = g.uniform(0, TAU); top = [m.pt(V(*c) + V(math.cos(o + TAU * (k + .5) / (n * 2)) * r * .10, math.sin(o + TAU * (k + .5) / (n * 2)) * r * .10, 0)) for k in range(n * 2)]; mid, tip, low = [], [], []
    for k in range(n * 2):
        a = o + TAU * k / (n * 2); big = k % 2 == 0; q = r * (g.uniform(.88, 1.14) if big else g.uniform(.58, .68)); z = -h * (1 if big else .72) - (r * droop * g.uniform(.7, 1.2) if big else 0); d = V(math.cos(a), math.sin(a), 0)
        mid.append(m.pt(V(*c) + d * r * (.56 if big else .46) + V(0, 0, -h * (.40 if big else .58)))); tip.append(m.pt(V(*c) + d * q + V(0, 0, z))); low.append(m.pt(V(*c) + d * r * .20 + V(0, 0, -h * .80)))
    N = n * 2; T = 'needlesnow' if snow else 'needles'
    for k in range(N):
        j = (k + 1) % N; s0 = (k % 2) * .5; U = lambda s, t, tl=T: m.uvp(tl, s0 + s * .5, t)
        m.face([mid[k], mid[j], top[j], top[k]], [U(0, .62), U(1, .62), U(1, .98), U(0, .98)]); lo = .02 if snow else 0
        m.face([tip[k], tip[j], mid[j], mid[k]], [U(0, lo if k % 2 == 0 else .22), U(1, lo if k % 2 else .22), U(1, .62), U(0, .62)])
        m.face([tip[j], tip[k], low[k], low[j]], [U(1, 0, 'needles'), U(0, 0, 'needles'), U(0, .7, 'needles'), U(1, .7, 'needles')])
def stones(m, pts, tile='rock'):
    for x, y, r in pts: boulder(m, (x, y, 0), r, tile, n=6, rows=2)
def campstones(m, r=.55, n=9, s=.15):
    for i in range(n): a = TAU * i / n; boulder(m, (math.cos(a) * r, math.sin(a) * r, 0), s * m.rng.uniform(.85, 1.2), 'rock', n=6, rows=1)
