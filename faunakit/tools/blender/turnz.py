# Turn every mesh in a GLB about the up axis (Blender Z) by an angle in degrees: blender -b -Y -P turnz.py -- <in.glb> <out.glb> <deg>
import bpy, sys, math
from mathutils import Matrix
a = sys.argv[sys.argv.index('--') + 1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=a[0])
for o in bpy.data.objects:
    if o.type == 'MESH':
        bpy.context.view_layer.objects.active = o; o.select_set(True)
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        o.data.transform(Matrix.Rotation(math.radians(float(a[2])), 4, 'Z'))
bpy.ops.export_scene.gltf(filepath=a[1], export_format='GLB')
print('TURNED')
