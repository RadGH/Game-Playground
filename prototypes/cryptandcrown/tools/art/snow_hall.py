"""Pack `hall`: the king's long hall. Ids start with hall-. The SAME 2 m grid, heights and names as the packs `crypt` and `sluice` (see world_crypt.py), so the same room code draws it:
floors fill cells, walls stand on the lines between cells, piers on the corner points; full walls 3.2 m, `-low` twins 0.5 m.
Stone to 1.1 m, a timber rail, dark boards between posts, a dull gold frieze under the top beam. The king's fires burn green-white; what people light burns warm."""
from snow_kit import *
import world_crypt as C
from world_crypt import H, LOW, T, EDGE, CORNER, TILE, FLAGS, slabs, bed, LAYS, flat, plinth, frieze, cut, wallinfo
from fen_sluice import notubes
R0, R1, TOP = 1.10, 1.24, 2.70                                     # the rail: stone below, boards above; the frieze starts at TOP
def ren(q):
    """Act 1's builders write crypt- names into the manifest; here they belong to the hall."""
    if isinstance(q, str): return q.replace('crypt-', 'hall-').replace('-urn-', '-pot-').replace('hall-sarcophagus', 'hall-tomb')
    if isinstance(q, dict): return {k: ren(v) for k, v in q.items()}
    if isinstance(q, (list, tuple)): return type(q)(ren(v) for v in q)
    return q
def named(fn):
    def go(): m = fn(); m.info = ren(m.info); return m
    return go
def chill(fn, always=False):
    """Built with the king's cold fire, and its light to match."""
    def go():
        with swapped(**COLDFIRE): m = fn()
        q = m.info.get('light'); q and q.update(color=COLD); return m
    return go
def done(m, fp, soft=1., **k): m.soft = soft; return info(m, footprint=fp, **k)

# ---------------------------------------------------------------- floors
def floor(i):
    def fn(): m = Model(f'hfloor-{i}'); bed(m); slabs(m, LAYS[i], tiles=(FLAGS, FLAGS, FLAGS + ('flag_worn',), FLAGS + ('flag_worn', 'flag_crack'))[i]); flat(m); return m
    return fn
def floor_worn():
    """Hollowed by three hundred years of boots; ash and straw in the joints."""
    m = Model('hfloor-worn'); bed(m, -.045); slabs(m, LAYS[2], tiles=('flag_worn', 'flag_worn', 'flag_crack'), sink=.035, bev=.035, rough=.006); g = m.rng
    for k in range(7): x, y, t = g.uniform(-.8, .8), g.uniform(-.8, .8), g.uniform(0, TAU); m.beam((x, y, .012), (x + math.cos(t) * .22, y + math.sin(t) * .22, .010), .016, .010, 'hay', caps=False)
    flat(m); return m
def floor_boards():
    """Oak boards along y, for the middle of the hall; they run on from cell to cell."""
    m = Model('hfloor-boards'); bed(m); g = m.rng
    for i in range(7):
        w = 2 / 7; x = -1 + (i + .5) * w; cut_ = g.uniform(-.6, .6)
        for a, b in ((-1, cut_), (cut_, 1)):
            q = g.uniform(.80, 1.08)
            with tinted(wood=(q, q, q)): m.block((w - .012, b - a - .008, .09), 'wood', (x, (a + b) / 2, -.09 - g.uniform(0, .010)), .012, faces='yYxXZ')
    nails(m, [(-1 + (i + .5) * 2 / 7 + s * .07, y, -.002) for i in range(7) for s in (-1, 1) for y in (-.93, .93)], .014); flat(m); return m
def floor_rug():
    """A woven rug, blue in a red and gold border, with a knot in the middle; one cell."""
    m = Model('hfloor-rug'); bed(m); slabs(m, LAYS[1], sink=.014); w, d, e = .84, .70, .24; z = .020
    for s in (-1, 1):
        q = [(-s * (w - e), s * (d - e)), (s * (w - e), s * (d - e)), (s * w, s * d), (-s * w, s * d)]; I = [m.pt((x, y, z)) for x, y in (q[0], q[1], q[2], q[3])][::s]; u = [(.5, 0), (.5, 1), (0, 1), (0, 0)]
        for a in (0, 1):                                           # long and short borders, mitred; the gold line lies outside
            A, B, O, P = ((-1, 1, d, w) if a == 0 else (-1, 1, w, d)); k = s if a == 0 else -s; F = lambda along, out: (along * 1., s * out) if a == 0 else (s * out, along * 1.); p = [F(-k * P, O), F(k * P, O), F(k * (P - e), O - e), F(-k * (P - e), O - e)]; p = p[::-1]; m.face([m.pt((x, y, z)) for x, y in p], [m.uvp('carpet_edge', *v) for v in ((1, .15), (1, .85), (0, 1), (0, 0))])
        for k in range(12): y = -d + .06 + k * .115; m.face([m.pt((s * w, y - s * .035, z)), m.pt((s * (w + .11), y, .004)), m.pt((s * w, y + s * .035, z))], [m.uvp('gold', *u) for u in ((0, 1), (.5, 0), (1, 1))])
        m.sheet([(-s * w, -s * d, 0), (s * w, -s * d, 0), (s * w, -s * d, z), (-s * w, -s * d, z)], 'rugdark')
    m.sheet([(-w + e, -d + e, z), (w - e, -d + e, z), (w - e, d - e, z), (-w + e, d - e, z)], 'c_blue', full=True); r = .36
    with tinted(knot=(1.0, .86, .60)): m.face([m.pt(p) for p in ((0, -r, z + .004), (r, 0, z + .004), (0, r, z + .004), (-r, 0, z + .004))], [m.uvp('knot', *u) for u in ((.1, .1), (.9, .1), (.9, .9), (.1, .9))])
    flat(m); return m
def floor_fur():
    """The hide of a great white bear on the slabs."""
    m = Model('hfloor-fur'); bed(m); slabs(m, LAYS[0], sink=.014)
    O = [(0, -.95, .07), (.17, -.80, .09), (.20, -.55, .07), (.55, -.78, .02), (.80, -.62, .02), (.50, -.25, .05), (.46, .15, .05), (.78, .50, .02), (.62, .72, .02), (.26, .52, .05), (.10, .80, .03), (-.10, .80, .03), (-.26, .52, .05), (-.62, .72, .02), (-.78, .50, .02), (-.46, .15, .05), (-.50, -.25, .05), (-.80, -.62, .02), (-.55, -.78, .02), (-.20, -.55, .07), (-.17, -.80, .09)]; O = [tuple((1 - t) * V(*O[i]) + t * V(*O[(i + 1) % 21])) for i in range(21) for t in (.25, .75)]      # round corners
    c = [(x * .5, y * .55, z * .5 + .06) for x, y, z in O]; n = len(O); uv = lambda p: m.uvp('fur', .5 + p[0] * .55, .5 + p[1] * .5); a, b, l = [m.pt(p) for p in O], [m.pt(p) for p in c], [m.pt((p[0] * .98, p[1] * .98, .0)) for p in O]; t = m.pt((0, -.02, .10))
    for i in range(n):
        j = (i + 1) % n; m.face([a[i], a[j], b[j], b[i]], [uv(p) for p in (O[i], O[j], c[j], c[i])]); m.face([b[i], b[j], t], [uv(c[i]), uv(c[j]), uv((0, 0))]); m.face([l[i], l[j], a[j], a[i]], [m.uvp('furdark', *u) for u in ((0, 0), (.3, 0), (.3, .1), (0, .1))])
    m.loft([(0, -.60, .10, .15, .08), (0, -.78, .13, .16, .10), (0, -.95, .11, .10, .07), (0, -1.0, .10, .05, .04)], 'fur', n=7, auto=True, up=(0, 0, 1)); [m.ball((s * .12, -.72, .21), (.05, .03, .05), 'fur', n=5, rows=1) for s in (-1, 1)]; m.ball((0, -.995, .12), .03, 'void', n=5, rows=1); flat(m); return m

# ---------------------------------------------------------------- walls
def span(m, a, b, z0, z1, v=0, sides='yY'):
    """Wall faces from a to b (x), stone under the rail and boards over it, each row at the same height in every piece."""
    for tile, lo, hi, base in (('crypt', max(z0, .28), min(z1, R0), .3), ('boardup', max(z0, R0), min(z1, TOP + .02), 1.2)):
        if hi - lo < .01 or b - a < .01: continue
        if 'y' in sides: course(m, (a, -T), (b, -T), lo, hi, tile, v * 2 + a + 1, base)
        if 'Y' in sides: course(m, (b, T), (a, T), lo, hi, tile, v * 2 + 6 + 1 - b, base)
def bars(m, a=-1, b=1, sides='yY', posts=(0,), ends=True, z1=TOP):
    """The rail and the posts that stand on it; half a post at each end."""
    for s, f in ((-1, 'y'), (1, 'Y')):
        if f not in sides: continue
        y = s * (T + .03); m.box((b - a, .13, R1 - R0), 'beam', ((a + b) / 2, y, (R0 + R1) / 2), faces=f + 'zZ')
        for x, w in [(p, .20) for p in posts] + ([(-.95, .10), (.95, .10)] if ends else []): m.box((w, .10, z1 - R1), 'beam', (x, s * (T + .025), (R1 + z1) / 2), faces=f + 'xX')
def topbeam(m, a=-1, b=1, W=1):
    """The plate beam on top, seen all day from above: two beams with boards between them."""
    for s, f in ((-1, 'y'), (1, 'Y')): m.box((b - a, .20, .20), 'beam', ((a + b) / 2, s * .24, 3.10), faces=f + 'Z' + 'xX')
    m.box((b - a, .29, .15), 'wood', ((a + b) / 2, 0, 3.095), faces='ZxX')
    for x in np.arange(a + .5, b, 1.0): m.box((.16, .74, .07), 'beam', (x, 0, 3.215), faces='xXyYZ')
def endwalls(m):
    for s in (-1, 1): p, q = ((s, -T), (s, T)) if s > 0 else ((s, T), (s, -T)); course(m, p, q, 0, R0, 'crypt', 0); course(m, p, q, R0, 3.0, 'boardup', 0, 1.2)
def base(m, v=0, posts=(0,), n=6, keep=None, sides='yY'):
    """A whole wall: everything but its decoration."""
    plinth(m, -1, 1); span(m, -1, 1, .28, TOP, v); endwalls(m); bars(m, posts=posts); frieze(m); topbeam(m); raised(m, T, n, v=v, rows=(0, 2), keep=keep)
