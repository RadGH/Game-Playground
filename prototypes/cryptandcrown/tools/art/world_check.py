"""Checks the finished world packs (the glb files the game loads).   python tools/art/world_check.py [pack ...]
Looks for: two faces in one plane that overlap (they flicker), things that float or sink, kit pieces that do not reach their neighbours, sizes over budget, and manifest lines that point to nothing."""
import json, math, os, struct, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); MODELS = os.path.normpath(os.path.join(HERE, '../../assets/models')); SET = os.environ.get('ART_SET', 'world')   # act 2: fen
def load(pack):
    """node name -> triangles (n, 3, 3) in metres, z up"""
    b = open(os.path.join(MODELS, pack + '.glb'), 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; J = json.loads(b[20:20 + n]); B = b[28 + n:]; kind = {5121: 'u1', 5123: '<u2', 5125: '<u4', 5126: '<f4'}; out = {}
    def acc(i): a = J['accessors'][i]; v = J['bufferViews'][a['bufferView']]; c = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]; return np.frombuffer(B, kind[a['componentType']], a['count'] * c, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, c)
    for nd in J['nodes']:
        if 'mesh' not in nd: continue
        T = [acc(p['attributes']['POSITION'])[acc(p['indices'])[:, 0]] for p in J['meshes'][nd['mesh']]['primitives']]; P = np.concatenate(T).astype(float); out[nd['name']] = np.stack([P[:, 0], -P[:, 2], P[:, 1]], 1).reshape(-1, 3, 3)
    return out
def clip(a, b):
    """Area two triangles (2D, both anticlockwise) have in common."""
    P = list(a)
    for i in range(3):
        p, q = b[i], b[(i + 1) % 3]; e = q - p; S = [e[0] * (x[1] - p[1]) - e[1] * (x[0] - p[0]) for x in P]; N = []
        for j in range(len(P)):
            k = (j + 1) % len(P)
            if S[j] >= 0: N.append(P[j])
            if (S[j] > 0 and S[k] < 0) or (S[j] < 0 and S[k] > 0): N.append(P[j] + (P[k] - P[j]) * S[j] / (S[j] - S[k]))
        P = N
        if len(P) < 3: return 0.
    P = np.array(P); return abs(np.sum(P[:, 0] * np.roll(P[:, 1], -1) - P[:, 1] * np.roll(P[:, 0], -1))) / 2
def flicker(T, near=.0012, index=False):
    """Pairs of faces that look the same way, lie in one plane and overlap."""
    n = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); L = np.linalg.norm(n, axis=1); ok = L > 1e-7; at = np.nonzero(ok)[0]; T, n, L = T[ok], n[ok], L[ok]; n = n / L[:, None]; c = T.mean(1); r = np.linalg.norm(T - c[:, None], axis=2).max(1); bad = []
    for i in range(len(T)):
        d = np.abs((c[i + 1:] - c[i]) @ n[i]); j = np.nonzero((n[i + 1:] @ n[i] > .9996) & (d < near) & (np.linalg.norm(c[i + 1:] - c[i], axis=1) < r[i] + r[i + 1:]))[0] + i + 1
        for k in j:
            x = T[i, 1] - T[i, 0]; x /= np.linalg.norm(x); y = np.cross(n[i], x); F = np.stack([x, y], 1); a = clip((T[i] - c[i]) @ F, (T[k] - c[i]) @ F)
            if a > 4e-4: bad.append((at[i], at[k]) if index else (a, c[k]))
    return bad
