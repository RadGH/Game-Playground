"""Tabard: repaint the robe skirt's box in code so a robe painted from a TROUSERS outfit does not show the trousers.

    python3 tools/robe_paint.py <body> [--debug]

The robe (data/regions.json geosets.robe) borrows its paint from the nearest body point (tb_bake.py), so a robe whose
item paints from an outfit with trousers (Wanderer's Robe = `cloth`) copied the trouser leg seams and the gap between
the legs: thin vertical lines down the skirt (owner list, round 2). Per robe box this keeps everything wider than
~SEAM_PX (the cloth, the shading, a wide front panel, the hem and belt, which run across) and removes thin vertical
features: a wide horizontal median gives the seam-free cloth, the fine grain (weave, brush strokes) is added back
from the original except on the seams themselves. Outfits painted as a gown (`sage`, the Mossgrove dress: its
piping belongs to the dress) are left alone — list in TROUSERS below.

In/out: build/<body>_<outfit>_atlas.png (after tools/head_clean.py, before tools/publish.py). Safe to run again: the
untouched robe box is kept as build/<body>_<outfit>_robe_raw.png the first time.
--debug writes build/<body>_<outfit>_robe_debug.png (before | seams found | after).
"""
import json, os, sys
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

T = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
B = os.path.join(T, "build")
body = sys.argv[1]
REG = json.load(open(os.path.join(T, "data", "regions.json")))
ITEMS = json.load(open(os.path.join(T, "data", "items.json")))["items"]
# outfits that have trousers under the skirt (their robe must not copy the legs); a gown-like outfit is left out
TROUSERS = {"cloth", "leather", "plate", "mail", "bellflower_robe", "moonquill_robe", "sunmantle_robe", "thornbloom_robe", "starweaver_robe", "pilgrim_robe", "wayfarer_robe", "grove_robe", "lanternwick_robe"}   # *_robe: a plain skirt below the waist (2026-12-02; armour sets 2 robes 2026-12-03)
FLECKS = {"bellflower_robe", "moonquill_robe", "sunmantle_robe", "thornbloom_robe", "starweaver_robe", "pilgrim_robe", "wayfarer_robe", "grove_robe", "lanternwick_robe"}   # plain skirts: small light spots are flecks (2026-12-03)
SEAM_PX = 24          # vertical features narrower than this (in the 512-wide box ≈ 360°) are seams
FRONT_KEEP = (40, 0.45)   # kept as painted: ± this many px round the box's middle (the front), top share of the rows
x0, y0, w, h = REG["geosets"]["robe"]["rect"]
m = 4                 # the box's own margin (tb_geo.build)

robe_outfits = sorted({it.get("paint") for it in ITEMS.values() if "robe" in it.get("geosets", [])} & TROUSERS)
for outfit in robe_outfits:
    p = os.path.join(B, f"{body}_{outfit}_atlas.png")
    if not os.path.exists(p): continue
    raw_p = os.path.join(B, f"{body}_{outfit}_robe_raw.png")
    atlas = np.asarray(Image.open(p).convert("RGB")).copy()
    if not os.path.exists(raw_p): Image.fromarray(atlas[y0:y0 + h, x0:x0 + w]).save(raw_p)
    box = np.asarray(Image.open(raw_p).convert("RGB")).astype(np.float32)
    inner = box[m:h - m, m:w - m]
    # the skirt wraps round: pad sideways with the other end so the back seam column is treated like any other
    pad = SEAM_PX
    wrap = np.concatenate([inner[:, -pad:], inner, inner[:, :pad]], axis=1)
    med = ndi.median_filter(wrap, size=(1, SEAM_PX + 1, 1), mode="nearest")
    med = ndi.uniform_filter(med, size=(3, 3, 1), mode="nearest")      # soften the median's flat steps
    fine = wrap - ndi.gaussian_filter(wrap, sigma=(1.5, 1.5, 0))
    dev = np.abs(wrap - med).sum(axis=2)
    seam = ndi.binary_dilation(dev > 45, iterations=2)
    keep = 1.0 - ndi.gaussian_filter(seam.astype(np.float32), 1.5)
    out = med + fine * keep[..., None] * 0.9
    out = np.clip(out[:, pad:-pad], 0, 255)
    # the front panel under the belt (a buckle pendant hanging down the middle of the box = the front) is narrow too,
    # but it belongs to the robe: keep the original there, fading out over a few pixels (2026-12-01, PC rebuild: the
    # median had smeared the man's gold pendant into a brown blob)
    ih, iw = out.shape[:2]
    yy, xx = np.mgrid[0:ih, 0:iw]
    prot = (np.abs(xx - iw / 2) < FRONT_KEEP[0]) & (yy < ih * FRONT_KEEP[1])
    prot = ndi.gaussian_filter(prot.astype(np.float32), 3)[..., None]
    out = out * (1 - prot) + inner * prot
    # stray light flecks (2026-12-03, Bellflower: two cream dabs on the skirt at hip height, the sash's tails projected
    # onto the skirt): any small spot much lighter than the cloth around it (a wide median) takes the cloth's colour —
    # also inside the kept front panel. Only for FLECKS (a plain skirt): on the Wanderer's Robe it ate the gold pendant. Big light shapes (a hem band across, a wide panel) are wider than the median.
    bg = ndi.median_filter(out, size=(25, 41, 1), mode="nearest") if outfit in FLECKS else out
    light = (out.mean(axis=2) - bg.mean(axis=2)) > 20
    lab, nl = ndi.label(light); sizes = ndi.sum(light, lab, range(1, nl + 1))
    small = np.isin(lab, [i + 1 for i, s in enumerate(sizes) if s < 900])
    fl = ndi.gaussian_filter(ndi.binary_dilation(small, iterations=3).astype(np.float32), 1.5)[..., None]
    out = out * (1 - fl) + bg * fl
    print(f"RES robe {body}/{outfit}: {int(small.sum())} px of light flecks cleaned")
    res = box.copy(); res[m:h - m, m:w - m] = out
    res[:m] = res[m]; res[h - m:] = res[h - m - 1]; res[:, :m] = res[:, m:m + 1]; res[:, w - m:] = res[:, w - m - 1:w - m]
    atlas[y0:y0 + h, x0:x0 + w] = res.astype(np.uint8)
    Image.fromarray(atlas).save(p)
    print(f"RES robe {body}/{outfit}: {seam[:, pad:-pad].mean() * 100:.1f}% of the skirt was seam, repainted")
    if "--debug" in sys.argv:
        sm = np.zeros_like(box); sm[m:h - m, m:w - m] = seam[:, pad:-pad, None] * 255
        Image.fromarray(np.concatenate([box, sm, res], 0).astype(np.uint8)).save(os.path.join(B, f"{body}_{outfit}_robe_debug.png"))
