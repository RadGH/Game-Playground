"""Vehicle Kit (K2): how far each painted view drifted from its clay view. The painter keeps the five figures in place
most of the time but can move or resize one a little; this finds each figure's box in the painting (inside its view's
cell) and compares it with the clay's box, so the bake can move it back.
    python vehiclekit/tools/vk_align.py <id> [painting.png]
Out: build/<id>_align.json {view: {sx, sy, dx, dy, scale_off}} and prints the worst scale difference."""
import json, os, sys
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from vk_scene import BUILD, REF


def bbox(m):
    ys, xs = np.nonzero(m)
    if len(xs) < 20: return None
    # ignore stray specks: 0.5 % / 99.5 % quantiles
    return np.quantile(xs, 0.003), np.quantile(xs, 0.997) + 1, np.quantile(ys, 0.003), np.quantile(ys, 0.997) + 1


def align(id_, path=None, tag=""):
    """tag "_marks" (H7) = the marks sheet (build/<id>_marks_views.json, ref/<id>/marks.png)"""
    meta = json.load(open(os.path.join(BUILD, id_ + tag + "_views.json")))
    pic = np.asarray(Image.open(path or os.path.join(REF, id_, "marks.png" if tag else "paint.png")).convert("RGB")).astype(np.float64)
    if pic.shape[1] != meta["size"][0] or pic.shape[0] != meta["size"][1]:
        pic = np.asarray(Image.fromarray(pic.astype(np.uint8)).resize(tuple(meta["size"]), Image.LANCZOS)).astype(np.float64)
    clay = np.asarray(Image.open(os.path.join(BUILD, id_ + tag + "_mask.png"))) > 127
    border = np.concatenate([pic[:6].reshape(-1, 3), pic[-6:].reshape(-1, 3), pic[:, :6].reshape(-1, 3), pic[:, -6:].reshape(-1, 3)])
    bg = np.median(border, 0)
    fg = np.linalg.norm(pic - bg, axis=2) > 22
    out = {}; worst = 0
    for k, v in meta["views"].items():
        g = 12
        x0, y0 = max(0, v["x"] - g), max(0, v["y"] - g); x1, y1 = v["x"] + v["w"] + g, v["y"] + v["h"] + g
        a = bbox(clay[y0:y1, x0:x1]); b = bbox(fg[y0:y1, x0:x1])
        if a is None or b is None: out[k] = {"sx": 1, "sy": 1, "dx": 0, "dy": 0, "scale_off": 1.0}; worst = 1; continue
        sx = (b[1] - b[0]) / max(1, a[1] - a[0]); sy = (b[3] - b[2]) / max(1, a[3] - a[2])
        # painted pixel = clay pixel * s + d (inside the cell)
        dx = b[0] - a[0] * sx; dy = b[2] - a[2] * sy
        off = max(abs(sx - 1), abs(sy - 1))
        out[k] = {"sx": sx, "sy": sy, "dx": dx + x0 * (1 - sx), "dy": dy + y0 * (1 - sy), "scale_off": off,
                  "shift_px": float(max(abs(b[0] - a[0]), abs(b[2] - a[2])))}
        worst = max(worst, off)
    json.dump(out, open(os.path.join(BUILD, id_ + tag + "_align.json"), "w"), indent=1)
    print(f"align {id_}{tag}: worst scale off {worst * 100:.1f}% " + " ".join(f"{k} {o['scale_off'] * 100:.1f}%/{o.get('shift_px', 0):.0f}px" for k, o in out.items()))
    return worst


if __name__ == "__main__":
    a = [x for x in sys.argv[1:] if not x.startswith("--")]
    align(a[0], a[1] if len(a) > 1 else None, "_marks" if "--marks" in sys.argv else "")
