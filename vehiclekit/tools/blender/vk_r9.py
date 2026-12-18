# Vehicle Kit — Crownmarch R9 (2026-12-18): the late-age war machines. Our own designs in the kit's chunky, rounded,
# hand-painted style; bold silhouettes that read from a strategy camera 30-100 m away. No insignia, no lettering.
#   tanks: tank_light, tank_medium, tank_flak, howitzer, ray_tank (hover)      guns: fieldgun (two wheels)
#   walkers: walker (two legs), destroyer (four legs), sparker (a walking bomb on four legs)
#   aircraft (kind air): helicopter, heli_heavy, jet, bomber, starflyer, satellite, missile
# Model space as in vk_lib.py (three.js: y up, +z = the front, +x = the machine's LEFT), metres, origin = the footprint
# centre on the ground. Moving parts are built round their own pivot (the contract's `at`): turrets (`turret`), spinning
# parts (`spin`: rotors, a radar dish) and leg segments (`leg`: thigh, shin, foot — each riding on the one above it).
# Tracks are part of the body (static); only the field gun has kit wheels.
import math
import bmesh
from mathutils import Vector
from vk_lib import Piece, _xf

PI = math.pi
R9_IDS = ["tank_light", "tank_medium", "tank_flak", "fieldgun", "howitzer", "ray_tank", "walker", "destroyer", "helicopter",
          "heli_heavy", "jet", "bomber", "starflyer", "satellite", "sparker", "missile"]


# ------------------------------------------------------------------------------------------------ shape helpers
def sharp(p, size, at, rot=None, role=None, hint="body", name="plate"):
    """a plain sharp box whose long sides are cut so no face is over 10 : 1 (plates, fins, blades, strips)"""
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0); lo = min(size)
    for ax in range(3):
        n = math.ceil(size[ax] / (10 * lo)) - 1
        if n > 0:
            es = [e for e in bm.edges if abs((e.verts[0].co - e.verts[1].co)[ax]) > 0.5]
            bmesh.ops.subdivide_edges(bm, edges=es, cuts=n, use_grid_fill=True)
    _xf(bm, at, rot, size)
    return p.add(bm, role, hint, name)


def cube(p, size, at, rot=None, role=None, hint="dark", name="box"):
    """12 triangles: small blocks (armour bricks, vents) where a rounded box costs ~50"""
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0); _xf(bm, at, rot, size)
    return p.add(bm, role, hint, name)


def cbox(p, size, at, r=0.05, segs=1, rot=None, role=None, hint="body", name="box", **_):
    """R9: a chamfered box (12 edges cut at 45°, ~44-80 triangles whatever its size): the long edges are cut just enough
    that no chamfer strip is a needle — the rounded box() resamples every edge and costs 2-4 times as much"""
    bev = min(r, 0.3 * min(size))
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0); _xf(bm, (0, 0, 0), None, size)
    for ax in range(3):
        n = math.ceil(size[ax] / (12 * max(bev, 0.01))) - 1
        if n > 0:
            es = [e for e in bm.edges if abs((e.verts[0].co - e.verts[1].co)[ax]) > 1e-6 and all(abs((e.verts[0].co - e.verts[1].co)[k]) < 1e-6 for k in range(3) if k != ax)]
            bmesh.ops.subdivide_edges(bm, edges=es, cuts=n, use_grid_fill=True)
    if bev > 0.004:
        bm.normal_update()
        ed = [e for e in bm.edges if len(e.link_faces) == 2 and e.link_faces[0].normal.angle(e.link_faces[1].normal) > 0.5]
        bmesh.ops.bevel(bm, geom=ed, offset=bev, offset_type="OFFSET", segments=1, profile=0.5, affect="EDGES", clamp_overlap=True)
    _xf(bm, at, rot)
    return p.add(bm, role, hint, name)


def offset_poly(pts, d):
    """a convex counter-clockwise outline moved inward by d (mitred corners)"""
    n = len(pts); out = []
    for i in range(n):
        p0, p1, p2 = Vector(pts[i - 1]), Vector(pts[i]), Vector(pts[(i + 1) % n])
        e1, e2 = (p1 - p0).normalized(), (p2 - p1).normalized()
        n1, n2 = Vector((-e1.y, e1.x)), Vector((-e2.y, e2.x))
        den = 1 + n1.dot(n2)
        out.append(p1 + n1 * d if den < 1e-6 else p1 + (n1 + n2) * (d / den))
    return out


def cside(p, pts, width, x=0.0, fil=0.08, bev=0.07, plane="zy", at=None, rot=None, role="paint", hint="body", name="hull"):
    """R9: a CONVEX side outline [(z, y)] extruded across x with chamfered rims (plane 'xy': a front outline (x, y)
    extruded along z) — cheap chunky hulls; long edges cut so the chamfer strips stay fat"""
    from vk_lib import fillet, resample
    q = fillet(pts, fil, 1) if (fil if not isinstance(fil, (list, tuple)) else max(fil)) else [tuple(v) for v in pts]
    area = sum(q[i][0] * q[(i + 1) % len(q)][1] - q[(i + 1) % len(q)][0] * q[i][1] for i in range(len(q)))
    if area < 0: q = q[::-1]
    # drop outline points closer than ~1/14 of the extrusion (a tiny fillet edge across a wide hull is a needle)
    gap = max(0.03, (width - 2 * bev) / 14)
    if plane == "xz":   # a plan outline's big caps: a tiny edge far from the rest of the outline makes needles there too
        gap = max(gap, max(max(v[k] for v in q) - min(v[k] for v in q) for k in (0, 1)) / 30)
    keep = []
    for v in q:
        if not keep or math.dist(v, keep[-1]) >= gap: keep.append(v)
    while len(keep) > 3 and math.dist(keep[0], keep[-1]) < gap: keep.pop()
    q = resample(keep, max(0.25, 12 * bev))
    inner = offset_poly(q, bev)
    bm = bmesh.new()
    def P(a, b, d):
        if plane == "zy": return Vector((d + x, b, a))
        if plane == "xz": return Vector((a, d, b))
        return Vector((a, b, d))
    h = width / 2
    rings = [[bm.verts.new(P(v[0], v[1], dd)) for v in ring] for ring, dd in ((inner, -h), (q, -h + bev), (q, h - bev), (inner, h))]
    N = len(q)
    for k in range(3):
        A, B = rings[k], rings[k + 1]
        for i in range(N): bm.faces.new([A[i], A[(i + 1) % N], B[(i + 1) % N], B[i]])
    bm.faces.new(rings[0][::-1]); bm.faces.new(rings[3])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    _xf(bm, at or (0, 0, 0), rot)
    return p.add(bm, role, hint, name)


def loft(p, bot, y0, top, y1, role="paint", hint="body", name="loft", at=(0, 0, 0)):
    """a sloped-armour block: a plan outline [(x, z)] at height y0 joined to another (same number of corners) at y1 —
    turrets, glacis, wedge hulls. Caps are fans from the middle (no needle triangles on long thin outlines)."""
    bm = bmesh.new()
    B = [bm.verts.new(Vector((x + at[0], y0 + at[1], z + at[2]))) for x, z in bot]
    T = [bm.verts.new(Vector((x + at[0], y1 + at[1], z + at[2]))) for x, z in top]
    n = len(bot)
    cb = bm.verts.new(Vector((sum(x for x, _ in bot) / n + at[0], y0 + at[1], sum(z for _, z in bot) / n + at[2])))
    ct = bm.verts.new(Vector((sum(x for x, _ in top) / n + at[0], y1 + at[1], sum(z for _, z in top) / n + at[2])))
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new([B[i], B[j], T[j], T[i]])
        bm.faces.new([cb, B[j], B[i]]); bm.faces.new([ct, T[i], T[j]])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return p.add(bm, role, hint, name)


def side(p, pts, width, x=0.0, fil=0.08, r=0.07, role="paint", hint="body", name="hull"):
    """a convex side outline [(z, y)] extruded across x (width) with chamfered rims (r = the chamfer)"""
    return cside(p, pts, width, x=x, fil=fil, bev=max(0.04, r), role=role, hint=hint, name=name)


def plan(p, pts, height, y, fil=0.08, r=0.05, role="paint", hint="body", name="plan", at=(0, 0)):
    """a plan outline [(x, z)] extruded up y (height, centred on y) with rounded edges"""
    return p.prism(pts, height, at=(at[0], y, at[1]), plane="xz", fil=fil, r=r, segs=1, role=role, hint=hint, name=name)


def bone(p, a, b, w, d, r=0.06, role="paint", hint="body", name="bone", ext=0.0):
    """a rounded box from a to b (any direction), w across x, d the other way"""
    a, b = Vector(a), Vector(b); v = b - a; L = v.length + 2 * ext
    q = Vector((0, 1, 0)).rotation_difference(v.normalized()).to_euler("XYZ")
    return cbox(p, (w, L, d), tuple((a + b) / 2), r=r, rot=tuple(q), role=role, hint=hint, name=name)


def rod(p, a, b, r, segs=8, hint="steel", role=None, name="rod"):
    return p.tube(a, b, r, segs=segs, hint=hint, role=role, name=name)


def on_slope(p, z0, y0, z1, y1, width, thick, x=0.0, out=0.0, role=None, hint="plate", name="plate"):
    """a sharp slab lying on the slope from (z0, y0) to (z1, y1) of a side outline, `out` metres off it (+ = away from
    the slope's inside, which is taken to be below / behind it)"""
    dz, dy = z1 - z0, y1 - y0; L = math.hypot(dz, dy)
    th = math.atan2(dz, dy)                     # +y turned onto the slope
    nz, ny = math.cos(th), -math.sin(th)        # the slab's thin axis after the turn
    if ny < 0: nz, ny = -nz, -ny                # point it up / out
    zc, yc = (z0 + z1) / 2 + nz * out, (y0 + y1) / 2 + ny * out
    return sharp(p, (width, L, thick), (x, yc, zc), rot=(th, 0, 0), role=role, hint=hint, name=name)


