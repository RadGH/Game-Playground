"""Houses, halls, towers, walls and yards for ages 1-6. Fronts face -Y. No skeletons."""
import math
from kitmath import V, norm, rx, ry, rz, aim
from kit import Model, circle
from gear import *

TURN = dict(y=0, X=90, Y=180, x=-90)                              # which way a wall looks
# ---------------------------------------------------------------- pieces
def facing(m, x, y, z, face='y'): return m.at((x, y, z), rz(TURN[face]))

def door(m, x, y, z=0, face='y', w=.85, h=1.55, tile='door', frame='beam', step=True, double=False, arch=False):
    with facing(m, x, y, z, face):
        if arch:
            o = [(-w / 2, 0), (w / 2, 0), (w / 2, h * .72), (w * .34, h * .92), (0, h), (-w * .34, h * .92), (-w / 2, h * .72)]
            if double: m.plate(o, .05, tile, z=0, uvbox=((-w / 2, 0), (w / 2, h)))
            else: m.plate(o, .05, tile)
            k = [(-w / 2 - .08, 0), (-w / 2 - .08, h * .74), (-w * .36, h * .99), (0, h + .12), (w * .36, h * .99), (w / 2 + .08, h * .74), (w / 2 + .08, 0)]
            for a, b in zip(k, k[1:]): m.beam((a[0], -.03, a[1]), (b[0], -.03, b[1]), .17, .15, frame, up=(0, -1, 0))
        else:
            if double:
                for s in (-1, 1): m.box((w / 2 - .01, .06, h), tile, (s * w / 4, 0, h / 2), faces='yxXZ')
            else: m.box((w, .06, h), tile, (0, 0, h / 2), faces='y')
            for s in (-1, 1): m.beam((s * (w / 2 + .06), -.03, 0), (s * (w / 2 + .06), -.03, h + .04), .14, .16, frame)
            m.beam((-w / 2 - .22, -.04, h + .08), (w / 2 + .22, -.04, h + .08), .20, .18, frame)
        if step: m.box((w + .3, .22 if step == 'small' else .34, .12), 'rock', (0, -.12 if step == 'small' else -.20, .06 - z)); 

def window(m, x, y, z, face='y', w=.5, h=.6, lit=True, shutters=None, sill='beam', arch=False):
    with facing(m, x, y, z, face):
        if arch: m.plate([(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h * .2), (0, h / 2 + .06), (-w / 2, h * .2)], .06, 'windowlit' if lit else 'window', edge=sill)
        else: m.box((w, .06, h), 'windowlit' if lit else 'window', faces='yxXZ')
        m.box((w + .16, .16, .09), sill, (0, -.05, -h / 2 - .04)); 
        if not arch: m.box((w + .16, .14, .09), sill, (0, -.04, h / 2 + .04))
        if shutters:
            for s in (-1, 1): m.box((w * .46, .05, h), shutters, (s * (w * .76), -.05, 0), faces='yxXZ')

def hanging(m, x, y, z, face='y', w=.7, h=1.4, tile='t_banner', pole=True):
    """A banner on a wall: cloth below a bar."""
    with facing(m, x, y, z, face):
        m.plate([(-w / 2, -h), (0, -h - .16), (w / 2, -h), (w / 2, 0), (-w / 2, 0)], .05, tile, edge='', uvbox=((-w / 2, -h), (w / 2, 0)))
        if pole: m.beam((-w / 2 - .12, 0, .02), (w / 2 + .12, 0, .02), .08, .08); 

def flag(m, x, y, z, h=1.6, w=.9, tile='t_banner', turn=-20, pole='beam', knob='gold', fh=.6):
    m.loft([(x, y, z, .045), (x, y, z + h, .035)], pole, n=5, caps=(False, False)); m.ball((x, y, z + h + .03), .07, knob, n=5, rows=1)
    with m.at((x, y, z + h - fh - .06), rz(turn)):
        for i, (a, b, ya, yb, k) in enumerate(((0, .5, 0, -.10, 0), (.5, 1, -.10, .04, .5))):
            P = [V(a * w + .03, ya, -.02 * i), V(b * w + .03, yb, .03 * (i + 1)), V(b * w + .03, yb, fh + .03 * (i + 1)), V(a * w + .03, ya, fh)]
            for Q, U in ((P, [(k, 0), (k + .5, 0), (k + .5, 1), (k, 1)]), ([P[1], P[0], P[3], P[2]], [(k + .5, 0), (k, 0), (k, 1), (k + .5, 1)])): m.face([m.pt(p) for p in Q], [m.uvp(tile, *u) for u in U])

def log(m, a, b, r=.12, n=6, tile='bark'): m.loft([(*a, r), (*b, r * .94)], tile, n=n, auto=True, capt='rings')
def logpile(m, x, y, z=0, L=1.2, r=.13, rows=(4, 3, 2), axis='x', n=6):
    for j, c in enumerate(rows):
        for i in range(c):
            o = (i - (c - 1) / 2) * r * 2.02; zz = z + r + j * r * 1.75; q = m.rng.uniform(-.05, .05)
            log(m, (x - L / 2 + q, y + o, zz) if axis == 'x' else (x + o, y - L / 2 + q, zz), (x + L / 2 + q, y + o, zz) if axis == 'x' else (x + o, y + L / 2 + q, zz), r, n)
def barrel(m, x, y, z=0, r=.22, h=.58): m.loft([(x, y, z, r * .84), (x, y, z + h * .5, r), (x, y, z + h, r * .84)], 'staves', n=8, capt='wood')
def crate(m, x, y, z=0, s=.5, turn=0):
    with m.at((x, y, z + s / 2), rz(turn)): m.box((s, s, s), 'crate')
def sack(m, x, y, z=0, r=.18): m.loft([(x, y, z, r * .8), (x, y, z + r * .7, r), (x, y, z + r * 1.6, r * .55), (x, y, z + r * 1.8, r * .28), (x, y, z + r * 2.1, r * .42)], 'c_linen', n=7)
def hay(m, x, y, z=0, s=(.8, .5, .45), turn=0):
    with m.at((x, y, z + s[2] / 2), rz(turn)):
        m.box(s, 'hay')
        for q in (-.25, .25): m.box((.05, s[1] + .02, s[2] + .02), 'rope', (q * s[0], 0, 0), faces='yYZ')
def chimney(m, x, y, z0, z1, s=.55, tile='stone', smoke='void'):
    m.loft([(x, y, z0, s / 2 * 1.15), (x, y, z1 - .15, s / 2)], tile, n=4, sq=9, caps=(False, False)); m.box((s * 1.3, s * 1.3, .16), 'rock', (x, y, z1 - .08)); m.box((s * .62, s * .62, .08), smoke, (x, y, z1 + .03), faces='xXyYZ')
def post(m, x, y, z0, z1, w=.18, tile='beam', cap=None):
    m.box((w, w, z1 - z0), tile, (x, y, (z0 + z1) / 2), faces='xXyYZ')
    if cap: m.loft([(x, y, z1, w * .62), (x, y, z1 + w * .9, 0)], cap, n=4, sq=9)
def fence(m, a, b, h=.75, step=1.0, w=.10, rails=2):
    a, b = V(*a, 0), V(*b, 0); L = np_len(b - a); n = max(1, round(L / step))
    for i in range(n + 1): p = a + (b - a) * i / n; post(m, p[0], p[1], 0, h * m.rng.uniform(.94, 1.08), w)
    for r in range(rails): z = h * (.42 + .42 * r); m.beam((*a[:2], z), (*b[:2], z), .06, .10, caps=False)
def np_len(v): return float((v @ v) ** .5)
def target(m, x, y, turn=0, r=.48):
    with m.at((x, y, 0), rz(turn)):
        for s in (-1, 1): m.beam((s * .34, .12, 0), (s * .16, .05, 1.30), .08)
        m.beam((0, .62, 0), (0, .08, 1.24), .08)
        with m.at((0, -.02, .86), rx(-12)): m.plate(circle(r, 10), .16, 'target', edge='hay', back='hay', uvbox=((-r, -r), (r, r)))
def dummy(m, x, y, turn=0):
    with m.at((x, y, 0), rz(turn)):
        m.beam((0, 0, 0), (0, 0, 1.0), .11); m.loft([(0, 0, .62, .13), (0, 0, .85, .20), (0, 0, 1.20, .19), (0, 0, 1.30, .08)], 'hay', n=7); m.ball((0, 0, 1.46), (.14, .14, .17), 'c_linen', n=7, rows=2); m.beam((-.52, 0, 1.12), (.52, 0, 1.12), .09)
        m.loft([(0, 0, .80, .212), (0, 0, .92, .222)], 't_plain', n=7, caps=(False, False))
def rack(m, x, y, turn=0, spears=3):
    with m.at((x, y, 0), rz(turn)):
        for s in (-1, 1): m.beam((s * .46, 0, 0), (s * .46, 0, .92), .09)
        for z in (.38, .84): m.beam((-.56, 0, z), (.56, 0, z), .07)
        for i in range(spears):
            q = -.32 + .64 * i / max(1, spears - 1)
            with m.at((q, -.10, .50), rx(-8)): spear(m, 1.35, .50, .26, 'iron', .07, False)
def wallshield(m, x, y, z, face='y', r=.34, tile='t_shield', rim='iron'):
    with facing(m, x, y, z, face): m.plate(circle(r * 1.13, 8, ph=.39), .06, rim, back='')
    with facing(m, x, y, z, face), m.at((0, -.045, 0)): m.plate(circle(r, 8, ph=.39), .03, tile, edge='', dome=.05, back='', uvbox=((-r, -r), (r, r)))
def corners(m, x0, x1, y0, y1, z0, z1, w=.22, tile='beam'):
    for x in (x0, x1):
        for y in (y0, y1): post(m, x, y, z0, z1, w, tile)
def ring_beam(m, x0, x1, y0, y1, z, w=.18, h=.2, tile='beam', sides='yYxX'):
    if 'y' in sides: m.beam((x0 - w, y0, z), (x1 + w, y0, z), w, h, tile)
    if 'Y' in sides: m.beam((x0 - w, y1, z), (x1 + w, y1, z), w, h, tile)
    if 'x' in sides: m.beam((x0, y0, z), (x0, y1, z), w, h, tile, caps=False)
    if 'X' in sides: m.beam((x1, y0, z), (x1, y1, z), w, h, tile, caps=False)
