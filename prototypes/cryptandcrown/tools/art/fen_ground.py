"""Paints the grounds of act 2:  python -B tools/art/fen_ground.py [tile ...]   ->  assets/ground/fen.webp + fen.json
Same format as moor.webp: 4 x 4 tiles of 512 px, each repeats on all sides and covers 4 x 4 m. Look at shots/art/fen-ground.png (every tile laid 2 x 2).
Rule of the act: water and its bed dark, banks middle green, what people walk on (boards, pale mud, gravel) light. All low in contrast, so monsters stand out.
"""
import json, math, os, sys
import numpy as np
from concurrent.futures import ProcessPoolExecutor
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); sys.dont_write_bytecode = True
from PIL import Image
import world_atlas as WA
WA.MOSS[:] = ['#1b281c', '#2f4128', '#486034', '#6b8045', '#93a462']
from world_ground import W, f, Brush, col, cells, earth, pebbles, grass, leaves, stones, rects, even, shrink, A, blur, soft, mix, relief, paintly, mossy, cracks, fbm, ramp, hexc, masonry, OUT, ROOT
REED = ['#1e2719', '#394828', '#5a6b3a', '#839152', '#b0b87a']; SEDGE = ['#1b2821', '#33493a', '#516a53', '#7b906e', '#aab893']; STRAW = ['#3a3724', '#686141', '#968c60', '#c1b685', '#e2d9ae']
PALE = ['#56503f', '#7b745e', '#9d957b', '#bcb498', '#d8d1b8']; BLACK = ['#121412', '#212520', '#343830', '#4b4f43', '#67695a']; WET = ['#2b2a22', '#47453a', '#656253', '#858170', '#a8a390']; STONE = ['#2c3533', '#4b5752', '#6d7971', '#929c90', '#bac0b0']; SILT = ['#262b27', '#3e463e', '#5a6357', '#788072', '#999e8d']; WOODG = ['#34332c', '#575447', '#7d7866', '#a29c86', '#c8c2aa']; BRK = ['#241f1e', '#3e322d', '#5b4740', '#7a6154', '#98806f']
def puddle(img, lev, lo, hi, seed, cols=('#161d1c', '#25302e', '#3c4b47', '#5d6e67')):
    """Standing water in the hollows of a height picture, with a bright wet rim."""
    pool = 1 - soft(lev, lo, hi); sky = f(2, seed, 3) * .8 + (f(9, seed + 1, 2, 3) - .5) * .25; img = mix(img, ramp(sky, list(cols)), pool * .94); m = (lo + hi) / 2; return A.shade(img, 1 + .30 * np.exp(-((lev - hi - .008) / .010) ** 2) - .22 * np.exp(-((lev - m) / .014) ** 2))
def reed_grass(): g = grass(earth(1, REED, 10, .8, .26, .25), 2, 2100, (18, 36), REED, 3.0); g = grass(g, 5, 330, (24, 46), STRAW, 2.6, soft(f(3, 7), .45, .7)); return g
def wet_moss():
    a, b = f(7, 11, 3), f(20, 12, 3); lev = a * .7 + b * .3; h = blur(soft(lev, .28, .62), 3) * 40 + f(70, 13, 2) * 6; g = relief(h, .16 + .62 * lev + (f(60, 14, 2) - .5) * .18, ['#232f22', '#35462c', '#4a5f37', '#647a45', '#83945a'], .22, 10, .4); g = puddle(g, lev, .20, .24, 15); return grass(g, 16, 140, (12, 22), SEDGE, 2.2, soft(f(4, 17), .5, .7))
def sedge(): g = grass(earth(21, SEDGE, 10, .8, .22, .25), 22, 1900, (20, 40), SEDGE, 2.8); return grass(g, 24, 200, (18, 30), STRAW, 2.4, soft(f(4, 27), .55, .75))
def prints(seed, n=18):
    r = np.random.default_rng(seed); h = np.zeros((W, W)); X, Y = np.meshgrid(np.arange(W), np.arange(W))
    for _ in range(n): x, y, a = r.uniform(0, W), r.uniform(0, W), r.uniform(0, 6.3); dx, dy = (X - x + W / 2) % W - W / 2, (Y - y + W / 2) % W - W / 2; u, v = dx * math.cos(a) + dy * math.sin(a), -dx * math.sin(a) + dy * math.cos(a); d = np.sqrt((u / 30) ** 2 + (v / 13) ** 2); h += -7 * np.exp(-(d * 1.05) ** 4) + 2.5 * np.exp(-((d - 1.35) / .32) ** 2)
    return h
