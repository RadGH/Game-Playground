"""Tabard T7 dye test (Larkfield round 2, 2026-12-03): can a farm outfit be DYED (a mask per painting, the colour
applied when the character loads) or should it ship as ready-made COLOUR VARIANTS (one more painting file per colour)?

    $PY tools/dye_test.py masks       models/<body>/<outfit>_dye.png  — the dye mask of each test outfit (+ data/dye.json)
    $PY tools/dye_test.py variants    models/<body>/<outfit>_<colour>.webp — the same colours made ahead (way b)
    $PY tools/dye_test.py all

Both ways use ONE recolour (also in js/dye.js, so they can be compared like for like): in OKLab, each pixel's weight in
the mask says how much it is "the dyeable cloth"; the cloth's anchor colour (the mean of its k-means cluster) lands on
the dye, every pixel keeps its painted light and shade (its lightness offset from the anchor, squeezed near black /
white) and its own colourfulness relative to the anchor. Pixels of the other clusters (the black squares of a plaid, a
cream collar, wooden buttons) are left as painted.

The mask is made per body from the BAKED painting, inside the boxes the dyeable item paints (data/items.json `boxes`):
k-means (k = 6) in OKLab; the dye cluster = the biggest colourful one (or data/dye.json `pick` = an rgb near it);
soft weights from the distance to each cluster centre (sharp = 0.035), stored as an 8-bit grey PNG at half size.
"""
import json, os, sys, time
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

T = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
J = lambda f: json.load(open(os.path.join(T, f), encoding="utf-8"))
REG = J("data/regions.json"); ITEMS = J("data/items.json")["items"]
SPEC = os.path.join(T, "data", "dye.json")


def srgb_lin(c): c = c / 255.0; return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
def lin_srgb(c): c = np.clip(c, 0, 1); return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055) * 255.0
def oklab(rgb):
    l = srgb_lin(np.asarray(rgb, np.float64))
    lms = l @ np.array([[0.4122214708, 0.5363325363, 0.0514459929], [0.2119034982, 0.6806995451, 0.1073969566], [0.0883024619, 0.2817188376, 0.6299787005]]).T
    lms = np.cbrt(lms)
    return lms @ np.array([[0.2104542553, 0.7936177850, -0.0040720468], [1.9779984951, -2.4285922050, 0.4505937099], [0.0259040371, 0.7827717662, -0.8086757660]]).T
def oklab_rgb(lab):
    lms = lab @ np.array([[1, 0.3963377774, 0.2158037573], [1, -0.1055613458, -0.0638541728], [1, -0.0894841775, -1.2914855480]]).T
    lms = lms ** 3
    return lin_srgb(lms @ np.array([[4.0767416621, -3.3077115913, 0.2309699292], [-1.2684380046, 2.6097574011, -0.3413193965], [-0.0041960863, -0.7034186147, 1.7076147010]]).T)
def hex_rgb(h): h = h.lstrip("#"); return [int(h[i:i + 2], 16) for i in (0, 2, 4)]


def recolour(px, w, anchor, target):
    """px Nx3 uint8, w N weights 0..1, anchor / target OKLab (3,). The same maths as js/dye.js dyePixels."""
    P = oklab(px.astype(np.float64)); A = np.asarray(anchor); Tg = np.asarray(target)
    room = min(Tg[0], 1 - Tg[0]) / max(0.05, min(A[0], 1 - A[0]))
    L = Tg[0] + (P[:, 0] - A[0]) * min(1.25, max(0.55, room))
    ca = np.hypot(A[1], A[2]); cp = np.hypot(P[:, 1], P[:, 2])
    s = np.clip((cp + 0.01) / (ca + 0.01), 0.4, 1.8)
    new = np.stack([L, Tg[1] * s, Tg[2] * s], 1)
    out = P * (1 - w[:, None]) + new * w[:, None]
    return np.clip(oklab_rgb(out) + 0.5, 0, 255).astype(np.uint8)


def kmeans(X, k, iters=25, seed=1):
    rng = np.random.default_rng(seed); C = X[rng.choice(len(X), k, replace=False)]
    for _ in range(iters):
        d = ((X[:, None, :] - C[None]) ** 2).sum(2); lab = d.argmin(1)
        C = np.array([X[lab == i].mean(0) if (lab == i).any() else C[i] for i in range(k)])
    return C, lab


def box_mask(size, boxes):
    m = np.zeros((size, size), bool)
    for b in boxes:
        x, y, w, h = REG["regions"][b]["rect"]; m[y:y + h, x:x + w] = True
    return m