def plinth(m, x0, x1, y0, y1, h=.35, tile='stone', out=.12):
    m.walls(x0 - out, x1 + out, y0 - out, y1 + out, 0, h, tile); P = [(x0 - out, y0 - out, h), (x1 + out, y0 - out, h), (x1 + out, y1 + out, h), (x0 - out, y1 + out, h)]
    m.sheet(P, 'rock')
def ground(m, r, tile='dirt', n=10, z=.03, sq=3, ry_=None):
    """Trodden ground under a yard: round for small ones, or a square of patches with an uneven edge."""
    if sq < 5: m.loft([(0, 0, 0, r, r), (0, 0, z, r * .95, r * .95)], tile, n=n, sq=sq, caps=(False, True)); return
    k = max(3, round(r)) if tile != 'soil' else round(r); P = {}; soft = tile != 'soil'
    for i in range(k + 1):
        for j in range(k + 1):
            e = i in (0, k) or j in (0, k); q = -m.rng.uniform(.0, .30 if soft else .16) if e else 0; f = lambda t: (t / k * 2 - 1); x, y = f(i) * (r + q), f(j) * (r + q)
            if i in (0, k) and j in (0, k): x, y = x * (.80 if soft else .93), y * (.80 if soft else .93)
            P[i, j] = m.pt((x, y, z if not e else .012))
    for i in range(k):
        for j in range(k):
            u, v = ((0, 1) if i % 2 == 0 else (1, 0)), ((0, 1) if j % 2 == 0 else (1, 0)); m.face([P[i, j], P[i + 1, j], P[i + 1, j + 1], P[i, j + 1]], [m.uvp(tile, u[0], v[0]), m.uvp(tile, u[1], v[0]), m.uvp(tile, u[1], v[1]), m.uvp(tile, u[0], v[1])])
def battlements(m, x0, x1, y0, y1, z, w=.36, h=.34, d=.24, tile='stone', gap=.75, cap=None):
    for (a, b, ax) in (((x0, y0), (x1, y0), 0), ((x0, y1), (x1, y1), 0), ((x0, y0), (x0, y1), 1), ((x1, y0), (x1, y1), 1)):
        L = max(abs(b[0] - a[0]), abs(b[1] - a[1])); n = max(1, round(L / gap))
        for i in range(n + 1):
            if ax == 1 and i in (0, n): continue
            x, y = a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n; m.box((w if ax == 0 else d, d if ax == 0 else w, h) if not (ax == 0 and i in (0, n)) else (w, w, h), tile, (x, y, z + h / 2), full=True, top=cap or 'rock')
def flames(m, x, y, z, r=.3, h=.8):
    for i, (dx, dy, q, k, t) in enumerate(((0, 0, 1, 1, 0), (.45, .15, .6, .62, 12), (-.4, .25, .62, .7, -10), (.0, -.45, .55, .55, 4))):
        with m.at((x + dx * r, y + dy * r, z), ry(t)): m.loft([(0, 0, 0, r * .5 * q), (.02, 0, h * k * .32, r * .72 * q), (-.03, 0, h * k * .68, r * .36 * q), (.02, 0, h * k, 0)], 'fire', n=5, caps=(False, False), phase=i)

# ---------------------------------------------------------------- homes
def hut():
    m = Model('hut', 50)
    m.loft([(0, 0, 0, 1.42), (0, 0, 1.18, 1.32)], 'plaster', n=9, caps=(False, False)); m.loft([(0, 0, 0, 1.50), (0, 0, .28, 1.45)], 'stone', n=9, caps=(False, True), capt='rock')
    for k in range(9): a = math.pi / 9 + 2 * math.pi * k / 9 - math.pi / 2; m.beam((math.cos(a) * 1.44, math.sin(a) * 1.44, .2), (math.cos(a) * 1.35, math.sin(a) * 1.35, 1.25), .13, caps=False)
    m.spire((0, 0), [(1.00, 1.86), (1.62, 1.34), (2.22, .74), (2.74, .24)], 'thatch', n=10, eave='thatch', lip=.16); m.loft([(0, 0, 2.70, .30), (0, 0, 2.86, .22), (0, 0, 3.05, .05)], 'rope', n=7)
    door(m, 0, -1.40, .0, w=.76, h=1.22, tile='t_hem', step=True)
    for s in (-1, 1): m.beam((s * .75, -1.98, 0), (s * .70, -1.90, 1.22), .10)
    m.sheet([(-.86, -2.02, 1.12), (.86, -2.02, 1.12), (.80, -1.36, 1.52), (-.80, -1.36, 1.52)], 't_stripe'); m.sheet([(-.86, -2.02, .92), (.86, -2.02, .92), (.86, -2.02, 1.12), (-.86, -2.02, 1.12)], 't_hem')
    barrel(m, 1.42, -1.22, r=.20, h=.5); logpile(m, -1.55, -.95, L=.7, r=.10, rows=(3, 2), axis='y'); flag(m, .0, .0, 2.95, .95, .62, 't_plain', fh=.38)
    return m

def cabin_body(m, x0, x1, y0, y1, z0, z1, logs='planks', out=.24):
    """Walls with crossed log ends at the corners."""
    m.walls(x0, x1, y0, y1, z0, z1, logs); n = max(2, round((z1 - z0) / .42))
    for x in (x0, x1):
        for y in (y0, y1):
            for i in range(n):
                z = z0 + (i + .5) * (z1 - z0) / n; q = out * (1 if i % 2 else .55); m.box((q * 2, q * 2, (z1 - z0) / n * .82), 'wood', (x, y, z), faces='xXyYZ')

def small_house():
    m = Model('small-house'); plinth(m, -1.35, 1.35, -1.05, 1.15, .25); m.walls(-1.35, 1.35, -1.05, 1.15, .25, 1.55, 'planks')
    corners(m, -1.35, 1.35, -1.05, 1.15, .2, 1.6, .24); m.gable(0, .05, 1.55, 2.7, 2.2, 1.30, 'thatch', over=.36, thick=.22, sag=.10, gwall='planks', rows=2)
    door(m, -.35, -1.06, .25, w=.80, h=1.12); window(m, .75, -1.06, 1.02, w=.46, h=.46, shutters='t_plain'); window(m, 1.36, .1, 1.0, 'X', .46, .46, shutters='t_plain'); window(m, 0, 1.16, 1.0, 'Y', .46, .46)
    m.sheet([(-1.05, -1.66, 1.38), (.35, -1.66, 1.38), (.35, -1.02, 1.66), (-1.05, -1.02, 1.66)], 't_stripe'); m.sheet([(-1.05, -1.66, 1.20), (.35, -1.66, 1.20), (.35, -1.66, 1.38), (-1.05, -1.66, 1.38)], 't_hem')
    for x in (-1.0, .30): m.beam((x, -1.62, 0), (x, -1.62, 1.36), .09)
    chimney(m, 1.0, .62, 0.2, 2.98, .55); barrel(m, 1.05, -1.42, r=.20, h=.5); hanging(m, -1.72, .05, 2.30, 'x', .50, .55, 't_banner', False); logpile(m, -1.65, .5, L=1.0, r=.11, rows=(2, 1), axis='y')
    flag(m, -1.55, .05, 2.9, 1.0, .62, 't_plain', fh=.36)
    return m

def frame_wall(m, x0, x1, y0, y1, z0, z1, mids=(0,), braces=True, sides='yYxX', w=.15):
    """Dark timbers over plaster."""
    corners(m, x0, x1, y0, y1, z0, z1, .22); ring_beam(m, x0, x1, y0, y1, z0 + .06, .16, .18, sides=sides); ring_beam(m, x0, x1, y0, y1, z1 - .06, .16, .18, sides=sides)
    if 'X' in sides and braces:
        for x in (x0, x1): m.beam((x, y0 + .1, z0 + .1), (x, (y0 + y1) / 2, z1 - .1), .10, .12, caps=False, up=(1, 0, 0)); m.beam((x, y1 - .1, z0 + .1), (x, (y0 + y1) / 2, z1 - .1), .10, .12, caps=False, up=(1, 0, 0))
    for x in mids: 
        if 'y' in sides: m.beam((x, y0, z0), (x, y0, z1), .10, w, caps=False, up=(0, 1, 0))

def house():
    m = Model('house'); x0, x1, y0, y1 = -1.55, 1.55, -1.15, 1.35; plinth(m, x0, x1, y0, y1, .45); m.walls(x0, x1, y0, y1, .45, 1.95, 'plaster'); frame_wall(m, x0, x1, y0, y1, .45, 1.95, (-.02,))
    m.gable(0, .1, 1.95, 3.1, 2.5, 1.55, 'troof', over=.34, thick=.16, sag=.12, gwall='plaster', rows=2)
    door(m, -.72, -1.16, .28, w=.82, h=1.35, arch=True); window(m, .78, -1.17, 1.28, w=.62, h=.62, shutters='t_plain'); window(m, 1.57, .1, 1.35, 'X', .5, .6); window(m, -1.57, .1, 1.35, 'x', .5, .6); window(m, 1.60, .1, 2.62, 'X', .42, .5); window(m, -1.60, .1, 2.62, 'x', .42, .5)
    chimney(m, .95, .72, 1.6, 3.95, .55, 'brick'); m.box((.75, .26, .20), 'crate', (.78, -1.34, .82)); [m.ball((.56 + .22 * i, -1.36, .98), .10, ('p_red', 'p_yellow', 'p_red')[i], n=5, rows=1) for i in range(3)]
    barrel(m, 1.42, -1.42); hanging(m, -.02, -1.30, 1.9, w=.42, h=.62, tile='t_tabard')
    return m

