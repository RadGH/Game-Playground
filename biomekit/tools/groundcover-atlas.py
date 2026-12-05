# Biome Kit K11 (2026-12-05): cut the painted ground-cover plants out of their flat key colour and pack them into ONE atlas.
#
#   python biomekit/tools/groundcover-atlas.py [--sheet out.png]
#
# In:  biomekit/ref/groundcover/<id>/painted.png (picked with paint-groundcover.mjs --pick; falls back to b.png, a.png)
# Out: biomekit/textures/groundcover.webp      4 columns x 5 rows of 512 px cells (2048 x 2560), plant bottom-centred
#      biomekit/data/groundcover-atlas.json     per species: cell rect (uv, y up), aspect (width / height of the plant),
#                                               average colour (the ground under far grass is painted with it), coverage
#
# Steps per painting:
#   1. the background is the median of the border; a pixel is background when its colour is the key colour scaled
#      (a shadow of it) — the leftover once the key-coloured part is taken away is small
#   2. keep only the big connected plant (drops a signature, floating seeds, specks)
#   3. the painter's dirt mound / stones at the base: brown-grey pixels in the lowest part are removed and the plant is
#      cut a little above where they end (the stems end in a clean line, sunk into the ground in the game)
#   4. edge colours freed of the key colour (un-blended), cropped, scaled to fit the cell (bottom-centred), colours
#      bled outward under the transparent parts so mip levels don't fringe magenta or black
# Requires PIL + numpy (Blender's python has both).
import json, os, sys
import numpy as np
from PIL import Image, ImageFilter

KIT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
GC = json.load(open(os.path.join(KIT, 'data', 'groundcover.json'), encoding='utf8'))
IDS = list(GC['species'].keys())
COLS, ROWS, CELL, PAD = 4, 5, 512, 10


def src_of(i):
    d = os.path.join(KIT, 'ref', 'groundcover', i)
    for n in ('painted.png', 'b.png', 'c.png', 'a.png'):
        if os.path.exists(os.path.join(d, n)):
            return os.path.join(d, n)
    raise SystemExit('no painting for ' + i)


def label(mask):
    """Connected components (4-neighbour) without scipy: union-find on runs."""
    h, w = mask.shape
    lab = np.zeros((h, w), np.int32)
    parent = [0]
    def find(a):
        while parent[a] != a:
            parent[a] = parent[parent[a]]; a = parent[a]
        return a
    nxt = 1
    for y in range(h):
        row = mask[y]
        x = 0
        while x < w:
            if not row[x]:
                x += 1; continue
            x0 = x
            while x < w and row[x]: x += 1
            ids = set()
            if y > 0:
                above = lab[y - 1, x0:x]
                ids = set(int(v) for v in np.unique(above) if v)
            if ids:
                roots = sorted(set(find(v) for v in ids))
                r = roots[0]
                for o in roots[1:]: parent[o] = r
            else:
                parent.append(nxt); r = nxt; nxt += 1
            lab[y, x0:x] = r
    roots = np.array([find(i) for i in range(len(parent))], np.int32)
    return roots[lab]


