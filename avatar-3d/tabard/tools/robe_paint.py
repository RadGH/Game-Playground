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

# ---------------------------------------------------------------- patterned gowns (O21, 2026-12-10)
# A gown painted "skin-tight down the legs" with a BUSY pattern (crowns, gold scrolls) came out of the bake as streaks: the
# skirt borrows each point's paint from the nearest leg point, so the pattern between and in front of the legs is dragged
# sideways, the hands leave skin blobs at the hips and an open robe's fur bands spread into a white apron. Plain gowns
# (velvet, wool, linen) are fine. For the gowns below the skirt box is rebuilt: the cloth from the painted UPPER ARM (clean
# pattern, the same painting), tiled at the skirt's own texel size (the box stretches 512 px round the hips, 160 px down
# to the ankles: about 0.7 x 0.4 of the arm's size); the bodice's front strip (an open robe's fur placket) continued down
# the front; a hem band; and the original's soft light and shade (blurred brightness) multiplied back in.
#   front: width in px of the torso_lower front strip carried down (0 = none) · hem: 'fur' (from that strip) or 'smooth'
#   (the original hem rows smoothed sideways) · hem_px: its height
GOWNS = {"civ_staterobe": {"front": 110, "hem": "fur", "hem_px": 20}, "civ_silkgown": {"front": 0, "hem": "smooth", "hem_px": 22}}
SCALE = (0.7, 0.4)
for outfit, g in GOWNS.items():
    p = os.path.join(B, f"{body}_{outfit}_atlas.png")
    if not os.path.exists(p): continue
    raw_p = os.path.join(B, f"{body}_{outfit}_gown_raw.png")
    done_p = os.path.join(B, f"{body}_{outfit}_gown_done.npy")   # the box this pass wrote: anything else = a fresh bake
    atlas = np.asarray(Image.open(p).convert("RGB")).copy()
    cur = atlas[y0:y0 + h, x0:x0 + w]
    if not os.path.exists(raw_p) or not os.path.exists(done_p) or not np.array_equal(np.load(done_p), cur): Image.fromarray(cur).save(raw_p)
    orig = np.asarray(Image.open(raw_p).convert("RGB")).astype(np.float32)
    ih, iw = h - 2 * m, w - 2 * m
    # 1. the cloth: the middle of the upper arm's box (away from the armpit and the box edges)
    # the cleanest window of either upper arm: fewest near-white (fur, cuffs), near-black (outside the layout) and skin pixels
    best = None
    for side in ("arm_upper_l", "arm_upper_r"):
        ax, ay, aw, ah = REG["regions"][side]["rect"]
        for wy in range(ay + 8, ay + ah - 8 - 96 + 1, 8):
            for wx in range(ax + 16, ax + aw - 16 - 150 + 1, 8):
                c = atlas[wy:wy + 96, wx:wx + 150].astype(np.float32)
                r_, g_, b_ = c[..., 0], c[..., 1], c[..., 2]
                bad = ((c.mean(axis=2) > 205) | (c.max(axis=2) < 35) | ((r_ > 170) & (g_ > 110) & (b_ > 80) & (r_ - b_ > 40) & (r_ - b_ < 110) & (g_ < 175))).mean()
                if best is None or bad < best[0]: best = (bad, wx, wy)
    _, wx, wy = best
    src = Image.fromarray(atlas[wy:wy + 96, wx:wx + 150])
    tw, th = max(8, round(src.width * SCALE[0])), max(8, round(src.height * SCALE[1]))
    tile = np.asarray(src.resize((tw, th), Image.LANCZOS)).astype(np.float32)
    tile2 = np.concatenate([tile, tile[:, ::-1]], axis=1)              # mirrored sideways: no hard seam where tiles meet
    reps = (ih // th + 2, iw // tile2.shape[1] + 2)
    big = np.tile(tile2, (reps[0], reps[1], 1))
    cloth = np.zeros((ih, iw, 3), np.float32)
    for r in range(reps[0] - 1):                                        # every other row half a tile across (a brick repeat)
        off = (tile2.shape[1] // 4) * (r % 2)
        cloth[r * th:(r + 1) * th] = big[r * th:(r + 1) * th, off:off + iw][: max(0, min(th, ih - r * th))]
    # soften the row joins
    for r in range(1, reps[0]):
        y = r * th
        if 2 <= y < ih - 2: cloth[y - 2:y + 2] = ndi.gaussian_filter(cloth[y - 4:y + 4], sigma=(1.5, 0, 0))[2:6]
    # 2. light and shade from the original (blurred brightness, its own mean = 1)
    lum = ndi.gaussian_filter(orig[m:h - m, m:w - m].mean(axis=2), 14)
    shade = np.clip(lum / max(1.0, float(np.median(lum))), 0.82, 1.12)[..., None]
    out = cloth * shade
    # 3. an open robe's fur placket down the front (the box's middle = the front): two soft fur bands with black
    #    tail-tips and a gold edge, in the painting's own fur and gold (the bodice's placket runs on the slant, so copying
    #    it down the skirt stepped)
    if g["front"]:
        tx, ty, tw2, th2 = REG["regions"]["torso_lower"]["rect"]
        tor = atlas[ty:ty + th2, tx:tx + tw2].reshape(-1, 3).astype(np.float32)
        furc = np.median(tor[tor.mean(axis=1) > 195], axis=0) if (tor.mean(axis=1) > 195).sum() > 50 else np.array([240, 236, 226], np.float32)
        yel = tor[(tor[:, 0] > 150) & (tor[:, 1] > 110) & (tor[:, 2] < 90)]
        goldc = np.median(yel, axis=0) if len(yel) > 50 else np.array([212, 166, 64], np.float32)
        fw = max(8, round(g["front"] * 0.5))
        rng = np.random.default_rng(7)
        noise = ndi.gaussian_filter(rng.normal(0, 1, (ih, fw)), (2.5, 0.8))
        col = furc[None, None, :] * (1 + 0.09 * noise / max(1e-6, noise.std()))[..., None]
        xs = np.arange(fw)[None, :]
        col *= (0.86 + 0.14 * np.sin(np.pi * ((xs % (fw // 2)) + 0.5) / (fw // 2)))[..., None]   # each band rounded
        col[:, fw // 2 - 1:fw // 2 + 1] *= 0.8                                                  # where the bands meet
        for xe in (0, 1, fw - 2, fw - 1): col[:, xe] = goldc                                     # the gold edges
        for band_x in (fw // 4, 3 * fw // 4):                                                    # the tail-tips
            for ty_ in range(6, ih - 6, 15):
                cx, cy = band_x + int(rng.integers(-2, 3)), ty_ + int(rng.integers(-2, 3))
                yy_, xx_ = np.mgrid[0:ih, 0:fw]
                tip = ((xx_ - cx) / 1.6) ** 2 + ((yy_ - cy) / 3.2) ** 2 < 1
                col[tip] = np.array([28, 26, 26], np.float32)
        strip = col
        x1 = iw // 2 - fw // 2
        a = np.ones(fw, np.float32); k = min(6, fw // 4); a[:k] = np.linspace(0, 1, k); a[-k:] = np.linspace(1, 0, k)
        out[:, x1:x1 + fw] = out[:, x1:x1 + fw] * (1 - a[None, :, None]) + col * a[None, :, None]
    # 4. the hem band
    hp = g["hem_px"]
    if g["hem"] == "fur" and g["front"]:                               # the same fur, drawn along the hem, a gold line over it
        nz = ndi.gaussian_filter(np.random.default_rng(11).normal(0, 1, (hp, iw)), (0.8, 2.5))
        band = furc[None, None, :] * (1 + 0.09 * nz / max(1e-6, nz.std()))[..., None]
        band *= (0.86 + 0.14 * np.sin(np.pi * (np.arange(hp)[:, None] + 0.5) / hp))[..., None]
        band[:2] = goldc
        yy_, xx_ = np.mgrid[0:hp, 0:iw]
        for tx_ in range(8, iw, 17):
            band[(((xx_ - tx_) / 3.2) ** 2 + ((yy_ - hp * 0.55) / 1.8) ** 2) < 1] = np.array([28, 26, 26], np.float32)
    else:
        band = ndi.uniform_filter(orig[h - m - hp:h - m, m:w - m], size=(1, 31, 1), mode="wrap")
    fade = np.linspace(0, 1, 4, dtype=np.float32)
    out[ih - hp:] = band
    out[ih - hp - 4:ih - hp] = out[ih - hp - 4:ih - hp] * (1 - fade[:, None, None] * 0.5) + band[:1] * (fade[:, None, None] * 0.5)
    res = orig.copy(); res[m:h - m, m:w - m] = np.clip(out, 0, 255)
    res[:m] = res[m]; res[h - m:] = res[h - m - 1]; res[:, :m] = res[:, m:m + 1]; res[:, w - m:] = res[:, w - m - 1:w - m]
    atlas[y0:y0 + h, x0:x0 + w] = res.astype(np.uint8)
    Image.fromarray(atlas).save(p)
    np.save(done_p, atlas[y0:y0 + h, x0:x0 + w])
    print(f"RES gown {body}/{outfit}: skirt rebuilt from the painted cloth (tile {tw}x{th}{', front strip' if g['front'] else ''}, hem {g['hem']})")