def large_house():
    m = Model('large-house'); x0, x1, y0, y1 = -1.6, 1.6, -1.10, 1.55; plinth(m, x0, x1, y0, y1, .2); m.walls(x0, x1, y0, y1, .2, 1.65, 'stone')
    a0, a1, b0, b1 = -1.75, 1.75, -1.30, 1.65; m.walls(a0, a1, b0, b1, 1.65, 3.0, 'plaster'); frame_wall(m, a0, a1, b0, b1, 1.65, 3.0, (-.62, .62))
    m.gable(0, .175, 3.0, 3.5, 2.95, 1.65, 'troof', over=.25, thick=.16, sag=.14, gwall='plaster', rows=2)
    # front gable
    m.gable(0, -.72, 3.0, 1.75, 1.30, 1.15, 'troof', axis='y', over=.18, thick=.14, sag=.06, gwall='plaster', rows=1); window(m, 0, -1.62, 3.38, w=.46, h=.55)
    door(m, 0, -1.12, .12, w=.95, h=1.40, arch=True, frame='rock')
    for s in (-1, 1): window(m, s * 1.05, -1.12, .98, w=.45, h=.55); window(m, s * 1.15, -1.31, 2.35, w=.52, h=.62, shutters='t_plain'); window(m, s * 1.76, .2, 2.35, 'X' if s > 0 else 'x', .5, .6); m.beam((s * 1.5, -1.12, 1.25), (s * 1.5, -1.34, 1.62), .12)
    window(m, 0, -1.31, 2.32, w=.62, h=.66); chimney(m, -1.05, .95, 2.6, 5.0, .55, 'brick'); hanging(m, -.62, -1.40, 2.92, w=.36, h=.85); hanging(m, .62, -1.40, 2.92, w=.36, h=.85)
    barrel(m, 1.65, -1.55, r=.2, h=.52); crate(m, -1.6, -1.55, s=.42, turn=12)
    return m

# ---------------------------------------------------------------- town halls
def wooden_town_hall():
    m = Model('wooden-town-hall'); x0, x1, y0, y1 = -3.3, 3.3, -1.7, 3.1
    plinth(m, x0, x1, y0, y1, .45, out=.22); m.walls(x0, x1, y0, y1, .45, 2.75, 'planks')
    for x in (-3.3, -1.75, 1.75, 3.3):
        for y in (y0, y1): log(m, (x, y, .2), (x, y, 2.78), .21, 7)
    for x in (x0, x1):
        for y in (.0, 1.5): log(m, (x, y, .2), (x, y, 2.78), .19, 6)
    ring_beam(m, x0, x1, y0, y1, 2.75, .26, .26)
    m.gable(0, .7, 2.8, 6.6, 4.8, 3.1, 'shingle', over=.42, thick=.24, sag=.30, gwall='planks', rows=3, ridge='beam')
    # crossed, carved beam ends at the ridge
    for e in (-1, 1):
        for s in (-1, 1): m.tube([(e * 3.76, .7 + s * .5, 5.45), (e * 3.78, .7 - s * .22, 6.35), (e * 3.90, .7 - s * .50, 6.70), (e * 4.0, .7 - s * .42, 6.98)], [.13, .13, .11, .03], 'wood', n=5)
    # the great porch, with a roof in team colours
    for s in (-1, 1): log(m, (s * 1.35, -3.45, 0), (s * 1.35, -3.45, 2.65), .22, 8); log(m, (s * 1.35, -2.4, 0), (s * 1.35, -2.4, 2.6), .18, 6); m.box((.62, .62, .34), 'rock', (s * 1.35, -3.45, .17), taper=(.8, .8)); m.beam((s * 1.35, -3.9, 2.70), (s * 1.35, -1.5, 2.70), .24, .24); m.beam((s * 1.35, -3.45, 1.95), (s * .72, -3.45, 2.62), .15)
    m.beam((-1.75, -3.45, 2.72), (1.75, -3.45, 2.72), .26, .28)
    m.gable(0, -2.05, 2.82, 3.4, 2.9, 1.75, 'troof', axis='y', over=.34, thick=.18, sag=.14, gwall='planks', rows=2, ridge='beam'); m.ball((0, -3.93, 4.72), (.17, .17, .20), 'gold', n=6, rows=2)
    with m.at((0, -3.80, 3.42)): m.plate(circle(.44, 9, ph=.35), .07, 'gold'); m.plate(circle(.37, 9, ph=.35), .14, 't_shield', edge='', uvbox=((-.37, -.37), (.37, .37)))
    m.box((3.1, 1.7, .22), 'planks', (0, -2.6, .22), full=False, top='planks'); m.box((2.2, .4, .14), 'planks', (0, -3.62, .07))
    door(m, 0, -1.74, .33, w=1.55, h=1.95, double=True, step=False)
    for s in (-1, 1):
        hanging(m, s * 2.52, -1.98, 2.62, w=.82, h=1.55); hanging(m, s * 3.62, .75, 2.70, 'X' if s > 0 else 'x', .85, 1.5); window(m, s * 3.33, 2.3, 1.75, 'X' if s > 0 else 'x', .6, .7); window(m, s * 3.33, -.85, 1.75, 'X' if s > 0 else 'x', .6, .7)
        m.loft([(s * 1.95, -3.35, 0, .10), (s * 1.95, -3.35, 1.15, .08)], 'wood', n=5); m.loft([(s * 1.95, -3.35, 1.12, .13), (s * 1.95, -3.35, 1.32, .24)], 'irondark', n=6, capt='coal'); flames(m, s * 1.95, -3.35, 1.30, .20, .55)
    # smoke house on the ridge
    m.box((1.0, .9, .85), 'planks', (0, .7, 6.0), faces='xXyY'); [m.box((.55, .06, .32), 'windowlit', (0, .7 + s * .46, 6.14)) for s in (-1, 1)]; m.gable(0, .7, 6.38, 1.0, .9, .55, 'shingle', over=.24, thick=.12, sag=.03, gwall='planks', rows=1)
    flag(m, 0, .7, 6.9, 1.75, 1.25, fh=.78, turn=-25)
    # side store with a lean-to roof
    logpile(m, 3.70, 1.55, L=1.9, r=.14, rows=(2, 1), axis='y'); barrel(m, -3.62, -1.75, r=.25, h=.66); barrel(m, -3.62, -2.30, r=.23, h=.6); crate(m, 3.55, -1.95, s=.58, turn=10); crate(m, 3.55, -2.55, s=.45, turn=-14); sack(m, 3.05, -2.25)
    chimney(m, -2.2, 2.2, 3.5, 5.75, .7)
    return m

def round_tower(m, x, y, r, z1, roofh, tile='stone', roof='troof', n=8, z0=0, win=True, over=.26, knob=True):
    m.loft([(x, y, z0, r * 1.10), (x, y, z0 + .4, r)], tile, n=n, caps=(False, False)); m.loft([(x, y, z0 + .4, r), (x, y, (z0 + z1) / 2, r * .97)], tile, n=n, caps=(False, False)); m.loft([(x, y, (z0 + z1) / 2, r * .97), (x, y, z1 - .35, r * .95)], tile, n=n, caps=(False, False)); m.loft([(x, y, z1 - .35, r * 1.10), (x, y, z1, r * 1.13)], tile, n=n, caps=(True, False), capt='rock')
    m.spire((x, y), [(z1 - .05, r + over), (z1 + roofh * .38, r * .72), (z1 + roofh, 0)], roof, n=n, lip=.10)
    if knob: m.ball((x, y, z1 + roofh), (.10, .10, .14), 'gold', n=6, rows=1)

def stone_town_hall():
    m = Model('stone-town-hall'); x0, x1, y0, y1 = -2.9, 2.9, -1.9, 2.9
    m.box((7.6, 6.9, .34), 'stone', (0, .3, .17), faces='xXyYZ', top='paving', full=False); m.walls(x0, x1, y0, y1, .34, 3.5, 'stone')
    for x in (-1.45, 1.45):                                       # buttresses
        for y, s in ((y0, -1), (y1, 1)): m.box((.42, .5, 2.7), 'stone', (x, y + s * .16, 1.65), taper=(.85, .5), shear=(0, -s * .1), faces='xXyYZ', top='rock')
    m.box((6.1, 5.1, .24), 'trim', (0, .5, 3.56), faces='xXyY', full=True); m.box((6.2, 5.2, .1), 'rock', (0, .5, 3.70), faces='xXyYZ')
    m.gable(0, .5, 3.72, 5.6, 4.8, 2.6, 'troof', over=.24, thick=.2, sag=.26, gwall='stone', rows=3, ridge='trim', ends='marble')
    for x, y in ((-3.1, -2.1), (3.1, -2.1), (-3.1, 3.05), (3.1, 3.05)):
        round_tower(m, x, y, .72, 4.3 if y < 0 else 3.9, 2.0, n=8, over=.20)
        if y < 0: window(m, x, y - .72, 3.1, w=.34, h=.62, arch=True, sill='rock'); hanging(m, x, y - .80, 2.45, w=.62, h=1.25)
    # gatehouse
    m.walls(-1.55, 1.55, -3.35, -1.9, .0, 3.55, 'stone', 'yxX'); m.gable(0, -2.4, 3.55, 1.9, 3.1, 1.75, 'troof', axis='y', over=.24, thick=.18, sag=.14, gwall='stone', rows=2, ridge='trim', ends='marble')
    for s in (-1, 1): m.box((.44, .44, 3.5), 'stone', (s * 1.55, -3.38, 1.75), faces='xXyYZ', top='rock'); m.loft([(s * 1.55, -3.38, 3.5, .34), (s * 1.55, -3.38, 3.62, .34), (s * 1.55, -3.38, 4.15, 0)], 'gold', n=4, sq=9); m.box((.6, .5, .18), 'marble', (s * 1.55, -3.40, 3.45))
    door(m, 0, -3.38, .22, w=1.6, h=2.05, tile='doorstrong', arch=True, frame='marble', step=False); m.box((2.6, .62, .22), 'marble', (0, -3.62, .11)); 
    with m.at((0, -3.42, 3.05)): m.plate(circle(.50, 10), .08, 'gold'); m.plate(circle(.42, 10), .16, 't_shield', edge='', uvbox=((-.42, -.42), (.42, .42)))
    with m.at((0, -3.52, 4.35)): m.plate(circle(.30, 8, ph=.39), .10, 'windowlit', edge='marble')
    for s in (-1, 1):
        f = 'X' if s > 0 else 'x'
        for y in (-.6, .5, 1.6): window(m, s * 2.92, y, 2.3, f, .55, 1.3, arch=True, sill='marble')
        window(m, s * 2.86, .5, 4.6, f, .8, 1.0, arch=True, sill='marble'); window(m, s * 2.15, -1.92, 2.3, w=.5, h=1.2, arch=True, sill='marble')
        m.loft([(s * 2.15, -3.55, 0, .18), (s * 2.15, -3.55, .95, .13)], 'marble', n=6); m.loft([(s * 2.15, -3.55, .93, .16), (s * 2.15, -3.55, 1.13, .28)], 'gold', n=7, capt='coal'); flames(m, s * 2.15, -3.55, 1.10, .22, .6)
    # bell tower on the ridge
    m.box((1.25, 1.25, 1.35), 'stone', (0, .5, 6.45), faces='xXyY', full=False); [window(m, x, y, 6.62, f, .5, .75, arch=True, sill='marble') for x, y, f in ((0, -.14, 'y'), (.64, .5, 'X'), (-.64, .5, 'x'))]
    m.box((1.5, 1.5, .16), 'marble', (0, .5, 7.18)); m.spire((0, .5), [(7.24, .98), (7.72, .48), (8.7, 0)], 'troof', n=4, sq=9); flag(m, 0, .5, 8.5, 1.25, 1.1, fh=.66, turn=-25)
    return m

