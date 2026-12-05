# Tabard: paint projection shared by bodies (tb_bake.py) and props (tb_prop.py).
#
# project_bake(obj, bvh, meta, pics, out_png, size, proxy=None, alpha=False)
#   obj    a static mesh with UVs, in the same place it had in the clay views
#   bvh    what can hide a spot from a camera (the body for bodies; the prop itself for props)
#   meta   build/<key>_views.json: height_m, h_px, centre_z, views{name: {w, centre?}}
#   pics   {view name: path of the aligned RGBA crop (tools/align.py)}
#   proxy  optional (index, p, n) -> (p, n): where a vertex borrows its paint from (swap-in pieces)
#   alpha  also bake the painting's alpha (props with see-through parts) and write RGBA
# Per vertex, each view gets a weight (how squarely the surface faces that camera, to the 4th power; zero when
# something is in the way or the picture says "not here"). The bake material samples every view per pixel through its
# own camera and blends by those weights; spots no view sees take the average colour of their seen neighbours.
import bpy, bmesh, os
import numpy as np
from mathutils import Vector

VIEWS = {"front": ("x", 1, Vector((0, -1, 0))), "back": ("x", -1, Vector((0, 1, 0))),
         "left": ("y", 1, Vector((1, 0, 0))), "right": ("y", -1, Vector((-1, 0, 0)))}


def _lin(x): return x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4


class View:
    """One orthographic camera. Old sheets: meta views {w, centre?} with the fixed directions above (height h_px, scale
    h_px / height_m, middle at centre_z). Paint-sheet v2 (O8, tools/blender/tb_sheet2.py): meta views {w, h, cam: {x, y, d,
    c}} with the scale meta["ppm"] — any direction (an arm seen square-on from its outer side, rolled upright). Both are
    the same sum: picture x = w/2 + (p - c)·X * ppm, picture y = h/2 + (p - c)·Y * ppm (rows from the bottom)."""
    def __init__(self, name, meta, path):
        self.name = name
        mv = meta["views"][name]
        self.w = mv["w"]
        if "cam" in mv:
            cm = mv["cam"]
            self.X, self.Y, self.dir, self.C = (Vector(cm[k]) for k in ("x", "y", "d", "c"))
            self.H = mv["h"]; self.ppm = meta["ppm"]
        else:
            axis, sign, d = VIEWS[name]
            self.dir = d; self.H = meta["h_px"]; self.ppm = meta["h_px"] / meta["height_m"]
            c = mv.get("centre", 0.0)
            self.X = Vector((sign, 0, 0)) if axis == "x" else Vector((0, sign, 0)); self.Y = Vector((0, 0, 1))
            self.C = Vector((c, 0, meta["centre_z"])) if axis == "x" else Vector((0, c, meta["centre_z"]))
        self.img = bpy.data.images.load(path, check_existing=False)
        a = np.empty(self.w * self.H * 4, dtype=np.float32); self.img.pixels.foreach_get(a)
        self.px = a.reshape(self.H, self.w, 4)                   # row 0 = bottom

    def sample(self, co):
        q = co - self.C
        x = self.w / 2 + q.dot(self.X) * self.ppm; y = self.H / 2 + q.dot(self.Y) * self.ppm
        return self.px[min(self.H - 1, max(0, int(y))), min(self.w - 1, max(0, int(x)))]


