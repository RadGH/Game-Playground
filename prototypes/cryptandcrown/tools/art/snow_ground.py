"""Paints the grounds of act 3:  python -B tools/art/snow_ground.py   ->  assets/ground/snow.webp + snow.json
Same format as moor.webp and fen.webp: 4 x 4 tiles of 512 px, each repeats on all sides and covers 4 x 4 m. Look at shots/art/snow-ground.png (every tile laid 2 x 2).
Rule of the act: snow is never pure white, its hollows are blue; what people have walked on is greyer and darker; rock, mud and deep ice are the dark tiles. Low contrast everywhere, so monsters stand out.
"""
import json, math, os, sys
import numpy as np
from concurrent.futures import ProcessPoolExecutor
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); sys.dont_write_bytecode = True
from PIL import Image
import world_atlas as WA
import fen_ground as FG
WA.MOSS[:] = ['#7893ba', '#a2bad6', '#c6d8ea', '#e2ecf6', '#f6fafd']
from world_ground import W, f, Brush, col, cells, earth, pebbles, grass, leaves, stones, rects, even, shrink, A, blur, soft, mix, relief, paintly, mossy, cracks, fbm, ramp, hexc, masonry, OUT, ROOT
from fen_ground import planks, prints
SNOW = ['#7391ba', '#9db6d4', '#c0d2e5', '#d9e5f0', '#eff5fa']; TROD = ['#5f7aa0', '#8499b6', '#a7b6c9', '#c3ced9', '#dbe2e9']; STRAW = ['#4a4942', '#7a7564', '#a69e85', '#cec5a8', '#ebe4cf']; STONE = ['#1f2732', '#3b4655', '#5a6777', '#808e9c', '#aab6c1']
MUD = ['#1d1d22', '#35353a', '#504f53', '#6e6d6e', '#8f8f8f']; ICE = ['#1a3a50', '#33607b', '#5585a0', '#82abbf', '#b9d5e0']; DEEP = ['#0a1623', '#12283a', '#1f3d53', '#335a72', '#5c879c']; WHITE = ['#5f8cae', '#88aec8', '#aecbdc', '#cfe1ea', '#eef6f9']; WOODG = ['#25262a', '#424348', '#63646a', '#888a8f', '#b0b3b7']
def snow(seed, cols=SNOW, big=.50, drift=1.):
    """Soft snow: wide hollows, faint ripples of wind that all run one way, a few sparkles."""
    X, Y = np.meshgrid((np.arange(W) + .5) / W, (np.arange(W) + .5) / W); a, b, c = f(3, seed, 2), f(8, seed + 1, 2), f(70, seed + 2, 2); q = f(2, seed + 3, 2); rip = np.sin((Y * 11 + X + q * 2.0 + b * .8) * 2 * np.pi) * soft(f(3, seed + 4, 2), .45, .72) * drift; img = relief(a * 26 + b * 6 + rip * 1.5 + c * .8, .60 + (a - .5) * big + (b - .5) * .16 + rip * .035, cols, .22, 14, .35); r = np.random.default_rng(seed); s = np.zeros((W, W)); s[r.integers(2, W - 2, 130), r.integers(2, W - 2, 130)] = 1; return mix(img, '#ffffff', np.clip(blur(s, .7) * 7, 0, .8))
def tracks(seed, n, img, cols=TROD, k=1.):
    """Feet have gone over it: hollows with a soft rim, darker and bluer inside."""
    h = prints(seed, n) + prints(seed + 1, n) * .7; d = np.clip(-h / 7, 0, 1); return mix(A.shade(img, 1 + np.clip(h, 0, 3) * .006), ramp(.20 + .2 * f(20, seed + 2, 2), cols), d * .50 * k)
def lie(seed, lo=.50, hi=.66, n=9):
    """Where snow has stayed: many small patches with soft edges, so no big shape repeats."""
    return soft(f(n, seed, 2) * .62 + f(n * 3, seed + 1, 2) * .38, lo, hi)
def forks(seed, n=5, w=2.2, lo=.40, hi=.55):
    """Straight cracks that fork and end, like real ones in ice."""
    e, t, _ = cells(n, seed, .95, 1, 14); return soft(w - e, 0, 1.6) * soft(f(5, seed + 1, 2), lo, hi)
