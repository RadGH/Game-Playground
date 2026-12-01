# CC0 camel basemesh → upright (front = -Y, up = +Z, feet on Z = 0), real size, one smoothing pass
import bpy, sys
from mathutils import Matrix
argv = sys.argv[sys.argv.index('--') + 1:]
src, out, height = argv[0], argv[1], float(argv[2])
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
o = [x for x in bpy.data.objects if x.type == 'MESH'][0]
bpy.context.view_layer.objects.active = o; o.select_set(True)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
P = [v.co for v in o.data.vertices]
xs, ys, zs = [p.x for p in P], [p.y for p in P], [p.z for p in P]
print('BOX', min(xs), max(xs), min(ys), max(ys), min(zs), max(zs))
# the long axis: Y or X?
if max(xs) - min(xs) > max(ys) - min(ys): o.data.transform(Matrix.Rotation(1.5708, 4, 'Z'))
P = [v.co for v in o.data.vertices]; ymin = min(p.y for p in P); ymax = max(p.y for p in P); L = ymax - ymin
# the head is the highest thing at one end: front = -Y
zf = max([p.z for p in P if p.y < ymin + 0.15 * L]); zb = max([p.z for p in P if p.y > ymax - 0.15 * L])
if zb > zf: o.data.transform(Matrix.Rotation(3.14159265, 4, 'Z'))
P = [v.co for v in o.data.vertices]
z0 = min(p.z for p in P); mx = (min(p.x for p in P) + max(p.x for p in P)) / 2; my = (min(p.y for p in P) + max(p.y for p in P)) / 2
o.data.transform(Matrix.Translation((-mx, -my, -z0)))
H = max(v.co.z for v in o.data.vertices); s = height / H
o.data.transform(Matrix.Scale(s, 4))
m = o.modifiers.new('sub', 'SUBSURF'); m.levels = 1; m.render_levels = 1
bpy.ops.object.modifier_apply(modifier='sub')
bpy.ops.object.shade_smooth()
print('PREP tris', sum(len(p.vertices) - 2 for p in o.data.polygons), 'L', round(L * s, 3), 'H', height)
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=True)
