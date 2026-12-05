# Tabard paint-sheet v2 (O8, 2026-12-05, artist feedback): clay views of SEPARATED parts + data passes.
#
#   blender -b --python tb_sheet2.py -- body <male|female>    part views: trunk front/back (no arms), torso alone from
#                                                              the sides, each arm alone (front/back/outer/inner), each
#                                                              leg alone (outer/inner); + the texel position map
#   blender -b --python tb_sheet2.py -- classic <male|female>  data passes for the OLD four whole-body views (tb_sheet.py
#                                                              cameras), so old paintings can be checked the same way
#   blender -b --python tb_sheet2.py -- prop <id>              the prop's four views, zoomed to fill the sheet
#
# Out: build/v2/<key>/views.json (per view: camera, size, regions, sheet + place), view_<name>.png (clay, RGBA) and
#      pass_<name>.npz: pos (A-pose world metres), nrm, uv, piece (props: loose-part id), alpha — rows top-down, the same
#      pixels as the clay picture. Body: posmap.npz (per atlas texel: position, normal, region; for the hand-shadow check).
# Why: the artist (2026-12-05) saw the hand painted onto the thigh ("hand shadow") and features that moved between views.
# In the old sheet an arm hangs in front of the hip in the side views; here nothing overlaps another part in any view.
import bpy, bmesh, json, math, os, sys
import numpy as np
from mathutils import Vector, Matrix
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import tb_lib as L, tb_pose as P
import sheet2_pack as SP

args = sys.argv[sys.argv.index("--") + 1:]
mode, key0 = args[0], args[1]
BUILD = os.path.join(L.TABARD, "build")
REG = json.load(open(os.path.join(L.TABARD, "data", "regions.json")))["regions"]
TRUNK = ["torso_upper", "torso_lower", "head", "leg_upper_l", "leg_lower_l", "foot_l", "leg_upper_r", "leg_lower_r", "foot_r"]
TORSO = ["torso_upper", "torso_lower", "head"]
ARM = lambda s: [f"arm_upper_{s}", f"arm_lower_{s}", f"hand_{s}"]
LEG = lambda s: [f"leg_upper_{s}", f"leg_lower_{s}", f"foot_{s}"]


def region_of_uv(u, v):
    x, y = u * 1024, (1 - v) * 1024
    for k, r in REG.items():
        x0, y0, w, h = r["rect"]
        if x0 <= x < x0 + w and y0 <= y < y0 + h: return k
    return None


def static_copy(src, name):
    deps = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(src.evaluated_get(deps), depsgraph=deps)
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob)
    ob.matrix_world = src.matrix_world.copy()
    return ob


def keep_faces(src, name, test):
    ob = bpy.data.objects.new(name, src.data.copy()); bpy.context.scene.collection.objects.link(ob)
    ob.matrix_world = src.matrix_world.copy()
    bm = bmesh.new(); bm.from_mesh(ob.data); uvl = bm.loops.layers.uv.active
    bad = [f for f in bm.faces if not test(f, uvl)]
    bmesh.ops.delete(bm, geom=bad, context="FACES"); bm.to_mesh(ob.data); bm.free()
    return ob


def cam_basis(d, up):
    d = Vector(d).normalized(); up = Vector(up)
    Y = (up - d * up.dot(d)).normalized(); X = Y.cross(d).normalized()
    return X, Y, d


def view_box(ob, X, Y, d):
    cos = [ob.matrix_world @ v.co for v in ob.data.vertices]
    hs = [c.dot(X) for c in cos]; vs = [c.dot(Y) for c in cos]; ds = [c.dot(d) for c in cos]
    h0, h1, v0, v1 = min(hs), max(hs), min(vs), max(vs)
    c = X * ((h0 + h1) / 2) + Y * ((v0 + v1) / 2) + d * ((min(ds) + max(ds)) / 2)
    return (h1 - h0), (v1 - v0), c


CAMD = bpy.data.cameras.new("TB2Cam"); CAM = bpy.data.objects.new("TB2Cam", CAMD)
bpy.context.scene.collection.objects.link(CAM); bpy.context.scene.camera = CAM


