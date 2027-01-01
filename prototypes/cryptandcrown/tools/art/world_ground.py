"""Paints the grounds of act 1:  python tools/art/world_ground.py   ->  assets/ground/moor.webp + moor.json
Same layout as Twenty Ages' ground.webp: 4 x 4 tiles of 512 px, every tile repeats on all sides, `mean` is its average colour (far ground, map, blending).
One tile covers 4 x 4 m. Painted at 1024 and made smaller. Helpers come from world_atlas.py. Pictures to judge by: shots/art/world-ground.png (each tile laid 2 x 2).
Add or change a tile: a function that returns a W x W x 3 picture, and its name in TILES (16 places, all used: replace one).
"""
import json, math, os, sys
import numpy as np
from concurrent.futures import ProcessPoolExecutor
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); sys.dont_write_bytecode = True
from PIL import Image, ImageDraw, ImageFilter
from world_atlas import A, blur, soft, mix, relief, paintly, mossy, cracks, fbm, noise, ramp, grid, hexc, masonry
W = 1024; M = W / 4; ROOT = os.path.normpath(os.path.join(HERE, '../..')); OUT = os.path.join(ROOT, 'assets', 'ground')   # M = dots per metre
def f(gx, seed, n=3, gy=None): return fbm(W, W, gx, gy or gx, seed, n)

# ---------------------------------------------------------------- tools
class Brush:
    """Draws on a picture that wraps round: every shape near an edge is drawn again on the other side."""
    def __init__(s, img): s.im = Image.fromarray(np.clip(img, 0, 255).astype('uint8')); s.d = ImageDraw.Draw(s.im)
    def poly(s, P, c):
        X, Y = [p[0] for p in P], [p[1] for p in P]; c = tuple(int(np.clip(v, 0, 255)) for v in c)
        for ox in (-W, 0, W):
            if max(X) + ox < 0 or min(X) + ox > W: continue
            for oy in (-W, 0, W):
                if max(Y) + oy < 0 or min(Y) + oy > W: continue
                s.d.polygon([(a + ox, b + oy) for a, b in P], fill=c)
    def done(s, b=.8): a = np.array(s.im, float); return blur3(a, b) if b else a
def blur3(a, b): return np.stack([blur(a[..., i], b) for i in range(3)], -1)
def col(t, cols): return ramp(np.array([np.clip(t, 0, 1)]), cols)[0]
def cells(n, seed, jit=.8, sx=1., wob=0.):
    """Stones: n x n points pushed about. Gives the distance to the nearest edge (dots), a number 0..1 per stone, and the direction from its middle."""
    r = np.random.default_rng(seed); s = W / n; X, Y = np.meshgrid(np.arange(W) + .5, np.arange(W) + .5)
    if wob: X, Y = X + (f(n, seed + 3) - .5) * wob, Y + (f(n, seed + 4) - .5) * wob
    px, py, tone = r.uniform(-jit / 2, jit / 2, (n, n)), r.uniform(-jit / 2, jit / 2, (n, n)), r.random((n, n)); cx, cy = np.floor(X / s).astype(int), np.floor(Y / s).astype(int); d1 = np.full((W, W), 1e9); d2 = d1.copy(); t = np.zeros((W, W)); ax, ay, bx, by = (np.zeros((W, W)) for _ in range(4))
    for j in range(-2, 3):
        for i in range(-2, 3):
            a, b = cx + i, cy + j; qx, qy = (a + .5 + px[b % n, a % n]) * s, (b + .5 + py[b % n, a % n]) * s; d = np.hypot((X - qx) * sx, Y - qy); w = d < d1; w2 = ~w & (d < d2)
            d2 = np.where(w, d1, np.where(w2, d, d2)); bx, by = np.where(w, ax, np.where(w2, qx, bx)), np.where(w, ay, np.where(w2, qy, by)); t = np.where(w, tone[b % n, a % n], t); ax, ay, d1 = np.where(w, qx, ax), np.where(w, qy, ay), np.where(w, d, d1)
    e = (d2 ** 2 - d1 ** 2) / (2 * np.hypot((ax - bx) * sx, ay - by) + 1e-6); return e, t, d1