def sub(a, o): return (a[0] - o[0], a[1] - o[1], a[2] - o[2])


def track(p, x, w, z0, z1, h, wheel_r, wheels, sprocket=True, guard=None):
    """a tank track: a dark tread loop seen from the side (low run on the ground, rising at both ends, a flat top run),
    road wheels as discs on its outer face, the drive sprocket and idler at the ends; guard = (role) a track guard over it"""
    s = 1 if x > 0 else -1
    a = 0.5 * h
    pts = [(z0, 0.52 * h), (z0 + a, 0.0), (z1 - a, 0.0), (z1, 0.52 * h), (z1 - 0.22 * h, h), (z0 + 0.22 * h, h)]
    cside(p, pts, w, x=x, fil=[0.22 * h, 0.12, 0.12, 0.22 * h, 0.18, 0.18], bev=0.05, role=None, hint="tread", name="track")
    xo = x + s * w / 2
    for z in wheels: p.cyl(wheel_r, 0.1, "x", (xo, wheel_r + 0.06, z), segs=9, hint="steel", name="road wheel")
    if sprocket:
        for z in (z0 + 0.5 * h, z1 - 0.5 * h):
            p.cyl(0.36 * h, 0.12, "x", (xo, 0.52 * h, z), segs=9, hint="dark", name="sprocket")
    if guard is not None:
        sharp(p, (w + 0.1, 0.07, z1 - z0 - 0.1), (x, h + 0.015, (z0 + z1) / 2), role=guard, hint="trim" if guard == "trim" else "body", name="track guard")


def glow_disc(p, r, at, axis="y", hint="light", name="glow", h=0.06):
    return p.cyl(r, h, axis, at, segs=12, bevel=0.015, hint=hint, name=name)


# ------------------------------------------------------------------------------------------------ 1. light tank
def tank_light(C):
    """an early light tank: a riveted box hull and a boxy casemate over the tracks, track guards, a small round turret
    with a cupola and a short gun; headlamps on the guards, an exhaust, a stowage box"""
    p = Piece("body")
    for s in (1, -1):
        track(p, s * 0.93, 0.5, -2.35, 2.35, 0.98, 0.22, (-1.45, -0.72, 0.0, 0.72, 1.45), guard="trim")
        p.lamp((s * 0.93, 1.16, 2.24), 0.08, 1, name="headlamp")
        cbox(p, (0.1, 0.1, 0.24), (s * 0.93, 1.1, 2.12), r=0.02, segs=1, hint="steel", name="lamp bracket")
    side(p, [(-2.2, 0.42), (2.05, 0.42), (2.36, 0.78), (1.7, 1.09), (-2.15, 1.09), (-2.3, 0.85)], 1.46, fil=0.06, name="lower hull")
    # the casemate: wider than the hull, over the track guards, its front plate sloped back
    side(p, [(-1.95, 1.03), (1.62, 1.03), (1.05, 1.5), (-1.85, 1.5)], 1.96, fil=[0.04, 0.04, 0.1, 0.1], r=0.05, name="casemate")
    cbox(p, (0.62, 0.16, 0.12), (0.42, 1.27, 1.36), r=0.03, segs=1, rot=(-0.69, 0, 0), hint="dark", name="driver's visor")
    cbox(p, (0.9, 0.26, 0.46), (0, 1.62, -1.45), r=0.04, segs=1, role="trim", hint="trim", name="stowage box")
    p.cyl(0.08, 0.4, "z", (-0.6, 1.2, -2.15), segs=8, bevel=0.02, hint="rust", name="exhaust")
    for s in (1, -1): cbox(p, (0.1, 0.14, 0.18), (s * 0.45, 0.52, 2.3), r=0.03, segs=1, hint="steel", name="tow hook")
    # the turret (its own mesh)
    t = Piece("turret")
    t.cyl(0.62, 0.52, "y", (0, 0.24, 0), r2=0.54, segs=14, bevel=0.07, role="paint", hint="body", name="turret")
    t.cyl(0.21, 0.2, "y", (-0.18, 0.56, -0.18), segs=10, bevel=0.05, role="paint", hint="body", name="cupola")
    cbox(t, (0.24, 0.05, 0.24), (-0.18, 0.66, -0.18), r=0.02, segs=1, hint="steel", name="hatch")
    cbox(t, (0.56, 0.38, 0.32), (0, 0.26, 0.6), r=0.07, segs=1, role="paint", hint="body", name="mantlet")
    t.cyl(0.075, 1.15, "z", (0, 0.27, 1.25), segs=8, bevel=0.01, hint="steel", name="gun")
    t.cyl(0.1, 0.16, "z", (0, 0.27, 1.8), segs=8, bevel=0.02, hint="steel", name="muzzle")
    cbox(t, (0.06, 0.12, 0.18), (0.32, 0.6, 0.05), r=0.02, segs=1, hint="steel", name="periscope")
    return p, {"turret": t}


def marks_tank_light(C):
    pl = Piece("plating")
    for s in (1, -1):
        sharp(pl, (0.05, 0.36, 2.9), (s * 1.0, 1.26, -0.2), hint="steel", name="side plate")
        for z in (-1.4, -0.2, 1.0): pl.cyl(0.035, 0.03, "x", (s * 1.03, 1.26, z), segs=6, hint="steel", name="bolt")
    on_slope(pl, 2.36, 0.78, 1.7, 1.09, 1.3, 0.06, out=0.04, hint="steel", name="glacis plate")
    sk = Piece("skirts")
    for s in (1, -1):
        sharp(sk, (0.05, 0.44, 4.3), (s * 1.2, 0.76, 0.0), role="trim", hint="trim", name="skirt")
        for z in (-1.6, 0.0, 1.6): cbox(sk, (0.06, 0.1, 0.1), (s * 1.19, 0.98, z), r=0.02, segs=1, hint="steel", name="skirt hanger")
    return {"plating": pl, "skirts": sk}


# ------------------------------------------------------------------------------------------------ 2. medium tank
def _mbt_hull(p, L=3.1, Wl=2.26, Wu=3.06, guard_role="trim", skirt=True):
    """a main battle tank's hull: tracks, a lower hull, an upper hull over the tracks with a long sloped glacis,
    side skirts, engine deck grilles, exhausts and headlamps; L = half the track length"""
    for s in (1, -1):
        track(p, s * 1.22, 0.62, -L, L, 0.95, 0.3, [L * k for k in (-0.72, -0.43, -0.14, 0.14, 0.43, 0.72)])
        if skirt: sharp(p, (0.07, 0.5, 2 * L - 0.25), (s * 1.53, 0.77, 0.05), role=guard_role, hint="trim", name="side skirt")
    side(p, [(-L + 0.05, 0.4), (L - 0.3, 0.4), (L + 0.12, 0.8), (L - 0.2, 1.04), (-L + 0.1, 1.04)], Wl, fil=0.05, name="lower hull")
    side(p, [(-L - 0.02, 0.96), (L + 0.12, 0.96), (L - 1.25, 1.4), (-L + 0.12, 1.42), (-L - 0.05, 1.2)], Wu, fil=[0.05, 0.05, 0.25, 0.12, 0.05], r=0.06, name="upper hull")
    for s in (1, -1):
        p.lamp((s * 1.2, 1.12, L + 0.0), 0.08, 1, name="headlamp")
        p.cyl(0.1, 0.3, "z", (s * 0.75, 1.15, -L - 0.12), segs=8, bevel=0.02, hint="dark", name="exhaust")
    for z in (-L + 0.55, -L + 1.25): sharp(p, (1.9, 0.06, 0.55), (0, 1.43, z), hint="grille", name="engine grille")


def tank_medium(C):
    """a main battle tank: a low hull with a long glacis and skirts, a big angular turret with a commander's cupola, a
    stowage bustle and smoke dischargers, a long gun with a fume bulge and a muzzle sleeve"""
    p = Piece("body")
    _mbt_hull(p)
    t = Piece("turret")
    bot = [(-0.5, 1.6), (0.5, 1.6), (1.3, 0.75), (1.3, -0.9), (1.05, -1.55), (-1.05, -1.55), (-1.3, -0.9), (-1.3, 0.75)]
    top = [(-0.42, 1.28), (0.42, 1.28), (1.08, 0.6), (1.1, -0.8), (0.9, -1.4), (-0.9, -1.4), (-1.1, -0.8), (-1.08, 0.6)]
    loft(t, bot, 0.0, top, 0.62, name="turret")
    cbox(t, (0.8, 0.46, 0.4), (0, 0.32, 1.62), r=0.07, segs=1, role="paint", hint="body", name="mantlet")
    t.cyl(0.095, 3.0, "z", (0, 0.34, 3.2), segs=10, bevel=0.01, hint="steel", name="gun")
    t.cyl(0.16, 0.55, "z", (0, 0.34, 2.75), r2=0.16, segs=10, bevel=0.05, role="paint", hint="body", name="fume extractor")
    t.cyl(0.12, 0.3, "z", (0, 0.34, 4.6), segs=10, bevel=0.03, hint="steel", name="muzzle sleeve")
    t.cyl(0.3, 0.26, "y", (0.48, 0.7, -0.35), segs=12, bevel=0.06, role="paint", hint="body", name="cupola")
    cbox(t, (0.34, 0.05, 0.34), (0.48, 0.84, -0.35), r=0.03, segs=1, hint="steel", name="hatch")
    cbox(t, (0.3, 0.22, 0.3), (-0.55, 0.72, 0.1), r=0.04, segs=1, hint="dark", name="sight")
    cbox(t, (0.2, 0.14, 0.06), (-0.55, 0.74, 0.27), r=0.02, segs=1, hint="glass", name="sight glass")
    cbox(t, (1.8, 0.34, 0.42), (0, 0.38, -1.6), r=0.04, segs=1, role="trim", hint="trim", name="stowage bustle")
    for s in (1, -1):
        for k in range(2):
            t.cyl(0.07, 0.3, "z", (s * (1.08 + k * 0.03), 0.48 + k * 0.15, 0.85), segs=6, bevel=0.01, rot=(-0.5, 0, 0), hint="dark", name="smoke discharger")
    return p, {"turret": t}