def lowwall(m, v=0): cut(m, v); [m.block((.22, .66, .20), 'wood', (x, 0, .34), .02, top='rings', rough=.008) for x in (0,)]
def knobs(m, P, r=.035): [m.loft([(x, y, z, r), (x, y + (-.03 if y < 0 else .03), z, r * .5)], 'dullgold', n=6, auto=True) for x, y, z in P]
def wall(v, low=False):
    """0: boards and a post. b: braces like a ship's ribs. c: a carved panel in a gold frame."""
    def fn():
        m = Model(f'hwall-{v}-{low}')
        if low: lowwall(m, v); wallinfo(m); return m
        base(m, v, (0,) if v < 2 else (-.48, .48))
        for s, f in ((-1, 'y'), (1, 'Y')):
            y = s * (T + .022)
            if v == 1: [m.beam((q * .88, y, R1 + .05), (q * .12, y, TOP - .10), .085, .15, 'beam', caps=False, up=(0, s, 0)) for q in (-1, 1)]; knobs(m, [(0, s * (T + .075), z) for z in (1.42, 2.52)])
            if v == 2: m.block((.72, .05, 1.16), 'dullgold', (0, s * (T + .012), 1.38), .015, faces=f + 'xXZz'); m.block((.60, .05, 1.04), 'beast', (0, s * (T + .03), 1.44), .01, faces=f + 'xXZ')
        wallinfo(m, 'hall-wall%s-low' % ('' if v == 0 else '-' + 'abc'[v])); return m
    return fn
def pier(kind, low=False):
    """Stone foot, a square post of oak with bands of dull gold. Same square as in the crypt: hides every joint, needs no turning."""
    def fn():
        m = Model(f'hpier-{kind}-{low}'); h = LOW + .12 if low else 3.05; m.block((.90, .90, .26), 'flag_b', (0, 0, 0), .05, top='flag_d', rough=.004); m.block((.82, .82, .30), 'cstone', (0, 0, .24), .05, rough=.004)
        if low: m.block((.66, .66, .10), 'wood', (0, 0, h - .10), .03, top='rings', rough=.01)
        else:
            w = .74; m.block((w, w, h - .50), 'wood', (0, 0, .52), .06, faces='xXyY'); [m.box((w + .05, w + .05, .12), 'dullgold', (0, 0, z), faces='xXyYzZ') for z in (.66, 2.62)]
            for f in 'yXYx':
                with facing(m, 0, 0, 0, f):
                    if kind == 'out': m.block((.50, .05, 1.0), 'beast', (0, -w / 2 - .01, 1.15), .012, faces='xXyZ')
                    if kind == 'end': m.block((.46, .06, .46), 'knot', (0, -w / 2 - .01, 1.62), .012, faces='xXyZ'); m.block((.30, .05, .5), 'wood', (0, -w / 2 - .005, .95), .02, faces='xXyZ')
                    if kind == 'in': [m.box((.05, .03, 1.75), 'irondark', (x, -w / 2 - .008, 1.64), faces='xXy') for x in (-.2, .2)]
            m.block((.88, .88, .12), 'wood', (0, 0, h), .03); m.block((.98, .98, .14), 'dullgold', (0, 0, h + .11), .04, top='wood')
            if kind != 'in': m.loft([(0, 0, h + .24, .34), (0, 0, h + .36, .20), (0, 0, h + .40, .14)], 'dullgold' if kind == 'out' else 'wood', n=4, sq=9, caps=(False, True))
        m.info.update(solid=True, footprint=[.9, .9], cell=CORNER); m.soft = 1.0
        if not low: m.info['low'] = {'in': 'hall-wall-corner-in-low', 'out': 'hall-wall-corner-out-low', 'end': 'hall-wall-end-low'}[kind]
        return m
    return fn
def torch(low=False):
    def fn():
        m = Model('hwall-torch' + str(low))
        if low: cut(m, 1); [m.beam((math.cos(a) * .15, math.sin(a) * .15, .44), (math.cos(a) * .12, math.sin(a) * .12, .64), .025, tile='irondark') for a in (.5, 2.6, 4.7)]; m.loft([(0, 0, .56, .09), (0, 0, .64, .18), (0, 0, .71, .20), (0, 0, .71, .17), (0, 0, .68, .16)], 'dullgold', n=9, capt='coal'); flames(m, 0, 0, .68, .15, .48); wallinfo(m, light=cold(0, 0, 1.1, 6)); return m
        base(m, 1, (-.36, .36)); m.block((.48, .08, 1.02), 'flag_d', (0, -T - .01, 1.30), .03, faces='xXyZ', rough=.004); m.block((.34, .05, .34), 'knot', (0, -T - .05, 1.90), .012, faces='xXyZ'); sconce(m, 0, -T - .05, 1.72, .52); wallinfo(m, 'hall-wall-torch-low', d=.9, light=cold(0, -.6, 2.2, 7)); return m
    return chill(fn)
def tatter(m, x0, x1, z1, z0, y, tile='banner_a', n=5, rows=4, wave=.05, rag=.30, side=1, phase=0.):
    """A torn banner that hangs from z1 down to about z0. Seen from both sides; the picture keeps its size however much is torn off."""
    g = m.rng; W = x1 - x0; L = z1 - z0; end = [L * (1 - (g.uniform(0, rag) if j % 2 else g.uniform(.0, rag * .35))) for j in range(n)]; P = [[(x0 + W * j / (n - 1), y + wave * math.sin(j * 1.9 + i * .8 + phase) * (.3 + i / rows), z1 - end[j] * i / rows) for j in range(n)] for i in range(rows + 1)]
    A = [[m.pt(p) for p in r] for r in P]; B = [[m.pt(p) for p in r] for r in P]; uv = lambda p: m.uvp(tile, (p[0] - x0) / W, max(0, min(1, 1 - (z1 - p[2]) / L)))
    for i in range(rows):
        for j in range(n - 1): q = [(i + 1, j), (i + 1, j + 1), (i, j + 1), (i, j)]; u = [uv(P[a][b]) for a, b in q]; m.face([A[a][b] for a, b in q], u); m.face([B[a][b] for a, b in q][::-1], u[::-1])
def wall_banner(low=False):
    def fn():
        m = Model('hwall-banner' + str(low))
        if low: lowwall(m, 1); wallinfo(m, d=.8); return m
        base(m, 1, ()); y = -T - .10; m.tube([(-.62, y, 2.62), (.62, y, 2.62)], .028, 'dullgold', n=6); [m.ball((s * .64, y, 2.62), .05, 'dullgold', n=6, rows=2) for s in (-1, 1)]; [m.beam((s * .40, -T, 2.66), (s * .40, y - .02, 2.62), .05, .05, 'irondark') for s in (-1, 1)]; tatter(m, -.52, .52, 2.62, .70, y - .01, 'banner_a', rag=.18, wave=.035); wallinfo(m, 'hall-wall-banner-low', d=.8); return m
    return fn
def disc(m, c, r, tile, d=(0, -1, 0), th=.05, dome=.07, n=12, rim='irondark'):
    """A round shield whose picture looks along d."""
    with m.at(c, aim(norm(V(*d)))): m.loft([(0, 0, -th, r * .96), (0, 0, 0, r), (0, 0, .02, r * .94)], rim, n=n, caps=(True, False)); m.loft([(0, 0, .018, r * .95), (0, 0, dome, r * .55)], tile, n=n, caps=(False, True), capt=tile) if False else shieldface(m, r * .95, dome, tile, n); m.loft([(0, 0, dome, r * .22), (0, 0, dome + .06, r * .14)], 'dullgold', n=8, caps=(False, True))
def shieldface(m, r, dome, tile, n):
    A = [TAU * k / n for k in range(n)]; U = lambda q, a: m.uvp(tile, .5 + .5 * q * math.cos(a), .5 + .5 * q * math.sin(a)); o = [m.pt((math.cos(a) * r, math.sin(a) * r, .018)) for a in A]; i = [m.pt((math.cos(a) * r * .5, math.sin(a) * r * .5, dome)) for a in A]; m.face(i, [U(.5, a) for a in A])
    for k in range(n): j = (k + 1) % n; m.face([o[k], o[j], i[j], i[k]], [U(1, A[k]), U(1, A[j]), U(.5, A[j]), U(.5, A[k])])
def axe(m, a, b, L=.34):
    """A long axe from its foot a to its head b."""
    a, b = V(*a), V(*b); d = norm(b - a); m.tube([a, b], .020, 'ropewood', n=5); s = norm(np.cross(d, V(0, -1, 0))); c = b - d * .16; P = [c - d * .08, c + d * .08, c + s * L * .75 + d * .22, c + s * L * .95, c + s * L * .75 - d * .22]; y = V(0, .018, 0)
    F, K = [m.pt(p - y) for p in P], [m.pt(p + y) for p in P]; u = [(.1, .4), (.1, .6), (.8, .9), (1, .5), (.8, .1)]
    for I, rev in ((F, 1), (K, 0)):
        n = np.cross(m.v[I[1]] - m.v[I[0]], m.v[I[2]] - m.v[I[0]]); ok = (n[1] < 0) == bool(rev); m.face(I if ok else I[::-1], [m.uvp('iron', *q) for q in (u if ok else u[::-1])])
def wall_shield(low=False):
    def fn():
        m = Model('hwall-shield' + str(low))
        if low: lowwall(m, 2); wallinfo(m, d=.8); return m
        base(m, 2, ()); y = -T - .06; axe(m, (-.62, y, 1.32), (.55, y, 2.58)); axe(m, (.62, y - .05, 1.32), (-.55, y - .05, 2.58)); disc(m, (0, y - .11, 1.96), .40, 'shield_a'); [disc(m, (s * .72, -T - .05, 1.52), .19, 'shield_b', n=9, dome=.05) for s in ()]; wallinfo(m, 'hall-wall-shield-low', d=.9); return m
    return fn
