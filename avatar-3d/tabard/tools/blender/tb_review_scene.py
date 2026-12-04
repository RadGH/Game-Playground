"""Tabard art review kit: one ready Blender scene — several characters, each wearing a set, props on their bones, idle.

Run by tools/review-kit.mjs (headless, locked):  blender -b --factory-startup --python tb_review_scene.py -- <job.json>
job: { stage, out, sockets, anims, itemsJson, propsJson, clip,
       characters: [{ name, body, at: [x, y], items: [item ids], props: [prop ids],
                      base: <kit path of the bare skin painting>,
                      layers: [{ image: <kit path of a body painting>, boxes: [[x, y, w, h] in the 1024 layout] }] }] }

The body's paint is built the way the game builds it (js/tabard.js composePaint): the bare skin, then for each worn
item the boxes of its slot copied from its outfit painting. Here that is a node tree: the skin texture, and per outfit
painting a Mix whose factor is 1 inside that outfit's boxes (UV math, no extra pictures), so every texture stays a
linked file from the kit and a Photoshop save shows on reload.

Placement is the runtime's own (js/tabard.js): a prop's world = bone world · socket matrix · (+90° about X, the file's
Y-up undone) · its file. Worked in glTF space from the .glb node transforms, so it does not depend on how Blender's
importer turns the bones: object.matrix_world = C · W_bone · S · Rz(turn) · scale · M_imported, C = glTF → Blender.
The clip is set the same way: each bone's posed glTF world turned into Blender pose matrices with the per-bone
correction the importer used (bone.matrix_local vs C · W_rest). One action per body, shared by the characters of that
body. Built at the origin; each armature is moved to its spot at the end (props ride on their bones).
Saved by the OLDEST Blender on the PC (2.93, tools/review-kit.mjs picks it) so it opens in every Blender from 2.93 on.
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

def action_fcurves(act):
    """An action's curves in Blender 2.93-4.x (act.fcurves) and 5.x (layered actions: the first channel bag)."""
    if hasattr(act, "fcurves"): return act.fcurves
    for layer in act.layers:
        for strip in layer.strips:
            for slot in act.slots:
                cb = strip.channelbag(slot)
                if cb: return cb.fcurves
    return []


bpy.ops.wm.read_factory_settings(use_empty=True)
items = json.load(open(job["itemsJson"], encoding="utf8"))["items"]
props = json.load(open(job["propsJson"], encoding="utf8"))["props"]
sockets_all = json.load(open(job["sockets"]))

img_cache = {}
def kit_image(kp):
    if kp in img_cache: return img_cache[kp]
    im = bpy.data.images.load(os.path.join(STAGE, kp)); im.filepath = "//" + kp; im.name = os.path.basename(kp)
    img_cache[kp] = im; return im

def principled(m):
    nt = m.node_tree; bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Roughness"].default_value = 0.9
    if "Specular IOR Level" in bsdf.inputs: bsdf.inputs["Specular IOR Level"].default_value = 0.1
    elif "Specular" in bsdf.inputs: bsdf.inputs["Specular"].default_value = 0.1
    return nt, bsdf

def mix_node(nt):
    """A colour mix that exists in this Blender: MixRGB (2.93-3.x) or Mix in RGBA mode (3.4+)."""
    try:
        n = nt.nodes.new("ShaderNodeMixRGB"); return n, n.inputs["Fac"], n.inputs["Color1"], n.inputs["Color2"], n.outputs["Color"]
    except Exception:
        n = nt.nodes.new("ShaderNodeMix"); n.data_type = "RGBA"
        ins = [s for s in n.inputs if s.enabled]
        return n, n.inputs[0], ins[1], ins[2], next(s for s in n.outputs if s.enabled)

def math_node(nt, op, a, b, loc):
    n = nt.nodes.new("ShaderNodeMath"); n.operation = op; n.location = loc
    for k, v in enumerate((a, b)):
        if isinstance(v, (int, float)): n.inputs[k].default_value = v
        else: nt.links.new(v, n.inputs[k])
    return n.outputs[0]

