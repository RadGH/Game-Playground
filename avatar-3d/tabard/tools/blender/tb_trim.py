# Tabard: a smaller-headed copy of a painted held weapon (owner G11, 2026-12-03: "the two-handers are mostly the right
# length but have too-big heads"). No repaint: the copy keeps every triangle, its texture layout and its painting;
# only points move.
#   blender -b --python tools/blender/tb_trim.py -- <prop id…>      (ids with props.json trimOf; none = all of them)
# How: the source's build file (build/prop_<from>.blend: the mesh the painting was baked onto, with its texture layout)
# is opened, the same piece list is built again with tb_prop.py's own build_mesh — but each piece's points are moved
# as the piece is made (same points, same order, so they drop straight onto the baked mesh) — and the result is
# exported with the source's baked texture (build/prop_<from>_tex.png).
# props.json <id>.trimOf = { from: <prop>, above: <metres up the weapon from the fist> } and either
#   head: k     — every piece lying wholly above `above` shrinks by k about the point on the weapon's axis at the head's
#                 top (the length is kept). A socket round the shaft (an unturned box or ring on the axis) keeps at
#                 least the shaft's width + 1.2 cm across, so the haft never pokes through it.
#   blade: { kx, ky, guard } — greatswords: pieces above `above` narrow across (x) by kx and in thickness (y) by ky,
#                 the length kept; pieces at the guard (between the fist and `above`) narrow across by `guard`.
# Then tb_prop.py -- sockets (the copy's place on both bodies).
import bpy, json, math, os, sys
from mathutils import Vector
here = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, here)
targs = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
sys.argv = [sys.argv[0], "--", "none"]        # tb_prop.py's command dispatch below the helpers does nothing for "none"
src_ = open(os.path.join(here, "tb_prop.py"), encoding="utf-8").read()
exec(compile(src_.split('\nif cmd == "build":')[0], "tb_prop.py", "exec"))   # PROPS, build_mesh, held_piece, …
OUTD = os.path.join(L.TABARD, "models", "props"); BUILDD = os.path.join(L.TABARD, "build")
ids = targs or [k for k, v in PROPS.items() if v.get("trimOf")]
_orig_piece = held_piece


def stamp(path):
    """asset.extras.tabardRelayout (as tb_relayout.py): this copy was made from the cleaned source."""
    import struct
    b = open(path, "rb").read(); jl = struct.unpack_from("<I", b, 12)[0]
    J = json.loads(b[20:20 + jl]); rest = b[20 + jl:]
    J.setdefault("asset", {}).setdefault("extras", {})["tabardRelayout"] = 2
    js = json.dumps(J, separators=(",", ":")).encode()
    while len(js) % 4: js += b" "
    open(path, "wb").write(struct.pack("<III", 0x46546C67, 2, 12 + 8 + len(js) + len(rest)) + struct.pack("<II", len(js), 0x4E4F534A) + js + rest)


