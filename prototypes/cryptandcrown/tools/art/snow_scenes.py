"""The staged scenes of act 3: the Cold Stair, the Glass Lake, the King's Road, Last Hearth and the king's hall. Loaded by snow_sheets.py."""
import json, math, os, random, sys
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.normpath(os.path.join(HERE, '../..')); sys.path.insert(0, HERE)
from world_scenes import views
from fen_scenes import scatter
MIST = dict(color=(150, 176, 214), near=26, far=130, max=.75)
DAY = dict(suns=[dict(rot=(64, 0, 48), e=2.9, color=(255, 220, 184), ang=4), dict(rot=(50, 0, -130), e=.5, color=(150, 186, 255), ang=40, shadow=False)], sky=(112, 146, 206), ambient=.62, glow=1.6, lamps=2.2, lampshadow=False)
def ground(name, rect, base, layers, px=40):
    """A painted ground for a scene: layers = (tile, f(X, Y) -> 0..1), edges broken up by noise."""
    import numpy as np; from PIL import Image; from world_atlas import fbm
    G = json.load(open(os.path.join(ROOT, 'assets/ground/snow.json'))); im = np.asarray(Image.open(os.path.join(ROOT, 'assets/ground/snow.webp')).convert('RGB'), float); x0, y0, x1, y1 = rect; W, H = int((x1 - x0) * px), int((y1 - y0) * px); X, Y = np.meshgrid(x0 + (np.arange(W) + .5) / px, y1 - (np.arange(H) + .5) / px)
    def tile(n): i = G['names'].index(n); t = im[i // 4 * 512:i // 4 * 512 + 512, i % 4 * 512:i % 4 * 512 + 512]; return t[(-Y / 4 * 512).astype(int) % 512, (X / 4 * 512).astype(int) % 512]
    out = tile(base); n1, n2 = fbm(W, H, 14, 11, 5, 4), fbm(W, H, 60, 46, 6, 3)
    for t, fn in layers: k = np.clip((fn(X, Y) + (n1 - .5) * .9 + (n2 - .5) * .5 - .5) * 3.5 + .5, 0, 1)[..., None]; out = out * (1 - k) + tile(t) * k
    p = os.path.join(HERE, 'cache', f'snow-ground-{name}.png'); os.makedirs(os.path.dirname(p), exist_ok=True); Image.fromarray(out.clip(0, 255).astype('uint8')).save(p); return p.replace('\\', '/')
def putter(I, pre):
    def put(id, x, y, turn=0, z=0, k=1): I.append(dict(id=pre + id, at=(x, y), turn=turn, z=z, k=k))
    return put
def coldstair():
    r = random.Random(4); I = []; put = putter(I, 'snow-')
    for x in range(-22, 3, 4): put('cliff-stairs' if x == -6 else 'cliff-b' if x % 8 else 'cliff', x, 4)
    put('cliff-out', 6, 4, 90); put('cliff-out', 14, 4)
    for y in (8, 12): put('ice-cliff-1' if y == 8 else 'cliff', 6, y, 90); put('cliff-b', 14, y, -90)
    put('cliff-in', 6, 16, 90); put('cliff-in', 14, 16); put('ice-cliff-2', 10, 16); [put('cliff' if x % 8 else 'cliff-b', x, 4) for x in (18, 22, 26)]
    for x in range(-26, 31, 4): put('ice-cliff-2' if x == 2 else 'cliff-stairs' if x == 22 else 'cliff-b' if x % 8 else 'cliff', x, 19, 0, 4)
    put('rope-bridge-post', 6, 8.5, 0, 4); put('rope-bridge', 8, 8.5, 0, 4); put('rope-bridge', 12, 8.5, 0, 4); put('rope-bridge-post', 14, 8.5, 180, 4)
    for a in (('shrine', -12, 9.5, 10, 4), ('campfire-lit', -1.5, 9.6, 20, 4), ('prayer-flags', -.5, 14.4, 6, 4), ('tent-wreck', 2.4, 12.4, 30, 4), ('cairn-1', 4.3, 6.2, 0, 4), ('cairn-2', -9.3, 6.0, 0, 4), ('pine-1', -17, 13, 0, 4), ('pine-2', -7.5, 15, 60, 4), ('pine-1', 19.5, 12.5, 80, 4), ('pine-3', 25, 9, 0, 4), ('pine-2', 16.8, 15.2, 200, 4), ('boulder-4', -20, 8, 20, 4), ('boulder-2', 22, 7, 50, 4), ('drift-2', -15, 6.8, 20, 4), ('drift-1', 2, 7.0, 10, 4), ('drift-2', 19, 8, 0, 4), ('waystone-on', -14, -4.5), ('mile-post', -3.4, -2.2, 10), ('pine-4', 3, -3.5, 24), ('pine-1', -21, -1, 0), ('pine-2', -18, -9, 40), ('pine-3', 9.5, -1.5, 30), ('pine-1', 17, -3, 100), ('pine-2', 22, -8, 0), ('boulder-1', -9.8, -1.2, 0), ('boulder-2', 12, -8.5, 100), ('boulder-3', .3, 1.0, 30), ('sledge-1', -6.5, -8.5, -20), ('drift-3', -11, -10, 12), ('drift-2', 5.5, -9.5, 24), ('drift-1', -1, -7, 0), ('drift-3', 20, 0, 0), ('bush-1', -8.7, -4.2), ('bush-2', 1.2, -1.6), ('bush-1', 10.3, 2), ('bush-2', -16.5, .6), ('ice-spike-1', 9.2, 12), ('ice-spike-3', 11.4, 13.2), ('ladder', 10.6, 2), ('pine-1', -24, 24, 0, 8), ('pine-2', -12, 23, 0, 8), ('pine-1', 3, 24, 50, 8), ('pine-2', 12, 22.5, 90, 8), ('pine-1', 28, 24, 0, 8)): a[0] != 'ladder' and put(*a)
    put('ladder', 14, 4 - 1.3, 0) ; scatter(I, r, ('snow-tuft-1', 'snow-tuft-2'), 60, (-25, -14, 28, 3), lambda x, y: True); return I
def glasslake():
    r = random.Random(9); I = []; put = putter(I, 'snow-')
    for a in (('sledge-2', -3.5, 2.5, 20), ('sledge-1', -12, -4, 130), ('cart', 9, 6.5, 30), ('ice-plate', 3.2, -3.4, 0), ('ice-plate', -10.5, 7, 100), ('ice-plate', 15, -5, 60), ('ice-hole', -7.0, -6.2, 0), ('fish-hut', -10.5, 1.2, 12), ('ice-spike-2', 6.8, 1.4, 0), ('ice-spike-1', 8.2, .2, 40), ('ice-spike-3', 1.8, 8.5, 0), ('ice-spike-2', -17, 4, 90), ('ice-spike-1', 17, 2, 0), ('spears', 2.2, 4.6, 0), ('banner-pole', 4.5, 9, 0), ('brazier-lit', -1.6, -5.0, 0), ('drift-2', 12, 11, 0), ('drift-3', -5, 11.5, 0), ('drift-1', 6, -8, 0), ('drift-2', -16, -9, 20), ('tent-wreck', 13.5, 1.5, -40), ('boulder-2', -18, 13, 0), ('pine-1', -14, 15, 0), ('pine-2', -8, 17, 0), ('pine-3', 3, 17, 0), ('pine-1', 11, 17, 70), ('pine-2', 18, 14, 0), ('pine-1', 22, 18, 0), ('boulder-4', 7, 15, 40), ('drift-3', 2, 14, 0)): put(*a)
    for x, y, t in ((-4.8, -2, 20), (-2.2, -1.2, 15), (.5, -.4, 24), (-6.8, 5.6, 10), (-3.9, 6.6, 18), (-.9, 7.4, 14), (5.6, -5.4, 30), (8.6, -4.2, 22), (11.6, -2.6, 26), (-9.6, -2.6, 12), (-.6, 3.7, 12), (4.6, 2.4, 20), (-13.8, .2, 8), (-4.0, -8.4, 18), (.6, -7.4, 25)): put(f'ice-soldier-{r.choice((1, 2, 3))}', x, y, t)
    return I
def kingsgate():
    r = random.Random(2); I = []; put = putter(I, 'snow-'); put('gatehouse', 0, 6); put('portcullis', 0, 6, 0, 1.6)
    for x in (8, 12): put('wall', x, 6); put('wall-b', -x, 6)
    for s in (-1, 1): put('tower', s * 16.4, 6)
    for i, x in enumerate((20.8, 24.8)): put('wall-b' if i else 'wall', x, 6); put('wall' if i else 'wall-b', -x, 6)
    for a in (('winch', 9, 9.6, 180), ('ballista', 5.8, -3.2, 20), ('ballista', -7.2, -2.4, -25), ('barricade', -5.2, -7.6, 6), ('barricade', 4.6, -8.4, -8), ('barricade', 10.6, -6.8, -25), ('barricade', -11, -6.2, 22), ('brazier-lit', -2.8, .6), ('brazier-lit', 2.8, .6), ('brazier', 8.6, -1), ('beacon', -12.5, .5), ('beacon-lit', 13, .2), ('banner-pole', -4.2, -4.6), ('banner-pole', 3.4, -5.4), ('spears', -9.2, -4.6, 20), ('spears', 7.6, -5.4, 100), ('cart', -14.5, -5, 100), ('sledge-1', 15.5, -5.5, 60), ('mile-post', 2.6, -12, 0), ('drift-3', 9, 1.6, 0), ('drift-2', -8.5, 1.8, 0), ('drift-3', -18, -3, 30), ('drift-2', 19, -8, 0), ('drift-1', -1.9, -10.5, 60), ('pine-1', -21, -9, 0), ('pine-3', 20, -2, 0), ('pine-2', 23, -11, 0), ('boulder-1', -16, -11, 0), ('boulder-4', 12, -12, 0), ('tent-wreck', 16, -10, 0), ('bush-1', 6.6, -11.3), ('bush-2', -7, -11.5)): put(*a)
    scatter(I, r, ('snow-tuft-1', 'snow-tuft-2'), 40, (-25, -15, 25, 2), lambda x, y: abs(x) > 3); return I
def lasthearth():
    r = random.Random(7); I = []; put = putter(I, 'hearth-'); land = putter(I, 'snow-')
    for a in (('inn', -1, 13.5), ('stable', 15.5, 11.5, -22), ('smithy', 15.6, -2.4, -82), ('chapel', -16.5, 11.5, 30), ('house-1', -15.8, -1.5, 82), ('house-2', 13.5, -15.0, -150), ('house-3', -13.5, -13.5, 128), ('gate-arch', 0, -14), ('fire-bowl', .5, .2), ('well', -6.2, 2.6, 20), ('stash', 5.8, 2.4, -24), ('market-sledge', 6.4, -5.4, -62), ('fur-stall', -6.6, -4.0, 62), ('notice-board', 2.9, -9.6, -16), ('bench', -.9, -2.5, 8), ('bench', 3.1, 1.0, 84), ('bench', -2.1, 1.6, -72), ('lantern-post', -3.4, -8.8, 12), ('lantern-post', 3.6, 5.1, 0), ('lantern-post', -9.3, 6.0, 30), ('lantern-string', -4.6, -6.4, 62), ('lantern-string', 5.6, -1.3, 96), ('woodpile-1', 9.9, 5.6, -36), ('woodpile-2', -10.2, -7.9, 20), ('barrels', 9.4, -.6, 10), ('crates', 8.9, -9.0, 25), ('snow-heap-1', -2.9, -11.3, 96), ('snow-heap-2', 2.9, -12.0, 80), ('snow-heap-1', -9.6, 1.0, 70), ('snow-heap-2', 9.7, 2.6, 0), ('snowman', -3.6, 5.0, 20), ('graves', -19, 3.4, 75), ('sign-smith', 10.6, -6.0), ('sign-merchant', 3.6, -7.2), ('sign-inn', -5.0, 7.0), ('sign-mercenary', -9.6, -2.3), ('fence', -6.0, -14), ('fence', 6.0, -14), ('fence', 10.0, -14) if False else ('fence', -10.0, -14), ('snow-heap-1', 6.5, 8.0, 0)): put(*a)
    for a in (('pine-1', -25, 7), ('pine-2', -23, -6), ('pine-1', -21, 20), ('pine-2', -11, 21.5), ('pine-1', 10, 21), ('pine-1', 23.5, 4), ('pine-2', 22, 17), ('pine-2', -6, -21), ('pine-1', 6, -21), ('pine-1', 22, -12), ('pine-3', -20, -18), ('drift-2', -8.6, -17, 10), ('drift-3', 19, -6, 70), ('drift-1', -20, 0, 0), ('boulder-2', -9, 20, 0), ('boulder-1', 19.5, 18), ('bush-1', -7.6, -16.2), ('bush-2', 6.9, -16.5)): land(*a)
    return I
def kingshall():
    r = random.Random(11); I = []; W, D = 13, 11; X = [(i - 6) * 2 for i in range(W)]; Y = [(j - 5) * 2 for j in range(D)]; put = putter(I, 'hall-')
    for x in X:
        for y in Y:
            if (x, y) in ((-10, -8), (-10, -10)): (y == -8) and put('stairs-down', -10, -9, 180)
            elif x == 0 and y < 4: put('floor-carpet-end' if y == -10 else 'floor-carpet', x, y)
            elif abs(x) == 2 and y < 4: put('floor-boards', x, y)
            elif (x, y) in ((8, -8), (-8, 6)): put('floor-broken', x, y, 90)
            elif (x, y) == (10, -4): put('floor-fur', x, y, 30 * 0)
            elif (x, y) == (-10, 0): put('floor-rug', x, y)
            elif (x, y) in ((6, -2), (-6, -4), (-8, -2), (8, 2), (4, 0)): put('floor-worn', x, y, r.choice((0, 90)))
            else: put(f'floor-{r.choice((1, 2, 3, 4))}', x, y, r.choice((0, 90, 180, 270)))
    n = {-12: 'wall', -10: 'wall-window', -8: 'wall-niche', -6: 'wall-torch', -4: 'wall-banner', -2: 'wall-b', 0: 'wall', 2: 'wall-b', 4: 'wall-banner', 6: 'wall-torch', 8: 'wall-cracked', 10: 'wall-window', 12: 'wall-c'}
    for x in X: put(n[x], x, 11); (abs(x) > 2) and put('wall-torch-low' if abs(x) == 6 else 'wall-low', x, -11)
    side = ('wall-c', 'wall-torch', 'wall-shield', 'wall-b', 'wall-window', 'wall-hearth', 'wall-shield', 'wall-torch', 'wall-banner', 'wall-b', 'wall-c')
    for j, y in enumerate(Y): put(side[j], -13, y, 90); put(side[j], 13, y, -90)
    put('great-doors-open', 0, -11); [put('wall-low', x, -11) for x in ()]; [put('wall-end-low' if False else 'wall-corner-in', x, 11) for x in (-13, 13)]; [put('wall-corner-in-low', x, -11) for x in (-13, 13)]; [put('wall-end-low', x, -11) for x in (-3, 3)]
    for x, y in ((-3.6, 3), (3.6, 3), (-3.6, -3), (3.6, -3), (-3.6, -8.6), (3.6, -8.6)): put('pillar-square' if y == 3 else 'pillar-round' if (x, y) != (3.6, -8.6) else 'pillar-broken', x, y)
    put('throne', 0, 7.6)
    for a in (('table', -6.6, -.4, 90), ('table', -6.6, 3.9, 0), ('table-broken', 6.8, -.2, 80), ('table-overturned', 6.6, -5.6, -14), ('bench', -7.9, -.4, 90), ('bench', -5.4, -.6, 84), ('bench', 8.3, .4, 97), ('bench', -6.4, 2.7, 3), ('chair', -6.6, 5.1, 0), ('chair', -7.9, 5.1, 14), ('chair', 5.0, 3.4, -50), ('chandelier', -7.2, -5.6), ('chandelier-fallen', 7.8, 3.4), ('candelabra-lit', -4.9, 5.4), ('candelabra', 4.9, 5.2), ('brazier-lit', -2.5, 2.3), ('brazier', 2.5, 2.3), ('brazier-cold', -2.4, -6.2), ('brazier-cold', 2.4, -6.2), ('armour-stand', -11.9, 9.4, 30), ('armour-stand', 4.7, 9.9), ('armour-stand', -4.7, 9.9), ('tomb', -10.1, -4.1, 0), ('treasure', 10.3, 8.8, -25), ('treasure-small', 8.5, 9.6, 0), ('rubble-1', 10.4, -8.9, 20), ('rubble-2', 7.7, 8.0), ('banner-1', -8.4, 7.9), ('banner-2', 7.2, 6.2), ('banner-stand', -11.9, 5.6, 80), ('barrel', 11.9, 3.7), ('barrel', 11.8, 4.5), ('crate-1', 11.8, 5.5, 10), ('pot-1', -12, -6.6), ('pot-2', -11.6, -7.2), ('pot-3', -12.1, -7.8), ('bones-1', 4.9, -9.2), ('bones-2', -5.2, -7.6), ('coffin', -6.9, -9.1, 70), ('chest-3', 10.9, 6.9, -60), ('candles-2', -2.1, 4.2), ('candles-1', -11.7, 1.6), ('bench', 9.4, -6.9, 20)): put(*a)
    return I
def scenes(M):
    import numpy as np; J = {}
    if 'snow-cliff' in M:
        R = (-34, -24, 38, 44); g = ground('coldstair', R, 'fresh-snow', [('snow-rock', lambda X, Y: np.clip(1.1 - np.abs(Y - 2.5) / 2.2, 0, 1) * .8), ('snow-grass', lambda X, Y: .45 + .4 * np.sin(X * .31) * np.sin(Y * .27 + 1)), ('trodden-snow', lambda X, Y: np.clip(1.35 - np.abs(Y + 6 + 1.5 * np.sin(X * .2) - np.clip(0, 0, 1)) / 1.5, 0, 1) + np.clip(1.35 - np.abs(X + 6) / 1.3, 0, 1) * (Y > -7) * (Y < 9) + np.clip(1.35 - np.abs(Y - 8.5) / 1.3, 0, 1) * (X > -8)), ('icy-path', lambda X, Y: np.clip(.9 - np.hypot(X + 1, Y + 6) / 3, 0, 1))])
        b = dict(DAY, items=coldstair(), image=g, rect=R, mist=MIST, shelves=[(-34, 4.4, 5.6, 19.4, 3.985), (14.4, 4.4, 38, 19.4, 3.985), (5.6, 16.4, 14.4, 19.4, 3.985), (-34, 19.4, 38, 44, 7.985)]); views(J, 'coldstair', b, (-1, 4, 2), 31, ((-10.5, -8.5, 2.6), (-3, 8, 4.2)))
        R = (-30, -22, 31, 27); g = ground('glasslake', R, 'clear-ice', [('deep-ice', lambda X, Y: .5 + .6 * np.sin(X * .24 + 1) * np.sin(Y * .3)), ('cracked-ice', lambda X, Y: .42 + .5 * np.sin(X * .2 - 1) * np.cos(Y * .22)), ('white-ice', lambda X, Y: np.clip((Y - 9) / 4, 0, 1) + .35 + .3 * np.sin(X * .5) * np.sin(Y * .6)), ('fresh-snow', lambda X, Y: np.clip((Y - 11 - np.sin(X * .3)) / 3, 0, 1) + .2 + .35 * np.sin(X * .33 + 2) * np.sin(Y * .4 + 1))]); b = dict(DAY, items=glasslake(), image=g, rect=R, mist=MIST); views(J, 'glasslake', b, (0, 1, .5), 26, ((-7.5, -8.5, 2.2), (-1, 3, .8)))
        R = (-34, -24, 35, 30); g = ground('kingsgate', R, 'fresh-snow', [('camp-snow', lambda X, Y: np.clip(1.5 - np.abs(Y + 3) / 5, 0, 1) * np.clip(1.6 - np.abs(X) / 12, 0, 1)), ('courtyard', lambda X, Y: np.clip((Y - 7) / 2, 0, 1)), ('snow-cobbles', lambda X, Y: np.clip(1.6 - np.abs(X + .8 * np.sin(Y * .2)) / 2.4, 0, 1))]); b = dict(DAY, items=kingsgate(), image=g, rect=R, mist=MIST); views(J, 'kingsgate', b, (0, 1.5, 1.2), 32, ((-6.5, -11.5, 2.4), (1, 4, 2.8)))
    if 'hearth-inn' in M:
        R = (-34, -28, 35, 32); way = lambda X, Y: np.clip(1.5 - np.hypot(X, Y * 1.15) / 7.5, 0, 1) + np.clip(1.4 - np.abs(X) / 2.2, 0, 1) * (Y < 8); g = ground('lasthearth', R, 'fresh-snow', [('trodden-snow', lambda X, Y: np.clip(1.6 - np.hypot(X, Y) / 15, 0, 1)), ('camp-snow', lambda X, Y: np.clip(1.25 - np.hypot(X - 1, Y) / 9, 0, 1)), ('snow-cobbles', way), ('courtyard', lambda X, Y: np.clip(1.5 - np.hypot(X - .5, Y - .2) / 3.2, 0, 1)), ('frozen-mud', lambda X, Y: np.clip(1.4 - np.hypot(X - 13, Y - 7) / 3.5, 0, 1))]); b = dict(DAY, suns=[dict(DAY['suns'][0], e=1.9), DAY['suns'][1]], ambient=.55, lamps=3.2, items=lasthearth(), image=g, rect=R, mist=MIST); views(J, 'lasthearth', b, (0, 1.0, 1), 32, ((-4.5, -12.5, 2.5), (1.5, 6, 2.6))); J['lasthearth-far'] = dict(b, cam=dict(eye=(0, -38, 38), at=(0, 0, 0), fov=42), width=1600, height=1000)
    if 'hall-wall' in M:
        b = dict(items=kingshall(), ground=(18, 20, 26), groundz=-.2, suns=[dict(rot=(30, 0, 25), e=.95, color=(196, 206, 226), ang=40, shadow=False)], sky=(104, 112, 134), ambient=.70, lamps=5.5, glow=1.6, lampshadow=True); views(J, 'hall', b, (0, 1.8, 1.0), 33, ((-1.2, -10.4, 2.5), (.3, 5, 1.8))); J['hall-throne-eye'] = dict(b, cam=dict(eye=(-2.0, -1.6, 2.2), at=(.2, 8.4, 2.3), fov=52), width=1600, height=1000)
    return J