# ---------------------------------------------------------------- farm and wood
def farm():
    m = Model('farm'); ground(m, 3.95, 'soil', 8, .05, sq=9)
    # barn
    x0, x1, y0, y1 = -3.5, -.7, .9, 3.4; plinth(m, x0, x1, y0, y1, .2); m.walls(x0, x1, y0, y1, .2, 1.8, 'planks'); corners(m, x0, x1, y0, y1, .2, 1.85, .2); m.gable((x0 + x1) / 2, (y0 + y1) / 2, 1.8, 2.5, 2.8, 1.55, 'troof', axis='y', over=.3, thick=.16, sag=-.20, gwall='planks', rows=2)
    door(m, -2.1, .88, .1, w=1.35, h=1.5, double=True, step=False); window(m, -2.1, .86, 2.45, w=.5, h=.5); hanging(m, -3.05, .76, 1.75, w=.42, h=.85) 
    # grain tower
    m.loft([(.55, 2.7, 0, .72), (.55, 2.7, 1.35, .74)], 'staves', n=9, caps=(False, False)); m.loft([(.55, 2.7, 1.35, .74), (.55, 2.7, 2.5, .70)], 'staves', n=9, caps=(False, False)); m.spire((.55, 2.7), [(2.45, .92), (2.85, .55), (3.45, 0)], 'thatch', n=9)
    # wheat, cabbages and a ploughed strip
    for i in range(4):
        y = -3.25 + i * .82
        with m.at((-1.75, y, 0)): m.box((3.3, .56, .62), 'crop', (0, 0, .31), taper=(.97, .62), faces='xXyYZ')
    for i in range(4):
        x = .85 + i * .78; m.box((.42, 3.1, .16), 'soil', (x, -1.75, .08), taper=(.6, .97), faces='xXyYZ')
        for j in range(4): m.ball((x, -3.0 + j * .82, .25), (.21, .21, .17), 'cabbage', n=6, rows=1) if (i + j) % 7 else sack(m, x, -3.0 + j * .82, .1, .14)
    # scarecrow in team colours
    m.beam((.28, -1.75, 0), (.28, -1.75, 1.5), .09); m.beam((-.32, -1.75, 1.15), (.88, -1.75, 1.15), .08); m.loft([(.28, -1.75, .55, .30, .18), (.28, -1.75, 1.18, .24, .14), (.28, -1.75, 1.26, .08)], 't_hem', n=6); m.ball((.28, -1.75, 1.42), .15, 'c_linen', n=6, rows=2); m.loft([(.28, -1.75, 1.50, .28), (.28, -1.75, 1.54, .15), (.28, -1.75, 1.78, .03)], 'hay', n=7)
    for s in (-1, 1): m.loft([(.28 + s * .20, -1.75, 1.17, .09), (.28 + s * .52, -1.75, 1.13, .12)], 't_cloth', n=5, auto=True)
    for x, y, t, z in ((1.75, 1.0, 12, .05), (2.55, 1.15, -8, .05), (2.15, 1.08, 4, .50)): hay(m, x, y, z, turn=t)
    m.box((1.1, .5, .36), 'planks', (2.9, 2.3, .22), faces='xXyYZ', top='water'); 
    f = 3.85; fence(m, (-f, -f), (-.6, -f), step=1.65); fence(m, (.6, -f), (f, -f), step=1.65); fence(m, (f, -f), (f, f), step=1.95); fence(m, (-f, -f), (-f, .5), step=1.5); fence(m, (f, f), (1.5, f), step=1.2)
    for s in (-1, 1): post(m, s * .6, -f, 0, 1.45, .16)
    m.beam((-.78, -f, 1.45), (.78, -f, 1.45), .14); hanging(m, 0, -f - .05, 1.40, w=.70, h=.55, pole=False)
    return m

def woodcutters_house():
    m = Model('woodcutters-house'); ground(m, 1.95, 'dirt', 8, .04, sq=6); x0, x1, y0, y1 = -1.65, .75, -.35, 1.65
    cabin_body(m, x0, x1, y0, y1, 0, 1.6, out=.17); m.gable((x0 + x1) / 2, (y0 + y1) / 2, 1.6, 2.4, 2.0, 1.25, 'shingle', over=.28, thick=.2, sag=.08, gwall='planks', rows=2)
    door(m, -.85, -.38, .02, w=.76, h=1.25, step=False); window(m, .15, -.38, .95, w=.44, h=.44, shutters='t_plain'); hanging(m, -.45, -.68, 2.42, w=.55, h=.62, pole=False); chimney(m, -1.15, 1.2, .8, 3.0, .5)
    for x, y in ((1.78, -.2), (1.78, 1.6)): post(m, x, y, 0, 1.25, .14)
    m.sheet([(1.98, -.42, 1.18), (1.98, 1.85, 1.18), (.70, 1.85, 1.68), (.70, -.42, 1.68)], 'troof', full=True); m.sheet([(1.98, 1.85, 1.10), (1.98, -.42, 1.10), (.70, -.42, 1.60), (.70, 1.85, 1.60)], 'planks'); m.beam((1.98, -.45, 1.14), (1.98, 1.88, 1.14), .09, .12); m.beam((1.98, -.42, 1.13), (.72, -.42, 1.63), .08, .12)
    logpile(m, 1.30, .72, L=1.7, r=.135, rows=(3, 3, 2), axis='y')
    m.loft([(-1.25, -1.25, 0, .30), (-1.25, -1.25, .10, .24), (-1.25, -1.25, .40, .23)], 'bark', n=8, capt='rings')
    with m.at((-1.22, -1.25, .40), rx(24) @ rz(35)): 
        with m.at((0, 0, .60), rx(180)): axe(m, .78, .23, 'iron')
    for s in (-1, 1): m.beam((.35 + s * .45, -1.62, 0), (.35 + s * .45, -1.02, .72), .08); m.beam((.35 + s * .45, -1.02, 0), (.35 + s * .45, -1.62, .72), .08)
    log(m, (-.45, -1.32, .56), (1.25, -1.32, .56), .16, 8); m.box((.012, .75, .16), 'blade', (.62, -1.32, .76)); [m.box((.05, .06, .26), 'wood', (.62, -1.32 + s * .38, .80)) for s in (-1, 1)]
    flag(m, 1.80, -1.55, 0, 2.5, .75, fh=.5)
    return m

# ---------------------------------------------------------------- fires
def campfire():
    m = Model('campfire', 50); ground(m, .92, 'dirt', 9, .03, sq=2)
    for k in range(9):
        a = k * .698; r = m.rng.uniform(.13, .19); m.loft([(math.cos(a) * .66, math.sin(a) * .66, 0, r), (math.cos(a) * .65, math.sin(a) * .65, r * .95, r * .92), (math.cos(a) * .64, math.sin(a) * .64, r * 1.5, r * .4)], 'rock' if k % 3 else 'mossrock', n=5, phase=a)
    m.loft([(0, 0, .02, .46), (0, 0, .10, .34)], 'coal', n=8)
    for k in range(5): a = k * 1.257 + .3; log(m, (math.cos(a) * .52, math.sin(a) * .52, .05), (math.cos(a) * -.05, math.sin(a) * -.05, .66), .07, 5)
    flames(m, 0, 0, .10, .34, 1.05)
    for s in (-1, 1): m.beam((s * .78, .12, 0), (s * .78, .12, 1.30), .07); m.beam((s * .78, .12, 1.28), (s * .90, .12, 1.45), .05)
    m.beam((-.88, .12, 1.32), (.88, .12, 1.32), .06, tile='wood'); m.beam((.30, .12, 1.30), (.30, .12, 1.05), .025, tile='iron', caps=False); m.loft([(.30, .12, .76, .10), (.30, .12, .86, .17), (.30, .12, 1.02, .15), (.30, .12, 1.06, .17)], 'irondark', n=7, capt='maw')
    log(m, (-.92, -.62, .11), (-.30, -.95, .11), .12, 6)
    with m.at((.78, .10, 0)): m.plate([(-.10, .82), (0, .74), (.10, .82), (.10, 1.24), (-.10, 1.24)], .03, 't_hem')
    with m.at((-.78, .10, 0)): m.plate([(-.10, .82), (0, .74), (.10, .82), (.10, 1.24), (-.10, 1.24)], .03, 't_hem')
    return m