def marks_tank_medium(C):
    bl = Piece("blocks")
    # add-on armour blocks: two rows on the glacis, a row along each skirt
    L = 3.1; z0, y0, z1, y1 = L + 0.12, 0.96, L - 1.25, 1.4
    th = math.atan2(z1 - z0, y1 - y0)
    for row in (0.3, 0.68):
        zc, yc = z0 + (z1 - z0) * row, y0 + (y1 - y0) * row
        for i in range(5):
            cube(bl, (0.5, 0.36, 0.12), (-1.1 + i * 0.55, yc + 0.02, zc + 0.01), rot=(th, 0, 0), role="trim", hint="trim", name="armour block")
    for s in (1, -1):
        for i in range(6): cube(bl, (0.1, 0.32, 0.8), (s * 1.6, 0.82, -2.3 + i * 0.9), role="trim", hint="trim", name="skirt block")
    rg = Piece("roofgun")
    tz = -0.3   # the turret's pivot (contract) — the gun sits on the roof behind the cupola
    cbox(rg, (0.3, 0.24, 0.36), (-0.4, 2.12, -0.45 + tz), r=0.04, segs=1, hint="dark", name="roof gun mount")
    rg.cyl(0.04, 0.9, "z", (-0.4, 2.2, 0.15 + tz), segs=6, bevel=0.005, hint="steel", name="roof gun")
    cbox(rg, (0.2, 0.18, 0.06), (-0.4, 2.24, -0.2 + tz), r=0.02, segs=1, hint="steel", name="roof gun shield")
    return {"blocks": bl, "roofgun": rg}


# ------------------------------------------------------------------------------------------------ 3. anti-air tank
def tank_flak(C):
    """an anti-air tank: the medium hull, a squat turret with four autocannons raised high on a cradle between two
    cheeks, a radar dish spinning on a mast at the back (mover dish rides on the turret)"""
    p = Piece("body")
    _mbt_hull(p, L=3.0)
    t = Piece("turret")
    bot = [(-0.7, 1.25), (0.7, 1.25), (1.3, 0.5), (1.3, -1.1), (-1.3, -1.1), (-1.3, 0.5)]
    top = [(-0.6, 1.0), (0.6, 1.0), (1.12, 0.4), (1.12, -0.95), (-1.12, -0.95), (-1.12, 0.4)]
    loft(t, bot, 0.0, top, 0.55, name="turret")
    E = -0.95   # cannon elevation (about x)
    for s in (1, -1):
        cbox(t, (0.5, 0.85, 1.0), (s * 0.78, 0.85, 0.15), r=0.08, segs=1, role="paint", hint="body", name="gun cheek")
        for k in (-1, 1):
            x = s * 0.78 + k * 0.13
            a = (x, 1.0, 0.25); b = (x, 1.0 + 2.1 * math.sin(-E), 0.25 + 2.1 * math.cos(-E))
            rod(t, a, b, 0.055, segs=6, hint="steel", name="autocannon")
            rod(t, (x, a[1] + 1.5 * math.sin(-E), a[2] + 1.5 * math.cos(-E)), (x, a[1] + 1.7 * math.sin(-E), a[2] + 1.7 * math.cos(-E)), 0.085, segs=6, hint="dark", name="flash hider")
    cbox(t, (1.0, 0.5, 0.7), (0, 0.72, 0.0), r=0.08, segs=1, role="trim", hint="trim", name="cradle")
    cbox(t, (0.3, 1.0, 0.3), (0, 1.0, -0.85), r=0.05, segs=1, hint="steel", name="radar mast")
    for s in (1, -1): cbox(t, (0.12, 0.2, 0.3), (s * 1.18, 0.46, 0.55), r=0.03, segs=1, hint="lamp", name="spotlight")
    d = Piece("dish")
    # the dish faces forward and a little up; built round the mast top
    d.lathe([(0.17, 0.0), (0.45, 0.08), (0.72, 0.22), (0.74, 0.3), (0.45, 0.17), (0.17, 0.1)], "z", (0, 0.45, 0.1), segs=12, rot=None, role="trim", hint="trim", name="radar dish")
    rod(d, (0, 0.45, 0.1), (0, 0.45, 0.62), 0.03, segs=5, hint="steel", name="feed arm")
    d.ball(0.07, (0, 0.45, 0.64), segs=8, rings=4, hint="light", name="feed horn")
    cbox(d, (0.24, 0.5, 0.24), (0, 0.15, 0.0), r=0.04, segs=1, hint="dark", name="dish yoke")
    return p, {"turret": t, "dish": d}


# ------------------------------------------------------------------------------------------------ 4. towed field gun
def fieldgun(C):
    """a towed field gun: two disc wheels on an axle, a sloped gun shield, the cradle with recoil cylinders, a long
    barrel, two split trails spread to spades on the ground, a towing eye"""
    p = Piece("body")
    W = C["wheels"][0]; y = W["r"]; wx = abs(W["at"][0])
    p.cyl(0.07, 2 * wx - 0.1, "x", (0, y, 0), segs=8, bevel=0.01, hint="steel", name="axle")
    # the shield: a front outline (x, y) with a notch for the barrel, leaning back
    shield = [(-0.95, 0.35), (0.95, 0.35), (0.95, 1.2), (0.55, 1.42), (0.16, 1.42), (0.16, 1.05), (-0.16, 1.05), (-0.16, 1.42), (-0.55, 1.42), (-0.95, 1.2)]
    p.prism(shield, 0.08, at=(0, 0, 0.42), plane="xy", fil=[0.06, 0.06, 0.1, 0.06, 0, 0.0, 0.0, 0, 0.06, 0.1], r=0.025, segs=1, rot=(-0.18, 0, 0), role="paint", hint="body", name="gun shield")
    for s in (1, -1): sharp(p, (0.06, 0.7, 0.4), (s * 0.95, 0.85, 0.2), rot=(-0.18, s * 0.5, 0), role="paint", hint="body", name="shield wing")
    cbox(p, (0.6, 0.4, 1.1), (0, 0.92, -0.05), r=0.07, segs=1, role="paint", hint="body", name="cradle")
    for s in (1, -1): p.cyl(0.07, 1.2, "z", (s * 0.18, 0.84, 0.2), segs=8, bevel=0.02, hint="steel", name="recoil cylinder")
    p.cyl(0.075, 2.55, "z", (0, 1.15, 1.6), segs=10, bevel=0.01, hint="steel", name="barrel")
    p.cyl(0.11, 0.6, "z", (0, 1.15, 0.5), segs=10, bevel=0.03, role="paint", hint="body", name="breech jacket")
    cbox(p, (0.34, 0.34, 0.32), (0, 1.12, -0.6), r=0.05, segs=1, hint="steel", name="breech")
    cbox(p, (0.4, 0.06, 0.4), (0, 0.72, -0.15), r=0.02, segs=1, hint="steel", name="seat plate")
    # split trails: two box beams from the axle out and back to spades
    for s in (1, -1):
        bone(p, (s * 0.25, 0.55, -0.2), (s * 0.78, 0.18, -1.92), 0.16, 0.2, r=0.04, role="paint", hint="body", name="trail")
        cbox(p, (0.34, 0.36, 0.08), (s * 0.8, 0.2, -1.98), r=0.02, segs=1, rot=(0.3, 0, 0), hint="steel", name="spade")
        cbox(p, (0.08, 0.24, 0.24), (s * 0.78, y, 0.0), r=0.02, segs=1, hint="steel", name="wheel bracket")
    p.torus(0.08, 0.025, "x", (0.8, 0.42, -2.0), segs=8, tsegs=4, hint="steel", name="towing eye")
    return p, {}


def marks_fieldgun(C):
    h = Piece("heavy")
    h.cyl(0.11, 1.6, "z", (0, 1.15, 1.6), segs=10, bevel=0.02, role="paint", hint="body", name="heavy barrel")
    cbox(h, (0.36, 0.22, 0.34), (0, 1.15, 2.85), r=0.04, segs=1, hint="steel", name="muzzle brake")
    for s in (1, -1): cube(h, (0.03, 0.12, 0.08), (s * 0.18, 1.15, 2.85), hint="dark", name="brake port")
    return {"heavy": h}


def gun_wheel(r, w):
    """the field gun's wheel: a fat rubber tyre on a steel disc in the body colour, a bolted hub"""
    from vk_lib import fillet
    p = Piece("wheel")
    ri = r * 0.62
    sec = fillet([(ri, -w / 2), (r, -w / 2), (r, w / 2), (ri, w / 2)], [0, 0.06, 0.06, 0], 2)
    p.lathe(sec, "x", (0, 0, 0), segs=16, hint="tread", name="tyre")
    p.cyl(ri + 0.015, w * 0.78, "x", segs=14, bevel=0.03, role="paint", hint="rim", name="disc")
    p.cyl(ri * 0.42, w * 0.5, "x", (w * 0.32, 0, 0), r2=ri * 0.3, segs=10, bevel=0.02, hint="steel", name="hub")
    for i in range(6):
        a = i / 6 * 2 * PI
        cube(p, (0.04, 0.05, 0.05), (w * 0.4, math.sin(a) * ri * 0.66, math.cos(a) * ri * 0.66), hint="steel", name="wheel bolt")
    return p


