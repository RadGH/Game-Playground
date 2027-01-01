"""Builds the pieces (in several processes) and keeps the finished ones in cache/, so a small change is quick to see.

  python tools/art/make.py [name ...]     names: gear ids, hero classes, or nothing for everything
"""
import glob, hashlib, os, sys, time
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); CACHE = os.path.join(HERE, 'cache', 'pieces')
def parts_of(cls):
    """Body pieces of a hero -> functions."""
    import cast, body as B, faces
    h = cast.HEROES[cls]; b = h['body']; F = faces.FACES[h['face']]; P = {'head': lambda: B.head(F, b, ears=h.get('ears', True)), 'arms': lambda: B.body_arms(b, F), 'hands': lambda: B.body_hands(b, F), 'torso': lambda: B.body_torso(b), 'legs': lambda: B.body_legs(b, h.get('legs', '#4a3a2c')), 'feet': lambda: B.body_feet(b, F)}
    if h.get('hair'): P['hair'] = lambda: h['hair'](F, b)
    if h.get('beard'): P['beard'] = lambda: h['beard'](F, b)
    return P
def ghost(b):
    """A rough body: what casts soft shade on a piece of gear."""
    import body as B, faces, studio as S
    F = faces.FACES['plain']; f = os.path.join(CACHE, f'ghost-{b}.npz')
    if not os.path.exists(f): os.makedirs(CACHE, exist_ok=True); np.savez(f, **{k: S.tri_soup(np.array(m.v), m.f) for k, m in dict(head=B.head(F, b), torso=B.body_torso(b), arms=B.body_arms(b, F), hands=B.body_hands(b, F), legs=B.body_legs(b), feet=B.body_feet(b, F)).items()})
    return dict(np.load(f))
BUDGET = dict(head=1350, hair=1000, beard=350, arms=320, hands=600, torso=300, legs=260, feet=180, helm=900, chest=2900, gloves=640, boots=800, belt=620, main=850, off=750)     # most triangles per piece
NEAR = dict(helm=('torso',), chest=('head', 'legs', 'hands'), gloves=('arms',), boots=('legs',), belt=('torso', 'legs', 'arms'), main=(), off=())
def thin(a, want, part=''):
    import slim, studio as S
    face = (lambda p: 1 + 5 * ((p[:, 1] < -.055) & (p[:, 2] > 1.62)) + 6 * ((p[:, 1] < -.07) & (abs(p[:, 2] - 1.79) < .035))) if part == 'head' else None
    return slim.slim(a, want, S.posed(a, 'run', 5)[0], face)
def one(job):
    kind, name, b = job; import cast, studio as S, faces
    t = time.time()
    if kind == 'gear': g = cast.GEAR[name]; m = g['fn'](b); near = NEAR[g['slot']]; id = f'{name}-{b}' if g['fit'] else name
    else: m = parts_of(name)[b](); near = dict(head=('torso',), hair=('head', 'torso'), beard=('head', 'torso'), arms=('torso',), hands=('arms',), torso=('head', 'legs'), legs=('torso',), feet=('legs',))[b]; id = f'{name}-{b}'
    G = ghost(b if kind == 'gear' and b else cast.HEROES[name]['body'] if kind != 'gear' else 'm'); around = [G[k] for k in near]
    if kind == 'gear' and g['slot'] == 'helm': around = []
    a = S.finish(m, around, floor=not (kind == 'gear' and g['slot'] in ('main', 'off')), dark=.54 if kind != 'gear' and b == 'head' else .36); np.savez(os.path.join(CACHE, 'full-' + id + '.npz'), **a); a = thin(a, cast.TRIS.get(name) or BUDGET[g['slot']] if kind == 'gear' else cast.HEROES[name].get('tris', {}).get(b, BUDGET[b]), b if kind != 'gear' else ''); np.savez(os.path.join(CACHE, id + '.npz'), **a); return id, len(a['t']), len(a['p']), time.time() - t
def jobs(names=None):
    import cast
    J = []
    for id, g in cast.GEAR.items():
        if not names or id in names or g['slot'] in names or any(id in h['wears'].values() and c in names for c, h in cast.HEROES.items()): J += [('gear', id, b) for b in (('w', 'm') if g['fit'] else (None,))]
    for c in cast.HEROES:
        if not names or c in names or 'heads' in names or 'body' in names: J += [('body', c, p) for p in parts_of(c) if not names or c in names or ('body' in names) or p in ('head', 'hair', 'beard')]
    return J
def make(names=None, n=8, quiet=False):
    from concurrent.futures import ProcessPoolExecutor
    os.makedirs(CACHE, exist_ok=True); [os.remove(f) for f in glob.glob(os.path.join(CACHE, 'ghost-*.npz')) if not names]; ghost('w'); ghost('m'); J = jobs(names); t = time.time()
    with ProcessPoolExecutor(min(n, max(1, len(J))), initializer=_init) as ex: R = list(ex.map(one, J))
    if not quiet: print(', '.join(f'{i} {k}' for i, k, _, _ in R)); print(f'{len(R)} pieces, {sum(r[1] for r in R)} triangles, {time.time() - t:.0f} s')
    return R
def _init(): os.environ['NUMBA_NUM_THREADS'] = '2'
def load(id): return dict(np.load(os.path.join(CACHE, id + '.npz')))
def dressed(cls, wears=None, body=None, hide=()):
    """All meshes of a hero with what he or she wears."""
    import cast
    h = cast.HEROES[cls]; w = h['wears'] if wears is None else wears; b = body or h['body']; hidden = set(hide); out = []
    for s, id in w.items(): g = cast.GEAR[id]; hidden |= set(g['hides']); out.append(load(f'{id}-{b}' if g['fit'] else id))
    for p in parts_of(cls):
        if p not in hidden: out.append(load(f'{cls}-{p}'))
    return out
if __name__ == '__main__': sys.dont_write_bytecode = True; make(sys.argv[1:] or None)
