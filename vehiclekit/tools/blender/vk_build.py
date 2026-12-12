# Vehicle Kit (K2): build the chunky models in Blender, lay out clean UVs, export them for the paint pipeline.
#   blender -b --python vehiclekit/tools/blender/vk_build.py -- [id…]        (no ids = all 17)
# In:  data/contract.json (sockets, wheels, moving parts — frozen from the old models)
# Out: build/<id>.json — pieces (body, one mesh per wheel kind, moving parts) with local vertices, triangles, the UV of
#      every corner, role + hint per triangle; `bake` = where each piece sits for the paint projection; `scene` = every
#      instance (all wheels) for the clay views. Prints triangles and the footprint against the contract.
import bpy, bmesh, json, math, os, sys
from mathutils import Vector, Matrix, Euler

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import importlib, vk_lib, vk_models
importlib.reload(vk_lib); importlib.reload(vk_models)
from vk_models import BUILD, wheel, steering, MARKS, WHEEL_STYLE

KIT = os.path.dirname(os.path.dirname(HERE))
CON = json.load(open(os.path.join(KIT, "data", "contract.json"), encoding="utf8"))
OUT = os.path.join(KIT, "build"); os.makedirs(OUT, exist_ok=True)


def wkey(w): return f"wheel:{w['kind']}:{w['r']}:{w['width']}"


def xform(at=(0, 0, 0), rot_y=0.0, rot_x=0.0):
    return Matrix.Translation(Vector(at)) @ Euler((rot_x, rot_y, 0), "XYZ").to_matrix().to_4x4()


