#!/usr/bin/env python3
"""Cut a four-view turnaround sheet into four pictures that agree exactly (Meshy multi-image input).

    python3 -I model-library/tools/crop.py <id>     → ref/<id>/{front,left,back,right}.png

Finds the figures as runs of columns that differ from the flat background, keeps the SAME vertical band for all four
(tops of heads and soles aligned on the sheet), and centres each on a 3:4 canvas of the background colour.
"""
import os, sys
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
cid = sys.argv[1]
d = os.path.join(ROOT, 'ref', cid)
im = Image.open(os.path.join(d, 'turnaround.png')).convert('RGB')
W, H = im.size
px = im.load()
bg = tuple(sum(px[x, y][i] for x, y in [(2, 2), (W - 3, 2), (2, H - 3), (W - 3, H - 3)]) // 4 for i in range(3))
def ink(p): return sum(abs(p[i] - bg[i]) for i in range(3)) > 40
cols = [any(ink(px[x, y]) for y in range(0, H, 2)) for x in range(W)]
rows = [any(ink(px[x, y]) for x in range(0, W, 2)) for y in range(H)]
runs, start = [], None
for x, c in enumerate(cols + [False]):
    if c and start is None: start = x
    if not c and start is not None:
        if x - start > 12: runs.append([start, x])
        start = None
# merge runs split by a gap narrower than 25 px (an arm a few pixels off the body)
merged = []
for r in runs:
    if merged and r[0] - merged[-1][1] < 25: merged[-1][1] = r[1]
    else: merged.append(r)
# figures that touch (a ragged cloak): split the widest run at its emptiest column in the middle third
inkc = [sum(ink(px[x, y]) for y in range(0, H, 3)) for x in range(W)]
while len(merged) < 4:
    a, b = max(merged, key=lambda r: r[1] - r[0])
    lo, hi = a + (b - a) // 3, b - (b - a) // 3
    cut = min(range(lo, hi), key=lambda x: inkc[x])
    i = merged.index([a, b]); merged[i:i + 1] = [[a, cut], [cut + 1, b]]
if len(merged) != 4:
    sys.exit(f'{cid}: found {len(merged)} figures, not 4: {merged} — crop by hand or redraw')
top = rows.index(True); bot = H - rows[::-1].index(True)
band = bot - top
for name, (a, b) in zip(['front', 'left', 'back', 'right'], merged):
    h = int(band * 1.08); w = max(int(h * 3 / 4), (b - a) + 20)
    canvas = Image.new('RGB', (w, h), bg)
    fig = im.crop((a, top, b, bot))
    canvas.paste(fig, ((w - (b - a)) // 2, (h - band) // 2))
    canvas.save(os.path.join(d, f'{name}.png'))
print(f'{cid}: 4 views, figures {[b - a for a, b in merged]} px wide, {band} px tall')
