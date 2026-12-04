"""Tabard art review kit: open the kit's Blender scene the way the artist will and check it (any Blender, 2.93 on).

    blender -b <kit folder>/sets.blend --python tb_review_check.py -- <out.png | ->

Prints RES lines: the Blender version, every image the scene uses with whether its file is found (relative to the
.blend), the characters (armatures), props per character, the action; renders one EEVEE picture from the scene
camera when an output path is given (a look for the owner, shots/review-tool/).
"""
import bpy, os, sys

a = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
out = a[0] if a and a[0] != "-" else None
print("RES blender", bpy.app.version_string, "file", bpy.data.filepath)
missing = []
for im in bpy.data.images:
    if im.source != "FILE": continue
    p = bpy.path.abspath(im.filepath)
    ok = os.path.exists(p)
    if not ok: missing.append(im.filepath)
    im.reload()
    print("RES image", "ok  " if ok and im.size[0] else "MISSING", im.filepath, tuple(im.size))
arms = [o for o in bpy.data.objects if o.type == "ARMATURE"]
for arm in arms:
    kids = [o for o in bpy.data.objects if o.parent is arm and o.parent_type == "BONE"]
    act = arm.animation_data.action.name if arm.animation_data and arm.animation_data.action else None
    print("RES character", arm.name, "at", tuple(round(v, 2) for v in arm.location), "props", len(kids), "action", act)
print("RES missing", len(missing), missing)
if out:
    sc = bpy.context.scene
    sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = 1280, 720, 100
    sc.frame_set(20)
    sc.render.filepath = out
    bpy.ops.render.render(write_still=True)
    print("RES render", out)
