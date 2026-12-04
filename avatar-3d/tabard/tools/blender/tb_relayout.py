# Tabard relayout (G21 mesh + UV cleanup, artist feedback 2026-12-03): after the paint is projected (tb_prop.py bake),
# move it onto a clean, artist-friendly copy of the same prop and export that instead.
#
#   blender -b --python tb_relayout.py -- <id…>          (tools/bake-props.sh and tools/review-rebake.sh call it for
#                                                        every prop listed in data/relayout.json, right after the bake)
# For each prop:
#   1. builds the prop again with tb_prop.CLEAN = True: quads, no fans of slivers, no squashed layers, UV seams along
#      natural edges (tb_prop.py marks them while modelling);
#   2. cuts the face cover (data/item-traits.json faceCovers part.below) out as its own UV piece, and splits the quads on
#      its edge so the game's cut (js/tabard.js splitCover, per triangle) follows the same line;
#   3. unwraps (angle based), evens out the pieces' scale, packs them with a margin (data/relayout.json margin, share
#      of the texture);
#   4. moves the painting onto the new UVs, one of two ways (data/relayout.json source):
#      "transfer" (default) BAKES the finished texture of the projection mesh (build/prop_<id>.blend with its old UVs
#      and build/prop_<id>_tex.png) onto the clean mesh (Cycles, selected-to-active): the same look, pixel for pixel
#      where the shape is the same; "project" runs the paint projection (tb_project.py) straight onto the clean mesh —
#      for a piece whose shape changed (the pauldron lames: the old ones were squashed, so their texture was too);
#   5. exports models/props/<id>.glb exactly as the bake does (lames / rigid nodes split, WEBP texture) and keeps
#      build/prop_<id>_clean.blend (quads, seams) for the review kit.
# The paint sheet stays the source: a new sheet goes through align -> bake -> this step, nothing to redo by hand.
import bpy, bmesh, json, math, os, sys
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
ids = sys.argv[sys.argv.index("--") + 1:]
sys.argv = sys.argv[:sys.argv.index("--") + 1] + ["relayout"]   # tb_prop.py: a command it does not know = just the helpers
import tb_prop as TP
import tb_lib as L

RL = json.load(open(os.path.join(L.TABARD, "data", "relayout.json"), encoding="utf-8"))
TRAITS = json.load(open(os.path.join(L.TABARD, "data", "item-traits.json"), encoding="utf-8")).get("faceCovers", {})
BUILD, OUT = TP.BUILD, TP.OUT


def cover_faces(bm, part):
    """Faces the game's face-cover cut takes (all corners at or below `below` m up and within `within`° of straight
    ahead; Blender: +Z up, the front is -Y), the way js/tabard.js splitCover tests each triangle."""
    lim = math.radians(part.get("within", 90))
    ok = lambda v: v.co.z <= part["below"] + 1e-4 and abs(math.atan2(v.co.x, -v.co.y)) <= lim + 1e-3
    return ok


def relayout(pid):
    spec = RL["props"][pid]; pr = TP.PROPS[pid]
    # 1. the clean model (head props: measure both heads first; opening a body file empties the scene)
    if pr["place"]["anchor"] in ("head", "head_back"):
        TP.head_size("female"); TP.head_size("male")
    L.reset()
    TP.CLEAN = True
    o = TP.build_mesh(pid); o.name = pid + "__clean"; o.data.name = pid + "__clean"
    TP.CLEAN = False
    me = o.data
    # faces outward (same rule as tb_prop.unwrap: an open shell may come out facing in)
    bpy.context.view_layer.objects.active = o; o.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode="OBJECT")
    c = sum((v.co for v in me.vertices), Vector()) / max(1, len(me.vertices))
    if sum((p.center - c).dot(p.normal) * p.area for p in me.polygons) < 0: me.flip_normals()
    # 2. the face cover: its own UV piece, its edge on quad edges
    fc = TRAITS.get(pr.get("reskinOf", pid)) or {}
    part = fc.get("part") if fc.get("kind") in ("visor", "mask") else None
    bm = bmesh.new(); bm.from_mesh(me)
    nsplit = 0
    if part and part.get("below") is not None:
        ok = cover_faces(bm, part)
        # a quad with exactly 3 corners inside: split it along the diagonal through the outside corner, so neither half
        # counts as cover (otherwise the exported triangle with 3 inside corners would move and leave a notch)
        for f in [f for f in bm.faces if len(f.verts) == 4]:
            out = [v for v in f.verts if not ok(v)]
            if len(out) == 1:
                vs = list(f.verts); i = vs.index(out[0])
                bmesh.ops.connect_verts(bm, verts=[vs[i], vs[(i + 2) % 4]]); nsplit += 1
        inside = {f for f in bm.faces if all(ok(v) for v in f.verts)}
        for e in bm.edges:
            fs = e.link_faces
            if len(fs) == 2:
                a_, b_ = fs[0] in inside, fs[1] in inside
                if a_ != b_: e.seam = True
                elif a_ and b_: e.seam = False      # one piece: no middle seam inside the visor
        print(f"RES {pid}: face cover = {len(inside)} faces, {nsplit} quads split on its edge")
    bm.to_mesh(me); bm.free()
    # 3. unwrap along the seams, even scale, pack
    bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.unwrap(method="ANGLE_BASED", fill_holes=True, margin=0.0)
    bpy.ops.uv.average_islands_scale()
    margin = spec.get("margin", 0.012)
    bpy.ops.uv.pack_islands(rotate=True, margin_method="FRACTION", margin=margin, shape_method="CONCAVE")
    bpy.ops.object.mode_set(mode="OBJECT")
    # 4. bake the projected painting onto the new UVs
    png = os.path.join(BUILD, f"prop_{pid}_tex_clean.png")
    if spec.get("source") == "project":
        project(pid, o, png)
    else:
        transfer(pid, o, png, spec)
    # 5. final material, export as the bake does
    finish(pid, o, png)