# ------------------------------------------------------------------------------------------------ 5. self-propelled howitzer
def howitzer(C):
    """self-propelled artillery: a long tracked hull with the driver up front, a big boxy turret at the back, a very
    long barrel raised high with a fume bulge and a muzzle brake, recoil cylinders, a travel lock, spades at the back"""
    p = Piece("body")
    L = 3.4
    for s in (1, -1):
        track(p, s * 1.22, 0.62, -L, L, 0.95, 0.3, [L * k for k in (-0.75, -0.45, -0.15, 0.15, 0.45, 0.75)])
        sharp(p, (0.07, 0.42, 2 * L - 0.3), (s * 1.53, 0.8, 0.0), role="trim", hint="trim", name="side skirt")
    side(p, [(-L + 0.05, 0.4), (L - 0.3, 0.4), (L + 0.1, 0.8), (L - 0.2, 1.04), (-L + 0.1, 1.04)], 2.26, fil=0.05, name="lower hull")
    side(p, [(-L - 0.02, 0.96), (L + 0.1, 0.96), (L - 0.9, 1.45), (-L + 0.1, 1.45), (-L - 0.05, 1.2)], 3.06, fil=[0.05, 0.05, 0.2, 0.1, 0.05], r=0.06, name="upper hull")
    cbox(p, (0.7, 0.3, 0.6), (0.7, 1.58, 2.0), r=0.06, segs=1, role="paint", hint="body", name="driver's hood")
    cbox(p, (0.5, 0.12, 0.05), (0.7, 1.62, 2.31), r=0.02, segs=1, hint="glass", name="driver's window")
    for s in (1, -1):
        p.lamp((s * 1.15, 1.12, L), 0.08, 1, name="headlamp")
        cbox(p, (0.6, 0.5, 0.12), (s * 0.85, 0.7, -L - 0.0), r=0.03, segs=1, hint="steel", name="spade")
    t = Piece("turret")
    bot = [(-1.35, 1.4), (1.35, 1.4), (1.45, -1.6), (-1.45, -1.6)]
    top = [(-1.2, 1.15), (1.2, 1.15), (1.3, -1.5), (-1.3, -1.5)]
    loft(t, bot, 0.0, top, 1.15, name="turret")
    E = 0.33
    tz, ty = 1.3, 0.62
    tip = (0, ty + 5.0 * math.sin(E), tz + 5.0 * math.cos(E))
    rod(t, (0, ty, tz - 0.2), tip, 0.13, segs=10, hint="steel", name="barrel")
    at = lambda d: (0, ty + d * math.sin(E), tz + d * math.cos(E))
    rod(t, at(1.6), at(2.2), 0.2, segs=10, role="paint", hint="body", name="fume extractor")
    rod(t, at(4.75), at(5.15), 0.2, segs=8, hint="dark", name="muzzle brake")
    for s in (1, -1): rod(t, (s * 0.2, ty - 0.12, tz - 0.1), (s * 0.2, ty - 0.12 + 1.3 * math.sin(E), tz - 0.1 + 1.3 * math.cos(E)), 0.07, segs=6, hint="steel", name="recoil cylinder")
    cbox(t, (0.9, 0.7, 0.4), (0, 0.6, 1.35), r=0.08, segs=1, role="paint", hint="body", name="mantlet")
    t.cyl(0.3, 0.24, "y", (0.75, 1.24, -0.4), segs=12, bevel=0.06, role="paint", hint="body", name="cupola")
    cbox(t, (0.34, 0.05, 0.34), (0.75, 1.37, -0.4), r=0.03, segs=1, hint="steel", name="hatch")
    cbox(t, (1.8, 0.36, 0.3), (0, 0.55, -1.7), r=0.04, segs=1, role="trim", hint="trim", name="ammunition door")
    for s in (1, -1): sharp(t, (0.06, 0.5, 1.6), (s * 1.42, 0.55, -0.4), role="trim", hint="trim", name="turret side box")
    return p, {"turret": t}


def marks_howitzer(C):
    lg = Piece("long")
    E, tz, ty = 0.33, 1.3, 0.62
    tzw, tyw = -1.0, 1.42      # the turret's pivot (contract): marks are in model space
    at = lambda d: (0, tyw + ty + d * math.sin(E), tzw + tz + d * math.cos(E))
    rod(lg, at(5.05), at(6.4), 0.12, segs=10, hint="steel", name="barrel extension")
    rod(lg, at(6.25), at(6.75), 0.21, segs=8, hint="dark", name="long muzzle brake")
    rod(lg, at(3.4), at(3.8), 0.17, segs=10, role="paint", hint="body", name="barrel collar")
    return {"long": lg}


# ------------------------------------------------------------------------------------------------ 6. hover ray tank
def ray_tank(C):
    """a future hover tank: a wedge hull floating 0.4 m up on four glowing hover pads in armoured pods, light strips
    along its flanks, tail fins; a low emitter turret with ringed coils and a crystal ray lens"""
    p = Piece("body")
    H0 = 0.4                                  # the hover gap: nothing below this
    # the wedge: a long low nose rising to a raised back deck
    side(p, [(-2.85, H0 + 0.45), (2.4, H0 + 0.35), (3.0, H0 + 0.55), (2.6, H0 + 0.75), (-0.9, H0 + 1.25), (-2.9, H0 + 1.2)], 2.3, fil=[0.1, 0.25, 0.15, 0.3, 0.3, 0.12], r=0.08, name="wedge hull")
    # four pad pods at the corners, each with a glowing pad underneath
    for s in (1, -1):
        for z in (-1.95, 1.75):
            cbox(p, (0.8, 0.5, 1.2), (s * 1.25, H0 + 0.32, z), r=0.16, segs=2, role="trim", hint="trim", name="pad pod")
            glow_disc(p, 0.3, (s * 1.25, H0 + 0.05, z), name="hover pad", h=0.08)
        sharp(p, (0.06, 0.08, 3.4), (s * 1.16, H0 + 0.78, -0.25), hint="light", name="light strip")
        sharp(p, (0.08, 0.55, 0.7), (s * 0.85, H0 + 1.35, -2.55), rot=(-0.45, 0, s * 0.35), role="trim", hint="trim", name="tail fin")
    sharp(p, (1.2, 0.06, 0.6), (0, H0 + 1.22, -2.3), hint="grille", name="vent")
    p.cyl(0.95, 0.3, "y", (0, 1.42, -0.2), segs=14, bevel=0.05, hint="dark", name="turret ring")
    cbox(p, (1.0, 0.1, 0.06), (0, H0 + 0.62, 2.96), r=0.02, segs=1, hint="light", name="nose light")
    t = Piece("turret")
    bot = [(-0.5, 1.35), (0.5, 1.35), (1.05, 0.5), (1.0, -1.0), (-1.0, -1.0), (-1.05, 0.5)]
    top = [(-0.36, 1.05), (0.36, 1.05), (0.8, 0.35), (0.76, -0.82), (-0.76, -0.82), (-0.8, 0.35)]
    loft(t, bot, 0.0, top, 0.5, name="turret")
    t.cyl(0.2, 1.6, "z", (0, 0.3, 1.9), segs=10, bevel=0.03, hint="dark", name="emitter barrel")
    for z in (1.45, 1.9, 2.35): t.torus(0.22, 0.05, "z", (0, 0.3, z), segs=12, tsegs=4, hint="light", name="coil ring")
    t.cyl(0.3, 0.3, "z", (0, 0.3, 2.75), r2=0.24, segs=10, bevel=0.05, role="trim", hint="trim", name="lens collar")
    t.lathe([(0.0, -0.05), (0.22, 0.05), (0.14, 0.3), (0.0, 0.42)], "z", (0, 0.3, 2.85), segs=8, hint="light", name="ray lens", closed=False)
    sharp(t, (0.9, 0.05, 0.08), (0, 0.5, 0.2), hint="light", name="turret light")
    cbox(t, (0.4, 0.2, 0.4), (-0.4, 0.58, -0.4), r=0.05, segs=1, hint="dark", name="sensor block")
    return p, {"turret": t}


def marks_ray_tank(C):
    hv = Piece("heavy")
    o = (0, 1.55, -0.2)    # the turret's pivot (contract)
    for s in (1, -1):
        cbox(hv, (0.36, 0.36, 1.0), (s * 1.05 + o[0], 0.3 + o[1], 0.3 + o[2]), r=0.08, segs=1, role="trim", hint="trim", name="side emitter")
        hv.cyl(0.1, 0.7, "z", (s * 1.05, 0.3 + o[1], 1.0 + o[2]), segs=8, bevel=0.02, hint="dark", name="side emitter barrel")
        hv.ball(0.11, (s * 1.05, 0.3 + o[1], 1.36 + o[2]), segs=8, rings=4, hint="light", name="side lens")
    return {"heavy": hv}


# ------------------------------------------------------------------------------------------------ legs (walker, destroyer, sparker)
def leg_parts(C, prefix):
    """the contract's leg movers for one leg: thigh, shin, foot (foot may be missing)"""
    m = {mv["name"]: mv for mv in C["movers"]}
    return m.get(prefix + "_thigh"), m.get(prefix + "_shin"), m.get(prefix + "_foot")


def _ankle(C, prefix):
    return next(l["ankle"] for l in C["gait"]["legs"] if l["thigh"] == prefix + "_thigh")


