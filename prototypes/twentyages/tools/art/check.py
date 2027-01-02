"""Checks the finished files: python tools/art/check.py   (plain Python, no Blender). Ends with an error code if anything fails."""
import json, math, os, struct, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.normpath(os.path.join(HERE, '../..')); OUT = os.path.join(ROOT, 'assets', 'models'); sys.path.insert(0, HERE)
import registry
bad, notes = [], []
def ok(c, msg):
    if not c: bad.append(msg)
    return c

def load(path):
    b = open(path, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); bin_ = b[28 + n:]
    T = {5120: 'i1', 5121: 'u1', 5122: '<i2', 5123: '<u2', 5125: '<u4', 5126: '<f4'}; K = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
    def acc(i):
        a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; k = K[a['type']]; d = np.dtype(T[a['componentType']]); o = v.get('byteOffset', 0) + a.get('byteOffset', 0); st = v.get('byteStride')
        if st and st != d.itemsize * k: return np.stack([np.frombuffer(bin_, d, k, o + r * st) for r in range(a['count'])]).squeeze()
        x = np.frombuffer(bin_, d, a['count'] * k, o); return x.reshape(-1, k) if k > 1 else x
    out = {}
    for nd in j['nodes']:
        if 'mesh' in nd:
            ps = j['meshes'][nd['mesh']]['primitives']; out[nd['name']] = dict(prims=len(ps), attrs={k: acc(v) for k, v in ps[0]['attributes'].items()}, idx=acc(ps[0]['indices']).astype(int), moved=any(k in nd for k in ('translation', 'rotation', 'scale')))
    return out

HEROES = {'warrior', 'dread-captain', 'night-lord', 'ranger', 'necromancer', 'monk', 'hero-cleric', 'wizard', 'trader'}; HALLS = {'wooden-town-hall', 'stone-town-hall', 'hideout', 'obelisk-of-power'}
BIG = {'troll', 'troll-berserker', 'troll-warlord', 'rebel-brute', 'young-spider', 'spider', 'stalker', 'sludge-minion'}
FLIERS = ('copter', 'jet', 'airship', 'hawk')                             # the game lifts these, so they need not touch the ground
TREES = ('snow-pine', 'snow-tree', 'maple', 'palm', 'acacia', 'willow', 'mangrove', 'jungle-tree', 'ash-tree')
def budget(id, pack):
    if pack == 'biomes': return 300 if id.startswith(TREES) else 150
    if pack == 'keep': return {'keep-hall': 2500, 'keep-gate': 900, 'keep-tower': 500, 'keep-wall': 300}.get(id, 400)
    if pack == 'camp': return 400
    if pack == 'fleet': return 900 if id.startswith(('gun-', 'sea-mine', 'shot-')) else 3400
    if pack == 'sea': return {'fishing-boat': 700, 'transport-ship': 1300, 'trade-ship': 1300, 'sea-serpent': 1200, 'galleon': 2400, 'battleship': 2400}.get(id, 1900)
    if pack == 'plus': return {'felled-stump': 119, 'supply-crate': 399, 'rift': 499, 'village-hut-a': 499, 'village-hut-b': 499, 'wonder': 3000, 'lair': 1300, 'treasure-chest': 400, 'relic': 400, 'flag-post': 300, 'well': 600, 'portal': 600, 'statue': 700, 'beacon': 700, 'old-shrine': 700}.get(id, 1250)
    if pack == 'plus-people': return 1500
    if pack == 'plus-units': return {'king': 1500, 'war-elephant': 2000, 'trade-caravan': 1900, 'trebuchet': 1500, 'battering-ram': 1400}.get(id, 1150)
    if id in HEROES or id in ('catapult', 'settler-wagon', 'cargo-wagon'): return 1500
    if id in ('horseman', 'mercenary-night-rider') or id in BIG: return 1200
    if pack in ('people', 'enemies', 'heroes', 'mercenaries', 'town'): return 900
    if id in HALLS: return 2500
    if id in ('emperor-morvane', 'emperors-general', 'emperors-royal-advisor'): return 3000
    if pack == 'fortress': return 1500
    if id == 'steel-town-hall': return 2500
    if id == 'devil': return 3000
    if pack == 'wild': return 1500 if id not in ('ancient-dragon',) else 1700
    if pack == 'rebels': return 1500 if id in ('rebel-raider', 'rebel-fel-raider', 'rebel-chaos-soldier') else 1250
    if pack == 'defence' and '-wall-' in id: return 350
    if pack in ('modern', 'troops', 'defence', 'plants'): return 1300
    if pack == 'civic': return 1250
    if pack == 'walls2': return 300
    if pack == 'soldiers': return 1350 if 'hors' in id or 'caval' in id else 1200        # later ages carry more kit
    if id == 'bomb': return 900
    if pack in ('buildings', 'places', 'late'): return 1200
    if pack == 'walls': return 300
    return 300 if id.startswith(('tree', 'pine', 'dead')) else 150 if id not in ('bones', 'item-chest', 'item-wood', 'mushrooms', 'brazier', 'ruin-arch', 'bush') else 300