def project(pid, o, png):
    """source "project": run the paint projection (tb_project.py, same settings as tb_prop.py bake) straight onto the
    clean mesh's new UVs — for a piece whose shape changed too much for a transfer from the old mesh."""
    import tb_project as TPJ
    from mathutils.bvhtree import BVHTree
    pr = TP.PROPS[pid]
    meta = json.load(open(os.path.join(BUILD, f"prop_{pid}_views.json")))
    bvh = BVHTree.FromPolygons([o.matrix_world @ v.co for v in o.data.vertices], [tuple(p.vertices) for p in o.data.polygons])
    TPJ.project_bake(o, bvh, meta, {k: os.path.join(BUILD, f"prop_{pid}_paint_{k}.png") for k in TPJ.VIEWS}, png,
                     pr.get("texture", 512), alpha=bool(pr.get("seeThrough")), spread=0.0, label=pid, sharp=pr.get("bakeSharp", 12),
                     front_bias=pr.get("bakeFront", 0.35 if pr["place"]["anchor"] == "head" else 0.0))
    me = o.data
    for a_ in [a for a in me.attributes if a.name.startswith("w_") or a.name in ("ppos", "fillw")]: me.attributes.remove(a_)
    for c in list(me.color_attributes): me.color_attributes.remove(c)


def transfer(pid, o, png, spec):
    """source "transfer" (default): bake the finished texture of the projection mesh (old UVs) onto the clean mesh."""
    me = o.data; pr = TP.PROPS[pid]
    blend = os.path.join(BUILD, f"prop_{pid}.blend")
    with bpy.data.libraries.load(blend, link=False) as (src, dst): dst.objects = [pid]
    old = dst.objects[0]; bpy.context.scene.collection.objects.link(old)
    tex = bpy.data.images.load(os.path.join(BUILD, f"prop_{pid}_tex.png"))
    m0 = bpy.data.materials.new("src"); m0.use_nodes = True; nt = m0.node_tree
    for n_ in list(nt.nodes):
        if n_.type != "OUTPUT_MATERIAL": nt.nodes.remove(n_)
    t0 = nt.nodes.new("ShaderNodeTexImage"); t0.image = tex; t0.interpolation = "Closest"
    em = nt.nodes.new("ShaderNodeEmission"); nt.links.new(t0.outputs["Color"], em.inputs[0])
    nt.links.new(em.outputs[0], next(n_ for n_ in nt.nodes if n_.type == "OUTPUT_MATERIAL").inputs[0])
    old.data.materials.clear(); old.data.materials.append(m0)
    size = pr.get("texture", 512)
    img = bpy.data.images.new(pid + "_clean", size, size, alpha=bool(pr.get("seeThrough")))
    m1 = bpy.data.materials.new("dst"); m1.use_nodes = True
    t1 = m1.node_tree.nodes.new("ShaderNodeTexImage"); t1.image = img; m1.node_tree.nodes.active = t1
    me.materials.clear(); me.materials.append(m1)
    sc = bpy.context.scene; sc.render.engine = "CYCLES"; sc.cycles.device = "CPU"; sc.cycles.samples = 1
    bk = sc.render.bake
    bk.use_selected_to_active = True; bk.cage_extrusion = spec.get("cage", 0.006); bk.max_ray_distance = spec.get("ray", 0.02)
    bk.margin = spec.get("bakeMargin", 8); bk.margin_type = "EXTEND"
    for ob in bpy.context.view_layer.objects: ob.select_set(False)
    old.select_set(True); o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.bake(type="EMIT")
    img.filepath_raw = png; img.file_format = "PNG"; img.save()
    bpy.data.objects.remove(old)


def finish(pid, o, png):
    me = o.data
    o.name = pid; me.name = pid
    m = bpy.data.materials.new(pid); m.use_nodes = True
    b = next(n_ for n_ in m.node_tree.nodes if n_.type == "BSDF_PRINCIPLED"); b.inputs["Roughness"].default_value = 0.9
    t = m.node_tree.nodes.new("ShaderNodeTexImage"); t.image = bpy.data.images.load(png)
    m.node_tree.links.new(t.outputs["Color"], b.inputs["Base Color"])
    me.materials.clear(); me.materials.append(m)
    tris = sum(len(p.vertices) - 2 for p in me.polygons); quads = sum(1 for p in me.polygons if len(p.vertices) == 4)
    print(f"RES {pid}: clean mesh {len(me.polygons)} faces ({quads} quads), {tris} triangles")
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(BUILD, f"prop_{pid}_clean.blend"))
    for ob in bpy.context.view_layer.objects: ob.select_set(False)
    o.select_set(True); bpy.context.view_layer.objects.active = o
    TP.split_rigid(o)
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, f"{pid}.glb"), use_selection=True, export_image_format="WEBP",
                              export_image_quality=85)
    print("RES relayout exported", pid)


for pid in ids:
    if pid not in RL["props"]:
        print(f"RES relayout: {pid} is not in data/relayout.json, skipped"); continue
    relayout(pid)
