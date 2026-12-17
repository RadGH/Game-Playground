# Wyrmroad R6b (2026-12-17) — the street's own painted pieces, built in Blender the Dungeon Kit's way (its parts, UVs,
# atlas cells and baked shading: dungeonkit/tools/blender/dk_props.py, imported) on the Dungeon Kit's painted atlas:
#
#   wr-plate-a / -b / -c   the dorsal plates of Ossmara, the stone serpent (owner D4: a serpent of rock, moss and roots —
#                          the land itself, no wings): a tall slab of layered rock, moss on its back edge and its foot,
#                          roots climbing it. 4 m tall, ~2.6 m wide, ~0.9 m thick; foot at y = 0, flat face to ±z.
#   wr-bell                a cast bell (iron cell; the game tints each one bronze) (lip radius 1, 1.3 tall; the lip's middle at y = 0): hollow, two raised
#                          bands, a crown of loops, a clapper hanging inside — the Bell Foundry's bells, the towers' bells.
#   wr-bell-cracked        the same bell split up one side (the split towers of Brokenreach / Bellwater).
#
#   blender -b -t 4 --factory-startup -P prototypes/wyrmroad/tools/blender/wr_pieces.py      (tools/build-pieces.sh)
# Out: prototypes/wyrmroad/models/street-pieces.glb (one node per piece) + street-pieces.json (sizes, triangles).
# The game draws them with the Dungeon Kit's atlas material (dungeonkit/js/art.js loadPieceFile), instanced.
import bpy, bmesh, math, json, os, sys, random
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.abspath(os.path.join(HERE, '..', '..'))
sys.path.insert(0, os.path.abspath(os.path.join(GAME, '..', '..', 'dungeonkit', 'tools', 'blender')))
sys.dont_write_bytecode = True   # (no __pycache__ left in the Dungeon Kit's folder)
import dk_props as dk   # its main() runs only as a script

B, C, R = dk.B, dk.C, dk.R
W, T, I, G, MS, RK, DS, AS, SO = 'wood', 'timber', 'iron', 'gold', 'moss', 'rock', 'dark-stone', 'ash', 'soil'

def L(profile, x, y, z, m, n=24, sc=1.0, rx=0, ry=0, rz=0, tint=1.0):
    """A lathe part: a closed (r, y) profile turned round y, n steps."""
    return ('lathe', tuple(profile), (x, y, z), (rx, ry, rz), m, tint, {'n': n, 'sc': sc})

def F(rad, x, y, z, m, sx=1, sy=1, sz=1, rough=0.16, seed=1, sub=3, sweep=0.35, taper=0.88, thin=0.55, rx=0, ry=0, rz=0, tint=1.0):
    """A fin: a lumpy stone shape (dk rock) tapering to a point at its top and sweeping back (-x): a dorsal plate."""
    return ('fin', (rad, sx, sy, sz), (x, y, z), (rx, ry, rz), m, tint, {'rough': rough, 'seed': seed, 'sub': sub, 'sweep': sweep, 'taper': taper, 'thin': thin})

def fin_mesh(bm, rad, sx, sy, sz, ex):
    vs = dk.rock_mesh(bm, rad, sx, sy, sz, ex['rough'], ex['seed'], ex['sub'])
    H = rad * sy
    for v in vs:
        t = min(1.0, max(0.0, (v.co.y / H + 1) / 2))
        v.co.x = v.co.x * (1 - ex['taper'] * t ** 1.2) - ex['sweep'] * H * t * t
        v.co.z = v.co.z * (1 - ex['thin'] * t)
    return vs

def lathe_mesh(bm, profile, n, sc):
    prev = None; first = None
    vs = [bm.verts.new((r * sc, y * sc, 0.0)) for r, y in profile]
    es = [bm.edges.new((vs[i], vs[i + 1])) for i in range(len(vs) - 1)]
    bmesh.ops.spin(bm, geom=vs + es, cent=(0, 0, 0), axis=(0, 1, 0), steps=n, angle=2 * math.pi, use_duplicate=False)
    bmesh.ops.remove_doubles(bm, verts=list(bm.verts), dist=1e-4)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    return list(bm.verts)

