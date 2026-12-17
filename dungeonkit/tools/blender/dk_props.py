# Dungeon Kit K4 (2026-12-04) — the dungeon's painted pieces, built clean in Blender from code shapes.
#
#   blender -b -t 4 --factory-startup -P dungeonkit/tools/blender/dk_props.py -- [<id>…]      (tools/build-props.sh)
#
# Every piece is chunky parts in the Tabard style: bevelled boxes, round-edged cylinders and lumpy stones, each a closed
# shell sunk into what it sits on (never a face lying on another face: qa-mesh's flat / stacked checks), painted by the
# kit's material atlas (art/props-atlas.webp, tools/finish-art.py):
#   TEXCOORD_0  the part's own repeat in metres / the material's repeat size (the grain runs along the part's long side)
#   TEXCOORD_1  which atlas cell paints it ([cx, cy]); js/art.js repeats the cell with fract() inside its gutter
#   COLOR_0     soft shading baked per point: ambient light reaching it (rays against the whole piece), darker at the
#               foot, a little lighter on top edges — the painted look — times the part's own tint
# Out: models/props.glb (one node per piece, origin on the floor at its foot, front +z in three.js terms) and
#      models/props.json (each piece: size, triangles, its parts' cells).
import bpy, bmesh, math, json, os, sys, random
from mathutils import Matrix, Vector, noise
from mathutils.bvhtree import BVHTree

KIT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
ATLAS = json.load(open(os.path.join(KIT, 'art', 'props-atlas.json')))
CELL = {k: v['cell'] for k, v in ATLAS['cells'].items()}
REPEAT = {'wood': 1.0, 'timber': 1.4, 'iron': 0.7, 'gold': 0.5, 'stone': 1.1, 'bone': 0.7, 'cloth': 0.9, 'leather': 0.8,
          'wax': 0.5, 'embers': 0.7, 'moss': 1.0, 'crystal': 0.6, 'rock': 1.6, 'dark-stone': 1.4, 'soil': 1.2, 'ash': 1.4}

# three.js frame (x right, y up, z front) -> Blender (x, -z, y); the glTF exporter turns it back
TO_B = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))

def euler(rx, ry, rz):
    return Matrix.Rotation(ry, 4, 'Y') @ Matrix.Rotation(rx, 4, 'X') @ Matrix.Rotation(rz, 4, 'Z')

# ------------------------------------------------------------------------------------------------ parts
# a part: (kind, dims, pos, rot, material, tint, extra)
def B(w, h, d, x, y, z, m, ry=0, rx=0, rz=0, bev=0.035, tint=1.0):
    return ('box', (w, h, d), (x, y, z), (rx, ry, rz), m, tint, {'bev': bev})
def C(rt, rb, h, x, y, z, m, n=10, rx=0, ry=0, rz=0, tint=1.0, bev=0.02):
    return ('cyl', (rt, rb, h), (x, y, z), (rx, ry, rz), m, tint, {'n': n, 'bev': bev})
def R(rad, x, y, z, m, sx=1, sy=1, sz=1, rough=0.22, seed=1, sub=2, ry=0, rx=0, rz=0, tint=1.0):
    return ('rock', (rad, sx, sy, sz), (x, y, z), (rx, ry, rz), m, tint, {'rough': rough, 'seed': seed, 'sub': sub})

def box_mesh(bm, w, h, d, bev):
    res = bmesh.ops.create_cube(bm, size=1.0)
    vs = res['verts']
    bmesh.ops.scale(bm, vec=(w, h, d), verts=vs)
    b = min(bev, w * 0.25, h * 0.25, d * 0.25)
    # a chamfer strip along an edge more than ~15 times its width is a row of needles (qa-mesh slivers): only then
    if b >= 0.012 and max(w, h, d) <= b * 15:
        edges = list({e for v in vs for e in v.link_edges})
        bmesh.ops.bevel(bm, geom=edges, offset=b, segments=1, affect='EDGES', clamp_overlap=True)
    return vs

def cyl_mesh(bm, rt, rb, h, n, bev):
    res = bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=n, radius1=rb, radius2=max(rt, 0.0), depth=h)
    vs = res['verts']
    # the exporter frame: create_cone builds along Blender z; here the part frame is three.js-like with y up,
    # so turn it to stand along y (z -> y)
    bmesh.ops.rotate(bm, verts=vs, cent=(0, 0, 0), matrix=Matrix.Rotation(-math.pi / 2, 3, 'X'))
    b = min(bev, rt * 0.25, rb * 0.25, h * 0.2)
    if b >= 0.012 and rt > 0.05 and 2 * math.pi * max(rt, rb) / n <= b * 15:
        caps = [e for e in {e for v in vs for e in v.link_edges} if len(e.link_faces) == 2 and abs(e.link_faces[0].normal.dot(e.link_faces[1].normal)) < 0.5]
        if caps: bmesh.ops.bevel(bm, geom=caps, offset=b, segments=1, affect='EDGES', clamp_overlap=True)
    # the caps as a fan round a centre point (an n-gon's own triangles would be long slivers)
    for f in [f for f in bm.faces if len(f.verts) > 4]:
        bmesh.ops.poke(bm, faces=[f])
    return vs

def rock_mesh(bm, rad, sx, sy, sz, rough, seed, sub):
    res = bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=rad)
    vs = res['verts']
    off = Vector((seed * 7.31, seed * 3.17, seed * 5.53))
    for v in vs:
        p = v.co.normalized()
        k = 1 + rough * noise.noise(p * 1.6 + off) + rough * 0.4 * noise.noise(p * 3.7 + off)
        v.co = Vector((v.co.x * sx * k, v.co.y * sy * k, v.co.z * sz * k))
    return vs

