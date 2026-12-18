# Tabard relayout (G21 mesh + UV cleanup, artist feedback 2026-12-03; the default for EVERY prop since 2026-12-04): after
# the paint is projected (tb_prop.py bake), move it onto a clean, artist-friendly copy of the same prop and export that.
#
#   blender -b --python tb_relayout.py -- <id…>               (tools/bake-props.sh and tools/review-rebake.sh call it after
#                                                             every bake; no ids = every prop that gets one)
#   blender -b --python tb_relayout.py -- --dry=<dir> <id…>   build + clean + unfold only, no bake: <dir>/<id>.glb for
#                                                             tests/qa-mesh.mjs (fast: the whole catalogue in a minute)
# Which props: every prop in data/props.json that is painted itself (not a recoloured copy — reskinOf — nor a trimmed
# copy — trimOf: those are made FROM the cleaned file), unless data/relayout.json optOut gives a reason.
# For each prop:
#   1. builds the prop again with tb_prop.CLEAN = True: quads, no fans of slivers, no squashed layers, no needles cut
#      into thin boxes, UV seams along natural edges (tb_prop.py marks them while modelling: loft / tube / sweep cut one
#      line along their length and round their caps);
#   2. tidies it (points closer than 0.05 mm joined, zero-size faces dissolved, the same face twice removed, faces of
#      5+ corners split into good triangles) and faces it outward as the bake does (tb_prop.unwrap);
#   3. a closed piece with no seam at all (a ball, a gem, a box) is cut into two halves across its thinnest direction —
#      front and back, as an artist would paint it; the face cover (data/item-traits.json faceCovers part.below) gets its
#      own piece and the quads on its edge are split so the game's per-triangle cut follows the same line;
#   4. unwraps (angle based); a piece that still folds over itself in the layout falls back to Blender's smart project;
#      evens the pieces' scale, packs them with `margin` (share of the texture);
#   5. moves the painting onto the new layout (data/relayout.json source):
#      "transfer" (default) BAKES the finished texture of the projection mesh (build/prop_<id>.blend, its old layout, and
#      build/prop_<id>_tex.png) onto the clean mesh (Cycles, selected-to-active): the same look;
#      "project" runs the paint projection (tb_project.py) straight onto the clean mesh;
#      "lames" = transfer for everything, the projection only for the pauldron lames (they used to be squashed flat, so
#      their old texture was too);
#   6. exports models/props/<id>.glb as the bake does (lames / rigid nodes split; tabard flaps one node per flap; the
#      capes' banner fields measured again into models/props/brands.json; banner_hide pieces split), stamps the file
#      (asset.extras.tabardRelayout — tests/relayout.test.js checks every prop has it) and keeps build/prop_<id>_clean.blend
#      (quads, seams) for the review kit.
# The paint sheet stays the source: a new sheet goes through align -> bake -> this step, nothing to redo by hand.
import bpy, bmesh, json, math, os, sys, struct
import numpy as np
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
ARGS = sys.argv[sys.argv.index("--") + 1:]
sys.argv = sys.argv[:sys.argv.index("--") + 1] + ["relayout"]   # tb_prop.py: a command it does not know = just the helpers
import tb_prop as TP
import tb_lib as L

VERSION = 2
RL = json.load(open(os.path.join(L.TABARD, "data", "relayout.json"), encoding="utf-8"))
TRAITS = json.load(open(os.path.join(L.TABARD, "data", "item-traits.json"), encoding="utf-8")).get("faceCovers", {})
BUILD, OUT = TP.BUILD, TP.OUT
DRY = next((a.split("=", 1)[1] for a in ARGS if a.startswith("--dry=")), None)
ids = [a for a in ARGS if not a.startswith("--")]


def wanted(pid):
    """None when the prop gets the relayout, else why not."""
    pr = TP.PROPS.get(pid)
    if pr is None: return "not in props.json"
    if pr.get("reskinOf"): return "recoloured copy (tools/faction_tint.py makes it from the cleaned " + pr["reskinOf"] + ")"
    if pr.get("trimOf"): return "trimmed copy (tools/blender/tb_trim.py makes it from the cleaned " + pr["trimOf"]["from"] + ")"
    if pid in RL.get("optOut", {}): return "opted out: " + RL["optOut"][pid]
    return None


def spec_of(pid):
    return {**RL.get("defaults", {}), **RL.get("props", {}).get(pid, {})}


