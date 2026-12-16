# Vehicle Kit (K2, 2026-12-04): chunky shape helpers for the painted vehicles — Tabard's prop style (bold rounded forms,
# real thickness, parts sunk into what they sit on, never two faces on top of each other).
#
# Everything here is in the GAME's model space (three.js): metres, y up, +z = the front, +x = the vehicle's LEFT.
# A Piece collects parts; each part is a small bmesh, turned and placed, then appended as plain lists, with two labels
# per face: `role` (0 fixed, 1 paint = the body colour swap, 2 trim = the second colour) and `hint` (what it is made of:
# the clay colour in the paint sheet and a word for the painter).
import bmesh, math
from mathutils import Vector, Matrix, Euler

ROLE = {None: 0, "paint": 1, "trim": 2}
HINTS = ["body", "trim", "chrome", "glass", "rubber", "steel", "wood", "canvas", "seat", "lamp", "taillamp", "amber",
         "grille", "galv", "straw", "wicker", "blade", "rust", "plate", "dash", "tread", "rim", "hay", "dark",
         "light"]   # H7: light strips (near-future frontier shells)


def _xf(bm, at=(0, 0, 0), rot=None, scale=None):
    if scale is not None:
        for v in bm.verts: v.co = Vector((v.co.x * scale[0], v.co.y * scale[1], v.co.z * scale[2]))
    if rot is not None:
        m = Euler(rot, "XYZ").to_matrix()
        for v in bm.verts: v.co = m @ v.co
    for v in bm.verts: v.co += Vector(at)


def _bevel(bm, edges, off, segs):
    if off <= 0 or not edges: return
    bmesh.ops.bevel(bm, geom=list(edges), offset=off, offset_type="OFFSET", segments=segs, profile=0.5,
                    affect="EDGES", clamp_overlap=True)


def fillet(pts, rad, n=None):
    """round the corners of a 2D polygon: rad = one radius or one per corner (0 = keep sharp); n = points per corner
    (default: about one every 6 cm of arc, 1-4)"""
    out = []; N = len(pts)
    for i in range(N):
        p0, p1, p2 = Vector(pts[i - 1]), Vector(pts[i]), Vector(pts[(i + 1) % N])
        r = rad[i] if isinstance(rad, (list, tuple)) else rad
        a_, b_ = p0 - p1, p2 - p1
        if r <= 0 or a_.length < 1e-6 or b_.length < 1e-6: out.append(p1); continue
        d1, d2 = a_.normalized(), b_.normalized()
        ang = math.acos(max(-1.0, min(1.0, d1.dot(d2))))
        if ang > math.pi - 0.05: out.append(p1); continue
        t = min(r / math.tan(ang / 2), 0.45 * a_.length, 0.45 * b_.length)
        if t < 0.02: out.append(p1); continue          # a nearly straight corner: two points a few mm apart make slivers
        A, B = p1 + d1 * t, p1 + d2 * t
        nn = n if n else max(1, min(4, round(r * (math.pi - ang) / 0.06)))
        for k in range(nn + 1):
            s = k / nn; out.append(A * (1 - s) ** 2 + p1 * 2 * (1 - s) * s + B * s * s)
    # drop doubles
    res = []
    for p in out:
        if not res or (p - res[-1]).length > 1e-4: res.append(p)
    if (res[0] - res[-1]).length < 1e-4: res.pop()
    return [(p.x, p.y) for p in res]


def resample(pts, step):
    """extra points along long outline edges (no edge longer than step)"""
    out = []; N = len(pts)
    for i in range(N):
        a, b = Vector(pts[i]), Vector(pts[(i + 1) % N]); n = max(1, math.ceil((b - a).length / step))
        for k in range(n): q = a + (b - a) * (k / n); out.append((q.x, q.y))
    return out


def refine(bm, ratio=15.0):
    """one pass: cut the long sides of thin quads (bevel strips, tube sides) so their two triangles keep angles over ~4°.
    Only quads with a short side over 3 mm; at most 8 cuts an edge (no cascade into the neighbours)."""
    cut = {}
    for f in bm.faces:
        if len(f.verts) != 4: continue
        L = [e.calc_length() for e in f.edges]; lo = min(L)
        if lo < 0.003: continue
        for e, l in zip(f.edges, L):
            if l / lo > ratio: cut[e] = max(cut.get(e, 0), min(8, int(math.ceil(l / (lo * ratio))) - 1 + 1))
    by = {}
    for e, n in cut.items(): by.setdefault(n, []).append(e)
    for n, es in by.items():
        if n > 0: bmesh.ops.subdivide_edges(bm, edges=es, cuts=n, use_grid_fill=False)


