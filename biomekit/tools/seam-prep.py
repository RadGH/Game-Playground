# Biome Kit — prepare a painted picture for seam repainting (tools/fal-textures.mjs --tile):
# ref/<id>/painted.png rolled by half both ways (its old edges now meet in a cross in the middle, its middle is now
# on the edges, so the edges already wrap) → ref/<id>/rolled.png, and a white cross over that seam → ref/<id>/mask.png.
# The model repaints only the cross; the edges stay as painted, so the result repeats with no seam and no ghosting.
#   D:/blender/blender-5.2.2-windows-x64/5.2/python/bin/python.exe biomekit/tools/seam-prep.py <id…>
import os, sys
import numpy as np
from PIL import Image, ImageFilter

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
N, BAND = 1024, 88            # half-width of the repainted band (px of 1024)
for id in sys.argv[1:]:
    d = os.path.join(ROOT, 'ref', id)
    a = np.asarray(Image.open(os.path.join(d, 'painted.png')).convert('RGB').resize((N, N), Image.LANCZOS))
    Image.fromarray(np.roll(a, (N // 2, N // 2), (0, 1))).save(os.path.join(d, 'rolled.png'))
    rng = np.random.default_rng(sum(map(ord, id)))
    yy, xx = np.mgrid[0:N, 0:N]
    wob = lambda: np.asarray(Image.fromarray((rng.random((8, 8)) * 255).astype(np.uint8)).resize((N, N), Image.BICUBIC), np.float32) / 255 * 2 - 1
    m = (np.abs(xx - N / 2) < BAND + 24 * wob()) | (np.abs(yy - N / 2) < BAND + 24 * wob())   # a wobbly cross
    Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(6)).save(os.path.join(d, 'mask.png'))
    print(id, 'ready')