def cover_faces(part):
    """Faces the game's face-cover cut takes (all corners at or below `below` m up and within `within`° of straight
    ahead; Blender: +Z up, the front is -Y), the way js/tabard.js splitCover tests each triangle."""
    lim = math.radians(part.get("within", 90))
    return lambda v: v.co.z <= part["below"] + 1e-4 and abs(math.atan2(v.co.x, -v.co.y)) <= lim + 1e-3


def tidy(bm):
    """Join points closer than 0.05 mm, dissolve faces with no area, drop a face that repeats another, split faces with
    5+ corners into well-shaped triangles (the exporter would fan them)."""
    bmesh.ops.remove_doubles(bm, verts=list(bm.verts), dist=5e-5)
    bmesh.ops.dissolve_degenerate(bm, edges=list(bm.edges), dist=2e-4)   # edges under 0.2 mm (knife edges built 0.1 mm apart)
    seen, dup = set(), []
    for f in bm.faces:
        k = tuple(sorted(v.index for v in f.verts))
        if k in seen: dup.append(f)
        seen.add(k)
    if dup: bmesh.ops.delete(bm, geom=dup, context="FACES_ONLY")
    loose = [v for v in bm.verts if not v.link_faces]
    if loose: bmesh.ops.delete(bm, geom=loose, context="VERTS")
    nl = long_quads(bm); fix_diagonals(bm)
    bm.normal_update(); nb = butt_joints(bm); bm.normal_update(); nb += butt_joints(bm)
    ng = [f for f in bm.faces if len(f.verts) > 4]
    if ng: bmesh.ops.triangulate(bm, faces=ng, quad_method="BEAUTY", ngon_method="BEAUTY")
    # a triangle that is almost a line (a cut met a 5-sided face): turn its longest edge over to the neighbour's far corner
    flat_ = []
    for _ in range(4):
        bad = []
        for f in bm.faces:
            if len(f.verts) != 3: continue
            vs = [v.co for v in f.verts]
            if min_angle(*vs) < 3.0:
                e = max(f.edges, key=lambda e: e.calc_length())
                if len(e.link_faces) == 2 and e not in bad: bad.append(e)
                elif len(e.link_faces) == 1:   # on the open edge: a sliver whose third corner is within 1.5 mm of that edge goes
                    m_ = next(v.co for v in f.verts if v not in e.verts); a_, b_ = e.verts[0].co, e.verts[1].co
                    if ((m_ - a_).cross(b_ - a_)).length / max((b_ - a_).length, 1e-9) < 0.0015: flat_.append(f)
        if flat_: bmesh.ops.delete(bm, geom=flat_, context="FACES"); flat_ = []
        if not bad: break
        bmesh.ops.rotate_edges(bm, edges=bad, use_ccw=False)
    for _ in range(6):
        if not separate_layers(bm): break
    fix_diagonals(bm)   # (the moves above can turn a quad's split into a needle)
    # a corner lying on the line between the other two (a cut's point on an edge it could not turn): merged into the
    # nearer of the two, so the face goes and the outline stays where it was
    for _ in range(60):
        done_ = False
        bm.faces.ensure_lookup_table()
        for f in list(bm.faces):
            if not f.is_valid or len(f.verts) != 3 or min_angle(*[v.co for v in f.verts]) >= 3.0: continue
            e = max(f.edges, key=lambda e: e.calc_length()); a_, b_ = e.verts
            m_ = next(v for v in f.verts if v not in e.verts)
            if ((m_.co - a_.co).cross(b_.co - a_.co)).length / max(e.calc_length(), 1e-9) < 0.004:
                t_ = a_ if (m_.co - a_.co).length < (m_.co - b_.co).length else b_
                bmesh.ops.pointmerge(bm, verts=[m_, t_], merge_co=t_.co.copy()); done_ = True; break
        if not done_: break
    return len(dup), nb


