"""Runs inside Blender: builds world packs, bakes soft shading into the corner colours, writes assets/models/<pack>.glb and the packs' lines of manifest-world.json.

  blender --background --python tools/art/world_pack.py -- <pack> [<pack> ...]        (start it through world_build.py, which waits for the PC's heavy-job lock)
Same method as Twenty Ages' pack.py. Finished models are kept in cache/ by their contents, so a second build only works on what changed.
"""
import hashlib, importlib, json, math, os, pickle, sys, time
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); sys.dont_write_bytecode = True
import bpy, numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
OUT = os.path.normpath(os.path.join(HERE, '../../assets/models')); SET = os.environ.get('ART_SET', 'world'); MAN = os.path.join(OUT, f'manifest-{SET}.json'); CACHE = os.path.join(HERE, 'cache'); VERSION = 9
PACKS = dict(world=('crypt', 'graves', 'stonewell'), fen=('fen', 'reedholm', 'sluice'), snow=('snow', 'hearth', 'hall'))[SET]; MODULE = dict(fen='fen_land', reedholm='fen_reedholm', sluice='fen_sluice', snow='snow_land', hearth='snow_hearth', hall='snow_hall')   # act 2: ART_SET=fen, act 3: ART_SET=snow

def rays(n):
    out = []
    for i in range(n): u = (i + .5) / n; r = math.sqrt(u); a = i * 2.399963; out.append((r * math.cos(a), r * math.sin(a), math.sqrt(1 - u)))
    return np.array(out)
FEW, MANY = rays(30), rays(44)
def around(dirs, n): n = np.asarray(n, float); a = np.array([1., 0, 0]) if abs(n[0]) < .8 else np.array([0, 1., 0]); x = np.cross(a, n); x /= np.linalg.norm(x); return dirs @ np.stack([x, np.cross(n, x), n])
def newell(P):
    n = np.zeros(3)
    for i in range(len(P)): n += np.cross(P[i], P[(i + 1) % len(P)])
    L = np.linalg.norm(n); return (n / L if L > 1e-12 else np.array([0, 0, 1.])), L / 2
def cull(m):
    """Drop faces nobody can ever see: inside other parts, or lying on the ground. The camera looks from above, or level at most."""
    V = [Vector(p) for p in m.v]; T = BVHTree.FromPolygons(V, m.f, epsilon=0); keep = []; loose, sunk = getattr(m, 'loose', False), getattr(m, 'sunk', False)
    for i, f in enumerate(m.f):
        P = np.array([m.v[k] for k in f]); n, area = newell(P)
        if area < 1e-7: continue
        if loose or getattr(m, 'bare', False): keep.append(i); continue
        if n[2] < -.72 and P[:, 2].mean() < 1.5: continue
        c = P.mean(0); seen = False; E = [(P[k] + P[(k + 1) % len(P)]) / 2 for k in range(len(P))]; bent = [(P[k] + P[(k + 1) % 4] + P[(k + 2) % 4]) / 3 for k in range(4)] if len(P) == 4 else []
        for q in [c] + bent + [c + (p - c) * k for p in P for k in (.985, .86, .45)] + [e * s + c * (1 - s) for e in E for s in (.9, .985)]:
            o = Vector(q + n * .0025)
            for d in around(MANY, n):
                if d[2] < -.25: continue
                if T.ray_cast(o, Vector(d), 60)[0] is None: seen = True; break
            if seen: break
        if seen: keep.append(i)
    for k in ('f', 'uv', 'tint'): setattr(m, k, [getattr(m, k)[i] for i in keep])
def bake(me, m):
    """Soft shading for every corner: dark in creases and low down, white in the open."""
    V = [Vector(p) for p in m.v]; sunk = getattr(m, 'sunk', False) or getattr(m, 'loose', False); zs = [m.v[i][2] for f in m.f for i in f]; gz = min(zs) - .002; H = max(zs) - min(zs); reach = getattr(m, 'soft', None) or max(.5, min(1.6, H * .35)); S = 60; n = len(V); flat = [] if sunk else [(n, n + 1, n + 2, n + 3)]
    tree = BVHTree.FromPolygons(V + [Vector((-S, -S, gz)), Vector((S, -S, gz)), Vector((S, S, gz)), Vector((-S, S, gz))], list(m.f) + flat, epsilon=0); N = np.zeros(len(me.loops) * 3, 'f'); me.corner_normals.foreach_get('vector', N); N = N.reshape(-1, 3); memo, col = {}, np.ones((len(me.loops), 4), 'f'); li = 0
    for f, tint in zip(m.f, m.tint):
        P = np.array([m.v[k] for k in f]); c = P.mean(0)
        for k, vi in enumerate(f):
            nn = N[li]; key = (vi, tuple(np.round(nn, 1)), tuple(np.round(c, 2)))
            if key not in memo:
                q = P[k]; d = c - q; L = np.linalg.norm(d); q = q + d * min(.3, .30 / max(L, 1e-6)); o = Vector(q + nn * .006); s = 0
                for r in around(FEW, nn): h = tree.ray_cast(o, Vector(r), reach); s += 1 if h[0] is None else min(1, h[3] / reach) ** 1.3
                ao = s / len(FEW); low = 1 if sunk else min(1, (q[2] - gz) / max(.15, min(H * .55, 1.2))); memo[key] = (m.minao + (1 - m.minao) * min(1, ao * 1.12)) * (.78 + .22 * low ** .7)
            a = memo[key]; col[li, :3] = np.array((a, a ** 1.03, a ** .96)) * (np.array(tint) ** 1.7 if tint else 1); li += 1
    return col