def fresh(): return snow(201)
def trodden(): g = f(4, 213, 3); img = mix(snow(211, TROD, .4, 0), snow(212), soft(g, .55, .75) * .6); k = f(26, 214, 3); return tracks(215, 46, A.shade(img, 1 + (k - .5) * .16))
def snow_grass(): m = lie(223, .46, .66, 7); g = mix(snow(221), ramp(.3 + .5 * f(12, 224, 3), ['#4c5a6c', '#77838d', '#9fa69f', '#c3c5b6']), m * .35); g = grass(g, 225, 560, (16, 32), STRAW, 2.8, m, shadow=True); return grass(g, 226, 120, (14, 26), ['#33403f', '#56655c', '#7f8b78', '#aeb59c'], 2.4, soft(f(4, 227), .5, .7))
def rock_(seed, cols=STONE): g, k, s = f(3, seed, 4), f(8, seed + 1, 4), f(60, seed + 2, 2); cr = forks(seed + 3, 6, 2.0, .45, .6) * .6; e, t, _ = cells(5, seed + 4, .95, 1.4, 40); ed = soft(e, 0, 26); return relief(g * 40 + k * 18 + blur(t, 4) * 26 + ed * 5 + s * 2 - cr * 10, .30 + (g - .5) * .4 + blur(t, 3) * .24 + (k - .5) * .3 - cr * .2, cols, .34, 9, .5), g * .5 + blur(t, 4) * .3 + k * .2, ed
def snow_rock(): img, lev, ed = rock_(231); m = soft(1 - lev + .12 * (1 - ed) + (f(14, 238, 3) - .5) * .5, .46, .68); return mix(img, snow(239), m * .92)
def rock(): img, lev, ed = rock_(241); m = soft(1 - lev + .30 * (1 - ed) + (f(14, 248, 3) - .5) * .3, .80, 1.0); return mix(img, snow(249, TROD), m * .7)
def icy_path(): m = lie(251, .44, .66, 6); ice = relief(f(3, 252, 2) * 18, .52 + (f(5, 253, 3) - .5) * .5, WHITE, .24, 10, .5); img = tracks(254, 22, snow(255, TROD, .4, .4)); img = mix(img, ice, m * .75); return mix(img, '#f6fbfd', forks(256) * m * .6)
def snow_cobbles(): e, t, d = cells(14, 261, .55, 1., 14); img, q = stones(e, t, 4, 14, 11, 266, STONE, '#7f95b4', 5, .36, .50); s = np.clip((1 - q) * 1.2 + lie(263, .50, .72), 0, 1); return mix(img, snow(265, ['#6f8bb2', '#95aecb', '#b9cbdf', '#d3e0ec', '#eaf1f7'], .4, 0), s * .94)
def gravel(): g = earth(271, MUD, 12, 1, .36); g = pebbles(pebbles(g, 272, 2500, (7, 13), ['#323a46', '#545e6b', '#7c8792', '#a7b0b8']), 273, 1300, (9, 18), ['#434b57', '#69737f', '#939ca6', '#bec6cc']); return mix(g, snow(276, TROD), lie(274, .50, .74) * .8)
def ice(seed, cols, tone, c1, c2, cloud=.55, rim=0.):
    g, k = f(3, seed, 3), f(8, seed + 1, 3); a, b = forks(seed + 2, 4, 2.2, c1 - .1, c1 + .1), forks(seed + 3, 8, 1.8, c2 - .1, c2 + .1); img = relief(g * 16 + k * 4, tone + (g - .5) * cloud + (k - .5) * .18, cols, .20, 12, .4); img = mix(img, cols[4], np.clip(blur(a, 3) * 1.0 + blur(b, 2) * .5, 0, 1) * .35); img = mix(img, '#eef7fa', np.clip(a * .75 + b * .30, 0, 1)); bd = Brush(img); r = np.random.default_rng(seed + 4)
    for _ in range(46): x, y, s = r.uniform(0, W), r.uniform(0, W), r.uniform(2, 5); bd.poly([(x + math.cos(q) * s, y + math.sin(q) * s) for q in np.arange(8) * math.pi / 4], col(tone + .28, cols))
    img = bd.done(.9); return mix(img, snow(seed + 7), lie(seed + 5, .54, .78, 7) * rim * .62)
def clear_ice(): return ice(281, ICE, .42, .55, .62, rim=1)
def cracked_ice():
    img = ice(291, ICE, .46, .30, .35, .45, .6); e, t, _ = cells(5, 297, .95, 1, 20); wide = soft(5.5 - e, 0, 2.5) * soft(f(4, 298, 2), .36, .46); return mix(mix(img, '#e6f2f6', soft(11 - e, 0, 4) * soft(f(4, 298, 2), .34, .46) * .55), '#12283a', wide * .85)