# ------------------------------------------------------------------------------------------------ 7. walker
def walker(C):
    """a two-legged war walker ~5 m tall: a pelvis block (the body) carries a turning armoured cockpit (turret) with
    two arm cannons; reverse-jointed legs (thigh forward to the knee, shin back to the ankle) on big clawed feet"""
    p = Piece("body")
    cbox(p, (1.3, 0.7, 1.15), (0, 3.1, 0.0), r=0.14, segs=2, role="trim", hint="trim", name="pelvis")
    p.cyl(0.55, 0.3, "y", (0, 3.4, 0.0), segs=14, bevel=0.05, hint="dark", name="turret ring")
    cbox(p, (0.7, 0.4, 0.4), (0, 2.75, -0.45), r=0.08, segs=1, hint="dark", name="hip motor")
    for s in (1, -1): cbox(p, (0.3, 0.5, 0.6), (s * 0.55, 2.85, 0.4), r=0.06, segs=1, hint="steel", name="hip guard")
    movers = {}
    for side_, s in (("l", 1), ("r", -1)):
        th, sh, ft = leg_parts(C, side_)
        H, K, A = th["at"], sh["at"], ft["at"]
        t = Piece(th["name"])
        t.cyl(0.34, 0.52, "x", (0, 0, 0), segs=12, bevel=0.06, hint="dark", name="hip joint")
        bone(t, (0, 0, 0), sub(K, H), 0.46, 0.58, r=0.1, role="paint", name="thigh armour")
        sharp(t, (0.08, 0.5, 0.4), (s * 0.26, -0.55, 0.32), rot=(-0.5, 0, 0), role="trim", hint="trim", name="thigh plate")
        movers[th["name"]] = t
        k = Piece(sh["name"])
        k.cyl(0.28, 0.5, "x", (0, 0, 0), segs=12, bevel=0.05, hint="dark", name="knee joint")
        a = sub(A, K)
        bone(k, (0, -0.1, -0.05), a, 0.34, 0.42, r=0.08, role="paint", name="shin")
        rod(k, (0, -0.2, 0.18), (0, a[1] * 0.7, a[2] * 0.7 + 0.18), 0.07, segs=6, hint="steel", name="piston")
        cbox(k, (0.36, 0.3, 0.2), (0, -0.05, 0.25), r=0.06, segs=1, role="trim", hint="trim", name="knee cap")
        movers[sh["name"]] = k
        f = Piece(ft["name"])
        f.cyl(0.2, 0.42, "x", (0, 0, 0), segs=10, bevel=0.04, hint="dark", name="ankle joint")
        y0 = -A[1]
        cbox(f, (0.72, 0.3, 1.25), (0, y0 + 0.17, 0.3), r=0.1, segs=1, role="paint", name="foot")
        for dx in (-0.22, 0.0, 0.22): cbox(f, (0.18, 0.2, 0.42), (dx, y0 + 0.1, 1.0), r=0.06, segs=1, hint="steel", name="toe claw")
        cbox(f, (0.3, 0.2, 0.4), (0, y0 + 0.1, -0.45), r=0.06, segs=1, hint="steel", name="heel spur")
        bone(f, (0, 0, 0), (0, y0 + 0.3, 0.2), 0.3, 0.3, r=0.06, hint="dark", name="ankle strut")
        movers[ft["name"]] = f
    # the cockpit (turret): an armoured wedge with a vision slit, two arm cannons, a sensor head, vents
    T = Piece("turret")
    bot = [(-0.85, -0.75), (0.85, -0.75), (0.95, 0.5), (0.45, 1.15), (-0.45, 1.15), (-0.95, 0.5)]
    top = [(-0.7, -0.6), (0.7, -0.6), (0.75, 0.35), (0.35, 0.8), (-0.35, 0.8), (-0.75, 0.35)]
    loft(T, bot, 0.0, top, 1.0, name="cockpit")
    sharp(T, (0.66, 0.12, 0.06), (0, 0.62, 1.0), rot=(-0.5, 0, 0), hint="glass", name="vision slit")
    for s in (1, -1):
        T.cyl(0.26, 0.4, "x", (s * 1.0, 0.55, 0.1), segs=12, bevel=0.05, hint="dark", name="shoulder joint")
        cbox(T, (0.42, 0.44, 1.5), (s * 1.3, 0.48, 0.45), r=0.1, segs=1, role="paint", name="arm cannon")
        T.cyl(0.11, 0.8, "z", (s * 1.3, 0.48, 1.55), segs=8, bevel=0.02, hint="steel", name="cannon barrel")
        T.cyl(0.15, 0.2, "z", (s * 1.3, 0.48, 1.9), segs=8, bevel=0.03, hint="dark", name="muzzle")
        sharp(T, (0.06, 0.3, 0.9), (s * 1.53, 0.5, 0.35), hint="light", name="arm light")
    cbox(T, (0.4, 0.26, 0.4), (0.3, 1.1, -0.15), r=0.08, segs=1, role="trim", hint="trim", name="sensor head")
    cbox(T, (0.26, 0.08, 0.05), (0.3, 1.12, 0.06), r=0.02, segs=1, hint="light", name="sensor eye")
    rod(T, (-0.4, 0.95, -0.4), (-0.4, 1.65, -0.45), 0.025, segs=5, hint="steel", name="antenna")
    sharp(T, (1.0, 0.4, 0.06), (0, 0.5, -0.75), hint="grille", name="back vent")
    movers["turret"] = T
    return p, movers


def marks_walker(C):
    o = (0, 3.5, 0.0)    # the turret's pivot (contract)
    sh = Piece("shoulder")
    for s in (1, -1):
        cbox(sh, (0.5, 0.42, 0.8), (s * 0.95, o[1] + 1.25, o[2] - 0.05), r=0.08, segs=1, role="trim", hint="trim", name="rocket pod")
        for dx in (-0.12, 0.12):
            for dy in (-0.1, 0.1): sh.cyl(0.07, 0.06, "z", (s * 0.95 + dx, o[1] + 1.25 + dy, o[2] + 0.36), segs=6, hint="dark", name="rocket tube")
        cbox(sh, (0.2, 0.3, 0.3), (s * 0.85, o[1] + 0.95, o[2] - 0.05), r=0.04, segs=1, hint="steel", name="pod mount")
    pl = Piece("plates")
    sharp(pl, (1.1, 0.6, 0.08), (0, 2.85, 0.6), rot=(0.2, 0, 0), hint="steel", name="front plate")
    for s in (1, -1): sharp(pl, (0.08, 0.6, 0.9), (s * 0.7, 2.85, -0.1), hint="steel", name="side plate")
    sharp(pl, (1.1, 0.5, 0.08), (0, 2.95, -0.62), rot=(-0.2, 0, 0), hint="steel", name="back plate")
    return {"shoulder": sh, "plates": pl}


# ------------------------------------------------------------------------------------------------ 8. destroyer
def destroyer(C):
    """a big four-legged assault machine: a heavy armoured body on four crab legs (thighs up and out to high knees,
    long shins down to round pads), a turning torso with twin beam cannons, a sensor head and a glowing reactor"""
    p = Piece("body")
    side(p, [(-2.6, 2.3), (2.4, 2.3), (2.85, 2.85), (2.4, 3.5), (-2.4, 3.55), (-2.75, 2.9)], 2.8, fil=0.2, r=0.1, role="paint", name="body")
    for s in (1, -1):
        for z in (-2.0, 2.0): p.cyl(0.5, 0.6, "x", (s * 1.42, 3.0, z), segs=14, bevel=0.08, hint="dark", name="hip housing")
        sharp(p, (0.08, 0.5, 3.0), (s * 1.42, 2.85, 0.0), role="trim", hint="trim", name="flank plate")
        sharp(p, (0.05, 0.08, 2.6), (s * 1.44, 3.15, 0.0), hint="light", name="flank light")
    p.cyl(1.05, 0.3, "y", (0, 3.6, 0.2), segs=16, bevel=0.06, hint="dark", name="turret ring")
    for s in (1, -1): p.lamp((s * 0.8, 3.0, 2.82), 0.12, 1, name="headlamp")
    movers = {}
    for nm in ("fl", "fr", "bl", "br"):
        th, sh, _ = leg_parts(C, nm)
        H, K = th["at"], sh["at"]; F = _ankle(C, nm)
        s = 1 if H[0] > 0 else -1
        t = Piece(th["name"])
        t.cyl(0.42, 0.7, "x", (s * 0.1, 0, 0), segs=12, bevel=0.06, hint="dark", name="hip joint")
        bone(t, (0, 0, 0), sub(K, H), 0.55, 0.62, r=0.12, role="paint", name="thigh")
        movers[th["name"]] = t
        k = Piece(sh["name"])
        k.cyl(0.38, 0.66, "x", (0, 0, 0), segs=12, bevel=0.06, hint="dark", name="knee joint")
        f = sub(F, K)
        bone(k, (0, 0, 0), (f[0], f[1] + 0.45, f[2]), 0.48, 0.54, r=0.1, role="paint", name="shin")
        bone(k, (0, -0.4, 0), (f[0] * 0.5, f[1] * 0.5, f[2] * 0.5), 0.62, 0.66, r=0.1, role="trim", hint="trim", name="shin guard")
        k.cyl(0.6, 0.4, "y", (f[0], f[1] + 0.2, f[2]), r2=0.48, segs=12, bevel=0.08, hint="steel", name="foot pad")
        movers[sh["name"]] = k
    T = Piece("turret")
    bot = [(-1.3, -1.2), (1.3, -1.2), (1.4, 0.6), (0.8, 1.4), (-0.8, 1.4), (-1.4, 0.6)]
    top = [(-1.05, -1.0), (1.05, -1.0), (1.1, 0.4), (0.6, 1.0), (-0.6, 1.0), (-1.1, 0.4)]
    loft(T, bot, 0.0, top, 1.3, name="torso")
    cbox(T, (0.8, 0.5, 0.7), (0, 1.45, 0.45), r=0.14, segs=2, role="trim", hint="trim", name="sensor head")
    sharp(T, (0.6, 0.12, 0.08), (0, 1.48, 0.82), hint="light", name="visor")
    for s in (1, -1):
        T.cyl(0.4, 0.4, "x", (s * 1.4, 0.85, 0.0), segs=12, bevel=0.06, hint="dark", name="shoulder")
        cbox(T, (0.7, 0.7, 2.2), (s * 1.85, 0.85, 0.6), r=0.14, segs=2, role="paint", name="beam cannon")
        T.cyl(0.18, 1.2, "z", (s * 1.85, 0.85, 2.2), segs=10, bevel=0.03, hint="dark", name="emitter barrel")
        for z in (2.15,): T.torus(0.22, 0.06, "z", (s * 1.85, 0.85, z), segs=10, tsegs=4, hint="light", name="coil ring")
        T.ball(0.2, (s * 1.85, 0.85, 2.85), segs=8, rings=4, hint="light", name="emitter tip")
        sharp(T, (0.06, 0.4, 1.6), (s * 2.21, 0.85, 0.5), hint="light", name="cannon light")
    T.cyl(0.42, 0.7, "z", (0, 0.75, -1.25), segs=12, bevel=0.06, hint="dark", name="reactor")
    glow_disc(T, 0.3, (0, 0.75, -1.6), axis="z", name="reactor core")
    rod(T, (-0.7, 1.2, -0.7), (-0.7, 2.1, -0.75), 0.035, segs=5, hint="steel", name="antenna")
    movers["turret"] = T
    return p, movers