def apart(m):
    """Two faces in one plane flicker: the smaller one comes forward by 3 mm."""
    from world_check import flicker
    for turn in range(6):
        T, who = [], []
        for i, f in enumerate(m.f):
            for k in range(1, len(f) - 1): T.append([m.v[f[0]], m.v[f[k]], m.v[f[k + 1]]]); who.append(i)
        bad = flicker(np.array(T), index=True); move = set(); size = {}
        for a, b in bad:
            i, j = who[a], who[b]
            if i == j: continue
            for q in (i, j): size.setdefault(q, newell(np.array([m.v[k] for k in m.f[q]]))[1])
            move.add(i if (size[i], i) < (size[j], j) else j)
        if not move: return
        for i in move: n = newell(np.array([m.v[k] for k in m.f[i]]))[0]; new = []; [(new.append(len(m.v)), m.v.append(np.asarray(m.v[k]) + n * .003 * (1 + turn * .5)), m.b.append(0)) for k in m.f[i]]; m.f[i] = tuple(new)
def key_of(m): return hashlib.sha1(pickle.dumps((VERSION, np.round(np.array(m.v), 5).tobytes(), m.f, np.round(np.array([c for u in m.uv for c in u]), 5).tobytes(), m.tint, m.smooth, m.minao, [getattr(m, k, None) for k in ('sunk', 'loose', 'bare', 'soft')]))).hexdigest()
def to_object(m, id, mat):
    os.makedirs(CACHE, exist_ok=True); p = os.path.join(CACHE, key_of(m) + '.pkl'); hit = os.path.exists(p)
    if hit: m.v, m.f, m.uv, m.tint, col = pickle.load(open(p, 'rb')); os.utime(p)
    else: apart(m); cull(m); apart(m)
    used = sorted({i for f in m.f for i in f}); new = {o: k for k, o in enumerate(used)}; V = [tuple(m.v[i]) for i in used]
    me = bpy.data.meshes.new(id); me.from_pydata(V, [], [tuple(new[i] for i in f) for f in m.f]); me.materials.append(mat); assert len(me.polygons) == len(m.f)
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); me.set_sharp_from_angle(angle=math.radians(m.smooth)); uv = me.uv_layers.new(name='UVMap'); uv.data.foreach_set('uv', np.array([c for f in m.uv for c in f], 'f').ravel())
    if not hit: col = bake(me, m); pickle.dump((m.v, m.f, m.uv, m.tint, col), open(p, 'wb'))
    at = me.attributes.new('_BONE', 'FLOAT', 'POINT'); at.data.foreach_set('value', np.zeros(len(V), 'f')); ca = me.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER'); ca.data.foreach_set('color', col.ravel()); me.color_attributes.active_color = ca
    ob = bpy.data.objects.new(id, me); bpy.context.scene.collection.objects.link(ob); return np.array(V), hit
def build(pack):
    t0 = time.time(); bpy.ops.wm.read_factory_settings(use_empty=True); mat = bpy.data.materials.new(SET + '-atlas'); part = {}; mod = importlib.import_module(MODULE.get(pack, 'world_' + pack)); fresh = []
    for id, fn in mod.PACK.items():
        m = fn(); m.name = id; full = m.tris()
        if not getattr(m, 'sunk', False) and not getattr(m, 'loose', False): m.v = [np.array([p[0], p[1], max(0., p[2])]) for p in m.v]
        V, hit = to_object(m, id, mat); body = V[(V[:, 2] < 1.3) & (V[:, 2] > -.02)] if not getattr(m, 'loose', False) else V; body = body if len(body) else V
        e = dict(pack=pack, node=id, rig=None, prop=True, tris=m.tris(), height=round(float(V[:, 2].max()), 2)); i = dict(m.info); e['footprint'] = i.pop('footprint', None) or [round(float(np.ptp(body[:, 0])), 2), round(float(np.ptp(body[:, 1])), 2)]; e['solid'] = i.pop('solid', True); e.update(i); part[id] = e
        if not hit: fresh.append(f'{id} {m.tris()} (made {full})')
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, pack + '.glb'), export_format='GLB', export_attributes=True, export_yup=True, export_animations=False, export_skins=False, export_morph=False, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_materials='EXPORT', export_image_format='NONE', export_cameras=False, export_lights=False)
    man = json.load(open(MAN)) if os.path.exists(MAN) else {}; man = {k: v for k, v in man.items() if v.get('pack') != pack}; man.update(part); man = dict(sorted(man.items(), key=lambda kv: PACKS.index(kv[1]['pack'])))
    with open(MAN, 'w', newline='\n') as fh: fh.write('{\n' + ',\n'.join(f'{json.dumps(k)}: {json.dumps(v)}' for k, v in man.items()) + '\n}\n')
    print('  new: ' + ', '.join(fresh)); print(f'{pack}: {len(part)} models, {sum(v["tris"] for v in part.values())} triangles, {os.path.getsize(os.path.join(OUT, pack + ".glb")) // 1024} KB, {time.time() - t0:.1f} s')
if __name__ == '__main__':
    for p in sys.argv[sys.argv.index('--') + 1:]: build(p)
