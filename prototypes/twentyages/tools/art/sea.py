"""Boats, ships, harbours and the sea serpent. The water's surface is Z = 0: hulls go 0.3-1 m below it. Bows point to -Y. No skeletons (the game rocks them)."""
import math
from kitmath import V, norm, rx, ry, rz, aim
from kit import Model, circle, LAY
import numpy as np
from gear import *
from buildings import facing, door, window, hanging, flag, log, logpile, barrel, crate, sack, chimney, post, corners, plinth, ground, flames, round_tower, battlements
from power import slab, stack, pipe, lamp, warning
from empire import tinted, swapped

GREY, PALE, NAVY, CLEAN = (.66, .72, .80), (.80, .85, .90), (.42, .48, .58), (.95, .98, 1.0)
def rodx(m, y, z, x0, x1, r, tile='wood', n=6, **k): m.loft([(x0, y, z, r), (x1, y, z, r)], tile, n=n, auto=True, **k)
def rody(m, x, z, y0, y1, r0, r1=None, tile='irondark', n=7, **k): m.loft([(x, y0, z, r0), (x, y1, z, r0 if r1 is None else r1)], tile, n=n, auto=True, **k)
def side(s, a, b, c, d): return [a, b, c, d] if s > 0 else [b, a, d, c]      # corners of a ship's side: low front, low back, high back, high front

def flap(m, pts, uv, tile, t=.018, edge=False):
    """A thin cloth or fin seen from both sides. pts run round the edge; both sides are cut into the same triangles."""
    P = [V(*p) for p in pts]; n = norm(sum(np.cross(P[i] - P[0], P[i + 1] - P[0]) for i in range(1, len(P) - 1))) * t / 2; A, Z = [m.pt(p + n) for p in P], [m.pt(p - n) for p in P]; U = [m.uvp(tile, *u) for u in uv]
    for i in range(1, len(P) - 1): m.face([A[0], A[i], A[i + 1]], [U[0], U[i], U[i + 1]]); m.face([Z[i + 1], Z[i], Z[0]], [U[i + 1], U[i], U[0]])
    if edge:
        for i in range(len(P)): j = (i + 1) % len(P); m.face([A[j], A[i], Z[i], Z[j]], [U[j], U[i], U[i], U[j]])
def strake(m, P, tile, s0):
    """One side of a hull: the planks always run from bow to stern."""
    tile = m.SWAP.get(tile, tile); P = [V(*p) for p in P]; w = np.linalg.norm(P[1] - P[0])
    if tile not in LAY['strips']: return m.sheet(P, tile)
    hi = LAY['strips'][tile]['high']; f = lambda h: round(h / hi * 4) / 4 if tile == 'planks' else 1; a, b = (max(.25, min(1, f(np.linalg.norm(x)))) for x in (P[3] - P[0], P[2] - P[1])); m.face([m.pt(p) for p in P], [m.uvp(tile, s0, 0), m.uvp(tile, s0 + w, 0), m.uvp(tile, s0 + w, max(a, b)), m.uvp(tile, s0, max(a, b))])

def tier(m, S, tile='planks', deck='planks', rail='beam', rw=.12, inner=None, front=True, back=True, band=None, bandat=.60, thick=.07, endtile=None, paint=None):
    """One storey of a hull. S = stations from front to back: (y, half width below, z below, half width above, z of the rail, z of the deck)."""
    inner = inner or tile; L = []; paint = paint or (1, 1, 1); gap = .03 if rail else 0
    for y, w0, z0, w1, z1, dz in S: t = (dz - z0) / max(.01, z1 - z0); L.append((y, max(.0, w0 + (w1 - w0) * t - gap), max(.0, w1 - thick)))
    for (y, w0, z0, w1, z1, dz), (v, q0, a0, q1, a1, da), (_, i0, j0), (_, i1, j1) in zip(S, S[1:], L, L[1:]):
        for s in (-1, 1):
            e = bandat if band else 1; mix = lambda p, q, t: p + (q - p) * t
            A, Bb = (s * w0, y, z0), (s * q0, v, a0); C, D = (s * mix(q0, q1, e), v, mix(a0, a1, e)), (s * mix(w0, w1, e), y, mix(z0, z1, e)); E, F = (s * q1, v, a1), (s * w1, y, z1)
            with tinted(**{**m.TINT, tile: tuple(a * b for a, b in zip(m.TINT.get(tile, (1, 1, 1)), paint))}): strake(m, side(s, A, Bb, C, D), tile, y + 7)
            if band: strake(m, side(s, D, C, E, F), band, y + 7)
            if z1 - dz > .05: m.sheet(side(-s, (s * i0, y, dz), (s * i1, v, da), (s * j1, v, a1), (s * j0, y, z1)), inner, full=False, s0=y + 7)
            if rail: m.beam((s * (w1 - thick / 2), y, z1), (s * (q1 - thick / 2), v, a1), rw, rw, rail, caps=False)
        m.sheet([(-i0, y, dz), (i0, y, dz), (i1, v, da), (-i1, v, da)], deck, full=True)
    for on, (y, w0, z0, w1, z1, dz), (_, i, j), k in ((front, S[0], L[0], 1), (back, S[-1], L[-1], -1)):
        if not on or max(w0, w1) < .03: continue
        P = [(-w0 * k, y, z0), (w0 * k, y, z0), (w1 * k, y, z1), (-w1 * k, y, z1)]; strake(m, P, endtile or tile, .5)
        if z1 - dz > .05:
            q = y + .05 * k; m.sheet([(i * k, q, dz), (-i * k, q, dz), (-j * k, q, z1), (j * k, q, z1)], inner)
        if rail: m.beam((-w1, y, z1), (w1, y, z1), rw, rw, rail)

def hull(m, S, tile='planks', deck='planks', rail='beam', under='beam', flare=.80, keel=.16, **k):
    """S = (y, half width, z of the rail, z of the deck, depth under water) from bow to stern."""
    tier(m, [(y, w * flare, 0, w, top, dk) for y, w, top, dk, dr in S], tile, deck, rail, **k)
    for (y, w, _, _, d), (v, q, _, _, e) in zip(S, S[1:]):
        for s in (-1, 1): m.sheet(side(s, (s * w * keel, y + .0, -d), (s * q * keel, v, -e), (s * q * flare, v, 0), (s * w * flare, y, 0)), under, full=True)
    y, w, _, _, d = S[-1]; m.sheet([(w * keel, y, -d), (-w * keel, y, -d), (-w * flare, y, 0), (w * flare, y, 0)], under)

def sail(m, x, y, z, w, h, belly=.4, tile='t_cloth', bot=1.0, cols=4, rows=3, turn=0, torn=None, back=None):
    """A square sail hanging from z, filled by wind from behind. torn = how far each column's edge reaches (0..1)."""
    torn = torn or [1] * (cols + 1)
    with m.at((x, y, z), rz(turn)):
        def P(i, j, o=0):
            u, v = i / cols, j / rows; return V((u - .5) * w * (1 + (bot - 1) * v), -belly * math.sin(math.pi * (.12 + .80 * v)) * (1 - .55 * (2 * u - 1) ** 2) + o, -v * h * torn[i])
        G = {(i, j, o): m.pt(P(i, j, o * .018)) for i in range(cols + 1) for j in range(rows + 1) for o in (0, 1)}; U = lambda i, j, t: m.uvp(t, i / cols, 1 - j / rows * torn[i])
        for i in range(cols):
            for j in range(rows):
                q = [(i, j + 1), (i + 1, j + 1), (i + 1, j), (i, j)]
                for t in (q[:3], [q[0], q[2], q[3]]): m.face([G[a, b, 0] for a, b in t], [U(a, b, tile) for a, b in t]); m.face([G[a, b, 1] for a, b in t][::-1], [U(a, b, back or tile) for a, b in t][::-1])
def mast(m, y, z0, z1, r=.11, tile='wood', x=0, top=None, pennant=None):
    m.loft([(x, y, z0, r * 1.15), (x, y, z1, r * .6)], tile, n=6, caps=(False, True))
    if top: m.loft([(x, y, top, r * 1.6), (x, y, top + .32, r * 3.4)], 'planks', n=8, capt='wood'); m.loft([(x, y, top + .28, r * 3.6), (x, y, top + .36, r * 3.6)], 'beam', n=8, caps=(False, True), capt='void')
    if pennant:
        L = pennant; P = [V(x + .02, y, z1 - .42), V(x + .02, y + L * .5, z1 - .36), V(x + .05, y + L, z1 - .10), V(x + .02, y + L * .5, z1 - .06), V(x + .02, y, z1 - .02)]
        flap(m, P, [(.5, .5)] * 5, 't_plain')