def place_cam(X, Y, d, c, w, h, ppm):
    CAMD.type = "ORTHO"; CAMD.ortho_scale = max(w, h) / ppm
    m = Matrix((X, Y, d)).transposed().to_4x4(); m.translation = c + d * 6
    CAM.matrix_world = m; CAMD.clip_end = 20
    sc = bpy.context.scene; sc.render.resolution_x, sc.render.resolution_y = w, h; sc.render.resolution_percentage = 100


def pass_material():
    """Emission-only material that writes position, normal and uv into one picture per pass (picked by a value node)."""
    mats = {}
    for kind in ("pos", "nrm", "uv"):
        m = bpy.data.materials.new("pass_" + kind); m.use_nodes = True; nt = m.node_tree
        for n in list(nt.nodes): nt.nodes.remove(n)
        out = nt.nodes.new("ShaderNodeOutputMaterial"); em = nt.nodes.new("ShaderNodeEmission")
        nt.links.new(em.outputs[0], out.inputs[0])
        if kind == "uv":
            tc = nt.nodes.new("ShaderNodeUVMap")
            at = nt.nodes.new("ShaderNodeAttribute"); at.attribute_name = "piece"; at.attribute_type = "GEOMETRY"
            sp = nt.nodes.new("ShaderNodeSeparateXYZ"); nt.links.new(tc.outputs[0], sp.inputs[0])
            cb = nt.nodes.new("ShaderNodeCombineXYZ"); nt.links.new(sp.outputs[0], cb.inputs[0]); nt.links.new(sp.outputs[1], cb.inputs[1])
            mul = nt.nodes.new("ShaderNodeMath"); mul.operation = "MULTIPLY"; mul.inputs[1].default_value = 0.001
            nt.links.new(at.outputs["Fac"], mul.inputs[0]); nt.links.new(mul.outputs[0], cb.inputs[2])
            nt.links.new(cb.outputs[0], em.inputs[0])
        else:
            g = nt.nodes.new("ShaderNodeNewGeometry")
            vm = nt.nodes.new("ShaderNodeVectorMath"); vm.operation = "MULTIPLY_ADD"
            src_ = g.outputs["Position" if kind == "pos" else "Normal"]
            if kind == "nrm":   # Cycles turns a back face's normal toward the camera: turn it back (the true outward normal)
                f_ = nt.nodes.new("ShaderNodeMath"); f_.operation = "MULTIPLY_ADD"; f_.inputs[1].default_value = -2.0; f_.inputs[2].default_value = 1.0
                nt.links.new(g.outputs["Backfacing"], f_.inputs[0])
                sc_ = nt.nodes.new("ShaderNodeVectorMath"); sc_.operation = "SCALE"
                nt.links.new(src_, sc_.inputs[0]); nt.links.new(f_.outputs[0], sc_.inputs["Scale"]); src_ = sc_.outputs[0]
            nt.links.new(src_, vm.inputs[0])
            s = 0.25 if kind == "pos" else 0.5
            vm.inputs[1].default_value = (s, s, s); vm.inputs[2].default_value = (0.5, 0.5, 0.5)
            nt.links.new(vm.outputs[0], em.inputs[0])
        mats[kind] = m
    return mats


def render_png(path):
    sc = bpy.context.scene; sc.render.filepath = path
    sc.render.image_settings.file_format = "PNG"; sc.render.image_settings.color_mode = "RGBA"
    bpy.ops.render.render(write_still=True)


def render_float(path):
    sc = bpy.context.scene; sc.render.filepath = path
    sc.render.image_settings.file_format = "OPEN_EXR"; sc.render.image_settings.color_depth = "32"; sc.render.image_settings.color_mode = "RGBA"
    bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(path, check_existing=False)
    w, h = im.size; a = np.empty(w * h * 4, dtype=np.float32); im.pixels.foreach_get(a); bpy.data.images.remove(im)
    os.remove(path)
    return a.reshape(h, w, 4)[::-1]          # rows top-down, like the PNG


