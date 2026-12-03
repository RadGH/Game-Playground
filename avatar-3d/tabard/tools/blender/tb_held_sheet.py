# Tabard: before / after sheets for the fal rebuild (2026-12-03) — every rebuilt held item (data/props.json held_<fal id>)
# next to the fal.ai model it replaces (avatar-3d/fal, the catalog's `falFile`, or `file` while not switched yet).
#
#   blender -b --python tb_held_sheet.py -- [id …]        -> shots/fal-rebuild/held_before_after_<n>.png (+ build/held_review/)
#
# Each item: the old model front + side, the new one front + side, at the same scale (metres), on one tile, labelled.
import bpy, json, math, os, sys
from mathutils import Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tb_lib as L
from PIL import Image, ImageDraw

args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
T = L.TABARD; FAL = os.path.normpath(os.path.join(T, "..", "fal"))
PROPS = json.load(open(os.path.join(T, "data", "props.json")))["props"]
CAT = {it["id"]: it for it in json.load(open(os.path.join(FAL, "data", "catalog.json")))["items"]}
ids = args or [k[5:] for k in PROPS if k.startswith("held_")]
TMP = os.path.join(T, "build", "held_review"); os.makedirs(TMP, exist_ok=True)
OUT = os.path.join(T, "shots", "fal-rebuild"); os.makedirs(OUT, exist_ok=True)
PX_PER_M = 300                                   # same scale for every model on a tile


def render(path, tag):
    """Front (-Y) and side (+X) views of a glb, textured, film the size of the model -> two PNGs + its size in metres."""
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
    out = []
    for nm, d, w_m in (("front", Vector((0, 1, 0)), mx.x - mn.x), ("side", Vector((-1, 0, 0)), mx.y - mn.y)):
        h_m = mx.z - mn.z; w_m = max(w_m, 0.04) + 0.04; hh = h_m + 0.04
        sc.render.resolution_x = max(8, int(w_m * PX_PER_M)); sc.render.resolution_y = max(8, int(hh * PX_PER_M))
        cam.ortho_scale = max(w_m, hh)
        c = (mn + mx) / 2
        co.location = c - d * 4; co.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
        f = os.path.join(TMP, f"{tag}_{nm}.png"); sc.render.filepath = f
        bpy.ops.render.render(write_still=True); out.append(f)
    return out, (mx - mn)


tiles = []
for fid in ids:
    it = CAT.get(fid); pid = "held_" + fid
    new = os.path.join(T, "models", "props", pid + ".glb")
    old = os.path.join(FAL, it.get("falFile", it["file"])) if it else None
    if not (it and os.path.exists(new) and old and os.path.exists(old)): print("RES skip", fid); continue
    (of, os_), (nf, ns) = render(old, fid + "_old"), render(new, fid + "_new")
    ims = [Image.open(p).convert("RGBA") for p in of + nf]
    H = max(im.height for im in ims) + 52; W = sum(im.width for im in ims) + 70
    tile = Image.new("RGB", (max(W, 360), H + 20), (34, 36, 42)); d = ImageDraw.Draw(tile)
    x = 10
    for k, im in enumerate(ims):
        if k == 2: d.line([(x + 10, 46), (x + 10, H)], fill=(90, 90, 100), width=2); x += 30
        tile.paste(im, (x, H - im.height), im); x += im.width + 5
    d.text((8, 4), f"{PROPS[pid]['name']}  ({fid})", fill=(243, 211, 140))
    d.text((10, 18), f"before: fal  {os_.z:.2f} m (left)", fill=(200, 200, 200))
    d.text((10, 32), f"after: Tabard  {ns.z:.2f} m (right)", fill=(150, 230, 150))
    tiles.append(tile); print("RES tile", fid)

# pack the tiles into sheets about 1800 px wide, rows of similar height
sheets, row, rows = [], [], []
def flush_sheet():
    global rows
    if not rows: return
    Wd = max(sum(t.width for t in r) + 4 * len(r) for r in rows); Hd = sum(max(t.height for t in r) + 4 for r in rows)
    s = Image.new("RGB", (Wd, Hd), (18, 18, 22)); y = 0
    for r in rows:
        x = 0
        for t in r: s.paste(t, (x, y)); x += t.width + 4
        y += max(t.height for t in r) + 4
    sheets.append(s); rows = []
for t in tiles:
    if row and sum(x.width for x in row) + t.width > 1800: rows.append(row); row = []
    row.append(t)
    if sum(max(x.height for x in r) for r in rows) > 1600: flush_sheet()
if row: rows.append(row)
flush_sheet()
for i, s in enumerate(sheets):
    p = os.path.join(OUT, f"held_before_after_{i + 1}.png"); s.save(p); print("RES sheet", p)
