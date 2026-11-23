"""Where a held prop sits on each body, as a matrix in its bone's own frame -> data/sockets.json.

    ~/opt/blender/blender -b -P avatar-3d/fal/tools/blender/sockets.py

Same method as avatar-3d/tabard/tools/blender/tb_prop.py "sockets" (read only, not imported): bone frames on this
UAL skeleton are the same in Blender and three.js. Props are modelled long axis +Z, front -Y, origin = grip.
  palm_r     weapon in the right fist, up the prop leaving the thumb side, tilted 40 degrees back up the arm
  palm_l     the bow in the left fist, the same mirrored
  forearm_l  shield on the back of the left forearm, top toward the elbow
Each socket is scaled by body height / 1.8 m, so the goblin holds a goblin-sized sword.
"""
import bpy, os, json, math
from mathutils import Vector, Matrix

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, '..', '..')
res = {}
BODIES = [k for k, b in json.load(open(os.path.join(ROOT, 'data', 'gear.json')))['bodies'].items() if b.get('skeleton', 'biped') == 'biped']   # every finished two-legged body
for body in BODIES:
    if not os.path.exists(os.path.join(ROOT, 'models', 'final', body + '.glb')): continue
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(ROOT, 'models', 'final', body + '.glb'))
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    meshes = [o for o in bpy.data.objects if o.type == 'MESH' and o.name.startswith('Body_')]
    zs = [(o.matrix_world @ v.co).z for o in meshes for v in o.data.vertices]
    k = (max(zs) - min(zs)) / 1.8
    AW = arm.matrix_world; B = arm.data.bones
    hw = lambda n: AW @ B[n].head_local
    def M(loc, x, y, z, s):
        m = Matrix((x, y, z)).transposed().to_4x4()
        for i in range(3):
            for j in range(3): m[i][j] *= s
        m.translation = loc
        return m
    def bone_space(bone, world): return (AW @ B[bone].matrix_local).inverted() @ world
    def mlist(m): return [round(m[r][c], 5) for c in range(4) for r in range(4)]
    out = {'_scale': round(k, 4)}
    tl = math.radians(40)
    for side, sg in (('r', 1), ('l', -1)):
        hand_dir = (hw(f'middle_01_{side}') - hw(f'hand_{side}')).normalized()
        palm = hw(f'hand_{side}') + hand_dir * 0.075 * k + Vector((0, 0, -0.03 * k))
        z = (Vector((0, -1, 0)) * math.cos(tl) + (-hand_dir) * math.sin(tl)).normalized()
        y = (Vector((0, 0, 1)) - z * z.z).normalized(); x = y.cross(z)
        out['palm_' + side] = [{'bone': f'hand_{side}', 'matrix': mlist(bone_space(f'hand_{side}', M(palm, tuple(x), tuple(y), tuple(z), k)))}]
    la, ha = hw('lowerarm_l'), hw('hand_l')
    fa_dir = (ha - la).normalized()
    fore = la.lerp(ha, 0.5) + Vector((0, 0, 0.065 * k))
    out['forearm_l'] = [{'bone': 'lowerarm_l', 'matrix': mlist(bone_space('lowerarm_l', M(fore, (0, 1, 0), (0, 0, -1), tuple(-fa_dir), k)))}]
    res[body] = out
json.dump(res, open(os.path.join(ROOT, 'data', 'sockets.json'), 'w'), indent=1)
print('SOCKETS', {b: v['_scale'] for b, v in res.items()})
