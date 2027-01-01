"""Contact sheets and staged scenes of the world packs.  python tools/art/world_sheets.py <name ...>   (no name = list them). Pictures: shots/art/world-<name>.png"""
import json, math, os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.normpath(os.path.join(HERE, '../..')); SHOT = os.path.join(ROOT, 'shots', 'art'); sys.path.insert(0, HERE); sys.dont_write_bytecode = True
from PIL import Image, ImageDraw, ImageFont
from world_build import blender
def label(path):
    L = json.load(open(path + '.labels.json')); os.remove(path + '.labels.json')
    if not L: return
    im = Image.open(path).convert('RGB'); d = ImageDraw.Draw(im); W, H = im.size; cols = len({round(l['x'], 4) for l in L}); f = ImageFont.truetype('C:/Windows/Fonts/segoeuib.ttf', max(11, min(20, int(W / cols / 10))))
    for l in L: d.text((l['x'] * W, l['y1'] * H - 4), l['text'], font=f, fill=(255, 255, 255), stroke_width=2, stroke_fill=(24, 22, 26), anchor='mb')
    im.save(path)
def sheet(ids, cols, cell, px, turn=-28, **k):
    it = [dict(id=i, turn=turn, label=i.split('-', 1)[1]) if isinstance(i, str) else i for i in ids]; rows = math.ceil(len(it) / cols); return dict(dict(items=it, cols=cols, cell=cell, px=px, width=round(cell[0] * cols * px), height=round(cell[1] * rows * px)), **k)
def jobs():
    M = json.load(open(os.path.join(ROOT, 'assets/models/manifest-world.json'))); J = {}
    C = [k for k in M if k.startswith('crypt-')]; has = lambda *w: [k for k in C if any(x in k for x in w)]; stone = dict(ground=(74, 72, 80))
    fl = has('floor') + [k for k in C if k.startswith('crypt-pit')]; J['crypt-floors'] = sheet(fl, 4, (3.4, 3.0), 130, groundz=-.3, lift=.05, pitch=50, **stone)
    wl = [k for k in C if k.startswith('crypt-wall') and not k.endswith('-low')]; lo = [k for k in C if k.startswith('crypt-wall') and k.endswith('-low')]
    J['crypt-pits'] = sheet([dict(id=k, turn=t, label=f'{k} {t}') for k in C if k.startswith('crypt-pit') for t in (150, 200)], 2, (3.4, 4.0), 110, groundz=-2.6, lift=-.2, pitch=50, **stone); J['crypt-walls'] = sheet(wl, 5, (3.0, 4.2), 120, turn=-18, **stone); J['crypt-walls-back'] = sheet(wl, 5, (3.0, 4.2), 90, turn=162, **stone); J['crypt-walls-low'] = sheet(lo, 5, (3.0, 2.2), 120, turn=-18, pitch=50, lift=.1, **stone)
    J['crypt-doors'] = sheet(has('arch', 'door', 'gate') and [k for k in has('arch', 'door', 'gate') if 'cobweb' not in k], 4, (4.6, 4.4), 90, turn=-18, **stone); J['crypt-pillars'] = sheet(has('pillar', 'stairs'), 5, (4.0, 5.6), 90, groundz=-2.9 if False else 0, **stone)
    J['crypt-tombs'] = sheet(has('sarco', 'coffin', 'altar', 'throne') , 4, (3.4, 3.0), 120, pitch=45, **stone); J['crypt-small'] = sheet([k for k in has('urn', 'crate', 'barrel', 'bones', 'candles', 'brazier') if 'bit' not in k], 5, (1.9, 1.8), 200, pitch=42, **stone); J['crypt-bits'] = sheet([dict(id=k, turn=-28, z=.4, label=k[6:]) for k in has('-bit-')], 6, (1.2, 1.1), 200, **stone)
    J['crypt-figures'] = sheet(has('statue', 'book-', 'skull-', 'chains-wall', 'waystone'), 4, (4.4, 3.4), 110, **stone); J['crypt-chests'] = sheet(has('chest'), 3, (2.1, 2.0), 260, pitch=40, **stone); J['crypt-hang'] = sheet(has('chandelier', 'chains-hook', 'cobweb', 'bell'), 3, (5.4, 6.4), 90, pitch=25, lift=.36, **stone)
    try: import world_scenes; J.update(world_scenes.scenes(M, sheet))
    except ImportError as e: print('no scenes:', e)
    return J
def main():
    J = jobs(); names = sys.argv[1:]
    if not names: return print(*J)
    js = []
    for n in names: j = dict(J[n]); j['out'] = os.path.join(SHOT, f'world-{n}.png').replace('\\', '/'); js.append(j)
    p = os.path.join(SHOT, 'world-job.json'); json.dump(js, open(p, 'w')); blender('world_sheet.py', p); os.remove(p); [label(j['out']) for j in js]
if __name__ == '__main__': main()