def build(pid, parts):
    """dk_props.build with one more part kind (lathe). Each part: its own mesh, UVs in its own frame, placed, joined."""
    objs = []
    for idx, (kind, dims, pos, rot, m, tint, ex) in enumerate(parts):
        bm = bmesh.new()
        uv0 = bm.loops.layers.uv.new('UVMap'); uv1 = bm.loops.layers.uv.new('Cell'); tl = bm.faces.layers.float.new('tint')
        if kind == 'box': dk.box_mesh(bm, *dims, ex['bev'])
        elif kind == 'cyl': dk.cyl_mesh(bm, *dims, ex['n'], ex['bev'])
        elif kind == 'lathe': lathe_mesh(bm, dims, ex['n'], ex['sc'])
        elif kind == 'fin': fin_mesh(bm, *dims, ex)
        else: dk.rock_mesh(bm, *dims, ex['rough'], ex['seed'], ex['sub'])
        if kind == 'box': dk.section(bm, [(i, dims[i], min(dims[j] for j in range(3) if j != i)) for i in range(3)])
        elif kind == 'cyl': dk.section(bm, [(1, dims[2], 2 * math.pi * max(dims[0], dims[1]) / ex['n'])])
        bm.normal_update()
        xs = [v.co.x for v in bm.verts]; ys = [v.co.y for v in bm.verts]; zs = [v.co.z for v in bm.verts]
        ext = (max(xs) - min(xs), max(ys) - min(ys), max(zs) - min(zs))
        rep = dk.REPEAT[m]; cx, cy = dk.CELL[m]
        rnd = random.Random(hash((pid, idx)) & 0xffff)
        du, dv = rnd.random(), rnd.random()
        for f in bm.faces:
            nrm = f.normal
            ax = max(range(3), key=lambda i: abs(nrm[i]))
            others = sorted([i for i in range(3) if i != ax], key=lambda i: ext[i])
            for l in f.loops:
                co = l.vert.co
                l[uv0].uv = (co[others[0]] / rep + du, co[others[1]] / rep + dv)
                l[uv1].uv = (cx, cy)
            f[tl] = tint
        j = (idx % 20) * 0.0006
        M = Matrix.Translation((pos[0] + j, pos[1] + j, pos[2] + j)) @ dk.euler(*rot)
        bmesh.ops.transform(bm, matrix=dk.TO_B @ M, verts=list(bm.verts))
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