def fix_slivers(bm, deg=3.5, rounds=6):
    """flip the shared edge of a sliver triangle when that makes both triangles fatter (cap fans, bevel corners)"""
    import itertools
    def min_ang(vs):
        a = []
        for i in range(3):
            p, q, r = vs[i].co, vs[(i + 1) % 3].co, vs[(i + 2) % 3].co
            u, v = q - p, r - p
            if u.length < 1e-9 or v.length < 1e-9: return 0
            a.append(math.degrees(u.angle(v)))
        return min(a)
    for _ in range(rounds):
        bad = [f for f in bm.faces if len(f.verts) == 3 and min_ang(list(f.verts)) < deg]
        if not bad: return
        flipped = 0
        for f in bad:
            if not f.is_valid: continue
            # the longest edge
            e = max(f.edges, key=lambda e: e.calc_length())
            if len(e.link_faces) != 2: continue
            g = e.link_faces[0] if e.link_faces[1] == f else e.link_faces[1]
            if len(g.verts) != 3 or abs(f.normal.dot(g.normal)) < 0.98: continue
            a, b = e.verts; c = [v for v in f.verts if v not in (a, b)][0]; d = [v for v in g.verts if v not in (a, b)][0]
            before = min(min_ang(list(f.verts)), min_ang(list(g.verts)))
            after = min(min_ang([c, d, a]), min_ang([c, d, b]))
            if after > before + 0.5:
                bmesh.ops.rotate_edges(bm, edges=[e], use_ccw=False); flipped += 1
        if not flipped: return


