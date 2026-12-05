"""Planet Kit skyship: shared bits of the paint pipeline, copied from vehiclekit/tools/vk_scene.py paths moved to
planetkit): read a built model, the five orthographic views (left / right / front / back / top), a small triangle rasteriser (depth + triangle id), the clay
colours per material hint."""
import json, os
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
KIT = os.path.dirname(os.path.dirname(HERE))          # planetkit/
BUILD = os.path.join(HERE, "build")
REF = os.path.join(KIT, "ref")

# name: (toward the camera, screen right, screen up) in model space (three.js: y up, +z front, +x = the vehicle's left)
VIEWS = {
    "left":  ((1, 0, 0), (0, 0, -1), (0, 1, 0)),
    "right": ((-1, 0, 0), (0, 0, 1), (0, 1, 0)),
    "front": ((0, 0, 1), (1, 0, 0), (0, 1, 0)),
    "back":  ((0, 0, -1), (-1, 0, 0), (0, 1, 0)),
    "top":   ((0, 1, 0), (0, 0, -1), (-1, 0, 0)),
}
WORD = {"left": "LEFT SIDE", "right": "RIGHT SIDE", "front": "FRONT", "back": "BACK", "top": "TOP (seen from above)"}

CLAY = {  # what each hint looks like in the clay sheet (sRGB); body / trim get the vehicle's own default colours
    "chrome": (196, 202, 208), "glass": (84, 104, 122), "rubber": (52, 50, 50), "steel": (112, 112, 114), "wood": (150, 104, 62),
    "canvas": (176, 166, 120), "seat": (128, 52, 44), "lamp": (240, 228, 180), "taillamp": (196, 40, 32), "amber": (230, 150, 40),
    "grille": (78, 80, 84), "galv": (176, 182, 184), "straw": (214, 186, 96), "wicker": (180, 140, 84), "blade": (150, 156, 160),
    "rust": (150, 80, 40), "plate": (232, 222, 190), "dash": (60, 56, 54), "tread": (58, 56, 56), "rim": (200, 196, 186),
    "hay": (200, 180, 90), "dark": (60, 60, 60),
    # the skyship (Planet Kit): ivory hull, deep teal trim, brass fittings, dark heat-tinted engine metal, glowing cores
    "body": (226, 214, 186), "hull": (226, 214, 186), "trim": (44, 96, 112), "brass": (190, 146, 70), "engine": (70, 66, 70), "glow": (120, 200, 230),
}


def hexrgb(h): h = h.lstrip("#"); return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def load(id_):
    return json.load(open(os.path.join(BUILD, id_ + ".json"), encoding="utf8"))


def world_tris(M, where="scene"):
    """every triangle of the model in model space: P (n,3,3), hint (n,), role (n,), owner (n,) = index into the list it
    came from, plus that list: [(piece, matrix)]"""
    items = [(s["piece"], np.array(s["m"])) for s in M["scene"]] if where == "scene" else [(k, np.array(m)) for k, m in M["bake"].items()]
    Ps, H, R, O = [], [], [], []
    for oi, (k, m) in enumerate(items):
        pc = M["pieces"][k]
        V = np.array(pc["verts"], dtype=np.float64); T = np.array(pc["tris"], dtype=np.int64)
        W = V @ m[:3, :3].T + m[:3, 3]
        Ps.append(W[T]); H += pc["hint"]; R += pc["role"]; O += [oi] * len(T)
    return np.concatenate(Ps), np.array(H), np.array(R), np.array(O), items


def raster(P2, depth, W, H, attrs=None):
    """rasterise triangles (P2: n×3×2 pixel coords, depth: n×3, larger = nearer). Returns zbuf (H, W) and tri id (H, W)
    (-1 = empty)."""
    zb = np.full((H, W), -np.inf); tid = np.full((H, W), -1, dtype=np.int64)
    for i in range(len(P2)):
        a, b, c = P2[i]
        x0, x1 = int(max(0, np.floor(min(a[0], b[0], c[0])))), int(min(W - 1, np.ceil(max(a[0], b[0], c[0]))))
        y0, y1 = int(max(0, np.floor(min(a[1], b[1], c[1])))), int(min(H - 1, np.ceil(max(a[1], b[1], c[1]))))
        if x1 < x0 or y1 < y0: continue
        den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(den) < 1e-12: continue
        xs, ys = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
        l0 = ((b[1] - c[1]) * (xs - c[0]) + (c[0] - b[0]) * (ys - c[1])) / den
        l1 = ((c[1] - a[1]) * (xs - c[0]) + (a[0] - c[0]) * (ys - c[1])) / den
        l2 = 1 - l0 - l1
        ins = (l0 >= -1e-4) & (l1 >= -1e-4) & (l2 >= -1e-4)
        if not ins.any(): continue
        z = l0 * depth[i, 0] + l1 * depth[i, 1] + l2 * depth[i, 2]
        sub = zb[y0:y1 + 1, x0:x1 + 1]; st = tid[y0:y1 + 1, x0:x1 + 1]
        win = ins & (z > sub)
        sub[win] = z[win]; st[win] = i
    return zb, tid


def tri_normals(P):
    n = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]); L = np.linalg.norm(n, axis=1, keepdims=True)
    return n / np.maximum(L, 1e-12)


def smooth_normals(P, angle=40):
    """per-corner normals: average of the neighbouring triangles (sharing a corner position) within `angle` degrees"""
    fn = tri_normals(P); area = np.linalg.norm(np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]), axis=1)
    key = np.round(P.reshape(-1, 3) * 2000).astype(np.int64)
    _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.reshape(-1)
    acc = {}
    for c, g in enumerate(inv): acc.setdefault(g, []).append(c)
    out = np.repeat(fn, 3, axis=0).copy(); cosl = np.cos(np.radians(angle)); fnw = fn * area[:, None]
    for g, corners in acc.items():
        if len(corners) < 2: continue
        ts = np.array(corners) // 3
        for c, t in zip(corners, ts):
            ok = (fn[ts] @ fn[t]) > cosl
            s = fnw[ts[ok]].sum(0); L = np.linalg.norm(s)
            if L > 1e-12: out[c] = s / L
    return out.reshape(-1, 3, 3)
