# Vehicle Kit (K2): the 17 painted models as chunky part lists — Tabard's prop style: rounded, slightly exaggerated,
# bold forms that read from Larkfield's top-down camera. Every socket, wheel and moving part comes from
# data/contract.json (frozen from the old models), so a game needs no change; only the shapes are new.
# Model space as in vk_lib.py (three.js: y up, +z front, +x = the vehicle's LEFT). Implements: origin = the mount point,
# the ground 0.5 m below it.
import math
from vk_lib import Piece

PI = math.pi


def pane(p, z0, y0, z1, y1, width, x=0.0, hint="glass", out=0.012, thick=0.05, name="windscreen"):
    """a flat slab lying on the slope from (z0, y0) to (z1, y1), `out` metres proud of it (glass, panels)"""
    dz, dy = z1 - z0, y1 - y0; L = math.hypot(dz, dy)
    th = math.atan2(dz, dy)               # rotation about x that turns +y onto the slope
    nz, ny = math.cos(th), -math.sin(th)  # the slab's own +z after the turn
    sgn = 1 if (nz * (1 if z0 + z1 > 0 else -1)) >= 0 else -1
    zc, yc = (z0 + z1) / 2, (y0 + y1) / 2
    # push it out along the normal that points away from the vehicle's middle
    nzo, nyo = (nz, ny) if (nz * zc + ny * (yc - 0.9)) >= 0 else (-nz, -ny)
    p.box((width, L, thick), (x, yc + nyo * out, zc + nzo * out), r=0.012, segs=1, rot=(th, 0, 0), hint=hint, name=name)


def pane_on(p, a, b, t0, t1, width, sink=0.04, **kw):
    """a window lying exactly on the cab's slope from a = (z, y) to b, from fraction t0 to t1 of it; the bottom end
    sunk `sink` metres into what is below (never resting flush on the body)"""
    (z0, y0), (z1, y1) = a, b; L = math.hypot(z1 - z0, y1 - y0)
    q0 = (z0 + (z1 - z0) * (t0 - sink / L), y0 + (y1 - y0) * (t0 - sink / L)); q1 = (z0 + (z1 - z0) * t1, y0 + (y1 - y0) * t1)
    pane(p, q0[0], q0[1], q1[0], q1[1], width, **kw)


def sidewin(p, prof, depth, fil=0.05, hint="glass", name="side windows"):
    """side windows on both sides at once: a thin outline a little wider than the cab (its ends hide inside the cab)"""
    p.prism(prof, depth, fil=fil, r=0.008, segs=1, hint=hint, name=name)


def mirror(p, s, x0, y, z, x1):
    p.tube((s * x0, y - 0.05, z), (s * (x1 - 0.03), y + 0.03, z + 0.02), 0.018, segs=5, hint="chrome", name="mirror arm")
    p.box((0.06, 0.15, 0.12), (s * (x1 - 0.03), y + 0.06, z + 0.02), r=0.02, segs=1, hint="chrome", name="mirror")


def seatbox(p, cx, w, y, z, back=0.45, depth=0.46, hint="seat", lean=-0.2):
    p.box((w, 0.14, depth), (cx, y + 0.06, z), r=0.05, segs=2, hint=hint, name="seat")
    p.box((w, back, 0.12), (cx, y + 0.12 + back / 2, z - depth / 2 + 0.05), r=0.05, segs=2, rot=(lean, 0, 0), hint=hint, name="seat back")


def plate(p, at, back=False):
    p.box((0.42, 0.13, 0.04), at, r=0.012, segs=1, hint="plate", name="number plate")


def slab(p, size, at, r=None, segs=None, rot=None, role=None, hint="body", name="slab", **_):
    """H7: a plain sharp box (light strips, plates, fins) whose long sides are cut so no face is over 6 : 1 — the
    rounded box's caps on a long thin strip triangulate into needles (mesh QA slivers)"""
    import bmesh
    from vk_lib import _xf
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0); lo = min(size)
    for ax in range(3):
        n = math.ceil(size[ax] / (6 * lo)) - 1
        if n > 0:
            es = [e for e in bm.edges if abs((e.verts[0].co - e.verts[1].co)[ax]) > 0.5]
            bmesh.ops.subdivide_edges(bm, edges=es, cuts=n, use_grid_fill=True)
    _xf(bm, at, rot, size)
    return p.add(bm, role, hint, name)


# ------------------------------------------------------------------------------------------------ the vehicles
def bicycle(C, fx=False):
    """the step-through bicycle; fx = H7's near-future frontier shell (same sockets, wheels and footprint): squared
    hydroformed tubes with light strips, a rugged cargo case for the basket, slim lamps, short angular guards"""
    p = Piece("body")
    R, BB, S, H1, H2, F = (0, 0.34, -0.525), (0, 0.3, -0.06), (0, 0.86, -0.2), (0, 0.93, 0.31), (0, 0.72, 0.35), (0, 0.34, 0.525)
    t = lambda a, b, r=0.024: p.tube(a, b, r * (1.3 if fx else 1), segs=6 if fx else 8, role="paint", hint="body", name="frame")
    t(BB, S); t(S, H1); t(H2, BB, 0.027); t(H2, H1, 0.03)
    for x in (0.05, -0.05):
        t((x, R[1], R[2]), (x * 0.4, BB[1], BB[2]), 0.016); t((x, R[1], R[2]), (x * 0.4, S[1] - 0.03, S[2]), 0.015)
        t((x * 0.5, H2[1], H2[2]), (x, F[1], F[2]), 0.018)
    if fx:
        # a light strip along the top tube (sunk into the squared tube, a few mm proud), a cover on the down tube
        slab(p, (0.022, 0.024, 0.36), (0, 0.926, 0.051), r=0.006, segs=1, rot=(-0.137, 0, 0), hint="light", name="light strip")
        slab(p, (0.05, 0.03, 0.3), (0, 0.49, 0.168), r=0.01, segs=1, rot=(-0.8, 0, 0), role="trim", hint="trim", name="down tube cover")
    p.tube(H1, (0, 1.02, 0.27), 0.02, segs=6, hint="steel" if fx else "chrome", name="stem")
    p.tube((-0.26, 1.02, 0.25), (0.26, 1.02, 0.25), 0.017, segs=6, hint="steel" if fx else "chrome", name="handlebar")
    for s in (1, -1): p.cyl(0.026, 0.11, "x", (s * 0.255, 1.02, 0.25), segs=8, bevel=0.01, hint="rubber", name="grip")
    p.tube(S, (0, 0.96, -0.235), 0.016, segs=6, hint="steel" if fx else "chrome", name="seat post")
    if fx:
        p.prism([(-0.09, -0.34), (0.09, -0.34), (0.1, -0.24), (0.025, -0.1), (-0.025, -0.1), (-0.1, -0.24)], 0.07, at=(0, 0.995, 0), plane="xz",
                fil=0.03, r=0.02, hint="seat", name="saddle")
        p.prism([(-0.5, 0.25), (0.06, 0.25), (0.06, 0.41), (-0.5, 0.36)], 0.04, at=(0.075, 0, 0), fil=0.04, r=0.012, segs=1, role="trim", hint="trim", name="drive cover")
    else:
        p.prism([(-0.1, -0.33), (0.1, -0.33), (0.11, -0.22), (0.03, -0.1), (-0.03, -0.1), (-0.11, -0.22)], 0.08, at=(0, 0.99, 0), plane="xz",
                fil=0.04, r=0.025, hint="seat", name="saddle")
        for s in (1, -1): p.cyl(0.018, 0.07, "y", (s * 0.05, 0.935, -0.3), segs=6, hint="chrome", name="saddle spring")
        p.prism([(-0.5, 0.24), (0.06, 0.24), (0.06, 0.42), (-0.5, 0.37)], 0.03, at=(0.075, 0, 0), fil=0.05, r=0.01, segs=1, role="trim", hint="trim", name="chain guard")
    p.cyl(0.1, 0.025, "x", (0.062, BB[1], BB[2]), segs=12, bevel=0.008, hint="steel" if fx else "chrome", name="chain ring")
    for s in (1, -1):
        q = (s * 0.12, BB[1] - s * 0.078, BB[2] + s * 0.104)
        p.tube((s * 0.065, BB[1], BB[2]), q, 0.014, segs=5, hint="steel" if fx else "chrome", name="crank")
        p.box((0.1, 0.03, 0.07), (s * 0.16, q[1], q[2]), r=0.01, segs=1, hint="rubber", name="pedal")
    for zc, a0, a1 in ((R[2], 0.55, PI - 0.36), (F[2], 0.36, PI - 0.55)):   # mudguards: chunky bands over each wheel
        if fx:   # short angular guards: a band over the top, its far end (the footprint's tip) kept
            p.arch(zc, R[1], 0.37, 0.4, 0, 0.075, a0=a0, a1=a1, role="trim", hint="trim", name="guard", segs=7)
        else: p.arch(zc, R[1], 0.37, 0.405, 0, 0.09, a0=a0, a1=a1, role="trim", hint="trim", name="mudguard")
    if fx:
        p.box((0.4, 0.27, 0.3), (0, 1.045, 0.5), r=0.05, segs=2, role="trim", hint="trim", name="cargo case")
        slab(p, (0.32, 0.02, 0.24), (0, 1.177, 0.5), r=0.008, segs=1, hint="dark", name="case lid")
        for s in (1, -1): p.box((0.03, 0.2, 0.05), (s * 0.205, 1.04, 0.5), r=0.01, segs=1, hint="steel", name="case latch")
        p.tube((0, 0.94, 0.37), (0, 0.94, 0.5), 0.016, segs=5, hint="steel", name="case strut")
        p.box((0.11, 0.055, 0.05), (0, 0.98, 0.665), r=0.015, segs=1, hint="lamp", name="headlamp")
        p.box((0.13, 0.075, 0.03), (0, 0.98, 0.645), r=0.012, segs=1, hint="dark", name="lamp housing")
        slab(p, (0.1, 0.028, 0.022), (0, 0.62, -0.815), r=0.008, segs=1, hint="taillamp", name="tail strip")
        p.box((0.03, 0.12, 0.08), (0, 0.66, -0.775), r=0.01, segs=1, hint="dark", name="tail mount")
    else:
        p.box((0.4, 0.27, 0.3), (0, 1.045, 0.5), r=0.04, segs=2, hint="wicker", name="basket")
        p.tube((0, 0.94, 0.37), (0, 0.94, 0.5), 0.012, segs=5, hint="chrome", name="basket strut")
        p.cyl(0.032, 0.035, "y", (0.17, 1.05, 0.25), r2=0.016, segs=10, hint="chrome", name="bell")
        p.lamp((0, 0.98, 0.65), 0.04, 1, name="headlamp")
        p.cyl(0.032, 0.02, "z", (0, 0.62, -0.82), segs=10, hint="taillamp", name="rear reflector")
    return p, {}


def hatchback(C):
    p = Piece("body"); W = 1.62
    p.prism([(-1.9, 0.27), (1.9, 0.27), (1.92, 0.8), (0.62, 0.93), (-1.9, 0.93)], W, fil=[0.12, 0.16, 0.28, 0.12, 0.16], r=0.1, role="paint", name="body")
    p.prism([(-1.84, 0.88), (0.76, 0.88), (0.12, 1.38), (-1.52, 1.38), (-1.86, 1.02)], W - 0.18, fil=[0, 0, 0.2, 0.18, 0.1], r=0.08, role="trim", hint="trim", name="cab")
    sidewin(p, [(-1.7, 0.99), (0.58, 0.99), (0.08, 1.29), (-1.46, 1.29), (-1.72, 1.08)], W - 0.155)
    p.box((0.07, 0.36, 0.08), (0.73, 1.13, -0.36), r=0.02, segs=1, role="trim", hint="trim", name="pillar")
    p.box((0.07, 0.36, 0.08), (-0.73, 1.13, -0.36), r=0.02, segs=1, role="trim", hint="trim", name="pillar")
    pane_on(p, (0.76, 0.88), (0.12, 1.38), 0.1, 0.88, 1.24)
    pane_on(p, (-1.86, 1.02), (-1.52, 1.38), 0.08, 0.85, 1.2, name="rear window")
    p.box((0.74, 0.25, 0.07), (0, 0.6, 1.9), r=0.03, segs=1, hint="grille", name="grille")
    for s in (1, -1):
        p.lamp((s * 0.58, 0.62, 1.9), 0.105, 1, name="headlamp")
        p.lamp((s * 0.66, 0.42, 1.89), 0.04, 1, hint="amber", ring=False, name="indicator")
        p.lamp((s * 0.6, 0.66, -1.9), 0.075, -1, hint="taillamp", name="tail lamp")
        p.lamp((s * 0.42, 0.66, -1.9), 0.045, -1, hint="lamp", ring=False, name="reversing lamp")
        for zc in (1.22, -1.18): p.arch(zc, 0.29, 0.33, 0.42, s * 0.795, 0.08, name="wheel arch")
        mirror(p, s, 0.76, 0.98, 0.42, 0.9)
    p.box((1.7, 0.13, 0.12), (0, 0.34, 1.93), r=0.05, segs=2, hint="chrome", name="front bumper")
    p.box((1.7, 0.13, 0.12), (0, 0.34, -1.93), r=0.05, segs=2, hint="chrome", name="rear bumper")
    plate(p, (0, 0.49, 1.905)); plate(p, (0, 0.5, -1.905))
    return p, {}


def pickup(C):
    p = Piece("body"); W = 1.95
    p.prism([(-0.46, 0.45), (2.56, 0.45), (2.6, 0.64), (2.6, 1.0), (2.42, 1.11), (-0.46, 1.13)], W, fil=[0.06, 0.1, 0.12, 0.26, 0.1, 0.06], r=0.1, role="paint", name="cab + hood")
    p.prism([(-0.44, 1.07), (0.82, 1.07), (0.38, 1.84), (-0.38, 1.84)], W - 0.12, fil=[0, 0, 0.16, 0.12], r=0.08, role="trim", hint="trim", name="cab roof")
    sidewin(p, [(-0.3, 1.18), (0.66, 1.18), (0.36, 1.73), (-0.3, 1.73)], W - 0.095)
    pane_on(p, (0.82, 1.07), (0.38, 1.84), 0.1, 0.84, 1.6)
    p.box((1.36, 0.42, 0.03), (0, 1.5, -0.445), r=0.01, segs=1, hint="glass", name="rear window")
    p.box((1.72, 0.12, 2.12), (0, 0.64, -1.5), r=0.03, segs=1, hint="wood", name="bed floor")
    for s in (1, -1):
        p.prism([(-2.58, 0.52), (-0.44, 0.52), (-0.44, 1.11), (-2.58, 1.11)], 0.12, at=(s * 0.915, 0, 0), fil=0.06, r=0.035, segs=2, role="paint", name="bed side")
        p.box((0.17, 0.05, 2.16), (s * 0.915, 1.115, -1.51), r=0.02, segs=1, hint="chrome", name="bed rail")
        p.box((0.32, 0.28, 0.92), (s * 0.7, 0.8, -1.6), r=0.08, segs=2, role="paint", name="wheel hump")
        for zc in (1.6, -1.6): p.arch(zc, 0.38, 0.42, 0.53, s * 0.98, 0.07, name="wheel arch")
        mirror(p, s, 0.94, 1.22, 0.62, 1.1)
        p.lamp((s * 0.76, 0.8, 2.6), 0.125, 1, name="headlamp")
        p.lamp((s * 0.76, 0.56, 2.6), 0.045, 1, hint="amber", ring=False, name="indicator")
        p.lamp((s * 0.8, 0.88, -2.58), 0.075, -1, hint="taillamp", name="tail lamp")
        p.lamp((s * 0.8, 0.7, -2.58), 0.048, -1, hint="lamp", ring=False, name="reversing lamp")
    p.box((1.78, 0.54, 0.1), (0, 0.84, -2.53), r=0.035, segs=2, role="paint", name="tailgate")
    p.box((1.26, 0.33, 0.07), (0, 0.78, 2.6), r=0.03, segs=1, hint="grille", name="grille")
    p.box((2.05, 0.18, 0.16), (0, 0.45, 2.65), r=0.06, segs=2, hint="chrome", name="front bumper")
    p.box((1.98, 0.15, 0.16), (0, 0.47, -2.6), r=0.05, segs=2, hint="chrome", name="rear bumper")
    p.box((0.09, 0.09, 0.22), (0, 0.455, -2.7), r=0.02, segs=1, hint="steel", name="hitch bar")
    p.cyl(0.05, 0.12, "y", (0, 0.5, -2.78), segs=10, bevel=0.015, hint="chrome", name="tow ball")
    plate(p, (0, 0.58, 2.63)); plate(p, (0, 0.66, -2.59))
    return p, {}


