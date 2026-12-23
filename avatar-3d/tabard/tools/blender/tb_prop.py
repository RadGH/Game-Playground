# Tabard props — build, paint-over views, bake and sockets for the attached models (data/props.json).
#
#   blender -b --python tb_prop.py -- build <id>     model + 4 clay views  -> build/prop_<id>.blend, build/prop_<id>_views.json
#                                                    (then: python3 tools/sheet.py prop_<id>; node tools/paint.mjs prop <id>)
#   blender -b --python tb_prop.py -- bake <id>      project the aligned painting -> models/props/<id>.glb (+ its texture)
#   blender -b --python tb_prop.py -- sockets        where every prop sits on each body -> models/props/sockets.json
#
# Model space: long axis +Z, front -Y, origin = the attach point (sword: middle of the grip; shield: the strap; helm:
# the head bone; pauldron: the shoulder joint; cape: its top edge at the middle of the back).
import bpy, bmesh, json, math, os, sys
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tb_lib as L, tb_pose as P

args = sys.argv[sys.argv.index("--") + 1:]
cmd = args[0]
PROPS = json.load(open(os.path.join(L.TABARD, "data", "props.json")))["props"]
SHIELD_OUT = 0.105    # shield sockets: metres out from the middle of the left forearm (was 0.065; see sockets)
SHIELD_SLIDE = 0.05   # ... and slid this far toward the hand (was 0), so the top clears big pauldrons
BUILD = os.path.join(L.TABARD, "build"); OUT = os.path.join(L.TABARD, "models", "props")
os.makedirs(OUT, exist_ok=True)


# ------------------------------------------------------------------ modelling helpers
def loft(bm, rings, cap0=True, cap1=True):
    """rings: lists of Vectors (same count), bottom to top; quads between, optional end caps.
    CLEAN (G21, tb_relayout.py): UV seams too — one line along the length (column 0) and round every cap, so a tube
    unfolds into one strip plus a disc per cap. A path that comes back to its start (first ring = last ring) is joined
    into a closed ring of tube (fur rolls, turbans: they were two caps lying face to face); an uncapped wall that comes
    back to its start (a band: inner -> outer -> inner) is also cut round that ring (remove_doubles joins it later)."""
    n = len(rings[0])
    same = len(rings) > 2 and all((p - q).length < 2e-4 for p, q in zip(rings[0], rings[-1]))
    closed = CLEAN and same and (cap0 or cap1)
    band = CLEAN and same and not (cap0 or cap1)
    if closed: rings = rings[:-1]; cap0 = cap1 = False
    if CLEAN and not closed and not band:
        # an end ring under 3 mm from its middle on average (a spike's or a blade's tip) becomes one point: the long faces
        # running into a 2 mm ring were needles (slivers) and the ring itself a hole or a pin-head cap
        rings = [list(r) for r in rings]
        for e in (0, -1):
            c = sum(rings[e], Vector()) / n; nb = rings[1 if e == 0 else -2]; cn = sum(nb, Vector()) / n
            mr = sum((p - c).length for p in rings[e]) / n
            if mr < 0.0045 and mr < 0.5 * sum((p - cn).length for p in nb) / n:
                rings[e] = [c.copy() for _ in range(n)]
                if e == 0: cap0 = False
                else: cap1 = False
    if CLEAN:
        # rings far apart for their size (a 6 mm tube with 6 cm between rings): extra rings in between, so no face is a
        # needle (a triangle with a corner under 3°): at most 10 ring edges between rings
        def edge(r):
            es = sorted((r[i] - r[(i + 1) % n]).length for i in range(n)); return es[n // 2]
        out = [rings[0]]
        for a, b in zip(rings, rings[1:]):
            e = max(edge(a), edge(b)); d = sum((p - q).length for p, q in zip(a, b)) / n
            k = min(6, int(d / (10 * e))) if e > 1e-6 else 0
            ca, cb = sum(a, Vector()) / n, sum(b, Vector()) / n
            # only between rings turned the same way (a ring turned against the next would shrink to a knot half way)
            if any((p - ca).length > 1e-6 and (q - cb).length > 1e-6 and (p - ca).normalized().dot((q - cb).normalized()) < 0.7 for p, q in zip(a, b)): k = 0
            for s_ in range(1, k + 1): out.append([p.lerp(q, s_ / (k + 1)) for p, q in zip(a, b)])
            out.append(b)
        rings = out
    vs = [[bm.verts.new(p) for p in r] for r in rings]
    pairs = list(zip(vs, vs[1:])) + ([(vs[-1], vs[0])] if closed else [])
    for a, b in pairs:
        for i in range(n): bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    if cap0: bm.faces.new(list(reversed(vs[0])))
    if cap1: bm.faces.new(vs[-1])
    if CLEAN:
        for a, b in pairs: seam(bm, a[0], b[0])
        for r in ([vs[0]] if cap0 or closed or band else []) + ([vs[-1]] if cap1 or band else []):
            for i in range(n): seam(bm, r[i], r[(i + 1) % n])
    return vs


def ring(c, rx, ry, n, z=None, phase=0.0):
    return [Vector((c.x + rx * math.cos(phase + 2 * math.pi * i / n), c.y + ry * math.sin(phase + 2 * math.pi * i / n), c.z if z is None else z)) for i in range(n)]


def box(bm, c, sx, sy, sz):
    r = bmesh.ops.create_cube(bm, size=1.0)
    for v in r["verts"]: v.co = Vector((c.x + v.co.x * sx, c.y + v.co.y * sy, c.z + v.co.z * sz))


_HEAD = {}
def head_size(body="male"):
    """A body's head, measured on the built body: Head bone, half-width, front/back depth, crown, and every head point
    relative to the Head bone (helm fit + the poke check). Props are modelled on the man; the sockets scale them by
    head half-width for the woman."""
    if body in _HEAD: return _HEAD[body]
    bpy.ops.wm.open_mainfile(filepath=L.final_blend(body))
    o = bpy.data.objects["Body"]; a = next(x for x in bpy.data.objects if x.type == "ARMATURE")
    hb = a.matrix_world @ a.data.bones["Head"].head_local; nz = (a.matrix_world @ a.data.bones["neck_01"].head_local).z
    hv = [o.matrix_world @ v.co for v in o.data.vertices if (o.matrix_world @ v.co).z > nz + 0.03]
    _HEAD[body] = (hb, max(abs(v.x) for v in hv), min(v.y for v in hv), max(v.y for v in hv), max(v.z for v in hv),
                   [v - hb for v in hv])
    _EYES[body] = find_eyes(body, o, hb)                               # for eye_check (while the body file is open)
    print("EYES", body, _EYES[body][1], [[round(c, 3) for c in e] for e in _EYES[body][0]])
    return _HEAD[body]


def head_fit():
    """The man's head in prop space (origin = Head bone): the numbers every head shape is built from."""
    hb, hx, y0, y1, ztop, pts = head_size("male")
    # both heads in prop space (each scaled the way its socket scales the prop), so tight parts clear the woman's
    # head too (her forehead and crown sit further out than the man's once scaled — 2026-11-23 nasal helm)
    both = [p / (hx / 0.098) for p in pts]
    if "female" in _HEAD:
        f = _HEAD["female"]; both += [p / (f[1] / 0.098) for p in f[5]]
    return {"hx": hx, "y0": y0 - hb.y, "y1": y1 - hb.y, "cy": (y0 + y1) / 2 - hb.y, "top": ztop - hb.z, "pts": both,
            "brow": 0.55 * (ztop - hb.z)}   # just above the painted eyebrows (0.5 put the leather cap over the eyes)


def head_pivot(H):
    """The point a head prop's place.turn swings it about: the middle of the man's head (prop space)."""
    return Vector((0, H["cy"], 0.5 * H["top"]))


def place_matrix(pr, pivot):
    """A head prop's extra seat on the head, in prop space (data/props.json place): turn = degrees it tips back about
    the side-to-side axis through the head's middle (front edge up, back edge down — a hat pushed back off the
    eyes), lift = metres up. A rigid move, so the painting still fits (no repaint). Used by the sockets AND the checks."""
    t = math.radians(pr.get("place", {}).get("turn", 0)); lift = pr.get("place", {}).get("lift", 0); back = pr.get("place", {}).get("back", 0)   # back: metres toward the nape (old great helms, 2026-12-03)
    return (Matrix.Translation(Vector((0, back, lift))) @ Matrix.Translation(pivot) @ Matrix.Rotation(-t, 4, "X")   # +X turn would tip the front DOWN
            @ Matrix.Translation(-pivot))


def seat_matrix(pr, body=None):
    """A shoulder guard's seat on the shoulder (data/props.json place.seat, F2 2026-12-03; also held items on a grip), in the pad's own frame (x out,
    y back, z up; the right pad is the left one mirrored, so the same numbers work on both): roll = degrees the OUTER side
    goes down about the front-back axis through the socket (the pads sat level and their inner edge floated off the
    shoulder with a gap underneath), pitch = degrees about the side axis, dx / dy / dz = metres. A rigid move, so the
    painting still fits. Picked with tests/qa-pauldron-gap.mjs TRY=…"""
    st = dict(pr.get("place", {}).get("seat") or {})
    # per body (2026-12-22, Crownmarch R12): place.seat.<body> = numbers that replace the shared ones on that body only (the
    # Vanguard's huge plates crossed the woman's own helm 60 mm in the run: smaller and lower on her)
    if body and isinstance(st.get(body), dict): st.update(st[body])
    return (Matrix.Translation(Vector((st.get("dx", 0), st.get("dy", 0), st.get("dz", 0))))
            @ Matrix.Rotation(math.radians(st.get("roll", 0)), 4, "Y") @ Matrix.Rotation(math.radians(st.get("pitch", 0)), 4, "X")
            @ Matrix.Scale(st.get("scale", 1.0), 4))   # P3c: scale = a smaller / bigger pad (same painting), e.g. so a bell mantle fits without tipping far out


# ------------------------------------------------------------------ eyes (the eye-clearance check)
_EYES = {}
def find_eyes(body, o, hb):
    """Both eye centres of a body, relative to its Head bone (Blender world axes), on the face's surface.
    models/<body>_face.json (the face layer's landmarks) wins when present: `eyes` = [[x,y,z], [x,y,z]] in world
    metres, or {l:[..], r:[..]}. Otherwise the pupils are found on the painted skin's front view
    (build/<body>_skin_front.png: the darkest spot each side of the face between nose and brow) and dropped onto the
    face with a ray from the front."""
    fj = os.path.join(L.TABARD, "models", f"{body}_face.json")
    if os.path.exists(fj):
        # the face layer's landmarks (tools/blender/tb_face.py): eyes.l/r = {centre, radius, forward} in the Head bone's
        # own frame; the check starts from the front of the eyeball (centre + forward x radius)
        d = json.load(open(fj)); e = d.get("eyes") or {}
        a = next(x for x in bpy.data.objects if x.type == "ARMATURE"); Mh = a.matrix_world @ a.data.bones["Head"].matrix_local
        pts = []
        for side in ("l", "r"):
            q = e.get(side) or {}
            if "centre" in q:
                c = Vector(q["centre"]) + Vector(q.get("forward", (0, 0, 1))) * q.get("radius", 0.0)
                pts.append(Mh @ c - hb)
        if len(pts) == 2: return pts, "face.json"
    import numpy as np
    meta = json.load(open(os.path.join(BUILD, f"{body}_views.json")))
    img = bpy.data.images.load(os.path.join(BUILD, f"{body}_skin_front.png"))
    W, Hh = img.size; a_ = np.array(img.pixels[:], dtype=np.float32).reshape(Hh, W, 4)[::-1]   # row 0 = top
    lum = a_[..., 0] * 0.3 + a_[..., 1] * 0.59 + a_[..., 2] * 0.11 + (1 - a_[..., 3])           # outside = bright
    lum = sum(np.roll(np.roll(lum, dy, 0), dx, 1) for dy in (-1, 0, 1) for dx in (-1, 0, 1)) / 9  # 3x3 blur
    # a pupil is dark with the light eye-white beside it (a brow or lash line is dark beside itself too), and the two
    # eyes mirror each other: search the pair together (one side alone picked the man's brow, 2026-11-23)
    sc = lum - 0.4 * (np.roll(lum, 4, 1) + np.roll(lum, -4, 1))
    ppm = meta["h_px"] / meta["height_m"]
    bvh = BVHTree.FromObject(o, bpy.context.evaluated_depsgraph_get())
    best = None
    for zz in range(int((hb.z + 0.07 - meta["centre_z"]) * ppm), int((hb.z + 0.15 - meta["centre_z"]) * ppm)):
        for xx in range(int(0.015 * ppm), int(0.06 * ppm)):
            v = sc[Hh // 2 - zz, W // 2 + xx] + sc[Hh // 2 - zz, W // 2 - xx]
            if best is None or v < best[0]: best = (v, xx / ppm, meta["centre_z"] + zz / ppm)
    out = []
    for sgn in (1, -1):
        x, z = sgn * best[1], best[2]
        hit = bvh.ray_cast(Vector((x, -2.0, z)), Vector((0, 1, 0)), 4.0)[0]
        out.append((hit if hit is not None else Vector((x, hb.y - 0.1, z))) - hb)
    return out, "skin painting"


def eye_check(o, pr):
    """Can each eye see straight out? Rays from both eye centres of BOTH bodies (each body's head scaled the way its
    socket scales the prop, then the prop's place.turn/lift undone): straight ahead, 15° to either side, 8° and 15° up.
    Any ray that meets the prop = that eye is covered from the front at eye level (kettle-helm brim, wizard-hat brim
    2026-11-23). Closed helms (place.coversFace) report but never fail."""
    bvh = BVHTree.FromPolygons([v.co.copy() for v in o.data.vertices], [tuple(p.vertices) for p in o.data.polygons])
    Pinv = place_matrix(pr, head_pivot(head_fit())).inverted(); R = Pinv.to_3x3()
    # the up rays: the library's idle / walk hold the head 12-18° down (tests: Head bone pitch), so a camera at eye
    # level sees the face from that far above the head's own forward — 8° and 15° up must be clear too
    fan = [Vector((0, -1, 0)), Vector((math.sin(0.26), -math.cos(0.26), 0)), Vector((-math.sin(0.26), -math.cos(0.26), 0)),
           Vector((0, -math.cos(0.14), math.sin(0.14))), Vector((0, -math.cos(0.26), math.sin(0.26)))]
    res = {}
    for body in ("male", "female"):
        k = head_size(body)[1] / 0.098; eyes, src = _EYES[body]
        blocked = []
        for e in eyes:
            q = Pinv @ (e / k + Vector((0, -0.004, 0)))           # 4 mm in front of the painted eye
            for d in fan:
                hit = bvh.ray_cast(q, (R @ d).normalized(), 0.6)
                if hit[0] is not None: blocked.append([round(c, 3) for c in hit[0]])
        res[body] = {"blocked": len(blocked), "rays": len(eyes) * len(fan), "eyes_from": src,
                     "eyes": [[round(c, 3) for c in e] for e in eyes], "first_hit": blocked[0] if blocked else None}
    res["coversFace"] = bool(pr.get("place", {}).get("coversFace"))
    return res


# ------------------------------------------------------------------ torso fit (tabards)
_TORSO = {}
def torso_fit(bone):
    """Both torsos in a prop's frame anchored at `bone`'s head (pelvis: the belt flaps; spine_03: the chest panels):
    for a grid of (x, z) the front-most and back-most body surface (rays from the front / back), each body scaled by
    its torso length against the man's (the socket's scale). Returns {"front": {(xi, zi): y}, "back": …, "land": {…}}
    with x, z in cm steps; the woman's chest and the man's belly both count (worst case)."""
    if bone in _TORSO: return _TORSO[bone]
    fr, bk = {}, {}; land = {}; male_len = None
    for body in ("male", "female"):
        bpy.ops.wm.open_mainfile(filepath=L.final_blend(body))
        o = bpy.data.objects["Body"]; a = next(x for x in bpy.data.objects if x.type == "ARMATURE")
        hw = lambda n: a.matrix_world @ a.data.bones[n].head_local
        tl = hw("neck_01").z - hw("pelvis").z; male_len = male_len or tl; s = tl / male_len
        A = hw(bone); bvh = BVHTree.FromObject(o, bpy.context.evaluated_depsgraph_get())
        if body == "male":
            land = {"belt": hw("pelvis").z + 0.145 - A.z, "collar": hw("neck_01").z - 0.075 - A.z, "knee": hw("calf_l").z + 0.05 - A.z}
        for xi in range(-20, 21):
            for zi in range(-70, 45):
                p = A + Vector((xi / 100, 0, zi / 100)) * s
                h1 = bvh.ray_cast(Vector((p.x, A.y - 1.5, p.z)), Vector((0, 1, 0)), 3.0)[0]
                h2 = bvh.ray_cast(Vector((p.x, A.y + 1.5, p.z)), Vector((0, -1, 0)), 3.0)[0]
                if h1 is not None: fr[(xi, zi)] = min(fr.get((xi, zi), 9), (h1.y - A.y) / s)
                if h2 is not None: bk[(xi, zi)] = max(bk.get((xi, zi), -9), (h2.y - A.y) / s)
    _TORSO[bone] = {"front": fr, "back": bk, "land": land}
    return _TORSO[bone]


def drape(fit, side, x, z_from, z_to, pad):
    """Cloth hanging from z_from down to z_to over column x: never inside the body, and never back in under a bulge
    above it (it falls straight down from the chest, like cloth). side: 'front' (y smaller = further out) or 'back'."""
    g = fit[side]; sg = -1 if side == "front" else 1; xi = round(x * 100)
    ys = []; cur = None
    for zi in range(round(z_from * 100), round(z_to * 100) - 1, -1):
        cands = [g[(xx, zi)] for xx in range(max(-20, xi - 2), min(20, xi + 2) + 1) if (xx, zi) in g]
        y = (min(cands) if sg < 0 else max(cands)) + sg * pad if cands else None
        if y is not None: cur = y if cur is None else (min(cur, y) if sg < 0 else max(cur, y))
        ys.append((zi / 100, cur))
    return ys


_BACK = {}
def back_fit():
    """Capes (2026-12-03): both upper bodies in the cape socket's frame (anchor upper_back: origin 2.5 cm behind the
    farthest point of the back at neck height, the woman scaled 0.93 like her socket), as one BVH of the torso, neck,
    collarbones and the TOP of the upper arms only (the rest pose is a T-pose: a cape must not be shaped round arms held
    out sideways). Returns {"bvh": [male, female], "ay": y of the neck's line in this frame}."""
    if _BACK: return _BACK
    keep = {"pelvis", "spine_01", "spine_02", "spine_03", "neck_01", "clavicle_l", "clavicle_r", "upperarm_l", "upperarm_r"}
    trees = []
    for body in ("male", "female"):
        bpy.ops.wm.open_mainfile(filepath=L.final_blend(body))
        a = next(x for x in bpy.data.objects if x.type == "ARMATURE"); o = bpy.data.objects["Body"]
        hw = lambda n: a.matrix_world @ a.data.bones[n].head_local
        vs = [o.matrix_world @ v.co for v in o.data.vertices]; nz = hw("neck_01").z
        chest_back = max(v.y for v in vs if hw("spine_02").z < v.z < nz and abs(v.x) < 0.16) + 0.02   # as in `sockets`
        O = Vector((0, chest_back + 0.025, nz - 0.01)); s = 1.0 if body == "male" else 0.93
        names = {g.index: g.name for g in o.vertex_groups}; ok = []
        for v in o.data.vertices:
            g = max(v.groups, key=lambda g: g.weight, default=None); n = names.get(g.group) if g else None
            w = vs[v.index]
            if n in ("upperarm_l", "upperarm_r"):   # only the shoulder cap: near the joint, upper half
                ua = hw(n); ok.append((w - ua).length < 0.09 and w.z > ua.z - 0.01)
            else: ok.append(n in keep)
        polys = [tuple(p.vertices) for p in o.data.polygons if all(ok[i] for i in p.vertices)]
        trees.append(BVHTree.FromPolygons([(w - O) / s for w in vs], polys))
        if body == "male": _BACK["ay"] = (hw("neck_01").y - O.y)
    _BACK["bvh"] = trees
    return _BACK


def push_out(pts, pad, iters=3):
    """Move every point (cape frame) at least `pad` outside both upper bodies (back_fit), along the surface normal."""
    F = back_fit()
    for _ in range(iters):
        for p in pts:
            for t in F["bvh"]:
                loc, nrm, _i, _d = t.find_nearest(p, 0.4)
                if loc is None: continue
                if (p - loc).dot(nrm) < pad: p[:] = loc + nrm * pad
    return pts


def fit_line(pts, pad, passes=4):
    """A tube's centre line pushed outside both bodies, then smoothed (push_out alone left the rolls lumpy)."""
    for _ in range(2):
        push_out(pts, pad)
        for _ in range(passes):
            q = [p.copy() for p in pts]
            for i in range(1, len(pts) - 1): pts[i][:] = q[i] * 0.5 + (q[i - 1] + q[i + 1]) * 0.25
    return pts


def fit_grid(rows, pad, passes=4):
    """A sheet (rows of points) pushed outside both bodies and smoothed across and down, twice."""
    for _ in range(2):
        for r in rows: push_out(r, pad)
        for _ in range(passes):
            q = [[p.copy() for p in r] for r in rows]
            for i in range(1, len(rows)):
                for j in range(len(rows[i])):
                    nb = [q[i][j - 1] if j > 0 else None, q[i][j + 1] if j + 1 < len(q[i]) else None, q[i - 1][j], q[i + 1][j] if i + 1 < len(q) else None]
                    nb = [n for n in nb if n is not None]
                    rows[i][j][:] = q[i][j] * 0.5 + sum(nb, Vector()) * (0.5 / len(nb))
    for r in rows: push_out(r, pad * 0.8, iters=1)
    return rows


def sheet(bm, cols, rows):
    """Quads over a grid of points rows[r][c] (a flat cloth sheet; inner points so the paint projection has them)."""
    vs = [[bm.verts.new(p) for p in r] for r in rows]
    for r in range(len(vs) - 1):
        for c in range(len(vs[r]) - 1): bm.faces.new((vs[r][c], vs[r + 1][c], vs[r + 1][c + 1], vs[r][c + 1]))
    return vs


# ------------------------------------------------------------------ limb + waist fit (armour pilot, 2026-12-02: belts, bracers, cuffs)
# Belts sit on the pelvis bone, bracers and gauntlet cuffs on the forearm (lowerarm_l/_r), boot cuffs on the shin
# (calf_l/_r). Each is one band round the body part, measured on BOTH bodies and BOTH sides: rays from the bone's line
# outward at a ring of angles give the skin's radius; each body's radii are divided by its own radius scale (the socket
# scales the prop back up per body, sideways by that radius scale and along the bone by the bone-length ratio), and the
# widest of the four wins, so the band clears every arm or leg it is put on.
LIMB_BONES = {"forearm": ("lowerarm", "hand"), "shin": ("calf", "foot")}
LIMB_MID = {"forearm": (0.3, 0.7), "shin": (0.2, 0.6), "waist": (0.06, 0.16)}   # where the radius scale is measured


def limb_frame(a, B, kind, side):
    """(origin, x, y, z, length) of a limb band's frame in world space at rest. z runs down the bone (elbow -> wrist,
    knee -> ankle; up for the waist), y is the body's back (+Y) made square to it, x = y × z — mirrored on the right side
    (x flipped), so the right band is the left one seen in a mirror."""
    AW = a.matrix_world
    if kind == "waist":
        o = AW @ B["pelvis"].head_local
        return o, Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1)), (AW @ B["neck_01"].head_local).z - o.z
    b0, b1 = LIMB_BONES[kind]
    o = AW @ B[f"{b0}_{side}"].head_local; e = AW @ B[f"{b1}_{side}"].head_local
    z = e - o; L = z.length; z.normalize()
    y = Vector((0, 1, 0)); y = (y - z * y.dot(z)).normalized(); x = y.cross(z)
    if side == "r": x = -x
    return o, x, y, z, L


_LIMB = {}
def limb_fit(kind):
    """{"ts", "na", "R": {(ti, ai): normalised radius}, "L": the man's length, "scale": {body: (radius k, length k)}}.
    Limbs: t = fraction of the bone (-0.1 .. 1.1); waist: t = metres above the pelvis bone (the man's), L = 1."""
    if kind in _LIMB: return _LIMB[kind]
    na = 32
    ts = [i / 100 for i in range(-12, 31)] if kind == "waist" else [i / 40 for i in range(-4, 45)]
    raw = {}; lens = {}
    for body in ("male", "female"):
        bpy.ops.wm.open_mainfile(filepath=L.final_blend(body))
        o = bpy.data.objects["Body"]; a = next(x for x in bpy.data.objects if x.type == "ARMATURE")
        B = {b.name: b for b in a.data.bones}; bvh = BVHTree.FromObject(o, bpy.context.evaluated_depsgraph_get())
        for side in (("c",) if kind == "waist" else ("l", "r")):
            org, x, y, z, Lb = limb_frame(a, B, kind, side); lens[body] = Lb
            for ti, t in enumerate(ts):
                p = org + z * (t if kind == "waist" else t * Lb)
                for ai in range(na):
                    ang = 2 * math.pi * ai / na; d = x * math.cos(ang) + y * math.sin(ang)
                    h = bvh.ray_cast(p, d, 0.3)[0]
                    if h is not None: raw.setdefault(body, {}).setdefault((ti, ai), []).append((h - p).length)
    lo, hi = LIMB_MID[kind]
    def mean_r(body):
        v = [max(rs) for (ti, ai), rs in raw[body].items() if lo <= ts[ti] <= hi]
        return sum(v) / len(v)
    mr = mean_r("male")
    scale = {b: (mean_r(b) / mr, 1.0 if b == "male" else lens[b] / lens["male"]) for b in ("male", "female")}
    R = {}
    if kind == "waist":
        # G6 (owner 2026-12-03, ref g-8: belts too wide, flared at the bottom): one radius scale per body left the man's belt
        # 3-4 cm off his hips at the sides (the woman's hips are wider at the sides, his body deeper front to back) — so
        # the waist gets a scale per body ACROSS (x, the sides) and FRONT-TO-BACK (y): each sample is divided by the
        # radius of that ellipse at its angle, and the socket scales the band back by (sx, sy)
        def mean_dir(body, side):
            v = [max(rs) for (ti, ai), rs in raw[body].items() if lo <= ts[ti] <= hi
                 and (abs(math.cos(2 * math.pi * ai / na)) > 0.8 if side else abs(math.sin(2 * math.pi * ai / na)) > 0.8)]
            return sum(v) / len(v)
        mx, my = mean_dir("male", True), mean_dir("male", False)
        scale = {b: (mean_dir(b, True) / mx, 1.0, mean_dir(b, False) / my) for b in ("male", "female")}
        for b in ("male", "female"):
            sx, _, sy = scale[b]
            for (ti, ai), rs in raw[b].items():
                a_ = 2 * math.pi * ai / na; e = 1.0 / math.sqrt((math.cos(a_) / sx) ** 2 + (math.sin(a_) / sy) ** 2)
                R[(ti, ai)] = max(R.get((ti, ai), 0.0), max(rs) / e)
    else:
        for b in ("male", "female"):
            for k, rs in raw[b].items(): R[k] = max(R.get(k, 0.0), max(rs) / scale[b][0])
    _LIMB[kind] = {"ts": ts, "na": na, "R": R, "L": 1.0 if kind == "waist" else lens["male"], "scale": scale,
                   "tspread": 0 if kind == "waist" else 1, "aspread": 0 if kind == "waist" else 1}   # waist: no spread (it took the wider hip a cm below and 11° round)
    print("FIT", kind, "scale", {b: [round(v, 3) for v in s] for b, s in scale.items()}, "L", round(_LIMB[kind]["L"], 3))
    return _LIMB[kind]


def fit_r(F, t, ang, spread=1):
    """The skin radius at (t, angle), the largest of the nearest samples (± spread steps either way: conservative)."""
    ts = F["ts"]; na = F["na"]
    ti = min(range(len(ts)), key=lambda i: abs(ts[i] - t)); ai = round(ang / (2 * math.pi) * na) % na
    ts_ = min(spread, F.get("tspread", spread)); sp_ = min(spread, F.get("aspread", spread))
    vals = [F["R"].get((tj, (ai + d) % na)) for tj in range(max(0, ti - ts_), min(len(ts), ti + ts_ + 1)) for d in range(-sp_, sp_ + 1)]
    vals = [v for v in vals if v]
    return max(vals) if vals else None


def band_rings(F, ts, pad, n=20, z_of=None, spread=1):
    """Rings (inner surface) at each t: the skin radius + pad(t, angle) all round, bumps smoothed outward only.
    spread: neighbouring fit samples (each way) the radius is the largest of (R9b: 0 for snug straps, build.fit_spread)."""
    rings = []
    z_of = z_of or (lambda t: t * F["L"])
    for t in ts:
        rs = [fit_r(F, t, 2 * math.pi * i / n, spread) for i in range(n)]
        known = [r for r in rs if r] or [0.04]; rs = [r or max(known) for r in rs]
        rs = [max(rs[i], (rs[i - 1] + rs[i] + rs[(i + 1) % n]) / 3) for i in range(n)]
        rings.append([Vector((math.cos(2 * math.pi * i / n) * (r + pad(t, 2 * math.pi * i / n)),
                              math.sin(2 * math.pi * i / n) * (r + pad(t, 2 * math.pi * i / n)), z_of(t))) for i, r in enumerate(rs)])
    return rings


