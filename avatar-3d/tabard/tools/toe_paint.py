"""Tabard O12 (owner 2026-12-05): boot paintings with dark lines painted between the toes.

    $PY tools/toe_paint.py [--check] [--mask] [body…]          (default: the woman)

Codex painted some boots and shoes over the body's five modelled toes and drew the dark clefts between them. Since O11
(js/boot-toes.js) a shoe or boot smooths the toes into one toe box, so those lines now float on a smooth toe. This finds
the toe faces the boot foot pulls out (tools/toe-mask.mjs: the side walls between the toes, hidden when the boots were
painted, so painted dark, moved >= 1.5 mm), draws them into the texture layout (the foot boxes of data/regions.json),
and for each boot painting (items.json feet items that cover the toes: their `paint`) finds the pixels there that are
clearly darker than the leather round them (the median of a 9 px window). Those are filled from the surrounding
leather (the nearest clean pixels spread inward, so colour and grain carry over), feathered at the edge. Only those
pixels change; no repaint.

In/out: build/<body>_<paint>_atlas.png when present (the lossless bake; models/<body>/<paint>.webp is then encoded from
it, quality 88, as tools/publish.py), else models/<body>/<paint>.webp itself (one more WebP pass on those pixels). Safe to run more than once: data/toe-paint.json keeps the hash of each cleaned file and skips it (a second pass would
peel a little more each time); a freshly baked atlas has a new hash and is cleaned once.
--only: skip a named body that is not in the default list (tools/rebuild-body.sh passes each body). --check: report only. --mask: also write build/toe_paint_<body>_mask.png (the pulled-out toe faces, for a look).
Run by tools/rebuild-body.sh after the bake (with robe_paint / seam_clean).
"""
import json, os, struct, sys
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

T = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
REG = json.load(open(os.path.join(T, "data", "regions.json"), encoding="utf-8"))
ITEMS = json.load(open(os.path.join(T, "data", "items.json"), encoding="utf-8"))["items"]
SIZE = REG.get("size", 1024)
DARKER = 18.0      # the line must be this much darker (0-255 luminance) than the leather round it to count as painted
MIN_PX = 12        # and cover at least this many pixels in a box
# Only the woman by default (owner O12: her boot paintings). On the man the same toe faces carry the plate sabatons' lame
# grooves (design, not toe clefts): run it for him only by name, after a look at --check.
BODIES = ["female"]
DEEP = 3.0         # mm: on toe faces moved this much (deep side walls between toes) light highlights are filled too
MOVED = 1.5        # mm: a toe face the boot foot moved at least this much (a side wall between two toes)


def glb_body(body):
    """Positions, normals, UVs, index and the toe-bone weight per vertex of the Body mesh in models/<body>.glb."""
    b = open(os.path.join(T, "models", body + ".glb"), "rb").read()
    jl = struct.unpack_from("<I", b, 12)[0]
    G = json.loads(b[20:20 + jl]); bin_ = b[20 + jl + 8:]
    def acc(i):
        a = G["accessors"][i]; bv = G["bufferViews"][a["bufferView"]]
        n = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}[a["type"]]
        dt = {5126: np.float32, 5123: np.uint16, 5121: np.uint8, 5125: np.uint32}[a["componentType"]]
        off = bv.get("byteOffset", 0) + a.get("byteOffset", 0); es = np.dtype(dt).itemsize; st = bv.get("byteStride", n * es)
        raw = np.frombuffer(bin_, dtype=np.uint8, count=st * (a["count"] - 1) + n * es, offset=off)
        out = np.lib.stride_tricks.as_strided(raw, shape=(a["count"], n * es), strides=(st, 1)).copy()
        return out.view(dt).reshape(a["count"], n)
    jn = [G["nodes"][j]["name"] for j in G["skins"][0]["joints"]]
    node = next(n for n in G["nodes"] if n.get("name") == "Body")
    pr = G["meshes"][node["mesh"]]["primitives"][0]; at = pr["attributes"]
    pos = acc(at["POSITION"]).astype(np.float64); nor = acc(at["NORMAL"]).astype(np.float64)
    uv = acc(at["TEXCOORD_0"]).astype(np.float64); jo = acc(at["JOINTS_0"]); w = acc(at["WEIGHTS_0"]).astype(np.float64)
    idx = acc(pr["indices"]).reshape(-1, 3).astype(np.int64)
    toe_j = np.array([1.0 if (nm.startswith("ball_") and (nm[-2:] in ("_l", "_r"))) else 0.0 for nm in jn])
    toe = (toe_j[jo.astype(np.int64)] * w).sum(1)
    return pos, nor, uv, idx, toe


def cleft_mask(body, moved=None):
    """The toe faces the boot foot pulls out (moved >= MOVED mm), drawn in the texture layout (bool SIZE x SIZE).
    tools/toe-mask.mjs runs the boot foot itself (js/boot-toes.js) and lists the toe triangles with their moves."""
    import subprocess
    subprocess.run(["node", os.path.join(T, "tools", "toe-mask.mjs"), body], check=True, capture_output=True)
    J = json.load(open(os.path.join(T, "build", f"toe_mask_{body}.json"), encoding="utf-8"))
    from PIL import ImageDraw
    m = Image.new("L", (SIZE, SIZE), 0); d = ImageDraw.Draw(m)
    for t in J["tris"]:
        if sum(t["mm"]) / 3 >= (moved or MOVED): d.polygon([(u * SIZE, v * SIZE) for u, v in t["uv"]], fill=255)
    return np.asarray(m) > 0


