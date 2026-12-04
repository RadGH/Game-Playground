# Tabard banners: raised pieces that should not stand out of a banner (2026-12-03, weapons-round nits: the Studded
# Targe's 26 iron studs and the Ridged Pavise's spine showed as bumps and a stripe through every banner). This moves
# those pieces of a baked prop into their own child node named "banner_hide"; tabard.js hides that node while the
# prop shows a banner (and shows it again with none), so the bare shield keeps its studs / ridge.
#   python tools/banner_hide.py              all entries in JOBS
#   python tools/banner_hide.py <prop id>    one
# Run it again after every bake of these props (tools/bake-props.sh writes a single-mesh file). Safe to run twice:
# a file that already has the node is left alone. A piece = a connected part of the mesh (triangles sharing corners);
# each job says which parts to take by their size and place (metres, prop file axes: x across, y up, z out of the front).
import json, os, struct, sys
import numpy as np

T = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
JOBS = {
    # 26 studs: small parts (each ~3 cm) standing on the front of the face
    "wpn_shield_targe": {"max_size": 0.045, "min_z": 0.0},
    # the spine down the middle of the face: narrow, tall, in front
    "wpn_shield_pavise": {"max_x": 0.09, "min_y": 0.5, "min_z": 0.08},
}
DT = {5126: np.float32, 5123: np.uint16, 5125: np.uint32, 5121: np.uint8}
N = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}


def read(path):
    b = open(path, "rb").read()
    jl = struct.unpack_from("<I", b, 12)[0]
    J = json.loads(b[20:20 + jl])
    bl = struct.unpack_from("<I", b, 20 + jl)[0]
    return J, bytearray(b[28 + jl: 28 + jl + bl])


def write(path, J, bin_):
    while len(bin_) % 4: bin_.append(0)
    js = json.dumps(J, separators=(",", ":")).encode()
    while len(js) % 4: js += b" "
    out = struct.pack("<III", 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(bin_))
    out += struct.pack("<II", len(js), 0x4E4F534A) + js + struct.pack("<II", len(bin_), 0x004E4942) + bytes(bin_)
    open(path, "wb").write(out)


def accessor(J, bin_, i):
    a = J["accessors"][i]; bv = J["bufferViews"][a["bufferView"]]
    n = N[a["type"]]; o = bv.get("byteOffset", 0) + a.get("byteOffset", 0)
    arr = np.frombuffer(bytes(bin_), DT[a["componentType"]], a["count"] * n, o)
    return arr.reshape(-1, n) if n > 1 else arr


def parts(P, I):
    key = {}; vid = np.array([key.setdefault(tuple(np.round(p, 4)), len(key)) for p in P])
    parent = list(range(len(key)))
    def f(a):
        while parent[a] != a: parent[a] = parent[parent[a]]; a = parent[a]
        return a
    for t in I:
        a, b, c = vid[t]; parent[f(a)] = f(b); parent[f(b)] = f(c)
    C = {}
    for ti, t in enumerate(I): C.setdefault(f(vid[t[0]]), []).append(ti)
    return list(C.values())


def take(job, pts):
    lo, hi = pts.min(0), pts.max(0); size = hi - lo; c = pts.mean(0)
    if "max_size" in job and size.max() > job["max_size"]: return False
    if "max_x" in job and size[0] > job["max_x"]: return False
    if "min_y" in job and size[1] < job["min_y"]: return False
    if "min_z" in job and c[2] < job["min_z"]: return False
    return True


def run(pid):
    path = os.path.join(T, "models", "props", f"{pid}.glb")
    J, bin_ = read(path)
    if any(n.get("name") == "banner_hide" for n in J["nodes"]): print("SKIP", pid, "(already split)"); return
    mi = next(i for i, n in enumerate(J["nodes"]) if "mesh" in n)
    node = J["nodes"][mi]; mesh = J["meshes"][node["mesh"]]; pr = mesh["primitives"][0]
    P = accessor(J, bin_, pr["attributes"]["POSITION"]); ia = J["accessors"][pr["indices"]]
    I = accessor(J, bin_, pr["indices"]).reshape(-1, 3)
    hide = sorted(t for part in parts(P, I) if take(JOBS[pid], P[I[part].ravel()]) for t in part)
    if not hide: print("NONE", pid); return
    keep = np.array([t for t in range(len(I)) if t not in set(hide)])
    dt = DT[ia["componentType"]]
    def add(idx):
        data = I[idx].astype(dt).ravel().tobytes()
        while len(bin_) % 4: bin_.append(0)
        J["bufferViews"].append({"buffer": 0, "byteOffset": len(bin_), "byteLength": len(data), "target": 34963})
        bin_.extend(data)
        J["accessors"].append({"bufferView": len(J["bufferViews"]) - 1, "componentType": ia["componentType"], "count": int(idx.size * 3), "type": "SCALAR",
                               "max": [int(I[idx].max())], "min": [int(I[idx].min())]})
        return len(J["accessors"]) - 1
    hide = np.array(hide)
    pr["indices"] = add(keep)
    J["meshes"].append({"name": "banner_hide", "primitives": [{**pr, "indices": add(hide)}]})
    J["nodes"].append({"name": "banner_hide", "mesh": len(J["meshes"]) - 1})
    node.setdefault("children", []).append(len(J["nodes"]) - 1)
    J["buffers"][0]["byteLength"] = len(bin_) + (-len(bin_)) % 4
    write(path, J, bin_)
    print("OK", pid, len(hide), "triangles moved to banner_hide,", len(keep), "kept")


if __name__ == "__main__":   # tb_relayout.py imports it and calls run() itself
    for pid in (sys.argv[1:] or JOBS):
        run(pid)