def jeep(C, fx=False):
    """the open jeep; fx = H7's near-future frontier shell (same sockets, wheels, steering wheel and footprint): a hard
    canopy with a light bar instead of the canvas, slim lamp modules with light strips, side light strips, a power cell
    for the jerry can, seats instead of canvas"""
    p = Piece("body")
    p.box((1.42, 0.2, 2.4), (0, 0.62, -0.6), r=0.05, segs=1, role="paint", name="tub floor")
    for s in (1, -1):
        p.prism([(-1.8, 0.55), (0.62, 0.55), (0.62, 1.06), (0.28, 1.06), (0.12, 0.9), (-0.52, 0.9), (-0.68, 1.06), (-1.8, 1.06)], 0.12,
                at=(s * 0.69, 0, 0), fil=[0.08, 0.05, 0.05, 0.05, 0.08, 0.08, 0.05, 0.08], r=0.04, segs=2, role="paint", name="tub side")
        p.arch(1.15, 0.38, 0.42, 0.52, s * 0.7, 0.32, a0=0.0, a1=PI, name="front fender")
        p.arch(-1.15, 0.38, 0.42, 0.5, s * 0.735, 0.1, name="rear arch")
        p.box((0.15, 0.06, 1.26), (s * 0.805, 0.56, -0.15), r=0.02, segs=1, hint="dark" if fx else "steel", name="running board")
        mirror(p, s, 0.74, 1.22, 0.56, 0.88)
        if fx:
            p.box((0.24, 0.09, 0.07), (s * 0.38, 0.86, 1.82), r=0.02, segs=1, hint="lamp", name="headlamp")
            p.cyl(0.032, 0.03, "z", (s * 0.38, 0.86, 1.855), segs=10, bevel=0.008, hint="lamp", name="lamp lens")
            p.box((0.3, 0.14, 0.06), (s * 0.38, 0.86, 1.79), r=0.025, segs=1, hint="dark", name="lamp housing")
            p.box((0.05, 0.16, 0.06), (s * 0.7, 0.78, -1.815), r=0.015, segs=1, hint="taillamp", name="tail lamp")
            slab(p, (0.02, 0.03, 1.0), (s * 0.755, 0.98, -1.2), r=0.008, segs=1, hint="light", name="side light strip")
            p.tube((s * 0.7, 1.0, -0.62), (s * 0.7, 1.7, -0.62), 0.04, segs=6, role="trim", hint="trim", name="canopy pillar")
            p.tube((s * 0.7, 1.0, -1.72), (s * 0.7, 1.72, -1.72), 0.04, segs=6, role="trim", hint="trim", name="canopy pillar")
            p.tube((s * 0.74, 1.04, 0.6), (s * 0.74, 1.54, 0.51), 0.035, segs=6, role="trim", hint="trim", name="windscreen frame")
        else:
            p.lamp((s * 0.38, 0.86, 1.81), 0.1, 1, name="headlamp")
            p.lamp((s * 0.7, 0.78, -1.82), 0.06, -1, hint="taillamp", name="tail lamp")
            p.tube((s * 0.7, 1.0, -0.62), (s * 0.7, 1.76, -0.62), 0.035, segs=6, hint="steel", name="roll bar")
            p.tube((s * 0.7, 1.0, -1.72), (s * 0.7, 1.76, -1.72), 0.035, segs=6, hint="steel", name="roll bar")
            p.cyl(0.075, 2.1, "z", (s * 0.775, 1.66, -0.62), segs=8, hint="canvas", name="rolled curtain")
            p.tube((s * 0.74, 1.04, 0.6), (s * 0.74, 1.54, 0.51), 0.03, segs=6, role="paint", name="windscreen frame")
    p.box((1.42, 0.5, 0.12), (0, 0.8, -1.76), r=0.04, segs=2, role="paint", name="tub back")
    p.box((1.42, 0.34, 0.16), (0, 0.875, 0.55), r=0.05, segs=2, role="paint", name="cowl")
    p.prism([(0.48, 0.62), (1.78, 0.62), (1.83, 0.7), (1.83, 1.0), (1.74, 1.07), (0.48, 1.08)], 1.14, fil=[0, 0.03, 0.04, 0.1, 0.05, 0], r=0.06, role="paint", name="hood")
    if fx:
        p.box((1.02, 0.3, 0.06), (0, 0.82, 1.81), r=0.02, segs=1, hint="grille", name="grille")
        slab(p, (0.98, 0.03, 0.03), (0, 0.985, 1.835), r=0.008, segs=1, hint="light", name="grille light strip")
        p.box((1.76, 0.16, 0.16), (0, 0.5, 1.89), r=0.04, segs=1, hint="dark", name="front bumper")
        p.box((1.56, 0.12, 0.1), (0, 0.52, -1.84), r=0.03, segs=1, hint="dark", name="rear bumper")
        p.box((0.06, 0.05, 1.0), (0, 1.09, 1.18), r=0.015, segs=1, role="trim", hint="trim", name="hood ridge")
    else:
        p.box((1.02, 0.34, 0.06), (0, 0.84, 1.81), r=0.02, segs=1, hint="grille", name="grille")
        p.box((1.76, 0.16, 0.16), (0, 0.5, 1.89), r=0.05, segs=2, hint="steel", name="front bumper")
        p.box((1.56, 0.12, 0.1), (0, 0.52, -1.84), r=0.03, segs=1, hint="steel", name="rear bumper")
    pane(p, 0.6, 1.08, 0.52, 1.5, 1.44)
    if fx:
        p.tube((-0.74, 1.54, 0.51), (0.74, 1.54, 0.51), 0.035, segs=6, role="trim", hint="trim", name="windscreen frame")
        # the hard canopy: the canvas top's outline as a panel, a light bar along its front edge
        p.prism([(-1.8, 1.7), (0.5, 1.6), (0.5, 1.66), (0.4, 1.84), (-1.66, 1.86), (-1.8, 1.8)], 1.54, fil=0.05, r=0.05, role="trim", hint="trim", name="canopy")
        slab(p, (1.2, 0.05, 0.06), (0, 1.75, 0.49), r=0.015, segs=1, hint="light", name="light bar")
        p.box((1.48, 0.66, 0.05), (0, 1.385, -1.785), r=0.02, segs=1, hint="glass", name="rear window")
        for s in (1, -1): seatbox(p, s * 0.4, 0.44, 0.72, -0.15, hint="seat")
        seatbox(p, 0, 1.2, 0.72, -0.95, back=0.4, hint="seat")
        p.box((1.3, 0.18, 0.14), (0, 0.98, 0.48), r=0.04, segs=1, hint="dash", name="dash")
        slab(p, (0.32, 0.04, 0.03), (0.4, 1.075, 0.47), r=0.01, segs=1, hint="light", name="dash screen")
        p.box((0.3, 0.42, 0.12), (-0.5, 0.82, -1.86), r=0.03, segs=1, hint="dark", name="power cell")
        slab(p, (0.04, 0.3, 0.02), (-0.5, 0.82, -1.925), r=0.008, segs=1, hint="light", name="cell gauge")
    else:
        p.tube((-0.74, 1.54, 0.51), (0.74, 1.54, 0.51), 0.03, segs=6, role="paint", name="windscreen frame")
        p.prism([(-1.8, 1.7), (0.5, 1.6), (0.5, 1.66), (0.4, 1.84), (-1.66, 1.86), (-1.8, 1.8)], 1.56, fil=0.06, r=0.06, hint="canvas", name="canvas top")
        p.box((1.48, 0.62, 0.05), (0, 1.4, -1.785), r=0.02, segs=1, hint="canvas", name="canvas back")
        for s in (1, -1): seatbox(p, s * 0.4, 0.44, 0.72, -0.15, hint="canvas")
        seatbox(p, 0, 1.2, 0.72, -0.95, back=0.4, hint="canvas")
        p.box((1.3, 0.18, 0.14), (0, 0.98, 0.48), r=0.04, segs=1, hint="dash", name="dash")
        p.box((0.3, 0.42, 0.12), (-0.5, 0.82, -1.86), r=0.03, segs=1, hint="steel", name="jerry can")
    plate(p, (0, 0.62, 1.95))
    return p, {}


def boxtruck(C, fx=False):
    """the cab-over box truck; fx = H7's near-future frontier shell (same sockets, wheels, steering wheel and footprint):
    a sun visor and a light strip on the cab, slim lamp modules, ribs and a light strip on the box, dark steel trim"""
    p = Piece("body")
    p.prism([(1.6, 0.62), (3.5, 0.62), (3.64, 0.8), (3.64, 1.3), (3.5, 1.45), (1.6, 1.45)], 2.25, fil=[0, 0.06, 0.06, 0.16, 0, 0], r=0.1, role="paint", name="cab")
    p.prism([(1.62, 1.4), (3.2, 1.4), (2.92, 2.5), (1.62, 2.5)], 2.2, fil=[0, 0, 0.2, 0.08], r=0.08, role="paint", name="cab top")
    sidewin(p, [(1.9, 1.58), (3.0, 1.58), (2.8, 2.36), (1.9, 2.36)], 2.22)
    p.box((0.07, 0.8, 0.1), (1.115, 1.97, 2.42), r=0.02, segs=1, role="paint", name="door pillar")
    p.box((0.07, 0.8, 0.1), (-1.115, 1.97, 2.42), r=0.02, segs=1, role="paint", name="door pillar")
    pane_on(p, (3.2, 1.4), (2.92, 2.5), 0.1, 0.88, 1.9)
    p.prism([(-3.62, 0.98), (1.58, 0.98), (1.58, 3.22), (-3.62, 3.22)], 2.35, fil=0.1, r=0.07, role="trim", hint="trim", name="box")
    p.box((2.37, 0.24, 5.0), (0, 1.5, -1.02), r=0.01, segs=1, role="paint", name="box stripe")
    p.box((2.08, 2.04, 0.05), (0, 2.08, -3.63), r=0.02, segs=1, hint="canvas" if not fx else "steel", name="roll-up door")
    p.box((1.0, 0.24, 6.9), (0, 0.77, -0.1), r=0.04, segs=1, hint="steel" if not fx else "dark", name="chassis")
    for s in (1, -1):
        p.arch(2.25, 0.48, 0.52, 0.62, s * 1.1, 0.08, name="wheel arch")
        p.box((0.32, 0.42, 0.06), (s * 0.93, 0.5, -2.78), r=0.015, segs=1, hint="rubber", name="mud flap")
        p.tube((s * 1.1, 1.9, 2.5), (s * 1.3, 1.95, 2.55), 0.02, segs=5, hint="chrome" if not fx else "dark", name="mirror arm")
        p.box((0.07, 0.36, 0.16), (s * 1.335, 1.85, 2.55), r=0.025, segs=1, hint="chrome" if not fx else "dark", name="mirror")
        p.box((0.22, 0.06, 0.36), (s * 1.12, 0.46, 2.1), r=0.015, segs=1, hint="steel", name="step")
        if fx:
            p.box((0.3, 0.12, 0.07), (s * 0.92, 1.0, 3.625), r=0.025, segs=1, hint="lamp", name="headlamp")
            p.cyl(0.045, 0.03, "z", (s * 0.92, 1.0, 3.66), segs=10, bevel=0.008, hint="lamp", name="lamp lens")
            p.box((0.38, 0.2, 0.06), (s * 0.92, 1.0, 3.6), r=0.03, segs=1, hint="dark", name="lamp housing")
            p.box((0.1, 0.22, 0.05), (s * 1.0, 1.2, -3.64), r=0.015, segs=1, hint="taillamp", name="tail lamp")
            p.cyl(0.03, 0.03, "z", (s * 1.0, 1.2, -3.665), segs=10, bevel=0.006, hint="taillamp", name="tail lens")
            p.box((0.1, 0.12, 0.05), (s * 0.8, 1.2, -3.64), r=0.015, segs=1, hint="lamp", name="reversing lamp")
            slab(p, (0.025, 0.035, 4.9), (s * 1.178, 3.08, -1.02), r=0.008, segs=1, hint="light", name="box light strip")
            for z in (0.6, -0.9, -2.4):
                slab(p, (0.03, 1.9, 0.14), (s * 1.18, 2.12, z), r=0.012, segs=1, role="paint", name="box rib")
        else:
            p.lamp((s * 0.92, 1.0, 3.63), 0.13, 1, name="headlamp")
            p.lamp((s * 1.0, 1.2, -3.63), 0.085, -1, hint="taillamp", name="tail lamp")
            p.lamp((s * 0.8, 1.2, -3.63), 0.052, -1, hint="lamp", ring=False, name="reversing lamp")
        p.lamp((s * 1.08, 3.1, 1.58), 0.045, 1, hint="amber", ring=False, name="marker lamp")
    if fx:
        p.box((1.3, 0.36, 0.07), (0, 1.0, 3.63), r=0.03, segs=1, hint="grille", name="grille")
        slab(p, (1.9, 0.035, 0.04), (0, 1.2, 3.645), r=0.01, segs=1, hint="light", name="cab light strip")
        p.box((2.1, 0.06, 0.34), (0, 2.42, 3.0), r=0.025, segs=1, rot=(0.25, 0, 0), hint="dark", name="sun visor")
        p.box((2.41, 0.2, 0.18), (0, 0.55, 3.68), r=0.05, segs=1, hint="dark", name="front bumper")
    else:
        p.box((1.3, 0.42, 0.07), (0, 1.0, 3.63), r=0.03, segs=1, hint="grille", name="grille")
        p.box((2.41, 0.2, 0.18), (0, 0.55, 3.68), r=0.06, segs=2, hint="chrome", name="front bumper")
    p.box((2.15, 0.12, 0.32), (0, 0.55, -3.62), r=0.03, segs=1, hint="steel", name="rear step bumper")
    plate(p, (0, 0.72, 3.65)); plate(p, (0, 0.82, -3.66))
    return p, {}


