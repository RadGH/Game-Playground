# Planet Kit: the player's skyship, built in Blender the Vehicle Kit way (vehiclekit/tools/blender/vk_build.py, using its
# vk_lib.py shape helpers unchanged): chunky closed shells with real thickness, parts sunk into what they sit on, faces
# hidden inside another part dropped, then ONE smart UV unwrap + pack for the whole ship.
#   (from D:/playground/playground)  node tools/browser-guard.cjs run -- <blender> -b -t 4 --python planetkit/tools/ship/ship_build.py
# Model space as the game uses it (three.js): metres, y up, the NOSE along +z, +x = the pilot's LEFT, the ground at y = 0
# between the four landing feet.
# Out: tools/ship/build/ship.json (same layout as Vehicle Kit's build/<id>.json, one piece "body") + the sockets.
import bpy, bmesh, json, math, os, sys
from mathutils import Vector, Matrix

HERE = os.path.dirname(os.path.abspath(__file__))
KIT = os.path.dirname(os.path.dirname(HERE))                       # planetkit/
VK = os.path.join(os.path.dirname(KIT), "vehiclekit", "tools", "blender")
sys.path.insert(0, VK)
import vk_lib
from vk_lib import Piece, _xf
for h in ("brass", "engine", "glow", "hull"):                       # extra materials (in memory only; vk_lib is not edited)
    if h not in vk_lib.HINTS: vk_lib.HINTS.append(h)

OUT = os.path.join(HERE, "build"); os.makedirs(OUT, exist_ok=True)

# ------------------------------------------------------------------ the design (all the numbers in one place)
CY = 2.75            # the hull's middle line height
SX = 1.12            # the hull is a little wider than tall
# hull radius along its length (radius, z): tail end -> nose tip
HULL = [(r * 1.1, z) for r, z in ((0.82, -5.55), (1.12, -5.35), (1.34, -4.6), (1.48, -3.2), (1.52, -1.2), (1.48, 0.8),
        (1.38, 2.6), (1.16, 4.1), (1.04, 4.6), (0.88, 5.08), (0.72, 5.42), (0.54, 5.72), (0.37, 5.95), (0.2, 6.1))]
BELL = dict(z0=-5.2, z1=-6.75, r0=0.62, r1=1.12)            # main engine bell (throat -> mouth)
WING_Y = 2.25
WING = [(0.7, -0.4), (3.25, -1.75), (4.0, -2.15), (4.0, -3.15), (3.4, -3.45), (0.7, -3.9)]   # left wing plan (x, z)
POD_WING = (3.05, -2.55)     # (x, z) of the two wing lift pods
POD_NOSE, POD_TAIL = 3.55, -3.85                               # z of the two centre lift pods
FOOT_F, FOOT_R = (1.95, 3.15), (2.55, -4.35)                   # (x, z) of the front / rear feet (mirrored)
FOOT_R_ = 0.42


def hull_r(z):
    """the hull's radius at z (straight lines between the profile points)"""
    for (r0, z0), (r1, z1) in zip(HULL, HULL[1:]):
        if z0 <= z <= z1: return r0 + (r1 - r0) * (z - z0) / (z1 - z0)
    return 0.0


def surf_x(z, y):
    """the hull's side (x >= 0) at length z and height y"""
    r = hull_r(z); return SX * math.sqrt(max(0.0, r * r - (y - CY) ** 2))


def follow(z0, z1, lo, hi, top=True, n=8):
    """a side outline (z, y) hugging the hull's top (top=True) or belly: from `lo` below the surface to `hi` above it"""
    zs = [z0 + (z1 - z0) * k / n for k in range(n + 1)]
    sgn = 1 if top else -1
    a = [(z, CY + sgn * (hull_r(z) - lo)) for z in zs]
    b = [(z, CY + sgn * (hull_r(z) + hi)) for z in zs[::-1]]
    return a + b


def lathe_scaled(p, prof, at, scale, segs, hint, name, closed=False, caps=True, role=None):
    """Piece.lathe round the z axis with a scale (an oval hull); prof = [(radius, z)]"""
    bm = bmesh.new(); ring = []
    for k in range(segs):
        a = 2 * math.pi * k / segs - math.pi / 2
        ring.append([bm.verts.new(Vector((math.cos(a) * rr, math.sin(a) * rr, h))) for rr, h in prof])
    M = len(prof)
    for k in range(segs):
        A, B = ring[k], ring[(k + 1) % segs]
        for i in range(M if closed else M - 1):
            j = (i + 1) % M
            try: bm.faces.new([A[i], B[i], B[j], A[j]])
            except ValueError: pass
    if not closed and caps:
        bm.faces.new([ring[k][0] for k in range(segs)][::-1]); bm.faces.new([ring[k][M - 1] for k in range(segs)])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if not closed and caps:   # a small cap: poke it (a fan from its middle) instead of one big ngon
        caps_f = [f for f in bm.faces if len(f.verts) == segs]
        bmesh.ops.poke(bm, faces=caps_f)
    _xf(bm, at, None, scale)
    return p.add(bm, role, hint, name)


