"""The Emperor's fortress: black stone, iron spikes, dark red banners, fire behind the slits. One terrain tile is 4 m. All props, no skeletons."""
import math
import numpy as np
from kitmath import V, norm, rx, ry, rz, aim
from kit import Model, circle
from empire import tinted
from buildings import facing, hanging, flames

STONE = dict(stone=(.50, .47, .58), rock=(.56, .53, .64), paving=(.40, .38, .47), planks=(.42, .36, .40), beam=(.26, .24, .32), shingle=(.34, .34, .68))
def pave(m, x0, x1, y0, y1, z, nx, ny, tile='paving'):
    """A floor in slabs of a sensible size."""
    for i in range(nx):
        for j in range(ny): a, b, c, d = x0 + (x1 - x0) * i / nx, x0 + (x1 - x0) * (i + 1) / nx, y0 + (y1 - y0) * j / ny, y0 + (y1 - y0) * (j + 1) / ny; m.sheet([(a, c, z), (b, c, z), (b, d, z), (a, d, z)], tile)
def dark(fn):
    """Everything inside is built in black stone."""
    def make():
        with tinted(**STONE): return fn()
    return make
def spike(m, a, b, r, n=4, tile='irondark', collar=True):
    """An iron spike from a to b."""
    a, b = V(*a), V(*b); m.loft([(*a, r), (*(a + (b - a) * .25), r * 1.12), (*b, 0)] if collar else [(*a, r), (*b, 0)], tile, n=n, auto=True, caps=(False, False))
def horn(m, pts, rs, n=5, tile='irondark'): m.tube(pts, rs, tile, n=n, caps=(False, False))
def merlon(m, x, y, z, w=.62, d=.34, h=.70, turn=0, sp=.55):
    with m.at((x, y, z), rz(turn)):
        m.box((w, d, h), 'stone', (0, 0, h / 2), taper=(.90, .86), faces='xXyYZ', top='rock', full=True)
        if sp: spike(m, (0, 0, h - .03), (0, 0, h + sp), .10, collar=False)
def slit(m, x, y, z, face='y', w=.24, h=.9):
    """A narrow arrow slit with fire behind it."""
    with facing(m, x, y, z, face): m.plate([(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h * .28), (0, h / 2), (-w / 2, h * .28)], .08, 'fire', edge='rock')
def banner(m, x, y, z, face='y', w=.9, h=1.9): hanging(m, x, y, z, face, w, h, 'k_banner', pole=False); facing_bar(m, x, y, z, face, w)
def facing_bar(m, x, y, z, face, w):
    with facing(m, x, y, z, face): m.beam((-w / 2 - .14, 0, .03), (w / 2 + .14, 0, .03), .11, .11, 'irondark')
def octo(m, x, y, rings, tile='stone', **k):
    for (z0, r0), (z1, r1) in zip(rings, rings[1:]): m.loft([(x, y, z0, r0), (x, y, z1, r1)], tile, n=8, caps=(False, False), **k)

def keep_wall():
    """4 m along X; the stone ends exactly at x = -2 and +2."""
    m = Model('keep-wall', 30)
    m.box((4, 1.4, .60), 'stone', (0, 0, .30), taper=(1, .86), full=True, faces='xXyYZ', top='rock'); m.walls(-2, 2, -.50, .50, .60, 2.55, 'stone')
    m.box((4, 1.34, .26), 'rock', (0, 0, 2.60), faces='xXyY'); pave(m, -2, 2, -.67, .67, 2.73, 3, 1)
    for s in (-1, 1):
        for k in range(4): merlon(m, -1.5 + k, s * .48, 2.72, w=.64, sp=.34 if s < 0 else 0)
        for x in (-1.5, 1.5): m.box((.42, .30, 1.95), 'stone', (x, s * .60, 1.5), taper=(1, .35), shear=(0, -s * .06), faces='xXyYZ', top='rock')
        banner(m, 0, s * .56, 2.40, 'y' if s < 0 else 'Y', .95, 1.45)
    return m

def crown(m, x, y, z, r, n=8, h=1.5, out=.32, w=.13, ph=0):
    """A ring of curved iron claws."""
    for k in range(n): a = ph + 2 * math.pi * k / n; c, s = math.cos(a), math.sin(a); horn(m, [(x + c * r, y + s * r, z), (x + c * (r + out), y + s * (r + out), z + h * .42), (x + c * (r + out * .35), y + s * (r + out * .35), z + h)], [w, w * .85, 0], 4)