def tractor(C, cab):
    p = Piece("body"); RZ = -0.6
    p.prism([(-0.32, 0.78), (0.32, 0.78), (0.35, 1.18), (0.24, 1.33), (-0.24, 1.33), (-0.35, 1.18)], 1.7, at=(0, 0, 0.95), plane="xy", fil=0.1, r=0.06, role="paint", name="hood")
    p.box((0.58, 0.46, 0.05), (0, 1.04, 1.8), r=0.02, segs=1, hint="grille", name="radiator")
    p.box((0.7, 0.09, 0.08), (0, 1.3, 1.79), r=0.03, segs=1, role="trim", hint="trim", name="radiator cap")
    p.box((0.5, 0.42, 1.5), (0, 0.6, 0.9), r=0.06, segs=1, role="paint", name="engine")
    for s in (1, -1):
        for k in range(3): p.cyl(0.04, 0.06, "x", (s * 0.25, 0.62, 0.5 + k * 0.32), segs=8, hint="steel", name="engine bolt")
    p.box((1.0, 0.12, 0.14), (0, 0.36, 1.45), r=0.03, segs=1, hint="steel", name="front axle")
    p.box((0.66, 0.32, 0.22), (0, 0.6, 1.91), r=0.04, segs=2, hint="steel", name="front weight")
    p.prism([(-0.38, 0.7), (0.38, 0.7), (0.4, 1.3), (0.28, 1.46), (-0.28, 1.46), (-0.4, 1.3)], 0.42, at=(0, 0, -0.05), plane="xy", fil=0.08, r=0.05, role="paint", name="cowl")
    p.box((0.62, 0.5, 1.0), (0, 0.68, -0.65), r=0.06, segs=1, role="paint", name="transmission")
    p.cyl(0.11, 1.3, "x", (0, 0.72, RZ), segs=10, bevel=0.02, hint="steel", name="rear axle")
    p.tube((0.2, 1.3, 1.25), (0.2, 2.03, 1.25), 0.045, segs=8, hint="steel", name="exhaust")
    p.cyl(0.062, 0.08, "y", (0.2, 2.07, 1.25), segs=8, bevel=0.015, hint="rust", name="exhaust cap")
    p.cyl(0.055, 0.3, "y", (-0.18, 1.45, 1.35), segs=8, bevel=0.015, role="paint", name="air intake")
    p.tube((0, 1.32, 0.12), (0, 1.6, -0.12), 0.032, segs=6, hint="steel", name="steering column")
    p.tube((0, 0.95, -0.7), (0, 1.18, -0.85), 0.045, segs=6, hint="steel", name="seat stalk")
    p.box((0.5, 0.1, 0.42), (0, 1.22, -0.85), r=0.045, segs=2, hint="seat", name="seat")
    p.box((0.5, 0.32, 0.08), (0, 1.4, -1.07), r=0.035, segs=2, rot=(-0.25, 0, 0), hint="seat", name="seat back")
    p.box((1.0, 0.06, 0.7), (0, 0.82, -0.25), r=0.02, segs=1, hint="steel", name="platform")
    for s in (1, -1):
        p.arch(RZ, 0.72, 0.775, 0.835, s * 0.78, 0.44, a0=0.12, a1=PI - 0.12, name="fender")
        p.box((0.05, 0.52, 1.24), (s * 0.565, 1.14, RZ), r=0.02, segs=1, role="paint", name="fender side")
        p.box((0.07, 0.07, 0.82), (s * 0.36, 0.5, -1.045), r=0.02, segs=1, rot=(0.1, 0, 0), hint="steel", name="lower link")
        p.lamp((s * 0.4, 1.22, 1.56), 0.075, 1, name="headlamp")
    p.lamp((0.78, 1.4, -1.25), 0.05, -1, hint="taillamp", name="tail lamp")
    p.box((0.07, 0.07, 0.5), (0, 0.95, -1.12), r=0.02, segs=1, rot=(-0.3, 0, 0), hint="steel", name="top link")
    p.box((0.14, 0.07, 0.56), (0, 0.48, -1.1), r=0.02, segs=1, hint="steel", name="drawbar")
    p.box((0.26, 0.17, 0.15), (0, 0.62, -1.2), r=0.03, segs=1, role="trim", hint="trim", name="pto shield")
    p.box((0.26, 0.05, 0.26), (0.62, 0.5, 0.02), r=0.015, segs=1, hint="steel", name="step")
    p.tube((0.6, 0.5, 0.02), (0.5, 0.78, -0.05), 0.02, segs=5, hint="steel", name="step bracket")
    if cab:
        for x, z in ((0.56, 0.18), (-0.56, 0.18), (0.56, -1.28), (-0.56, -1.28)):
            p.tube((x, 1.28, z), (x, 2.42, z), 0.04, segs=6, role="trim", hint="trim", name="cab post")
        p.box((1.44, 0.16, 1.72), (0, 2.47, -0.55), r=0.07, segs=2, role="trim", hint="trim", name="cab roof")
        p.box((1.06, 0.9, 0.03), (0, 1.92, 0.18), r=0.01, segs=1, hint="glass", name="front glass")
        p.box((1.06, 0.8, 0.03), (0, 1.98, -1.28), r=0.01, segs=1, hint="glass", name="back glass")
        for s in (1, -1): p.box((0.03, 0.8, 1.38), (s * 0.56, 1.98, -0.55), r=0.01, segs=1, hint="glass", name="door glass")
        p.cyl(0.065, 0.12, "y", (0.4, 2.59, -0.2), segs=10, bevel=0.02, hint="amber", name="roof beacon")
    return p, {}


def trailer_body(C, livestock):
    p = Piece("body"); BL = 3.0 if livestock else 2.8; BW = 1.62; fl = 0.62; TZ = BL / 2 + 1.25
    p.box((BW, 0.1, BL), (0, fl - 0.05, 0), r=0.03, segs=1, hint="wood", name="bed floor")
    p.box((0.9, 0.14, BL + 0.2), (0, fl - 0.155, 0), r=0.03, segs=1, hint="steel", name="chassis")
    if not livestock:
        for s in (1, -1):
            for y in (fl + 0.09, fl + 0.27):
                p.box((0.06, 0.17, BL - 0.08), (s * (BW / 2 - 0.035), y, 0), r=0.02, segs=1, hint="wood", name="side plank")
        for z in (BL / 2 - 0.035, -BL / 2 + 0.035):
            for y in (fl + 0.09, fl + 0.27):
                p.box((BW - 0.08, 0.17, 0.06), (0, y, z), r=0.02, segs=1, hint="wood", name="end plank")
        for s in (1, -1):
            for z in (-BL / 2 + 0.035, 0, BL / 2 - 0.035):
                p.box((0.09, 0.44, 0.09), (s * (BW / 2 - 0.035), fl + 0.18, z), r=0.025, segs=1, role="paint", name="post")
    else:
        H = 1.55
        for s in (1, -1):
            for k in range(5):
                p.box((0.05, 0.15, BL - 0.1), (s * (BW / 2 - 0.02), fl + 0.15 + k * 0.29, 0), r=0.02, segs=1, hint="wood", name="slat")
            p.box((0.09, 0.09, BL + 0.04), (s * (BW / 2 - 0.02), fl + H, 0), r=0.03, segs=1, role="paint", name="top rail")
            for z in (-BL / 2, -BL / 6, BL / 6, BL / 2):
                p.box((0.08, H + 0.03, 0.08), (s * (BW / 2 - 0.02), fl + H / 2 - 0.015, z * 0.985), r=0.02, segs=1, role="paint", name="upright")
        p.box((BW - 0.04, H, 0.07), (0, fl + H / 2 - 0.03, BL / 2 - 0.02), r=0.03, segs=1, role="paint", name="front wall")
        p.box((BW - 0.08, H - 0.12, 0.08), (0, fl + H / 2 - 0.03, -BL / 2 - 0.04), r=0.03, segs=1, hint="wood", name="ramp")
        p.cyl(0.04, BW - 0.2, "x", (0, fl + 0.01, -BL / 2 - 0.06), segs=8, hint="steel", name="ramp hinge")
        p.box((BW - 0.14, 0.05, BL - 0.14), (0, fl + 0.02, 0), r=0.02, segs=1, hint="straw", name="straw")
    for s in (1, -1):
        p.arch(-0.15, 0.34, 0.39, 0.46, s * (BW / 2 + 0.165), 0.3, a0=0.2, a1=PI - 0.2, name="mudguard")
        p.lamp((s * (BW / 2 - 0.12), fl + 0.02, -BL / 2 - (0.075 if livestock else 0.06)), 0.05, -1, hint="taillamp", name="tail lamp")
        p.tube((s * 0.42, fl - 0.17, BL / 2 - 0.1), (0, 0.5, TZ - 0.1), 0.045, segs=6, role="paint", name="a-frame")
    p.cyl(0.07, 0.07, "y", (0, 0.5, TZ), segs=10, bevel=0.015, hint="steel", name="hitch eye")
    p.tube((0.12, 0.52, TZ - 0.5), (0.12, 0.06, TZ - 0.5), 0.028, segs=6, hint="steel", name="jack stand")
    p.box((0.12, 0.04, 0.12), (0.12, 0.04, TZ - 0.5), r=0.012, segs=1, hint="steel", name="jack foot")
    p.box((0.42, 0.13, 0.04), (0, fl - 0.12, -BL / 2 - 0.09), r=0.012, segs=1, hint="plate", name="number plate")
    return p, {}


# ------------------------------------------------------------------------------------------------ attachments
def frame_to(p, w, z):
    p.box((0.7, 0.5, 0.12), (0, 0.05, -0.06), r=0.04, segs=1, role="paint", name="headstock")
    p.box((w, 0.14, 0.14), (0, 0.0, z), r=0.04, segs=1, role="paint", name="main beam")
    for s in (1, -1): p.tube((s * 0.3, 0, -0.08), (s * w * 0.3, 0, z), 0.04, segs=6, role="paint", name="arm")


def tiller(C, w):
    p = Piece("body"); frame_to(p, w, -0.35)
    p.prism([(-1.15, -0.25), (-1.02, 0.12), (-0.78, 0.25), (-0.5, 0.25), (-0.36, 0.05), (-0.36, -0.15)], w - 0.06, fil=0.06, r=0.04, role="paint", name="hood")
    p.box((w - 0.08, 0.3, 0.05), (0, -0.3, -1.12), r=0.015, segs=1, rot=(0.3, 0, 0), hint="blade", name="trailing board")
    for s in (1, -1): p.box((0.05, 0.42, 0.8), (s * (w / 2 - 0.025), -0.25, -0.75), r=0.015, segs=1, hint="blade", name="side skid")
    p.box((0.3, 0.3, 0.3), (0, 0.33, -0.55), r=0.05, segs=1, role="trim", hint="trim", name="gearbox")
    rotor = Piece("rotor"); m = C["movers"][0]; n = round(m["len"] / 0.25)
    rotor.cyl(0.065, m["len"], "x", segs=8, hint="steel", name="rotor shaft")
    for i in range(n):
        x = -m["len"] / 2 + (i + 0.5) * (m["len"] / n); a = i * 1.3
        rotor.box((0.035, 0.06, m["r"] * 2 - 0.06), (x, 0, 0), r=0.012, segs=1, rot=(a, 0, 0), hint="blade", name="tine")
    return p, {"rotor": rotor}


def seeder(C):
    p = Piece("body"); w = 3.0; frame_to(p, w, -0.35)
    for x in (-1, 0, 1):
        p.prism([(-0.42, 0.25), (0.42, 0.25), (0.46, 0.95), (-0.46, 0.95)], 0.52, at=(x * 1.0, 0, -0.65), plane="xy", fil=0.05, r=0.035, role="paint", name="hopper")
        p.box((0.96, 0.06, 0.58), (x * 1.0, 0.96, -0.65), r=0.025, segs=1, role="trim", hint="trim", name="hopper lid")
        p.tube((x * 1.0, 0.27, -0.65), (x * 1.0, -0.25, -0.75), 0.045, segs=6, hint="rubber", name="chute")
    p.box((w, 0.1, 0.1), (0, -0.25, -0.75), r=0.03, segs=1, hint="steel", name="seed bar")
    for i in range(9): p.cyl(0.16, 0.035, "x", (-1.33 + i * 0.333, -0.32, -0.8), segs=12, bevel=0.01, hint="blade", name="disc opener")
    p.cyl(0.15, w - 0.1, "x", (0, -0.35, -1.13), segs=12, bevel=0.03, hint="steel", name="press roller")
    return p, {}


def waterer(C):
    p = Piece("body"); w = 3.0; frame_to(p, 1.2, -0.3)
    p.cyl(0.55, 1.5, "x", (0, 0.32, -0.95), segs=16, bevel=0.1, bsegs=2, hint="galv", name="tank")
    for x in (0.4, -0.4): p.torus(0.555, 0.035, "x", (x, 0.32, -0.95), segs=16, tsegs=5, role="paint", hint="body", name="tank band")
    p.cyl(0.12, 0.14, "y", (0, 0.9, -0.95), segs=10, bevel=0.03, role="trim", hint="trim", name="filler")
    p.tube((-w / 2 + 0.02, -0.25, -1.6), (w / 2 - 0.02, -0.25, -1.6), 0.045, segs=8, hint="galv", name="spray bar")
    p.tube((0, -0.15, -1.38), (0, -0.25, -1.6), 0.04, segs=6, hint="rubber", name="feed pipe")
    for i in range(7): p.cyl(0.032, 0.09, "y", (-1.35 + i * 0.45, -0.31, -1.6), r2=0.014, segs=8, hint="chrome", name="nozzle")
    for s in (1, -1): p.cyl(0.2, 0.13, "x", (s * 0.82, -0.3, -1.1), segs=12, bevel=0.03, hint="rubber", name="stand wheel")
    return p, {}


def harvester(C):
    p = Piece("body"); w = 3.0
    p.tube((0, 0, 0), (0.9, -0.05, -1.1), 0.07, segs=8, role="paint", name="drawbar")
    p.prism([(-3.0, -0.2), (-1.1, -0.2), (-1.1, 1.3), (-1.6, 1.75), (-3.0, 1.75)], 1.46, at=(0.75, 0, 0), fil=[0.1, 0.1, 0.1, 0.12, 0.12], r=0.08, role="paint", name="body")
    p.prism([(-1.5, -0.38), (-0.85, -0.38), (-0.95, -0.15), (-1.45, 0.35), (-1.6, 0.35), (-1.6, -0.3)], w, fil=0.04, r=0.04, role="paint", name="header")
    p.box((w, 0.05, 0.12), (0, -0.38, -0.82), r=0.015, segs=1, hint="blade", name="cutter bar")
    for s in (1, -1): p.tube((s * 1.42, 0.4, -1.4), (s * 1.42, 0.25, -0.75), 0.035, segs=6, hint="steel", name="reel arm")
    p.tube((1.5, 1.4, -2.0), (2.2, 1.75, -1.6), 0.13, segs=10, role="paint", name="chute")
    p.tube((2.2, 1.75, -1.6), (2.4, 1.6, -1.2), 0.12, segs=10, role="paint", name="chute")
    p.box((1.52, 0.07, 1.42), (0.75, 1.77, -2.3), r=0.03, segs=1, role="trim", hint="trim", name="hopper lid")
    for s in (1, -1): p.box((0.12, 0.12, 0.12), (0.75 + s * 0.82, -0.1, -2.2), r=0.02, segs=1, hint="steel", name="axle")
    m = C["movers"][0]; reel = Piece("reel")
    reel.cyl(0.055, m["len"], "x", segs=8, hint="steel", name="reel shaft")
    for i in range(6):
        a = i / 6 * 2 * PI
        reel.box((m["len"], 0.045, 0.11), (0, math.sin(a) * m["r"], math.cos(a) * m["r"]), r=0.015, segs=1, rot=(-a, 0, 0), hint="blade", name="reel bat")
        for x in (0.47, -0.47): reel.box((0.035, 0.035, m["r"]), (m["len"] * x, math.sin(a) * m["r"] / 2, math.cos(a) * m["r"] / 2), r=0.01, segs=1, rot=(-a, 0, 0), hint="steel", name="reel spoke")
    return p, {"reel": reel}


def mower(C):
    p = Piece("body"); w = 3.0; frame_to(p, 1.4, -0.3)
    p.prism([(-w / 2, -0.38), (w / 2, -0.38), (w / 2, -0.12), (w / 2 - 0.15, 0.03), (-w / 2 + 0.15, 0.03), (-w / 2, -0.12)], 1.1, at=(0, 0, -0.95), plane="xy", fil=0.08, r=0.06, role="paint", name="deck")
    p.box((w - 0.04, 0.1, 0.05), (0, -0.42, -0.4), r=0.02, segs=1, hint="rubber", name="skirt")
    p.box((0.52, 0.12, 0.32), (0, 0.06, -0.6), r=0.03, segs=1, role="trim", hint="trim", name="guard")
    p.cyl(0.1, w - 0.2, "x", (0, -0.4, -1.55), segs=10, bevel=0.02, hint="steel", name="roller")
    for i in range(3): p.cyl(0.21, 0.07, "y", (-1 + i, 0.04, -0.95), segs=12, bevel=0.025, role="trim", hint="trim", name="spindle cover")
    return p, {}


