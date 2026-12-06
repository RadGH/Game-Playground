# Tabard step 2b — swap-in mesh pieces ("geosets": a piece of the body swapped whole): robe skirt, boot cuffs, gauntlet cuffs.
#
#   blender -b --python tb_geo.py -- <male|female>        (edits build/<body>_uv.blend in place; safe to run again)
#
# Each piece is a ring of rings fitted to the body at rest (T-pose): at each height the body's own cross-section is
# measured, and the ring sits a little outside it (the robe flares toward the hem). UVs unroll the ring into the
# piece's box (data/regions.json "geosets"); bone weights: the robe blends from the pelvis at the waist to the
# nearer thigh lower down (so it stretches with the stride, as low-poly game robes usually do); cuffs follow their calf / forearm.
import bpy, bmesh, json, math, os, sys
from mathutils import Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tb_lib as L

body = sys.argv[sys.argv.index("--") + 1]
REG = json.load(open(os.path.join(L.TABARD, "data", "regions.json"))); SIZE = REG["size"]
path = os.path.join(L.TABARD, "build", f"{body}_uv.blend")
bpy.ops.wm.open_mainfile(filepath=path)
for o in list(bpy.data.objects):
    if o.name.startswith("geo_"): bpy.data.objects.remove(o)
mesh = bpy.data.objects["Body"]; arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
AM = mesh.matrix_world.inverted() @ arm.matrix_world
B = {b.name: (AM @ b.head_local, AM @ b.tail_local) for b in arm.data.bones}
V = [v.co.copy() for v in mesh.data.vertices]


def section(axis0, axis1, t, pick, ref):
    """Cross-section of the body square to axis0->axis1 at fraction t: centre and the radius in each of N directions."""
    ax = (axis1 - axis0); L_ = ax.length; ax.normalize()
    c = axis0 + ax * (L_ * t)
    s = (ref - ax * ref.dot(ax)).normalized(); u = ax.cross(s)
    band = [p for p in V if pick(p) and abs((p - c).dot(ax)) < 0.025]
    return c, ax, s, u, band


def ring_radii(c, ax, s, u, band, n, grow):
    out = []
    for i in range(n):
        a = 2 * math.pi * i / n; d = s * math.cos(a) + u * math.sin(a)
        best = 0.0
        for p in band:
            q = p - c; q -= ax * q.dot(ax)
            if q.length < 1e-6: continue
            if q.normalized().dot(d) > 0.94: best = max(best, q.length)
        out.append(best)
    # fill directions no vertex pointed at, then smooth a little
    for k in range(n):
        if out[k] == 0: out[k] = max(out)
    out = [(out[k - 1] + 2 * out[k] + out[(k + 1) % n]) / 4 for k in range(n)]
    return [r + grow for r in out]


def build(name, rings, n, rect, weights, uv_seam=0.0):
    """rings: list of (centre, s, u, radii) top to bottom. Seam at angle 0 (= s, the back)."""
    bm = bmesh.new(); rows = []
    for c, s, u, rad in rings:
        row = []
        for i in range(n + 1):                                         # n+1: the seam column is doubled for UVs
            a = 2 * math.pi * (i % n) / n
            row.append(bm.verts.new(c + (s * math.cos(a) + u * math.sin(a)) * rad[i % n]))
        rows.append(row)
    uvl = bm.loops.layers.uv.new("UVMap")
    x0, y0, w, h = rect; m = 4
    for r in range(len(rows) - 1):
        for i in range(n):
            f = bm.faces.new((rows[r][i], rows[r][i + 1], rows[r + 1][i + 1], rows[r + 1][i]))
            for l, (ii, rr) in zip(f.loops, ((i, r), (i + 1, r), (i + 1, r + 1), (i, r + 1))):
                X = x0 + m + ii / n * (w - 2 * m); Y = y0 + m + rr / (len(rows) - 1) * (h - 2 * m)
                l[uvl].uv = (X / SIZE, 1 - Y / SIZE)
    # weld the doubled seam column for shading, keep its UVs split (the loops keep their own UVs)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    o.matrix_world = mesh.matrix_world.copy(); o.parent = arm; o.matrix_parent_inverse = arm.matrix_world.inverted() @ mesh.matrix_world
    for g in mesh.vertex_groups: o.vertex_groups.new(name=g.name)
    for v in me.vertices:
        ww = weights(v.co, v.index % (n + 1), n) if weights.__code__.co_argcount == 3 else weights(v.co)
        for g, w in ww.items():
            if w > 0: o.vertex_groups[g].add([v.index], w, "REPLACE")
    md = o.modifiers.new("Armature", "ARMATURE"); md.object = arm
    for p in me.polygons: p.use_smooth = True
    print(f"RES {name}: {len(me.polygons) * 2} tris")
    return o