def earth(seed, cols, lumps=12, rough=1., base=.42, big=.55):
    a, b, c = f(3, seed, 4), f(lumps, seed + 1, 3), f(70, seed + 2, 2); return relief(a * 24 * rough + b * 15 * rough + c * 2.5 * rough, base + (a - .5) * big + (b - .5) * .30 + (c - .5) * .08, cols, .36, 9, .55)
def pebbles(img, seed, n, size, cols, where=None, flat=.75):
    """Small stones with a shadow, a lit top and a dark foot."""
    b = Brush(img); r = np.random.default_rng(seed)
    for _ in range(n):
        x, y, s, a = r.uniform(0, W), r.uniform(0, W), r.uniform(*size) * r.uniform(.6, 1), r.uniform(0, 6.3)
        if where is not None and where[int(y), int(x)] < r.random(): continue
        k = int(r.integers(6, 9)); q = r.uniform(.78, 1.12, k); P = lambda m, ox=0, oy=0: [(x + ox + math.cos(a + math.tau * i / k) * s * q[i] * m, y + oy + math.sin(a + math.tau * i / k) * s * q[i] * m * flat) for i in range(k)]; t = r.uniform(.25, .7)
        b.poly(P(1.12, s * .22, s * .38), img[int(y), int(x)] * .45); b.poly(P(1), col(t - .22, cols)); b.poly(P(.82, -s * .06, -s * .12), col(t, cols)); b.poly(P(.45, -s * .20, -s * .28), col(t + .2, cols))
    return b.done(.9)
def grass(img, seed, n, ln, cols, wide=3.2, where=None, lean=.5, shadow=True, per=(6, 11)):
    """Tufts of bent blades, dark at the foot, light at the tip; blown to one side."""
    b = Brush(img); r = np.random.default_rng(seed); wind = f(3, seed + 9); pts = np.stack([r.uniform(0, W, n), np.sort(r.uniform(0, W, n))], 1)
    for x, y in pts:
        if where is not None and where[int(y) % W, int(x) % W] < r.random(): continue
        tone = r.uniform(-.16, .16); L = r.uniform(*ln); dirn = wind[int(y) % W, int(x) % W] * 2.6 + .3
        if shadow: k = 8; b.poly([(x + math.cos(math.tau * i / k) * L * .42 + L * .08, y + math.sin(math.tau * i / k) * L * .20 + 2) for i in range(k)], col(.06 + tone * .3, cols))
        for i in range(int(r.integers(*per))):
            a = -math.pi / 2 + r.normal(0, .55) + (dirn - 1.6) * lean; l = L * r.uniform(.55, 1.1); dx, dy = math.cos(a), math.sin(a); x0, y0 = x + r.normal(0, L * .16), y + r.normal(0, L * .07); mx, my = x0 + dx * l * .55, y0 + dy * l * .55; tx, ty = x0 + dx * l + (dirn - 1.6) * l * .2, y0 + dy * l * .92 + l * .05; w = wide * r.uniform(.7, 1.2); nx, ny = -dy * w, dx * w; t = .30 + tone + r.uniform(-.12, .2)
            b.poly([(x0 - nx * .6, y0 - ny * .6), (x0 + nx * .6, y0 + ny * .6), (mx + nx * .5, my + ny * .5), (mx - nx * .5, my - ny * .5)], col(t, cols)); b.poly([(mx - nx * .5, my - ny * .5), (mx + nx * .5, my + ny * .5), (tx, ty)], col(t + .24, cols))
    return b.done(.8)