def see_through(P, idx, res=.05):
    """Looks at the model from 8 sides at the game's angle. Returns the largest area (square metres) where the nearest
    surface faces away: the game draws one side only, so there you would look right through the model."""
    T = P[idx.reshape(-1, 3)]; worst = (0, 0)
    for k in range(8):
        a, p = math.radians(45 * k + 17), math.radians(48); f = np.array([math.sin(a) * math.cos(p), -math.sin(p), math.cos(a) * math.cos(p)]); r = np.cross(f, [0, 1, 0]); r /= np.linalg.norm(r); u = np.cross(r, f)
        X, Y, D = (T @ r) / res, (T @ u) / res, T @ f; ox, oy = math.floor(X.min()), math.floor(Y.min()); X, Y = X - ox, Y - oy; W, H = int(X.max()) + 2, int(Y.max()) + 2; Z = np.full((H, W), 1e9); B = np.zeros((H, W), bool)
        for x, y, d in zip(X, Y, D):
            ar = (x[1] - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (y[1] - y[0])
            if abs(ar) < 1e-6: continue
            x0, x1, y0, y1 = int(x.min()), int(x.max()) + 1, int(y.min()), int(y.max()) + 1; gx, gy = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1))
            w1 = ((gx - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (gy - y[0])) / ar; w2 = ((x[1] - x[0]) * (gy - y[0]) - (gx - x[0]) * (y[1] - y[0])) / ar; w0 = 1 - w1 - w2; z = w0 * d[0] + w1 * d[1] + w2 * d[2]
            zz = Z[y0:y1 + 1, x0:x1 + 1]; bb = B[y0:y1 + 1, x0:x1 + 1]; m = (w0 >= 0) & (w1 >= 0) & (w2 >= 0); h = m[:zz.shape[0], :zz.shape[1]] & (z[:zz.shape[0], :zz.shape[1]] < zz - (.012 if ar < 0 else -.012)); zz[h] = z[:zz.shape[0], :zz.shape[1]][h]; bb[h] = ar < 0
        worst = max(worst, (B.sum() * res * res, 45 * k))
    return worst

def main():
    man = json.load(open(os.path.join(OUT, 'manifest.json'))); units = json.load(open(os.path.join(ROOT, 'data', 'units.json'), encoding='utf8')); rigs = json.load(open(os.path.join(OUT, 'rigs.json'))); data = np.fromfile(os.path.join(OUT, 'rigs.bin'), '<f4')
    want = [k for p in registry.PACKS.values() for k in p]
    for k in want: ok(k in man, f'{k}: missing from manifest.json')
    for k in man: ok(k in units or man[k].get('prop'), f'{k}: not in data/units.json and not a prop')
    # skeletons
    end = 0
    for n, r in rigs.items():
        ok(r['offset'] == end, f'{n}: wrong offset'); end += r['frames'] * len(r['bones']) * 12; t = 0
        for cn, c in r['clips'].items(): ok(c['start'] == t and c['frames'] > 0 and -1 <= c['hit'] < c['frames'], f'{n}/{cn}: frames do not line up'); t += c['frames']
        ok(t == r['frames'], f'{n}: frame total')
        M = data[r['offset']:end].reshape(-1, len(r['bones']), 3, 4); ok(np.isfinite(M).all(), f'{n}: bad numbers')
        for cn, c in r['clips'].items():
            if c['loop']:                                          # last frame to first must be no bigger than a normal step
                S = M[c['start']:c['start'] + c['frames']]; step = np.abs(np.diff(S, axis=0)).max((1, 2, 3)).max(); jump = np.abs(S[0] - S[-1]).max()
                if n not in ('machine', 'fieldgun', 'wagon', 'tank', 'copter', 'airship', 'jet', 'trebuchet', 'ram'): ok(jump < step * 1.6 + .02, f'{n}/{cn}: the loop jumps ({jump:.2f} against {step:.2f})')
    ok(end == len(data), f'rigs.bin holds {len(data)} numbers, rigs.json says {end}')
    packs = {p: load(os.path.join(OUT, p + '.glb')) for p in registry.PACKS}; tot = 0
    only = set(sys.argv[1:])                                       # python tools/art/check.py keep camp   looks at the models of those packs alone
    for id, e in man.items():
        if only and e.get('pack') not in only: continue
        if 'same' in e: ok(e['same'] in man and 'node' in man[e['same']], f'{id}: points at {e["same"]}, which has no model'); continue
        m = packs[e['pack']].get(e['node'])
        if not ok(m is not None, f'{id}: no node in {e["pack"]}.glb'): continue
        A, P = m['attrs'], m['attrs']['POSITION'].astype(float); t = len(m['idx']) // 3; tot += t; static = e['rig'] is None
        ok(m['prims'] == 1 and not m['moved'], f'{id}: must be one mesh with no offset'); ok(t == e['tris'], f'{id}: manifest says {e["tris"]} triangles, file has {t}'); b = budget(id, e['pack']); ok(t <= b, f'{id}: {t} triangles, limit {b}')
        for a in ('NORMAL', 'TEXCOORD_0', 'COLOR_0', '_BONE'): ok(a in A, f'{id}: no {a}')
        B = A['_BONE'].astype(float); ok(np.allclose(B, B.round()), f'{id}: a point between two bones'); B = B.astype(int); nb = len(rigs[e['rig']]['bones']) if not static else 1; ok(B.min() >= 0 and B.max() < nb, f'{id}: bone number out of range')
        ok((B[m['idx'].reshape(-1, 3)] == B[m['idx'].reshape(-1, 3)][:, :1]).all(), f'{id}: a triangle stretches between bones')
        uv = A['TEXCOORD_0']; ok(uv[:, 1].min() >= -1e-4 and uv[:, 1].max() <= 1.0001, f'{id}: texture outside the picture')
        if static: low, Q = P[:, 1].min(), P
        else:
            r = rigs[e['rig']]; ok(e.get('attack') is None or e['attack'] in r['clips'], f'{id}: no clip {e.get("attack")}')
            def pose(c, f): k = r['offset'] + (r['clips'][c]['start'] + f) * nb * 12; return np.einsum('nij,nj->ni', data[k:k + nb * 12].reshape(nb, 3, 4)[B], np.c_[P, np.ones(len(P))])
            Q = pose('idle', 0); low = Q[:, 1].min()
            for c in ('walk', 'death'):
                n = r['clips'][c]['frames']; lows = [pose(c, f)[:, 1].min() for f in (range(n) if c == 'walk' else [n - 1])]
                sunk = max((pose(c, f)[:, 1] < -.12).mean() for f in ([n - 1] if c == 'death' else range(n))) if min(lows) < -.16 * max(1, e['height'] / 1.8) else 0
                ok(sunk < (.34 if id == 'npc-trader' and c == 'death' else .22 if c == 'death' else .01), f'{id}: {sunk:.0%} of it is under the ground in {c}')   # a weapon or cloak under a body is fine, and so is the trader's towering pack
                ok(e['rig'] in FLIERS or max(lows) < .22 * max(1, e['height'] / 1.8), f'{id}: floats {max(lows):.2f} m in {c}')
        hole, side = see_through(Q, m['idx']); size = float(np.prod(np.ptp(Q, axis=0)[[0, 1]])); ok(hole < max(.03 if static and 'wall-straight' not in id else .10 if not static else .08, size * (.018 if id.startswith('ship-') else .012)), f'{id}: {hole:.2f} square metres can be seen through from {side} degrees')
        ok((-1.55 < low < -.1) if id in registry.SUNK else -.05 < low < (1.7 if e['rig'] == 'hawk' else .7 if e['rig'] in FLIERS else .05), f'{id}: lowest point at {low:.2f} m'); ok(abs(P[:, 1].max() - e['height']) < .03, f'{id}: height')
        cells = units.get(id, {}).get('cells') or registry.U.CELLS.get(id) or (4 if id in ('hut', 'small-house', 'house', 'large-house') else 2 if '-wall-' in id or id == 'scaffold-2' else 4 if id == 'scaffold-4' else 8 if id == 'scaffold-8' else 0)
        if id.startswith('harbour'): cells = 0                     # measured further down
        if cells:                                                  # low parts inside the footprint, roofs may hang over by 0.3 m
            h = np.abs(Q[:, [0, 2]]).max(1); lowp = h[Q[:, 1] < 1.2].max(); hi = h.max(); ok(lowp <= cells / 2 + .06, f'{id}: base reaches {lowp:.2f} m, footprint {cells / 2} m'); ok(id == 'flag-post' or hi <= cells / 2 + .62, f'{id}: reaches {hi:.2f} m, footprint {cells / 2} m')
    # wall pieces meet: each reaches both cell edges across X, and a post reaches all four
    for t in ('wooden', 'strong', 'reinforced', 'steel', 'laser'):
        for p in ('post', 'straight', 'gate-closed', 'gate-open'):
            P = packs['walls' if t in ('wooden', 'strong') else 'defence' if t == 'laser' else 'walls2'][f'{t}-wall-{p}']['attrs']['POSITION']; P = P[P[:, 1] < 2.0]
            for ax in ((0, 2) if p == 'post' else (0,)): ok(abs(P[:, ax].min() + 1) < .03 and abs(P[:, ax].max() - 1) < .03, f'{t}-wall-{p}: gap at the cell edge ({P[:, ax].min():.2f} to {P[:, ax].max():.2f})')
    # pieces of the fortress and the camp fence that join end to end, and the way through the gate (5 m wide, 4 m high)
    for p, id, x in (('keep', 'keep-wall', 2), ('keep', 'keep-gate', 4), ('keep', 'keep-spikes', 2), ('camp', 'camp-fence', 2)):
        P = packs[p][id]['attrs']['POSITION']; ok(abs(P[:, 0].min() + x) < .03 and abs(P[:, 0].max() - x) < .03, f'{id}: runs from {P[:, 0].min():.2f} to {P[:, 0].max():.2f}, should be {-x} to {x}')
    G = packs['keep']['keep-gate']; T = G['attrs']['POSITION'][G['idx'].reshape(-1, 3)]; ok(not ((T[:, :, 0].min(1) < 2.49) & (T[:, :, 0].max(1) > -2.49) & (T[:, :, 1].min(1) < 4.0)).any(), 'keep-gate: something stands in the way through')
    P = packs['keep']['keep-hall']['attrs']['POSITION']; ok(np.abs(P[:, [0, 2]]).max() <= 7.0, f'keep-hall: reaches {np.abs(P[:, [0, 2]]).max():.2f} m, limit 7')
    for id in ('harbour', 'harbour-stone', 'harbour-steel'):       # 4 x 4 m of land, then a jetty 5 m out over the water (to the front, +Z here)
        P = packs['sea'][id]['attrs']['POSITION']; L = P[P[:, 2] < 1.95]; L = L[L[:, 1] < 1.2]; ok(np.abs(L[:, [0, 2]]).max() <= 2.06, f'{id}: base reaches {np.abs(L[:, [0, 2]]).max():.2f} m, footprint 2 m'); ok(6.9 < P[:, 2].max() < 7.25, f'{id}: the jetty ends at {P[:, 2].max():.2f} m, should be 7')
    made = sum('node' in e for e in man.values()); print(f'{len(man)} ids ({made} models, {len(man) - made} shared), {tot} triangles in all, {len(rigs)} skeletons'); [print('  note:', n) for n in notes]
    if bad: print(f'{len(bad)} PROBLEMS'); [print('  -', b) for b in bad]; return 1
    print('check: all good'); return 0
if __name__ == '__main__': sys.exit(main())