back = Vector((0, 1, 0))
# knobs (data/geosets.json would be nicer; kept here next to the code that uses them)
ROBE_TOP_GAP = 0.016   # waist clearance (m) the skirt's cone is shaped from (room for the legs lower down)
ROBE_WAIST_GAP = 0.010 # ... but the top ring itself sits this close: 0.016 stood off the body as a ledge you could see into
ROBE_TUCK = (0.035, 0.008)   # a ring this far ABOVE the waist ring and this far INSIDE the body: the top edge is tucked
                             # into the torso, so the skirt grows out of the waist with no gap (owner 2026-11-23)
ROBE_BODY_W = 0.03     # over this drop below the waist the skirt hands over from the body's own bone weights
ROBE_GAP = 0.05        # clearance everywhere below
ROBE_BLEND = 0.12      # width (m) over which the skirt hands over from the left leg to the right
ROBE_LEG_RISE = 2.2    # how fast the legs take over from the pelvis going down (1 = only at the hem)
ROBE_LEG_MAX = 1.0
ROBE_CALF = 0.35       # share of the lowest skirt FRONT that bends with the knee
ROBE_CALF_BACK = 1.0   # … and of the BACK, where a running heel kicks up into it
ROBE_CALF_START = 0.45 # how far down the skirt (0 waist … 1 hem) the knee starts to take over, front …
ROBE_CALF_START_BACK = 0.25  # … and back
ROBE_SLIT = 1.0        # the back slit starts this far down the skirt (0 waist … 1 hem; 1 = no slit). OFF since the PC
                       # rebuild 2026-12-01: at 0.5 the kicked shin showed bare through the open slit and qa-poke ran
                       # 15.5 → 33.9% (man) / 17.5 → 29.1% (woman); the knee follow below alone brought them DOWN
ROBE_SLIT_SPAN = 1.2   # radians either side of the back that are pulled onto their own leg below the slit
BOOT_GROW = (0.016, 0.006)   # boot cuff clearance at its top (knee end) and bottom (m)
# TB_GEO_KNOBS='{"ROBE_CALF_BACK": 1.0}' overrides any knob above for one run (tuning with tb_poke.py)
for _k, _v in json.loads(os.environ.get("TB_GEO_KNOBS", "{}")).items(): globals()[_k] = tuple(_v) if isinstance(_v, list) else _v
# --- robe: from just below the waist to just above the ankles; cross-section of BOTH legs (and hips) together
zt = B["spine_01"][0].z - 0.02; zb = B["foot_l"][0].z + 0.06
N = 24; body_r = []
for k in range(9):
    t = k / 8; z = zt + (zb - zt) * t
    band = [p for p in V if abs(p.z - z) < 0.03 and abs(p.x) < 0.34]
    c = Vector((0, (B["thigh_l"][0].y + B["calf_l"][1].y) / 2, z)); ax = Vector((0, 0, -1)); s = back; u = ax.cross(s)
    body_r.append((c, s, u, ring_radii(c, ax, s, u, band, N, 0.0)))