def cmd_masks():
    S = json.load(open(SPEC, encoding="utf-8"))
    for outfit, spec in S["outfits"].items():
        # the item's own boxes AND the hips and thighs: a shirt's tail or a coat's skirt is painted in the legs' boxes (the first
        # masks stopped at the waist and left a red band of plaid at the hips); trousers of another colour stay out by colour
        item = ITEMS[spec["item"]]; boxes = sorted(set(item.get("boxes") or REG["slots"][item["slot"]]) | set(REG["slots"]["legs"]))
        for body in ("male", "female"):
            im = np.asarray(Image.open(os.path.join(T, "models", body, outfit + ".webp")).convert("RGB"))
            inside = box_mask(im.shape[0], boxes) & (im.sum(2) > 24)          # the boxes' painted pixels (not the black padding)
            X = oklab(im[inside].astype(np.float64))
            sub = X[np.random.default_rng(2).choice(len(X), min(40000, len(X)), replace=False)]
            C, _ = kmeans(sub, 6)
            share = np.array([((((sub[:, None, :] - C[None]) ** 2).sum(2)).argmin(1) == i).mean() for i in range(6)])
            chroma = np.hypot(C[:, 1], C[:, 2])
            if spec.get("pick"): di = int(((C - oklab(np.array(spec["pick"], np.float64))) ** 2).sum(1).argmin())
            else: di = int(np.argmax(share * (chroma > 0.04)))
            # the dye cluster's shadow and light (same hue, other lightness) count too: clusters within the hue band
            # per pixel (round 2 of the test: clusters picked per body caught the woman's grey trousers and missed patches of
            # her slicker): a pixel is the cloth by its HUE (near the cloth's) and its COLOURFULNESS (at least ~40 % of it)…
            A = C[di]; ca = np.hypot(A[1], A[2]); cp = np.hypot(X[:, 1], X[:, 2])
            dh = np.abs(np.angle(np.exp(1j * (np.arctan2(X[:, 2], X[:, 1]) - np.arctan2(A[2], A[1])))))
            w = np.exp(-(dh / 0.45) ** 2) * np.clip((cp - 0.42 * ca) / (0.2 * ca), 0, 1)
            # …and a DARK pixel (the black squares of a plaid, deep folds) by its neighbours: dyed as far as the cloth round it is
            # (so the shadows of blue jeans next to a red shirt stay out)
            full = np.zeros(im.shape[:2], np.float32); full[inside] = w
            near = ndi.uniform_filter(full, 13)
            dark = np.clip((A[0] - 0.12 - X[:, 0]) / 0.1, 0, 1)
            w = np.maximum(w, dark * np.clip(near[inside] * 1.6, 0, 1))
            # bare skin (the neck in an open collar) is never dyed: where the outfit painting still shows the skin painting
            sk = np.asarray(Image.open(os.path.join(T, "models", body, "skin.webp")).convert("RGB")).astype(np.float32)[inside]
            w *= np.clip((np.abs(im[inside].astype(np.float32) - sk).sum(1) - 18) / 30, 0, 1)
            dye = [di]
            full = np.zeros(im.shape[:2], np.float32); full[inside] = w
            mk = Image.fromarray((full * 255 + 0.5).astype(np.uint8), "L").resize((im.shape[1] // 2, im.shape[0] // 2), Image.BILINEAR)
            p = os.path.join(T, "models", body, outfit + "_dye.png"); mk.save(p, optimize=True)
            anchor = C[di]                                  # the cloth colour itself (a plaid's black squares stay its shadow)
            spec.setdefault("anchor", {})[body] = [round(float(v), 4) for v in anchor]
            spec.setdefault("share", {})[body] = round(float(w.mean()), 3)
            print("RES mask", body, outfit, "dye clusters", dye, "of", [round(float(s), 2) for s in share], os.path.getsize(p) // 1024, "KB")
    json.dump(S, open(SPEC, "w", encoding="utf-8"), indent=1); open(SPEC, "a").write("\n")


def cmd_variants():
    S = json.load(open(SPEC, encoding="utf-8")); P = {d["id"]: d for d in S["palette"]}
    for outfit, spec in S["outfits"].items():
        for body in ("male", "female"):
            im = np.asarray(Image.open(os.path.join(T, "models", body, outfit + ".webp")).convert("RGB")).copy()
            mk = np.asarray(Image.open(os.path.join(T, "models", body, outfit + "_dye.png")).resize(im.shape[1::-1], Image.BILINEAR), np.float64) / 255
            sel = mk > 0.004
            for cid in spec["variants"]:
                t0 = time.perf_counter(); out = im.copy()
                out[sel] = recolour(im[sel], mk[sel], spec["anchor"][body], oklab(np.array(hex_rgb(P[cid]["hex"]), np.float64)))
                p = os.path.join(T, "models", body, f"{outfit}_{cid}.webp")
                Image.fromarray(out).save(p, "WEBP", quality=88, method=6)
                print("RES variant", body, outfit, cid, os.path.getsize(p) // 1024, "KB", f"{(time.perf_counter() - t0) * 1000:.0f} ms (numpy)")


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "all"
    if cmd in ("masks", "all"): cmd_masks()
    if cmd in ("variants", "all"): cmd_variants()
