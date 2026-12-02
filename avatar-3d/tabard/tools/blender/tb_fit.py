# Tabard step 2c — fit: size changes after painting (data/shapes.json <body>.fit). Reads build/<body>_uv.blend (body +
# swap-in pieces), moves points only — same triangles, same texture layout, so the paintings still line up — and writes
# build/<body>_fit.blend, which every later step reads (L.final_blend). Safe to run again (always starts from _uv).
#   blender -b --python tb_fit.py -- <male|female>
import bpy, os, sys, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tb_lib as L
body = sys.argv[sys.argv.index("--") + 1]
FIT = json.load(open(os.path.join(L.TABARD, "data", "shapes.json")))[body].get("fit", {})
bpy.ops.wm.open_mainfile(filepath=os.path.join(L.TABARD, "build", f"{body}_uv.blend"))
arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
AW = arm.matrix_world; B = arm.data.bones
FINGER = ("thumb", "index", "middle", "ring", "pinky")

def owner(bone):
    """The scale entry a bone follows: hand_l covers its fingers too."""
    if bone in FIT.get("scale", {}): return bone
    parts = bone.split("_")
    if parts[0] in FINGER: return "hand_" + parts[-1]
    return None

moved = 0
for o in bpy.data.objects:
    if o.type != "MESH" or not o.vertex_groups: continue
    names = {g.index: g.name for g in o.vertex_groups}
    W, Wi = o.matrix_world, o.matrix_world.inverted()
    for v in o.data.vertices:
        p = W @ v.co; d = p * 0
        for g in v.groups:
            k = owner(names.get(g.group, ""))
            if not k or k not in FIT.get("scale", {}): continue
            s = FIT["scale"][k]; pivot = AW @ B[k].head_local
            d += g.weight * (s - 1) * (p - pivot)
        if d.length > 1e-7: v.co = Wi @ (p + d); moved += 1
    o.data.update()
# shift (round 5, 2026-12-02): move a bone and everything below it by a fixed offset (metres; x = the character's
# left, y = back, z = up), e.g. {"upperarm_l": [0.016, 0, 0]} widens the woman's shoulders. Unlike scale this moves the
# painted surface sideways, so the paintings were made on the UNshifted shape: that shape is saved first as
# build/<body>_fitpaint.blend, and the clay sheet + bakes use it (L.paint_blend); export and sockets use the shifted one.
# The parent bone (the clavicle) stretches to meet it: its points move by how far along it they sit.
SHIFT = FIT.get("shift", {})
paint_path = os.path.join(L.TABARD, "build", f"{body}_fitpaint.blend")
if SHIFT:
    bpy.ops.wm.save_as_mainfile(filepath=paint_path, copy=True)
    from mathutils import Vector
    arm = next(o for o in bpy.data.objects if o.type == "ARMATURE"); AW = arm.matrix_world; B = arm.data.bones
    def below(name):
        out = [name]
        for c in B[name].children_recursive: out.append(c.name)
        return out
    plan = {}      # bone -> (offset, kind, parent head, parent tail)
    for bn, off in SHIFT.items():
        off = Vector(off)
        for d in below(bn): plan[d] = (off, "all", None, None)
        par = B[bn].parent
        if par is not None: plan[par.name] = (off, "ramp", AW @ par.head_local, AW @ par.tail_local)
    smoved = 0
    for o in bpy.data.objects:
        if o.type != "MESH" or not o.vertex_groups: continue
        names = {g.index: g.name for g in o.vertex_groups}
        W, Wi = o.matrix_world, o.matrix_world.inverted()
        for v in o.data.vertices:
            p = W @ v.co; d = Vector()
            for g in v.groups:
                e = plan.get(names.get(g.group, ""))
                if not e: continue
                off, kind, h, t = e
                if kind == "all": d += g.weight * off
                else:
                    ax = t - h; f = max(0.0, min(1.0, (p - h).dot(ax) / ax.length_squared)); d += g.weight * f * off
            if d.length > 1e-7: v.co = Wi @ (p + d); smoved += 1
        o.data.update()
    bpy.context.view_layer.objects.active = arm
    for o in bpy.context.view_layer.objects: o.select_set(o is arm)
    bpy.ops.object.mode_set(mode="EDIT")
    Ai = arm.matrix_world.inverted().to_3x3(); EB = arm.data.edit_bones
    for bn, (off, kind, _, _) in plan.items():
        lo = Ai @ off
        if kind == "all": EB[bn].head += lo; EB[bn].tail += lo
        elif not any(c.use_connect for c in EB[bn].children): EB[bn].tail += lo
    bpy.ops.object.mode_set(mode="OBJECT")
    print("FIT", body, "shift", SHIFT, "points moved", smoved)
elif os.path.exists(paint_path):
    os.remove(paint_path)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(L.TABARD, "build", f"{body}_fit.blend"))
print("FIT", body, FIT, "points moved", moved)