def butt_joints(bm, push=0.003):
    """Two pieces built end to end (a grip's top cap on the blade's bottom cap, a chain on a rod's end) leave their two end
    faces lying on each other, facing opposite ways (flicker, and a wall inside the joint): the smaller end face moves
    `push` metres on into the other piece (that piece is a little longer, its end hidden). An end lying on another end
    facing the same way (a hammer's face inside its iron band's rim, a lantern's bars ending in its lid): the smaller one
    moves 1 mm back behind it. Any two faces of different pieces count, not only ends."""
    from mathutils import kdtree
    bm.faces.ensure_lookup_table()
    comp = {}
    for i, c in enumerate(components(list(bm.faces))):
        for f in c: comp[f] = i
    fs = list(bm.faces); kd = kdtree.KDTree(len(fs))
    for i, f in enumerate(fs): kd.insert(f.calc_center_median(), i)
    kd.balance()
    rad = {f: max((v.co - f.calc_center_median()).length for v in f.verts) for f in fs}
    rmax = max(rad.values()) if rad else 0.0
    # P3d (2026-12-04): an insertion-ordered dict, not a set — two pushed faces can share a corner and the first to move it
    # wins; a set's order follows memory addresses, so a rebuild of the same prop came out different run to run
    moved = {}; step = {}; n = 0
    for f in sorted(fs, key=lambda f: f.calc_area()):
        if f in moved or len(f.verts) < 3: continue
        c = f.calc_center_median()
        for _, j, _ in kd.find_range(c, rad[f] + rmax + 0.001):
            g = fs[j]
            if g is f or comp[g] == comp[f] or abs(f.normal.dot(g.normal)) < 0.98: continue
            cg = g.calc_center_median()
            if min(abs(g.normal.dot(q - cg)) for q in [c] + [v.co for v in f.verts]) > 0.0006: continue
            on_g = lambda q: bmesh.geometry.intersect_face_point(g, q - g.normal * g.normal.dot(q - cg))
            on_f = lambda q: bmesh.geometry.intersect_face_point(f, q - f.normal * f.normal.dot(q - c))
            # do they overlap: a middle on the other, or a corner pulled 20 % in on the other (a handle's cap half on a lid)
            if not (on_g(c) or on_f(cg) or any(on_g(v.co.lerp(c, 0.2)) for v in f.verts)
                    or any(on_f(v.co.lerp(cg, 0.2)) for v in g.verts)): continue
            if g in moved: break                                                            # this pair is already apart
            if f.calc_area() > g.calc_area() * 1.0001: continue                              # move the smaller one
            # facing each other: on into the neighbour; facing the same way: back into its own piece, behind the other
            moved[f] = True; step[f] = f.normal * (push if f.normal.dot(g.normal) < 0 else -0.001); n += 1
            break
    done = set()
    for f in moved:
        for v in f.verts:
            if v not in done: v.co += step[f]; done.add(v)
    return n


def long_quads(bm, ratio=18.0):
    """A quad much longer than it is wide (a 1.2 cm book cover's 24 cm side) can only be split into needle triangles.
    Cut it across — the cut runs round the whole ring of quads it belongs to (box sides, tube walls), so no face is left
    with a T in its edge — until no piece is over `ratio` times as long as wide (18: its triangles keep corners over 3°)."""
    n = 0
    for _ in range(3):
        bm.edges.ensure_lookup_table(); todo = {}
        for f in bm.faces:
            if len(f.verts) != 4: continue
            es = list(f.loops); ls = [l.edge.calc_length() for l in es]
            a, b = (ls[0] + ls[2]) / 2, (ls[1] + ls[3]) / 2
            sa, sb = min(ls[0], ls[2]), min(ls[1], ls[3])   # (a tapering quad: its short end counts)
            short = sa if a < b else sb
            if short < 3e-4 or max(a, b) / short <= ratio: continue   # (a sub-0.3 mm side is a knife edge: left to the tidy)
            k = min(8, math.ceil(max(a, b) / (ratio * 0.8 * short)) - 1)
            long_ = [es[0].edge, es[2].edge] if a > b else [es[1].edge, es[3].edge]
            # the edge ring through these long edges (across quads, opposite edge to opposite edge)
            stack = list(long_)
            while stack:
                e = stack.pop()
                if todo.get(e, 0) >= k: continue
                todo[e] = k
                for g in e.link_faces:
                    if len(g.verts) != 4: continue
                    o = next(x for x in g.edges if not (set(x.verts) & set(e.verts)))
                    if todo.get(o, 0) < k: stack.append(o)
        if not todo: break
        by_k = {}
        for e, k in todo.items(): by_k.setdefault(k, []).append(e)
        for k, es in by_k.items():
            bmesh.ops.subdivide_edges(bm, edges=[e for e in es if e.is_valid], cuts=k, use_grid_fill=True); n += len(es)
    return n


