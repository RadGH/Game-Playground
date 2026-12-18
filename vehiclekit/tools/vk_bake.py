"""Vehicle Kit (K2): project a model's painting back onto its clean UV layout.
    python vehiclekit/tools/vk_bake.py <id…> [--size 512] [--clay]
Every texel of the layout is a point on the model; each of the five views paints it where its camera sees that point
(depth test against the view's own depth picture) and faces it squarely (facing^5); the views are blended by those
weights. Points no view sees take the nearest seen colour. Body-colour and second-colour faces (role paint / trim) are
then turned into an even light shade of themselves (their own light and shade kept, the hue taken out), so the game
tints them with any swatch (data/paints.json) — the colour swap is never a new picture.
--clay bakes the clay sheet instead of the painting (a check of the projection before paying for paint).
--trust front,back (R9): use these views as painted, without the alignment's rescale — for a view whose measured box is
thrown off by a thin part at its edge (the helicopter's tail-rotor tips) when the painting sits on the clay by eye.
Out: build/<id>_tex.png (+ build/<id>_role.png: red = paint, green = trim)."""
import json, os, sys
import numpy as np
from PIL import Image
from scipy import ndimage
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from vk_scene import VIEWS, BUILD, REF, load, world_tris, smooth_normals
from vk_align import align


def bilinear(img, x, y):
    H, W = img.shape[:2]
    x = np.clip(x - 0.5, 0, W - 1.001); y = np.clip(y - 0.5, 0, H - 1.001)
    x0 = np.floor(x).astype(int); y0 = np.floor(y).astype(int); fx = (x - x0)[:, None]; fy = (y - y0)[:, None]
    return (img[y0, x0] * (1 - fx) * (1 - fy) + img[y0, x0 + 1] * fx * (1 - fy) + img[y0 + 1, x0] * (1 - fx) * fy + img[y0 + 1, x0 + 1] * fx * fy)


TRUST = set()


def _sheet(id_, tag, clay):
    """one paint sheet: its placement, depth pictures, the picture and the alignment ("" = the model, "_marks" = H7's marks)"""
    meta = json.load(open(os.path.join(BUILD, id_ + tag + "_views.json")))
    bufs = np.load(os.path.join(BUILD, id_ + tag + "_views.npz"))
    src = os.path.join(REF, id_, ("marks_base.png" if clay else "marks.png") if tag else ("base.png" if clay else "paint.png"))
    pic = np.asarray(Image.open(src).convert("RGB")).astype(np.float64) / 255
    if pic.shape[1] != meta["size"][0] or pic.shape[0] != meta["size"][1]:
        pic = np.asarray(Image.open(src).convert("RGB").resize(tuple(meta["size"]), Image.LANCZOS)).astype(np.float64) / 255
    if clay: al = {k: {"sx": 1, "sy": 1, "dx": 0, "dy": 0} for k in VIEWS}
    else:
        align(id_, None, tag); al = json.load(open(os.path.join(BUILD, id_ + tag + "_align.json")))
        for k in TRUST: al[k] = {"sx": 1, "sy": 1, "dx": 0, "dy": 0}
    return meta, bufs, pic, al


def _sample(p, n, sheet):
    """every view's colour at the points p (normals n), weighted by how squarely the view sees each"""
    meta, bufs, pic, al = sheet
    acc = np.zeros((len(p), 3)); wsum = np.zeros(len(p))
    ppm = meta["ppm"]; tol = 0.03 + 2.5 / ppm
    for k, (d, h, v) in VIEWS.items():
        d, h, v = np.array(d, float), np.array(h, float), np.array(v, float)
        V = meta["views"][k]; zb = bufs[k + "_z"]
        px = (p @ h - V["hmin"]) * ppm + V["pad"]; py = (V["vmax"] - p @ v) * ppm + V["pad"]; dep = p @ d
        ix = np.clip(px.astype(int), 0, V["w"] - 1); iy = np.clip(py.astype(int), 0, V["h"] - 1)
        # seen: nothing nearer the camera at this pixel (the max over a 3 x 3 patch would hide edges; one pixel + tolerance)
        vis = dep >= zb[iy, ix] - tol
        f = np.clip(n @ d, 0, 1)
        w = np.where(vis & (f > 0.12), f ** 5, 0.0)
        a = al[k]; sx_, sy_ = V["x"] + px, V["y"] + py
        col = bilinear(pic, sx_ * a["sx"] + a["dx"], sy_ * a["sy"] + a["dy"])
        acc += col * w[:, None]; wsum += w
    return acc, wsum