# ------------------------------------------------------------------------------------------------ 15. sparker (walking bomb)
def sparker(C):
    """a walking bomb: a round riveted casing with a glowing core showing through a band and a crown window, a fuse
    cap with a spark, on four short spider legs"""
    p = Piece("body")
    c = (0, 0.86, 0)
    p.ball(0.48, c, segs=14, rings=8, role="paint", hint="body", name="casing")
    p.torus(0.48, 0.07, "y", c, segs=16, tsegs=4, hint="light", name="core band")
    p.ball(0.2, (0, 1.28, 0), scale=(1, 0.55, 1), segs=10, rings=4, hint="light", name="core window")
    p.cyl(0.24, 0.1, "y", (0, 1.27, 0), segs=12, bevel=0.03, role="trim", hint="trim", name="crown ring")
    p.cyl(0.07, 0.2, "y", (0.2, 1.38, -0.1), segs=6, bevel=0.02, hint="dark", name="fuse cap")
    p.ball(0.06, (0.2, 1.5, -0.1), segs=6, rings=3, hint="amber", name="spark")
    p.cyl(0.3, 0.12, "y", (0, 0.42, 0), segs=12, bevel=0.03, hint="dark", name="leg ring")
    movers = {}
    for nm in ("fl", "fr", "bl", "br"):
        th, sh, _ = leg_parts(C, nm)
        H, K = th["at"], sh["at"]; F = _ankle(C, nm)
        t = Piece(th["name"])
        bone(t, (0, 0, 0), sub(K, H), 0.1, 0.12, r=0.03, role="trim", hint="trim", name="upper leg")
        movers[th["name"]] = t
        k = Piece(sh["name"])
        k.ball(0.08, (0, 0, 0), segs=8, rings=4, hint="dark", name="knee joint")
        f = sub(F, K)
        bone(k, (0, 0, 0), (f[0], f[1] + 0.06, f[2]), 0.08, 0.1, r=0.025, hint="steel", name="lower leg")
        k.cyl(0.07, 0.06, "y", (f[0], f[1] + 0.03, f[2]), segs=8, bevel=0.015, hint="dark", name="foot tip")
        movers[sh["name"]] = k
    return p, movers


def marks_sparker(C):
    b = Piece("big")
    for y in (0.62, 1.1): b.torus(0.47 if y < 0.8 else 0.44, 0.06, "y", (0, y, 0), segs=16, tsegs=4, role="trim", hint="trim", name="casing band")
    for i in range(4):
        a = i / 4 * 2 * PI + PI / 4
        cbox(b, (0.08, 0.5, 0.26), (math.sin(a) * 0.49, 0.86, math.cos(a) * 0.49), r=0.03, segs=1, rot=(0, a, 0), hint="steel", name="casing plate")
    return {"big": b}


# ------------------------------------------------------------------------------------------------ 9. attack helicopter
def _blade(p, R, w, t, a, y=0.0, root=0.25, hint="dark", name="rotor blade", droop=0.0):
    """one rotor blade from the hub out to R at angle a (about y), a slight pitch"""
    c = (R + root) / 2
    return sharp(p, (w, t, R - root), (math.sin(a) * c, y, math.cos(a) * c), rot=(0, a, 0), hint=hint, name=name)


def helicopter(C):
    """an attack helicopter: a slim armoured fuselage with a stepped tandem cockpit, stub wings, a chin gun, engine
    pods by the rotor mast, a long tail boom with a fin and tailplane; skids; main rotor and tail rotor spin"""
    p = Piece("body")
    p.lathe([(0.0, -5.2), (0.18, -5.05), (0.22, -4.4), (0.26, -3.7), (0.3, -3.0), (0.38, -2.1), (0.45, -1.2), (0.75, -0.6), (0.9, 0.4), (0.82, 1.6), (0.6, 2.6), (0.32, 3.15), (0.0, 3.3)],
            "z", (0, 1.25, 0), segs=12, role="paint", hint="body", name="fuselage", closed=False)
    # tandem canopy: front gunner low, pilot behind and higher
    p.ball(0.55, (0, 1.75, 1.65), scale=(0.9, 0.75, 1.5), segs=12, rings=6, hint="glass", name="gunner canopy")
    p.ball(0.6, (0, 2.0, 0.55), scale=(0.95, 0.8, 1.4), segs=12, rings=6, hint="glass", name="pilot canopy")
    sharp(p, (0.08, 0.5, 0.06), (0, 2.08, 1.1), hint="dark", name="canopy frame")
    # engine pods either side of the mast, an intake and exhaust
    for s in (1, -1):
        cbox(p, (0.5, 0.5, 1.7), (s * 0.68, 1.95, -0.55), r=0.18, segs=2, role="trim", hint="trim", name="engine pod")
        p.cyl(0.16, 0.2, "z", (s * 0.7, 1.98, -1.45), segs=8, bevel=0.03, hint="dark", name="exhaust")
        # stub wing with a pylon
        sharp(p, (1.5, 0.1, 0.7), (s * 1.3, 1.25, -0.2), rot=(0, 0, s * -0.08), role="paint", hint="body", name="stub wing")
        cbox(p, (0.12, 0.3, 0.4), (s * 1.55, 1.05, -0.2), r=0.03, segs=1, hint="steel", name="pylon")
        # skids
        rod(p, (s * 0.85, 0.06, -1.2), (s * 0.85, 0.06, 1.4), 0.06, segs=6, hint="steel", name="skid")
        for z in (-0.7, 0.8): rod(p, (s * 0.85, 0.06, z), (s * 0.42, 0.75, z), 0.05, segs=5, hint="steel", name="skid strut")
    p.cyl(0.32, 0.6, "y", (0, 2.45, -0.3), segs=10, bevel=0.06, hint="dark", name="rotor mast")
    # chin gun
    p.ball(0.24, (0, 0.72, 2.55), segs=8, rings=5, hint="dark", name="chin turret")
    p.cyl(0.05, 0.9, "z", (0, 0.62, 3.05), segs=6, bevel=0.01, hint="steel", name="chin gun")
    # tail: fin, tailplane, tail rotor housing
    sharp(p, (0.1, 1.2, 0.8), (0, 2.05, -4.85), rot=(-0.3, 0, 0), role="trim", hint="trim", name="tail fin")
    sharp(p, (1.8, 0.08, 0.5), (0, 1.45, -4.6), role="trim", hint="trim", name="tailplane")
    p.cyl(0.12, 0.3, "x", (0.12, 2.35, -5.05), segs=8, bevel=0.02, hint="dark", name="tail rotor hub")
    cbox(p, (0.06, 0.05, 0.4), (0, 1.15, 3.2), r=0.01, segs=1, hint="light", name="nose light")
    rotor = Piece("rotor")
    rotor.cyl(0.24, 0.2, "y", (0, 0, 0), segs=10, bevel=0.04, hint="dark", name="rotor hub")
    for i in range(4): _blade(rotor, 5.0, 0.42, 0.07, i / 4 * 2 * PI + PI / 4)
    tail = Piece("tail_rotor")
    tail.cyl(0.1, 0.12, "x", (0, 0, 0), segs=8, bevel=0.02, hint="dark", name="tail hub")
    for i in range(4):
        a = i / 4 * 2 * PI
        sharp(tail, (0.04, 0.14, 0.82), (0.02, math.sin(a) * 0.47, math.cos(a) * 0.47), rot=(-a, 0, 0), hint="dark", name="tail blade")
    return p, {"rotor": rotor, "tail_rotor": tail}