def body_material(name, base_kp, layers):
    """The skin, then each outfit painting inside its boxes (see the header)."""
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt, bsdf = principled(m)
    tx = nt.nodes.new("ShaderNodeTexImage"); tx.image = kit_image(base_kp); tx.location = (-900, 300); tx.label = "bare skin"
    color = tx.outputs["Color"]
    if layers:
        uvn = nt.nodes.new("ShaderNodeTexCoord"); uvn.location = (-1700, -200)
        sep = nt.nodes.new("ShaderNodeSeparateXYZ"); sep.location = (-1500, -200)
        nt.links.new(uvn.outputs["UV"], sep.inputs[0])
        u, v = sep.outputs[0], sep.outputs[1]
    for li, L in enumerate(layers):
        y = -200 - li * 420
        t = nt.nodes.new("ShaderNodeTexImage"); t.image = kit_image(L["image"]); t.location = (-900, y); t.label = os.path.basename(L["image"])
        fac = None
        for bi, (bx, by, bw, bh) in enumerate(L["boxes"]):
            u0, u1 = bx / 1024.0, (bx + bw) / 1024.0
            v0, v1 = 1 - (by + bh) / 1024.0, 1 - by / 1024.0
            X = -1300 + bi * 60; Y = y - 200
            inside = math_node(nt, "MULTIPLY",
                               math_node(nt, "MULTIPLY", math_node(nt, "GREATER_THAN", u, u0, (X, Y)), math_node(nt, "LESS_THAN", u, u1, (X, Y - 40)), (X, Y - 80)),
                               math_node(nt, "MULTIPLY", math_node(nt, "GREATER_THAN", v, v0, (X, Y - 120)), math_node(nt, "LESS_THAN", v, v1, (X, Y - 160)), (X, Y - 200)),
                               (X, Y - 240))
            fac = inside if fac is None else math_node(nt, "MAXIMUM", fac, inside, (X + 30, Y - 280))
        if fac is None: continue
        mx, f_in, a_in, b_in, out = mix_node(nt); mx.location = (-500, y); mx.label = "outfit boxes: " + os.path.basename(L["image"])
        nt.links.new(fac, f_in); nt.links.new(color, a_in); nt.links.new(t.outputs["Color"], b_in)
        color = out
    nt.links.new(color, bsdf.inputs["Base Color"])
    return m

def quads_back(objs):
    """A .glb stores triangles only: join them back into the quads they were modelled as (never across a UV seam or a
    sharp bend), so the artist sees the model's real edge flow in Blender, not a mesh of diagonals (G21 2026-12-03)."""
    import bmesh
    for o in objs:
        if o.type != "MESH": continue
        bm = bmesh.new(); bm.from_mesh(o.data)
        bmesh.ops.join_triangles(bm, faces=bm.faces, cmp_uvs=True, cmp_seam=False, cmp_sharp=False, cmp_materials=True,
                                 angle_face_threshold=math.radians(60), angle_shape_threshold=math.radians(60))
        bm.to_mesh(o.data); bm.free(); o.data.update()


def prop_material_fix(objs, pid):
    """Every picture node of a prop points at the kit's PNG (by the .glb's own image list: the importer's image can come
    back empty when two nodes share a material — the pauldrons + lames)."""
    PJ, _ = read_glb(os.path.join(STAGE, "props", pid + ".glb"))
    uris = [im.get("uri") for im in PJ.get("images", []) if im.get("uri")]
    for o in objs:
        for slot in getattr(o, "material_slots", []):
            m = slot.material
            if not m or not m.use_nodes: continue
            for nd in m.node_tree.nodes:
                if nd.type != "TEX_IMAGE": continue
                old = nd.image
                pick = next((u for u in uris if old and os.path.splitext(os.path.basename(u))[0] in old.name), uris[0] if uris else None)
                if pick:
                    nd.image = kit_image(os.path.normpath(os.path.join("props", pick)).replace("\\", "/"))
                    if old and old is not nd.image and old.users == 0: bpy.data.images.remove(old)