def separate_layers(bm, tol=0.0005):
    """The last pass, the mesh check's own test (tests/qa-mesh.mjs), on the triangles the faces will be split into: any
    two triangles of faces that are not neighbours, (anti)parallel within 10°, with a sample point (middle, or half way
    to a corner) of one within `tol` of the other's plane and inside it, are a layer on a layer. The smaller face's
    corners move 2 mm away from the other: behind it when they face the same way, into it when they face each other.
    Returns how many faces moved."""
    from mathutils import kdtree
    from mathutils.geometry import normal as tri_normal, intersect_point_tri
    bm.faces.ensure_lookup_table(); bm.normal_update()
    tris = []
    for lt in bm.calc_loop_triangles():
        a, b, c = (l.vert.co.copy() for l in lt); f = lt[0].face
        if (b - a).cross(c - a).length < 1e-10: continue
        tris.append((f, (a, b, c), tri_normal(a, b, c), (a + b + c) / 3))
    if not tris: return 0
    kd = kdtree.KDTree(len(tris))
    for i, t in enumerate(tris): kd.insert(t[3], i)
    kd.balance()
    rmax = max(max((p - t[3]).length for p in t[1]) for t in tris)
    cos10 = math.cos(math.radians(10)); step = {}
    def on(t, q):
        a, b, c = t[1]; d = t[2].dot(q - a)
        return abs(d) < tol and intersect_point_tri(q - t[2] * d, a, b, c) is not None
    samples = lambda t: [t[3]] + [p.lerp(t[3], 0.5) for p in t[1]]
    for ti, t in enumerate(tris):
        f = t[0]
        if f in step: continue
        for _, j, _ in kd.find_range(t[3], 2 * rmax + 0.002):
            u = tris[j]; g = u[0]
            if g is f or g in step or set(f.verts) & set(g.verts): continue
            if abs(t[2].dot(u[2])) < cos10: continue
            if not (any(on(u, q) for q in samples(t)) or any(on(t, q) for q in samples(u))): continue
            f_, g_ = (f, g) if f.calc_area() <= g.calc_area() else (g, f)
            nf = t[2] if f_ is f else u[2]; ng = u[2] if f_ is f else t[2]
            step[f_] = nf * (0.002 if nf.dot(ng) < 0 else -0.002)
            break
    if os.environ.get("TB_SEP_DEBUG"):
        for f in step: print("SEP", [round(x * 1000, 1) for x in f.calc_center_median()], [round(x, 2) for x in f.normal], len(f.verts))
    done = set()
    for f, st in step.items():
        for v in f.verts:
            if v not in done: v.co += st; done.add(v)
    return len(step)


def min_angle(a, b, c):
    """Smallest corner angle (degrees) of the triangle a, b, c."""
    out = 180.0
    for p, q, r in ((a, b, c), (b, c, a), (c, a, b)):
        u, v = q - p, r - p
        if u.length < 1e-9 or v.length < 1e-9: return 0.0
        out = min(out, math.degrees(u.angle(v)))
    return out


def fix_diagonals(bm, limit=3.0):
    """A sheared quad (a cone bent to one side) split along the wrong diagonal gives a needle triangle; split it along
    the other one ourselves (the exporter would pick one blindly)."""
    n = 0
    for f in [f for f in bm.faces if len(f.verts) == 4]:
        v = [x.co for x in f.verts]
        a_ = min(min_angle(v[0], v[1], v[2]), min_angle(v[0], v[2], v[3]))
        b_ = min(min_angle(v[1], v[2], v[3]), min_angle(v[1], v[3], v[0]))
        if min(a_, b_) < limit and abs(a_ - b_) > 0.5:
            vs = list(f.verts); pair = [vs[0], vs[2]] if a_ > b_ else [vs[1], vs[3]]
            bmesh.ops.connect_verts(bm, verts=pair); n += 1
    return n


def components(faces):
    left = set(faces); out = []
    while left:
        f0 = left.pop(); comp = [f0]; stack = [f0]
        while stack:
            f = stack.pop()
            for e in f.edges:
                for g in e.link_faces:
                    if g in left: left.remove(g); comp.append(g); stack.append(g)
        out.append(comp)
    return out


