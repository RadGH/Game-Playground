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
BUILD = os.path.join(L.TABARD, "build"); OUT = os.path.join(L.TABARD, "models", "props")
os.makedirs(OUT, exist_ok=True)


# ------------------------------------------------------------------ modelling helpers
def loft(bm, rings, cap0=True, cap1=True):
    """rings: lists of Vectors (same count), bottom to top; quads between, optional end caps."""
    vs = [[bm.verts.new(p) for p in r] for r in rings]; n = len(rings[0])
    for a, b in zip(vs, vs[1:]):
        for i in range(n): bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    if cap0: bm.faces.new(list(reversed(vs[0])))
    if cap1: bm.faces.new(vs[-1])
    return vs


def ring(c, rx, ry, n, z=None, phase=0.0):
    return [Vector((c.x + rx * math.cos(phase + 2 * math.pi * i / n), c.y + ry * math.sin(phase + 2 * math.pi * i / n), c.z if z is None else z)) for i in range(n)]


def box(bm, c, sx, sy, sz):
    r = bmesh.ops.create_cube(bm, size=1.0)
    for v in r["verts"]: v.co = Vector((c.x + v.co.x * sx, c.y + v.co.y * sy, c.z + v.co.z * sz))


def head_size():
    """The male head's half-width, depth and top (helm fit), measured on the built body."""
    bpy.ops.wm.open_mainfile(filepath=L.final_blend("male"))
    o = bpy.data.objects["Body"]; a = next(x for x in bpy.data.objects if x.type == "ARMATURE")
    hb = a.matrix_world @ a.data.bones["Head"].head_local; nz = (a.matrix_world @ a.data.bones["neck_01"].head_local).z
    hv = [o.matrix_world @ v.co for v in o.data.vertices if (o.matrix_world @ v.co).z > nz + 0.03]
    return hb, max(abs(v.x) for v in hv), min(v.y for v in hv), max(v.y for v in hv), max(v.z for v in hv)


