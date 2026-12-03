# Tabard: a before / after sheet of held props (round G 2026-12-03: crossbows old | new, Massive | regular two-handers):
# each pair front + side at the same scale (metres), labelled.
#   blender -b --python tools/blender/tb_pair_sheet.py -- <out.png> <left.glb>|<right.glb>|<label> …
import bpy, os, sys
from mathutils import Vector
from PIL import Image, ImageDraw
args = sys.argv[sys.argv.index("--") + 1:]
out, pairs = args[0], [a.split("|", 2) for a in args[1:]]
TMP = os.path.join(os.path.dirname(os.path.abspath(out)), "_pair_tmp"); os.makedirs(TMP, exist_ok=True)
PX = 260


def render(path, tag):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=path)
    ms = [o for o in bpy.data.objects if o.type == "MESH"]
    cos = [o.matrix_world @ v.co for o in ms for v in o.data.vertices]
    mn = Vector((min(c.x for c in cos), min(c.y for c in cos), min(c.z for c in cos)))
    mx = Vector((max(c.x for c in cos), max(c.y for c in cos), max(c.z for c in cos)))
    sc = bpy.context.scene; sc.render.engine = "BLENDER_WORKBENCH"
    sc.display.shading.light = "STUDIO"; sc.display.shading.color_type = "TEXTURE"
    sc.render.film_transparent = True; sc.render.image_settings.color_mode = "RGBA"
    cam = bpy.data.cameras.new("c"); cam.type = "ORTHO"
    co = bpy.data.objects.new("c", cam); sc.collection.objects.link(co); sc.camera = co
    res = []
    for nm, d, w_m in (("front", Vector((0, 1, 0)), mx.x - mn.x), ("side", Vector((-1, 0, 0)), mx.y - mn.y)):
        h_m = mx.z - mn.z; w_m = max(w_m, 0.04) + 0.04; hh = h_m + 0.04
        sc.render.resolution_x = max(8, int(w_m * PX)); sc.render.resolution_y = max(8, int(hh * PX))
        cam.ortho_scale = max(w_m, hh); c = (mn + mx) / 2
        co.location = c - d * 4; co.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
        f = os.path.join(TMP, f"{tag}_{nm}.png"); sc.render.filepath = f
        bpy.ops.render.render(write_still=True); res.append(f)
    return res


tiles = []
for i, (a, b, lab) in enumerate(pairs):
    ims = [Image.open(p).convert("RGBA") for p in render(a, f"{i}a") + render(b, f"{i}b")]
    H = max(im.height for im in ims) + 30; W = sum(im.width for im in ims) + 60
    t = Image.new("RGB", (max(W, 300), H + 8), (34, 36, 42)); d = ImageDraw.Draw(t); x = 10
    for k, im in enumerate(ims):
        if k == 2: d.line([(x + 8, 26), (x + 8, H)], fill=(90, 90, 100), width=2); x += 24
        t.paste(im, (x, H - im.height), im); x += im.width + 4
    d.text((8, 4), lab, fill=(243, 211, 140)); tiles.append(t)
rows, row = [], []
for t in tiles:
    if row and sum(x.width for x in row) + t.width > 1900: rows.append(row); row = []
    row.append(t)
if row: rows.append(row)
Wd = max(sum(t.width + 4 for t in r) for r in rows); Hd = sum(max(t.height for t in r) + 4 for r in rows)
s = Image.new("RGB", (Wd, Hd), (18, 18, 22)); y = 0
for r in rows:
    x = 0
    for t in r: s.paste(t, (x, y)); x += t.width + 4
    y += max(t.height for t in r) + 4
s.save(out); print("RES sheet", out)