def fire_pit():
    m = Model('fire-pit'); m.loft([(0, 0, 0, .98), (0, 0, .24, .94)], 'stone', n=8, sq=3.4, capt='marble'); m.loft([(0, 0, .24, .66), (0, 0, .72, .60)], 'stone', n=8, caps=(False, False)); m.loft([(0, 0, .72, .72), (0, 0, .88, .72)], 'marble', n=8, capt='coal'); m.loft([(0, 0, .885, .56), (0, 0, .95, .30)], 'coal', n=8)
    flames(m, 0, 0, .90, .42, 1.35)
    for k in range(4):
        a = math.pi / 4 + k * math.pi / 2; x, y = math.cos(a) * 1.08, math.sin(a) * 1.08; x, y = max(-.82, min(.82, x)), max(-.82, min(.82, y)); m.box((.26, .26, 1.25), 'stone', (x, y, .85), faces='xXyYZ', taper=(.8, .8), top='paving'); m.loft([(x, y, 1.47, .15), (x, y, 1.55, .15), (x, y, 1.78, 0)], 'gold', n=4, sq=9)
        t = math.degrees(math.atan2(y, x)) + 90
        with m.at((x, y, 0), rz(t)), m.at((0, -.145, 0)): m.plate([(-.13, .72), (0, .62), (.13, .72), (.13, 1.34), (-.13, 1.34)], .03, 't_hem', edge='')
    return m

# ---------------------------------------------------------------- towers
def legs4(m, r0, r1, z1, w=.17, braces=((0, .5), (.5, 1))):
    p = lambda sx, sy, t: V(sx * (r0 + (r1 - r0) * t), sy * (r0 + (r1 - r0) * t), z1 * t)
    for sx in (-1, 1):
        for sy in (-1, 1): m.beam(p(sx, sy, 0), p(sx, sy, 1), w)
    for a, b in braces:
        for (u, v) in (((-1, -1), (1, -1)), ((1, -1), (1, 1)), ((1, 1), (-1, 1)), ((-1, 1), (-1, -1))): m.beam(p(*u, a + .03), p(*v, b), .08, .09, caps=False); m.beam(p(*v, a + .03), p(*u, b), .08, .09, caps=False)

def watch_tower():
    m = Model('watch-tower'); legs4(m, .86, .62, 3.0); m.box((1.9, 1.9, .14), 'planks', (0, 0, 3.05), full=False); 
    for s in (-1, 1): m.beam((-1.02, s * .80, 2.93), (1.02, s * .80, 2.93), .14)
    for sx in (-1, 1):
        for sy in (-1, 1): post(m, sx * .86, sy * .86, 3.1, 4.55, .13); m.box((.40, .40, .16), 'rock', (sx * .82, sy * .82, .08), taper=(.8, .8))
    for f, x, y in (('y', 0, -.90), ('X', .90, 0), ('Y', 0, .90), ('x', -.90, 0)):
        with facing(m, x, y, 3.42, f): m.box((1.76, .07, .58), 'planks', full=False, faces='yYZ')
        wallshield(m, x * 1.06, y * 1.06, 3.44, f, .25)
    m.spire((0, 0), [(4.42, 1.30), (4.80, .80), (5.45, 0)], 'troof', n=4, sq=9); flag(m, 0, 0, 5.35, 1.0, .75, fh=.46)
    with m.at((0, -.94, 0), rx(-6)):                               # ladder
        for s in (-1, 1): m.beam((s * .20, 0, 0), (s * .20, 0, 3.1), .06, .06, caps=False)
        for i in range(7): m.beam((-.2, 0, .3 + i * .42), (.2, 0, .3 + i * .42), .05, caps=False)
    return m

def guard_tower():
    m = Model('guard-tower'); m.loft([(0, 0, 0, .97), (0, 0, .5, .88)], 'stone', n=4, sq=9, caps=(False, False)); m.loft([(0, 0, .5, .88), (0, 0, 1.8, .84)], 'stone', n=4, sq=9, caps=(False, False)); m.loft([(0, 0, 1.8, .84), (0, 0, 3.1, .80)], 'stone', n=4, sq=9, caps=(False, False))
    for sx in (-1, 1):
        for sy in (-1, 1): m.beam((sx * .80, sy * .80, 2.55), (sx * .97, sy * .97, 3.15), .13)
    m.box((2.0, 2.0, .16), 'beam', (0, 0, 3.18)); m.walls(-.95, .95, -.95, .95, 3.26, 4.4, 'planks'); corners(m, -.95, .95, -.95, .95, 3.2, 4.5, .16)
    for f, x, y in (('y', 0, -.96), ('X', .96, 0), ('Y', 0, .96), ('x', -.96, 0)):
        with facing(m, x, y, 3.98, f): m.box((.95, .05, .36), 'void', faces='y'); m.box((1.1, .12, .08), 'beam', (0, -.03, -.22)); m.box((1.1, .12, .08), 'beam', (0, -.03, .22))
    for f, x, y in (('y', 0, -.86), ('X', .86, 0), ('x', -.86, 0)): hanging(m, x * 1.06, y * 1.06, 2.75, f, .62, 1.15)
    m.spire((0, 0), [(4.42, 1.28), (4.95, .74), (6.05, 0)], 'troof', n=4, sq=9); door(m, 0, -.93, .05, w=.66, h=1.2, tile='doorstrong', arch=True, frame='rock', step=False); m.ball((0, 0, 6.08), (.10, .10, .13), 'gold', n=6, rows=1); flag(m, 0, 0, 6.0, .9, .72, fh=.42)
    for sx in (-1, 1): m.loft([(sx * .72, -1.0, 1.75, .03), (sx * .72, -1.0, 2.05, .07)], 'wood', n=5); m.loft([(sx * .72, -1.0, 2.03, .07), (sx * .72, -1.0, 2.16, .09), (sx * .72, -1.0, 2.38, 0)], 'fire', n=5)
    return m

def stone_shooting_tower():
    m = Model('stone-shooting-tower'); n = 8
    for a, b, r0, r1 in ((0, .45, .98, .92), (.45, 1.65, .90, .84), (1.65, 2.9, .84, .80)): m.loft([(0, 0, a, r0), (0, 0, b, r1)], 'stone', n=n, sq=2.6, caps=(False, False))
    m.loft([(0, 0, 2.55, .82), (0, 0, 2.9, 1.0), (0, 0, 3.3, 1.0)], 'stone', n=n, sq=2.6, caps=(False, True), capt='planks')
    for k in range(8):
        a = k * math.pi / 4 + math.pi / 8
        with m.at((math.cos(a) * .92, math.sin(a) * .92, 3.45), rz(math.degrees(a) + 90)): m.box((.40, .20, .34), 'stone', faces='xXyYZ', top='rock', full=True)
    door(m, 0, -.92, .05, w=.68, h=1.25, tile='doorstrong', arch=True, frame='marble', step=False)
    for f, x, y in (('X', .88, 0), ('x', -.88, 0), ('Y', 0, .88)): hanging(m, x, y, 2.45, f, .60, 1.25)
    hanging(m, 0, -.93, 2.50, w=.62, h=.80); m.loft([(0, 0, 2.86, 1.03), (0, 0, 2.95, 1.03)], 'trim', n=n, sq=2.6, caps=(True, True))
    # the thrower on top
    for s in (-1, 1): m.beam((s * .30, -.40, 3.30), (s * .26, -.05, 4.15), .12); m.beam((s * .30, .45, 3.30), (s * .26, .0, 4.10), .11)
    m.beam((-.42, -.03, 4.12), (.42, -.03, 4.12), .13, tile='iron'); m.beam((0, -.55, 4.55), (0, .80, 3.62), .13); m.box((.34, .34, .36), 't_plate', (0, -.55, 4.42)); m.loft([(0, .80, 3.52, .08), (0, .80, 3.66, .19)], 'wood', n=7, capt='l_dark'); m.ball((0, .80, 3.75), .15, 'rock', n=6, rows=1)
    for x, y, r in ((.50, .30, .13), (.52, .02, .12), (-.52, .28, .13)): m.ball((x, y, 3.40), r, 'rock', n=5, rows=1)
    flag(m, -.55, -.52, 3.3, 1.7, .72, fh=.46)
    return m

# ---------------------------------------------------------------- army buildings (4 x 4)
def crossed(m, x, y, z, s=1.0, tile='blade', guard='gold'):
    for k in (-1, 1):
        with m.at((x, y - .03 * k, z), ry(k * 42), s): sword(m, .95, .08, tile, guard)

def wooden_barracks():
    m = Model('wooden-barracks'); ground(m, 1.98, 'dirt', 8, .04, sq=9); x0, x1, y0, y1 = -1.75, 1.75, -.15, 1.70
    m.walls(x0, x1, y0, y1, 0, 1.75, 'planks')
    for x in (x0, -.60, .60, x1): log(m, (x, y0, 0), (x, y0, 1.80), .13, 6)
    for x in (x0, x1): log(m, (x, y1, 0), (x, y1, 1.80), .13, 6)
    m.gable(0, .78, 1.8, 3.5, 1.9, 1.35, 'thatch', over=.24, thick=.24, sag=.12, gwall='planks', rows=2)
    for e in (-1, 1):
        for s in (-1, 1): m.beam((e * 1.98, .78 + s * .3, 2.75), (e * 1.98, .78 - s * .30, 3.55), .11)
    door(m, 0, -.18, .02, w=.92, h=1.42, step=False)
    # awning over the door in team colours
    m.sheet([(-.85, -.95, 1.52), (.85, -.95, 1.52), (.80, -.12, 1.92), (-.80, -.12, 1.92)], 't_stripe'); m.sheet([(-.85, -.95, 1.32), (.85, -.95, 1.32), (.85, -.95, 1.52), (-.85, -.95, 1.52)], 't_hem'); [m.beam((s * .78, -.92, 0), (s * .78, -.92, 1.50), .10) for s in (-1, 1)]
    wallshield(m, -1.18, -.20, 1.10, r=.32); wallshield(m, 1.18, -.20, 1.10, r=.32); hanging(m, 1.80, .8, 1.65, 'X', .7, 1.1); hanging(m, -1.80, .8, 1.65, 'x', .7, 1.1)
    for i in range(5):                                            # spiked logs round the yard
        for s in (-1, 1): m.loft([(s * 1.82, -1.85 + i * .30, 0, .13), (s * 1.82, -1.85 + i * .30, .95 + .08 * (i % 2), .12), (s * 1.82, -1.85 + i * .30, 1.22 + .08 * (i % 2), 0)], 'bark', n=5, caps=(False, False))
    dummy(m, -1.05, -1.25, 15); rack(m, 1.12, -1.10, -10); flag(m, 1.82, -.40, 0, 3.1, .85, fh=.55, turn=200); barrel(m, -1.42, -.62, r=.17, h=.45)
    return m