# ---------------------------------------------------------------- the idle clip, once per body
AJ, ABIN = read_glb(job["anims"])
clip = next(a for a in AJ["animations"] if a["name"] == job["clip"])
anames = {i: n.get("name") for i, n in enumerate(AJ["nodes"])}
pel_anim_rest = Vector(next(n for n in AJ["nodes"] if n.get("name") == "pelvis").get("translation", (0, 0, 0)))
tracks = {}
for ch_ in clip["channels"]:
    nm = anames[ch_["target"]["node"]]; pth = ch_["target"]["path"]
    if pth == "rotation" or (pth == "translation" and nm == "pelvis"):
        smp = clip["samplers"][ch_["sampler"]]
        tracks[(nm, pth)] = ([t[0] for t in accessor(AJ, ABIN, smp["input"])], accessor(AJ, ABIN, smp["output"]))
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

def build_action(arm, J, by_name, W_rest, body):
    A = arm.matrix_world.copy(); Ainv = A.inverted()
    pel_rest = Vector(J["nodes"][by_name["pelvis"]].get("translation", (0, 0, 0)))
    bones = [b for b in arm.data.bones]
    corr = {b.name: (Ainv @ C @ W_rest[by_name[b.name]]).inverted() @ b.matrix_local for b in bones if b.name in by_name}
    act = bpy.data.actions.new(job["clip"] + "_" + body)
    arm.animation_data_create(); arm.animation_data.action = act
    for pb in arm.pose.bones: pb.rotation_mode = "QUATERNION"
    STEP = 3                                       # a key every 3rd frame (the file stays small; Blender eases between)
    frames = list(range(0, nframes + 1, STEP)) + ([nframes] if nframes % STEP else [])
    keys = {}                                      # bone → [(frame, rot, loc)]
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
            loc, rot, scl = basis.decompose()
            keys.setdefault(b.name, []).append((f + 1, rot, loc))
    moving_n = 0
    for name, ks in keys.items():                  # bones that hardly move get one key
        pb = arm.pose.bones[name]
        moving = any(ks[0][1].rotation_difference(k[1]).angle > math.radians(0.4) for k in ks) or name == "pelvis"
        moving_n += moving
        for fr, rot, loc in (ks if moving else ks[:1]):
            if pb.rotation_quaternion.dot(rot) < 0: rot = -rot
            pb.rotation_quaternion = rot; pb.keyframe_insert("rotation_quaternion", frame=fr)
            if name == "pelvis": pb.location = loc; pb.keyframe_insert("location", frame=fr)
    # curves that never change (bones that hold still) are dropped: the pose stays, the file is smaller
    fcs = action_fcurves(act)
    for fc in list(fcs):
        vals = [k.co[1] for k in fc.keyframe_points]
        if vals and max(vals) - min(vals) < 1e-5: fcs.remove(fc)
    print("RES clip", job["clip"], body, nframes + 1, "frames,", moving_n, "moving bones,", len(action_fcurves(act)), "curves")
    return act