def build(id_):
    C = CON[id_]
    body, movers = BUILD[id_](C)
    pieces = {"body": body}
    scene, bake = [{"piece": "body", "m": [list(r) for r in Matrix.Identity(4)]}], {"body": Matrix.Identity(4)}
    for w in C["wheels"]:
        k = wkey(w)
        if k not in pieces: pieces[k] = wheel(w["kind"], w["r"], w["width"], WHEEL_STYLE.get(id_))
        ry = math.pi / 2 if w["kind"] == "spare" else (math.pi if w["side"] < 0 else 0.0)
        M = xform(w["at"], ry)
        scene.append({"piece": k, "wheel": w["name"], "m": [list(r) for r in M]})
        if k not in bake or w["side"] > 0: bake.setdefault(k, M)
    for m in C["movers"]:
        if m["kind"] == "steering_wheel": pc = steering(m["R"]); key = "mover:" + m["name"]
        elif m["name"] in movers: pc = movers[m["name"]]; key = "mover:" + m["name"]
        else: continue
        pieces[key] = pc
        M = xform(m["at"], 0.0, m.get("tilt", 0.0))
        scene.append({"piece": key, "mover": m["name"], "m": [list(r) for r in M]}); bake[key] = M
    # H7: module marks — optional parts in model space (identity), hidden until a game shows them; not in the scene
    # (the clay sheet, the footprint and the triangle count are the model without marks), painted from their own sheet
    marks = []
    for nm, pc in (MARKS[id_](C).items() if id_ in MARKS else []):
        key = "mark:" + nm; pieces[key] = pc; I = Matrix.Identity(4)
        marks.append({"piece": key, "mark": nm, "on": (C.get("marks") or {}).get(nm, {}).get("on"), "m": [list(r) for r in I]}); bake[key] = I

    culled = sum(pc.cull() for pc in pieces.values())
    # one Blender mesh of every piece where it sits for the bake (wheels once per kind), unwrapped together
    names = list(pieces)
    V, F, PI_, LP, RO, HI = [], [], [], [], [], []
    for pi, k in enumerate(names):
        pv, pf, pr, ph = pieces[k].mesh(); M = bake[k]; o = len(V)
        for v in pv: V.append(tuple(M @ Vector(v))); LP.append(v)
        for f, r, h in zip(pf, pr, ph): F.append([o + i for i in f]); PI_.append(pi); RO.append(r); HI.append(h)
    me = bpy.data.meshes.new(id_); me.from_pydata(V, [], F); me.update()
    for nm, vals in (("piece", PI_), ("role", RO), ("hint", HI)):
        a = me.attributes.new(nm, "INT", "FACE"); a.data.foreach_set("value", vals)
    a = me.attributes.new("lpos", "FLOAT_VECTOR", "POINT"); a.data.foreach_set("vector", [c for v in LP for c in v])
    ob = bpy.data.objects.new(id_, me); bpy.context.scene.collection.objects.link(ob)
    for o in bpy.data.objects:
        if o is not None and o.name in bpy.context.view_layer.objects: o.select_set(False)
    ob.select_set(True); bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(50), island_margin=0.012, area_weight=0.0, correct_aspect=True, scale_to_bounds=False)
    # undersides (facing the ground: no camera in the game ever sees them) get a quarter of their texture space
    ebm = bmesh.from_edit_mesh(me); uvl = ebm.loops.layers.uv.verify(); ebm.normal_update()
    for f in ebm.faces:
        if f.normal.y < -0.6:
            c = sum((l[uvl].uv for l in f.loops), Vector((0, 0))) / len(f.loops)
            for l in f.loops: l[uvl].uv = c + (l[uvl].uv - c) * 0.25
    bmesh.update_edit_mesh(me)
    bpy.ops.uv.pack_islands(margin=0.006, rotate=True, scale=True, shape_method="CONCAVE")
    bpy.ops.object.mode_set(mode="OBJECT")
    bm = bmesh.new(); bm.from_mesh(me)
    bmesh.ops.triangulate(bm, faces=bm.faces[:], quad_method="BEAUTY", ngon_method="BEAUTY")
    uvl = bm.loops.layers.uv.active
    lp = bm.verts.layers.float_vector.get("lpos")
    lay = {nm: bm.faces.layers.int.get(nm) for nm in ("piece", "role", "hint")}
    bm.verts.index_update()
    out = {k: {"verts": [], "tris": [], "uv": [], "role": [], "hint": [], "vmap": {}} for k in names}
    for f in bm.faces:
        P = out[names[f[lay["piece"]]]]; tri = []
        for l in f.loops:
            vi = l.vert.index
            if vi not in P["vmap"]: P["vmap"][vi] = len(P["verts"]); P["verts"].append([round(c, 5) for c in l.vert[lp]])
            tri.append(P["vmap"][vi]); P["uv"] += [round(l[uvl].uv.x, 5), round(l[uvl].uv.y, 5)]
        P["tris"].append(tri); P["role"].append(f[lay["role"]]); P["hint"].append(f[lay["hint"]])
    bm.free()
    for k in names: del out[k]["vmap"]
    # footprint (every instance) against the contract
    lo, hi = [1e9] * 3, [-1e9] * 3
    for inst in scene:
        M = Matrix(inst["m"])
        for v in out[inst["piece"]]["verts"]:
            q = M @ Vector(v)
            for i in range(3): lo[i] = min(lo[i], q[i]); hi[i] = max(hi[i], q[i])
    b = C["bounds"]; tris = sum(len(out[i["piece"]]["tris"]) for i in scene)
    diff = max(abs(lo[0] - b["min"][0]), abs(hi[0] - b["max"][0]), abs(lo[2] - b["min"][2]), abs(hi[2] - b["max"][2]))
    print(f"RES {id_}: {tris} tris ({len(out['body']['tris'])} body, {culled} hidden faces dropped), footprint x {lo[0]:.3f}..{hi[0]:.3f} (want {b['min'][0]}..{b['max'][0]}) "
          f"z {lo[2]:.3f}..{hi[2]:.3f} (want {b['min'][2]}..{b['max'][2]}) y {lo[1]:.3f}..{hi[1]:.3f} (want ..{b['max'][1]})  worst {diff:.3f}")
    for mk in marks:
        vs = out[mk["piece"]]["verts"]; mlo = [min(v[i] for v in vs) for i in range(3)]; mhi = [max(v[i] for v in vs) for i in range(3)]
        print(f"MARK {id_} {mk['mark']}: {len(out[mk['piece']]['tris'])} tris, x {mlo[0]:.3f}..{mhi[0]:.3f} z {mlo[2]:.3f}..{mhi[2]:.3f} y ..{mhi[1]:.3f}")
    from vk_lib import HINTS
    json.dump({"id": id_, "hints": HINTS, "pieces": out, "bake": {k: [list(r) for r in M] for k, M in bake.items()}, "scene": scene, "marks": marks,
               "parts": {k: [{x: y for x, y in q.items() if x != "f0"} for q in pieces[k].parts] for k in names}, "box": {"min": lo, "max": hi}},
              open(os.path.join(OUT, id_ + ".json"), "w"), separators=(",", ":"))
    bpy.data.objects.remove(ob); bpy.data.meshes.remove(me)


args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
for id_ in (args or [k for k in CON if not k.startswith("_")]):
    build(id_)