def keep_tower():
    m = Model('keep-tower', 30); octo(m, 0, 0, [(0, 1.66), (.7, 1.46), (2.5, 1.36), (4.1, 1.30)]); m.loft([(0, 0, .68, 1.54), (0, 0, .82, 1.50)], 'irondark', n=8, caps=(False, True))
    m.loft([(0, 0, 4.0, 1.32), (0, 0, 4.45, 1.66), (0, 0, 4.85, 1.66)], 'stone', n=8, caps=(False, True), capt='paving')
    for k in range(8): a = k * math.pi / 4; merlon(m, math.cos(a) * 1.44, math.sin(a) * 1.44, 4.82, .72, .32, .62, math.degrees(a) + 90, 0)
    crown(m, 0, 0, 4.80, 1.50, 8, 1.70, .20, .15, math.pi / 8)
    for x, y, f in ((0, -1.42, 'y'), (1.42, 0, 'X'), (0, 1.42, 'Y'), (-1.42, 0, 'x')): banner(m, x, y, 3.95, f, .82, 1.95)
    m.loft([(0, 0, 4.84, .34), (0, 0, 5.20, .62)], 'irondark', n=8, capt='coal'); flames(m, 0, 0, 5.12, .50, 1.05)
    return m

def skull_plate(m, x, y, z, s=1.0):
    """The iron crown over the gates: a broad iron face with burning eyes and two horns."""
    with m.at((x, y, z), None, s):
        m.plate([(-.52, -.10), (-.30, -.62), (.30, -.62), (.52, -.10), (.62, .42), (.30, .62), (-.30, .62), (-.62, .42)], .30, 'platedark', edge='irondark', dome=.16)
        for q in (-1, 1):
            m.plate([(q * .25 - .17, .05 - .06 * q), (q * .25 + .17, .05 + .06 * q), (q * .25 + .13, .24 + .06 * q), (q * .25 - .13, .24 - .06 * q)], .66, 'fire', edge='fire'); horn(m, [(q * .50, 0, .35), (q * 1.10, -.10, .55), (q * 1.45, -.25, 1.15), (q * 1.25, -.35, 1.65)], [.20, .17, .11, 0], 5, 'horn')
        [spike(m, (a, -.12, -.40), (a, -.20, -.82), .07, collar=False) for a in (-.2, 0, .2)]; [spike(m, (a, 0, .55), (a * 1.25, 0, 1.15 - abs(a)), .11, collar=False) for a in (-.36, 0, .36)]
def keep_gate():
    """8 m along X (x = -4 to +4). The way through is 5 m wide and more than 4 m high."""
    m = Model('keep-gate', 30)
    for s in (-1, 1):
        x = s * 3.27
        m.box((1.46, 2.9, .8), 'stone', (x, 0, .40), taper=(1, .92), faces='xXyYZ', top='rock', full=True); m.walls(x - .70, x + .70, -1.2, 1.2, .8, 6.0, 'stone'); m.box((1.46, 2.75, .34), 'rock', (x, 0, 6.1), faces='xXyYZ', top='paving')
        for a in (-1, 1):
            for b in (-1, 1): merlon(m, x + a * .42, b * 1.12, 6.26, .50, .44, .62, 0, 0); q = s * a; horn(m, [(x + a * .55, b * 1.18, 6.3), (x + a * .62, b * 1.52, 7.0), (x + a * .50, b * 1.30, 8.0)], [.16, .14, 0], 4)
        for b, f in ((-1, 'y'), (1, 'Y')): banner(m, x, b * 1.27, 5.55, f, 1.0, 2.9); slit(m, x, b * 1.20, 1.75, f, .26, .9)
        m.loft([(x, 0, 6.25, .24), (x, 0, 6.60, .48)], 'irondark', n=6, capt='coal'); flames(m, x, 0, 6.52, .38, .95)
    # the arch: its underside starts at 4.45 m and rises to 5.05 m
    P = [(-2.62, 4.45), (-1.7, 4.85), (-.6, 5.05), (.6, 5.05), (1.7, 4.85), (2.62, 4.45)]; top = 6.0
    for f in (-1, 1):
        for (a, z0), (b, z1) in zip(P, P[1:]):
            Q = [V(a, f * .85, z0), V(b, f * .85, z1), V(b, f * .85, top), V(a, f * .85, top)]; Q = Q if f < 0 else [Q[1], Q[0], Q[3], Q[2]]; m.quad([m.pt(p) for p in Q], Q, 'stone', full=True); f > 0 and m.beam((a, f * .86, z0 + .09), (b, f * .86, z1 + .09), .24, .20, 'irondark', caps=False)
    for (a, z0), (b, z1) in zip(P, P[1:]): m.sheet([(a, .85, z0), (b, .85, z1), (b, -.85, z1), (a, -.85, z0)], 'rock')
    m.box((5.2, 1.95, .24), 'rock', (0, 0, 6.06), faces='yY'); pave(m, -2.6, 2.6, -.97, .97, 6.18, 3, 1)
    for f in (-1, 1): [merlon(m, x, f * .82, 6.16, .70, .30, .58, 0, .40) for x in (-1.75, 1.75)] 
    # the portcullis, drawn up in front of the arch: its teeth hang below the stone
    for k in range(7): x = -2.1 + .7 * k; m.beam((x, -1.03, 4.62), (x, -1.03, 5.92), .13, .10, 'irondark', caps=False); spike(m, (x, -1.03, 4.64), (x, -1.03, 4.08), .115, collar=False)
    for z in (4.72, 5.38): m.beam((-2.5, -1.06, z), (2.5, -1.06, z), .13, .12, 'irondark', caps=False)
    skull_plate(m, 0, -1.20, 6.25, 1.15)
    return m