def section(bm, cuts):
    """Cut a long thin part into short sections across its long side (bisect planes, still one closed shell), so no
    face is more than ~8 times longer than wide: a plank, a rod, a bar's sides stay clean triangles (qa-mesh slivers).
    cuts = [(axis, length, the width of a face lying along it)] from the part's own sizes (never its chamfer strips)."""
    for axis, L, short in cuts:
        n = int(L / (max(short, 0.01) * 8))
        for k in range(1, n + 1):
            co = [0.0, 0.0, 0.0]; co[axis] = -L / 2 + L * k / (n + 1); no = [0.0, 0.0, 0.0]; no[axis] = 1.0
            bmesh.ops.bisect_plane(bm, geom=list(bm.verts) + list(bm.edges) + list(bm.faces), plane_co=co, plane_no=no)

def build(pid, parts):
    """One piece: every part made in its own mesh (sectioned, given its UVs in its own frame, then placed), joined."""
    objs = []
    for idx, (kind, dims, pos, rot, m, tint, ex) in enumerate(parts):
        bm = bmesh.new()
        uv0 = bm.loops.layers.uv.new('UVMap'); uv1 = bm.loops.layers.uv.new('Cell'); tl = bm.faces.layers.float.new('tint')
        if kind == 'box': box_mesh(bm, *dims, ex['bev'])
        elif kind == 'cyl': cyl_mesh(bm, *dims, ex['n'], ex['bev'])
        else: rock_mesh(bm, *dims, ex['rough'], ex['seed'], ex['sub'])
        if kind == 'box': section(bm, [(i, dims[i], min(dims[j] for j in range(3) if j != i)) for i in range(3)])
        elif kind == 'cyl': section(bm, [(1, dims[2], 2 * math.pi * max(dims[0], dims[1]) / ex['n'])])
        bm.normal_update()
        xs = [v.co.x for v in bm.verts]; ys = [v.co.y for v in bm.verts]; zs = [v.co.z for v in bm.verts]
        ext = (max(xs) - min(xs), max(ys) - min(ys), max(zs) - min(zs))
        rep = REPEAT[m]; cx, cy = CELL[m]
        rnd = random.Random(hash((pid, idx)) & 0xffff)
        du, dv = rnd.random(), rnd.random()   # each part starts at another spot of its sheet
        for f in bm.faces:
            n = f.normal
            ax = max(range(3), key=lambda i: abs(n[i]))
            others = sorted([i for i in range(3) if i != ax], key=lambda i: ext[i])   # u = the shorter, v = the longer side
            for l in f.loops:
                co = l.vert.co
                l[uv0].uv = (co[others[0]] / rep + du, co[others[1]] / rep + dv)
                l[uv1].uv = (cx, cy)
            f[tl] = tint
        # each part sits 0.6 mm further along every axis than the one before (20 steps, then round again): two parts
        # can never share a plane (qa-mesh flat / stacked), and nobody sees a millimetre
        j = (idx % 20) * 0.0006
        M = Matrix.Translation((pos[0] + j, pos[1] + j, pos[2] + j)) @ euler(*rot)
        bmesh.ops.transform(bm, matrix=TO_B @ M, verts=list(bm.verts))
        me = bpy.data.meshes.new(f'{pid}.{idx}')
        bm.normal_update(); bm.to_mesh(me); bm.free()
        ob = bpy.data.objects.new(f'{pid}.{idx}', me)
        bpy.context.scene.collection.objects.link(ob)
        objs.append(ob)
    for o in bpy.context.scene.objects: o.select_set(False)
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1: bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob.name = pid; ob.data.name = pid
    for p in ob.data.polygons: p.use_smooth = False
    return ob

def shade(ob, tints):
    """COLOR_0: ambient light reaching each corner (16 rays against the piece itself), darker at the foot, a lift on
    upward faces — the painted shading — times the part tint (per face, so it lives on the face corners)."""
    me = ob.data
    bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table()
    tree = BVHTree.FromBMesh(bm)
    rnd = random.Random(7)
    dirs = []
    while len(dirs) < 24:
        v = Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-1, 1)))
        if 0.05 < v.length <= 1: dirs.append(v.normalized())
    zs = [v.co.z for v in bm.verts]; z0, z1 = min(zs), max(zs); H = max(z1 - z0, 0.05)
    col = me.color_attributes.new('Col', 'BYTE_COLOR', 'CORNER')
    tl = bm.faces.layers.float.get('tint')
    cache = {}
    for f in bm.faces:
        n = f.normal
        for l in f.loops:
            key = (l.vert.index, f.index)
            p = l.vert.co + n * 0.004
            open_ = 0; tot = 0
            for d in dirs:
                if d.dot(n) <= 0.05: continue
                tot += 1
                hit = tree.ray_cast(p, d, 0.45)
                if hit[0] is None: open_ += 1
            ao = open_ / max(tot, 1)
            h = (l.vert.co.z - z0) / H
            k = (0.42 + 0.58 * ao) * (0.78 + 0.22 * min(1, h * 2.5)) * (1.0 + 0.1 * max(0, n.z))
            t = f[tl] if tl else 1.0
            c = min(1.0, k * t)
            cache[(f.index, l.index)] = c
    bm.free()
    for poly in me.polygons:
        for li in poly.loop_indices:
            c = cache.get((poly.index, li), 1.0)
            col.data[li].color = (c, c, c, 1.0)
    me.color_attributes.active_color = col

# ------------------------------------------------------------------------------------------------ the pieces
W, T, I, G, S, BN, CL, L, WX, E, MS, CR, RK, DS, SO, AS = ('wood', 'timber', 'iron', 'gold', 'stone', 'bone', 'cloth', 'leather',
    'wax', 'embers', 'moss', 'crystal', 'rock', 'dark-stone', 'soil', 'ash')