# a smooth cone: snug at the waist (the hip measurement), out to a flared oval hem (wider front-to-back so the
# stride fits), and never inside the legs at any height
top = [r + ROBE_TOP_GAP for r in body_r[0][3]]
hx = max(top[N // 4], top[3 * N // 4]) * 1.22; hy = max(top[0], top[N // 2]) * 1.65
rings = []
for k, (c, s, u, br) in enumerate(body_r):
    t = k / 8; e = t ** 1.15
    rad = []
    for i in range(N):
        a = 2 * math.pi * i / N
        hem = 1 / math.sqrt((math.cos(a) / hy) ** 2 + (math.sin(a) / hx) ** 2)
        rad.append(max(top[i] * (1 - e) + hem * e, br[i] + ROBE_GAP))
    rings.append([c, s, u, rad])
for _ in range(2):    # smooth top to bottom so a calf bulge never makes a step
    for k in range(1, 8):
        rings[k][3] = [(a + 2 * b + c) / 4 for a, b, c in zip(rings[k - 1][3], rings[k][3], rings[k + 1][3])]
rings[0][3] = [r_ + ROBE_WAIST_GAP for r_ in body_r[0][3]]
# the tuck ring on top: inside the torso, so the skirt's top edge never shows
_zt = zt + ROBE_TUCK[0]
_band = [p for p in V if abs(p.z - _zt) < 0.03 and abs(p.x) < 0.34]
_c = Vector((0, rings[0][0].y, _zt)); _ax = Vector((0, 0, -1)); _u = _ax.cross(back)
rings.insert(0, [_c, back, _u, [max(0.01, r_ - ROBE_TUCK[1]) for r_ in ring_radii(_c, _ax, back, _u, _band, N, 0.0)]])


from mathutils.kdtree import KDTree
_kd = KDTree(len(V))
for _i, _p in enumerate(V): _kd.insert(_p, _i)
_kd.balance()
_gn = {g.index: g.name for g in mesh.vertex_groups}


def body_w(co):
    """The bone weights of the body points nearest co (distance-weighted), so the waist edge moves exactly with the
    waist when the spine bends."""
    acc = {}; tot = 0.0
    for p_, i_, d_ in _kd.find_n(co, 4):
        w_ = 1.0 / (d_ + 1e-4); tot += w_
        for g in mesh.data.vertices[i_].groups: acc[_gn[g.group]] = acc.get(_gn[g.group], 0.0) + g.weight * w_
    return {k: v / tot for k, v in acc.items()}


def robe_w(co, col=None, n=None):
    b = max(0.0, min(1.0, (co.z - (zt - ROBE_BODY_W)) / ROBE_BODY_W)); b = b * b * (3 - 2 * b)
    own = robe_w_skirt(co, col, n)
    if b <= 0: return own
    bw = body_w(co); out = {}
    for k in set(own) | set(bw): out[k] = own.get(k, 0.0) * (1 - b) + bw.get(k, 0.0) * b
    return out


def robe_w_skirt(co, col=None, n=None):
    """Robe skinning (checked by tests/qa-poke.mjs). Each side of the skirt follows its own leg firmly (a narrow
    blend in the middle, not a 50/50 split across the whole width), the lower half also bends a little with the knee,
    so a running stride or a lunge carries the cloth with the leg instead of the leg pushing through it."""
    t = max(0.0, min(1.0, (zt - co.z) / (zt - zb)))
    u = max(0.0, min(1.0, 0.5 + co.x / ROBE_BLEND)); side = u * u * (3 - 2 * u)
    if col is not None and ROBE_SLIT < 1 and t > ROBE_SLIT:
        # back slit (round 5): the skirt's back seam column is two points (one per half, tb_geo.build); below
        # ROBE_SLIT each half of the back follows ITS leg outright, so a heel kicking up carries its half with it and
        # the slit opens instead of the shin coming through the cloth. Columns within ROBE_SLIT_SPAN of the back.
        a = 2 * math.pi * col / n; off = min(a, 2 * math.pi - a)           # 0 at the back, pi at the front
        if off < ROBE_SLIT_SPAN:
            k = min(1.0, (t - ROBE_SLIT) / 0.12) * (1 - off / ROBE_SLIT_SPAN) ** 0.5
            hard = 1.0 if a < math.pi else 0.0
            side = side * (1 - k) + hard * k
    leg = min(1.0, t * ROBE_LEG_RISE) * ROBE_LEG_MAX
    back_k = max(0.0, min(1.0, 0.5 + (co.y - B["calf_l"][0].y) / 0.16))      # 0 front of the shins … 1 behind the calves
    st = ROBE_CALF_START + (ROBE_CALF_START_BACK - ROBE_CALF_START) * back_k
    c = max(0.0, min(1.0, (t - st) / (1 - st))) * (ROBE_CALF + (ROBE_CALF_BACK - ROBE_CALF) * back_k)
    return {"pelvis": 1 - leg, "thigh_l": leg * side * (1 - c), "thigh_r": leg * (1 - side) * (1 - c),
            "calf_l": leg * side * c, "calf_r": leg * (1 - side) * c}


build("geo_robe", rings, N, REG["geosets"]["robe"]["rect"], robe_w)


# --- cuffs
def cuff(name, bone, t0, t1, grow0, grow1, flare_out, rect, wbone):
    h, tl = B[bone]; N2 = 16; rings = []
    side = 1 if bone.endswith("_l") else -1
    ref = Vector((0, 1, 0)) if bone.startswith("calf") else Vector((0, 0, -1))
    for k in range(4):
        t = t0 + (t1 - t0) * k / 3
        c, ax, s, u, band = section(h, tl, t, lambda p: p.x * side > 0.02, ref)
        rad = ring_radii(c, ax, s, u, band, N2, grow0 + (grow1 - grow0) * (k / 3) ** 1.5)
        rings.append((c, s, u, rad))
    if flare_out: rings.reverse()
    return build(name, rings, N2, rect, lambda co: {wbone: 1.0})


for sd in ("_l", "_r"):
    # boot cuff: top of the calf, flares out toward the knee (its top edge)
    cuff("geo_bootcuff" + sd, "calf" + sd, 0.10, 0.28, BOOT_GROW[0], BOOT_GROW[1], True, REG["geosets"]["bootcuff" + sd]["rect"], "calf" + sd)
    # gauntlet cuff: the wrist end of the forearm, flaring out toward the elbow
    cuff("geo_glovecuff" + sd, "lowerarm" + sd, 0.6, 0.9, 0.034, 0.009, True, REG["geosets"]["glovecuff" + sd]["rect"], "lowerarm" + sd)

bpy.ops.wm.save_as_mainfile(filepath=path)