def wall_window(low=False):
    """A tall window of old blue glass: moonlight on snow comes in."""
    def fn():
        m = Model('hwall-window' + str(low)); x, z0, z1 = .40, 1.34, 2.50
        if low: lowwall(m, 2); wallinfo(m); return m
        plinth(m, -1, 1); [span(m, a, b, c, d, 2) for a, b, c, d in ((-1, -x, .28, TOP), (x, 1, .28, TOP), (-x, x, .28, z0), (-x, x, z1, TOP))]; endwalls(m); bars(m, posts=()); frieze(m); topbeam(m); raised(m, T, 6, v=2, rows=(0, 2))
        for s in (-1, 1): m.block((.15, .68, z1 - z0 + .04), 'beam', (s * (x + .05), 0, z0 - .02), .02, faces='xXyY')
        m.block((1.12, .78, .11), 'cstone', (0, 0, z0 - .10), .03, rough=.004); m.block((1.04, .74, .14), 'wood', (0, 0, z1 - .02), .03); m.sheet([(-x, .30, z1 - .02), (x, .30, z1 - .02), (x, -.30, z1 - .02), (-x, -.30, z1 - .02)], 'wood')
        for s in (-1, 1): q = [(-s * -x, s * .07, z0), (-s * x, s * .07, z0), (-s * x, s * .07, z1), (-s * -x, s * .07, z1)]; m.sheet(q, 'windowblue', full=True); m.box((.05, .05, z1 - z0), 'irondark', (0, s * .10, (z0 + z1) / 2), faces='xXyY'); [m.box((.8, .05, .04), 'irondark', (0, s * .10, z), faces='zZyY') for z in (1.72, 2.10)]
        cap(m, -.34, .05, -.33, -.14, z0, .05, 0); wallinfo(m, 'hall-wall-window-low', d=.8, light=warm(0, -.7, 1.9, 5, '#8fb8ff')); return m
    return fn
def goblet(m, x, y, z, k=1., tile='dullgold'): m.loft([(x, y, z, .050 * k), (x, y, z + .015 * k, .045 * k), (x, y, z + .05 * k, .014 * k), (x, y, z + .09 * k, .016 * k), (x, y, z + .13 * k, .052 * k), (x, y, z + .20 * k, .055 * k)], tile, n=7, capt='void')
def wall_niche(low=False):
    """A carved cupboard in the wall: the cups and the skull of an older king, two candles."""
    def fn():
        m = Model('hwall-niche' + str(low)); x, z0, z1, B = .66, .98, 2.34, .14
        if low: plinth(m, -1, 1, sides='Y'); cut(m, 0); m.block((1.5, .24, .46), 'wood', (0, -T - .06, 0), .03, top='boards'); wallinfo(m, d=1.0); return m
        plinth(m, -1, 1, sides='Y'); [plinth(m, a, b, sides='y') for a, b in ((-1, -.78), (.78, 1))]; span(m, -1, 1, .28, TOP, 3, 'Y'); [span(m, a, b, .28, TOP, 3, 'y') for a, b in ((-1, -x), (x, 1))]; span(m, -x, x, z1, TOP, 3, 'y'); endwalls(m); bars(m, sides='Y'); frieze(m); topbeam(m)
        for s in (-1, 1): m.block((.17, .34, z1 + .06), 'wood', (s * (x + .05), -T - .06, 0), .025, faces='xXyZ'); q = [(s * x, -T, z0), (s * x, B, z0), (s * x, B, z1), (s * x, -T, z1)]; m.sheet(q if s < 0 else q[::-1], 'boards'); m.box((.05, .11, R1 - R0), 'beam', (s * .93, -T - .02, (R0 + R1) / 2), faces='yzZ') if False else None
        for s in (-1, 1): m.block((.66, .08, .78), 'beast', (s * .33, -T - .10, .14), .012, faces='xXy', side='wood')
        m.block((1.34, .30, .14), 'wood', (0, -T - .05, 0), .02); m.block((1.48, .66, .07), 'boards', (0, -.16, .92), .015); m.block((1.62, .44, .16), 'dullgold', (0, -T - .06, z1), .03, side='wood', top='wood'); m.block((.44, .05, .28), 'knot', (0, -T - .30, z1 - .05), .01, faces='xXyZ')
        with tinted(boards=(.42, .42, .46)): m.sheet([(-x, B, z0), (x, B, z0), (x, B, z1), (-x, B, z1)], 'boards')
        m.sheet([(-x, B, z1), (x, B, z1), (x, -T, z1), (-x, -T, z1)], 'void'); m.block((1.30, .30, .05), 'boards', (0, -.02, 1.66), .01)
        skull(m, 0, -.16, .99, .15); m.loft([(0, -.15, 1.155, .088), (0, -.15, 1.20, .094), (0, -.15, 1.20, .080)], 'gold', n=8, caps=(False, False)); [m.loft([(math.cos(a) * .09, -.15 + math.sin(a) * .09, 1.19, .016), (math.cos(a) * .098, -.15 + math.sin(a) * .098, 1.26, 0)], 'gold', n=3, caps=(False, False)) for a in np.arange(6) * TAU / 6]
        [goblet(m, *p, k=1.25) for p in ((-.30, -.20, .99), (.34, -.14, .99), (-.42, -.04, 1.71), (.05, -.06, 1.71))]; m.loft([(.36, -.04, 1.71, .07), (.36, -.04, 1.85, .11), (.36, -.04, 1.97, .05), (.36, -.04, 2.04, .065)], 'bronze', n=8, capt='void'); m.block((.24, .18, .09), 'leather', (-.16, -.03, 1.71), .01, side='pages'); candle(m, -.50, -.30, .99, .22, .035); candle(m, .52, -.28, .99, .15, .035); wallinfo(m, 'hall-wall-niche-low', d=1.0, light=warm(0, -.6, 1.5, 4)); return m
    return fn
def wall_hearth(low=False):
    """A great fireplace: stone cheeks, an oak lintel with a carved face, a hood up to the beam. This fire is warm."""
    def fn():
        m = Model('hwall-hearth' + str(low)); r, Y = .56, -.72
        def fire(k=1.):
            [log(m, a, b, .065, 6) for a, b in (((-.36, -.42, .24), (.34, -.34, .24)), ((-.30, -.24, .24), (.36, -.22, .25)), ((-.24, -.46, .34), (.26, -.16, .37)))]; lump(m, (0, -.30, .15), .30, 'coal', 9, 1, .2, (1.3, .8, .3)); flames(m, 0, -.30, .24, .24, .62 * k); [m.beam((s * .30, -.62, .15), (s * .30, -.12, .18), .04, .04, 'irondark') for s in (-1, 1)]; [m.loft([(s * .30, -.64, .14, .03), (s * .30, -.64, .42, .025), (s * .30, -.64, .46, .045), (s * .30, -.64, .52, 0)], 'irondark', n=6) for s in (-1, 1)]
        m.block((1.96, .62, .15), 'flag_b', (0, -.56, 0), .04, rough=.004); plinth(m, -1, 1, sides='Y')
        if low:
            span(m, -1, 1, .28, .42, 0, 'Y'); endw = [(1, -T), (1, T)]
            for s in (-1, 1): m.block((.34, .84, .36), 'cstone', (s * .76, -.28, .14), .04, top='flag_d', rough=.006)
            C.row(m, -1, 1, .19, .30, .24, .2, 3, 'cstone', top=FLAGS, bev=.03, rough=.006); m.sheet([(-.60, .07, .14), (.60, .07, .14), (.60, .07, .42), (-.60, .07, .42)], 'wallfill'); fire(.9); wallinfo(m, d=1.7, light=warm(0, -.5, 1.0, 8)); return m
        span(m, -1, 1, .28, TOP, 0, 'Y'); [span(m, a, b, .28, TOP, 0, 'y') for a, b in ((-1, -.80), (.80, 1))]; endwalls(m); bars(m, sides='Y'); frieze(m, sides='Y'); topbeam(m); [frieze(m, a, b, 'y') for a, b in ((-1, -.60), (.60, 1))]
        for s in (-1, 1):
            for i in range(3): m.block((.32 if i % 2 else .36, .52, .36), ('cstone', 'flag_a', 'flag_d')[i], (s * (r + .17), -.47, .14 + i * .355), .03, rough=.005)
            q = [(s * r, -T, .14), (s * r, .08, .14), (s * r, .08, 1.25), (s * r, -T, 1.25)]; m.sheet(q if s < 0 else q[::-1], 'wallfill')
            [m.sheet([(s * .93, Y + .18, .14), (s * .93, -T, .14), (s * .93, -T, 1.2), (s * .93, Y + .18, 1.2)][::s], 'flag_b') for _ in ()]
        with tinted(wallfill=(.45, .36, .32)): m.sheet([(-r, .08, .14), (r, .08, .14), (r, .08, 1.25), (-r, .08, 1.25)], 'wallfill')
        m.sheet([(-r, .08, 1.24), (r, .08, 1.24), (r, -.7, 1.24), (-r, -.7, 1.24)], 'void'); m.block((1.92, .58, .26), 'wood', (0, -.50, 1.20), .04); [m.box((.10, .61, .29), 'dullgold', (s * .78, -.50, 1.33)) for s in (-1, 1)]; m.block((.46, .06, .30), 'knot', (0, -.80, 1.18), .012, faces='xXyZ')
        m.loft([(0, -.45, 1.46, .84, .30), (0, -.38, 2.1, .62, .20), (0, -.34, 3.02, .56, .17)], 'cstone', n=4, sq=9, caps=(False, False), wrap=3, phase=math.pi / 4) if False else hood(m); m.block((1.30, .40, .16), 'cstone', (0, -.34, 3.0), .04, top='flag_d')
        disc(m, (0, -.66, 2.02), .26, 'shield_b', (0, -1, .25), n=10); fire(); [goblet(m, x, -.60, 1.46, 1.2) for x in (-.62, .70)]; candle(m, -.76, -.56, 1.46, .18, .035); candle(m, .56, -.66, 1.46, .11, .035); wallinfo(m, 'hall-wall-hearth-low', d=1.7, light=warm(0, -.95, 1.0, 9)); return m
    def hood(m):
        P = [(1.46, .86, -.74), (2.20, .60, -.50), (3.02, .58, -.48)]
        for (z0, w0, y0), (z1, w1, y1) in zip(P, P[1:]):
            m.sheet([(-w0, y0, z0), (w0, y0, z0), (w1, y1, z1), (-w1, y1, z1)], 'ashlar')
            for s in (-1, 1): q = [(s * w0, y0, z0), (s * w0, -T, z0), (s * w1, -T, z1), (s * w1, y1, z1)]; m.sheet(q if s > 0 else q[::-1], 'ashlar')
    return fn