# ------------------------------------------------------------------------------------------------ the plates
def plate(seed, lean=0.0, chip=False, roots=4, moss=1.0, squat=1.0, lod=0):
    """A dorsal plate of a stone serpent: a broad fin of layered rock tapering to a point and sweeping back, smaller
    plates lapped over its foot on both faces like old scales, moss pressed into its faces and its leading edge, roots
    climbing out of the ground over it, a mound of stone at its foot."""
    rnd = random.Random(seed)
    h = 4.0 * squat
    sb = lambda n: max(1, n - lod)     # lod 1 ('-lo', a phone's near plates): every part one step coarser, no foot moss or stones;
    #                                    lod 2 ('-far', the horizon's silhouettes): the fin and its mound only
    p = [F(1.0, 0, h * 0.5 - 0.15, 0, RK, 1.3, h * 0.53, 0.3, rough=0.13, seed=seed, sub=max(2, 3 - lod), sweep=0.3 + lean, rz=lean * 0.5),
         R(1.0, 0, 0.2, 0, RK, 1.55, 0.42, 0.62, rough=0.2, seed=seed + 1, sub=sb(2), tint=0.88)]
    if lod >= 2: return p
    # lapped plates over the foot, both faces (scales of stone), darker low down
    for side in (-1, 1):
        for k in range(2):
            p.append(F(1.0, 0.25 - k * 0.45, h * (0.2 + 0.12 * k), side * (0.3 - 0.04 * k), RK, 0.95 - 0.2 * k, h * (0.25 - 0.05 * k), 0.17, rough=0.15, rx=side * (0.16 + 0.05 * k),
                       seed=seed + 10 + k + (side + 1) * 3, sub=sb(2), sweep=0.25, thin=0.3, tint=0.8 + 0.08 * k))
    if chip:   # a bite out of the leading edge: a darker broken face
        p.append(R(0.32, 0.55, h * 0.58, 0, AS, 0.8, 0.6, 0.42, rough=0.3, seed=seed + 40, sub=2, tint=0.55))
    # moss pressed into both faces low down and along the leading edge
    nm = int(4 * moss) + 1
    for k in range(nm):
        side = 1 if k % 2 else -1
        y = h * (0.12 + 0.42 * (k + 0.5) / nm)          # spread up the face: two patches never lie on each other
        p.append(R(0.3, rnd.uniform(-0.6, 0.5) * (1 - y / h), y, side * (0.26 - 0.12 * y / h), MS, 1.5, 0.75, 0.32, rough=0.25, seed=seed + 20 + k, sub=sb(2), rx=side * 0.35, ry=0.3 * side, tint=1.15))
    for i, a in enumerate((0.4, 2.2, 3.9, 5.4) if not lod else ()):
        p.append(R(0.36, math.cos(a) * 1.4, 0.06 + 0.013 * i, math.sin(a) * 0.72, MS, 1.3, 0.35, 0.9, rough=0.3, seed=seed + 60 + i, sub=2, tint=1.1))
    # roots: dark, crooked, out of the ground and up over the plate's faces (two or three segments each)
    for r in range(roots if not lod else min(roots, 2)):
        side = 1 if r % 2 else -1
        x0 = -0.8 + 1.6 * (r + 0.5) / roots + rnd.uniform(-0.12, 0.12); z0 = side * rnd.uniform(0.5, 0.8)   # spread: two roots never run together
        segs = [(x0, 0.05 + 0.023 * r, z0)]
        for s in range(3):
            px, py, pz = segs[-1]
            segs.append((px + rnd.uniform(-0.3, 0.3) - lean * 0.6, py + rnd.uniform(0.5, 0.8), pz - side * (0.14 if s == 0 else 0.03)))
        for s in range(len(segs) - 1):
            a, b = Vector(segs[s]), Vector(segs[s + 1]); d = b - a; mid = (a + b) / 2
            rx = math.atan2(d.z, d.y); rz = -math.atan2(d.x, math.hypot(d.y, d.z))
            rad = 0.11 - s * 0.025
            # a knobbly length of root: a stretched lumpy stone shape in the wood cell (no long flat faces to sliver)
            p.append(R(rad, mid.x, mid.y, mid.z, W, 1.0, (d.length + 0.12) / (2 * rad), 0.85, rough=0.14, seed=seed + 90 + r * 3 + s, sub=1, rx=rx, rz=rz, tint=0.55))
    # stones at its foot
    for k in range(5 if not lod else 0):
        a = rnd.uniform(0, 6.28)
        p.append(R(0.2 + rnd.uniform(0, 0.12), math.cos(a) * 1.15, 0.05, math.sin(a) * 0.6, RK, 1.0, 0.6, 1.0, rough=0.3, seed=seed + 80 + k, sub=1, tint=0.85))
    return p

# ------------------------------------------------------------------------------------------------ the bells
# outer and inner wall of a bell: lip radius 1, crown at 1.3 (the old code bell's shape, lathed hollow)
BELL = [(0.0, 1.22), (0.34, 1.2), (0.5, 1.13), (0.56, 0.9), (0.6, 0.66), (0.72, 0.44), (0.88, 0.2), (0.94, 0.06), (0.95, 0.0),
        (1.0, 0.0), (1.01, 0.05), (0.97, 0.13), (0.82, 0.26), (0.67, 0.46), (0.62, 0.7), (0.6, 0.92), (0.55, 1.18), (0.38, 1.27), (0.0, 1.3)]