def pale_mud(): g = f(3, 41, 4); k = f(13, 43); h = prints(42, 16); img = relief(g * 22 + k * 13 + h + f(60, 44, 2) * 2, .52 + (g - .5) * .35 + (k - .5) * .22 + h * .010, PALE, .34, 9, .5); return grass(pebbles(img, 45, 130, (4, 9), STONE), 46, 60, (12, 22), REED, 2.4, soft(f(4, 47), .62, .8))
def black_mud(): g = f(4, 51, 4); k = f(12, 53); return pebbles(relief(g * 26 + k * 16 + f(60, 54, 2) * 2, .40 + (g - .5) * .5 + (k - .5) * .25, BLACK, .36, 9, .55), 55, 70, (4, 9), SILT)
def puddled(): g, b = f(7, 61, 3), f(15, 62, 3); lev = g * .7 + b * .3; img = relief(lev * 42 + f(50, 63, 2) * 2, .36 + (lev - .5) * .7, WET, .36, 10, .5); return puddle(img, lev, .32, .38, 65)
def planks(seed, cols, rows=14, moss=0., gaps=0., sag=0.):
    """Boards across the tile's height; grain and joints run along x. A whole number of boards, so it repeats."""
    r = np.random.default_rng(seed); X, Y = np.meshgrid(np.arange(W) + .5, np.arange(W) + .5); edge = np.cumsum(np.r_[0, (lambda q: q / q.sum())(r.uniform(.8, 1.2, rows))]) * W; wob = (f(6, seed + 1, 2, 30) - .5) * 5; y = (Y + wob) % W; row = np.clip(np.searchsorted(edge, y.ravel(), 'right').reshape(W, W) - 1, 0, rows - 1); e = np.minimum(y - edge[row], edge[row + 1] - y); tone = np.zeros((W, W)); jo = np.full((W, W), 99.); gone = np.zeros((W, W)); nail = np.zeros((W, W))
    for q in range(rows):
        xs = np.sort((np.arange(2) / 2 + r.uniform(0, .36, 2) + (q % 2) * .25) % 1 * W); b = row == q; i = np.searchsorted(xs, X[b]) % 2; d = np.min([np.abs((X[b] - x + W / 2) % W - W / 2) for x in xs], 0); jo[b] = d; tone[b] = r.uniform(-.13, .13, 2)[i]; gone[b] = (r.random(2) < gaps)[i]; my = (edge[q] + edge[q + 1]) / 2
        for x in xs:
            for s in (-14, 14):
                for t in (-.27, .27): nail = np.maximum(nail, np.exp(-(((((X - x - s) + W / 2) % W - W / 2) ** 2 + (Y - my - t * (edge[q + 1] - edge[q])) ** 2) / 14)))
    e = np.minimum(e, jo) - 2.2; gr = f(5, seed + 2, 4, 110); g = f(3, seed + 3, 3); cr = cracks(W, W, 5, 60, seed + 4, .02, .5); h = 8 * soft(e, 0, 6) + gr * 6 + g * 6 - cr * 4; img = relief(h, .46 + tone + (gr - .5) * .36 + (g - .5) * .25 - cr * .2, cols, .34, 6, .5); under = ramp(.15 + .5 * f(5, seed + 6, 3), ['#0c1212', '#18211f', '#28342f']); img = mix(img, under, np.maximum(1 - soft(e, -1.5, 1), soft(gone, .4, .6) * soft(e, -3, 2))); img = mix(img, '#26292a', nail * (1 - gone) * .9)
    if moss: m = soft(f(5, seed + 8, 4) + .16 * (1 - soft(e, 0, 12)), 1 - moss, 1.15 - moss) * (1 - gone); img = mix(img, mossy(m, seed + 9, W, W, 44, 44), m * .85)
    return img
