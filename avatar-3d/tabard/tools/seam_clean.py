"""Tabard: smooth a painted feature that lands on a texture box's wrap seam, where the two halves never line up.

    python3 tools/seam_clean.py <body>

A box that wraps round the body (data/regions.json `wrap`) is cut once (`seam`: the back for the torso); a feature
Codex painted right on that line — Highmoor's back-plate ridge (2026-12-03) — is projected onto both edges of the
box and shows on the model as two bright lines a few millimetres apart (a doubled crease). Per outfit and box listed
in SEAMS, every row's last R and first R painted pixels are replaced by a blend from the colour just outside that band
on one side to the colour just outside it on the other, so the back reads as one plain plate. Rows outside the
painted box (black padding) are left alone.
In/out: build/<body>_<outfit>_atlas.png (after robe_paint, before tools/publish.py). Safe to run more than once.
"""
import json, os, sys
import numpy as np
from PIL import Image

T = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REG = json.load(open(os.path.join(T, "data", "regions.json")))["regions"]
# per outfit, per body: the boxes to smooth (the woman's Highmoor back has one clean ridge line, left as painted;
# smoothing her back band made a pale patch where the island edge is not the cut)
SEAMS = {"highmoor": {"male": ["torso_upper"]}}
R = 30
body = sys.argv[1]
for outfit, per_body in SEAMS.items():
    if os.environ.get("OUTFITS") and outfit not in os.environ["OUTFITS"].split(): continue   # rebuild-body.sh OUTFITS=: only re-baked atlases (not idempotent: twice smears the band)
    boxes = per_body.get(body, [])
    if not boxes: continue
    p = os.path.join(T, "build", f"{body}_{outfit}_atlas.png")
    if not os.path.exists(p): continue
    a = np.asarray(Image.open(p).convert("RGB")).astype(np.float32).copy()
    for name in boxes:
        x0, y0, w, h = REG[name]["rect"]
        box = a[y0:y0 + h, x0:x0 + w]
        n = 0
        for y in range(h):
            on = np.nonzero(box[y].sum(axis=1) > 30)[0]          # the painted part of this row (the island may not fill the box)
            if len(on) < 4 * R: continue
            xl, xr = on[0], on[-1]                               # the two edges of the cut
            lft, rgt = box[y, xr - R].copy(), box[y, xl + R].copy()   # just outside the band, either side of the cut
            for k in range(2 * R):                               # xr-R+1 .. xr, then xl .. xl+R-1
                u = (k + 1) / (2 * R + 1); x = xr - R + 1 + k if k < R else xl + k - R
                box[y, x] = lft * (1 - u) + rgt * u
            n += 1
        a[y0:y0 + h, x0:x0 + w] = box
        print(f"RES seam {body}/{outfit}/{name}: {n} rows smoothed")
    Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).save(p)