def square(m, y, z, w, h, tile='t_cloth', r=.07, belly=.45, bot=1.06, off=-.14, **k):
    """A yard with its sail."""
    m.loft([(-w * .56, y + off, z, r * .5), (0, y + off, z, r * 1.1), (w * .56, y + off, z, r * .5)], 'wood', n=5, auto=True, up=(0, 0, 1)); sail(m, 0, y + off - .04, z - .03, w, h, belly, tile, bot, **k)
def shroud(m, y, z, x, zr, spread=(-.35, .0, .35), w=.035):
    for s in (-1, 1): [m.beam((s * x, y + d + .25, zr), (s * .05, y, z), w, w, 'rope', caps=False) for d in spread]
def furled(m, y, z, w, tile='t_cloth', r=.15):
    rodx(m, y, z + r * .9, -w * .58, w * .58, .06); m.loft([(-w * .5, y, z, .05), (-w * .3, y, z - .02, r), (0, y, z, r * 1.15), (w * .3, y, z - .02, r), (w * .5, y, z, .05)], tile, n=6, auto=True, up=(0, 0, 1))
    for x in (-.32, 0, .32): m.loft([(x * w - .03, y, z, r * 1.25), (x * w + .03, y, z, r * 1.25)], 'rope', n=6, auto=True, caps=(False, False))
def ports(m, ys, x, z, s, size=.24, lid='p_red', barrel='irondark', out=.26):
    for y, w in zip(ys, x):
        m.box((.08, size, size), 'void', (s * w, y, z), faces='xXyYzZ'); m.box((.16, size * 1.1, .04), lid, (s * (w + .08), y, z + size * .62))
        if barrel: m.loft([(s * w, y, z, .062), (s * (w + out), y, z, .070)], barrel, n=6, auto=True, capt='void')
def lantern(m, x, y, z, k=1.0): m.beam((x, y, z), (x, y, z + .22 * k), .05, tile='irondark'); m.loft([(x, y, z + .20 * k, .07 * k), (x, y, z + .40 * k, .10 * k)], 'glowyellow', n=6); m.loft([(x, y, z + .40 * k, .13 * k), (x, y, z + .54 * k, 0)], 'gold', n=6)
def anchor(m, x, y, z, s): m.beam((x, y, z), (x, y, z - .42), .06, tile='irondark'); m.beam((x, y - .16, z - .34), (x, y, z - .44), .06, tile='irondark'); m.beam((x, y + .16, z - .34), (x, y, z - .44), .06, tile='irondark')

# ---------------------------------------------------------------- wood and canvas
def fishing_boat():
    m = Model('fishing-boat')
    hull(m, [(-2.0, .05, .92, .40, .22), (-1.45, .46, .70, .24, .38), (-.5, .74, .56, .18, .46), (.55, .76, .54, .18, .46), (1.45, .62, .62, .24, .40), (1.95, .46, .74, .34, .30)], band='t_hem', bandat=.52, paint=(.92, .96, 1.0))
    m.tube([(0, -1.98, .55), (0, -2.10, .98), (0, -2.02, 1.22)], [.08, .08, .05], 'beam', n=5)
    mast(m, -.45, .15, 3.05, .075, pennant=.5); m.tube([(0, -.72, 2.72), (0, .95, 1.22)], [.045, .045], 'wood', n=5)
    flap(m, [(.16, .30, 1.95), (0, -.62, 2.70), (0, -.40, .98), (.34, .55, .92), (.12, 1.02, 1.16)], [(.6, .6), (0, 1), (0, 0), (.6, 0), (1, .1)], 't_stripe')      # a three-cornered sail, swung out a little
    m.beam((0, -.45, 1.0), (.14, 1.05, 1.10), .07, tile='wood')
    for y in (-.95, .25): m.box((1.25, .26, .07), 'planks', (0, y, .42))
    with tinted(chain=(1.0, .84, .55)):                            # the net: a heap in the stern and a fold over the side
        m.loft([(.05, 1.20, .22, .46, .40), (.05, 1.18, .48, .36, .32), (.02, 1.15, .66, .14, .12)], 'chain', n=8, caps=(False, True)); Q = [(.74, -.10, .05), (.72, .85, .05), (.74, .80, .62), (.78, -.05, .62)]; m.sheet([(p[0] + .07, *p[1:]) for p in Q], 'chain')
    for a in range(5): m.ball((.05 + .44 * math.cos(a * 1.25), 1.20 + .38 * math.sin(a * 1.25), .36), .075, 'p_red' if a % 2 else 'p_white', n=5, rows=1)
    [m.ball((.84, y, .58), .07, 'p_red', n=5, rows=1) for y in (.0, .38, .75)]
    m.loft([(-.34, -.35, .18, .20), (-.34, -.35, .55, .22)], 'staves', n=7, caps=(False, True), capt='void')
    for x, y, t in ((-.40, -.32, 20), (-.26, -.40, -25), (-.34, -.28, 4)):
        with m.at((x, y, .56), ry(t)): m.loft([(0, 0, -.1, .05, .03), (0, 0, .10, .07, .035), (0, 0, .20, .02, .015), (0, 0, .29, .07, .012)], 'blade', n=5)
    m.beam((.10, 2.02, .55), (.34, 2.30, -.30), .07, .07, 'wood'); return m

def transport_ship():
    m = Model('transport-ship')
    hull(m, [(-3.5, .06, 1.62, .95, .30), (-2.9, .66, 1.25, .62, .5), (-1.6, 1.18, 1.0, .50, .6), (.4, 1.26, .94, .50, .6), (2.0, 1.16, 1.02, .50, .55), (3.0, .86, 1.24, .62, .5), (3.45, .62, 1.42, .80, .4)], band='t_hem', bandat=.64, paint=(.80, .70, .62))
    m.tube([(0, -3.45, 1.1), (0, -3.72, 1.75), (0, -3.60, 2.20)], [.13, .12, .07], 'beam', n=5); m.tube([(0, 3.4, 1.0), (0, 3.68, 1.75), (0, 3.55, 2.15)], [.12, .11, .07], 'beam', n=5)
    mast(m, .35, .45, 4.6, .12, pennant=.95); furled(m, .20, 3.75, 2.7); shroud(m, .35, 4.1, 1.2, .98, (-.25, .25), .045)
    for y in (-1.9, -1.15, 1.25, 2.0):                             # benches on both sides, a clear way down the middle
        for s in (-1, 1): m.box((.58, .24, .08), 'planks', (s * .74, y, .80)); m.box((.10, .20, .28), 'beam', (s * .50, y, .64), faces='xXyY')
    for s in (-1, 1):
        for i, y in enumerate((-2.0, -1.2, -.4, .4, 1.2, 2.0)):
            x = 1.22 if abs(y) < 1 else 1.17
            with facing(m, s * (x + .09), y, .92, 'X' if s > 0 else 'x'): m.plate(circle(.29, 8, ph=.39), .05, 'iron', edge='irondark', back='planks'); m.plate(circle(.23, 8, ph=.39), .09, 't_shield', edge='', back='')
    barrel(m, -.42, -2.55, .62, .20, .46); crate(m, .36, 2.60, .58, .42, 12); sack(m, -.34, 2.62, .58, .17)

    m.beam((.25, 3.6, 1.15), (.40, 3.95, -.45), .09, .26, 'planks'); return m

def war_galley():
    m = Model('war-galley')
    hull(m, [(-3.05, .07, 1.05, .78, .30), (-2.3, .46, .82, .56, .42), (-1.0, .76, .72, .46, .5), (.8, .80, .72, .46, .5), (2.1, .66, .84, .52, .45), (3.0, .36, 1.20, .78, .32)], band='c_red', bandat=.60)
    m.loft([(0, -2.75, .10, .20, .22), (0, -3.20, .06, .17, .15), (0, -3.55, .08, .10, .10), (0, -3.80, .10, 0, 0)], 'bronze', n=6, auto=True, up=(0, 0, 1))                         # the ram
    for s in (-1, 1): m.loft([(s * .10, -3.02, .70, .03, .12), (s * .02, -3.52, .55, .02, .03)], 'gold', n=4, auto=True)
    m.tube([(0, -3.02, .95), (0, -3.25, 1.45), (0, -3.10, 1.80), (0, -2.88, 1.72)], [.11, .10, .08, .05], 'gold', n=5)
    for o in (-.14, 0, .14): m.tube([(o * .6, 2.95, 1.1), (o * .8, 3.35, 1.65), (o, 3.22, 2.25), (o * 1.6, 2.72, 2.5)], [.07, .075, .06, 0], 't_plain' if o else 'gold', n=4)   # the stern curls up in three plumes
    mast(m, -.25, .45, 4.0, .10, top=None, pennant=.9); square(m, -.25, 3.55, 2.7, 2.2, 't_banner', .075, .50, back='t_cloth'); shroud(m, -.25, 3.5, .74, .74, (.3,), .04)
    for s in (-1, 1):
        m.beam((s * .92, -1.75, .60), (s * .92, 1.85, .60), .16, .12, 'beam')
        for i in range(7):
            y = -1.6 + .54 * i; m.beam((s * .88, y, .58), (s * 2.02, y + .30, .03), .060, .060, 'wood', caps=False); m.beam((s * 1.72, y + .222, .175), (s * 2.18, y + .342, -.05), .05, .20, 'planks')
        for i in range(6): 
            with facing(m, s * .88, -1.33 + .54 * i, .84, 'X' if s > 0 else 'x'): m.plate(circle(.20, 7), .06, 't_plain', edge='gold', back='planks')
    m.box((.34, 3.4, .10), 'planks', (0, .15, .64), faces='xXyYZ'); [m.box((1.3, .16, .06), 'planks', (0, -1.3 + .54 * i, .58), faces='yYZ') for i in range(6)]
    for s in (-1, 1): m.beam((s * .42, 1.95, .55), (s * .42, 1.95, 1.50), .07); m.beam((s * .34, 2.80, .75), (s * .34, 2.80, 1.55), .07)
    m.gable(0, 2.38, 1.42, 1.0, .86, .30, 't_stripe', axis='y', over=.10, thick=.05, sag=0, rows=1, ridge=None, ends='gold'); flames(m, 0, -2.45, .62, .14, .40); m.loft([(0, -2.45, .5, .10), (0, -2.45, .70, .19)], 'irondark', n=6, capt='coal'); return m