def boards(): return planks(71, WOODG)
def old_boards(): return planks(81, ['#25261f', '#43443a', '#656556', '#888773', '#aeac94'], moss=.36, gaps=.07)
def gravel_bank(): g = earth(91, PALE, 12, 1, .32); return pebbles(pebbles(g, 92, 2500, (7, 13), STONE), 93, 1300, (9, 18), ['#4a4940', '#6d6b5d', '#918e7c', '#b6b29c', '#d6d2bc'])
def silt(): g = f(3, 101, 4); Y = (np.arange(W)[:, None] + .5) / W * np.ones((1, W)); rip = np.sin((Y * 15 + f(3, 102, 2) * 1.5) * 2 * np.pi) * soft(f(3, 103, 3), .42, .68); return pebbles(relief(g * 20 + rip * 2.4 + f(60, 104, 2) * 2, .44 + (g - .5) * .5 + rip * .035, SILT, .34, 9, .5), 105, 60, (4, 8), STONE)
def duckweed():
    """A skin of tiny leaves on black water, open here and there."""
    w = ramp(.3 + .6 * f(3, 111, 3), ['#0b1413', '#142220', '#21332e']); b = Brush(w); r = np.random.default_rng(112); d = .10 + .90 * soft(f(5, 113, 4), .36, .50)
    for _ in range(15000):
        x, y = r.uniform(0, W), r.uniform(0, W)
        if d[int(y), int(x)] < r.random(): continue
        s, a, t = r.uniform(4.5, 8), r.uniform(0, 6.3), r.uniform(.25, .75); q = [(x + math.cos(a + k) * s, y + math.sin(a + k) * s * .9) for k in (0, 1, 2.1, 3.1, 4.2, 5.2)]; C = ['#22381c', '#3d5a29', '#5f7f38', '#8ba650']; b.poly([(u + 2, v + 3) for u, v in q], (12, 22, 16)); b.poly(q, col(t, C)); b.poly([(x + (u - x) * .5 - 1, y + (v - y) * .5 - 1) for u, v in q], col(t + .15, C))
    return b.done(.9)
def drowned_cobbles():
    e, t, d = cells(14, 121, .55, 1., 14); img, q = stones(e, t, 5, 16, 11, 126, STONE, '#2b322c', 5, .30, .42); m = np.clip((1 - q) * 1.1, 0, 1) * soft(f(9, 128, 3), .2, .5) + soft(f(6, 129, 3), .62, .78); m = np.clip(m, 0, 1); img = mix(img, mossy(m, 122, W, W, 40, 40), m * .5); s = soft(f(4, 130, 3), .48, .66); return mix(img, silt_()[...], s * (.45 + .5 * (1 - q)))