def leaves(img, seed, n, size, pal, where=None):
    """Fallen leaves: pointed ovals with a fold, each with a small shadow."""
    b = Brush(img); r = np.random.default_rng(seed)
    for i in range(n):
        x, y, a, s, sh = r.uniform(0, W), r.uniform(0, W), r.uniform(0, 6.3), r.uniform(*size), r.uniform(.38, .6)
        if where is not None and where[int(y), int(x)] < r.random(): continue
        c = col(r.uniform(.25, .9), pal[int(r.integers(len(pal)))]) * (.72 + .34 * i / n); ca, sa = math.cos(a), math.sin(a); T = lambda q, ox=0, oy=0: [(x + ox + (u * ca - v * sa) * s, y + oy + (u * sa + v * ca) * s) for u, v in q]; up = ((-1, 0), (-.45, -sh * .8), (.25, -sh), (1, 0)); dn = ((-1, 0), (-.45, sh * .8), (.25, sh), (1, 0))
        b.poly(T(up + dn[::-1][1:-1], 2, 4), img[int(y), int(x)] * .5); b.poly(T(up), c * (1.14 if ca > 0 else .9)); b.poly(T(dn), c * (.9 if ca > 0 else 1.14)); b.poly(T(((-1.35, -.05), (1, 0), (-1.35, .06))), c * .66)
    return b.done(.75)
def stones(e, t, gap, bev, tall, seed, cols, joint, rough=6, vary=.55, base=.46):
    """Paving out of a cell picture: worn tops, dark joints."""
    g, k = f(5, seed, 4), f(40, seed + 1, 2); q = soft(e - gap, 0, bev); h = q * tall * (.8 + .35 * t) + (g - .5) * rough * 2 * q + (k - .5) * 2.2; img = relief(h, base + (t - .5) * vary + (g - .5) * .40 + (k - .5) * .08, cols, .40, 8, .55); return mix(img, joint, 1 - soft(e, gap * .4, gap + 2.5)), q

# ---------------------------------------------------------------- the tiles
MOOR = ['#26250f', '#43401a', '#67602a', '#8d8039', '#b5a052']; DEAD = ['#33280f', '#5b4a20', '#8a7238', '#b59a55', '#dcc47f']; SOIL = ['#1d1510', '#35271c', '#50392a', '#6d5240', '#8f715a']; MUD = ['#1c1612', '#32271e', '#4a3a2c', '#64503d', '#857057']
ROAD = ['#33281d', '#574430', '#7b6246', '#9c8060', '#bfa27e']; GREY = ['#35343a', '#55535a', '#787370', '#9c948a', '#bfb5a4']; WARMST = ['#3c3733', '#5d554c', '#82776a', '#a69986', '#c8baa2']
RUST, GOLD, BROWN = ['#5a1f0c', '#9a3d15', '#cf6a22', '#eda04a'], ['#6a4a0e', '#a87a1c', '#d8aa34', '#f2d36a'], ['#35200f', '#5f3d1f', '#8a6136', '#b28a58']
def moor_grass(): g = grass(earth(1, MOOR, 10, 1, .26, .3), 2, 2300, (17, 34), MOOR, 3.0); g = grass(g, 5, 420, (20, 40), DEAD, 2.6, soft(f(3, 7), .45, .7)); return leaves(g, 3, 46, (7, 12), [RUST, GOLD, BROWN])
def dead_grass(): return grass(grass(earth(11, DEAD, 10, 1, .20, .25), 12, 1900, (18, 36), DEAD, 2.8), 14, 260, (16, 28), MOOR, 2.6, soft(f(3, 17), .5, .7))
def leaf_litter(): return leaves(leaves(earth(21, SOIL, 12, 1, .35), 22, 1700, (11, 19), [BROWN, BROWN, RUST]), 23, 1250, (12, 21), [RUST, GOLD, BROWN, RUST, BROWN])
def road(): g = earth(31, ROAD, 7, .9, .48, .5); g = pebbles(g, 32, 420, (4, 13), WARMST); return grass(g, 33, 70, (12, 20), DEAD, 2.4, soft(f(3, 34), .6, .8))
def mud():
    g = f(4, 41, 4); r = np.random.default_rng(42); h = np.zeros((W, W)); X, Y = np.meshgrid(np.arange(W), np.arange(W))
    for _ in range(20):                                            # old foot prints, filled in
        x, y, a = r.uniform(0, W), r.uniform(0, W), r.uniform(0, 6.3); dx, dy = (X - x + W / 2) % W - W / 2, (Y - y + W / 2) % W - W / 2; u, v = dx * math.cos(a) + dy * math.sin(a), -dx * math.sin(a) + dy * math.cos(a); d = np.sqrt((u / 30) ** 2 + (v / 13) ** 2); h += -7 * np.exp(-(d * 1.05) ** 4) + 2.5 * np.exp(-((d - 1.35) / .32) ** 2)
    return pebbles(relief(g * 26 + f(13, 43) * 17 + h + f(60, 44, 2) * 2, .42 + (g - .5) * .5 + (f(13, 43) - .5) * .3 + h * .010, MUD, .38, 9, .55), 45, 90, (4, 10), WARMST)
