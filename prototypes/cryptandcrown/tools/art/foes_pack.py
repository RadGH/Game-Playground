"""Builds the foes and writes what the game loads: foes.glb, manifest-foes.json, foes-rigs.json / .bin; then merge.py.

  python tools/art/foes_pack.py [id or group number ...]      builds those again (everything without names), then packs all that is built
  python tools/art/foes_pack.py pack                          only packs
"""
import importlib, json, os, sys, time
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); PACK = 'foes3' if os.environ.get('FOES_ACT') == '3' else 'foes'; CACHE = os.path.join(HERE, 'cache', PACK); OUT = os.path.normpath(os.path.join(HERE, '../../assets/models'))
def pool_shop(pool):
    """The shop a pool works in, with its bone numbers (S.X), without working out its moves."""
    import foes_rigs as G
    S = G.SHOPS[pool](); S.X = {b: i for i, b in enumerate(G.load(pool)['bones'])}; return S
def build(id):
    import foes_cast, foes_rigs as G, studio as T, slim
    t = time.time(); c = foes_cast.CAST[id]; pool = G.RIGS[c['rig']][0]; S = pool_shop(pool); fs = getattr(importlib.import_module(c['mod']), c['fn'])(S); soup = [T.tri_soup(np.array(m.v), m.f) for m, _ in fs]; ps, info = [], []
    for i, (m, want) in enumerate(fs):
        held = m.name in HELD; a = T.finish(m, [] if held else [s for j, s in enumerate(soup) if j != i and fs[j][0].name not in HELD], floor=not held, dark=m.meta.get('dark', .40), reach=m.meta.get('reach', .30), cull=m.meta.get('cull', True)); n0 = len(a['t'])
        if n0 > want: a = slim.slim(a, want, None, m.meta.get('keep'))
        ps.append(a); info.append(f"{m.name} {n0}>{len(a['t'])}")
    o = 0; T_ = []
    for a in ps: T_.append(a['t'] + o); o += len(a['p'])
    al = {k: np.concatenate([a[k] for a in ps]) for k in ('p', 'n', 'uv', 'c', 'w')}; al['t'] = np.concatenate(T_); os.makedirs(CACHE, exist_ok=True); np.savez(os.path.join(CACHE, id + '.npz'), high=high(), **al)
    return f"{id}: {len(al['t'])} triangles, {len(al['p'])} points, {time.time() - t:.0f} s ({', '.join(info)})"
HELD = {'sword', 'bow', 'shield', 'mace', 'shovel', 'staff', 'hammer', 'book', 'lamp', 'cane', 'bell', 'chain'}
def high(): import foes_atlas; return foes_atlas.HIGH
def load(id):
    """A finished body. Its picture places are moved when it was built for a picture of another height (act 1: 2048 rows)."""
    a = dict(np.load(os.path.join(CACHE, id + '.npz'))); h = int(a.pop('high', 2048)); a['uv'][:, 1] = 1 - (1 - a['uv'][:, 1]) * (h / high()); return a
def top(id, me):
    """How tall it stands in its first idle frame, head included, without weapons held high."""
    import foes_cast, foes_rigs as G
    pool, mv = G.RIGS[foes_cast.CAST[id]['rig']]; D = G.load(pool); M = D['clips'][mv['idle']][1][0].astype(float); w = me['w']; m = w[:, 2][:, None, None]; X = M[w[:, 0].astype(int)] * (1 - m) + M[w[:, 1].astype(int)] * m; z = np.einsum('nj,nj->n', X[:, 2, :], np.hstack([me['p'], np.ones((len(w), 1))])); hd = {D['bones'].index(b) for b in ('head', 'jaw') if b in D['bones']}; k = np.isin(w[:, 0].astype(int), list(hd)) & np.isin(w[:, 1].astype(int), list(hd)); return float(np.percentile(z[k] if k.any() else z, 99.5))
def pack():
    import foes_cast, foes_rigs as G, pack_heroes, merge
    me, man, used = {}, {}, {}
    for id, c in foes_cast.CAST.items():
        if not os.path.exists(os.path.join(CACHE, id + '.npz')): continue
        a = load(id); pool = G.RIGS[c['rig']][0]; B = G.load(pool)['bones']; used.setdefault(pool, set()).update(B[int(i)] for i in np.unique(a['w'][:, :2])); me[id] = a
    keep = G.write(used)
    for id, a in me.items():
        c = foes_cast.CAST[id]; pool = G.RIGS[c['rig']][0]; B = G.load(pool)['bones']; mp = np.array([keep[pool].index(b) if b in keep[pool] else 0 for b in B]); z = top(id, a); a = dict(a, w=np.stack([mp[a['w'][:, 0].astype(int)], mp[a['w'][:, 1].astype(int)], a['w'][:, 2]], 1).astype('f4')); me[id] = a
        man[id] = dict(pack=PACK, node=id, rig=c['rig'], tris=len(a['t']), height=c['h'], scale=1. if c['exact'] else round(c['h'] / z, 4))
    f = os.path.join(OUT, PACK + '.glb'); pack_heroes.glb(f, me); open(os.path.join(OUT, f'manifest-{PACK}.json'), 'w', newline='\n').write('{\n' + ',\n'.join(f'{json.dumps(k)}: {json.dumps(v)}' for k, v in man.items()) + '\n}\n'); print(f'{PACK}.glb: {len(me)} bodies, {os.path.getsize(f) // 1024} KB'); PACK == 'foes' and merge.main()
def main(a):
    import foes_cast
    if a != ['pack']:
        from concurrent.futures import ProcessPoolExecutor
        ids = [i for i, c in foes_cast.CAST.items() if not a or i in a or str(c['group']) in a]
        with ProcessPoolExecutor(min(6, max(1, len(ids))), initializer=_init) as ex:
            for r in ex.map(build, ids): print(r)
    pack()
def _init(): os.environ['NUMBA_NUM_THREADS'] = '3'
if __name__ == '__main__': sys.dont_write_bytecode = True; main(sys.argv[1:])