def keep_hall():
    """The throne hall: 14 x 14 m, 12 m high. Front (-Y): steps, a burning door under a horned iron face; behind it a great tower with a crown of claws."""
    m = Model('keep-hall', 30)
    m.box((13.6, 12.4, .55), 'stone', (0, .70, .275), taper=(.97, .97), faces='xXyYZ', top='rock', full=True); m.box((12.3, 11.0, .50), 'stone', (0, .95, .80), taper=(.97, .97), faces='xXyY', full=True); pave(m, -5.965, 5.965, -4.385, 6.285, 1.05, 5, 5)
    for i in range(4): m.box((4.6, .46, 1.02 - .25 * i), 'stone', (0, -4.75 - .46 * i, (1.02 - .25 * i) / 2), faces='xXyZ', top='rock', full=True)
    for s in (-1, 1): m.box((.75, 2.1, 1.35), 'stone', (s * 2.72, -5.55, .675), faces='xXyYZ', top='rock', full=True); m.loft([(s * 2.72, -6.15, 1.33, .26), (s * 2.72, -6.15, 1.80, .55)], 'irondark', n=8, capt='coal'); flames(m, s * 2.72, -6.15, 1.70, .46, 1.15); [spike(m, (s * 2.72 + math.cos(a) * .48, -6.15 + math.sin(a) * .48, 1.66), (s * 2.72 + math.cos(a) * .74, -6.15 + math.sin(a) * .74, 2.25), .08, collar=False) for a in (.8, 2.4, 3.9, 5.5)]
    z = 1.04
    # the nave with its steep roof, and the lower aisles
    m.walls(-3.2, 3.2, -3.2, 4.6, z, 5.6, 'stone', 'xXyY'); m.gable(0, .7, 5.6, 7.8, 6.4, 3.5, 'shingle', axis='y', over=.35, thick=.24, sag=.22, gwall='stone', rows=3, ridge=None, ends='irondark')
    for k in range(6): y = -3.3 + k * 1.1; spike(m, (0, y, 9.25), (0, y - .15, 10.25), .17)
    m.beam((0, -3.7, 9.36), (0, 3.0, 9.36), .34, .26, 'irondark')
    for s in (-1, 1):
        m.walls(min(s * 3.2, s * 5.1), max(s * 3.2, s * 5.1), -2.2, 4.2, z, 3.3, 'stone', 'yY' + ('X' if s > 0 else 'x'))
        P = [V(s * 5.35, -2.4, 3.2), V(s * 5.35, 4.4, 3.2), V(s * 3.15, 4.4, 4.7), V(s * 3.15, -2.4, 4.7)]; P = P if s > 0 else [P[1], P[0], P[3], P[2]]; f = 'X' if s > 0 else 'x'
        for a, b in ((0, .5), (.5, 1)): Q = [P[0] + (P[3] - P[0]) * a, P[1] + (P[2] - P[1]) * a, P[1] + (P[2] - P[1]) * b, P[0] + (P[3] - P[0]) * b]; m.sheet(Q, 'shingle', full=True)
        for y, e in ((-2.2, -1), (4.2, 1)): T = [(s * 5.1, y, 3.3), (s * 3.2, y, 3.3), (s * 3.2, y, 4.65)]; T = T if s * e > 0 else T[::-1]; m.face([m.pt(p) for p in T], [m.uvp('stone', p[0], (p[2] - 3.3) / 1.5) for p in T])
        m.beam((s * 5.35, -2.45, 3.18), (s * 5.35, 4.45, 3.18), .22, .22, 'irondark')
        for y in (-1.9, .0, 1.9, 3.9):                             # buttresses that end in spikes
            m.box((1.0, .62, 3.0), 'stone', (s * 5.25, y, z + 1.5), taper=(.50, .85), shear=(-s * .22, 0), faces='xXyYZ', top='rock', full=True); spike(m, (s * 5.02, y, 4.0), (s * 5.45, y, 5.35), .17)
        for y in (-.95, .95, 2.9): slit(m, s * 5.12, y, 2.15, f, .46, 1.35)
        for y in (-1.6, .7, 3.0): slit(m, s * 3.22, y, 4.98, f, .5, .75)
    # four corner towers
    for x, y, h in ((-4.55, -3.5, 7.0), (4.55, -3.5, 7.0), (-4.55, 5.0, 6.2), (4.55, 5.0, 6.2)):
        octo(m, x, y, [(z - .5, 1.42), (z + .5, 1.24), (h * .6, 1.16), (h, 1.12)]); m.loft([(x, y, h - .1, 1.14), (x, y, h + .25, 1.42), (x, y, h + .55, 1.42)], 'stone', n=8, caps=(False, True), capt='paving'); m.loft([(x, y, h + .50, 1.28), (x, y, h + 1.3, .74), (x, y, h + 2.9, 0)], 'shingle', n=8, caps=(False, False)); spike(m, (x, y, h + 2.5), (x, y, h + 3.7), .15)
        for k in range(4): a = math.pi / 4 + k * math.pi / 2; c, s = math.cos(a), math.sin(a); horn(m, [(x + c * 1.30, y + s * 1.30, h + .45), (x + c * 1.58, y + s * 1.58, h + 1.0), (x + c * 1.35, y + s * 1.35, h + 1.75)], [.14, .12, 0], 4)
        o = 1 if x > 0 else -1; slit(m, x + o * 1.16, y, h - 1.2, 'X' if o > 0 else 'x', .34, .95); banner(m, x, y + (-1.27 if y < 0 else 1.25), h - .5, 'y' if y < 0 else 'Y', .95, 2.7)
    # the great tower at the back
    m.walls(-1.9, 1.9, 1.6, 5.4, z, 9.2, 'stone'); m.box((4.3, 4.3, .5), 'stone', (0, 3.5, 9.25), faces='xXyYZ', top='paving', full=True)
    for k in range(3):
        for s in (-1, 1): merlon(m, -1.5 + 1.5 * k, 3.5 + s * 1.95, 9.48, .80, .34, .65, 0, 0); merlon(m, s * 1.95, 2.0 + 1.5 * k, 9.48, .34, .80, .65, 0, 0) if k == 1 else None
    for a in (-1, 1):
        for b in (-1, 1): horn(m, [(a * 1.85, 3.5 + b * 1.85, 9.4), (a * 2.45, 3.5 + b * 2.45, 10.2), (a * 2.15, 3.5 + b * 2.15, 11.3), (a * 1.45, 3.5 + b * 1.45, 11.95)], [.30, .26, .17, 0], 5)
    m.loft([(0, 3.5, 9.48, .70), (0, 3.5, 10.0, 1.15)], 'irondark', n=8, capt='coal'); flames(m, 0, 3.5, 9.9, 1.0, 1.9)
    banner(m, 0, 5.47, 8.6, 'Y', 2.0, 4.6); [slit(m, s * 1.92, 3.5, 7.9, 'X' if s > 0 else 'x', .5, 1.2) for s in (-1, 1)]; [m.box((.7, .6, 4.2), 'stone', (s * 2.3, 4.85, z + 2.1), taper=(.9, .3), faces='xXyYZ', top='rock', full=True) for s in (-1, 1)]
    # the front: a door full of fire, the iron face above it, long banners
    with m.at((0, -3.28, z)):
        m.plate([(-1.35, 0), (1.35, 0), (1.35, 2.35), (.75, 3.15), (0, 3.5), (-.75, 3.15), (-1.35, 2.35)], .14, 'fire', edge='rock')
        k = [(-1.55, 0), (-1.55, 2.45), (-.86, 3.38), (0, 3.78), (.86, 3.38), (1.55, 2.45), (1.55, 0)]
        for a, b in zip(k, k[1:]): m.beam((a[0], -.20, a[1]), (b[0], -.20, b[1]), .46, .46, 'rock', up=(0, -1, 0))
        for x in (-.9, -.3, .3, .9): m.beam((x, -.12, 0), (x, -.12, 3.3 - abs(x) * .6), .12, .10, 'irondark', caps=False)
        for q in (1.0, 2.1): m.beam((-1.35, -.13, q), (1.35, -.13, q), .10, .12, 'irondark', caps=False)
    for s in (-1, 1): banner(m, s * 2.42, -3.30, 5.35, 'y', 1.15, 3.3); m.box((.60, .62, 5.0), 'stone', (s * 3.25, -3.25, z + 2.5), taper=(.85, .6), faces='xXyYZ', top='rock', full=True); spike(m, (s * 3.25, -3.25, 6.0), (s * 3.35, -3.45, 7.35), .19)
    skull_plate(m, 0, -3.62, 6.35, 1.75)
    return m