def halves(bm):
    """A closed piece (no open edge) that has no seam: cut it into two halves across its thinnest direction."""
    n = 0
    for comp in components(list(bm.faces)):
        edges = {e for f in comp for e in f.edges}
        if any(e.seam for e in edges) or any(len(e.link_faces) == 1 for e in edges): continue
        vs = list({v for f in comp for v in f.verts})
        P = np.array([v.co[:] for v in vs]); c = P.mean(0)
        w, V = np.linalg.eigh(np.cov((P - c).T)); ax = Vector(V[:, 0]); cc = Vector(c)
        side = {f: (f.calc_center_median() - cc).dot(ax) >= 0 for f in comp}
        for e in edges:
            fs = e.link_faces
            if len(fs) == 2 and side[fs[0]] != side[fs[1]]: e.seam = True
        n += 1
    return n


def islands(bm):
    """UV pieces: faces joined across edges that are not seams."""
    left = set(bm.faces); out = []
    while left:
        f0 = left.pop(); isl = [f0]; stack = [f0]
        while stack:
            f = stack.pop()
            for e in f.edges:
                if e.seam: continue
                for g in e.link_faces:
                    if g in left: left.remove(g); isl.append(g); stack.append(g)
        out.append(isl)
    return out


def folded(isl, uvl, R=96):
    """Share of an island's own layout painted twice (it folds over itself), plus faces facing the other way."""
    tris = []
    for f in isl:
        uv = [l[uvl].uv.copy() for l in f.loops]
        for i in range(1, len(uv) - 1): tris.append((uv[0], uv[i], uv[i + 1]))
    if not tris: return 0.0
    A = np.array([[t[0].x, t[0].y, t[1].x, t[1].y, t[2].x, t[2].y] for t in tris])
    sg = (A[:, 2] - A[:, 0]) * (A[:, 5] - A[:, 1]) - (A[:, 4] - A[:, 0]) * (A[:, 3] - A[:, 1])
    flip = min((sg > 0).sum(), (sg < 0).sum()) / len(sg)
    x0, y0 = A[:, 0::2].min(), A[:, 1::2].min(); s = max(A[:, 0::2].max() - x0, A[:, 1::2].max() - y0, 1e-9)
    A[:, 0::2] = (A[:, 0::2] - x0) / s * R; A[:, 1::2] = (A[:, 1::2] - y0) / s * R
    cov = np.zeros((R + 1, R + 1), np.int16)
    gx, gy = np.meshgrid(np.arange(R + 1) + 0.5, np.arange(R + 1) + 0.5)
    for t in A:
        xa, xb = int(max(0, min(t[0::2]))), int(min(R, max(t[0::2])) + 1); ya, yb = int(max(0, min(t[1::2]))), int(min(R, max(t[1::2])) + 1)
        X = gx[ya:yb, xa:xb]; Y = gy[ya:yb, xa:xb]
        e = lambda ax_, ay_, bx_, by_: (bx_ - ax_) * (Y - ay_) - (by_ - ay_) * (X - ax_)
        e0, e1, e2 = e(t[0], t[1], t[2], t[3]), e(t[2], t[3], t[4], t[5]), e(t[4], t[5], t[0], t[1])
        inside = ((e0 >= 0) & (e1 >= 0) & (e2 >= 0)) | ((e0 <= 0) & (e1 <= 0) & (e2 <= 0))
        cov[ya:yb, xa:xb] += inside
    used = (cov > 0).sum()
    return max(flip, ((cov > 1).sum() / used) if used else 0.0)


def edit(fn):
    bpy.ops.object.mode_set(mode="EDIT"); fn(); bpy.ops.object.mode_set(mode="OBJECT")


