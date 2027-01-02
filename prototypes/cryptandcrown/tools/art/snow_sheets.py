"""Contact sheets and staged scenes of act 3.  python tools/art/snow_sheets.py <name ...>   (no name = list them). Pictures: shots/art/snow-<name>.png"""
import json, os, sys
os.environ['ART_SET'] = 'snow'; sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.normpath(os.path.join(HERE, '../..')); SHOT = os.path.join(ROOT, 'shots', 'art'); sys.path.insert(0, HERE)
from world_build import blender
from world_sheets import sheet, label
def jobs():
    M = json.load(open(os.path.join(ROOT, 'assets/models/manifest-snow.json'))); J = {}; has = lambda pre, *w: [k for k in M if k.startswith(pre) and (not w or any(k[len(pre):].startswith(x) for x in w))]
    land = dict(ground=(150, 166, 190)); F = lambda *w: has('snow-', *w); two = lambda ids, turns=(-28, 150): [dict(id=i, turn=t, label=f'{i} {t}') for i in ids for t in turns]
    if F():
        J['pines'] = sheet(F('pine'), 4, (10, 13), 50, pitch=30, lift=.34, **land); J['rocks'] = sheet(F('boulder', 'drift', 'ice-spike', 'cairn', 'mile'), 4, (5.6, 4.4), 90, **land); J['cliffs'] = sheet(F('cliff', 'ice-cliff'), 3, (6.6, 7.2), 90, turn=-15, lift=.3, **land)
        J['cliffs-side'] = sheet(F('cliff', 'ice-cliff'), 3, (6.6, 7.2), 90, turn=40, lift=.3, **land); J['small'] = sheet([dict(id='snow-icicles', z=1, label='icicles')] + F('bush', 'tuft', 'campfire', 'brazier', 'spears'), 4, (3.0, 3.1), 140, **land); J['road'] = sheet([dict(id='snow-rope-bridge', z=.6, label='rope-bridge')] + F('shrine', 'prayer', 'rope-bridge-post', 'ladder', 'banner', 'barricade'), 4, (7, 6.4), 75, **land); J['wrecks'] = sheet(F('sledge', 'tent', 'cart', 'waystone', 'beacon'), 4, (6, 6), 80, **land)
        J['ice'] = sheet(F('ice-plate', 'ice-soldier', 'ice-hole'), 3, (4.2, 3.8), 120, pitch=60, lift=.05, ground=(110, 140, 165)); J['hut'] = sheet(two(['snow-fish-hut']), 2, (6, 6), 110, **land); J['walls'] = sheet(two(F('wall')), 3, (6, 7.5), 80, **land); J['tower'] = sheet(two(['snow-tower']), 2, (11, 15), 62, pitch=30, **land); J['gatehouse'] = sheet(two(['snow-gatehouse'], (-20, 160)), 2, (17, 15), 55, pitch=32, **land); J['war'] = sheet(F('ballista', 'winch', 'portcullis'), 4, (5, 6), 95, **land)
    H = lambda *w: has('hearth-', *w)
    if H():
        big = [k for k in H('inn', 'stable', 'smithy', 'chapel', 'house')]
        for k in big: J[k] = sheet(two([k], (-25, 25, 155)), 3, (19, 17) if k == 'hearth-inn' else (14, 14), 50 if k == 'hearth-inn' else 60, **land)
        J['houses'] = sheet(H('house'), 3, (14, 14), 55, **land); J['houses-back'] = sheet(H('house'), 3, (14, 14), 45, turn=150, **land); J['yard'] = sheet([k for k in H() if k not in big], 5, (5, 5), 80, **land)
    S = lambda *w: has('hall-', *w); stone = dict(ground=(58, 56, 58))
    if S():
        w = [k for k in S('wall') if not k.endswith('-low')]; J['h-floors'] = sheet(S('floor'), 5, (3.4, 3.2), 120, groundz=-1.3, lift=.05, pitch=50, **stone); J['h-walls'] = sheet(w, 5, (3.0, 4.6), 120, turn=-18, **stone); J['h-walls-back'] = sheet(w, 5, (3.0, 4.6), 90, turn=162, **stone); J['h-walls-low'] = sheet([k for k in S('wall') if k.endswith('-low')], 5, (3.0, 2.2), 120, turn=-18, pitch=50, lift=.1, **stone)
        J['h-stairs'] = sheet(S('pillar', 'stairs', 'door', 'gate', 'great', 'arch'), 4, (5.6, 6.2), 80, **stone); J['h-big'] = sheet(S('throne', 'tomb', 'coffin', 'treasure', 'rubble', 'waystone'), 3, (9, 8), 70, **stone); J['h-feast'] = sheet(S('table', 'bench', 'chair', 'armour', 'banner', 'candel', 'candles', 'brazier', 'chandelier-fallen', 'hearth'), 5, (4.4, 4.4), 90, **stone)
        J['h-small'] = sheet([k for k in S('barrel', 'crate', 'pot', 'bones', 'chest') if '-bit-' not in k], 5, (2.0, 1.9), 190, pitch=42, **stone); J['h-bits'] = sheet([dict(id=k, turn=-28, z=.4, label=k[5:]) for k in S() if '-bit-' in k], 6, (1.2, 1.1), 200, **stone); J['h-hang'] = sheet([k for k in S() if M[k].get('hang')], 3, (5.4, 6.4), 90, pitch=25, lift=.36, **stone)
    import snow_scenes; J.update(snow_scenes.scenes(M)); return J
def main():
    J = jobs(); names = sys.argv[1:]
    if not names: return print(*J)
    js = []
    for n in names: j = dict(J[n]); j['out'] = os.path.join(SHOT, f'snow-{n}.png').replace('\\', '/'); js.append(j)
    p = os.path.join(SHOT, 'snow-job.json'); json.dump(js, open(p, 'w')); blender('world_sheet.py', p); os.remove(p); [label(j['out']) for j in js]
if __name__ == '__main__': main()