def cut(path):
    im = np.asarray(Image.open(path).convert('RGB')).astype(np.float32)
    h, w, _ = im.shape
    border = np.concatenate([im[:8].reshape(-1, 3), im[-8:].reshape(-1, 3), im[:, :8].reshape(-1, 3), im[:, -8:].reshape(-1, 3)])
    bg = np.median(border, axis=0)
    bn = bg / (np.linalg.norm(bg) + 1e-6)
    k = (im @ bn)                                          # how much of the key colour is in the pixel
    resid = np.linalg.norm(im - k[..., None] * bn, axis=2)  # what is left once the key colour is taken away
    kk = k / (np.linalg.norm(bg) + 1e-6)
    a = np.clip((resid - 22) / 40, 0, 1)
    a[kk < 0.42] = np.maximum(a[kk < 0.42], np.clip((0.55 - kk[kk < 0.42]) / 0.2, 0, 1))   # dark painted parts stay
    # 2. the main plant only
    m = a > 0.5
    lab = label(m)
    ids, counts = np.unique(lab[lab > 0], return_counts=True)
    if len(ids):
        big = counts.max()
        keep = np.isin(lab, ids[counts >= big * 0.004])
        a = a * (keep | (a <= 0.5))
        # soft pixels next to removed specks go too
        a[(a <= 0.5) & ~np.asarray(Image.fromarray((keep * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(5)), bool)] = 0
    ys, xs = np.nonzero(a > 0.5)
    y0, y1 = ys.min(), ys.max()
    # 3. the dirt mound: brown / grey (not green, not yellow, not a flower colour) in the lowest 35 % of the plant
    r, g, b = im[..., 0], im[..., 1], im[..., 2]
    mx, mn = im.max(axis=2), im.min(axis=2)
    sat = (mx - mn) / (mx + 1e-6)
    greenish = (g >= r * 0.92) & (g > b)
    yellow = (r > 150) & (g > 120) & (b < g * 0.75)
    soil = (a > 0.5) & ~greenish & ~yellow & ((sat < 0.42) | ((r > g) & (g > b) & (r - b > 25) & (r < 200)))
    low = int(y1 - (y1 - y0) * 0.35)
    soil[:low] = False
    rows = soil.sum(axis=1) / np.maximum(1, (a > 0.5).sum(axis=1))
    base = y1
    band = np.nonzero(rows[low:] > 0.22)[0]
    if len(band):
        base = low + band.min() + 4            # cut just under where the soil starts (the stems end there)
        a[base:] = 0
        a[soil] = 0
    # 4. un-blend the edges from the key colour, crop, fit
    al = np.clip(a, 0, 1)[..., None]
    shade = np.clip(kk, 0.3, 1.2)[..., None] * bg
    col = np.where(al > 0.02, (im - (1 - al) * shade) / np.maximum(al, 0.02), im)
    col = np.clip(col, 0, 255)
    ys, xs = np.nonzero(a > 0.3)
    x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max()
    rgba = np.dstack([col, a * 255]).astype(np.uint8)[y0:y1 + 1, x0:x1 + 1]
    return Image.fromarray(rgba, 'RGBA'), (x1 - x0 + 1) / (y1 - y0 + 1)


def bleed(img, n=24):
    """Spread colour under the transparent parts (alpha untouched) so mipmaps don't fringe."""
    arr = np.asarray(img).astype(np.float32)
    rgb, a = arr[..., :3].copy(), arr[..., 3] > 8
    known = a.copy()
    for _ in range(n):
        if known.all(): break
        acc = np.zeros_like(rgb); cnt = np.zeros(known.shape, np.float32)
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (-1, -1), (1, -1), (-1, 1)):
            sk = np.roll(np.roll(known, dy, 0), dx, 1); sr = np.roll(np.roll(rgb, dy, 0), dx, 1)
            acc += sr * sk[..., None]; cnt += sk
        new = (~known) & (cnt > 0)
        rgb[new] = acc[new] / cnt[new][:, None]
        known |= new
    rgb[~known] = rgb[known].mean(axis=0)
    out = np.dstack([rgb, arr[..., 3]]).astype(np.uint8)
    return Image.fromarray(out, 'RGBA')


def main():
    atlas = Image.new('RGBA', (COLS * CELL, ROWS * CELL), (0, 0, 0, 0))
    meta = {'_doc': 'Made by tools/groundcover-atlas.py from the picked paintings in ref/groundcover/ — do not edit. rect = [u0, v0, u1, v1] of the plant inside textures/groundcover.webp (v up, three.js flipY), aspect = plant width / height, color = its average colour (sRGB), cover = share of the rect the plant covers.', 'size': [COLS * CELL, ROWS * CELL], 'species': {}}
    for n, i in enumerate(IDS):
        img, aspect = cut(src_of(i))
        inner = CELL - 2 * PAD
        s = min(inner / img.width, inner / img.height)
        tw, th = max(1, round(img.width * s)), max(1, round(img.height * s))
        img = img.resize((tw, th), Image.LANCZOS)
        cell = Image.new('RGBA', (CELL, CELL), (0, 0, 0, 0))
        ox, oy = (CELL - tw) // 2, CELL - PAD - th
        cell.paste(img, (ox, oy))
        cell = bleed(cell)
        cx, cy = (n % COLS) * CELL, (n // COLS) * CELL
        atlas.paste(cell, (cx, cy))
        arr = np.asarray(img).astype(np.float32); al = arr[..., 3] / 255
        avg = (arr[..., :3] * al[..., None]).sum(axis=(0, 1)) / max(1e-6, al.sum())
        W, H = COLS * CELL, ROWS * CELL
        u0, u1 = (cx + ox) / W, (cx + ox + tw) / W
        v1, v0 = 1 - (cy + oy) / H, 1 - (cy + oy + th) / H
        meta['species'][i] = {'rect': [round(u0, 5), round(v0, 5), round(u1, 5), round(v1, 5)], 'aspect': round(tw / th, 3),
                               'color': '#%02x%02x%02x' % tuple(int(round(c)) for c in avg), 'cover': round(float(al.mean()), 3)}
        print(f'{i:14s} aspect {tw / th:.2f} cover {al.mean():.2f} colour {meta["species"][i]["color"]}')
    atlas.save(os.path.join(KIT, 'textures', 'groundcover.webp'), 'WEBP', quality=88, method=6)
    # the phone tier's half-size atlas
    atlas.resize((COLS * CELL // 2, ROWS * CELL // 2), Image.LANCZOS).save(os.path.join(KIT, 'textures', 'groundcover-half.webp'), 'WEBP', quality=88, method=6)
    json.dump(meta, open(os.path.join(KIT, 'data', 'groundcover-atlas.json'), 'w', encoding='utf8'), indent=1)
    if '--sheet' in sys.argv:
        out = sys.argv[sys.argv.index('--sheet') + 1]
        bgc = Image.new('RGBA', atlas.size, (70, 80, 60, 255)); bgc.alpha_composite(atlas)
        bgc.convert('RGB').resize((atlas.width // 2, atlas.height // 2)).save(out)
    print('atlas', atlas.size)


if __name__ == '__main__':
    main()