def relayout(pid):
    spec = spec_of(pid); pr = TP.PROPS[pid]
    # 1. the clean model
    L.reset()
    TP.CLEAN = True
    o = TP.build_mesh(pid); o.name = pid; o.data.name = pid
    TP.CLEAN = False
    me = o.data
    # 2. tidy, face outward as the bake does (open shells, capes, tabard sheets)
    bm = bmesh.new(); bm.from_mesh(me); ndup, nbutt = tidy(bm); bm.to_mesh(me); bm.free()
    TP.unwrap(o)                                   # (its smart project is replaced below; it only sets the normals here)
    if pr.get("build", {}).get("shape") in ("cape_mantle", "cape_split", "cape_hooded"):
        # the bake turns every cloth face away from the neck one by one (tb_prop.unwrap), which left a fur hem's tube with
        # neighbours wound opposite ways: here each piece is made consistent, a closed piece faces out, an open sheet faces
        # away from the neck's line as a whole
        ay = TP.back_fit()["ay"]
        bm = bmesh.new(); bm.from_mesh(me)
        for comp in components(list(bm.faces)):
            bmesh.ops.recalc_face_normals(bm, faces=comp)
            if any(len(e.link_faces) == 1 for f in comp for e in f.edges):
                out = sum(f.normal.dot(Vector((f.calc_center_median().x, f.calc_center_median().y - ay, 0))) * f.calc_area() for f in comp)
                if out < 0: bmesh.ops.reverse_faces(bm, faces=comp)
        bm.to_mesh(me); bm.free(); me.update()
    # 3. halves for unseamed closed pieces, the face cover
    fc = TRAITS.get(pr.get("reskinOf", pid)) or {}
    part = fc.get("part") if fc.get("kind") in ("visor", "mask") else None
    bm = bmesh.new(); bm.from_mesh(me)
    nh = halves(bm); nsplit = 0
    hole = fc.get("hole") if fc.get("kind") in ("visor", "mask") else None
    if hole and hole.get("below") is not None:
        # the bascinet's hole (js/tabard.js splitCover: left off while the visor is open) is cut per triangle too: split
        # the quads on its edge the same way, so the opening has a clean edge
        okh = cover_faces(hole)
        for f in [f for f in bm.faces if len(f.verts) == 4]:
            out = [v for v in f.verts if not okh(v)]
            if len(out) == 1:
                vs = list(f.verts); i = vs.index(out[0])
                bmesh.ops.connect_verts(bm, verts=[vs[i], vs[(i + 2) % 4]]); nsplit += 1
        print(f"RES {pid}: face-cover hole, {nsplit} quads split on its edge")
    if part and part.get("below") is not None:
        ok = cover_faces(part)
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
    # 4. unwrap along the seams; pieces that fold over themselves -> smart project; even scale, pack
    bpy.context.view_layer.objects.active = o; o.select_set(True)
    edit(lambda: (bpy.ops.mesh.select_all(action="SELECT"), bpy.ops.uv.unwrap(method="ANGLE_BASED", fill_holes=True, margin=0.0)))
    bm = bmesh.new(); bm.from_mesh(me); uvl = bm.loops.layers.uv.active
    bad = [isl for isl in islands(bm) if folded(isl, uvl) > spec.get("foldMax", 0.03)]
    nbad = len(bad); badf = {f.index for isl in bad for f in isl}
    bm.free()
    if badf:
        for p in me.polygons: p.select = p.index in badf
        edit(lambda: bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.0))
        # the smart project's cuts become seams, so the review kit's .blend shows them
        edit(lambda: (bpy.ops.mesh.select_all(action="SELECT"), bpy.ops.uv.select_all(action="SELECT"), bpy.ops.uv.seams_from_islands()))
    margin = spec.get("margin", 0.016)
    edit(lambda: (bpy.ops.mesh.select_all(action="SELECT"), bpy.ops.uv.select_all(action="SELECT"), bpy.ops.uv.average_islands_scale(),
                  bpy.ops.uv.pack_islands(rotate=True, margin_method="FRACTION", margin=margin, shape_method="CONCAVE")))
    bm = bmesh.new(); bm.from_mesh(me); nis = len(islands(bm)); bm.free()
    tris = sum(len(p.vertices) - 2 for p in me.polygons); quads = sum(1 for p in me.polygons if len(p.vertices) == 4)
    print(f"RES {pid}: clean mesh {len(me.polygons)} faces ({quads} quads), {tris} triangles, {nis} UV pieces"
          f" ({nh} cut in halves, {nbad} smart-projected, {ndup} repeated faces dropped, {nbutt} end faces pushed into their neighbour)")
    if DRY:
        os.makedirs(DRY, exist_ok=True)
        for ob in bpy.context.view_layer.objects: ob.select_set(False)
        TP.tassel_move(o, pid)
        o.select_set(True); TP.split_rigid(o)
        bpy.ops.export_scene.gltf(filepath=os.path.join(DRY, f"{pid}.glb"), use_selection=True)
        return
    # 5. bake the projected painting onto the new layout
    png = os.path.join(BUILD, f"prop_{pid}_tex_clean.png")
    # default: transfer; a pauldron with lames: "lames" (their old shape was squashed, so their old texture was too)
    src = spec.get("source", "lames" if me.attributes.get("lames") is not None else "transfer")
    if src == "project":
        project(pid, o, png)
    elif src == "lames" and me.attributes.get("lames") is not None:
        pp = os.path.join(BUILD, f"prop_{pid}_tex_clean_proj.png")
        project(pid, o, pp); transfer(pid, o, png, spec); merge_lames(o, png, pp)
    else:
        transfer(pid, o, png, spec)
    nt = TP.tassel_move(o, pid)                      # mantle tabs: from where the paintings saw them up to the rim (O5 step 0)
    if nt: print(f"RES {pid}: {nt} tab points moved up to the rim")
    plain_copy(pid, o, spec)
    # 6. final material, export as the bake does
    finish(pid, o, png)