def wall_cracked(low=False):
    """A storm has torn these boards out: you look into the dark, snow has blown in and lies on the floor."""
    def fn():
        m = Model('hwall-cracked' + str(low)); g = m.rng
        if low: lowwall(m, 3); drift(m, .1, -.42, .55, .22, 1.2, .5, 8); m.block((.9, .16, .04), 'wood', (-.1, -.50, .16), .01); wallinfo(m, d=1.3); return m
        a, b, z0, z1 = -.52, .50, 1.12, 2.42; plinth(m, -1, 1); span(m, -1, 1, .28, TOP, 6 / 2, 'Y'); [span(m, *q, 3, 'y') for q in ((-1, a, .28, TOP), (b, 1, .28, TOP), (a, b, .28, z0), (a, b, z1, TOP))]; endwalls(m); bars(m, sides='Y'); frieze(m); topbeam(m); raised(m, T, 5, v=3, rows=(0, 2))
        for x0, x1 in ((-1, a), (b, 1)): m.box((x1 - x0, .13, R1 - R0), 'beam', ((x0 + x1) / 2, -T - .03, (R0 + R1) / 2), faces='yzZxX'); m.box((.10, .10, TOP - R1), 'beam', (-.95 if x0 < 0 else .95, -T - .025, (R1 + TOP) / 2), faces='yxX')
        m.sheet([(a, .1, z0), (b, .1, z0), (b, .1, z1), (a, .1, z1)], 'void'); q = [(a, -T, z0), (a, .1, z0), (a, .1, z1), (a, -T, z1)]; m.sheet(q, 'wood'); m.sheet([(b, .1, z0), (b, -T, z0), (b, -T, z1), (b, .1, z1)], 'wood'); m.sheet([(a, .1, z1), (b, .1, z1), (b, -T, z1), (a, -T, z1)], 'void')
        for i in range(5):                                         # stumps of the boards, pointed and split
            w = (b - a) / 5; x = a + (i + .5) * w
            for lo, s, L in ((z0 - .04, 1, g.uniform(.10, .42)), (z1 + .04, -1, g.uniform(.10, .46))): k = g.uniform(-.4, .4) * w; P = [(-w / 2 + .01, 0), (w / 2 - .01, 0), (w / 2 - .01, L * g.uniform(.4, .8)), (k, L), (-w / 2 + .01, L * g.uniform(.4, .8))]; M = m.at((x, -T - .015, lo), rx(g.uniform(-9, 5)) if s > 0 else ry(180) @ rx(g.uniform(-9, 5))); M.__enter__(); m.plate(P, .045, 'boardsgrey', edge='ropewood'); M.__exit__()
        M = m.at((.20, -.44, 1.05), ry(-28) @ rx(-14)); M.__enter__(); m.plate([(-.09, -1.0), (.08, -1.0), (.09, .55), (.02, .72), (-.09, .5)], .045, 'boardsgrey', edge='ropewood'); M.__exit__(); plank(m, (-.42, -.56, .05), (.95, .19, .045), 24, 'boardsgrey', 3); cap(m, a + .04, b - .04, -T - .02, .06, z0 - .02, .13, 0, .03); drift(m, -.05, -.46, .62, .30, 1.15, .55, 9); drift(m, .55, -.50, .34, .15, 1, .7, 7); drift(m, -.66, -.48, .30, .12, 1, .7, 7); icicles(m, (a + .05, -T - .05, z1 + .01), (b - .05, -T - .05, z1 + .01), 5, .30)
        wallinfo(m, 'hall-wall-cracked-low', d=1.3, light=warm(0, -.6, 1.7, 3.5, '#9cc0ff')); return m
    return fn
def great_doors_low(open_=False):
    """The same doors cut down to 0.5 m."""
    def fn():
        m = Model('great-doors-low' + str(open_)); r = 1.45
        for s in (-1, 1):
            m.block((.56, .96, .42), 'cstone', (s * (r + .28), 0, 0), .05, rough=.005); m.block((.48, .80, .14), 'wood', (s * (r + .29), 0, .40), .03, top='rings', rough=.01)
            with m.at((s * r, .02, 0), rz(-s * 98 if open_ else 0)), m.at((-s * r / 2, 0, 0)):
                n = 5; w = (r - .02) / n; [m.block((w - .006, .13, .44 + m.rng.uniform(-.03, .04)), 'wood', ((i - 2) * w, 0, .03), .010, faces='xXyYZ', rough=.006) for i in range(n)]; m.box((r - .05, .17, .13), 'dullgold', (0, 0, .30)); [knobs(m, [(x, f * .085, .30) for x in (-.55, -.18, .18, .55)], .03) for f in (-1, 1)]
        q = great_doors(open_)().info; m.info.update({k: v for k, v in q.items() if k not in ('open', 'low')}); m.info.update(open='hall-great-doors-open-low') if not open_ else None; m.soft = .8; return m
    return fn
def great_doors(open_=False):
    """The doors of the king's hall, two cells wide: oak leaves of 1.5 x 2.7 m with gold bands and beasts, in a frame of whole trunks. Open: both leaves stand back to +Y; the same foot."""
    def fn():
        m = Model('great-doors' + str(open_)); X, r, h = 2.0, 1.45, 2.72
        for s in (-1, 1):
            m.block((.56, .96, .42), 'cstone', (s * (r + .28), 0, 0), .05, rough=.005); m.block((.48, .80, h + .30), 'wood', (s * (r + .29), 0, .40), .07); [m.box((.53, .85, .12), 'dullgold', (s * (r + .29), 0, z)) for z in (.62, 1.72, 2.70)]
            for f in (-1, 1):
                with m.at((s * (r + .29), 0, 0), rz(0 if f < 0 else 180)): m.block((.38, .05, .84), 'beast', (0, -.41, .76), .012, faces='xXyZ'); m.block((.36, .05, .36), 'knot', (0, -.41, 2.02), .012, faces='xXyZ')
        m.block((4.0, .74, .42), 'wood', (0, 0, h + .02), .05); [band(m, (-2, -.375), (2, -.375), h + .07, h + .39, 'frieze', 0), band(m, (2, .375), (-2, .375), h + .07, h + .39, 'frieze', 0)]
        for f in (-1, 1):
            with m.at((0, 0, 0), rz(0 if f < 0 else 180)): m.plate([(-1.9, 3.14), (1.9, 3.14), (1.15, 3.50), (.42, 3.86), (0, 3.98), (-.42, 3.86), (-1.15, 3.50)], .07, 'boards', edge='beam', z=0) if False else None
        with m.at((0, 0, 0)): m.plate([(-1.95, 3.12), (1.95, 3.12), (1.2, 3.46), (.45, 3.74), (0, 3.84), (-.45, 3.74), (-1.2, 3.46)], .30, 'boardup', edge='wood')
        for f in (-1, 1): disc(m, (0, f * .19, 3.44), .27, 'shield_a', (0, f, 0), n=10); [m.beam((s * 2.0, f * .13, 3.16), (0, f * .13, 3.90), .16, .16, 'beam', up=(0, 0, 1)) for s in (-1, 1)]
        m.loft([(0, 0, 3.86, .14), (0, 0, 4.0, .17), (0, 0, 4.14, .05), (0, 0, 4.30, 0)], 'dullgold', n=6, caps=(True, False))
        for s in (-1, 1):
            with m.at((s * r, .02, 0), rz(-s * 98 if open_ else 0)), m.at((-s * r / 2, 0, 0)):
                n = 5; w = (r - .02) / n
                for i in range(n): q = m.rng.uniform(.86, 1.08); M = tinted(wood=(q, q, q)); M.__enter__(); m.block((w - .006, .13, h - .05), 'wood', ((i - 2) * w, 0, .03), .010, faces='xXyYZ'); M.__exit__()
                for z in (.34, 1.34, 2.38): m.box((r - .05, .17, .13), 'dullgold', (0, 0, z)); [knobs(m, [(x, f * .085, z) for x in (-.55, -.18, .18, .55)], .03) for f in (-1, 1)]
                for f in (-1, 1):
                    with m.at((0, 0, 0), rz(0 if f < 0 else 180)): m.block((.62, .04, .62), 'beast', (0, -.075, 1.54), .01, faces='xXyZ'); m.block((.62, .04, .62), 'knot', (0, -.075, .56), .01, faces='xXyZ')
                    m.tube([(-s * .60 + .11 * math.cos(a), f * .15, 1.20 + .11 * math.sin(a)) for a in np.linspace(0, TAU, 11)], .020, 'gold', n=5, caps=(False, False)); m.ball((-s * .60, f * .11, 1.31), .045, 'dullgold', n=6, rows=2)
        B = [[-2, -.48, -r, .48], [r, -.48, 2, .48]]; info(m, solid=True, footprint=[4, 1.0], cell=dict(on='edge', size=[4, 2]), blocks=B + [[-r - .25, .4, -r + .15, 1.55], [r - .15, .4, r + .25, 1.55]] if open_ else [[-2, -.48, 2, .48]], opening=[2.9, 2.72], low='hall-great-doors%s-low' % ('-open' if open_ else '')); m.soft = 1.
        if not open_: m.info['open'] = 'hall-great-doors-open'
        return m
    return fn

# ---------------------------------------------------------------- pillars
def shaft(m, x, y, z0, z1, r0, r1, n=12, top=False, tile='wood'):
    """An oak trunk worked with the adze: n flat sides, the grain runs up."""
    A = [TAU * (k + .5) / n for k in range(n)]; lo, up = ([(x + math.cos(a) * r, y + math.sin(a) * r, z) for a in A] for r, z in ((r0, z0), (r1, z1))); I, J = [m.pt(p) for p in lo], [m.pt(p) for p in up]; h = min(1, (z1 - z0) / 2.0)
    for k in range(n): j = (k + 1) % n; u = (k % 4) / 4; m.face([I[k], I[j], J[j], J[k]], [m.uvp(tile, *q) for q in ((0, u), (0, u + .25), (h, u + .25), (h, u))])
    if top: m.face(J, [m.uvp('rings', .5 + .5 * math.cos(a), .5 + .5 * math.sin(a)) for a in A])