def log_grapple(C):
    p = Piece("body"); frame_to(p, 1.2, -0.25)
    p.box((0.2, 1.5, 0.2), (0, 0.7, -0.4), r=0.04, segs=1, role="paint", name="mast")
    p.box((0.17, 0.17, 1.6), (0, 1.45, -1.1), r=0.04, segs=1, rot=(-0.2, 0, 0), role="paint", name="boom")
    p.tube((0, 0.6, -0.45), (0, 1.25, -1.0), 0.055, segs=8, hint="chrome", name="ram")
    p.cyl(0.085, 0.16, "y", (0, 1.2, -1.85), segs=10, bevel=0.02, hint="steel", name="rotator")
    for s in (1, -1):
        p.tube((0, 1.1, -1.85), (s * 0.35, 0.7, -1.85), 0.045, segs=6, hint="steel", name="claw")
        p.tube((s * 0.35, 0.7, -1.85), (s * 0.2, 0.35, -1.85), 0.045, segs=6, hint="steel", name="claw")
        p.box((0.07, 0.6, 0.07), (s * 0.62, 0.25, -0.75), r=0.02, segs=1, role="paint", name="cradle stake")
    p.box((1.3, 0.08, 0.5), (0, -0.05, -0.75), r=0.02, segs=1, hint="steel", name="log cradle")
    return p, {}


def snow_plough(C):
    p = Piece("body"); w = 2.6
    p.box((0.6, 0.12, 0.5), (0, 0, 0.25), r=0.03, segs=1, hint="steel", name="push frame")
    for s in (1, -1): p.tube((s * 0.25, 0, 0.0), (s * 0.6, -0.1, 0.6), 0.045, segs=6, role="paint", name="push arm")
    p.prism([(0.7, -0.45), (0.95, -0.45), (0.82, -0.1), (0.72, 0.25), (0.6, 0.35), (0.56, 0.3), (0.68, 0.0)], w, rot=(0, 0.35, 0), fil=0.0, r=0.0, role="paint", name="blade")
    p.box((w - 0.06, 0.07, 0.05), (math.sin(0.35) * 0.92, -0.43, math.cos(0.35) * 0.92), r=0.015, segs=1, rot=(0, 0.35, 0), hint="blade", name="cutting edge")
    for s in (1, -1):
        x, z = s * w * 0.47 * math.cos(0.35), 0.8 - s * w * 0.47 * math.sin(0.35)
        p.tube((x, 0.2, z), (x, 1.0, z), 0.016, segs=5, hint="amber", name="marker rod")
    return p, {}


def rover(C):
    """Drive Kit's all-terrain rover (2026-12-10): a narrow tub between six big balloon wheels, each wheel on a vertical
    sliding pillar (the housings are on the body; the sliding leg is the `strut` mover, cloned onto every wheel by Drive
    Kit, so the legs follow the suspension exactly), flat fenders high enough for 0.4 m of bump travel, a roll cage with a
    panel roof, four seats, a rear rack, a dish mast and a camera mast."""
    p = Piece("body")
    WX, WZ = 1.02, (1.35, 0.0, -1.35)
    # the tub (sides 0.62 out), a sloped nose and tail, a steel skid plate under the nose
    p.prism([(-1.86, 0.8), (1.58, 0.8), (1.9, 0.98), (1.9, 1.16), (1.74, 1.29), (-1.78, 1.29), (-1.9, 1.18), (-1.9, 0.9)], 1.24,
            fil=[0.08, 0.1, 0.05, 0.05, 0.08, 0.08, 0.05, 0.08], r=0.05, segs=1, role="paint", name="tub")
    p.box((1.04, 0.08, 0.7), (0, 0.79, 1.45), r=0.03, segs=1, rot=(-0.5, 0, 0), hint="steel", name="skid plate")
    p.box((1.3, 0.12, 2.9), (0, 0.79, -0.15), r=0.03, segs=1, hint="dark", name="belly pan")
    p.box((1.12, 0.22, 0.18), (0, 0.98, 1.92), r=0.05, segs=2, hint="steel", name="front bumper")
    p.box((1.0, 0.18, 0.14), (0, 0.98, -1.92), r=0.04, segs=1, hint="steel", name="rear bumper")
    p.cyl(0.11, 0.34, "x", (0, 1.0, 2.04), segs=10, bevel=0.02, hint="dark", name="winch")
    for s in (1, -1):
        for z in WZ:
            # pillar housing above each wheel, bolted to the tub by a bracket; its top runs up into the fender
            p.cyl(0.075, 0.74, "y", (s * 0.72, 1.32, z), segs=7, bevel=0.015, hint="steel", name="pillar housing")
            p.box((0.2, 0.24, 0.2), (s * 0.66, 1.08, z), r=0.03, segs=1, hint="steel", name="pillar bracket")
            # a flat fender over the wheel, its lips turned down front and back
            p.prism([(-0.68, 1.5), (-0.52, 1.79), (0.52, 1.79), (0.68, 1.5), (0.57, 1.5), (0.44, 1.68), (-0.44, 1.68), (-0.57, 1.5)], 0.62,
                    at=(s * 1.0, 0, z), fil=0.03, r=0.025, segs=1, role="trim", name="fender")
        p.lamp((s * 0.42, 1.08, 1.92), 0.09, 1, name="headlamp")
        p.lamp((s * 0.48, 1.1, -1.92), 0.06, -1, hint="taillamp", name="tail lamp")
        # roll cage: a slanted front hoop, a rear hoop, side rails
        p.tube((s * 0.58, 1.25, 1.02), (s * 0.55, 2.45, 0.62), 0.045, segs=8, role="trim", name="cage post")
        p.tube((s * 0.58, 1.25, -1.58), (s * 0.58, 2.45, -1.46), 0.045, segs=8, role="trim", name="cage post")
        p.tube((s * 0.55, 2.43, 0.66), (s * 0.58, 2.43, -1.5), 0.045, segs=8, role="trim", name="cage rail")
        p.tube((s * 0.58, 1.7, 0.85), (s * 0.58, 1.7, -1.55), 0.035, segs=6, role="trim", name="side bar")
        # gold-foil boxes behind the rear seats
        p.box((0.34, 0.3, 0.36), (s * 0.38, 1.42, -1.5), r=0.03, segs=1, hint="amber", name="foil box")
    p.tube((0.56, 2.43, 0.64), (-0.56, 2.43, 0.64), 0.045, segs=8, role="trim", name="cage hoop")
    p.tube((0.6, 2.43, -1.48), (-0.6, 2.43, -1.48), 0.045, segs=8, role="trim", name="cage hoop")
    p.box((1.24, 0.05, 2.06), (0, 2.47, -0.42), r=0.02, segs=1, hint="dark", name="panel roof")
    # seats (driver on the left, +x), dash, steering column, rear bench
    for s in (1, -1): seatbox(p, s * 0.32, 0.48, 1.26, 0.25, back=0.5, hint="seat")
    seatbox(p, 0, 1.12, 1.3, -0.88, back=0.46, hint="seat")
    p.box((1.16, 0.32, 0.26), (0, 1.42, 0.92), r=0.06, segs=2, hint="dash", name="dash")
    p.tube((0.32, 1.5, 0.92), (0.32, 1.72, 0.76), 0.03, segs=6, hint="steel", name="steering column")
    # dish on a mast at the back right, a camera mast at the front left
    p.tube((-0.62, 1.25, -1.8), (-0.62, 2.72, -1.8), 0.035, segs=6, hint="steel", name="dish mast")
    p.cyl(0.3, 0.1, "z", (-0.62, 2.77, -1.72), segs=10, r2=0.12, bevel=0.02, rot=(-0.6, 0, 0), hint="chrome", name="dish")
    p.tube((0.62, 1.25, 1.05), (0.62, 2.62, 1.0), 0.03, segs=6, hint="steel", name="camera mast")
    p.box((0.2, 0.16, 0.24), (0.62, 2.68, 1.02), r=0.03, segs=1, hint="dark", name="camera")
    p.lamp((0.62, 2.68, 1.15), 0.05, 1, hint="glass", ring=False, name="camera lens")
    # rear rack
    p.box((1.0, 0.06, 0.04), (0, 1.62, -1.9), r=0.01, segs=1, hint="steel", name="rack rail")
    return p, {"strut": strut()}


def strut():
    """the sliding leg of one rover wheel, in the wheel centre's frame (left side, inboard = -x): a stub axle from the
    hub inward, then a leg straight up into the pillar housing on the body"""
    p = Piece("strut")
    p.box((0.34, 0.14, 0.16), (-0.2, 0, 0), r=0.04, segs=1, hint="steel", name="stub axle")
    p.cyl(0.05, 0.86, "y", (-0.3, 0.43, 0), segs=8, bevel=0.01, hint="chrome", name="pillar leg")
    p.ball(0.1, (-0.3, 0.02, 0), segs=8, rings=4, hint="steel", name="knuckle")
    return p


# ------------------------------------------------------------------------------------------------ H7: Farhaul's motorbike
def _mv(C, name): return next(m for m in C["movers"] if m["name"] == name)
def _wh(C, name): return next(w for w in C["wheels"] if w["name"] == name)


def motorbike(C):
    """H7 (2026-12-12, Farhaul): a near-future dual-sport trail bike, ~2.2 m long, two seats (rider + pillion). Moving
    parts: `fork` (the upper fork, bars, mask and headlamp) turns about the raked steering axis through the front axle
    (no fork offset, so the lower legs, which ride on the front wheel's pivot, stay on the hub); `fork_lower` (lower legs,
    front guard, brake) follows the front wheel's suspension and steering; `swingarm` pivots with the back wheel."""
    p = Piece("body")
    Fw, Rw = _wh(C, "wheel_f"), _wh(C, "wheel_r")
    fk, sa = _mv(C, "fork"), _mv(C, "swingarm")
    A, U = Fw["at"], fk["axis"]
    pt = lambda t, x=0.0: (x, A[1] + U[1] * t, A[2] + U[2] * t)
    trim = dict(role="trim", hint="trim")
    # frame: steering head, twin spars to the swingarm plates, a down tube and cradle under the engine, subframe rails
    p.tube(pt(0.616), pt(0.796), 0.045, segs=10, name="steering head", **trim)
    for s in (1, -1):
        p.tube((s * 0.04, 1.0, 0.39), (s * 0.13, 0.62, -0.17), 0.03, segs=6, name="frame spar", **trim)
        slab(p, (0.03, 0.22, 0.12), (s * 0.145, 0.52, sa["at"][2]), r=0.012, segs=1, name="swingarm plate", **trim)
        p.tube((s * 0.08, 0.62, -0.15), (s * 0.07, 0.84, -0.86), 0.016, segs=6, name="subframe rail", **trim)
    p.tube((0, 0.97, 0.43), (0, 0.3, 0.24), 0.032, segs=6, name="down tube", **trim)
    p.tube((0, 0.3, 0.24), (0, 0.24, -0.05), 0.03, segs=6, name="cradle", **trim)
    p.tube((0, 0.24, -0.05), (0, 0.47, -0.19), 0.03, segs=6, name="cradle", **trim)
    # the power unit: case, finned head, side cover, radiator, bash plate
    p.box((0.24, 0.3, 0.36), (0, 0.42, 0.04), r=0.05, segs=2, hint="dark", name="engine case")
    p.box((0.2, 0.24, 0.2), (0, 0.64, 0.1), r=0.04, segs=1, rot=(-0.3, 0, 0), hint="steel", name="cylinder")
    for k in range(3): slab(p, (0.26, 0.016, 0.22), (0, 0.585 + k * 0.05, 0.1 + k * 0.015), rot=(-0.3, 0, 0), hint="steel", name="cooling fin")
    p.cyl(0.1, 0.04, "x", (0.13, 0.42, 0.02), segs=12, bevel=0.012, name="side cover", **trim)
    p.box((0.3, 0.2, 0.05), (0, 0.66, 0.3), r=0.015, segs=1, hint="grille", name="radiator")
    p.box((0.18, 0.03, 0.3), (0, 0.24, 0.04), r=0.01, segs=1, hint="steel", name="bash plate")
    # bodywork: tank, wing shrouds with light strips, side panels, the seat, the tail with its lamp strip
    p.prism([(0.36, 1.0), (0.05, 0.95), (0.02, 0.74), (0.3, 0.74), (0.4, 0.86)], 0.3, fil=0.05, r=0.04, role="paint", name="tank")
    for s in (1, -1):
        p.prism([(0.44, 0.95), (0.1, 0.93), (0.02, 0.66), (0.2, 0.56), (0.44, 0.7)], 0.04, at=(s * 0.165, 0, 0), fil=0.0, r=0.0, segs=1, role="paint", name="shroud")
        slab(p, (0.02, 0.025, 0.28), (s * 0.19, 0.86, 0.25), r=0.005, segs=1, hint="light", name="light strip")
        p.prism([(-0.05, 0.86), (-0.6, 0.86), (-0.42, 0.6), (-0.08, 0.64)], 0.03, at=(s * 0.12, 0, 0), fil=0.03, r=0.01, segs=1, role="paint", name="side panel")
    p.prism([(0.12, 0.93), (0.0, 0.905), (-0.45, 0.9), (-0.84, 0.94), (-0.88, 0.88), (-0.45, 0.83), (0.08, 0.85)], 0.27, fil=0.03, r=0.04, hint="seat", name="seat")
    p.prism([(-0.5, 0.86), (-1.06, 0.93), (-1.08, 0.88), (-0.6, 0.76)], 0.2, fil=0.02, r=0.03, role="paint", name="tail")
    p.box((0.14, 0.035, 0.03), (0, 0.895, -1.07), r=0.01, segs=1, hint="taillamp", name="tail lamp")
    p.cyl(0.022, 0.03, "z", (0, 0.895, -1.075), segs=10, bevel=0.006, hint="taillamp", name="tail lens")
    # the tail rack (the cargo spot) on four short posts
    slab(p, (0.24, 0.025, 0.26), (0, 0.95, -0.88), r=0.01, segs=1, hint="steel", name="tail rack")
    for s in (1, -1):
        for z in (-0.79, -0.97): p.tube((s * 0.09, 0.86, z), (s * 0.09, 0.95, z), 0.012, segs=5, hint="steel", name="rack post")
        p.tube((s * 0.148, 0.86, -0.55), (s * 0.148, 0.9, -0.75), 0.014, segs=5, hint="steel", name="grab handle")
    # exhaust down the right side (-x), up into a matte can under the tail
    p.tube((-0.07, 0.66, 0.2), (-0.15, 0.4, 0.12), 0.025, segs=6, hint="steel", name="header")
    p.tube((-0.15, 0.4, 0.12), (-0.17, 0.42, -0.3), 0.025, segs=6, hint="steel", name="header")
    p.tube((-0.17, 0.42, -0.3), (-0.19, 0.66, -0.55), 0.025, segs=6, hint="steel", name="header")
    p.tube((-0.19, 0.66, -0.5), (-0.19, 0.78, -0.92), 0.058, segs=10, hint="dark", name="silencer")
    # footpegs (rider low, pillion higher on brackets), the rear shock, a folded side stand
    for s in (1, -1):
        p.box((0.1, 0.03, 0.06), (s * 0.2, 0.34, -0.06), r=0.01, segs=1, hint="steel", name="footpeg")
        p.tube((s * 0.1, 0.36, -0.1), (s * 0.16, 0.34, -0.07), 0.015, segs=5, hint="steel", name="peg bracket")
        p.box((0.09, 0.03, 0.05), (s * 0.21, 0.5, -0.5), r=0.01, segs=1, hint="steel", name="pillion peg")
        p.tube((s * 0.08, 0.68, -0.48), (s * 0.17, 0.5, -0.5), 0.015, segs=5, hint="steel", name="peg bracket")
    p.tube((0, 0.8, -0.22), (0, 0.47, -0.4), 0.022, segs=6, hint="chrome", name="shock rod")
    p.tube((0, 0.84, -0.2), (0, 0.66, -0.3), 0.042, segs=8, hint="amber", name="shock spring")
    p.tube((0.12, 0.3, -0.12), (0.15, 0.27, -0.42), 0.014, segs=5, hint="steel", name="side stand")
    H = fk["at"]
    loc = lambda q: (q[0] - H[0], q[1] - H[1], q[2] - H[2])
    R = math.atan2(-U[2], U[1])                      # the rake (radians)
    n = (0.0, math.sin(R), math.cos(R))              # forward, square to the fork
    def at(t, fwd=0.0, x=0.0, up=0.0):
        q = pt(t + up, x); return (q[0], q[1] + n[1] * fwd, q[2] + n[2] * fwd)
    f = Piece("fork")
    for s in (1, -1):
        f.tube(loc(pt(0.36, s * 0.095)), loc(pt(0.8, s * 0.095)), 0.024, segs=8, hint="chrome", name="stanchion")
        f.tube(loc(pt(0.82, s * 0.04)), loc((s * 0.04, 1.14, 0.333)), 0.018, segs=6, hint="steel", name="bar riser")
        f.cyl(0.021, 0.12, "x", loc((s * 0.35, 1.14, 0.33)), segs=8, bevel=0.008, hint="rubber", name="grip")
        f.tube(loc((s * 0.4, 1.14, 0.33)), loc((s * 0.4, 1.15, 0.38)), 0.012, segs=5, hint="steel", name="guard arm")
        f.box((0.1, 0.07, 0.12), loc((s * 0.38, 1.15, 0.41)), r=0.03, segs=1, name="hand guard", **trim)
        f.tube(loc((s * 0.26, 1.14, 0.33)), loc((s * 0.3, 1.32, 0.31)), 0.01, segs=5, hint="steel", name="mirror stalk")
        f.box((0.11, 0.065, 0.03), loc((s * 0.31, 1.335, 0.31)), r=0.012, segs=1, hint="dark", name="mirror")
    f.tube(loc((0.405, 1.14, 0.33)), loc((-0.405, 1.14, 0.33)), 0.015, segs=6, hint="steel", name="handlebar")
    f.box((0.27, 0.045, 0.1), loc(pt(0.59)), r=0.015, segs=1, rot=(-R, 0, 0), name="bottom clamp", **trim)
    f.box((0.27, 0.04, 0.09), loc(pt(0.82)), r=0.015, segs=1, rot=(-R, 0, 0), name="top clamp", **trim)
    slab(f, (0.15, 0.09, 0.03), loc(at(0.86, 0.075)), r=0.012, segs=1, rot=(-R, 0, 0), hint="dash", name="display")
    f.box((0.26, 0.3, 0.06), loc(at(0.6, 0.05)), r=0.03, segs=2, rot=(-R, 0, 0), role="paint", name="headlamp mask")
    f.box((0.16, 0.07, 0.04), loc(at(0.64, 0.09)), r=0.015, segs=1, rot=(-R, 0, 0), hint="lamp", name="headlamp")
    slab(f, (0.2, 0.025, 0.02), loc(at(0.52, 0.085)), r=0.008, segs=1, rot=(-R, 0, 0), hint="light", name="light strip")
    lo = Piece("fork lower")
    L = lambda t, x=0.0: (x, U[1] * t, U[2] * t)
    for s in (1, -1): lo.tube(L(-0.05, s * 0.095), L(0.4, s * 0.095), 0.036, segs=8, name="lower leg", **trim)
    lo.cyl(0.022, 0.24, "x", (0, 0, 0), segs=8, bevel=0.006, hint="steel", name="front axle")
    lo.arch(0, 0, 0.385, 0.41, 0, 0.13, a0=0.3, a1=2.0, role="paint", hint="body", name="front guard", segs=10)
    lo.box((0.22, 0.04, 0.06), (0, 0.36, -0.15), r=0.012, segs=1, hint="steel", name="guard bracket")
    lo.box((0.04, 0.11, 0.08), (0.075, 0.07, -0.1), r=0.015, segs=1, hint="steel", name="brake caliper")
    sw = Piece("swingarm")
    P_ = sa["at"]; ra = (0, Rw["at"][1] - P_[1], Rw["at"][2] - P_[2])
    for s in (1, -1): sw.tube((s * 0.1, 0, -0.02), (s * 0.1, ra[1], ra[2] - 0.03), 0.028, segs=6, name="swingarm", **trim)
    sw.tube((0.1, -0.04, -0.14), (-0.1, -0.04, -0.14), 0.022, segs=6, name="swingarm brace", **trim)
    sw.cyl(0.035, 0.32, "x", (0, 0, 0), segs=10, bevel=0.008, hint="steel", name="pivot")
    sw.cyl(0.022, 0.27, "x", ra, segs=8, bevel=0.006, hint="steel", name="rear axle")
    sw.box((0.2, 0.05, 0.06), (0, -0.035, -0.22), r=0.012, segs=1, hint="steel", name="shock link")
    sw.arch(ra[2], ra[1], 0.375, 0.395, 0, 0.16, a0=1.2, a1=2.1, role="paint", hint="body", name="hugger", segs=6)
    slab(sw, (0.02, 0.1, 0.5), (0.135, -0.075, -0.27), r=0.008, segs=1, rot=(-0.276, 0, 0), hint="dark", name="belt cover")
    return p, {"fork": f, "fork_lower": lo, "swingarm": sw}


