"""The staged scenes of act 2: the causeway, Nether Wick, Reedholm and a room of the sluices. Loaded by fen_sheets.py."""
import json, math, os, random, sys
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.normpath(os.path.join(HERE, '../..')); sys.path.insert(0, HERE)
from world_scenes import views
MIST = dict(color=(176, 194, 184), near=24, far=120, max=.78)
DAY = dict(suns=[dict(rot=(52, 0, 40), e=3.0, color=(255, 240, 212), ang=9), dict(rot=(60, 0, -120), e=.8, color=(186, 212, 220), ang=40, shadow=False)], sky=(150, 176, 168), ambient=.72, glow=1.5, lamps=4, lampshadow=False, water=dict(z=-.25, color=(44, 76, 70), clear=.30, rough=.22))
def ground(name, rect, base, layers, px=40):
    """A painted ground for a scene: layers = (tile, f(X, Y) -> 0..1), edges broken up by noise."""
    import numpy as np; from PIL import Image; from world_atlas import fbm
    G = json.load(open(os.path.join(ROOT, 'assets/ground/fen.json'))); im = np.asarray(Image.open(os.path.join(ROOT, 'assets/ground/fen.webp')).convert('RGB'), float); x0, y0, x1, y1 = rect; W, H = int((x1 - x0) * px), int((y1 - y0) * px); X, Y = np.meshgrid(x0 + (np.arange(W) + .5) / px, y1 - (np.arange(H) + .5) / px)
    def tile(n): i = G['names'].index(n); t = im[i // 4 * 512:i // 4 * 512 + 512, i % 4 * 512:i % 4 * 512 + 512]; return t[(-Y / 4 * 512).astype(int) % 512, (X / 4 * 512).astype(int) % 512]
    out = tile(base); n1, n2 = fbm(W, H, 14, 11, 5, 4), fbm(W, H, 60, 46, 6, 3)
    for t, fn in layers: k = np.clip((fn(X, Y) + (n1 - .5) * .9 + (n2 - .5) * .5 - .5) * 3.5 + .5, 0, 1)[..., None]; out = out * (1 - k) + tile(t) * k
    p = os.path.join(HERE, 'cache', f'fen-ground-{name}.png'); os.makedirs(os.path.dirname(p), exist_ok=True); Image.fromarray(out.clip(0, 255).astype('uint8')).save(p); return p.replace('\\', '/')
def scatter(I, r, ids, n, rect, ok, k=(.8, 1.2)):
    for _ in range(n):
        x, y = r.uniform(rect[0], rect[2]), r.uniform(rect[1], rect[3])
        if ok(x, y): I.append(dict(id=r.choice(ids), at=(x, y), turn=r.uniform(0, 360), k=r.uniform(*k)))
SHORE = lambda x: 6.2 + 1.4 * math.sin(x * .22) + .8 * math.sin(x * .55 + 1)
def causeway():
    r = random.Random(3); I = []; put = lambda id, x, y, turn=0, z=0, k=1: I.append(dict(id='fen-' + id, at=(x, y), turn=turn, z=z, k=k))
    for i, x in enumerate(range(-22, 11, 4)): put('boardwalk-broken' if x == 2 else 'boardwalk', x, 0, 180 * (i % 2) if x != 2 else 0)
    put('bridge', 15.5, 0); [put('boardwalk', x, 0) for x in (21, 25)]
    for a in (('post-lantern', -13.5, 2.4, 190), ('post-lantern', -1.2, 2.3, 170), ('post-lantern-dead', 6.4, 2.5, 20), ('post-lantern', 11.4, 2.6, 200), ('rowboat', -8, -3.2, 24), ('rowboat-sunk', 4.5, -4.3, -30), ('wreck', -14, -8.5, 16), ('scarecrow-boat', 10.5, -6, 150), ('rock-heron', -3.2, -2.6, 0), ('raft', 18.5, -5.2, 30), ('hut', 20.5, 9.5, 8), ('heron-stone', -5.5, 8.2, 4), ('willow-1', -12, 9.6, 0), ('willow-2', 4, 11.5, 70), ('willow-4', -20, 12, 20), ('willow-3', 12.6, 9.4, 160), ('alder-1', -1, 13.5, 0), ('alder-2', -15.8, 15, 0), ('alder-3', 9, 14.5, 0), ('dead-tree-1', -23, -5.5, 0), ('dead-tree-2', 24, -8, 90), ('log-1', -9.5, 7.6, 30), ('boulder-1', 1.4, 8.6, 0), ('boulder-3', -17.6, 8.2, 40), ('boulder-2', 8.3, 8.8, 0), ('stump', -3, 9.9, 0), ('mushrooms', -8.3, 9.2, 0), ('stone-ring-1', -7.6, 12.5, 10), ('stone-ring-3', -5.1, 13.2, -5), ('stone-ring-2', -2.9, 12.1, -25), ('net-rack', 15.2, 8.8, -15), ('eel-trap-2', 13.9, 7.4, 20), ('lily-1', -4.5, -4.5, 0), ('lily-3', -2.2, -6.2, 50), ('lily-2', 1.0, -3.2, 0), ('lily-1', 8.0, -8.6, 80), ('lily-3', 13.8, -3.4, 0), ('lily-2', -17.5, -3.6, 0), ('rope-fence', 18.5, 2.1, 0)): put(*a)
    for x, y in ((-10.5, 4.6), (-7.2, 4.5), (-16.5, 4.6), (1.6, 5.1), (6.2, 5.2), (9.7, 6.2), (-19.5, -3), (-5.5, -7.5), (14, -8.5), (16.8, 6.1), (-1.5, 5.3), (-11.2, -4.8), (22.5, -3.5), (7.2, -3.0)):
        for _ in range(4): put(r.choice(('reeds-1', 'reeds-2', 'reeds-3', 'reeds-4', 'bulrush-1', 'bulrush-2')), x + r.uniform(-1.1, 1.1), y + r.uniform(-.7, .7), r.uniform(0, 360), -.25, r.uniform(.85, 1.15))
    scatter(I, r, ('fen-fern-1', 'fen-fern-2', 'fen-sedge-tuft-1', 'fen-sedge-tuft-2', 'fen-sedge-tuft-3'), 130, (-26, 6, 27, 19), lambda x, y: y > SHORE(x) + .6); return I
def netherwick():
    r = random.Random(8); I = []; put = lambda id, x, y, turn=0, z=0, k=1: I.append(dict(id='fen-' + id, at=(x, y), turn=turn, z=z, k=k))
    for a in (('church-tower', 5.5, 12, -8), ('sunk-house-1', -8, 7.5, 6), ('sunk-house-3', -17, 2.5, 74), ('sunk-house-2', 15, 5, -14), ('sunk-house-4', 9.5, -6.5, 20), ('sunk-house-1', 21, 15, -60), ('sunk-house-2', -9, 18, 20), ('sunk-chimney', -12.5, -6.2, 20), ('sunk-fence', -9.5, 1.6, 10), ('sunk-fence', -15.5, -4.5, 95), ('sunk-fence', 11.6, .2, -12), ('rowboat', -2.5, 3.6, -40), ('scarecrow-boat', 1.5, -5.5, 30), ('raft', -12, -3.5, 60), ('rock-heron', 3.4, 1.9, 0), ('dead-tree-1', 18.5, -4, 30), ('dead-tree-2', -21.5, 12, 0), ('willow-3', 24, 3, 0), ('garden-bed', -5.3, 1.3, 4), ('wreck', 17, -11, -20), ('lily-1', 2, 5.5, 0), ('lily-3', -6.5, -3.6, 0), ('lily-2', 7.5, 1.5, 0), ('lily-1', 13.5, -2.5, 120), ('rowboat-sunk', -16, -10, 30), ('post-lantern-dead', -1.4, -3.2, 60), ('boardwalk-broken', 1.5, -1.4, 0), ('boardwalk', -2.5, -1.4, 0), ('boardwalk-broken', -6.5, -1.4, 180), ('boardwalk', 5.5, -1.4, 0), ('post-lantern', 3.6, .5, 180)): put(*a)
    for x, y in ((-12.5, 4), (-3, 9.5), (10.5, 9), (18, 1), (5.3, -9), (-8, -9.5), (1, 9.4), (-20, -5), (13.5, 12.5)):
        for _ in range(4): put(r.choice(('reeds-1', 'reeds-2', 'reeds-3', 'reeds-4', 'bulrush-1')), x + r.uniform(-1.2, 1.2), y + r.uniform(-.8, .8), r.uniform(0, 360), -.35, r.uniform(.85, 1.15))
    return I
def reedholm():
    r = random.Random(5); I = []; D = .35
    def put(id, x, y, turn=0, z=D, k=1): I.append(dict(id='reed-' + id, at=(x, y), turn=turn, z=z, k=k))
    tiles = {(x, y) for x in range(-12, 13, 4) for y in range(-8, 9, 4)} | {(x, 12) for x in range(-8, 9, 4)} | {(-16, 0), (0, -12), (0, -16)}
    for x, y in sorted(tiles): put('boardwalk-corner' if (x, y) in ((12, -8),) else 'boardwalk-square', x, y, 0, 0)
    for a in (('smokehouse', 0, 0), ('tavern', -1, 11.6), ('house-1', -13.2, 8.6, 30), ('house-3', -14.8, -5.6, 88), ('house-4', 14.2, 7.4, -35), ('house-2', 15.4, .4, -88), ('smithy', 13.6, -11.6, -14), ('chapel', -11.2, -13.2, 90), ('gate', 0, -14), ('stash-trunk', 5.2, 4.6, -20), ('stall-1', -6.2, 3.8, 20), ('stall-2', -6.8, -1.2, 75), ('notice-post', 3.2, -6.2, -10), ('bench', -3.4, -4.8, 15), ('bench', 4.6, -1.6, 80), ('lantern-string', -5.2, -4.6, 62), ('lantern-string', 6.6, 1.4, 100), ('eel-rack', 2.6, 6.4, 5), ('net-drying', 8.9, 5.0, -50), ('barrels', -8.9, 1.9, 10), ('crates', 8.6, -6.6, 25), ('basket-pile', -4.1, 5.7, 0), ('flower-tub', -2.6, 7.0), ('flower-tub', 3.0, 7.1), ('flower-tub', -2.3, -9.2), ('flower-tub', 2.3, -9.2), ('sign-smith', 8.0, -8.9, 0), ('sign-merchant', -8.3, -2.9, 0), ('sign-mercenary', 9.9, 3.2, 0), ('ferry-bell', 1.5, -17.2, 90), ('rail', -4, -9.9), ('rail', 4, -9.9), ('rail', -8, -9.9), ('rail-post-lantern', -2.1, -9.9), ('rail-post-lantern', 2.1, -9.9), ('rail-post-lantern', -13.7, 1.9, 0), ('rail', -1.9, -12, 90), ('rail', 1.9, -12, 90)): put(*a)
    for a in (('jetty', 6, -17.2), ('barge', 7.6, -20.6, 180), ('raft-shop', -7, -18.4, 8), ('rowboat-tied', -19.4, 4.6, 70), ('rowboat-tied', 20.3, -5.2, 100)): put(*a, z=0)
    for id, x, y, t in (('rowboat', -18.6, -13, 40), ('lily-1', -14, -19, 0), ('lily-3', 3, -23, 50), ('willow-2', 23, 15, 0), ('willow-1', -23, 14, 60), ('alder-2', -12, 19, 0), ('alder-1', 15, 20, 0), ('rock-heron', -2.9, -20.6, 20)): I.append(dict(id='fen-' + id, at=(x, y), turn=t))
    for x, y in ((-20, 9), (19, 12), (-17.5, -17.5), (12, -23), (22, -12), (-22, -2), (9, 17.5), (-8, 18), (24, 4)):
        for _ in range(5): I.append(dict(id='fen-' + r.choice(('reeds-1', 'reeds-2', 'reeds-3', 'reeds-4', 'bulrush-1')), at=(x + r.uniform(-1.5, 1.5), y + r.uniform(-1, 1)), turn=r.uniform(0, 360), z=-.35))
    return I
def sluiceroom():
    r = random.Random(6); I = []; W, D = 13, 9; X = [(i - 6) * 2 for i in range(W)]; Y = [(j - 4) * 2 for j in range(D)]
    def put(id, x, y, turn=0, z=0, k=1): I.append(dict(id='sluice-' + id, at=(x, y), turn=turn, z=z, k=k))
    for x in X:                                                    # a channel of two cells runs from west to east (y 0 and 2), with a side basin to the south in the east
        for y in Y:
            if y in (0, 2):
                if x in (-4, 4): put('channel-bridge', x, y)
                continue
            if y == -2: put('channel', x, y)
            elif y == 4: put('channel', x, y, 180)
            elif (x, y) in ((-10, -6), (-10, -8)): (y == -6) and put('stairs-down', -10, -7, 180)
            elif (x, y) == (0, -6): put('floor-drain', x, y)
            elif (x, y) in ((8, -4), (-8, 6)): put('floor-grate', x, y)
            elif (x, y) in ((2, -6), (-2, 8), (10, 6)): put('floor-broken', x, y, r.choice((0, 90, 180)))
            else: put(f'floor-{r.choice((1, 2, 3, 4))}', x, y, r.choice((0, 90, 180, 270)))
    n = {-12: 'wall', -10: 'wall-niche', -8: 'wall-torch', -6: 'wall-c', -4: 'wall-window', -2: 'wall-torch', 0: 'wall-cracked', 2: 'wall-torch', 4: 'wall-b', 6: 'wall-niche', 8: 'wall-torch', 10: 'wall-c', 12: 'wall-b'}
    for x in X: put(n[x], x, 9); put('wall-torch-low' if x in (-6, 6) else 'wall-low', x, -9)
    for y in Y:
        if y in (0, 2): continue
        put('wall-b' if y > 2 else 'wall', -13, y, 90); put('wall-c' if y > 2 else 'wall', 13, y, -90)
    for x, y in ((-13, 9), (13, 9), (-13, 3), (-13, -1), (13, 3), (13, -1)): put('wall-corner-in' if y == 9 else 'wall-end', x, y)
    [put('wall-corner-in-low', x, -9) for x in (-13, 13)]
    for x, y in ((-7, 5), (7, 5), (-7, -3.2), (7, -3.2)): put('pillar-round' if x < 0 else 'pillar-square', x, y)
    for a in (('water-wheel', 0, 1.1, 0, -1.1), ('pipe-wall', -12, 9), ('pipe-wall', 4, 9), ('pipe-wall', 10, 9), ('pipe-elbow', 12, 8), ('pipe-wall', 13, 6, -90), ('valve-wheel', -2.2, 7.9), ('pump', 9.6, -5.6, -20), ('gear-rack', 2.8, 7.6), ('chain-hoist', -9, -2.9, 90), ('work-bench', -10.8, 7.6, 20), ('lamp-stand', -4.9, 5.2), ('lamp-stand', 5.2, -3.6), ('crate-1', 11.8, -7.8, 10), ('crate-2', 11.0, -8.0, 30), ('crate-1', 11.9, -6.9, -6), ('barrel', 10.2, -8.0), ('barrel', -5.9, -7.9), ('barrel', -5.2, -8.1), ('pot-1', 6.0, 8.0), ('pot-2', 6.6, 7.8), ('pot-3', 5.5, 7.6), ('pot-1', -6.5, -7.1), ('net-pile', 4.9, -7.3, 20), ('bones', -2.4, -5.0), ('sacks', 8.3, -7.8, 15), ('anchor', -8.4, 7.2, -15), ('ferry-boat-wreck', 1.8, -5.0, -12), ('chandelier', -2, -5.4), ('chandelier', 6, 5.6), ('pipe-big', 8, 7.7), ('pot-3', 9.6, 7.5)): put(*a)
    return I
def scenes(M):
    import numpy as np; J = {}
    if 'fen-willow-1' in M:
        R = (-30, -16, 31, 27); sh = lambda X: 6.2 + 1.4 * np.sin(X * .22) + .8 * np.sin(X * .55 + 1); g = ground('causeway', R, 'black-bed', [('silt', lambda X, Y: np.clip((Y - sh(X) + 3.2) / 2.5, 0, 1)), ('duckweed', lambda X, Y: np.clip(1.2 - np.hypot(X + 2, (Y + 6) * 1.3) / 4.5, 0, 1)), ('pale-mud', lambda X, Y: np.clip((Y - sh(X) + .2) / 1.2, 0, 1)), ('wet-moss', lambda X, Y: np.clip((Y - sh(X) - .6) / 1.5, 0, 1)), ('reed-grass', lambda X, Y: np.clip((Y - sh(X) - 2.5) / 3, 0, 1)), ('gravel-bank', lambda X, Y: np.clip(1.3 - np.abs(Y - 9.9 - np.sin(X * .2)) / 1.3, 0, 1))]); b = dict(DAY, items=causeway(), image=g, rect=R, mist=MIST, bank=dict(sin=[6.2, 1.4, .22, .8, .55, 1], top=.0, low=-.95)); views(J, 'causeway', b, (-3, 1.5, .5), 25, ((-9, -7.5, 2.4), (2, 7, 1.6)))
        R = (-30, -20, 31, 27); g = ground('netherwick', R, 'silt', [('black-mud', lambda X, Y: .5 + .5 * np.sin(X * .3) * np.sin(Y * .35)), ('drowned-cobbles', lambda X, Y: np.clip(1.4 - np.abs(Y + 1.4) / 2.6, 0, 1))]); b = dict(DAY, items=netherwick(), image=g, rect=R, groundz=-.95, mist=MIST); views(J, 'netherwick', b, (0, 3, .8), 30, ((-7, -11, 2.6), (4, 8, 3.2)))
    if 'reed-tavern' in M:
        R = (-32, -30, 33, 29); g = ground('reedholm', R, 'black-bed', [('silt', lambda X, Y: np.clip((np.abs(X) - 17) / 6, 0, 1) + np.clip((Y - 13) / 6, 0, 1))]); b = dict(DAY, items=reedholm(), image=g, rect=R, groundz=-1.3, mist=MIST, lamps=8); views(J, 'reedholm', b, (0, -1, .8), 30, ((-5.5, -12.5, 3.0), (2, 4, 1.9))); J['reedholm-far'] = dict(b, cam=dict(eye=(0, -44, 40), at=(0, -2, 0), fov=40), width=1600, height=1000)
    if 'sluice-wall' in M:
        b = dict(items=sluiceroom(), ground=(16, 26, 26), groundz=-1.1, suns=[dict(rot=(30, 0, 25), e=.95, color=(160, 200, 200), ang=40, shadow=False)], sky=(70, 110, 110), ambient=.55, lamps=4.2, glow=1.6, lampshadow=True, water=dict(z=-.35, color=(26, 74, 66), clear=.35, rough=.08)); views(J, 'sluice', b, (0, .5, .5), 27, ((-5.2, -7.6, 2.3), (1.5, 6, .9)))
    return J
