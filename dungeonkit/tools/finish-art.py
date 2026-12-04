# Dungeon Kit K4 (2026-12-04): the painted sheets from tools/paint-art.mjs (dungeonkit/_raw/art) made seamless and shipped.
#   python dungeonkit/tools/finish-art.py        (Pillow + numpy: Blender's own Python on the Windows PC, tools/env.sh $PY)
# Out: art/props-atlas.webp — 16 material cells of 512 px (448 painted + a 32 px wrapped gutter each side, so the
#      shader's fract() repeat and its mip levels never bleed into the next cell); art/props-atlas.json the cell table;
#      art/surfaces/<id>.webp — 1024 px seamless wall / floor sheets (each repeats on its own).
import os, json
import numpy as np
from PIL import Image, ImageFilter

KIT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
RAW, OUT = os.path.join(KIT, '_raw', 'art'), os.path.join(KIT, 'art')
# cell order = the atlas layout (row-major, 4 x 4); each: the raw picked, and how much of its middle to keep
# (some pictures came back with a painted frame: their clean middle is used)
CELLS = [
    ('wood', 'wood', 1.0), ('timber', 'timber', 1.0), ('iron', 'iron', 0.62), ('gold', 'gold', 1.0),
    ('stone', 'stone', 1.0), ('bone', 'bone.b', 1.0), ('cloth', 'cloth.b', 1.0), ('leather', 'leather.b', 0.6),
    ('wax', 'wax', 0.62), ('embers', 'embers', 1.0), ('moss', 'moss', 1.0), ('crystal', 'crystal.b', 1.0),
    ('rock', 'cave-wall', 1.0), ('dark-stone', 'keep-wall', 1.0), ('soil', 'cave-floor.b', 0.5), ('ash', 'lair-wall', 1.0),
]
SURFACES = []   # (the walls and floors use the atlas cells rock, dark-stone, soil and ash: one material for the whole shell)
CELL, GUT, N = 512, 32, 4

def load(name, keep):
    im = Image.open(os.path.join(RAW, name + '.png')).convert('RGB')
    if keep < 1:
        w, h = im.size; cw, ch = int(w * keep), int(h * keep)
        im = im.crop(((w - cw) // 2, (h - ch) // 2, (w + cw) // 2, (h + ch) // 2))
    return im

def seamless(im, size):
    """Blend the picture with itself shifted half a turn: the shifted copy has no seam in the middle, the original has
    none at the edges; a soft mask takes the original in the middle and the shifted copy near the edges."""
    im = im.resize((size, size), Image.LANCZOS)
    # flatten the picture's slow light changes (painted vignettes, a darker rim): divide by a wide blur, keep the mean
    a = np.asarray(im, dtype=np.float32)
    low = np.asarray(im.filter(ImageFilter.GaussianBlur(size / 7)), dtype=np.float32) + 1
    a = a / low * low.reshape(-1, 3).mean(0)
    b = np.roll(np.roll(a, size // 2, 0), size // 2, 1)
    t = np.linspace(-1, 1, size)
    m1 = np.clip((1 - np.abs(t)) / 0.22, 0, 1) ** 1.5   # 1 over most of it, falling to 0 only in the outer band
    m = np.minimum.outer(m1, m1)[..., None]
    out = a * m + b * (1 - m)
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8))

os.makedirs(OUT, exist_ok=True)
atlas = Image.new('RGB', (CELL * N, CELL * N))
table = {}
for i, (cid, raw, keep) in enumerate(CELLS):
    inner = CELL - 2 * GUT
    tile = seamless(load(raw, keep), inner)
    # the gutter: the tile wrapped round itself (3 x 3, cropped)
    big = Image.new('RGB', (inner * 3, inner * 3))
    for dx in range(3):
        for dy in range(3): big.paste(tile, (dx * inner, dy * inner))
    cell = big.crop((inner - GUT, inner - GUT, inner * 2 + GUT, inner * 2 + GUT))
    cx, cy = i % N, i // N
    atlas.paste(cell, (cx * CELL, cy * CELL))
    table[cid] = {'cell': [cx, cy]}
atlas.save(os.path.join(OUT, 'props-atlas.webp'), quality=88, method=6)
json.dump({'_doc': 'Dungeon Kit K4 painted material atlas (tools/finish-art.py): 4 x 4 cells of 512 px, each 448 px painted + a 32 px wrapped gutter. A part names its cell in the model (glTF TEXCOORD_1 = [cx, cy]) and repeats inside it (js/art.js atlas shader).',
           'size': CELL * N, 'cell': CELL, 'gutter': GUT, 'n': N, 'cells': table}, open(os.path.join(OUT, 'props-atlas.json'), 'w'), indent=1)
for sid, raw, keep in SURFACES:
    pass
print('atlas', len(table), 'cells')

# the cave mouth's own small sheet (Oathwild's open world draws it as a plain textured model, not with the atlas shader):
# rock, timber, ash and moss cells, 2 x 2, each with its gutter
mini = Image.new('RGB', (1024, 1024))
for i, cid in enumerate(['rock', 'timber', 'ash', 'moss']):
    cx, cy = table[cid]['cell']
    mini.paste(atlas.crop((cx * CELL, cy * CELL, (cx + 1) * CELL, (cy + 1) * CELL)), ((i % 2) * CELL, (i // 2) * CELL))
mini.save(os.path.join(OUT, 'cave-mouth.png'))
print('cave-mouth sheet')
