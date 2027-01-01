"""Runs inside Blender: builds one pack of models, bakes soft shading, writes <pack>.glb and that pack's part of manifest.json.

  blender --background --python tools/art/pack.py -- <pack> [<pack> ...]
"""
import json, math, os, sys, time
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
sys.dont_write_bytecode = True
import bpy, numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
import registry

OUT = os.path.normpath(os.path.join(HERE, '../../assets/models'))

FEET = {k: (11, 14) for k in ('human', 'hero', 'child', 'brute', 'warlord')}          # soles show when someone lies dead
def rays(n):
    """Evenly spread directions over a half ball around +Z, more of them near the pole."""
    out = []
    for i in range(n):
        u = (i + .5) / n; r = math.sqrt(u); a = i * 2.399963; out.append((r * math.cos(a), r * math.sin(a), math.sqrt(1 - u)))
    return np.array(out)
FEW, MANY = rays(26), rays(40)

def around(dirs, n):
    n = np.asarray(n, float); a = np.array([1., 0, 0]) if abs(n[0]) < .8 else np.array([0, 1., 0])
    x = np.cross(a, n); x /= np.linalg.norm(x); return dirs @ np.stack([x, np.cross(n, x), n])

def newell(P):
    n = np.zeros(3)
    for i in range(len(P)): a, b = P[i], P[(i + 1) % len(P)]; n += np.cross(a, b)
    L = np.linalg.norm(n); return (n / L if L > 1e-12 else np.array([0, 0, 1.])), L / 2

# People are seen from about 50 m up, some 40 dots tall. Bigger heads and weapons keep them readable there.
BOOST = dict(human=(1.19, 1.32), hero=(1.10, 1.20), child=(1.0, 1.1), brute=(1.08, 1.15), warlord=(1.05, 1.10), horse=(1.17, 1.30), gunner=(1.19, 1.22), horsebow=(1.17, 1.25), piker=(1.19, 1.0))
def boost(m, rig):
    if rig not in BOOST or m.name == 'bomb': return
    import rigs
    kh, kw = BOOST[rig]; J = dict(human=rigs.HUMAN, hero=rigs.HERO, child=rigs.CHILD, brute=rigs.BRUTE, warlord=rigs.WARLORD, horse=rigs.RIDER, gunner=rigs.HUMAN, horsebow=rigs.RIDER, piker=rigs.HUMAN)[rig]; names = rigs.RB if rig in ('horse', 'horsebow') else rigs.HB
    x, y, z = J['ha']; D = {names.index('rhead' if rig in ('horse', 'horsebow') else 'head'): (J['head'], kh), names.index('weaponR'): ((-x, y, z), kw), names.index('weaponL'): ((x, y, z), kw)}
    for i, b in enumerate(m.b):
        if b in D: c, k = D[b]; c = np.array(c); p = np.array(m.v[i]); q = c + (p - c) * k; q[2] = max(q[2], min(p[2], .012)); m.v[i] = q       # nothing is pushed into the ground

def cull(m, static, feet=()):
    """Drop faces nobody can ever see: fully covered by parts of the same bone, or (on buildings) facing the ground."""
    V = [Vector(p) for p in m.v]; keep = []
    trees = {}
    for i, f in enumerate(m.f):
        P = np.array([m.v[k] for k in f]); n, area = newell(P)
        if area < 1e-7: continue
        if static and (n[2] < -.72): continue
        b = m.b[f[0]]
        if b not in trees: trees[b] = BVHTree.FromPolygons(V, [g for g in m.f if m.b[g[0]] == b], epsilon=0)
        T = trees[b]; foot = b in feet; c = P.mean(0); seen = False
        bent = [(P[k] + P[(k + 1) % 4] + P[(k + 2) % 4]) / 3 for k in range(4)] if len(P) == 4 else []      # points that lie on the face even when it is bent
        for q in [c] + bent + [c + (p - c) * k for p in P for k in ((.985, .86, .45) if static else (.86, .45))] + [(P[k] + P[(k + 1) % len(P)]) / 2 * .9 + c * .1 for k in range(len(P))] + ([(P[k] + P[(k + 1) % len(P)]) / 2 * .985 + c * .015 for k in range(len(P))] if static else []):
            o = Vector(q + n * .0025)
            for d in around(MANY, n):
                if d[2] < (-.25 if static else -.45) and not foot: continue      # the camera is always above
                if T.ray_cast(o, Vector(d), 60)[0] is None: seen = True; break
            if seen: break
        if seen: keep.append(i)
    m.f = [m.f[i] for i in keep]; m.uv = [m.uv[i] for i in keep]; m.tint = [m.tint[i] for i in keep]

