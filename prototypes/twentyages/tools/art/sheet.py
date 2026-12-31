"""Runs inside Blender: draws a contact sheet from the finished files (the .glb packs, atlas.png, rigs.bin), so it shows what the game gets.

  blender --background --python tools/art/sheet.py -- job.json
job: { out, width, height, px (pixels per metre), pitch, cols, cell: [w, h] in metres on screen, items: [{ id, clip, frame, turn, team }] , ground }
Also writes <out>.labels.json with where each model stands in the picture; label.py adds the names.
"""
import json, math, os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.normpath(os.path.join(HERE, '../../assets/models')); sys.dont_write_bytecode = True
import bpy, numpy as np
from mathutils import Matrix, Vector

def material(team, tint=(1, 1, 1)):
    m = bpy.data.materials.new('m'); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); N = t.nodes.new; L = t.links.new
    im = N('ShaderNodeTexImage'); im.image = bpy.data.images.load(os.path.join(OUT, 'atlas.png'), check_existing=True); im.image.alpha_mode = 'CHANNEL_PACKED'
    vc = N('ShaderNodeVertexColor'); vc.layer_name = 'Color'
    def mul(a, b, fac=None):
        x = N('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs[0].default_value = 1
        if fac: L(fac, x.inputs[0])
        L(a, x.inputs[6])
        if isinstance(b, tuple): x.inputs[7].default_value = (*b, 1)
        else: L(b, x.inputs[7])
        return x.outputs[2]
    c = mul(mul(mul(im.outputs[0], team, im.outputs[1]), vc.outputs[0]), tint)
    bs = N('ShaderNodeBsdfPrincipled'); bs.inputs['Roughness'].default_value = .85; bs.inputs['Specular IOR Level'].default_value = .12; L(c, bs.inputs['Base Color']); L(c, bs.inputs['Emission Color']); bs.inputs['Emission Strength'].default_value = .07
    o = N('ShaderNodeOutputMaterial'); L(bs.outputs[0], o.inputs[0]); m.use_backface_culling = True; return m

def lin(c): return tuple(((v / 255) / 12.92 if v / 255 <= .04045 else ((v / 255 + .055) / 1.055) ** 2.4) for v in c)
TEAMS = {k: lin(v) for k, v in dict(blue=(46, 104, 214), red=(206, 44, 38), green=(58, 160, 62), purple=(130, 66, 196), orange=(236, 128, 28), teal=(28, 170, 168), yellow=(240, 200, 44), grey=(120, 60, 52)).items()}

def main():
    jobs = json.load(open(sys.argv[sys.argv.index('--') + 1])); bpy.ops.wm.read_factory_settings(use_empty=True)
    man = json.load(open(os.path.join(OUT, 'manifest.json'))); rigs = json.load(open(os.path.join(OUT, 'rigs.json'))); data = np.fromfile(os.path.join(OUT, 'rigs.bin'), '<f4')
    src = {}
    for pack in {man[man[i['id']].get('same', i['id'])]['pack'] for j in jobs for i in j['items']}:
        before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=os.path.join(OUT, pack + '.glb'), import_shading='NORMALS')
        for o in set(bpy.data.objects) - before: src[o.name] = o; o.hide_render = True; o.location = (0, 0, -500)
    sc = bpy.context.scene; sc.render.engine = 'BLENDER_EEVEE'; sc.eevee.taa_render_samples = 24; sc.view_settings.view_transform = 'Standard'
    try: sc.eevee.use_raytracing = False
    except Exception: pass
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.50, .62, .82, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .62
    for rot, e, col, ang in (((48, 0, 38), 3.7, (1, .93, .80), 3), ((62, 0, -120), .7, (.65, .78, 1), 30)):
        l = bpy.data.lights.new('s', 'SUN'); l.energy = e; l.color = col; l.angle = math.radians(ang); o = bpy.data.objects.new('s', l); o.rotation_euler = [math.radians(a) for a in rot]; sc.collection.objects.link(o); l.use_shadow = e > 1
    cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.clip_end = 500; co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co
    g = bpy.data.meshes.new('ground'); g.from_pydata([(-200, -200, 0), (200, -200, 0), (200, 200, 0), (-200, 200, 0)], [], [(0, 1, 2, 3)]); go = bpy.data.objects.new('ground', g); sc.collection.objects.link(go)
    gm = bpy.data.materials.new('g'); gm.use_nodes = True; gm.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 1; gm.node_tree.nodes['Principled BSDF'].inputs['Specular IOR Level'].default_value = 0; g.materials.append(gm)
    mats = {}
    for j in jobs:
        made = []; cols = j['cols']; cw, ch = j['cell']; pitch = math.radians(j.get('pitch', 42)); rows = math.ceil(len(j['items']) / cols)
        gm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*lin(j.get('ground', (112, 140, 74))), 1); labels = []
        W, HH = j.get('width') or round(cw * cols * j['px']), j.get('height') or round(ch * rows * j['px'])
        for i, it in enumerate(j['items']):
            e = man[it['id']]; b = man[e['same']] if 'same' in e else e; s = src[b['node']]; me = s.data.copy(); nv = len(me.vertices); co3 = np.zeros(nv * 3, 'f'); me.vertices.foreach_get('co', co3); P = co3.reshape(-1, 3)
            if b['rig'] and it.get('clip'):
                r = rigs[b['rig']]; c = r['clips'][it['clip']]; f = it.get('frame', 'hit'); f = c['hit'] if f == 'hit' and c['hit'] >= 0 else c['frames'] - 1 if f == 'last' else 0 if f == 'hit' else f
                nb = len(r['bones']); at = r['offset'] + (c['start'] + f) * nb * 12; M = data[at:at + nb * 12].reshape(nb, 3, 4).astype(float)
                bone = np.zeros(nv, 'f'); me.attributes['_BONE'].data.foreach_get('value', bone); M = M[bone.astype(int)]
                G = np.stack([P[:, 0], P[:, 2], -P[:, 1], np.ones(nv)], 1); Q = np.einsum('nij,nj->ni', M, G); P = np.stack([Q[:, 0], -Q[:, 2], Q[:, 1]], 1)
                nn = np.zeros(len(me.loops) * 3, 'f'); me.corner_normals.foreach_get('vector', nn); nn = nn.reshape(-1, 3); vi = np.zeros(len(me.loops), 'i'); me.loops.foreach_get('vertex_index', vi)
                g3 = np.stack([nn[:, 0], nn[:, 2], -nn[:, 1]], 1); q3 = np.einsum('nij,nj->ni', M[vi][:, :, :3], g3); q3 = np.stack([q3[:, 0], -q3[:, 2], q3[:, 1]], 1); q3 /= np.maximum(np.linalg.norm(q3, axis=1, keepdims=True), 1e-6)
                me.vertices.foreach_set('co', P.astype('f').ravel()); me.update(); me.normals_split_custom_set(q3.tolist())
            key = (it.get('team', 'blue'), tuple(e.get('tint', (1, 1, 1))))
            if key not in mats: mats[key] = material(TEAMS[key[0]], key[1])
            me.materials.clear(); me.materials.append(mats[key]); o = bpy.data.objects.new('x', me); sc.collection.objects.link(o); made.append(o)
            cx, cy = (i % cols - (cols - 1) / 2) * cw, ((rows - 1) / 2 - i // cols) * ch; dx, dy = it.get('at', (0, 0)); k = e.get('scale', 1)
            o.location = (cx + dx, cy / math.sin(pitch) + dy, 0); o.rotation_euler = (0, 0, math.radians(it.get('turn', -28))); o.scale = (k, k, k)
            labels.append(dict(text=it.get('label', it['id'].replace('-', ' ').capitalize()), x=(i % cols + .5) / cols, y=(i // cols) / rows, y1=(i // cols + 1) / rows))
        lift = j.get('lift', .30) * ch                              # models stand low in their cell
        co.rotation_euler = (math.pi / 2 - pitch, 0, 0); f = Vector((0, math.cos(pitch), -math.sin(pitch))); up = Vector((0, math.sin(pitch), math.cos(pitch))); co.location = -f * 120 + up * lift
        cam.ortho_scale = max(W, HH) / j['px']; sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = W, HH, 100; sc.render.image_settings.file_format = 'PNG'; sc.render.filepath = j['out']; bpy.ops.render.render(write_still=True)
        json.dump(dict(labels=labels, title=j.get('title')), open(j['out'] + '.labels.json', 'w'))
        for o in made: bpy.data.objects.remove(o)
main()
