# Tabard banners: an emblem-free copy of a prop's painting, swapped in by js/brand.js while a banner shows (brand-areas.json
# `plain`), so an old painted emblem bigger than the banner field never ghosts round the banner (2026-12-03: the
# Tattered Wayfarer's tree, the Crimson Herald's stag and antlers).
#   python tools/plain_emblem.py            all entries in JOBS
#   python tools/plain_emblem.py <prop id>  one
# How: take the painting out of models/props/<id>.glb, mark the emblem by its colour (gold: hue 22-62°, saturated, not dark)
# inside a box in texture pixels, grow the mark to swallow its outline and shadow, fill it from the cloth around it
# (normalised blur at growing sizes), add soft vertical cloth streaks at the cloth's own grain strength, blend the edge.
# Shields (2026-12-03): other kinds of mark (JOBS dict entries: studs, offblue) for painted detail that is not gold.
# Writes models/props/<id>_plain.webp and build/<id>_plain_mask.png (look at both). A prop with the G21 clean mesh: writes
# build/prop_<id>_plain_proj.png instead — run tools/blender/tb_relayout.py <id> after it (that writes the .webp).
import json, os, struct, sys, io
import numpy as np
from PIL import Image
from scipy import ndimage as nd

T = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# prop id -> (box x0, y0, x1, y1 in the 512² texture, grow px). Boxes keep clear of the painted borders.
JOBS = {
    "cape_wayfarer": ((55, 205, 285, 462), 12),
    "cape_crimson": ((60, 125, 272, 482), 12),
    # weapons-round nits (2026-12-03): painted detail that showed through a banner. Other ways to find it than gold:
    # studs = small bright brass bumps on the leather (brighter than their surroundings), inside the face disc minus the
    # boss, plus the studs' own geometry island (filled with the face's mean leather); offblue = everything on the
    # pavise's blue face that is not blue (the painted ridge line and the white chevron).
    "wpn_shield_targe": {"kind": "studs", "disc": (128, 383, 118), "hole": 48, "grow": 7, "island": (252, 85, 425, 510)},
    "wpn_shield_pavise": {"kind": "offblue", "box": (216, 100, 377, 490), "grow": 5},
}


def glb_image(path):
    b = open(path, "rb").read()
    jl = struct.unpack_from("<I", b, 12)[0]
    J = json.loads(b[20:20 + jl]); off = 20 + jl + 8
    bv = J["bufferViews"][J["images"][0]["bufferView"]]
    return Image.open(io.BytesIO(b[off + bv.get("byteOffset", 0): off + bv.get("byteOffset", 0) + bv["byteLength"]])).convert("RGBA")   # keep the alpha: torn hems / cut-outs must stay see-through


def marks(img, job):
    """(mark, inbox): the pixels to paint over and the region the fill may trust, for one JOBS entry."""
    hsv = np.asarray(img.convert("HSV")).astype(np.float32)
    H, Sa, V = hsv[..., 0] * 360 / 255, hsv[..., 1] / 255, hsv[..., 2]
    if isinstance(job, tuple):                       # (box, grow): a gold emblem inside a box
        (x0, y0, x1, y1), grow = job
        gold = (H > 22) & (H < 62) & (Sa > 0.3) & (V > 60)
        inbox = np.zeros_like(gold); inbox[y0:y1, x0:x1] = True
        m = nd.binary_closing(gold & inbox, iterations=2)
        return nd.binary_dilation(m, iterations=grow) & inbox, inbox
    yy, xx = np.mgrid[:H.shape[0], :H.shape[1]]
    if job["kind"] == "studs":
        cx, cy, r = job["disc"]
        inbox = ((xx - cx) ** 2 + (yy - cy) ** 2 < r ** 2) & ~((xx - cx) ** 2 + (yy - cy) ** 2 < job["hole"] ** 2)
        bump = (V - nd.gaussian_filter(V, 5) > 14) & (H > 22) & (H < 60) & (Sa > 0.45)
        m = nd.binary_opening(bump & inbox, iterations=1)
        return nd.binary_dilation(m, iterations=job["grow"]) & inbox, inbox
    if job["kind"] == "offblue":
        x0, y0, x1, y1 = job["box"]
        inbox = np.zeros(H.shape, bool); inbox[y0:y1, x0:x1] = True
        blue = (H > 185) & (H < 245) & (Sa > 0.12)
        m = nd.binary_opening(inbox & ~blue, iterations=1)
        return nd.binary_dilation(m, iterations=job["grow"]) & inbox, inbox
    raise ValueError(job["kind"])