def castle_deck(m, y0, y1, w, z, h=.42, tile='t_hem', n=(3, 2)):
    """A fighting platform with a notched wooden wall."""
    yc, L = (y0 + y1) / 2, y1 - y0; m.box((w * 2, L, .14), 'planks', (0, yc, z), full=True); m.box((w * 2 + .1, L + .1, .12), 'beam', (0, yc, z - .11), faces='xXyY')
    for s in (-1, 1): m.box((.08, L, h * .62), tile, (s * w, yc, z + .07 + h * .31)); m.box((w * 2, .08, h * .62), tile, (0, yc + s * L / 2, z + .07 + h * .31))
    for s in (-1, 1):
        for i in range(n[0]): m.box((w * 2 / n[0] * .55, .10, h * .5), 'planks', (-w + w * 2 * (i + .5) / n[0], yc + s * L / 2, z + .07 + h * .80))
        for i in range(n[1]): m.box((.10, L / n[1] * .55, h * .5), 'planks', (s * w, y0 + L * (i + .5) / n[1], z + .07 + h * .80))
def war_cog():
    m = Model('war-cog')
    hull(m, [(-3.9, .07, 1.95, 1.20, .35), (-3.1, .78, 1.55, .90, .6), (-1.6, 1.28, 1.25, .70, .75), (.5, 1.36, 1.20, .70, .8), (2.4, 1.24, 1.38, .80, .7), (3.7, .92, 1.70, 1.1, .5)], band='t_hem', bandat=.80, paint=(.66, .54, .50))
    for s in (-1, 1):
        m.beam((s * 1.20, -1.6, .62), (s * 1.30, .5, .60), .10, .14, 'beam', caps=False); m.beam((s * 1.30, .5, .60), (s * 1.17, 2.4, .68), .10, .14, 'beam', caps=False)
        for y, x, z in ((-3.35, .58, 1.5), (-2.35, 1.0, 1.35), (2.35, 1.10, 1.4), (3.55, .86, 1.6)): m.beam((s * x, y, z), (s * (x + .02), y, 2.30), .15)
    castle_deck(m, -3.75, -2.15, 1.02, 2.32, .50); castle_deck(m, 2.05, 3.85, 1.18, 2.32, .50)
    with m.at((0, 3.92, 1.55)): m.box((1.0, .08, .44), 'windowlit', faces='xXYZ')
    mast(m, -.15, .6, 6.5, .15, top=5.55, pennant=1.3); square(m, -.15, 5.25, 3.7, 3.35, 't_banner', .10, .65, back='t_cloth'); shroud(m, -.15, 5.3, 1.30, 1.25, (.0, .5), .05)
    m.tube([(0, -3.6, 1.7), (0, -4.35, 2.25)], [.10, .06], 'wood', n=5); flag(m, 0, 3.55, 2.4, 1.5, .8, fh=.46, turn=70)
    m.box((.9, .9, .10), 'beam', (0, 1.25, .76)); [m.box((.86, .05, .04), 'void', (0, .98 + .18 * i, .82), faces='Z') for i in range(4)]; barrel(m, -.85, 1.35, .7, .2, .5); crate(m, .85, .9, .7, .42, 8)
    for x, y in ((.55, -3.4), (-.5, 2.5)):                          # a bolt thrower on each castle
        with m.at((x * .3, y, 2.40), rz(0 if y < 0 else 180)): m.beam((0, 0, 0), (0, 0, .34), .12); m.beam((0, .42, .38), (0, -.52, .44), .10, .10, 'wood'); m.tube([(-.50, .02, .44), (0, -.34, .46), (.50, .02, .44)], [.03, .055, .03], 'wood', n=4); m.beam((0, .3, .47), (0, -.82, .53), .05, .05, 'iron')
    m.beam((0, 3.85, 1.2), (0, 4.10, -.55), .10, .34, 'planks'); anchor(m, -1.02, -2.7, 1.25, -1); return m

def galleon():
    m = Model('galleon')
    hull(m, [(-4.5, .08, 1.75, 1.35, .4), (-3.7, .80, 1.60, 1.10, .7), (-2.1, 1.22, 1.45, .95, .9), (.3, 1.32, 1.40, .95, .95), (2.4, 1.24, 1.55, 1.0, .9), (4.3, .95, 1.80, 1.2, .6)], band='c_red', bandat=.42, flare=.90, rail='trim', paint=(.62, .50, .46))
    for s in (-1, 1):                                              # a dark red stripe carries the gun ports
        ports(m, (-2.6, -1.6, -.6, .4, 1.4, 2.4), (1.09, 1.23, 1.28, 1.27, 1.22, 1.17), .82, s)
    tier(m, [(-4.2, .36, 1.5, .44, 2.20, 1.92), (-3.6, .84, 1.5, .86, 2.15, 1.90), (-2.6, 1.10, 1.45, 1.06, 2.15, 1.90)], band='t_hem', bandat=.35)
    tier(m, [(1.5, 1.24, 1.45, 1.16, 2.65, 2.25), (2.9, 1.18, 1.55, 1.06, 2.80, 2.38), (4.55, .98, 1.5, .92, 3.05, 2.55)], band='t_hem', bandat=.58, back=True)
    tier(m, [(3.1, 1.04, 2.5, .98, 3.55, 3.22), (4.7, .92, 2.6, .86, 3.85, 3.42)], band='gold', bandat=.86)
    for z, w in ((1.95, .62), (2.85, .58)):
        for x in (-w, 0, w): window(m, x, 4.62 if z < 2.5 else 4.72, z, 'Y', .40, .50, sill='trim')
    for s in (-1, 1): [window(m, s * (1.215 - .07 * i), 2.3 + .95 * i, 1.78 + .07 * i, 'X' if s > 0 else 'x', .34, .40, sill='trim') for i in (0, 1)]; lantern(m, s * .72, 4.72, 3.75, 1.25)
    lantern(m, 0, 4.80, 3.85, 1.6); door(m, 0, 1.48, 1.0, w=.62, h=.95, step=False)
    m.tube([(0, -4.2, 1.75), (0, -5.4, 2.55)], [.13, .06], 'wood', n=6); m.tube([(0, -4.45, 1.25), (0, -4.85, 1.45), (0, -4.95, 1.85), (0, -4.80, 2.05)], [.13, .12, .10, .05], 'gold', n=6)
    flap(m, [(0, -5.15, 2.55), (.16, -3.35, 2.55), (0, -2.75, 5.2)], [(0, 0), (1, 0), (1, 1)], 'canvas')                        # the headsail
    mast(m, -2.55, 1.6, 6.3, .13, top=4.55, pennant=.9); square(m, -2.55, 4.35, 2.9, 1.75, 'canvas', .08, .42); square(m, -2.55, 5.85, 2.1, 1.15, 't_cloth', .06, .28)
    mast(m, .15, .9, 7.5, .15, top=5.25, pennant=1.3); square(m, .15, 5.05, 3.5, 2.5, 't_banner', .09, .55, back='t_cloth'); square(m, .15, 6.95, 2.5, 1.35, 't_cloth', .07, .34)
    mast(m, 3.0, 2.3, 6.2, .11, top=None, pennant=.8); square(m, 3.0, 5.75, 2.1, 1.75, 'canvas', .06, .34)
    shroud(m, -2.55, 4.5, 1.05, 2.1, (.2,), .05); shroud(m, .15, 5.2, 1.28, 1.42, (0, .5), .05)
    m.box((.9, .9, .10), 'beam', (0, -1.1, 1.0)); m.beam((0, 4.5, 1.4), (0, 4.75, -.7), .10, .40, 'planks'); anchor(m, -1.02, -3.4, 1.35, -1); return m