def pillar(kind):
    """round: a whole oak with gold bands. square: carved with the king's beasts. broken: split and fallen."""
    def fn():
        m = Model('hpillar-' + kind); N = 12
        def trunk_(z0, z1, last=False, r=.40): shaft(m, 0, 0, z0, z1, r, r * .95, N, last)
        def ringb(z, h=.12, r=.44, t='dullgold'): m.loft([(0, 0, z, r - .02), (0, 0, z + .01, r), (0, 0, z + h - .01, r), (0, 0, z + h, r - .02)], t, n=N, caps=(True, True), wrap=3)
        m.block((1.06, 1.06, .22), 'flag_b', bev=.05, rough=.004); m.loft([(0, 0, .21, .50), (0, 0, .34, .52), (0, 0, .44, .44)], 'cstone', n=N, caps=(False, True))
        if kind == 'broken':
            trunk_(.42, 1.35); ringb(.56); g = m.rng
            for i in range(N): a = TAU * (i + .5) / N; M = m.at((math.cos(a) * .32, math.sin(a) * .32, 1.33), rz(math.degrees(a) + 90) @ rx(g.uniform(-8, 8))); M.__enter__(); L = g.uniform(.15, .75) if i not in (2, 3) else g.uniform(.8, 1.1); m.plate([(-.10, 0), (.10, 0), (.07, L * .6), (.0, L), (-.08, L * .5)], .09, 'boardsgrey', edge='ropewood'); M.__exit__()
            m.loft([(0, 0, 1.34, .30), (0, 0, 1.45, .02)], 'ropewood', n=8, caps=(False, False))
            with m.at((.98, -.42, .38), rz(24) @ ry(90)): shaft(m, 0, 0, -.55, .50, .36, .38, N, True); m.loft([(0, 0, .22, .36), (0, 0, .23, .42), (0, 0, .35, .42), (0, 0, .36, .36)], 'dullgold', n=N, wrap=3)
            [plank(m, (x, y, .04), (L, .13, .06), t, 'boardsgrey', 4) for x, y, L, t in ((-.72, -.48, .7, 40), (-.30, -.86, .6, -15), (.1, .78, .5, 60))]; return done(m, [1.16, 1.16], blocks=[[-.58, -.58, .58, .58], [.35, -.95, 1.6, .15]])
        if kind == 'round': trunk_(.42, 2.92); [ringb(z) for z in (.58, 1.92, 2.62)]; m.loft([(0, 0, 2.05, .405), (0, 0, 2.60, .405)], 'knot', n=N, caps=(False, False), wrap=4)
        else:
            z = .42
            for i, e in enumerate((.82, .82, .82)): m.block((.72, .72, e), ('beast', 'knot', 'beast')[i], (0, 0, z), .04, side='wood' if False else None); z += e - .004; m.block((.80, .80, .10), 'dullgold', (0, 0, z - .05), .02)
        z = 2.90; m.block((.84, .84, .14), 'dullgold', (0, 0, z), .03)
        for f in 'yXYx':                                           # brackets that carry the roof beams
            with facing(m, 0, 0, 0, f): m.plate([(-.0, 0), (.0, 0), (.0, 0)], .1, 'wood') if False else None; m.beam((0, -.30, 2.72), (0, -.50, 3.22), .16, .16, 'beam')
        m.block((.92, .92, .20), 'wood', (0, 0, z + .13), .04); m.block((1.10, 1.10, .22), 'wood', (0, 0, z + .32), .05, top='boards'); return done(m, [1.1, 1.1] if kind == 'round' else [1.06, 1.06])
    return fn

# ---------------------------------------------------------------- the throne
def throne():
    """The king's seat on its dais, 8 x 6 m and 4.9 m high: four steps, a seat for a man of 4.2 m, and over it the gold ring where the crown hung. The place is empty and still glows."""
    m = Model('hall-throne', 42); D = .60
    for i in range(4): k = i * .42; m.block((8 - 2 * k, 6 - 1.35 * k, .152), ('flag_b', 'flag_a', 'flag_d', 'cstone')[i], (0, .33 * k * 2 * .97, i * .15), .035, side='ashlar', top=None, rough=.003) if False else None
    def tread(x0, x1, y0, y1, z, t):
        """One step: edge stones in front and at the sides, a flat top of slabs behind them."""
        n = round((x1 - x0) / 1.0); [m.block(((x1 - x0) / n - .01, .46, .15), t[i % len(t)], (x0 + (i + .5) * (x1 - x0) / n, y0 + .23, z), .03, rough=.003) for i in range(n)]
        k = round((y1 - y0 - .46) / 1.0); d = (y1 - y0 - .46) / k; [m.block((.46, d - .01, .15), t[(i + 1) % len(t)], (x + s * .23, y0 + .46 + (i + .5) * d, z), .03, rough=.003) for i in range(k) for x, s in ((x0, 1), (x1, -1))]
    for i in range(4): k = i * .42; tread(-4 + k, 4 - k, -3 + k * 1.15, 3, i * .15, ('flag_b', 'flag_a', 'cstone', 'flag_d'))
    a, y0 = 4 - 3 * .42 - .46, -3 + 3 * .42 * 1.15 + .46                # the floor of the dais
    for i in range(5):
        for j in range(4): w, d = 2 * a / 5, (3 - y0) / 4; m.block((w - .012, d - .012, .10), FLAGS[(i * 2 + j) % 4], (-a + (i + .5) * w, y0 + (j + .5) * d, D - .10 - m.rng.uniform(.0, .010)), .02)
    # the red carpet, down the steps
    w = .80; pts = [(1.0, D + .012), (-1.18, D + .012)]
    for i in range(3, -1, -1): y = -3 + i * .42 * 1.15; z = (i + 1) * .15; pts += [(y - .012, z + .014), (y - .016, z - .15 + .014)]
    for (ya, za), (yb, zb) in zip(pts, pts[1:]):
        L = math.hypot(ya - yb, za - zb); n = max(1, round(L / 1.4))
        for q in range(n): f = lambda t: (ya + (yb - ya) * t, za + (zb - za) * t); (y1, z1), (y2, z2) = f(q / n), f((q + 1) / n); [m.sheet([(x0, y2, z2), (x1, y2, z2), (x1, y1, z1), (x0, y1, z1)], t) for x0, x1, t in ((-w, -w * .5, 'carpet_edge'), (-w * .5, w * .5, 'carpet'))]; m.sheet([(w, y1, z1), (w, y2, z2), (w * .5, y2, z2), (w * .5, y1, z1)][::-1], 'carpet_edge') if False else m.sheet([(w * .5, y2, z2), (w, y2, z2), (w, y1, z1), (w * .5, y1, z1)], 'carpet_edge')
    # the seat
    Y = 1.15; S = D + 1.12; m.block((2.9, 2.0, .22), 'cstone', (0, Y, D), .05, rough=.004); m.block((2.0, 1.35, .80), 'wood', (0, Y, D + .21), .05); [m.block((.60, .05, .66), t, (x, Y - .685, D + .28), .012, faces='xXyZ') for x, t in ((-.64, 'beast'), (0, 'crownstone'), (.64, 'beast'))]; m.block((2.2, 1.5, .13), 'dullgold', (0, Y, S - .13), .04); m.block((1.56, 1.24, .15), 'c_red', (0, Y - .02, S - .01), .06)
    for s in (-1, 1):
        m.block((.34, 1.45, .16), 'wood', (s * 1.02, Y - .05, S + .56), .05); m.block((.30, .30, .60), 'knot', (s * 1.02, Y - .55, S - .02), .04, side='wood'); m.block((.26, .9, .55), 'wood', (s * 1.02, Y + .10, S), .03)
        with m.at((s * 1.02, Y - .78, S + .64)): m.loft([(0, .16, 0, .17), (0, -.06, .03, .19), (0, -.22, -.02, .13), (0, -.36, -.06, .09), (0, -.40, -.06, .04)], 'dullgold', n=8, auto=True, up=(0, 0, 1)); [m.loft([(q * .11, .02, .14, .045), (q * .15, .12, .28, 0)], 'dullgold', n=4, auto=True, caps=(False, False)) for q in (-1, 1)]; [m.ball((q * .09, -.17, .08), .028, 'runeglow', n=5, rows=1) for q in (-1, 1)]
    # the back: boards with gold edges between two posts that end in beasts, 4.9 m high
    yb = Y + .72
    with m.at((0, yb, D), rx(-3)):
        m.plate([(-.98, .2), (.98, .2), (1.04, 2.5), (.80, 3.1), (.42, 3.42), (-.42, 3.42), (-.80, 3.1), (-1.04, 2.5)], .24, 'boardup', edge='wood'); m.plate([(-.70, 1.3), (.70, 1.3), (.72, 2.35), (0, 2.62), (-.72, 2.35)], .32, 'c_red', edge='dullgold')
        for s in (-1, 1):
            m.block((.34, .44, 3.35), 'knot', (s * 1.14, 0, 0), .05, side='wood'); [m.box((.40, .50, .13), 'dullgold', (s * 1.14, 0, z)) for z in (1.55, 3.2)]
            m.tube([(s * 1.14, 0, 3.3), (s * 1.18, -.04, 3.7), (s * 1.36, -.16, 4.0), (s * 1.66, -.30, 4.06), (s * 1.84, -.40, 3.92)], [.20, .17, .15, .14, .05], 'dullgold', n=7); m.loft([(s * 1.44, -.14, 4.10, .06), (s * 1.34, -.02, 4.34, .0)], 'dullgold', n=4, auto=True, caps=(False, False)); m.ball((s * 1.60, -.38, 4.12), .035, 'runeglow', n=5, rows=1)
            for k in range(4): m.loft([(s * (1.22 + .05 * k), .12, 3.45 + .17 * k, .05), (s * (1.34 + .09 * k), .2, 3.60 + .19 * k, 0)], 'dullgold', n=3, auto=True, caps=(False, False))
        R = .46; c = 3.66                                          # the ring, with a dark gap and the glow where the crown belongs
        m.tube([(math.cos(t) * R, -.04, c + math.sin(t) * R) for t in np.linspace(0, TAU, 21)], .075, 'gold', n=6, caps=(False, False)); m.plate([(math.cos(t) * R * .92, c + math.sin(t) * R * .92) for t in np.arange(14) * TAU / 14], .10, 'void', edge='void')
        for k in range(5): x = (k - 2) * .13; h = (.20, .27, .36, .27, .20)[k]; f = lambda q: V(x + q[0], -.11, c - .10 + q[1]); P = [f(q) for q in ((-.055, 0), (.055, 0), (0, h))]; m.face([m.pt(p) for p in P], [m.uvp('runeglow', *u) for u in ((0, 0), (1, 0), (.5, 1))])
        m.sheet([(-.32, -.11, c - .20), (.32, -.11, c - .20), (.32, -.11, c - .11), (-.32, -.11, c - .11)], 'runeglow'); [m.loft([(math.cos(t) * (R + .05), -.02, c + math.sin(t) * (R + .05), .06), (math.cos(t) * (R + (.42 if k % 2 == 0 else .26)), -.02, c + math.sin(t) * (R + (.42 if k % 2 == 0 else .26)), 0)], 'dullgold', n=4, auto=True, caps=(False, False)) for k, t in enumerate(np.linspace(.15, math.pi - .15, 9))]
        m.sheet([(1.0, .125, .2), (-1.0, .125, .2), (-1.0, .125, 2.4), (1.0, .125, 2.4)], 'boardup') if False else None
    # a white fur over the seat and one arm
    F = [[(x, Y + y, S + z + .03 * math.sin(x * 9 + y * 7)) for x, z in ((-.66, .17), (-.25, .18), (.25, .18), (.62, .17), (.84, .30), (.90, .76), (1.16, .78), (1.26, .45))] for y in (.5, .1, -.32, -.62, -.72)]; F[-1] = [(p[0], p[1] - .03, p[2] - .42 - .1 * (i % 2)) for i, p in enumerate(F[-1])]; A = [[m.pt(p) for p in r] for r in F]
    for i in range(4):
        for j in range(7): m.face([A[i + 1][j], A[i + 1][j + 1], A[i][j + 1], A[i][j]], [m.uvp('fur', *u) for u in ((j / 7, 1 - (i + 1) / 4), ((j + 1) / 7, 1 - (i + 1) / 4), ((j + 1) / 7, 1 - i / 4), (j / 7, 1 - i / 4))])
    # a frame of trunks behind it with the king's banners
    for s in (-1, 1):
        m.block((.60, .60, .30), 'cstone', (s * 2.35, 2.45, D), .05); shaft(m, s * 2.35, 2.45, D + .28, 4.7, .22, .18, 9, True); [m.loft([(s * 2.35, 2.45, z, .20), (s * 2.35, 2.45, z + .01, .235), (s * 2.35, 2.45, z + .13, .235), (s * 2.35, 2.45, z + .14, .20)], 'dullgold', n=8, wrap=2) for z in (1.2, 4.25)]; m.ball((s * 2.35, 2.45, 4.82), .20, 'dullgold', n=8, rows=3); tatter(m, s * 1.78 - .48, s * 1.78 + .48, 4.35, 1.5, 2.34, 'banner_a', rag=.22, wave=.05, phase=s); m.beam((s * .9, 2.45, 4.1), (s * 2.3, 2.45, 3.4), .01, .01, 'wood') if False else None
    m.beam((-2.75, 2.45, 4.42), (2.75, 2.45, 4.42), .20, .22, 'beam'); coinheap(m, -2.35, -.1, D, .50, 14); coinheap(m, 2.25, .55, D, .40, 10); goblet(m, -1.7, -.35, D, 1.6); goblet(m, 1.75, -.15, D, 1.6)
    return info(m, footprint=[8, 6], deck=D, steps=[[-4 + i * .42, -3 + i * .483, 4 - i * .42, 3, round((i + 1) * .15, 2)] for i in range(4)], seat=dict(x=0, y=round(Y - .25, 2), z=round(S + .14, 2)), crown=dict(x=0, y=round(yb - .02, 2), z=round(D + 3.66, 2)), blocks=[[-1.45, .1, 1.45, 2.4], [-2.75, 2.1, 2.75, 3]], light=cold(0, .4, 3.9, 7))
