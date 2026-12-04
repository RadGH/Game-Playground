"""Tabard art review kit: one ready Blender scene — a body wearing a set, props on their bones, the idle clip.

Run by tools/review-kit.mjs (headless, locked):  blender -b --factory-startup --python tb_review_scene.py -- <job.json>
job: { stage, body, out, props: [prop ids], items: [item ids], painting: <kit path of the body painting>, sockets,
       anims, itemsJson, propsJson, regions, clip }

Placement is the runtime's own (js/tabard.js): a prop's world = bone world · socket matrix · (+90° about X, the file's
Y-up undone) · its file. Worked in glTF space from the .glb node transforms, so it does not depend on how Blender's
importer turns the bones: object.matrix_world = C · W_bone · S · Rz(turn) · scale · M_imported, C = glTF → Blender.
The clip is set the same way: each bone's posed glTF world turned into Blender pose matrices with the per-bone
correction the importer used (bone.matrix_local vs C · W_rest).
"""
import bpy, json, math, os, struct, sys
from mathutils import Matrix, Quaternion, Vector

job = json.load(open(sys.argv[sys.argv.index("--") + 1]))
STAGE = job["stage"]
C = Matrix.Rotation(math.radians(90), 4, "X")      # glTF (Y up) → Blender (Z up)


# ---------------------------------------------------------------- glTF reading (no three.js here)
def read_glb(path):
    b = open(path, "rb").read()
    jl = struct.unpack_from("<I", b, 12)[0]
    J = json.loads(b[20:20 + jl])
    p = 20 + jl; binb = b""
    if p + 8 <= len(b):
        bl = struct.unpack_from("<I", b, p)[0]; binb = b[p + 8:p + 8 + bl]
    return J, binb

def accessor(J, binb, ai):
    a = J["accessors"][ai]; bv = J["bufferViews"][a["bufferView"]]
    n = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}[a["type"]]
    fmt = {5126: "f", 5123: "H", 5125: "I", 5121: "B"}[a["componentType"]]
    cs = struct.calcsize(fmt); stride = bv.get("byteStride", n * cs)
    base = bv.get("byteOffset", 0) + a.get("byteOffset", 0)
    return [struct.unpack_from("<" + fmt * n, binb, base + i * stride) for i in range(a["count"])]

def trs(n):
    if "matrix" in n:
        m = n["matrix"]; return Matrix([[m[c * 4 + r] for c in range(4)] for r in range(4)])
    t = Vector(n.get("translation", (0, 0, 0))); q = n.get("rotation", (0, 0, 0, 1)); s = n.get("scale", (1, 1, 1))
    return Matrix.Translation(t) @ Quaternion((q[3], q[0], q[1], q[2])).to_matrix().to_4x4() @ Matrix.Diagonal((*s, 1))

def worlds(J, local=None):
    """node index → world matrix in glTF space (local(i) overrides a node's own transform)."""
    parent = {}
    for i, n in enumerate(J["nodes"]):
        for c in n.get("children", []): parent[c] = i
    W = {}
    def w(i):
        if i in W: return W[i]
        m = (local(i) if local else None) or trs(J["nodes"][i])
        W[i] = (w(parent[i]) @ m) if i in parent else m
        return W[i]
    for i in range(len(J["nodes"])): w(i)
    return W, parent


# ---------------------------------------------------------------- the body
bpy.ops.wm.read_factory_settings(use_empty=True)
body_glb = os.path.join(STAGE, "bodies", job["body"] + ".glb")
bpy.ops.import_scene.gltf(filepath=body_glb, import_pack_images=False)
arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
arm.name = "Tabard_" + job["body"]
J, BIN = read_glb(body_glb)
names = {i: n.get("name") for i, n in enumerate(J["nodes"])}
by_name = {v: k for k, v in names.items()}
W_rest, PARENT = worlds(J)

items = json.load(open(job["itemsJson"], encoding="utf8"))["items"]
geo_on = set(); geo_off = set()
for iid in job["items"]:
    it = items.get(iid, {}); geo_on.update(it.get("geosets", [])); geo_off.update(it.get("hides", []))