def project(pid, o, png):
    """source "project": run the paint projection (tb_project.py, same settings as tb_prop.py bake) straight onto the
    clean mesh's new layout."""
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


def merge_lames(o, png, pp):
    """The lames' pieces of the layout from the fresh projection (pp), everything else from the transfer (png)."""
    from PIL import Image, ImageDraw
    me = o.data; la = me.attributes["lames"]; uv = me.uv_layers.active.data
    a = Image.open(png).convert("RGBA"); b = Image.open(pp).convert("RGBA"); W, H = a.size
    mask = Image.new("L", (W, H), 0); d = ImageDraw.Draw(mask)
    for p in me.polygons:
        if not la.data[p.index].value: continue
        pts = [(uv[li].uv.x * W, (1 - uv[li].uv.y) * H) for li in p.loop_indices]
        d.polygon(pts, fill=255, outline=255, width=3)
    a.paste(b, (0, 0), mask); a.convert("RGBA" if TP.PROPS[o.name].get("seeThrough") else "RGB").save(png)


def plain_copy(pid, o, spec):
    """Shields with an emblem-free copy of their painting (data/brand-areas.json plain, shown under a banner): that copy
    is in the projected painting's layout (build/prop_<id>_plain_proj.png, tools/plain_emblem.py; the first time: the
    old models/props/<id>_plain.webp, whose layout was the projection's) — move it onto the clean layout too."""
    A = json.load(open(os.path.join(L.TABARD, "data", "brand-areas.json"), encoding="utf-8")).get("props", {}).get(pid, {})
    if not A.get("plain"): return
    src = os.path.join(BUILD, f"prop_{pid}_plain_proj.png"); old = os.path.join(OUT, A["plain"])
    if not os.path.exists(src):
        from PIL import Image
        Image.open(old).save(src)
    tmp = os.path.join(BUILD, f"prop_{pid}_plain_clean.png")
    keep = [m for m in o.data.materials]
    transfer(pid, o, tmp, spec, tex_path=src)
    from PIL import Image
    Image.open(tmp).convert("RGBA").save(old, quality=88, method=6, exact=True)
    o.data.materials.clear()
    for m in keep: o.data.materials.append(m)
    print("RES plain", pid, "->", os.path.basename(old))


def transfer(pid, o, png, spec, tex_path=None):
    """source "transfer" (default): bake the finished texture of the projection mesh (old layout) onto the clean mesh."""
    me = o.data; pr = TP.PROPS[pid]
    blend = os.path.join(BUILD, f"prop_{pid}.blend")
    with bpy.data.libraries.load(blend, link=False) as (src, dst): dst.objects = [pid]
    old = dst.objects[0]; old.name = pid + "__old"; bpy.context.scene.collection.objects.link(old)
    tex = bpy.data.images.load(tex_path or os.path.join(BUILD, f"prop_{pid}_tex.png"))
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


def brand(pid, o):
    """Capes: the branded field's box in the NEW layout (as tb_prop.py bake measures it) -> models/props/brands.json."""
    br = TP.PROPS[pid].get("brand")
    if not br: return
    cx, cz = br["centre"]; hw_, hh_ = br["size"][0] / 2, br["size"][1] / 2; uv = o.data.uv_layers.active.data; us, vs_ = [], []
    for p in o.data.polygons:
        c = p.center
        if abs(c.x - cx) <= hw_ and abs(c.z - cz) <= hh_ and p.normal.y > 0.3:
            for li in p.loop_indices: us.append(uv[li].uv.x); vs_.append(uv[li].uv.y)
    bf = os.path.join(OUT, "brands.json"); allb = json.load(open(bf)) if os.path.exists(bf) else {}
    allb[pid] = {**br, "uv": [round(min(us), 4), round(min(vs_), 4), round(max(us), 4), round(max(vs_), 4)] if us else None, "faces": len(us) // 4,
                 "_doc": "uv: [u0, v0, u1, v1] of the field's faces in this prop's texture (v up, Blender); centre/size: metres on the prop (x across, z up)"}
    json.dump(dict(sorted(allb.items())), open(bf, "w"), indent=1); print("RES brand", pid, allb[pid]["uv"], allb[pid]["faces"], "faces")