def keep_banner():
    m = Model('keep-banner', 40); m.box((1.1, 1.1, .34), 'stone', (0, 0, .17), taper=(.86, .86), faces='xXyYZ', top='rock', full=True); m.loft([(0, 0, .32, .26), (0, 0, .75, .13)], 'irondark', n=6, caps=(False, False)); m.loft([(0, 0, .7, .085), (0, 0, 5.0, .07)], 'irondark', n=6, caps=(False, False))
    m.beam((-.92, 0, 4.72), (.92, 0, 4.72), .13, .13, 'irondark'); spike(m, (0, 0, 4.9), (0, 0, 5.75), .15); [horn(m, [(s * .88, 0, 4.72), (s * 1.16, 0, 4.86), (s * 1.18, 0, 5.28)], [.09, .08, 0], 4) for s in (-1, 1)]; [spike(m, (math.cos(a) * .42, math.sin(a) * .42, .30), (math.cos(a) * .62, math.sin(a) * .62, .85), .07) for a in (.78, 2.36, 3.93, 5.5)]
    # the cloth hangs in a slight wave, a side for each way
    rows = [(4.66, -.13, .76), (3.7, -.27, .78), (2.7, -.15, .74), (1.75, -.32, .70)]
    for f in (-1, 1):
        ids = [[m.pt((x * w, y + f * .02, z)) for x in (-1, 0, 1)] for z, y, w in rows]; tip = m.pt((0, -.30 + f * .02, 1.25))
        for i in range(3):
            for k in (0, 1): q = [ids[i + 1][k], ids[i + 1][k + 1], ids[i][k + 1], ids[i][k]]; t0, t1 = 1 - i / 3, 1 - (i + 1) / 3; u = [m.uvp('k_banner', *p) for p in ((k / 2, t1), (k / 2 + .5, t1), (k / 2 + .5, t0), (k / 2, t0))]; m.face(q if f < 0 else q[::-1], u if f < 0 else u[::-1])
        q = [ids[3][0], tip, ids[3][2], ids[3][1]]; u = [m.uvp('k_banner', *p) for p in ((0, .05), (.5, 0), (1, .05), (.5, .05))]; m.face(q if f < 0 else q[::-1], u if f < 0 else u[::-1])
    return m