def trade_ship():
    m = Model('trade-ship')
    hull(m, [(-3.45, .06, 1.55, .95, .3), (-2.7, .70, 1.15, .62, .5), (-1.3, 1.10, .95, .50, .6), (.6, 1.15, .92, .50, .6), (2.1, 1.0, 1.08, .55, .55), (3.3, .66, 1.40, .9, .4)], band='p_yellow', bandat=.80, paint=(.45, .66, .60))
    m.tube([(0, -3.4, 1.1), (0, -3.66, 1.7), (0, -3.48, 2.1), (0, -3.25, 2.02)], [.12, .11, .09, .05], 'beam', n=5)
    mast(m, -.55, .5, 4.9, .12, pennant=.9); square(m, -.55, 4.35, 2.9, 2.45, 't_stripe', .08, .55); shroud(m, -.55, 4.3, 1.08, .95, (0, .4), .045)
    for x, y, z, k, t in ((-.48, .35, .5, .62, 4), (.30, .30, .5, .56, -6), (-.10, .32, 1.10, .50, 14), (.52, 1.02, .5, .50, 8)): crate(m, x, y, z, k, t)
    for x, y in ((-.62, 1.10), (-.18, 1.15), (-.42, 1.52)): barrel(m, x, y, .5, .22, .60)
    for x, y in ((.40, -1.35), (-.05, -1.55), (.28, -1.72)): sack(m, x, y, .5, .21)
    barrel(m, -.52, -1.42, .5, .22, .58); m.box((.66, .5, .12), 't_cloth', (.34, .30, 1.13), taper=(.9, .9)); [m.ball((x, y, .93), .09, 'gold', n=5, rows=1) for x, y in ((.44, .95), (.58, 1.08))]; m.loft([(.55, 1.72, .52, .16), (.55, 1.72, .80, .10), (.55, 1.72, .98, .13)], 'p_blue', n=7)
    for s in (-1, 1): m.beam((s * .70, 2.05, .6), (s * .70, 2.05, 1.90), .09); m.beam((s * .55, 3.05, .8), (s * .55, 3.05, 1.95), .09)
    m.gable(0, 2.55, 1.85, 1.2, 1.35, .42, 't_cloth', axis='y', over=.14, thick=.07, sag=0, rows=1, ridge='beam'); m.box((.9, .5, .3), 'planks', (0, 2.75, .95)); lantern(m, 0, -3.25, 1.45, .9)
    m.beam((.25, 3.35, 1.05), (.38, 3.68, -.45), .08, .26, 'planks'); return m

def pirate_ship():
    m = Model('pirate-ship'); D = 'deadbark'
    with tinted(planks=(.52, .44, .46), beam=(.50, .42, .44)):
        hull(m, [(-4.1, .07, 1.70, 1.15, .4), (-3.3, .70, 1.45, .95, .65), (-1.8, 1.08, 1.22, .80, .8), (.4, 1.16, 1.18, .80, .85), (2.4, 1.08, 1.35, .85, .75), (3.9, .80, 1.65, 1.1, .5)], band='c_red', bandat=.80)
        tier(m, [(1.7, 1.10, 1.25, 1.06, 2.15, 1.78), (4.15, .84, 1.40, .84, 2.55, 2.0)], band='c_dark', bandat=.60)
        for z, xs in ((1.75, (-.42, 0, .42)),):
            for x in xs: window(m, x, 4.24, z, 'Y', .28, .44, sill='bone')
        for s in (-1, 1): ports(m, (-2.1, -1.1, -.1, .9), (.97, 1.08, 1.12, 1.10), .72, s, lid='c_dark')
    m.tube([(0, -3.9, 1.6), (0, -4.95, 2.45)], [.12, .05], D, n=6)
    for s in (-1, 1): m.tube([(s * .12, -4.0, 1.15), (s * .34, -4.45, 1.30), (s * .30, -4.82, 1.65), (s * .10, -4.90, 1.95)], [.10, .09, .06, 0], 'bone', n=5)                                       # tusks on the bow
    for i in range(4):
        for s in (-1, 1): m.loft([(s * (.98 + .05 * (i in (1, 2))), -2.2 + 1.15 * i, 1.24, .06), (s * (1.20 + .05 * (i in (1, 2))), -2.2 + 1.15 * i, 1.66, 0)], 'bone', n=4, auto=True)
    mast(m, -1.55, .9, 6.0, .13, D, top=4.75); mast(m, 1.25, .9, 6.9, .14, D, top=5.5)
    square(m, -1.55, 4.55, 3.0, 2.5, 'c_dark', .08, .42, cols=6, torn=[.72, 1.0, .62, .94, .78, 1.0, .58]); square(m, -1.55, 5.70, 1.9, .95, 'c_dark', .06, .24, torn=[.7, 1.0, .75, 1.0, .6])
    square(m, 1.25, 5.25, 3.3, 2.7, 'c_dark', .09, .48, cols=6, torn=[1.0, .66, .92, .60, 1.0, .74, .88]); square(m, 1.25, 6.55, 2.1, 1.05, 'c_red', .06, .26, torn=[.8, 1.0, .65, .9, .7])
    shroud(m, -1.55, 4.7, 1.06, 1.24, (0,), .05); shroud(m, 1.25, 5.4, 1.10, 1.25, (.0,), .05)
    for x, y, z in ((-.75, 4.25, 2.55), (.75, 4.25, 2.55)): m.beam((x, y, z), (x, y, z + .26), .05, tile='irondark'); m.loft([(x, y, z + .22, .09), (x, y, z + .44, .12)], 'glowgreen', n=6); m.loft([(x, y, z + .44, .15), (x, y, z + .60, 0)], 'irondark', n=6)
    P = [V(0, 1.25, 6.45), V(0, 1.72, 6.40), V(.05, 2.25, 6.62), V(0, 1.95, 6.70), V(.03, 2.2, 6.86), V(0, 1.25, 6.88)]; flap(m, P[3:] + P[:3], [(.5, .5)] * 6, 'c_dark')
    barrel(m, -.55, -.35, .8, .22, .55); crate(m, .50, -.30, .8, .44, 14); m.ball((.52, -.30, 1.28), (.20, .16, .10), 'gold', n=6, rows=1); m.beam((0, 4.1, 1.2), (0, 4.35, -.6), .10, .34, 'deadbark'); return m

# ---------------------------------------------------------------- steam and steel
def turret(m, y, z, k=1.0, guns=2, turn=0, tile='panel', x=0, L=1.5, top='t_plate'):
    """A gun house with its barrels; turn 180 = looks to the stern."""
    with m.at((x, y, z), rz(turn), k):
        m.loft([(0, .05, -.12, .46), (0, .05, .06, .46)], 'irondark', n=10, caps=(False, True)); O = [(-.34, -.55), (.34, -.55), (.56, -.10), (.50, .62), (-.50, .62), (-.56, -.10)]; q = .84
        for (a, b), (c, d) in zip(O, O[1:] + O[:1]): m.sheet([(a, b, .05), (c, d, .05), (c * q, .04 + d * q, .42), (a * q, .04 + b * q, .42)], tile)
        m.face([m.pt((a * q, .04 + b * q, .42)) for a, b in O], [m.uvp(top, .5 + a * .8, .5 + b * .7) for a, b in O])
        for i in range(guns):
            gx = (i - (guns - 1) / 2) * .26; rody(m, gx, .25, -.40, -.68, .105, .085, 'irondark', n=6); rody(m, gx, .26, -.62, -L, .060, .052, 'iron', n=6, capt='void'); rody(m, gx, .26, -L + .12, -L, .078, .078, 'irondark', n=6, capt='void')
def funnel(m, x, y, z, h, r=.34, tile='panel', band='t_plain', lean=.12, oval=1.3):
    m.loft([(x, y, z, r, r * oval), (x, y + lean * .6, z + h * .62, r * .95, r * oval * .95)], tile, n=9, caps=(False, False)); m.loft([(x, y + lean * .6, z + h * .62, r * .97, r * oval * .97), (x, y + lean * .85, z + h * .86, r * .96, r * oval * .96)], band, n=9, caps=(False, False)); m.loft([(x, y + lean * .85, z + h * .86, r * 1.06, r * oval * 1.06), (x, y + lean, z + h, r * 1.04, r * oval * 1.04)], 'irondark', n=9, capt='coal')
