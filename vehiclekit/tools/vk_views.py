"""Vehicle Kit (K2): the clay paint sheet of one model — five orthographic views (left, right, front, back, top) at ONE
scale on a 1536 x 1024 sheet, clay coloured by material (body / trim in the vehicle's default colours), soft light from
above, dark outlines. The painter paints over it; vk_bake.py projects the painting back through the same views.
    python vehiclekit/tools/vk_views.py <id…> [--marks]     (Blender's Python works: numpy + Pillow)
--marks (H7): the second sheet with every module mark shown → ref/<id>/marks_base.png, build/<id>_marks_views.*
Out: ref/<id>/base.png, build/<id>_views.json (placement), build/<id>_views.npz (depth + triangle per pixel per view)."""
import json, os, sys
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from vk_scene import VIEWS, CLAY, KIT, BUILD, REF, hexrgb, load, world_tris, raster, smooth_normals, sheet_tag

SW, SH, GAP, BG = 1536, 1024, 26, (158, 158, 158)
CAT = json.load(open(os.path.join(KIT, "data", "vehicles.json"), encoding="utf8"))
PAINTS = json.load(open(os.path.join(KIT, "data", "paints.json"), encoding="utf8"))


def shelf(rects, ppm):
    """place [(name, w_m, h_m)] at ppm on the sheet in shelves; None when they do not fit"""
    order = sorted(rects, key=lambda r: -r[2]); x = GAP; y = GAP; rowh = 0; pos = {}
    for n, w, h in order:
        W, H = int(np.ceil(w * ppm)) + 8, int(np.ceil(h * ppm)) + 8
        if x + W + GAP > SW: x = GAP; y += rowh + GAP; rowh = 0
        if x + W + GAP > SW or y + H + GAP > SH: return None
        pos[n] = (x, y, W, H); x += W + GAP; rowh = max(rowh, H)
    return pos


def sheet(id_, marks=False):
    """marks = H7's second sheet: the model with every module mark shown (painted once; the marks bake from it)"""
    M = load(id_)
    if marks and not M.get("marks"): print(f"sheet {id_}: no marks"); return
    P, hint, role, own, items = world_tris(M, "marks" if marks else "scene"); tag = sheet_tag(marks)
    hints = M["hints"]
    lo, hi = P.reshape(-1, 3).min(0), P.reshape(-1, 3).max(0)
    ext = {}
    for k, (d, h, v) in VIEWS.items():
        h, v = np.array(h), np.array(v)
        ph, pv = P.reshape(-1, 3) @ h, P.reshape(-1, 3) @ v
        ext[k] = (ph.min(), ph.max(), pv.min(), pv.max())
    rects = [(k, e[1] - e[0], e[3] - e[2]) for k, e in ext.items()]
    lo_, hi_ = 10.0, 2000.0
    for _ in range(40):
        mid = (lo_ + hi_) / 2
        if shelf(rects, mid): lo_ = mid
        else: hi_ = mid
    ppm = lo_; pos = shelf(rects, ppm)
    row = CAT[id_]; paint = hexrgb(PAINTS[row["paint"]]["hex"]); trim = hexrgb(PAINTS[row["trim"]]["hex"])
    base = np.array([paint if hints[h] == "body" else trim if hints[h] == "trim" else CLAY[hints[h]] for h in hint], dtype=np.float64) / 255
    N = smooth_normals(P)
    img = np.zeros((SH, SW, 3)); img[:] = np.array(BG) / 255; mask = np.zeros((SH, SW), dtype=np.uint8)
    meta = {"id": id_, "ppm": ppm, "size": [SW, SH], "bg": BG, "views": {}}
    bufs = {}
    L1 = np.array([0.35, 0.85, 0.4]); L1 /= np.linalg.norm(L1)
    for k, (d, h, v) in VIEWS.items():
        d, h, v = np.array(d, float), np.array(h, float), np.array(v, float)
        x0, y0, W, H = pos[k]; e = ext[k]
        px = (P @ h - e[0]) * ppm + 4; py = (e[3] - P @ v) * ppm + 4
        P2 = np.stack([px, py], -1); dep = P @ d
        zb, tid = raster(P2, dep, W, H)
        bufs[k + "_z"] = zb.astype(np.float32); bufs[k + "_t"] = tid.astype(np.int32)
        sel = tid >= 0
        # shade: per pixel the triangle's corner normals blended by barycentrics (smooth clay)
        ys, xs = np.nonzero(sel); t = tid[ys, xs]
        a, b, c = P2[t, 0], P2[t, 1], P2[t, 2]; X, Y = xs + 0.5, ys + 0.5
        den = (b[:, 1] - c[:, 1]) * (a[:, 0] - c[:, 0]) + (c[:, 0] - b[:, 0]) * (a[:, 1] - c[:, 1])
        l0 = ((b[:, 1] - c[:, 1]) * (X - c[:, 0]) + (c[:, 0] - b[:, 0]) * (Y - c[:, 1])) / den
        l1 = ((c[:, 1] - a[:, 1]) * (X - c[:, 0]) + (a[:, 0] - c[:, 0]) * (Y - c[:, 1])) / den
        l2 = 1 - l0 - l1
        n = N[t, 0] * l0[:, None] + N[t, 1] * l1[:, None] + N[t, 2] * l2[:, None]; n /= np.linalg.norm(n, axis=1, keepdims=True)
        lam = np.clip(n @ L1, 0, 1); facing = np.clip(n @ d, 0, 1)
        sh = 0.5 + 0.38 * lam + 0.17 * facing
        col = base[t] * sh[:, None]
        view = np.zeros((H, W, 3)); view[:] = np.array(BG) / 255; view[ys, xs] = np.clip(col, 0, 1)
        # outlines: where the piece / depth jumps
        edge = np.zeros((H, W), bool)
        own_px = np.where(sel, own[np.maximum(tid, 0)], -1)
        zz = np.where(sel, zb, -1e3)
        for dy, dx in ((0, 1), (1, 0)):
            A, B = own_px[: H - dy, : W - dx], own_px[dy:, dx:]
            za, zb2 = zz[: H - dy, : W - dx], zz[dy:, dx:]
            j = (A != B) | (np.abs(za - zb2) > 0.06)
            edge[: H - dy, : W - dx] |= j; edge[dy:, dx:] |= j
        edge &= sel
        view[edge] *= 0.55
        img[y0:y0 + H, x0:x0 + W] = view; mask[y0:y0 + H, x0:x0 + W] = sel * 255
        meta["views"][k] = {"x": x0, "y": y0, "w": W, "h": H, "hmin": e[0], "vmax": e[3], "pad": 4}
    os.makedirs(os.path.join(REF, id_), exist_ok=True)
    Image.fromarray((img * 255 + 0.5).astype(np.uint8)).save(os.path.join(REF, id_, "marks_base.png" if marks else "base.png"))
    Image.fromarray(mask).save(os.path.join(BUILD, id_ + tag + "_mask.png"))
    json.dump(meta, open(os.path.join(BUILD, id_ + tag + "_views.json"), "w"), indent=1)
    np.savez_compressed(os.path.join(BUILD, id_ + tag + "_views.npz"), **bufs)
    print(f"sheet {id_}: {ppm:.0f} px/m, " + ", ".join(f"{k} {v[2]}x{v[3]}" for k, v in pos.items()))


if __name__ == "__main__":
    a = sys.argv[1:]; mk = "--marks" in a
    ids = [x for x in a if not x.startswith("--")] or [k for k in CAT if not k.startswith("_")]
    for i in ids: sheet(i, mk)