def white_ice(): return ice(301, WHITE, .58, .50, .52, .45, .8)
def deep_ice(): return ice(311, DEEP, .40, .58, .66, .6, 0)
def camp_snow():
    m = 1 - lie(321, .42, .68, 7); g = f(20, 323, 3); dirt = relief(g * 16 + f(5, 324, 3) * 14, .44 + (g - .5) * .5, MUD, .32, 9, .5); img = mix(snow(325, ['#68788e', '#8a98aa', '#abb5c1', '#c6cdd4', '#dde1e5'], .4, 0), dirt, m * .70); img = tracks(326, 24, img, ['#3c4552', '#566070', '#737d8a']); return grass(img, 329, 70, (12, 24), STRAW, 2.4, soft(f(4, 330), .5, .7))
def snow_planks(): img = planks(331, WOODG, rows=12); y = (np.arange(W)[:, None] + .5) / W * np.ones((1, W)); return mix(img, snow(334, TROD), soft(f(7, 332, 2, 14) * .6 + f(28, 333, 2) * .4, .50, .68) * .82)
def courtyard(): e, t = rects(341); img, q = stones(e, t, 3, 12, 12, 343, STONE, '#1a212b', 8, .36, .44); c = cracks(W, W, 5, 5, 347, .010, .5) * q; img = A.shade(img, 1 - .5 * c); m = np.clip((1 - q) * soft(f(7, 348, 3), .32, .55) * 1.1 + lie(349, .54, .76), 0, 1); return mix(img, snow(351, TROD), m * .82)
def frozen_mud():
    g, k = f(4, 361, 4), f(12, 362, 3); Y = (np.arange(W)[:, None] + .5) / W * np.ones((1, W)); rut = np.cos((Y * 4 + f(2, 363, 2) * .8) * 2 * np.pi); img = relief(g * 20 + k * 14 - soft(rut, .5, 1) * 4 + f(60, 364, 2) * 2, .42 + (g - .5) * .4 + (k - .5) * .3 - .04 * soft(rut, .5, 1), ['#222126', '#3b393d', '#565355', '#75726f', '#969390'], .34, 9, .5); pool = soft(f(8, 369, 2) * .7 + f(24, 370, 2) * .3 + soft(rut, .2, 1) * .05, .56, .68); img = mix(img, ramp(.4 + .5 * (f(7, 365, 2) - .5), WHITE), pool * .42); return mix(pebbles(img, 366, 80, (4, 9), STONE), snow(367), lie(367, .60, .86) * .55)
TILES = [('fresh-snow', fresh), ('trodden-snow', trodden), ('snow-grass', snow_grass), ('snow-rock', snow_rock), ('rock', rock), ('icy-path', icy_path), ('snow-cobbles', snow_cobbles), ('gravel', gravel), ('clear-ice', clear_ice), ('cracked-ice', cracked_ice), ('white-ice', white_ice), ('deep-ice', deep_ice), ('camp-snow', camp_snow), ('snow-planks', snow_planks), ('courtyard', courtyard), ('frozen-mud', frozen_mud)]
def paint(i): n, fn = TILES[i]; a = even(np.clip(fn(), 0, 255)); return shrink(a if n in ('snow-grass',) else paintly(a, 1))
def main():
    with ProcessPoolExecutor(8) as p: T = list(p.map(paint, range(16)))
    big = np.zeros((2048, 2048, 3), 'uint8')
    for i, t in enumerate(T): big[i // 4 * 512:i // 4 * 512 + 512, i % 4 * 512:i % 4 * 512 + 512] = t
    Image.fromarray(big).save(os.path.join(OUT, 'snow.webp'), quality=92, method=6); mean = {n: [int(v) for v in t.reshape(-1, 3).mean(0).round()] for (n, _), t in zip(TILES, T)}
    json.dump(dict(size=512, cols=4, metres=4, names=[n for n, _ in TILES], mean=mean), open(os.path.join(OUT, 'snow.json'), 'w'), indent=1)
    for n, t in zip(mean, T):
        a = t.astype(float); s = max(np.abs(a[:, 0] - a[:, -1]).mean() / np.abs(a[:, 1:] - a[:, :-1]).mean(), np.abs(a[0] - a[-1]).mean() / np.abs(a[1:] - a[:-1]).mean())
        if s > 1.35: print('SEAM?', n, round(s, 2))
    sh = Image.new('RGB', (2080, 2080), (20, 20, 22)); [sh.paste(Image.fromarray(np.tile(t, (2, 2, 1))).resize((510, 510), Image.LANCZOS), (i % 4 * 520 + 5, i // 4 * 520 + 5)) for i, t in enumerate(T)]; sh.save(os.path.join(ROOT, 'shots', 'art', 'snow-ground.png')); print('snow.webp', os.path.getsize(os.path.join(OUT, 'snow.webp')) // 1024, 'KB', {k: round(sum(v) / 3) for k, v in mean.items()})
if __name__ == '__main__': main()
