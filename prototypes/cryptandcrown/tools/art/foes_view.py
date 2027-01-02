"""Contact sheets of the packed foes in shots/art/ (reads foes.glb's own rigs, so what you see is what the game gets).

  python tools/art/foes_view.py turn id...            front, three quarter, side, back
  python tools/art/foes_view.py move id [clip ...]    every move, a few frames each
  python tools/art/foes_view.py face id...            head close up
  python tools/art/foes_view.py far id...             as small as in the game (70 px) and twice that
  python tools/art/foes_view.py line id...            side by side, true sizes
options: out=name.png  px=number  night=1  n=frames of a move  tall=height in the picture  pitch=degrees  game=1 (the game's brighter light)  ground=water|mud|boards|snow (or a colour: #405050)
"""
import json, os, sys
import numpy as np
import studio as T, foes_pack as P
OUT = P.OUT; _r = {}; _t0 = T.texture
def texture(path=None):
    """The camera wants a square picture: ours is stretched sideways, which changes nothing in the places 0..1."""
    import tempfile; from PIL import Image
    f = os.path.join(OUT, P.PACK + '-atlas.png'); g = os.path.join(tempfile.gettempdir(), f'{P.PACK}-square-{int(os.path.getmtime(f))}.png')
    if not os.path.exists(g): im = Image.open(f); Image.merge('RGBA', [b.resize((im.size[1],) * 2, Image.BILINEAR) for b in im.split()]).save(g, compress_level=1)
    return _t0(g)
T.texture = texture; _s0 = T.shoot; GROUND = {}
LOOK = {}
def shoot(*a, **k):
    """game=1: as bright and as strongly coloured as the game's own light makes them."""
    from PIL import Image
    f = _s0(*a, **{**GROUND, **k})
    if LOOK.get('game'): x = (np.asarray(Image.open(f).convert('RGB'), float) / 255) ** 2.2 * 1.25; g = x.mean(2, keepdims=True); x = np.clip(g + (x - g) * 1.15, 0, 1) ** (1 / 2.2); Image.fromarray((x * 255).astype('uint8')).save(f)
    return f
T.shoot = shoot
def rig(name):
    f = os.path.join(OUT, P.PACK + '-rigs.json')
    if not _r: _r.update(j=json.load(open(f)), d=np.fromfile(os.path.join(OUT, P.PACK + '-rigs.bin'), '<f4'))
    return _r['j'][name], _r['d']
T.rig = rig
MAN = json.load(open(os.path.join(OUT, f'manifest-{P.PACK}.json')))
def mesh(id):
    import foes_cast, foes_rigs as G
    a = P.load(id); c = foes_cast.CAST[id]; B = G.load(G.RIGS[c['rig']][0])['bones']; kb = rig(c['rig'])[0]['bones']; mp = np.array([kb.index(b) if b in kb else 0 for b in B]); a['w'] = np.stack([mp[a['w'][:, 0].astype(int)], mp[a['w'][:, 1].astype(int)], a['w'][:, 2]], 1).astype('f4'); return a
def cell(id, clip='idle', frame=0, turn=-30, norm=None, **k):
    m = MAN[id]; s = m['scale'] if norm is None else norm / m['height'] * m['scale']; return dict(meshes=[mesh(id)], clip=clip, frame=frame, turn=turn, rig=m['rig'], scale=s, **k)
def main(a):
    o = dict(x.split('=') for x in a if '=' in x); a = [x for x in a if '=' not in x]; kind, ids = a[0], a[1:]; night = bool(o.get('night')); LOOK['game'] = o.get('game'); GROUND.update(dict(ground=dict(water='#2c4040', mud='#8f8c78', boards='#77746c', snow='#a9b6c4').get(o['ground'], o['ground'])) if 'ground' in o else {}); w = float(o.get('w', 1.7))
    if kind == 'turn': print(T.shoot([cell(i, turn=t, norm=float(o.get('tall', 2.)), label=f"{i} {MAN[i]['tris']}" if t == 0 else None) for i in ids for t in (0, -35, 90, 180)], o.get('out', '_foes_turn.png'), 8 if len(ids) > 1 else 4, (w, 2.5), float(o.get('px', 145)), pitch=float(o.get('pitch', 12)), night=night, lift=1.05))
    if kind == 'move':
        i = ids[0]; r = rig(MAN[i]['rig'])[0]; cs = []
        for c in ids[1:] or r['clips']:
            e = r['clips'][c]; n = int(o.get('n', 6)); fr = [round(k * (e['frames'] - (0 if e['loop'] else 1)) / (n if e['loop'] else n - 1)) for k in range(n)]
            if e['hit'] > 0: fr[min(range(1, n - 1), key=lambda q: abs(fr[q] - e['hit']))] = e['hit']
            cs += [cell(i, c, min(f, e['frames'] - 1), float(o.get('turn', -40)), norm=float(o.get('tall', 2.)), label=f'{c} {f}' + (' HIT' if f == e['hit'] else '')) for f in fr]
        print(T.shoot(cs, o.get('out', '_foes_move.png'), 12, (float(o.get('w', 1.9)), 2.5), float(o.get('px', 84)), pitch=18, lift=1.0, night=night, font=12))
    if kind == 'face':
        cs = []
        for i in ids:
            r = rig(MAN[i]['rig'])[0]; m = mesh(i); p, _ = T.posed(m, 'idle', 0, MAN[i]['rig']); h = r['bones'].index('head'); k = (m['w'][:, 0] == h) & (m['w'][:, 1] == h); c = (p[k].min(0) + p[k].max(0)) / 2; s = MAN[i]['scale'] * 2. / MAN[i]['height']
            cs += [cell(i, turn=t, norm=2., center=tuple(c * s), label=i if t == 0 else None) for t in (0, -40, 90)]
        print(T.shoot(cs, o.get('out', '_foes_face.png'), 6, (float(o.get('w', .62)),) * 2, float(o.get('px', 480)), pitch=6, night=night))
    if kind == 'far': print(T.shoot([cell(i, c, f, t) for i in ids for c, f, t in (('idle', 0, 0), ('idle', 10, -50), ('walk', 8, 60), ('walk', 20, 160))], o.get('out', '_foes_far.png'), 12, (float(o.get('w', 1.9)), 2.6), 36, pitch=50, lift=.9, night=night, font=10))
    if kind == 'line': print(T.shoot([cell(i, turn=-25, label=i) for i in ids], o.get('out', '_foes_line.png'), int(o.get('cols', len(ids))), (float(o.get('w', 1.8)), float(o.get('hgt', 2.7))), float(o.get('px', 150)), pitch=14, lift=float(o.get('hgt', 2.7)) * .44, night=night))
if __name__ == '__main__': sys.dont_write_bytecode = True; main(sys.argv[1:])