img_cache = {}
def kit_image(kp):
    if kp in img_cache: return img_cache[kp]
    im = bpy.data.images.load(os.path.join(STAGE, kp)); im.filepath = "//" + kp; im.name = os.path.basename(kp)
    img_cache[kp] = im; return im

def paint_material(name, image, alpha=False):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; bsdf = nt.nodes.get("Principled BSDF")
    tx = nt.nodes.new("ShaderNodeTexImage"); tx.image = image; tx.location = (-400, 200); tx.interpolation = "Linear"
    nt.links.new(tx.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = 0.9
    if "Specular IOR Level" in bsdf.inputs: bsdf.inputs["Specular IOR Level"].default_value = 0.1
    if alpha:
        nt.links.new(tx.outputs["Alpha"], bsdf.inputs["Alpha"])
        try: m.blend_method = "CLIP"
        except Exception: pass
    return m

body_mat = paint_material("body_painting", kit_image(job["painting"]))
for o in list(arm.children):
    if o.type != "MESH": continue
    nm = o.name
    # game-only helpers are left out (not hidden) so the file stays small and opens in old Blender too (2026-12-03):
    # the face layer (eyes drawn by the game) and the body geosets this outfit does not show
    if nm.startswith("face_layer"):
        bpy.data.objects.remove(o, do_unlink=True); continue
    if nm.startswith("geo_"):
        g = nm[4:].split(".")[0]
        if g not in geo_on or g in geo_off: bpy.data.objects.remove(o, do_unlink=True); continue
    o.data.materials.clear(); o.data.materials.append(body_mat)

# ---------------------------------------------------------------- props on their bones (rest pose)
sockets = json.load(open(job["sockets"]))[job["body"]]
props = json.load(open(job["propsJson"], encoding="utf8"))["props"]
A = arm.matrix_world.copy()
bpy.context.view_layer.update()
placed = 0
item_of = {}
for iid in job["items"]:
    for p in ([items[iid]["attach"]] if isinstance(items[iid].get("attach"), str) else items[iid].get("attach", [])): item_of[p] = iid

for pid in job["props"]:
    socks = sockets.get(pid)
    if not socks: print("RES no socket", pid); continue
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(STAGE, "props", pid + ".glb"), import_pack_images=False)
    new = [o for o in bpy.data.objects if o not in before]
    tops = [o for o in new if o.parent is None]
    # the kit's PNG is the painting (relative path): every picture node points at the kit file by the .glb's own
    # image list (the importer's image can come back empty when two nodes share a material — the pauldrons + lames)
    PJ, _ = read_glb(os.path.join(STAGE, "props", pid + ".glb"))
    uris = [im.get("uri") for im in PJ.get("images", []) if im.get("uri")]
    for o in new:
        for slot in getattr(o, "material_slots", []):
            m = slot.material
            if not m or not m.use_nodes: continue
            for nd in m.node_tree.nodes:
                if nd.type != "TEX_IMAGE": continue
                old = nd.image
                pick = next((u for u in uris if old and os.path.splitext(u)[0] in old.name), uris[0] if uris else None)
                if pick:
                    nd.image = kit_image("props/" + pick)
                    if old and old.users == 0: bpy.data.images.remove(old)
    M_imp = {o: o.matrix_world.copy() for o in tops}
    it = items.get(item_of.get(pid, ""), {})
    sc = props.get(pid, {}).get("place", {}).get("scale")
    turn = math.radians(it.get("turn", 0) or 0)
    theirs = [s["node"] for s in socks if s.get("node")]
    for k, s in enumerate(socks):
        bone = s["bone"]
        if bone not in by_name or bone not in arm.data.bones: continue
        S = Matrix([[s["matrix"][c * 4 + r] for c in range(4)] for r in range(4)])
        base = C @ W_rest[by_name[bone]] @ S @ Matrix.Rotation(turn, 4, "Z") @ (Matrix.Scale(sc, 4) if sc else Matrix.Identity(4))
        for o in tops:
            own = s.get("node")
            # a socket that names one node carries only that node; the others leave the named nodes out
            keep = (o.name.split(".")[0] == own) if own else (o.name.split(".")[0] not in theirs)
            if not keep and len(tops) > 1: continue
            ob = o if k == 0 else o.copy()
            if ob is not o: bpy.context.scene.collection.objects.link(ob)
            ob.name = f"{pid}@{bone}"
            ob.parent = arm; ob.parent_type = "BONE"; ob.parent_bone = bone
            bpy.context.view_layer.update()
            ob.matrix_world = base @ M_imp[o]
            placed += 1
    # first socket's objects not used by any socket (a named-node split where socket 0 named another node)
    for o in tops:
        if o.parent is None: bpy.data.objects.remove(o, do_unlink=True)