BUDGET = {'tree': 1150, 'house': 3600, 'wall': 700, 'grave-': 450} if SET == 'world' else {'willow': 1800, 'alder': 1800, 'dead-tree': 1800, 'house': 6000, 'wall': 900, 'reeds': 250, 'bulrush': 250, 'tuft': 120, 'fern': 120, 'lily': 120} if SET == 'fen' else {'pine': 1800, '-house': 6000, 'gatehouse': 7500, 'wall': 900, 'cliff': 900, 'tuft': 120, 'bush': 520, 'bit': 130}
def main():
    man = json.load(open(os.path.join(MODELS, f'manifest-{SET}.json'))); packs = sys.argv[1:] or sorted({v['pack'] for v in man.values()}); say = []
    for p in packs:
        M = load(p)
        for id, e in ((k, v) for k, v in man.items() if v['pack'] == p):
            if id not in M: say.append(f'{id}: not in {p}.glb'); continue
            T = M[id]; lo, hi = T.reshape(-1, 3).min(0), T.reshape(-1, 3).max(0); f = flicker(T)
            if f: w = max(f, key=lambda q: q[0]); say.append(f'{id}: {len(f)} overlapping faces in one plane, biggest {w[0] * 1e4:.0f} cm2 near ({w[1][0]:.2f}, {w[1][1]:.2f}, {w[1][2]:.2f})')
            if lo[2] > .03 and not e.get('hang') and '-bit-' not in id: say.append(f'{id}: starts at z = {lo[2]:.2f}')
            for k in ('low', 'open', 'on', 'breaks'):
                if k in e and e[k] not in man: say.append(f'{id}: {k} -> {e[k]} does not exist')
            for b in e.get('bits', []):
                if b not in man: say.append(f'{id}: bit {b} does not exist')
            c = e.get('cell')
            if c and c['on'] == 'edge' and id.startswith(('crypt-wall', 'sluice-wall', 'hall-wall')) and (abs(lo[0] + 1) > .03 and abs(lo[0] + 1) > .4 or hi[0] < .97): say.append(f'{id}: does not fill its 2 m ({lo[0]:.2f} .. {hi[0]:.2f})')
            fx, fy = e['footprint']
            if not e.get('blocks') and e['solid'] and (fx > hi[0] - lo[0] + .5 or fy > hi[1] - lo[1] + .5): say.append(f'{id}: footprint {fx} x {fy} is bigger than the model {hi[0] - lo[0]:.1f} x {hi[1] - lo[1]:.1f}')
            for k, b in BUDGET.items():
                if k in id and e['tris'] > b: say.append(f'{id}: {e["tris"]} triangles, budget {b}')
        # pieces that meet: the outline at the joint must be the same on every straight piece
        for group, x in ((('moor-cliff', 'moor-cliff-slope'), 2.0), (('crypt-wall', 'crypt-wall-b', 'crypt-wall-c', 'crypt-wall-torch', 'crypt-wall-window', 'crypt-wall-niche'), 1.0), (('moor-wall', 'moor-wall-end', 'moor-wall-corner'), None), (('sluice-wall', 'sluice-wall-b', 'sluice-wall-c', 'sluice-wall-torch', 'sluice-wall-window', 'sluice-wall-niche'), 1.0), (('fen-boardwalk', 'fen-boardwalk-broken', 'fen-bridge'), None), (('reed-boardwalk-square',), 2.0), (('hall-wall', 'hall-wall-b', 'hall-wall-c', 'hall-wall-torch', 'hall-wall-window', 'hall-wall-niche', 'hall-wall-banner', 'hall-wall-hearth', 'hall-wall-shield', 'hall-wall-cracked'), 1.0), (('snow-cliff', 'snow-cliff-b', 'snow-cliff-end', 'snow-cliff-stairs'), 2.0), (('snow-wall', 'snow-wall-b', 'snow-wall-end'), 2.0), (('hearth-fence',), None)):
            got = [(g, M[g].reshape(-1, 3)) for g in group if g in M]
            if x and got:
                E = [(g, {tuple(np.round(v[1:], 2)) for v in P if abs(v[0] - x) < .03}) for g, P in got]
                for g, s in E[1:]:
                    h = max((v[1] for v in s), default=0); h0 = max((v[1] for v in E[0][1]), default=0)
                    if abs(h - h0) > .06: say.append(f'{g}: its end is {h:.2f} m high, {E[0][0]} is {h0:.2f}')
    print('\n'.join(say) or 'world packs: all fine'); print(f'{len(say)} remarks')
if __name__ == '__main__': main()