def chest(tier):
    band = G if tier >= 2 else I
    body = W
    p = [B(1.15, 0.6, 0.74, 0, 0.3, 0, body, bev=0.05),
         C(0.37, 0.37, 1.13, 0, 0.6, 0, body, n=12, rz=math.pi / 2),
         ]
    for x in (-0.42, 0.42): p.append(B(0.1, 0.66, 0.8, x, 0.32, 0, band, bev=0.02))
    for x in (-0.42, 0.42): p.append(C(0.41, 0.41, 0.1, x, 0.6, 0, band, n=12, rz=math.pi / 2))
    p += [B(1.22, 0.08, 0.86, 0, 0.08, 0, band, bev=0.02), B(0.2, 0.24, 0.08, 0, 0.56, 0.38, band, bev=0.02),
          C(0.05, 0.05, 0.04, 0, 0.52, 0.43, I if tier < 2 else W, n=8, rx=math.pi / 2, tint=0.4)]
    if tier >= 3: p += [R(0.22, 0.15, 0.98, 0.05, G, 1.4, 0.4, 1.0, rough=0.3, seed=3)]
    return p

def barrel(x, z, seed):
    return [C(0.36, 0.33, 0.95, x, 0.475, z, W, n=14, ry=seed), C(0.39, 0.39, 0.06, x, 0.2, z, I, n=14), C(0.39, 0.39, 0.06, x, 0.75, z, I, n=14), C(0.3, 0.3, 0.03, x, 0.95, z, W, n=14, tint=0.8)]

def crate(x, y, z, ry):
    out = [B(0.88, 0.88, 0.88, x, y + 0.44, z, W, ry=ry, bev=0.05)]
    for sx in (-1, 1):
        for sz in (-1, 1): out.append(B(0.12, 0.92, 0.12, x + (sx * 0.4) * math.cos(ry) + (sz * 0.4) * math.sin(ry), y + 0.44, z - (sx * 0.4) * math.sin(ry) + (sz * 0.4) * math.cos(ry), T, ry=ry))
    return out

def torch_parts():
    return [B(0.24, 0.5, 0.08, 0, 0, 0.03, I, bev=0.02), B(0.08, 0.08, 0.4, 0, -0.04, 0.22, I, bev=0.015),
            C(0.14, 0.08, 0.2, 0, 0.04, 0.42, I, n=8, rx=0.25), C(0.055, 0.045, 0.6, 0, 0.2, 0.44, W, n=6, rx=0.25),
            C(0.07, 0.07, 0.1, 0, 0.47, 0.51, E, n=8, rx=0.25)]

def pile(m, n, seed, spread=0.6, size=0.32, h=0.2):
    rnd = random.Random(seed); out = []
    for i in range(n):
        a = rnd.random() * 6.28; r = spread * math.sqrt(rnd.random())
        out.append(R(size * (0.6 + 0.6 * rnd.random()), math.cos(a) * r, h * (0.4 + 0.3 * rnd.random()), math.sin(a) * r, m, 1, 0.7, 1, seed=seed + i, rough=0.3, sub=1))
    return out

def bones(n, seed, spread=0.7):
    rnd = random.Random(seed); out = []
    for i in range(n):
        a = rnd.random() * 6.28; r = spread * math.sqrt(rnd.random()); L_ = 0.35 + 0.3 * rnd.random()
        x, z = math.cos(a) * r, math.sin(a) * r
        out.append(C(0.035, 0.04, L_, x, 0.05, z, BN, n=6, rz=math.pi / 2, ry=rnd.random() * 6.28))
        for s in (-1, 1): out.append(R(0.06, x + math.cos(-rnd.random()) * 0 + s * L_ / 2 * math.cos(0), 0.06, z, BN, 1, 0.8, 1, rough=0.1, sub=1, seed=i + s))
    return out