def improved_barracks():
    m = Model('improved-barracks'); x0, x1, y0, y1 = -1.70, 1.70, -.75, 1.65; plinth(m, x0, x1, y0, y1, .2); m.walls(x0, x1, y0, y1, .2, 1.7, 'stone')
    a0, a1, b0, b1 = -1.82, 1.82, -.90, 1.75; m.walls(a0, a1, b0, b1, 1.7, 2.75, 'planks'); frame_wall(m, a0, a1, b0, b1, 1.7, 2.75, (-.75, .75), braces=False)
    m.gable(0, .425, 2.75, 3.64, 2.65, 1.45, 'troof', over=.16, thick=.18, sag=.12, gwall='planks', rows=2)
    # a square corner tower
    m.walls(-1.95, -.85, -1.55, -.45, 0, 3.5, 'stone', 'xyX'); m.wall((-.85, -.45), (-1.95, -.45), 2.4, 3.5, 'stone'); m.box((1.32, 1.32, .16), 'marble', (-1.40, -1.0, 3.5)); battlements(m, -1.90, -.90, -1.50, -.50, 3.56, .30, .30, .18, gap=.55); m.sheet([(-1.9, -1.5, 3.59), (-.9, -1.5, 3.59), (-.9, -.5, 3.59), (-1.9, -.5, 3.59)], 'planks'); flag(m, -1.40, -1.0, 3.55, 1.5, .95, fh=.6)
    hanging(m, -1.40, -1.60, 3.05, w=.72, h=1.45); window(m, -1.96, -1.0, 2.6, 'x', .28, .6, arch=True, sill='rock')
    door(m, .35, -.78, .12, w=1.05, h=1.42, tile='doorstrong', arch=True, frame='marble'); wallshield(m, .35, -1.02, 2.22, r=.36, rim='gold'); crossed(m, .35, -1.0, 2.22, .75)
    window(m, 1.28, -.78, 1.15, w=.42, h=.55, sill='rock'); window(m, 1.28, -.93, 2.25, w=.42, h=.48); window(m, 1.84, .4, 2.25, 'X', .5, .5); hanging(m, 1.76, .4, 1.6, 'X', .62, 1.0)
    rack(m, 1.30, -1.35, 0, 3); chimney(m, 1.05, 1.05, 2.9, 4.45, .5); barrel(m, 1.80, -1.05, r=.17, h=.46)
    return m

def archery_range():
    m = Model('archery-range'); ground(m, 1.98, 'grass', 8, .03, sq=9); x0, x1, y0, y1 = -1.80, .55, .35, 1.75
    m.walls(x0, x1, y0, y1, 0, 1.55, 'planks'); corners(m, x0, x1, y0, y1, 0, 1.6, .2); m.gable((x0 + x1) / 2, (y0 + y1) / 2, 1.55, 2.35, 1.4, 1.05, 'troof', over=.24, thick=.16, sag=.08, gwall='planks', rows=2)
    m.sheet([(-1.9, -.45, 1.22), (.65, -.45, 1.22), (.65, .36, 1.62), (-1.9, .36, 1.62)], 't_stripe'); m.sheet([(-1.9, -.45, 1.04), (.65, -.45, 1.04), (.65, -.45, 1.22), (-1.9, -.45, 1.22)], 't_hem'); [m.beam((x, -.40, 0), (x, -.40, 1.2), .10) for x in (-1.82, -.62, .57)]
    door(m, -1.25, .32, .02, w=.70, h=1.25, step=False); window(m, -.20, .33, .95, w=.6, h=.45)
    target(m, 1.28, 1.22, 0, .50); target(m, 1.35, .15, -22, .42); 
    m.box((1.2, .34, .10), 'planks', (-.55, -.72, .55), full=True); [m.beam((-.55 + s * .5, -.72, 0), (-.55 + s * .5, -.72, .5), .08) for s in (-1, 1)]
    for i in range(3):
        with m.at((-.95 + .4 * i, -.72, .60), rz(90) @ rx(0)): m.tube([(-.42, .0, .05), (-.2, .10, .05), (.2, .10, .05), (.42, .0, .05)], [.015, .03, .03, .015], 'wood', n=4)
    m.loft([(.42, -.85, 0, .15), (.42, -.85, .52, .18)], 'l_brown', n=7, capt='void')
    for i in range(5): a = i * 1.26; arrow_up(m, .42 + .08 * math.cos(a), -.85 + .08 * math.sin(a), .35)
    fence(m, (-1.88, -1.85), (.55, -1.85), step=1.2, h=.7); fence(m, (-1.88, -1.85), (-1.88, .3), step=1.05, h=.7); hay(m, 1.25, 1.80, 0, (1.2, .28, .55)); hay(m, 1.55, -.95, 0, (.6, .42, .4), 20)
    # the sign: a great bow
    for s in (-1, 1): m.tube([(-1.25 + .62, -.50, 2.20), (-.63 + s * .45, -.50, 2.32), (-.63 + s * .80, -.50, 2.08)], [.055, .05, .02], 'wood', n=5)
    m.beam((-1.42, -.50, 2.07), (.16, -.50, 2.07), .02, tile='rope'); m.beam((-.63, -.50, 1.75), (-.63, -.50, 2.62), .035, tile='wood'); m.loft([(-.63, -.50, 2.60, .07), (-.63, -.50, 2.80, 0)], 'blade', n=4)
    flag(m, 1.82, -1.80, 0, 2.8, .85, fh=.55, turn=200)
    return m
def arrow_up(m, x, y, z): m.beam((x, y, z), (x * 1.0 + (x - .42) * .5, y + (y + .85) * .5, z + .42), .018, tile='wood', caps=False); m.box((.06, .015, .13), 't_plain', (x + (x - .42) * .5, y + (y + .85) * .5, z + .40), faces='yYxX')

def stables():
    m = Model('stables'); ground(m, 1.98, 'hay', 8, .03, sq=9); x0, x1, y0, y1 = -1.80, 1.80, .10, 1.75
    m.walls(x0, x1, y0, y1, 0, 1.75, 'planks', 'xXY')
    m.sheet([(x0, .95, 0), (x1, .95, 0), (x1, .95, 1.75), (x0, .95, 1.75)], 'void')
    for x in (-1.8, -.6, .6, 1.8): post(m, x, y0, 0, 1.85, .17); 
    for x in (-.6, .6): m.box((.08, .85, 1.1), 'planks', (x, .5, .55), full=False)
    for i, x in enumerate((-1.2, 0, 1.2)): m.box((1.02, .08, .72), 'door', (x, y0 - .02, .42), faces='yxXZ'); m.beam((x - .55, y0, 1.76), (x + .55, y0, 1.76), .15, .2)
    for x, t in ((-1.2, 12), (1.2, -14)): horse_head(m, x, .02, 1.28, t)
    m.gable(0, .92, 1.82, 3.6, 1.75, 1.15, 'troof', over=.20, thick=.18, sag=.10, gwall='planks', rows=2)
    # hay loft gable in the middle
    m.gable(0, .40, 1.95, 1.15, 1.15, .85, 'troof', axis='y', over=.12, thick=.13, sag=.0, gwall='planks', rows=1); m.box((.55, .05, .5), 'hay', (0, -.21, 2.22), faces='y'); m.beam((0, -.20, 2.80), (0, -.72, 2.80), .10); m.beam((0, -.66, 2.78), (0, -.66, 2.25), .025, tile='rope', caps=False); hay(m, 0, -.66, 1.98, (.42, .30, .26))
    hanging(m, -1.8 - .06, .95, 1.68, 'x', .7, 1.05); hanging(m, 1.86, .95, 1.68, 'X', .7, 1.05); wallshield(m, 0, .0, 1.28, r=.24)
    fence(m, (-1.88, -1.85), (-.45, -1.85), h=.85, step=.75); fence(m, (.75, -1.85), (1.88, -1.85), h=.85, step=1.2); fence(m, (-1.88, -1.85), (-1.88, .05), h=.85, step=1.0); fence(m, (1.88, -1.85), (1.88, .05), h=.85, step=1.0)
    m.box((1.0, .40, .36), 'planks', (1.12, -1.35, .20), top='water', faces='xXyYZ', taper=(1.1, 1.15), full=True); hay(m, -1.35, -.70, 0, turn=8, s=(.8, .5, .42)); hay(m, -1.30, -1.15, 0, turn=-6, s=(.7, .45, .4)); flag(m, -.45, -1.85, 0, 2.6, .85, fh=.55)
    return m
def horse_head(m, x, y, z, turn=0, hide='horse', mane='h_black'):
    with m.at((x, y, z), rz(turn)):
        m.loft([(0, .25, -.30, .14, .20), (0, -.02, .02, .11, .16), (0, -.16, .22, .09, .12)], hide, n=6, auto=True, up=(0, 1, 0)); m.loft([(0, -.06, .30, .08, .09), (0, -.20, .26, .11, .13), (0, -.42, .08, .075, .09), (0, -.54, -.02, .065, .07)], hide, n=6, auto=True, up=(0, 0, 1)); m.loft([(0, .22, -.05, .04, .08), (0, .05, .22, .045, .10), (0, -.10, .40, .03, .04)], mane, n=5, auto=True, up=(1, 0, 0))
        for s in (-1, 1): m.loft([(s * .06, -.10, .34, .03), (s * .08, -.09, .48, 0)], hide, n=4); m.box((.02, .05, .05), 'void', (s * .10, -.25, .24))