def house(m, y0, y1, w, z, h, tile='panel', glass=False, sl=.94, x=0, roof=None):
    c, L = (y0 + y1) / 2, y1 - y0; m.box((w * 2, L, h), tile, (x, c, z + h / 2), taper=(sl, sl), faces='xXyYZ', top=roof or tile)
    if glass: [m.box((w * 1.72 * sl ** .7, .05, h * .36), 'lens', (x, y0 + L * (1 - sl) * .30 - .012, z + h * .64), faces='yzZ'), *[m.box((.05, L * .74, h * .36), 'lens', (x + s * (w * (1 - (1 - sl) * .64) + .008), c, z + h * .64), faces='xXzZ') for s in (-1, 1)]]
def radar(m, x, y, z, h=1.5, dish=True, w=.9):
    m.loft([(x, y, z, .10), (x, y, z + h, .05)], 'irondark', n=5); m.beam((x - w / 2, y, z + h * .62), (x + w / 2, y, z + h * .62), .06, tile='irondark')
    if dish: m.box((.95, .07, .30), 'iron', (x, y - .06, z + h + .06)); m.box((.82, .03, .18), 'solar', (x, y - .11, z + h + .06), faces='yzZxX')
def lifeboat(m, x, y, z): m.loft([(x, y - .48, z + .10, 0, 0), (x, y - .25, z + .04, .13, .10), (x, y + .25, z + .04, .13, .10), (x, y + .48, z + .10, 0, 0)], 'p_white', n=6, auto=True, up=(0, 0, 1))
def railing(m, S, h=.26, w=.03):
    for (y, x, z), (v, q, a) in zip(S, S[1:]):
        for s in (-1, 1): m.beam((s * x, y, z + h), (s * q, v, a + h), w, w, 'iron', caps=False); m.beam((s * x, y, z), (s * x, y, z + h), w, w, 'iron', caps=False)
def rings_of(m, x, y, z, k=.22): m.plate(circle(k, 8), .05, 'white')

def ironclad():
    m = Model('ironclad')
    hull(m, [(-4.5, .10, .78, .70, .5), (-3.6, .82, .66, .58, .8), (-1.8, 1.22, .60, .52, .9), (1.8, 1.22, .60, .52, .9), (3.5, .92, .64, .56, .8), (4.4, .46, .72, .62, .5)], tile='platedark', deck='planks', rail='irondark', under='redmetal', flare=.94, rw=.10)
    m.loft([(0, -4.25, .05, .22, .30), (0, -4.85, .0, .10, .14), (0, -5.0, .0, 0, 0)], 'irondark', n=6, auto=True, up=(0, 0, 1))
    O = [(-.62, -2.45), (.62, -2.45), (1.12, -1.75), (1.12, 1.75), (.62, 2.35), (-.62, 2.35), (-1.12, 1.75), (-1.12, -1.75)]; I = [(-.42, -1.85), (.42, -1.85), (.74, -1.40), (.74, 1.40), (.42, 1.80), (-.42, 1.80), (-.74, 1.40), (-.74, -1.40)]; zt = 1.55       # the sloped iron fort
    for a, b, c, d in zip(O, O[1:] + O[:1], I[1:] + I[:1], I):
        n = 2 if abs(a[1] - b[1]) > 2 else 1
        for i in range(n): f = lambda p, q, t: (p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t); m.sheet([(*f(a, b, i / n), .52), (*f(a, b, (i + 1) / n), .52), (*f(d, c, (i + 1) / n), zt), (*f(d, c, i / n), zt)], 'plate')
        m.beam((*d, zt), (*c, zt), .09, .09, 'irondark', caps=False)
    m.face([m.pt((*p, zt)) for p in I], [m.uvp('t_plate', .5 + p[0] * .6, .5 + p[1] * .26) for p in I]); [m.box((.34, .60, .05), 'irondark', (0, y, zt + .03)) for y in (-.35, 1.25)]
    for s in (-1, 1):
        for y in (-1.15, 0, 1.15): m.box((.10, .40, .34), 'void', (s * .965, y, .98)); m.box((.12, .46, .07), 'gold', (s * .94, y, 1.18)); m.loft([(s * .90, y, .98, .13), (s * 1.30, y, .98, .105), (s * 1.50, y, .98, .12)], 'irondark', n=7, auto=True, capt='void')
    for yy, s in ((-2.20, -1), (2.12, 1)): m.box((.44, .10, .34), 'void', (0, yy, .98)); m.loft([(0, yy - s * .05, .98, .14), (0, yy + s * .42, .98, .115), (0, yy + s * .60, .98, .13)], 'irondark', n=7, auto=True, capt='void')
    m.loft([(0, -1.10, zt, .36), (0, -1.10, zt + .48, .32)], 'platedark', n=8, capt='t_plain'); [m.box((.14, .05, .10), 'glowyellow', (x, -1.43, zt + .30), faces='yzZ') for x in (-.10, .10)]
    stack_y = .35; m.loft([(0, stack_y, zt, .40), (0, stack_y, zt + .22, .36)], 'irondark', n=9); m.loft([(0, stack_y, zt + .2, .31), (0, stack_y, zt + 1.45, .29)], 'irondark', n=9, caps=(False, False)); m.loft([(0, stack_y, zt + .95, .325), (0, stack_y, zt + 1.25, .32)], 't_plain', n=9, caps=(False, False)); m.loft([(0, stack_y, zt + 1.45, .38), (0, stack_y, zt + 1.60, .40)], 'gold', n=9, capt='coal')
    for s in (-1, 1): m.tube([(s * .48, .95, zt), (s * .48, .95, zt + .40), (s * .48, .78, zt + .52)], [.08, .08, .12], 'bronze', n=6, capt='void')
    flag(m, 0, 3.7, .6, 2.0, 1.15, fh=.62, turn=75); flag(m, 0, -3.75, .6, 1.2, .55, 't_plain', fh=.34, turn=75); m.beam((0, 4.3, .6), (0, 4.5, -.6), .08, .36, 'irondark'); return m

def destroyer():
    m = Model('destroyer'); M = [(-5.5, .05, 1.35, 1.27, .35), (-4.4, .46, 1.14, 1.06, .6), (-2.8, .78, .98, .90, .7), (-.2, .86, .82, .74, .75), (2.6, .82, .74, .66, .7), (5.3, .56, .74, .66, .5)]
    with tinted(panel=GREY, concrete=(.74, .78, .84)):
        hull(m, M, tile='panel', deck='concrete', rail='irondark', under='redmetal', flare=.84, rw=.07)
        house(m, -2.55, .2, .56, .78, .62); house(m, -2.35, -1.05, .50, 1.40, .58, glass=True, roof='t_plate'); house(m, -1.7, -1.1, .30, 1.98, .34); house(m, 1.25, 3.1, .50, .68, .56, roof='t_plate')
        turret(m, -3.45, 1.02, .78, 2, 0, L=1.45); turret(m, 4.15, .78, .78, 2, 180, L=1.45); turret(m, 2.55, 1.36, .62, 2, 180, L=1.4, x=0)
        funnel(m, 0, -.35, 1.35, 1.15, .27); funnel(m, 0, .80, .70, 1.65, .27)
        for s in (-1, 1):                                          # torpedo tubes and boats
            lifeboat(m, s * .68, -.55, 1.12); lifeboat(m, s * .68, .55, .98)
            with m.at((s * .52, 1.75, .98), rz(s * 0)): [rody(m, s * .22 + .12 * i, 0, -.62, .50, .065, .065, 'iron', n=6, capt='void') for i in (-1, 1)]
    radar(m, 0, -1.15, 2.25, 1.35); flag(m, 0, 5.05, .7, 1.1, .75, fh=.42, turn=75); railing(m, [(-4.9, .24, 1.22), (-4.1, .50, 1.08)], .22); m.beam((0, 5.25, .6), (0, 5.45, -.5), .07, .3, 'irondark')
    for s in (-1, 1): anchor(m, s * .44, -4.55, .98, s)
    return m

