"""Tabard town & trades wardrobe (O6, 2026-12-04): the RESKINS and COLOUR VARIANTS, made by recolouring finished paintings
with the dye test's recolour (tools/dye_test.py / js/dye.js: OKLab, every pixel keeps its painted light and shade).

    $PY tools/trades_dye.py outfits [id…]   models/<body>/<id>.webp for every reskin outfit of the round (reskinOf + recolour:
                                            the source painting recoloured step by step), then every colour variant
                                            (reskinOf + dye) <outfit>_<colour>.webp from the outfit's own painting
    $PY tools/trades_dye.py props [id…]     models/props/<id>.glb for every recoloured hat / hood / cloak (reskinOf + tint),
                                            same mesh, the texture's main cloth recoloured; their rows in sockets.json
    $PY tools/trades_dye.py all

How a step picks the cloth: inside the boxes the outfit's pieces paint (data/items.json `boxes`, else the slot's), k-means
(k = 6) in OKLab; the cloth = the cluster nearest `pick` (an rgb) or else the biggest colourful one; a pixel belongs to it by
its hue and colourfulness (the dye test's per-pixel rule), skin and grey metal never. Re-running is safe (always from the
source files). Data: tools/trades-wardrobe.mjs writes data/outfits.json entries with round 'trades-2026-12-04'.
"""
import json, os, sys, io
import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import dye_test as D                                    # oklab, recolour, kmeans, box_mask, hex_rgb
from faction_tint import glb_read, glb_write, glb_images

T = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
J = lambda f: json.load(open(os.path.join(T, f), encoding="utf-8"))
ROUND = "trades-2026-12-04"
# O20 (2026-12-08): the civilian clothing tiers' reskins, colours and recoloured capes too (tools/civil-wardrobe.mjs)
ROUNDS = {ROUND, "civil-2026-12-08"}
REG = J("data/regions.json"); ITEMS = J("data/items.json"); OUT = J("data/outfits.json")["outfits"]; PROPS = J("data/props.json")["props"]
PAL = {d["id"]: d["hex"] for d in J("data/dye.json")["palette"]}


def outfit_boxes(paint):
    """Every body box an outfit's pieces paint (the items whose `paint` is this outfit, or the outfit it was copied from)."""
    bx = set()
    for it in ITEMS["items"].values():
        if it.get("paint") == paint and not it.get("reskinOf"):
            bx |= set(it.get("boxes") or REG["slots"][it["slot"]])
            bx |= {"geo:" + g for g in it.get("geosets", [])}            # a robe's skirt piece has its own corner of the atlas
            if it["slot"] == "feet": bx |= {"geo:bootcuff_l", "geo:bootcuff_r"}
            if it["slot"] == "hands": bx |= {"geo:glovecuff_l", "geo:glovecuff_r"}
    if not bx:
        for s in ("chest", "legs", "hands", "feet"): bx |= set(REG["slots"][s])
    return sorted(bx | set(REG["slots"]["legs"]))


def box_mask(size, boxes):
    m = np.zeros((size, size), bool); k = size / 1024
    for b in boxes:
        x, y, w, h = REG["geosets"][b[4:]]["rect"] if b.startswith("geo:") else REG["regions"][b]["rect"]
        m[int(y * k):int((y + h) * k), int(x * k):int((x + w) * k)] = True
    return m


