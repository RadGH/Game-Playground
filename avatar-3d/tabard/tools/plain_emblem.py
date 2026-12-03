# Tabard banners: an emblem-free copy of a prop's painting, swapped in by js/brand.js while a banner shows (brand-areas.json
# `plain`), so an old painted emblem bigger than the banner field never ghosts round the banner (2026-12-03: the
# Tattered Wayfarer's tree, the Crimson Herald's stag and antlers).
#   python tools/plain_emblem.py            all entries in JOBS
#   python tools/plain_emblem.py <prop id>  one
# How: take the painting out of models/props/<id>.glb, mark the emblem by its colour (gold: hue 22-62°, saturated, not dark)
# inside a box in texture pixels, grow the mark to swallow its outline and shadow, fill it from the cloth around it
# (normalised blur at growing sizes), add soft vertical cloth streaks at the cloth's own grain strength, blend the edge.
# Writes models/props/<id>_plain.webp and build/<id>_plain_mask.png (look at both).
import json, os, struct, sys, io
import numpy as np
from PIL import Image
from scipy import ndimage as nd

T = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# prop id -> (box x0, y0, x1, y1 in the 512² texture, grow px). Boxes keep clear of the painted borders.
JOBS = {
    "cape_wayfarer": ((55, 205, 285, 462), 12),
    "cape_crimson": ((60, 125, 272, 482), 12),
}


def glb_image(path):
    b = open(path, "rb").read()
    jl = struct.unpack_from("<I", b, 12)[0]
    J = json.loads(b[20:20 + jl]); off = 20 + jl + 8
    bv = J["bufferViews"][J["images"][0]["bufferView"]]
    return Image.open(io.BytesIO(b[off + bv.get("byteOffset", 0): off + bv.get("byteOffset", 0) + bv["byteLength"]])).convert("RGB")


def plain(img, box, grow):
    im = np.asarray(img).astype(np.float32)
    hsv = np.asarray(img.convert("HSV")).astype(np.float32)
    H, Sa, V = hsv[..., 0] * 360 / 255, hsv[..., 1] / 255, hsv[..., 2]
    gold = (H > 22) & (H < 62) & (Sa > 0.3) & (V > 60)
    x0, y0, x1, y1 = box
    inbox = np.zeros_like(gold); inbox[y0:y1, x0:x1] = True
    m = nd.binary_closing(gold & inbox, iterations=2)
    m = nd.binary_dilation(m, iterations=grow) & inbox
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
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8)), Image.fromarray((m * 255).astype(np.uint8))


for pid in (sys.argv[1:] or JOBS):
    box, grow = JOBS[pid]
    out, mask = plain(glb_image(os.path.join(T, "models", "props", f"{pid}.glb")), box, grow)
    dst = os.path.join(T, "models", "props", f"{pid}_plain.webp")
    out.save(dst, quality=88, method=6)
    os.makedirs(os.path.join(T, "build"), exist_ok=True)
    mask.save(os.path.join(T, "build", f"{pid}_plain_mask.png"))
    print("RES", dst, int(np.asarray(mask).astype(bool).sum()), "px filled")