def battleship():
    m = Model('battleship'); M = [(-6.5, .07, 1.60, 1.50, .5), (-5.4, .66, 1.38, 1.28, .8), (-3.4, 1.16, 1.18, 1.08, 1.0), (0, 1.34, 1.06, .96, 1.0), (3.4, 1.20, 1.02, .92, 1.0), (5.5, .84, 1.06, .96, .8), (6.4, .48, 1.12, 1.02, .5)]
    with tinted(panel=(.58, .64, .72)):
        hull(m, M, tile='panel', deck='planks', rail='irondark', under='redmetal', flare=.90, rw=.09)
        for s in (-1, 1): m.beam((s * 1.20, -3.3, .42), (s * 1.34, 0, .40), .12, .18, 'irondark', caps=False); m.beam((s * 1.34, 0, .40), (s * 1.22, 3.3, .40), .12, .18, 'irondark', caps=False)
        m.loft([(0, -3.05, 1.0, .62), (0, -3.05, 1.56, .60)], 'panel', n=10, caps=(False, False)); turret(m, -4.45, 1.28, 1.15, 3, 0, L=1.75); turret(m, -3.05, 1.66, 1.15, 3, 0, L=1.75); turret(m, 4.35, 1.05, 1.15, 3, 180, L=1.75)
        house(m, -2.15, 2.9, .82, .96, .66); house(m, -1.95, -.45, .66, 1.62, .66, glass=True); house(m, -1.75, -.65, .46, 2.28, .85); house(m, -1.95, -.55, .60, 3.13, .44, glass=True, roof='t_plate'); house(m, 1.5, 2.7, .56, 1.62, .55, roof='t_plate')
        funnel(m, 0, .45, 1.60, 1.95, .42)
        for s in (-1, 1):
            for y in (-1.3, .1, 1.5):                              # the smaller guns along both sides
                with m.at((s * 1.02, y, 1.02), rz(90 * s + 0)): turret_small(m)
            lifeboat(m, s * .70, .55, 1.72); lifeboat(m, s * .70, 1.45, 1.72)
        m.box((1.30, .16, .16), 'irondark', (0, -1.25, 3.75)); [m.box((.18, .24, .24), 'panel', (s * .66, -1.25, 3.75)) for s in (-1, 1)]
    radar(m, 0, -1.0, 3.57, 1.35, w=1.3); m.loft([(0, 2.1, 2.17, .09), (0, 2.1, 3.9, .05)], 'irondark', n=5); m.beam((-.5, 2.1, 3.3), (.5, 2.1, 3.3), .06, tile='irondark')
    flag(m, 0, 6.05, 1.0, 1.6, 1.1, fh=.62, turn=75); [anchor(m, s * .74, -5.35, 1.15, s) for s in (-1, 1)]; m.beam((0, 6.3, .9), (0, 6.5, -.7), .09, .42, 'irondark'); return m
def turret_small(m):
    m.loft([(0, 0, 0, .25), (0, 0, .20, .23), (0, 0, .30, .12)], 'panel', n=7); [rody(m, x, .18, -.18, -.62, .035, .03, 'irondark', n=5, capt='void') for x in (-.07, .07)]

def missile_cruiser():
    m = Model('missile-cruiser'); M = [(-6.0, .05, 1.20, 1.20, .4), (-4.6, .58, 1.08, 1.08, .7), (-2.6, .98, 1.0, 1.0, .8), (1.0, 1.04, .96, .96, .8), (4.2, .98, .93, .93, .8), (5.9, .86, .93, .93, .6)]
    with tinted(panel=CLEAN, concrete=(.80, .86, .95)):
        hull(m, M, tile='panel', deck='concrete', rail=None, under='irondark', flare=1.10, band='t_plain', bandat=.74)
        # one smooth sloped block, narrower at the top, with a band of blue glass
        def block(y0, y1, w, z0, z1, k=.62, fy=.55, by=.25, tile='panel', roof='panel'):
            a = [(-w, y0), (w, y0), (w, y1), (-w, y1)]; b = [(-w * k, y0 + fy), (w * k, y0 + fy), (w * k, y1 - by), (-w * k, y1 - by)]
            for p, q, r, s in zip(a, a[1:] + a[:1], b[1:] + b[:1], b): m.sheet([(*p, z0), (*q, z0), (*r, z1), (*s, z1)], tile)
            m.sheet([(*p, z1) for p in b], roof)
        block(-2.3, 2.3, .88, .92, 1.85, .78, .60, .30); block(-1.75, .55, .68, 1.85, 2.18, .97, .10, .05, 'lens'); block(-1.72, .5, .66, 2.18, 2.62, .74, .25, .20, roof='t_plate')
        m.loft([(0, -.55, 2.60, .30), (0, -.55, 3.25, .22)], 'panel', n=8, caps=(False, True)); m.ball((0, -.55, 3.52), .36, 'white', n=9, rows=3); m.loft([(0, -.55, 3.22, .30), (0, -.55, 3.30, .30)], 'water', n=9)
        block(1.0, 2.0, .36, 1.85, 2.60, .7, .15, .15); [m.box((.07, .62, .12), 'water', (s * .335, 1.5, 2.2), shear=(-s * .02, 0)) for s in (-1, 1)]
        # missile hatches, some open with the tips showing
        for i in range(3):
            for j in range(4):
                x, y = (-.36 + .36 * i), (-2.82 - .32 * j + .0); x *= 1 - .10 * j; m.box((.28, .25, .07), 'irondark', (x, y, 1.03)); 
                if (i * 2 + j) % 3 == 0: m.loft([(x, y, 1.05, .085), (x, y, 1.20, .08), (x, y, 1.36, 0)], 'p_red', n=6)
                else: m.box((.21, .18, .04), 'panel', (x, y, 1.08))
        # the laser: a white dome, twin rails and a glowing lens
        with m.at((0, -4.72, 1.05)):
            m.loft([(0, 0, -.06, .42), (0, 0, .08, .40)], 'irondark', n=10); m.ball((0, .02, .24), (.34, .38, .30), 'panel', n=9, rows=2); [m.beam((s * .13, .05, .36), (s * .10, -1.02, .50), .09, .13, 'iron') for s in (-1, 1)]; rody(m, 0, .43, -.10, -.96, .07, .06, 'water', n=6); m.ball((0, -1.08, .50), .13, 'lens', n=7, rows=2); [m.loft([(0, -.30 - .28 * i, .41 + .03 * i, .17), (0, -.36 - .28 * i, .415 + .03 * i, .17)], 't_plain', n=7, auto=True) for i in (0, 1)]
        # landing pad at the stern
        m.loft([(0, 4.35, .90, .86, 1.02), (0, 4.35, .96, .85, 1.0)], 'irondark', n=12, caps=(False, True)); m.loft([(0, 4.35, .96, .74, .86), (0, 4.35, .985, .74, .86)], 't_plain', n=12, caps=(False, True)); m.loft([(0, 4.35, .985, .54, .62), (0, 4.35, 1.0, .54, .62)], 'concrete', n=12, caps=(False, True)); [m.box((.14, .74, .03), 'white', (x, 4.35, 1.005), faces='xXyYZ') for x in (-.24, .24)]; m.box((.36, .14, .03), 'white', (0, 4.35, 1.005), faces='xXyYZ')
    for s in (-1, 1): [m.box((.05, 1.5, .07), 'water', (s * (1.0 if y > -2 else .99), y, .50)) for y in (-.8, 1.4)]; m.beam((s * .30, 2.05, 1.85), (s * .42, 2.2, 3.0), .05, tile='irondark')
    return m

