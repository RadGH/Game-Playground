"""Sheets of the packs `graves` and `stonewell`, and the three staged scenes. Loaded by world_sheets.py."""
import math, os, random
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.normpath(os.path.join(HERE, '../..'))
MOOR = (92, 84, 52); STONE = (96, 92, 84)
def scenes(M, sheet):
    J = {}; G = [k for k in M if k.startswith('moor-')]; T = [k for k in M if k.startswith('town-')]; pick = lambda L, *w: [k for k in L if any(x in k for x in w)]; g = dict(ground=MOOR)
    if G:
        J['graves-stones'] = sheet(pick(G, 'grave-', 'cross'), 6, (1.9, 1.9), 170, **g); J['graves-fences'] = sheet(pick(G, 'fence', 'moor-wall'), 6, (3.0, 2.6), 110, **g); J['graves-trees'] = sheet(pick(G, 'tree'), 3, (11, 12.5), 55, pitch=30, lift=.34, **g)
        J['graves-plants'] = sheet(pick(G, 'thorn', 'heather', 'grass', 'mush', 'boulder'), 4, (3.0, 2.4), 150, **g); J['graves-cliffs'] = sheet(pick(G, 'cliff'), 2, (6.4, 7.0), 110, turn=-20, lift=.2, **g); J['graves-props'] = sheet(pick(G, 'cart', 'shrine', 'scare', 'crows', 'hay', 'moor-well', 'lamp'), 4, (4.0, 3.9), 110, **g); J['graves-big'] = sheet(pick(G, 'watch', 'bridge', 'mauso'), 2, (9.4, 9.4), 85, **g, groundz=0)
        J['graves-bridge'] = sheet([dict(id='moor-bridge', turn=t, label=f'bridge {t}') for t in (-28, 60)] + [dict(id='moor-open-grave', turn=t, label=f'open grave {t}') for t in (-28, 150)], 2, (9, 7), 90, groundz=-1.1, **g)
    if T: J['town-king'] = sheet([dict(id='town-fountain', turn=t, label=f'fountain {t}') for t in (10, -70)], 2, (3.6, 4.6), 260, pitch=20, lift=.5, **g)
    if T:
        J['town-houses'] = sheet(pick(T, 'house'), 3, (12, 12.5), 50, **g); J['town-houses-back'] = sheet(pick(T, 'house', 'town-tavern', 'smithy', 'chapel'), 4, (14, 14), 40, turn=150, **g); J['town-big'] = sheet(pick(T, 'town-tavern', 'smithy', 'chapel', 'gate'), 2, (16, 15), 50, **g); J['town-stalls'] = sheet(pick(T, 'stall', 'wagon', 'well', 'fountain', 'stash', 'notice'), 4, (5, 5), 95, **g)
        rest = [k for k in T if not any(x in k for x in ('house', 'tavern', 'smithy', 'chapel', 'gate', 'stall', 'wagon', 'well', 'fountain', 'stash', 'notice'))] + pick(T, 'sign'); J['town-props'] = sheet(list(dict.fromkeys(rest)), 6, (4.4, 4.4), 75, **g)
    return staged(M, J)