def boot_paints():
    out = set()
    for it in ITEMS.values():
        if it.get("slot") == "feet" and not it.get("toes") and it.get("paint"): out.add(it["paint"])
    return sorted(out)


def fix(img, mask, boxes, deep=None):
    """Fill the pulled-out toe faces' pixels that are painted clearly darker than the leather round them (per foot box).
    Returns (image, changed px)."""
    im = img.astype(np.float32); lum = im @ np.array([0.299, 0.587, 0.114], np.float32)
    changed = 0
    for name in boxes:
        x, y, w, h = REG["regions"][name]["rect"]
        M = mask[y:y + h, x:x + w]; L = lum[y:y + h, x:x + w]
        painted = L > 6                                        # leave the black gaps between UV islands alone
        if (M & painted).sum() < MIN_PX: continue
        # the leather round each pixel: the median of the painted pixels in a 9 px window
        Lp = np.where(painted, L, np.nan)
        ref = np.full(L.shape, np.nan, np.float32)            # NaN: no verdict (a comparison with it is False)
        for yy, xx in zip(*np.nonzero(M & painted)):         # only where it is needed (a full-box filter took minutes)
            win = Lp[max(0, yy - 4):yy + 5, max(0, xx - 4):xx + 5]
            if np.isfinite(win).sum() >= 8: ref[yy, xx] = np.nanmedian(win)
        bad = M & painted & (L < ref - DARKER)
        if deep is not None:                                   # the deep side walls: light highlights between the toes too
            bad |= deep[y:y + h, x:x + w] & painted & (L > ref + DARKER) & np.isfinite(ref)
        bad = ndi.binary_opening(bad, iterations=1) | (bad & ndi.binary_dilation(ndi.binary_opening(bad, iterations=1), iterations=2))
        if bad.sum() < MIN_PX: continue
        bad = ndi.binary_dilation(bad, iterations=1) & painted & ndi.binary_dilation(M, iterations=2)
        B = im[y:y + h, x:x + w]
        F = B.copy(); K = painted & ~bad
        for _ in range(16):                                    # each bad pixel: the mean of its known neighbours, inward
            if not ((~K) & painted).any(): break
            s = np.zeros_like(F); c = np.zeros(K.shape, np.float32)
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    if not dy and not dx: continue
                    Ks = np.roll(np.roll(K, dy, 0), dx, 1); Fs = np.roll(np.roll(F, dy, 0), dx, 1)
                    s += Fs * Ks[..., None]; c += Ks
            new = (~K) & painted & (c > 0)
            F[new] = s[new] / c[new][:, None]; K |= new
        a = np.clip(ndi.gaussian_filter(bad.astype(np.float32), 0.7) * 1.6, 0, 1)[..., None] * painted[..., None]
        im[y:y + h, x:x + w] = B * (1 - a) + F * a
        changed += int(bad.sum())
    return np.clip(im + 0.5, 0, 255).astype(np.uint8), changed


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    check, want_mask = "--check" in sys.argv, "--mask" in sys.argv
    boxes = ["foot_l", "foot_r"]
    total = 0
    if "--only" in sys.argv: args = [b for b in args if b in BODIES] or ["-"]   # rebuild-body.sh: only the default bodies
    import hashlib
    stampf = os.path.join(T, "data", "toe-paint.json")
    stamp = json.load(open(stampf, encoding="utf-8")) if os.path.exists(stampf) else {}
    for body in (args or BODIES):
        if body == "-": continue
        mask = cleft_mask(body); deep = cleft_mask(body, DEEP)
        if want_mask: Image.fromarray((mask * 255).astype(np.uint8)).save(os.path.join(T, "build", f"toe_paint_{body}_mask.png"))
        for paint in boot_paints():
            web, png = os.path.join(T, "models", body, paint + ".webp"), os.path.join(T, "build", f"{body}_{paint}_atlas.png")
            src = png if os.path.exists(png) else web               # the lossless bake when there is one
            if not os.path.exists(src): continue
            h = hashlib.sha1(open(src, "rb").read()).hexdigest()
            if stamp.get(body, {}).get(paint) in (h, "web:" + h): continue   # already done (a second pass would peel more)
            out, n = fix(np.asarray(Image.open(src).convert("RGB")), mask, boxes, deep)
            if not n: continue
            total += 1
            print(f"  {body} {paint}: {n} px of dark toe lines" + ("" if check else " filled") + (" (atlas + webp)" if src == png else " (webp)"))
            if check: continue
            if src == png: Image.fromarray(out).save(png)
            if os.path.exists(web) or src == png: Image.fromarray(out).save(web, "WEBP", quality=88, method=6)   # as tools/publish.py
            stamp.setdefault(body, {})[paint] = hashlib.sha1(open(src, "rb").read()).hexdigest()
    if not check:
        out = {"_doc": "tools/toe_paint.py: the hash of each boot painting it has cleaned (the build atlas when there is one, else the published WebP). A file whose hash still matches is skipped; a fresh bake gets cleaned once."}
        out.update({b: dict(sorted(v.items())) for b, v in sorted(stamp.items()) if b != "_doc"})
        with open(stampf, "w", encoding="utf-8") as fh: fh.write(json.dumps(out, indent=1) + "\n")
    print("files", "to fix" if check else "fixed", total)


if __name__ == "__main__":
    main()
