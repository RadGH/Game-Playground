"""Writes what the game loads: assets/models/heroes.glb and manifest-heroes.json, from the finished pieces in cache/ (make.py).

  python tools/art/pack_heroes.py
"""
import json, os, struct, sys
import numpy as np
sys.dont_write_bytecode = True
import make as M, cast, faces
OUT = os.path.normpath(os.path.join(M.HERE, '../../assets/models'))

def glb(path, meshes):
    """A plain .glb: one node per mesh; POSITION, NORMAL, TEXCOORD_0, COLOR_0 and the bones _BONE, _BONEB, _MIX (one number per point each)."""
    bins, views, acc, ms, nodes, off = [], [], [], [], [], 0
    def add(a, typ, ct, target, norm_=False, mm=False):
        nonlocal off
        b = a.tobytes(); pad = -len(b) % 4; bins.append(b + b'\0' * pad); views.append(dict(buffer=0, byteOffset=off, byteLength=len(b), target=target)); off += len(b) + pad; e = dict(bufferView=len(views) - 1, componentType=ct, count=len(a) if typ != 'SCALAR' else a.size, type=typ)
        if norm_: e['normalized'] = True
        if mm: e.update(min=[float(x) for x in a.min(0)], max=[float(x) for x in a.max(0)])
        acc.append(e); return len(acc) - 1
    for name, a in meshes.items():
        p = a['p']; P = np.stack([p[:, 0], p[:, 2], -p[:, 1]], 1).astype('<f4'); n = a['n']; N = np.round(np.stack([n[:, 0], n[:, 2], -n[:, 1]], 1), 3).astype('<f4'); uv = a['uv'].copy(); uv[:, 1] = 1 - uv[:, 1]; c = np.concatenate([np.clip(a['c'], 0, 1), np.ones((len(p), 1))], 1); w = a['w']
        at = dict(POSITION=add(P, 'VEC3', 5126, 34962, mm=True), NORMAL=add(N, 'VEC3', 5126, 34962), TEXCOORD_0=add(uv.astype('<f4'), 'VEC2', 5126, 34962), COLOR_0=add((c * 255 + .5).astype('u1'), 'VEC4', 5121, 34962, True), _BONE=add(w[:, 0].astype('<f4'), 'SCALAR', 5126, 34962), _BONEB=add(w[:, 1].astype('<f4'), 'SCALAR', 5126, 34962), _MIX=add(np.round(w[:, 2], 3).astype('<f4'), 'SCALAR', 5126, 34962))
        t = a['t'].ravel(); big = len(p) > 65535; ix = add(t.astype('<u4' if big else '<u2'), 'SCALAR', 5125 if big else 5123, 34963); ms.append(dict(name=name, primitives=[dict(attributes=at, indices=ix, material=0)])); nodes.append(dict(name=name, mesh=len(ms) - 1))
    js = json.dumps(dict(asset=dict(version='2.0', generator='Crypt and Crown tools/art'), scene=0, scenes=[dict(nodes=list(range(len(nodes))))], nodes=nodes, meshes=ms, materials=[dict(name='heroes', pbrMetallicRoughness=dict(metallicFactor=0, roughnessFactor=.85))], accessors=acc, bufferViews=views, buffers=[dict(byteLength=off)]), separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4); B = b''.join(bins)
    with open(path, 'wb') as f: f.write(struct.pack('<4sII', b'glTF', 2, 12 + 8 + len(js) + 8 + len(B)) + struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(B), b'BIN\0') + B)
def main():
    me, man = {}, {}; base = dict(pack='heroes', rig='champion')
    def entry(id, node): a = M.load(node); me[node] = a; return dict(base, node=node, tris=len(a['t']), height=round(float(a['p'][:, 2].max()), 2))
    for id, g in cast.GEAR.items():
        if g['fit']: e = entry(id, f'{id}-w'); m = entry(id, f'{id}-m'); e['fit'] = dict(w=f'{id}-w', m=f'{id}-m'); e['tris'] = max(e['tris'], m['tris'])
        else: e = entry(id, id)
        e.update(slot=g['slot'], hides=g['hides'], name=g['name'])
        for k, v in (('class', g['cls']), ('twoHanded', g['two']), ('tier', g['tier']), ('attack', g['clip'])):
            if v: e[k] = v
        man[id] = e
    for c, h in cast.HEROES.items():
        body = {}
        for p in M.parts_of(c): id = f'{c}-{p}'; man[id] = dict(entry(id, id), part=p); body[p] = id
        man[c] = dict(base, hero=True, name=h['name'], body=h['body'], scale=h.get('scale', 1), rig=h.get('rig', 'champion'), parts=body, wears=h['wears'])
    glb(os.path.join(OUT, 'heroes.glb'), me)
    with open(os.path.join(OUT, 'manifest-heroes.json'), 'w', newline='\n') as f: f.write('{\n' + ',\n'.join(f'{json.dumps(k)}: {json.dumps(v)}' for k, v in man.items()) + '\n}\n')
    print(f'heroes.glb: {len(me)} meshes, {os.path.getsize(os.path.join(OUT, "heroes.glb")) // 1024} KB'); import merge; merge.main()
if __name__ == '__main__': main()
