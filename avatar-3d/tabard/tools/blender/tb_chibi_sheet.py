# Tabard weapons round (2026-12-03, checklist items 4 + 7): before / after sheets — each new Tabard weapon / held item
# (data/props.json round "weapons-2026-12-03") next to the Chibi 2.6 original it recreates (props.json `chibi`, the
# Armory's thumbnail from tests/qa-chibi-thumbs.mjs in build/chibi_thumbs/), or marked "original design".
#
#   blender -b --python tb_chibi_sheet.py -- [prop id …]   -> shots/chibi-weapons/chibi_before_after_<n>.png
#
# Tile: the Chibi picture (left, its own framing), then the Tabard model front + side at one scale (300 px per metre).
import bpy, json, os, sys
from mathutils import Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tb_lib as L
from PIL import Image, ImageDraw

args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
T = L.TABARD
PROPS = json.load(open(os.path.join(T, "data", "props.json")))["props"]
ids = args or [k for k, p in PROPS.items() if p.get("round") == "weapons-2026-12-03"]
TMP = os.path.join(T, "build", "chibi_review"); os.makedirs(TMP, exist_ok=True)
THUMBS = os.path.join(T, "build", "chibi_thumbs")
OUT = os.path.join(T, "shots", "chibi-weapons"); os.makedirs(OUT, exist_ok=True)
PX_PER_M = 300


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
for pid in ids:
    pr = PROPS[pid]; glb = os.path.join(T, "models", "props", pid + ".glb")
    if not os.path.exists(glb): print("RES skip (no model)", pid); continue
    files, size = render(glb, pid)
    ims = [Image.open(p).convert("RGBA") for p in files]
    H = max(310, max(im.height for im in ims)) + 52
    th = os.path.join(THUMBS, f"{pr.get('chibi', '')}.png")
    before = None
    if pr.get("chibi") and os.path.exists(th):   # the Chibi piece alone (tests/qa-chibi-thumbs.mjs): crop to it
        im = Image.open(th).convert("RGB")
        px = im.load(); W0, H0 = im.size; xs, ys = [], []
        for yy in range(0, H0, 2):                       # the piece: warm or bright pixels (the stage is dark blue-grey)
            for xx in range(0, W0, 2):
                r, g, b = px[xx, yy]
                if r - b > 22 or max(r, g, b) > 125: xs.append(xx); ys.append(yy)
        if len(xs) > 20:
            m = 14; im = im.crop((max(0, min(xs) - m), max(0, min(ys) - m), min(W0, max(xs) + m), min(H0, max(ys) + m)))
        k = min(220 / im.width, 300 / im.height); im = im.resize((max(1, int(im.width * k)), max(1, int(im.height * k)))); before = im.convert("RGBA")
    W = 240 + sum(im.width for im in ims) + 50
    tile = Image.new("RGB", (max(W, 420), H + 20), (34, 36, 42)); d = ImageDraw.Draw(tile)
    if before: tile.paste(before, (10, 50), before)
    else: d.text((40, 150), "original design\n(no Chibi model)", fill=(170, 170, 180))
    d.line([(240, 46), (240, H)], fill=(90, 90, 100), width=2)
    x = 255
    for im in ims: tile.paste(im, (x, H - im.height), im); x += im.width + 8
    d.text((8, 4), f"{pr['name']}  ({pr.get('type', '')})", fill=(243, 211, 140))
    d.text((10, 18), f"before: Chibi 2.6 {pr['chibi']}" if pr.get("chibi") else "before: none", fill=(200, 200, 200))
    d.text((250, 32), f"after: Tabard {pid}  {size.z:.2f} m tall, front + side", fill=(150, 230, 150))
    tiles.append(tile); print("RES tile", pid)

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
    if row and sum(x.width for x in row) + t.width > 1900: rows.append(row); row = []
    row.append(t)
    if sum(max(x.height for x in r) for r in rows) > 1600: flush_sheet()
if row: rows.append(row)
flush_sheet()
for i, s in enumerate(sheets):
    p = os.path.join(OUT, f"chibi_before_after_{i + 1}.png"); s.save(p); print("RES sheet", p)