def keep_spikes():
    """A 4 m row of great iron-tipped stakes leaning out (-Y) from a stone footing."""
    m = Model('keep-spikes', 34); m.box((4.0, .70, .36), 'stone', (0, .18, .18), taper=(1, .8), faces='xXyYZ', top='rock', full=True); m.beam((-2.0, -.02, .78), (2.0, -.02, .78), .20, .20, 'irondark')
    for k in range(7):
        x = -1.74 + .58 * k; b = k % 2; y1, z1 = (-1.00, 2.05) if b else (-.55, 2.75)
        a, c = V(x, .22, .20), V(x, y1, z1); q = a + (c - a) * .58
        with tinted(deadbark=(.50, .44, .46)): m.loft([(*a, .20), (*q, .18)], 'deadbark', n=5, auto=True, caps=(False, False))
        m.loft([(*q, .24), (*c, 0)], 'irondark', n=5, auto=True, caps=(True, False))
    return m
def keep_brazier():
    m = Model('keep-brazier', 40); m.loft([(0, 0, 0, .72), (0, 0, .24, .62)], 'stone', n=8, capt='rock')
    for k in range(4): a = k * math.pi / 2 + .785; c, s = math.cos(a), math.sin(a); horn(m, [(c * .62, s * .62, .12), (c * .42, s * .42, .70), (c * .62, s * .62, 1.25)], [.13, .10, .09], 4); horn(m, [(c * .78, s * .78, 1.35), (c * 1.12, s * 1.12, 1.65), (c * 1.05, s * 1.05, 2.25)], [.12, .11, 0], 4)
    m.loft([(0, 0, .85, .20), (0, 0, 1.10, .62), (0, 0, 1.50, .90)], 'irondark', n=8, caps=(True, True), capt='coal'); m.loft([(0, 0, 1.38, .92), (0, 0, 1.58, 1.0), (0, 0, 1.58, .84), (0, 0, 1.46, .82)], 'bronze', n=8, caps=(False, False)); flames(m, 0, 0, 1.44, .78, 1.55)
    return m