def wet_mud():
    g, b = f(7, 51, 3), f(15, 52, 3); lev = g * .7 + b * .3; h = lev * 46 + f(50, 53, 2) * 2; img = relief(h, .34 + (lev - .5) * .8, MUD, .38, 10, .55); pool = 1 - soft(lev, .33, .40); sky = f(2, 55, 3) + (f(9, 56, 2, 3) - .5) * .35; wat = ramp(sky, ['#2b2725', '#3f3a37', '#5a554f', '#7d766b']); img = mix(img, wat, pool * .92); rim = np.exp(-((lev - .405) / .012) ** 2); return A.shade(img, 1 + rim * .35 - .25 * np.exp(-((lev - .365) / .016) ** 2))
def cob(seed, moss): 
    e, t, d = cells(15, seed, .55, 1., 14); img, q = stones(e, t, 4, 17, 17, seed + 5, WARMST if moss else GREY, '#2a241f', 5)
    if moss: m = np.clip((1 - q) * 1.15, 0, 1) * soft(f(9, seed + 8, 3), .25, .60) + soft(f(9, seed + 9, 3), .66, .80); m = np.clip(m, 0, 1); img = mix(img, mossy(m, seed + 2, W, W, 40, 40), m * .9)
    return img
def cobbles(): return cob(61, 0)
def mossy_cobbles(): return grass(cob(71, 1), 73, 90, (10, 18), MOOR, 2.2, soft(f(4, 79, 4), .5, .7))
def grave_soil(): e, t, d = cells(20, 81, .9, 1, 26); g = f(4, 82, 4); return leaves(pebbles(relief(blur(soft(e, 0, 24) * (.3 + t), 5) * 20 + f(22, 83) * 12 + f(60, 84, 2) * 3, .36 + (blur(t, 6) - .5) * .25 + (f(22, 83) - .5) * .35, SOIL, .36, 9, .55), 85, 150, (4, 12), GREY), 86, 34, (8, 12), [BROWN, RUST])
def gravel(): g = earth(91, ROAD, 12, 1, .3); g = pebbles(g, 92, 2600, (7, 13), WARMST); return pebbles(g, 93, 1500, (9, 19), GREY)
def heather_patch():
    g = grass(earth(101, MOOR, 10, 1, .18, .3), 102, 900, (16, 30), MOOR, 2.8); b = Brush(g); r = np.random.default_rng(103); C = [['#2a1a22', '#55343f', '#855364', '#b98a96'], ['#2d2130', '#553d58', '#82637f', '#b598a8'], ['#33221a', '#5f4230', '#8c6650', '#b89478']]; wh = .12 + .88 * soft(f(7, 104, 2), .30, .55)
    for x, y in zip(r.uniform(0, W, 1700), np.sort(r.uniform(0, W, 1700))):
        if wh[int(y), int(x)] < r.random(): continue
        p = C[int(r.integers(3))]; L = r.uniform(16, 30); t = r.uniform(-.1, .15); b.poly([(x - 9, y + 3), (x + 9, y + 3), (x + 6, y - 5), (x - 6, y - 5)], col(.04, MOOR))
        for i in range(5):
            a = -math.pi / 2 + (i - 2) * .36 + r.normal(0, .1); dx, dy = math.cos(a), math.sin(a); b.poly([(x, y), (x + dx * L * .5 - 2, y + dy * L * .5), (x + dx * L * .5 + 2, y + dy * L * .5)], col(.25, MOOR))
            for k in range(4): u = L * (.42 + k * .17); s = 4.6 - k * .7; cx, cy = x + dx * u, y + dy * u; b.poly([(cx - s, cy), (cx, cy - s), (cx + s, cy), (cx, cy + s)], col(.35 + k * .17 + t + r.uniform(-.1, .1), p))
    return b.done(.8)