def bake(id_, size=512, clay=False):
    M = load(id_)
    # the bake triangles with their UVs, in bake placement (same order as the pieces' own lists)
    P, hint, role, own, items = world_tris(M, "bake")
    UV = np.concatenate([np.array(M["pieces"][k]["uv"]).reshape(-1, 3, 2) for k, _ in items])
    N = smooth_normals(P)
    is_mark = np.array([k.startswith("mark:") for k, _ in items])
    T = size
    pos = np.zeros((T, T, 3)); nrm = np.zeros((T, T, 3)); cov = np.zeros((T, T), bool); rl = np.zeros((T, T), np.int8); mk = np.zeros((T, T), bool)
    for i in range(len(P)):
        a, b, c = UV[i, 0] * T, UV[i, 1] * T, UV[i, 2] * T
        a = (a[0], T - a[1]); b = (b[0], T - b[1]); c = (c[0], T - c[1])
        x0, x1 = int(max(0, np.floor(min(a[0], b[0], c[0])))), int(min(T - 1, np.ceil(max(a[0], b[0], c[0]))))
        y0, y1 = int(max(0, np.floor(min(a[1], b[1], c[1])))), int(min(T - 1, np.ceil(max(a[1], b[1], c[1]))))
        den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(den) < 1e-12 or x1 < x0 or y1 < y0: continue
        xs, ys = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
        l0 = ((b[1] - c[1]) * (xs - c[0]) + (c[0] - b[0]) * (ys - c[1])) / den
        l1 = ((c[1] - a[1]) * (xs - c[0]) + (a[0] - c[0]) * (ys - c[1])) / den
        l2 = 1 - l0 - l1
        e = -0.6 / max(1.0, np.sqrt(abs(den)))   # a little conservative: texels touching the edge count
        ins = (l0 >= e) & (l1 >= e) & (l2 >= e)
        if not ins.any(): continue
        L = np.stack([l0, l1, l2], -1)[ins]
        yy, xx = np.nonzero(ins); yy += y0; xx += x0
        fresh = ~cov[yy, xx]
        yy, xx, L = yy[fresh], xx[fresh], L[fresh]
        pos[yy, xx] = L @ P[i]; n = L @ N[i]; nrm[yy, xx] = n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
        cov[yy, xx] = True; rl[yy, xx] = role[i]; mk[yy, xx] = is_mark[own[i]]
    ys, xs = np.nonzero(cov); p = pos[ys, xs]; n = nrm[ys, xs]; m_ = mk[ys, xs]
    acc = np.zeros((len(p), 3)); wsum = np.zeros(len(p))
    # the model's own texels from its sheet; H7: the module marks' texels from the marks sheet (the model with every mark)
    a_, w_ = _sample(p[~m_], n[~m_], _sheet(id_, "", clay)); acc[~m_] = a_; wsum[~m_] = w_
    if m_.any():
        unpainted = not clay and not os.path.exists(os.path.join(REF, id_, "marks.png"))
        if unpainted: print(f"bake {id_}: the marks sheet is not painted yet — its clay is used")
        a_, w_ = _sample(p[m_], n[m_], _sheet(id_, "_marks", clay or unpainted)); acc[m_] = a_; wsum[m_] = w_
    seen = wsum > 1e-4
    out = np.zeros((T, T, 3)); have = np.zeros((T, T), bool)
    out[ys[seen], xs[seen]] = acc[seen] / wsum[seen, None]; have[ys[seen], xs[seen]] = True
    print(f"bake {id_}: {seen.mean() * 100:.0f}% of the layout seen by a view, {cov.mean() * 100:.0f}% of the square used")
    # unseen + outside the islands: nearest seen colour (also pads the islands for mip-maps)
    idx = ndimage.distance_transform_edt(~have, return_distances=False, return_indices=True)
    out = out[idx[0], idx[1]]
    # soften what was filled inside the islands so it reads as paint, not stretched pixels
    fill = cov & ~have
    if fill.any():
        blur = np.stack([ndimage.gaussian_filter(out[..., c], 2.0) for c in range(3)], -1)
        out[fill] = blur[fill]
    # body / trim: even light shade of itself (the swatch tints it in the game)
    lum = out @ np.array([0.299, 0.587, 0.114])
    for r_ in (1, 2):
        m = rl == r_
        if not m.any(): continue
        ref = np.quantile(lum[m], 0.5)                   # the middle tone of the painted panel -> 0.9 (near white),
        g = np.clip(lum / max(ref, 1e-3) * 0.9, 0, 1.0)  # its painted light, shade and wear kept around it
        grow = ndimage.binary_dilation(m, iterations=3) & ~(cov & (rl != r_))
        out[grow] = np.repeat(g[grow][:, None], 3, 1)
    Image.fromarray((np.clip(out, 0, 1) * 255 + 0.5).astype(np.uint8)).save(os.path.join(BUILD, f"{id_}_tex.png"))
    rmask = np.zeros((T, T, 3), np.uint8); rmask[rl == 1, 0] = 255; rmask[rl == 2, 1] = 255
    Image.fromarray(rmask).save(os.path.join(BUILD, f"{id_}_role.png"))


if __name__ == "__main__":
    a = sys.argv[1:]; size = 512; clay = "--clay" in a
    if "--trust" in a: i = a.index("--trust"); TRUST.update(a[i + 1].split(",")); a = a[:i] + a[i + 2:]
    if "--size" in a: size = int(a[a.index("--size") + 1]); a = [x for i, x in enumerate(a) if x != "--size" and (i == 0 or a[i - 1] != "--size")]
    for i in [x for x in a if not x.startswith("--")]: bake(i, size, clay)
