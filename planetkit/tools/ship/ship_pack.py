"""Planet Kit skyship: pack the built + baked ship into what the page loads (after vehiclekit/tools/vk_pack.py, one model).
    python planetkit/tools/ship/ship_pack.py
In:  tools/ship/build/ship.json (mesh, UVs, sockets), tools/ship/build/ship_tex.png (the baked painting)
Out: models/ship.png (the painted texture), models/ship-low.png (half size, for quality 'low'),
     models/ship.bin (positions f32[3], normals f32[3], uvs f32[2], indices u16 or u32; each block 4-byte aligned),
     models/ship.json (byte offsets + counts, sockets, size, bounds, triangle count, the part list)."""
import json, os, sys
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ship_scene import KIT, BUILD, load, smooth_normals


def main():
    M = load("ship"); pc = M["pieces"]["body"]
    V = np.array(pc["verts"], float); Tr = np.array(pc["tris"], int); UV = np.array(pc["uv"], float).reshape(-1, 3, 2)
    P = V[Tr]; N = smooth_normals(P, 40)
    vi = Tr.reshape(-1); uv = UV.reshape(-1, 2); nr = N.reshape(-1, 3)
    keys = np.concatenate([vi[:, None], np.round(uv * 65535).astype(np.int64), np.round(nr * 127).astype(np.int64)], 1)
    uniq, first, inv = np.unique(keys, axis=0, return_index=True, return_inverse=True); inv = inv.reshape(-1)
    pos = V[vi[first]].astype(np.float32); nrm = nr[first].astype(np.float32); uvs = uv[first].astype(np.float32)
    nv = len(first); idx = inv.astype(np.uint16 if nv < 65536 else np.uint32)
    blob = bytearray(); lay = {}
    for name, arr, kind, n in (("position", pos, "f32", 3), ("normal", nrm, "f32", 3), ("uv", uvs, "f32", 2), ("index", idx, "u16" if idx.dtype == np.uint16 else "u32", 1)):
        lay[name] = {"off": len(blob), "type": kind, "size": n, "count": int(arr.size // n)}
        b = arr.tobytes(); blob += b; blob += b"\0" * ((4 - len(b) % 4) % 4)
    out = os.path.join(KIT, "models"); os.makedirs(out, exist_ok=True)
    tex = Image.open(os.path.join(BUILD, "ship_tex.png")).convert("RGB")
    tex.save(os.path.join(out, "ship.png"), optimize=True)
    tex.resize((tex.size[0] // 2, tex.size[1] // 2), Image.LANCZOS).save(os.path.join(out, "ship-low.png"), optimize=True)
    open(os.path.join(out, "ship.bin"), "wb").write(bytes(blob))
    lo, hi = pos.min(0).tolist(), pos.max(0).tolist()
    S = M["sockets"]
    S["bounds"] = {"min": [round(x, 3) for x in lo], "max": [round(x, 3) for x in hi]}
    size = {"length": round(hi[2] - lo[2], 3), "width": round(hi[0] - lo[0], 3), "height": round(hi[1] - lo[1], 3)}
    parts = {}
    for q in M["parts"]["body"]: parts[q["name"]] = parts.get(q["name"], 0) + q["faces"]
    json.dump({"_doc": "Planet Kit skyship (tools/ship/ship_pack.py). Model space: metres, y up, nose +z, +x = the pilot's left, feet on y = 0. ship.bin blocks at `off`: position f32×3, normal f32×3, uv f32×2 (v = 1 is the top row of ship.png), index u16/u32 — each padded to 4 bytes.",
               "format": "planetkit-ship-1", "bin": "ship.bin", "texture": "ship.png", "textureLow": "ship-low.png", "textureSize": tex.size[0],
               "vertices": nv, "tris": int(len(Tr)), "layout": lay, "sockets": S, "size": size, "parts": parts},
              open(os.path.join(out, "ship.json"), "w"), indent=1)
    print(f"pack ship: {len(Tr)} tris, {nv} vertices, {len(blob) / 1024:.0f} KB mesh, texture {tex.size[0]}, size {size}")


if __name__ == "__main__":
    main()
