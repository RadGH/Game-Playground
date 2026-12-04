"""Tabard: trousers down to low shoes — clean the inner shins (farm wardrobe 2026-12-03).

    $PY tools/shin_fill.py <body> <outfit…>

The inner shin is hidden between the legs in all four painted views, so the bake fills it from its nearest seen
neighbours — the boot top just below it — and a tan or black boot-coloured streak runs up the inside of the jeans
(first seen on the Plaid flannel shirt's jeans). Per shin box (data/regions.json leg_lower_l / _r: the ankle is at the
box's TOP edge): the trouser colour is taken from the knee end, the shoe colour from the ankle end; every pixel more
than ANKLE of the box height above the ankle that leans toward the shoe colour (along the line between the two) takes the
cloth from the other side of the same leg (half the box across: the outer shin), else the nearest clean pixel. A box
whose ends are alike (bare legs) is left alone, and so is an outfit whose boots are tall (items.json feet `tall`). Run by tools/bake-outfits.sh on the farm outfits.
In/out: build/<body>_<outfit>_atlas.png (after the bake, before publishing). Safe to run more than once.
"""
import json, os, sys
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

T = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
REG = json.load(open(os.path.join(T, "data", "regions.json"), encoding="utf-8"))
ANKLE = 0.22
ITEMS = json.load(open(os.path.join(T, "data", "items.json"), encoding="utf-8"))["items"]
TALL = {it["paint"] for it in ITEMS.values() if it.get("slot") == "feet" and it.get("tall") and it.get("paint")}   # tall boots: the shin IS the boot
body = sys.argv[1]
for outfit in sys.argv[2:]:
    if outfit in TALL: continue
    p = os.path.join(T, "build", f"{body}_{outfit}_atlas.png")
    if not os.path.exists(p): continue
    im = np.asarray(Image.open(p).convert("RGB")).astype(np.float32).copy()
    fixed = 0
    for box in ("leg_lower_l", "leg_lower_r"):
        x, y, w, h = REG["regions"][box]["rect"]
        B = im[y:y + h, x:x + w]; painted = B.sum(2) > 24
        n = max(4, h // 8)
        trou = np.median(B[-n:][painted[-n:]], 0); shoe = np.median(B[:n][painted[:n]], 0)
        if np.linalg.norm(trou - shoe) < 40: continue                 # shoe and trousers alike: nothing to tell apart
        dt = np.linalg.norm(B - trou, axis=2); ds = np.linalg.norm(B - shoe, axis=2)
        rows = np.arange(h)[:, None] > ANKLE * h
        sv = shoe - trou; tt = ((B - trou) @ sv) / (sv @ sv)          # 0 = the trouser colour, 1 = the shoe colour (mixes in between)
        bad = painted & rows & (tt > 0.3)
        good = painted & (tt < 0.15)
        if not bad.any() or not good.any(): continue
        bad = ndi.binary_dilation(bad, iterations=2) & painted & rows
        _, (iy, ix) = ndi.distance_transform_edt(~good, return_indices=True)
        src = B[iy, ix]
        # the cloth from the other side of the same leg (half the box across: the outer shin), else the nearest clean pixel
        opp = np.roll(B, w // 2, axis=1); okk = np.roll(good, w // 2, axis=1)
        new = np.where(okk[..., None], opp, src)
        B[bad] = new[bad]; fixed += int(bad.sum())
        im[y:y + h, x:x + w] = B
    Image.fromarray(im.astype(np.uint8)).save(p)
    print(f"RES shin {body}/{outfit}: {fixed} px")
