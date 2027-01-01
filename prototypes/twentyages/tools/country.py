# Paints the country map of the Long March (assets/country.webp): relief, climates, woods, rivers, sea. python tools/country.py <out.webp> [preview.png]
import sys, numpy as np
from PIL import Image, ImageFilter, ImageDraw
W, H, K = 1800, 660, 1; rng = np.random.default_rng(21)
def smooth(a): return a * a * a * (a * (a * 6 - 15) + 10)
def noise(fx, fy, seed):
    r = np.random.default_rng(seed); g = r.random((fy + 2, fx + 2)) * 6.283; x = np.linspace(0, fx, W, endpoint=False); y = np.linspace(0, fy, H, endpoint=False); X, Y = np.meshgrid(x, y); i, j = X.astype(int), Y.astype(int); u, v = X - i, Y - j
    def d(a, b): t = g[j + b, i + a]; return np.cos(t) * (u - a) + np.sin(t) * (v - b)
    s, t = smooth(u), smooth(v); return (d(0, 0) * (1 - s) + d(1, 0) * s) * (1 - t) + (d(0, 1) * (1 - s) + d(1, 1) * s) * t
def fbm(f, seed, o=6, ridge=False):
    a = np.zeros((H, W)); amp = 1
    for k in range(o): n = noise(int(f * 2.7 * 2 ** k), int(f * 2 ** k), seed + k); a += amp * ((1 - np.abs(n) * 2.2) if ridge else n * 1.5); amp *= .5
    return a
X, Y = np.meshgrid(np.linspace(0, 1, W), np.linspace(0, 1, H))
edge = np.minimum.reduce([X * 2.7, (1 - X) * 2.7, Y, 1 - Y]); land = np.clip(edge * 5, 0, 1) * .75 + fbm(3, 5) * .42 - .28
land -= .55 * np.exp(-(((X - .47) / .07) ** 2 + ((Y - .08) / .24) ** 2)) + .5 * np.exp(-(((X - .30) / .05) ** 2 + ((Y - .95) / .2) ** 2)) + .42 * np.exp(-(((X - .71) / .045) ** 2 + ((Y - .97) / .25) ** 2))
mount = np.exp(-(((X - .20) / .07) ** 2 + ((Y - .22) / .16) ** 2)) + 1.1 * np.exp(-(((X - .40) / .09) ** 2 + ((Y - .82) / .13) ** 2)) + 1.1 * np.exp(-(((X - .60) / .06) ** 2 + ((Y - .24) / .17) ** 2)) + 1.3 * np.exp(-(((X - .90) / .07) ** 2 + ((Y - .48) / .34) ** 2)) + .8 * np.exp(-(((X - .78) / .05) ** 2 + ((Y - .2) / .14) ** 2))
h = np.maximum(land, -.35) * .9 + np.clip(land * 3, 0, 1) * (np.clip(mount, 0, 1.3) * (fbm(7, 40, 6, True) * .62 + .1) + fbm(10, 70) * .04)
# rivers: cut along wandering lines down to the sea
def river(p, w=5):
    im = Image.new('L', (W, H)); d = ImageDraw.Draw(im); pts = []
    for a, b in zip(p, p[1:]):
        for t in np.linspace(0, 1, 30): pts.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))
    n = len(pts); pts = [(x * W + 16 * np.sin(i * .33 + p[0][0] * 9) + 9 * np.sin(i * .71), y * H + 11 * np.cos(i * .41)) for i, (x, y) in enumerate(pts)]
    for i in range(n - 1): r = w * (.35 + .65 * i / n); d.line([pts[i], pts[i + 1]], fill=255, width=max(2, int(r))); d.ellipse([pts[i][0] - r / 2, pts[i][1] - r / 2, pts[i][0] + r / 2, pts[i][1] + r / 2], fill=255)
    return np.asarray(im.filter(ImageFilter.GaussianBlur(1)), float) / 255