def render_view(ob, others, X, Y, d, c, w, h, ppm, base, clay=True):
    """Clay picture (EEVEE, the old sheet's light) and the three data passes (Cycles, 1 sample, no pixel filter)."""
    for o in others: o.hide_render = True
    ob.hide_render = False
    place_cam(X, Y, d, c, w, h, ppm)
    sc = bpy.context.scene
    me = ob.data; keep = list(me.materials)
    if clay:
        sc.render.engine = "BLENDER_EEVEE"
        me.materials.clear(); me.materials.append(CLAY)
        render_png(base + ".png")
    sc.render.engine = "CYCLES"; sc.cycles.device = "CPU"; sc.cycles.samples = 1; sc.cycles.use_denoising = False
    sc.cycles.filter_width = 0.01; sc.cycles.max_bounces = 0
    res = {}
    for kind, mat in PASS.items():
        me.materials.clear(); me.materials.append(mat)
        res[kind] = render_float(base + "_" + kind + ".exr")
    me.materials.clear()
    for m in keep: me.materials.append(m)
    al = res["pos"][..., 3].copy()
    # the inside of an opening (the torso's arm holes, the top of a lone limb) is the far wall seen from behind: not
    # surface the painter should paint — those pixels are background in every picture (the clay is re-cut to match)
    nrm = (res["nrm"][..., :3] - 0.5) / 0.5
    al[(nrm @ np.array(tuple(d), np.float32)) < 0] = 0
    if clay:
        im = bpy.data.images.load(base + ".png", check_existing=False); w_, h_ = im.size
        px_ = np.empty(w_ * h_ * 4, np.float32); im.pixels.foreach_get(px_); px_ = px_.reshape(h_, w_, 4)
        px_[..., 3] = np.minimum(px_[..., 3], al[::-1]); im.pixels.foreach_set(px_.ravel())
        im.filepath_raw = base + ".png"; im.file_format = "PNG"; im.save(); bpy.data.images.remove(im)
    np.savez_compressed(base.replace("view_", "pass_") + ".npz",
                        pos=((res["pos"][..., :3] - 0.5) / 0.25).astype(np.float32), nrm=((res["nrm"][..., :3] - 0.5) / 0.5).astype(np.float32),
                        uv=res["uv"][..., :2].astype(np.float32), piece=np.round(res["uv"][..., 2] * 1000).astype(np.int16), alpha=al.astype(np.float16))


def scene_setup():
    L.studio(bg=(0.62, 0.62, 0.62), sun=2.4)
    sc = bpy.context.scene; sc.render.film_transparent = True
    sc.view_settings.view_transform = "Standard"


def posmap(src, out, size=1024):
    """Per atlas texel: A-pose position + normal + region index (0 = none) — rasterised from the UV triangles."""
    me = src.data; me.calc_loop_triangles(); mw = src.matrix_world; nm = mw.to_3x3()
    uvd = me.uv_layers.active.data
    P_ = np.zeros((size, size, 3), np.float32); N_ = np.zeros((size, size, 3), np.float32); M_ = np.zeros((size, size), np.uint8)
    names = list(REG)
    vco = np.array([tuple(mw @ v.co) for v in me.vertices], np.float32)
    vno = np.array([tuple((nm @ v.normal).normalized()) for v in me.vertices], np.float32)
    for t in me.loop_triangles:
        uv = np.array([tuple(uvd[li].uv) for li in t.loops], np.float32)
        px_ = uv[:, 0] * size - 0.5; py_ = (1 - uv[:, 1]) * size - 0.5
        x0, x1 = int(max(0, math.floor(px_.min()))), int(min(size - 1, math.ceil(px_.max())))
        y0, y1 = int(max(0, math.floor(py_.min()))), int(min(size - 1, math.ceil(py_.max())))
        if x1 < x0 or y1 < y0: continue
        gx, gy = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1))
        (ax, bx, cx), (ay, by, cy) = px_, py_
        den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
        if abs(den) < 1e-9: continue
        l0 = ((by - cy) * (gx - cx) + (cx - bx) * (gy - cy)) / den
        l1 = ((cy - ay) * (gx - cx) + (ax - cx) * (gy - cy)) / den
        l2 = 1 - l0 - l1
        ins = (l0 >= -0.02) & (l1 >= -0.02) & (l2 >= -0.02)
        if not ins.any(): continue
        vi = list(t.vertices)
        p = l0[..., None] * vco[vi[0]] + l1[..., None] * vco[vi[1]] + l2[..., None] * vco[vi[2]]
        n = l0[..., None] * vno[vi[0]] + l1[..., None] * vno[vi[1]] + l2[..., None] * vno[vi[2]]
        cu, cv = uv[:, 0].mean(), uv[:, 1].mean(); rg = region_of_uv(cu, cv)
        yy, xx = gy[ins], gx[ins]
        P_[yy, xx] = p[ins]; N_[yy, xx] = n[ins]; M_[yy, xx] = (names.index(rg) + 1) if rg else 0
    N_ /= np.maximum(1e-6, np.linalg.norm(N_, axis=2, keepdims=True))
    np.savez_compressed(out, pos=P_, nrm=N_, region=M_, names=np.array(names))