PIECES = {
    # ---- furniture
    'table': [B(2.1, 0.14, 1.15, 0, 0.86, 0, W, bev=0.04)] + [B(0.16, 0.84, 0.16, x, 0.42, z, T) for x in (-0.85, 0.85) for z in (-0.42, 0.42)]
             + [B(1.7, 0.1, 0.1, 0, 0.3, z, T) for z in (-0.42, 0.42)] + [C(0.08, 0.1, 0.22, -0.5, 1.02, -0.15, WX, n=8, tint=0.95), B(0.34, 0.22, 0.24, 0.45, 1.0, 0.12, W)],
    'bench': [B(1.9, 0.12, 0.46, 0, 0.48, 0, W, bev=0.04)] + [B(0.12, 0.46, 0.4, x, 0.23, 0, T) for x in (-0.75, 0.75)],
    'stool': [C(0.27, 0.27, 0.1, 0, 0.5, 0, W, n=12)] + [C(0.045, 0.055, 0.5, math.sin(a) * 0.15, 0.24, math.cos(a) * 0.15, T, n=6, rx=math.cos(a) * 0.12, rz=-math.sin(a) * 0.12) for a in (0, 2.1, 4.2)],
    'bed': [B(2.2, 0.36, 1.1, 0, 0.26, 0, T, bev=0.05), B(2.05, 0.2, 0.98, 0, 0.5, 0, L, bev=0.08), B(0.5, 0.16, 0.74, -0.74, 0.66, 0, CL, bev=0.07, tint=1.25),
            B(1.25, 0.1, 1.02, 0.35, 0.62, 0, CL, bev=0.04), B(0.12, 1.0, 1.1, -1.08, 0.5, 0, T)],
    'bookshelf': [B(1.9, 0.1, 0.5, 0, 0.05 + k * 0.56, 0, W) for k in range(5)] + [B(0.1, 2.36, 0.5, x, 1.18, 0, T) for x in (-0.92, 0.92)] + [B(1.85, 2.3, 0.06, 0, 1.17, -0.22, W, tint=0.7)]
                 + [B(0.06 + (i * 37 % 5) * 0.012, 0.3 + (i * 13 % 7) * 0.025, 0.32, -0.8 + (i % 12) * 0.135, 0.1 + 0.56 * (i // 12) + 0.17, 0.04, [CL, L, CL, L, BN][i % 5], tint=0.85 + (i % 3) * 0.12) for i in range(48)],
    'desk': [B(1.5, 0.1, 0.75, 0, 0.84, 0, W), B(0.52, 0.8, 0.7, -0.45, 0.4, 0, T), B(0.1, 0.8, 0.66, 0.66, 0.4, 0, T), B(0.4, 0.04, 0.3, 0.15, 0.9, 0.05, WX, ry=0.3, tint=1.05), C(0.06, 0.07, 0.14, 0.48, 0.95, -0.15, I, n=8, tint=0.5)],
    'lectern': [C(0.09, 0.14, 1.05, 0, 0.55, 0, T, n=8), B(0.66, 0.08, 0.5, 0, 1.12, 0, W, rx=-0.4), B(0.56, 0.05, 0.4, 0, 1.16, 0.02, WX, rx=-0.4), C(0.34, 0.4, 0.12, 0, 0.06, 0, T, n=10)],
    'weapon-rack': [B(1.8, 0.12, 0.34, 0, 0.36, 0, T), B(1.8, 0.12, 0.3, 0, 1.6, -0.05, T), B(0.12, 1.75, 0.12, -0.84, 0.88, -0.1, T), B(0.12, 1.75, 0.12, 0.84, 0.88, -0.1, T)]
                   + [C(0.03, 0.035, 1.75, x, 0.96, 0.06, I if i % 2 else W, n=6, rx=0.12) for i, x in enumerate((-0.5, -0.17, 0.17, 0.5))] + [B(0.16, 0.36, 0.05, x, 1.78, 0.17, I) for x in (-0.5, 0.17)],
    'armor-stand': [C(0.34, 0.38, 0.12, 0, 0.06, 0, T, n=10), C(0.05, 0.06, 1.45, 0, 0.78, 0, T, n=6), B(0.66, 0.74, 0.36, 0, 1.25, 0, I, bev=0.08), B(0.86, 0.18, 0.4, 0, 1.6, 0, I, bev=0.06, tint=1.1),
                    C(0.19, 0.21, 0.32, 0, 1.84, 0, I, n=10, tint=1.1), B(0.58, 0.32, 0.32, 0, 0.86, 0, L)],
    'altar': [B(2.1, 1.0, 1.05, 0, 0.5, 0, S, bev=0.06), B(2.3, 0.14, 1.2, 0, 1.04, 0, S, bev=0.05, tint=1.15), B(0.55, 0.03, 1.24, 0, 1.12, 0, CL, bev=0.01), B(0.55, 0.78, 0.03, 0, 0.72, 0.61, CL, bev=0.01),
              C(0.18, 0.22, 0.2, -0.65, 1.2, 0, G, n=10), C(0.035, 0.04, 0.26, 0.6, 1.23, 0.1, WX, n=6), C(0.035, 0.04, 0.18, 0.72, 1.19, -0.1, WX, n=6)],
    'statue': [B(1.35, 0.62, 1.35, 0, 0.31, 0, S, bev=0.06), B(1.45, 0.12, 1.45, 0, 0.66, 0, S, tint=1.12), C(0.34, 0.56, 1.95, 0, 1.66, 0, S, n=12), B(1.0, 0.34, 0.46, 0, 2.56, 0, S),
               R(0.28, 0, 2.98, 0, S, 1, 1.15, 1, rough=0.06, sub=2), B(0.2, 0.92, 0.22, -0.48, 2.12, 0.12, S, rx=0.3, rz=0.1), B(0.2, 0.92, 0.22, 0.48, 2.12, 0.12, S, rx=0.3, rz=-0.1), C(0.045, 0.045, 2.5, 0.52, 1.95, 0.36, I, n=6)],
    'sarcophagus': [B(2.25, 0.9, 1.05, 0, 0.45, 0, S, bev=0.06), B(2.4, 0.2, 1.18, 0, 0.98, 0, S, bev=0.06, tint=1.12), B(1.6, 0.1, 0.52, 0, 1.12, 0, S, bev=0.03, tint=0.95), R(0.22, 0.82, 1.2, 0, S, 1, 0.7, 1, rough=0.08)],
    'throne': [B(3.2, 0.42, 3.0, 0, 0.21, 0, S, bev=0.06), B(3.4, 0.1, 3.2, 0, 0.46, 0, S, tint=1.12), B(1.35, 0.6, 1.05, 0, 0.75, 0, DS), B(1.45, 2.7, 0.34, 0, 1.8, -0.45, DS, bev=0.06),
               B(0.22, 0.55, 1.05, -0.62, 1.26, 0, DS), B(0.22, 0.55, 1.05, 0.62, 1.26, 0, DS), B(1.05, 1.62, 0.04, 0, 1.75, -0.26, CL, bev=0.01), C(0.13, 0.21, 0.32, 0, 3.3, -0.45, G, n=8)],
    'cage': [B(2.0, 0.14, 2.0, 0, 0.07, 0, I), B(2.0, 0.14, 2.0, 0, 2.38, 0, I)] + [C(0.03, 0.03, 2.24, x, 1.22, z, I, n=6, bev=0) for x, z in
             [(-0.92 + i * 0.307, s * 0.92) for i in range(7) for s in (-1, 1)] + [(s * 0.92, -0.92 + i * 0.307) for i in range(1, 6) for s in (-1, 1)]] + [R(0.16, 0.3, 0.25, 0.2, BN, 1, 1.1, 1.2, rough=0.08, seed=9), C(0.035, 0.04, 0.5, -0.2, 0.18, -0.1, BN, n=6, rz=math.pi / 2, ry=0.7)],
    'stocks': [B(0.16, 1.32, 0.16, -0.8, 0.66, 0, T), B(0.16, 1.32, 0.16, 0.8, 0.66, 0, T), B(1.85, 0.42, 0.16, 0, 1.06, 0, W), B(1.85, 0.12, 0.55, 0, 0.06, 0, T)],
    'cauldron': [C(0.62, 0.46, 0.72, 0, 0.58, 0, I, n=16), C(0.66, 0.66, 0.06, 0, 0.92, 0, I, n=16, tint=1.1), C(0.54, 0.54, 0.04, 0, 0.9, 0, MS, n=16, tint=0.8)]
                + [C(0.045, 0.055, 0.34, math.sin(a) * 0.4, 0.17, math.cos(a) * 0.4, I, n=6) for a in (0, 2.1, 4.2)] + [C(0.24, 0.34, 0.16, 0, 0.08, 0, E, n=10)],
    'hearth': [B(2.7, 2.7, 1.05, 0, 1.35, -0.3, S, bev=0.06), B(1.55, 1.25, 0.24, 0, 0.62, 0.18, AS, tint=0.35), B(3.0, 0.2, 1.25, 0, 1.55, -0.2, S, tint=1.12)]
              + [C(0.07, 0.08, 0.85, x, 0.12 + k * 0.07, 0.2, T, n=6, rz=math.pi / 2, ry=0.5 - k * 0.4) for k, x in enumerate((-0.3, 0, 0.3))] + [C(0.4, 0.45, 0.06, 0, 0.04, 0.22, E, n=10)],
    'well': [C(1.18, 1.24, 0.95, 0, 0.47, 0, S, n=18), C(0.88, 0.88, 0.04, 0, 0.66, 0, DS, n=18, tint=0.25), B(0.16, 2.3, 0.16, -1.04, 1.15, 0, T), B(0.16, 2.3, 0.16, 1.04, 1.15, 0, T),
             C(0.08, 0.08, 2.25, 0, 2.15, 0, T, n=8, rz=math.pi / 2), C(0.12, 0.12, 0.26, 0, 1.4, 0, W, n=8)],
    'brazier': [C(0.14, 0.24, 1.0, 0, 0.5, 0, I, n=10), C(0.58, 0.32, 0.36, 0, 1.16, 0, I, n=14), C(0.5, 0.5, 0.06, 0, 1.31, 0, E, n=14),
                C(0.32, 0.36, 0.1, 0, 0.05, 0, I, n=10, tint=0.8)] + [C(0.035, 0.04, 0.7, math.sin(a) * 0.3, 0.3, math.cos(a) * 0.3, I, n=6, rx=math.cos(a) * 0.35, rz=-math.sin(a) * 0.35) for a in (0, 2.1, 4.2)],
    'campfire': [R(0.22, math.sin(i * 0.785) * 0.72, 0.1, math.cos(i * 0.785) * 0.72, RK, 1.1, 0.7, 1, seed=i, sub=1) for i in range(8)]
                + [C(0.08, 0.09, 1.05, 0, 0.2, 0, T, n=6, ry=a, rz=math.pi / 2 - 0.25) for a in (0, 1.05, 2.1)] + [C(0.48, 0.52, 0.06, 0, 0.03, 0, E, n=12)],
    'tent': [B(3.1, 0.08, 2.5, 0, 1.12, -0.76, L, rx=0.75), B(3.1, 0.08, 2.5, 0, 1.12, 0.76, L, rx=-0.75, tint=0.9), C(0.06, 0.07, 2.35, -1.45, 1.17, 0, T, n=6), C(0.06, 0.07, 2.35, 1.45, 1.17, 0, T, n=6),
             C(0.06, 0.06, 3.15, 0, 2.24, 0, T, n=6, rz=math.pi / 2)],
    'shoring': [B(0.34, 4.0, 0.34, -1.2, 2.0, 0, T, bev=0.05), B(0.34, 4.0, 0.34, 1.2, 2.0, 0, T, bev=0.05), B(3.1, 0.34, 0.4, 0, 3.92, 0, T, bev=0.05),
                B(0.2, 1.2, 0.2, -0.9, 3.4, 0, T, rz=-0.8), B(0.2, 1.2, 0.2, 0.9, 3.4, 0, T, rz=0.8)],
    'rug': [B(2.6, 0.05, 1.7, 0, 0.025, 0, CL, bev=0.015), B(2.0, 0.03, 1.1, 0, 0.055, 0, CL, bev=0.01, tint=1.35)],
    'urn': [C(0.25, 0.32, 0.6, 0, 0.32, 0, SO, n=12, tint=0.75), C(0.15, 0.26, 0.17, 0, 0.7, 0, SO, n=12, tint=0.75), C(0.18, 0.16, 0.07, 0, 0.81, 0, SO, n=12, tint=0.65)],
    'candles': [C(0.04, 0.045, h, x, h / 2 + 0.015, z, WX, n=7) for x, z, h in ((0, 0, 0.42), (0.18, 0.1, 0.28), (-0.16, 0.12, 0.33), (0.08, -0.17, 0.22), (-0.12, -0.13, 0.18), (0.26, -0.06, 0.15))]
               + [R(0.16, 0, 0.02, 0, WX, 1.6, 0.25, 1.4, rough=0.15, sub=1)],
    'banner': [C(0.035, 0.035, 1.55, 0, 0.98, 0.05, I, n=6, rz=math.pi / 2), B(1.2, 2.25, 0.05, 0, -0.2, 0.08, CL, bev=0.015), B(0.52, 0.52, 0.03, 0, 0.1, 0.11, G, rz=math.pi / 4, bev=0.01)],
    'chains': [C(0.035, 0.035, 1.3 + i * 0.25, -0.5 + i * 0.5, -0.2 - i * 0.12, 0.05, I, n=6) for i in range(3)] + [B(1.45, 0.12, 0.1, 0, 0.45, 0.04, I)],
    'shield': [C(0.44, 0.44, 0.08, 0, 0, 0.05, W, n=14, rx=math.pi / 2), C(0.48, 0.48, 0.05, 0, 0, 0.03, I, n=14, rx=math.pi / 2), C(0.11, 0.11, 0.1, 0, 0, 0.12, I, n=8, rx=math.pi / 2, tint=1.2)],
    'web': [C(0.012, 0.012, 2.2, 0, 0.6, 0.3, BN, n=4, rx=0.6, rz=-1.1 + i * 0.45, tint=1.3, bev=0) for i in range(6)],
    'egg-clutch': [C(1.3, 1.5, 0.36, 0, 0.18, 0, SO, n=16, tint=0.7), C(1.02, 1.02, 0.04, 0, 0.36, 0, AS, n=14, tint=0.6)]
                  + [R(0.3, math.sin(i * 1.3) * 0.55, 0.62, math.cos(i * 1.3) * 0.55, L, 0.85, 1.35, 0.85, rough=0.05, seed=i, tint=0.8 + 0.1 * (i % 3)) for i in range(5)],
    'gold-pile': [R(1.2, 0, 0.18, 0, G, 1, 0.45, 1, rough=0.2), R(0.7, 0.6, 0.36, 0.3, G, 1, 0.55, 1, rough=0.2, seed=2), B(0.62, 0.42, 0.42, -0.6, 0.48, 0.4, W, ry=0.4, rz=0.3), C(0.15, 0.2, 0.3, 0.2, 0.8, -0.2, G, n=8)],
    'bone-pile': [R(1.15, 0, 0.12, 0, BN, 1, 0.42, 1, rough=0.25)] + bones(10, 3, 0.8) + [R(0.2, 0.3, 0.6, 0.2, BN, 1, 1.1, 1.2, rough=0.08, seed=9)],
    'minecart': [B(1.35, 0.72, 0.95, 0, 0.62, 0, W, bev=0.05), B(1.42, 0.09, 1.02, 0, 0.98, 0, I)] + [C(0.24, 0.24, 0.1, x, 0.24, z, I, n=12, rx=math.pi / 2) for x in (-0.45, 0.45) for z in (-0.52, 0.52)]
                 + [R(0.48, 0, 1.0, 0, RK, 1.15, 0.55, 0.85, rough=0.3)],
    'torch': torch_parts(),
    'barrel': barrel(0, 0, 0), 'barrels': barrel(-0.45, 0.2, 1) + barrel(0.5, 0.15, 2) + barrel(0.05, -0.5, 3),
    'crate': crate(0, 0, 0, 0), 'crates': crate(-0.46, 0, 0, 0.2) + crate(0.5, 0, 0.1, -0.15) + crate(0.0, 0.88, 0.05, 0.4),
    'sacks': [R(0.42, 0, 0.36, 0, L, 1, 1.0, 0.85, rough=0.12, seed=1), R(0.36, 0.58, 0.3, 0.2, L, 1, 0.9, 0.85, rough=0.12, seed=2, tint=0.9), R(0.34, -0.52, 0.28, 0.25, CL, 1, 0.85, 0.9, rough=0.12, seed=3, tint=0.8),
              C(0.07, 0.1, 0.12, 0, 0.78, 0, L, n=8)],
    'workbench': [B(2.0, 0.16, 0.9, 0, 0.9, 0, W, bev=0.04)] + [B(0.16, 0.86, 0.16, x, 0.43, z, T) for x in (-0.85, 0.85) for z in (-0.35, 0.35)]
                 + [B(1.8, 0.08, 0.7, 0, 0.3, 0, W), C(0.04, 0.05, 0.5, 0.4, 1.03, 0.1, T, n=6, rz=math.pi / 2, ry=0.5), B(0.18, 0.12, 0.1, 0.62, 1.04, 0.12, I, ry=0.5), B(0.5, 0.14, 0.3, -0.5, 1.05, -0.15, I, tint=0.8)],
    'bucket': [C(0.24, 0.2, 0.36, 0, 0.18, 0, W, n=12), C(0.27, 0.27, 0.05, 0, 0.28, 0, I, n=12), C(0.235, 0.235, 0.05, 0, 0.08, 0, I, n=12), C(0.2, 0.2, 0.02, 0, 0.33, 0, DS, n=12, tint=0.35)],
    # ---- loot
    'chest': chest(0), 'chest-iron': chest(1), 'chest-gold': chest(2), 'chest-hoard': chest(3),
    'reliquary': [B(0.92, 0.72, 0.62, 0, 0.36, 0, S, bev=0.05), B(0.72, 0.42, 0.47, 0, 0.92, 0, G, bev=0.04), C(0.06, 0.13, 0.27, 0, 1.24, 0, G, n=8)],
    'corpse': [B(0.55, 0.2, 1.55, 0, 0.1, 0, L, ry=0.2, bev=0.07), R(0.18, 0.06, 0.18, 0.88, BN, 1, 1.05, 1.1, rough=0.06), C(0.045, 0.05, 0.62, 0.36, 0.07, 0.1, BN, n=6, rx=math.pi / 2, ry=0.4),
               B(0.42, 0.36, 0.32, -0.56, 0.18, -0.4, CL, ry=0.6, bev=0.07), C(0.035, 0.035, 1.1, 0.62, 0.05, -0.2, I, n=6, rx=math.pi / 2, ry=0.9)],
    'cache': [R(0.42, 0, 0.18, 0, RK, 1.2, 0.5, 0.9, rough=0.25), R(0.3, 0.4, 0.14, 0.3, RK, 1, 0.5, 1, rough=0.25, seed=4), B(0.3, 0.22, 0.24, -0.25, 0.12, 0.35, L, ry=0.4, bev=0.06), R(0.12, -0.25, 0.26, 0.35, G, 1, 0.5, 1, rough=0.2)],
    'hoard': [R(1.6, 0, 0.2, 0, G, 1, 0.45, 1, rough=0.2), R(0.9, 0.8, 0.42, 0.5, G, 1, 0.55, 1, rough=0.2, seed=2), R(0.8, -0.7, 0.36, -0.6, G, 1, 0.5, 1, rough=0.2, seed=3),
              C(0.18, 0.25, 0.42, 0.3, 1.0, -0.1, G, n=8), B(0.82, 0.52, 0.52, -1.0, 0.56, 0.7, W, rx=0.2, ry=0.5, rz=0.2), R(0.22, 0.1, 1.2, 0.2, CR, 1, 1, 1, rough=0.1)],
    # ---- mechanisms (the moving parts are their own pieces: the game turns / lifts them)
    'lever-base': [B(0.66, 0.56, 0.36, 0, 0.28, 0, I, bev=0.05), B(0.8, 0.1, 0.5, 0, 0.05, 0, S), C(0.07, 0.07, 0.5, 0, 0.5, 0, I, n=10, rz=math.pi / 2, tint=1.2)],
    'lever-arm': [C(0.05, 0.055, 1.05, 0, 0.5, 0, I, n=8), R(0.11, 0, 1.06, 0, L, 1, 1.2, 1, rough=0.05, tint=0.7)],
    'bar': [B(7.0, 0.32, 0.34, 0, 0, 0, T, bev=0.05)] + [B(0.2, 0.5, 0.5, x, 0, 0.0, I, bev=0.04) for x in (-2.6, 2.6)],
    'key-pedestal': [C(0.36, 0.44, 1.02, 0, 0.51, 0, S, n=12), C(0.44, 0.44, 0.1, 0, 1.06, 0, S, n=12, tint=1.15)],
    'key': [B(0.38, 0.07, 0.1, 0, 1.15, 0, G), R(0.075, -0.21, 1.15, 0, G, 1, 1, 0.5, rough=0.02, sub=1), B(0.06, 0.07, 0.12, 0.15, 1.15, 0.06, G)],
    'portcullis': [C(0.07, 0.07, 5.0, -2.85 + i * 0.475, 2.5, 0, I, n=6) for i in range(13)] + [B(6.0, 0.12, 0.18, 0, 0.45 + k * 1.1, 0, I) for k in range(5)]
                  + [C(0.0, 0.1, 0.32, -2.85 + i * 0.475, -0.14, 0, I, n=6, rx=math.pi) for i in range(13)],
    'secret-slab': [B(6.2, 5.6, 1.9, 0, 2.5, 0, RK, bev=0.08), B(0.06, 4.2, 1.94, 0.4, 2.3, 0, AS, rz=0.08, tint=0.3, bev=0)],
    # ---- trap tells (lessons rule 39: every trap shows itself)
    'tell-rockfall': pile(RK, 9, 31, 1.3, 0.26, 0.1) + [R(0.5, 0.5, 0.12, -0.3, RK, 1.2, 0.4, 0.9, seed=4, rough=0.3)],
    'tell-gas-vent': [C(0.62, 0.7, 0.12, 0, 0.04, 0, S, n=14, tint=0.85), C(0.46, 0.46, 0.05, 0, 0.11, 0, I, n=14, tint=0.6)] + [B(0.06, 0.06, 0.9, x, 0.13, 0, I, bev=0.01) for x in (-0.24, -0.08, 0.08, 0.24)]
                     + [R(0.3, 0.7, 0.04, 0.3, MS, 1.4, 0.2, 1, seed=3, rough=0.3, tint=1.2)],
    'tell-tripwire': [C(0.04, 0.05, 0.5, x, 0.2, 0, W, n=6) for x in (-1.6, 1.6)] + [C(0.012, 0.012, 3.2, 0, 0.3, 0, BN, n=4, rz=math.pi / 2, tint=1.2, bev=0)],
    'tell-snare': [C(0.04, 0.05, 0.6, 0.5, 0.22, 0, W, n=6, rz=0.2)] + [C(0.025, 0.025, 0.42, math.sin(a) * 0.3, 0.03, math.cos(a) * 0.3, L, n=4, rx=math.pi / 2, ry=a + math.pi / 2, bev=0) for a in [i * 0.785 for i in range(8)]],
    'tell-spike-plate': [B(1.9, 0.08, 1.9, 0, 0.03, 0, I, bev=0.02, tint=0.8)] + [C(0.0, 0.05, 0.12, -0.7 + (i % 5) * 0.35, 0.1, -0.7 + (i // 5) * 0.35, I, n=6, tint=1.2) for i in range(25)],
    'tell-dart-wall': [B(1.4, 1.0, 0.12, 0, 1.0, 0.03, DS, bev=0.03)] + [C(0.05, 0.05, 0.06, -0.45 + (i % 4) * 0.3, 0.8 + (i // 4) * 0.4, 0.1, AS, n=8, rx=math.pi / 2, tint=0.2) for i in range(8)],
    'tell-fire-jet': [B(0.9, 0.9, 0.16, 0, 0.9, 0.05, I, bev=0.04, tint=0.7), C(0.16, 0.2, 0.3, 0, 0.9, 0.24, I, n=10, rx=math.pi / 2), R(0.7, 0, 0.9, -0.07, AS, 1.6, 1.4, 0.08, rough=0.3, tint=0.35)],
    'tell-blade': [B(3.0, 0.06, 0.3, 0, 0.02, 0, AS, tint=0.3), B(2.6, 0.4, 0.05, 0, 0.08, 0, I, tint=1.2)],
    # ---- the Glowroot Caverns' way in, for the open world (Oathwild's Ogre Hill)
    'cave-mouth': [B(5.4, 4.4, 0.6, 0, 2.0, -1.1, AS, tint=0.08, bev=0.05),
                   R(1.9, -3.3, 2.0, -0.2, RK, 0.9, 1.45, 1.1, rough=0.25, seed=1), R(1.9, 3.3, 1.9, -0.2, RK, 0.9, 1.4, 1.1, rough=0.25, seed=2),
                   R(2.6, 0, 4.7, -0.3, RK, 1.6, 0.6, 1.1, rough=0.25, seed=3), R(1.2, -4.4, 0.7, 1.0, RK, 1.1, 0.8, 0.9, rough=0.3, seed=4), R(1.1, 4.3, 0.6, 1.0, RK, 1, 0.8, 1, rough=0.3, seed=5),
                   B(0.36, 4.0, 0.36, -2.05, 2.0, 0.35, T, bev=0.05), B(0.36, 4.0, 0.36, 2.05, 2.0, 0.35, T, bev=0.05), B(4.8, 0.4, 0.44, 0, 3.95, 0.35, T, bev=0.05)]
                  + pile(RK, 7, 21, 2.4, 0.34, 0.1)
                  + [R(0.24, x, y, 0.85, MS, 1.2, 0.5, 1, rough=0.2, seed=int(x * 10), tint=1.5) for x, y in ((-2.6, 1.1), (2.7, 1.6), (-2.2, 3.4), (2.4, 3.7), (0.4, 5.2))],
}

def export_cave_mouth(out):
    """Oathwild's open world draws the cave mouth as a plain textured model (its scenery loader, not the atlas shader):
    a copy whose UVs fold each part's repeat into its quadrant of art/cave-mouth.png (rock, timber, ash, moss)."""
    src = bpy.data.objects.get('cave-mouth')
    if not src: return
    ob = src.copy(); ob.data = src.data.copy(); ob.name = 'cave-mouth-world'
    bpy.context.scene.collection.objects.link(ob)
    me = ob.data; uv = me.uv_layers['UVMap']; cell = me.uv_layers['Cell']
    quad = {tuple(CELL['rock']): 0, tuple(CELL['timber']): 1, tuple(CELL['ash']): 2, tuple(CELL['moss']): 3}
    fold = lambda t: 1 - abs((t * 0.5) % 2 - 1)          # a mirrored repeat: no seam where it turns
    for li in range(len(me.loops)):
        c = cell.data[li].uv; q = quad.get((round(c.x), round(c.y)), 0); u, v = uv.data[li].uv
        px = (q % 2) * 512 + 32 + fold(u) * 448; py = (q // 2) * 512 + 32 + fold(v) * 448
        uv.data[li].uv = (px / 1024, 1 - py / 1024)
    me.uv_layers.remove(cell)
    img = bpy.data.images.load(os.path.join(KIT, 'art', 'cave-mouth.png'))
    mat = bpy.data.materials.new('cave-mouth'); mat.use_nodes = True
    nt = mat.node_tree; bsdf = nt.nodes.get('Principled BSDF')
    tex = nt.nodes.new('ShaderNodeTexImage'); tex.image = img
    nt.links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = 0.95
    me.materials.clear(); me.materials.append(mat)
    for o in bpy.data.objects: o.select_set(o == ob)
    kw = dict(filepath=os.path.join(out, 'cave-mouth.glb'), export_format='GLB', use_selection=True, export_apply=True, export_texcoords=True,
              export_normals=True, export_yup=True, export_image_format='JPEG')
    try: bpy.ops.export_scene.gltf(**kw, export_vertex_color='ACTIVE')
    except TypeError: bpy.ops.export_scene.gltf(**kw, export_colors=True)
    bpy.data.objects.remove(ob, do_unlink=True)

def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    ids = argv or list(PIECES)
    for ob in list(bpy.data.objects): bpy.data.objects.remove(ob, do_unlink=True)
    made = {}
    for pid in ids:
        ob = build(pid, PIECES[pid])
        shade(ob, None)
        mat = bpy.data.materials.get('dk-atlas') or bpy.data.materials.new('dk-atlas')
        ob.data.materials.append(mat)
        bb = [Vector(c) for c in ob.bound_box]
        made[pid] = {'size': [round(max(v.x for v in bb) - min(v.x for v in bb), 2), round(max(v.z for v in bb) - min(v.z for v in bb), 2), round(max(v.y for v in bb) - min(v.y for v in bb), 2)],
                     'triangles': sum(len(p.vertices) - 2 for p in ob.data.polygons)}
    out = os.path.join(KIT, 'models')
    os.makedirs(out, exist_ok=True)
    if not argv: export_cave_mouth(out)
    for ob in bpy.data.objects: ob.select_set(True)
    # (a few pieces only: a trial file beside the real one, so the shipped set is never cut down by a test build)
    kw = dict(filepath=os.path.join(out, 'props.glb' if not argv else '_trial.glb'), export_format='GLB', use_selection=True, export_apply=True, export_texcoords=True, export_normals=True,
              export_materials='PLACEHOLDER', export_yup=True)
    try: bpy.ops.export_scene.gltf(**kw, export_vertex_color='ACTIVE')
    except TypeError: bpy.ops.export_scene.gltf(**kw, export_colors=True)
    if not argv: json.dump({'_doc': 'Dungeon Kit K4 painted pieces (tools/blender/dk_props.py): one node per piece in props.glb; size [w, h, d] metres; js/art.js draws them.', 'pieces': made},
              open(os.path.join(out, 'props.json'), 'w'), indent=1)
    print('DK_PROPS', len(made), 'pieces,', sum(m['triangles'] for m in made.values()), 'triangles')

# (run as the script: build; imported by another tool — e.g. prototypes/wyrmroad/tools/blender/wr_pieces.py — only its parts)
if __name__ == '__main__':
    main()
