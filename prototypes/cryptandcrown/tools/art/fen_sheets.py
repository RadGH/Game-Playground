"""Contact sheets and staged scenes of act 2.  python tools/art/fen_sheets.py <name ...>   (no name = list them). Pictures: shots/art/fen-<name>.png"""
import json, math, os, sys
os.environ['ART_SET'] = 'fen'; sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.normpath(os.path.join(HERE, '../..')); SHOT = os.path.join(ROOT, 'shots', 'art'); sys.path.insert(0, HERE)
from world_build import blender
from world_sheets import sheet, label
BANK = (70, 84, 56); WET = dict(z=-.25, color=(52, 84, 78), clear=.35)
def jobs():
    M = json.load(open(os.path.join(ROOT, 'assets/models/manifest-fen.json'))); J = {}; has = lambda pre, *w: [k for k in M if k.startswith(pre) and (not w or any(k[len(pre):].startswith(x) for x in w))]
    land = dict(ground=BANK); pond = dict(ground=(46, 58, 50), groundz=-1.4, water=WET)
    F = lambda *w: has('fen-', *w)
    if F():
        J['trees'] = sheet(F('willow', 'alder', 'dead'), 3, (11, 12.5), 55, pitch=30, lift=.34, **land); J['plants'] = sheet(F('reeds', 'bulrush', 'fern', 'sedge', 'mush'), 4, (2.8, 2.9), 150, **land); J['lily'] = sheet(F('lily'), 3, (2.4, 1.8), 220, **pond); J['stones'] = sheet(F('log', 'boulder', 'stump', 'heron', 'stone', 'garden'), 4, (3.8, 3.6), 120, **land)
        J['road'] = sheet(F('board', 'bridge', 'rope', 'dyke'), 2, (8.5, 5.0), 110, pitch=45, **pond); J['boats'] = sheet(F('rowboat', 'scare', 'raft', 'rock', 'sunk-fence'), 3, (4.8, 4.0), 130, **pond); J['wreck'] = sheet([dict(id='fen-wreck', turn=t, label=f'wreck {t}') for t in (-28, 150)], 2, (12, 8), 75, **pond); J['gear'] = sheet(F('post', 'eel', 'net'), 5, (3.8, 4.0), 110, **land)
        J['hut'] = sheet([dict(id='fen-hut', turn=t, label=f'hut {t}') for t in (-28, 150)], 2, (9, 9), 100, **pond); J['sunk'] = sheet(F('sunk-house', 'sunk-chim'), 3, (11, 10), 62, **pond); J['sunk-back'] = sheet(F('sunk-house', 'sunk-chim'), 3, (11, 10), 62, turn=140, **pond); J['tower'] = sheet([dict(id='fen-church-tower', turn=t, label=f'tower {t}') for t in (-28, 140)], 2, (11, 19), 60, pitch=25, **pond); J['pump'] = sheet([dict(id='fen-sluice-house', turn=t, label=f'sluice-house {t}') for t in (-20, 30, 160)], 3, (13, 12), 62, **land)
    R = lambda *w: has('reed-', *w)
    low = dict(pond, water=dict(WET, z=-.60))                       # houses stand on the deck, 0.35 higher
    if R():
        J['houses'] = sheet(R('house'), 3, (12.5, 12.5), 55, **low); J['houses-back'] = sheet(R('house'), 3, (12.5, 12.5), 45, turn=150, **low); J['tavern'] = sheet([dict(id='reed-tavern', turn=t, label=f'tavern {t}') for t in (-25, 25, 155)], 3, (18, 16), 50, **low); J['works'] = sheet([dict(id=i, turn=t, label=f'{i[5:]} {t}') for i in ('reed-smokehouse', 'reed-smithy', 'reed-chapel') for t in (-25, 150)], 2, (12, 13), 62, **low); J['quay'] = sheet(R('jetty', 'board', 'rail', 'gate', 'ferry'), 3, (9, 7.5), 80, **pond); J['barge'] = sheet([dict(id='reed-barge', turn=t, label=f'barge {t}') for t in (-25, 150)], 2, (15, 10), 70, **pond); J['rafts'] = sheet(R('raft', 'rowboat'), 2, (7, 6), 110, **pond)
        J['market'] = sheet(R('stall', 'notice', 'stash', 'bench', 'eel', 'net', 'barrels', 'crates', 'basket', 'flower', 'sign', 'lantern'), 5, (4.4, 4.2), 90, ground=(104, 98, 84))
    S = lambda *w: has('sluice-', *w); stone = dict(ground=(58, 62, 62))
    if S():
        w = [k for k in S('wall') if not k.endswith('-low')]; J['s-floors'] = sheet(S('floor', 'channel'), 4, (3.4, 3.2), 130, groundz=-1.3, lift=.05, pitch=50, **stone); J['s-walls'] = sheet(w, 5, (3.0, 4.2), 120, turn=-18, **stone); J['s-walls-back'] = sheet(w, 5, (3.0, 4.2), 90, turn=162, **stone); J['s-walls-low'] = sheet([k for k in S('wall') if k.endswith('-low')], 5, (3.0, 2.2), 120, turn=-18, pitch=50, lift=.1, **stone); J['s-stairs'] = sheet(S('pillar', 'stairs'), 5, (4.0, 5.6), 90, **stone)
        J['s-pipes'] = sheet(S('pipe', 'valve', 'pump', 'gear', 'chain', 'work', 'lamp', 'anchor'), 4, (4.0, 3.8), 110, **stone); J['s-big'] = sheet(S('water-wheel', 'lock', 'ferry'), 2, (9, 8), 90, **stone); J['s-small'] = sheet([k for k in S('barrel', 'crate', 'pot', 'net', 'bones', 'sacks') if '-bit-' not in k], 5, (2.0, 1.9), 190, pitch=42, **stone); J['s-bits'] = sheet([dict(id=k, turn=-28, z=.4, label=k[7:]) for k in S() if '-bit-' in k], 6, (1.2, 1.1), 200, **stone); J['s-hang'] = sheet(S('chandelier'), 1, (5.4, 6.4), 90, pitch=25, lift=.36, **stone)
    try: import fen_scenes; J.update(fen_scenes.scenes(M))
    except ImportError as e: print('no scenes:', e)
    return J
def main():
    J = jobs(); names = sys.argv[1:]
    if not names: return print(*J)
    js = []
    for n in names: j = dict(J[n]); j['out'] = os.path.join(SHOT, f'fen-{n}.png').replace('\\', '/'); js.append(j)
    p = os.path.join(SHOT, 'fen-job.json'); json.dump(js, open(p, 'w')); blender('world_sheet.py', p); os.remove(p); [label(j['out']) for j in js]
if __name__ == '__main__': main()