def bake(me, m, static):
    """Soft shading for every corner: dark in creases and low down, white in the open."""
    V = [Vector(p) for p in m.v]; H = m.height(); reach = .55 if not static else max(.7, min(1.6, H * .35))
    gz = min(p[2] for p in m.v) - .002; S = 60
    tree = BVHTree.FromPolygons(V + [Vector((-S, -S, gz)), Vector((S, -S, gz)), Vector((S, S, gz)), Vector((-S, S, gz))], list(m.f) + [(len(V), len(V) + 1, len(V) + 2, len(V) + 3)], epsilon=0)
    N = np.zeros(len(me.loops) * 3, 'f'); me.corner_normals.foreach_get('vector', N); N = N.reshape(-1, 3)
    memo, col = {}, np.ones((len(me.loops), 4), 'f'); li = 0
    for f, tint in zip(m.f, m.tint):
        P = np.array([m.v[k] for k in f]); c = P.mean(0)
        for k, vi in enumerate(f):
            n = N[li]; key = (vi, tuple(np.round(n, 1)), tuple(np.round(c, 2)) if static else 0)
            if key not in memo:
                q = P[k]; d = c - q; L = np.linalg.norm(d); q = q + d * min(.12 if not static else .3, .12 / max(L, 1e-6) if not static else .30 / max(L, 1e-6)); o = Vector(q + n * .006); s = 0
                for r in around(FEW, n):
                    h = tree.ray_cast(o, Vector(r), reach)
                    s += 1 if h[0] is None else min(1, h[3] / reach) ** 1.3
                ao = s / len(FEW); low = min(1, (q[2] - gz) / (H * .55)); a = (m.minao + (1 - m.minao) * min(1, ao * 1.12)) * (.80 + .20 * low ** .7 if static or m.rig in ('spider', 'spiderling', 'stalker', 'blob', 'machine', 'fieldgun', 'wagon', 'trebuchet', 'ram') else .60 + .40 * min(1, (q[2] - gz) / (H * .42)) ** 1.2)
                memo[key] = a
            a = memo[key]; col[li, :3] = np.array((a, a ** 1.03, a ** .97)) * (np.array(tint) ** 1.7 if tint else 1); li += 1
    return col

def to_mesh(m, static, mat):
    me = bpy.data.meshes.new(m.name); me.from_pydata([tuple(p) for p in m.v], [], m.f); me.materials.append(mat)
    assert len(me.polygons) == len(m.f)
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); me.set_sharp_from_angle(angle=math.radians(m.smooth))
    uv = me.uv_layers.new(name='UVMap'); uv.data.foreach_set('uv', np.array([c for f in m.uv for c in f], 'f').ravel())
    at = me.attributes.new('_BONE', 'FLOAT', 'POINT'); at.data.foreach_set('value', np.array(m.b, 'f'))
    col = bake(me, m, static); ca = me.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER'); ca.data.foreach_set('color', col.ravel()); me.color_attributes.active_color = ca
    ob = bpy.data.objects.new(m.name, me); bpy.context.scene.collection.objects.link(ob)
    # remove points no face uses
    used = np.zeros(len(me.vertices), bool); used[[i for f in m.f for i in f]] = True
    if not used.all():
        import bmesh
        b = bmesh.new(); b.from_mesh(me); b.verts.ensure_lookup_table(); bmesh.ops.delete(b, geom=[v for v in b.verts if not v.link_faces], context='VERTS'); b.to_mesh(me); b.free()
    return ob

def build(pack):
    t0 = time.time(); bpy.ops.wm.read_factory_settings(use_empty=True); mat = bpy.data.materials.new('atlas'); part = {}
    for id, fn in registry.PACKS[pack].items():
        r = dict(fn) if isinstance(fn, dict) else fn()
        if isinstance(r, dict): part[id] = r; continue
        if not isinstance(r, tuple): r = (r,)
        m, rig, clip = (list(r) + [None, None])[:3]; static = rig is None; m.name = id; m.rig = rig; full = m.tris()
        if static and id not in registry.SUNK: m.v = [np.array([p[0], p[1], max(0., p[2])]) for p in m.v]            # nothing below the ground
        boost(m, rig); cull(m, static, FEET.get(rig, ())); ob = to_mesh(m, static, mat); used = {i for f in m.f for i in f}
        e = dict(pack=pack, node=id, rig=rig, tris=m.tris(), height=round(max(m.v[i][2] for i in used), 2))
        if clip: e['attack'] = clip
        if id in registry.SCALE: e['scale'] = registry.SCALE[id]
        if id in registry.PROPS: e['prop'] = True
        part[id] = e; print(f'  {id}: {m.tris()} triangles (made {full}), {e["height"]} m')
    path = os.path.join(OUT, pack + '.glb')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_attributes=True, export_yup=True, export_animations=False, export_skins=False, export_morph=False, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_materials='EXPORT', export_image_format='NONE', export_cameras=False, export_lights=False)
    mf = os.path.join(OUT, 'manifest.json'); man = json.load(open(mf)) if os.path.exists(mf) else {}
    man = {k: v for k, v in man.items() if v.get('pack') != pack}
    for v in part.values(): v['pack'] = pack
    man.update(part); order = [k for p in registry.PACKS.values() for k in p]; man = {k: man[k] for k in order if k in man}
    with open(mf, 'w', newline='\n') as fh: fh.write('{\n' + ',\n'.join(f'{json.dumps(k)}: {json.dumps(v)}' for k, v in man.items()) + '\n}\n')
    print(f'{pack}: {len(part)} models, {os.path.getsize(path) // 1024} KB, {time.time() - t0:.1f} s')

if __name__ == '__main__':
    for p in sys.argv[sys.argv.index('--') + 1:]: build(p)