print("RES placed", placed, "pieces for", len(job["props"]), "props")

# ---------------------------------------------------------------- the idle clip (js/tabard.js: rotations + pelvis offset)
AJ, ABIN = read_glb(job["anims"])
clip = next(a for a in AJ["animations"] if a["name"] == job["clip"])
anames = {i: n.get("name") for i, n in enumerate(AJ["nodes"])}
pel_anim_rest = Vector(next(n for n in AJ["nodes"] if n.get("name") == "pelvis").get("translation", (0, 0, 0)))
tracks = {}
for ch in clip["channels"]:
    nm = anames[ch["target"]["node"]]; path = ch["target"]["path"]
    if path == "rotation" or (path == "translation" and nm == "pelvis"):
        smp = clip["samplers"][ch["sampler"]]
        tracks[(nm, path)] = ([t[0] for t in accessor(AJ, ABIN, smp["input"])], accessor(AJ, ABIN, smp["output"]))
dur = max(ts[-1] for ts, _ in tracks.values())
FPS = 30; nframes = int(round(dur * FPS))

def sample(key, t):
    ts, vs = tracks[key]
    if t <= ts[0]: return vs[0]
    for i in range(1, len(ts)):
        if t <= ts[i]:
            f = (t - ts[i - 1]) / max(1e-9, ts[i] - ts[i - 1])
            if key[1] == "rotation":
                a = Quaternion((vs[i - 1][3], *vs[i - 1][:3])); b = Quaternion((vs[i][3], *vs[i][:3]))
                q = a.slerp(b, f); return (q.x, q.y, q.z, q.w)
            return tuple(vs[i - 1][k] * (1 - f) + vs[i][k] * f for k in range(3))
    return vs[-1]

pel_rest = Vector(J["nodes"][by_name["pelvis"]].get("translation", (0, 0, 0)))
Ainv = A.inverted()
bones = [b for b in arm.data.bones]
corr = {b.name: (Ainv @ C @ W_rest[by_name[b.name]]).inverted() @ b.matrix_local for b in bones if b.name in by_name}
act = bpy.data.actions.new(job["clip"] + "_" + job["body"])
arm.animation_data_create(); arm.animation_data.action = act
for pb in arm.pose.bones: pb.rotation_mode = "QUATERNION"
STEP = 3                                           # a key every 3rd frame (the file stays small; Blender eases between)
frames = list(range(0, nframes + 1, STEP)) + ([nframes] if nframes % STEP else [])
keys = {}                                          # bone → [(frame, rot, loc)]
for f in frames:
    t = min(dur, f / FPS)
    def local(i):
        n = J["nodes"][i]; nm = n.get("name")
        if (nm, "rotation") not in tracks and not (nm == "pelvis" and ("pelvis", "translation") in tracks): return None
        tr = Vector(n.get("translation", (0, 0, 0))); q = n.get("rotation", (0, 0, 0, 1)); s = n.get("scale", (1, 1, 1))
        if (nm, "rotation") in tracks: q = sample((nm, "rotation"), t)
        if nm == "pelvis" and ("pelvis", "translation") in tracks: tr = pel_rest + (Vector(sample(("pelvis", "translation"), t)) - pel_anim_rest)
        return Matrix.Translation(tr) @ Quaternion((q[3], q[0], q[1], q[2])).to_matrix().to_4x4() @ Matrix.Diagonal((*s, 1))
    Wp, _ = worlds(J, local)
    pose = {b.name: Ainv @ C @ Wp[by_name[b.name]] @ corr[b.name] for b in bones if b.name in corr}
    for b in bones:
        if b.name not in pose: continue
        if b.parent and b.parent.name in pose:
            ref = pose[b.parent.name] @ b.parent.matrix_local.inverted() @ b.matrix_local
        else:
            ref = b.matrix_local
        basis = ref.inverted() @ pose[b.name]
        pb = arm.pose.bones[b.name]
        loc, rot, scl = basis.decompose()
        keys.setdefault(b.name, []).append((f + 1, rot, loc))
