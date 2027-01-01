"""Checks the finished pieces: files, triangle budgets, bones and weights, and cloth or armour sticking through what lies over it.

  python tools/art/check_heroes.py            everything (about a minute)
  python tools/art/check_heroes.py quick      no sticking-through test

Sticking through: every outfit is drawn in four directions at rest and in the run, walk and cast clips with one flat number per piece. A small patch of
an inner piece (leggings, boots, gloves, coat) that is completely surrounded by the piece over it, and lies within 3 cm of it in depth, is a fault
(a hand held in front of the coat, or a boot seen through an open coat front, is not); its size in square cm is reported.
Ends with code 1 when something is wrong.
"""
import json, math, os, struct, sys
sys.dont_write_bytecode = True
import numpy as np, numba as nb
import studio as S, make as M, cast
SLOTS = ('helm', 'chest', 'gloves', 'boots', 'belt'); TIERS = ('pilgrim', 'warden', 'vigil', 'bastion', 'dawnhold'); PX = 170; LIMIT = 9.       # cm2 that may show at most
INNER = [('legs', 'boots'), ('legs', 'chest'), ('legs', 'belt'), ('boots', 'chest'), ('hands', 'gloves'), ('arms', 'chest'), ('gloves', 'chest'), ('chest', 'belt'), ('chest', 'boots'), ('chest', 'gloves'), ('torso', 'chest'), ('head', 'helm'), ('chest', 'helm'), ('feet', 'boots'), ('head', 'hair')]
@nb.njit(cache=True)
def _ids(Sx, T, I, Z, B):
    h, w = Z.shape
    for t in range(len(T)):
        a, b, c = Sx[T[t, 0]], Sx[T[t, 1]], Sx[T[t, 2]]; ar = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
        if ar >= -1e-9: continue
        for y in range(max(0, int(min(a[1], b[1], c[1]))), min(h - 1, int(max(a[1], b[1], c[1])) + 1) + 1):
            for x in range(max(0, int(min(a[0], b[0], c[0]))), min(w - 1, int(max(a[0], b[0], c[0])) + 1) + 1):
                px, py = x + .5, y + .5; u = ((b[0] - px) * (c[1] - py) - (b[1] - py) * (c[0] - px)) / ar; v = ((c[0] - px) * (a[1] - py) - (c[1] - py) * (a[0] - px)) / ar; q = 1 - u - v
                if u < 0 or v < 0 or q < 0: continue
                z = u * a[2] + v * b[2] + q * c[2]
                if z < Z[y, x]: Z[y, x] = z; B[y, x] = I[t]
@nb.njit(cache=True)
def _islands(B, Z, bad, near):
    """Patches whose whole border is one other piece -> list of (inner, outer, pixels, x, y)."""
    h, w = B.shape; seen = np.zeros((h, w), np.uint8); out = []; st = np.zeros((h * w, 2), np.int32)
    for y0 in range(h):
        for x0 in range(w):
            k = B[y0, x0]
            if k < 0 or seen[y0, x0]: continue
            n = 1; st[0, 0] = y0; st[0, 1] = x0; seen[y0, x0] = 1; area = 0; rim = -2; ok = True; gap = 0.; gn = 0
            while n:
                n -= 1; y, x = st[n]; area += 1
                for dy, dx in ((0, 1), (1, 0), (0, -1), (-1, 0)):
                    Y, X = y + dy, x + dx
                    if Y < 0 or X < 0 or Y >= h or X >= w: ok = False; continue
                    g = B[Y, X]
                    if g == k:
                        if not seen[Y, X]: seen[Y, X] = 1; st[n, 0] = Y; st[n, 1] = X; n += 1
                    else:
                        if rim == -2: rim = g
                        elif g != rim: ok = False
                        gap += abs(Z[Y, X] - Z[y, x]); gn += 1
            if ok and rim >= 0 and bad[k, rim] and area < 900 and gn and gap / gn < near: out.append((k, rim, area, x0, y0))
    return out
def outfit(cls, w):
    h = cast.HEROES[cls]; b = h['body']; hid = {x for i in w.values() for x in cast.GEAR[i]['hides']}; o = {s: M.load(f'{i}-{b}' if cast.GEAR[i]['fit'] else i) for s, i in w.items()}; o.update({p: M.load(f'{cls}-{p}') for p in M.parts_of(cls) if p not in hid}); return o
