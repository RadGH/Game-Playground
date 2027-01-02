"""Checks the packed monsters and townspeople: python foes_check.py (acts 1 and 2), FOES_ACT=3 python foes_check.py (act 3)"""
import json, os, struct, sys
import numpy as np
from pathlib import Path
A = Path(__file__).resolve().parents[2] / 'assets/models'
N = 'foes3' if os.environ.get('FOES_ACT') == '3' else 'foes'; M = json.loads((A / f'manifest-{N}.json').read_text(encoding='utf8')); R = json.loads((A / f'{N}-rigs.json').read_text(encoding='utf8')); bin_ = np.fromfile(A / f'{N}-rigs.bin', np.float32)
raw = (A / f'{N}.glb').read_bytes(); n = struct.unpack('<I', raw[12:16])[0]; g = json.loads(raw[20:20 + n]); B = raw[28 + n:]
ids = M.get('items', M.get('models', M)) if isinstance(M, dict) else M; rigs = R.get('rigs', R); bad = []
CT = {5126: np.float32, 5123: np.uint16, 5121: np.uint8, 5125: np.uint32, 5120: np.int8, 5122: np.int16}; NC = dict(SCALAR=1, VEC2=2, VEC3=3, VEC4=4)
def acc(i):
    a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]; t = np.dtype(CT[a['componentType']]); c = NC[a['type']]; o = v.get('byteOffset', 0) + a.get('byteOffset', 0); st = v.get('byteStride', t.itemsize * c)
    x = np.stack([np.frombuffer(B, t, c, o + k * st) for k in range(a['count'])]) if st != t.itemsize * c else np.frombuffer(B, t, c * a['count'], o).reshape(-1, c)
    return x / np.iinfo(t).max if a.get('normalized') else x
node = {x.get('name'): x for x in g['nodes']}; BIG = {'brute': 6000, 'bone-golem': 6000, 'bell-warden': 14000, 'bear': 6500, 'brass-golem': 9000, 'bound-demon': 9000, 'ferryman': 16000, 'ferrywoman': 6000, 'peddler': 6000, **dict.fromkeys(('spearfisher', 'mudback', 'sedgewitch', 'diver'), 6000), 'leech': 2000, 'midges': 2000, 'icegiant': 11000, 'guardcaptain': 16000, 'king': 16500, 'king-crowned': 16500}; FOLK = set('reeve smith merchant captain keeper sister folk1 folk2 child ferrywoman eelsmith peddler fishfolk1 fishfolk2 innkeeper gravedigger-old furtrader tinsmith mountainfolk1 mountainfolk2'.split())
for i, e in ids.items():
    if not isinstance(e, dict) or 'rig' not in e: continue
    r = rigs[e['rig']]; c = r['clips']; no = node.get(e.get('node', i)); say = lambda t: bad.append(f'{i}: {t}')
    if no is None: say('no shape in the pack'); continue
    if e['tris'] > BIG.get(i, 6700 if N == 'foes3' else 5000): say(f"{e['tris']} triangles")
    need = ['idle', 'talk'] if i in FOLK else ['idle', 'walk', 'attack', 'death'] + {'brute': ['slam'], 'bone-golem': ['slam'], 'bell-warden': ['slam', 'sweep', 'toll', 'roar'], 'skeleton-archer': ['shoot'], 'servant-archer': ['shoot'], 'merc-archer': ['shoot', 'run'], 'merc-guard': ['attack2', 'run'], 'merc-healer': ['cast', 'run'], 'dark-monk': ['cast'], 'bone-priest': ['cast'], 'hound': ['run'], 'rat': ['run'], 'wraith': ['run'], 'servant': ['run'], **dict.fromkeys(('drowned', 'drowned-b', 'drowned-c'), ['attack2', 'rise']), 'leech': ['attack2', 'run'], 'toad': ['attack2', 'run', 'leap'], 'wisp': ['cast', 'run', 'blink'], 'midges': ['attack2', 'run'], 'spearfisher': ['shoot', 'run'], 'mudback': ['attack2', 'slam'], 'sedgewitch': ['cast', 'cast2'], 'diver': ['attack2'], 'ferryman': ['attack2', 'sweep', 'slam', 'anchor', 'flood', 'toll', 'roar', 'wake', 'hit'], **dict.fromkeys(('icebound', 'icebound-b', 'icebound-c'), ['attack2', 'rise']), 'pikeman': ['attack2'], 'frostarcher': ['shoot'], 'icehound': ['run'], 'bannerman': ['call'], 'houseservant': ['throw'], 'royalguard': ['bash', 'charge'], 'frostwitch': ['cast', 'cast2'], 'icegiant': ['slam', 'throw'], 'snowcrow': ['run'], 'guardcaptain': ['sweep', 'slam', 'charge', 'roar', 'wake'], **dict.fromkeys(('king', 'king-crowned'), ['attack2', 'sweep', 'slam', 'leap', 'roar', 'seated', 'point', 'wake', 'crowned', 'kneel'])}.get(i, [])
    [say('no clip ' + k) for k in need if k not in c]; nb = len(r['bones']); off = r['offset']; T = off // 4 if off % 4 == 0 and R.get('bytes') else off
    pr = g['meshes'][no['mesh']]['primitives']; P = np.concatenate([acc(p['attributes']['POSITION']) for p in pr]); b = [np.concatenate([acc(p['attributes'][k]) for p in pr]).ravel() for k in ('_BONE', '_BONEB', '_MIX')]
    if max(b[0].max(), b[1].max()) >= nb or min(b[0].min(), b[1].min()) < 0: say('bone number out of range')
    for k, q in c.items():
        strike = k in ('attack', 'attack2', 'shoot', 'cast', 'slam', 'sweep', 'toll', 'anchor', 'flood', 'cast2', 'throw', 'bash', 'call', 'point', 'crowned')
        if not (0 if strike else -1) <= q.get('hit', -1) < q['frames']: say(f'{k} hit frame outside the move')
        if k in ('walk', 'run') and not q.get('stride'): say(k + ' has no stride')
    def at(f):
        W = bin_[T + f * nb * 12: T + (f + 1) * nb * 12].reshape(nb, 3, 4); h = np.c_[P, np.ones(len(P))]; f1 = lambda w: np.einsum('nij,nj->ni', W[w.astype(int)], h); return f1(b[0]) * (1 - b[2][:, None]) + f1(b[1]) * b[2][:, None]
    s = at(c['idle']['start']); H = np.ptp(s, 0); up = 1
    if 'death' in c: d = at(c['death']['start'] + c['death']['frames'] - 1); q = np.ptp(d, 0)[up] / H[up]; lo = d[:, up].min(); print(f"{i:16s} {e['tris']:6d} triangles  dead {q:4.0%} of standing height, lowest {lo:+.2f} m   " + ' '.join(k + (f"({v['hit']})" if v.get('hit', -1) >= 0 else '') for k, v in c.items()))
    else: print(f"{i:16s} {e['tris']:6d} triangles  {' '.join(c)}")
    for k, q in c.items():
        for f in (0, q['frames'] // 2, q['frames'] - 1):
            x = at(q['start'] + f)
            if not np.isfinite(x).all() or np.abs(x).max() > 3.2 * max(H): say(f'{k} frame {f}: a point far away')
print('\n'.join(bad) or 'all good'); sys.exit(bool(bad))