def siege_workshop():
    m = Model('siege-workshop'); ground(m, 1.98, 'dirt', 8, .04, sq=9); x0, x1, y0, y1 = -1.80, 1.80, .0, 1.75
    m.walls(x0, x1, y0, y1, 0, 2.05, 'stone', 'xXY'); m.sheet([(x0, 1.1, 0), (x1, 1.1, 0), (x1, 1.1, 2.0), (x0, 1.1, 2.0)], 'void')
    for x in (x0, 0, x1): post(m, x, y0, 0, 2.15, .24); m.box((.38, .38, .24), 'rock', (x, y0, .12))
    m.beam((-1.95, y0, 2.12), (1.95, y0, 2.12), .24, .26); [m.beam((a, y0, 1.55), (b, y0, 2.05), .12) for a, b in ((-1.75, -1.25), (-.05, -.55), (.05, .55), (1.75, 1.25))]
    m.gable(0, .87, 2.2, 3.6, 1.85, 1.15, 'troof', over=.22, thick=.18, sag=.08, gwall='planks', rows=2)
    m.box((1.1, .5, .10), 'planks', (-.95, .55, .75), full=True); [m.beam((-.95 + s * .45, .55, 0), (-.95 + s * .45, .55, .72), .1) for s in (-1, 1)]
    with m.at((-.95, .45, .80), rz(90) @ rx(-90)): hammer(m, .5)
    # crane
    m.loft([(1.32, -.85, 0, .20), (1.32, -.85, 2.9, .13)], 'wood', n=7); m.beam((1.32, -.85, 2.75), (-.35, -1.25, 3.35), .17); m.beam((1.32, -.85, 1.75), (.35, -1.08, 3.05), .11); m.beam((1.32, -.85, 2.85), (1.85, -.72, 2.60), .16); m.box((.36, .36, .36), 'iron', (1.80, -.73, 2.42)); m.beam((-.30, -1.24, 3.30), (-.30, -1.24, 1.55), .035, tile='rope', caps=False); m.box((.12, .12, .12), 'iron', (-.30, -1.24, 1.55))
    # the engine being built
    for y in (-1.55, -.55):
        for s in (-1, 1):
            if (y, s) == (-.55, 1): continue
            with m.at((-.45 + s * .50, y, .30), rz(90)): m.plate(circle(.30, 10), .10, 'wheel', edge='irondark', uvbox=((-.3, -.3), (.3, .3)))
        m.loft([(-1.03, y, .30, .045), (.12, y, .30, .045)], 'iron', n=5, auto=True)
    for s in (-1, 1): m.beam((-.45 + s * .34, -1.78, .40), (-.45 + s * .34, -.35, .40), .14, .16); m.beam((-.45 + s * .34, -1.05, .45), (-.45 + s * .30, -1.20, 1.25), .12)
    m.beam((-.90, -1.20, 1.25), (.0, -1.20, 1.25), .13)
    with m.at((.42, -1.60, .30), ry(12) @ rz(20)): m.plate(circle(.30, 10), .10, 'wheel', edge='irondark', uvbox=((-.3, -.3), (.3, .3)))
    for x, y, r in ((1.55, -1.55, .18), (1.22, -1.68, .16), (1.40, -1.35, .15), (1.42, -1.56, .15)): m.ball((x, y, r * .85 + (.24 if (x, y) == (1.42, -1.56) else 0)), r, 'rock', n=6, rows=2)
    logpile(m, -1.62, -1.0, L=1.3, r=.11, rows=(2, 1), axis='y'); hanging(m, 1.86, .85, 1.95, 'X', .75, 1.25); hanging(m, -1.86, .85, 1.95, 'x', .75, 1.25); wallshield(m, 0, -.18, 2.20, r=.34)
    flag(m, -1.80, -1.82, 0, 2.7, .85, fh=.55)
    return m

def science_laboratory():
    m = Model('science-laboratory'); m.box((3.9, 3.7, .22), 'stone', (0, .1, .11), faces='xXyYZ', top='paving', full=True); x0, x1, y0, y1 = -.55, 1.72, -.65, 1.60
    m.walls(x0, x1, y0, y1, .22, 2.15, 'plaster'); frame_wall(m, x0, x1, y0, y1, .22, 2.15, ()); m.gable((x0 + x1) / 2, (y0 + y1) / 2, 2.15, 2.27, 2.25, 1.15, 'troof', over=.22, thick=.16, sag=.08, gwall='plaster', rows=2)
    # observatory: round tower with an open dome and a brass telescope
    X, Y = -.90, -.15; n = 9
    for a, b, r0, r1 in ((.2, .55, 1.0, .92), (.55, 1.9, .92, .88), (1.9, 3.1, .88, .86)): m.loft([(X, Y, a, r0), (X, Y, b, r1)], 'stone', n=n, caps=(False, False))
    m.loft([(X, Y, 3.05, 1.0), (X, Y, 3.25, 1.02)], 'marble', n=n); m.loft([(X, Y, 3.25, .95), (X, Y, 3.40, .95)], 'trim', n=n, caps=(False, False))
    m.loft([(X, Y, 3.40, .96), (X, Y, 3.80, .86), (X, Y, 4.12, .60), (X, Y, 4.30, .26), (X, Y, 4.34, 0)], 't_plate', n=n, caps=(False, False), wrap=3)
    for k in range(3): a = math.radians(30 + 120 * k); m.tube([(X + math.cos(a) * .98, Y + math.sin(a) * .98, 3.40), (X + math.cos(a) * .90, Y + math.sin(a) * .90, 3.80), (X + math.cos(a) * .62, Y + math.sin(a) * .62, 4.16), (X, Y, 4.40)], .05, 'gold', n=4, caps=(False, False))
    with m.at((X, Y, 3.72), rz(-22) @ rx(56)): m.box((.50, .42, .5), 'void', (0, 0, .72), faces='xXyY'); m.loft([(0, 0, .45, .16), (0, 0, 1.15, .18)], 'bronze', n=8); m.loft([(0, 0, 1.15, .215), (0, 0, 1.85, .235)], 'gold', n=8, capt='lens'); m.loft([(0, 0, 1.78, .27), (0, 0, 1.90, .27)], 'bronze', n=8, caps=(True, False))
    m.ball((X, Y, 4.42), (.09, .09, .12), 'gold', n=6, rows=1)
    door(m, .65, -.68, .14, w=.88, h=1.35, arch=True, frame='marble'); window(m, 1.35, -.67, 1.35, w=.42, h=.85, arch=True, sill='marble'); window(m, 1.74, .5, 1.35, 'X', .75, .95, arch=True, sill='marble'); window(m, X, Y - .93, 1.5, w=.36, h=.85, arch=True, sill='marble'); hanging(m, X, Y - .97, 2.85, w=.5, h=.78)
    with m.at((X - .90, Y, 2.35), rz(-90)): m.plate(circle(.36, 9), .06, 'chart', edge='gold')
    # a globe of rings on a stand, and a bubbling still
    gx, gy = 1.35, -1.35; m.loft([(gx, gy, .22, .20), (gx, gy, .72, .10)], 'marble', n=6); m.ball((gx, gy, 1.02), .19, 'magic', n=8, rows=3)
    for r, t in ((.32, 20), (.36, -50)):
        with m.at((gx, gy, 1.02), rz(t) @ rx(70 if t > 0 else 25)): c = circle(r, 10); [m.beam((*c[i], 0), (*c[(i + 1) % 10], 0), .035, tile='gold', caps=False) for i in range(10)]
    sx, sy = -.35, -1.42; m.box((.95, .42, .08), 'planks', (sx, sy, .68), full=True); [m.beam((sx + s * .38, sy, .2), (sx + s * .38, sy, .66), .08) for s in (-1, 1)]; m.ball((sx - .22, sy, .86), .15, 'glowgreen', n=7, rows=2); m.tube([(sx - .22, sy, .98), (sx - .18, sy, 1.18), (sx + .10, sy, 1.10), (sx + .26, sy, .86)], .03, 'bronze', n=4); m.loft([(sx + .28, sy, .72, .10), (sx + .28, sy, .88, .05)], 'water', n=6)
    chimney(m, 1.25, 1.10, 2.3, 3.75, .45, 'brick', 'glowgreen'); flag(m, 1.72, -1.65, .2, 2.4, .8, fh=.5); m.box((.42, .32, .26), 'book', (-1.55, -1.45, .35)); m.box((.34, .28, .14), 'book', (-1.52, -1.45, .55))
    return m

