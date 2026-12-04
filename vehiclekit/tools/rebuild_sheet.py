"""Vehicle Kit (K2): before / after sheets from tests/rebuild-shots.mjs — per model a row: old 3/4 | new 3/4 | old in
Larkfield's camera | new in Larkfield's camera.
    python vehiclekit/tools/rebuild_sheet.py  → shots/rebuild/sheet_<group>.png"""
import os
from PIL import Image, ImageDraw, ImageFont
KIT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
S = os.path.join(KIT, "shots", "rebuild")
GROUPS = {"vehicles": ["bicycle", "hatchback", "pickup", "jeep", "boxtruck"], "tractors_trailers": ["tractor_red", "tractor_cab", "trailer", "livestock_trailer"],
          "attachments_1": ["tiller", "wide_tiller", "seeder", "waterer"], "attachments_2": ["harvester", "mower", "log_grapple", "snow_plough"]}
W, H, HEAD = 360, 256, 30
try: F = ImageFont.truetype("arial.ttf", 18); f2 = ImageFont.truetype("arial.ttf", 14)
except OSError: F = f2 = ImageFont.load_default()
for g, ids in GROUPS.items():
    cols = [("before", "tq", "OLD 3/4"), ("after", "tq", "NEW 3/4"), ("before", "game", "OLD, game camera"), ("after", "game", "NEW, game camera")]
    sheet = Image.new("RGB", (W * 4, HEAD + len(ids) * (H + 22)), (24, 26, 30)); d = ImageDraw.Draw(sheet)
    for c, (_, _, t) in enumerate(cols): d.text((c * W + 8, 6), t, fill=(235, 235, 235), font=F)
    for r, i in enumerate(ids):
        y = HEAD + r * (H + 22)
        d.text((8, y + 2), i.replace("_", " "), fill=(250, 210, 120), font=f2)
        for c, (lab, v, _) in enumerate(cols):
            p = os.path.join(S, lab, f"{i}_{v}.png")
            if not os.path.exists(p): continue
            im = Image.open(p).convert("RGB"); im.thumbnail((W - 6, H - 4))
            sheet.paste(im, (c * W + 3 + (W - 6 - im.width) // 2, y + 20))
    sheet.save(os.path.join(S, f"sheet_{g}.png")); print("sheet", g)
