# Tabard S5b (2026-12-11, owner: "the Stormvane set has mismatched head/shoulders (black) compared to the armor (blue)"):
# does each armour set's helmet and shoulder pieces match the colour of its body armour?
# For every set with a head prop, a shoulder prop and a painted chest piece: the main colour of each (Lab k-means over
# the painted texels, the empty black / white atlas background left out; the body painting's armour boxes only, both
# bodies), then how far the head / shoulders are from the chest: dE (CIE76, Lab), dL (lightness) and the hue turn.
# A piece is flagged when dE > DE_FLAG (20) — then LOOK at it (a set may mix materials on purpose: a cloth hood over mail).
#   $PY tools/set_colour_check.py [set…]   -> prints a table + build/set_colour_check.json
import json, os, sys
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from faction_tint import rgb2lab, glb_read, glb_images, armour_mask, T, J   # noqa: E402

DE_FLAG = 20.0


def texels(rgb):
    px = rgb.reshape(-1, 3).astype(np.float64)
    keep = (px.max(1) > 8) & (px.min(1) < 250)                                  # the empty atlas: pure black / white
    return px[keep]


def main_colour(px, k=4):
    """The biggest of k Lab clusters (the piece's main material), as Lab."""
    from scipy.cluster.vq import kmeans2
    if len(px) < 50: return None
    rng = np.random.default_rng(1); sel = px[rng.choice(len(px), min(len(px), 40000), replace=False)]
    lab = rgb2lab(sel); cen, lab_ = kmeans2(lab, k, seed=1, minit="++")
    return cen[np.argmax(np.bincount(lab_, minlength=k))]


def prop_px(pid):
    p = os.path.join(T, "models", "props", pid + ".glb")
    if not os.path.exists(p): return None
    js, binc = glb_read(p)
    return np.concatenate([texels(np.asarray(im.convert("RGB"))) for _, _, im in glb_images(js, binc)])


def outfit_px(oid):
    out = []
    for body in ("male", "female"):
        p = os.path.join(T, "models", body, oid + ".webp")
        if not os.path.exists(p): continue
        im = np.asarray(Image.open(p).convert("RGB")); m = armour_mask(im.shape[0])
        out.append(texels(im[m]))
    return np.concatenate(out) if out else None


def hue(lab): return np.degrees(np.arctan2(lab[2], lab[1])), float(np.hypot(lab[1], lab[2]))


def main(ids=None):
    I = J("data/items.json"); rows = []
    for sid, s in I["sets"].items():
        if ids and sid not in ids: continue
        pick = lambda slot: next((i for i in s["items"] if I["items"].get(i, {}).get("slot") == slot), None)
        h, sh, ch = pick("head"), pick("shoulders"), pick("chest")
        if not (h and sh and ch) or not I["items"][ch].get("paint"): continue
        body = outfit_px(I["items"][ch]["paint"])
        if body is None: continue
        cb = main_colour(body); row = {"set": sid, "name": s.get("name"), "chest": I["items"][ch]["paint"], "chestLab": [round(v, 1) for v in cb]}
        for slot, it in (("head", h), ("shoulders", sh)):
            att = I["items"][it].get("attach") or []
            att = att if isinstance(att, list) else [att]
            px = [prop_px(a) for a in att]; px = [p for p in px if p is not None and len(p)]
            if not px: continue
            c = main_colour(np.concatenate(px))
            if c is None: continue
            (hb, chb), (hp, chp) = hue(cb), hue(c)
            turn = abs((hp - hb + 180) % 360 - 180) if min(chb, chp) > 6 else 0.0
            row[slot] = {"item": it, "props": att, "lab": [round(v, 1) for v in c], "dE": round(float(np.linalg.norm(c - cb)), 1), "dL": round(float(c[0] - cb[0]), 1), "hueTurn": round(float(turn))}
        rows.append(row)
    rows.sort(key=lambda r: -max(r.get("head", {}).get("dE", 0), r.get("shoulders", {}).get("dE", 0)))
    print(f"{'set':22s} {'head dE':>8s} {'dL':>6s} {'hue':>5s}   {'shoulders dE':>12s} {'dL':>6s} {'hue':>5s}")
    for r in rows:
        f = lambda k: (f"{r[k]['dE']:8.1f} {r[k]['dL']:6.1f} {r[k]['hueTurn']:5.0f}" + (" *" if r[k]['dE'] > DE_FLAG else "  ")) if k in r else f"{'-':>8s} {'':6s} {'':5s}  "
        print(f"{r['set']:22s} {f('head')}   {f('shoulders')}")
    os.makedirs(os.path.join(T, "build"), exist_ok=True)
    json.dump({"_doc": "tools/set_colour_check.py (S5b): head / shoulder props vs the chest painting, main colour in Lab; * = dE > %d" % DE_FLAG, "rows": rows},
              open(os.path.join(T, "build", "set_colour_check.json"), "w"), indent=1)


if __name__ == "__main__":
    main(sys.argv[1:] or None)