def stamp(path):
    """asset.extras.tabardRelayout in the .glb: this file is the cleaned model (tests/relayout.test.js)."""
    b = open(path, "rb").read(); jl = struct.unpack_from("<I", b, 12)[0]
    J = json.loads(b[20:20 + jl]); rest = b[20 + jl:]
    J.setdefault("asset", {}).setdefault("extras", {})["tabardRelayout"] = VERSION
    js = json.dumps(J, separators=(",", ":")).encode()
    while len(js) % 4: js += b" "
    out = struct.pack("<III", 0x46546C67, 2, 12 + 8 + len(js) + len(rest)) + struct.pack("<II", len(js), 0x4E4F534A) + js + rest
    open(path, "wb").write(out)


def finish(pid, o, png):
    me = o.data
    pr = TP.PROPS[pid]; see = bool(pr.get("seeThrough"))
    m = bpy.data.materials.new(pid); m.use_nodes = True
    b = next(n_ for n_ in m.node_tree.nodes if n_.type == "BSDF_PRINCIPLED"); b.inputs["Roughness"].default_value = 0.9
    t = m.node_tree.nodes.new("ShaderNodeTexImage"); t.image = bpy.data.images.load(png)
    m.node_tree.links.new(t.outputs["Color"], b.inputs["Base Color"])
    if see:
        m.node_tree.links.new(t.outputs["Alpha"], b.inputs["Alpha"]); m.surface_render_method = "DITHERED"
    me.materials.clear(); me.materials.append(m)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(BUILD, f"prop_{pid}_clean.blend"))
    brand(pid, o)
    for ob in bpy.context.view_layer.objects: ob.select_set(False)
    o.select_set(True); bpy.context.view_layer.objects.active = o
    TP.split_rigid(o)
    if pr["place"]["anchor"] == "belt":
        # tabard flaps: one node per flap ('front', 'back'), as tb_prop.py bake does
        edit(lambda: (bpy.ops.mesh.select_all(action="SELECT"), bpy.ops.mesh.separate(type="LOOSE")))
        for ob in [x for x in bpy.data.objects if x.type == "MESH"]:
            cy = sum(v.co.y for v in ob.data.vertices) / len(ob.data.vertices)
            ob.name = "front" if cy < 0 else "back"; ob.select_set(True)
    path = os.path.join(OUT, f"{pid}.glb")
    bpy.ops.export_scene.gltf(filepath=path, use_selection=True, export_image_format="WEBP", export_image_quality=85)
    stamp(path)
    try:
        sys.path.insert(0, os.path.join(L.TABARD, "tools")); import banner_hide as BH
        if pid in BH.JOBS: BH.run(pid)
    except SystemExit: pass
    print("RES relayout exported", pid)


# measure the bodies once up front, only what these props are fitted to (opening a body file empties the scene)
todo = ids or [k for k in TP.PROPS if wanted(k) is None]
anchors = {TP.PROPS[k]["place"]["anchor"] for k in todo if k in TP.PROPS}
shapes = {TP.PROPS[k].get("build", {}).get("shape", k) for k in todo if k in TP.PROPS}
if anchors & {"head", "head_back"}: TP.head_size("female"); TP.head_size("male")
for k_ in ("waist", "forearm", "shin"):
    if k_ in anchors: TP.limb_fit(k_)
if "belt" in anchors: TP.torso_fit("pelvis")
if "chest" in anchors: TP.torso_fit("spine_03")
if shapes & {"cape_mantle", "cape_split", "cape_hooded", "bedroll"}: TP.back_fit()
for pid in todo:
    why = wanted(pid)
    if why:
        print(f"RES relayout: {pid} skipped — {why}"); continue
    try:
        relayout(pid)
    except Exception as e:
        import traceback; traceback.print_exc()
        print(f"RES relayout FAILED {pid}: {e}")