class Piece:
    def __init__(self, name):
        self.name = name; self.V = []; self.F = []; self.role = []; self.hint = []; self.parts = []

    def add(self, bm, role=None, hint="body", name="part"):
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bmesh.ops.triangulate(bm, faces=bm.faces[:], quad_method="BEAUTY", ngon_method="BEAUTY")
        fix_slivers(bm)
        bm.verts.index_update()
        o = len(self.V)
        self.V += [tuple(v.co) for v in bm.verts]
        n0 = len(self.F)
        for f in bm.faces:
            self.F.append([o + v.index for v in f.verts]); self.role.append(ROLE[role]); self.hint.append(HINTS.index(hint))
        self.parts.append({"name": name, "faces": len(self.F) - n0, "hint": hint, "role": role, "f0": n0})
        bm.free()
        return self

    # ---------------------------------------------------------------- shapes
    def box(self, size, at, r=0.03, segs=2, rot=None, role=None, hint="body", name="box", **_):
        """a rounded box: its smallest side becomes the extrusion, the other two a filleted outline"""
        sx, sy, sz = size; k = min(range(3), key=lambda i: size[i])
        if k == 0: prof, plane, d = [(-sz / 2, -sy / 2), (sz / 2, -sy / 2), (sz / 2, sy / 2), (-sz / 2, sy / 2)], "zy", sx
        elif k == 2: prof, plane, d = [(-sx / 2, -sy / 2), (sx / 2, -sy / 2), (sx / 2, sy / 2), (-sx / 2, sy / 2)], "xy", sz
        else: prof, plane, d = [(-sx / 2, -sz / 2), (sx / 2, -sz / 2), (sx / 2, sz / 2), (-sx / 2, sz / 2)], "xz", sy
        rr = min(r, 0.45 * min(size))
        return self.prism(prof, d, at=at, plane=plane, fil=rr, r=rr, segs=segs, rot=rot, role=role, hint=hint, name=name)

    def prism(self, profile, depth, at=(0, 0, 0), plane="zy", fil=0.0, r=0.03, segs=2, rot=None, role=None, hint="body",
              name="prism", n=None, **_):
        """a 2D outline extruded: plane 'zy' = a side outline (z, y) extruded across x; 'xy' = a front outline (x, y)
        extruded along z; 'xz' = a plan outline (x, z) extruded up y. fil = corner radius (one or per corner), r = the
        round on the outline edges. Long edges get extra points and long extrusions extra rings, so no face is a long
        thin strip (no sliver triangles)."""
        pts = fillet(profile, fil, n) if (fil if not isinstance(fil, (list, tuple)) else max(fil)) else [tuple(p) for p in profile]
        area = sum(pts[i][0] * pts[(i + 1) % len(pts)][1] - pts[(i + 1) % len(pts)][0] * pts[i][1] for i in range(len(pts)))
        if area < 0: pts = pts[::-1]
        shortest = min(math.dist(pts[i], pts[(i + 1) % len(pts)]) for i in range(len(pts)))
        off = min(r, depth * 0.45, shortest * 0.45) if r > 0 else 0.0
        if off < 0.05: segs = 1                       # small rounds: one bevel step (chunky, and half the strips)
        step = max(0.05, min(0.4, 16 * max(off / max(segs, 1), 0.004)))
        pts = resample(pts, step); N = len(pts)
        segl = min(math.dist(pts[i], pts[(i + 1) % N]) for i in range(N))
        nd = max(1, math.ceil(depth / max(0.1, 16 * segl)))
        bm = bmesh.new()
        def P(a, b, d):
            if plane == "zy": return Vector((d, b, a))
            if plane == "xy": return Vector((a, b, d))
            return Vector((a, d, b))
        rings = [[bm.verts.new(P(a, b, -depth / 2 + depth * k / nd)) for a, b in pts] for k in range(nd + 1)]
        bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1])
        for k in range(nd):
            A, B = rings[k], rings[k + 1]
            for i in range(N): bm.faces.new([A[i], A[(i + 1) % N], B[(i + 1) % N], B[i]])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        cap_edges = set()
        for f in bm.faces:
            if len(f.verts) == N:
                for e in f.edges: cap_edges.add(e)
        _bevel(bm, cap_edges, off, segs)
        _xf(bm, at, rot); return self.add(bm, role, hint, name)

    def cyl(self, r, length, axis="y", at=(0, 0, 0), segs=12, r2=None, bevel=0.0, bsegs=1, rot=None, role=None,
            hint="steel", name="cylinder", caps=True):
        r2 = r if r2 is None else r2
        b = min(bevel, length * 0.45, r * 0.45, r2 * 0.45) if caps else 0
        poly = fillet([(0, -length / 2), (r, -length / 2), (r2, length / 2), (0, length / 2)], [0, b, b, 0], max(1, bsegs)) if b > 0 else [(r, -length / 2), (r2, length / 2)]
        prof = [p for p in poly if p[0] > 1e-6]
        side = 2 * math.pi * max(r, r2) / segs
        full = []
        for i in range(len(prof) - 1):   # rings along the side: quads at most 10 : 1
            a, c = Vector(prof[i]), Vector(prof[i + 1]); n = max(1, math.ceil((c - a).length / (16 * side)))
            for k in range(n): q = a + (c - a) * (k / n); full.append((q.x, q.y))
        full.append(prof[-1])
        return self.lathe(full, axis, at, segs, rot, role, hint, name, closed=False, caps=caps)

    def tube(self, a, b, r, segs=6, role=None, hint="steel", name="tube", cap=True):
        a, b = Vector(a), Vector(b); d = b - a
        q = Vector((0, 0, 1)).rotation_difference(d.normalized()).to_euler("XYZ")
        return self.cyl(r, d.length, "z", tuple((a + b) / 2), segs=segs, rot=tuple(q), role=role, hint=hint, name=name, caps=cap)

    def lathe(self, prof, axis="x", at=(0, 0, 0), segs=16, rot=None, role=None, hint="rubber", name="lathe", closed=True, caps=False):
        """revolve a cross-section [(radius, along)] round an axis; closed = the outline is a loop (a tyre's section)"""
        bm = bmesh.new()
        ring = []
        for k in range(segs):
            a = 2 * math.pi * k / segs - math.pi / 2     # a corner straight down: wheels touch the ground exactly
            ring.append([bm.verts.new(Vector((math.cos(a) * rr, math.sin(a) * rr, h))) for rr, h in prof])
        M = len(prof)
        for k in range(segs):
            A, B = ring[k], ring[(k + 1) % segs]
            for i in range(M if closed else M - 1):
                j = (i + 1) % M
                try: bm.faces.new([A[i], B[i], B[j], A[j]])
                except ValueError: pass
        if not closed and caps:
            bm.faces.new([ring[k][0] for k in range(segs)][::-1]); bm.faces.new([ring[k][M - 1] for k in range(segs)])
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        R = {"z": None, "x": (0, math.pi / 2, 0), "y": (-math.pi / 2, 0, 0)}[axis]
        if R: _xf(bm, (0, 0, 0), R)
        _xf(bm, at, rot); return self.add(bm, role, hint, name)

    def torus(self, R, r, axis="y", at=(0, 0, 0), segs=16, tsegs=6, rot=None, role=None, hint="rubber", name="torus"):
        prof = [(R + math.cos(2 * math.pi * i / tsegs) * r, math.sin(2 * math.pi * i / tsegs) * r) for i in range(tsegs)]
        return self.lathe(prof, axis, at, segs, rot, role, hint, name)

    def ball(self, r, at, scale=(1, 1, 1), segs=10, rings=6, role=None, hint="lamp", name="ball"):
        bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=r)
        _xf(bm, at, None, scale); return self.add(bm, role, hint, name)

    def arch(self, zc, yc, r_in, r_out, x, width, a0=0.0, a1=math.pi, role="paint", hint="body", name="wheel arch", segs=None, r=0.0):
        """a chunky fender flare over a wheel: a bent bar of rectangular section (all quads) round the wheel's axle"""
        n = segs or max(4, math.ceil((a1 - a0) * r_out / 0.12))
        bm = bmesh.new(); secs = []
        for i in range(n + 1):
            a = a0 + (a1 - a0) * i / n; ca, sa = math.cos(a), math.sin(a)
            secs.append([bm.verts.new(Vector((x + dx, yc + sa * rr, zc + ca * rr))) for rr, dx in ((r_in, -width / 2), (r_out, -width / 2), (r_out, width / 2), (r_in, width / 2))])
        for i in range(n):
            A, B = secs[i], secs[i + 1]
            for k in range(4): bm.faces.new([A[k], A[(k + 1) % 4], B[(k + 1) % 4], B[k]])
        bm.faces.new(secs[0][::-1]); bm.faces.new(secs[-1])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        return self.add(bm, role, hint, name)

    def lamp(self, at, r, facing=1, hint="lamp", ring=True, name="lamp"):
        """a round lamp: a chrome cup with a domed lens, facing +z (facing=1) or -z"""
        z = at[2]; s = facing
        big = r > 0.06
        if ring: self.cyl(r + 0.03, 0.1, "z", (at[0], at[1], z - s * 0.03), segs=12 if big else 8, hint="chrome", name=name + " ring")
        self.ball(r, (at[0], at[1], z + s * 0.012), scale=(1, 1, 0.45), segs=10 if big else 8, rings=4 if big else 3, hint=hint, name=name)
        return self

    def cull(self):
        """drop faces hidden inside another part (a window slab's edges inside the cab, a rim inside its tyre): a face goes
        when its middle and three points near its corners all sit inside other parts. Clean meshes, and no texture
        spent on what nobody sees."""
        from mathutils.bvhtree import BVHTree
        V = [Vector(v) for v in self.V]
        trees = []
        for k, pt in enumerate(self.parts):
            if pt.get("open"): trees.append(None); continue   # T6: an open surface (a hull's skin) has no inside to hide things in
            fs = self.F[pt["f0"]:pt["f0"] + pt["faces"]]
            used = sorted({i for f in fs for i in f}); remap = {i: j for j, i in enumerate(used)}
            vs = [V[i] for i in used]
            lo = Vector((min(v.x for v in vs), min(v.y for v in vs), min(v.z for v in vs))); hi = Vector((max(v.x for v in vs), max(v.y for v in vs), max(v.z for v in vs)))
            trees.append((BVHTree.FromPolygons(vs, [[remap[i] for i in f] for f in fs]), lo, hi))

        def inside(q, skip):
            for k, tr in enumerate(trees):
                if tr is None: continue
                t, lo, hi = tr
                if k == skip or not (lo.x <= q.x <= hi.x and lo.y <= q.y <= hi.y and lo.z <= q.z <= hi.z): continue
                loc, n, _, d = t.find_nearest(q)
                if loc is not None and (q - loc).dot(n) < -1e-5: return True
            return False

        keep = []
        for k, pt in enumerate(self.parts):
            for fi in range(pt["f0"], pt["f0"] + pt["faces"]):
                f = self.F[fi]; c = sum((V[i] for i in f), Vector()) / len(f)
                e1, e2 = V[f[1]] - V[f[0]], V[f[2]] - V[f[0]]; n = e1.cross(e2)
                n = n.normalized() if n.length > 1e-12 else Vector((0, 0, 0))
                pts = [c] + [c + (V[i] - c) * 0.8 for i in f[:3]]
                hidden = all(inside(q + n * 0.002, k) for q in pts)
                keep.append(not hidden)
        F, R, H, parts, n0 = [], [], [], [], 0
        for k, pt in enumerate(self.parts):
            c0 = len(F)
            for fi in range(pt["f0"], pt["f0"] + pt["faces"]):
                if keep[fi]: F.append(self.F[fi]); R.append(self.role[fi]); H.append(self.hint[fi])
            if len(F) > c0: parts.append({**pt, "faces": len(F) - c0, "f0": c0})
        dropped = len(self.F) - len(F)
        self.F, self.role, self.hint, self.parts = F, R, H, parts
        return dropped

    def mesh(self):
        return self.V, self.F, self.role, self.hint