def plain(img, job):
    im = np.asarray(img).astype(np.float32)
    m, inbox = marks(img, job)
    keep = (~nd.binary_dilation(m, iterations=4)) & (im.max(-1) > 12)   # cloth we trust: clear of the emblem, not background
    w = keep.astype(np.float32)
    fill = np.zeros_like(im)
    left = nd.binary_dilation(m, iterations=4)   # the soft edge reaches past the mark: fill there too (else it blends to black)
    for sig in (4, 8, 16, 32):
        den = nd.gaussian_filter(w, sig)
        num = np.stack([nd.gaussian_filter(im[..., c] * w, sig) for c in range(3)], -1)
        est = num / np.maximum(den, 1e-6)[..., None]
        ok = left & (den > 0.15)
        fill[ok] = est[ok]; left &= ~ok
    fill[left] = est[left]
    hp = im - np.stack([nd.gaussian_filter(im[..., c], 3) for c in range(3)], -1)
    sd = float(np.sqrt((hp[keep & inbox] ** 2).mean()))
    nz = nd.gaussian_filter(np.random.default_rng(7).standard_normal(im.shape[:2]), (6, 1.2))
    fill = fill * (1 + (nz / (nz.std() + 1e-6) * sd * 0.8)[..., None] / 128)
    a = nd.gaussian_filter(m.astype(np.float32), 1.2)[..., None]
    out = im * (1 - a) + fill * a
    if isinstance(job, dict) and job.get("island"):    # the studs' own geometry: the face's leather instead of brass
        x0, y0, x1, y1 = job["island"]
        hsv = np.asarray(img.convert("HSV")).astype(np.float32)
        isl = np.zeros(m.shape, bool); isl[y0:y1, x0:x1] = True
        brass = isl & (hsv[..., 0] * 360 / 255 > 22) & (hsv[..., 0] * 360 / 255 < 60) & (hsv[..., 1] > 0.4 * 255) & (hsv[..., 2] > 90)
        brass = nd.binary_dilation(brass, iterations=1) & isl & (im.max(-1) > 12)
        mean = im[keep & inbox].mean(0)
        out[brass] = mean * (1 + nz[brass, None] * sd * 0.8 / 128 / (nz.std() + 1e-6))
        m = m | brass
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8)), Image.fromarray((m * 255).astype(np.uint8))


RL = json.load(open(os.path.join(T, "data", "relayout.json"), encoding="utf-8"))
for pid in (sys.argv[1:] or JOBS):
    # G21: a prop that gets the clean mesh (tools/blender/tb_relayout.py, every prop not in relayout.json optOut) has a
    # new texture layout, so the boxes above (texture pixels) are read on the projected painting's layout
    # (build/prop_<id>_tex.png) and the result goes to build/prop_<id>_plain_proj.png; tb_relayout.py <id> then moves it
    # onto the clean layout as models/props/<id>_plain.webp (run it after this)
    proj = pid not in RL.get("optOut", {})
    src = Image.open(os.path.join(T, "build", f"prop_{pid}_tex.png")).convert("RGBA") if proj else glb_image(os.path.join(T, "models", "props", f"{pid}.glb"))
    out, mask = plain(src.convert("RGB"), JOBS[pid])
    out.putalpha(src.getchannel("A"))                # the plain copy keeps the painting's cut-outs (else they go black)
    dst = os.path.join(T, "build", f"prop_{pid}_plain_proj.png") if proj else os.path.join(T, "models", "props", f"{pid}_plain.webp")
    if proj: out.save(dst)
    else: out.save(dst, quality=88, method=6, exact=True)   # RGBA -> WebP with alpha
    os.makedirs(os.path.join(T, "build"), exist_ok=True)
    mask.save(os.path.join(T, "build", f"{pid}_plain_mask.png"))
    print("RES", dst, int(np.asarray(mask).astype(bool).sum()), "px filled")