# ---------------------------------------------------------------- staged scenes
def paint_ground(name, rect, base, layers, px=56):
    """A ground picture for a scene out of the tiles of moor.webp: base everywhere, then layers of (tile, mask function of x, y in metres giving 0..1)."""
    import json, numpy as np, sys
    sys.path.insert(0, HERE); from PIL import Image; from world_atlas import fbm
    G = json.load(open(os.path.join(ROOT, 'assets/ground/moor.json'))); im = np.asarray(Image.open(os.path.join(ROOT, 'assets/ground/moor.webp')).convert('RGB'), float); x0, y0, x1, y1 = rect; W, H = int((x1 - x0) * px), int((y1 - y0) * px); X, Y = np.meshgrid(x0 + (np.arange(W) + .5) / px, y1 - (np.arange(H) + .5) / px)
    def tile(n): i = G['names'].index(n); t = im[i // 4 * 512:i // 4 * 512 + 512, i % 4 * 512:i % 4 * 512 + 512]; return t[(Y / 4 * 512).astype(int) % 512, (X / 4 * 512).astype(int) % 512]
    out = tile(base); n1, n2 = fbm(W, H, 14, 11, 5, 4), fbm(W, H, 60, 46, 6, 3)
    for t, fn in layers: m = np.clip((fn(X, Y) + (n1 - .5) * .9 + (n2 - .5) * .5 - .5) * 3.5 + .5, 0, 1)[..., None]; out = out * (1 - m) + tile(t) * m
    p = os.path.join(HERE, 'cache', f'ground-{name}.png'); os.makedirs(os.path.dirname(p), exist_ok=True); Image.fromarray(out.clip(0, 255).astype('uint8')).save(p); return p.replace('\\', '/')
def views(J, name, base, at, far, eye, fov=34):
    """The same scene from the game camera (about 50 degrees down) and from the height of a person's eyes."""
    a = math.radians(50); x, y, z = at; J[name + '-game'] = dict(base, cam=dict(eye=(x, y - math.cos(a) * far, z + math.sin(a) * far), at=at, fov=fov), width=1600, height=1000); e, t = eye; J[name + '-eye'] = dict(base, cam=dict(eye=e, at=t, fov=62), width=1600, height=900)
def crypt_hall():
    r = random.Random(4); I = []; put = lambda id, x, y, turn=0, z=0, k=1: I.append(dict(id='crypt-' + id, at=(x, y), turn=turn, z=z, k=k)); W, D = 13, 8; X = [(i - 6) * 2 for i in range(W)]; Y = [(j - 3.5) * 2 for j in range(D)]
    for x in X:
        for y in Y:
            if x == 0: put('floor-carpet' if y > -6 else 'floor-carpet-end', x, y)
            elif (x, y) == (-8, 3): put('floor-grate', x, y)
            elif (x, y) == (6, -1): put('floor-drain', x, y)
            elif (x, y) in ((10, 5), (-4, -5), (4, 3)): put('floor-broken', x, y, r.choice((0, 90, 180)))
            else: put('floor-' + r.choice('1123' if r.random() > .12 else '4'), x, y, r.choice((0, 90, 180, 270)))
    N = {-12: 'niche', -10: 'niche', -8: '', -6: 'torch', -4: '-b', -2: '-c', 0: '', 2: '-b', 4: 'cracked', 6: 'torch', 8: '-c', 10: 'niche', 12: 'niche'}
    for x in X: k = N[x]; put('wall' + (k if k.startswith('-') else '-' + k if k else ''), x, 8)
    for x in X: put('arch-low', x, -8) if x == 0 else put('wall' + r.choice(('-low', '-b-low', '-c-low')), x, -8)
    for i, y in enumerate(Y):
        for s in (-1, 1): k = ('-b', '', '-torch', '-window', '', '-torch', '-c', '')[i]; put('wall' + k, s * 13, y, -90 if s > 0 else 90)
    for x, y, k in ((-13, 8, 'in'), (13, 8, 'in'), (-13, -8, 'in-low'), (13, -8, 'in-low')): put('wall-corner-' + k, x, y)
    for y in (-3, 1, 5):
        for x in (-5, 5): put('pillar-round' if (x, y) != (5, -3) else 'pillar-broken', x, y)
    put('throne', 0, 6.3); put('altar', 0, 3.2, 180) if False else None; put('brazier', -2.3, 5.6); put('brazier', 2.3, 5.6); put('sarcophagus-knight', -9, -2, 90); put('sarcophagus', -9, 1.0 - 6.4, 90); put('sarcophagus-open', 9, 1, 80); put('statue-1', -2.6, 7.1); put('statue-2', 2.6, 7.1); put('coffin-standing', 8.6, 7.1); put('coffin-open', 11, -3.4, 15); put('book-stand', 3.3, 1.2, 30)
    for id, x, y, t in (('urn-1', -11.8, 6.6, 0), ('urn-2', -11.2, 7.0, 40), ('urn-3', -11.9, 5.9, 0), ('urn-broken', 7.0, 6.6, 30), ('crate-1', 11.9, 6.4, 12), ('crate-2', 11.1, 6.9, 40), ('barrel', 12.0, 5.4, 0), ('barrel', 12.1, -6.9, 0), ('crate-1', 11.1, -6.9, -8), ('bones-1', 8.6, -5.3, 30), ('bones-2', -3.2, -2.1, 0), ('candles-1', -1.5, 4.4, 0), ('candles-2', -7.6, -2.9, 0), ('candles-2', 1.7, 3.9, 50), ('candles-3', 7.6, 2.3, 0), ('candles-1', 3.9, .7, 0), ('chest-2', -11.6, 3.0, 80), ('chest-1-open', 11.9, 3.2, -80), ('skull-shelf', -3.9, 7.35, 0), ('chandelier', 0, -2, 0), ('cobweb-high', 12.7, 7.7, 0)): put(id, x, y, t)
    return I
def graveyard():
    r = random.Random(9); I = []; put = lambda id, x, y, turn=0, z=0, k=1: I.append(dict(id=id if id.startswith(('crypt', 'town')) else 'moor-' + id, at=(x, y), turn=turn, z=z, k=k))
    # stone wall round the yard: x -14..10, y -3..13 ; gate on the south side at x = -2
    for x in range(-12, 10, 2): put('wall-gate-open' if x == -2 else 'wall-broken' if x == 4 else 'wall', x, -4, 0)
    for y in range(-2, 12, 2): put('wall' if y != 4 else 'wall-broken', -14, y, 90); put('wall', 10, y, 90)
    for x in range(-12, 10, 2): put('wall', x, 12)
    for x, y, t in ((-14, -4, 0), (10, -4, 90), (10, 12, 180), (-14, 12, -90)): put('wall-corner', x, y, t)
    for j, y in enumerate((.2, 3.3, 6.4)):
        for x in (-11.6, -9.3, -6.9, -4.8, .6, 2.9, 5.3, 7.7):
            if r.random() < .13 or (j == 2 and -1 < x < 9) or (x, j) in ((7.7, 0),): continue
            put(f'grave-{r.randint(1, 7)}', x + r.uniform(-.3, .3), y + r.uniform(-.3, .3), r.uniform(-9, 9), 0, r.uniform(.92, 1.08))
    put('grave-8', -6.9, 9.5, 4); put('mausoleum-2', 4.8, 8.6, 0); put('cross-1', -2, 9.6, 0); put('cross-2', -12.3, 9.9, 12); put('open-grave', 7.0, .6, 8); put('tree-5', -10.2, 9.3, 30); put('tree-1', 13.4, 8.5, 20); put('tree-4', -17.5, 3.0, 0); put('tree-2', -17, 12.5, 0); put('tree-3', 14.0, -2.2, 0); put('tree-1', -19, -13, 140); put('tree-2', 17, 15, 90)
    put('lamp', -4.3, -5.3, 0); put('lamp-dead', 9.5, -5.8, 20); put('shrine', -7.2, -5.5, 0); put('crows', 2.2, -5.6, 10); put('cart-broken', 8.0, -9.8, -20); put('scarecrow', -13.5, -12, 0)
    for id, x, y, t in (('boulder-1', 17, -7, 0), ('boulder-3', -9.8, -5.8, 0), ('boulder-2', -17.8, -3.5, 60), ('boulder-4', 15.5, 3.5, 20), ('thorns-1', -16, -1, 0), ('thorns-2', 11.6, 1.5, 0), ('thorns-1', 12.2, 11.9, 70), ('mushrooms', 12.0, 7.2, 0), ('mushrooms', -9.0, 8.2, 60)): put(id, x, y, t)
    for _ in range(90):
        x, y = r.uniform(-21, 20), r.uniform(-15, 17); road = abs(y + 8 + 1.2 * math.sin(x * .18)) < 2.3 or (abs(x + 2) < 1.4 and y < 8)
        if road or (2 < x < 8 and 6 < y < 11.5) or (5.5 < x < 9 and -1 < y < 2.4): continue
        put(r.choice(('grass-1', 'grass-2', 'grass-2', 'grass-3', 'heather-1', 'heather-2')), x, y, r.uniform(0, 360), 0, r.uniform(.8, 1.2))
    for x in range(-20, -14, 2): put('fence', x, -11.2, 0)
    put('fence-broken', -13, -11.2) ; put('fence', -11, -11.2); put('fence-end', -9, -11.2)
    return I
def town_square():
    r = random.Random(12); I = []; put = lambda id, x, y, turn=0, z=0, k=1: I.append(dict(id=id if id.startswith(('crypt', 'moor')) else 'town-' + id, at=(x, y), turn=turn, z=z, k=k))
    for a in (('tavern', -8, 13.5), ('chapel', 9.5, 14.5), ('house-1', -16.5, 3.5, 84), ('house-2', -15.5, -5.5, 92), ('house-3', 17, 3.5, -93), ('smithy', 15.5, -7.5, -86), ('house-4', -19.5, 14, 20), ('house-5', 20.5, 15.5, -12), ('gate', .8, 24, 180), ('fountain', 0, 0), ('stash', 6.4, 4.6, -22), ('notice-board', -4.6, 6.2, 10), ('wagon', -8.2, -5.8, 62), ('stall-1', -7.6, 1.6, 72), ('stall-2', 6.0, -4.6, -30), ('stall-3', 8.8, -.4, -74), ('lamp', -3.9, -3.9, 20), ('lamp', 3.9, 4.0, 20), ('lantern-string', .4, 7.4, 4), ('lantern-string', -10.6, -1.8, 70), ('sign-mercenary', 11.2, 6.6, -40), ('sign-merchant', -11.4, -7.4, 30),
              ('barrels', -12, 7.6, 20), ('crates', 10.6, -3.6, 15), ('crates', -11.0, -8.6, 50), ('bench', 1.2, -4.0, 180), ('bench', -3.7, 2.0, 65), ('flowerbox', 4.9, 8.6, 4), ('flowerbox', 12.5, .4, 88), ('laundry', -13, -.9, 20), ('woodpile', 12.3, -12.2, -80), ('cart', 3.4, -9.3, 24), ('moor-tree-1', 13.4, 9.2, 60), ('moor-tree-3', -14.6, 9.0, 10), ('moor-hay', 8.6, -10.9, 30), ('moor-tree-2', -21, -1.5, 0), ('moor-tree-1', 23, 8.5, 200)): put(*a)
    for x in (-25.2, -21.2, -17.2, -13.2, -9.2, 10.8, 14.8, 18.8, 22.8): put('palisade' + ('-torch' if x in (-9.2, 10.8) else ''), x, 24, 180)
    for _ in range(46):
        x, y = r.uniform(-24, 24), r.uniform(-15, 22)
        if abs(x) < 12.5 and y < 9 or (-15 < x < 14 and y > 8) or abs(x) > 12 and abs(x) < 21: continue
        put(r.choice(('moor-grass-1', 'moor-grass-2', 'moor-grass-3')), x, y, r.uniform(0, 360), 0, r.uniform(.7, 1))
    return I
def staged(M, J):
    import numpy as np
    if 'crypt-throne' in M:
        b = dict(items=crypt_hall(), ground=(14, 13, 17), groundz=-.2, suns=[dict(rot=(25, 0, 30), e=.55, color=(150, 170, 220), ang=40, shadow=False)], sky=(70, 80, 110), ambient=.30, lamps=3.2, glow=1.1); views(J, 'scene-crypt', b, (0, .6, 0), 27, ((-7.5, -6.5, 1.75), (1.5, 6, 1.5)), 44)
    low = [dict(rot=(66, 0, 62), e=4.2, color=(255, 205, 140), ang=2), dict(rot=(35, 0, -110), e=.6, color=(150, 170, 215), ang=40, shadow=False)]
    if 'moor-lamp' in M:
        rect = (-24, -18, 24, 24); road = lambda X, Y: 1.15 - np.abs(Y + 8 + 1.2 * np.sin(X * .18)) / 2.3; path = lambda X, Y: np.where(Y < 8, 1.0 - np.abs(X + 2) / 1.5, 0) * (Y > -7)
        b = dict(items=graveyard(), image=paint_ground('graves', rect, 'moor-grass', [('dead-grass', lambda X, Y: .5 + .35 * np.sin(X * .3 + 1) * np.cos(Y * .27)), ('heather', lambda X, Y: .15 + .5 * np.exp(-((X + 17) ** 2 + (Y + 1) ** 2) / 30)), ('leaf-litter', lambda X, Y: 1.1 * np.exp(-((X - 13.4) ** 2 + (Y - 8.5) ** 2) / 16) + .9 * np.exp(-((X + 17) ** 2 + (Y - 12.5) ** 2) / 9)), ('road', road), ('mud', lambda X, Y: road(X, Y) - .55), ('gravel', path), ('grave-soil', lambda X, Y: 1.0 * np.exp(-((X - 7.3) ** 2 + (Y - .6) ** 2) / 4))]), rect=rect, suns=low, sky=(168, 160, 160), ambient=.62, lamps=2.2, mist=dict(near=14, far=70, color=(188, 170, 150), max=.85)); views(J, 'scene-graves', dict(b, mist=dict(b['mist'], near=24, far=90)), (0, 1.5, 0), 30, ((-3.4, -11.5, 1.7), (1.5, 4, 1.9)), 40); J['scene-graves-eye']['mist'] = b['mist']
    if 'town-tavern' in M:
        rect = (-30, -24, 30, 32); sq = lambda X, Y: 1.9 - np.sqrt((X / 11) ** 2 + (Y / 9) ** 2); way = lambda X, Y: np.maximum(np.where(Y > 0, 1.35 - np.abs(X - .8) / 3, 0), np.where(Y < 0, 1.35 - np.abs(X - 1) / 3.2, 0))
        b = dict(lampshadow=False, items=town_square(), image=paint_ground('town', rect, 'moor-grass', [('dead-grass', lambda X, Y: .45 + .3 * np.sin(X * .4) * np.cos(Y * .3)), ('road', lambda X, Y: 2.3 - np.sqrt((X / 11) ** 2 + (Y / 9.5) ** 2)), ('mud', lambda X, Y: .9 * np.exp(-((X + 11) ** 2 + (Y + 6) ** 2) / 14) + .9 * np.exp(-((X - 11) ** 2 + (Y + 9) ** 2) / 10)), ('cobbles', lambda X, Y: np.maximum(sq(X, Y), way(X, Y))), ('mossy-cobbles', lambda X, Y: np.minimum(sq(X, Y), .30 + .3 * np.sin(X * .7 + 2) * np.cos(Y * .6))), ('leaf-litter', lambda X, Y: 1.0 * np.exp(-((X - 13.4) ** 2 + (Y - 9.2) ** 2) / 7))]), rect=rect, suns=low, sky=(168, 160, 160), ambient=.55, lamps=2.4, mist=dict(near=26, far=95, color=(188, 170, 150), max=.85)); views(J, 'scene-town', b, (0, 2.2, 0), 38, ((-4.0, -9.5, 1.75), (1.2, 8, 2.7)), 42); J['scene-town-eye']['mist'] = dict(b['mist'], near=16, far=80)
    return J
