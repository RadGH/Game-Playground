"""Icon Kit — contact sheets for the painted ability library (K7b, 2026-12-04) -> iconkit/shots/abilities-painted/

  <blender python> -I iconkit/tools/ability-sheets.py [--raw]

  library-128.jpg      every picture at 128 px with its name, grouped by family
  library-64/48/32.png every picture shrunk from the 256 px file the games load (the check for mush)
  oathwild-bars.png    every Oathwild class's abilities at 48 and 32 px, in tree order, as the action bar shows them
  --raw                also _raw/raw-review.png (not committed): the 1024 source paintings at 160 px with the edge-check score (for picking)
No browser needed (Pillow only).
"""
import sys, os, json
from PIL import Image, ImageDraw, ImageFont

KIT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
ROOT = os.path.dirname(KIT)
OUT = os.path.join(KIT, 'shots', 'abilities-painted')
BG = (22, 20, 18)
INK = (232, 220, 192)


def font(n):
    for f in ('C:/Windows/Fonts/segoeui.ttf', 'C:/Windows/Fonts/arial.ttf', '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'):
        if os.path.exists(f): return ImageFont.truetype(f, n)
    return ImageFont.load_default()


def rounded(im, r):
    m = Image.new('L', im.size, 0)
    ImageDraw.Draw(m).rounded_rectangle([0, 0, im.size[0] - 1, im.size[1] - 1], radius=r, fill=255)
    out = Image.new('RGBA', im.size, (0, 0, 0, 0)); out.paste(im, (0, 0), m)
    return out


def pic(row, px):
    im = Image.open(os.path.join(KIT, row['file'])).convert('RGB')
    return rounded(im.resize((px, px), Image.LANCZOS), max(2, round(px * 0.12)))


def sheet(lib, px, cols, names):
    rows = lib['icons']
    cw = px + (16 if not names else 46)
    ch = px + (16 if not names else 34)
    if names: cw = max(cw, 150)
    nrows = (len(rows) + cols - 1) // cols
    W, H = cols * cw + 24, nrows * ch + 60
    im = Image.new('RGB', (W, H), BG); d = ImageDraw.Draw(im)
    d.text((12, 14), f'Icon Kit ability library — {len(rows)} painted pictures at {px} px' + ('' if px >= 128 else ' (shrunk from the 256 px file)'), fill=INK, font=font(20))
    f = font(12)
    for i, r in enumerate(rows):
        x, y = 12 + (i % cols) * cw + (cw - px) // 2 - 6, 50 + (i // cols) * ch
        p = pic(r, px); im.paste(p, (x, y), p)
        if names:
            t = r['name'][:22]; tw = d.textlength(t, font=f)
            d.text((12 + (i % cols) * cw + (cw - tw) / 2 - 6, y + px + 3), t, fill=INK, font=f)
    return im


def bars(lib, amap):
    classes = json.load(open(os.path.join(ROOT, 'prototypes', 'oathwild', 'data', 'classes.json'), encoding='utf-8'))['classes']
    themes = json.load(open(os.path.join(KIT, 'data', 'themes.json'), encoding='utf-8'))
    by = {r['id']: r for r in lib['icons']}
    lines = []
    for k, c in classes.items():
        spells = []
        for n in c.get('nodes', []):
            if n.get('kind') == 'spell' and n['spell'] not in spells: spells.append(n['spell'])
        if spells: lines.append((k, c.get('name', k), spells))
    W = 210 + max(len(s) for _, _, s in lines) * 56 + 24
    H = 60 + len(lines) * 96
    im = Image.new('RGB', (W, H), BG); d = ImageDraw.Draw(im)
    d.text((12, 14), 'Oathwild action bars, painted ability pictures (48 px and 32 px; the bar under each is the class colour)', fill=INK, font=font(18))
    f = font(14)
    for li, (k, name, spells) in enumerate(lines):
        y = 54 + li * 96
        d.text((12, y + 14), name, fill=INK, font=f)
        col = themes['classes'].get(k, {}).get('glow') or '#c9a24a'
        for i, s in enumerate(spells):
            lid = amap.get(s)
            x = 210 + i * 56
            d.rounded_rectangle([x - 2, y - 2, x + 50, y + 50], radius=8, fill=(26, 21, 15), outline=(90, 74, 50))
            if lid and lid in by:
                p = pic(by[lid], 48); im.paste(p, (x, y), p)
                p2 = pic(by[lid], 32); im.paste(p2, (x + 8, y + 58), p2)
            d.rounded_rectangle([x + 4, y + 48, x + 44, y + 50], radius=1, fill=col)
    return im


def raw_review(lib):
    from importlib import util
    sp = util.spec_from_file_location('fin', os.path.join(KIT, 'tools', 'finish-abilities.py')); fin = util.module_from_spec(sp); sp.loader.exec_module(fin)
    prompts = json.load(open(os.path.join(KIT, 'data', 'ability-prompts.json'), encoding='utf-8'))
    picks = prompts.get('picks', {})
    raw = os.path.join(KIT, '_raw', 'abilities')
    rows = lib['icons']; cols = 12; cw, ch = 170, 236
    im = Image.new('RGB', (cols * cw + 24, ((len(rows) + cols - 1) // cols) * ch + 20), BG); d = ImageDraw.Draw(im); f = font(12)
    for i, r in enumerate(rows):
        pk = picks.get(r['id']); p = os.path.join(raw, f"{r['id']}.{pk}.png" if pk else f"{r['id']}.png")
        x, y = 12 + (i % cols) * cw, 10 + (i // cols) * ch
        if not os.path.exists(p): continue
        s = Image.open(p).convert('RGB'); ring = fin.edge_ring(s.resize((256, 256)))[0]
        im.paste(s.resize((160, 160), Image.LANCZOS), (x, y))
        im.paste(s.resize((32, 32), Image.LANCZOS), (x, y + 166))
        im.paste(s.resize((48, 48), Image.LANCZOS), (x + 40, y + 166))
        d.text((x + 94, y + 168), f'{ring:.1f}', fill=(255, 120, 100) if ring >= fin.RING_LIMIT else INK, font=f)
        d.text((x, y + 216), f"{i}: {r['id']}"[:26], fill=INK, font=f)
    return im


def main():
    os.makedirs(OUT, exist_ok=True)
    lib = json.load(open(os.path.join(KIT, 'data', 'abilities.json'), encoding='utf-8'))
    amap = json.load(open(os.path.join(KIT, 'data', 'ability-maps', 'oathwild.json'), encoding='utf-8'))['map']
    if '--raw' in sys.argv:
        raw_review(lib).save(os.path.join(KIT, '_raw', 'raw-review.png')); print('_raw/raw-review.png (not committed)')
        return
    sheet(lib, 128, 12, True).save(os.path.join(OUT, 'library-128.jpg'), quality=86)
    sheet(lib, 64, 20, False).save(os.path.join(OUT, 'library-64.png'))
    sheet(lib, 48, 24, False).save(os.path.join(OUT, 'library-48.png'))
    sheet(lib, 32, 30, False).save(os.path.join(OUT, 'library-32.png'))
    bars(lib, amap).save(os.path.join(OUT, 'oathwild-bars.png'))
    print('sheets in', OUT)


if __name__ == '__main__':
    main()