# ---------------------------------------------------------------- the sea serpent
def sea_serpent():
    m = Model('sea-serpent', 60); T = 'scales'; C1, C2 = (.20, .62, .58), (.95, .86, .56); FIN = (.95, .42, .30)
    def fins(pts, hs, up=V(0, 0, 1)):
        """A crest of spines along a line of points."""
        for (p, h, d) in zip(pts, hs, [norm(V(*b) - V(*a)) for a, b in zip([pts[0]] + pts[:-1], pts[1:] + [pts[-1]])]):
            p = V(*p); n = norm(up - (up @ d) * d); q = [p - d * h * .42, p + d * h * .42, p + n * h + d * h * .55]
            flap(m, q, [(0, 0), (1, 0), (.5, 1)], 'wing', .05, True)
    with tinted(scales=C1, wing=FIN):
        neck = [(0, -1.05, -.75), (0, -1.10, .0), (0, -.98, .75), (0, -1.10, 1.45), (0, -1.50, 2.00), (0, -1.95, 2.18)]; m.tube(neck, [.44, .42, .36, .31, .27, .25], T, n=9, up=(0, 1, 0))
        fins([(0, -.70, .35), (0, -.63, .80), (0, -.72, 1.35), (0, -.95, 1.85), (0, -1.35, 2.25)], [.42, .50, .54, .52, .44], V(0, 1, .5))
        L1 = [(0, -.10, -.75), (0, .05, .05), (0, .50, .72), (0, 1.0, .74), (0, 1.48, .08), (0, 1.60, -.75)]; L2 = [(0, 2.25, -.7), (0, 2.36, .0), (0, 2.70, .48), (0, 3.06, .48), (0, 3.40, .0), (0, 3.50, -.7)]
        m.tube(L1, [.42, .41, .40, .39, .36, .34], T, n=9, up=(1, 0, 0)); m.tube(L2, [.32, .31, .29, .28, .25, .23], T, n=8, up=(1, 0, 0))
        fins([(0, .05, .48), (0, .36, .98), (0, .78, 1.14), (0, 1.22, .96)], [.34, .46, .50, .42]); fins([(0, 2.46, .55), (0, 2.88, .80), (0, 3.24, .52)], [.30, .38, .30])
        m.tube([(0, 3.95, -.5), (0, 4.02, .10), (0, 4.18, .58)], [.17, .14, .06], T, n=6, up=(1, 0, 0))                   # the tail's fan
        for s in (-1, 1):
            P = [V(0, 4.12, .42), V(s * .48, 4.30, .78), V(s * .34, 4.42, 1.12), V(0, 4.24, .86)]
            flap(m, P, [(0, 0), (1, .4), (1, 1), (.3, 1)], 'wing', .05, True)
        # the head
        with m.at((0, -1.98, 2.24), rx(12), 1.5):
            m.loft([(0, .18, -.02, .20, .20), (0, -.05, .06, .30, .25), (0, -.34, .04, .26, .19), (0, -.68, -.01, .17, .12), (0, -.88, -.02, .14, .09)], T, n=9, auto=True, up=(0, 0, 1), sq=2.3)
            with m.at((0, 0, 0), rx(20)): m.loft([(0, .05, -.16, .20, .08), (0, -.35, -.19, .18, .07), (0, -.74, -.19, .11, .05)], T, n=7, auto=True, up=(0, 0, 1))
            m.loft([(0, .0, -.11, .16, .05), (0, -.62, -.15, .09, .03)], 'maw', n=6, auto=True, up=(0, 0, 1))
            for s in (-1, 1):
                m.loft([(s * .17, .06, .22, .06), (s * .20, -.14, .24, .09), (s * .13, -.34, .16, 0)], T, n=5, auto=True); m.ball((s * .245, -.17, .13), (.055, .09, .07), 'glowyellow', n=6, rows=1); m.box((.03, .03, .10), 'void', (s * .295, -.19, .13)); m.tube([(s * .14, .06, .24), (s * .24, .30, .46), (s * .22, .58, .52)], [.07, .05, 0], 'bone', n=5)
                for y in (-.48, -.68, -.82): m.loft([(s * .12, y, -.06, .030), (s * .125, y - .02, -.20, 0)], 'bone', n=4)
                P = [V(s * .22, .05, .02), V(s * .46, .22, .36), V(s * .66, .34, .08), V(s * .50, .28, -.26), V(s * .20, .12, -.16)]   # ear fins
                flap(m, P, [(.5, 0), (0, 1), (.5, 1), (1, 1), (.6, 0)], 'wing', .05, True)
    with tinted(scales=C2): m.tube([(0, -1.26, -.6), (0, -1.33, .0), (0, -1.17, .72), (0, -1.27, 1.34), (0, -1.60, 1.78), (0, -1.98, 1.96)], [.30, .30, .26, .22, .19, .16], T, n=7, up=(0, 1, 0))     # the pale throat
    for x, y, r in ((0, -1.08, .68), (0, .02, .58), (0, 1.52, .55), (0, 2.34, .46), (0, 3.42, .42), (0, 4.0, .30)): m.loft([(x, y, -.02, r, r * .9), (x, y, .05, r * .86, r * .78)], 'snow', n=9, caps=(False, True))         # foam where it breaks the water
    return m

# ---------------------------------------------------------------- harbours: 4 x 4 m on land, the jetty reaches 5 m out over the water (-Y)
def jetty(m, w=1.5, y1=-7.0, y0=-1.7, x=0, deck='planks', legs='wood', rim='beam', step=1.3, head=2.6):
    """Walkway at Z = 0.35 with a wider head, on piles down to -1.5."""
    Z = .35; n = round((y0 - y1) / .65)
    for i in range(n): a = y1 + (y0 - y1) * i / n; b = y1 + (y0 - y1) * (i + 1) / n; W = head if b < y1 + 1.4 else w; m.box((W, (b - a) - .03, .10), deck, (x, (a + b) / 2, Z - .05), faces='xXyYZ', full=False)
    for s in (-1, 1): m.beam((x + s * (w / 2 - .08), y1 + .1, Z - .17), (x + s * (w / 2 - .08), y0, Z - .17), .13, .16, rim, caps=False)
    m.beam((x - head / 2, y1 + .12, Z - .17), (x + head / 2, y1 + .12, Z - .17), .13, .16, rim); m.beam((x - head / 2, y1 + 1.22, Z - .17), (x + head / 2, y1 + 1.22, Z - .17), .13, .16, rim)
def piles(m, pts, r=.11, top=.75, tile='bark', cap='rings', rope=True):
    for x, y in pts:
        m.loft([(x, y, -1.5, r * .95), (x, y, top, r)], tile, n=6, capt=cap, caps=(False, True))
        if rope: m.loft([(x, y, top - .26, r * 1.25), (x, y, top - .12, r * 1.25)], 'rope', n=6)
PILES = [(s * .80, y) for s in (-1, 1) for y in (-2.35, -3.7, -5.05)] + [(s * 1.36, y) for s in (-1, 1) for y in (-5.85, -6.95)]

def harbour():
    m = Model('harbour'); ground(m, 1.96, 'dirt', 8, .05, sq=9); x0, x1, y0, y1 = -1.75, .35, -.35, 1.70
    m.walls(x0, x1, y0, y1, .05, 1.65, 'planks'); corners(m, x0, x1, y0, y1, .0, 1.70, .20); m.gable((x0 + x1) / 2, (y0 + y1) / 2, 1.65, 2.05, 2.1, 1.25, 'troof', axis='y', over=.24, thick=.17, sag=.08, gwall='planks', rows=2)
    door(m, -.70, y0 - .02, .05, w=1.20, h=1.40, double=True, step=False); window(m, -.70, y0 - .03, 2.18, w=.44, h=.44); window(m, x1 + .01, .75, 1.0, 'X', .44, .46, shutters='t_plain'); window(m, x0 - .01, .75, 1.0, 'x', .44, .46)
    with m.at((-.70, y0 - .42, 2.78)): m.plate(circle(.26, 9), .07, 't_shield', edge='gold', back='planks')
    jetty(m); piles(m, PILES)
    # the hand crane with its load
    cx, cy = 1.28, -1.05; m.loft([(cx, cy, 0, .34), (cx, cy, .22, .30)], 'rock', n=8); m.loft([(cx, cy, .2, .14), (cx, cy, 2.55, .11)], 'wood', n=6); m.beam((cx, cy + .55, 2.05), (cx, cy - 1.75, 3.05), .15, .17); m.beam((cx, cy, 1.45), (cx, cy - .95, 2.62), .11); m.beam((cx, cy - 1.68, 2.98), (cx, cy - 1.68, 1.38), .045, tile='rope', caps=False); rodx(m, cy + .25, .95, cx - .30, cx + .30, .13, 'rope', 7); m.ball((cx, cy - 1.68, 1.36), .07, 'iron', n=5, rows=1)
    with m.at((cx, cy - 1.68, 1.04), rz(20)): m.box((.46, .46, .46), 'crate'); m.box((.48, .07, .48), 'rope'); m.box((.07, .48, .48), 'rope')
    barrel(m, 1.58, .35, .05, .23, .62); barrel(m, 1.15, .52, .05, .22, .58); barrel(m, 1.55, .85, .05, .22, .58); crate(m, 1.45, 1.48, .05, .55, 8); crate(m, .85, 1.55, .05, .42, -12); crate(m, -.95, -6.3, .35, .44, 14); barrel(m, .92, -6.15, .35, .21, .56); sack(m, .45, -6.45, .35, .17)
    with tinted(chain=(1.0, .84, .55)): m.sheet([(x0 - .09, 1.5, .35), (x0 - .09, .0, .35), (x0 - .04, .0, 1.35), (x0 - .04, 1.5, 1.35)], 'chain')
    flag(m, 1.36, -6.95, .7, 1.8, .9, fh=.52, turn=-15); lantern(m, -1.36, -6.95, .72, 1.5); return m