def project_bake(obj, bvh, meta, pics, out_png, size=1024, proxy=None, alpha=False, spread=0.015, label="", occl=None, occl_for=None,
                 grazing=None, smooth_normals=0, sharp=0, front_bias=0.0, view_mask=None, view_bvh=None):
    """occl (optional): extra things that hide spots from the cameras but are not baked (the painted, pre-fit hands);
    occl_for(p) says whether a spot is tested against it.
    grazing (optional, (lo, hi)): spots that NO view faces better than `hi` (cosine) are painted from their well-seen
    neighbours instead (fully below `lo`): every view sees them edge-on, so their own samples are streaks dragged
    along the camera direction (the woman's shoulder tops, 2026-11-23).
    smooth_normals (passes): judge "how squarely a view sees this spot" from normals averaged over the neighbourhood.
    A decimated body is lumpy: next-door points can face 60° apart, so the best view flipped point to point and two
    slightly misaligned paintings interleaved in stripes (the same shoulder).
    sharp (power, 0 = off): blend the views PER PIXEL by how squarely the surface there (the interpolated normal) faces
    each camera, to this power, instead of the per-vertex weights (facing^4, interpolated across each face). Owner G13
    2026-12-03: on helmets the front and side paintings both drew the eye slit, each where its camera saw it, and the
    soft per-vertex blend showed both on the front corners (doubled slits). With a sharp falloff each pixel takes the
    view it faces best and a front-view feature never smears onto a side surface; a view still counts only where its
    camera sees the spot (the per-vertex visibility). Props use 12 (props.json bakeSharp to change, 0 = the old blend).
    front_bias (with sharp): added to the front view's facing before the power, so the front painting keeps the surface
    until it turns well away (~70° at 0.35). The real cause of the doubled slits: Codex's SIDE views draw the eye slit
    and breathing holes on the helm's front corner as seen from the side, a little further back than the front view
    ends its own — so the corner showed a second slit. Head props use 0.35 (props.json bakeFront).
    view_mask / view_bvh (paint-sheet v2, O8): per view, which vertices it may paint (a list of bools: only the part the
    view shows — an arm view never paints the torso) and what can hide a spot from it (only that part: the arms are not
    in the trunk's views, so they hide nothing there)."""
    views = {k: View(k, meta, p) for k, p in pics.items()}
    me = obj.data; mw = obj.matrix_world
    bm = bmesh.new(); bm.from_mesh(me); bm.verts.ensure_lookup_table(); bm.normal_update()
    N = len(bm.verts)
    ppos, pnrm = [None] * N, [None] * N
    for v in bm.verts:
        p = mw @ v.co; n = (mw.to_3x3() @ v.normal).normalized()
        if proxy: p, n = proxy(v.index, p, n)
        ppos[v.index] = p; pnrm[v.index] = n
    fnrm = pnrm
    if smooth_normals:
        nb0 = [[e.other_vert(v).index for e in v.link_edges] for v in bm.verts]
        for _ in range(smooth_normals):
            fnrm = [(fnrm[i_] + sum((fnrm[j] for j in nb0[i_]), Vector())).normalized() for i_ in range(N)]
    Wt = {k: [0.0] * N for k in views}; Vis = {k: [0.0] * N for k in views}; col = [None] * N; seen = 0; q = [0.0] * N
    for v in bm.verts:
        p = ppos[v.index]; n = pnrm[v.index]; best, bw = None, 0
        for k, vw in views.items():
            if view_mask is not None and k in view_mask and not view_mask[k][v.index]: continue
            f = fnrm[v.index].dot(vw.dir)
            if f <= 0.15 or n.dot(vw.dir) <= 0.0: continue
            # five rays (centre + a little either way in the picture plane): a spot right beside something in front
            # of it counts as hidden too, because the painted outline of that thing is a little wider than the mesh
            hz = vw.X; vz = vw.Y
            o0 = p + vw.dir * 0.004 + n * 0.002
            offs = (Vector(),) if not spread else (Vector(), hz * spread, hz * -spread, vz * spread, vz * -spread)
            bvh_k = view_bvh.get(k, bvh) if view_bvh else bvh
            if any(bvh_k.ray_cast(o0 + off + (vw.dir * 0.03 if off.length else Vector()), vw.dir, 10.0)[0] is not None for off in offs):
                continue
            if occl is not None and occl_for(p) and any(occl.ray_cast(o0 + off, vw.dir, 10.0)[0] is not None for off in offs):
                continue
            c = vw.sample(p)
            if c[3] < 0.5 and not alpha: continue
            Wt[k][v.index] = f ** 4; Vis[k][v.index] = 1.0
            if c[3] >= 0.5 and f > bw: best, bw = c[:3].copy(), f
        q[v.index] = bw
        if best is not None: col[v.index] = best; seen += 1
    fillw = [0.0] * N
    if grazing:
        lo, hi = grazing
        for i_ in range(N):
            if col[i_] is not None and q[i_] < hi:
                t_ = min(1.0, max(0.0, (hi - q[i_]) / (hi - lo))); fillw[i_] = t_ * t_ * (3 - 2 * t_)
        seed = [col[i_] is not None and q[i_] >= hi for i_ in range(N)]
        col = [c if s_ else None for c, s_ in zip(col, seed)]
    # spread paint into the spots no view sees well — first only from the side or below (a shoulder top takes the
    # sleeve's paint, not the bare neck above it: mail and robes showed skin patches there, 2026-11-23), then from anywhere
    zz = [p_.z for p_ in ppos]
    for level in (0.004, None):
        for _ in range(300):
            nxt = list(col); changed = 0
            for v in bm.verts:
                if col[v.index] is not None: continue
                cs = [col[j] for j in (e.other_vert(v).index for e in v.link_edges)
                      if col[j] is not None and (level is None or zz[j] <= zz[v.index] + level)]
                if cs: nxt[v.index] = sum(cs) / len(cs); changed += 1
            col = nxt
            if not changed: break
    col = [c if c is not None else np.array([0.5, 0.4, 0.35]) for c in col]
    if grazing:      # smooth the filled colours (well-seen ones stay put), so the fill is a soft blend, not rings
        nb = [[e.other_vert(v).index for e in v.link_edges] for v in bm.verts]
        free = [i_ for i_ in range(N) if not seed[i_]]
        for _ in range(40):
            nxt = list(col)
            for i_ in free:
                if nb[i_]:
                    ws = [1.0 if zz[j] <= zz[i_] + 0.004 else 0.1 for j in nb[i_]]
                    nxt[i_] = sum(col[j] * w_ for j, w_ in zip(nb[i_], ws)) / sum(ws)
            col = nxt
        if os.environ.get("TB_DEBUG_FILL"): col = [c if seed[i_] else np.array([1.0, 0.0, 1.0]) for i_, c in enumerate(col)]
        print(f"RES {label}: {sum(1 for w in fillw if w > 0.5)} vertices seen only edge-on, painted from their neighbours")
    bm.free()
    print(f"RES {label}: {seen}/{N} vertices seen by a view ({100 * seen / max(1, N):.0f}%)")
    for k in views:
        a_ = me.attributes.new("w_" + k, "FLOAT", "POINT"); a_.data.foreach_set("value", Wt[k])
        if sharp: a_ = me.attributes.new("w_vis_" + k, "FLOAT", "POINT"); a_.data.foreach_set("value", Vis[k])
    a_ = me.attributes.new("fillw", "FLOAT", "POINT"); a_.data.foreach_set("value", fillw)
    pp = me.attributes.new("ppos", "FLOAT_VECTOR", "POINT")
    inv = mw.inverted()
    pp.data.foreach_set("vector", [c for q in ppos for c in (inv @ q)])
    ca = me.color_attributes.new("fill", "FLOAT_COLOR", "POINT")
    ca.data.foreach_set("color", [y for c in col for y in (_lin(float(c[0])), _lin(float(c[1])), _lin(float(c[2])), 1.0)])

    def material(alpha_pass):
        mat = bpy.data.materials.new("bake"); mat.use_nodes = True
        nt = mat.node_tree; Lk = nt.links.new
        out = next(n for n in nt.nodes if n.type == "OUTPUT_MATERIAL")
        pa = nt.nodes.new("ShaderNodeAttribute"); pa.attribute_name = "ppos"   # world-space paint position
        tr = nt.nodes.new("ShaderNodeVectorTransform"); tr.vector_type = "POINT"; tr.convert_from = "OBJECT"; tr.convert_to = "WORLD"
        Lk(pa.outputs["Vector"], tr.inputs[0])
        sep = nt.nodes.new("ShaderNodeSeparateXYZ"); Lk(tr.outputs[0], sep.inputs[0])

        def m(op, a, b):
            n_ = nt.nodes.new("ShaderNodeMath"); n_.operation = op
            for i, x in enumerate((a, b)):
                if isinstance(x, (int, float)): n_.inputs[i].default_value = x
                else: Lk(x, n_.inputs[i])
            return n_.outputs[0]

        def attr(name, out_="Fac"):
            n_ = nt.nodes.new("ShaderNodeAttribute"); n_.attribute_name = name; return n_.outputs[out_]

        terms = []; wsum = None; ssum = None
        if sharp and not alpha_pass:
            geo = nt.nodes.new("ShaderNodeNewGeometry")
        def dotc(vec):   # (p - C)·vec as nodes
            sb = nt.nodes.new("ShaderNodeVectorMath"); sb.operation = "SUBTRACT"; Lk(tr.outputs[0], sb.inputs[0]); sb.inputs[1].default_value = tuple(vw.C)
            dp_ = nt.nodes.new("ShaderNodeVectorMath"); dp_.operation = "DOT_PRODUCT"; Lk(sb.outputs[0], dp_.inputs[0]); dp_.inputs[1].default_value = tuple(vec)
            return dp_.outputs["Value"]

        for k, vw in views.items():
            u = m("ADD", m("MULTIPLY", dotc(vw.X), vw.ppm / vw.w), 0.5)
            vv = m("ADD", m("MULTIPLY", dotc(vw.Y), vw.ppm / vw.H), 0.5)
            cmb = nt.nodes.new("ShaderNodeCombineXYZ"); Lk(u, cmb.inputs[0]); Lk(vv, cmb.inputs[1])
            tex = nt.nodes.new("ShaderNodeTexImage"); tex.image = vw.img; tex.extension = "EXTEND"; tex.interpolation = "Linear"
            Lk(cmb.outputs[0], tex.inputs[0])
            if alpha_pass:
                w = attr("w_" + k)
                al = nt.nodes.new("ShaderNodeCombineXYZ")
                for i in range(3): Lk(tex.outputs["Alpha"], al.inputs[i])
                terms.append((al.outputs[0], w))
            else:
                key = nt.nodes.new("ShaderNodeMapRange"); key.inputs["From Min"].default_value = 0.5; key.inputs["From Max"].default_value = 0.95
                Lk(tex.outputs["Alpha"], key.inputs["Value"])
                w = m("MULTIPLY", attr("w_" + k), key.outputs[0])
                cw = w
                if sharp:
                    dp = nt.nodes.new("ShaderNodeVectorMath"); dp.operation = "DOT_PRODUCT"
                    Lk(geo.outputs["Normal"], dp.inputs[0]); dp.inputs[1].default_value = tuple(vw.dir)
                    f_ = m("MAXIMUM", dp.outputs["Value"], 0.0)
                    if k == "front" and front_bias: f_ = m("MINIMUM", m("ADD", f_, float(front_bias)), 1.0)
                    cw = m("MULTIPLY", m("MULTIPLY", m("POWER", f_, float(sharp)), attr("w_vis_" + k)), key.outputs[0])
                    ssum = cw if ssum is None else m("ADD", ssum, cw)
                terms.append((tex.outputs["Color"], cw))
            wsum = w if wsum is None else m("ADD", wsum, w)
        norm = m("ADD", ssum if ssum is not None else wsum, 1e-12 if ssum is not None else 1e-6)
        acc = None
        for c_, w in terms:
            sc = nt.nodes.new("ShaderNodeVectorMath"); sc.operation = "SCALE"; Lk(c_, sc.inputs[0]); Lk(m("DIVIDE", w, norm), sc.inputs["Scale"])
            if acc is None: acc = sc.outputs[0]
            else:
                ad = nt.nodes.new("ShaderNodeVectorMath"); ad.operation = "ADD"; Lk(acc, ad.inputs[0]); Lk(sc.outputs[0], ad.inputs[1]); acc = ad.outputs[0]
        if not alpha_pass:
            # the neighbours' colour where no view really sees (wsum ~ 0) or every view sees edge-on (fillw)
            fac = m("MAXIMUM", attr("fillw"), m("MINIMUM", m("DIVIDE", m("MAXIMUM", m("SUBTRACT", 0.003, wsum), 0.0), 0.003), 1.0))
            d_ = nt.nodes.new("ShaderNodeVectorMath"); d_.operation = "SUBTRACT"; Lk(attr("fill", "Color"), d_.inputs[0]); Lk(acc, d_.inputs[1])
            s2 = nt.nodes.new("ShaderNodeVectorMath"); s2.operation = "SCALE"; Lk(d_.outputs[0], s2.inputs[0]); Lk(fac, s2.inputs["Scale"])
            a2 = nt.nodes.new("ShaderNodeVectorMath"); a2.operation = "ADD"; Lk(acc, a2.inputs[0]); Lk(s2.outputs[0], a2.inputs[1]); acc = a2.outputs[0]
        em = nt.nodes.new("ShaderNodeEmission"); Lk(acc, em.inputs[0]); Lk(em.outputs[0], out.inputs[0])
        # the colour image carries the alpha pass when the prop has see-through parts: made without an alpha channel, Blender
        # saved it as RGB and every torn hem came out black (cape_wayfarer / cape_crimson until 2026-12-03)
        img = bpy.data.images.new("bake_a" if alpha_pass else "bake_c", size, size, alpha=bool(alpha) and not alpha_pass)
        if alpha_pass: img.colorspace_settings.name = "Non-Color"
        tn = nt.nodes.new("ShaderNodeTexImage"); tn.image = img; nt.nodes.active = tn
        return mat, img

    sc_ = bpy.context.scene; sc_.render.engine = "CYCLES"; sc_.cycles.device = "CPU"; sc_.cycles.samples = 1
    sc_.render.bake.margin = 6
    for ob in bpy.context.view_layer.objects: ob.select_set(False)
    obj.select_set(True); bpy.context.view_layer.objects.active = obj
    passes = [False, True] if alpha else [False]
    imgs = {}
    for ap in passes:
        mat, img = material(ap)
        me.materials.clear(); me.materials.append(mat)
        bpy.ops.object.bake(type="EMIT")
        imgs[ap] = img
    out = imgs[False]
    if alpha:
        c = np.empty(size * size * 4, dtype=np.float32); out.pixels.foreach_get(c)
        a = np.empty(size * size * 4, dtype=np.float32); imgs[True].pixels.foreach_get(a)
        c[3::4] = a[0::4]; out.pixels.foreach_set(c)
    out.filepath_raw = out_png; out.file_format = "PNG"; out.save()
    print("RES wrote", out_png)
    return out