def build_mesh(pid):
    bm = bmesh.new()
    if pid == "sword_arming":
        n = 8
        loft(bm, [ring(Vector((0, 0, z)), 0.017, 0.017, n) for z in (-0.075, 0.075)])                       # grip
        p = bmesh.ops.create_icosphere(bm, subdivisions=1, radius=0.03); [setattr(v, "co", v.co + Vector((0, 0, -0.1))) for v in p["verts"]]
        box(bm, Vector((0, 0, 0.09)), 0.26, 0.04, 0.032)                                                     # crossguard
        rings = []
        for z, w in ((0.1, 0.046), (0.25, 0.045), (0.55, 0.04), (0.72, 0.028), (0.82, 0.002)):
            rings.append([Vector((w, 0, z)), Vector((0, -0.007, z)), Vector((-w, 0, z)), Vector((0, 0.007, z))])
        loft(bm, rings, cap1=False)
    elif pid == "staff_oak":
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
    elif pid == "shield_heater":
        # outline (x, z), clockwise from the top-left: flat top, straight upper sides, curving in to a point
        pts = [(-0.28 + 0.56 * i / 10, 0.36) for i in range(10)]
        pts += [(0.28, 0.36 - 0.24 * i / 3) for i in range(3)]
        pts += [(0.28 * math.cos(a) ** 1.5, 0.12 - 0.46 * math.sin(a)) for a in [math.pi / 2 * i / 10 for i in range(10)]]
        pts += [(-0.28 * math.cos(a) ** 1.5, 0.12 - 0.46 * math.sin(a)) for a in [math.pi / 2 * (10 - i) / 10 for i in range(10)]]
        pts += [(-0.28, 0.12 + 0.24 * i / 3) for i in range(3)]
        def bulge(x, z): return -0.035 * (1 - (x / 0.3) ** 2) * (1 - ((z - 0.05) / 0.45) ** 2)
        front = [bm.verts.new(Vector((x * 0.97, bulge(x, z) - 0.012, z * 0.97 + 0.0))) for x, z in pts]
        rimf = [bm.verts.new(Vector((x, -0.016, z))) for x, z in pts]
        back = [bm.verts.new(Vector((x, 0.016, z))) for x, z in pts]
        n = len(pts)
        cf = bm.verts.new(Vector((0, -0.047, 0.05))); cb = bm.verts.new(Vector((0, 0.01, 0.05)))
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new((cf, front[i], front[j]))
            bm.faces.new((front[i], rimf[i], rimf[j], front[j]))
            bm.faces.new((rimf[i], back[i], back[j], rimf[j]))
            bm.faces.new((cb, back[j], back[i]))
        for v in bm.verts: v.co.z -= 0.05
        box(bm, Vector((0, 0.035, 0.0)), 0.06, 0.03, 0.22)                                                   # strap block
    elif pid == "helm_bulwark":
        hb, hx, y0, y1, ztop = head_size()
        n = 16; rings = []
        cy = (y0 + y1) / 2 - hb.y
        for z, k in ((-0.06, 1.06), (0.0, 1.08), (0.08, 1.12), (0.16, 1.12), (ztop - hb.z - 0.03, 1.08), (ztop - hb.z + 0.025, 0.86), (ztop - hb.z + 0.045, 0.45)):
            rings.append(ring(Vector((0, cy, z)), hx * k + 0.012, (y1 - y0) / 2 * k + 0.012, n, phase=-math.pi / 2))
        # flatten the face plate a little — but never behind the nose: the plate's flat sits 1.5 cm in front of the
        # face's most forward point (round 1 flattened at a fixed depth and the nose came through the eye slit)
        flat = (y0 - hb.y) - 0.015
        for r in rings:
            for p in r:
                if p.y < flat: p.y = flat + (p.y - flat) * 0.25
        loft(bm, rings, cap0=False)
        # plume crest: as tall as Codex paints it (about a quarter of the helm's height above the crown), so the painted
        # red plume lands on real geometry (round 1 had a 2 cm ridge; the plume painting fell on nothing)
        top = ztop - hb.z + 0.045
        r = bmesh.ops.create_cube(bm, size=1.0)
        for v in r["verts"]:
            up = v.co.z > 0
            v.co = Vector((v.co.x * (0.03 if up else 0.045), cy + 0.012 + v.co.y * (y1 - y0) * (0.72 if up else 0.5) + (0.012 if up else 0), top - 0.012 + (0.075 if up else 0)))
        # points inside its faces: a bare box has only corners, all on the outline in every view, and the bake trims the
        # outline (so background never bleeds in) — the plume came out unpainted in round 2's first try
        bmesh.ops.subdivide_edges(bm, edges=list({e for v in r["verts"] for e in v.link_edges}), cuts=3, use_grid_fill=True)
    elif pid == "pauldron_bulwark":
        # left shoulder: a dome over the joint, its axis tipped outward, plus two lames below on the outer side
        n = 12; rings = []
        for k, (h, r) in enumerate(((-0.06, 0.135), (-0.02, 0.14), (0.03, 0.13), (0.07, 0.1), (0.095, 0.055), (0.105, 0.01))):
            rings.append(ring(Vector((0.02, 0, h)), r, r * 0.92, n))
        vs = loft(bm, rings, cap0=False)
        for v in bm.verts:                                                     # tip outward (+X) by 25°
            v.co = Matrix.Rotation(math.radians(-25), 3, "Y") @ v.co
        for k, (z, r) in enumerate(((-0.085, 0.13), (-0.12, 0.115))):
            arc = [Vector((0.03 + r * math.cos(a), r * 0.95 * math.sin(a), z)) for a in [(-70 + 140 * i / 8) * math.pi / 180 for i in range(9)]]
            top = [bm.verts.new(p + Vector((0.008, 0, 0.035))) for p in arc]; bot = [bm.verts.new(p) for p in arc]
            for i in range(8): bm.faces.new((bot[i], bot[i + 1], top[i + 1], top[i]))
    elif pid == "hair_ponytail":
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
    elif pid == "cape_wayfarer":
        cols, rows = 10, 12; vs = []
        for r in range(rows + 1):
            t = r / rows; w = 0.22 + 0.09 * t; z = -0.98 * t; out = 0.02 + 0.11 * t ** 1.4
            row = []
            for c in range(cols + 1):
                s = -1 + 2 * c / cols; a = s * 0.95
                row.append(bm.verts.new(Vector((w * math.sin(a) / math.sin(0.95), out - 0.07 * (math.cos(a) - math.cos(0.95)) / (1 - math.cos(0.95)) + 0.0, z))))
            vs.append(row)
        for r in range(rows):
            for c in range(cols): bm.faces.new((vs[r][c], vs[r + 1][c], vs[r + 1][c + 1], vs[r][c + 1]))
    me = bpy.data.meshes.new(pid); bm.normal_update(); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(pid, me); bpy.context.scene.collection.objects.link(o)
    if pid not in ("cape_wayfarer", "hair_ponytail"):
        for p in me.polygons: p.use_smooth = pid in ("helm_bulwark", "pauldron_bulwark", "staff_oak")
    return o


def unwrap(o):
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.01)
    bpy.ops.object.mode_set(mode="OBJECT")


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


if cmd == "build":
    pid = args[1]
    L.reset()
    o = build_mesh(pid)
    bpy.ops.object.select_all(action="DESELECT")
    for ob in list(bpy.data.objects):
        if ob is not o: bpy.data.objects.remove(ob)
    unwrap(o)
    print("RES", pid, "tris", sum(len(p.vertices) - 2 for p in o.data.polygons))
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(BUILD, f"prop_{pid}.blend"))
    views(pid, o)