# ---------------------------------------------------------------- the characters
glb_cache = {}; actions = {}; placed_all = 0
for ch in job["characters"]:
    body = ch["body"]
    body_glb = os.path.join(STAGE, "bodies", body + ".glb")
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=body_glb, import_pack_images=False)
    new = [o for o in bpy.data.objects if o not in before]
    arm = next(o for o in new if o.type == "ARMATURE")
    arm.name = ch["name"]
    if body not in glb_cache:
        J, BIN = read_glb(body_glb); names = {i: n.get("name") for i, n in enumerate(J["nodes"])}
        glb_cache[body] = (J, {v: k for k, v in names.items()}, worlds(J)[0])
    J, by_name, W_rest = glb_cache[body]
    geo_on = set(); geo_off = set()
    for iid in ch["items"]:
        it = items.get(iid, {}); geo_on.update(it.get("geosets", [])); geo_off.update(it.get("hides", []))
    mat = body_material(f"paint_{ch['name']}", ch["base"], ch["layers"])
    for o in list(arm.children):
        if o.type != "MESH": continue
        nm = o.name
        # game-only helpers are left out (not hidden): the face layer (eyes drawn by the game) and the body pieces this
        # outfit does not show (2026-12-03: the file stays small and opens in old Blender)
        if nm.startswith("face_layer"):
            bpy.data.objects.remove(o, do_unlink=True); continue
        if nm.startswith("geo_"):
            g = nm[4:].split(".")[0]
            if g not in geo_on or g in geo_off: bpy.data.objects.remove(o, do_unlink=True); continue
        o.data.materials.clear(); o.data.materials.append(mat)

    # props on their bones (rest pose)
    sockets = sockets_all[body]
    bpy.context.view_layer.update()
    item_of = {}
    for iid in ch["items"]:
        for p in ([items[iid]["attach"]] if isinstance(items[iid].get("attach"), str) else items[iid].get("attach", [])): item_of[p] = iid
    placed = 0
    for pid in ch["props"]:
        socks = sockets.get(pid)
        if not socks: print("RES no socket", body, pid); continue
        if set(items.get(item_of.get(pid, ""), {}).get("hideWith", [])) & geo_on: continue   # boot cuffs under a robe (as the game)
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=os.path.join(STAGE, "props", pid + ".glb"), import_pack_images=False)
        new = [o for o in bpy.data.objects if o not in before]
        tops = [o for o in new if o.parent is None]
        prop_material_fix(new, pid)
        quads_back(new)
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
        for o in tops:          # first socket's objects no socket used (a named-node split)
            if o.parent is None: bpy.data.objects.remove(o, do_unlink=True)
    placed_all += placed
    print("RES", ch["name"], "placed", placed, "pieces for", len(ch["props"]), "props")

    # the clip: built once per body, shared
    if body not in actions: actions[body] = build_action(arm, J, by_name, W_rest, body)
    else:
        arm.animation_data_create(); arm.animation_data.action = actions[body]
        if hasattr(arm.animation_data, "action_slot") and getattr(actions[body], "slots", None):
            try: arm.animation_data.action_slot = actions[body].slots[0]
            except Exception: pass
        for pb in arm.pose.bones: pb.rotation_mode = "QUATERNION"
    x, y = ch.get("at", (0, 0)); arm.location = (x, y, 0)

sc_ = bpy.context.scene
sc_.render.fps = FPS; sc_.frame_start = 1; sc_.frame_end = nframes + 1; sc_.frame_set(1)

# ---------------------------------------------------------------- light, camera, look
bpy.ops.object.light_add(type="SUN", location=(2, -3, 4)); sun = bpy.context.object; sun.data.energy = 3.0
sun.rotation_euler = (math.radians(50), 0, math.radians(30))
xs = [c.get("at", (0, 0))[0] for c in job["characters"]]; cx = (min(xs) + max(xs)) / 2; span = max(xs) - min(xs)
bpy.ops.object.camera_add(location=(cx, -3.4 - span * 0.65, 1.0)); cam = bpy.context.object
cam.rotation_euler = (math.radians(87), 0, 0); sc_.camera = cam; cam.data.lens = 40
w = bpy.data.worlds.new("review") if not sc_.world else sc_.world; sc_.world = w; w.use_nodes = True
bg = w.node_tree.nodes.get("Background")
if bg: bg.inputs["Color"].default_value = (0.35, 0.37, 0.42, 1); bg.inputs["Strength"].default_value = 1.0
for eng in ("BLENDER_EEVEE_NEXT", "BLENDER_EEVEE"):
    try: sc_.render.engine = eng; break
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
bpy.ops.wm.save_as_mainfile(filepath=job["out"], compress=False, relative_remap=False)   # uncompressed: the zip deflates it (Blender 2.93 gzip was larger), and it stays openable by any Blender from 2.93 up
bad = [i.filepath for i in bpy.data.images if i.filepath and not i.filepath.startswith("//")]
print("RES saved", job["out"], os.path.getsize(job["out"]), "bytes;", len(job["characters"]), "characters,", placed_all, "pieces; absolute image paths:", bad)