def thick_band(bm, inner, thick, lip=0.0):
    """A closed band with a wall `thick` thick from its inner rings (outer = each point pushed out from the axis); the
    two edges are rounded off by `lip` (a rolled edge)."""
    def out(r, k):
        return [Vector((p.x, p.y, 0)).normalized() * (Vector((p.x, p.y, 0)).length + k) + Vector((0, 0, p.z)) for p in r]
    outer = [out(r, thick) for r in inner]
    if lip:
        outer[0] = out(inner[0], thick + lip); outer[-1] = out(inner[-1], thick + lip)
    rings = [inner[0]] + outer + inner[::-1]
    vs = loft(bm, rings, cap0=False, cap1=False)
    if CLEAN:   # G21: the outside one strip, the inside (with both rims) another
        m = len(inner[0])
        for r in [r_ for r_ in vs if any((r_[0].co - q[0]).length < 1e-7 for q in (outer[0], outer[-1]))]:
            for i in range(m): seam(bm, r[i], r[(i + 1) % m])
    bmesh.ops.remove_doubles(bm, verts=[v for r in vs for v in r], dist=0.0002)
    return outer


def band_point(F, t, ang, out, z_of=None, spread=1):
    """A point `out` metres outside the skin at (t, angle) — where studs, buckles and pouches go."""
    r = fit_r(F, t, ang, spread) or 0.05; z = (z_of or (lambda t_: t_ * F["L"]))(t)
    return Vector((math.cos(ang) * (r + out), math.sin(ang) * (r + out), z)), Vector((math.cos(ang), math.sin(ang), 0))


def stud(bm, at, nrm, r=0.009):
    """A round domed stud (rivet head) sitting on a surface with normal nrm."""
    s = bmesh.ops.create_uvsphere(bm, u_segments=8, v_segments=5, radius=r)
    q = Vector((0, 0, 1)).rotation_difference(nrm)
    for v in s["verts"]:
        c = v.co.copy(); c.z *= 0.6; v.co = at + q @ c


def gem(bm, at, nrm, r=0.024, depth=0.5, bezel=0.0045):
    """O7 endgame sets (2026-12-05): a big oval cabochon set in a raised ring (bezel), at `at` (already sunk a few mm
    into the surface it sits on), facing nrm. The painting gives it its colour; props.json `glow` makes it shine."""
    nrm = nrm.normalized(); q = Vector((0, 0, 1)).rotation_difference(nrm)
    s = bmesh.ops.create_uvsphere(bm, u_segments=12, v_segments=7, radius=r)
    for v in s["verts"]:
        c = v.co.copy(); c.z *= depth; c.y *= 1.18; v.co = at + q @ c
    if bezel:   # the setting: a closed ring round the stone's foot, half sunk too
        path = [at + q @ Vector((r * 1.04 * math.cos(2 * math.pi * i / 16), r * 1.18 * 1.04 * math.sin(2 * math.pi * i / 16), 0.0)) for i in range(17)]
        path[-1] = path[0].copy()
        tube(bm, path, [bezel] * 17, n=6)


def dome(bm, at, nrm, up, w, h, d, seg=(12, 7)):
    """R9 (2026-12-18): a domed pad (knee / elbow pad, a lens): half an ellipsoid w wide, h tall (along `up`), d deep, its
    flat back at `at` sunk into the surface it sits on, bulging along nrm. A closed shape (the back half lies inside)."""
    nrm = nrm.normalized(); up = (up - nrm * up.dot(nrm)).normalized(); side = up.cross(nrm)
    s = bmesh.ops.create_uvsphere(bm, u_segments=seg[0], v_segments=seg[1], radius=1.0)
    for v in s["verts"]:
        c = v.co.copy(); v.co = at + side * c.x * w / 2 + up * c.y * h / 2 + nrm * c.z * d


def plate_on(bm, at, nrm, up, w, h, d, cuts=2, sink=None):
    """A flat box (buckle, pouch, plate) at `at`, facing nrm, its height along `up`; with inner points for the bake."""
    nrm = nrm.normalized(); up = (up - nrm * up.dot(nrm)).normalized(); side = up.cross(nrm)
    r = bmesh.ops.create_cube(bm, size=1.0)
    sink = (0.008 if sink is None else sink) if CLEAN else 0.0    # G21: its back 8 mm into the surface it sits on (it floated 2 mm off a curved band: thin layers)
    for v in r["verts"]:
        c = v.co.copy(); v.co = at + side * c.x * w + up * c.z * h + nrm * (c.y * (d + sink) + d / 2 - sink / 2)
    subdivided(bm, r["verts"], cuts)


HEAD_SHAPES = ("helm_bulwark", "helm_open", "cap", "hood", "circlet", "hat_wizard", "sallet", "mask", "glasses")
DEFAULT_PARTS = {"helm_bulwark": ["plume"], "pauldron_bulwark": ["lames"]}   # what the first props were built with


def hug_r(H, a, z, band=0.016, width=0.25):
    """How far the head reaches from its middle line in direction a (radians, -90° = the face) around height z."""
    c = Vector((0, H["cy"], 0)); d = Vector((math.cos(a), math.sin(a), 0)); rs = []
    for p in H["pts"]:
        if abs(p.z - z) > band: continue
        q = Vector((p.x, p.y - c.y, 0))
        if q.length > 1e-6 and q.normalized().dot(d) > math.cos(width): rs.append(q.dot(d))
    return max(rs) if rs else None


def hug_point(H, a, z, pad):
    """A point `pad` metres outside the head at direction a, height z (above the crown: the last ring that had head)."""
    r = None; zz = z
    while r is None and zz > -0.1:
        r = hug_r(H, a, zz); zz -= 0.01
    r = (r or 0.08) * (1.0 if zz + 0.01 >= z else max(0.2, 1 - (z - zz) * 6))
    return Vector((math.cos(a) * (r + pad), H["cy"] + math.sin(a) * (r + pad), z))


def hug_ring(H, z, n, pad, phase=-math.pi / 2, shrink=0.0):
    """A closed ring following the head's real outline (not an ellipse) `pad` metres out — for parts that sit tight on
    the head (circlet, cap, hat band). z: a height, or a function of the direction (a tilted band). Bumps (ears) are
    smoothed outward only, so nothing pokes through."""
    zf = z if callable(z) else (lambda a: z)
    angs = [phase + 2 * math.pi * i / n for i in range(n)]
    rs = []
    for a in angs:
        r = hug_r(H, a, zf(a))
        rs.append(r)
    known = [r for r in rs if r is not None] or [0.08]
    rs = [r if r is not None else sum(known) / len(known) for r in rs]
    rs = [max(rs[i], (rs[i - 1] + rs[i] + rs[(i + 1) % n]) / 3) for i in range(n)]
    return [Vector((math.cos(a) * (r + pad), H["cy"] + math.sin(a) * (r + pad), zf(a))) for a, r in zip(angs, rs)]


def plate_shield(bm, pts, bulge, centre, drop, rings_in=()):
    if CLEAN and not rings_in: rings_in = (0.35, 0.7)   # G21: the face's middle fans from an inner ring (from the outline: 380 mm needles)
    if CLEAN:   # G21: the outline's points spread evenly along it (they crowded at the point: needle triangles in the middle)
        P_ = [Vector((x, 0, z)) for x, z in pts]; seg = [(P_[(i + 1) % len(P_)] - P_[i]).length for i in range(len(P_))]
        tot = sum(seg); out_ = []; i_ = 0; acc = 0.0
        for k_ in range(len(P_)):
            d_ = tot * k_ / len(P_)
            while acc + seg[i_] < d_: acc += seg[i_]; i_ += 1
            q_ = P_[i_].lerp(P_[(i_ + 1) % len(P_)], (d_ - acc) / max(seg[i_], 1e-9)); out_.append((q_.x, q_.z))
        pts = out_
    """A shield plate from its outline (x, z): domed front (bulge), a rim, a flat back, then moved down by `drop`.
    rings_in: inner outline copies (fractions) so the front has points inside it for the paint projection."""
    cx, cz = centre; mine = []
    def P(x, z, y): v = bm.verts.new(Vector((x, y, z))); mine.append(v); return v
    rings = [[P(x * 0.97, z * 0.97, bulge(x, z) - 0.012) for x, z in pts]]
    for f in sorted(rings_in, reverse=True):
        rings.append([P(cx + (x - cx) * f, cz + (z - cz) * f, bulge(cx + (x - cx) * f, cz + (z - cz) * f) - 0.012) for x, z in pts])
    rimf = [P(x, z, -0.016) for x, z in pts]
    back = [P(x, z, 0.016) for x, z in pts]
    n = len(pts)
    cf = P(cx, cz, bulge(cx, cz) - 0.012); cb = P(cx, cz, 0.01)
    for i in range(n):
        j = (i + 1) % n
        if not CLEAN: bm.faces.new((cf, rings[-1][i], rings[-1][j]))
        for a, b in zip(rings, rings[1:]): bm.faces.new((b[i], a[i], a[j], b[j]))
        bm.faces.new((rings[0][i], rimf[i], rimf[j], rings[0][j]))
        bm.faces.new((rimf[i], back[i], back[j], rimf[j]))
        if not CLEAN: bm.faces.new((cb, back[j], back[i]))
    if CLEAN:   # G21: no fans from the middle (needles where the outline's points crowd at a point): one face each, split well
        bm.faces.new(rings[-1]); bm.faces.new(list(reversed(back)))
        for v in (cf, cb): mine.remove(v); bm.verts.remove(v)
    for v in mine: v.co.z -= drop
    box(bm, Vector((0, 0.035, 0.0)), 0.06, 0.03, 0.22)                                                       # strap block


def tube(bm, path, radii, n=6, flat=None, cap1=False):
    """A tapered tube along a list of points (horns, spikes, feathers). flat=(sideways vector, ratio) squashes the
    cross-section into a blade (feathers)."""
    rings = []
    for i, (p, r) in enumerate(zip(path, radii)):
        t = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
        a = t.orthogonal().normalized() if flat is None else flat[0].normalized()
        if CLEAN and flat is None and rings:   # G21: carry the last ring's turn along (t.orthogonal() can flip: twisted needles)
            a = a_prev
        a = (a - t * a.dot(t)); a = a.normalized() if a.length > 1e-6 else t.orthogonal().normalized(); a_prev = a; b = t.cross(a)
        k = 1.0 if flat is None else flat[1]
        rings.append([p + a * r * math.cos(2 * math.pi * j / n) + b * r * k * math.sin(2 * math.pi * j / n) for j in range(n)])
    if CLEAN and len(path) > 3 and (path[0] - path[-1]).length < 1e-5:
        # G21: a path that comes back to its start (fur roll, turban): the end ring IS the start ring, so loft closes the
        # tube into a ring (its two end caps lay on each other at the join)
        rings[-1] = [q.copy() for q in rings[0]]
    return loft(bm, rings, cap0=True, cap1=cap1)


def loft_open(bm, rows):
    """rows: lists of points (same count), NOT closed around (visor, ear flaps, hood front)."""
    vs = [[bm.verts.new(p) for p in r] for r in rows]
    for a, b in zip(vs, vs[1:]):
        for i in range(len(a) - 1): bm.faces.new((a[i], a[i + 1], b[i + 1], b[i]))
    return vs


# G21 mesh + UV cleanup pilot (artist feedback 2026-12-03): tools/blender/tb_relayout.py sets CLEAN = True and builds the
# pilot shapes (sallet, pauldron_bulwark + its lames) again as a clean, game-ready mesh: quads, no fans to one point, no
# squashed layers, UV seams along natural edges. The paint projection (build / bake) still runs on the mesh built with
# CLEAN = False, so the paint sheets and their outlines stay valid; tb_relayout.py bakes that result onto the clean mesh.
CLEAN = False
TASSEL_LEN = 1.0      # share of a tab's length kept when it moves up to the rim (0.7 tried: more of each tab lay tucked under the dome, worse poke)
TASSEL_MOVES = {}   # pid -> ([(old top, old dir, new top, new dir) per tab], scale): mantle tabs, see pauldron_bulwark


def tassel_move(o, pid):
    """Move a mantle's tabs (face layer "tassel") from where the paintings saw them to the dome's rim (a rigid move per
    tab: its texture layout stays). tb_relayout.py calls it after the painting is moved onto the clean mesh."""
    me = o.data; at = me.attributes.get("tassel")
    if at is None or pid not in TASSEL_MOVES: return 0
    moves, sc = TASSEL_MOVES[pid]; owner = {}
    for p in me.polygons:
        k = at.data[p.index].value
        if k: [owner.setdefault(v, k) for v in p.vertices]
    for vi, k in owner.items():
        b0, d, top, nd = moves[k - 1]; q = d.rotation_difference(nd)
        co = me.vertices[vi].co / sc; r = co - b0; along = r.dot(d)
        r = r + d * (along * (TASSEL_LEN - 1.0))       # shorter tabs: at full length the raised arm in the attack came through them
        me.vertices[vi].co = (top + q @ r) * sc
    me.attributes.remove(at); me.update()
    return len(owner)


def quad_cap(bm, rv, phase, lift):
    """Close a ring of points (n a multiple of 8, BMVerts going round counter-clockwise from above, rv[0] at angle
    `phase`) with an (n/4) x (n/4) grid of quads instead of a fan of thin triangles to one point. lift(a, b) adds height
    at grid position a, b in -1..1 (0 at the ring). Returns {(u, v): BMVert}; column u = n/8 runs front (v=0) to back
    when rv[0] faces the front."""
    n = len(rv); s = n // 4
    st = round((-3 * math.pi / 4 - phase) / (2 * math.pi / n)) % n
    G = {}
    for k in range(4 * s):
        side, j = divmod(k, s)
        G[[(j, 0), (s, j), (s - j, s), (0, s - j)][side]] = rv[(st + k) % n]
    co = lambda u, v: G[(u, v)].co
    for u in range(1, s):
        for v in range(1, s):
            U, V = u / s, v / s
            p = ((1 - V) * co(u, 0) + V * co(u, s) + (1 - U) * co(0, v) + U * co(s, v)
                 - ((1 - U) * (1 - V) * co(0, 0) + U * (1 - V) * co(s, 0) + (1 - U) * V * co(0, s) + U * V * co(s, s)))
            G[(u, v)] = bm.verts.new(p + Vector((0, 0, lift(2 * U - 1, 2 * V - 1))))
    for u in range(s):
        for v in range(s): bm.faces.new((G[(u, v)], G[(u + 1, v)], G[(u + 1, v + 1)], G[(u, v + 1)]))
    return G