def bell(p, at, axis, r0, r1, length, wall=0.07, segs=20, hint="engine", name="bell"):
    """an engine bell: a closed shell with real thickness (outer + inner surface + rim), throat at `at`, opening along
    axis ('-z' or '-y')"""
    n = 6; out, inn = [], []
    for i in range(n + 1):
        t = i / n; r = r0 + (r1 - r0) * (t ** 1.4)              # a gently flared bell
        out.append((r + wall, -length * t)); inn.append((r, -length * t))
    prof = out + [(r1 + wall * 0.4, -length - 0.03)] + inn[::-1][:1] + inn[::-1][1:]
    # closed loop: outer from throat to mouth, a rounded lip, inner back to the throat, then the throat wall closes it
    bm = bmesh.new(); ring = []
    for k in range(segs):
        a = 2 * math.pi * k / segs - math.pi / 2
        ring.append([bm.verts.new(Vector((math.cos(a) * rr, math.sin(a) * rr, h))) for rr, h in prof])
    M = len(prof)
    for k in range(segs):
        A, B = ring[k], ring[(k + 1) % segs]
        for i in range(M):
            j = (i + 1) % M
            bm.faces.new([A[i], B[i], B[j], A[j]])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if axis == "-y": _xf(bm, (0, 0, 0), (-math.pi / 2, 0, 0))   # z -> y: the bell now opens downwards (-y)
    _xf(bm, at)
    return p.add(bm, None, hint, name)