def harbour_stone():
    m = Model('harbour-stone'); m.box((3.92, 3.92, .35), 'stone', (0, 0, .175), faces='xXyY', full=False); [m.sheet([(-1.96 + 1.96 * i, -1.96 + 1.96 * j, .35), (1.96 * i, -1.96 + 1.96 * j, .35), (1.96 * i, 1.96 * j, .35), (-1.96 + 1.96 * i, 1.96 * j, .35)], 'paving') for i in (0, 1) for j in (0, 1)]
    # the quay
    w = .95; m.walls(-w, w, -5.8, -1.95, -1.5, .30, 'stone', 'xX'); m.walls(-1.45, 1.45, -7.0, -5.55, -1.5, .30, 'stone')
    for a, b, q in ((-5.55, -4.35, w), (-4.35, -3.15, w), (-3.15, -1.95, w), (-7.0, -5.55, 1.45)): m.sheet([(-q, a, .35), (q, a, .35), (q, b, .35), (-q, b, .35)], 'paving')
    for s in (-1, 1): m.beam((s * w, -5.5, .33), (s * w, -1.96, .33), .20, .14, 'marble', caps=False); m.beam((s * 1.45, -7.0, .33), (s * 1.45, -5.52, .33), .20, .14, 'marble')
    m.beam((-1.52, -7.0, .33), (1.52, -7.0, .33), .20, .14, 'marble'); [m.beam((s * .9, -5.55, .33), (s * 1.5, -5.55, .33), .20, .14, 'marble') for s in (-1, 1)]
    for x, y in ((-.80, -2.9), (.80, -2.9), (-.80, -4.5), (.80, -4.5), (1.28, -6.0)): m.loft([(x, y, .35, .11), (x, y, .58, .09), (x, y, .62, .15), (x, y, .70, .12)], 'irondark', n=7)
    # the customs house
    x0, x1, y0, y1 = -1.75, .15, -.25, 1.72; m.walls(x0, x1, y0, y1, .35, 2.0, 'stone'); m.box((2.06, 2.13, .14), 'marble', (-.80, .735, 2.04)); m.gable(-.80, .735, 2.1, 1.97, 1.9, 1.15, 'troof', axis='y', over=.18, thick=.15, sag=.04, gwall='stone', rows=2, ends='marble', ridge='trim')
    door(m, -.80, y0 - .02, .35, w=.95, h=1.30, tile='doorstrong', arch=True, frame='marble', step=False); window(m, -.80, y0 - .02, 2.50, w=.38, h=.45, arch=True, sill='marble'); window(m, x0 - .01, .75, 1.25, 'x', .44, .75, arch=True, sill='marble'); window(m, -.80, y1 + .01, 1.25, 'Y', .44, .75, arch=True, sill='marble')
    # lighthouse
    x, y = 1.18, 1.12; m.loft([(x, y, .35, .72), (x, y, .75, .64)], 'stone', n=10, caps=(False, False)); m.loft([(x, y, .75, .62), (x, y, 2.2, .52)], 'plaster', n=10, caps=(False, False)); m.loft([(x, y, 2.2, .535), (x, y, 3.0, .49)], 't_cloth', n=10, caps=(False, False)); m.loft([(x, y, 3.0, .48), (x, y, 3.9, .42)], 'plaster', n=10, caps=(False, False)); m.loft([(x, y, 3.85, .46), (x, y, 4.02, .66), (x, y, 4.12, .66)], 'marble', n=10)
    m.loft([(x, y, 4.1, .34), (x, y, 4.72, .34)], 'glowyellow', n=8); [m.beam((x + .37 * math.cos(a), y + .37 * math.sin(a), 4.1), (x + .37 * math.cos(a), y + .37 * math.sin(a), 4.75), .06, tile='irondark', caps=False) for a in (k * math.pi / 3 + .2 for k in range(6))]; m.spire((x, y), [(4.72, .58), (4.95, .36), (5.30, 0)], 'troof', n=8, lip=.06); m.ball((x, y, 5.34), .09, 'gold', n=6, rows=1)
    door(m, x, y - .70, .35, w=.44, h=.85, arch=True, frame='marble', step=False); window(m, x, y - .52, 2.62, w=.22, h=.36, sill='marble')
    barrel(m, 1.62, -.55, .35, .22, .58); barrel(m, 1.20, -.72, .35, .22, .58); crate(m, 1.55, -1.32, .35, .50, 10); crate(m, -1.52, -1.35, .35, .55, -8); sack(m, -1.05, -1.50, .35, .18); crate(m, -.98, -6.55, .35, .48, 12); barrel(m, -1.1, -5.95, .35, .2, .54)
    lantern(m, 1.18, -6.72, .35, 2.4); flag(m, -1.20, -6.85, .3, 2.2, 1.0, fh=.56, turn=-15); hanging(m, -1.52, y0 - .10, 1.95, w=.36, h=.85); hanging(m, -.08, y0 - .10, 1.95, w=.36, h=.85); return m

def harbour_steel():
    m = Model('harbour-steel'); slab(m, 1.96, .35); w = 1.0
    for a, b, q in ((-5.55, -3.75, w), (-3.75, -1.95, w), (-7.0, -5.55, 1.45)): m.box((q * 2, b - a, .30), 'concrete', (0, (a + b) / 2, .20), faces='xXyYZ')
    for x, y in [(s * .78, y) for s in (-1, 1) for y in (-2.6, -4.3)] + [(s * 1.2, y) for s in (-1, 1) for y in (-5.85, -6.7)]: m.loft([(x, y, -1.5, .17), (x, y, .08, .17)], 'concrete', n=7, caps=(False, False))
    for s in (-1, 1): m.beam((s * w, -5.5, .36), (s * w, -1.96, .36), .09, .10, 'hazard', caps=False); m.beam((s * 1.45, -7.0, .36), (s * 1.45, -5.52, .36), .09, .10, 'hazard')
    m.beam((-1.48, -7.0, .36), (1.48, -7.0, .36), .09, .10, 'hazard'); [m.box((.14, .34, .40), 'track', (s * 1.50, y, .05)) for s in (-1, 1) for y in (-6.0, -6.6)]
    # gantry crane: two legs on each side of the quay, a long boom over the water
    Z = 3.55
    for s in (-1, 1):
        for y in (-1.70, -.35): m.beam((s * 1.55, y, .35), (s * 1.15, y, Z), .17, .17, 'iron', up=(0, 1, 0)); m.box((.34, .42, .22), 'irondark', (s * 1.55, y, .46))
        m.beam((s * 1.15, -1.9, Z), (s * 1.15, -.15, Z), .16, .2, 'iron'); m.beam((s * 1.52, -1.70, .7), (s * 1.28, -.35, 2.5), .08, tile='iron', caps=False)
    for y in (-1.70, -.35): m.beam((-1.2, y, Z), (1.2, y, Z), .18, .22, 'iron')
    for s in (-1, 1): m.beam((s * .26, 1.1, Z + .30), (s * .26, -5.9, Z + .30), .12, .24, 't_plate')
    for i in range(6): y = .9 - 1.32 * i; m.beam((-.26, y, Z + .28), (.26, y - .0, Z + .28), .09, tile='iron')
    m.beam((0, -1.0, Z + .2), (0, -1.0, Z + 1.75), .17, .17, 'iron'); m.beam((0, -1.0, Z + 1.7), (0, -5.4, Z + .42), .055, tile='irondark', caps=False); m.beam((0, -1.0, Z + 1.7), (0, .95, Z + .42), .055, tile='irondark', caps=False); m.box((.74, .62, .46), 'concrete', (0, .88, Z + .12)); m.ball((0, -1.0, Z + 1.84), .09, 'p_red', n=6, rows=1)
    with tinted(panel=PALE): m.box((.66, .70, .60), 'panel', (.74, -1.35, Z - .42)); m.box((.56, .05, .30), 'lens', (.74, -1.71, Z - .36), faces='yzZxX')
    ly = -4.55; m.box((.62, .50, .22), 'irondark', (0, ly, Z + .10)); [m.beam((s * .18, ly, Z), (s * .18, ly, 2.20), .035, tile='irondark', caps=False) for s in (-1, 1)]; m.box((.62, 1.0, .09), 'hazard', (0, ly, 2.18))
    with tinted(panel=(.95, .55, .30)): m.box((.66, 1.30, .66), 'panel', (0, ly, 1.80))
    for x, y, z, t, c in ((-1.15, .95, .35, 'panel', (.35, .62, .85)), (-1.15, .95, 1.01, 'panel', (.92, .50, .30)), (-.38, 1.05, .35, 'panel', (.45, .75, .45))):
        with tinted(panel=c): m.box((.70, 1.45, .66), t, (x, y, z + .33))
    with tinted(panel=PALE): m.box((1.05, 1.30, 1.25), 'panel', (1.22, 1.15, .975), faces='xXyY'); m.box((1.18, 1.43, .12), 't_plate', (1.22, 1.15, 1.66)); m.box((.95, .05, .36), 'lens', (1.22, .48, 1.25), faces='yzZ')
    lamp(m, -1.25, -6.8, .35, 1.5, 'p_red'); lamp(m, 1.25, -6.8, .35, 1.5, 'glowgreen'); flag(m, 1.62, 1.65, 1.7, 1.3, .8, fh=.46); return m

SEA = {'fishing-boat': fishing_boat, 'transport-ship': transport_ship, 'war-galley': war_galley, 'war-cog': war_cog, 'galleon': galleon, 'ironclad': ironclad, 'destroyer': destroyer, 'battleship': battleship, 'missile-cruiser': missile_cruiser,
       'trade-ship': trade_ship, 'pirate-ship': pirate_ship, 'sea-serpent': sea_serpent, 'harbour': harbour, 'harbour-stone': harbour_stone, 'harbour-steel': harbour_steel}