def head_shell(bm, vs, crown=None):
    """CLEAN (G21, artist: "one half of the helmet split over three places on the texture"): a head shell built as rings
    round the head from the front middle (phase -90°) is cut down the back middle too (loft already cuts the front), so it
    unfolds as a left and a right half; crown(a, b) closes its top ring with a grid of quads (quad_cap) cut front to back."""
    n = len(vs[0])
    for a, b in zip(vs, vs[1:]): seam(bm, a[n // 2], b[n // 2])
    if crown is not None and n % 8 == 0:
        G = quad_cap(bm, vs[-1], -math.pi / 2, crown); s4 = n // 4
        for v in range(s4): seam(bm, G[(s4 // 2, v)], G[(s4 // 2, v + 1)])
        return G


def seam(bm, a, b):
    e = bm.edges.get((a, b))
    if e is not None: e.seam = True


def tube_seams(bm, vs):
    """UV seams for a capped tube (tube()/loft rings): one line along its length and round both caps."""
    for r in range(len(vs) - 1): seam(bm, vs[r][0], vs[r + 1][0])
    for r in (vs[0], vs[-1]):
        for i in range(len(r)): seam(bm, r[i], r[(i + 1) % len(r)])


def subdivided(bm, verts, cuts=2):
    """Points inside a part's faces: a bare box has only corners, all on the outline in every view, and the bake trims
    the outline — a part without inner points comes out unpainted (round 2's helm plume).
    CLEAN (G21): skipped — the painting reaches the clean model by a transfer bake, not per point, and the cuts made
    needles on thin boxes (a 1.2 cm book cover cut into 4 mm x 8 cm strips)."""
    if CLEAN: return
    bmesh.ops.subdivide_edges(bm, edges=list({e for v in verts for e in v.link_edges}), cuts=cuts, use_grid_fill=True)


# ------------------------------------------------------------------ the variant table's parts (data/props.json build.parts)
def part_plume(bm, H, top):
    r = bmesh.ops.create_cube(bm, size=1.0); y0, y1, cy = H["y0"], H["y1"], H["cy"]
    for v in r["verts"]:
        up = v.co.z > 0
        v.co = Vector((v.co.x * (0.03 if up else 0.045), cy + 0.012 + v.co.y * (y1 - y0) * (0.72 if up else 0.5) + (0.012 if up else 0), top - 0.012 + (0.075 if up else 0)))
    subdivided(bm, r["verts"], 3)


def part_wings(bm, H, side_x, z=0.10, size=1.0):
    """Two swept feathered wings on the temples: three flat feather blades each, fanned up and back. O7 (2026-12-05):
    `z` the root height and `size` the length (a winged circlet or cap wears smaller ones lower down)."""
    for s in (1, -1):
        root = Vector((s * (side_x - 0.004), H["cy"] + 0.01, z))
        for k, (ang, ln, w) in enumerate(((68, 0.22, 0.032), (48, 0.19, 0.030), (28, 0.15, 0.026))):
            ln *= size; w *= 0.55 + 0.45 * size
            a = math.radians(ang); d = Vector((s * 0.28, math.cos(a), math.sin(a))).normalized()
            base = root + Vector((s * 0.003 * k if CLEAN else 0, 0.012 * k, -0.018 * k))   # G21: 3 mm apart sideways at the root (they lay on each other)
            path = [base + d * ln * t + Vector((s * 0.02 * t * t, 0, 0.02 * math.sin(math.pi * t))) for t in (0, 0.25, 0.5, 0.75, 1.0)]
            tube(bm, path, [w, w * 1.05, w * 0.95, w * 0.7, w * 0.12], n=6, flat=(Vector((s, 0, 0)).cross(d), 0.22))


def part_horns(bm, H, side_x):
    """Two horns from the sides, out then curling up and a little forward."""
    for s in (1, -1):
        st = Vector((s * (side_x - 0.01), H["cy"] - 0.005, 0.115))
        path = [st + Vector((s * 0.13 * t, -0.03 * t * t, 0.17 * t ** 2.2)) for t in (0, 0.18, 0.36, 0.54, 0.72, 0.88, 1.0)]
        tube(bm, path, [0.034, 0.031, 0.026, 0.02, 0.014, 0.008, 0.002], n=8)


def part_spikes(bm, tips):
    for base, d, r in tips:
        d = d.normalized(); tube(bm, [base, base + d * 0.04, base + d * 0.075], [r, r * 0.55, 0.002], n=6)


# ------------------------------------------------------------------ armour sets 2 (item 2, 2026-12-03): more head + pad parts
def part_crown(bm, H, z0, pad, n_pts=8, h=0.045, w=0.028):
    """A crown on a band at height z0: n_pts pointed peaks all round (taller at the front), each a flat blade on the
    head's real outline `pad` out, with a ball on its tip."""
    band = [hug_ring(H, z0 + dz, 32, pad) for dz in (-0.012, 0.0, 0.012)]
    loft(bm, band, cap0=False, cap1=False)
    for i in range(n_pts):
        a = -math.pi / 2 + 2 * math.pi * i / n_pts; k = 1.0 if i == 0 else (0.8 if i in (1, n_pts - 1) else 0.65)
        b0 = hug_point(H, a, z0, pad + 0.004); nrm = Vector((math.cos(a), math.sin(a), 0))
        hh = h * k; path = [b0 + Vector((0, 0, dz)) + nrm * (0.08 * dz) for dz in (-0.01, hh * 0.35, hh * 0.75, hh)]
        tube(bm, path, [w * 0.6, w * 0.75, w * 0.4, 0.004], n=6, flat=(Vector((0, 0, 1)).cross(nrm), 0.35), cap1=True)
        g = bmesh.ops.create_icosphere(bm, subdivisions=1, radius=0.011 * (1.2 if i == 0 else 1.0))
        for v in g["verts"]: v.co = v.co + path[-1] + Vector((0, 0, 0.006))


def part_rays(bm, H, z0, n_rays=12):
    """A sun crown's rays: flat pointed blades all round the band, leaning out, long and short in turn."""
    for i in range(n_rays):
        a = -math.pi / 2 + 2 * math.pi * i / n_rays; ln = 0.085 if i % 2 == 0 else 0.055
        if abs(math.sin(a) - 1) < 0.3: ln *= 0.7                                         # shorter at the back
        b0 = hug_point(H, a, z0, 0.01); nrm = Vector((math.cos(a), math.sin(a), 0))
        d = (Vector((0, 0, 1)) + nrm * 0.45).normalized()
        path = [b0 + d * (ln * t) for t in (-0.1, 0.3, 0.65, 1.0)]
        tube(bm, path, [0.016, 0.019, 0.012, 0.002], n=6, flat=(Vector((0, 0, 1)).cross(nrm), 0.3), cap1=True)


def part_antlers(bm, H, z0):
    """Two branching antlers from the temples: a main beam up, out and back with three tines each."""
    for s in (1, -1):
        st = hug_point(H, math.radians(-90 + s * 62), z0 + 0.012, 0.004)
        beam = [st + Vector((s * 0.06 * t, 0.05 * t * t, 0.2 * t)) for t in (0, 0.2, 0.4, 0.6, 0.8, 1.0)]
        tube(bm, beam, [0.016, 0.015, 0.013, 0.011, 0.008, 0.003], n=7, cap1=True)
        for t, d, ln in ((0.35, Vector((s * 0.5, -0.6, 0.7)), 0.06), (0.62, Vector((s * 0.7, -0.2, 0.75)), 0.065), (0.82, Vector((-s * 0.2, 0.6, 0.8)), 0.05)):
            b = st + Vector((s * 0.06 * t, 0.05 * t * t, 0.2 * t)); d = d.normalized()
            tube(bm, [b, b + d * ln * 0.5, b + d * ln], [0.009, 0.007, 0.002], n=6, cap1=True)


def part_feather(bm, H, z0):
    """One long feather tucked into a hat band on the left side, sweeping up and back."""
    st = hug_point(H, math.radians(-90 + 70), z0 + 0.01, 0.02)
    path = [st + Vector((0.03 * t, 0.16 * t, 0.12 * math.sin(t * 1.4))) for t in (0, 0.2, 0.4, 0.6, 0.8, 1.0)]
    tube(bm, path, [0.006, 0.026, 0.032, 0.03, 0.02, 0.003], n=6, flat=(Vector((1, 0, 0)), 0.18), cap1=True)


def part_ears(bm, H, top, pad):
    """O5 (2026-12-04): two pointed pelt ears standing on the crown of a hood or cap (a hound / wolf pelt), a little back."""
    # P3c (2026-12-04, lead: "Duskhound's ears read as little horns"): the old ears were 5 cm cones (a round section 0.35
    # flat, pointing up) — horns. Now broad flat triangles: a wide base (7 cm) narrowing straight to the tip, thin front to
    # back (0.24), their flat faces to the FRONT (wide along the head's side-to-side line), set further out and leaning
    # out like a hound's pricked ears.
    for sx in (1, -1):
        a = math.radians(-90 + sx * 62)
        b0 = hug_point(H, a, top - 0.04, pad)
        nrm = Vector((math.cos(a), math.sin(a), 0)); d = (Vector((0, 0, 1)) + nrm * 0.5 + Vector((0, 0.12, 0))).normalized()
        tube(bm, [b0 - d * 0.012, b0 + d * 0.012, b0 + d * 0.036, b0 + d * 0.058, b0 + d * 0.076],
             [0.034, 0.035, 0.025, 0.013, 0.002], n=8, flat=(Vector((1, 0, 0)), 0.24), cap1=True)


def part_goggles(bm, H, z0, pad):
    """Two round brass goggles pushed up on the brow (lenses facing forward and a little up)."""
    for s in (1, -1):
        a = math.radians(-90 + s * 24); b = hug_point(H, a, z0, pad); nrm = Vector((math.cos(a), math.sin(a), 0.35)).normalized()
        rings_ = []
        for dd, rr in ((-0.004, 0.026), (0.012, 0.03), (0.024, 0.029), (0.026, 0.022), (0.02, 0.02)):
            c = b + nrm * dd; u = nrm.orthogonal().normalized(); w = nrm.cross(u)
            rings_.append([c + (u * math.cos(2 * math.pi * j / 12) + w * math.sin(2 * math.pi * j / 12)) * rr for j in range(12)])
        loft(bm, rings_, cap0=True, cap1=True)
    box(bm, hug_point(H, -math.pi / 2, z0, pad + 0.012), 0.03, 0.012, 0.012)            # the bridge


def part_turban(bm, H, zb, pad):
    """A cloth turban wound round a helm's lower edge (zb(a): the rim's height round the head, above the brow at the
    front): two fat rolls just above the rim, the upper one tipped toward the front."""
    for k, (dz, tilt, r) in enumerate(((0.026, 0.0, 0.021), (0.052, 0.01, 0.019))):
        ring_ = hug_ring(H, lambda a, dz=dz, tilt=tilt: zb(a) + dz - tilt * math.sin(a), 24, pad + r * 0.8)
        tube(bm, ring_ + [ring_[0]], [r] * 25, n=8)


def part_aventail(bm, H, z_top, pad, drop=0.13):
    """A mail curtain hanging from a helm's rim round the sides and back (open at the face), flaring onto the shoulders."""
    rows = []; n = 17
    for k, t in enumerate((0.0, 0.33, 0.66, 1.0)):
        z = z_top - drop * t; row = []
        for i in range(n):
            a = -math.pi / 2 + math.radians(58) + (2 * math.pi - 2 * math.radians(58)) * i / (n - 1)
            row.append(hug_point(H, a, z, pad + 0.02 * t + 0.03 * t * t))
        rows.append(row)
    loft_open(bm, rows)


def part_tricorne(bm, H, base, flat):
    """A tricorne's brim: out from the band and turned UP between three points (front, back-left, back-right)."""
    c = Vector((0, H["cy"], 0)); rows = []
    for ri, (out, down) in enumerate(((0.0, 0.0), (0.035, 0.008), (0.07, 0.012), (0.095, 0.014), (0.098, 0.022), (0.06, 0.016), (0.0, 0.01))):
        row = []
        for p in base:
            q = Vector((p.x, p.y - c.y, 0)); a = math.atan2(q.y, q.x)
            k = math.sin(1.5 * (a + math.pi / 2)) ** 2                                   # 0 at the three points, 1 between
            o = out * (1 - 0.3 * k); up = 1.5 * k * o                                  # turned up steeply between the points
            # CLEAN (G21): where the brim turns right up its two faces met (the "down" went to 0): the underside keeps
            # 3-8 mm below the top
            extra = (0.003 + 0.005 * k) if CLEAN and ri >= 4 else 0.0
            row.append(p + q.normalized() * o + Vector((0, 0, up - down * (1 - k) - extra)))
        rows.append(row)
    loft(bm, rows, cap0=False, cap1=False)


def part_crest_spikes(bm, H, top, n=5):
    """A row of spikes along the top of a helm from the brow to the back."""
    for i in range(n):
        t = i / (n - 1); y = H["y0"] + 0.03 + (H["y1"] - H["y0"] - 0.06) * t
        z = top + 0.03 - 0.06 * (2 * t - 1) ** 2
        part_spikes(bm, [(Vector((0, y, z)), Vector((0, 0.25 * (t - 0.5), 1)), 0.022 if 0 < i < n - 1 else 0.016)])


# ------------------------------------------------------------------ held items (fal rebuild, 2026-12-03)
# The fal.ai held items (avatar-3d/fal/data/catalog.json, kind "held") rebuilt as Tabard props: shape "held" builds a
# weapon from build.pieces, a list of simple pieces in the fal weapon convention (long axis +Z, front -Y, origin = the
# grip; blades are wide along X and thin along Y). Every piece may also say mirror (a copy with x flipped), rot (degrees
# about +Z), tilt (degrees about +Y, after rot), roll (degrees about +X, last) and at ([x, y, z] moved by, after the
# turns); mirror: true / "x" copies it with x flipped, "z" with z flipped (a bow's lower limb).
HELD_PIECES = ("rod", "ball", "gem", "box", "blade", "plate", "sweep", "arc", "spikes", "ring", "book")


def _lerp_pts(pts, x):
    """Piecewise-linear value at x of [[x, v], …] (held at the ends)."""
    if x <= pts[0][0]: return pts[0][1]
    for (x0, v0), (x1, v1) in zip(pts, pts[1:]):
        if x <= x1: return v0 + (v1 - v0) * (x - x0) / max(1e-9, x1 - x0)
    return pts[-1][1]


def sweep(bm, path, radii, n=8, flat=None, caps=(True, True), up=Vector((0, 1, 0))):
    """A tube along a path; flat = squash ratio of the cross-section toward `up` (a blade-like curve lying in the plane
    square to `up`: a sickle or a hook in the XZ plane is flat in Y)."""
    if CLEAN:   # G21: long segments for the tube's size get points in between (needle faces otherwise)
        pp, rr = [path[0]], [radii[0]]
        for a, b, ra, rb in zip(path, path[1:], radii, radii[1:]):
            e = 2 * math.pi * min(ra, rb) * min(1.0, flat or 1.0) / n
            k = min(6, int((b - a).length / (8 * max(e, 1e-4))))
            for s_ in range(1, k + 1): pp.append(a.lerp(b, s_ / (k + 1))); rr.append(ra + (rb - ra) * s_ / (k + 1))
            pp.append(b); rr.append(rb)
        path, radii = pp, rr
    rings = []; prev = None
    for i, (p, r) in enumerate(zip(path, radii)):
        t = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
        if CLEAN and prev is not None:
            # G21: carry the last ring's turn along the path (parallel transport) — where the path ran along `up` (glasses
            # arms going back over the ears) the ring flipped round and its faces twisted into needles
            b = prev - t * prev.dot(t); b = b.normalized() if b.length > 1e-6 else prev
        else:
            b = (up - t * up.dot(t)); b = b.normalized() if b.length > 1e-6 else t.orthogonal().normalized()
        prev = b
        a = b.cross(t).normalized()
        k = 1.0 if flat is None else flat
        rings.append([p + a * r * math.cos(2 * math.pi * j / n) + b * r * k * math.sin(2 * math.pi * j / n) for j in range(n)])
    if CLEAN and len(path) > 3 and (path[0] - path[-1]).length < 1e-5:   # G21: a closed path (a chain link): one ring of tube
        rings[-1] = [q.copy() for q in rings[0]]
    return loft(bm, rings, cap0=caps[0], cap1=caps[1])


def arc_pts(c, R, a0, a1, steps, plane="xz", rz=None):
    """Points on an arc round c (degrees; xz plane: 0 = +X, 90 = +Z). rz: [r at a0, r at a1] for a spiral."""
    out = []
    for i in range(steps + 1):
        u = i / steps; a = math.radians(a0 + (a1 - a0) * u); r = R if rz is None else rz[0] + (rz[1] - rz[0]) * u
        d = Vector((math.cos(a), 0, math.sin(a))) if plane == "xz" else Vector((0, math.cos(a), math.sin(a)))
        out.append(Vector(c) + d * r)
    return out


def held_piece(bm, pc):
    # the piece's own points are the ones added after this count (bmesh appends): a set of the old BMVert objects missed
    # some after subdivide_edges, and every later turned piece turned earlier pieces again (weapons round 2026-12-03, quivers)
    k = pc["k"]; bm.verts.ensure_lookup_table(); n_before = len(bm.verts)
    if k == "rod":
        # a turned shaft / grip / haft: z0..z1, radius r0 -> r1, bumps [[z, extra r, width]], wob (gnarled wood:
        # metres the centre line wanders), sq [sx, sy] (an oval section), n sides
        z0, z1 = pc["z"]; r0, r1 = pc.get("r", [0.016, 0.016]) if isinstance(pc.get("r"), list) else (pc.get("r", 0.016),) * 2
        n = pc.get("n", 8); segs = pc.get("segs", max(2, int(abs(z1 - z0) / 0.06)))
        wob = pc.get("wob", 0.0); sx, sy = pc.get("sq", [1, 1]); rings = []
        for i in range(segs + 1):
            u = i / segs; z = z0 + (z1 - z0) * u; r = r0 + (r1 - r0) * u
            for zb, rb, wb in pc.get("bumps", []): r += rb * math.exp(-((z - zb) / wb) ** 2)
            c = Vector((wob * math.sin(z * 9.1 + 0.7), wob * math.cos(z * 7.3), z))
            rings.append(ring(c, r * sx, r * sy, n))
        loft(bm, rings)
    elif k in ("ball", "gem"):
        # ball: a round knob / orb / pommel (sub 2 = smooth); gem: a faceted crystal (an octahedron stretched by s)
        c = Vector(pc["c"]); s = pc.get("s", [1, 1, 1]); r = pc.get("r", 0.03)
        b = bmesh.ops.create_icosphere(bm, subdivisions=pc.get("sub", 2 if k == "ball" else 0), radius=r)
        for v in b["verts"]: v.co = Vector((v.co.x * s[0], v.co.y * s[1], v.co.z * s[2])) + c
        if k == "gem": subdivided(bm, b["verts"], 1)
    elif k == "box":
        # a block (guard, hammer head, lantern frame, cleaver back): full sizes s; taper [x, y] shrinks its top (+Z) end
        c = Vector(pc["c"]); s = pc["s"]; tp = pc.get("taper", [1, 1])
        r = bmesh.ops.create_cube(bm, size=1.0)
        for v in r["verts"]:
            q = v.co.copy(); f = (tp[0], tp[1]) if q.z > 0 else (1, 1)
            v.co = c + Vector((q.x * s[0] * f[0], q.y * s[1] * f[1], q.z * s[2]))
        subdivided(bm, r["verts"], pc.get("cuts", 1))
    elif k == "blade":
        # a sword / knife / spear blade from z0 to z1: half-width w (or prof [[t, w]…], t 0..1 up the blade), half
        # thickness th, curve (x of the tip: a sabre's sweep), wave [amp, waves] (a kris), single (one edge on +X, a
        # thick back on -X), tip 'point' | 'round' | 'flat', rings
        z0, z1 = pc["z"]; th = pc.get("th", 0.008); prof = pc.get("prof", [[0, pc.get("w", 0.04)], [0.8, pc.get("w", 0.04) * 0.85], [1, 0.002]])
        tip = pc.get("tip", "point"); single = pc.get("single", False); cv = pc.get("curve", 0.0); wave = pc.get("wave", [0, 0])
        nr = pc.get("rings", 12); rings = []; eg = pc.get("edge", 1); ser = pc.get("serrate")   # edge -1: the single edge on -X; serrate [teeth, depth]: a saw back
        if ser: nr = 2 * ser[0]
        for i in range(nr + 1):
            t = i / nr; z = z0 + (z1 - z0) * t; w = _lerp_pts(prof, t)
            if tip == "round" and t > 0.85: w *= math.sqrt(max(0.0, 1 - ((t - 0.85) / 0.15) ** 2)) + 0.05
            cx = cv * t * t + wave[0] * math.sin(t * math.pi * 2 * wave[1]) * (1 - t * 0.6)
            tt = th * (1 - 0.7 * t ** 3) if tip != "flat" else th
            if single:
                pts = [(cx + w, 0), (cx + 0.2 * w, -tt), (cx - w, -tt * 0.9), (cx - w, tt * 0.9), (cx + 0.2 * w, tt), (cx + w, 0.0 if CLEAN else 0.0001)]   # G21: one edge line (0.1 mm apart made needles)
            else:
                pts = [(cx + w, 0), (cx + 0.35 * w, -tt), (cx - 0.35 * w, -tt), (cx - w, 0), (cx - 0.35 * w, tt), (cx + 0.35 * w, tt)]
            if ser and i % 2 and t < 0.95: pts = [(x - ser[1], y) if x < cx - 0.5 * w else (x, y) for x, y in pts]
            if eg < 0: pts = [(2 * cx - x, y) for x, y in pts][::-1]
            rings.append([Vector((x, y, z)) for x, y in pts])
        if CLEAN and tip != "flat":   # G21: the tip is one point (a 3-6 mm open ring there made needles and a hole)
            c_ = sum(rings[-1], Vector()) / len(rings[-1]); rings[-1] = [c_.copy() for _ in rings[-1]]
        loft(bm, rings, cap1=(tip == "flat"))
    elif k == "plate":
        # a flat shape in the XZ plane (axe and cleaver heads, halberd blades, flanges, a hook's spike): from x0 to x1 its
        # lower edge lo [[x, z]…], upper edge hi [[x, z]…], half thickness th [[x, t]…] (thin at a cutting edge)
        xs = pc.get("x"); lo, hi = pc["lo"], pc["hi"]; th = pc.get("th", [[xs[0], 0.012], [xs[1], 0.003]])
        # belly: metres the cutting edge (the thinner end) bows out in the middle, so a crescent axe's edge is curved
        steps = pc.get("steps", 10); rings = []; m = 5; belly = pc.get("belly", 0.0)
        e0 = _lerp_pts(th, xs[0]) <= _lerp_pts(th, xs[1])                # is the edge at xs[0]?
        sgn = (1 if xs[0] > xs[1] else -1) if e0 else (1 if xs[1] > xs[0] else -1)
        for i in range(steps + 1):
            x = xs[0] + (xs[1] - xs[0]) * i / steps; zl, zu, t = _lerp_pts(lo, x), _lerp_pts(hi, x), _lerp_pts(th, x)
            u = i / steps if e0 else 1 - i / steps                         # 0 at the edge
            zz = [zl + (zu - zl) * j / (m - 1) for j in range(m)]
            xo = [x + sgn * belly * (1 - u) ** 1.5 * (1 - (2 * j / (m - 1) - 1) ** 2) for j in range(m)]
            rings.append([Vector((xo[j], -t, zz[j])) for j in range(m)] + [Vector((xo[j], t, zz[j])) for j in reversed(range(m))])
        if CLEAN:   # G21: its two ends as strips of quads across the thickness (one tall thin end face made needles)
            pv = loft(bm, rings, cap0=False, cap1=False)
            for r_ in (pv[0], pv[-1]):
                for j in range(m - 1): bm.faces.new((r_[j], r_[j + 1], r_[2 * m - 2 - j], r_[2 * m - 1 - j]))
        else:
            loft(bm, rings)
    elif k in ("sweep", "arc"):
        # sweep: a tube along pts [[x, y, z]…] with radii r (one per point, or [r0, r1]); arc: the same along an arc
        # (c, R, a [a0, a1] degrees in the XZ plane, rz [r0, r1] a spiral, steps). flat: squash toward Y (a sickle, a
        # hook's blade, a bow limb seen edge-on); n sides
        if k == "arc": pts = arc_pts(pc["c"], pc.get("R", 0.1), pc["a"][0], pc["a"][1], pc.get("steps", 10), rz=pc.get("rz"))
        else: pts = [Vector(p) for p in pc["pts"]]
        r = pc.get("r", [0.015, 0.008])
        radii = r if len(r) == len(pts) else [r[0] + (r[-1] - r[0]) * i / max(1, len(pts) - 1) for i in range(len(pts))]
        if CLEAN: radii = [radii[0] * 0.92] + list(radii[1:])   # G21: its start sits in what it grows from, its wall 8 % inside that one's (a bow's limbs lay on the grip's sides)
        sweep(bm, pts, radii, n=pc.get("n", 8), flat=pc.get("flat"))
    elif k == "spikes":
        # spikes out from the long axis: rings of `count` at each z in zs, starting `rad` out, `len` long, base radius r,
        # every other ring turned half a step; up (0..1) tips them toward +Z; flange: flat fins instead of cones
        for ri, z in enumerate(pc["zs"]):
            cnt = pc.get("count", 6)
            for j in range(cnt):
                a = 2 * math.pi * (j + (0.5 if ri % 2 else 0) + pc.get("phase", 0)) / cnt
                d = Vector((math.cos(a), math.sin(a), pc.get("up", 0.0))).normalized()
                rad = pc["rads"][ri] if "rads" in pc else pc["rad"]
                base = Vector((math.cos(a) * rad, math.sin(a) * rad, z))
                if pc.get("flange"):
                    L_ = pc["len"]; h = pc.get("h", 0.08)
                    side = Vector((-math.sin(a), math.cos(a), 0)); w = pc.get("r", 0.006)
                    rr = [[base + d * s_ * L_ + Vector((0, 0, zz)) + side * w * (1 - s_) * sg for sg in (1, -1) for zz in (-h / 2 * (1 - 0.5 * s_), h / 2 * (1 - 0.5 * s_))] for s_ in (0, 0.33, 0.66, 1)]
                    loft(bm, [[r_[0], r_[1], r_[3], r_[2]] for r_ in rr])
                else:
                    tube(bm, [base, base + d * pc["len"] * 0.55, base + d * pc["len"]], [pc.get("r", 0.012), pc.get("r", 0.012) * 0.55, 0.0015], n=6)
    elif k == "ring":
        # a band round the long axis (ferrule, collar, wrap): z, R (outer radius), h (height), sq [sx, sy]
        z = pc["z"]; R = pc["R"]; h = pc.get("h", 0.02); sx, sy = pc.get("sq", [1, 1])
        loft(bm, [ring(Vector((0, 0, z - h / 2)), R * sx * 0.92, R * sy * 0.92, 10), ring(Vector((0, 0, z - h / 4)), R * sx, R * sy, 10),
                  ring(Vector((0, 0, z + h / 4)), R * sx, R * sy, 10), ring(Vector((0, 0, z + h / 2)), R * sx * 0.92, R * sy * 0.92, 10)])
    elif k == "book":
        # a closed book standing on its spine edge toward -X: covers, page block, raised spine bands; s [w (x), d (y), h (z)]
        w, d, h = pc.get("s", [0.2, 0.07, 0.27]); c = Vector(pc.get("c", [0, 0, 0])); cv = pc.get("cover", 0.012)
        for sg in (-1, 1):
            r = bmesh.ops.create_cube(bm, size=1.0)
            for v in r["verts"]: v.co = c + Vector((v.co.x * w, v.co.y * cv + sg * (d / 2 - cv / 2), v.co.z * h))
            subdivided(bm, r["verts"], 2)
        r = bmesh.ops.create_cube(bm, size=1.0)
        # CLEAN (G21: the page block's sides lay exactly on the covers' inner faces — flicker): 2 mm into each cover,
        # its open end 1.5 mm short of the covers' ends
        pk = (0.003, 0.004) if CLEAN else (0.0, 0.0)
        for v in r["verts"]: v.co = c + Vector((v.co.x * (w - 0.012 - pk[0]) + 0.006 - pk[0] / 2, v.co.y * (d - 2 * cv + pk[1]), v.co.z * (h - 0.016)))
        subdivided(bm, r["verts"], 1)
        r = bmesh.ops.create_cube(bm, size=1.0)                     # the rounded spine
        for v in r["verts"]: v.co = c + Vector((-w / 2 + v.co.x * 0.02, v.co.y * (d + 0.006), v.co.z * (h + 0.004)))
        subdivided(bm, r["verts"], 1)
    bm.verts.ensure_lookup_table(); new = [bm.verts[i] for i in range(n_before, len(bm.verts))]
    sm = pc.get("smooth", k in ("rod", "ball", "sweep", "arc", "ring", "spikes"))
    for f in {f for v in new for f in v.link_faces}: f.smooth = sm
    if pc.get("rot") or pc.get("tilt") or pc.get("roll") or pc.get("at"):
        m = Matrix.Translation(Vector(pc.get("at", [0, 0, 0]))) @ Matrix.Rotation(math.radians(pc.get("roll", 0)), 4, "X") @ Matrix.Rotation(math.radians(pc.get("tilt", 0)), 4, "Y") @ Matrix.Rotation(math.radians(pc.get("rot", 0)), 4, "Z")
        for v in new: v.co = m @ v.co
    if pc.get("mirror"):
        ax_ = 2 if pc["mirror"] == "z" else 0
        if CLEAN and min(v.co[ax_] for v in new) < -1e-4:
            # G21: a piece that crosses the mirror plane (a spear's lug drawn from the middle): its copy overlapped it, two
            # layers of faces on each other. Cut it at the plane, keep its own side; the copy meets it there.
            no_ = Vector((0, 0, 1)) if ax_ == 2 else Vector((1, 0, 0))
            geom_ = list({f for v in new for f in v.link_faces}) + list({e for v in new for e in v.link_edges}) + new
            bmesh.ops.bisect_plane(bm, geom=geom_, plane_co=Vector((0, 0, 0)), plane_no=no_, clear_inner=True, dist=1e-6)
            bm.verts.ensure_lookup_table(); new = [v for v in bm.verts[n_before:] if v.is_valid]
        g = bmesh.ops.duplicate(bm, geom=list({f for v in new for f in v.link_faces}) + new)
        dv = [e for e in g["geom"] if isinstance(e, bmesh.types.BMVert)]
        ax = 2 if pc["mirror"] == "z" else 0
        for v in dv: v.co[ax] = -v.co[ax]
        bmesh.ops.reverse_faces(bm, faces=[e for e in g["geom"] if isinstance(e, bmesh.types.BMFace)])


def cape_shape(bm, shape, spec, rigid):
    """The capes of 2026-12-03 (owner: "new capes, some with new distinct models", no tattered ones). Frame: anchor
    upper_back (x across, +y away from the back, z up; origin = the top middle of the back). Each is a cloth sheet
    (js/cloth.js) plus, for the mantle and the hooded cloak, rigid pieces (faces in `rigid`: the bake puts them in a node
    "rigid" that the cloth leaves alone).
      cape_mantle  short shoulder cape round the back and over the shoulders, a fur roll round the neck (rigid) and a fur
                   hem (cloth). build: length (m, default 0.38), span (degrees each side, default 86)
      cape_split   a long riding cape split up the middle into two tails from `split` (share of the length, 0.42) down,
                   each tail ending in a point; the gap is two grid cells wide so js/cloth.js can swing each tail alone
      cape_hooded  a full cloak, wider and wrapping further round than the wayfarer, with the hood DOWN: a cowl rolled
                   round the neck and the hood's bag lying flat on the upper back (rigid) — clear of any helmet"""
    F = back_fit(); ay = F["ay"]
    lay = bm.faces.layers.int.get("rigid") or bm.faces.layers.int.new("rigid")
    def mark(fn):   # faces made by fn are rigid (bmesh faces are new Python objects on every access: no sets)
        n0 = len(bm.faces); fn(); bm.faces.ensure_lookup_table()
        for i in range(n0, len(bm.faces)): bm.faces[i][lay] = 1
    def ell(rx, ry, a, z): return Vector((rx * math.sin(a), ay + ry * math.cos(a), z))
    if shape == "cape_mantle":
        Ln = spec.get("length", 0.38); A = math.radians(spec.get("span", 86)); cols = 16
        prof = [(0.085, 0.075, 0.03), (0.15, 0.105, 0.005), (0.215, 0.13, -0.03), (0.25, 0.145, -0.08)]
        for k in range(1, 6):
            t = k / 5; prof.append((0.25 + 0.01 * t, 0.145 + 0.03 * t, -0.08 - (Ln - 0.08) * t))
        # a rounded hem: longest down the middle of the back, curving up toward the shoulders' fronts (a capelet, not a
        # square board — the first clay read as one)
        def zz(z, a): return z if z > -0.08 else -0.08 + (z + 0.08) * (1 - 0.42 * (a / A) ** 2)
        rows = [[ell(rx, ry, -A + 2 * A * c / cols, zz(z, -A + 2 * A * c / cols)) for c in range(cols + 1)] for rx, ry, z in prof]
        fit_grid(rows, 0.02)
        sheet(bm, cols, rows)
        # the fur hem: a soft roll along the bottom edge (rides the cloth)
        hem = [p + Vector((p.x, p.y - ay, 0)).normalized() * 0.012 + Vector((0, 0, 0.004)) for p in rows[-1]]
        sweep(bm, hem, [0.022] * len(hem), n=6)
        # the fur collar: a thick roll round the neck, wrapping a little past the shoulders toward the front (rigid)
        col = [ell(0.098, 0.088, math.radians(a), 0.035) for a in range(-125, 126, 10)]
        fit_line(col, 0.032)
        rad = [0.024 + 0.014 * math.cos(math.radians(a) / 2) ** 2 for a in range(-125, 126, 10)]
        mark(lambda: sweep(bm, col, rad, n=8))
    elif shape in ("cape_split", "cape_hooded"):
        hooded = shape == "cape_hooded"
        cols, rows = 12, 13
        Ln = spec.get("length", 1.08 if hooded else 1.0)
        w0, w1 = spec.get("width", [0.23, 0.34] if hooded else [0.21, 0.29]); wrap = spec.get("wrap", 1.15 if hooded else 0.95)
        def out_at(t): return (0.025 if hooded else 0.02) + (0.12 if hooded else 0.1) * t ** 1.4
        pts = []
        for r in range(rows + 1):
            t = r / rows; w = w0 + (w1 - w0) * t; z = -Ln * t; o = out_at(t); row = []
            for c in range(cols + 1):
                a = (-1 + 2 * c / cols) * wrap
                row.append(Vector((w * math.sin(a) / math.sin(wrap), o - 0.05 + 0.05 * (math.cos(a) - math.cos(wrap)) / (1 - math.cos(wrap)), z)))
            pts.append(row)
        fit_grid(pts, 0.02, passes=2)
        if shape == "cape_split":
            # two tails: no faces in the middle two cells below the split; each tail's hem comes to a point
            ra = round(spec.get("split", 0.42) * rows); mid = cols // 2
            for r in range(rows + 1):
                t = r / rows; k = max(0.0, (t - 0.78) / 0.22)
                for c in range(cols + 1):
                    if r < ra or c == mid: continue
                    cc, half = ((mid - 1) / 2, (mid - 1) / 2) if c < mid else ((mid + 1 + cols) / 2, (cols - mid - 1) / 2)
                    pts[r][c].z += 0.1 * k * min(1.0, abs(c - cc) / half)
                    if c in (mid - 1, mid + 1): pts[r][c].x *= 1.0 + 0.25 * max(0.0, (t - spec.get("split", 0.42)) / 0.58)   # the slit opens a little
            pts[ra][mid].z += 0.07                                       # the slit ends in a point, not a square notch
            vs = [[bm.verts.new(p) for p in r] for r in pts]
            for r in range(rows):
                for c in range(cols):
                    if r >= ra and c in (mid - 1, mid): continue
                    bm.faces.new((vs[r][c], vs[r + 1][c], vs[r + 1][c + 1], vs[r][c + 1]))
            for v in [v for v in bm.verts if not v.link_faces]: bm.verts.remove(v)
        else:
            sheet(bm, cols, pts)
            # the cowl: the lowered hood rolled round the neck, open at the throat (rigid)
            angs = list(range(-135, 136, 9))
            cowl = [ell(0.125, 0.115, math.radians(a), 0.0) for a in angs]
            fit_line(cowl, 0.045)
            mark(lambda: sweep(bm, cowl, [0.03 + 0.016 * math.cos(math.radians(a) / 2) ** 3 for a in angs], n=8))
            # the hood's bag lying flat on the upper back, outside the cloak, to a soft point (rigid)
            HL = spec.get("hood", 0.28); rings_ = []
            # G7 (owner 2026-12-03, ref g-9): the bag's open end at the top was a flat cap straight across — no painting
            # view looks straight down, so it showed as a hard straight line. Now the edge dips in a soft arc in the
            # middle (build.hoodDip, metres) and rolls over into a rounded fold (two rings turning in over the top)
            dip = spec.get("hoodDip", 0.022); roll = spec.get("hoodRoll", True)
            us = [-1 + 2 * j / 8 for j in range(9)]; uin = list(reversed(us[1:-1]))
            for k in range(10):
                t = k / 9; z = 0.0 - HL * t; w = spec.get("hoodW", 0.165) * (1 - t ** 1.7) + 0.014   # was 0.19: its top corners stood out past the shoulders
                y0 = out_at(-z / Ln) + 0.02; bulge = 0.085 * (1 - 0.5 * t)
                fade = max(0.0, 1 - t / 0.34)
                # its sides follow the back round toward the shoulders (build.hoodWrap): a flat bag stood off the back at its
                # corners and showed from the front as a flat board behind each shoulder
                wf = spec.get("hoodWrap", 0.05) * (1 - t)
                outer = [Vector((w * u, y0 + 0.008 + bulge * (1 - u * u) - wf * u * u, z - dip * (1 - u * u) * fade)) for u in us]
                inner = [Vector((w * u * 0.97, y0 - wf * u * u, z - dip * (1 - u * u) * fade)) for u in uin]
                rings_.append(outer + inner)
                if k == 0 and roll:
                    # the fold: each point turns about the middle of the wall's thickness at its own u, over the top
                    mids = [y0 - wf * u * u + (0.008 + bulge * (1 - u * u)) / 2 for u in us] + [y0 - wf * u * u + (0.008 + bulge * (1 - u * u)) / 2 for u in uin]
                    half = [(0.008 + bulge * (1 - u * u)) / 2 for u in us] + [(0.008 + bulge * (1 - u * u)) / 2 for u in uin]
                    top = []
                    for th in (70, 40):
                        c_, s_ = math.cos(math.radians(th)), math.sin(math.radians(th))
                        top.append([Vector((p_.x * (1 - 0.04 * s_), m_ + (p_.y - m_) * c_, p_.z + h_ * s_ * 0.85)) for p_, m_, h_ in zip(rings_[0], mids, half)])
                    rings_ = top + rings_
            mark(lambda: loft(bm, rings_))


def lame_skirt(bm, pid, k_lames, sc, rot, rim_r=0.135, rim_h=-0.06, rim_c=0.02):
    """Pauldron lames (rebuilt 2026-12-03, lead's look: the old lames were flat strips 4 cm inside the dome's rim that the
    seat's roll swung into the upper arm — dark boxes floating beside the arm). Now a skirt of k_lames overlapping
    plates HANGING from the dome's lower rim down onto the upper arm: for every rim point on the outer side, a path from
    the rim (just inside it) to the arm's surface (data/arm-fit.json: the arm under the pad in idle, both bodies,
    in the pad's frame with its seat) and on 6–8 cm down the arm. Each lame is a thick plate along a stretch of those
    paths; a higher lame sits outside the one below (shingles), the last one lies on the arm. Built in the worn frame
    (the measured arm), then divided by the pad's scale (sc) so the final scale puts it back."""
    fit = json.load(open(os.path.join(L.TABARD, "data", "arm-fit.json")))
    # the arm was measured under a pad with fit["seat"]; this pad's own seat may differ: arm in this pad's frame
    ref = seat_matrix({"place": {"seat": fit["seat"]}}); own = seat_matrix(PROPS[pid])
    M = own.inverted() @ ref
    p0 = M @ Vector(fit["p0"]); p1 = M @ Vector(fit["p1"]); d = (p1 - p0).normalized(); Lb = (p1 - p0).length
    qs = {float(t): q for t, q in fit["q"].items()}; ts = sorted(qs)
    def arm_r(t):   # the arm's radius at fraction t down the bone (90% of its points; smoothed, never under 6.2 cm)
        vals = [qs[x][1] for x in ts if abs(x - t) <= 0.15]
        return max(0.062, sum(vals) / len(vals)) if vals else 0.075
    pad = 0.016; K = k_lames
    sp = 70 if CLEAN else 78                     # G21: the skirt's two ends 8° in from the sides (there they lay on the dome's rim)
    n = 9 if CLEAN else 11; phis = [math.radians(-sp + 2 * sp * i / (n - 1)) for i in range(n)]
    paths = []
    for ph in phis:
        ri_ = PROPS[pid].get("build", {}).get("lameRim", 0.96) if CLEAN else 0.96   # G21: how far in from the rim the lames start (build.lameRim)
        q = rot @ Vector((rim_c + rim_r * ri_ * math.cos(ph), rim_r * 0.92 * ri_ * math.sin(ph), rim_h + 0.004)) * sc
        t = max(0.05, min(0.8, (q - p0).dot(d) / Lb)); c = p0 + d * (t * Lb)
        out = q - c; out = out - d * out.dot(d)
        if out.length < 1e-4: out = Vector((0, 0, 1))
        out.normalize()
        a = c + out * (arm_r(t) + pad)
        if (q - c).length < (a - c).length: a = q + out * 0.004          # the rim is already on the arm
        a2 = a + d * (0.03 + 0.017 * K)                                   # on down the arm: 6.4 cm (2 lames), 8.1 cm (3)
        pts = [q, a, a2]
        if CLEAN:   # G21: one smooth curve, leaving the rim straight down the dome's side and landing along the arm
            # (was rim -> straight in to the arm -> down: a flat shelf, or a 4 mm stub, where the plate folded)
            dn = (rot @ Vector((0, 0, -1))).normalized(); L_ = (a2 - q).length
            pts = [q, q + dn * 0.45 * L_, a2 - d * 0.4 * L_, a2]
        segs = [(pts[i + 1] - pts[i]).length for i in range(2)]; tot = sum(segs) or 1e-4
        paths.append((pts, segs, tot, out))
    def at(path, u):
        pts, segs, tot, out = path; s = u * tot
        if CLEAN:
            if u < 0: return pts[0] + (pts[0] - pts[1]).normalized() * (-u * 0.1)   # on up inside the dome
            w = 1 - u
            return pts[0] * w ** 3 + pts[1] * 3 * w * w * u + pts[2] * 3 * w * u * u + pts[3] * u ** 3
        if u < 0:   # above the rim, up inside the dome (the top lame's hidden top: no gap when the arm swings away)
            up = pts[0] - pts[1]; up = up.normalized() if up.length > 1e-4 else out
            return pts[0] + up * (-u * 0.1)
        if s <= segs[0]: return pts[0].lerp(pts[1], s / max(segs[0], 1e-6))
        return pts[1].lerp(pts[2], min(1.0, (s - segs[0]) / max(segs[1], 1e-6)))
    def nrm(path, u):
        p = at(path, u); t = max(0.0, min(0.9, (p - p0).dot(d) / Lb)); c = p0 + d * (t * Lb)
        o = p - c; o = o - d * o.dot(d)
        return o.normalized() if o.length > 1e-5 else path[3]
    th = 0.0035 if CLEAN else 0.007
    lay = bm.faces.layers.int.get("lames") or bm.faces.layers.int.new("lames"); f0 = len(bm.faces)
    for k in range(K):
        u0 = max(0.0, k / K - (0.0 if k == 0 else 0.06)); u1 = min(1.0, (k + 1) / K + 0.05)
        lift = 0.0045 * (K - 1 - k) + 0.002                                   # higher lames outside the lower ones
        if CLEAN: lift = (th + 0.002) * (K - 1 - k) + 0.002                   # G21: 2 mm clear of the lame below
        rows_o, rows_i = [], []
        us = [u0 + (u1 - u0) * r / 3 for r in range(4)]
        if k == 0: us = [-0.15 if CLEAN else -0.3] + us                      # 3 cm on up under the dome (G21: 1.5 cm, tucked in)
        if CLEAN:
            # G21 (artist: "two layers of mesh on top of each other, as if something thick was squashed flat"): the plate
            # was thickened along the arm's outward direction, which lies IN the plate wherever the lame runs from the
            # rim in toward the arm, so its two faces met. Now it is thickened along the plate's own normal.
            base = [[at(P_, u) for P_ in paths] for u in us]; R_, C_ = len(base), len(base[0])
            for r, u in enumerate(us):
                ro, ri = [], []
                for j, P_ in enumerate(paths):
                    tr = base[r][min(j + 1, C_ - 1)] - base[r][max(j - 1, 0)]; tp = base[min(r + 1, R_ - 1)][j] - base[max(r - 1, 0)][j]
                    nn = tr.cross(tp)
                    nn = nn.normalized() if nn.length > 1e-9 else nrm(P_, u)
                    if nn.dot(nrm(P_, u)) < 0: nn = -nn
                    lip = 0.002 if r == len(us) - 1 else 0.0
                    p = base[r][j]
                    if u < 0: p = p - nn * (lift + th + 0.008)   # the hidden top tucks in under the rim (it crossed the dome)
                    ro.append((p + nn * (lift + th + lip)) / sc); ri.append((p + nn * lift) / sc)
                rows_o.append(ro); rows_i.append(ri)
        else:
            for r, u in enumerate(us):
                ro, ri = [], []
                for j, P_ in enumerate(paths):
                    nn = nrm(P_, u); p = at(P_, u)
                    # the lower edge rolls out a little (a lip), the plate is a little narrower at its sides
                    lip = 0.003 if r == len(us) - 1 else 0.0
                    ro.append((p + nn * (lift + th + lip)) / sc); ri.append((p + nn * lift) / sc)
                rows_o.append(ro); rows_i.append(ri)
        vo = [[bm.verts.new(p) for p in row] for row in rows_o]
        vi = [[bm.verts.new(p) for p in row] for row in rows_i]
        R = len(vo); C = len(vo[0])
        for r in range(R - 1):
            for j in range(C - 1):
                bm.faces.new((vo[r][j], vo[r][j + 1], vo[r + 1][j + 1], vo[r + 1][j]))
                bm.faces.new((vi[r][j], vi[r + 1][j], vi[r + 1][j + 1], vi[r][j + 1]))
        for j in range(C - 1):                                             # top and bottom edges
            bm.faces.new((vo[0][j], vi[0][j], vi[0][j + 1], vo[0][j + 1]))
            bm.faces.new((vo[R - 1][j], vo[R - 1][j + 1], vi[R - 1][j + 1], vi[R - 1][j]))
        for r in range(R - 1):                                             # the two ends
            bm.faces.new((vo[r][0], vo[r + 1][0], vi[r + 1][0], vi[r][0]))
            bm.faces.new((vo[r][C - 1], vi[r][C - 1], vi[r + 1][C - 1], vo[r + 1][C - 1]))
        if CLEAN:   # UV seams round the inner face: the outer face + its edges unfold as one piece, the inner as another
            for j in range(C - 1): seam(bm, vi[0][j], vi[0][j + 1]); seam(bm, vi[R - 1][j], vi[R - 1][j + 1])
            for r in range(R - 1): seam(bm, vi[r][0], vi[r + 1][0]); seam(bm, vi[r][C - 1], vi[r + 1][C - 1])
            for r_, c_ in ((0, 0), (0, C - 1), (R - 1, 0), (R - 1, C - 1)): seam(bm, vo[r_][c_], vi[r_][c_])   # the 4 corners
    bm.faces.ensure_lookup_table()
    for i in range(f0, len(bm.faces)): bm.faces[i][lay] = 1                # the bake puts them in their own node "lames"


def build_mesh(pid):
    """The variant table: data/props.json build = {shape, parts}. shape picks the base model below (default: the prop's
    own id); parts adds pieces to it (wings, horns, plume, spikes, nasal, brim, earflaps, peak, lames, boss…). A new
    helm variant is one props.json entry — no code — unless it needs a new part."""
    spec = PROPS[pid].get("build", {})
    shape = spec.get("shape", pid)
    parts = set(spec.get("parts", DEFAULT_PARTS.get(shape, [])))
    bm = bmesh.new()
    rigid = None                                  # capes: their rigid faces go in a face layer "rigid" (cape_shape)
    if shape == "held":
        for pc in spec["pieces"]: held_piece(bm, pc)
        if spec.get("scale"):   # P3a (2026-12-04): a small hand tool made bigger about the fist (readable at game distance; same
            for v in bm.verts: v.co *= spec["scale"]   # clay views: they are framed to the prop, so its painting still fits)
    elif shape == "sword_arming":
        n = 8
        loft(bm, [ring(Vector((0, 0, z)), 0.017, 0.017, n) for z in (-0.075, 0.075)])                       # grip
        p = bmesh.ops.create_icosphere(bm, subdivisions=1, radius=0.03); [setattr(v, "co", v.co + Vector((0, 0, -0.1))) for v in p["verts"]]
        box(bm, Vector((0, 0, 0.09)), 0.26, 0.04, 0.032)                                                     # crossguard
        rings = []
        for z, w in ((0.1, 0.046), (0.25, 0.045), (0.55, 0.04), (0.72, 0.028), (0.82, 0.002)):
            rings.append([Vector((w, 0, z)), Vector((0, -0.007, z)), Vector((-w, 0, z)), Vector((0, 0.007, z))])
        loft(bm, rings, cap1=False)
    elif shape == "staff_oak":
        n = 8; rings = []
        for k in range(9):
            z = -0.62 + 1.62 * k / 8; r = 0.024 - 0.004 * k / 8 + (0.004 if k in (2, 6) else 0)
            rings.append(ring(Vector((0.006 * math.sin(k), 0.005 * math.cos(k * 1.3), z)), r, r, n))
        loft(bm, rings)
        for a in range(3):                                                                                   # three prongs
            ang = 2 * math.pi * a / 3
            d = Vector((math.cos(ang), math.sin(ang), 0))
            pts = [Vector((0, 0, 0.98)) + d * 0.02, Vector((0, 0, 1.06)) + d * 0.07, Vector((0, 0, 1.15)) + d * 0.06, Vector((0, 0, 1.2)) + d * 0.025]
            loft(bm, [ring(pp, 0.014 - 0.003 * i, 0.014 - 0.003 * i, 6) for i, pp in enumerate(pts)])
        c = bmesh.ops.create_icosphere(bm, subdivisions=1, radius=0.055)
        for v in c["verts"]: v.co = Vector((v.co.x, v.co.y, v.co.z * 1.5 + 1.1))
    elif shape == "shield_heater":
        # outline (x, z), clockwise from the top-left: flat top, straight upper sides, curving in to a point
        pts = [(-0.28 + 0.56 * i / 10, 0.36) for i in range(10)]
        pts += [(0.28, 0.36 - 0.24 * i / 3) for i in range(3)]
        pts += [(0.28 * math.cos(a) ** 1.5, 0.12 - 0.46 * math.sin(a)) for a in [math.pi / 2 * i / 10 for i in range(10)]]
        pts += [(-0.28 * math.cos(a) ** 1.5, 0.12 - 0.46 * math.sin(a)) for a in [math.pi / 2 * (10 - i) / 10 for i in range(10)]]
        pts += [(-0.28, 0.12 + 0.24 * i / 3) for i in range(3)]
        def bulge(x, z): return -0.035 * (1 - (x / 0.3) ** 2) * (1 - ((z - 0.05) / 0.45) ** 2)
        plate_shield(bm, pts, bulge, centre=(0, 0.05), drop=0.05)
    elif shape == "shield":
        # round / kite / tower (build.outline), same plate-with-rim build as the heater
        ol = spec["outline"]
        if ol == "round":
            R = spec.get("R", 0.3); pts = [(R * math.cos(-2 * math.pi * i / 28 + math.pi / 2), R * math.sin(-2 * math.pi * i / 28 + math.pi / 2)) for i in range(28)]
            def bulge(x, z): return -0.05 * max(0.0, 1 - (x * x + z * z) / (R * R))
            plate_shield(bm, pts, bulge, centre=(0, 0), drop=0.0, rings_in=(0.35, 0.7))
        elif ol == "kite":
            pts = [(0.25 * math.cos(a), 0.30 + 0.16 * math.sin(a)) for a in [math.pi - math.pi * i / 12 for i in range(13)]]
            # sides fall nearly straight, then sweep in to the point (a power curve made a thin wedge)
            pts += [(0.25 * math.cos(t * math.pi / 2) ** 0.7, 0.30 - 0.82 * t) for t in [i / 10 for i in range(1, 11)]]
            pts += [(-0.25 * math.cos(t * math.pi / 2) ** 0.7, 0.30 - 0.82 * t) for t in [i / 10 for i in range(9, 0, -1)]]
            def bulge(x, z): return -0.06 * (1 - (x / 0.27) ** 2)
            plate_shield(bm, pts, bulge, centre=(0, 0.1), drop=0.1, rings_in=(0.4, 0.75))
        elif ol == "almond":
            # fal rebuild 2026-12-03 (Almond Kite): a long pointed oval — a rounded top coming to a soft point, the widest
            # part high up, a long taper to the bottom point
            W, ZT, ZB, ZW = spec.get("W", 0.23), 0.36, -0.46, 0.12
            def hw(z):
                if z >= ZW: return W * max(0.0, 1 - ((z - ZW) / (ZT - ZW)) ** 2) ** 0.62
                return W * max(0.0, 1 - ((ZW - z) / (ZW - ZB)) ** 1.6) ** 0.85
            zs = [ZT - (ZT - ZB) * i / 24 for i in range(25)]
            pts = [(hw(z), z) for z in zs[:-1]] + [(-hw(z), z) for z in zs[::-1][:-1]]
            pts = [(0.0, ZT)] + [p for p in pts if abs(p[0]) > 1e-4] + [(0.0, ZB)]
            pts = [pts[0]] + [p for p in pts[1:] if p[0] > 0] + [pts[-1]] + [p for p in pts[1:] if p[0] < 0]
            def bulge(x, z): return -0.055 * max(0.0, 1 - (x / (W + 0.02)) ** 2) * max(0.0, 1 - ((z - 0.0) / 0.5) ** 2)
            plate_shield(bm, pts, bulge, centre=(0, 0.0), drop=0.0, rings_in=(0.35, 0.7))
        elif ol == "notched":
            # weapons round 2026-12-03 (Notched Scutcheon, after Chibi 2.6 g5_scutcheon): a heater with a lance notch cut
            # into its upper right corner and a gently arched top
            W, ZT, ZM, ZB = 0.27, 0.34, 0.1, -0.46
            nx = -W + 2 * W * 0.72
            pts = [(-W + (nx + W) * i / 10, ZT + 0.02 * math.sin(math.pi * i / 10)) for i in range(11)]
            pts += [(nx + 0.02, ZT - 0.05), (nx + 0.06, ZT - 0.1), (W, ZT - 0.1)]                      # the notch
            pts += [(W, ZT - 0.1 - (ZT - 0.1 - ZM) * i / 3) for i in range(1, 3)]
            pts += [(W * math.cos(a) ** 1.4, ZM - (ZM - ZB) * math.sin(a)) for a in [math.pi / 2 * i / 10 for i in range(10)]]
            pts += [(-W * math.cos(a) ** 1.4, ZM - (ZM - ZB) * math.sin(a)) for a in [math.pi / 2 * (10 - i) / 10 for i in range(10)]]
            pts += [(-W, ZM + (ZT - ZM) * i / 3) for i in range(3)]
            def bulge(x, z): return -0.05 * max(0.0, 1 - (x / (W + 0.02)) ** 2)
            plate_shield(bm, pts, bulge, centre=(0, 0.0), drop=0.0, rings_in=(0.35, 0.7))
        elif ol == "tower":
            W, Z0, Z1 = spec.get("W", 0.27), spec.get("Z0", -0.55), spec.get("Z1", 0.45)
            pts = [(-W + 2 * W * i / 10, Z1 + 0.04 * math.sin(math.pi * i / 10)) for i in range(10)]
            pts += [(W, Z1 - (Z1 - Z0) * i / 8) for i in range(8)]
            pts += [(W - 2 * W * i / 10, Z0) for i in range(10)]
            pts += [(-W, Z0 + (Z1 - Z0) * i / 8) for i in range(8)]
            def bulge(x, z): return -0.08 * (1 - (x / W) ** 2)
            plate_shield(bm, pts, bulge, centre=(0, -0.05), drop=0.0, rings_in=(0.35, 0.7))
        if "ridge" in parts:   # weapons round 2026-12-03 (Ridged Pavise): a raised spine down the middle of the face
            Z0r, Z1r = spec.get("Z0", -0.55) + 0.06, spec.get("Z1", 0.45) - 0.04
            rows = []
            for i in range(9):
                z = Z0r + (Z1r - Z0r) * i / 8; y = bulge(0, z) - 0.012
                rows.append([Vector((-0.035, y + 0.004, z)), Vector((-0.012, y - 0.03, z)), Vector((0.012, y - 0.03, z)), Vector((0.035, y + 0.004, z))])
            loft_open(bm, rows)
        if "studs" in parts:   # weapons round 2026-12-03 (Studded Targe): rings of round iron studs on the face
            R_ = spec.get("R", 0.3)
            for rr, cnt in ((0.78, 16), (0.5, 10)):
                for j in range(cnt):
                    a = 2 * math.pi * (j + 0.5 * (cnt == 10)) / cnt; x, z = rr * R_ * math.cos(a), rr * R_ * math.sin(a)
                    b = bmesh.ops.create_icosphere(bm, subdivisions=1, radius=0.016)
                    for v in b["verts"]: v.co = Vector((v.co.x, v.co.y * 0.6 + bulge(x, z) - 0.012, v.co.z)) + Vector((x, 0, z))
        if "boss" in parts:   # a round iron boss in the middle of the front
            cz = {"round": 0.0, "kite": 0.0, "tower": -0.05, "almond": 0.04, "notched": 0.0}[ol]
            b = bmesh.ops.create_uvsphere(bm, u_segments=10, v_segments=6, radius=0.075)
            bmesh.ops.delete(bm, geom=[v for v in b["verts"] if v.co.y > 0.001], context="VERTS")
            for v in b["verts"]:
                if v.is_valid: v.co = Vector((v.co.x, v.co.y * 0.55 + bulge(v.co.x, v.co.z + cz) - 0.008, v.co.z + cz))
            if "spike" in parts:   # a short iron spike out of the boss (the scrap buckler)
                tube(bm, [Vector((0, bulge(0, cz) - 0.045, cz)), Vector((0, bulge(0, cz) - 0.09, cz)), Vector((0, bulge(0, cz) - 0.12, cz))], [0.03, 0.016, 0.002], n=8)
        if "scrap" in parts:   # fal rebuild 2026-12-03 (Scrap Buckler): mismatched metal patches nailed on, jagged spikes round the rim
            R_ = spec.get("R", 0.3)
            for (px, pz, w, h, rot) in ((-0.12, 0.11, 0.12, 0.09, 12), (0.13, -0.1, 0.13, 0.1, -18), (0.1, 0.14, 0.08, 0.07, 30), (-0.1, -0.13, 0.09, 0.08, -8)):
                y = bulge(px, pz) - 0.008
                up = Vector((math.sin(math.radians(rot)), 0, math.cos(math.radians(rot))))
                plate_on(bm, Vector((px, y, pz)), Vector((0, -1, 0)), up, w, h, 0.006, 1)
            for j in range(9):
                a = 2 * math.pi * (j + 0.3) / 9; d = Vector((math.cos(a), 0, math.sin(a)))
                base = d * (R_ - 0.01) + Vector((0, -0.01, 0))
                tube(bm, [base, base + d * 0.035 + Vector((0, -0.006, 0)), base + d * 0.065 + Vector((0, -0.01, 0))], [0.016, 0.009, 0.0015], n=5)
    elif shape == "helm_bulwark":
        # the greathelm; build.parts: plume (default), wings, horns
        H = head_fit(); hx, y0, y1, cy, top = H["hx"], H["y0"], H["y1"], H["cy"], H["top"]
        n = 16; rings = []
        for z, k in ((-0.06, 1.06), (0.0, 1.08), (0.08, 1.12), (0.16, 1.12), (top - 0.03, 1.08), (top + 0.025, 0.86), (top + 0.045, 0.45)):
            pd = spec.get("pad", 0.012)   # armour sets 2: a roomier helm (Stormvane: the old 1.2 cm let the man's nape through by 6 mm)
            rings.append(ring(Vector((0, cy + (pd - 0.012) * 0.5, z)), hx * k + pd, (y1 - y0) / 2 * k + pd, n, phase=-math.pi / 2))
        # flatten the face plate a little — but never behind the nose: the plate's flat sits 1.5 cm in front of the
        # face's most forward point (round 1 flattened at a fixed depth and the nose came through the eye slit)
        flat = y0 - 0.015
        for r in rings:
            for p in r:
                if p.y < flat: p.y = flat + (p.y - flat) * 0.25
        if CLEAN: head_shell(bm, loft(bm, rings, cap0=False, cap1=False), lambda a_, b_: 0.006 * (1 - a_ * a_) * (1 - b_ * b_))
        else: loft(bm, rings, cap0=False)
        # plume crest: as tall as Codex paints it (about a quarter of the helm's height above the crown), so the painted
        # red plume lands on real geometry (round 1 had a 2 cm ridge; the plume painting fell on nothing)
        if "plume" in parts: part_plume(bm, H, top + 0.045)
        if "wings" in parts: part_wings(bm, H, hx * 1.12 + 0.012)
        if "horns" in parts: part_horns(bm, H, hx * 1.12 + 0.012)
        if "crown" in parts: part_crown(bm, H, top - 0.02, 0.026, h=0.05)
        if "gem" in parts:   # O7: a big stone on the brow of the face plate, above the eye slit
            gz = spec.get("gem_z", 0.15); fr = min(r[0].y for r in rings[2:4])   # the face plate's front at brow height
            gem(bm, Vector((0, flat if fr < flat else fr, gz)) + Vector((0, 0.004, 0)), Vector((0, -1, 0.15)), r=0.02)
        if "visor" in parts:   # R9 (2026-12-18, power armour): a raised visor band across the face plate at the eyes (painted to glow)
            ez = min(_EYES[b_][0][i].z / (head_size(b_)[1] / 0.098) for b_ in ("male", "female") for i in (0, 1))
            sh = BVHTree.FromBMesh(bm); vrows = []
            for dz, out in ((-0.016, -0.002), (-0.01, 0.006), (0.008, 0.008), (0.016, -0.002)):
                row = []
                for i in range(13):
                    a = -math.pi / 2 + math.radians(-72 + 12 * i); z = ez + dz; d_ = Vector((math.cos(a), math.sin(a), 0))
                    o_ = Vector((0, cy, z)); hit = sh.ray_cast(o_, d_, 0.3)
                    rr = (hit[0] - o_).length if hit[0] is not None else hx + 0.02
                    row.append(o_ + d_ * (rr + out))
                vrows.append(row)
            loft_open(bm, vrows)
        if "comb" in parts:    # R9: a low rounded ridge from the brow over the crown to the nape
            path = [Vector((0, y0 + 0.03 + (y1 - y0) * t, top + 0.035 + 0.015 * math.sin(math.pi * t) - 0.05 * t * t)) for t in (0, 0.2, 0.4, 0.6, 0.8, 1.0)]
            tube(bm, path, [0.012, 0.02, 0.022, 0.022, 0.018, 0.01], n=8, flat=(Vector((1, 0, 0)), 0.55), cap1=True)
        if "fin" in parts:   # armour sets 2: a tall flat crest along the top from brow to nape, highest in the middle
            path = [Vector((0, y0 + 0.02 + (y1 - y0 + 0.02) * t, top + 0.03 + 0.055 * math.sin(math.pi * t) - 0.03 * t)) for t in (0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9, 1.0)]
            tube(bm, path, [0.02, 0.04, 0.055, 0.062, 0.058, 0.048, 0.032, 0.012], n=8, flat=(Vector((0, 0, 1)), 0.16), cap1=True)
    elif shape == "helm_open":
        # a rounded bascinet with a pointed crown and a hinged snouted visor, shut over the face
        H = head_fit(); hx, y0, y1, cy, top = H["hx"], H["y0"], H["y1"], H["cy"], H["top"]
        n = 16; rings = []
        for z, k, back in ((-0.05, 1.13, 0.006), (0.0, 1.12, 0.003), (0.08, 1.12, 0), (0.16, 1.1, 0.004), (top - 0.03, 1.0, 0.012), (top + 0.015, 0.72, 0.024), (top + 0.04, 0.36, 0.04)):
            rings.append(ring(Vector((0, cy + back, z)), hx * k + 0.012, (y1 - y0) / 2 * k + 0.004, n, phase=-math.pi / 2))
        if CLEAN: head_shell(bm, loft(bm, rings, cap0=False, cap1=False), lambda a_, b_: 0.006 * (1 - a_ * a_) * (1 - b_ * b_))
        else: loft(bm, rings, cap0=False)
        rows = []
        for z in (-0.045, -0.01, 0.025, 0.055, 0.085, 0.115, 0.14):
            row = []; snout = 0.055 * math.exp(-((z - 0.05) / 0.055) ** 2)
            for i in range(11):
                a = -math.pi / 2 + math.radians(-78 + 156 * i / 10)
                rx = hx * 1.12 + 0.03 - (0.012 if z > 0.12 else 0); ry = (y1 - y0) / 2 * 1.12 + 0.012
                pt = Vector((rx * math.cos(a), cy + ry * math.sin(a), z))
                pt.y -= snout * max(0.0, -math.sin(a)) ** 3
                row.append(pt)
            rows.append(row)
        loft_open(bm, rows)
        if "crest" in parts: part_crest_spikes(bm, H, top + 0.01)
        for sgn in (1, -1):                                                              # hinge bosses
            h_ = bmesh.ops.create_icosphere(bm, subdivisions=1, radius=0.022)
            for v in h_["verts"]: v.co = Vector((v.co.x * 0.6 + sgn * (hx * 1.12 + 0.03), v.co.y + cy - 0.01, v.co.z + 0.125))
    elif shape == "cap":
        # a dome on the top of the head down to the brow (lower at the back); build.parts: point (a peaked
        # spangenhelm), nasal (a guard down the nose), brim (a kettle hat), earflaps (a leather cap)
        H = head_fit(); top = H["top"]; brow = H["brow"]
        n = 16; pad = 0.012 if "earflaps" in parts else 0.014
        # O10 (2026-12-05, the Duskhound cap from behind): `nape` (m) lowers the back of the rim, `flare` (m) stands its
        # lower back out from the head, so the nape skin (it bends out with the neck in the clips) stays inside
        nape, flare = spec.get("nape", 0.0), spec.get("flare", 0.0)
        zb = lambda a: brow + 0.004 - 0.03 * (1 + math.sin(a)) - nape * max(0.0, math.sin(a)) ** 2
        rings = []
        for t in (0.0, 0.3, 0.55, 0.75, 0.88):
            ring_ = hug_ring(H, lambda a, t=t: zb(a) * (1 - t) + (top + 0.012) * t, n, pad + 0.004 * t, shrink=t)
            if flare and t < 0.55:
                for i, p in enumerate(ring_):
                    a = -math.pi / 2 + 2 * math.pi * i / n; k = flare * max(0.0, math.sin(a)) ** 2 * (1 - t / 0.55)
                    p += Vector((math.cos(a) * k, math.sin(a) * k, 0))
            rings.append(ring_)
        cvs = loft(bm, rings, cap0=False, cap1=False)
        tipz = top + (0.07 if "point" in parts else 0.022)
        if CLEAN:   # G21: a grid of quads over the crown (was a ring + a fan of 16 thin triangles to one point)
            hc = tipz - sum(v.co.z for v in cvs[-1]) / n
            if "point" in parts:   # a spangenhelm's point: the same cone as the painted model (ring, middle ring, tip) — a
                # quad pyramid there missed the painting at its tip (a black spot)
                tp_ = Vector((0, H["cy"] + 0.004, tipz)); last = [v.co.copy() for v in cvs[-1]]
                pvs = loft(bm, [last, [q * 0.55 + tp_ * 0.45 for q in last], [tp_.copy() for _ in last]], cap0=False, cap1=False)
                head_shell(bm, cvs + pvs)
            else:
                head_shell(bm, cvs, lambda a_, b_: hc * (1 - a_ * a_) * (1 - b_ * b_))
        else:
            tip = bm.verts.new(Vector((0, H["cy"] + (0.004 if "point" in parts else 0.0), tipz)))
            lastv = list(bm.verts)[-n - 1:-1]
            mid = [bm.verts.new((v.co * 0.55 + tip.co * 0.45) + Vector((0, 0, 0.01 if "point" not in parts else 0))) for v in lastv]
            for i in range(n):
                j = (i + 1) % n
                bm.faces.new((lastv[i], lastv[j], mid[j], mid[i])); bm.faces.new((mid[i], mid[j], tip))
        base = rings[0]
        if "nasal" in parts:
            def face_y(z):
                near = [p.y for p in H["pts"] if abs(p.x) < 0.02 and abs(p.z - z) < 0.012]
                return min(near) if near else H["y0"]
            path = [Vector((0, face_y(z) - 0.012, z)) for z in (brow + 0.01, brow - 0.02, 0.06, 0.035)]
            tube(bm, path, [0.014, 0.013, 0.012, 0.011], n=6, flat=(Vector((1, 0, 0)), 0.4), cap1=True)
        if spec.get("flat"):   # farm 2026-12-03: a flat cap — the crown pressed low and pulled forward over the brow
            zlo = brow + 0.01; kf = spec["flat"]
            for v in bm.verts:
                if v.co.z > zlo: u = min(1.0, (v.co.z - zlo) / max(0.01, top - zlo)); v.co.z = zlo + (v.co.z - zlo) * kf; v.co.y -= spec.get("pull", 0.022) * u
        if spec.get("tall"):   # armour sets 2: a taller crown (ranger hat, kettle hat): the top lifted, the band kept
            zlo = brow + 0.02
            for v in bm.verts:
                if v.co.z > zlo: v.co.z += spec["tall"] * min(1.0, (v.co.z - zlo) / max(0.01, top - zlo))
        if "brim" in parts:
            c = Vector((0, H["cy"], 0)); rows = []; bw = spec.get("brim", 1.0)   # brim: width factor (armour sets 2)
            dr = spec.get("droop", 1.0)   # farm 2026-12-03: a soft sun hat's brim hangs lower
            for out, down in ((0.0, 0.0), (0.04 * bw, 0.016 * dr), (0.08 * bw, 0.04 * dr), (0.084 * bw, 0.05 * dr), (0.04 * bw, 0.026 * dr), (0.0, 0.01)):
                rows.append([p + (Vector((p.x, p.y - c.y, 0)).normalized() * out) - Vector((0, 0, down)) for p in base])
            loft(bm, rows, cap0=False, cap1=False)
        if "bill" in parts:     # farm 2026-12-03: a short peak at the front only (flat cap, work cap)
            c = Vector((0, H["cy"], 0)); front = [p for p in base if (p - c).normalized().y < -0.3]
            front.sort(key=lambda p: p.x)
            bl = spec.get("bill", 0.055); rows = []
            for out, down in ((0.0, 0.0), (bl * 0.5, 0.008), (bl, 0.016), (bl * 1.02, 0.022), (bl * 0.5, 0.014), (0.0, 0.007)):
                rows.append([p + Vector((p.x * 0.4, p.y - c.y, 0)).normalized() * out * (0.35 + 0.65 * max(0.0, -(p - c).normalized().y)) - Vector((0, 0, down)) for p in front])
            loft_open(bm, rows)
        if "fold" in parts:     # farm 2026-12-03: a knitted beanie's turned-up band round the bottom
            fr = [hug_ring(H, lambda a, dz=dz: zb(a) + dz, n, pad + 0.012) for dz in (-0.004, 0.02, 0.04)]
            loft(bm, fr, cap0=False, cap1=False)
        if "bobble" in parts:   # farm 2026-12-03: a wool bobble on top
            r_ = bmesh.ops.create_icosphere(bm, subdivisions=2, radius=spec.get("bobble", 0.034))
            for v in r_["verts"]: v.co += Vector((0, H["cy"] + 0.004, tipz + 0.022))
        if "horns" in parts: part_horns(bm, H, H["hx"] + 0.03)
        if "feather" in parts: part_feather(bm, H, zb(0.0))
        if "tricorne" in parts: part_tricorne(bm, H, base, 0)
        if "goggles" in parts: part_goggles(bm, H, brow + 0.04, pad + 0.012)
        if "ears" in parts: part_ears(bm, H, top + spec.get("tall", 0.0), pad + 0.004)   # O5: pelt ears on a fur cap
        if "wings" in parts: part_wings(bm, H, H["hx"] + pad + 0.006, z=brow + 0.035, size=spec.get("wings", 0.75))   # O7: a winged helm
        if "gem" in parts:   # O7: a stone on the brow, set in the cap's front
            ga = -math.pi / 2; gz = brow + spec.get("gem_z", 0.026)
            g0 = hug_point(H, ga, gz, pad); g1 = hug_point(H, ga, gz, pad + 0.01)
            gem(bm, g0 + (g1 - g0).normalized() * 0.002, g1 - g0, r=spec.get("gem_r", 0.017))
        if "turban" in parts: part_turban(bm, H, zb, pad)
        if "aventail" in parts: part_aventail(bm, H, zb(math.pi / 2) + 0.004, pad + 0.004)
        if "crown" in parts: part_crown(bm, H, brow + 0.022, pad + 0.012, h=0.05)
        if "headset" in parts:   # R9 (2026-12-18): a soldier's headset — a round ear cup under each side of the rim, a mic boom on the left
            ez_ = brow - spec.get("cup_z", 0.07)
            for sg in (1, -1):
                a = 0.0 if sg > 0 else math.pi; b = hug_point(H, a, ez_, 0.004); d = Vector((sg, 0, 0))
                rings_ = []
                for dd, rr in ((-0.004, 0.03), (0.008, 0.034), (0.022, 0.033), (0.03, 0.026), (0.032, 0.012)):
                    c = b + d * dd
                    rings_.append([c + Vector((0, math.cos(2 * math.pi * j / 12) * rr, math.sin(2 * math.pi * j / 12) * rr * 1.08)) for j in range(12)])
                loft(bm, rings_, cap0=True, cap1=True)
                # the arm from the cup up into the helmet's rim
                top_ = hug_point(H, a, zb(a) + 0.012, pad + 0.002)
                tube(bm, [b + d * 0.02 + Vector((0, 0.004, 0.025)), top_ + d * 0.006], [0.009, 0.008], n=6, flat=(Vector((0, 1, 0)), 0.45), cap1=True)
                if sg > 0:   # the mic boom: from the cup's front, forward and down toward the mouth
                    m0 = b + d * 0.026 + Vector((0, -0.02, -0.01)); fy = min(p.y for p in H["pts"] if abs(p.z - (ez_ - 0.02)) < 0.02)
                    path = [m0, m0 + Vector((-0.006, -0.03, -0.02)), Vector((0.035, fy - 0.022, ez_ - 0.045))]
                    tube(bm, path, [0.005, 0.0045, 0.004], n=6, cap1=True)
                    s_ = bmesh.ops.create_icosphere(bm, subdivisions=1, radius=0.009)
                    for v in s_["verts"]: v.co += path[-1]
        if "mount" in parts:     # R9: a small plate on the front of a modern helmet (a mount for goggles / a lamp)
            p = hug_point(H, -math.pi / 2, brow + 0.035, pad + 0.004); plate_on(bm, p, Vector((0, -1, 0.25)), Vector((0, 0, 1)), 0.05, 0.034, 0.012, 2, sink=0.006)
        if "rails" in parts:     # R9: a raised rail along each side of a modern helmet
            for a in (0.0, math.pi):
                path = [hug_point(H, a + sg_ * 0.55, zb(a + sg_ * 0.55) + 0.016, pad + 0.002) for sg_ in (-1, -0.5, 0, 0.5, 1)]
                tube(bm, path, [0.008] * 5, n=6, flat=(Vector((0, 0, 1)), 0.6), cap1=True)
        if "earflaps" in parts:
            for side in (0.0, math.pi):
                rows = []
                for z in (zb(side) + 0.004, 0.06, 0.02, -0.02):
                    row = []
                    for i in range(5):
                        a = side + math.radians(-26 + 13 * i)
                        row.append(hug_point(H, a, z, pad + 0.002))
                    rows.append(row)
                loft_open(bm, rows)
    elif shape == "hood":
        # a cloth hood open at the face, falling onto the neck; build.parts: peak (the point hanging at the back)
        H = head_fit(); top = H["top"]; cy = H["cy"]
        n = 19; rows = []
        loose = 1.0 if "peak" in parts else 0.75   # a mail coif sits tighter
        spec_rows = [(-0.11, 30, (0.135, 0.13)), (-0.07, 38, (0.112, 0.115)), (-0.02, 50, 0.022), (0.04, 56, 0.024), (0.10, 52, 0.026),
                     (0.15, 40, 0.028), (0.19, 18, 0.03), (top - 0.01, 0, 0.03)]
        prev = None
        for z, gap, pad in spec_rows:
            row = []
            for i in range(n):
                a = -math.pi / 2 + math.radians(gap) + (2 * math.pi - 2 * math.radians(gap)) * i / (n - 1)
                if isinstance(pad, tuple):
                    rx, ry = pad                                     # round the neck: the coif as loose as the hood
                    if "peak" not in parts: rx += 0.008; ry += 0.012  # (2026-11-23: tighter, the neck came through)
                    row.append(Vector((rx * math.cos(a), cy + 0.01 + ry * math.sin(a), z)))
                else:
                    row.append(hug_point(H, a, z, pad * (0.55 + 0.45 * loose)))
            rows.append(row)
        if "band" in parts or "ears" in parts:   # O5 (hood): band = a rolled trim round the face opening + a gem; ears (part_ears)
            hem = [r_[0] for r_ in rows] + [r_[-1] for r_ in reversed(rows[:-1])]
            if "band" in parts:
                c_ = Vector((0, cy, 0))
                path = [p + Vector((p.x, p.y - c_.y, 0)).normalized() * 0.008 for p in hem]
                tube(bm, path, [0.011] * len(path), n=6)
                top_ = rows[-2]; g0 = (top_[0] + top_[-1]) / 2                            # the gem at the brow, over the opening's top
                gp = [g0 + Vector((0, -0.012, dz)) for dz in (-0.022, -0.008, 0.01, 0.024)]
                tube(bm, gp, [0.008, 0.017, 0.016, 0.004], n=8, flat=(Vector((1, 0, 0)), 0.45), cap1=True)
            if "ears" in parts: part_ears(bm, H, top, 0.03 * (0.55 + 0.45 * loose) - 0.004)
        if "peak" in parts:
            rows.append([Vector((p.x * 0.62, cy + (p.y - cy) * 0.62 + 0.035, top + 0.03)) for p in rows[-1]])
            rows.append([Vector((p.x * 0.28, cy + (p.y - cy) * 0.28 + 0.09, top + 0.025)) for p in rows[-2]])
            tipp = Vector((0, cy + 0.16, top - 0.02))
        else:
            dn = 0.012 if CLEAN and "helm" in parts else 0.0   # G21: under a helm the coif's crown sits 1.2 cm lower (it lay on the helm's crown)
            rows.append([Vector((p.x * 0.6, cy + (p.y - cy) * 0.6, top + 0.022 - dn)) for p in rows[-1]])
            tipp = Vector((0, cy, top + 0.03 - dn))
        if "faceplate" in parts:   # R9 (2026-12-18, a stealth suit's mask): a curved plate over the whole face inside the hood's
            # opening (tucked under its edges), from under the chin to the brow, with two round lenses over the eyes (painted to glow)
            eyes = [Vector((_EYES["male"][0][i].x, 0, _EYES["male"][0][i].z)) for i in (0, 1)]
            ez = min(_EYES[b_][0][i].z / (head_size(b_)[1] / 0.098) for b_ in ("male", "female") for i in (0, 1))
            m = 13; span = 66; frows = []
            # down over the throat (inside the hood's neck ring, which is open at the front) and up under the hood's brow
            for k, z in enumerate([-0.108, -0.088, -0.068, -0.04, ez - 0.1, ez - 0.075, ez - 0.045, ez - 0.015, ez + 0.012, ez + 0.035, ez + 0.06, ez + 0.085, ez + 0.11]):   # (ez + 0.11: the forehead showed through the top of the opening)
                row = []
                for i in range(m):
                    a = -math.pi / 2 + math.radians(-span + 2 * span * i / (m - 1))
                    if z < 0:   # 0.9 of the hood's own neck rings (down to its lowest: the throat showed through the open front)
                        u_ = max(0.0, min(1.0, (-0.07 - z) / 0.04)); rx_, ry_ = 0.12 + 0.023 * u_, 0.127 + 0.015 * u_
                        row.append(Vector((0.9 * rx_ * math.cos(a), cy + 0.01 + 0.9 * ry_ * math.sin(a), z)))
                    else: row.append(hug_point(H, a, z, spec.get("mask_pad", 0.014) + 0.008 * min(1.0, max(0.0, (z - ez - 0.03) / 0.08))))   # a little more room up the brow, under the hood
                frows.append(row)
            # a smooth front: each row's middle never closer than its neighbours allow (the nose made a ridge)
            for row in frows:
                for i in range(1, m - 1): row[i].y = min(row[i].y, (row[i - 1].y + row[i + 1].y) / 2)
            ffv = loft_open(bm, frows)
            if "lenses" in parts:
                for e in eyes:
                    zz = e.z; i_ = min(range(m), key=lambda i: abs(frows[7][i].x - e.x))
                    fy = min(r_[i_].y for r_ in frows[6:10]) - 0.002
                    c = Vector((e.x * 1.05, fy, zz + 0.003)); lr = spec.get("lens_r", 0.019)
                    rings_ = [[c + Vector((math.cos(2 * math.pi * j / 12) * rr, dy, math.sin(2 * math.pi * j / 12) * rr)) for j in range(12)]
                              for dy, rr in ((0.012, lr + 0.004), (-0.004, lr + 0.006), (-0.012, lr + 0.004), (-0.016, lr), (-0.019, lr * 0.6))]
                    loft(bm, rings_, cap0=True, cap1=True)
        vs = loft_open(bm, rows)
        tip = bm.verts.new(tipp)
        for i in range(n - 1): bm.faces.new((vs[-1][i], vs[-1][i + 1], tip))
        if CLEAN:   # G21: left and right halves (the face opening is the front edge)
            for a_, b_ in zip(vs, vs[1:]): seam(bm, a_[n // 2], b_[n // 2])
            seam(bm, vs[-1][n // 2], tip)
        bmesh.ops.remove_doubles(bm, verts=list(bm.verts), dist=0.0005)
        if "helm" in parts:     # armour pilot: a nasal helm worn OVER the coif (a dome clear of the mail + a nose guard)
            brow = H["brow"]; hp = spec.get("helm_pad", 0.036); m = 16
            zb = lambda a: brow + 0.024 - 0.036 * (1 + math.sin(a))            # the front edge well above the brow (eye rays)
            hr = [hug_ring(H, lambda a, t=t: zb(a) * (1 - t) + (top + 0.016) * t, m, hp + 0.003 * t) for t in (0.0, 0.3, 0.55, 0.75, 0.88)]
            hvs = loft(bm, hr, cap0=False, cap1=False)
            if CLEAN:
                hc = top + hp + 0.03 - sum(v.co.z for v in hvs[-1]) / m
                head_shell(bm, hvs, lambda a_, b_: hc * (1 - a_ * a_) * (1 - b_ * b_))
            else:
                tp = bm.verts.new(Vector((0, cy + 0.004, top + hp + 0.03)))
                lastv = list(bm.verts)[-m - 1:-1]
                for i in range(m): bm.faces.new((lastv[i], lastv[(i + 1) % m], tp))
            # a thick brow band (a raised ring at the rim)
            band_ = [hug_ring(H, lambda a, dz=dz: zb(a) + dz, m, hp + 0.006) for dz in (0.0, 0.016)]
            loft(bm, band_, cap0=False, cap1=False)
            def face_y(z):
                near = [p.y for p in H["pts"] if abs(p.x) < 0.02 and abs(p.z - z) < 0.012]
                return min(near) if near else H["y0"]
            # a straight guard from the helm's front edge down past the nose tip, clear of the face all the way
            z_top = zb(-math.pi / 2) + 0.01; zs = [z_top, (z_top + 0.035) / 2, 0.035]
            fy = min([hr[0][0].y - 0.002] + [face_y(z) - 0.016 for z in (z_top - 0.02, 0.09, 0.06, 0.035)])
            path = [Vector((0, fy + 0.002 * k, z)) for k, z in enumerate(zs)]
            tube(bm, path, [0.015, 0.014, 0.013, 0.012], n=6, flat=(Vector((1, 0, 0)), 0.4), cap1=True)
    elif shape == "circlet":
        # a thin band round the forehead with a pointed jewel setting at the front
        H = head_fit(); z0 = H["brow"] + 0.02
        n = 22
        rings = [hug_ring(H, z, n, 0.006) for z in (z0 - 0.011, z0, z0 + 0.011)]
        loft(bm, rings, cap0=False, cap1=False)
        fy = rings[1][0].y
        jy = 0.0 if CLEAN else 0.004   # G21: the band runs through the jewel's middle (its back lay 0.4 mm off the band)
        path = [Vector((0, fy - jy + 0.3 * (z - z0), z)) for z in (z0 - 0.012, z0 + 0.004, z0 + 0.022, z0 + 0.04, z0 + 0.058)]
        tube(bm, path, [0.013, 0.024, 0.026, 0.015, 0.003], n=6, flat=(Vector((1, 0, 0)), 0.3), cap1=True)
        if "rays" in parts: part_rays(bm, H, z0)
        if "antlers" in parts: part_antlers(bm, H, z0)
        if "wings" in parts: part_wings(bm, H, H["hx"] + 0.01, z=z0 + 0.004, size=spec.get("wings", 0.6))   # O7: a winged circlet
        if "tiara" in parts:   # armour pilot: a tiara — four more pointed leaf peaks rising off the band across the brow
            for da, hgt, w in ((-26, 0.042, 0.018), (26, 0.042, 0.018), (-50, 0.028, 0.015), (50, 0.028, 0.015)):
                a = -math.pi / 2 + math.radians(da)
                b0 = hug_point(H, a, z0, 0.006 if CLEAN else 0.009); nrm = Vector((math.cos(a), math.sin(a), 0))   # G21: on the band, not 0.5 mm off it
                path = [b0 + Vector((0, 0, dz)) + nrm * (0.12 * dz) for dz in (-0.008, hgt * 0.35, hgt * 0.7, hgt)]
                tube(bm, path, [w * 0.7, w, w * 0.6, 0.002], n=6, flat=(Vector((0, 0, 1)).cross(nrm), 0.3), cap1=True)
    elif shape == "hat_wizard":
        # a tall cone with a bent tip and a wide, drooping brim, sitting low on the head
        H = head_fit(); brow = H["brow"]; cy = H["cy"]
        n = 16
        zb = lambda a: brow + 0.012 - 0.022 * (1 + math.sin(a))
        band = hug_ring(H, zb, n, 0.014)
        c = Vector((0, cy, 0)); rows = []
        for out, down in ((0.0, 0.0), (0.05, 0.018), (0.105, 0.045), (0.108, 0.054), (0.05, 0.026), (0.0, 0.01)):
            rows.append([p + (Vector((p.x, p.y - c.y, 0)).normalized() * out) - Vector((0, 0, down)) for p in band])
        loft(bm, rows, cap0=False, cap1=False)
        zc = sum(p.z for p in band) / n; r0 = sum((Vector((p.x, p.y - cy, 0))).length for p in band) / n
        cone = [band]
        for dz, r, back in ((0.06, 0.95, 0.004), (0.12, 0.8, 0.012), (0.18, 0.62, 0.028), (0.235, 0.44, 0.055), (0.28, 0.28, 0.095), (0.305, 0.15, 0.14)):
            rg = ring(Vector((0, cy + back, zc + dz)), r0 * r * 1.02, r0 * r, n, phase=-math.pi / 2)
            for i, pt in enumerate(rg):            # never inside either head (the woman's crown sits further back)
                a = -math.pi / 2 + 2 * math.pi * i / n; r_ = hug_r(H, a, pt.z)
                if r_ is not None:
                    q = Vector((pt.x, pt.y - cy, 0)); need = r_ + 0.014
                    if q.dot(Vector((math.cos(a), math.sin(a), 0))) < need:
                        rg[i] = Vector((math.cos(a) * need, cy + math.sin(a) * need, pt.z))
            cone.append(rg)
        tipv = Vector((0, cy + 0.2, zc + 0.29))
        if CLEAN:   # G21: the cone runs on to its bent tip as rings (was a fan of 16 needles to the tip); brim cut off the cone
            cl = sum(cone[-1], Vector()) / n
            rq = Vector((0, 0, 1)).rotation_difference((tipv - cl).normalized())   # rings turn toward the bend as they go (level ones sheared into needles)
            q0 = Vector((0, 0, 1)).rotation_difference(Vector((0, 0, 1)))
            tail = [[cl.lerp(tipv, f) + (q0.slerp(rq, f) @ (p - cl)) * k_ for p in cone[-1]] for f, k_ in ((0.35, 0.62), (0.65, 0.36))]
            cvs = loft(bm, cone + tail + [[tipv.copy() for _ in range(n)]], cap0=False, cap1=False)
            head_shell(bm, cvs)
            for i in range(n): seam(bm, cvs[0][i], cvs[0][(i + 1) % n])
        else:
            loft(bm, cone, cap0=False, cap1=False)
            tip = bm.verts.new(tipv)
            lastv = list(bm.verts)[-n - 1:-1]
            for i in range(n): bm.faces.new((lastv[i], lastv[(i + 1) % n], tip))
    elif shape == "pauldron_bulwark":
        # left shoulder: a dome over the joint, its axis tipped outward, plus two lames below on the outer side
        n = 16 if CLEAN else 12; rings = []
        fl = 0.02 if "flare" in parts else 0.0         # armour sets 2: the rim flares out like a bell
        for k, (h, r) in enumerate(((-0.06, 0.135 + fl), (-0.02, 0.14 + fl * 0.4), (0.03, 0.13), (0.07, 0.1), (0.095, 0.055), (0.105, 0.01))):
            if CLEAN and k == 5: break                 # G21: no 1 cm ring + 12-sided cap at the top: a grid of quads
            rings.append(ring(Vector((0.02, 0, h)), r, r * 0.92, n))
        if CLEAN:
            vs = loft(bm, rings, cap0=False, cap1=False)
            quad_cap(bm, vs[-1], 0.0, lambda a_, b_: 0.012 * (1 - a_ * a_) * (1 - b_ * b_))
        else:
            vs = loft(bm, rings, cap0=False)
        if "fur" in parts:      # a big fur roll round the lower edge, lumpy
            path = [Vector((0.02 + (0.15 + fl) * math.cos(a), (0.15 + fl) * 0.92 * math.sin(a), -0.05)) for a in [2 * math.pi * i / 20 for i in range(21)]]
            tube(bm, path, [0.036 + 0.006 * math.sin(i * 2.3) for i in range(21)], n=8)
        if "topcap" in parts:     # a second, smaller dome layered on top (a two-tier mantle)
            r2 = [ring(Vector((0.02, 0, h)), r, r * 0.92, n) for h, r in ((0.02, 0.105), (0.06, 0.1), (0.1, 0.075), (0.125, 0.04), (0.132, 0.008))]
            loft(bm, r2, cap0=False)
        # the dome's own outline (rim to crown) as a polyline: points ON its surface, for parts that must sit on it (O5 step 0,
        # 2026-12-04, lead's look: Stormvane's ridge hovered over the dome and the plate pads' neck guard stood up as a loose flap)
        PROF = [(0.135 + fl, -0.06), (0.14 + fl * 0.4, -0.02), (0.13, 0.03), (0.1, 0.07), (0.055, 0.095), (0.0, 0.106)]
        def on_dome(a, h_or_s, off, by_s=False):
            """the point at angle a round the dome (0 = outer side, pi = neck side), height h (or share s of the outline
            rim -> crown), `off` metres out along the surface's normal (negative: under it)."""
            segs = [((r0, h0), (r1, h1)) for (r0, h0), (r1, h1) in zip(PROF, PROF[1:])]
            lens = [math.hypot(r1 - r0, h1 - h0) for (r0, h0), (r1, h1) in segs]; tot = sum(lens)
            if by_s: d = h_or_s * tot
            else:
                d = 0.0
                for ((r0, h0), (r1, h1)), ln in zip(segs, lens):
                    if h_or_s <= h1: d += ln * max(0.0, (h_or_s - h0) / (h1 - h0)); break
                    d += ln
            def at(d):
                d = min(max(d, 0.0), tot)
                for ((r0, h0), (r1, h1)), ln in zip(segs, lens):
                    if d <= ln + 1e-9: t = d / ln; return r0 + (r1 - r0) * t, h0 + (h1 - h0) * t
                    d -= ln
                return PROF[-1]
            (ra, ha), (rb, hb) = at(d - 0.012), at(d + 0.012); r, h = at(d)
            nr, nh = hb - ha, -(rb - ra); ln = math.hypot(nr, nh) or 1.0; nr, nh = nr / ln, nh / ln
            rr = max(r + off * nr, 0.0)
            return Vector((0.02 + rr * math.cos(a), rr * 0.92 * math.sin(a), h + off * nh))
        if "ridge" in parts:    # a raised crest from front to back over the top: a solid comb sunk into the dome
            path = []
            for k in range(13):                                    # front (y < 0) over the crown to the back
                u = k / 12; s_ = 0.42 + 0.58 * (1 - abs(2 * u - 1))
                a = -math.pi / 2 if u < 0.5 else math.pi / 2
                path.append((a, s_, math.sin(math.pi * (0.08 + 0.84 * u))))
            rings = []
            for a, s_, tp in path:
                lo, hi = on_dome(a, s_, -0.004, True), on_dome(a, s_, 0.008 + 0.018 * tp, True)
                rings.append([lo + Vector((-0.008, 0, 0)), lo + Vector((0.008, 0, 0)), hi + Vector((0.004, 0, 0)), hi + Vector((-0.004, 0, 0))])
            loft(bm, rings)
        if "horn" in parts:     # one big horn curving up and out from the dome's outer side
            st = Vector((0.1, 0.0, 0.05))
            path = [st + Vector((0.09 * t, -0.02 * t, 0.2 * t ** 1.6)) for t in (0, 0.2, 0.4, 0.6, 0.8, 1.0)]
            tube(bm, path, [0.035, 0.03, 0.024, 0.017, 0.009, 0.002], n=8, cap1=True)
        if "roll" in parts:     # armour pilot: a padded roll round the dome's lower edge (cloth / leather mantles)
            path = [Vector((0.02 + 0.146 * math.cos(a), 0.146 * 0.92 * math.sin(a), -0.052)) for a in [2 * math.pi * i / 16 for i in range(17)]]
            tube(bm, path, [0.022] * 17, n=8)
        if "guard" in parts:    # a neck guard: a thick collar plate lying ON the dome's neck side, its upper edge rolled out
            # (O5 step 0: it was a flat sheet standing up off the dome, read as a loose flap)
            hs = (0.0, 0.025, 0.05, 0.07, 0.084); cols = []
            for i in range(9):
                a = math.pi + math.radians(-52 + 13 * i); end = 1.0 if 0 < i < 8 else 0.55
                outer = [on_dome(a, h, (0.006 + (0.006 if j == len(hs) - 1 else 0.0)) * end) for j, h in enumerate(hs)]
                inner = [on_dome(a, h, -0.007) for h in reversed(hs)]   # under the 16-sided dome's flat faces (they lie up to 2.5 mm inside the curve)
                cols.append(outer + inner)
            loft(bm, cols)
        if "studs" in parts:    # O5 mid-game sets: a row of round studs / gems round the dome just above its rim (or the roll)
            hst = -0.028 if {"roll", "fur"} & parts else -0.04
            for i in range(10):
                a = 2 * math.pi * i / 10 + math.pi / 10
                at_ = on_dome(a, hst, -0.003); nrm = (on_dome(a, hst, 0.01) - at_).normalized()
                stud(bm, at_, nrm, r=0.011)
        if "gem" in parts:      # O7 endgame sets: one big stone on the dome's outer face, in a raised setting
            hg = spec.get("gem_h", 0.03)
            g0 = on_dome(0.0, hg, -0.004); g1 = on_dome(0.0, hg, 0.01)
            gem(bm, g0, g1 - g0, r=spec.get("gem_r", 0.026))
        if "spikes" in parts:   # four iron spikes: crown, outer side, front, back
            part_spikes(bm, [(Vector((0.02, 0, 0.098)), Vector((0.1, 0, 1)), 0.024), (Vector((0.15, 0, 0.035)), Vector((1, 0, 0.45)), 0.026),
                             (Vector((0.06, -0.115, 0.045)), Vector((0.35, -1, 0.5)), 0.022), (Vector((0.06, 0.115, 0.045)), Vector((0.35, 1, 0.5)), 0.022)])
        for v in bm.verts:                                                     # tip outward (+X) by 25°
            v.co = Matrix.Rotation(math.radians(-25), 3, "Y") @ v.co
        # lames: overlapping plates hanging from the dome's rim onto the upper arm (lame_skirt; rebuilt 2026-12-03)
        k_l = 3 if "tiers" in parts else 2 if "lames" in parts else 0
        if k_l: lame_skirt(bm, pid, k_l, spec.get("scale", 1.0), Matrix.Rotation(math.radians(-25), 3, "Y"), rim_r=0.135 + fl)
        if "tassels" in parts:  # armour pilot: cloth tabs hanging from the outer edge (a mantle's fringe)
            # Built where the paintings saw them (below the untilted rim: they hung 6-8 cm under the tilted dome, loose beside
            # the arm — lead's look, O5 step 0). Each tab's faces carry face layer "tassel" = k + 1 and TASSEL_MOVES[pid] says
            # where it goes: its top tucked up under the dome's rim (inside the roll / fur when there is one), hanging from it.
            # tb_relayout.py moves them after the painting is carried across (tassel_move), so no repaint was needed.
            lay = bm.faces.layers.int.get("tassel") or bm.faces.layers.int.new("tassel"); moves = []
            R = Matrix.Rotation(math.radians(-25), 3, "Y")
            for i in range(6):
                f0 = len(bm.faces)
                a = math.radians(-62 + 124 * i / 5); r = 0.145
                b0 = Vector((0.03 + r * math.cos(a), r * 0.95 * math.sin(a), -0.07))
                d = Vector((math.cos(a) * 0.25, math.sin(a) * 0.2, -1)).normalized()
                tube(bm, [b0, b0 + d * 0.05, b0 + d * 0.09], [0.016, 0.017, 0.012], n=6, flat=(Vector((math.cos(a), math.sin(a), 0)), 0.22), cap1=True)
                bm.faces.ensure_lookup_table()
                for j in range(f0, len(bm.faces)): bm.faces[j][lay] = i + 1
                rolled = bool({"roll", "fur"} & parts)
                top = R @ on_dome(a, -0.058, 0.004 if rolled else -0.004)   # just inside the rim's lower edge (tucked 1.2 cm higher, the raised arm met the tucked tops)
                hz = Vector((math.cos(a), 0.92 * math.sin(a), 0)).normalized()
                nd = (hz * (0.8 if rolled else 0.55) + Vector((0, 0, -1))).normalized()   # splayed out ~29 deg: straight down, the raised arm in the attack came through them
                moves.append((b0, d, top, nd))
            TASSEL_MOVES[pid] = (moves, spec.get("scale", 1.0))
        sc = spec.get("scale", 1.0)
        if sc != 1.0:
            for v in bm.verts: v.co *= sc
    elif shape == "hair_ponytail":
        # two crossed cards hanging from the tie, slightly curved back; see-through between painted strand clumps
        rows = 8
        for axis in ("x", "y"):
            vs = []
            for r in range(rows + 1):
                t = r / rows; w = 0.075 * (1 - 0.45 * t); z = -0.42 * t; back = 0.05 * t ** 1.5
                a = Vector((-w, back, z)) if axis == "x" else Vector((0, back - w, z))
                b = Vector((w, back, z)) if axis == "x" else Vector((0, back + w, z))
                vs.append((bm.verts.new(a), bm.verts.new(b)))
            for r in range(rows): bm.faces.new((vs[r][0], vs[r + 1][0], vs[r + 1][1], vs[r][1]))
    elif shape == "cape_wayfarer":
        cols, rows = 10, 12; vs = []
        for r in range(rows + 1):
            t = r / rows; w = 0.22 + 0.09 * t; z = -0.98 * t; out = 0.02 + 0.11 * t ** 1.4
            row = []
            for c in range(cols + 1):
                s = -1 + 2 * c / cols; a = s * 0.95
                # middle furthest back, sides wrapping toward the shoulders (until 2026-11-23 the bow was reversed:
                # the middle sat 5 cm INTO the back and the shoulder blades came through)
                row.append(bm.verts.new(Vector((w * math.sin(a) / math.sin(0.95), out - 0.05 + 0.05 * (math.cos(a) - math.cos(0.95)) / (1 - math.cos(0.95)), z))))
            vs.append(row)
        for r in range(rows):
            for c in range(cols): bm.faces.new((vs[r][c], vs[r + 1][c], vs[r + 1][c + 1], vs[r][c + 1]))
    elif shape in ("cape_mantle", "cape_split", "cape_hooded"):
        cape_shape(bm, shape, spec, rigid)
    elif shape == "tabard_flap":
        # Tabard flaps hanging from the belt (anchor "belt" = the pelvis bone): build.parts front / back, each
        # one flat cloth sheet (straight across, sides bent a little toward the body), hung straight down from the belt
        # in front of (behind) whatever bulges below it on either body. js/tabard.js swings each one about its top
        # edge so a lifted thigh or heel never comes through (props.json place.hang.clear).
        F = torso_fit("pelvis"); top = spec.get("top", F["land"]["belt"]); bot = top - spec.get("length", 0.5)
        w0, w1 = spec.get("width", [0.115, 0.105]); cols, rows = 6, 10
        want = {"front": "front" in parts, "back": "back" in parts}
        for side in ("front", "back"):
            if not want[side]: continue
            sg = -1 if side == "front" else 1; out = min if sg < 0 else max
            cols_prof = [dict(drape(F, side, -w0 + 2 * w0 * c / cols, top, bot, 0.015)) for c in range(cols + 1)]
            pts = []
            for r in range(rows + 1):
                t = r / rows; z = round((top + (bot - top) * t) * 100) / 100
                ys = [p.get(z) for p in cols_prof if p.get(z) is not None]
                base = out(ys) + sg * 0.006 * t if ys else (0.15 * sg)
                w = w0 + (w1 - w0) * t; row = []
                for c in range(cols + 1):
                    u = -1 + 2 * c / cols; y = base - sg * 0.022 * u * u
                    own = cols_prof[c].get(z)
                    if own is not None: y = out(y, own)
                    row.append(Vector((w * u, y, top + (bot - top) * t)))
                pts.append(row)
            sheet(bm, cols, pts)
    elif shape == "tabard_top":
        # the full tabard's upper part (anchor "chest" = spine_03): a front and a back panel from just under the collar
        # to the belt, falling straight from the chest / shoulder blades like cloth, cinched in to the body at the belt
        # where the flaps (tabard_flap) carry on
        F = torso_fit("spine_03"); top = spec.get("top", F["land"]["collar"]); bot = F["land"]["belt"]
        w0, w1 = spec.get("width", [0.13, 0.12]); cols, rows = 8, 12
        for side in ("front", "back"):
            sg = -1 if side == "front" else 1; out = min if sg < 0 else max
            # cloth spans straight across the chest (it does not dip between the pecs or the bust, first try 2026-11-23):
            # each row sits at its most outward column, the sides bent back a little, never inside the body
            pts = []
            for r in range(rows + 1):
                t = r / rows; z = round((top + (bot - top) * t) * 100) / 100
                w = w0 + (w1 - w0) * t; us = [-1 + 2 * c / cols for c in range(cols + 1)]
                hang = [dict(drape(F, side, w * u, top, bot, 0.018)).get(z) for u in us]
                raw = [drape(F, side, w * u, z, z, 0.018)[0][1] for u in us]
                belt = [drape(F, side, w * u, bot, bot, 0.018)[0][1] for u in us]
                k = max(0.0, min(1.0, (bot + 0.09 - z) / 0.09)); k = k * k * (3 - 2 * k)   # cinch over the last 9 cm
                hv = [h for h in hang if h is not None]; bv = [h for h in belt if h is not None]
                base = out(hv) if hv else sg * 0.15
                if bv: base = base + (out(bv) - base) * k
                row = []
                for u, rw in zip(us, raw):
                    y = base - sg * 0.025 * u * u
                    if rw is not None: y = out(y, rw)
                    row.append(Vector((w * u, y, z)))
                pts.append(row)
            sheet(bm, cols, pts)
    elif shape == "belt":
        # armour pilot 2026-12-02: a belt round the hips (anchor "waist" = the pelvis bone), measured on both bodies
        # (limb_fit waist). build: z (middle height above the pelvis bone, the man's), height, thick; parts: buckle
        # (a big front buckle), pouches (one on the right front hip, one on the left back), sash (a knot with two hanging
        # tails on the left front hip), studs (round bosses all round), plates (three small riveted plates at the front)
        F = limb_fit("waist"); zc = spec.get("z", 0.115); hh = spec.get("height", 0.055); th = spec.get("thick", 0.012)
        ts = [zc - hh / 2 + hh * i / 4 for i in range(5)]
        # room: 8 mm all round, more at the lower edge over the hips, where a lifted thigh (a lunge, a run) pushes out
        # (qa-poke 2026-12-02: the lunge's thigh top came through the lower edge at the sides)
        # G6 (owner 2026-12-03, ref g-8: "belts are a bit too wide and flare out at the bottom"): the room is now
        # build.pad (all round, was 0.008) and build.flare (extra at the lower edge over the hips, was 0.018), and the
        # twisting-waist room at the top front is halved — qa-poke had 0 % of the body through every belt in run and
        # attack with the old room, so most of it was air: the belt stood off the hips like a hoop
        pd0 = spec.get("pad", 0.004); fl0 = spec.get("flare", 0.005); tw0 = spec.get("twist", 0.5); th0 = spec.get("thighFlare", 0.018)
        pad = lambda t, a: (pd0 + 0.002 * (1 - abs(2 * (t - zc) / hh))
                            + fl0 * (0.35 + 0.65 * abs(math.cos(a))) * (1 - 0.6 * max(0.0, math.sin(a))) * max(0.0, (zc - t) / (hh / 2)) ** 1.3
                            + tw0 * (0.004 * max(0.0, -math.sin(a)) + 0.01 * max(0.0, -math.sin(a)) * max(0.0, (t - zc) / (hh / 2)))   # the twisting waist above the front
                            # room over the FRONT of each thigh at the lower edge (build.thighFlare): a raised thigh (kick, kneel,
                            # sitting, the lunge) comes up there — the sides and back stay snug
                            + th0 * max(math.exp(-((math.atan2(math.sin(a - c_), math.cos(a - c_))) / 0.45) ** 2) for c_ in (-math.pi / 2 - 0.6, -math.pi / 2 + 0.6))
                            * max(0.0, (zc - t) / (hh / 2)) ** 1.3)
        inner = band_rings(F, ts, pad, n=28, z_of=lambda t: t)
        # cuff polish 2026-12-03: the lower edge is cut up over the front of each thigh (build.thighs metres, a shallow
        # scallop either side of the buckle, and a split at each hip, build.hips of that) — a lifted thigh in the run and the sword lunge came through the rigid
        # belt's lower front edge there (qa-poke ceilings run 7% / attack 15%)
        lift = spec.get("thighs", 0.0)   # tried 0.022 on all belts (+ hips 0.8): women run 4-6%, lunge 11-19% — no real gain, kept off
        if lift:
            for t, rg in zip(ts, inner):
                if t >= zc: continue
                for p in rg:
                    a = math.atan2(p.y, p.x)
                    w = max([math.exp(-((math.atan2(math.sin(a - c), math.cos(a - c))) / 0.42) ** 2) * k_ for c, k_ in ((-math.pi / 2 - 0.62, 1), (-math.pi / 2 + 0.62, 1), (0.0, spec.get("hips", 0.0)), (math.pi, spec.get("hips", 0.0)))])
                    p.z += lift * w * ((zc - t) / (hh / 2)) ** 0.8
        thick_band(bm, inner, th, lip=spec.get("lip", 0.003))
        zf = lambda t: t; po = lambda t, a: pad(t, a) + th      # a point on the outer wall
        if "buckle" in parts:
            p, nrm = band_point(F, zc, -math.pi / 2, po(zc, -math.pi / 2) + 0.002, zf); plate_on(bm, p, nrm, Vector((0, 0, 1)), 0.07, hh * 1.25, 0.012, 2, sink=0.6 * th)
        if "plates" in parts:
            for ang in (-math.pi / 2 - 0.55, -math.pi / 2 + 0.55):
                p, nrm = band_point(F, zc - 0.005, ang, po(zc - 0.005, ang) + 0.002, zf); plate_on(bm, p, nrm, Vector((0, 0, 1)), 0.055, hh * 1.5, 0.008, 2, sink=0.6 * th)
        if "pouches" in parts:
            for ang, w in ((math.pi + 0.55, 0.075), (0.6 + math.pi / 2, 0.07)):     # right front hip, left back
                p, nrm = band_point(F, zc - 0.02, ang, po(zc - 0.02, ang) + 0.003, zf); plate_on(bm, p, nrm, Vector((0, 0, 1)), w, 0.085, 0.035, 2, sink=0.6 * th)
        if "sash" in parts:   # a knot on the left front hip and two short tails hanging from it, out over the hip
            ang = -math.pi / 2 + 0.75; p, nrm = band_point(F, zc, ang, po(zc, ang) + 0.004, zf)
            plate_on(bm, p, nrm, Vector((0, 0, 1)), 0.05, 0.05, 0.022, 2, sink=0.6 * th)
            side = Vector((0, 0, 1)).cross(nrm).normalized()
            for k, (dx, ln) in enumerate(((-0.014, 0.2), (0.016, 0.16))):
                base = p + nrm * 0.03 + side * dx + Vector((0, 0, -0.004 * k if CLEAN else 0))   # G21: the second tail starts 4 mm lower (their tops lay on each other)
                path = [base + Vector((0, 0, -ln * s)) + nrm * (0.012 * s) for s in (0, 0.35, 0.7, 1.0)]
                tube(bm, path, [0.02, 0.024, 0.023, 0.02], n=6, flat=(side, 0.22), cap1=True)   # a flat ribbon facing out
        if "seedbag" in parts:   # farm 2026-12-03: a canvas seed bag hanging on the left front hip (the right hand reaches in)
            ang = -math.pi / 2 + 0.95; p, nrm = band_point(F, zc - 0.11, ang, po(zc - 0.11, ang) + 0.012, zf)
            plate_on(bm, p, nrm, Vector((0, 0, 1)), 0.17, 0.19, 0.075, 3)
            p2, n2 = band_point(F, zc + 0.012, ang, po(zc, ang) + (0.014 if CLEAN else 0.01), zf); plate_on(bm, p2, n2, Vector((0, 0, 1)), 0.15, 0.05, 0.05, 2, sink=0.003)   # the rolled mouth
        if "ammo" in parts:   # R9 (2026-12-18): box pouches for cartridges round the front, two each side of the buckle
            for ang in (-math.pi / 2 - 0.62, -math.pi / 2 - 1.12, -math.pi / 2 + 0.62, -math.pi / 2 + 1.12):
                p, nrm = band_point(F, zc - 0.004, ang, po(zc - 0.004, ang) + 0.003, zf)
                plate_on(bm, p, nrm, Vector((0, 0, 1)), 0.058, 0.07, 0.03, 2, sink=0.6 * th)
        if "canteen" in parts:   # R9: a flat round water flask hanging at the right back hip, on a short strap
            ang = math.pi - 0.75; p, nrm = band_point(F, zc - 0.095, ang, po(zc - 0.095, ang) + 0.038, zf)
            side = Vector((0, 0, 1)).cross(nrm).normalized()
            s_ = bmesh.ops.create_uvsphere(bm, u_segments=14, v_segments=8, radius=1.0)
            for v in s_["verts"]: c = v.co.copy(); v.co = p + side * c.x * 0.062 + Vector((0, 0, c.z * 0.075)) + nrm * c.y * 0.03
            neck = p + Vector((0, 0, 0.07)); loft(bm, [ring(neck + Vector((0, 0, dz)), 0.014, 0.014, 8) for dz in (-0.006, 0.012, 0.02)], cap0=False, cap1=True)
            p2, n2 = band_point(F, zc, ang, po(zc, ang) + 0.002, zf); plate_on(bm, p2 - Vector((0, 0, 0.03)), n2, Vector((0, 0, 1)), 0.022, 0.1, 0.006, 2, sink=0.004)
        if "satchel" in parts:   # R9: a medic's satchel at the left hip (square bag with a flap), hanging off the belt
            # R9b (2026-12-22, lead: "the satchel sits 4 cm off the hip"): its back was 4 cm outside the belt's wall; now it
            # lies on the hip (build.satchel_out, metres outside the belt's wall at the bag's middle; its back sinks 8 mm),
            # a little further round to the side (the thigh swings forward and back under the front of the hip)
            ang = -math.pi / 2 + spec.get("satchel_a", 1.25); so = spec.get("satchel_out", 0.04)
            p, nrm = band_point(F, zc - 0.105, ang, po(zc - 0.105, ang) + so, zf)
            plate_on(bm, p, nrm, Vector((0, 0, 1)), 0.19, 0.17, 0.075, 3)
            p2, n2 = band_point(F, zc - 0.05, ang, po(zc - 0.05, ang) + so + 0.042, zf); plate_on(bm, p2 + Vector((0, 0, -0.004)), n2, Vector((0, 0, 1)), 0.2, 0.08, 0.012, 2, sink=0.005)
            for dx in (-0.07, 0.07):
                side = Vector((0, 0, 1)).cross(nrm).normalized(); p3, n3 = band_point(F, zc, ang, po(zc, ang) + 0.002, zf)
                plate_on(bm, p3 + side * dx - Vector((0, 0, 0.035)), n3, Vector((0, 0, 1)), 0.022, 0.08, 0.006, 1, sink=0.004)
        if "studs" in parts:
            for i in range(10):
                ang = -math.pi / 2 + (i + 0.5) * 2 * math.pi / 10
                if abs(math.atan2(math.sin(ang + math.pi / 2), math.cos(ang + math.pi / 2))) < 0.35: continue   # not on the buckle
                if CLEAN and "pouches" in parts and any(abs(math.atan2(math.sin(ang - pa), math.cos(ang - pa))) < 0.32 for pa in (math.pi + 0.55, 0.6 + math.pi / 2)): continue   # G21: under a pouch (hidden, lay on it)
                p, nrm = band_point(F, zc, ang, po(zc, ang) + (0.002 if CLEAN else 0.0), zf); stud(bm, p, nrm, 0.009)   # G21: 2 mm out (its back met the band's inner wall where the hips are hollow)
    elif shape == "bracer" or shape == "gauntlet_cuff" or shape == "boot_cuff":
        # armour pilot 2026-12-02: bands round a limb (anchor "forearm" = lowerarm_l/_r, "shin" = calf_l/_r), both sides
        # (place.both: the right one is the left one mirrored), measured on both bodies. t = fraction down the bone.
        #   bracer: mid forearm (build.t, default 0.28..0.74), parts studs / ridge (a raised plate down the back) / laces
        #   gauntlet_cuff: the glove's flared cuff — tight at the wrist, wide toward the elbow (build.flare, metres)
        #   boot_cuff: a big fold-down cuff on the upper shin, wide at its top (build.flare); parts fold (a rolled lip),
        #              strap (a buckled strap round the middle)
        kind = "shin" if shape == "boot_cuff" else "forearm"; F = limb_fit(kind)
        sp = spec.get("fit_spread", 1)   # R9b: 0 = the skin radius at the sample itself (snug elastic straps), not its neighbours' largest
        t0, t1 = spec.get("t", {"bracer": [0.28, 0.74], "gauntlet_cuff": [0.7, 0.96], "boot_cuff": [0.1, 0.4]}[shape])
        fl = spec.get("flare", {"bracer": 0.0, "gauntlet_cuff": 0.034, "boot_cuff": 0.034}[shape])
        base = spec.get("pad", {"bracer": 0.007, "gauntlet_cuff": 0.012, "boot_cuff": 0.012}[shape])
        th = spec.get("thick", 0.01)
        ts = [t0 + (t1 - t0) * i / 6 for i in range(7)]
        if shape == "bracer":
            pad = lambda t, a: base + 0.004 * math.sin(math.pi * (t - t0) / (t1 - t0))
        elif shape == "gauntlet_cuff":
            pad = lambda t, a: base + fl * (max(0.0, t1 - t) / (t1 - t0)) ** 1.3
        else:   # (max: a t a hair past t1 from rounding made a complex number, R9's knee pad)
            pad = lambda t, a: base + fl * (max(0.0, t1 - t) / (t1 - t0)) ** 1.6
        if shape != "bracer" and spec.get("profile", True):
            # cuff polish 2026-12-03 (lead: "loose rings floating around the shin, not the flared top of a big boot"): the
            # cuff is now ONE piece with the boot / glove — a shaft that hugs the limb (its far edge flush with the
            # painted boot or glove: 4 mm), then the fold: the cuff's free edge stands a little proud of the shaft, and
            # from there it widens all the way to the top (the wide end), finished with a rolled lip. Inside, a wall
            # `wall` thick follows the outside, so from above the cuff is an open funnel round the leg, not a slab.
            #   build.t = [t0 top (wide end), tc fold edge, t1 shaft end]; flare (metres added at the top), cuff
            #   (offset at the fold edge), wall, lip.
            t0, tc, t1 = spec.get("t3", {"gauntlet_cuff": [0.66, 0.84, 0.94], "boot_cuff": [0.08, 0.34, 0.56]}[shape])
            cuff = spec.get("cuff", 0.016); shaft = spec.get("shaft", 0.006); wall = spec.get("wall", 0.008)
            ce = spec.get("curve", 1.5)
            def off(t, a=0.0):
                if t <= tc: return cuff + fl * ((tc - t) / (tc - t0)) ** ce
                if t <= tc + 0.03: u = (t - tc) / 0.03; return cuff + (shaft + 0.002 - cuff) * (u * u * (3 - 2 * u))
                u = (t - tc - 0.03) / max(1e-6, t1 - tc - 0.03); return shaft + 0.002 - 0.004 * u
            ts = [t0 + (tc - t0) * i / 7 for i in range(8)] + [tc + 0.01, tc + 0.02, tc + 0.03] + [tc + 0.03 + (t1 - tc - 0.03) * i / 4 for i in range(1, 5)]
            outer = band_rings(F, ts, off, n=24, spread=sp)
            inner = band_rings(F, ts, lambda t, a: max(0.0005 if CLEAN else 0.0025, off(t) - wall), n=24, spread=sp)   # G21: a wall at least ~3.5 mm thick at the shaft's end (1.5 mm made needles)
            lip = spec.get("lip", 0.007 if ("fold" in parts or shape == "gauntlet_cuff") else 0.004)
            def push(r, k): return [Vector((p.x, p.y, 0)).normalized() * (Vector((p.x, p.y, 0)).length + k) + Vector((0, 0, p.z)) for p in r]
            # the rolled top edge: a ring a little above the top, pushed out by the lip, then round into the inside wall
            top_out = push(outer[0], lip); top_mid = [p + Vector((0, 0, -0.006 if shape == "boot_cuff" else -0.006)) for p in push(outer[0], lip * 0.6)]
            rings_ = [inner[0], top_mid, top_out] + outer[1:] + inner[::-1]
            if CLEAN:
                # G21 (owner: "the boot-cuff lip folds back on itself", "plate cuffs read as separate rims"): the old top ran
                # from the inner wall up and OUT past the cuff (lip 0.6 out), then down to a lip 7 mm proud and back in
                # 45° to the cuff — an overhanging fold, and from above two rings 15 mm apart. Now one rounded roll: from
                # the inner wall up over the middle of the wall, out to a 3 mm bead and smoothly down onto the cuff.
                up_ = lambda r, dz: [p + Vector((0, 0, dz)) for p in r]
                apex = up_([a.lerp(b, 0.55) for a, b in zip(inner[0], outer[0])], -0.005)
                top_out = up_(push(outer[0], lip * 0.45), -0.0015)
                rings_ = [inner[0], apex, top_out, up_(push(outer[0], lip * 0.1), 0.004)] + outer[1:] + inner[::-1]
            vs = loft(bm, rings_, cap0=False, cap1=False)
            if CLEAN:   # G21: the outside (from the lip down) one strip, the inside with the rolled top another
                for r in [r_ for r_ in vs if any((r_[0].co - q[0]).length < 1e-7 for q in (top_out, outer[-1]))]:
                    for i in range(len(r)): seam(bm, r[i], r[(i + 1) % len(r)])
            bmesh.ops.remove_doubles(bm, verts=[v for r in vs for v in r], dist=0.0002)
            pad = off; th = 0.0
        else:
            inner = band_rings(F, ts, pad, n=20, spread=sp)
            thick_band(bm, inner, th, lip=0.006 if ("fold" in parts or shape == "gauntlet_cuff") else 0.002)
        # the outer side: the back of the forearm (up in the rest T-pose: -x of the band frame), the outside of the shin
        outer_ang = math.pi
        if "studs" in parts:
            for t in (t0 + 0.25 * (t1 - t0), t0 + 0.5 * (t1 - t0), t0 + 0.75 * (t1 - t0)):
                if CLEAN and "strap" in parts and abs(t - (t0 + t1) / 2) < 0.03: continue   # G21: under the strap (hidden, lay on it)
                for da in (-0.7, 0.0, 0.7):
                    p, nrm = band_point(F, t, outer_ang + da, pad(t, outer_ang + da) + th); stud(bm, p, nrm, 0.008)
        if "ridge" in parts:
            path = []; radii = []
            for t in ts[1:-1]:
                p, nrm = band_point(F, t, outer_ang, pad(t, outer_ang) + th + 0.004); path.append(p); radii.append(0.014)
            tube(bm, path, radii, n=6, flat=(Vector((0, 1, 0)), 0.45), cap1=True)
        if "kneepad" in parts:   # R9 (2026-12-18): a domed hard pad over the front of the knee (a boot_cuff band round the knee)
            tk = spec.get("pad_t", (t0 + t1) / 2); p, nrm = band_point(F, tk, -math.pi / 2, pad(tk, -math.pi / 2) + th - 0.004, spread=sp)
            dome(bm, p, nrm, Vector((0, 0, -1)), spec.get("pad_w", 0.1), spec.get("pad_h", 0.12), spec.get("pad_d", 0.03), seg=(14, 8))
        if "elbowpad" in parts:  # R9: a domed hard pad over the point of the elbow (a bracer band high on the forearm)
            tk = spec.get("pad_t", t0 + 0.25 * (t1 - t0)); ea = spec.get("pad_a", math.pi / 2)
            p, nrm = band_point(F, tk, ea, pad(tk, ea) + th - 0.004, spread=sp)
            dome(bm, p, nrm, Vector((0, 0, -1)), spec.get("pad_w", 0.075), spec.get("pad_h", 0.09), spec.get("pad_d", 0.024), seg=(14, 8))
        if "plate" in parts:     # R9: a hard shell plate down the outer side of a band (power armour vambraces / greaves)
            tk = (t0 + t1) / 2; ea = spec.get("plate_a", outer_ang)
            p, nrm = band_point(F, tk, ea, pad(tk, ea) + th - 0.003)
            span = (t1 - t0) * (F["L"] if F.get("L") else 0.25) * 0.9
            plate_on(bm, p, nrm, Vector((0, 0, -1)), spec.get("plate_w", 0.06), span, spec.get("plate_d", 0.012), 2, sink=0.006)
        if "laces" in parts:   # crossed laces on the inner side: small flat bars across the opening line
            for i in range(4):
                t = t0 + (t1 - t0) * (0.18 + 0.64 * i / 3)
                p, nrm = band_point(F, t, 0.0, pad(t, 0.0) + th + 0.002); plate_on(bm, p, nrm, Vector((0, 0, 1)), 0.03, 0.008, 0.004, 1)
        if "strap" in parts:
            tm = (t0 + t1) / 2 if shape == "bracer" or not spec.get("profile", True) else tc + 0.5 * (t1 - tc)
            if CLEAN:   # G21: the strap follows the band along its width and sinks 3 mm into it (it lay on it), the buckle sinks into the strap
                # P3d (2026-12-04): on a profiled cuff the strap sits on the SHAFT, whose wall is only 3.5-7 mm thick there
                # (its inside is clamped near the skin). A strap sunk a fixed 3.5 mm into it lay within 0.6 mm of the
                # cuff's walls and the flat buckle's corners met the curved strap: tb_relayout's butt-joint pass then
                # pushed cuff faces 1-3 mm about -> stacked / flat faces on a rebuild. Now the strap goes right THROUGH the
                # wall: its inside 2 mm under the skin (hidden in the leg), its outside 6 mm proud of the cuff, with the
                # cuff's own 24 points round; the buckle (2.4 cm wide) sits in the strap. (A strap 1.5 mm OFF the cuff was
                # tried: far worse.) tests/qa-rebuild.mjs rebuilds every strap prop and counts faults.
                if shape != "bracer" and spec.get("profile", True):
                    sr = band_rings(F, [tm - 0.025, tm + 0.025], lambda t, a: -0.002, n=24)
                    face_ = max(pad(tm - 0.025), pad(tm + 0.025)) + 0.006
                    thick_ = face_ + 0.002
                else:
                    sr = band_rings(F, [tm - 0.025, tm + 0.025], lambda t, a: pad(t, a) + th - 0.0035, n=20)
                    face_ = None; thick_ = 0.0095
            else:
                sr = band_rings(F, [tm - 0.025, tm + 0.025], lambda t, a: pad(tm, a) + th + 0.001, n=20)
            thick_band(bm, sr, thick_ if CLEAN else 0.005)
            if CLEAN and face_ is not None: p, nrm = band_point(F, tm, outer_ang - 0.5, face_); plate_on(bm, p, nrm, Vector((0, 0, 1)), 0.024, 0.03, 0.006, 1, sink=0.0095)   # 2.4 cm wide; its back in the middle of the cuff wall
            elif CLEAN: p, nrm = band_point(F, tm, outer_ang - 0.5, pad(tm, outer_ang) + th + 0.009); plate_on(bm, p, nrm, Vector((0, 0, 1)), 0.032, 0.03, 0.006, 1)
            else: p, nrm = band_point(F, tm, outer_ang - 0.5, pad(tm, outer_ang) + th + 0.006); plate_on(bm, p, nrm, Vector((0, 0, 1)), 0.032, 0.03, 0.006, 1)
    elif shape == "vest":
        # R9 (2026-12-18, Crownmarch's future soldiers): a rigid vest round the chest (anchor "chest" = spine_03; both
        # torsos measured by torso_fit, the woman scaled by her torso length like the socket): one closed band whose top
        # edge dips under each arm (arm holes), front and back plates that fall straight from the chest / shoulder
        # blades (never back in under a bulge), thicker over the plates than at the sides (the arms hang there), shoulder
        # straps over the top. build: top (m below the collar line for the plates' top), side (m the arm holes dip below
        # that), bottom (m above the belt line), pad, plate / sides (thickness), n (points round); parts: pouches (three
        # magazine pouches low on the front), pack (a flat pouch high on the back), straps (shoulder straps), collar (a
        # raised rolled rim round the neck side of the top edge, power armour)
        F = torso_fit("spine_03"); land = F["land"]; Gf, Gb = F["front"], F["back"]
        ztop = land["collar"] - spec.get("top", -0.025); zside = ztop - spec.get("side", 0.13)
        zbot = land["belt"] + spec.get("bottom", 0.05)
        n = spec.get("n", 32); pad = spec.get("pad", 0.012); tp = spec.get("plate", 0.026); tsd = spec.get("sides", 0.012)
        zrng = range(int(math.floor(zbot * 100)) - 3, int(math.ceil(ztop * 100)) + 2)
        def zi_(z): return max(min(zrng), min(max(zrng), round(z * 100)))
        def widths(zi):
            xs = [abs(x) for x in range(-20, 21) if (x, zi) in Gf and (x, zi) in Gb and Gb[(x, zi)] - Gf[(x, zi)] > 0.06]
            return max(xs) / 100 if xs else None
        # the torso's half width: never wider than under the arm holes (higher up a T-posed arm joins the side)
        W = {zi: widths(zi) for zi in zrng}; wcap = max(w for zi, w in W.items() if w and zi <= round(zside * 100) - 3)
        def half_w(z):
            zs = [W.get(zi) for zi in range(round(z * 100) - 2, round(z * 100) + 3) if W.get(zi)]
            return min(wcap, max(zs)) if zs else wcap
        def inside(x, y, z):
            if abs(x) > half_w(z): return False
            xi = round(x * 100); zc = round(z * 100)
            fr = [Gf[(a, b)] for a in range(xi - 1, xi + 2) for b in range(zc - 2, zc + 3) if (a, b) in Gf]
            bk = [Gb[(a, b)] for a in range(xi - 1, xi + 2) for b in range(zc - 2, zc + 3) if (a, b) in Gb]
            return bool(fr) and bool(bk) and min(fr) <= y <= max(bk)
        yc = (Gf.get((0, zi_(zside)), -0.1) + Gb.get((0, zi_(zside)), 0.1)) / 2
        angs = [-math.pi / 2 + 2 * math.pi * i / n for i in range(n)]     # i = 0: the middle front
        def top_at(a):                       # the band's top edge: plate height front / back (flat across), dipping under the arms
            u = max(0.0, min(1.0, (abs(math.cos(a)) - 0.42) / 0.45)); k = u * u * (3 - 2 * u); return ztop * (1 - k) + zside * k
        hs = spec.get("rows", [0.0, 0.16, 0.33, 0.5, 0.66, 0.82, 1.0])
        rows = []
        for h in hs:
            row = []
            for a in angs:
                z = zbot + (top_at(a) - zbot) * h; d = Vector((math.cos(a), math.sin(a), 0)); r = 0.0; last = 0.04
                while r < 0.34:
                    p = Vector((0, yc, z)) + d * r
                    if inside(p.x, p.y, z): last = r
                    r += 0.003
                row.append([a, z, last])
            rows.append(row)
        # plates fall straight from the chest and the shoulder blades: from the top row down, never back in (y)
        pts = [[Vector((0, yc, z)) + Vector((math.cos(a), math.sin(a), 0)) * (r + pad) for a, z, r in row] for row in rows]
        for k in range(len(pts) - 2, -1, -1):
            for i, a in enumerate(angs):
                s_ = math.sin(a)
                if abs(s_) < 0.55: continue
                y_up = pts[k + 1][i].y
                if s_ < 0 and pts[k][i].y > y_up: pts[k][i].y = y_up
                if s_ > 0 and pts[k][i].y < y_up: pts[k][i].y = y_up
        # smooth outward only round each row (no dents between columns), twice
        for row in pts:
            for _ in range(2):
                rr = [(p - Vector((0, yc, p.z))).length for p in row]
                rr = [max(rr[i], (rr[i - 1] + rr[i] + rr[(i + 1) % n]) / 3) for i in range(n)]
                for p, a, r_ in zip(row, angs, rr): p.x = math.cos(a) * r_; p.y = yc + math.sin(a) * r_
        thick = lambda a: tsd + (tp - tsd) * abs(math.sin(a)) ** 2
        def out(row, k=1.0, dz=0.0):
            return [Vector((0, yc, p.z + dz)) + (Vector((p.x, p.y - yc, 0)).normalized() * ((Vector((p.x, p.y - yc, 0))).length + thick(a) * k)) for p, a in zip(row, angs)]
        outer = [out(r) for r in pts]
        # rounded top and bottom edges: a ring between the inner and the outer wall, 5 mm past the edge
        top_mid = out(pts[-1], 0.5, 0.005); bot_mid = out(pts[0], 0.5, -0.005)
        vs = loft(bm, [pts[0], bot_mid] + outer + [top_mid] + pts[::-1], cap0=False, cap1=False)   # ends where it started (merged below)
        if CLEAN:   # the outside one strip, the inside (with both rims) another (like thick_band)
            for r in (vs[2], vs[1 + len(outer)]):
                for i in range(n): seam(bm, r[i], r[(i + 1) % n])
        bmesh.ops.remove_doubles(bm, verts=[v for r in vs for v in r], dist=0.0002)
        def on_outer(h, a):
            """A point on the outer wall at height share h (0 bottom .. 1 top) and angle a (radians, -90° = front) + its normal."""
            k = min(len(hs) - 2, max(0, next((j for j in range(len(hs) - 1) if hs[j] <= h <= hs[j + 1]), len(hs) - 2)))
            u = (h - hs[k]) / max(1e-6, hs[k + 1] - hs[k]); i = round((a + math.pi / 2) / (2 * math.pi) * n) % n
            p = outer[k][i].lerp(outer[k + 1][i], u); nrm = Vector((p.x, p.y - yc, 0)).normalized()
            return p, nrm
        if "pouches" in parts:   # three magazine pouches side by side low on the front plate (+ their flaps)
            for da in spec.get("pouch_at", (-0.42, 0.0, 0.42)):
                p, nrm = on_outer(0.3, -math.pi / 2 + da)
                plate_on(bm, p, Vector((0, -1, 0)), Vector((0, 0, 1)), spec.get("pouch_w", 0.058), 0.1, 0.032, 2, sink=0.008)
                p2, _ = on_outer(0.48, -math.pi / 2 + da)
                plate_on(bm, p2 + Vector((0, -0.03, -0.004)), Vector((0, -1, 0)), Vector((0, 0, 1)), spec.get("pouch_w", 0.058) + 0.006, 0.028, 0.012, 1, sink=0.022)
        if "pack" in parts:      # a flat pouch high on the back plate (radio / water)
            p, nrm = on_outer(0.62, math.pi / 2)
            plate_on(bm, p, Vector((0, 1, 0)), Vector((0, 0, 1)), spec.get("pack_w", 0.11), 0.2, 0.045, 2, sink=0.01)   # (0.11: between the shoulder straps — at 0.17 a strap end lay on its face, stacked faces)
        if "straps" in parts or "collar" in parts:
            for sx in (1, -1):
                x = sx * spec.get("strap_x", 0.085); xi = round(x * 100)
                # the shoulder's top over this column: going up from the plates' top, the first height with no body (the
                # head higher up is wider than the neck, so the highest hit would be the head)
                # the head sits right on the shoulders (no gap at this column): stop where the body gets deeper again
                zi = round(ztop * 100); dep = lambda z_: Gb[(xi, z_)] - Gf[(xi, z_)]
                while (xi, zi + 1) in Gf and (xi, zi + 1) in Gb and zi < round(ztop * 100) + 12 and dep(zi + 1) <= dep(zi) + 0.004: zi += 1
                zsh = zi / 100; print("VEST shoulder top", xi, zsh, "plates' top", round(ztop, 3))
                fy = min([Gf[(xi, zi)] for zi in range(round(zsh * 100) - 6, round(zsh * 100) + 1) if (xi, zi) in Gf] or [yc - 0.1])
                by = max([Gb[(xi, zi)] for zi in range(round(zsh * 100) - 6, round(zsh * 100) + 1) if (xi, zi) in Gb] or [yc + 0.1])
                near_x = lambda sg: min((a for a in angs if math.sin(a) * sg > 0.3), key=lambda a: abs(outer[-1][angs.index(a)].x - x))
                # the ends go down INTO the plates through their top edge (middle of the wall, 1.2 cm under the rim): ended on
                # the plate's face, the strap lay along it for 12 cm (stacked faces)
                mid_ = lambda a: (lambda i: pts[-1][i].lerp(outer[-1][i], 0.5) - Vector((0, 0, 0.012)))(angs.index(a))
                pf, pb = mid_(near_x(-1)), mid_(near_x(1))
                sw = spec.get("strap_w", 0.05); st = spec.get("strap_t", 0.012)
                if "collar" in parts:   # power armour: a thick plate arching over the shoulder from the chest to the back plate
                    sw *= 1.6; st *= 1.8
                path = [Vector((x, pf.y, pf.z)), Vector((x, pf.y, ztop + 0.012)), Vector((x, fy - pad - st, zsh - 0.03)), Vector((x, (fy + by) / 2, zsh + pad + st * 0.8)),
                        Vector((x, by + pad + st, zsh - 0.03)), Vector((x, pb.y, ztop + 0.012)), Vector((x, pb.y, pb.z))]
                tube(bm, path, [sw / 2] * len(path), n=6, flat=(Vector((1, 0, 0)), st / sw * 2), cap1=True)
    elif shape == "bedroll":
        # R9 (2026-12-18): a rolled blanket worn over the left shoulder and across the body to the right hip (anchor
        # upper_back, the cape socket; shaped over both upper bodies with back_fit / fit_line like the capes' rolls), its two
        # ends tied together at the right hip. build: r (the roll's radius), ties (number of cord ties), drop (m the low
        # point sits under the waistline)
        F = back_fit(); ay = F["ay"]; r = spec.get("r", 0.04)
        zt, zl = 0.0, -0.5 - spec.get("drop", 0.0)          # high (over the shoulder, near the socket's height) and low point (hip)
        pts = []
        for i in range(33):
            ph = math.radians(200 + 320 * i / 32)            # from just past the right hip, over the left shoulder, back to it
            z = (zt + zl) / 2 + (zt - zl) / 2 * math.cos(ph)
            rx = 0.09 + 0.05 * (1 - math.cos(ph)) / 2; ry = 0.08
            pts.append(Vector((rx * math.cos(ph), ay + ry * math.sin(ph) - 0.06, z)))
        fit_line(pts, r + 0.008, passes=6)
        for _ in range(3):   # even spacing along the roll (push_out bunched points at the hip: pinched rings)
            L_ = [0.0]
            for a_, b_ in zip(pts, pts[1:]): L_.append(L_[-1] + (b_ - a_).length)
            new = []
            for k in range(len(pts)):
                s = L_[-1] * k / (len(pts) - 1); j = max(0, min(len(pts) - 2, next((q for q in range(len(pts) - 1) if L_[q + 1] >= s), len(pts) - 2)))
                u = (s - L_[j]) / max(1e-6, L_[j + 1] - L_[j]); new.append(pts[j].lerp(pts[j + 1], u))
            pts = fit_line(new, r + 0.008, passes=3)
        # a frame carried round the body (up = +Z: the loop never runs straight up or down), so no ring twists
        sweep(bm, pts, [r * (0.82 if k in (0, len(pts) - 1) else 1.0) for k in range(len(pts))], n=10, up=Vector((0, 0, 1)))
        for k in range(spec.get("ties", 3)):                 # cord ties round the roll
            j = round((k + 1) * (len(pts) - 1) / (spec.get("ties", 3) + 1)); c = pts[j]; t = (pts[j + 1] - pts[j - 1]).normalized()
            u = t.orthogonal().normalized(); w = t.cross(u)
            loft(bm, [[c + t * dz + (u * math.cos(2 * math.pi * q / 10) + w * math.sin(2 * math.pi * q / 10)) * (r + rr) for q in range(10)]
                      for dz, rr in ((-0.008, 0.001), (-0.004, 0.005), (0.004, 0.005), (0.008, 0.001))], cap0=False, cap1=False)
        # the two ends tied together: a cord from one end's middle to the other's, bowed out a little, with a knot on it
        a_, b_ = pts[0], pts[-1]; m_ = (a_ + b_) / 2; o_ = (m_ - Vector((0, ay - 0.06, m_.z))).normalized()
        cord = [a_ + (pts[1] - a_).normalized() * 0.012, m_ + o_ * (r * 0.5), b_ + (pts[-2] - b_).normalized() * 0.012]   # its ends 1.2 cm inside the roll
        cord = [cord[0].lerp(cord[1], 0.0), cord[0].lerp(cord[1], 0.5), cord[1], cord[1].lerp(cord[2], 0.5), cord[2]]
        tube(bm, cord, [0.007] * 5, n=6, cap1=True)
        s_ = bmesh.ops.create_icosphere(bm, subdivisions=1, radius=0.014)
        for v in s_["verts"]: v.co += m_ + o_ * (r * 0.5 + 0.004)
    elif shape == "glasses":
        # farm 2026-12-03: spectacles — two frame rings in front of the eyes (no glass: the eyes stay clear), a bridge over
        # the nose and two arms back over the ears. build.style: round | square | half (half-moon readers, lower on the
        # nose); build.r frame thickness. The eyes are the man's measured eyes (_EYES); the socket scales for the woman.
        H = head_fit(); eyes = _EYES["male"][0]
        ex = sum(abs(e.x) for e in eyes) / len(eyes); ez = sum(e.z for e in eyes) / len(eyes); ey = min(e.y for e in eyes)
        st = spec.get("style", "round"); fr = spec.get("r", 0.0032)
        def face_y(z, x=0.0):
            near = [p.y for p in H["pts"] if abs(p.x - x) < 0.012 and abs(p.z - z) < 0.01]
            return min(near) if near else H["y0"]
        lz = ez - (0.012 if st == "half" else 0.002); ly = min(ey - 0.016, face_y(lz, ex) - 0.008)
        def outline(cx):
            pts = []
            for i in range(24):
                a = 2 * math.pi * i / 24
                if st == "round": dx, dz = 0.021 * math.cos(a), 0.019 * math.sin(a)
                elif st == "square":
                    c_, s_ = math.cos(a), math.sin(a); k_ = 1 / max(abs(c_) / 0.025, abs(s_) / 0.018); dx, dz = c_ * k_, s_ * k_
                    rr = math.hypot(dx, dz); dx, dz = dx * (0.85 + 0.15 * (0.022 / max(rr, 1e-6))), dz * (0.85 + 0.15 * (0.022 / max(rr, 1e-6)))
                else: dx, dz = 0.022 * math.cos(a), (0.016 * math.sin(a) if math.sin(a) < 0 else 0.006 * math.sin(a))
                pts.append(Vector((cx + dx, ly - 0.004 * (dx / 0.022) ** 2 * (1 if cx * dx < 0 else 0), lz + dz)))
            return pts
        def loop(pts, r, n=6):
            rings = []
            for i, p in enumerate(pts):
                t = (pts[(i + 1) % len(pts)] - pts[i - 1]).normalized(); a_ = t.orthogonal().normalized(); b_ = t.cross(a_)
                if CLEAN:   # G21: the same turn all round the frame (t.orthogonal() flipped at the corners: twisted needles)
                    b_ = Vector((0, 1, 0)); b_ = (b_ - t * b_.dot(t)).normalized(); a_ = b_.cross(t).normalized()
                rings.append([p + a_ * r * math.cos(2 * math.pi * j / n) + b_ * r * math.sin(2 * math.pi * j / n) for j in range(n)])
            vs = [[bm.verts.new(q) for q in rg] for rg in rings]
            for i in range(len(vs)):
                A_, B_ = vs[i], vs[(i + 1) % len(vs)]
                for j in range(n): bm.faces.new((A_[j], A_[(j + 1) % n], B_[(j + 1) % n], B_[j]))
                if CLEAN: seam(bm, A_[0], B_[0])                 # G21: the frame ring unfolds as one strip
            if CLEAN:
                for j in range(n): seam(bm, vs[0][j], vs[0][(j + 1) % n])
        for sg in (1, -1):
            o_ = outline(sg * ex); loop(o_, fr)
            outer = max(o_, key=lambda q: sg * q.x)
            path = [outer, Vector((sg * (H["hx"] + 0.006), ly + 0.03, lz + 0.004))]
            for a, dz in ((-0.55, 0.004), (-0.2, 0.002), (0.15, -0.006), (0.45, -0.03)):
                hp = hug_point(H, a if sg > 0 else math.pi - a, lz + dz, 0.007)
                path.append(hp)
            path = [path[0]] + [q for q in path[1:] if sg * q.x > 0]
            path = [q for i, q in enumerate(path) if i == 0 or (q - path[i - 1]).length > 0.012]   # no short steps (slivers)
            sweep(bm, path, [fr * 0.9] * len(path), n=6)
        inner = [min(outline(ex), key=lambda q: q.x), max(outline(-ex), key=lambda q: q.x)]
        bz = lz + (0.004 if st != "half" else 0.0); by = min(ly - 0.002, face_y(bz) - 0.006)
        sweep(bm, [Vector((inner[1].x + fr * 0.5, ly, bz)), Vector((0, by - 0.003, bz + 0.004)), Vector((inner[0].x - fr * 0.5, ly, bz))], [fr * 0.8] * 3, n=6, caps=(False, False))   # open ends: no cap face inside the frame
    elif shape == "scarf":
        # farm 2026-12-03: a knitted scarf wrapped round the neck (anchor "chest" = spine_03, both torsos measured) with two
        # tails hanging down the front. build.thick wall, build.tails [[x, length], …]
        fit = torso_fit("spine_03"); cz = fit["land"]["collar"]
        def section(z):
            zi = round(z * 100); xs = [x for (x, zz) in fit["front"] if zz == zi]
            w = max(abs(x) for x in xs) / 100 if xs else 0.06
            f = fit["front"].get((0, zi), -0.06); b_ = fit["back"].get((0, zi), 0.06)
            return w, (f + b_) / 2, (b_ - f) / 2
        pad = spec.get("pad", 0.014); rings = []
        nw = min(0.062, section(cz + 0.11)[0])                     # the neck's half width (the shoulders widen below it)
        # O20 (2026-12-08): build.rings = the band's heights over the collar (default four turns 3.5-10.5 cm), build.grow = how
        # far the lowest one sits out on the shoulders (default 3 cm): a chain is one thin low band, a fur collar the default
        hs = spec.get("rings", (0.035, 0.06, 0.085, 0.105)); g0 = spec.get("grow", 0.03); nk = len(hs) - 1
        for k, dz in enumerate(hs):
            w, cy_, ry = section(cz + dz); grow = g0 * (nk - k) / max(1, nk)   # the lowest turn sits out on the shoulders
            rings.append([Vector((math.cos(a) * (nw + pad + grow), cy_ + math.sin(a) * (min(ry, 0.07) + pad + grow * 0.6), cz + dz)) for a in [-math.pi / 2 + 2 * math.pi * i / 20 for i in range(20)]])
        th = spec.get("thick", 0.02)
        cyc = sum(p.y for p in rings[0]) / len(rings[0])
        outer = [[Vector((0, cyc, p.z)) + (Vector((p.x, p.y - cyc, 0)).normalized() * ((Vector((p.x, p.y - cyc, 0))).length + th)) for p in r] for r in rings]
        loft(bm, [rings[0]] + outer + rings[::-1], cap0=False, cap1=False)
        for x, ln, wd in spec.get("tails", [[0.045, 0.3, 0.075], [0.085, 0.24, 0.07]]):
            z0 = cz + 0.04; ys = drape(fit, "front", x, z0, z0 - ln, pad + th + 0.004)
            path = [Vector((x, y, z)) for z, y in ys[::4] if y is not None]
            if len(path) < 3: continue
            tube(bm, path, [wd / 2] * len(path), n=6, flat=(Vector((1, 0, 0)), 0.22), cap1=True)   # wide across, thin front-to-back
    elif shape == "sallet":
        # armour pilot 2026-12-02: a sallet — a rounded steel bowl from the cheekbones in front to low on the nape behind,
        # its tail flaring out over the back of the neck, a low comb along the crown and a raised brow ridge over the eye
        # slit (painted). The face below the nose is open. Built on both heads (hug_ring, like the caps).
        H = head_fit(); top = H["top"]; cy = H["cy"]
        ez = min(_EYES[b_][0][i].z / (head_size(b_)[1] / 0.098) for b_ in ("male", "female") for i in (0, 1))
        fz = ez - spec.get("below_eyes", 0.05); bz = spec.get("tail_z", -0.075); n = 24
        def bottom(a):                                                    # the lower edge: front (sin -1) .. back (sin +1)
            u = (math.sin(a) + 1) / 2; return fz + (bz - fz) * u ** 1.25
        pad = spec.get("pad", 0.016)
        rows = []
        for t in (0.0, 0.12, 0.3, 0.5, 0.7, 0.86, 0.95):
            row = []
            for i in range(n):
                a = -math.pi / 2 + 2 * math.pi * i / n
                z = bottom(a) * (1 - t) + (top + pad) * t
                back = max(0.0, math.sin(a))
                flare = 0.055 * back ** 1.6 * max(0.0, 1 - t / 0.55) ** 2 + 0.01 * max(0.0, 1 - t / 0.25)
                p = hug_point(H, a, max(z, 0.02), pad + flare); p.z = z        # (over the crown hug_point rounds it off)
                row.append(p)
            rows.append(row)
        if CLEAN:   # G21: the crown closed with a grid of quads (was a fan of 24 thin triangles to one point); seams
            # down the middle front and back and over the crown -> two mirror-image halves (tb_relayout.py cuts the visor)
            vs_ = loft(bm, rows, cap0=False, cap1=False)
            ch = (top + pad + 0.012) - sum(p.z for p in rows[-1]) / n
            G = quad_cap(bm, vs_[-1], -math.pi / 2, lambda a_, b_: ch * (1 - a_ * a_) * (1 - b_ * b_))
            s4 = n // 4
            for v in range(s4): seam(bm, G[(s4 // 2, v)], G[(s4 // 2, v + 1)])
            for r in range(len(vs_) - 1): seam(bm, vs_[r][0], vs_[r + 1][0]); seam(bm, vs_[r][n // 2], vs_[r + 1][n // 2])
        else:
            loft(bm, rows, cap0=False, cap1=False)
            tp = bm.verts.new(Vector((0, cy + 0.006, top + pad + 0.012)))
            lastv = list(bm.verts)[-n - 1:-1]
            for i in range(n): bm.faces.new((lastv[i], lastv[(i + 1) % n], tp))
        # comb: a low ridge from the brow to the back of the crown
        path = [Vector((0, cy - 0.07, top - 0.02)), Vector((0, cy - 0.035, top + pad + 0.006)), Vector((0, cy + 0.02, top + pad + 0.016)),
                Vector((0, cy + 0.07, top + pad - 0.008))]
        if CLEAN:   # G21: the comb (a flat band) lay almost on the crown, faces 0.5 mm apart: now its middle runs 1.5 mm
            # above the shell (a ray down onto it) and it is a little taller, so it sinks 1-4 mm in and stands 4-7 mm out
            sh = BVHTree.FromBMesh(bm)
            for i_, p_ in enumerate(path):
                hit = sh.ray_cast(Vector((p_.x, p_.y, p_.z + 0.2)), Vector((0, 0, -1)), 0.5)
                if hit[0] is not None: path[i_] = hit[0] + Vector((0, 0, 0.0015))
        cv = tube(bm, path, [0.006, 0.012, 0.012, 0.006], n=6, flat=(Vector((1, 0, 0)), 0.45 if CLEAN else 0.3), cap1=True)
        if CLEAN: tube_seams(bm, cv)
        if "slit" in parts and CLEAN:
            # G21: the brow ridge's open edges sink 1.5 mm into the shell (they floated 4 mm off it: a see-through gap
            # and loose edges); the shell's real radius comes from a ray, not the head measure
            sh = BVHTree.FromBMesh(bm); rows = []
            for dz, out in ((-0.007, -0.0015), (0.0, 0.0075), (0.007, -0.0015)):
                row = []
                for i in range(13):
                    a = -math.pi / 2 + math.radians(-66 + 11 * i); z = ez + 0.022 + dz; d_ = Vector((math.cos(a), math.sin(a), 0))
                    o_ = Vector((0, cy, z)); hit = sh.ray_cast(o_, d_, 0.3)
                    rr = (hit[0] - o_).length if hit[0] is not None else (hug_r(H, a, z) or 0.09) + pad
                    row.append(o_ + d_ * (rr + out))
                rows.append(row)
            loft_open(bm, rows)
        elif "slit" in parts:   # a raised brow ridge across the front just above the eye slit
            rows = []
            for dz, out in ((-0.007, 0.0), (0.0, 0.009), (0.007, 0.0)):
                row = []
                for i in range(13):
                    a = -math.pi / 2 + math.radians(-66 + 11 * i); z = ez + 0.022 + dz
                    rr = (hug_r(H, a, z) or 0.09) + pad + 0.004 + out
                    row.append(Vector((math.cos(a) * rr, cy + math.sin(a) * rr, z)))
                rows.append(row)
            loft_open(bm, rows)
    elif shape == "mask":
        # armour pilot 2026-12-02: the outlaw's bandana + face mask. A cloth cap tied tight over the top of the head
        # (bandana: down to the brow, lower at the back) with a knot and two short tails at the back, and a kerchief over
        # the nose, mouth and chin (from below the eyes to under the chin, ear to ear) ending in a point on the throat.
        # The eyes stay clear (eye_check).
        H = head_fit(); top = H["top"]; brow = H["brow"]; cy = H["cy"]
        n = 18
        if "bandana" in parts:
            zb = lambda a: brow + 0.006 - 0.035 * (1 + math.sin(a))
            rings_ = [hug_ring(H, lambda a, t=t: zb(a) * (1 - t) + (top + 0.008) * t, n, 0.009 + 0.005 * t) for t in (0.0, 0.3, 0.55, 0.78, 0.9, 0.97)]
            bvs = loft(bm, rings_, cap0=False, cap1=False)
            if CLEAN: head_shell(bm, bvs)
            tip = bm.verts.new(Vector((0, cy + 0.012, top + 0.013)))   # 2026-12-03: was +0.02 (lead: "bandana top a bit tall")
            lastv = list(bm.verts)[-n - 1:-1]
            for i in range(n): bm.faces.new((lastv[i], lastv[(i + 1) % n], tip))
            kz = zb(math.pi / 2) + 0.025; kp = hug_point(H, math.pi / 2, kz, 0.012)
            c = bmesh.ops.create_icosphere(bm, subdivisions=1, radius=0.024)
            for v in c["verts"]: v.co = Vector((v.co.x * 1.2, v.co.y * 0.8, v.co.z)) + kp + Vector((0, 0.01, 0))
            for dx, ln in ((-0.018, 0.11), (0.02, 0.085)):
                b0 = kp + Vector((dx, 0.022, -0.008))
                path = [b0 + Vector((dx * 0.8 * s, 0.035 * s, -ln * s)) for s in (0, 0.4, 0.75, 1.0)]
                tube(bm, path, [0.016, 0.02, 0.018, 0.01], n=6, flat=(Vector((0, 1, 0)), 0.25), cap1=True)
        if "kerchief" in parts:
            # rows from just under the eyes to under the chin; the eyes' height comes from both faces (eye_check's eyes)
            ez = min(_EYES[b][0][i].z / (head_size(b)[1] / 0.098) for b in ("male", "female") for i in (0, 1))
            z_top = ez - spec.get("below_eyes", 0.022)
            zs = [z_top, z_top - 0.02, z_top - 0.045, z_top - 0.07, z_top - 0.095]
            span = 78; m = 13; rows = []
            for k, z in enumerate(zs):
                row = []
                for i in range(m):
                    a = -math.pi / 2 + math.radians(-span + 2 * span * i / (m - 1))
                    row.append(hug_point(H, a, z, 0.009 + 0.003 * k))
                rows.append(row)
            # the point hanging on the throat: the middle drops, the sides pull up under the jaw
            low = []
            for i, p in enumerate(rows[-1]):
                u = abs(i - (m - 1) / 2) / ((m - 1) / 2)
                low.append(Vector((p.x * (1 - 0.12 * (1 - u)), p.y - 0.004 * (1 - u), p.z - 0.06 * (1 - u) ** 1.3 - 0.006)))
            rows.append(low)
            loft_open(bm, rows)
    if shape in HEAD_SHAPES or shape == "shield": bmesh.ops.remove_doubles(bm, verts=list(bm.verts), dist=0.0003)
    me = bpy.data.meshes.new(pid); bm.normal_update(); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(pid, me); bpy.context.scene.collection.objects.link(o)
    if shape not in ("cape_wayfarer", "hair_ponytail", "held"):
        for p in me.polygons: p.use_smooth = shape in ("helm_bulwark", "helm_open", "cap", "hood", "hat_wizard", "pauldron_bulwark", "staff_oak", "sallet", "mask", "belt", "bracer", "gauntlet_cuff", "boot_cuff", "cape_mantle", "cape_split", "cape_hooded", "scarf", "vest", "bedroll")
    return o


def unwrap(o):
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.01)
    bpy.ops.object.mode_set(mode="OBJECT")
    # an open shell (hood, coif) has no inside to measure against, so "consistent" may point every face inward and the
    # bake then sees almost nothing (hood 2026-11-23: 18% of points seen). Face them away from the middle.
    me = o.data; c = sum((v.co for v in me.vertices), Vector()) / max(1, len(me.vertices))
    if sum((p.center - c).dot(p.normal) * p.area for p in me.polygons) < 0 and not PROPS[o.name].get("seeThrough"):
        me.flip_normals()
    # a cape is one sheet: its painted outside must face away from the back (+Y). Facing the body, the bake used the
    # inside painting everywhere and cut its strap notch out as a hole (both capes until 2026-11-23)
    shp = PROPS[o.name].get("build", {}).get("shape", o.name)
    if shp not in ("cape_mantle", "cape_split", "cape_hooded", "held", "bedroll") and PROPS[o.name]["place"]["anchor"] == "upper_back" and sum(p.normal.y * p.area for p in me.polygons) < 0:
        me.flip_normals()
    if shp in ("cape_mantle", "cape_split", "cape_hooded"):
        # the 2026-12-03 capes: every cloth face faces away from the neck's line (they wrap round the sides, so +Y alone
        # is not enough); the rigid pieces (collar, cowl, hood) are closed and keep the outward faces made above
        ay = back_fit()["ay"]; bm = bmesh.new(); bm.from_mesh(me); bm.normal_update()
        lay = bm.faces.layers.int.get("rigid")
        bad = [f for f in bm.faces if not (lay and f[lay]) and f.normal.dot(Vector((f.calc_center_median().x, f.calc_center_median().y - ay, 0))) < 0]
        if bad: bmesh.ops.reverse_faces(bm, faces=bad)
        bm.to_mesh(me); bm.free(); me.update()
    # tabard sheets: each panel / flap faces away from the body (front ones -Y, back ones +Y), face by face
    if PROPS[o.name]["place"]["anchor"] in ("belt", "chest") and shp not in ("scarf", "vest"):   # (R9: the vest is closed, like the scarf)
        bm = bmesh.new(); bm.from_mesh(me); bm.normal_update()
        bad = [f for f in bm.faces if f.normal.y * f.calc_center_median().y < 0]
        if bad: bmesh.ops.reverse_faces(bm, faces=bad)
        bm.to_mesh(me); bm.free(); me.update()


def views(pid, o):
    """Four orthographic clay views sized to the prop (same scale for all), for the Codex paint-over sheet."""
    cos = [o.matrix_world @ v.co for v in o.data.vertices]
    x0, x1 = min(c.x for c in cos), max(c.x for c in cos); y0, y1 = min(c.y for c in cos), max(c.y for c in cos)
    z0, z1 = min(c.z for c in cos), max(c.z for c in cos)
    H_PX = 1024
    ppm = min(H_PX * 0.86 / (z1 - z0), 1440 / (2 * (x1 - x0) + 2 * (y1 - y0) + 0.08))
    height = H_PX / ppm; cz = (z0 + z1) / 2
    W = {"front": x1 - x0, "back": x1 - x0, "left": y1 - y0, "right": y1 - y0}
    C = {"front": (x0 + x1) / 2, "back": (x0 + x1) / 2, "left": (y0 + y1) / 2, "right": (y0 + y1) / 2}
    me = o.data; me.materials.clear(); me.materials.append(P.flat_material("clay", (0.78, 0.76, 0.74, 1), 0.85))
    if PROPS[pid].get("seeThrough"):
        sd = o.modifiers.new("th", "SOLIDIFY"); sd.thickness = 0.004
    L.studio(bg=(0.62, 0.62, 0.62), sun=2.4)
    sc = bpy.context.scene; sc.render.film_transparent = True; sc.render.image_settings.color_mode = "RGBA"
    out = {}
    for v, wm in W.items():
        w = int(wm * ppm) + 24
        w += w % 2
        # move the camera's horizontal centre onto the prop's middle for this view
        camc = Vector((C[v], 0, cz)) if v in ("front", "back") else Vector((0, C[v], cz))
        p = P.ortho_views(os.path.join(BUILD, f"prop_{pid}_view"), (v,), height=height, size=(w, H_PX), centre_z=cz,
                          centre_xy=(camc.x, camc.y))
        out[v] = {"file": os.path.basename(p[v]), "w": w, "centre": C[v]}
    json.dump({"height_m": height, "h_px": H_PX, "centre_z": cz, "views": out, "bounds": {"x": [x0, x1], "y": [y0, y1], "z": [z0, z1]}},
              open(os.path.join(BUILD, f"prop_{pid}_views.json"), "w"), indent=1)
    for m in list(o.modifiers): o.modifiers.remove(m)


def head_poke(o):
    """Head points outside a head prop's shell, per body (the woman's head scaled the way her socket scales the prop):
    a point is through when a short ray toward the head's middle meets the prop and the ray outward does not."""
    bvh = BVHTree.FromPolygons([v.co.copy() for v in o.data.vertices], [tuple(p.vertices) for p in o.data.polygons])
    Pinv = place_matrix(PROPS[o.name], head_pivot(head_fit())).inverted(); R = Pinv.to_3x3()   # the prop's own seat
    res = {}
    for body in ("male", "female"):
        hb, hx, y0, y1, ztop, pts = head_size(body); k = hx / 0.098; mk = head_size("male")[1] / 0.098
        c = Vector((0, (y0 + y1) / 2 - hb.y, 0.07 * k))
        through, worst, tight, at = 0, 0.0, 0, None
        for p in pts:
            d = (p - c).normalized()
            q = Pinv @ (p / k)                                         # this body's head point in the prop's frame (socket scale = k)
            dq = (R @ d).normalized()
            out = bvh.ray_cast(q + dq * 1e-4, dq, 0.4)
            inn = bvh.ray_cast(q - dq * 1e-4, -dq, 0.035)
            if inn[0] is not None and out[0] is None:
                through += 1
                if inn[3] > worst: worst = inn[3]; at = [round(c_, 3) for c_ in q]
            elif out[0] is not None and out[3] < 0.004: tight += 1
        res[body] = {"through": through, "worst_mm": round(worst * 1000, 1), "tight": tight, "worst_at": at}
    return res


def head_checks(pid, o):
    """Both head checks for a head prop: build/prop_<id>_poke.json (head through it) + build/prop_<id>_eyes.json."""
    pk = head_poke(o); print("POKE", pid, pk)
    json.dump(pk, open(os.path.join(BUILD, f"prop_{pid}_poke.json"), "w"))
    ey = eye_check(o, PROPS[pid])
    print("EYES", pid, "closed helm" if ey["coversFace"] else "", {b: f'{ey[b]["blocked"]}/{ey[b]["rays"]} rays blocked' for b in ("male", "female")})
    json.dump(ey, open(os.path.join(BUILD, f"prop_{pid}_eyes.json"), "w"))
    return pk, ey


def split_rigid(o, name="rigid"):
    """Capes with rigid pieces (fur collar, cowl, lowered hood): their own node "rigid", which js/cloth.js leaves on
    the holder; the sheet keeps the prop's name and moves as cloth. Leaves every part selected for export.
    Pauldrons: the same with name="lames" (lame_skirt's faces: their own node, socketed on the upper arm)."""
    if name == "rigid" and o.data.attributes.get("lames") is not None: split_rigid(o, "lames")
    ra = o.data.attributes.get(name)
    if ra is not None:
        sel = [bool(d.value) for d in ra.data]
        if any(sel):
            for v in o.data.vertices: v.select = False
            for e in o.data.edges: e.select = False
            for p, v in zip(o.data.polygons, sel):
                p.select = v
                if v:
                    for vi in p.vertices: o.data.vertices[vi].select = True
            bpy.context.view_layer.objects.active = o
            bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.separate(type="SELECTED"); bpy.ops.object.mode_set(mode="OBJECT")
            for ob in [x for x in bpy.data.objects if x.type == "MESH" and x is not o and x.name not in ("rigid", "lames")]: ob.name = name; ob.data.name = name; ob.select_set(True)
        for ob in [x for x in bpy.data.objects if x.type == "MESH"]:
            if ob.data.attributes.get(name) is not None: ob.data.attributes.remove(ob.data.attributes[name])


if cmd == "build":
    pid = args[1]
    if PROPS[pid]["place"]["anchor"] in ("head", "head_back"):
        head_size("female"); head_size("male")                         # measure first: opening a body file wipes the scene
    if PROPS[pid]["place"]["anchor"] in ("belt", "chest"):
        torso_fit({"belt": "pelvis", "chest": "spine_03"}[PROPS[pid]["place"]["anchor"]])
    if PROPS[pid]["place"]["anchor"] in ("waist", "forearm", "shin"):
        limb_fit(PROPS[pid]["place"]["anchor"])                         # belts, bracers, cuffs: measured on both bodies
    if PROPS[pid]["place"]["anchor"] == "upper_back" and PROPS[pid].get("build", {}).get("shape") in ("cape_mantle", "cape_split", "cape_hooded", "bedroll"):
        back_fit()                                                     # the new capes: shaped over both upper bodies
    L.reset()
    o = build_mesh(pid)
    bpy.ops.object.select_all(action="DESELECT")
    for ob in list(bpy.data.objects):
        if ob is not o: bpy.data.objects.remove(ob)
    unwrap(o)
    print("RES", pid, "tris", sum(len(p.vertices) - 2 for p in o.data.polygons))
    if PROPS[pid]["place"]["anchor"] == "head":
        head_checks(pid, o)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(BUILD, f"prop_{pid}.blend"))
    views(pid, o)

elif cmd == "clay":
    # a plain grey stand-in model for a built prop (no painting yet): look at its fit on both bodies in the dressing
    # room before paying for paint. tb_prop.py -- clay <id …>; the bake overwrites it. (armour pilot 2026-12-02)
    for pid in args[1:]:
        bpy.ops.wm.open_mainfile(filepath=os.path.join(BUILD, f"prop_{pid}.blend"))
        o = bpy.data.objects[pid]; o.data.materials.clear(); o.data.materials.append(P.flat_material("clay", (0.72, 0.7, 0.68, 1), 0.85))
        bpy.ops.object.select_all(action="DESELECT"); o.select_set(True); split_rigid(o)
        bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, f"{pid}.glb"), use_selection=True)
        print("RES clay", pid)

elif cmd == "check":
    # the head checks again on the props as built (no rebuild, so the paintings stay valid): poke-through of either
    # head and eye clearance. tb_prop.py -- check [id …] (default: every head prop)
    ids = args[1:] or [k for k, v in PROPS.items() if v["place"]["anchor"] == "head"]
    head_size("female"); head_size("male")
    bad = []
    for pid in ids:
        bpy.ops.wm.open_mainfile(filepath=os.path.join(BUILD, f"prop_{pid}.blend"))
        pk, ey = head_checks(pid, bpy.data.objects[pid])
        if any(pk[b]["worst_mm"] > 5 for b in ("male", "female")) or (not ey["coversFace"] and any(ey[b]["blocked"] for b in ("male", "female"))):
            bad.append(pid)
    print("RES check", "all clear" if not bad else "PROBLEMS: " + ", ".join(bad))

elif cmd == "bake":
    import tb_project as TP
    pid = args[1]
    bpy.ops.wm.open_mainfile(filepath=os.path.join(BUILD, f"prop_{pid}.blend"))
    o = bpy.data.objects[pid]
    meta = json.load(open(os.path.join(BUILD, f"prop_{pid}_views.json")))
    pics = {k: os.path.join(BUILD, f"prop_{pid}_paint_{k}.png") for k in TP.VIEWS}
    # paint-sheet v2 (O8, 2026-12-05): a prop adopted from the zoomed, guided sheets (ref/prop_<id>/paint.v2.json, written
    # by tools/paint2.py adopt) bakes from build/v2/prop_<id>/ (views.json + paint_<view>.png; a view the gates left out is
    # not used). TB_V2=1 tries it without adopting, TB_V2=0 forces the old sheet.
    if os.environ.get("TB_V2") == "1" or (os.environ.get("TB_V2") != "0" and os.path.exists(os.path.join(L.TABARD, "ref", f"prop_{pid}", "paint.v2.json"))):
        meta = json.load(open(os.path.join(BUILD, "v2", f"prop_{pid}", "views.json")))
        pics = {k: os.path.join(BUILD, "v2", f"prop_{pid}", f"paint_{k}.png") for k in meta["views"]}
        pics = {k: p_ for k, p_ in pics.items() if os.path.exists(p_)}
        print("RES v2 views", len(pics))
    bvh = BVHTree.FromPolygons([o.matrix_world @ v.co for v in o.data.vertices], [tuple(p.vertices) for p in o.data.polygons])
    size = PROPS[pid].get("texture", 512)
    png = os.path.join(BUILD, f"prop_{pid}_tex.png")
    see = bool(PROPS[pid].get("seeThrough"))
    TP.project_bake(o, bvh, meta, pics, png, size,
                    alpha=see, spread=0.0, label=pid, sharp=PROPS[pid].get("bakeSharp", 12),
                    front_bias=PROPS[pid].get("bakeFront", 0.35 if PROPS[pid]["place"]["anchor"] == "head" else 0.0))   # G13: per-pixel view blend (tb_project.py)
    tone = PROPS[pid].get("tone")
    if tone:
        # cuff polish 2026-12-03: a boot / glove cuff must read as part of the boot or glove painted on the body, but
        # Codex paints the prop on its own and drifts (Highmoor's dark steel came out bright blue, Stonereach's tan
        # leather orange). tone = {match: <outfit>, box: <texture box>, k}: the prop's colours are moved toward that box in
        # the man's painting of that outfit (k = how far, 0..1).
        import numpy as np
        from PIL import Image
        REG = json.load(open(os.path.join(L.TABARD, "data", "regions.json")))["regions"]
        x0, y0, w, h = REG[tone["box"]]["rect"]
        body = np.asarray(Image.open(os.path.join(L.TABARD, "models", "male", tone["match"] + ".webp")).convert("RGB")).astype(np.float32)
        S_ = body.shape[0] / 1024; bx = body[int(y0 * S_):int((y0 + h) * S_), int(x0 * S_):int((x0 + w) * S_)].reshape(-1, 3)
        bx = bx[bx.sum(1) > 30]
        im = Image.open(png); has_a = im.mode == "RGBA"; a = np.asarray(im.convert("RGBA")).astype(np.float32)
        px = a[..., :3].reshape(-1, 3); px = px[(a[..., 3].reshape(-1) > 0) & (px.sum(1) > 30)]
        # colour transfer: each channel's mean and spread moved to the body box's (k of the way), so dark stays dark
        k_ = tone.get("k", 0.8); m0, s0 = px.mean(0), px.std(0) + 1; m1, s1 = bx.mean(0), bx.std(0) + 1
        if tone.get("plain"):
            # P3c (2026-12-04): Ironoak's greave tops still read lighter than the blackened legs: the whole-texture transfer
            # matched the MEAN, but bright bronze trim and the dark inside pulled it, leaving the outer steel mid grey. "plain":
            # only the prop's plain grey metal (low colour) is moved, by a gain, so its mean = the body box's grey metal's
            # (the bronze, even its dark shades, would warm it); the bronze trim and the brown leather inside keep their colours.
            def trim(q): mx = q.max(-1); return ((mx - q.min(-1)) / np.maximum(mx, 1) > 0.42) & (mx > 110)
            def grey(q): mx = q.max(-1); return (mx - q.min(-1)) / np.maximum(mx, 1) < 0.3
            pp = px[grey(px)]; bp = bx[grey(bx)]   # grey to grey: the body box's steel without its bronze
            gain = (bp.mean(0) + 1) / (pp.mean(0) + 1) * tone.get("light", 1.0)   # light: a flared rim catches more sun than the upright shin it meets — painted a step darker
            rgb = a[..., :3]; mx_ = rgb.max(-1); w_ = np.clip((0.4 - (mx_ - rgb.min(-1)) / np.maximum(mx_, 1)) / 0.15, 0, 1)[..., None] * k_   # soft edge
            a[..., :3] = np.clip(rgb * (1 - w_ + w_ * gain), 0, 255)
        else:
            moved = (a[..., :3] - m0) * (s1 / s0) + m1
            a[..., :3] = np.clip(a[..., :3] * (1 - k_) + moved * k_, 0, 255); gain = m1 / m0
        Image.fromarray(a.astype(np.uint8), "RGBA").convert("RGBA" if has_a else "RGB").save(png)
        bpy.data.images.load(png, check_existing=True).reload()
        print("RES tone", pid, "gain", [round(float(g), 2) for g in gain])
    # final material: the baked picture (alpha-cut when see-through), exported with the model
    for a_ in [a for a in o.data.attributes if a.name.startswith("w_") or a.name == "ppos"]: o.data.attributes.remove(a_)
    for c in list(o.data.color_attributes): o.data.color_attributes.remove(c)
    m = bpy.data.materials.new(pid); m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED"); b.inputs["Roughness"].default_value = 0.9
    t = m.node_tree.nodes.new("ShaderNodeTexImage"); t.image = bpy.data.images.load(png)
    m.node_tree.links.new(t.outputs["Color"], b.inputs["Base Color"])
    if see:
        m.node_tree.links.new(t.outputs["Alpha"], b.inputs["Alpha"])
        m.surface_render_method = "DITHERED"
        try: m.blend_method = "CLIP"
        except Exception: pass
    o.data.materials.clear(); o.data.materials.append(m)
    bpy.ops.object.select_all(action="DESELECT"); o.select_set(True)
    br = PROPS[pid].get("brand")
    if br:
        # banner-ready (capes 2026-12-03): the branded field (props.json brand: centre [x, z] and size [w, h] in metres on the
        # outside of the back) as a box in the prop's texture, for the coming banner painter -> models/props/brands.json
        cx, cz = br["centre"]; hw_, hh_ = br["size"][0] / 2, br["size"][1] / 2; uv = o.data.uv_layers.active.data; us, vs_ = [], []
        for p in o.data.polygons:
            c = p.center
            if abs(c.x - cx) <= hw_ and abs(c.z - cz) <= hh_ and p.normal.y > 0.3:
                for li in p.loop_indices: us.append(uv[li].uv.x); vs_.append(uv[li].uv.y)
        bf = os.path.join(OUT, "brands.json"); allb = json.load(open(bf)) if os.path.exists(bf) else {}
        allb[pid] = {**br, "uv": [round(min(us), 4), round(min(vs_), 4), round(max(us), 4), round(max(vs_), 4)] if us else None, "faces": len(us) // 4,
                     "_doc": "uv: [u0, v0, u1, v1] of the field's faces in this prop's texture (v up, Blender); centre/size: metres on the prop (x across, z up)"}
        json.dump(dict(sorted(allb.items())), open(bf, "w"), indent=1); print("RES brand", pid, allb[pid]["uv"], allb[pid]["faces"], "faces")
    split_rigid(o)
    if PROPS[pid]["place"]["anchor"] == "belt":
        # tabard flaps: one node per flap ('front', 'back'), so an item can wear only the front one and js/tabard.js
        # swings each about its own top edge
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.mesh.separate(type="LOOSE"); bpy.ops.object.mode_set(mode="OBJECT")
        for ob in [x for x in bpy.data.objects if x.type == "MESH"]:
            cy = sum(v.co.y for v in ob.data.vertices) / len(ob.data.vertices)
            ob.name = "front" if cy < 0 else "back"; ob.select_set(True)
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, f"{pid}.glb"), use_selection=True, export_image_format="WEBP",
                              export_image_quality=85)
    print("RES exported", pid)

elif cmd == "sockets":
    # Where each prop sits on each body at rest, as a matrix in its bone's own space (what three.js parents it to).
    res = {}; male_torso = None; pivot = None
    # bands (belts, bracers, cuffs — armour pilot 2026-12-02): measured once up front (limb_fit opens the body files)
    fits = {k: limb_fit(k) for k in {p["place"]["anchor"] for p in PROPS.values()} if k in ("waist", "forearm", "shin")}
    for body in ("male", "female"):
        bpy.ops.wm.open_mainfile(filepath=L.final_blend(body))
        arm = next(x for x in bpy.data.objects if x.type == "ARMATURE"); bodyo = bpy.data.objects["Body"]
        AW = arm.matrix_world
        B = {b.name: b for b in arm.data.bones}
        hw = lambda n: AW @ B[n].head_local
        tw = lambda n: AW @ B[n].tail_local
        nz = hw("neck_01").z
        hv = [bodyo.matrix_world @ v.co for v in bodyo.data.vertices if (bodyo.matrix_world @ v.co).z > nz + 0.03]
        head_scale = max(abs(v.x) for v in hv)                      # compared with the male's below
        res[body] = {"_head_halfwidth": head_scale}
        if pivot is None:   # the man's head middle in prop space (place.turn swings head props about it; see place_matrix)
            hbm = hw("Head"); pivot = Vector((0, (min(v.y for v in hv) + max(v.y for v in hv)) / 2 - hbm.y, 0.5 * (max(v.z for v in hv) - hbm.z)))
        torso = hw("neck_01").z - hw("pelvis").z; male_torso = male_torso or torso   # tabards: scaled by torso length

        def M(loc, xcol, ycol, zcol, s=1.0):
            m = Matrix((xcol, ycol, zcol)).transposed().to_4x4()
            for i in range(3):
                for j in range(3): m[i][j] *= s
            m.translation = loc
            return m

        def bone_space(bone, world):
            return (AW @ B[bone].matrix_local).inverted() @ world

        def mlist(m): return [m[r][c] for c in range(4) for r in range(4)]    # column-major, like three.js

        # G5 (owner 2026-12-03: handles ran beside the fist): every grip moved square to its handle by data/grip-fit.json
        # (tests/qa-grip.mjs --fit: the mean offset from the handle line to the middle of the closed fist, per body and hand)
        GF = json.load(open(os.path.join(L.TABARD, "data", "grip-fit.json"))) if os.path.exists(os.path.join(L.TABARD, "data", "grip-fit.json")) else {}
        gfix = lambda sd: Matrix.Translation(Vector((*GF.get(body, {}).get(sd, [0, 0]), 0)))
        hand_dir = (tw("hand_r") - hw("hand_r")).normalized()
        palm = hw("hand_r") + hand_dir * 0.075 + Vector((0, 0, -0.03))
        fa_dir = (tw("lowerarm_l") - hw("lowerarm_l")).normalized()
        # 0.105 m out + 0.05 toward the hand (was 0.065 / 0 until 2026-12-03): the top of every shield went through big pauldrons
        # (Highmoor) with the arm hanging — a dark crescent across the shield face and its banner
        fore = hw("lowerarm_l").lerp(tw("lowerarm_l"), 0.5) + Vector((0, 0, SHIELD_OUT)) + fa_dir * SHIELD_SLIDE
        # the back's farthest point over the whole upper back (shoulder blades included): measuring one band at the
        # chest let the shoulder blades come through both capes while walking (2026-11-23 QA close-ups)
        chest_back = max(v.y for v in (bodyo.matrix_world @ v.co for v in bodyo.data.vertices) if hw("spine_02").z < v.z < hw("neck_01").z and abs(v.x) < 0.16) + 0.02   # + room for the shoulder blades moving with the arms
        for pid, pr in PROPS.items():
            a = pr["place"]["anchor"]; socks = []
            if a == "palm_r":
                # weapon: up the prop (+Z) leaves the fist on the thumb side (forward at rest), tilted back up the arm
                # by `tilt` degrees, so with the arm hanging the blade or staff stands up at an angle instead of
                # pointing level at the ground ahead (rest "back up the arm" = up once the arm hangs)
                tl = math.radians(pr["place"].get("tilt", 40))
                z = (Vector((0, -1, 0)) * math.cos(tl) + (-hand_dir) * math.sin(tl)).normalized()
                y = (Vector((0, 0, 1)) - z * z.z).normalized(); x = y.cross(z)
                socks.append(("hand_r", M(palm, tuple(x), tuple(y), tuple(z)) @ gfix("r")))
            elif a == "forearm_l":  # shield on the back of the left forearm, face outward (+Z at rest), top toward the elbow
                socks.append(("lowerarm_l", M(fore, (0, 1, 0), (0, 0, -1), (-fa_dir.x, -fa_dir.y, -fa_dir.z))))
            elif a == "head":
                s = head_scale / 0.098
                socks.append(("Head", M(hw("Head"), (1, 0, 0), (0, 1, 0), (0, 0, 1), s) @ place_matrix(pr, pivot)))
            elif a in ("belt", "chest"):   # tabard flaps on the pelvis, the full tabard's panels on the chest
                bn = "pelvis" if a == "belt" else "spine_03"
                socks.append((bn, M(hw(bn), (1, 0, 0), (0, 1, 0), (0, 0, 1), torso / male_torso)))
            elif a == "shoulder":
                for sd, sg in (("_l", 1), ("_r", -1)):
                    loc = hw("upperarm" + sd) + Vector((0.0, 0.0, 0.035))
                    s = 1.0 if body == "male" else 0.88
                    m = M(loc, (sg, 0, 0), (0, 1, 0), (0, 0, 1), s)       # the right one is the left one mirrored
                    socks.append(("clavicle" + sd, m @ seat_matrix(pr, body)))
                    # the lames (node "lames", lame_skirt) ride the upper arm bone: they swing with the arm and slide under
                    # the dome instead of the arm coming through them (2026-12-03); same place at rest
                    if {"lames", "tiers"} & set(pr.get("build", {}).get("parts", DEFAULT_PARTS.get(pr.get("build", {}).get("shape", pid), []))):
                        # where: the pad's holder in the upper arm's frame measured in the idle clip (tests/arm-fit.mjs
                        # sockets), so at idle the lames hang exactly as built over the measured arm; this pad's own seat
                        # instead of the one measured with
                        AF = json.load(open(os.path.join(L.TABARD, "data", "arm-fit.json")))
                        Dm = Matrix([[AF["sockets"][body][sd[1]][c * 4 + r] for c in range(4)] for r in range(4)])
                        Dm = Dm @ seat_matrix({"place": {"seat": AF["seat"]}}).inverted() @ seat_matrix(pr, body)
                        # follow: js/tabard.js rideAll puts them part way between this place on the upper arm and the
                        # same place fixed to the shoulder (from) — fixed to the arm they left the dome in a swing, fixed
                        # to the shoulder the arm came through them (place.lamesFollow, default 0.75: at 0.5 the raised arm in the attack still came through them, 23% vs 8%)
                        socks.append(("upperarm" + sd, Dm, "lames", True, {"follow": pr["place"].get("lamesFollow", 0.75),
                                      "from": {"bone": "clavicle" + sd, "matrix": [round(x, 5) for x in mlist(bone_space("clavicle" + sd, m @ seat_matrix(pr, body)))]}}))
            elif a in ("waist", "forearm", "shin"):
                # a band round the hips / a forearm / a shin: the frame limb_fit measured in (limb_frame), scaled per body
                # sideways by its radius scale and along the bone by its length ratio; the right side is mirrored
                sr, sl = fits[a]["scale"][body][:2]; sy_ = fits[a]["scale"][body][2] if len(fits[a]["scale"][body]) > 2 else sr   # waist: across / front-to-back (G6)
                for side in (("c",) if a == "waist" else ("l", "r")):
                    org, x, y, z, _ = limb_frame(arm, B, a, side)
                    m = Matrix((x * sr, y * sy_, z * sl)).transposed().to_4x4(); m.translation = org
                    socks.append(("pelvis" if a == "waist" else f"{LIMB_BONES[a][0]}_{side}", m))
            elif a == "head_back":   # ponytail tie: the back of the skull, a little above ear height
                hb = hw("Head"); back_y = max(v.y for v in hv)
                socks.append(("Head", M(Vector((0, back_y - 0.01, hb.z + 0.09)), (1, 0, 0), (0, 1, 0), (0, 0, 1), head_scale / 0.098)))
            elif a == "upper_back":
                loc = Vector((0, chest_back + 0.025, hw("neck_01").z - 0.01))
                socks.append(("spine_03", M(loc, (1, 0, 0), (0, 1, 0), (0, 0, 1), 1.0 if body == "male" else 0.93)))
            res[body][pid] = [{"bone": sk[0], "matrix": [round(x, 5) for x in mlist(sk[1] if len(sk) > 3 else bone_space(sk[0], sk[1]))], **({"node": sk[2]} if len(sk) > 2 else {}), **(sk[4] if len(sk) > 4 else {})} for sk in socks]
        # grips for the fal.ai weapons (avatar-3d/fal, models/final/props/*.glb, their catalog's `grip`): the SAME rule
        # as avatar-3d/fal/tools/blender/sockets.py (read, not imported — Helper A owns it): palm a little down the hand
        # toward the middle finger, prop +Z out of the fist forward, tilted back up the arm (18° right / 40° left); shield on the back of
        # the left forearm; everything scaled by body height / 1.8 m. Same skeleton, so any fal weapon fits.
        zs = [(bodyo.matrix_world @ v.co).z for v in bodyo.data.vertices]; k = (max(zs) - min(zs)) / 1.8
        grips = {"_scale": round(k, 4)}
        for side in ("r", "l"):
            hd = (hw(f"middle_01_{side}") - hw(f"hand_{side}")).normalized()
            # tilt: 18° in the right hand, like Tabard's own sword (fal's 40° laid maces and axes along the forearm in
            # the ready / attack poses — 2026-11-23 close-ups); the bow in the left hand keeps fal's 40°
            pp = hw(f"hand_{side}") + hd * 0.075 * k + Vector((0, 0, -0.03 * k)); t40 = math.radians(18 if side == "r" else 40)
            z = (Vector((0, -1, 0)) * math.cos(t40) + (-hd) * math.sin(t40)).normalized()
            y = (Vector((0, 0, 1)) - z * z.z).normalized(); x = y.cross(z)
            grips["palm_" + side] = [{"bone": f"hand_{side}", "matrix": [round(v_, 5) for v_ in mlist(bone_space(f"hand_{side}", M(pp, tuple(x), tuple(y), tuple(z), k) @ gfix(side)))]}]
            if side == "r":
                # pole_r: staffs, spears and two-handers — the shaft straight through the fist at a right angle to the
                # forearm (tilt 0). At 18° (or the old staff's 65°) a long shaft lay along the upper arm (owner
                # 2026-11-23). js/tabard.js bends the elbow forward while such a weapon is held, so it stands up.
                z = Vector((0, -1, 0)); y = (Vector((0, 0, 1)) - z * z.z).normalized(); x = y.cross(z)
                grips["pole_r"] = [{"bone": "hand_r", "matrix": [round(v_, 5) for v_ in mlist(bone_space("hand_r", M(pp, tuple(x), tuple(y), tuple(z), k) @ gfix("r")))]}]
        la, ha = hw("lowerarm_l"), hw("hand_l"); fd = (ha - la).normalized()
        fo = la.lerp(ha, 0.5) + Vector((0, 0, SHIELD_OUT * k)) + fd * SHIELD_SLIDE * k
        grips["forearm_l"] = [{"bone": "lowerarm_l", "matrix": [round(v_, 5) for v_ in mlist(bone_space("lowerarm_l", M(fo, (0, 1, 0), (0, 0, -1), tuple(-fd), k)))]}]
        res[body]["_grips"] = grips
        # held items (fal rebuild 2026-12-03): exactly the fal grip they replace (place.grip; palm_r / palm_l / forearm_l, or
        # pole_r for staffs and spears), so the catalog can point at the new model with nothing else changed
        # place.seat on a held item (lanterns, the Open Codex — 2026-12-03): the same rigid move on top of the grip, in the
        # item's own frame (y = away from the body with the arm hanging; pitch tips the item's top away from the thigh)
        unlist = lambda l: Matrix([[l[c * 4 + r] for c in range(4)] for r in range(4)])
        for pid, pr in PROPS.items():
            if pr["place"]["anchor"] != "grip": continue
            g = grips[pr["place"]["grip"]]
            res[body][pid] = [{"bone": x["bone"], "matrix": [round(v_, 5) for v_ in mlist(unlist(x["matrix"]) @ seat_matrix(pr))]} for x in g] if pr["place"].get("seat") else g
    json.dump(res, open(os.path.join(OUT, "sockets.json"), "w"), indent=1)
    print("RES sockets", list(res["male"]))