def keep_statue():
    """A hooded stone guard in a wide cloak, hands on the hilt of a great iron sword."""
    m = Model('keep-statue', 34); m.box((2.1, 1.8, .36), 'stone', (0, 0, .18), taper=(.94, .94), faces='xXyYZ', top='rock', full=True); m.box((1.8, 1.5, .24), 'rock', (0, 0, .48), faces='xXyYZ')
    with tinted(rock=(.62, .59, .72)):
        m.loft([(0, .02, .60, .58, .46), (0, .0, 1.7, .46, .38), (0, .0, 2.75, .56, .40)], 'rock', n=8, caps=(False, False))
        # the cloak: wide at the hem, cut square, with a ridge of shoulders
    with tinted(rock=(.48, .45, .56)): m.loft([(0, .22, .60, .88, .52), (0, .20, 1.7, .68, .42), (0, .14, 2.72, .80, .44), (0, .12, 3.02, .44, .34)], 'rock', n=8, sq=3.6, caps=(False, True), wrap=2)
    with tinted(rock=(.62, .59, .72)):
        for s in (-1, 1):
            m.loft([(s * .66, -.05, 2.70, .25), (s * .72, -.34, 2.18, .22), (s * .12, -.72, 1.98, .17)], 'rock', n=6, auto=True)
            with m.at((s * .76, .06, 2.84), ry(s * 20)): m.box((.62, .78, .34), 'rock', taper=(.62, .70), faces='xXyYZ')
            spike(m, (s * .84, .06, 2.94), (s * 1.10, .06, 3.48), .12)
        m.loft([(0, .10, 2.82, .50, .44), (0, .04, 3.25, .47, .46), (0, .10, 3.66, .30, .34), (0, .24, 4.12, 0, 0)], 'rock', n=6, caps=(False, False), phase=0)
    m.loft([(0, -.74, .60, .05, .02), (0, -.74, .90, .22, .06), (0, -.74, 1.90, .25, .07)], 'irondark', n=4, caps=(False, False)); m.box((1.10, .18, .17), 'irondark', (0, -.74, 1.90)); m.loft([(0, -.74, 1.95, .07), (0, -.74, 2.34, .07)], 'irondark', n=5); m.ball((0, -.74, 2.42), .13, 'irondark', n=6, rows=1)
    with m.at((0, -.42, 3.22), rx(-14)):                           # the face looks up a little, so its eyes show from above
        F = [(-.27, -.30), (.27, -.30), (.31, .10), (0, .40), (-.31, .10)]; m.plate(F, .16, 'void'); [m.box((.19, .06, .11), 'fire', (s * .14, -.09, .0)) for s in (-1, 1)]
        with tinted(rock=(.62, .59, .72)): [m.beam((a[0] * 1.10, -.05, a[1] * 1.10), (b[0] * 1.10, -.05, b[1] * 1.10), .11, .18, 'rock', up=(0, -1, 0)) for a, b in ((F[1], F[2]), (F[2], F[3]), (F[3], F[4]), (F[4], F[0]))]
    return m

KEEP = {k: dark(f) for k, f in {'keep-wall': keep_wall, 'keep-tower': keep_tower, 'keep-gate': keep_gate, 'keep-hall': keep_hall, 'keep-banner': keep_banner, 'keep-spikes': keep_spikes, 'keep-brazier': keep_brazier, 'keep-statue': keep_statue}.items()}