# ------------------------------------------------------------------------------------------------ H7: module marks
# A mark is an optional part a game shows when a module is fitted (Farhaul §6.3): built in MODEL space (bake + scene
# transform = identity); `on` (contract marks[name].on) hangs it on a moving part instead of the frame (the bike's drone
# rides on the fork). Each mark is its own mesh, hidden until kit.js setMarks(model, [...]) shows it.
def _drone(p, c, s=1.0, pad=None, hint="dark"):
    """a small four-rotor repair drone sitting on a pad: body, four arms, four rotor rings, a light"""
    x, y, z = c
    if pad: slab(p, pad[0], pad[1], hint="dark", name="drone pad")
    p.box((0.13 * s, 0.05 * s, 0.13 * s), (x, y, z), r=0.02 * s, segs=1, role="trim", hint="trim", name="drone body")
    slab(p, (0.06 * s, 0.02 * s, 0.03 * s), (x, y + 0.026 * s, z + 0.03 * s), r=0.006, segs=1, hint="light", name="drone light")
    for dx in (1, -1):
        for dz in (1, -1):
            tip = (x + dx * 0.1 * s, y + 0.01 * s, z + dz * 0.1 * s)
            p.tube((x + dx * 0.03 * s, y, z + dz * 0.03 * s), (x + dx * 0.085 * s, y + 0.008 * s, z + dz * 0.085 * s), 0.01 * s, segs=5, hint="steel", name="drone arm")
            p.cyl(0.05 * s, 0.014 * s, "y", tip, segs=10, bevel=0.003, hint=hint, name="rotor")
    for dx in (1, -1): p.box((0.015 * s, 0.03 * s, 0.1 * s), (x + dx * 0.04 * s, y - 0.035 * s, z), r=0.004, segs=1, hint="steel", name="drone skid")


def marks_motorbike(C):
    rack = Piece("rack")
    for s in (1, -1):
        rack.box((0.11, 0.3, 0.42), (s * 0.31, 0.68, -0.75), r=0.03, segs=2, role="trim", hint="trim", name="pannier")
        slab(rack, (0.02, 0.03, 0.3), (s * 0.366, 0.74, -0.75), r=0.006, segs=1, hint="light", name="pannier light")
        rack.tube((s * 0.13, 0.62, -0.5), (s * 0.265, 0.62, -0.95), 0.013, segs=5, hint="steel", name="pannier frame")
        rack.tube((s * 0.265, 0.62, -0.95), (s * 0.265, 0.86, -0.95), 0.013, segs=5, hint="steel", name="pannier frame")
        rack.tube((s * 0.08, 0.84, -0.72), (s * 0.27, 0.8, -0.72), 0.013, segs=5, hint="steel", name="pannier frame")
    plate = Piece("plating")
    plate.box((0.26, 0.04, 0.5), (0, 0.2, 0.04), r=0.015, segs=1, rot=(0.08, 0, 0), hint="steel", name="skid plate")
    for s in (1, -1):
        slab(plate, (0.025, 0.18, 0.26), (s * 0.205, 0.74, 0.24), r=0.008, segs=1, hint="steel", name="shroud armour")
        for z in (0.14, 0.34): plate.cyl(0.012, 0.012, "x", (s * 0.219, 0.74, z), segs=6, hint="chrome", name="rivet", caps=True)
    drone = Piece("drone")
    _drone(drone, (0, 1.13, 0.54), 1.0, pad=((0.24, 0.025, 0.18), (0, 1.09, 0.54)))
    drone.box((0.04, 0.05, 0.04), (0, 1.07, 0.49), r=0.01, segs=1, hint="steel", name="pad post")
    eng = Piece("engine")
    eng.cyl(0.06, 0.2, "z", (0.17, 0.58, -0.25), segs=10, bevel=0.015, hint="dark", name="intake pod")
    eng.torus(0.061, 0.01, "z", (0.17, 0.58, -0.17), segs=12, tsegs=4, hint="amber", name="pod ring")
    slab(eng, (0.08, 0.02, 0.3), (-0.19, 0.785, -0.7), r=0.008, segs=1, rot=(0.279, 0, 0), hint="steel", name="heat shield")
    return {"rack": rack, "plating": plate, "drone": drone, "engine": eng}


def marks_bicycle(C):
    rack = Piece("rack")
    slab(rack, (0.16, 0.02, 0.34), (0, 0.84, -0.58), r=0.006, segs=1, hint="steel", name="rack plate")
    for s in (1, -1):
        rack.tube((s * 0.06, 0.36, -0.53), (s * 0.07, 0.835, -0.66), 0.01, segs=5, hint="steel", name="rack strut")
        rack.tube((s * 0.03, 0.835, -0.42), (s * 0.02, 0.86, -0.25), 0.01, segs=5, hint="steel", name="rack stay")
    rack.box((0.28, 0.2, 0.34), (0, 0.945, -0.6), r=0.03, segs=2, role="trim", hint="trim", name="cargo box")
    slab(rack, (0.2, 0.02, 0.025), (0, 0.95, -0.775), r=0.006, segs=1, hint="light", name="box light")
    return {"rack": rack}


def marks_jeep(C):
    rack = Piece("rack")
    for s in (1, -1):
        rack.tube((s * 0.62, 1.97, -1.5), (s * 0.62, 1.97, 0.2), 0.02, segs=6, hint="steel", name="roof rail")
        for z in (-1.4, 0.1): rack.box((0.04, 0.14, 0.06), (s * 0.62, 1.9, z), r=0.01, segs=1, hint="steel", name="rail foot")
    for z in (-1.5, -0.65, 0.2): rack.tube((0.62, 1.97, z), (-0.62, 1.97, z), 0.018, segs=6, hint="steel", name="cross bar")
    rack.box((0.5, 0.3, 0.42), (0.25, 2.13, -0.9), r=0.03, segs=1, role="trim", hint="trim", name="crate")
    rack.box((0.46, 0.26, 0.4), (-0.3, 2.11, -0.35), r=0.03, segs=1, hint="steel", name="crate")
    plate = Piece("plating")
    for s in (1, -1):
        slab(plate, (0.03, 0.3, 0.6), (s * 0.765, 0.72, -0.2), r=0.01, segs=1, hint="steel", name="door plate")
        plate.tube((s * 0.56, 0.48, 1.935), (s * 0.56, 1.0, 1.93), 0.03, segs=6, hint="steel", name="bull bar")
    plate.tube((0.56, 1.0, 1.93), (-0.56, 1.0, 1.93), 0.03, segs=6, hint="steel", name="bull bar")
    plate.tube((0.56, 0.74, 1.94), (-0.56, 0.74, 1.94), 0.026, segs=6, hint="steel", name="bull bar")
    plate.box((1.0, 0.03, 0.6), (0, 0.33, 1.5), r=0.01, segs=1, hint="steel", name="skid plate")
    mast = Piece("mast")
    mast.tube((0.83, 0.85, -1.72), (0.83, 2.42, -1.72), 0.035, segs=8, hint="steel", name="mast")
    for y in (1.2, 1.6): mast.box((0.14, 0.04, 0.05), (0.77, y, -1.72), r=0.01, segs=1, hint="steel", name="mast bracket")
    mast.tube((0.83, 2.4, -1.72), (0.7, 2.46, -1.72), 0.025, segs=6, hint="steel", name="mast arm")
    mast.cyl(0.12, 0.05, "y", (0.7, 2.49, -1.72), segs=12, bevel=0.01, role="trim", hint="trim", name="scanner ring")
    mast.ball(0.07, (0.7, 2.54, -1.72), scale=(1, 0.8, 1), segs=10, rings=5, hint="light", name="scanner dome")
    drone = Piece("drone")
    _drone(drone, (-0.3, 1.15, 1.25), 1.3, pad=((0.4, 0.03, 0.34), (-0.3, 1.085, 1.25)))
    eng = Piece("engine")
    eng.box((0.3, 0.08, 0.44), (0.28, 1.1, 1.0), r=0.025, segs=1, hint="dark", name="hood scoop")
    slab(eng, (0.22, 0.02, 0.03), (0.28, 1.12, 1.225), r=0.006, segs=1, hint="light", name="scoop light")
    eng.tube((0.8, 0.9, 1.0), (0.82, 1.55, 0.62), 0.045, segs=8, hint="dark", name="snorkel")
    eng.box((0.1, 0.08, 0.14), (0.82, 1.6, 0.64), r=0.02, segs=1, hint="dark", name="snorkel head")
    return {"rack": rack, "plating": plate, "mast": mast, "drone": drone, "engine": eng}


def marks_boxtruck(C):
    rack = Piece("rack")
    for s in (1, -1):
        rack.tube((s * 0.9, 2.62, 1.75), (s * 0.9, 2.62, 2.75), 0.022, segs=6, hint="steel", name="roof rail")
        for z in (1.8, 2.7): rack.box((0.05, 0.14, 0.05), (s * 0.9, 2.55, z), r=0.01, segs=1, hint="steel", name="rail foot")
    for z in (1.78, 2.25, 2.72): rack.tube((0.9, 2.62, z), (-0.9, 2.62, z), 0.02, segs=6, hint="steel", name="cross bar")
    rack.box((0.6, 0.32, 0.5), (0.35, 2.79, 2.2), r=0.03, segs=1, role="trim", hint="trim", name="crate")
    rack.box((0.5, 0.28, 0.45), (-0.4, 2.77, 2.1), r=0.03, segs=1, hint="steel", name="crate")
    plate = Piece("plating")
    for s in (1, -1):
        slab(plate, (0.03, 0.28, 1.2), (s * 1.14, 1.28, 2.6), r=0.01, segs=1, hint="steel", name="cab plate")
        plate.tube((s * 0.55, 0.62, 3.72), (s * 0.55, 1.3, 3.72), 0.035, segs=6, hint="steel", name="front guard")
        for z in (2.2, 3.0): plate.cyl(0.014, 0.012, "x", (s * 1.156, 1.28, z), segs=6, hint="chrome", name="rivet")
    plate.tube((0.55, 1.3, 3.72), (-0.55, 1.3, 3.72), 0.035, segs=6, hint="steel", name="front guard")
    plate.tube((0.55, 0.88, 3.72), (-0.55, 0.88, 3.72), 0.03, segs=6, hint="steel", name="front guard")
    mast = Piece("mast")
    mast.box((0.3, 0.04, 0.3), (-0.85, 3.235, 1.2), r=0.01, segs=1, hint="steel", name="mast base")
    mast.tube((-0.85, 3.24, 1.2), (-0.85, 4.12, 1.2), 0.045, segs=8, hint="steel", name="mast")
    mast.cyl(0.18, 0.06, "y", (-0.85, 4.15, 1.2), segs=14, bevel=0.012, role="trim", hint="trim", name="scanner ring")
    mast.ball(0.09, (-0.85, 4.21, 1.2), scale=(1, 0.8, 1), segs=10, rings=5, hint="light", name="scanner dome")
    drone = Piece("drone")
    slab(drone, (0.05, 0.02, 0.6), (0.33, 3.265, -2.9), r=0.006, segs=1, hint="light", name="pad light")
    slab(drone, (0.05, 0.02, 0.6), (-0.33, 3.265, -2.9), r=0.006, segs=1, hint="light", name="pad light")
    _drone(drone, (0, 3.33, -2.9), 1.7, pad=((0.72, 0.04, 0.72), (0, 3.24, -2.9)))
    eng = Piece("engine")
    for s in (1, -1):
        eng.tube((s * 1.24, 0.9, 1.66), (s * 1.24, 3.05, 1.66), 0.06, segs=10, hint="steel", name="exhaust stack")
        eng.cyl(0.07, 0.08, "y", (s * 1.24, 3.07, 1.66), segs=10, bevel=0.015, hint="dark", name="stack cap")
        for y in (1.3, 2.2): eng.box((0.14, 0.05, 0.05), (s * 1.16, y, 1.66), r=0.01, segs=1, hint="steel", name="stack bracket")
    return {"rack": rack, "plating": plate, "mast": mast, "drone": drone, "engine": eng}