elif cmd == "bake":
    import tb_project as TP
    pid = args[1]
    bpy.ops.wm.open_mainfile(filepath=os.path.join(BUILD, f"prop_{pid}.blend"))
    o = bpy.data.objects[pid]
    meta = json.load(open(os.path.join(BUILD, f"prop_{pid}_views.json")))
    bvh = BVHTree.FromPolygons([o.matrix_world @ v.co for v in o.data.vertices], [tuple(p.vertices) for p in o.data.polygons])
    size = PROPS[pid].get("texture", 512)
    png = os.path.join(BUILD, f"prop_{pid}_tex.png")
    see = bool(PROPS[pid].get("seeThrough"))
    TP.project_bake(o, bvh, meta, {k: os.path.join(BUILD, f"prop_{pid}_paint_{k}.png") for k in TP.VIEWS}, png, size,
                    alpha=see, spread=0.0, label=pid)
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
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, f"{pid}.glb"), use_selection=True, export_image_format="WEBP",
                              export_image_quality=85)
    print("RES exported", pid)

elif cmd == "sockets":
    # Where each prop sits on each body at rest, as a matrix in its bone's own space (what three.js parents it to).
    res = {}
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

        def M(loc, xcol, ycol, zcol, s=1.0):
            m = Matrix((xcol, ycol, zcol)).transposed().to_4x4()
            for i in range(3):
                for j in range(3): m[i][j] *= s
            m.translation = loc
            return m

        def bone_space(bone, world):
            return (AW @ B[bone].matrix_local).inverted() @ world

        def mlist(m): return [m[r][c] for c in range(4) for r in range(4)]    # column-major, like three.js

        hand_dir = (tw("hand_r") - hw("hand_r")).normalized()
        palm = hw("hand_r") + hand_dir * 0.075 + Vector((0, 0, -0.03))
        fa_dir = (tw("lowerarm_l") - hw("lowerarm_l")).normalized()
        fore = hw("lowerarm_l").lerp(tw("lowerarm_l"), 0.5) + Vector((0, 0, 0.065))
        chest_back = max(v.y for v in (bodyo.matrix_world @ v.co for v in bodyo.data.vertices) if abs(v.z - (hw("spine_03").z + 0.12)) < 0.03 and abs(v.x) < 0.1)
        for pid, pr in PROPS.items():
            a = pr["place"]["anchor"]; socks = []
            if a == "palm_r":
                # weapon: up the prop (+Z) leaves the fist on the thumb side (forward at rest), tilted back up the arm
                # by `tilt` degrees, so with the arm hanging the blade or staff stands up at an angle instead of
                # pointing level at the ground ahead (rest "back up the arm" = up once the arm hangs)
                tl = math.radians(pr["place"].get("tilt", 40))
                z = (Vector((0, -1, 0)) * math.cos(tl) + (-hand_dir) * math.sin(tl)).normalized()
                y = (Vector((0, 0, 1)) - z * z.z).normalized(); x = y.cross(z)
                socks.append(("hand_r", M(palm, tuple(x), tuple(y), tuple(z))))
            elif a == "forearm_l":  # shield on the back of the left forearm, face outward (+Z at rest), top toward the elbow
                socks.append(("lowerarm_l", M(fore, (0, 1, 0), (0, 0, -1), (-fa_dir.x, -fa_dir.y, -fa_dir.z))))
            elif a == "head":
                s = head_scale / 0.098
                socks.append(("Head", M(hw("Head"), (1, 0, 0), (0, 1, 0), (0, 0, 1), s)))
            elif a == "shoulder":
                for sd, sg in (("_l", 1), ("_r", -1)):
                    loc = hw("upperarm" + sd) + Vector((0.0, 0.0, 0.035))
                    s = 1.0 if body == "male" else 0.88
                    m = M(loc, (sg, 0, 0), (0, 1, 0), (0, 0, 1), s)       # the right one is the left one mirrored
                    socks.append(("clavicle" + sd, m))
            elif a == "head_back":   # ponytail tie: the back of the skull, a little above ear height
                hb = hw("Head"); back_y = max(v.y for v in hv)
                socks.append(("Head", M(Vector((0, back_y - 0.01, hb.z + 0.09)), (1, 0, 0), (0, 1, 0), (0, 0, 1), head_scale / 0.098)))
            elif a == "upper_back":
                loc = Vector((0, chest_back + 0.025, hw("neck_01").z - 0.01))
                socks.append(("spine_03", M(loc, (1, 0, 0), (0, 1, 0), (0, 0, 1), 1.0 if body == "male" else 0.93)))
            res[body][pid] = [{"bone": b, "matrix": [round(x, 5) for x in mlist(bone_space(b, m))]} for b, m in socks]
    json.dump(res, open(os.path.join(OUT, "sockets.json"), "w"), indent=1)
    print("RES sockets", list(res["male"]))
