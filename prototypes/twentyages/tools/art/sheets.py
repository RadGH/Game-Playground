"""Contact sheets. python tools/art/sheets.py <name ...>   (no name = list them). Pictures go to shots/art/."""
import re, json, os, subprocess, sys
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.normpath(os.path.join(HERE, '../..')); SHOT = os.path.join(ROOT, 'shots', 'art')
sys.path.insert(0, HERE)
from build import blender
import numpy as np
from PIL import Image, ImageDraw, ImageFont

def label(path):
    j = json.load(open(path + '.labels.json'));
    for l in j['labels']: l['text'] = re.sub(r'\bi{2,3}\b|\bi$', lambda q: q[0].upper(), re.sub(r'^Aa ', 'Anti-air ', l['text']))
    im = Image.open(path).convert('RGB'); d = ImageDraw.Draw(im); W, H = im.size
    if j['labels'] and j['labels'][0]['text']:
        cols = len({round(l['x'], 4) for l in j['labels']}); size = max(11, min(34, int(W / cols / 8.6))); f = ImageFont.truetype('C:/Windows/Fonts/segoeuib.ttf', size)
        for l in j['labels'] if size > 11 else []:
            t = l['text']; ff = f
            while ff.size > 9 and d.textlength(t, ff) > W / cols * .96: ff = ImageFont.truetype('C:/Windows/Fonts/segoeuib.ttf', ff.size - 1)
            d.text((l['x'] * W, l['y1'] * H - size * .35), t, font=ff, fill=(255, 255, 255), stroke_width=max(1, size // 9), stroke_fill=(30, 36, 20), anchor='mb')
    a = np.asarray(im).astype(int); busy = np.where((np.abs(a - a[2, 2]).max(2) > 60).sum(1) > 3)[0]; top = max(0, int(busy[0]) - 40) if len(busy) else 0
    im.crop((0, top, W, H)).save(path); os.remove(path + '.labels.json')

def man(): return json.load(open(os.path.join(ROOT, 'assets/models/manifest.json')))
def items(ids, clip='idle', frame=0, team='blue', turn=-28, **k): return [dict(id=i, clip=clip, frame=frame, team=team, turn=turn, **k) for i in ids]

def jobs():
    M = man(); P = lambda p: [k for k, v in M.items() if v['pack'] == p]
    J = {}
    BIGP = ('horseman', 'catapult', 'settler-wagon')
    J['machines'] = dict(items=items(BIGP), cols=3, cell=(4.8, 5.6), px=112, lift=.16)
    J['people'] = dict(items=items([k for k in P('people') if k not in BIGP]), cols=5, cell=(2.0, 2.75), px=160, lift=.30)
    J['people-game'] = dict(items=items(P('people')), cols=13, cell=(1.7, 2.6), px=26, lift=.3)
    J['people-back'] = dict(items=items(P('people'), turn=150), cols=5, cell=(2.0, 2.75), px=140, lift=.30)
    J['enemies'] = dict(items=items(P('enemies'), team='red'), cols=5, cell=(2.8, 3.6), px=115, lift=.30)
    J['enemies-game'] = dict(items=items(P('enemies'), team='red'), cols=9, cell=(2.4, 3.4), px=26, lift=.3)
    clips = lambda id, cl, team='blue': [dict(id=id, clip=c, frame=f, team=team, turn=t, label=f'{c} {f}') for c, f, t in cl]
    J['clips-human'] = dict(items=clips('swordsman', [('idle', 0, -28), ('walk', 0, -60), ('walk', 3, -60), ('walk', 6, -60), ('walk', 9, -60), ('attack', 0, -28), ('attack', 4, -28), ('attack', 6, -28), ('attack', 8, -28), ('death', 5, -28), ('death', 9, -28), ('death', 21, -28)])
        + clips('warrior', [('idle', 0, -28), ('attack2', 0, -28), ('attack2', 5, -28), ('attack2', 8, -28), ('attack2', 11, -60)]) + clips('archer', [('walk', 2, -28), ('shoot', 0, -28), ('shoot', 5, -28), ('shoot', 9, -28), ('shoot', 9, 60), ('shoot', 11, -28)])
        + clips('spear-thrower', [('throw', 0, -28), ('throw', 5, -28), ('throw', 7, -28), ('throw', 10, -28)]) + clips('worker', [('work', 5, -28), ('work', 8, -28), ('cast', 6, -28), ('cast', 10, -28)]), cols=8, cell=(2.5, 2.9), px=80, lift=.28)
    small = [k for k in P('buildings') if k not in ('wooden-town-hall', 'stone-town-hall', 'farm', 'scaffold-8')]
    J['halls'] = dict(items=items(['wooden-town-hall', 'stone-town-hall', 'farm', 'scaffold-8'], None), cols=2, cell=(12.0, 13.0), px=66, lift=.22)
    J['buildings'] = dict(items=items(small, None), cols=5, cell=(6.4, 7.0), px=50, lift=.22)
    J['buildings-game'] = dict(items=items(P('buildings'), None), cols=8, cell=(11, 11), px=22, lift=.2)
    J['walls'] = dict(items=items([k for k in P('walls') if '-wall-' in k], None, turn=-22), cols=4, cell=(4.0, 5.0), px=100, lift=.28)
    for n in ('halls', 'buildings', 'walls'): J[n + '-back'] = dict(J[n], items=[dict(i, turn=i['turn'] + 180) for i in J[n]['items']])
    J['wagon'] = dict(items=[dict(id='settler-wagon', clip='idle', frame=0, turn=t, label=f'turned {t}') for t in (-28, 60, 150, 240)], cols=4, cell=(4.6, 4.6), px=86, lift=.30)
    real = lambda p: [k for k in P(p) if 'same' not in M[k]]
    J['heroes'] = dict(items=items(['warrior'] + real('heroes')), cols=4, cell=(2.5, 3.2), px=160, lift=.30); J['heroes-back'] = dict(J['heroes'], items=items(['warrior'] + real('heroes'), turn=150))
    J['bone-servants'] = dict(items=[dict(i, label=f'Step {k + 1}') for k, i in enumerate(items([f'bone-servant-{k}' for k in range(1, 11)]))], cols=5, cell=(2.4, 3.0), px=130, lift=.30)
    J['mercenaries'] = dict(items=items([k for k in P('mercenaries') if 'rider' not in k] + ['mercenary-night-rider']), cols=4, cell=(2.5, 3.0), px=160, lift=.32)
    J['town'] = dict(items=items([k for k in P('town') if k != 'cargo-wagon']), cols=5, cell=(2.2, 3.0), px=145, lift=.32); J['cargo'] = dict(items=items(['cargo-wagon']) + [dict(id='cargo-wagon', turn=150, label='From behind')], cols=2, cell=(5.4, 6.0), px=148, lift=.16)
    big = ['hideout', 'obelisk-of-power']; mid = [k for k in real('places') if k not in big + ['spike-trap', 'land-mine', 'healing-ward']]
    J['places-big'] = dict(items=items(big, None), cols=2, cell=(11.5, 12), px=70, lift=.26); J['places'] = dict(items=items(mid, None), cols=4, cell=(6.2, 8.2), px=64, lift=.24); J['places-back'] = dict(J['places'], items=items(mid, None, turn=152)); J['places-big-back'] = dict(J['places-big'], items=items(big, None, turn=152))
    J['items'] = dict(items=[dict(i, label=i['id'][5:].capitalize()) for i in items(P('items'), None)], cols=4, cell=(1.7, 1.55), px=235, lift=.25); J['traps'] = dict(items=items(['spike-trap', 'land-mine', 'healing-ward'], None), cols=3, cell=(4.8, 5.0), px=112, lift=.16)
    J['nature'] = dict(items=items(P('nature')[:7], None), cols=4, cell=(5.4, 8.0), px=72, lift=.32)
    J['props'] = dict(items=items(P('nature')[7:], None), cols=5, cell=(4.0, 4.0), px=80, lift=.22)
    six = [k for p in ('heroes', 'mercenaries', 'town') for k in real(p)]
    J['clips-new'] = dict(items=[dict(id=i, clip=c, frame=f, turn=t, label=f'{i} {c}') for i, c, f, t in [(k, 'walk', 3, -60) for k in six] + [('ranger', 'shoot', 9, -28), ('necromancer', 'cast', 9, -28), ('monk', 'attack2', 5, -28), ('monk', 'attack2', 8, -28), ('hero-cleric', 'attack', 6, -28), ('wizard', 'cast', 9, -28), ('wizard', 'death', 21, -28), ('trader', 'throw', 5, -28), ('bone-servant-1', 'death', 21, -28), ('mercenary-night-rider', 'attack', 4, -28), ('child', 'walk', 9, -60)]], cols=8, cell=(3.0, 3.2), px=66, lift=.32)
    J['people2-game'] = dict(items=items(six), cols=14, cell=(2.0, 2.9), px=26, lift=.3); J['places-game'] = dict(items=items(real('places'), None), cols=8, cell=(9, 9), px=22, lift=.22); J['nature-game'] = dict(items=items(P('nature') + P('items'), None), cols=14, cell=(4.6, 6.4), px=24, lift=.3)
    mob = ['swordsman', 'spear-thrower', 'archer', 'club-fighter', 'mace-fighter', 'horseman', 'master-swordsman', 'improved-archer', 'stone-club-fighter', 'worker', 'wizard', 'fine-swordsman', 'stone-thrower', 'mercenary-rogue', 'mercenary-berserker', 'mercenary-defender', 'monk', 'troll', 'rebel-brute', 'rebel-poacher', 'improved-club-fighter', 'necromancer', 'mercenary-cleric', 'spider']
    J['crowd'] = dict(items=[dict(id=mob[(k * 7 + k // 24) % 24], team='red' if k % 24 < 12 else 'blue', turn=70 if k % 24 < 12 else -70, clip='walk' if k % 3 else 'attack', frame=k % 11, label=' ', at=((k * 37 % 10 - 5) * .05, (k * 53 % 10 - 5) * .06)) for k in range(120)], cols=24, cell=(1.5, 1.7), px=22, pitch=52, lift=.3)
    late = [k for k in real('late') if k not in ('bomb', 'nuclear-missile', 'road')]
    J['late'] = dict(items=items(late, None), cols=3, cell=(6.4, 8.0), px=84, lift=.26); J['late-back'] = dict(J['late'], items=items(late, None, turn=152)); J['late-small'] = dict(items=items(['bomb', 'nuclear-missile', 'road'], None) + [dict(id='bomb', clip='walk', frame=3, turn=-60, label='Bomb walking')], cols=4, cell=(3.0, 4.2), px=135, lift=.28)
    DR = ['dragon-whelp', 'dragon', 'huge-dragon', 'ancient-dragon']; J['dragons'] = dict(items=items(DR) + items(DR, turn=150), cols=4, cell=(8.4, 9.4), px=47, lift=.20); WL = P('wild'); rest = [k for k in WL if k not in DR]; bugs = [k for k in rest if 'beetle' in k or 'stalker' in k or 'queen' in k]; goo = [k for k in rest if 'sludge' in k or 'darkness' in k]; folk = [k for k in rest if k not in bugs + goo + ['devil', 'fire', 'meteor-fire', 'gold', 'shield-of-divinity', 'young-stalker']]
    J['bugs'] = dict(items=items(bugs), cols=4, cell=(5.0, 5.0), px=80, lift=.24); J['slimes'] = dict(items=items(goo), cols=4, cell=(3.4, 3.7), px=117, lift=.24); J['guardians'] = dict(items=items(folk), cols=5, cell=(3.6, 4.6), px=88, lift=.26); J['guardians-back'] = dict(J['guardians'], items=items(folk, turn=150))
    J['devil'] = dict(items=[dict(id='devil', turn=-28, clip='idle', frame=0, team='red', label='The Devil'), dict(id='devil', turn=150, clip='idle', frame=0, team='red', label='From behind')], cols=2, cell=(11.0, 10.4), px=73, lift=.26); J['oddments'] = dict(items=items(['fire', 'meteor-fire', 'gold', 'shield-of-divinity']), cols=4, cell=(3.0, 3.2), px=130, lift=.24)
    J['rebels'] = dict(items=items(P('rebels'), team='red'), cols=5, cell=(3.1, 3.6), px=102, lift=.24); J['rebels-back'] = dict(J['rebels'], items=items(P('rebels'), team='red', turn=150))
    J['clips-wild'] = dict(items=[dict(id=i, clip=c, frame=f, turn=-28, label=f'{i} {c} {f}') for i, c, f in (('dragon', 'idle', 0), ('dragon', 'walk', 5), ('dragon', 'shoot', 5), ('dragon', 'shoot', 8), ('dragon', 'death', 20), ('beetle', 'attack', 5), ('water-guardian', 'cast', 10), ('wraith', 'walk', 4), ('devil', 'attack', 6), ('devil', 'death', 21), ('minion-of-darkness', 'attack', 8), ('guardian-of-death', 'attack', 6))], cols=6, cell=(5.4, 5.0), px=50, lift=.24)
    MO = P('modern'); air = [k for k in MO if k.split('-')[-1] in ('helicopter', 'bomber', 'fighter')]; odd = ['airship', 'satellite', 'energy-shield']; gnd = [k for k in MO if k not in air + odd]; TP = P('troops'); bots = [k for k in TP if k[:3] in ('col', 'rob', 'zap')]; men = [k for k in TP if k not in bots]; DE = P('defence'); lw = [k for k in DE if '-wall-' in k]; tw3 = [k for k in DE if k not in lw and k not in ('laser-wall', 'laser-gate', 'laser-gate-open')]
    J['tanks'] = dict(items=items(gnd), cols=4, cell=(4.6, 4.2), px=86, lift=.22); J['tanks-back'] = dict(J['tanks'], items=items(gnd, turn=150)); J['aircraft'] = dict(items=items(air), cols=4, cell=(6.0, 5.6), px=66, lift=.22); J['aircraft-back'] = dict(J['aircraft'], items=items(air, turn=150)); J['airodd'] = dict(items=items(odd) + items(odd, turn=150), cols=3, cell=(8.0, 7.4), px=66, lift=.26)
    J['troops'] = dict(items=items(men), cols=5, cell=(2.5, 3.1), px=128, lift=.22); J['troops-back'] = dict(J['troops'], items=items(men, turn=150)); J['robots'] = dict(items=items(bots) + items(bots, turn=150), cols=5, cell=(3.8, 5.0), px=84, lift=.26); J['defence'] = dict(items=items(tw3), cols=6, cell=(3.6, 5.8), px=74, lift=.26); J['laserwalls'] = dict(items=items(lw), cols=4, cell=(3.6, 4.0), px=110, lift=.24)
    J['plants'] = dict(items=items(P('plants')), cols=4, cell=(6.0, 6.8), px=66, lift=.24); J['plants-back'] = dict(J['plants'], items=items(P('plants'), turn=152))
    J['clips-modern'] = dict(items=[dict(id=i, clip=c, frame=f, turn=-28, label=f'{i} {c} {f}') for i, c, f in (('tank', 'idle', 15), ('tank', 'shoot', 3), ('tank', 'death', 7), ('tank', 'death', 19), ('helicopter', 'walk', 3), ('helicopter', 'death', 19), ('storm-fighter', 'walk', 5), ('storm-fighter', 'death', 19), ('airship', 'death', 19), ('colossus-i', 'shoot', 8), ('laser-soldier', 'shoot', 8), ('scout', 'death', 19))], cols=6, cell=(5.4, 5.2), px=50, lift=.24)
    CV = P('civic'); wide = [k for k in CV if k not in ('steel-town-hall', 'lantern', 'reinforced-guard-tower', 'imperial-guard-tower', 'cannon-tower', 'hut-site', 'camp-campfire')]
    J['civic'] = dict(items=items(wide), cols=4, cell=(5.6, 7.8), px=72, lift=.26); J['civic-back'] = dict(J['civic'], items=items(wide, turn=152)); tw = ['reinforced-guard-tower', 'imperial-guard-tower', 'cannon-tower', 'lantern']
    J['towers2'] = dict(items=items(tw) + items(['reinforced-wall-gate-closed', 'reinforced-wall-straight', 'reinforced-wall-post', 'steel-wall-gate-closed', 'steel-wall-straight', 'steel-wall-post']), cols=5, cell=(3.9, 7.9), px=82, lift=.26); J['steelhall'] = dict(items=items(['steel-town-hall']) + items(['steel-town-hall'], turn=150), cols=2, cell=(11, 13), px=72, lift=.24)
    SO = P('soldiers'); ft = [k for k in SO if 'hors' not in k and 'caval' not in k and 'cat' not in k and 'cannon' not in k]; big = [k for k in SO if k not in ft]
    J['soldiers'] = dict(items=items(ft), cols=5, cell=(2.5, 3.1), px=128, lift=.22); J['soldiers-back'] = dict(J['soldiers'], items=items(ft, turn=150)); J['riders-guns'] = dict(items=items(big), cols=4, cell=(3.6, 4.0), px=110, lift=.24); J['riders-back'] = dict(J['riders-guns'], items=items(big, turn=150))
    J['clips-guns'] = dict(items=[dict(id=i, clip=c, frame=f, turn=-28, label=f'{i} {c} {f}') for i, c, f in (('musketeer', 'walk', 3), ('musketeer', 'shoot', 7), ('musketeer', 'shoot', 9), ('musketeer', 'death', 21), ('horse-archer', 'walk', 3), ('horse-archer', 'shoot', 8), ('cannon', 'shoot', 4), ('assassin', 'attack', 6), ('cleric', 'cast', 10), ('knight', 'attack', 6))], cols=5, cell=(3.4, 4.0), px=94, lift=.24)
    J['fortress'] = dict(items=items([k for k in P('fortress') if k != 'emperor-morvane'], team='red'), cols=5, cell=(3.9, 5.6), px=82, lift=.32); J['fortress-back'] = dict(J['fortress'], items=items([k for k in P('fortress') if k != 'emperor-morvane'], team='red', turn=150))
    J['emperor'] = dict(items=[dict(id='emperor-morvane', turn=-28, clip='idle', frame=0, team='red', label='Emperor Morvane'), dict(id='emperor-morvane', turn=150, clip='idle', frame=0, team='red', label='From behind')], cols=2, cell=(9.4, 11.4), px=85, lift=.36)
    J['clips-fortress'] = dict(items=[dict(id='emperor-morvane', clip=c, frame=f, turn=-28, label=f'{c} {f}') for c, f in (('walk', 3), ('walk', 9), ('attack', 4), ('attack', 6), ('cast', 10), ('death', 21))] + [dict(id=i, clip=c, frame=f, turn=-28) for i, c, f in (('swordsman', 'idle', 0), ('emperors-general', 'attack2', 6), ('emperors-royal-advisor', 'cast', 10), ('emperors-royal-guards', 'walk', 3), ('emperors-guard', 'shoot', 9), ('demolisher', 'throw', 6))], cols=6, cell=(7.4, 8.6), px=36, lift=.28)
    J['clips-horse'] = dict(items=clips('horseman', [('idle', 0, -28), ('walk', 0, -70), ('walk', 3, -70), ('walk', 6, -70), ('walk', 9, -70), ('attack', 4, -28), ('attack', 6, -28), ('death', 9, -28), ('death', 21, -28)])
        + clips('catapult', [('idle', 0, -28), ('walk', 5, -28), ('shoot', 5, -60), ('shoot', 8, -60), ('shoot', 22, -60), ('death', 17, -28)]) + clips('settler-wagon', [('idle', 0, -28), ('walk', 4, -60), ('walk', 12, -60), ('death', 19, -28)]), cols=5, cell=(4.0, 3.9), px=80, lift=.24)
    J['clips-beasts'] = dict(items=clips('spider', [('idle', 0, -28), ('walk', 2, -28), ('walk', 7, -28), ('attack', 5, -28), ('attack', 7, -28), ('death', 8, -28), ('death', 19, -28)], 'red') + clips('sludge-minion', [('idle', 0, -28), ('walk', 3, -28), ('walk', 10, -28), ('attack', 5, -28), ('attack', 8, -28), ('death', 9, -28), ('death', 20, -28)], 'red')
        + clips('troll', [('idle', 0, -28), ('walk', 0, -60), ('walk', 4, -60), ('throw', 5, -28), ('throw', 7, -28), ('throw', 10, -28), ('death', 21, -28)], 'red') + clips('rebel-brute', [('attack', 4, -28), ('attack', 6, -28), ('walk', 7, -28)], 'red') + clips('dread-captain', [('attack2', 5, -28), ('attack2', 8, -28)], 'red') + clips('night-lord', [('attack', 4, -28), ('attack', 6, -28)], 'red'), cols=7, cell=(3.0, 3.3), px=76, lift=.26)
    BI, KE, CA = P('biomes'), P('keep'), P('camp')
    from check import TREES
    tr = [k for k in BI if k.startswith(TREES)]; pl = [k for k in BI if k not in tr]; G = dict(snow=(214, 222, 232), ice=(214, 222, 232), ash=(84, 80, 82), basalt=(84, 80, 82), keep=(110, 104, 106))
    J['biome-trees'] = dict(items=items(tr, None), cols=5, cell=(5.8, 8.6), px=62, lift=.32); J['biome-trees-back'] = dict(J['biome-trees'], items=items(tr, None, turn=150))
    J['biome-plants'] = dict(items=items(pl, None), cols=6, cell=(4.4, 5.4), px=70, lift=.24); J['biome-plants-back'] = dict(J['biome-plants'], items=items(pl, None, turn=150))
    J['cold'] = dict(items=items([k for k in BI if k.startswith(('snow', 'ice'))], None), cols=3, cell=(5.4, 7.8), px=90, lift=.32, ground=(200, 210, 222)); J['ash'] = dict(items=items([k for k in BI if k.startswith(('ash', 'basalt'))], None), cols=5, cell=(5.0, 7.0), px=76, lift=.30, ground=(84, 80, 80))
    J['keep'] = dict(items=items([k for k in KE if k not in ('keep-hall', 'keep-gate')], None, turn=-24), cols=3, cell=(6.0, 8.4), px=84, lift=.28, ground=(124, 112, 96)); J['keep-back'] = dict(J['keep'], items=items([k for k in KE if k not in ('keep-hall', 'keep-gate')], None, turn=152))
    J['keep-big'] = dict(items=[dict(id=i, clip=None, turn=t) for i in ('keep-hall', 'keep-gate') for t in (-24, 152)], cols=2, cell=(18, 20), px=52, lift=.24, ground=(124, 112, 96))
    J['camp'] = dict(items=items(CA, None) + items(CA, None, turn=150), cols=5, cell=(5.0, 5.0), px=70, lift=.24)
    J['biomes-game'] = dict(items=items(BI, None), cols=12, cell=(6.0, 8.0), px=22, lift=.3, pitch=50); J['keep-game'] = dict(items=items(KE + CA, None), cols=5, cell=(17, 17), px=22, lift=.2, pitch=50, ground=(124, 112, 96))
    # a corner of the fortress put together, as the game would place it
    W = [('keep-gate', 0, 0, 0)] + [('keep-wall', s * (6 + 4 * k), 0, 0) for s in (-1, 1) for k in (0, 1)] + [('keep-tower', s * 12, 0, 0) for s in (-1, 1)] + [('keep-wall', s * 12, 2 + 4 * k, 90 * s) for s in (-1, 1) for k in range(5)] + [('keep-tower', s * 12, 20, 0) for s in (-1, 1)] + [('keep-wall', -10 + 4 * k, 20, 180) for k in range(6)]
    W += [('keep-hall', 0, 10.5, 0)] + [(i, s * x, y, 0) for s in (-1, 1) for i, x, y in (('keep-statue', 5.5, -2.5), ('keep-brazier', 3.8, -3.5), ('keep-banner', 8, -2.5), ('keep-spikes', 11, -3))] + [('emperors-guard', s * (1 + k), -4 - k, 0) for s in (-1, 1) for k in range(3)] + [('swordsman', -3 + k, -9, 180) for k in range(7)]
    J['keep-built'] = dict(items=[dict(id=i, clip='idle', frame=0, turn=t, at=(x, y), label=' ', team='red' if 'emperor' in i else 'blue') for i, x, y, t in W], cols=99, cell=(0, 0), width=1500, height=1250, px=32, pitch=48, ground=(124, 112, 96))
    SE = P('sea'); W8 = (52, 104, 132); boats = ['fishing-boat', 'transport-ship', 'trade-ship', 'war-galley', 'war-cog', 'pirate-ship', 'galleon', 'sea-serpent']; iron = ['ironclad', 'destroyer', 'battleship', 'missile-cruiser']; quay = ['harbour', 'harbour-stone', 'harbour-steel']
    for n, l, c, cell, px in (('boats', boats, 4, (9.6, 11.4), 50), ('warships', iron, 2, (13.0, 11.6), 62), ('harbours', quay, 3, (9.4, 10.4), 66)): J[n] = dict(items=items(l, None, turn=-58), cols=c, cell=cell, px=px, lift=.10, ground=W8); J[n + '-back'] = dict(J[n], items=items(l, None, turn=122))
    J['sea-game'] = dict(items=items(SE, None, turn=-58), cols=5, cell=(13, 12), px=22, lift=.1, pitch=50, ground=W8)
    FL = P('fleet'); SH = [k for k in FL if k.startswith('ship-')]; GU = [k for k in FL if k.startswith(('gun-', 'shot-', 'sea-mine'))]
    for n, l in (('fleet-a', SH[:6]), ('fleet-b', SH[6:] + ['kraken'])): J[n] = dict(items=items(l, None, turn=-58), cols=3, cell=(13, 13), px=62, lift=.10, ground=W8); J[n + '-back'] = dict(J[n], items=items(l, None, turn=122))
    J['fleet-guns'] = dict(items=items(GU, None, turn=-40), cols=7, cell=(2.7, 2.6), px=100, lift=.2); J['fleet-game'] = dict(items=items(SH + ['kraken'], None, turn=-58), cols=4, cell=(14, 13), px=22, lift=.1, pitch=50, ground=W8)
    PL = P('plus'); big = ['wonder', 'lair']; tiny = ['well', 'statue', 'beacon', 'flag-post', 'portal', 'treasure-chest', 'relic', 'felled-stump', 'supply-crate', 'rift']; mid = [k for k in PL if k not in big + tiny]
    for n, l, c, cell, px, lift in (('plus-big', big, 2, (11.6, 15.6), 62, .28), ('plus-town', mid, 5, (6.2, 7.2), 62, .24), ('plus-small', tiny, 4, (4.2, 7.0), 90, .26)): J[n] = dict(items=items(l, None), cols=c, cell=cell, px=px, lift=lift); J[n + '-back'] = dict(J[n], items=items(l, None, turn=152))
    J['plus-game'] = dict(items=items(PL, None), cols=6, cell=(10, 11), px=22, lift=.2, pitch=50)
    PU = P('plus-units'); BU = ['battering-ram', 'trebuchet', 'war-elephant', 'trade-caravan']; BE = ['mount-horse', 'mount-wolf', 'companion-wolf', 'companion-bear', 'companion-hawk', 'deer', 'boar', 'bear']; SO = [k for k in PU if k not in BU + BE]
    for n, l, c, cell, px, lift in (('plus-soldiers', SO, 4, (2.6, 4.0), 130, .30), ('plus-engines', BU, 2, (6.0, 6.4), 110, .26), ('plus-beasts', BE, 4, (2.8, 3.0), 125, .28)): J[n] = dict(items=items(l), cols=c, cell=cell, px=px, lift=lift); J[n + '-back'] = dict(J[n], items=items(l, turn=150))
    PP = P('plus-people'); J['plus-people'] = dict(items=items(PP), cols=4, cell=(2.9, 4.1), px=135, lift=.30); J['plus-people-back'] = dict(J['plus-people'], items=items(PP, turn=150)); J['plus-people-game'] = dict(items=items(PP + P('town')[:9]), cols=8, cell=(2.6, 4.0), px=26, lift=.3, pitch=50); J['plus-people-clips'] = dict(items=[dict(id=k, clip=c, frame=f, turn=-50, label=f'{k} {c}') for c, f in (('walk', 3), ('death', 21)) for k in PP], cols=7, cell=(3.6, 4.2), px=70, lift=.3)
    J['king'] = dict(items=items(['king', 'swordsman', 'npc-merchant']) + [dict(id='king', clip=c, frame=f, turn=t, label=f'{c} {f}') for c, f, t in (('idle', 0, 150), ('walk', 3, -50), ('attack', 4, -28), ('attack', 6, -28), ('death', 21, -28))], cols=4, cell=(2.9, 3.6), px=130, lift=.3); J['king-game'] = dict(items=items(['swordsman', 'archer', 'king', 'knight', 'hero-cleric', 'king']), cols=6, cell=(2.6, 3.4), px=26, lift=.3, pitch=50)
    J['plus-units-game'] = dict(items=items(PU), cols=9, cell=(4.2, 4.6), px=26, lift=.3, pitch=50)
    J['clips-plus'] = dict(items=[dict(id=i, clip=c, frame=f, turn=t, label=f'{i} {c} {f}') for i, l, t in (('companion-wolf', (('walk', 2), ('walk', 6), ('attack', 4), ('attack', 6), ('death', 19)), -60), ('companion-bear', (('walk', 3), ('walk', 9), ('attack', 5), ('attack', 7), ('death', 19)), -60), ('boar', (('walk', 3), ('attack', 7), ('death', 19)), -60), ('companion-hawk', (('walk', 0), ('walk', 5), ('attack', 4), ('attack', 7), ('death', 19)), -60),
        ('pikeman', (('walk', 3), ('attack', 0), ('attack', 4), ('attack', 7), ('death', 21)), -60), ('deer', (('walk', 3), ('death', 21)), -60), ('grenadier', (('throw', 5), ('throw', 7), ('throw', 10)), -28), ('engineer', (('work', 5), ('work', 8)), -28), ('crossbowman', (('walk', 3), ('shoot', 7)), -28), ('banner-bearer', (('walk', 3), ('cast', 7), ('death', 21)), -28)) for c, f in l], cols=7, cell=(3.4, 3.9), px=68, lift=.3)
    J['clips-plus-big'] = dict(items=[dict(id=i, clip=c, frame=f, turn=-60, label=f'{i} {c} {f}') for i, l in (('war-elephant', (('walk', 4), ('walk', 14), ('attack', 6), ('attack', 9), ('death', 19))), ('trebuchet', (('shoot', 5), ('shoot', 8), ('shoot', 12), ('shoot', 28), ('death', 17))), ('battering-ram', (('walk', 4), ('attack', 5), ('attack', 8), ('death', 17))), ('trade-caravan', (('walk', 4), ('death', 19)))) for c, f in l], cols=4, cell=(6.6, 7.4), px=58, lift=.26)
    return J

def run(js):
    for n, j in js.items(): j['out'] = os.path.join(SHOT, 'work', n + '.png').replace('\\', '/')
    p = os.path.join(SHOT, 'work', 'job.json'); json.dump(list(js.values()), open(p, 'w')); blender('sheet.py', p)
    for j in js.values(): label(j['out'])

if __name__ == '__main__':
    J = jobs(); names = sys.argv[1:]
    if not names: print(*J)
    else: run({n: J[n] for n in names})
