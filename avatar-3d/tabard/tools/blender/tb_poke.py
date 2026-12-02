# Tabard: robe poke-through check in Blender (no browser needed). Plays animation clips from models/anims.glb on the
# finished body (build/<body>_fit.blend) and counts leg points that end up OUTSIDE the robe skirt.
#
#   blender -b --python tb_poke.py -- <male|female> [clip …]
#
# A leg point (calf / foot / thigh weight > 0.5, above the hem on its side, below the waist) is outside when a ray from
# it, pointing away from the pelvis's vertical axis, crosses the robe an even number of times; depth = how far back
# toward the axis the cloth is. Reports per
# clip: frames with any point out by more than 5 mm, the worst depth (mm), and how many points that frame.
# Writes build/<body>_poke.json. The browser check (tests/qa-poke.mjs) is the reference when it is present.
import bpy, json, os, sys
from mathutils import Vector
from mathutils.bvhtree import BVHTree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tb_lib as L

args = sys.argv[sys.argv.index("--") + 1:]
body = args[0]
CLIPS = args[1:] or ["Walk_Loop", "Jog_Fwd_Loop", "Sprint_Loop", "Sword_Attack", "Punch_Cross", "Crouch_Fwd_Loop"]
bpy.ops.wm.open_mainfile(filepath=L.final_blend(body))
mesh = bpy.data.objects["Body"]; robe = bpy.data.objects["geo_robe"]
arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
before = set(bpy.data.actions)
bpy.ops.import_scene.gltf(filepath=os.path.join(L.TABARD, "models", "anims.glb"))
acts = {a.name.split("|")[-1]: a for a in bpy.data.actions if a not in before}
for o in list(bpy.data.objects):
    if o not in (mesh, robe, arm) and o.parent is None and o.type in ("ARMATURE", "EMPTY") and o is not arm:
        for c in o.children_recursive: bpy.data.objects.remove(c)
        bpy.data.objects.remove(o)
gn = {g.index: g.name for g in mesh.vertex_groups}
LEG = ("calf_l", "calf_r", "foot_l", "foot_r", "thigh_l", "thigh_r")
legpts = [v.index for v in mesh.data.vertices if any(gn[g.group] in LEG and g.weight > 0.5 for g in v.groups)]
# TB_POKE_BACK=1: only shin / foot points behind the hips (the known case: a running heel kicking up into the back)
BACK = bool(os.environ.get("TB_POKE_BACK"))
if BACK: legpts = [v.index for v in mesh.data.vertices if any(gn[g.group] in LEG[:4] and g.weight > 0.5 for g in v.groups)]
rz = [robe.matrix_world @ v.co for v in robe.data.vertices]
RN = 24   # points round the robe (tb_geo N)
z_top = max(p.z for p in rz) - 0.08; z_hem = min(p.z for p in rz)
arm.animation_data_create()


def rotations_only(a):
    """The game plays rotations only (js/tabard.js; the clip skeleton's bone lengths differ from ours): drop every
    location / scale track, so the check sees the same pose the page shows."""
    bags = []
    if hasattr(a, "layers") and a.layers:
        for ly in a.layers:
            for st in ly.strips:
                for cb in getattr(st, "channelbags", []): bags.append(cb.fcurves)
    elif hasattr(a, "fcurves"): bags.append(a.fcurves)
    for fc in bags:
        for f in [f for f in fc if f.data_path.endswith(".location") or f.data_path.endswith(".scale")]: fc.remove(f)


for a in acts.values(): rotations_only(a)
out = {}
for clip in CLIPS:
    a = acts.get(clip)
    if a is None: print("WARN no clip", clip); continue
    arm.animation_data.action = a
    if hasattr(arm.animation_data, "action_slot") and a.slots: arm.animation_data.action_slot = a.slots[0]
    f0, f1 = (int(x) for x in a.frame_range)
    bad = 0; worst = 0.0; worst_n = 0; worst_f = None; frames = 0
    for f in range(f0, f1 + 1, 2):
        bpy.context.scene.frame_set(f); dg = bpy.context.evaluated_depsgraph_get()
        er = robe.evaluated_get(dg); rm = er.to_mesh()
        pts = [er.matrix_world @ v.co for v in rm.vertices]
        bvh = BVHTree.FromPolygons(pts, [tuple(p.vertices) for p in rm.polygons]); er.to_mesh_clear()
        eb = mesh.evaluated_get(dg); bm_ = eb.to_mesh(); W = eb.matrix_world
        pel = arm.matrix_world @ arm.pose.bones["pelvis"].head
        # below the hem is not poking through: compare with the hem's height on that side of the skirt (the last
        # ring of tb_geo.build: N+1 points, the seam doubled)
        hem = pts[-(RN + 1):]
        zh = min(p.z for p in pts)
        n_out = 0; dmax = 0.0
        for i in legpts:
            p = W @ bm_.vertices[i].co
            if not (zh < p.z < z_top): continue
            if BACK and p.y < pel.y + 0.04: continue
            c = Vector((pel.x, pel.y, p.z)); d = p - c; L_ = d.length
            if L_ < 1e-4: continue
            dh = Vector((d.x, d.y, 0)).normalized()
            hz = max(hem, key=lambda q: Vector((q.x - c.x, q.y - c.y, 0)).normalized().dot(dh)).z
            if p.z < hz + 0.02: continue
            d /= L_
            # outward from the point: a point inside the skirt sees the cloth once on the way out (odd); a point that
            # came through sees none (a fold collapsing toward the middle, between the legs, cannot fool this)
            o = p + d * 1e-4; hits = 0
            while hits < 9:
                h = bvh.ray_cast(o, d, 2.0)
                if h[0] is None: break
                hits += 1; o = h[0] + d * 1e-4
            if hits % 2 == 0:
                h = bvh.find_nearest(p)          # depth = how far the point stands off the cloth it came through
                dep = h[3] if h[0] is not None else 0.0
                if dep > 0.005: n_out += 1; dmax = max(dmax, dep)
        eb.to_mesh_clear(); frames += 1
        if n_out: bad += 1
        if dmax > worst: worst, worst_n, worst_f = dmax, n_out, f
    out[clip] = {"frames": frames, "frames_out": bad, "worst_mm": round(worst * 1000, 1), "worst_points": worst_n, "worst_frame": worst_f}
    print(f"RES poke {body} {clip}: {bad}/{frames} frames out, worst {worst * 1000:.1f} mm ({worst_n} pts, frame {worst_f})")
json.dump(out, open(os.path.join(L.TABARD, "build", f"{body}_poke{'_back' if BACK else ''}.json"), "w"), indent=1)