def ship():
    p = Piece("body")
    # ---- hull: an oval lathe, the nose capped small
    lathe_scaled(p, HULL, (0, CY, 0), (SX, 1.0, 1.0), 24, "hull", "hull")
    # a raised spine along the back (a chunky ridge the eye reads from above)
    p.prism(follow(-4.8, 1.3, 0.22, 0.2, True), 0.62, plane="zy", fil=0.12, r=0.12, hint="trim", name="spine")
    # a belly keel plate (the lift pods and front legs hang from it)
    p.prism(follow(-4.5, 4.3, 0.25, 0.18, False), 1.5, plane="zy", fil=0.25, r=0.1, hint="steel", name="keel")
    # ---- cockpit canopy: a squashed glass dome sunk into the hull's top front, a trim frame round its foot
    p.ball(1.0, (0, CY + hull_r(2.95) - 0.45, 2.95), scale=(1.0, 0.85, 1.3), segs=20, rings=10, hint="glass", name="canopy")
    # ---- main engine: a brass collar on the tail, the big bell behind it, a glowing core inside
    p.cyl(1.14, 0.7, "z", (0, CY, -5.3), segs=24, bevel=0.12, bsegs=2, hint="brass", name="engine collar")
    bell(p, (0, CY, BELL["z0"]), "-z", BELL["r0"], BELL["r1"], BELL["z0"] - BELL["z1"], wall=0.08, segs=24, name="main bell")
    p.cyl(0.55, 0.3, "z", (0, CY, -5.75), segs=16, bevel=0.08, hint="glow", name="engine core")
    for k in range(4):   # four chunky struts from the collar to the bell's flank
        a = math.pi / 4 + k * math.pi / 2; c, s = math.cos(a), math.sin(a)
        p.tube((c * 0.85, CY + s * 0.85, -5.45), (c * 0.98, CY + s * 0.98, -6.05), 0.07, segs=6, hint="steel", name="bell strut")
    # ---- wings: short stubby, a little dihedral, rounded edges; a trim cap at each tip
    for s in (1, -1):
        prof = [(s * x, z) for x, z in WING]
        if s < 0: prof = prof[::-1]
        p.prism(prof, 0.36, at=(0, WING_Y, 0), plane="xz", fil=[0.05, 0.4, 0.3, 0.3, 0.4, 0.05][::s], r=0.14, segs=2,
                rot=(0, 0, s * 0.06), hint="hull", name="wing")
        tipz = (-2.15 - 3.15) / 2
        p.box((0.36, 0.5, 1.2), (s * 4.0, WING_Y + 0.25, tipz), r=0.14, segs=2, hint="trim", name="wing tip")
        p.ball(0.11, (s * 3.98, WING_Y + 0.34, tipz + 0.62), segs=10, rings=5, hint="lamp" if s > 0 else "amber", name="tip lamp")
    # ---- tail fins: two canted fins on the back
    for s in (1, -1):
        p.prism([(-2.6, 0.0), (-4.9, 0.0), (-5.4, 1.55), (-4.55, 1.6)], 0.22, at=(0, 0, 0), plane="zy",
                fil=[0.05, 0.12, 0.25, 0.3], r=0.09, rot=(0, 0, 0), hint="trim", name="fin")
        # (placed below, after rotating: prism builds round x = 0, so turn and move the last part's verts)
        last = p.parts[-1]; ang = -s * 0.5
        vs = sorted({i for f in p.F[last["f0"]:last["f0"] + last["faces"]] for i in f})
        for i in vs:
            x, y, z = p.V[i]
            x2, y2 = x * math.cos(ang) - y * math.sin(ang), x * math.sin(ang) + y * math.cos(ang)
            p.V[i] = (x2 + s * 0.55, y2 + CY + 1.0, z)
    # ---- lift pods: four short nacelles, each with a downward bell and a glowing core
    pods = [(s * POD_WING[0], WING_Y - 0.05, POD_WING[1], 0.55, 1.15) for s in (1, -1)]
    pods += [(0, CY - hull_r(POD_NOSE) + 0.1, POD_NOSE, 0.5, 0.9), (0, CY - hull_r(POD_TAIL) + 0.12, POD_TAIL, 0.5, 0.9)]
    lifts = []
    for x, ytop, z, r, L in pods:
        yc = ytop - L / 2 + 0.25                           # the top 0.25 m sunk into the wing / keel
        p.cyl(r, L, "y", (x, yc, z), segs=16, bevel=0.1, bsegs=2, hint="hull", name="lift pod")
        p.cyl(r + 0.06, 0.2, "y", (x, yc - L / 2 + 0.12, z), segs=16, bevel=0.05, hint="brass", name="pod band")
        y_th = yc - L / 2 + 0.06
        bell(p, (x, y_th, z), "-y", r * 0.62, r * 0.86, 0.38, wall=0.06, segs=16, name="lift bell")
        p.cyl(r * 0.5, 0.12, "y", (x, y_th - 0.05, z), segs=12, bevel=0.03, hint="glow", name="lift core")
        lifts.append({"at": [round(x, 3), round(y_th - 0.38 - 0.03, 3), round(z, 3)], "dir": [0, -1, 0], "r": round(r * 0.86, 3)})
    # ---- landing legs: a thick strut, a shiny piston, a knee block, a round foot whose flat sole is y = 0
    feet = []
    for s in (1, -1):
        for (fx, fz), top in ((FOOT_F, (s * 0.6, CY - hull_r(FOOT_F[1] - 0.2) + 0.1, FOOT_F[1] - 0.2)), (FOOT_R, (s * 1.55, WING_Y - 0.02, -3.3))):
            fx = s * fx; knee = (fx * 0.97, 0.85, fz)
            p.tube(top, knee, 0.15, segs=8, hint="steel", name="leg strut")
            p.ball(0.2, knee, segs=10, rings=6, hint="brass", name="leg knee")
            p.tube((knee[0], 0.95, fz), (fx, 0.14, fz), 0.09, segs=8, hint="chrome", name="leg piston")
            p.cyl(FOOT_R_, 0.2, "y", (fx, 0.1, fz), segs=16, bevel=0.06, bsegs=2, hint="rubber", name="foot")
            feet.append([round(fx, 3), 0.0, round(fz, 3)])
    # ---- the hatch on the left side (+x): a raised door with a round window, a hinge bar, and a fold-down step
    hz, hy = 1.0, CY
    inner, outer = surf_x(hz, hy + 0.7) - 0.06, surf_x(hz, hy) + 0.1     # buried at its corners, 10 cm proud mid-door
    hx = outer
    p.prism([(-0.55, -0.7), (0.55, -0.7), (0.55, 0.7), (-0.55, 0.7)], outer - inner, at=((inner + outer) / 2, hy, hz), plane="zy",
            fil=0.3, r=0.06, hint="trim", name="hatch")
    p.cyl(0.2, 0.1, "x", (hx, hy + 0.3, hz), segs=12, bevel=0.03, hint="glass", name="hatch window")
    p.box((0.1, 1.1, 0.12), (hx, hy, hz - 0.5), r=0.04, hint="brass", name="hatch hinge")
    ys = CY - 0.95
    p.box((1.0, 0.1, 0.8), (surf_x(hz, ys) + 0.4, ys, hz), r=0.04, hint="steel", name="hatch step")
    # ---- little things: a nose lamp, side vents, portholes on the right, an antenna stub
    p.lamp((0, CY - 0.1, 6.12), 0.13, 1, name="nose lamp")
    for s in (1, -1):
        for k in range(3):
            z = -1.0 - k * 0.55
            x = surf_x(z, CY + 0.6) * s
            p.box((0.14, 0.5, 0.32), (x - s * 0.02, CY + 0.6, z), r=0.05, hint="dark", name="vent")
    for k in range(2):   # two portholes on the right (the hatch is on the left)
        z = 0.6 - k * 1.0; x = -surf_x(z, CY + 0.15)
        p.cyl(0.24, 0.12, "x", (x + 0.02, CY + 0.15, z), segs=14, bevel=0.03, hint="brass", name="porthole ring")
        p.cyl(0.16, 0.06, "x", (x - 0.05, CY + 0.15, z), segs=12, bevel=0.02, hint="glass", name="porthole")
    p.tube((0, CY + 1.6, -3.3), (0, CY + 2.15, -3.6), 0.04, segs=6, hint="steel", name="antenna")
    p.ball(0.08, (0, CY + 2.17, -3.61), segs=8, rings=4, hint="taillamp", name="antenna tip")

    sockets = {
        "engines": [{"at": [0, CY, round(BELL["z1"] - 0.03, 3)], "dir": [0, 0, -1], "r": BELL["r1"]}],
        "lifts": lifts,
        "feet": feet,
        "cockpit": [0.45, round(CY + hull_r(3.0) - 0.2, 3), 3.0],     # the pilot's eyes (left seat of two, side by side)
        "hatch": [round(hx + 0.9, 3), 0.0, hz],  # (the walker climbs down past the step)          # where a walker steps out, on the ground by the left hatch
    }
    return p, sockets