def coinheap(m, x, y, z, r, n=18, h=.5):
    """A round heap of gold with loose coins on and round it."""
    lump(m, (x, y, z), r, 'coins', 11, 2, .12, (1.15, .95, h), size=.8); C.coins(m, x, y, z, r, n); g = m.rng
    for k in range(n // 2): a = g.uniform(0, TAU); q = r * g.uniform(1.1, 1.6); m.loft([(x + math.cos(a) * q, y + math.sin(a) * q * .9, z + .002, .032), (x + math.cos(a) * q, y + math.sin(a) * q * .9, z + .014, .032)], 'gold', n=6, caps=(False, True))

# ---------------------------------------------------------------- the feast
TH = .86
def trestle(m, x, h=TH - .08, w=.84):
    m.box((.14, w, .10), 'wood', (x, 0, .05)); m.box((.14, w, .09), 'wood', (x, 0, h - .045)); [m.beam((x, s * w * .36, .08), (x, -s * w * .36 * .0 + s * .12, h - .06), .11, .10, 'wood') for s in (-1, 1)]; m.box((.10, .20, h - .1), 'wood', (x, 0, h / 2), faces='xXyY')
def board(m, x0, x1, z=TH - .08, D=1.10, n=4, jag=(0, 0)):
    """The table top, n boards; jag = how far the boards of that end are split."""
    for i in range(n):
        q = m.rng.uniform(.85, 1.08); a, b = x0 + m.rng.uniform(0, 1) * jag[0], x1 - m.rng.uniform(0, 1) * jag[1]; M = tinted(wood=(q, q, q)); M.__enter__(); m.block((b - a, D / n - .010, .085), 'wood', ((a + b) / 2, -D / 2 + (i + .5) * D / n, z), .014); M.__exit__()
def plate_(m, x, y, z, r=.13, tile='dullgold', food=None):
    m.loft([(x, y, z, r * .7), (x, y, z + .02, r), (x, y, z + .012, r * .72)], tile, n=9)
    if food == 'bone': bone(m, (x - .07, y, z + .03), (x + .07, y + .03, z + .035), .012, 4)
    if food == 'bread': m.ball((x, y, z + .045), (.07, .05, .045), 'food', n=6, rows=2)
def jug(m, x, y, z, k=1., tile='bronze'): m.loft([(x, y, z, .07 * k), (x, y, z + .09 * k, .10 * k), (x, y, z + .19 * k, .05 * k), (x, y, z + .25 * k, .065 * k)], tile, n=8, capt='void'); m.tube([(x + .05 * k, y, z + .23 * k), (x + .15 * k, y, z + .19 * k), (x + .09 * k, y, z + .07 * k)], .012 * k, tile, n=4, caps=(False, False))
def roast(m, x, y, z):
    """What is left of the boar: ribs on a gold dish."""
    m.loft([(x, y, z, .24, .15), (x, y, z + .035, .34, .22), (x, y, z + .02, .25, .16)], 'dullgold', n=12); 
    with m.at((x - .02, y, z + .03), rz(90)): ribs(m, 0, 0, 0, .8, 0)
    m.ball((x + .24, y, z + .09), (.10, .075, .07), 'bone', n=7, rows=2); [m.loft([(x + .30, y + s * .05, z + .07, .014), (x + .35, y + s * .08, z + .14, 0)], 'bone', n=3, auto=True, caps=(False, False)) for s in (-1, 1)]
def feast(m, x0, x1, z=TH + .005, k=1, lit=True):
    g = m.rng; n = max(2, round((x1 - x0) / .62))
    for i in range(n):
        x = x0 + (i + .5) * (x1 - x0) / n
        for s in (-1, 1):
            if g.random() < .84: plate_(m, x + g.uniform(-.05, .05), s * .36, z, .125, ('dullgold', 'bronze')[int(g.integers(2))], (None, 'bone', 'bread')[int(g.integers(3))]); goblet(m, x + .20, s * (.26 + g.uniform(-.04, .04)), z)
    roast(m, (x0 + x1) / 2 - .25, .02, z); jug(m, (x0 + x1) / 2 + .55, -.04, z, 1.1)
    for x in (x0 + .35, x1 - .28): [candle(m, x + a, b, z, h, .032, lit) for a, b, h in ((0, 0, .24), (.09, .05, .15), (-.03, -.09, .11))]
def table():
    """Seats eight of the dead: 3.2 m, laid for the last feast, a red runner down the middle."""
    m = Model('feast-table', 45); board(m, -1.6, 1.6); [trestle(m, x) for x in (-1.15, 1.15)]; m.beam((-1.15, 0, .30), (1.15, 0, .30), .09, .13, 'wood')
    for a, b in ((-1.63, -.55), (-.55, .55), (.55, 1.63)): m.sheet([(a, -.20, TH + .008), (b, -.20, TH + .008), (b, .20, TH + .008), (a, .20, TH + .008)], 'c_red')
    for s in (-1, 1): q = [(s * 1.63, -.20 * s, TH - .34), (s * 1.63, .20 * s, TH - .34), (s * 1.63, .20 * s, TH + .008), (s * 1.63, -.20 * s, TH + .008)]; m.sheet(q, 'c_red', two=True)
    feast(m, -1.5, 1.5, TH + .010); return done(m, [3.3, 1.12], light=warm(0, 0, 1.5, 4))
def table_broken():
    """Split in the middle by something heavy: both halves lean into the gap, and the feast lies on the floor."""
    m = Model('feast-broken', 45); g = m.rng
    for s in (-1, 1):
        with m.at((s * 1.62, 0, TH), ry(s * 24)), m.at((-s * 1.62, 0, -TH)): board(m, 0 if s > 0 else -1.6, 1.6 if s > 0 else 0, jag=(.22, 0) if s > 0 else (0, .22))
        trestle(m, s * 1.42, TH - .16)
    for x, y, L, t in ((-.1, -.62, .7, 18), (.35, .60, .5, -30), (.05, .1, .45, 70)): plank(m, (x, y, .05), (L, .17, .06), t, 'wood', 5)
    for x, y in ((-.55, -.85), (.72, -.80), (.2, .86)): plate_(m, x, y, .005, .125, 'dullgold')
    with m.at((.1, -.86, .05), rz(30) @ rx(90)): goblet(m, 0, 0, -.1, 1.1)
    with m.at((-.85, .70, .05), rz(-50) @ rx(90)): goblet(m, 0, 0, -.1, 1.1)
    roast(m, .05, -.10, .07); return done(m, [3.4, 1.5])
def table_over():
    """Thrown over on its side: the top is a shield against the front (-Y)."""
    m = Model('feast-overturned', 45)
    with m.at((0, -.20, .55), rx(84)), m.at((0, 0, -TH + .04)): board(m, -1.6, 1.6); [trestle(m, x) for x in (-1.15, 1.15)]; m.beam((-1.15, 0, .30), (1.15, 0, .30), .09, .13, 'wood')
    for x, y in ((-1.2, -.62), (-.2, -.72), (.9, -.58)): plate_(m, x, y, .004, .125, 'dullgold')
    for x, y, t in ((.35, -.66, 40), (-.75, -.80, 120)):
        with m.at((x, y, .05), rz(t) @ rx(90)): goblet(m, 0, 0, -.1, 1.1)
    skull(m, 1.25, -.72, 0, .12, 30, 10); m.ball((-1.45, -.70, .05), (.08, .06, .05), 'food', n=6, rows=2); return done(m, [3.3, 1.3], blocks=[[-1.62, -.35, 1.62, .62]])
def bench():
    m = Model('hall-bench'); m.block((2.6, .36, .08), 'wood', (0, 0, .40), .015); [m.block((.10, .32, .41), 'knot', (s * 1.0, 0, 0), .015, side='wood') for s in (-1, 1)]; m.beam((-1.0, 0, .20), (1.0, 0, .20), .06, .09, 'wood'); return done(m, [2.6, .4])
def chair():
    """A lord's chair with a carved back."""
    m = Model('hall-chair'); m.block((.66, .58, .09), 'wood', (0, 0, .42), .02); m.block((.54, .46, .06), 'c_red', (0, -.01, .50), .025)
    for s in (-1, 1): m.box((.09, .09, .44), 'wood', (s * .28, -.24, .22), faces='xXyY'); m.block((.10, .10, 1.45), 'wood', (s * .28, .25, 0), .015); m.ball((s * .28, .25, 1.49), .06, 'dullgold', n=6, rows=2); m.box((.08, .52, .06), 'wood', (s * .30, 0, .72)); m.box((.07, .07, .26), 'wood', (s * .30, -.22, .58), faces='xXyY')
    m.block((.50, .06, .66), 'beast', (0, .25, .66), .012, side='wood'); m.block((.60, .09, .09), 'dullgold', (0, .25, 1.30), .02); return done(m, [.72, .66])
def wheel_(m, lit=True, R=.62):
    """The chandelier's wheel, its middle at the origin."""
    n = 12; m.loft([(0, 0, -.05, R), (0, 0, .06, R), (0, 0, .06, R - .11), (0, 0, -.05, R - .11), (0, 0, -.05, R)], 'wood', n=n, caps=(False, False), wrap=4); [m.beam((math.cos(a) * -(R - .06), math.sin(a) * -(R - .06), .0), (math.cos(a) * (R - .06), math.sin(a) * (R - .06), .0), .08, .07, 'wood', caps=False) for a in (0, math.pi / 2)]; m.loft([(0, 0, -.14, .03), (0, 0, -.08, .13), (0, 0, .08, .13), (0, 0, .14, .05)], 'dullgold', n=8)
    for k in range(8):
        a = k * math.pi / 4 + math.pi / 8; c, s = math.cos(a), math.sin(a); m.loft([(c * (R - .02), s * (R - .02), -.12, .02), (c * (R + .03), s * (R + .03), .07, .05), (c * (R + .03), s * (R + .03), .11, .085), (c * (R + .03), s * (R + .03), .125, .08)], 'dullgold', n=6)
        if lit: candle(m, c * (R + .03), s * (R + .03), .12, .15 + .04 * (k % 3), .03, fl=.12)
        elif k % 3: candle(m, c * (R + .03), s * (R + .03), .12, .09 + .03 * (k % 2), .03, lit=False)
def chandelier():
    """z = 0 is the floor, the wheel hangs at 2.5 m, its chain goes up to 5 m: as in the crypt."""
    m = Model('hall-chandelier'); z = 2.50; m.sunk = True
    with m.at((0, 0, z)): wheel_(m)
    for k in range(4): a = k * math.pi / 2 + math.pi / 4; chain(m, (math.cos(a) * .55, math.sin(a) * .55, z + .05), (0, 0, z + .80), 7, .03)
    m.ball((0, 0, z + .82), .07, 'dullgold', n=7, rows=2); chain(m, (0, 0, z + .86), (0, 0, 5.0), r=.05, n=14); return done(m, [1.4, 1.4], solid=False, hang=True, light=warm(0, 0, 2.5, 8))
def chandelier_fallen():
    m = Model('chandelier-fallen')
    with m.at((0, 0, .27), rz(20) @ rx(17) @ ry(8)): wheel_(m, False)
    for a, b, n in (((.05, .0, .42), (.35, .35, .30), 5), ((.35, .35, .28), (.72, .62, .05), 6), ((.72, .62, .05), (.95, .20, .05), 5), ((.95, .2, .05), (.78, -.12, .05), 4)): chain(m, a, b, n, .045)
    for x, y, t in ((-.72, -.55, 20), (.55, -.78, 80), (-.15, -.88, 130), (-.90, .2, 60)):
        with m.at((x, y, .035), rz(t) @ ry(90)): m.loft([(0, 0, 0, .034), (0, 0, .17, .030)], 'wax', n=5)
    with tinted(wax=(.9, .88, .8)): [m.loft([(x, y, 0, r), (x, y, .012, r * .8)], 'wax', n=8, caps=(False, True)) for x, y, r in ((-.5, -.62, .13), (.4, -.66, .10))]
    return done(m, [1.9, 1.8], blocks=[[-.72, -.70, .72, .70]])
def candelabra(lit=False):
    def fn():
        m = Model('candelabra' + str(lit)); G = 'dullgold'; [m.tube([(0, 0, .16), (math.cos(a) * .16, math.sin(a) * .16, .10), (math.cos(a) * .27, math.sin(a) * .27, .03)], [.04, .035, .03], G, n=5) for a in (.5, .5 + TAU / 3, .5 + 2 * TAU / 3)]; m.loft([(0, 0, .12, .05), (0, 0, .22, .07), (0, 0, .30, .03), (0, 0, .80, .026), (0, 0, .86, .055), (0, 0, .92, .026), (0, 0, 1.36, .024), (0, 0, 1.42, .06), (0, 0, 1.50, .03)], G, n=7)
        for s in (-1, 1): m.tube([(0, 0, 1.18), (s * .17, 0, 1.12), (s * .32, 0, 1.22), (s * .34, 0, 1.38)], .018, G, n=5, caps=(False, False)); m.tube([(0, 0, 1.28), (0, s * .17, 1.24), (0, s * .24, 1.34), (0, s * .24, 1.44)], .018, G, n=5, caps=(False, False))
        for x, y, z in ((0, 0, 1.50), (.34, 0, 1.38), (-.34, 0, 1.38), (0, .24, 1.44), (0, -.24, 1.44)): m.loft([(x, y, z - .01, .02), (x, y, z + .03, .065), (x, y, z + .04, .06)], G, n=7); candle(m, x, y, z + .03, .17 if lit else .12, .030, lit, fl=.13)
        return done(m, [.7, .6], on='hall-candelabra-lit') if not lit else done(m, [.7, .6], light=warm(0, 0, 1.8, 6))
    return fn
def brazier(lit=False):
    """A bowl on three beast legs, 1.1 m high. Players light it: warm."""
    def fn():
        m = Model('hall-brazier' + str(lit)); G = 'dullgold'; m.loft([(0, 0, 0, .46), (0, 0, .07, .44), (0, 0, .10, .38)], 'cstone', n=10)
        for k in range(3): a = k * TAU / 3 + .5; c, s = math.cos(a), math.sin(a); m.tube([(c * .36, s * .36, .11), (c * .24, s * .24, .34), (c * .22, s * .22, .58), (c * .34, s * .34, .86)], [.055, .035, .035, .05], G, n=5); m.ball((c * .38, s * .38, .13), .065, G, n=6, rows=2)
        m.loft([(0, 0, .30, .05), (0, 0, .42, .09), (0, 0, .66, .06), (0, 0, .76, .20), (0, 0, .88, .38), (0, 0, 1.02, .46), (0, 0, 1.07, .47), (0, 0, 1.07, .41), (0, 0, .98, .38)], G, n=12, capt='coal' if lit else 'ash', wrap=3, tiles=[G, G, G, G, 'irondark', G, G, 'irondark']); [m.ball((math.cos(a) * .22, math.sin(a) * .22, 1.0), (.10, .09, .06), 'coal' if lit else 'void', n=5, rows=1) for a in (.4, 1.9, 3.3, 4.9)]
        if lit: flames(m, 0, 0, 1.0, .36, .95); return done(m, [.95, .95], light=warm(0, 0, 1.8, 9))
        [log(m, a, b, .05, 5) for a, b in (((-.28, -.1, 1.04), (.28, .08, 1.08)), ((-.12, .27, 1.05), (.1, -.27, 1.11)))]; return done(m, [.95, .95], on='hall-brazier-lit')
    return fn
def cold_brazier():
    """The same bowl with the king's fire in it."""
    with swapped(**COLDFIRE): m = brazier(True)()
    m.info['light'] = cold(0, 0, 1.8, 8); return m
def armour():
    """Plate of the king's guard on a stand, sword in both gloves."""
    m = Model('armour-stand', 45); m.block((.78, .70, .14), 'wood', bev=.03); m.block((.5, .05, .1), 'dullgold', (0, -.35, .02), .01, faces='xXyZ'); S = 'steel' if 'steel' in LAY['cells'] else 'iron'; m.minao = .45
    for s in (-1, 1): m.loft([(s * .13, -.06, .13, .07, .13), (s * .13, -.02, .24, .065, .08), (s * .13, .0, .52, .075, .08), (s * .13, -.02, .60, .085), (s * .12, .0, .95, .105)], S, n=7); m.loft([(s * .13, -.05, .55, .05), (s * .13, -.10, .60, .07), (s * .13, -.05, .66, .05)], 'dullgold', n=6)
    m.loft([(0, 0, .86, .27, .20), (0, 0, 1.06, .20, .15)], 'c_red', n=10, caps=(False, False)); m.loft([(0, 0, 1.00, .20, .14), (0, -.02, 1.22, .25, .18), (0, -.02, 1.42, .27, .18), (0, 0, 1.54, .14, .11)], S, n=10); m.loft([(0, 0, 1.02, .215, .16), (0, 0, 1.08, .21, .155)], 'dullgold', n=10, caps=(False, False))
    for s in (-1, 1): m.ball((s * .29, 0, 1.46), (.13, .13, .11), S, n=8, rows=2); m.tube([(s * .31, 0, 1.40), (s * .35, -.06, 1.18), (s * .22, -.26, 1.06), (s * .05, -.33, 1.10)], [.07, .065, .06, .055], S, n=6)
    m.loft([(0, 0, 1.52, .09), (0, 0, 1.62, .125, .14), (0, 0, 1.76, .125, .145), (0, .01, 1.86, .08, .10), (0, .02, 1.90, 0)], S, n=9); m.box((.19, .03, .03), 'void', (0, -.138, 1.72), faces='xXyzZ'); m.box((.03, .05, .22), 'dullgold', (0, -.135, 1.74), faces='xXyzZ'); [m.loft([(s * .11, 0, 1.80, .035), (s * .24, .02, 1.92, .02), (s * .26, .02, 2.04, 0)], 'bone', n=5, auto=True) for s in (-1, 1)]
    m.loft([(0, -.35, .16, .012, .004), (0, -.35, .30, .045, .012), (0, -.35, 1.02, .05, .014)], 'iron', n=4); m.box((.30, .05, .05), 'dullgold', (0, -.35, 1.03)); m.tube([(0, -.35, 1.04), (0, -.35, 1.26)], .022, 'leather', n=5); m.ball((0, -.35, 1.29), .035, 'dullgold', n=6, rows=2); return done(m, [.8, .75])
def tomb(open_=False):
    """A king lies under his own likeness, between four gold candle posts."""
    def fn():
        m = C.sarcophagus('open' if open_ else 'knight')()
        for s in (-1, 1):
            for q in (-1, 1): x, y = s * 1.42, q * .78; m.block((.30, .30, .22), 'flag_b', (x, y, 0), .03); m.loft([(x, y, .20, .10), (x, y, .30, .05), (x, y, 1.15, .04), (x, y, 1.22, .10), (x, y, 1.26, .10)], 'dullgold', n=7); candle(m, x, y, 1.25, .20, .04, not open_, fl=.13)
        if not open_: m.loft([(.94, 0, 1.24, .15), (.90, 0, 1.33, .165), (.90, 0, 1.33, .145)], 'gold', n=9, caps=(False, False), auto=True) if False else None; m.block((.5, .06, .30), 'crownstone', (0, -.66, .40), .012, faces='xXyZ')
        return done(m, [3.16, 1.9], light=warm(0, 0, 1.6, 4)) if not open_ else done(m, [3.16, 2.0])
    return fn
def treasure():
    """Two hundred years of tribute, 2.6 m wide: coins, cups, a shield, a chest that burst."""
    m = Model('treasure', 45); coinheap(m, -.15, .15, 0, .95, 40, .62); coinheap(m, .78, -.25, 0, .50, 16, .5); coinheap(m, -.95, -.30, 0, .42, 12, .5)
    with m.at((.85, .48, .0), rz(-24)): m.block((.90, .55, .42), 'leather', (0, 0, 0), .02, side='boards'); [m.box((.07, .58, .44), 'dullgold', (x, 0, .22), faces='xXyY') for x in (-.34, .34)]; lump(m, (0, 0, .36), .36, 'coins', 9, 1, .1, (1.1, .7, .45)); M = m.at((0, .28, .44), rx(-64)); M.__enter__(); m.loft([(-.45, .28, 0, .28, .16), (.45, .28, 0, .28, .16)], 'boards', n=8, auto=True, up=(0, 0, 1)); M.__exit__()
    disc(m, (-.55, -.42, .46), .34, 'shield_a', (-.25, -1, .75)); [goblet(m, *p, k=1.7) for p in ((.15, -.52, .22), (.42, .05, .36), (-1.15, .15, .0))]; jug(m, -.70, .38, .42, 1.7, 'gold'); m.loft([(.02, .12, .60, .15), (.02, .12, .70, .165), (.02, .12, .70, .145), (.02, .12, .60, .13)], 'gold', n=10, caps=(False, False)); [m.loft([(.02 + math.cos(a) * .155, .12 + math.sin(a) * .155, .69, .028), (.02 + math.cos(a) * .17, .12 + math.sin(a) * .17, .82, 0)], 'gold', n=3, caps=(False, False)) for a in np.arange(8) * TAU / 8]
    with m.at((-.35, .35, .62), rz(35) @ rx(28)): m.loft([(0, 0, -.5, .045, .012), (0, 0, .55, .05, .014)], 'iron', n=4); m.box((.28, .05, .05), 'gold', (0, 0, .56)); m.tube([(0, 0, .56), (0, 0, .76)], .022, 'leather', n=5); m.ball((0, 0, .79), .04, 'gold', n=6, rows=2)
    return done(m, [2.7, 1.8], light=warm(0, -.4, 1.1, 2.5, '#ffd27a'))
def treasure_small(): m = Model('treasure-2'); coinheap(m, 0, 0, 0, .48, 18, .5); goblet(m, .36, -.30, 0, 1.6); goblet(m, -.14, .1, .20, 1.5); return done(m, [1.3, 1.1], solid=False)
def banner_hang(k):
    """A torn banner from the rafters: z = 0 is the floor, the cloth ends over people's heads (2.3 m), its chains go up to 5 m."""
    def fn():
        m = Model(f'hall-banner-{k}'); m.sunk = True; m.tube([(-.72, 0, 4.55), (.72, 0, 4.55)], .035, 'wood', n=6); [m.ball((s * .74, 0, 4.55), .06, 'dullgold', n=6, rows=2) for s in (-1, 1)]; [chain(m, (s * .5, 0, 4.58), (s * .5, 0, 5.0), 4, .035) for s in (-1, 1)]; tatter(m, -.60, .60, 4.55, 2.30, -.02, ('banner_a', 'banner_b')[k - 1], n=6, rows=5, rag=(.14, .34)[k - 1], wave=.06, phase=k); return done(m, [1.5, .2], solid=False, hang=True)
    return fn
def banner_stand():
    m = Model('hall-banner-stand'); m.loft([(0, .05, 0, .30), (0, .05, .09, .28), (0, .05, .16, .10)], 'cstone', n=8); m.tube([(0, .05, .1), (0, .05, 2.75)], .035, 'wood', n=6); m.loft([(0, .05, 2.72, .04), (0, .05, 2.80, .07), (0, .05, 2.86, .03), (0, .05, 3.08, 0)], 'dullgold', n=5, caps=(True, False)); m.tube([(-.46, -.01, 2.56), (.46, -.01, 2.56)], .025, 'dullgold', n=5); tatter(m, -.42, .42, 2.56, .78, -.04, 'banner_b', rag=.28, wave=.05); return done(m, [.95, .6], blocks=[[-.3, -.25, .3, .35]])
def rubble(k):
    """Roof beams, boards and stones that came down; snow has followed them."""
    def fn():
        m = Model(f'hall-rubble-{k}'); g = m.rng; W = 1.25 if k == 1 else .75; lump(m, (0, .05, -.02), W * .72, 'rock', 11, 2, .2, (1.1, .8, .32))
        for i in range(12 if k == 1 else 7): a = i * 2.4; q = W * math.sqrt((i + .5) / (12 if k == 1 else 7)); s = g.uniform(.20, .40) * (1 if k == 1 else .8); M = m.at((math.cos(a) * q, math.sin(a) * q * .75, max(0, .24 * (1 - q / W))), rz(g.uniform(0, 360)) @ rx(g.uniform(-16, 16))); M.__enter__(); m.block((s * 1.3, s, s * .7), ('cstone', 'flag_a', 'flag_crack', 'flag_d')[i % 4], (0, 0, -.03), .03, rough=.015); M.__exit__()
        for a, b, w in ((((-1.25, -.45, .10), (.85, .55, .78), .22), ((-.35, .75, .12), (1.15, -.55, .30), .18)) if k == 1 else (((-.8, .2, .09), (.55, -.25, .42), .17),)): m.beam(a, b, w, w, 'beam')
        [plank(m, (x, y, z), (L, .18, .05), t, 'boardsgrey', 8) for x, y, z, L, t in (((-.7, -.62, .08, 1.0, -20), (.6, .6, .22, .9, 50), (.25, -.8, .05, .8, 10)) if k == 1 else ((-.2, -.5, .05, .7, 15),))]; drift(m, -.25, .22, W * .52, .30, 1.2, .8, 8, .16); return done(m, [2.7, 2.0] if k == 1 else [1.6, 1.3])
    return fn

low = lambda n, f: {f'hall-wall-{n}{"-low" if l else ""}': f(l) for l in (False, True)}
B = lambda k, n: {f'hall-{k}-bit-{i}': C.bit('urn' if k == 'pot' else k, i) for i in range(1, n + 1)}
PACK = {**{f'hall-floor-{i + 1}': floor(i) for i in range(4)}, 'hall-floor-worn': floor_worn, 'hall-floor-boards': floor_boards, 'hall-floor-grate': C.floor_grate, 'hall-floor-drain': C.floor_drain, 'hall-floor-carpet': C.floor_carpet(), 'hall-floor-carpet-end': C.floor_carpet(True), 'hall-floor-rug': floor_rug, 'hall-floor-fur': floor_fur, 'hall-floor-broken': C.floor_broken,
        'hall-wall': wall(0), 'hall-wall-b': wall(1), 'hall-wall-c': wall(2), 'hall-wall-low': wall(0, True), 'hall-wall-b-low': wall(1, True), 'hall-wall-c-low': wall(2, True),
        **low('corner-in', lambda l: pier('in', l)), **low('corner-out', lambda l: pier('out', l)), **low('end', lambda l: pier('end', l)),
        **low('torch', torch), **low('niche', wall_niche), **low('window', wall_window), **low('cracked', wall_cracked), **low('banner', wall_banner), **low('shield', wall_shield), **low('hearth', wall_hearth),
        'hall-arch': C.arch(), 'hall-arch-low': C.arch(True), 'hall-arch-wide': C.arch(False, 2), 'hall-arch-wide-low': C.arch(True, 2), 'hall-door': C.door(), 'hall-door-open': C.door(True), 'hall-gate': C.door(False, True), 'hall-gate-open': C.door(True, True), 'hall-great-doors': great_doors(), 'hall-great-doors-open': great_doors(True), 'hall-great-doors-low': great_doors_low(), 'hall-great-doors-open-low': great_doors_low(True),
        'hall-pillar-round': pillar('round'), 'hall-pillar-square': pillar('square'), 'hall-pillar-broken': pillar('broken'), 'hall-stairs-down': chill(C.stairs_down), 'hall-stairs-up': C.stairs_up,
        'hall-throne': throne, 'hall-table': table, 'hall-table-broken': table_broken, 'hall-table-overturned': table_over, 'hall-bench': bench, 'hall-chair': chair, 'hall-chandelier': chandelier, 'hall-chandelier-fallen': chandelier_fallen, 'hall-candelabra': candelabra(), 'hall-candelabra-lit': candelabra(True), 'hall-brazier': brazier(), 'hall-brazier-lit': brazier(True), 'hall-brazier-cold': cold_brazier,
        'hall-armour-stand': armour, 'hall-tomb': tomb(), 'hall-tomb-open': tomb(True), 'hall-coffin': C.coffin('closed'), 'hall-coffin-open': C.coffin('open'), 'hall-treasure': treasure, 'hall-treasure-small': treasure_small, 'hall-banner-1': banner_hang(1), 'hall-banner-2': banner_hang(2), 'hall-banner-stand': banner_stand, 'hall-rubble-1': rubble(1), 'hall-rubble-2': rubble(2), 'hall-bones-1': C.bone_heap(1), 'hall-bones-2': C.bone_heap(2), **{f'hall-candles-{k}': C.candles(k) for k in (1, 2, 3)},
        'hall-barrel': C.barrel_, **B('barrel', 6), 'hall-crate-1': C.crate_(1), 'hall-crate-2': C.crate_(2), **B('crate', 6), **{f'hall-pot-{k}': C.urn(k) for k in (1, 2, 3)}, 'hall-pot-broken': C.urn_broken, **B('pot', 5),
        **{f'hall-chest-{k}{"-open" if o else ""}': C.chest(k, o) for k in (1, 2, 3) for o in (False, True)}, 'hall-waystone': C.waystone(), 'hall-waystone-on': C.waystone(True)}
PACK = {k: named(f) for k, f in PACK.items()}
if __name__ == '__main__':
    import traceback
    for k, f in PACK.items():
        try: m = f(); print(f'{k}: {m.tris()}', end='  ')
        except Exception as e: print('\n!!', k, traceback.format_exc()[-600:])