def poke(name, o, clip, frame, view):
    ks = list(o); bad = np.zeros((len(ks), len(ks)), np.bool_)
    for a, b in INNER:
        if a in ks and b in ks: bad[ks.index(a), ks.index(b)] = True
    P, T, I, n = [], [], [], 0
    for i, k in enumerate(ks): p, _ = S.posed(o[k], clip, frame); P.append(p); T.append(o[k]['t'] + n); I.append(np.full(len(o[k]['t']), i)); n += len(p)
    P, T, I = np.concatenate(P), np.concatenate(T), np.concatenate(I); yaw, pt = math.radians(view[0]), math.radians(view[1]); R = np.array([[math.cos(yaw), -math.sin(yaw), 0], [math.sin(yaw), math.cos(yaw), 0], [0, 0, 1]]); P = P @ R.T; w, h = int(2.4 * PX), int(2.6 * PX); q = np.stack([P[:, 0] * PX + w / 2, -(P[:, 1] * math.sin(pt) + P[:, 2] * math.cos(pt)) * PX + h - .25 * PX, P[:, 1] * math.cos(pt) - P[:, 2] * math.sin(pt)], 1); Z = np.full((h, w), 1e9); B = np.full((h, w), -1, np.int32); _ids(q, T, I, Z, B); cm = (100 / PX) ** 2
    return [(round(a * cm, 1), name, ks[i], ks[j], clip, frame, view[0], x, y) for i, j, a, x, y in _islands(B, Z, bad, .030) if a * cm > 1.5]
def main(quick=False):
    bad = []; say = lambda *a: (bad.append(a), print('  WRONG', *a)); r, d = S.rig(); nbones = len(r['bones']); man = json.load(open(os.path.join(S.OUT, 'manifest-heroes.json'), encoding='utf8'))
    b = open(os.path.join(S.OUT, 'heroes.glb'), 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; js = json.loads(b[20:20 + n]); nodes = {x['name'] for x in js['nodes']}
    for id, e in man.items():
        for k in ([] if e.get('hero') else [e['node'], *e.get('fit', {}).values()]):
            if k not in nodes: say(id, 'node not in heroes.glb', k)
    ids = [i for i in nodes]
    for i in ids:
        a = M.load(i); w = a['w']
        if not (w[:, :2] >= 0).all() or w[:, :2].max() >= nbones or w[:, 2].min() < 0 or w[:, 2].max() > 1 or not np.allclose(w[:, :2], np.round(w[:, :2])): say(i, 'bones or weights')
        if not all(np.isfinite(a[k]).all() for k in ('p', 'n', 'uv', 'c')): say(i, 'broken numbers')
        if np.abs(np.linalg.norm(a['n'], axis=1) - 1).max() > .02: say(i, 'normals')
        if a['uv'].min() < -.001 or a['uv'].max() > 1.001: say(i, 'picture places')
    L = np.linalg.norm(d.reshape(-1, 12)[:, :3], axis=1); print('bone matrices:', len(L), 'stretch', round(float(L[L > .01].min()), 3), '-', round(float(L.max()), 3))
    for c, h in cast.HEROES.items():
        t = {s: len(m['t']) for s, m in outfit(c, h['wears']).items()}; s = sum(t.values()); print(f'{c:12} {s} triangles', t)
        if s > 10000: say(c, 'too many triangles', s)
    if not quick:
        O = [(c, outfit(c, {k: v for k, v in h['wears'].items() if k not in ('main', 'off')})) for c, h in cast.HEROES.items()]; by = {(t, g['slot']): i for t in TIERS for i, g in cast.GEAR.items() if i.startswith(t + '-') and g['slot'] in SLOTS and g['tier']}
        for c in ('sorcerer', 'necromancer'): O += [(f'{t} on {c}', outfit(c, {s: by[t, s] for s in SLOTS})) for t in TIERS]
        poses = [('stand', 0), ('idle', 30), ('run', 0), ('run', 5), ('run', 10), ('run', 15), ('walk', 8), ('walk', 24), ('cast1', 7), ('cast2', 9), ('cast3', 14), ('channel', 10)]; F = [f for nm, o in O for cl, fr in poses for v in ((-25, 15), (65, 15), (155, 15), (245, 15)) for f in poke(nm, o, cl, fr, v)]; tot = {}
        for a, nm, i, j, cl, fr, v, x, y in F: tot.setdefault((nm, i, j), []).append((a, f'{cl} {fr} view {v}'))
        for k, v in sorted(tot.items(), key=lambda q: -max(q[1])[0]):
            m = max(v); print(f'  {k[0]:26} {k[1]:7} through {k[2]:7} {len(v):3} places, biggest {m[0]} cm2 in {m[1]}')
            if m[0] > LIMIT: bad.append(k)
        print(len(O), 'outfits,', len(poses) * 4, 'pictures each;', len(F), 'small patches,', sum(1 for f in F if f[0] > LIMIT), f'above {LIMIT} cm2')
    print('OK' if not bad else f'{len(bad)} things to look at'); return len(bad)
if __name__ == '__main__': sys.exit(1 if main('quick' in sys.argv) else 0)
