"""Weapons and shield: models/items/<id>.glb -> models/final/props/<id>.glb, ready to hold.

    ~/opt/blender/blender -b -P avatar-3d/fal/tools/blender/props.py [-- <id> ...]   (no ids = all)

Model space (as Tabard): long axis +Z, front -Y, origin = the attach point (a weapon: the middle of its grip; the
shield: the middle of its back, where the forearm goes). Sizes are for the 1.8 m man; data/sockets.json scales them
per body. The grip is found as a fraction of the height from the bottom end (GRIP below, or `length` + `grip_at`
in a data/gear.json item; grip_at null = a shield).
Low poly (owner 2026-11-23): every prop is collapse-decimated to about `tris` triangles (gear.json, default 500;
UVs and the painted texture survive), and only the colour texture is kept (the page paints with it alone).
"""
import bpy, os, sys, json
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, '..', '..')
SRC, OUT = os.path.join(ROOT, 'models', 'items'), os.path.join(ROOT, 'models', 'final', 'props')
os.makedirs(OUT, exist_ok=True)
#        id       length m  grip (fraction of height from the bottom)
GRIP = {'sword': (0.95, 0.10), 'dagger': (0.42, 0.14), 'axe': (0.75, 0.22), 'mace': (0.72, 0.20),
        'staff': (1.75, 0.45), 'bow': (1.30, 0.50), 'shield': (0.80, None),
        # goblin enemy weapons (sizes for the 1.8 m man too; the goblin's socket scales them down)
        'gob-cleaver': (0.85, 0.16), 'gob-shiv': (0.50, 0.14), 'gob-totem': (1.80, 0.42), 'gob-buckler': (0.75, None)}
GEAR = json.load(open(os.path.join(ROOT, 'data', 'gear.json')))['items']
TRIS = {}
for iid, g in GEAR.items():
    if g.get('kind') == 'held' and 'length' in g: GRIP[iid] = (g['length'], g.get('grip_at'))
    if g.get('kind') == 'held': TRIS[iid] = g.get('tris', 500)
ONLY = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
report = {}
for iid, (length, grip) in GRIP.items():
    if ONLY and iid not in ONLY: continue
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(SRC, iid + '.glb'))
    o = next(x for x in bpy.data.objects if x.type == 'MESH')
    bpy.context.view_layer.objects.active = o; o.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    vs = [v.co for v in o.data.vertices]
    lo = Vector([min(v[i] for v in vs) for i in range(3)]); hi = Vector([max(v[i] for v in vs) for i in range(3)])
    s = length / (hi.z - lo.z)
    if grip is None:   # shield: middle of the back face
        pivot = Vector(((lo.x + hi.x) / 2, hi.y, (lo.z + hi.z) / 2))
    else:              # the middle of the handle's cross-section at the grip height
        zg = lo.z + grip * (hi.z - lo.z)
        band = [v for v in vs if abs(v.z - zg) < 0.03 * (hi.z - lo.z)] or vs
        pivot = Vector((sum(v.x for v in band) / len(band), sum(v.y for v in band) / len(band), zg))
    for v in o.data.vertices: v.co = (v.co - pivot) * s
    o.data.update(); o.data.calc_loop_triangles()
    before = len(o.data.loop_triangles)
    # weld points split along texture seams first: otherwise the cut-down tears the shape into spikes (Test 3)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=0.0005 / s); bpy.ops.object.mode_set(mode='OBJECT')
    want = TRIS.get(iid, 500)
    if want and before > want * 1.1:
        d = o.modifiers.new('dec', 'DECIMATE'); d.ratio = want / before
        bpy.ops.object.modifier_apply(modifier='dec')
    for m in o.data.materials:   # colour texture only
        if not m or not m.use_nodes: continue
        nt = m.node_tree; bsdf = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        if not bsdf: continue
        for name in ('Normal', 'Metallic', 'Roughness'):
            for l in list(bsdf.inputs[name].links): nt.links.remove(l)
        for _ in range(2):
            for n in list(nt.nodes):
                if n.type in ('TEX_IMAGE', 'NORMAL_MAP', 'SEPARATE_COLOR') and not any(x.links for x in n.outputs): nt.nodes.remove(n)
    o.data.calc_loop_triangles()
    report[iid] = {'triangles': len(o.data.loop_triangles), 'before': before, 'length': length}
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, iid + '.glb'), use_selection=True, export_image_format='WEBP', export_image_quality=85)
print('PROPS ' + json.dumps(report))