def run(pid):
    spec = PROPS[pid]["trimOf"]; src = spec["from"]; above = spec["above"]
    pieces = PROPS[src]["build"]["pieces"]
    # where things are: the pieces built once as they are, their extents
    ext = []
    def probe(bm, pc):
        bm.verts.ensure_lookup_table(); n0 = len(bm.verts); _orig_piece(bm, pc); bm.verts.ensure_lookup_table()
        vs = [v.co.copy() for v in list(bm.verts)[n0:]]; ext.append(vs)
    globals()["held_piece"] = probe; b0 = build_mesh(src); globals()["held_piece"] = _orig_piece
    zmin = [min(v.z for v in vs) for vs in ext]
    head = [i for i, z in enumerate(zmin) if z >= above - 1e-4]
    top = max(v.z for i in head for v in ext[i]) if head else 0
    shaft_r = min((max(Vector((v.x, v.y)).length for v in ext[i]) for i, pc in enumerate(pieces)
                   if pc["k"] == "rod" and not pc.get("tilt") and i not in head and max(v.z for v in ext[i]) > above), default=0.03)
    def socket(pc): return pc["k"] in ("box", "ring") and not pc.get("tilt") and abs(pc.get("c", [0, 0, 0])[0]) < 1e-6 and abs(pc.get("c", [0, 0, 0])[1]) < 1e-6 and not pc.get("at")
    count = [0]
    def xform(i, pc, p):
        """Where point p of piece i goes in the trimmed copy."""
        if "head" in spec and i in head:
            k = spec["head"]; z = top + (p.z - top) * k
            if socket(pc):
                r = Vector((p.x, p.y)).length; r2 = max(r * k, min(r, shaft_r + 0.012)); s_ = r2 / r if r > 1e-6 else 1.0
                return Vector((p.x * s_, p.y * s_, z))
            return Vector((p.x * k, p.y * k, z))
        if "blade" in spec:
            b = spec["blade"]
            if i in head: return Vector((p.x * b["kx"], p.y * b.get("ky", b["kx"]), p.z))
            if b.get("guard", 1.0) != 1.0 and zmin[i] > 0.0 and max(v.z for v in ext[i]) < above + 0.02: return Vector((p.x * b["guard"], p.y, p.z))
        return p.copy()
    def moved(bm, pc):
        i = count[0]; count[0] += 1
        bm.verts.ensure_lookup_table(); n0 = len(bm.verts); _orig_piece(bm, pc); bm.verts.ensure_lookup_table()
        for v in list(bm.verts)[n0:]: v.co = xform(i, pc, v.co)
    globals()["held_piece"] = moved; nb = build_mesh(src); globals()["held_piece"] = _orig_piece
    co_new = [v.co.copy() for v in nb.data.vertices]
    # G21: when the source got the clean mesh (tb_relayout.py: build/prop_<src>_clean.blend + _tex_clean.png), the copy
    # is made from THAT: every point of the clean file is moved by its piece's move (the piece found from the nearest
    # point of a fresh clean build: the clean file joined, split and nudged a few points, so the order differs)
    cleanb = os.path.join(BUILDD, f"prop_{src}_clean.blend")
    rl = json.load(open(os.path.join(L.TABARD, "data", "relayout.json"), encoding="utf-8"))
    use_clean = os.path.exists(cleanb) and src not in rl.get("optOut", {})
    if use_clean:
        from mathutils import kdtree
        globals()["CLEAN"] = True
        # every point of the clean build, with the piece it belongs to; each point of the clean file (the tidy added and
        # moved a few) takes its nearest one's piece and goes where that piece's move sends it
        owner = []; cnt = [0]
        def tag(bm, pc):
            bm.verts.ensure_lookup_table(); n0 = len(bm.verts); _orig_piece(bm, pc); bm.verts.ensure_lookup_table()
            owner.extend([cnt[0]] * (len(bm.verts) - n0)); cnt[0] += 1
        globals()["held_piece"] = tag; b1 = build_mesh(src); globals()["held_piece"] = _orig_piece
        from mathutils.bvhtree import BVHTree
        co0 = [v.co.copy() for v in b1.data.vertices]; polys = [tuple(p_.vertices) for p_ in b1.data.polygons]
        fowner = [owner[p_[0]] if p_[0] < len(owner) else 0 for p_ in polys]
        globals()["CLEAN"] = False
        bvh = BVHTree.FromPolygons(co0, polys)
        bpy.ops.wm.open_mainfile(filepath=cleanb)
        o = bpy.data.objects[src]
        for v in o.data.vertices:   # the piece of the nearest face (a point the tidy added lies on its own piece's face)
            hit = bvh.find_nearest(v.co); pi = fowner[hit[2]] if hit[2] is not None else 0; v.co = xform(pi, pieces[pi], v.co)
        tex = os.path.join(BUILDD, f"prop_{src}_tex_clean.png")
    else:
        # the baked mesh: the build file (same points in the same order), its texture layout = the painting's
        bpy.ops.wm.open_mainfile(filepath=os.path.join(BUILDD, f"prop_{src}.blend"))
        o = bpy.data.objects[src]
        if len(co_new) != len(o.data.vertices):
            raise SystemExit(f"tb_trim {pid}: the rebuilt {src} has {len(co_new)} points, the build file {len(o.data.vertices)}")
        for a, c in zip(o.data.vertices, co_new): a.co = c
        tex = os.path.join(BUILDD, f"prop_{src}_tex.png")
    o.data.update()
    m = bpy.data.materials.new(pid); m.use_nodes = True
    bs = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED"); bs.inputs["Roughness"].default_value = 0.9
    t = m.node_tree.nodes.new("ShaderNodeTexImage"); t.image = bpy.data.images.load(tex)
    m.node_tree.links.new(t.outputs["Color"], bs.inputs["Base Color"])
    o.data.materials.clear(); o.data.materials.append(m)
    for x in list(bpy.data.objects):
        if x is not o: bpy.data.objects.remove(x)
    o.name = pid
    bpy.ops.object.select_all(action="DESELECT"); o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUTD, f"{pid}.glb"), use_selection=True, export_image_format="WEBP", export_image_quality=85)
    if use_clean: stamp(os.path.join(OUTD, f"{pid}.glb"))
    print("RES trim", "(clean)" if use_clean else "", pid, "from", src, "head pieces", head if "head" in spec else [i for i in head], "shaft r", round(shaft_r, 3))


for pid in ids: run(pid)