FLAG = ['#2f3039', '#4d4d57', '#6b6a70', '#8b8785', '#ada599']
def rects(seed):
    """Flagstones: a 4 x 4 m field of stones of 1 and half a metre, laid by hand so that no joint runs on for long."""
    G = -np.ones((8, 8), int); r = np.random.default_rng(seed); R = []; 
    for j in range(8):
        for i in range(8):
            if G[j, i] >= 0: continue
            for w, h in (r.permutation([(2, 2), (2, 1), (1, 2), (3, 2), (2, 3)]).tolist() + [(1, 1)]):
                c = [((j + b) % 8, (i + a) % 8) for a in range(w) for b in range(h)]
                if all(G[q] < 0 for q in c):
                    for q in c: G[q] = len(R)
                    R.append((i, j, w, h, r.random())); break
    X, Y = np.meshgrid(np.arange(W) + .5, np.arange(W) + .5); X, Y = X + (f(14, seed + 1) - .5) * 9, Y + (f(14, seed + 2) - .5) * 9; e = np.zeros((W, W)); t = np.zeros((W, W)); u = W / 8
    for i, j, w, h, q in R: dx, dy = (X - (i + w / 2) * u + W / 2) % W - W / 2, (Y - (j + h / 2) * u + W / 2) % W - W / 2; ex, ey = w * u / 2 - np.abs(dx), h * u / 2 - np.abs(dy); k = np.where((ex < 20) & (ey < 20), 20 - np.hypot(20 - ex, 20 - ey), np.minimum(ex, ey)); on = k > 0; e = np.where(on, k, e); t = np.where(on, q, t)
    return e, t
def crypt_flags(): e, t = rects(111); img, q = stones(e, t, 3, 12, 12, 113, FLAG, '#191820', 8, .42, .44); c = cracks(W, W, 5, 5, 117, .010, .5) * q; return A.shade(img, 1 - .5 * c)
def crypt_broken():
    e, t = rects(121); k, t2, _ = cells(8, 122, .7, 1, 24); br = soft(f(5, 123, 2), .44, .50); near = e > 26; e2 = np.where((br > .5) & near, np.minimum(e, k), e); gone = (t2 > .72) & (br > .5) & (k > 0); e2 = np.where(gone, 0, e2); img, q = stones(e2, t * .6 + t2 * .4 * br, 3, 11, 13, 124, FLAG, '#191820', 9, .5, .42); dirt = pebbles(earth(125, SOIL, 14, 1, .34), 126, 1100, (4, 13), FLAG); img = mix(img, dirt, 1 - soft(e2, 2, 7)); return pebbles(img, 127, 150, (4, 9), FLAG, br)
def crypt_dirt(): D = ['#1b181b', '#302a2b', '#473e3c', '#61554f', '#80726a']; return pebbles(pebbles(earth(131, D, 9, 1, .42, .6), 132, 420, (3, 9), FLAG), 133, 46, (5, 8), ['#6e6350', '#9c8d70', '#c8b994', '#e6dab8'])
def ash():
    g = f(3, 141, 4); D = ['#2b2a2c', '#47454a', '#67646a', '#8a868a', '#b0aba9']; img = relief(g * 26 + f(14, 142, 3) * 13 + f(70, 143, 2) * 2, .44 + (g - .5) * .6 + (f(14, 142, 3) - .5) * .3, D, .32, 11, .5); return pebbles(img, 144, 260, (4, 12), ['#0f0e10', '#1d1b1e', '#302c2e', '#4d4645'])