def main():
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    p, sockets = ship()
    culled = p.cull()
    V, F, R, H = p.mesh()
    me = bpy.data.meshes.new("ship"); me.from_pydata(V, [], F); me.update()
    for nm, vals in (("role", R), ("hint", H)):
        a = me.attributes.new(nm, "INT", "FACE"); a.data.foreach_set("value", vals)
    ob = bpy.data.objects.new("ship", me); bpy.context.scene.collection.objects.link(ob)
    ob.select_set(True); bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.004, area_weight=0.0, correct_aspect=True, scale_to_bounds=False)
    bpy.ops.uv.pack_islands(margin=0.003, rotate=True, scale=True, shape_method="CONCAVE")
    bpy.ops.object.mode_set(mode="OBJECT")
    bm = bmesh.new(); bm.from_mesh(me)
    bmesh.ops.triangulate(bm, faces=bm.faces[:], quad_method="BEAUTY", ngon_method="BEAUTY")
    uvl = bm.loops.layers.uv.active
    lay = {nm: bm.faces.layers.int.get(nm) for nm in ("role", "hint")}
    bm.verts.index_update()
    P = {"verts": [[round(c, 5) for c in v.co] for v in bm.verts], "tris": [], "uv": [], "role": [], "hint": []}
    for f in bm.faces:
        P["tris"].append([l.vert.index for l in f.loops])
        for l in f.loops: P["uv"] += [round(l[uvl].uv.x, 5), round(l[uvl].uv.y, 5)]
        P["role"].append(f[lay["role"]]); P["hint"].append(f[lay["hint"]])
    bm.free()
    lo = [min(v[i] for v in P["verts"]) for i in range(3)]; hi = [max(v[i] for v in P["verts"]) for i in range(3)]
    I = [list(r) for r in Matrix.Identity(4)]
    print(f"RES ship: {len(P['tris'])} tris ({culled} hidden faces dropped), x {lo[0]:.2f}..{hi[0]:.2f} y {lo[1]:.3f}..{hi[1]:.2f} z {lo[2]:.2f}..{hi[2]:.2f}")
    json.dump({"id": "ship", "hints": vk_lib.HINTS, "pieces": {"body": P}, "bake": {"body": I}, "scene": [{"piece": "body", "m": I}],
               "parts": {"body": [{x: y for x, y in q.items() if x != "f0"} for q in p.parts]}, "box": {"min": lo, "max": hi},
               "sockets": sockets}, open(os.path.join(OUT, "ship.json"), "w"), separators=(",", ":"))


main()