def cloth_weights(im, boxes, body, pick=None, strict=False, loose=False):
    """(inside mask, per-pixel weights, anchor OKLab) of the main cloth inside the boxes — the dye test's mask rule."""
    inside = box_mask(im.shape[0], boxes) & (im.sum(2) > 24)
    X = D.oklab(im[inside].astype(np.float64))
    sub = X[np.random.default_rng(2).choice(len(X), min(40000, len(X)), replace=False)]
    C, _ = D.kmeans(sub, 6)
    share = np.array([((((sub[:, None, :] - C[None]) ** 2).sum(2)).argmin(1) == i).mean() for i in range(6)])
    chroma = np.hypot(C[:, 1], C[:, 2])
    di = int(((C - D.oklab(np.array(pick, np.float64))) ** 2).sum(1).argmin()) if pick else int(np.argmax(share * (chroma > 0.03)))
    A = C[di]; ca = max(0.02, np.hypot(A[1], A[2])); cp = np.hypot(X[:, 1], X[:, 2])
    dh = np.abs(np.angle(np.exp(1j * (np.arctan2(X[:, 2], X[:, 1]) - np.arctan2(A[2], A[1])))))
    w = np.exp(-(dh / (0.7 if loose else 0.45)) ** 2) * np.clip((cp - (0.62 if strict else 0.15 if loose else 0.42) * ca) / (0.2 * ca), 0, 1)   # strict: pale cloth of a near hue stays; loose: a print's washed-out highlights go too
    w *= np.exp(-((X[:, 0] - A[0]) / (0.45 if loose else 0.3)) ** 2)   # far lighter / darker cloth of a near hue (a cream shirt by a brown apron) stays
    if ca < 0.035:   # a near-grey cloth (undyed wool, oatmeal): by lightness and low colour instead of hue
        w = np.exp(-((X[:, 0] - A[0]) / (0.3 if loose else 0.12)) ** 2) * np.clip(((0.09 if loose else 0.06) - cp) / 0.03, 0, 1)
    skp = os.path.join(T, "models", body, "skin.webp")
    if os.path.exists(skp):
        sk = np.asarray(Image.open(skp).convert("RGB")).astype(np.float32)
        if sk.shape == im.shape: w *= np.clip((np.abs(im[inside].astype(np.float32) - sk[inside]).sum(1) - 18) / 30, 0, 1)
    return inside, w, A


def tame(px, w, tgt, cap):
    """P3b (2026-12-04): the dye keeps each pixel's own colourfulness relative to the cloth (up to 1.8x the target's), so a
    pale, bright source (the wanderer hood's sky blue, the work dress's light blue) came out neon. `cap`: no pixel more
    colourful than cap x the target colour (weighted by how much it is cloth)."""
    if not cap: return px
    X = D.oklab(px.astype(np.float64)); c = np.hypot(X[:, 1], X[:, 2]); lim = cap * max(0.02, np.hypot(tgt[1], tgt[2]))
    k = np.where(c > lim, lim / np.maximum(c, 1e-6), 1.0); k = 1 - (1 - k) * np.clip(w, 0, 1)
    X[:, 1] *= k; X[:, 2] *= k
    return np.clip(D.oklab_rgb(X) + 0.5, 0, 255).astype(np.uint8)