MARKS = {"motorbike": marks_motorbike, "bicycle_frontier": marks_bicycle, "jeep_frontier": marks_jeep, "boxtruck_frontier": marks_boxtruck}
# wheel looks per model (the wheel's size and kind stay the contract's)
WHEEL_STYLE = {"bicycle_frontier": "frontier", "jeep_frontier": "frontier", "boxtruck_frontier": "frontier", "motorbike": "frontier"}


BUILD = {
    "rover": rover, "motorbike": motorbike,
    "bicycle_frontier": lambda C: bicycle(C, True), "jeep_frontier": lambda C: jeep(C, True), "boxtruck_frontier": lambda C: boxtruck(C, True),
    "bicycle": bicycle, "hatchback": hatchback, "pickup": pickup, "jeep": jeep, "boxtruck": boxtruck,
    "tractor_red": lambda C: tractor(C, False), "tractor_cab": lambda C: tractor(C, True),
    "trailer": lambda C: trailer_body(C, False), "livestock_trailer": lambda C: trailer_body(C, True),
    "tiller": lambda C: tiller(C, 3.0), "wide_tiller": lambda C: tiller(C, 5.0), "seeder": seeder, "waterer": waterer,
    "harvester": harvester, "mower": mower, "log_grapple": log_grapple, "snow_plough": snow_plough,
}


# ------------------------------------------------------------------------------------------------ wheels + steering wheel
def wheel(kind, r, w, style=None):
    """one wheel at the origin, axle along x, the outer face +x; style "frontier" = H7's near-future look (composite
    three-spoke bicycle wheels, trim-coloured rims with dark hub caps)"""
    from vk_lib import fillet
    p = Piece("wheel")
    fx = style == "frontier"
    if kind == "gun":   # Crownmarch R9: the field gun's disc wheel (tools/blender/vk_r9.py)
        import vk_r9
        return vk_r9.gun_wheel(r, w)
    if kind == "cart":
        # Crownmarch R5: a wooden cart wheel — an iron tyre on a felloe, ten spokes, a big hub
        p.lathe([(r - 0.05, -w / 2), (r, -w / 2 + 0.01), (r, w / 2 - 0.01), (r - 0.05, w / 2)], "x", (0, 0, 0), segs=20, hint="steel", name="iron tyre")
        p.lathe([(r - 0.13, -w * 0.4), (r - 0.05, -w * 0.4), (r - 0.05, w * 0.4), (r - 0.13, w * 0.4)], "x", (0, 0, 0), segs=20, hint="wood", name="felloe")
        for i in range(10):
            a = i / 10 * 2 * PI
            p.tube((0, math.sin(a) * 0.09, math.cos(a) * 0.09), (0, math.sin(a) * (r - 0.11), math.cos(a) * (r - 0.11)), 0.022, segs=5, hint="wood", name="spoke")
        p.cyl(0.11, w + 0.08, "x", segs=10, bevel=0.02, hint="wood", name="hub")
        p.cyl(0.05, w + 0.16, "x", segs=8, bevel=0.01, hint="steel", name="axle cap")
        return p
    if kind == "moto":
        # H7 motorbike: a knobbly trail tyre (two staggered rows of plain lug boxes), a disc-covered rim, a brake rotor
        ri = r - 0.09
        sec = fillet([(ri, -w / 2), (r - 0.022, -w / 2 - 0.006), (r - 0.022, w / 2 + 0.006), (ri, w / 2)], [0, w * 0.4, w * 0.4, 0], 2)
        p.lathe(sec, "x", (0, 0, 0), segs=20, hint="tread", name="tyre")
        n = 18
        for i in range(n):
            for row, sd in ((0, 1), (1, -1)):
                a = (i + 0.5 * row) / n * 2 * PI - PI / 2
                plainbox(p, (w * 0.42, 0.03, 0.05), (sd * w * 0.22, math.sin(a) * (r - 0.015), math.cos(a) * (r - 0.015)), (PI / 2 - a, 0, 0), hint="rubber", name="knob")
        p.cyl(ri + 0.012, w * 0.7, "x", segs=16, bevel=0.01, role="trim", hint="rim", name="rim")
        p.cyl(ri - 0.02, w * 0.74, "x", segs=14, bevel=0.012, hint="dark", name="wheel cover")
        p.cyl(0.05, w + 0.06, "x", segs=10, bevel=0.01, hint="steel", name="hub")
        p.cyl(0.12, 0.008, "x", (w * 0.37 + 0.012, 0, 0), segs=14, bevel=0.0, hint="chrome", name="brake disc")
        return p
    if kind == "bike" and fx:
        p.torus(r - 0.027, 0.026, "x", segs=18, tsegs=6, hint="rubber", name="tyre")
        p.torus(r - 0.058, 0.014, "x", segs=20, tsegs=4, role="trim", hint="rim", name="rim")
        for i in range(3):
            a = i / 3 * 2 * PI
            p.box((0.024, r - 0.08, 0.045), (0, math.sin(a) * (r - 0.03) / 2 + 0.0, math.cos(a) * (r - 0.03) / 2), r=0.008, segs=1, rot=(PI / 2 - a, 0, 0), hint="dark", name="composite spoke")
        p.cyl(0.035, 0.1, "x", segs=10, bevel=0.01, hint="steel", name="hub")
        return p
    if kind == "bike":
        p.torus(r - 0.027, 0.026, "x", segs=18, tsegs=6, hint="rubber", name="tyre")
        p.torus(r - 0.058, 0.012, "x", segs=20, tsegs=4, hint="chrome", name="rim")
        for i in range(8):
            a = i / 8 * 2 * PI
            p.tube((0.012 * (1 if i % 2 else -1), math.sin(a) * 0.03, math.cos(a) * 0.03), (0, math.sin(a) * (r - 0.06), math.cos(a) * (r - 0.06)), 0.008, segs=4, hint="chrome", name="spoke")
        p.cyl(0.03, 0.1, "x", segs=8, bevel=0.01, hint="chrome", name="hub")
        return p
    if kind == "balloon":
        # Drive Kit's rover: a fat, soft, round-shouldered tyre with deep chevron lugs, a small dished rim
        ri = r * 0.5
        sec = fillet([(ri, -w / 2), (r - 0.04, -w / 2 - 0.02), (r - 0.04, w / 2 + 0.02), (ri, w / 2)], [0, 0.16, 0.16, 0], 2)
        p.lathe(sec, "x", (0, 0, 0), segs=14, hint="tread", name="tyre")
        for i in range(10):
            a = i / 10 * 2 * PI - PI / 2
            for sd in (1, -1):
                aa = a + sd * 0.1
                plainbox(p, (w * 0.46, 0.06, 0.12), (sd * w * 0.2, math.sin(aa) * (r - 0.035), math.cos(aa) * (r - 0.035)),
                         (PI / 2 - aa, 0, 0), hint="rubber", name="lug")
        p.cyl(ri + 0.015, w * 0.8, "x", segs=10, bevel=0.03, role="trim", hint="rim", name="rim")
        p.cyl(ri * 0.4, 0.05, "x", (w * 0.4 - 0.005, 0, 0), r2=ri * 0.26, segs=8, bevel=0.01, hint="chrome", name="hub cap")
        return p
    tr = kind == "tractor_rear"; dual = kind == "truck_dual"
    ri = r * (0.66 if tr else 0.6 if kind == "tractor_front" else 0.62)
    def tyre(dx, tw):
        rr = min(0.3 * tw, 0.3 * (r - ri))
        ro = r - 0.045 if tr else r          # tractor lugs stand proud of the tyre and reach r
        sec = fillet([(ri, -tw / 2), (ro, -tw / 2), (ro, tw / 2), (ri, tw / 2)], [0, rr, rr, 0], 2)
        p.lathe(sec, "x", (dx, 0, 0), segs=18 if tr else 14, hint="tread", name="tyre")
        if tr:
            for i in range(14):
                a = i / 14 * 2 * PI - PI / 2
                for sd in (1, -1):
                    p.box((tw * 0.42, 0.075, 0.13), (dx + sd * tw * 0.22, math.sin(a + sd * 0.1) * (r - 0.04), math.cos(a + sd * 0.1) * (r - 0.04)),
                          r=0.0, segs=1, rot=(PI / 2 - (a + sd * 0.1), 0, sd * 0.0), hint="rubber", name="lug")
    if dual: tyre(w * 0.26, w * 0.46); tyre(-w * 0.26, w * 0.46)
    else: tyre(0, w)
    span = w * (0.95 if dual else 0.82)
    trim = "trim" if kind in ("tractor_rear", "tractor_front") or fx else None
    p.cyl(ri + 0.015, span, "x", segs=14, bevel=min(0.03, ri * 0.15), role=trim, hint="rim", name="rim")
    if tr:
        p.cyl(ri * 0.36, span + 0.05, "x", (0.0, 0, 0), segs=10, bevel=0.02, hint="steel", name="hub")
    else:
        p.cyl(ri * 0.34, 0.04, "x", (span / 2 - 0.005, 0, 0), r2=ri * 0.22, segs=10 if not fx else 6, bevel=0.01, hint="dark" if fx else "chrome", name="hub cap")
    return p


def plainbox(p, size, at, rot, hint="rubber", name="box"):
    """a plain six-sided box (12 triangles): tread lugs, where a rounded box would cost ~50"""
    import bmesh
    from vk_lib import _xf
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0); _xf(bm, at, rot, size)
    return p.add(bm, None, hint, name)


def steering(R):
    p = Piece("steering")
    p.torus(R, 0.026, "y", segs=16, tsegs=5, hint="rubber", name="steering wheel")
    p.box((R * 2, 0.025, 0.035), (0, 0, 0), r=0.008, segs=1, hint="chrome", name="spoke")
    p.cyl(0.045, 0.06, "y", segs=8, bevel=0.012, hint="chrome", name="hub")
    return p


# ------------------------------------------------------------------------------------------------ T6 (2026-12-16)
import bmesh
from mathutils import Vector


# Round 5 for the tools overhaul: three townsfolk cars (Larkfield V4: sedan, station wagon with wood panels, mail van)
# and four craft without wheels (rowboat, canoe, log raft, sled — Larkfield's lake, regatta and winter). Same route:
# chunky closed parts sunk into each other, Codex paint sheet, projection bake, the shared atlas.
def _car_side(p, s, zf, zr, yc, r_in, r_out, x, mirror_at):
    for zc in (zf, zr): p.arch(zc, yc, r_in, r_out, s * x, 0.08, name="wheel arch")
    mirror(p, s, *mirror_at)


def sedan(C):
    """a rounded 1960s-70s four-door sedan: three boxes (hood, cabin, boot), round twin-ring headlamps, chrome trim"""
    p = Piece("body"); W = 1.7
    p.prism([(-2.2, 0.3), (2.2, 0.3), (2.22, 0.76), (1.95, 0.9), (-1.98, 0.93), (-2.22, 0.66)], W, fil=[0.14, 0.16, 0.2, 0.2, 0.2, 0.14], r=0.1, role="paint", name="body")
    p.prism([(-1.36, 0.86), (1.12, 0.86), (0.44, 1.48), (-0.8, 1.48)], W - 0.18, fil=[0, 0, 0.16, 0.16], r=0.08, role="trim", hint="trim", name="cabin")
    sidewin(p, [(-1.2, 0.96), (0.98, 0.96), (0.46, 1.35), (-0.75, 1.35)], W - 0.155)
    for z in (-0.13,):
        for s in (1, -1): p.box((0.07, 0.44, 0.09), (s * 0.775, 1.17, z), r=0.02, segs=1, role="trim", hint="trim", name="door pillar")
    pane_on(p, (1.12, 0.86), (0.44, 1.48), 0.1, 0.88, 1.36)
    pane_on(p, (-1.36, 0.86), (-0.8, 1.48), 0.1, 0.86, 1.3, name="rear window")
    p.box((0.86, 0.22, 0.07), (0, 0.6, 2.2), r=0.03, segs=1, hint="grille", name="grille")
    for s in (1, -1):
        p.lamp((s * 0.6, 0.66, 2.2), 0.1, 1, name="headlamp")
        p.lamp((s * 0.68, 0.44, 2.19), 0.04, 1, hint="amber", ring=False, name="indicator")
        p.lamp((s * 0.62, 0.74, -2.2), 0.075, -1, hint="taillamp", name="tail lamp")
        p.lamp((s * 0.42, 0.74, -2.2), 0.045, -1, hint="lamp", ring=False, name="reversing lamp")
        _car_side(p, s, 1.38, -1.32, 0.31, 0.35, 0.44, 0.83, (0.82, 0.98, 0.7, 0.96))
        slab(p, (0.025, 0.035, 3.2), (s * 0.855, 0.68, 0.02), r=0.008, segs=1, hint="chrome", name="side trim")
    p.box((1.78, 0.13, 0.13), (0, 0.36, 2.24), r=0.05, segs=2, hint="chrome", name="front bumper")
    p.box((1.78, 0.13, 0.13), (0, 0.4, -2.24), r=0.05, segs=2, hint="chrome", name="rear bumper")
    plate(p, (0, 0.5, 2.25)); plate(p, (0, 0.56, -2.232))
    return p, {}


def wagon(C):
    """a 1970s station wagon: a long roof to the tailgate, wood-grain side panels framed in light trim, a roof rack"""
    p = Piece("body"); W = 1.74
    p.prism([(-2.34, 0.3), (2.34, 0.3), (2.36, 0.78), (2.05, 0.92), (-2.3, 0.95), (-2.36, 0.62)], W, fil=[0.12, 0.16, 0.2, 0.2, 0.12, 0.12], r=0.1, role="paint", name="body")
    p.prism([(-2.3, 0.88), (1.22, 0.88), (0.54, 1.5), (-2.2, 1.52), (-2.3, 1.34)], W - 0.16, fil=[0, 0, 0.16, 0.1, 0.08], r=0.08, role="paint", name="cabin")
    sidewin(p, [(-2.1, 0.98), (1.08, 0.98), (0.58, 1.39), (-2.04, 1.4)], W - 0.135)
    for z in (-0.06, -1.15):
        for s in (1, -1): p.box((0.07, 0.46, 0.1), (s * 0.802, 1.19, z), r=0.02, segs=1, role="paint", name="window pillar")
    pane_on(p, (1.22, 0.88), (0.54, 1.5), 0.1, 0.88, 1.4)
    p.box((1.36, 0.46, 0.05), (0, 1.19, -2.31), r=0.02, segs=1, hint="glass", name="tailgate window")
    p.box((0.92, 0.24, 0.07), (0, 0.62, 2.35), r=0.03, segs=1, hint="grille", name="grille")
    for s in (1, -1):
        # the wood-grain panel along the side, in a light frame
        slab(p, (0.03, 0.37, 4.05), (s * 0.878, 0.655, -0.075), hint="wood", name="wood panel")
        slab(p, (0.03, 0.035, 4.0), (s * 0.892, 0.86, -0.08), r=0.008, segs=1, role="trim", hint="trim", name="panel frame")
        slab(p, (0.03, 0.035, 4.0), (s * 0.892, 0.45, -0.08), r=0.008, segs=1, role="trim", hint="trim", name="panel frame")
        p.lamp((s * 0.6, 0.68, 2.35), 0.1, 1, name="headlamp")
        p.lamp((s * 0.72, 0.45, 2.34), 0.04, 1, hint="amber", ring=False, name="indicator")
        p.box((0.1, 0.26, 0.06), (s * 0.66, 0.78, -2.345), r=0.02, segs=1, hint="taillamp", name="tail lamp")
        p.lamp((s * 0.44, 0.78, -2.35), 0.04, -1, hint="lamp", ring=False, name="reversing lamp")
        _car_side(p, s, 1.48, -1.42, 0.31, 0.35, 0.44, 0.84, (0.83, 1.0, 0.82, 0.98))
        p.tube((s * 0.62, 1.5, 0.3), (s * 0.62, 1.5, -2.0), 0.022, segs=6, hint="chrome", name="roof rail")
        for z in (0.25, -1.95): p.box((0.05, 0.08, 0.06), (s * 0.62, 1.5, z), r=0.015, segs=1, hint="chrome", name="rail foot")
    for z in (-0.3, -1.3): p.tube((0.62, 1.53, z), (-0.62, 1.53, z), 0.02, segs=6, hint="chrome", name="rack bar")
    p.box((1.8, 0.13, 0.13), (0, 0.38, 2.38), r=0.05, segs=2, hint="chrome", name="front bumper")
    p.box((1.8, 0.13, 0.13), (0, 0.4, -2.38), r=0.05, segs=2, hint="chrome", name="rear bumper")
    plate(p, (0, 0.52, 2.402)); plate(p, (0, 0.58, -2.372))
    return p, {}