scene_setup()
CLAY = P.flat_material("clay", (0.78, 0.76, 0.74, 1), 0.85)
PASS = pass_material()

if mode in ("body", "classic"):
    body = key0; key = body if mode == "body" else body + "_classic"
    OUT = os.path.join(BUILD, "v2", key); os.makedirs(OUT, exist_ok=True)
    bpy.ops.wm.open_mainfile(filepath=L.paint_blend(body))
    scene_setup(); CLAY = P.flat_material("clay", (0.78, 0.76, 0.74, 1), 0.85); PASS = pass_material()
    CAMD = bpy.data.cameras.new("TB2Cam"); CAM = bpy.data.objects.new("TB2Cam", CAMD)
    bpy.context.scene.collection.objects.link(CAM); bpy.context.scene.camera = CAM
    mesh = bpy.data.objects["Body"]; arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
    for o in bpy.data.objects:
        if o.type == "MESH": o.hide_render = True
    P.a_pose(arm, 62)
    src = static_copy(mesh, "PosedSrc"); src.hide_render = True
    # every face's region from its UV middle (the regions are the atlas boxes; joints are clean rings)
    fr = {}
    uvl = src.data.uv_layers.active.data
    for p in src.data.polygons:
        us = [uvl[li].uv for li in p.loop_indices]
        fr[p.index] = region_of_uv(sum(u.x for u in us) / len(us), sum(u.y for u in us) / len(us))
    pa = src.data.attributes.new("piece", "FLOAT", "FACE"); pa.data.foreach_set("value", [0.0] * len(src.data.polygons))
    PB = {pb.name: (arm.matrix_world @ pb.head, arm.matrix_world @ pb.tail) for pb in arm.pose.bones}
    views = {}
    if mode == "classic":
        meta0 = json.load(open(os.path.join(BUILD, f"{body}_views.json")))
        ppm = meta0["h_px"] / meta0["height_m"]; cz = meta0["centre_z"]
        dirs = {"front": (0, -1, 0), "back": (0, 1, 0), "left": (1, 0, 0), "right": (-1, 0, 0)}
        for v, d in dirs.items():
            X, Y, D = cam_basis(d, (0, 0, 1)); w = meta0["views"][v]["w"]; h = meta0["h_px"]
            c = Vector((0, 0, cz))
            render_view(src, [], X, Y, D, c, w, h, ppm, os.path.join(OUT, "view_" + v), clay=False)
            views[v] = {"w": w, "h": h, "cam": {"x": list(X), "y": list(Y), "d": list(D), "c": list(c)}, "regions": list(REG),
                        "sheet": "classic", "at": [meta0["views"][v]["x"], 0], "file": f"{body}_view_{v}.png"}
        json.dump({"key": key, "kind": "classic", "body": body, "ppm": ppm, "W": 1536, "H": 1024, "bg": [158, 158, 158], "views": views},
                  open(os.path.join(OUT, "views.json"), "w"), indent=1)
        print("RES classic passes", key)
    else:
        parts = {}
        def part(name, regs):
            if name not in parts:
                rs = set(regs); parts[name] = keep_faces(src, "part_" + name, lambda f, u: fr.get(f.index) in rs)
                parts[name].hide_render = True
            return parts[name]
        def axis(a, b): return (PB[b][0] - PB[a][0]).normalized()
        # four sheets (pilot 2026-12-05: one sheet of 15 small pieces made the image model glue legs onto the lone torso
        # and skip the arms; trunk sides + loose limbs on one sheet with two reference pictures got re-laid out):
        # FRONT = trunk + both arms from the front; BACK = the same from behind; SIDES = the trunk from each side (no
        # arms: the far leg hides behind the near one, which the bake handles) + each leg alone from its inner side (the
        # inner thigh no other view sees; on the limbs sheet the model redrew them as front views); LIMBS = each arm alone
        # from its outer and inner side
        spec = [("trunk_front", "trunk", TRUNK, (0, -1, 0), (0, 0, 1), "front"),
                ("trunk_back", "trunk", TRUNK, (0, 1, 0), (0, 0, 1), "back"),
                ("trunk_left", "trunk", TRUNK, (1, 0, 0), (0, 0, 1), "sides"),
                ("trunk_right", "trunk", TRUNK, (-1, 0, 0), (0, 0, 1), "sides")]
        for s, sg in (("l", 1), ("r", -1)):
            a = axis(f"upperarm_{s}", f"hand_{s}"); out_ = Vector((-a.z, 0, a.x)).normalized()
            if out_.x * sg < 0: out_ = -out_
            spec += [(f"arm_{s}_front", "arm_" + s, ARM(s), (0, -1, 0), tuple(-a), "front"),
                     (f"arm_{s}_back", "arm_" + s, ARM(s), (0, 1, 0), tuple(-a), "back"),
                     (f"arm_{s}_outer", "arm_" + s, ARM(s), tuple(out_), tuple(-a), "limbs"),
                     (f"arm_{s}_inner", "arm_" + s, ARM(s), tuple(-out_), tuple(-a), "limbs")]
            g = axis(f"thigh_{s}", f"foot_{s}"); lo = Vector((-g.z, 0, g.x)).normalized()
            if lo.x * sg < 0: lo = -lo
            spec += [(f"leg_{s}_inner", "leg_" + s, LEG(s), tuple(-lo), tuple(-g), "sides")]
        boxes = {}
        for name, pn, regs, d, up, sheet in spec:
            ob = part(pn, regs); X, Y, D = cam_basis(d, up); w_m, h_m, c = view_box(ob, X, Y, D)
            boxes[name] = (ob, X, Y, D, c, w_m, h_m, regs, sheet)
        groups = [[(n, b[5], b[6]) for n, b in boxes.items() if b[8] == g] for g in ("front", "back", "sides", "limbs")]
        ppm = min(SP.best_scale(groups), 560.0)
        lay = {}
        for g in ("sides", "limbs"):
            lay.update(SP.pack([(n, SP.px(b[5], ppm), SP.px(b[6], ppm)) for n, b in boxes.items() if b[8] == g], gap=70))
        # front and back read like the old sheet: the trunk in the middle, each arm hanging from its shoulder's height on
        # its own side of the picture (from the front the right arm is on the viewer's left; from the back the left arm)
        for tn, sl in (("trunk_front", "front"), ("trunk_back", "back")):
            tw, th = SP.px(boxes[tn][5], ppm), SP.px(boxes[tn][6], ppm); tc = boxes[tn][4]; TX = boxes[tn][1]
            gapx = 60; tx = (1536 - tw) // 2; ty = (1024 - th) // 2
            lay[tn] = (tx, ty)
            for s in ("l", "r"):
                n = f"arm_{s}_{sl}"; aw = SP.px(boxes[n][5], ppm)
                sh = PB["upperarm_" + s][0]; yy = max(8, int(ty + th / 2 - (sh.z - tc.z) * ppm) - 16)
                right = (sh - tc).dot(TX) > 0          # this shoulder is on the viewer's right in this view
                lay[n] = (tx + tw + gapx, yy) if right else (tx - gapx - aw, yy)
        allp = list(parts.values())
        for name, (ob, X, Y, D, c, w_m, h_m, regs, sheet) in boxes.items():
            w, h = SP.px(w_m, ppm), SP.px(h_m, ppm)
            render_view(ob, allp, X, Y, D, c, w, h, ppm, os.path.join(OUT, "view_" + name))
            views[name] = {"w": w, "h": h, "cam": {"x": list(X), "y": list(Y), "d": list(D), "c": list(c)}, "regions": regs,
                           "sheet": sheet, "at": list(lay[name]), "file": "view_" + name + ".png"}
        bones = {k: [list(v[0]), list(v[1])] for k, v in PB.items()}
        json.dump({"key": key, "kind": "body", "body": body, "ppm": ppm, "W": 1536, "H": 1024, "bg": [158, 158, 158], "views": views,
                   "bones": bones}, open(os.path.join(OUT, "views.json"), "w"), indent=1)
        posmap(src, os.path.join(OUT, "posmap.npz"))
        print("RES body part views", key, "ppm", round(ppm, 1), len(views), "views")