def marks_helicopter(C):
    r = Piece("rockets")
    for s in (1, -1):
        for dx in (0.0,):
            r.cyl(0.24, 1.2, "z", (s * 1.55 + dx, 0.72, -0.1), segs=10, bevel=0.06, role="trim", hint="trim", name="rocket pod")
            glow_disc(r, 0.16, (s * 1.55, 0.72, 0.5), axis="z", hint="dark", name="pod tubes")
        r.cyl(0.08, 0.9, "z", (s * 2.05, 1.15, 0.0), segs=6, bevel=0.02, hint="steel", name="missile")
        cbox(r, (0.06, 0.16, 0.3), (s * 2.05, 1.24, -0.1), r=0.01, segs=1, hint="steel", name="missile rail")
    return {"rockets": r}


# ------------------------------------------------------------------------------------------------ 10. heavy twin-rotor helicopter
def heli_heavy(C):
    """a heavy twin-rotor bomber helicopter: a long boxy fuselage, a nose cockpit, a tall rear rotor pylon, engine pods
    on the pylon, a belly bomb bay with its doors, fixed wheels; two rotors turning opposite ways"""
    p = Piece("body")
    side(p, [(-5.2, 0.55), (4.2, 0.55), (5.0, 1.0), (5.1, 1.9), (4.4, 2.75), (-5.1, 2.75), (-5.5, 1.6)], 2.3, fil=[0.3, 0.4, 0.4, 0.5, 0.4, 0.3, 0.5], r=0.18, name="fuselage")
    on_slope(p, 5.02, 2.0, 4.55, 2.56, 1.7, 0.08, out=0.0, hint="glass", name="windscreen")
    for s in (1, -1): sharp(p, (0.08, 0.5, 1.2), (s * 1.12, 2.15, 3.8), hint="glass", name="side window")
    # front rotor pylon (over the cockpit) and the tall rear pylon
    cbox(p, (1.2, 0.7, 1.6), (0, 3.0, 3.2), r=0.25, segs=2, role="trim", hint="trim", name="front pylon")
    side(p, [(-5.4, 2.6), (-2.6, 2.6), (-3.3, 4.2), (-5.6, 4.2)], 1.3, fil=0.25, r=0.12, role="trim", hint="trim", name="rear pylon")
    for s in (1, -1):
        p.cyl(0.42, 1.8, "z", (s * 0.95, 3.6, -3.8), segs=12, bevel=0.1, role="paint", hint="body", name="engine pod")
        p.cyl(0.28, 0.1, "z", (s * 0.95, 3.6, -2.92), segs=10, bevel=0.0, hint="grille", name="engine intake")
        # bomb bay doors (closed, a seam) and the wheels on short legs
        sharp(p, (0.9, 0.06, 3.2), (s * 0.48, 0.545, -0.4), hint="dark", name="bomb bay door")
        for z in (2.8, -3.6):
            p.cyl(0.4, 0.3, "x", (s * 1.25, 0.4, z), segs=12, bevel=0.06, hint="rubber", name="landing wheel")
            cbox(p, (0.22, 0.5, 0.3), (s * 1.08, 0.75, z), r=0.04, segs=1, hint="steel", name="wheel leg")
    p.cyl(0.35, 0.5, "y", (0, 3.45, 3.2), segs=10, bevel=0.06, hint="dark", name="front mast")
    p.cyl(0.35, 0.5, "y", (0, 4.4, -4.4), segs=10, bevel=0.06, hint="dark", name="rear mast")
    cube(p, (0.9, 0.08, 0.06), (0, 1.05, 5.08), hint="light", name="nose light")
    movers = {}
    for nm in ("rotor_f", "rotor_b"):
        r = Piece(nm)
        r.cyl(0.3, 0.24, "y", (0, 0, 0), segs=10, bevel=0.05, hint="dark", name="rotor hub")
        for i in range(3): _blade(r, 4.6, 0.46, 0.08, i / 3 * 2 * PI + (0 if nm == "rotor_f" else PI / 3))
        movers[nm] = r
    return p, movers


# ------------------------------------------------------------------------------------------------ 11. jet fighter
def jet(C):
    """a jet fighter: a long nose, a bubble canopy, side intakes, swept delta wings, twin canted fins, tailplanes,
    twin engine nozzles"""
    p = Piece("body")
    Y = 1.0
    p.lathe([(0.0, -4.6), (0.42, -4.55), (0.62, -3.6), (0.7, -1.0), (0.62, 1.2), (0.42, 3.0), (0.2, 4.6), (0.0, 5.1)],
            "z", (0, Y, 0), segs=12, role="paint", hint="body", name="fuselage", closed=False)
    p.ball(0.5, (0, Y + 0.5, 2.0), scale=(0.75, 0.6, 2.0), segs=12, rings=6, hint="glass", name="canopy")
    # the wing: one planform for both sides, thin with rounded edges
    for s in (1, -1):
        cside(p, [(s * 0.3, 1.1), (s * 4.0, -1.9), (s * 4.0, -2.6), (s * 0.3, -2.75)], 0.18, plane="xz", at=(0, Y - 0.05, 0), fil=[0.1, 0.12, 0.1, 0.1], bev=0.06, name="wing")
    for s in (1, -1):
        cbox(p, (0.5, 0.62, 2.2), (s * 0.62, Y - 0.05, 0.6), r=0.14, segs=2, role="trim", hint="trim", name="intake")
        sharp(p, (0.36, 0.44, 0.06), (s * 0.66, Y - 0.05, 1.72), hint="dark", name="intake mouth")
        # canted fin
        fin = [(-4.35, -0.1), (-3.0, -0.1), (-3.75, 1.4), (-4.45, 1.45)]
        p.prism(fin, 0.1, at=(s * 0.34, Y + 0.32, 0), plane="zy", fil=[0.05, 0.3, 0.12, 0.08], r=0.04, segs=1,
                rot=(0, 0, s * -0.3), role="trim", hint="trim", name="tail fin")
        sharp(p, (1.9, 0.08, 1.0), (s * 1.5, Y - 0.05, -4.0), rot=(0, s * -0.25, 0), role="paint", hint="body", name="tailplane")
        p.cyl(0.34, 0.5, "z", (s * 0.33, Y - 0.05, -4.55), r2=0.38, segs=10, bevel=0.04, hint="dark", name="nozzle")
        glow_disc(p, 0.24, (s * 0.33, Y - 0.05, -4.82), axis="z", hint="amber", name="afterburner")
        sharp(p, (0.08, 0.05, 1.6), (s * 3.4, Y + 0.01, -2.0), rot=(0, s * -0.5, 0), hint="light", name="wingtip light")
    return p, {}


def marks_jet(C):
    ms = Piece("missiles")
    Y = 1.0
    for s in (1, -1):
        for x in (1.9, 3.0):
            cbox(ms, (0.1, 0.22, 0.8), (s * x, Y - 0.24, -1.1 - (x - 1.9) * 0.6), r=0.02, segs=1, hint="steel", name="pylon")
            ms.cyl(0.12, 2.0, "z", (s * x, Y - 0.42, -0.9 - (x - 1.9) * 0.6), segs=8, bevel=0.03, role="trim", hint="trim", name="missile")
            for k in range(2): sharp(ms, (0.38, 0.03, 0.22), (s * x, Y - 0.42, -1.75 - (x - 1.9) * 0.6), rot=(0, 0, k * PI / 2), hint="steel", name="missile fin")
    pd = Piece("pod")
    pd.cyl(0.26, 2.2, "z", (0, Y - 0.82, 0.3), segs=10, bevel=0.12, role="trim", hint="trim", name="recon pod")
    pd.ball(0.2, (0, Y - 0.85, 1.35), segs=10, rings=5, hint="glass", name="camera lens")
    cbox(pd, (0.14, 0.24, 0.6), (0, Y - 0.52, 0.3), r=0.03, segs=1, hint="steel", name="pod pylon")
    return {"missiles": ms, "pod": pd}


# ------------------------------------------------------------------------------------------------ 12. bomber
def bomber(C):
    """a big long-range bomber: a long round fuselage with a stepped cockpit, high swept wings, four engines in pods
    under the wings, a tall swept fin with tailplanes, a long bomb bay"""
    p = Piece("body")
    Y = 1.55
    p.lathe([(0.0, -8.0), (0.35, -7.9), (0.8, -6.0), (1.1, -3.0), (1.15, 2.0), (1.0, 5.0), (0.62, 7.0), (0.3, 7.9), (0.0, 8.15)],
            "z", (0, Y, 0), segs=14, role="paint", hint="body", name="fuselage", closed=False)
    p.ball(0.7, (0, Y + 0.65, 5.4), scale=(1.0, 0.6, 1.9), segs=12, rings=6, hint="glass", name="cockpit glass")
    for s in (1, -1):
        cside(p, [(s * 0.6, 2.9), (s * 10.0, -3.6), (s * 10.0, -4.8), (s * 0.6, -1.7)], 0.34, plane="xz", at=(0, Y + 0.55, 0), fil=[0.2, 0.25, 0.2, 0.2], bev=0.1, name="wing")
    for s in (1, -1):
        for x, z in ((3.2, 0.9), (6.4, -1.4)):
            p.cyl(0.45, 2.6, "z", (s * x, Y - 0.15, z), r2=0.5, segs=12, bevel=0.12, role="trim", hint="trim", name="engine pod")
            p.cyl(0.3, 0.1, "z", (s * x, Y - 0.15, z + 1.3), segs=10, bevel=0.0, hint="grille", name="intake")
            p.cyl(0.28, 0.3, "z", (s * x, Y - 0.15, z - 1.4), segs=10, bevel=0.03, hint="dark", name="exhaust")
            cbox(p, (0.18, 0.5, 1.6), (s * x, Y + 0.3, z - 0.1), r=0.04, segs=1, hint="steel", name="engine pylon")
        sharp(p, (3.6, 0.14, 1.5), (s * 2.0, Y + 0.3, -7.2), rot=(0, s * -0.3, 0), role="paint", hint="body", name="tailplane")
        sharp(p, (0.1, 0.06, 2.4), (s * 9.4, Y + 0.6, -4.0), rot=(0, s * -0.65, 0), hint="light", name="wingtip light")
    fin = [(-8.1, 2.0), (-6.0, 2.0), (-7.4, 4.6), (-8.3, 4.6)]
    side(p, fin, 0.16, fil=[0.1, 0.4, 0.2, 0.1], r=0.06, role="trim", hint="trim", name="tail fin")
    sharp(p, (1.0, 0.06, 5.0), (0, Y - 1.12, -0.5), hint="dark", name="bomb bay doors")
    return p, {}


