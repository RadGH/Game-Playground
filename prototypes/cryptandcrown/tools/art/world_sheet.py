"""Runs inside Blender: pictures of the finished files (glb packs + world-atlas.png), so they show what the game gets. Jobs come from world_sheets.py.
A job with `cols` is a contact sheet; a job with `cam` is a staged scene (things placed on a painted ground, lamps from the manifest, distance mist)."""
import json, math, os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.normpath(os.path.join(HERE, '../../assets/models')); sys.dont_write_bytecode = True; SET = os.environ.get('ART_SET', 'world')   # act 2: fen
import bpy, numpy as np
from mathutils import Vector
def lin(c): c = [int(c[i:i + 2], 16) for i in (1, 3, 5)] if isinstance(c, str) else c; return tuple(((v / 255) / 12.92 if v / 255 <= .04045 else ((v / 255 + .055) / 1.055) ** 2.4) for v in c)
def material(mist=None, image=None, glow=2.2):
    m = bpy.data.materials.new('m'); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); N = t.nodes.new; L = t.links.new; im = N('ShaderNodeTexImage'); im.image = bpy.data.images.load(image or os.path.join(OUT, SET + '-atlas.png'), check_existing=True); im.image.alpha_mode = 'CHANNEL_PACKED'; c = im.outputs[0]
    bs = N('ShaderNodeBsdfPrincipled'); bs.inputs['Roughness'].default_value = .82; bs.inputs['Specular IOR Level'].default_value = .18
    if not image:
        vc = N('ShaderNodeVertexColor'); vc.layer_name = 'Color'; x = N('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs[0].default_value = 1; L(c, x.inputs[6]); L(vc.outputs[0], x.inputs[7]); L(c, bs.inputs['Emission Color']); g = N('ShaderNodeMath'); g.operation = 'MULTIPLY'; g.inputs[1].default_value = glow; L(im.outputs[1], g.inputs[0]); L(g.outputs[0], bs.inputs['Emission Strength']); c = x.outputs[2]
    L(c, bs.inputs['Base Color']); o = N('ShaderNodeOutputMaterial'); m.use_backface_culling = True
    if mist:
        cd = N('ShaderNodeCameraData'); mr = N('ShaderNodeMapRange'); mr.inputs[1].default_value, mr.inputs[2].default_value, mr.inputs[3].default_value, mr.inputs[4].default_value = mist['near'], mist['far'], 0, mist.get('max', .8); L(cd.outputs[2], mr.inputs[0]); em = N('ShaderNodeEmission'); em.inputs[0].default_value = (*lin(mist['color']), 1); mx = N('ShaderNodeMixShader'); L(mr.outputs[0], mx.inputs[0]); L(bs.outputs[0], mx.inputs[1]); L(em.outputs[0], mx.inputs[2]); L(mx.outputs[0], o.inputs[0])
    else: L(bs.outputs[0], o.inputs[0])
    return m
def main():
    jobs = json.load(open(sys.argv[sys.argv.index('--') + 1])); bpy.ops.wm.read_factory_settings(use_empty=True); man = json.load(open(os.path.join(OUT, f'manifest-{SET}.json'))); src = {}
    for pack in sorted({man[i['id']]['pack'] for j in jobs for i in j['items']}):
        before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=os.path.join(OUT, pack + '.glb'), import_shading='NORMALS')
        for o in set(bpy.data.objects) - before: src[o.name] = o.data; o.hide_render = True; o.location = (0, 0, -500)
    sc = bpy.context.scene; sc.render.engine = 'BLENDER_EEVEE'; sc.view_settings.view_transform = 'Standard'; w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; bg = w.node_tree.nodes['Background']
    for j in jobs:
        made = []; scene = 'cam' in j; sc.eevee.taa_render_samples = 32 if scene else 20; sky = j.get('sky', (120, 140, 176)); bg.inputs[0].default_value = (*lin(sky), 1); bg.inputs[1].default_value = j.get('ambient', .75)
        def add(o): sc.collection.objects.link(o); made.append(o); return o
        for s in j.get('suns', [dict(rot=(48, 0, 38), e=3.6, color=(255, 240, 214), ang=3), dict(rot=(62, 0, -120), e=.7, color=(190, 205, 255), ang=30, shadow=False)]):
            l = bpy.data.lights.new('s', 'SUN'); l.energy = s['e']; l.color = lin(s['color']); l.angle = math.radians(s.get('ang', 3)); l.use_shadow = s.get('shadow', True); o = bpy.data.objects.new('s', l); o.rotation_euler = [math.radians(a) for a in s['rot']]; add(o)
        mat = material(j.get('mist'), glow=j.get('glow', 1.15)); cam = bpy.data.cameras.new('c'); cam.clip_end = 600; co = add(bpy.data.objects.new('c', cam)); sc.camera = co; W, HH = j['width'], j['height']; labels = []
        g = bpy.data.meshes.new('ground'); gz = j.get('groundz', 0)
        if j.get('bank'):                                          # act 2: a shore: land (top) behind the line y = a + b sin(cx) + d sin(ex + f), river bed (low) before it
            x0, y0, x1, y1 = j['rect']; q = j['bank']; a_, b_, c_, d_, e_, f_ = q['sin']; nx, ny = 122, 86; X, Y = np.linspace(x0, x1, nx + 1), np.linspace(y0, y1, ny + 1); t_ = lambda x, y: min(1, max(0, (y - (a_ + b_ * math.sin(c_ * x) + d_ * math.sin(e_ * x + f_)) + 2.2) / 2.4)); g.from_pydata([(x, y, q['low'] + (q['top'] - q['low']) * (t_(x, y) ** 2 * (3 - 2 * t_(x, y)))) for y in Y for x in X], [], [(k * (nx + 1) + i, k * (nx + 1) + i + 1, (k + 1) * (nx + 1) + i + 1, (k + 1) * (nx + 1) + i) for k in range(ny) for i in range(nx)]); uv = g.uv_layers.new(name='UVMap'); uv.data.foreach_set('uv', [c for l in g.loops for c in ((g.vertices[l.vertex_index].co[0] - x0) / (x1 - x0), (g.vertices[l.vertex_index].co[1] - y0) / (y1 - y0))]); g.materials.append(material(j.get('mist'), j['image']))
        elif j.get('image'): x0, y0, x1, y1 = j['rect']; g.from_pydata([(x0, y0, gz), (x1, y0, gz), (x1, y1, gz), (x0, y1, gz)], [], [(0, 1, 2, 3)]); uv = g.uv_layers.new(name='UVMap'); uv.data.foreach_set('uv', [0, 0, 1, 0, 1, 1, 0, 1]); g.materials.append(material(j.get('mist'), j['image']))
        else: g.from_pydata([(-200, -200, gz), (200, -200, gz), (200, 200, gz), (-200, 200, gz)], [], [(0, 1, 2, 3)]); gm = bpy.data.materials.new('g'); gm.use_nodes = True; p = gm.node_tree.nodes['Principled BSDF']; p.inputs['Roughness'].default_value = 1; p.inputs['Specular IOR Level'].default_value = 0; p.inputs['Base Color'].default_value = (*lin(j.get('ground', (96, 92, 78))), 1); g.materials.append(gm)
        if not j.get('noground'): add(bpy.data.objects.new('ground', g))
        for x0, y0, x1, y1, z in j.get('shelves', []):              # act 3: flat high ground behind cliffs, same picture
            h = bpy.data.meshes.new('shelf'); h.from_pydata([(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], [], [(0, 1, 2, 3)]); R = j['rect']; uv = h.uv_layers.new(name='UVMap'); uv.data.foreach_set('uv', [c for x, y in ((x0, y0), (x1, y0), (x1, y1), (x0, y1)) for c in ((x - R[0]) / (R[2] - R[0]), (y - R[1]) / (R[3] - R[1]))]); h.materials.append(material(j.get('mist'), j['image'])); add(bpy.data.objects.new('shelf', h))
        if j.get('water'):                                         # a see-through water surface: dict(z, color, rough, clear)
            q = j['water']; wm = bpy.data.meshes.new('water'); wz = q.get('z', -.25); wm.from_pydata([(-200, -200, wz), (200, -200, wz), (200, 200, wz), (-200, 200, wz)], [], [(0, 1, 2, 3)]); wa = bpy.data.materials.new('water'); wa.use_nodes = True; p = wa.node_tree.nodes['Principled BSDF']; p.inputs['Base Color'].default_value = (*lin(q.get('color', (38, 62, 60))), 1); p.inputs['Roughness'].default_value = q.get('rough', .18); p.inputs['Alpha'].default_value = 1 - q.get('clear', .35); wa.surface_render_method = 'BLENDED'
            if j.get('mist'): t = wa.node_tree; N = t.nodes.new; L = t.links.new; cd = N('ShaderNodeCameraData'); mr = N('ShaderNodeMapRange'); mr.inputs[1].default_value, mr.inputs[2].default_value, mr.inputs[3].default_value, mr.inputs[4].default_value = j['mist']['near'], j['mist']['far'], 0, j['mist'].get('max', .8); L(cd.outputs[2], mr.inputs[0]); em = N('ShaderNodeEmission'); em.inputs[0].default_value = (*lin(j['mist']['color']), 1); mx = N('ShaderNodeMixShader'); L(mr.outputs[0], mx.inputs[0]); L(p.outputs[0], mx.inputs[1]); L(em.outputs[0], mx.inputs[2]); L(mx.outputs[0], t.nodes['Material Output'].inputs[0])
            wm.materials.append(wa); add(bpy.data.objects.new('water', wm))
        memo = {}
        def put(id, x, y, z, turn, k=1, lamp=None):
            if id not in memo: me = src[man[id]['node']].copy(); me.materials.clear(); me.materials.append(mat); memo[id] = me
            o = add(bpy.data.objects.new('x', memo[id])); o.location = (x, y, z); o.rotation_euler = (0, 0, math.radians(turn)); o.scale = (k, k, k); q = man[id].get('light')
            if q and lamp: l = bpy.data.lights.new('p', 'POINT'); l.energy = lamp * q['r'] ** 2; l.color = lin(q['color']); l.shadow_soft_size = .15; l.use_shadow = j.get('lampshadow', True); l.use_custom_distance = True; l.cutoff_distance = q['r'] * 1.6; c, s = math.cos(math.radians(turn)), math.sin(math.radians(turn)); lo = add(bpy.data.objects.new('p', l)); lo.location = (x + c * q['x'] - s * q['y'], y + s * q['x'] + c * q['y'], z + q['z'])
        if scene:
            for it in j['items']: put(it['id'], *it['at'], it.get('z', 0), it.get('turn', 0), it.get('k', 1), j.get('lamps', 3))
            c = j['cam']; cam.type = 'PERSP'; cam.angle = math.radians(c.get('fov', 38)); e, t = Vector(c['eye']), Vector(c['at']); co.location = e; co.rotation_euler = (t - e).to_track_quat('-Z', 'Y').to_euler()
        else:
            cols = j['cols']; cw, ch = j['cell']; pitch = math.radians(j.get('pitch', 40)); rows = math.ceil(len(j['items']) / cols)
            for i, it in enumerate(j['items']): cx, cy = (i % cols - (cols - 1) / 2) * cw, ((rows - 1) / 2 - i // cols) * ch; put(it['id'], cx + it.get('at', (0, 0))[0], cy / math.sin(pitch) + it.get('at', (0, 0))[1], it.get('z', 0), it.get('turn', -28)); labels.append(dict(text=it.get('label', it['id']), x=(i % cols + .5) / cols, y1=(i // cols + 1) / rows))
            cam.type = 'ORTHO'; lift = j.get('lift', .28) * ch; co.rotation_euler = (math.pi / 2 - pitch, 0, 0); f = Vector((0, math.cos(pitch), -math.sin(pitch))); up = Vector((0, math.sin(pitch), math.cos(pitch))); co.location = -f * 120 + up * lift; cam.ortho_scale = max(W, HH) / j['px']
        sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = W, HH, 100; sc.render.image_settings.file_format = 'PNG'; sc.render.filepath = j['out']; bpy.ops.render.render(write_still=True); json.dump(labels, open(j['out'] + '.labels.json', 'w'))
        for o in made: bpy.data.objects.remove(o)
main()
