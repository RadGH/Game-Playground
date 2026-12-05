"""O7 (2026-12-05): the two endgame belts no image model could paint in line with the clay (Codex out of image uses
until Dec 10; fal's image edits kept redrawing the thin belt off its outline) — recoloured copies of the Ironoak war belt,
the same base shape (belt + buckle + plates + studs), like the faction / trade reskins. Each step moves the colour
nearest `pick` (OKLab, the dye test's maths: every pixel keeps its painted light and shade) to `to`.

    $PY tools/o7_reskin.py            models/props/belt_goldmane.glb + belt_gryphonmark.glb, their sockets rows

props.json: these entries carry `reskinOf` (the mesh and its places are the source's) and `recolour` (the steps below).
"""
import json, os, sys, io
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import dye_test as D
from faction_tint import glb_read, glb_write, glb_images

T = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PROPS = json.load(open(os.path.join(T, "data", "props.json"), encoding="utf8"))["props"]


def step(rgb, pick, to, spread=0.55):
    X = D.oklab(rgb.astype(np.float64))
    A = D.oklab(np.array([D.hex_rgb(pick)], np.float64))[0]   # the anchor is the picked colour itself (a small cloth share
    # — the belt's green strap — never wins a k-means cluster against the bronze and the empty atlas)
    ca = max(0.02, np.hypot(A[1], A[2])); cp = np.hypot(X[:, 1], X[:, 2])
    dh = np.abs(np.angle(np.exp(1j * (np.arctan2(X[:, 2], X[:, 1]) - np.arctan2(A[2], A[1])))))
    w = np.exp(-(dh / spread) ** 2) * np.clip((cp - 0.35 * ca) / (0.25 * ca), 0, 1)
    sel = w > 0.004; out = rgb.copy()
    out[sel] = D.recolour(rgb[sel], w[sel], A, D.oklab(np.array(D.hex_rgb(to), np.float64)))
    return out


def main():
    sp = os.path.join(T, "models", "props", "sockets.json"); S = json.load(open(sp))
    for pid, p in PROPS.items():
        if not p.get("reskinOf") or not p.get("recolour"): continue
        js, binc = glb_read(os.path.join(T, "models", "props", p["reskinOf"] + ".glb"))
        for i, im_, pic in glb_images(js, binc):
            mode = pic.mode; a = np.asarray(pic.convert("RGBA")).copy(); op = (a[..., 3] > 8) & (a[..., :3].max(axis=2) > 12)   # not the empty atlas
            px = a[..., :3][op]
            for st in p["recolour"]: px = step(px, st["pick"], st["to"], st.get("spread", 0.55))
            a[..., :3][op] = px
            buf = io.BytesIO(); Image.fromarray(a if "A" in mode else a[..., :3]).save(buf, "WEBP", quality=90, method=6)
            js["bufferViews"][im_["bufferView"]]["_data"] = buf.getvalue(); im_["mimeType"] = "image/webp"
        glb_write(os.path.join(T, "models", "props", pid + ".glb"), js, binc)
        for body in ("male", "female"):
            if p["reskinOf"] in S.get(body, {}): S[body][pid] = S[body][p["reskinOf"]]
        print("RES reskin", pid, "from", p["reskinOf"])
    json.dump(S, open(sp, "w"), indent=1)


if __name__ == "__main__":
    main()