def bell(cracked=False):
    p = [L(BELL, 0, 0, 0, I, n=28, tint=0.9)]   # (the iron cell: the game tints it bronze per bell — the gold cell is a heap of coins)
    # raised bands (sound bow and waist) and the lip ring
    p.append(C(0.645, 0.645, 0.06, 0, 0.62, 0, I, n=28, tint=0.95))
    p.append(C(0.88, 0.93, 0.07, 0, 0.12, 0, I, n=28, tint=0.95))
    p.append(C(0.585, 0.59, 0.05, 0, 0.94, 0, I, n=28, tint=0.9))
    # the crown: a boss and four loops (canons) the bell hangs by, an iron strap through them
    p.append(C(0.22, 0.26, 0.12, 0, 1.33, 0, I, n=14, tint=0.75))
    for a in (0, math.pi / 2):
        p.append(C(0.05, 0.05, 0.42, 0, 1.47, 0, I, n=8, rz=math.pi / 2, ry=a, tint=0.7))
        for s in (-1, 1): p.append(C(0.05, 0.05, 0.22, s * 0.2 * math.cos(a), 1.4, -s * 0.2 * math.sin(a), I, n=8, tint=0.7))
    p.append(B(0.12, 0.42, 0.1, 0, 1.55, 0, I, bev=0.02, tint=0.8))
    # the clapper: an iron rod and its ball, hanging inside
    p.append(C(0.04, 0.05, 0.9, 0, 0.72, 0, I, n=8, tint=0.7))
    p.append(R(0.13, 0, 0.24, 0, I, 1, 1.15, 1, rough=0.05, seed=3, sub=2, tint=0.7))
    if cracked:
        # a split from the lip up the waist: dark rifts proud of the wall, the bronze around it darker
        for k, (y, r) in enumerate(((0.06, 0.99), (0.2, 0.86), (0.36, 0.74), (0.52, 0.66))):
            p.append(B(0.05, 0.2, 0.05, 0.03 * (k % 2), y + 0.05, -r - 0.012, AS, bev=0.0, rx=-0.5 + 0.12 * k, tint=0.25))
    return p

PIECES = {
    'wr-plate-a': plate(11, lean=0.06, roots=4, moss=1.0),
    'wr-plate-b': plate(29, lean=-0.1, chip=True, roots=3, moss=1.4),
    'wr-plate-c': plate(37, lean=0.14, roots=5, moss=0.7, squat=0.82),
    # lighter copies of the same plates (the same painting, fewer triangles): a phone's near plates and the horizon's
    **{f'wr-plate-{k}-{n}': plate(*a, lod=l) for n, l in (('lo', 1), ('far', 2)) for k, a in (('a', (11, 0.06, False, 4, 1.0)), ('b', (29, -0.1, True, 3, 1.4)), ('c', (37, 0.14, False, 5, 0.7, 0.82)))},
    'wr-bell': bell(),
    'wr-bell-cracked': bell(cracked=True),
}

def main():
    for ob in list(bpy.data.objects): bpy.data.objects.remove(ob, do_unlink=True)
    made = {}
    for pid, parts in PIECES.items():
        ob = build(pid, parts)
        dk.shade(ob, None)
        mat = bpy.data.materials.get('dk-atlas') or bpy.data.materials.new('dk-atlas')
        ob.data.materials.append(mat)
        bb = [Vector(c) for c in ob.bound_box]
        made[pid] = {'size': [round(max(v.x for v in bb) - min(v.x for v in bb), 2), round(max(v.z for v in bb) - min(v.z for v in bb), 2), round(max(v.y for v in bb) - min(v.y for v in bb), 2)],
                     'triangles': sum(len(p.vertices) - 2 for p in ob.data.polygons)}
    out = os.path.join(GAME, 'models'); os.makedirs(out, exist_ok=True)
    for ob in bpy.data.objects: ob.select_set(True)
    kw = dict(filepath=os.path.join(out, 'street-pieces.glb'), export_format='GLB', use_selection=True, export_apply=True, export_texcoords=True,
              export_normals=True, export_materials='PLACEHOLDER', export_yup=True)
    try: bpy.ops.export_scene.gltf(**kw, export_vertex_color='ACTIVE')
    except TypeError: bpy.ops.export_scene.gltf(**kw, export_colors=True)
    json.dump({'_doc': 'Wyrmroad street pieces (tools/blender/wr_pieces.py) on the Dungeon Kit atlas: one node per piece in street-pieces.glb; size [w, h, d] metres; js/render/kitstreet.js draws them (dungeonkit/js/art.js loadPieceFile).', 'pieces': made},
              open(os.path.join(out, 'street-pieces.json'), 'w'), indent=1)
    print('WR_PIECES', len(made), 'pieces,', sum(m['triangles'] for m in made.values()), 'triangles')

main()