elif mode == "prop":
    pid = key0; key = "prop_" + pid
    OUT = os.path.join(BUILD, "v2", key); os.makedirs(OUT, exist_ok=True)
    bpy.ops.wm.open_mainfile(filepath=os.path.join(BUILD, f"prop_{pid}.blend"))
    scene_setup(); CLAY = P.flat_material("clay", (0.78, 0.76, 0.74, 1), 0.85); PASS = pass_material()
    CAMD = bpy.data.cameras.new("TB2Cam"); CAM = bpy.data.objects.new("TB2Cam", CAMD)
    bpy.context.scene.collection.objects.link(CAM); bpy.context.scene.camera = CAM
    o = bpy.data.objects[pid]
    for x in bpy.data.objects:
        if x.type == "MESH" and x is not o: x.hide_render = True
    # loose pieces (band, buckle, plates, studs…): id per face, biggest first; facts for the guide in pieces.json
    bm = bmesh.new(); bm.from_mesh(o.data); bm.faces.ensure_lookup_table()
    seen = set(); comps = []
    for f in bm.faces:
        if f.index in seen: continue
        st = [f]; seen.add(f.index); comp = []
        while st:
            g = st.pop(); comp.append(g)
            for v in g.verts:
                for h in v.link_faces:
                    if h.index not in seen: seen.add(h.index); st.append(h)
        comps.append(comp)
    mw = o.matrix_world
    info = []
    for comp in comps:
        area = sum(f.calc_area() for f in comp)
        cs = [mw @ f.calc_center_median() for f in comp]
        cen = sum(cs, Vector()) / len(cs)
        info.append({"faces": [f.index for f in comp], "area": area, "c": cen})
    info.sort(key=lambda r: -r["area"])
    fid = [0.0] * len(o.data.polygons)
    for i, r in enumerate(info):
        for fi in r["faces"]: fid[fi] = float(i + 1)
    bm.free()
    pa = o.data.attributes.new("piece", "FLOAT", "FACE"); pa.data.foreach_set("value", fid)
    pieces = [{"id": i + 1, "area_cm2": round(r["area"] * 1e4, 2), "c": [round(x, 4) for x in r["c"]],
               "phi_deg": round(math.degrees(math.atan2(r["c"].x, -r["c"].y)), 1)} for i, r in enumerate(info)]
    dirs = {"front": (0, -1, 0), "left": (1, 0, 0), "back": (0, 1, 0), "right": (-1, 0, 0)}
    boxes = {}
    for v, d in dirs.items():
        X, Y, D = cam_basis(d, (0, 0, 1)); w_m, h_m, c = view_box(o, X, Y, D)
        boxes[v] = (X, Y, D, c, w_m, h_m, "front" if v == "front" else "rest")
    groups = [[(n, b[4], b[5]) for n, b in boxes.items() if b[6] == g] for g in ("front", "rest")]
    ppm = SP.best_scale(groups, pad=40)
    lay = {}
    for g in ("front", "rest"):
        lay.update(SP.pack([(n, SP.px(b[4], ppm, 40), SP.px(b[5], ppm, 40)) for n, b in boxes.items() if b[6] == g]))
    views = {}
    for v, (X, Y, D, c, w_m, h_m, sheet) in boxes.items():
        w, h = SP.px(w_m, ppm, 40), SP.px(h_m, ppm, 40)
        render_view(o, [], X, Y, D, c, w, h, ppm, os.path.join(OUT, "view_" + v))
        views[v] = {"w": w, "h": h, "cam": {"x": list(X), "y": list(Y), "d": list(D), "c": list(c)}, "sheet": sheet,
                    "at": list(lay[v]), "file": "view_" + v + ".png"}
    json.dump({"key": key, "kind": "prop", "prop": pid, "ppm": ppm, "W": 1536, "H": 1024, "bg": [158, 158, 158], "views": views,
               "pieces": pieces}, open(os.path.join(OUT, "views.json"), "w"), indent=1)
    print("RES prop views", key, "ppm", round(ppm, 1), "pieces", len(pieces))