def soften_print(im, body, boxes_all, mode, src=None):
    """P3b: a small light print (the work dress's white flowers) on a recoloured cloth: in the SKIRT boxes (below the
    waist, where the skirt stretches the painting into streaks — "white smears") the print is painted out with the cloth
    round it; above the waist it is blended `mode["top"]` of the way toward that cloth (a quiet print, not stark white).
    A print pixel = light and nearly colourless, with cloth (not more light) around it (a 9 px median), so a white collar
    or cuff stays."""
    from PIL import ImageFilter
    med = np.asarray(Image.fromarray(im).filter(ImageFilter.MedianFilter(11))).astype(np.float64)
    # the print is found on the SOURCE painting (before the dye: there it is still white; the dye tints its edges)
    s_ = im if src is None else src
    smed = np.asarray(Image.fromarray(s_).filter(ImageFilter.MedianFilter(11))).astype(np.float64)
    X = D.oklab(s_.reshape(-1, 3).astype(np.float64)).reshape(im.shape); M = D.oklab(smed.reshape(-1, 3)).reshape(im.shape)
    light = (X[..., 0] > M[..., 0] + 0.08) & (np.hypot(X[..., 1], X[..., 2]) < 0.09)
    bg_cloth = M[..., 0] < 0.8
    pr = light & bg_cloth & box_mask(im.shape[0], boxes_all) & (im.sum(2) > 24)
    pr = np.asarray(Image.fromarray((pr * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(5))) > 0
    pr &= box_mask(im.shape[0], boxes_all) & (im.sum(2) > 24)
    skirt = box_mask(im.shape[0], [b for b in boxes_all if b in mode.get("skirt", [])])
    out = im.astype(np.float64)
    a = np.where(skirt, 1.0, mode.get("top", 0.5))[..., None] * pr[..., None]
    out = out * (1 - a) + med * a
    # the skirt boxes as a whole: a wide median keeps the folds' light and shade but no print and no stretched streaks
    # (bits of the flowers' centres and the streaks' edges were left by the pixel mask)
    wide = np.asarray(Image.fromarray(np.clip(out + 0.5, 0, 255).astype(np.uint8)).filter(ImageFilter.MedianFilter(mode.get("smooth", 13)))).astype(np.float64)
    sk = skirt & (im.sum(2) > 24) & (wide.sum(2) > 90)
    out[sk] = wide[sk]
    return np.clip(out + 0.5, 0, 255).astype(np.uint8), float(pr.mean())


def recolour_step(im, boxes, body, step):
    all_boxes = boxes
    if step.get("slots"): boxes = sorted({b for s in step["slots"] for b in REG["slots"][s]})   # only these slots' boxes (not the boots)
    if step.get("boxes"): boxes = step["boxes"]   # P3b: exactly these boxes (the linen trousers: hips, thighs AND shins, not the shirt)
    inside, w, A = cloth_weights(im, boxes, body, step.get("pick"), step.get("strict", False), step.get("loose", False))
    out = im.copy(); px = im[inside]; sel = w > 0.004
    if step.get("level") and sel.any():
        # P3b: anchor the lightness on the cloth's OWN mean (not the k-means centre the pick found), so the same dye gives
        # the same shade on both bodies (the man's darker brown trousers came out near-black slate, the woman's light grey)
        Xs = D.oklab(px[sel].astype(np.float64)); A = A.copy(); A[0] = float((Xs[:, 0] * w[sel]).sum() / w[sel].sum())
    tgt = D.oklab(np.array(D.hex_rgb(PAL[step["to"]]), np.float64))
    new = px.copy(); new[sel] = tame(D.recolour(px[sel], w[sel], A, tgt), w[sel], tgt, step.get("cap")); out[inside] = new
    if step.get("print"): out, _ = soften_print(out, body, all_boxes, step["print"], src=im)
    return out, float(w.mean())


def save(im, body, name):
    p = os.path.join(T, "models", body, name + ".webp")
    Image.fromarray(im).save(p, "WEBP", quality=88, method=6); return p


def cmd_outfits(ids=None):
    mine = {k: v for k, v in OUT.items() if v.get("round") in ROUNDS}
    # 1. reskins: a source painting recoloured (in order, so a variant of a reskin finds its painting made)
    for oid, o in mine.items():
        if ids and oid not in ids: continue
        if not o.get("reskinOf") or "dye" in o: continue
        src = o["reskinOf"]
        for body in ("male", "female"):
            im = np.asarray(Image.open(os.path.join(T, "models", body, src + ".webp")).convert("RGB")).copy()
            shares = []
            for st in o.get("recolour") or []:
                im, sh = recolour_step(im, outfit_boxes(src), body, st); shares.append(round(sh, 3))
            save(im, body, oid); print("RES reskin", body, oid, "from", src, "cloth share", shares)
    # 2. colour variants of every outfit (painted or reskin): the outfit's main cloth dyed
    for oid, o in mine.items():
        if "dye" not in o: continue
        base = o["reskinOf"]
        if ids and base not in ids and oid not in ids and base.replace("_legs", "") not in ids: continue
        root = base.replace("_legs", "") if base.endswith("_legs") else base
        for body in ("male", "female"):
            sp = os.path.join(T, "models", body, base + ".webp")
            if not os.path.exists(sp): print("WAIT", body, oid, "(no", base, "painting yet)"); continue
            im = np.asarray(Image.open(sp).convert("RGB")).copy()
            # a robe's legs painting follows the robe's cloth choice: pick it from the robe painting's main cloth
            # a reskin's colours dye the cloth its recolour already changed (its last step's colour); a painted outfit's
            # the biggest colourful cloth
            steps = (OUT.get(root) or {}).get("recolour") or []
            pick = D.hex_rgb(PAL[steps[-1]["to"]]) if steps else None
            if pick is None and base.endswith("_legs"):
                rp = os.path.join(T, "models", body, root + ".webp")
                if os.path.exists(rp):
                    rim = np.asarray(Image.open(rp).convert("RGB"))
                    _, _, A = cloth_weights(rim, outfit_boxes(root), body); pick = [int(v) for v in np.clip(D.oklab_rgb(A[None])[0], 0, 255)]
            last = steps[-1] if steps else {}
            out, sh = recolour_step(im, outfit_boxes(root), body, {"to": o["dye"], "pick": pick, "slots": last.get("slots"), "strict": last.get("strict", False), "loose": last.get("loose", False), "cap": last.get("cap"), "level": last.get("level"), "boxes": last.get("boxes")})
            save(out, body, oid); print("RES colour", body, oid, "cloth share", round(sh, 3))


def cmd_props(ids=None):
    sp = os.path.join(T, "models", "props", "sockets.json"); S = json.load(open(sp))
    for pid, p in PROPS.items():
        if p.get("round") not in ROUNDS or not p.get("reskinOf") or not p.get("tint"): continue
        if ids and pid not in ids: continue
        src = os.path.join(T, "models", "props", p["reskinOf"] + ".glb")
        if not os.path.exists(src): print("WAIT", pid, "(no", p["reskinOf"], "model yet)"); continue
        js, binc = glb_read(src)
        for i, im_, pic in glb_images(js, binc):
            mode = pic.mode; a = np.asarray(pic.convert("RGBA")).copy(); rgb = a[..., :3]
            opaque = a[..., 3] > 8
            X = D.oklab(rgb[opaque].astype(np.float64))
            sub = X[np.random.default_rng(2).choice(len(X), min(30000, len(X)), replace=False)]
            C, _ = D.kmeans(sub, 6)
            share = np.array([((((sub[:, None, :] - C[None]) ** 2).sum(2)).argmin(1) == k).mean() for k in range(6)])
            chroma = np.hypot(C[:, 1], C[:, 2]); di = int(np.argmax(share * (chroma > 0.025) + 1e-3 * share))
            if p.get("pick"):   # O20: the cloth nearest this rgb (a mantle whose fur is the biggest colourful patch)
                di = int(np.argmin(((C - D.oklab(np.array(p["pick"], np.float64))) ** 2).sum(1)))
            A = C[di]; ca = max(0.02, np.hypot(A[1], A[2])); cp = np.hypot(X[:, 1], X[:, 2])
            dh = np.abs(np.angle(np.exp(1j * (np.arctan2(X[:, 2], X[:, 1]) - np.arctan2(A[2], A[1])))))
            fl = p.get("floor", 0.4)   # O20: share of the cloth's colourfulness a pixel needs (a cream fur trim next to gold cloth: 0.75)
            w = np.exp(-(dh / 0.5) ** 2) * np.clip((cp - fl * ca) / (0.2 * ca), 0, 1)
            tgt = D.oklab(np.array(D.hex_rgb(PAL[p["tint"]]), np.float64))
            px = rgb[opaque]; sel = w > 0.004; new = px.copy(); new[sel] = tame(D.recolour(px[sel], w[sel], A, tgt), w[sel], tgt, p.get("cap")); rgb[opaque] = new
            a[..., :3] = rgb
            buf = io.BytesIO(); Image.fromarray(a if "A" in mode else a[..., :3]).save(buf, "WEBP", quality=90, method=6)
            js["bufferViews"][im_["bufferView"]]["_data"] = buf.getvalue(); im_["mimeType"] = "image/webp"
        glb_write(os.path.join(T, "models", "props", pid + ".glb"), js, binc)
        for body in ("male", "female"):
            if p["reskinOf"] in S.get(body, {}): S[body][pid] = S[body][p["reskinOf"]]
        print("RES prop", pid, "from", p["reskinOf"], "tint", p["tint"])
    json.dump(S, open(sp, "w"), indent=1)


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "all"; ids = sys.argv[2:] or None
    if cmd in ("outfits", "all"): cmd_outfits(ids)
    if cmd in ("props", "all"): cmd_props(ids)
