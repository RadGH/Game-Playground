"""Vehicle Kit (K2): pack every baked model into what the game loads.
    python vehiclekit/tools/vk_pack.py
In:  build/<id>.json (meshes + UVs), build/<id>_tex.png (the baked painting)
Out: models/vehicles.png (ONE 2048 × 4096 atlas: a 512 tile per vehicle / trailer, a 256 tile per attachment and per
     Crownmarch R9 war machine — catalogue `tile: 256`, seen from a strategy camera),
     models/vehicles.bin (every piece: positions f32, normals i8, atlas UVs u16, role u8, triangles u16),
     models/vehicles.json (per model: tile, pieces with byte offsets + counts + their part list, the instances (wheels,
     moving parts), triangle counts, the footprint box). js/kit.js and js/spec.js read these."""
import json, os, struct, sys
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from vk_scene import KIT, BUILD, load, smooth_normals

CAT = json.load(open(os.path.join(KIT, "data", "vehicles.json"), encoding="utf8"))
CON = json.load(open(os.path.join(KIT, "data", "contract.json"), encoding="utf8"))
AW, AH = 2048, 4096; BIG = 512; SMALL = 256   # Crownmarch R9: 4096 tall (23 vehicle / craft tiles, then 6 tiles of 4 × 256: 8 attachments + 16 war machines); R5 3584, T6 3072, H7 2048


def tiles():
    ids = [k for k in CAT if not k.startswith("_")]
    small_ = lambda i: CAT[i]["kind"] == "implement" or CAT[i].get("tile") == SMALL
    big = [i for i in ids if not small_(i)]; small = [i for i in ids if CAT[i]["kind"] == "implement"] + [i for i in ids if CAT[i]["kind"] != "implement" and small_(i)]
    out = {}; slot = 0
    for i in big: out[i] = ((slot % 4) * BIG, (slot // 4) * BIG, BIG); slot += 1
    for j, i in enumerate(small):
        s = slot + j // 4; q = j % 4
        out[i] = ((s % 4) * BIG + (q % 2) * SMALL, (s // 4) * BIG + (q // 2) * SMALL, SMALL)
    return out


def main():
    T = tiles(); atlas = Image.new("RGB", (AW, AH), (128, 128, 128))
    blob = bytearray(); models = {}
    for id_, (tx, ty, ts) in T.items():
        M = load(id_)
        tex = Image.open(os.path.join(BUILD, f"{id_}_tex.png")).convert("RGB")
        if tex.size[0] != ts: tex = tex.resize((ts, ts), Image.LANCZOS)
        atlas.paste(tex, (tx, ty))
        pieces = {}
        for key, pc in M["pieces"].items():
            V = np.array(pc["verts"], float); Tr = np.array(pc["tris"], int); UV = np.array(pc["uv"], float).reshape(-1, 3, 2)
            P = V[Tr]; N = smooth_normals(P)
            role = np.repeat(np.array(pc["role"]), 3)
            # atlas UVs (texture row 0 = top; three.js flips images, so v = 1 is the top row)
            u = (tx + UV[..., 0] * ts) / AW; v = 1 - (ty + (1 - UV[..., 1]) * ts) / AH
            uq = np.round(np.clip(u, 0, 1) * 65535).astype(np.uint16).reshape(-1); vq = np.round(np.clip(v, 0, 1) * 65535).astype(np.uint16).reshape(-1)
            nq = np.round(N.reshape(-1, 3) * 127).astype(np.int8)
            vi = np.repeat(Tr.reshape(-1, 1), 1, 1).reshape(-1)
            keys = np.stack([vi, uq, vq, nq[:, 0].astype(np.int64), nq[:, 1], nq[:, 2], role], 1)
            uniq, first, inv = np.unique(keys, axis=0, return_index=True, return_inverse=True)
            inv = inv.reshape(-1)
            nv = len(uniq)
            if nv > 65535: raise SystemExit(f"{id_} {key}: {nv} vertices")
            pos = V[vi[first]].astype(np.float32); nrm = np.zeros((nv, 4), np.int8); nrm[:, :3] = nq[first]
            uvs = np.stack([uq[first], vq[first]], 1).astype(np.uint16); rol = role[first].astype(np.uint8)
            idx = inv.astype(np.uint16)
            off = len(blob)
            for arr in (pos, nrm, uvs, rol, idx):
                b = arr.tobytes(); blob += b; blob += b"\0" * ((4 - len(b) % 4) % 4)
            pieces[key] = {"off": off, "v": int(nv), "t": int(len(Tr)), "parts": [{"name": p["name"], "hint": p["hint"], "tris": p["faces"]} for p in M["parts"][key]]}
        tri = {"body": 0, "wheels": 0, "movers": 0}
        for s in M["scene"]:
            n = pieces[s["piece"]]["t"]
            tri["body" if s["piece"] == "body" else "wheels" if s["piece"].startswith("wheel") else "movers"] += n
        tri["total"] = sum(tri.values())
        box = {k: [round(x, 3) for x in M["box"][k]] for k in ("min", "max")}
        models[id_] = {"tile": [tx, ty, ts], "pieces": pieces, "scene": M["scene"], "tris": tri, "box": box}
        if M.get("marks"):   # H7: module marks (hidden until a game shows them; not in the triangle count above)
            models[id_]["marks"] = [{**{k: v for k, v in mk.items() if k != "m"}, "tris": pieces[mk["piece"]]["t"]} for mk in M["marks"]]
        print(f"pack {id_}: {tri['total']} tris ({tri['body']} body + {tri['wheels']} wheels + {tri['movers']} moving), tile {ts}")
    os.makedirs(os.path.join(KIT, "models"), exist_ok=True)
    atlas.save(os.path.join(KIT, "models", "vehicles.png"), optimize=True)
    open(os.path.join(KIT, "models", "vehicles.bin"), "wb").write(bytes(blob))
    json.dump({"_doc": "Vehicle Kit painted models (K2, tools/vk_pack.py). Per piece in vehicles.bin at `off`: v × position f32[3], v × normal i8[4], v × uv u16[2] (atlas, normalised), v × role u8 (0 fixed, 1 paint, 2 trim), t × 3 indices u16 — each block padded to 4 bytes. scene = the instances (m = 4 × 4 row-major, model space); marks (H7) = optional module parts in model space, { piece, mark, on (a moving part it rides on, or null), tris }.",
               "format": "vehiclekit-2", "atlas": {"file": "vehicles.png", "w": AW, "h": AH}, "models": models},
              open(os.path.join(KIT, "models", "vehicles.json"), "w"), separators=(",", ":"))
    print(f"pack: {len(models)} models, {len(blob) / 1024:.0f} KB of meshes")


if __name__ == "__main__":
    main()