# bones that hardly move in the clip get one key (the kit must fit in 5 MB)
for name, ks in keys.items():
    pb = arm.pose.bones[name]
    moving = any(ks[0][1].rotation_difference(k[1]).angle > math.radians(0.4) for k in ks) or name == "pelvis"
    for fr, rot, loc in (ks if moving else ks[:1]):
        if pb.rotation_quaternion.dot(rot) < 0: rot = -rot
        pb.rotation_quaternion = rot; pb.keyframe_insert("rotation_quaternion", frame=fr)
        if name == "pelvis": pb.location = loc; pb.keyframe_insert("location", frame=fr)
print("RES keyed", sum(1 for n, ks in keys.items() if any(ks[0][1].rotation_difference(k[1]).angle > math.radians(0.4) for k in ks)), "moving bones of", len(keys))
sc_ = bpy.context.scene
sc_.render.fps = FPS; sc_.frame_start = 1; sc_.frame_end = nframes + 1; sc_.frame_set(1)
print("RES clip", job["clip"], nframes + 1, "frames")

# ---------------------------------------------------------------- light, camera, look
bpy.ops.object.light_add(type="SUN", location=(2, -3, 4)); sun = bpy.context.object; sun.data.energy = 3.0
sun.rotation_euler = (math.radians(50), 0, math.radians(30))
bpy.ops.object.camera_add(location=(1.6, -3.6, 1.45)); cam = bpy.context.object
cam.rotation_euler = (math.radians(84), 0, math.radians(24)); sc_.camera = cam; cam.data.lens = 45
w = bpy.data.worlds.new("review") if not sc_.world else sc_.world; sc_.world = w; w.use_nodes = True
bg = w.node_tree.nodes.get("Background")
if bg: bg.inputs["Color"].default_value = (0.35, 0.37, 0.42, 1); bg.inputs["Strength"].default_value = 1.0
try: sc_.render.engine = "BLENDER_EEVEE_NEXT"
except Exception:
    try: sc_.render.engine = "BLENDER_EEVEE"
    except Exception: pass
sc_.view_settings.view_transform = "Standard"
for scr in bpy.data.screens:
    for area in scr.areas:
        if area.type == "VIEW_3D":
            for sp in area.spaces:
                if sp.type == "VIEW_3D": sp.shading.type = "MATERIAL"
# texture paths with forward slashes: Blender on Linux / Mac does not read a Windows backslash as a folder
for im in bpy.data.images:
    if im.filepath: im.filepath = im.filepath.replace("\\", "/")
# curves that never change (bones that hold still in the clip) are dropped: the pose stays, the file is smaller
for fc in list(act.fcurves):
    vals = [k.co[1] for k in fc.keyframe_points]
    if vals and max(vals) - min(vals) < 1e-5:
        b = fc.data_path; v = vals[0]; ix = fc.array_index
        act.fcurves.remove(fc)
print("RES curves kept", len(act.fcurves))
bpy.ops.wm.save_as_mainfile(filepath=job["out"], compress=False, relative_remap=False)   # uncompressed: the zip deflates it (Blender 2.93 gzip was larger), and it stays openable by any Blender from 2.93 up
missing = [i.filepath for i in bpy.data.images if i.filepath and not i.filepath.startswith("//")]
print("RES saved", job["out"], os.path.getsize(job["out"]), "bytes; absolute image paths:", missing)