def marks_bomber(C):
    b = Piece("big")
    Y = 1.55
    for s in (1, -1):
        b.cyl(0.38, 3.0, "z", (s * 1.75, Y - 0.15, 0.4), segs=10, bevel=0.18, role="trim", hint="trim", name="bomb pod")
        cbox(b, (0.16, 0.36, 1.4), (s * 1.75, Y + 0.32, 0.4), r=0.04, segs=1, hint="steel", name="pod pylon")
        for x, z in ((3.2, 0.9), (6.4, -1.4)): b.cyl(0.56, 0.9, "z", (s * x, Y - 0.15, z + 0.75), r2=0.54, segs=12, bevel=0.06, hint="steel", name="big intake cowl")
    return {"big": b}


# ------------------------------------------------------------------------------------------------ 13. starflyer
def starflyer(C):
    """a future gunship: a sleek arrowhead body with a raised glowing canopy spine, swept wing blades with light edges,
    an engine block with glowing vents at the back, two emitters slung underneath with crystal tips, upturned winglets"""
    p = Piece("body")
    Y = 0.7
    cside(p, [(0.0, 5.0), (1.0, 1.5), (1.35, -2.4), (1.0, -4.0), (-1.0, -4.0), (-1.35, -2.4), (-1.0, 1.5)], 0.42, plane="xz", at=(0, Y + 0.25, 0), fil=[0.25, 0.6, 0.3, 0.2, 0.2, 0.3, 0.6], bev=0.12, name="arrowhead")
    for s in (1, -1):
        cside(p, [(s * 0.9, 1.3), (s * 4.0, -2.6), (s * 3.6, -3.4), (s * 1.05, -2.7)], 0.24, plane="xz", at=(0, Y + 0.25, 0), fil=[0.15, 0.2, 0.2, 0.15], bev=0.07, name="wing blade")
    bot = [(-0.6, -3.6), (0.6, -3.6), (0.75, 0.5), (0.0, 3.6), (-0.75, 0.5)]
    top = [(-0.35, -3.2), (0.35, -3.2), (0.4, 0.2), (0.0, 2.6), (-0.4, 0.2)]
    loft(p, bot, Y + 0.38, top, Y + 0.95, role="trim", hint="trim", name="spine")
    p.ball(0.4, (0, Y + 0.95, 1.0), scale=(0.8, 0.5, 2.2), segs=12, rings=6, hint="light", name="canopy")
    cbox(p, (2.0, 0.7, 1.4), (0, Y + 0.45, -3.55), r=0.2, segs=2, role="paint", hint="body", name="engine block")
    for s in (1, -1):
        sharp(p, (0.6, 0.36, 0.08), (s * 0.5, Y + 0.45, -4.27), hint="light", name="engine vent")
        sharp(p, (0.08, 0.06, 3.2), (s * 2.5, Y + 0.25, -1.1), rot=(0, s * -0.78, 0), hint="light", name="wing edge light")
        sharp(p, (0.1, 0.9, 0.9), (s * 3.75, Y + 0.6, -3.0), rot=(0, 0, s * -0.3), role="trim", hint="trim", name="winglet")
        p.cyl(0.18, 2.4, "z", (s * 1.4, Y - 0.12, 0.2), segs=8, bevel=0.06, hint="dark", name="emitter")
        cbox(p, (0.2, 0.3, 0.8), (s * 1.4, Y + 0.08, 0.2), r=0.04, segs=1, hint="steel", name="emitter pylon")
        p.lathe([(0.0, -0.05), (0.17, 0.05), (0.1, 0.3), (0.0, 0.42)], "z", (s * 1.4, Y - 0.12, 1.4), segs=6, hint="light", name="emitter crystal", closed=False)
    return p, {}


# ------------------------------------------------------------------------------------------------ 14. satellite
def satellite(C):
    """an orbital eye: an eight-sided body with a gold foil band, two solar panel wings on arms, a big lens looking
    forward and down with a glowing iris, a dish antenna on top"""
    p = Piece("body")
    Y = 1.0
    p.cyl(0.62, 1.4, "y", (0, Y + 0.1, 0), segs=8, bevel=0.08, role="paint", hint="body", name="body")
    p.cyl(0.66, 0.3, "y", (0, Y - 0.1, 0), segs=8, bevel=0.04, role="trim", hint="trim", name="foil band")
    for s in (1, -1):
        rod(p, (s * 0.55, Y + 0.3, 0), (s * 1.05, Y + 0.3, 0), 0.06, segs=6, hint="steel", name="panel arm")
        sharp(p, (1.9, 0.06, 1.1), (s * 2.05, Y + 0.3, 0), hint="glass", name="solar panel")
        sharp(p, (1.96, 0.08, 0.08), (s * 2.05, Y + 0.3, 0.0), hint="steel", name="panel spar")
    # the eye: a lens barrel leaning forward and down, a glowing iris
    E = 0.55
    a, b = (0, Y + 0.1, 0.3), (0, Y + 0.1 - 0.9 * math.sin(E), 0.3 + 0.9 * math.cos(E))
    rod(p, a, b, 0.36, segs=12, hint="dark", name="lens barrel")
    tip = (0, Y + 0.1 - 0.95 * math.sin(E), 0.3 + 0.95 * math.cos(E))
    p.ball(0.3, tip, scale=(1, 1, 0.45), segs=12, rings=4, hint="light", name="iris")
    p.lathe([(0.06, 0.0), (0.42, 0.14), (0.44, 0.2), (0.06, 0.06)], "y", (0, Y + 0.85, -0.1), segs=12, role="trim", hint="trim", name="dish")
    rod(p, (0, Y + 0.75, -0.1), (0, Y + 1.15, -0.1), 0.03, segs=5, hint="steel", name="dish feed")
    for i in range(3):
        a_ = i / 3 * 2 * PI
        cube(p, (0.12, 0.12, 0.12), (math.sin(a_) * 0.55, Y - 0.62, math.cos(a_) * 0.55), hint="steel", name="thruster")
    return p, {}


# ------------------------------------------------------------------------------------------------ 16. missile
def missile(C):
    """a great rocket: a long body in the body colour with a band of the second colour, a pointed nose cone, a glowing
    ring below the nose, four swept tail fins, a dark nozzle"""
    p = Piece("body")
    Y = 0.735
    p.lathe([(0.0, -3.95), (0.36, -3.9), (0.45, -3.6), (0.45, -2.4), (0.45, -1.2), (0.45, 0.0), (0.45, 1.1), (0.45, 2.2), (0.4, 2.9), (0.25, 3.6), (0.0, 4.05)], "z", (0, Y, 0), segs=12,
            role="paint", hint="body", name="rocket body", closed=False)
    p.torus(0.46, 0.06, "z", (0, Y, 2.3), segs=14, tsegs=4, hint="light", name="glow ring")
    p.torus(0.46, 0.06, "z", (0, Y, 2.62), segs=14, tsegs=4, hint="light", name="glow ring")
    p.cyl(0.47, 0.8, "z", (0, Y, -0.2), segs=12, bevel=0.03, role="trim", hint="trim", name="band")
    p.cyl(0.34, 0.4, "z", (0, Y, -4.1), r2=0.28, segs=10, bevel=0.03, hint="dark", name="nozzle")
    for i in range(4):
        a = i / 4 * 2 * PI + PI / 4
        fin = [(-3.95, Y + 0.3), (-2.6, Y + 0.3), (-3.6, Y + 1.0), (-4.15, Y + 1.0)]
        p.prism(fin, 0.08, at=(0, 0, 0), plane="zy", fil=[0.03, 0.2, 0.1, 0.05], r=0.03, segs=1, rot=None, role="trim", hint="trim", name="tail fin")
        # turn the fin just added about the rocket's axis
        _spin_last(p, a, (0, Y, 0))
    return p, {}


def _spin_last(p, a, c):
    """turn the last part added about the z axis through c by angle a (in place)"""
    pt = p.parts[-1]
    idx = sorted({i for f in p.F[pt["f0"]:pt["f0"] + pt["faces"]] for i in f})
    ca, sa = math.cos(a), math.sin(a)
    for i in idx:
        x, y, z = p.V[i]; x -= c[0]; y -= c[1]
        p.V[i] = (c[0] + x * ca - y * sa, c[1] + x * sa + y * ca, z)


R9_BUILD = {"tank_light": tank_light, "tank_medium": tank_medium, "tank_flak": tank_flak, "fieldgun": fieldgun, "howitzer": howitzer,
            "ray_tank": ray_tank, "walker": walker, "destroyer": destroyer, "helicopter": helicopter, "heli_heavy": heli_heavy,
            "jet": jet, "bomber": bomber, "starflyer": starflyer, "satellite": satellite, "sparker": sparker, "missile": missile}
R9_MARKS = {"tank_light": marks_tank_light, "tank_medium": marks_tank_medium, "fieldgun": marks_fieldgun, "howitzer": marks_howitzer,
            "ray_tank": marks_ray_tank, "walker": marks_walker, "helicopter": marks_helicopter, "jet": marks_jet, "bomber": marks_bomber,
            "sparker": marks_sparker}