def foundation():
    m = Model('foundation'); ground(m, 1.98, 'dirt', 8, .06, sq=9); a, b = 1.62, 1.18
    m.box((3.5, 3.5, .10), 'rock', (0, 0, .08), faces='xXyYZ', top='stone', full=True)
    for x0, x1, y0, y1, h in ((-a, a, -a, -b, .38), (-a, a, b, a, .62), (-a, -b, -b, b, .50), (b, a, -b, b, .32)): m.walls(x0, x1, y0, y1, .1, h, 'stone'); m.sheet([(x0, y0, h), (x1, y0, h), (x1, y1, h), (x0, y1, h)], 'marble')
    m.box((1.0, .50, .06), 'planks', (0, -1.42, .40), full=True)
    for x in (-1.40, 1.40):
        for y in (-1.40, 1.40): post(m, x, y, .3, 1.25 if y > 0 else .95, .16)
    m.beam((-1.45, 1.40, 1.15), (1.45, 1.40, 1.15), .12); m.beam((-1.40, 1.40, 1.12), (-1.40, -1.40, .88), .10)
    logpile(m, .50, .42, .10, L=1.5, r=.11, rows=(3, 2)); [m.box((.36, .22, .18), 'rock', (-.72 + .40 * (i % 2), -.35 + .26 * (i // 2 % 2), .22 + .18 * (i // 4)), faces='xXyYZ') for i in range(6)]
    m.box((.55, .40, .26), 'planks', (.62, -.62, .24), taper=(1.25, 1.25), faces='xXyY', full=True); m.box((.60, .42, .02), 'sandrock', (.62, -.62, .33))
    flag(m, -1.62, -1.62, 0, 2.3, .95, fh=.62); 
    for s in ((1.85, -1.85), (1.85, 1.85), (-1.85, 1.85)): m.loft([(*s, 0, .05), (*s, .55, .05)], 'wood', n=4); m.box((.12, .12, .10), 't_plain', (*s, .50))
    m.beam((1.85, -1.85, .42), (1.85, 1.85, .42), .02, tile='rope', caps=False); m.beam((1.85, 1.85, .42), (-1.85, 1.85, .42), .02, tile='rope', caps=False)
    return m

# ---------------------------------------------------------------- walls (2 x 2 m cells)
def palisade(m, x0, x1, y=0, n=7, h=1.75, r=None, tile='bark'):
    r = r or (x1 - x0) / n / 2
    for i in range(n):
        x = x0 + (i + .5) * (x1 - x0) / n; q = h + (.12, -.02, .08, -.06)[i % 4]
        m.loft([(x, y, 0, r * 1.04, r * 1.25), (x, y, q, r * 1.02, r * 1.2)], tile, n=6, phase=0, caps=(False, False)); m.loft([(x, y, q, r * 1.02, r * 1.2), (x, y, q + .30, 0, 0)], 'wood', n=6, phase=0, caps=(False, False))
def wood_straight():
    m = Model('wooden-wall-straight', 50); palisade(m, -1, 1)
    for z in (.55, 1.32):
        for s in (-1, 1): m.beam((-1, s * .19, z), (1, s * .19, z), .10, .16, caps=False)
    for s in (-1, 1):
        with m.at((0, 0, 0), rz(0 if s < 0 else 180)), m.at((0, -.27, 0)): m.plate([(-.26, .72), (0, .60), (.26, .72), (.26, 1.36), (-.26, 1.36)], .04, 't_banner', edge='', uvbox=((-.26, .60), (.26, 1.36)))
    return m
def wood_post():
    m = Model('wooden-wall-post', 50)
    for sx in (-1, 1):
        for sy in (-1, 1): m.loft([(sx * .80, sy * .80, 0, .20), (sx * .80, sy * .80, 2.25, .19)], 'bark', n=6, caps=(False, False)); m.loft([(sx * .80, sy * .80, 2.25, .19), (sx * .80, sy * .80, 2.62, 0)], 'wood', n=6, caps=(False, False))
    for f in 'yXYx':
        with m.at((0, 0, 0), rz(TURN[f])):
            m.wall((-.99, -.99), (.99, -.99), 0, 1.78, 'planks')
            m.beam((-1, -.94, 1.80), (1, -.94, 1.80), .12, .16, caps=False)
    m.sheet([(-.95, -.95, 1.82), (.95, -.95, 1.82), (.95, .95, 1.82), (-.95, .95, 1.82)], 'planks', full=True)
    flag(m, 0, 0, 1.8, 1.55, .85, fh=.55)
    return m
def gate(m, wood=True, opened=False):
    y0, h = (.30, 1.95) if wood else (.42, 2.05); T = 'bark' if wood else 'stone'
    for s in (-1, 1):
        if wood: m.loft([(s * .83, 0, 0, .19), (s * .83, 0, 2.45, .17)], 'bark', n=7, caps=(False, False)); m.loft([(s * .83, 0, 2.45, .17), (s * .83, 0, 2.80, 0)], 'wood', n=7, caps=(False, False)); m.sheet([(s * .98, -.17, 0), (s * .98, .17, 0), (s * .98, .17, 1.9), (s * .98, -.17, 1.9)][::1 if s > 0 else -1], 'beam')
        else: m.box((.38, .92, 2.45), 'stone', (s * .81, 0, 1.225), faces='xXyY', full=False); m.box((.46, 1.0, .16), 'marble', (s * .77, 0, 2.50)); m.box((.30, .34, .30), 'stone', (s * .80, -.28, 2.72), top='rock', full=True); m.box((.30, .34, .30), 'stone', (s * .80, .28, 2.72), top='rock', full=True)
    if wood: m.beam((-1.0, 0, 2.18), (1.0, 0, 2.18), .24, .26); m.gable(0, 0, 2.30, 1.70, .62, .36, 'shingle', over=.10, thick=.08, sag=0, gwall='planks', rows=1, ridge=None)
    else: m.box((1.30, .80, .42), 'stone', (0, 0, 2.28), top='rock', full=True); m.box((1.30, .86, .09), 'trim', (0, 0, 2.10), full=True)
    tile = 'door' if wood else 'doorstrong'; w = .60
    for s in (-1, 1):
        a = s * 82 if opened else 0
        with m.at((s * .64, 0, 0), rz(a)): m.box((w + .03, .12, h), tile, (-s * w / 2, 0, h / 2 + .02))
    for s in (-1, 1):
        with m.at((0, 0, 0), rz(0 if s < 0 else 180)), m.at((0, -.17 if wood else -.44, 0)): m.plate(circle(.27, 8, 0, 2.22 if wood else 2.32, ph=.39), .05, 't_shield', edge='', uvbox=((-.27, 1.95 if wood else 2.05), (.27, 2.49 if wood else 2.59)))
def wood_gate_closed(): m = Model('wooden-wall-gate-closed', 50); gate(m); return m
def wood_gate_open(): m = Model('wooden-wall-gate-open', 50); gate(m, opened=True); return m
def strong_straight():
    m = Model('strong-wall-straight')
    for s in (-1, 1):
        f = lambda a, b, z0, z1, o0, o1, t: m.sheet([(a * -s, s * o0, z0), (b * -s, s * o0, z0), (b * -s, s * o1, z1), (a * -s, s * o1, z1)], t, full=True, s0=a + 9)
        f(-1, 1, 0, .35, .48, .42, 'stone'); f(-1, 1, .35, 1.75, .38, .36, 'stone'); m.sheet([(1 * -s * -1, s * .42, .35), (-1 * -s * -1, s * .42, .35), (-1 * -s * -1, s * .38, .35), (1 * -s * -1, s * .38, .35)][::-1], 'rock')
        m.beam((-1, s * .40, 1.78), (1, s * .40, 1.78), .14, .12, 'marble', caps=False)
        for x in (-.75, -.25, .25, .75):
            m.box((.30, .22, .34), 'stone', (x, s * .34, 1.99), faces='xXyYZ', top='rock', full=True)
        with m.at((0, 0, 0), rz(0 if s < 0 else 180)), m.at((0, -.43, 0)): m.plate([(-.27, .72), (0, .58), (.27, .72), (.27, 1.52), (-.27, 1.52)], .04, 't_banner', edge='', uvbox=((-.27, .58), (.27, 1.52)))
    m.sheet([(-1, -.36, 1.80), (1, -.36, 1.80), (1, .36, 1.80), (-1, .36, 1.80)], 'marble')
    for s in (-1, 1): m.wall((s, -.42 * s), (s, .42 * s), 0, 1.80, 'stone')                       # the ends, for a wall that stops
    return m
def strong_post():
    m = Model('strong-wall-post')
    for a, b, r0, r1 in ((0, .4, 1.0, .985), (.4, 1.3, .97, .96), (1.3, 2.25, .96, .95)): m.loft([(0, 0, a, r0), (0, 0, b, r1)], 'stone', n=4, sq=40, caps=(False, False))
    m.box((2.0, 2.0, .16), 'marble', (0, 0, 2.30)); battlements(m, -.82, .82, -.82, .82, 2.38, .36, .36, .22, gap=.82); m.sheet([(-.9, -.9, 2.39), (.9, -.9, 2.39), (.9, .9, 2.39), (-.9, .9, 2.39)], 'planks', full=True); flag(m, 0, 0, 2.38, 1.7, .95, fh=.6)
    for f, x, y in (('y', 0, -.97), ('X', .97, 0), ('Y', 0, .97), ('x', -.97, 0)): hanging(m, x, y, 2.05, f, .60, 1.0, pole=False)
    return m
def strong_gate_closed(): m = Model('strong-wall-gate-closed'); gate(m, False); return m
def strong_gate_open(): m = Model('strong-wall-gate-open'); gate(m, False, True); return m

def scaffold(size):
    def fn():
        m = Model(f'scaffold-{size}'); s = size / 2 - .12; n = max(1, size // 2); H = {2: 2.2, 4: 2.9, 8: 4.2}[size]; L = [H * .5, H * .95] if size < 8 else [H * .36, H * .66, H * .95]
        ground(m, size / 2 * .96, 'dirt', 8, .04, sq=9); step = 2 * s / n
        P = [(-s + i * step, y) for i in range(n + 1) for y in (-s, s)] + [(x, -s + i * step) for i in range(1, n) for x in (-s, s)]
        for x, y in P: m.loft([(x, y, 0, .07), (x, y, H * m.rng.uniform(1.0, 1.08), .06)], 'wood', n=5, caps=(False, True), capt='rings')
        for k, z in enumerate(L):
            for y in (-s, s): m.beam((-s - .10, y, z), (s + .10, y, z), .09, .11)
            for x in (-s, s): m.beam((x, -s - .10, z), (x, s + .10, z), .09, .11)
            if k < len(L) - 1 or size == 2: m.box((2 * s, .52, .07), 'planks', (0, -s + .26 if k % 2 == 0 else s - .26, z + .08), full=True); m.box((.52, 2 * s - .6, .07), 'planks', (s - .26 if k % 2 == 0 else -s + .26, 0, z + .08), full=True)
        for sg in (-1, 1): m.beam((-s, sg * s, .1), (-s + step, sg * s, L[0]), .06, caps=False); m.beam((sg * s, s, .1), (sg * s, s - step, L[0]), .06, caps=False); m.beam((s, sg * s, L[0]), (s - step, sg * s, L[1]), .06, caps=False)
        with m.at((-s * .3, -s - .02, 0), rx(-9)):
            for q in (-1, 1): m.beam((q * .18, 0, 0), (q * .18, 0, L[0] + .35), .05, caps=False)
            for i in range(int(L[0] / .38)): m.beam((-.18, 0, .28 + i * .38), (.18, 0, .28 + i * .38), .045, caps=False)
        logpile(m, s * .45, -s * .30, .04, L=min(1.6, s), r=.10, rows=(3, 2)) if size > 2 else crate(m, .30, .25, .03, .42, 14)
        if size > 2: crate(m, -s * .5, s * .2, .03, .5, 18); m.box((.7, .5, .3), 'rock', (-s * .1, s * .45, .18), top='rock')
        flag(m, s, s, H * .9, 1.35, .85, fh=.55, turn=200); hanging(m, s * .4, -s - .07, L[-1] - .05, w=.62, h=.9, pole=False)
        return m
    return fn
