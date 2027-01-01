"""Makes the small copies the page downloads (assets/slim/) from the full ones (assets/models/). python tools/slim.py

Meshes: 16 bit positions and texture places, 8 bit normals, colours and bones, each value stored as the step from the one
before, sorted by byte, zipped. Poses: 16 bit, as steps from frame to frame. Atlases: webp. js/render/slim.js reads them back.
Only what changed is made again (assets/slim/from.json remembers the sources)."""
import gzip, hashlib, json, os, struct, sys
import numpy as np
from PIL import Image
A = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets'); SRC, OUT = os.path.join(A, 'models'), os.path.join(A, 'slim'); VERSION = 2
CT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}; NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}

def glb(path):
    b = open(path, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); o = 20 + n + 8
    def acc(i):
        a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; t = np.dtype(CT[a['componentType']]); c = NC[a['type']]; s = o + v.get('byteOffset', 0) + a.get('byteOffset', 0); st = v.get('byteStride', 0)
        if st and st != t.itemsize * c: r = np.ndarray((a['count'], c), t, b, s, (st, t.itemsize)).copy()
        else: r = np.frombuffer(b, t, a['count'] * c, s).reshape(-1, c).copy()
        if a.get('normalized') and t != np.float32: r = r.astype(np.float32) / np.iinfo(t).max
        return r
    for q in j['nodes']:
        if 'mesh' not in q: continue
        P = j['meshes'][q['mesh']]['primitives']; assert len(P) == 1, q['name']; yield q.get('extras', {}).get('name', q['name']), {k: acc(i) for k, i in P[0]['attributes'].items()}, acc(P[0]['indices'])[:, 0] if 'indices' in P[0] else None

steps = lambda a: np.diff(a.astype(np.int64), prepend=0).astype(np.uint16)            # wraps round at 65536 on purpose
split = lambda w: (w & 255).astype(np.uint8).tobytes() + (w >> 8).astype(np.uint8).tobytes()
def quant(a):   # columns to 0..65535 each
    lo = a.min(0); k = np.maximum((a.max(0) - lo) / 65535, 1e-12); return np.rint((a - lo) / k).astype(np.uint16), lo, k

def meshes(src, out):
    head, words, small = [], [], []
    for name, at, idx in glb(src):
        p, n = at['POSITION'], len(at['POSITION']); assert n < 65536, name; idx = np.arange(n) if idx is None else idx; m = {'name': name, 'n': n, 'i': len(idx)}
        q, lo, k = quant(p); m['p'] = [*map(float, lo), *map(float, k)]; u, lo, k = quant(at['TEXCOORD_0'] if 'TEXCOORD_0' in at else np.zeros((n, 2), np.float32)); m['u'] = [*map(float, lo), *map(float, k)]
        words += [steps(q[:, i]) for i in range(3)] + [steps(u[:, i]) for i in range(2)] + [steps(idx)]
        small += [np.rint(at['NORMAL'][:, i] * 127).astype(np.int8).view(np.uint8) for i in range(3)]; c = at.get('COLOR_0')
        if c is not None: m['c'] = c.shape[1]; c = np.rint(c * 255).clip(0, 255).astype(np.uint8); small += [c[:, i] for i in range(c.shape[1])]
        for a, key, mul in [('_BONE', 'b', 1), ('_BONEB', 'd', 1), ('_MIX', 'm', 255)]:
            if a in at: m[key] = 1; v = np.rint(at[a][:, 0] * mul); assert v.min() >= 0 and v.max() < 256, (name, a); small.append(v.astype(np.uint8))
        head.append(m)
    w = np.concatenate(words); write(out, {'meshes': head, 'words': len(w)}, split(w) + np.concatenate(small).tobytes())

def poses(src, rigs, out):
    f = np.fromfile(src, np.float32); head, parts = [], []
    for k, r in json.load(open(rigs)).items():
        nb = len(r['bones']); a = f[r['offset']:r['offset'] + r['frames'] * nb * 12].reshape(r['frames'], nb, 12); q = np.maximum(np.abs(a).max((0, 1)) / 32767, 1 / 4096)   # a quarter of a millimetre is enough
        v = np.rint(a / q).astype(np.int64); v = np.rint(a / q).astype(np.int64)
        d = np.diff(v, axis=0, prepend=0).astype(np.uint16); head.append({'o': r['offset'], 'f': r['frames'], 'b': nb, 'k': [float(x) for x in q]}); parts.append(d.transpose(1, 2, 0).reshape(-1))   # one value through time after the other
    w = np.concatenate(parts); write(out, {'rigs': head, 'floats': len(f), 'words': len(w)}, split(w))

def write(out, head, body):
    h = json.dumps(head, separators=(',', ':')).encode(); raw = struct.pack('<I', len(h)) + h + body; open(out, 'wb').write(gzip.compress(raw, 9, mtime=0))

def atlas(src, out): im = Image.open(src); im = im.convert('RGB') if im.mode != 'RGBA' or im.getextrema()[3][0] == 255 else im; im.save(out, quality=88, method=6, exact=True)   # exact: the alpha is a mark (glow, paint), the colour under it counts

if __name__ == '__main__':
    fj = os.path.join(OUT, 'from.json'); old = json.load(open(fj)) if os.path.exists(fj) else {}; now, want, a0, b0 = {}, set(), 0, 0
    for root, _, files in os.walk(SRC):
        for f in sorted(files):
            p = os.path.join(root, f); rel = os.path.relpath(p, SRC).replace('\\', '/'); s, e = os.path.splitext(rel); o = s + {'.glb': '.mesh.bin', '.bin': '.pose.bin', '.png': '.webp'}.get(e, '')
            if e not in ('.glb', '.bin', '.png'): continue
            h = hashlib.sha1(open(p, 'rb').read() + (open(p[:-4] + '.json', 'rb').read() if e == '.bin' else b'') + bytes([VERSION])).hexdigest()[:10]; now[rel] = h; t = os.path.join(OUT, o); want.add(os.path.normpath(t)); os.makedirs(os.path.dirname(t), exist_ok=True)
            if old.get(rel) != h or not os.path.exists(t): {'.glb': meshes, '.png': atlas}[e](p, t) if e != '.bin' else poses(p, p[:-4] + '.json', t); print(o, os.path.getsize(p) // 1024, '->', os.path.getsize(t) // 1024, 'KB')
            a0 += os.path.getsize(p); b0 += os.path.getsize(t)
    for root, _, files in os.walk(OUT):
        for f in files:
            if os.path.normpath(os.path.join(root, f)) not in want and f != 'from.json': os.remove(os.path.join(root, f))
    json.dump(now, open(fj, 'w', newline='\n'), indent=1); print('%.1f MB -> %.1f MB' % (a0 / 1e6, b0 / 1e6))