def silt_(): g = f(4, 131, 4); return relief(g * 20 + f(40, 132, 2) * 3, .36 + (g - .5) * .5, SILT, .34, 9, .5)
def leaf_muck(): R, O, G = ['#3a2415', '#5d3b20', '#82592f', '#a98150'], ['#3d3a1e', '#615c2e', '#8a8246', '#b3a96a'], ['#2b3321', '#465236', '#68744e', '#8f996e']; return leaves(leaves(earth(141, BLACK, 12, 1, .32), 142, 1500, (11, 18), [R, G, ['#1f1a14', '#352b20', '#4e402f', '#6b5942']]), 143, 620, (12, 20), [R, O, G])
def sluice_brick():
    """Brick floor laid in a basket weave: pairs of bricks, turned by turns."""
    n = 8; u = W / n; X, Y = np.meshgrid(np.arange(W) + .5, np.arange(W) + .5); X, Y = (X + (f(14, 151) - .5) * 7) % W, (Y + (f(14, 152) - .5) * 7) % W; cx, cy = (X // u).astype(int), (Y // u).astype(int); px, py = X % u, Y % u; odd = (cx + cy) % 2; a, b = np.where(odd, px, py), np.where(odd, py, px); k = (a // (u / 2)).astype(int); q = a % (u / 2); e = np.minimum(np.minimum(q, u / 2 - q), np.minimum(b, u - b)); r = np.random.default_rng(153); t = r.random((n, n, 2))[cy % n, cx % n, np.minimum(k, 1)]; img, q = stones(e, t, 2.5, 9, 8, 154, BRK, '#1c1e1b', 7, .50, .44); m = soft(f(5, 158, 4) + .14 * (1 - q), .60, .74); img = mix(img, mossy(m, 159, W, W, 40, 40), m * .34); w = soft(f(3, 157, 4), .55, .75); return A.shade(img, 1 - .26 * w)
def sluice_flags(): e, t = rects(161); img, q = stones(e, t, 3, 12, 12, 163, ['#1f2a2a', '#37474a', '#55655f', '#788880', '#9dab9d'], '#101716', 8, .42, .44); c = cracks(W, W, 5, 5, 167, .010, .5) * q; img = A.shade(img, 1 - .5 * c); m = np.clip((1 - q) * soft(f(7, 168, 3), .45, .7), 0, 1); return mix(img, mossy(m, 169, W, W, 40, 40), m * .8)
def black_bed():
    e, t, _ = cells(9, 171, .8, 1, 30); D = ['#050a0a', '#0b1312', '#131e1b', '#1e2c26', '#2f4036']; g = f(4, 172, 4); img = relief(blur(soft(e, 0, 34) * (t > .76), 10) * 15 + g * 22 + f(40, 173, 2) * 2, .32 + (g - .5) * .5 + .14 * blur((t > .6) * soft(e, 0, 20), 7), D, .30, 11, .5); b = Brush(img); r = np.random.default_rng(174)
    for _ in range(90):                                            # weed on the bottom, all combed one way by the stream
        x, y, l = r.uniform(0, W), r.uniform(0, W), r.uniform(40, 110); c = col(r.uniform(.45, .8), D); w = r.uniform(2, 4); q = [(x + i * l / 5, y + math.sin(i * 1.3 + x) * 7) for i in range(6)]; b.poly([(u, v - w * (1 - i / 5)) for i, (u, v) in enumerate(q)] + [(u, v + w * (1 - i / 5)) for i, (u, v) in list(enumerate(q))[::-1]], c)
    return b.done(1.2)
TILES = [('reed-grass', reed_grass), ('wet-moss', wet_moss), ('sedge', sedge), ('pale-mud', pale_mud), ('black-mud', black_mud), ('puddled-mud', puddled), ('boards', boards), ('old-boards', old_boards), ('gravel-bank', gravel_bank), ('silt', silt), ('duckweed', duckweed), ('drowned-cobbles', drowned_cobbles), ('leaf-muck', leaf_muck), ('sluice-brick', sluice_brick), ('sluice-flags', sluice_flags), ('black-bed', black_bed)]
def paint(i): n, fn = TILES[i]; a = even(np.clip(fn(), 0, 255)); return shrink(a if n in ('reed-grass', 'sedge', 'duckweed', 'leaf-muck') else paintly(a, 1))
def main():
    with ProcessPoolExecutor(8) as p: T = list(p.map(paint, range(16)))
    big = np.zeros((2048, 2048, 3), 'uint8')
    for i, t in enumerate(T): big[i // 4 * 512:i // 4 * 512 + 512, i % 4 * 512:i % 4 * 512 + 512] = t
    Image.fromarray(big).save(os.path.join(OUT, 'fen.webp'), quality=92, method=6); mean = {n: [int(v) for v in t.reshape(-1, 3).mean(0).round()] for (n, _), t in zip(TILES, T)}
    json.dump(dict(size=512, cols=4, metres=4, names=[n for n, _ in TILES], mean=mean), open(os.path.join(OUT, 'fen.json'), 'w'), indent=1)
    for n, t in zip(mean, T):
        a = t.astype(float); s = max(np.abs(a[:, 0] - a[:, -1]).mean() / np.abs(a[:, 1:] - a[:, :-1]).mean(), np.abs(a[0] - a[-1]).mean() / np.abs(a[1:] - a[:-1]).mean())
        if s > 1.35: print('SEAM?', n, round(s, 2))
    sh = Image.new('RGB', (2080, 2080), (20, 20, 22)); [sh.paste(Image.fromarray(np.tile(t, (2, 2, 1))).resize((510, 510), Image.LANCZOS), (i % 4 * 520 + 5, i // 4 * 520 + 5)) for i, t in enumerate(T)]; sh.save(os.path.join(ROOT, 'shots', 'art', 'fen-ground.png')); print('fen.webp', os.path.getsize(os.path.join(OUT, 'fen.webp')) // 1024, 'KB', {k: round(sum(v) / 3) for k, v in mean.items()})
if __name__ == '__main__': main()