riv = np.maximum.reduce([river([(.21, .3), (.27, .42), (.31, .6), (.30, .95)], 9), river([(.59, .32), (.54, .36), (.49, .25), (.47, .1)], 9), river([(.43, .74), (.47, .62), (.5, .36), (.48, .2)], 7), river([(.86, .5), (.8, .62), (.73, .72), (.71, .96)], 9)])
sea = land < 0; gy, gx = np.gradient(np.where(sea, 0, h) * 235); nz = 1 / np.sqrt(gx ** 2 + gy ** 2 + 1); shade = np.clip((-gx * -.55 - gy * -.62) * nz * -1 * -1 + nz * .62, 0, 1.4)
warp = fbm(4, 99) * .07; cx = X + warp; cy = Y + fbm(4, 120) * .12
def band(c, w, y=None, hh=1): b = np.exp(-((cx - c) / w) ** 4); return b if y is None else b * np.exp(-((cy - y) / hh) ** 4)
C = [((96, 128, 58), .5 + 0 * X), ((84, 132, 56), band(.1, .11)), ((70, 112, 52), band(.28, .09, .7, .4)), ((220, 228, 236), 3 * band(.22, .1, .1, .24)), ((166, 104, 46), 1.6 * band(.36, .09, .35, .3)), ((84, 100, 58), 1.4 * band(.5, .07, .55, .3)), ((220, 228, 236), 2.6 * band(.62, .09, .06, .2)), ((52, 104, 46), 1.5 * band(.6, .075, .74, .3)), ((196, 160, 86), 2.2 * band(.74, .09, .6, .45)), ((182, 128, 68), 1.4 * band(.75, .08, .25, .2)), ((74, 66, 68), 3 * band(.93, .115))]
tot = sum(w for _, w in C); col = sum(np.array(c, float)[None, None] * (w / tot)[..., None] for c, w in C)
ash = np.clip(3 * band(.93, .115) / tot, 0, 1); rock = np.clip((h - .62) * 3.2, 0, 1)[..., None]; col = col * (1 - rock * .75) + np.array([128, 118, 106.]) * rock * .75; snow = np.clip((h - .98) * 5, 0, 1)[..., None] * (1 - ash[..., None]); col = col * (1 - snow) + np.array([236, 240, 244.]) * snow
col *= (1 + fbm(24, 200, 4) * .16)[..., None]; col *= (.42 + shade * .92)[..., None]
shore = np.clip(1 - land / .035, 0, 1)[..., None] * .55; col = col * (1 - shore) + np.array([206, 184, 130.]) * shore
depth = np.clip(-land / .28, 0, 1)[..., None]; wat = np.array([78, 138, 150.]) * (1 - depth) + np.array([24, 62, 90.]) * depth; wat *= (1 + fbm(30, 300, 3) * .1)[..., None]; foam = np.exp(-((land + .012) / .007) ** 2)[..., None] * .5; wat = wat * (1 - foam) + 225 * foam
a = np.clip((-land) / .006 + .5, 0, 1)[..., None]; r = (riv * (land > -.01))[..., None] * .92; col = col * (1 - r) + np.array([66, 122, 142.]) * r; out = col * (1 - a) + wat * a
im = Image.fromarray(np.clip(out, 0, 255).astype('uint8')).convert('RGBA'); d = ImageDraw.Draw(im, 'RGBA'); wood = fbm(9, 400)
trees = [(rng.random() * W, rng.random() * H) for _ in range(15000)]; trees.sort(key=lambda p: p[1])
for x, y in trees:
    i, j = int(x), int(y); cxx = float(cx[j, i])
    if land[j, i] < .05 or riv[max(0, j - 4):j + 5, max(0, i - 4):i + 5].max() > .2 or h[j, i] > .72: continue
    want = .02 if cxx < .68 else .42 if cxx < .84 else .62; want = .12 if snow[j, i] > .1 else want
    if wood[j, i] < want: continue
    c = col[j, i]; white = c.min() > 150; s = rng.uniform(3.2, 5.4); pine = white or cy[j, i] < .3; base = np.array([46, 84, 40.]) if not (.31 < cxx < .43 and cy[j, i] < .62) else np.array([168, 84, 30.]) * rng.uniform(.8, 1.1)
    if cxx > .84: base = np.array([54, 46, 44.])
    elif cxx > .68: base = np.array([96, 104, 46.])
    b = tuple((base * rng.uniform(.8, 1.15)).astype(int)); hi = tuple(np.minimum(255, (np.array(b) * (1.9 if white else 1.45) + (40 if white else 0))).astype(int)); d.ellipse([x - s * .7, y - s * .2, x + s * 1.9, y + s * .75], fill=(10, 14, 8, 70))
    if pine: d.polygon([(x - s * .8, y + s * .3), (x, y - s * 2), (x + s * .8, y + s * .3)], fill=b + (255,)); d.polygon([(x - s * .8, y + s * .3), (x, y - s * 2), (x - s * .1, y + s * .3)], fill=hi + (255,))
    else: d.ellipse([x - s, y - s * 1.5, x + s, y + s * .4], fill=b + (255,)); d.ellipse([x - s * .85, y - s * 1.45, x + s * .25, y - s * .35], fill=hi + (255,))
im = im.convert('RGB').filter(ImageFilter.UnsharpMask(2, 60, 2)); v = 1 - .35 * np.clip((np.maximum(np.abs(X - .5) * 2, np.abs(Y - .5) * 2) - .86) / .14, 0, 1); im = Image.fromarray((np.asarray(im, float) * v[..., None]).astype('uint8')); im.save(sys.argv[1], quality=86)
if len(sys.argv) > 2: im.save(sys.argv[2])