def mailvan(C):
    """a 1970s mail van: a short hood and a tall box body in one, a sliding side door, twin back doors, a roof-front
    sign board (no lettering), a band of the second colour round the body"""
    p = Piece("body"); W = 1.86
    p.prism([(-2.4, 0.36), (2.36, 0.36), (2.42, 0.62), (2.42, 1.02), (2.0, 1.12), (1.55, 1.18), (1.55, 1.1), (-2.4, 1.1)], W, fil=[0.08, 0.08, 0.12, 0.14, 0.08, 0, 0, 0.08], r=0.1, role="paint", name="lower body")
    p.prism([(-2.4, 1.04), (1.62, 1.04), (1.2, 2.08), (-2.38, 2.1)], W - 0.04, fil=[0.06, 0, 0.18, 0.12], r=0.09, role="paint", name="box body")
    slab(p, (W + 0.012, 0.16, 3.95), (0, 1.22, -0.43), r=0.01, segs=1, role="trim", hint="trim", name="colour band")
    sidewin(p, [(0.62, 1.34), (1.5, 1.34), (1.24, 1.94), (0.62, 1.94)], W - 0.015)
    pane_on(p, (1.62, 1.04), (1.2, 2.08), 0.18, 0.9, 1.6)
    for s in (1, -1):
        p.box((0.05, 0.64, 0.08), (s * 0.925, 1.64, 0.58), r=0.015, segs=1, role="paint", name="door pillar")
        p.lamp((s * 0.66, 0.9, 2.41), 0.11, 1, name="headlamp")
        p.lamp((s * 0.66, 0.66, 2.41), 0.04, 1, hint="amber", ring=False, name="indicator")
        p.box((0.12, 0.3, 0.06), (s * 0.82, 0.86, -2.405), r=0.02, segs=1, hint="taillamp", name="tail lamp")
        p.lamp((s * 0.82, 1.96, 1.24), 0.035, 1, hint="amber", ring=False, name="marker lamp")
        for zc in (1.55, -1.5): p.arch(zc, 0.34, 0.38, 0.48, s * 0.93, 0.08, name="wheel arch")
        mirror(p, s, 0.92, 1.36, 1.5, 1.06)
    # the sliding side door (the kerb side) and the twin back doors: seams as thin dark slabs, handles
    slab(p, (0.02, 0.95, 0.03), (-0.935, 1.55, 0.5), r=0.006, segs=1, hint="dark", name="door seam")
    slab(p, (0.02, 0.95, 0.03), (-0.935, 1.55, -0.55), r=0.006, segs=1, hint="dark", name="door seam")
    p.box((0.04, 0.04, 0.16), (-0.94, 1.45, -0.4), r=0.01, segs=1, hint="chrome", name="door handle")
    p.box((0.03, 0.04, 0.16), (0.94, 1.36, 0.9), r=0.01, segs=1, hint="chrome", name="door handle")
    slab(p, (0.03, 1.5, 0.02), (0, 1.32, -2.405), r=0.006, segs=1, hint="dark", name="back door seam")
    for s in (1, -1):
        slab(p, (0.36, 0.4, 0.03), (s * 0.42, 1.62, -2.41), hint="glass", name="back window")
        p.box((0.04, 0.16, 0.04), (s * 0.08, 1.2, -2.43), r=0.01, segs=1, hint="chrome", name="back handle")
    p.box((1.1, 0.26, 0.06), (0, 2.04, 1.28), r=0.03, segs=1, rot=(0.38, 0, 0), role="trim", hint="trim", name="sign board")
    p.box((1.2, 0.3, 0.07), (0, 0.84, 2.41), r=0.03, segs=1, hint="grille", name="grille")
    p.box((1.94, 0.16, 0.16), (0, 0.42, 2.44), r=0.05, segs=2, hint="chrome", name="front bumper")
    p.box((1.9, 0.14, 0.18), (0, 0.44, -2.44), r=0.04, segs=1, hint="steel", name="rear step bumper")
    p.box((0.2, 0.06, 0.4), (0.86, 0.34, 1.06), r=0.015, segs=1, hint="steel", name="step")
    plate(p, (0, 0.6, 2.43)); plate(p, (0, 0.68, -2.42))
    return p, {}


def hull(p, stations, n=12, t=0.035, flare=0.12, power=0.62, role=None, hint="wood", name="hull", inner="wood"):
    """a boat's double-walled hull: stations [(z, half beam, keel y, gunwale y)] from stern to bow; each cross-section a
    U from the left gunwale down round the keel to the right one (power < 1 = a rounder bilge, flare = sides leaning
    out). Outer skin, inner skin t inside it, the gunwale tops joining them and the two ends closed as bands of quads
    (a transom or stem post covers them) — one closed shell, all quads"""
    # extra stations between the given ones (same straight sides), so the gunwale tops are never long needles
    given, stations = stations, []
    for i in range(len(given) - 1):
        a, b_ = given[i], given[i + 1]; m = max(1, math.ceil((b_[0] - a[0]) / (12 * t)))
        for j in range(m): u = j / m; stations.append(tuple(a[q] + (b_[q] - a[q]) * u for q in range(4)))
    stations.append(given[-1])
    def U(b, y0, g, k):
        ph = math.pi * k / n; c, s_ = math.cos(ph), math.sin(ph)
        depth = (g - y0) * (abs(s_) ** power)
        return b * c * (1.0 - flare * (depth / max(1e-6, g - y0))), g - depth
    Oc = [[(x, y, z) for x, y in (U(b, y0, g, k) for k in range(n + 1))] for z, b, y0, g in stations]
    Ic = [[(x, y, z) for x, y in (U(b - t, y0 + t, g, k) for k in range(n + 1))] for z, b, y0, g in stations]
    S = len(stations)
    # two parts that meet along the gunwale edges (welded by position): the outer skin takes the body colour, the inside
    # (inner skin, gunwale tops, end bands) stays fixed wood — a swatch never tints the varnished inside
    bo = bmesh.new(); O = [[bo.verts.new(Vector(p)) for p in row] for row in Oc]
    for i in range(S - 1):
        for k in range(n): bo.faces.new([O[i][k], O[i][k + 1], O[i + 1][k + 1], O[i + 1][k]])
    bmesh.ops.recalc_face_normals(bo, faces=bo.faces)
    bi = bmesh.new(); I = [[bi.verts.new(Vector(p)) for p in row] for row in Ic]
    E = [[bi.verts.new(Vector(row[k])) for k in range(n + 1)] for row in Oc]     # the outer rim + end band corners
    for i in range(S - 1):
        for k in range(n): bi.faces.new([I[i][k], I[i + 1][k], I[i + 1][k + 1], I[i][k + 1]])
        for k in (0, n): bi.faces.new([E[i][k], E[i + 1][k], I[i + 1][k], I[i][k]])
    for i in (0, S - 1):
        for k in range(n): bi.faces.new([E[i][k], E[i][k + 1], I[i][k + 1], I[i][k]])
    # unused outer points (they belong to the outer skin) go: only the rim and the end bands keep theirs
    used = {v for f in bi.faces for v in f.verts}
    bmesh.ops.delete(bi, geom=[v for v in bi.verts if v not in used], context="VERTS")
    # normals: the inside faces point inward (toward the boat's middle line), i.e. away from the outer skin
    bmesh.ops.recalc_face_normals(bi, faces=bi.faces)
    p.add(bo, role, "body" if role else hint, name + " skin"); p.parts[-1]["open"] = True; _orient(p, -1)    # the skin under the keel faces down
    p.add(bi, None, inner, name + " inside"); p.parts[-1]["open"] = True; _orient(p, 1)    # the inside floor faces up
    return lambda z, y: _hull_half(stations, z, y, t, n, flare, power)


def _orient(p, want):
    """an open surface's winding after Piece.add's guess: the lowest faces of the last part must face up (want 1) or
    down (want -1); otherwise every face of the part is turned over"""
    pt = p.parts[-1]; fs = range(pt["f0"], pt["f0"] + pt["faces"])
    V = p.V
    def ny(f):
        a, b, c = (Vector(V[i]) for i in p.F[f][:3]); return (b - a).cross(c - a).normalized().y
    low = sorted(fs, key=lambda f: sum(V[i][1] for i in p.F[f]) / len(p.F[f]))[:12]
    if sum(ny(f) for f in low) * want < 0:
        for f in fs: p.F[f] = p.F[f][::-1]


def _hull_half(stations, z, y, t, n, flare, power):
    """the inner half-width of a hull at (z, height y) — where a seat or board meets the inner skin"""
    for i in range(len(stations) - 1):
        z0, b0, a0, g0 = stations[i]; z1, b1, a1, g1 = stations[i + 1]
        if z0 <= z <= z1:
            u = (z - z0) / (z1 - z0); b, y0, g = b0 + (b1 - b0) * u, a0 + (a1 - a0) * u, g0 + (g1 - g0) * u
            break
    else: return 0.0
    bi, yi = b - t, y0 + t
    frac = max(0.0, min(1.0, (g - y) / max(1e-6, g - yi)))      # depth share = |sin|^power → |sin|
    s_ = frac ** (1 / power); c = math.sqrt(max(0.0, 1 - s_ * s_))
    return bi * c * (1.0 - flare * frac)


def rowboat(C):
    """a clinker-look wooden rowboat: a transom stern, a raised bow, three thwarts, floorboards, oarlocks; two oars"""
    p = Piece("body")
    st = [(-1.9, 0.5, 0.170, 0.650), (-1.7, 0.57, 0.110, 0.630), (-1.3, 0.64, 0.060, 0.610), (-0.7, 0.68, 0.030, 0.595), (0.0, 0.69, 0.020, 0.595),
          (0.6, 0.66, 0.030, 0.605), (1.05, 0.57, 0.055, 0.635), (1.4, 0.44, 0.100, 0.680), (1.62, 0.3, 0.160, 0.730), (1.78, 0.17, 0.230, 0.770),
          (1.88, 0.075, 0.300, 0.805)]
    half = hull(p, st, role="paint", hint="body", name="hull")
    # the gunwale band of the second colour and the strakes' lines (painted on the clay sheet as trim)
    p.prism([(-0.5, 0.17), (0.5, 0.17), (0.5, 0.65), (-0.5, 0.65)], 0.06, at=(0, 0, -1.9), plane="xy", fil=[0.1, 0.1, 0.04, 0.04], r=0.02, segs=1, hint="wood", name="transom")
    p.prism([(-0.06, 0.28), (0.06, 0.28), (0.05, 0.82), (-0.05, 0.82)], 0.14, at=(0, 0, 1.89), plane="xy", fil=0.02, r=0.015, segs=1, hint="wood", name="stem post")
    # the keel follows the bottom line: its top inside the planking, its foot 2 cm below
    kz = [q for q in st if -1.75 <= q[0] <= 1.7]
    p.prism([(z, max(0.0, y0 - 0.02)) for z, b, y0, g in kz] + [(z, y0 + 0.028) for z, b, y0, g in kz[::-1]], 0.06, fil=0.0, r=0.01, segs=1, hint="wood", name="keel")
    slab(p, (0.6, 0.024, 2.1), (0, 0.105, -0.25), hint="wood", name="floorboards")
    for z, y in ((0.1, 0.42), (-1.25, 0.4), (1.15, 0.42)):
        w = min(half(z - 0.13, y), half(z + 0.13, y)) + 0.008     # the narrower end of the seat meets the skin
        p.box((2 * w, 0.045, 0.26), (0, y, z), r=0.015, segs=1, hint="wood", name="thwart")
    for s in (1, -1):
        p.cyl(0.022, 0.08, "y", (s * 0.67, 0.67, -0.22), segs=8, bevel=0.006, hint="steel", name="oarlock")
    def oar(side):
        o = Piece("oar_" + ("l" if side > 0 else "r"))
        # trailed along the hull: the grip forward inside, the blade aft outside; origin = the oarlock
        a = Vector((side * -0.4, 0.02, 0.62)); b = Vector((side * 0.3, -0.12, -1.55))
        o.tube(tuple(a), tuple(b), 0.022, segs=8, hint="wood", name="oar shaft")
        o.cyl(0.026, 0.16, "z", tuple(a + (b - a).normalized() * 0.06), segs=8, bevel=0.008, hint="wood", name="grip")
        d = (b - a).normalized(); bc = b + d * 0.26
        q = Vector((0, 0, 1)).rotation_difference(d).to_euler("XYZ")
        slab(o, (0.15, 0.02, 0.56), tuple(bc), rot=tuple(q), hint="wood", name="blade")
        o.cyl(0.03, 0.05, "z", tuple(a + d * 0.42), segs=8, bevel=0.008, rot=tuple(q), hint="rubber", name="leather")
        return o
    return p, {"oar_l": oar(1), "oar_r": oar(-1)}


def canoe(C):
    """an open canoe: long, narrow, raised stems at both ends, small end decks, two cane seats, a centre yoke, two
    paddles lying inside"""
    p = Piece("body")
    st = [(-2.36, 0.06, 0.32, 0.66), (-2.24, 0.12, 0.19, 0.61), (-2.0, 0.23, 0.08, 0.52), (-1.5, 0.35, 0.02, 0.43), (-0.8, 0.42, 0.0, 0.39),
          (0.0, 0.44, 0.0, 0.38), (0.8, 0.42, 0.0, 0.39), (1.5, 0.35, 0.02, 0.43), (2.0, 0.23, 0.08, 0.52), (2.24, 0.12, 0.19, 0.61), (2.36, 0.06, 0.32, 0.66)]
    half = hull(p, st, n=12, t=0.025, flare=0.05, power=0.5, role="paint", hint="body", name="hull")
    for zs in (1, -1):
        p.prism([(-0.04, 0.3), (0.04, 0.3), (0.03, 0.69), (-0.03, 0.69)], 0.07, at=(0, 0, zs * 2.36), plane="xy", fil=0.015, r=0.012, segs=1, role="trim", hint="trim", name="stem")
    for zs in (1, -1):
        z0, z1 = zs * 2.0, zs * 2.3
        w0 = half(z0, 0.53) + 0.012
        bm = bmesh.new()
        pts = [Vector((-w0, 0.0, z0)), Vector((w0, 0.0, z0)), Vector((0.0, 0.0, z1))]
        top = [bm.verts.new(v + Vector((0, 0.545, 0))) for v in pts]; bot = [bm.verts.new(v + Vector((0, 0.515, 0))) for v in pts]
        bm.faces.new(top); bm.faces.new(bot[::-1])
        for i in range(3): bm.faces.new([bot[i], bot[(i + 1) % 3], top[(i + 1) % 3], top[i]])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        p.add(bm, None, "wood", "end deck")
    for z, y, d in ((-1.65, 0.24, 0.3), (1.45, 0.24, 0.3)):
        w = min(half(z - d / 2, y), half(z + d / 2, y)) + 0.006
        p.box((2 * w, 0.04, d), (0, y, z), r=0.012, segs=1, hint="wicker", name="cane seat")
    w = min(half(-0.05, 0.33), half(0.05, 0.33)) + 0.006
    p.box((2 * w, 0.05, 0.1), (0, 0.33, 0.0), r=0.02, segs=1, hint="wood", name="yoke")
    for x, z, sd in ((0.14, -0.55, 1), (-0.14, 0.45, -1)):
        a = Vector((x, 0.07, z - 0.6 * sd)); b = Vector((x * 0.8, 0.08, z + 0.6 * sd))
        p.tube(tuple(a), tuple(b), 0.016, segs=8, hint="wood", name="paddle shaft")
        d = (b - a).normalized(); q = Vector((0, 0, 1)).rotation_difference(d).to_euler("XYZ")
        slab(p, (0.17, 0.02, 0.46), tuple(b + d * 0.22), rot=tuple(q), hint="wood", name="paddle blade")
        p.box((0.11, 0.03, 0.03), tuple(a - d * 0.01), r=0.01, segs=1, hint="wood", name="paddle grip")
    return p, {}