def water_bed():
    e, t, _ = cells(9, 151, .8, 1, 30); D = ['#0b1214', '#15211f', '#22332c', '#34483a', '#4b5d48']; g = f(4, 152, 4); img = relief(blur(soft(e, 0, 34) * (t > .72), 10) * 18 + g * 24 + f(40, 153, 2) * 2, .28 + (g - .5) * .5 + .16 * blur((t > .55) * soft(e, 0, 20), 7), D, .32, 11, .5); w = np.abs(f(6, 155, 2) - .5); return A.shade(img, 1 + .16 * np.exp(-(w / .035) ** 2))
TILES = [('moor-grass', moor_grass), ('dead-grass', dead_grass), ('leaf-litter', leaf_litter), ('road', road), ('mud', mud), ('wet-mud', wet_mud), ('cobbles', cobbles), ('mossy-cobbles', mossy_cobbles), ('grave-soil', grave_soil), ('gravel', gravel), ('heather', heather_patch), ('crypt-flags', crypt_flags), ('crypt-broken', crypt_broken), ('crypt-dirt', crypt_dirt), ('ash', ash), ('dark-water', water_bed)]
def even(a, k=.72):
    """Takes out most of the big light and dark patches, so a field of the same tile does not show its repeat."""
    L = a @ np.array([.3, .59, .11]); low = blur(L, W / 9); return a * ((low.mean() / low) ** k)[..., None]
def paint(i):
    a = TILES[i][1](); a = even(np.clip(a, 0, 255)); return shrink(a if TILES[i][0] in ('moor-grass', 'dead-grass', 'leaf-litter', 'heather') else paintly(a, 1))
def shrink(a):
    return np.clip(a, 0, 255).reshape(512, 2, 512, 2, 3).mean((1, 3)).round().astype('uint8')
def main():
    os.makedirs(OUT, exist_ok=True)
    with ProcessPoolExecutor(8) as p: T = list(p.map(paint, range(16)))
    big = np.zeros((2048, 2048, 3), 'uint8')
    for i, t in enumerate(T): big[i // 4 * 512:i // 4 * 512 + 512, i % 4 * 512:i % 4 * 512 + 512] = t
    Image.fromarray(big).save(os.path.join(OUT, 'moor.webp'), quality=92, method=6); mean = {n: [int(v) for v in t.reshape(-1, 3).mean(0).round()] for (n, _), t in zip(TILES, T)}
    json.dump(dict(size=512, cols=4, metres=4, names=[n for n, _ in TILES], mean=mean), open(os.path.join(OUT, 'moor.json'), 'w'), indent=1)
    for n, t in zip(mean, T):                                      # seam test: the step across an edge must be no bigger than the steps next to it
        a = t.astype(float); s = max(np.abs(a[:, 0] - a[:, -1]).mean() / np.abs(a[:, 1:] - a[:, :-1]).mean(), np.abs(a[0] - a[-1]).mean() / np.abs(a[1:] - a[:-1]).mean())
        if s > 1.35: print('SEAM?', n, round(s, 2))
    sh = Image.new('RGB', (2080, 2080), (20, 20, 22)); [sh.paste(Image.fromarray(np.tile(t, (2, 2, 1))).resize((510, 510), Image.LANCZOS), (i % 4 * 520 + 5, i // 4 * 520 + 5)) for i, t in enumerate(T)]; sh.save(os.path.join(ROOT, 'shots', 'art', 'world-ground.png')); print('moor.webp', os.path.getsize(os.path.join(OUT, 'moor.webp')) // 1024, 'KB')
if __name__ == '__main__': main()
