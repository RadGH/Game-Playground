"""Contact sheets of the heroes -> shots/art/. Drawn with our own small renderer (studio.py), so no Blender and no browser.

  python tools/art/view.py heroes                     every hero from four sides          heroes-<class>.png
  python tools/art/view.py faces                      every face from three sides         faces-1.png, faces-2.png
  python tools/art/view.py line                       all ten side by side                line.png
  python tools/art/view.py game                       all ten at about 40 pixels tall      game.png
  python tools/art/view.py clips <class> [clip ...]   a clip at eight frames each         clips-<class>-<first clip>.png
  python tools/art/view.py sets <class>               the five steps of power on a body   sets-<class>.png
  python tools/art/view.py pieces                     every worn piece on both bodies     pieces-<slot>.png
  python tools/art/view.py things                     every weapon and off-hand piece     things.png
  python tools/art/view.py all                        everything above, in turn (a few minutes)
"""
import subprocess, sys; sys.dont_write_bytecode = True
import numpy as np
import studio as S, make as M, cast
H = cast.HEROES; G = cast.GEAR
ARMS = dict(pilgrim=('twig-wand', 'round-shield'), warden=('knight-sword', 'star-book'), vigil=('flanged-mace', 'crest-shield'), bastion=('moon-sword', 'storm-orb'), dawnhold=('dawnhold-staff',))
def who(c, clip='stand', wears=None, **k): return dict(meshes=M.dressed(c, wears) if wears is not None else M.dressed(c), clip=clip, scale=H[c]['scale'], **k)
def set_of(t): w = {g['slot']: i for i, g in G.items() if i.startswith(t + '-') and g['tier'] and g['slot'] not in ('main', 'off')}; w.update({G[i]['slot']: i for i in ARMS[t]}); return w
def heroes(names): return [S.shoot([who(c, turn=t, label=f'{H[c]["name"]}' if not t else ' ') for t in (0, -38, 180, 110)], f'heroes-{c}.png', 4, (1.35, 2.5), 360, pitch=10, lift=1.05) for c in names or H]
def faces(names):
    n = names or list(H); half = [n[i:i + 5] for i in range(0, len(n), 5)]
    return [S.shoot([who(c, turn=t, center=(0, 0, 1.68 * H[c]['scale'][1]), label=c if not t else ' ') for c in g for t in (0, -38, -90)], f'faces-{k + 1}.png', 6, (.62, .70), 440, pitch=6) for k, g in enumerate(half)]
def line(_): return [S.shoot([who(c, turn=t, label=c) for c in H for t in (-28, 155)], 'line.png', 10, (1.2, 2.4), 190, pitch=10, lift=1.05)]
def game(_): return [S.shoot([who(c, cl, frame=f, turn=t) for cl, f, t in (('idle', 0, -30), ('run', 5, 60), ('run', 12, -120), ('cast1', 9, 0)) for c in H], 'game.png', 10, (2.6, 2.9), 24, pitch=50, lift=.95, ground='#54604a')]
def clips(a):
    c, cl = a[0], a[1:] or list(S.rig()[0]['clips']); r = S.rig()[0]['clips']; cells = []
    for k in cl: n = r[k]['frames']; cells += [who(c, k, frame=f, turn=-50, label=f'{k} {f}') for f in (min(n - 1, round(i * n / (8 if r[k]['loop'] else 7))) for i in range(8))]
    return [S.shoot(cells, f'clips-{c}-{cl[0]}.png', 8, (1.45, 2.35), 150, pitch=18, lift=1.0)]
def sets(a): return [S.shoot([who(c, wears=set_of(t), turn=q, label=t) for t in ARMS for q in (0, -40, 160)], f'sets-{c}.png', 6, (1.25, 2.4), 300, pitch=10, lift=1.05) for c in a or ('sorcerer', 'necromancer')]
def pieces(a):
    out = []; view = dict(helm=(.62, .74, 1.72, 330), chest=(1.3, 1.75, .98, 170), gloves=(1.15, .62, 1.06, 260), boots=(.80, .80, .30, 300), belt=(.90, .85, .86, 260))
    for s in a or view:
        w, h, z, px = view[s]; ids = [i for i, g in G.items() if g['slot'] == s]; out.append(S.shoot([who(c, wears={**{k: v for k, v in H[c]['wears'].items() if k not in ('main', 'off') and not (s == 'boots' and k in ('chest', 'belt')) and not (s == 'belt' and k == 'belt')}, s: i}, turn=q, center=(0, 0, z), label=i if not q else ' ') for i in ids for c in ('sorcerer', 'necromancer') for q in (0, -140)], f'pieces-{s}.png', 8, (w, h), px, pitch=8, font=13))
    return out
def things(_):
    cells = []
    for i, g in G.items():
        if g['slot'] not in ('main', 'off'): continue
        m = dict(M.load(i)); p = m['p']; c = (p.min(0) + p.max(0)) / 2; q, n = p - c, m['n']; m['p'] = np.stack([q[:, 0], q[:, 2], -q[:, 1]], 1).astype('f4'); m['n'] = np.stack([n[:, 0], n[:, 2], -n[:, 1]], 1).astype('f4'); cells.append(dict(meshes=[m], turn=50 if g['slot'] == 'main' else -60, label=i, center=(0, 0, 0), zoom=.82 / (p.max(0) - p.min(0)).max()))
    return [S.shoot(cells, 'things.png', 9, (1.0, 1.0), 215, pitch=8)]
if __name__ == '__main__':
    kind, a = sys.argv[1], sys.argv[2:]
    if kind == 'all':
        cl = list(S.rig()[0]['clips']); jobs = [['heroes', c] for c in H] + [['faces'], ['line'], ['game'], ['sets', 'sorcerer'], ['sets', 'necromancer'], ['things']] + [['pieces', s] for s in ('helm', 'chest', 'gloves', 'boots', 'belt')] + [['clips', c, *cl[i:i + 4]] for c in ('sorcerer', 'necromancer') for i in range(0, len(cl), 4)]
        for j in jobs: subprocess.run([sys.executable, '-B', __file__, *j], check=True)
    else: [print(x) for x in globals()[kind](a)]