def raft(C):
    """a log raft: seven peeled logs lashed to two cross logs with rope, a crutch post and a steering sweep at the back,
    a crate and a coiled rope on the deck, a punting pole"""
    p = Piece("body")
    xs = [-0.84, -0.56, -0.28, 0.0, 0.28, 0.56, 0.84]
    for i, x in enumerate(xs):
        r = 0.135 + 0.01 * ((i * 37) % 3 - 1); L = 3.0 + 0.12 * ((i * 53) % 3)
        p.cyl(r, L, "z", (x, r, 0.06 * ((i * 29) % 3 - 1)), segs=12, bevel=0.035, hint="wood", name="log")
    for z in (1.05, -1.05):
        p.cyl(0.085, 2.12, "x", (0, 0.31, z), segs=10, bevel=0.03, hint="wood", name="cross log")
        for x in xs:
            p.box((0.06, 0.05, 0.22), (x + 0.1, 0.285, z), r=0.015, segs=1, rot=(0, 0, 0.5), hint="canvas", name="lashing")
    p.tube((0.0, 0.2, -1.32), (0.0, 1.02, -1.36), 0.045, segs=8, hint="wood", name="crutch post")
    p.box((0.16, 0.1, 0.06), (0.0, 1.03, -1.36), r=0.02, segs=1, hint="wood", name="crutch")
    a = Vector((0.32, 1.12, -0.85)); b = Vector((-0.05, 0.62, -2.15))
    p.tube(tuple(a), tuple(b), 0.03, segs=8, hint="wood", name="sweep")
    d = (b - a).normalized(); q = Vector((0, 0, 1)).rotation_difference(d).to_euler("XYZ")
    p.box((0.05, 0.3, 0.6), tuple(b + d * 0.25), r=0.012, segs=1, rot=tuple(q), hint="wood", name="sweep blade")
    p.box((0.46, 0.36, 0.4), (-0.42, 0.44, -0.35), r=0.03, segs=1, rot=(0, 0.25, 0), hint="wood", name="crate")
    p.torus(0.15, 0.04, "y", (0.45, 0.31, -0.45), segs=12, tsegs=5, hint="canvas", name="coiled rope")
    p.tube((0.62, 0.3, 1.35), (0.5, 0.31, -1.3), 0.025, segs=6, hint="wood", name="punting pole")
    return p, {}


def sled(C):
    """a wooden cargo sled: runners curling up at the front, slatted deck on stanchions, side rails, a handlebar at the
    back for the driver standing on the runner tails, a canvas bundle lashed on the deck, a towing bar"""
    p = Piece("body")
    run = [(-1.2, 0.0), (0.85, 0.0), (1.05, 0.04), (1.2, 0.14), (1.27, 0.28), (1.24, 0.42), (1.15, 0.47), (1.13, 0.42),
           (1.18, 0.3), (1.13, 0.18), (1.0, 0.1), (0.85, 0.055), (-1.17, 0.055), (-1.2, 0.04)]
    for s in (1, -1):
        p.prism(run, 0.05, at=(s * 0.4, 0, 0), fil=[0.02, 0, 0.06, 0.06, 0.06, 0.04, 0.02, 0.02, 0.04, 0.04, 0.04, 0, 0.02, 0.01], r=0.012, segs=1, hint="wood", name="runner")
        for z in (-0.6, -0.1, 0.4, 0.85):
            p.box((0.05, 0.3, 0.06), (s * 0.4, 0.2, z), r=0.015, segs=1, hint="wood", name="stanchion")
        p.box((0.05, 0.06, 1.75), (s * 0.43, 0.55, 0.12), r=0.02, segs=1, role="paint", name="side rail")
        for z in (-0.6, 0.4): p.box((0.04, 0.22, 0.04), (s * 0.43, 0.44, z), r=0.012, segs=1, role="paint", name="rail post")
        p.tube((s * 0.4, 0.34, -0.82), (s * 0.3, 1.02, -0.95), 0.025, segs=8, role="paint", hint="body", name="handlebar post")
    p.tube((0.31, 1.0, -0.95), (-0.31, 1.0, -0.95), 0.025, segs=8, role="paint", hint="body", name="handlebar")
    for i in range(9):
        z = -0.72 + i * 0.2
        p.box((0.92, 0.03, 0.15), (0, 0.36, z), r=0.01, segs=1, hint="wood", name="deck slat")
    p.box((0.84, 0.05, 0.05), (0, 0.27, -0.6), r=0.015, segs=1, hint="wood", name="cross bar")
    p.box((0.84, 0.05, 0.05), (0, 0.27, 0.85), r=0.015, segs=1, hint="wood", name="cross bar")
    p.box((0.56, 0.3, 0.7), (0, 0.53, 0.2), r=0.1, segs=2, hint="canvas", name="canvas bundle")
    for z in (0.0, 0.4): slab(p, (0.6, 0.32, 0.04), (0, 0.53, z), hint="rubber", name="strap")
    p.tube((0.38, 0.42, 1.12), (0.0, 0.3, 1.42), 0.02, segs=6, hint="steel", name="tow bar")
    p.tube((-0.38, 0.42, 1.12), (0.0, 0.3, 1.42), 0.02, segs=6, hint="steel", name="tow bar")
    return p, {}


BUILD.update({"sedan": sedan, "wagon": wagon, "mailvan": mailvan, "rowboat": rowboat, "canoe": canoe, "raft": raft, "sled": sled})


# ------------------------------------------------------------------------------------------------ Crownmarch R5 (2026-12-17)
def airship(C):
    """a gas airship of the early ages: a long cigar-shaped painted-canvas envelope with rope bands and a ridge line, four
    tail fins with spars, a wooden gondola (a boat hull) slung under it on rigging, a stern rudder, two propellers on
    outriggers at the gondola's stern (movers prop_l / prop_r, spinning about the length), crates and a coil of rope aboard"""
    p = Piece("body")
    Y = 3.55                                                     # the envelope's axis height
    prof = [(0.0, -4.62), (0.42, -4.35), (0.85, -3.8), (1.22, -2.9), (1.5, -1.6), (1.62, -0.3), (1.6, 0.9), (1.48, 2.2),
            (1.22, 3.3), (0.82, 4.1), (0.38, 4.55), (0.0, 4.74)]
    p.lathe(prof, "z", (0, Y, 0), segs=18, role="paint", hint="canvas", name="envelope", closed=False)
    for z, r in ((-3.0, 1.2), (-1.4, 1.52), (0.3, 1.63), (1.9, 1.52), (3.3, 1.24)):
        p.torus(r + 0.01, 0.035, "z", (0, Y, z), segs=18, tsegs=4, hint="canvas", name="rope band")
    p.box((0.08, 0.08, 4.6), (0, Y + 1.6, 0.0), r=0.03, segs=1, role="trim", name="ridge line")
    # tail fins: up, down, left, right (thin slabs with a spar at the root)
    for sx, sy, w, h in ((0, 1, 0.06, 1.0), (0, -1, 0.06, 1.0), (1, 0, 1.0, 0.06), (-1, 0, 1.0, 0.06)):
        cx, cy = sx * (0.45 + 0.5), Y + sy * (0.45 + 0.5)
        p.box((w if sx else 0.07, h if sy else 0.07, 1.1), (cx, cy, -3.6), r=0.02, segs=1, role="trim", name="tail fin")
        p.box((0.05 if sx == 0 else 0.9, 0.05 if sy == 0 else 0.9, 0.08), (sx * 0.95, Y + sy * 0.95, -3.1), r=0.015, segs=1, hint="wood", name="fin spar")
    # the gondola: a long narrow wooden hull
    half = hull(p, [(-1.7, 0.18, 0.08, 0.78), (-1.2, 0.5, 0.0, 0.82), (0.0, 0.62, 0.0, 0.84), (1.2, 0.52, 0.02, 0.82), (1.75, 0.16, 0.12, 0.86)], n=10, t=0.04, flare=0.14, power=0.62, role="paint", name="gondola")
    p.box((0.08, 0.72, 0.1), (0, 0.5, 1.78), r=0.02, segs=1, hint="wood", name="stem post")
    p.box((0.38, 0.66, 0.08), (0, 0.48, -1.72), r=0.02, segs=1, hint="wood", name="stern board")
    for z in (-0.6, 0.6): p.box((0.98, 0.05, 0.22), (0, 0.5, z), r=0.015, segs=1, hint="wood", name="thwart")
    p.box((0.5, 0.42, 0.5), (0.0, 0.32, -0.15), r=0.03, segs=1, hint="wood", name="crate")
    p.torus(0.16, 0.045, "y", (0.25, 0.12, 0.9), segs=12, tsegs=5, hint="canvas", name="coiled rope")
    # rigging: ropes from the gunwales up to the envelope's belly, and the two keel struts
    for z in (-1.2, -0.4, 0.4, 1.2):
        for sx in (1, -1):
            b = half(z, 0.83) - 0.02
            p.tube((sx * b, 0.84, z), (sx * 0.55, Y - 1.46, z * 1.25), 0.016, segs=5, hint="canvas", name="rigging rope")
    for z in (-1.0, 1.0): p.tube((0, 0.84, z), (0, Y - 1.58, z * 1.1), 0.04, segs=6, hint="wood", name="strut")
    # rudder at the stern and the outriggers carrying the propellers
    p.box((0.05, 0.9, 0.5), (0, 0.7, -1.98), r=0.015, segs=1, role="trim", name="rudder")
    p.tube((0, 0.6, -1.7), (0, 0.6, -1.95), 0.03, segs=6, hint="steel", name="rudder post")
    for sx in (1, -1):
        p.tube((sx * 0.4, 0.82, -1.3), (sx * 1.05, 0.95, -1.5), 0.035, segs=6, hint="wood", name="outrigger")
        p.cyl(0.07, 0.24, "z", (sx * 1.05, 0.95, -1.5), segs=8, hint="steel", name="prop housing")
    movers = {}
    for m in C["movers"]:
        pr = Piece(m["name"])
        pr.cyl(0.05, 0.12, "z", (0, 0, 0), segs=8, hint="steel", name="hub")
        for i in range(3):
            a = i / 3 * 2 * PI
            pr.box((0.1, 0.55, 0.035), (math.sin(a) * 0.3, math.cos(a) * 0.3, -0.02), r=0.0, segs=1, rot=(0, 0.35, -a), hint="wood", name="blade")
        movers[m["name"]] = pr
    return p, movers


def repairwagon(C):
    """a builders' repair wagon: a strong plank bed on four iron-shod wooden wheels, low plank sides, a small crane at the
    back (a post, a jib, a block and its hook, a winch drum with a crank), tool chests, spare beams and a ladder, a coil of
    rope, a bucket, a driver's bench at the front with a footboard, a draw pole for the team"""
    p = Piece("body")
    Lz, Wx, Yb = 3.6, 1.6, 0.78
    p.box((Wx, 0.12, Lz), (0, Yb, 0), r=0.03, segs=1, hint="wood", name="bed")
    for sx in (1, -1):
        p.box((0.08, 0.38, Lz - 0.1), (sx * (Wx / 2 - 0.04), Yb + 0.24, 0), r=0.02, segs=1, role="paint", name="side board")
        for z in (-1.4, -0.3, 0.8): p.box((0.1, 0.48, 0.1), (sx * (Wx / 2 - 0.02), Yb + 0.22, z), r=0.02, segs=1, hint="wood", name="stake")
    p.box((Wx - 0.1, 0.38, 0.08), (0, Yb + 0.24, -Lz / 2 + 0.04), r=0.02, segs=1, role="paint", name="tail board")
    for z in (-1.2, 1.2): p.box((1.9, 0.14, 0.16), (0, 0.52, z), r=0.03, segs=1, hint="wood", name="axle beam")
    # the driver's bench and footboard
    p.box((1.3, 0.1, 0.42), (0, 1.28, 1.42), r=0.03, segs=1, role="trim", name="bench")
    p.box((1.3, 0.38, 0.08), (0, 1.48, 1.22), r=0.03, segs=1, role="trim", name="bench back")
    for sx in (1, -1): p.box((0.08, 0.46, 0.08), (sx * 0.55, 1.0, 1.5), r=0.02, segs=1, hint="wood", name="bench leg")
    p.box((1.3, 0.06, 0.5), (0, 0.98, 1.95), r=0.02, segs=1, hint="wood", name="footboard")
    p.tube((0, 0.62, 1.7), (0, 0.55, 3.05), 0.06, segs=8, hint="wood", name="draw pole")
    p.box((1.4, 0.1, 0.1), (0, 0.55, 2.95), r=0.03, segs=1, hint="wood", name="cross bar")
    # the crane at the back: post, jib, brace, block, hook, winch
    p.box((0.18, 1.9, 0.18), (0, Yb + 1.0, -1.45), r=0.03, segs=1, hint="wood", name="crane post")
    p.tube((0, Yb + 1.88, -1.45), (0, Yb + 2.25, -2.55), 0.07, segs=8, hint="wood", name="jib")
    p.tube((0, Yb + 1.2, -1.45), (0, Yb + 2.05, -2.15), 0.045, segs=6, hint="wood", name="brace")
    p.box((0.14, 0.2, 0.12), (0, Yb + 2.12, -2.55), r=0.03, segs=1, hint="steel", name="block")
    p.tube((0, Yb + 2.02, -2.55), (0, Yb + 1.1, -2.55), 0.012, segs=4, hint="canvas", name="hoist rope")
    p.torus(0.07, 0.022, "x", (0, Yb + 1.0, -2.55), segs=10, tsegs=4, hint="steel", name="hook")
    p.cyl(0.13, 0.5, "x", (0, Yb + 0.62, -1.15), segs=10, bevel=0.02, hint="wood", name="winch drum")
    for sx in (1, -1): p.box((0.06, 0.32, 0.06), (sx * 0.3, Yb + 0.5, -1.15), r=0.015, segs=1, hint="steel", name="winch cheek")
    p.tube((0.3, Yb + 0.62, -1.15), (0.45, Yb + 0.82, -1.15), 0.02, segs=5, hint="steel", name="crank")
    # load: tool chests, spare beams, a ladder, rope, a bucket
    for x, z in ((-0.42, 0.55), (0.42, 0.55)): p.box((0.62, 0.42, 0.5), (x, Yb + 0.27, z), r=0.03, segs=1, role="trim", name="tool chest")
    for x in (-0.3, -0.1, 0.1): p.box((0.16, 0.16, 2.2), (x, Yb + 0.14, -0.35), r=0.02, segs=1, hint="wood", name="spare beam")
    for sx in (1, -1): p.box((0.06, 0.06, 2.6), (0.45 + sx * 0.18, Yb + 0.42, -0.25), r=0.015, segs=1, hint="wood", name="ladder rail")
    for i in range(6): p.box((0.4, 0.04, 0.04), (0.45, Yb + 0.42, -1.3 + i * 0.42), r=0.01, segs=1, hint="wood", name="ladder rung")
    p.torus(0.18, 0.05, "y", (-0.45, Yb + 0.12, -0.95), segs=12, tsegs=5, hint="canvas", name="coiled rope")
    p.cyl(0.15, 0.3, "y", (0.5, Yb + 0.21, 1.05), r2=0.12, segs=10, bevel=0.01, hint="galv", name="bucket")
    return p, {}


BUILD.update({"airship": airship, "repairwagon": repairwagon})


# ------------------------------------------------------------------------------------------------ Crownmarch R9 (2026-12-18)
# the late-age war machines live in their own file (tanks, guns, walkers, aircraft): tools/blender/vk_r9.py
import vk_r9
BUILD.update(vk_r9.R9_BUILD)
MARKS.update(vk_r9.R9_MARKS)
