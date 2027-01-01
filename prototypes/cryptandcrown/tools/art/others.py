"""The other eight heroes: hair, beards and the clothes they start in."""
import math
import numpy as np
from gear_sets import *
from weapons import *
def rig_(cls, name, face, body, hair, wears, legs, scale=(1, 1, 1), beard=None, **k): HEROES[cls] = dict(name=name, face=face, body=body, hair=hair, wears=wears, legs=legs, scale=scale, **({'beard': beard} if beard else {}), **k)
HAIRR = R.sides(lambda P, s, S: R.torso(P))
def mane(m, F, c, starts, end, w=.046, t=.012, off=(.004, .012), bow=.014, seed=3, jit=.12, soft=8, tip=1.2, n=6):
    """Locks combed from the hair line to where end(th) says."""
    r = np.random.default_rng(seed)
    for th, s in starts: P = sweep(F, (th, s), end(th), 6, off, bow); lock(m, P, w * (1 + r.normal(0, jit)), t, c * (1 + r.normal(0, .09)), soft=soft, root=.72, tip=tip, n=n)

# ================================================================ Bram Holloway, the druid
def bram_hair(F, b):
    m = Form('hair', HAIRR); c = ink('hair', '#5a2713')
    with headspace(m):
        cap(m, F, [(0, .855), (30, .82), (55, .72), (75, .56), (95, .40), (130, .22), (180, .12)], .018, c, 28, 8, rep=(6, 1))
        mane(m, F, c, [(a, .845 - .0007 * abs(a) ** 1.2) for a in (0, 14, -14, 28, -28, 44, -44)], lambda a: ((120 + abs(a)) * (1 if a >= 0 else -1), .62), .056, .018)
        mane(m, F, c * .95, [(s * a, .66 - .003 * (a - 60)) for a in (62, 84, 106, 130, 155) for s in (-1, 1)], lambda a: (a * 1.06, .06), .054, .020, (.010, .030), seed=5)
    return m
def big_beard(F, c, L, seed=1, curl=.0, mw=.055, mdrop=.06, dark=.85, top=None):
    m = Form('beard', R.rigid('head')); r = np.random.default_rng(seed)
    with headspace(m):
        beard(m, F, top or (lambda a: .17 + .20 * smooth(a, 22, 62) + .14 * smooth(a, 70, 95)), lambda a, q: .018 * (1 - .8 * q ** 2), c * dark, 4, 30, 98)
        for row, (s0, k, n) in enumerate(((.15, 1.0, 7), (.09, .85, 6), (.03, .6, 5))):
            for i in range(n):
                th = (i - (n - 1) / 2) * 92 / n * (1.12 - .1 * row); l = L * k * (1 - .45 * abs(th / 60) ** 1.6) * (1 + r.normal(0, .08)); p = on_head(F, th, s0 + .0016 * abs(th), .016 + .005 * row); lock(m, [p + V(0, .004, .016), p + V(0, -.018 - .008 * row, -l * .35), p + V(-p[0] * .22 + curl * math.sin(i * 2), -.034 - .010 * row, -l * .75), p + V(-p[0] * .62, -.034 - .010 * row, -l * 1.10)], .046, .017, c * (1 + r.normal(0, .08)), soft=7, up=(0, -1, 0), root=.8, tip=1.25)
        moustache(m, F, c * 1.1, mw, .013, mdrop, out=.010)
    return m
def bram_beard(F, b): return big_beard(F, ink('hair', '#67301a'), .175, 2, .008)
GREEN, GDARK = '#3f5f30', '#253a1d'
@gear('grove-coat', 'chest', CHEST, 'druid', name='Grove Coat')
def grove(b):
    m = piece('grove-coat'); l = ink('leafwork', '#7a5230'); g = ink('wool', GREEN); gd = ink('wool', GDARK); s = ink('linen', '#c9b78d'); bodice(m, b, .024, 'leafwork', l, rep=(3, 2)); T = on_trunk(b, .030, 1.06, 1.53, -24, 24)
    coatskirt(m, b, 'linen', s, s * .7, ('linen', s * .4), .44, (.262, .245), (0, 0), 8, .22, .010, nt=5, rep=(5, 2), trim='leaftrim', tw=.035); coatskirt(m, b, 'leafwork', l, l * .7, ('leather', l * .4), .52, (.290, .268), (10, 30), 7, .16, .026, trim='leaftrim', edge='leaftrim', nt=5, rep=(4, 2), tw=.035)
    with m.on(R.torso): cloth(m, T, 'linen', 6, 7, s, rep=(1, 2)); [line(m, T, [(a, t) for t in np.linspace(0, 1, 9)], .024, 'leaftrim', lift=.002) for a in (.0, 1.)]; [toggle(m, T, .5, t, col=ink('bone', '#cdb48a'), l=.066) for t in (.30, .52, .74)]
    arms(m, b, 'linen', s, SL, [.008, .012, .018, .022, .024, .022, .022, .024, .022, .022, .020, .014], fold=.06)
    with m.on(R.arm), m.both(R.SWAP): B.sleeve(m, b, [1.25, 1.25, 1.5, 1.80, 1.80], [.018, .034, .032, .026, .012], 'leafwork', 12, (1, 1), col=l); [B.sleeve(m, b, [t, t, t - .07, t - .07], [.022, .035, .036, .024], 'strap', 12, (.4, 1), col=ink('strap', '#4f2f1b')) for t in (1.38, 1.72)]
    cloak(m, 'wool', g, .24, ('wool', gd), 15, 8, .036, 'leaftrim', wide=(.165, .37), k=5, amp=.07, rag=ragged(7, 15, .03)); shouldercape(m, -182, 182, .80, 'wool', g, ('wool', gd), na=24, nt=5, off=.030, k=9, amp=.08, trim='leaftrim', rep=(4, 1.5), tw=.028)
    fur_collar(m, '#7d6a50', .32, .040); O = on_shoulders(.040, -20, 20, .80); p, M = spot(O, .5, .74, .010)
    with m.on(R.rigid('chest')), m.at(p, M @ rx(90)), m.metal(): m.lathe([(-.004, .036), (.008, .034), (.012, .020), (.016, 0)], 'copper', 10)
    return m
def fur_collar(m, col, low=.40, off=.040, a=183, n=28, tufts=True):
    """A thick roll of fur round the shoulders."""
    c = ink('fur', col); S = on_shoulders(off, -a, a, low, 9, .05)
    with m.on(R.mantle):
        aa = np.linspace(0, 1, n + 1); G = []
        for t, o in ((0, -.030), (.04, .004), (.35, .024), (.72, .026), (1.0, .008), (1.04, -.030)): T = np.full(n + 1, min(t, 1.)); r = .010 * (-1.) ** np.arange(n + 1) * (t > .9); G.append(S(aa, T) + normal(S, aa, np.clip(T, .03, .97)) * o + np.stack([0 * r, 0 * r, r - (.014 if t > 1 else 0)], -1))
        m.grid(np.array(G[::-1]), 'fur', np.linspace(0, 5, n + 1), np.linspace(0, .7, 6), col=c)
        if tufts:
            r = np.random.default_rng(3)
            for i in range(18): q = (i + .5) / 18; p = S(q, .86); nn = normal(S, q, .86); d = S(q, .99) - S(q, .80); m.tube([p + nn * .012, p + nn * .030 + d * .5, p + nn * .022 + d * (1.1 + r.uniform(0, .5))], [(.026, .012), (.020, .010), (.002, .002)], 'fur', 5, (.3, .5), caps=(False, False), soft=4, up=nn, col=c * r.uniform(.85, 1.2))
@gear('grove-belt', 'belt', (), 'druid', name='Herb Belt')
def grove_belt(b):
    m = piece('grove-belt'); S = belt(m, b, 1.100, .060, .042, 'strap', ink('strap', '#4f2f1b'), sag=.008); H = on_skirt(b, .056, 1.10, .3, (.300, .28), (0, 0), k=9, amp=0)
    with m.on(MID), face_(m, S), m.metal(): m.lathe([(-.002, .046), (.008, .044), (.012, .034)], 'copper', 12, (2, .3)); m.fan([(.034 * math.cos(a), .034 * math.sin(a), .012) for a in np.linspace(0, 2 * math.pi, 13)[:-1]], 'd-leaf')
    with m.on(R.skirt): 
        for a, c1 in ((.20, '#7a4a29'), (.80, '#5f6b38')):
            with front(m, H, a, .065, .008): pouch(m, .090, .100, .055, 'leather', c1, '#4f2f1b', 'copper')
        for a in (.29, .315, .34): line(m, H, [(a, .04), (a + .002, .14), (a + .006, .26)], .026, 'leafwork', ink('leafwork', '#7fa044'), lift=.010, thick=.006, under=True, caps=True)
    return m
def fur_boots(id, leather, fur, strap):
    def f(b):
        m = piece(id, R.leg); boots(m, b, .40, 'leather', leather, flare=.010); c = ink('fur', fur)
        with m.on(R.leg), m.both(R.SWAP): B.legtube(m, b, [.335, .335, .37, .43, .47, .47], [.014, .044, .052, .050, .034, .010], 'fur', 14, (3, .8), col=c, wave=lambda i, a: 1 + .05 * np.sin(a * 7 + i)); [B.legtube(m, b, [z, z, z + .026, z + .026], [.018, .031, .031, .018], 'strapstud', 12, (.4, 1), col=ink('strapstud', strap)) for z in (.17, .26)]
        return m
    return f
gear('grove-boots', 'boots', BOOTS, 'druid', name='Grove Boots')(fur_boots('grove-boots', '#6b4024', '#8a7453', '#3f2615'))
def plain_gloves(id, mat, col, cuff, ccol, knuck=None):
    def f(b):
        m = piece(id, R.hand); handwear(m, b, mat, col); cuffs(m, b, [2.13, 2.05, 1.95, 1.86, 1.86], [.008, .013, .019, .026, .012], mat, ink(mat, col)); cuffs(m, b, [1.93, 1.93, 1.86, 1.86], [.016, .026, .030, .014], cuff, None if ccol is None else ink(cuff, ccol))
        if knuck: knuckles(m, knuck, None, .009)
        return m
    return f
gear('grove-gloves', 'gloves', GLOVES, 'druid', name='Grove Gloves')(plain_gloves('grove-gloves', 'leather', '#7a5230', 'leaftrim', None))
rig_('druid', 'Bram Holloway', 'bram', 'm', bram_hair, dict(chest='grove-coat', belt='grove-belt', boots='grove-boots', gloves='grove-gloves', main='antler-staff'), '#5a4630', (1.09, 1.0, 1.08), bram_beard)

# ================================================================ Edda Harrow, the paladin
def edda_hair(F, b):
    m = Form('hair', HAIRR); c = ink('hair', '#bfae82')
    with headspace(m):
        cap(m, F, [(0, .85), (25, .83), (50, .72), (70, .56), (95, .42), (130, .26), (180, .20)], .016, c, 28, 8, rep=(6, 1))
        mane(m, F, c, [(24 - 9 * i, .875 + .004 * i) for i in range(5)], lambda a: (-70 - (24 - a) * 1.5, .50), .050, .013, (.006, .010), .024, 2); mane(m, F, c, [(36, .84), (48, .76), (60, .68)], lambda a: (a + 52, .42), .046, .012, seed=4)
        mane(m, F, c * .96, [(s * a, .62 - .002 * (a - 80)) for a in (80, 96, 112, 130, 148, 168) for s in (-1, 1)], lambda a: (a * 1.04, .13), .038, .010, (.008, .006), .010, seed=6)
    return m
WHITE, BLUEC = lin('#eef0f4'), '#2f5da8'
@gear('sunward-plate', 'chest', CHEST, 'paladin', name='Sunward Plate')
def sunward(b):
    m = piece('sunward-plate'); c = ink('wool', BLUEC); d = ink('wool', '#1c3970'); bodice(m, b, .014, 'mail', np.ones(3), rep=(5, 5)); coatskirt(m, b, 'wool', c, d, ('wool', d * .6), .30, (.290, .270), (7, 26), 8, .28, .016, trim='goldtrim', edge='goldtrim', tw=.045)
    Sx = breast(m, b, .036, 'steel', WHITE, 1.165, 1.480, 76, ridge=.014, back=.020); p, M = spot(Sx, .5, .40, .004)
    with m.on(R.torso), m.at(p, M @ rx(90)), m.metal(): m.lathe([(-.006, .074), (.006, .072), (.010, .058)], 'gold', 16, (2, .3)); m.fan([(.060 * math.cos(a), .060 * math.sin(a), .011) for a in np.linspace(0, 2 * math.pi, 17)[:-1]], 'd-sun')
    H = on_skirt(b, .042, 1.10, .62, (.292, .274), (0, 0), k=8, amp=0)
    with m.on(R.skirt), m.metal(), m.edge(40):
        for a0 in (.16, .29, .71, .84): P = lambda a, t, a0=a0: H(a0 + (np.asarray(a, float) - .5) * .130, .04 + .78 * np.asarray(t, float) - .10 * (2 * np.asarray(a, float) - 1) ** 2 * np.asarray(t, float)) + normal(H, np.full(np.shape(a), a0), np.full(np.shape(a), .4)) * .010; cloth(m, P, 'steel', 6, 3, WHITE, lining=('steel', WHITE * .3), rep=(.5, .8), lrows=1, thick=.007); line(m, P, [(x, .95) for x in np.linspace(.02, .98, 7)], .020, 'goldtrim', lift=0., thick=.004)
    arms(m, b, 'mail', np.ones(3), SL, [.008, .012, .016, .018, .016, .016, .017, .018, .016, .015, .014, .013], rep=(3, 7), fold=.03)
    with m.on(R.arm), m.both(R.SWAP), m.metal(): B.sleeve(m, b, [1.22, 1.22, 1.5, 1.82, 1.82], [.014, .036, .033, .026, .012], 'steel', 12, (1, .8), col=WHITE); [B.sleeve(m, b, [t, t, t - .07, t - .07], [.024, .040, .041, .026], 'goldtrim', 12, (1, 1), u=np.linspace(0, .4, 13)) for t in (1.30,)]
    pauldron(m, 'LR', .124, 3, 'steel', WHITE, 'goldtrim', drop=.046, n=10, spread=98, tip=.010); collar(m, b, .060, .032, .024, 'steel', WHITE, WHITE * .35, trim='goldtrim'); cloak(m, 'wool', c, .30, ('wool', d), 14, 7, .038, 'goldtrim', wide=(.150, .33), k=4, amp=.06); return m
@gear('sunward-belt', 'belt', (), 'paladin', name='Sunward Belt')
def sunward_belt(b):
    m = piece('sunward-belt'); S = belt(m, b, 1.100, .066, .044, 'suntrim', sag=.010); H = on_skirt(b, .056, 1.10, .3, (.300, .28), (0, 0), k=9, amp=0)
    with m.on(MID), face_(m, S), m.metal(): m.lathe([(-.002, .046), (.010, .044), (.016, .020), (.018, 0)], 'gold', 12, (2, .3))
    with m.on(R.skirt): P = lambda a, t: H((np.asarray(a, float) - .5) * .11, t); cloth(m, P, 'silk', 4, 6, ink('wool', '#e6e9ee'), lining=('silk', np.ones(3) * .4), rep=(1, 2), lrows=2, ts=np.linspace(.02, .95, 7)); [line(m, P, [(a, t) for t in np.linspace(.02, .95, 7)], .018, 'goldtrim', lift=.002) for a in (.05, .95)]; band(m, P, .88, .95, 'goldtrim', 4)
    return m
@gear('sunward-greaves', 'boots', BOOTS, 'paladin', name='Sunward Greaves')
def sunward_greaves(b): m = piece('sunward-greaves', R.leg); boots(m, b, .46, 'leather', '#3a3f58', toe=('steel', lin('#8d93a2'))); shinplate(m, b, .15, .46, .036, 'steel', WHITE, 'goldtrim', spread=92); return m
@gear('sunward-gauntlets', 'gloves', GLOVES, 'paladin', name='Sunward Gauntlets')
def sunward_g(b): m = piece('sunward-gauntlets', R.hand); handwear(m, b, 'leather', '#3a3f58'); cuffs(m, b, [2.15, 2.05, 1.94, 1.80, 1.80], [.010, .016, .024, .040, .016], 'steel', WHITE); cuffs(m, b, [1.87, 1.87, 1.79, 1.79], [.024, .038, .043, .024], 'goldtrim'); plates(m, 'steel', WHITE); return m
rig_('paladin', 'Edda Harrow', 'edda', 'w', edda_hair, dict(chest='sunward-plate', belt='sunward-belt', boots='sunward-greaves', gloves='sunward-gauntlets', main='sun-mace', off='sun-shield'), '#2b3350', (1.05, 1.0, 1.04))

# ================================================================ Torga Hale, the barbarian
def torga_hair(F, b):
    m = Form('hair', HAIRR); c = ink('hair', '#743015')
    with headspace(m):
        cap(m, F, [(0, .865), (16, .85), (34, .78), (54, .68), (70, .58), (90, .44), (130, .24), (180, .18)], .024, c, 28, 8, rep=(6, 1))
        mane(m, F, c, [(s * a, .93 - .0012 * a) for a in (5, 15, 26) for s in (-1, 1)], lambda a: (math.copysign(76 + abs(a) * 1.4, a), .40), .058, .020, (.004, .016), .020); mane(m, F, c * .95, [(s * a, .84) for a in (110, 140, 168) for s in (-1, 1)], lambda a: (math.copysign(108, a), .16), .060, .020, seed=8)
        for s in (-1, 1): braid(m, [(s * .098, .030, 1.700), (s * .122, -.010, 1.630), (s * .140, -.070, 1.560), (s * .132, -.150, 1.490), (s * .112, -.196, 1.400), (s * .104, -.206, 1.300), (s * .104, -.200, 1.215)], .058, c * 1.08, n=10, rings=(4, 18), ringmat='copper')
    return m
@gear('hale-halfplate', 'chest', ['torso'], 'barbarian', name='Hale Half Plate')
def hale(b):
    m = piece('hale-halfplate'); l = ink('leather', '#6f3f2a'); q = ink('quilt', '#8a5a3a'); st = lin('#9aa0ac'); bodice(m, b, .020, 'quilt', q, rep=(4, 3)); w = ink('wool', '#4d5a6b')
    coatskirt(m, b, 'wool', w, w * .6, ('wool', w * .4), .50, (.272, .252), (0, 0), 8, .26, .012, trim='furtrim', tcol=ink('furtrim', '#a08a68'), nt=5, rep=(4, 2), tw=.045); H = on_skirt(b, .034, 1.10, .58, (.295, .275), (0, 0), k=9, amp=0)
    with m.on(R.skirt):
        for a in (.13, .22, .31, .69, .78, .87): line(m, H, [(a, t) for t in np.linspace(.02, .86, 5)], .140, 'leather', l, lift=.006, thick=.007, under=True); rivets(m, H, [(a, .70), (a, .50)], .011, 'steel', DARK)
    breast(m, b, .040, 'steel', st, 1.185, 1.455, 68, trim='coppertrim', ridge=.016, tw=.026); B_ = on_trunk(b, .052, 1.10, 1.50, -180, 180)
    with m.on(R.torso): line(m, B_, [(.38 + .26 * t, .04 + .92 * t) for t in np.linspace(0, 1, 11)], .040, 'strapstud', ink('strapstud', '#4a2c19'), lift=.004, thick=.006)
    with m.on(R.arm), m.both(R.SWAP): B.sleeve(m, b, [-.20, -.05, .15, .34, .50, .50], [.016, .024, .030, .032, .036, .012], 'quilt', 12, (2, 1), col=q); B.sleeve(m, b, [1.22, 1.22, 1.5, 1.84, 1.84], [.004, .020, .022, .020, .004], 'leather', 12, (1, 1), col=l); [B.sleeve(m, b, [t, t, t - .09, t - .09], [.014, .027, .028, .014], 'steel', 12, (.6, .2), col=st) for t in (1.38, 1.58, 1.78)]; B.sleeve(m, b, [1.24, 1.24, 1.17, 1.17], [.010, .032, .032, .010], 'fur', 12, (2, .3), col=ink('fur', '#a08a68'))
    pauldron(m, 'R', .128, 3, 'steel', st, 'coppertrim', drop=.048, n=10, spread=98, tip=.010); pauldron(m, 'L', .112, 2, 'leather', l, 'strapstud', ink('strapstud', '#4a2c19'), drop=.046, n=9, spread=92); fur_collar(m, '#9a8360', .44, .056); return m
@gear('hale-belt', 'belt', (), 'barbarian', name='Hale Belt')
def hale_belt(b):
    m = piece('hale-belt'); S = belt(m, b, 1.100, .100, .044, 'strapstud', ink('strapstud', '#4a2c19'), sag=.010); H = on_skirt(b, .060, 1.10, .3, (.300, .28), (0, 0), k=9, amp=0)
    with m.on(MID), face_(m, S), m.metal(): m.lathe([(-.002, .070), (.010, .068), (.018, .050), (.014, .040), (.022, .020), (.024, 0)], 'copper', 12, (2, .5))
    with m.on(R.skirt), front(m, H, .78, .09, .012): pouch(m, .095, .105, .055, 'fur', '#a08a68', '#4a2c19', 'copper')
    return m
gear('hale-boots', 'boots', BOOTS, 'barbarian', name='Hale Boots')(fur_boots('hale-boots', '#5f3a24', '#a08a68', '#3a2417'))
@gear('hale-wraps', 'gloves', GLOVES, 'barbarian', name='Hale Grips')
def hale_g(b): m = piece('hale-wraps', R.hand); handwear(m, b, 'leather', '#6f3f2a'); cuffs(m, b, [2.12, 2.12, 1.96, 1.96], [.006, .016, .020, .008], 'strapstud', ink('strapstud', '#4a2c19')); knuckles(m, 'steel', DARK, .010); return m
rig_('barbarian', 'Torga Hale', 'torga', 'w', torga_hair, dict(chest='hale-halfplate', belt='hale-belt', boots='hale-boots', gloves='hale-wraps', main='war-axe', off='war-axe-off'), '#4a3a2c', (1.16, 1.07, 1.14))

# ================================================================ Finn Ashdown, the ranger
def finn_hair(F, b):
    m = Form('hair', HAIRR); c = ink('hair', '#1e1512'); r = np.random.default_rng(7)
    with headspace(m):
        cap(m, F, [(0, .85), (30, .82), (55, .72), (75, .58), (100, .42), (135, .28), (180, .24)], .012, c * .8, 26, 7, rep=(6, 1))
        for ring, (s0, n, L) in enumerate(((.97, 7, .55), (.90, 12, .44), (.76, 11, .30))):
            for i in range(n):
                th = -180 + 360 * (i + .5 * (ring % 2)) / n + r.uniform(-6, 6)
                if ring == 2 and abs(th) < 62: continue
                s1 = max(.16 if abs(th) > 70 else .70 - .10 * (ring == 0), s0 - L); P = [on_head(F, th + r.uniform(-4, 4) * q, s0 + (s1 - s0) * q, .010 + .020 * math.sin(math.pi * min(1, q * .8 + .1)) + .006 * ring) for q in np.linspace(0, 1, 5)]; m.tube(P, [.0125, .0140, .0135, .0130, .0095], 'hair', 6, (.5, 2), caps=(False, True), soft=6, col=c * r.uniform(.85, 1.25) * np.linspace(.8, 1.15, 6)[:, None])
                if i % 5 == 1: m.gloss = 1.; m.ring(P[3], .0145, .0042, 'copper', 7, 4, rep=(.5, .1), axis=norm(P[4] - P[2])); m.gloss = 0.
    return m
def quiver(m, c, p=(.055, .262, 1.30), tilt=-26):
    with m.on(R.rigid('chest')), m.at(p, ry(tilt) @ rx(-6)):
        m.lathe([(-.26, 0), (-.255, .040), (-.20, .052), (.12, .060), (.20, .064)], 'leather', 10, (1, 2), col=c); m.lathe([(.20, .064), (.20, .052), (.05, .045)], 'leather', 10, (1, .5), col=c * .35)
        for z in (-.18, .05, .185): m.lathe([(z - .016, .056), (z - .014, .069), (z + .014, .070), (z + .016, .058)], 'strapstud', 10, (.3, 1), col=ink('strapstud', '#4a2c19'))
        for i, (x, y) in enumerate(((-.022, -.014), (.020, -.018), (.0, .020), (-.028, .014), (.028, .012))): z = .30 + .016 * (i * 2 % 5); m.tube([(x, y, .08), (x * 1.3, y * 1.3, z)], .0042, 'wood', 4, (.2, 2), col=ink('wood', '#b08a58')); [m.ribbon([(x * 1.3 + .013 * math.cos(k), y * 1.3 + .013 * math.sin(k), z - .088), (x * 1.3 + .015 * math.cos(k), y * 1.3 + .015 * math.sin(k), z - .010)], .026, .0016, 'feather', (-math.sin(k), math.cos(k), 0), (.4, .5), col=ink('feather', '#c9502c' if i % 2 else '#efe4c8'), under=True) for k in (.5, 2.6, 4.7)]
@gear('ashdown-coat', 'chest', CHEST, 'ranger', name='Ashdown Coat and Cloak')
def ashdown(b):
    m = piece('ashdown-coat'); ru = ink('wool', '#783519'); rd = ink('wool', '#43190c'); l = ink('leather', '#5f4a2e'); s = ink('linen', '#656d3c'); bodice(m, b, .018, 'leather', l, rep=(3, 2)); T = on_trunk(b, .024, 1.06, 1.53, -22, 22)
    coatskirt(m, b, 'linen', s, s * .7, ('linen', s * .4), .56, (.240, .222), (0, 0), 8, .22, .010, nt=4, rep=(5, 1.5), trim='hem', tcol=ink('hem', '#5f4a2e'), tw=.03); coatskirt(m, b, 'leather', l, l * .7, ('leather', l * .4), .62, (.262, .245), (14, 34), 7, .14, .022, nt=4, rep=(4, 1.5), edge='strap', ecol=ink('strap', '#33271a'), trim='strap', tcol=ink('strap', '#33271a'), tw=.03)
    with m.on(R.torso): cloth(m, T, 'linen', 5, 7, s, rep=(1, 2)); [line(m, T, [(a, t) for t in np.linspace(0, 1, 9)], .022, 'strap', ink('strap', '#33271a'), lift=.002) for a in (.0, 1.)]; [strapped(m, T, .5, t, .020, .085, metal='copper') for t in (.34, .52, .70, .86)]; B_ = on_trunk(b, .030, 1.06, 1.52, -180, 180); line(m, B_, [(.66 - .30 * t, .03 + .94 * t) for t in np.linspace(0, 1, 11)], .036, 'strapstud', ink('strapstud', '#4a2c19'), lift=.004, thick=.005)
    arms(m, b, 'linen', s, SL, [.008, .012, .016, .018, .018, .018, .019, .020, .018, .018, .016, .012], fold=.06)
    with m.on(R.arm), m.both(R.SWAP): B.sleeve(m, b, [1.25, 1.25, 1.5, 1.82, 1.82], [.016, .029, .028, .024, .010], 'leather', 12, (1, 1), col=l); [B.sleeve(m, b, [t, t, t - .05, t - .05], [.020, .032, .033, .022], 'strap', 12, (.4, 1), col=ink('strap', '#33271a')) for t in (1.38, 1.56, 1.74)]
    cloak(m, 'wool', ru, .44, ('wool', rd), 14, 7, .020, 'hem', ink('hem', '#5a2614'), wide=(.150, .30), k=5, amp=.06, rag=ragged(5, 14, .03), trimw=.03); shouldercape(m, -172, 172, .58, 'wool', ru, ('wool', rd), na=24, nt=4, off=.026, k=9, amp=.08, trim='hem', tcol=ink('hem', '#5a2614'), rep=(4, 1.2), tw=.022)
    with m.on(R.mixed('chest', 'neck', .3)):                                   # the hood, lying on the back
        G = []
        for t in np.linspace(0, 1, 7): a = np.radians(np.linspace(-150, 150, 17)) + math.pi; q = math.sin(math.pi * t); rr = .088 + .050 * q; bk = np.maximum(0, -np.cos(a + 0) * -1); G.append(np.stack([np.sin(a) * rr * 1.10, -np.cos(a) * (rr + .060 * q * bk) + .018, 1.525 + .100 * t - .055 * q * bk + .030 * t * bk - .020 * (1 - bk)], -1))
        m.grid(np.array(G), 'wool', np.linspace(0, 3, 17), np.linspace(0, 1, 7), col=ru); I = np.array(G[-1]); m.grid(np.array([I, (I - I.mean(0)) * (.82, .82, 1) + I.mean(0) - V(0, 0, .05)]), 'wool', np.linspace(0, 3, 17), [0, .3], col=rd)
    quiver(m, ink('leather', '#6f4527')); return m
@gear('ashdown-belt', 'belt', (), 'ranger', name='Ashdown Belt')
def ashdown_belt(b):
    m = piece('ashdown-belt'); S = belt(m, b, 1.100, .050, .040, 'strap', ink('strap', '#33271a')); H = on_skirt(b, .052, 1.10, .3, (.290, .27), (0, 0), k=9, amp=0)
    with m.on(MID), front(m, S): buckle(m, .070, .062, 'copper', t=.007)
    with m.on(R.skirt):
        for a, w in ((.22, .078), (.31, .066)):
            with front(m, H, a, .060, .006): pouch(m, w, .085, .048, 'leather', '#6f4527', '#4a2c19', 'copper')
        with front(m, H, .76, .05, .006), m.at((0, -.004, -.02), rx(180) @ ry(8)): m.tube([(0, 0, -.02), (0, 0, .19)], [(.022, .012), (.012, .008)], 'leather', 6, (.5, 1), col=ink('leather', '#4a2c19')); m.tube([(0, 0, -.11), (0, 0, -.02)], .0125, 'wood', 6, (.5, 1), col=ink('wood', '#8a5a34')); m.ball((0, 0, -.115), .016, 'copper', 6, 4)
    return m
def soft_boots(id, mat, col, cuffc, top=.44, straps=('strap', '#33271a'), zs=(.18, .27, .36), metal='copper'):
    def f(b):
        m = piece(id, R.leg); boots(m, b, top, mat, col, cuff=(.070, mat, ink(mat, cuffc), .012))
        with m.on(R.leg), m.both(R.SWAP):
            for z in zs: B.legtube(m, b, [z, z, z + .022, z + .022], [.020, .031, .031, .020], straps[0], 12, (.4, 1), col=ink(*straps)); buckle_at(m, B.legc(z + .011) + V(B.legr(b, z) * .2, -B.legr(b, z) - .036, 0), .032, metal)
        return m
    return f
gear('ashdown-boots', 'boots', BOOTS, 'ranger', name='Ashdown Boots')(soft_boots('ashdown-boots', 'leather', '#5f4a2e', '#7d6540'))
gear('ashdown-gloves', 'gloves', GLOVES, 'ranger', name='Ashdown Gloves')(plain_gloves('ashdown-gloves', 'leather', '#4a3820', 'strap', '#33271a'))
rig_('ranger', 'Finn Ashdown', 'finn', 'm', finn_hair, dict(chest='ashdown-coat', belt='ashdown-belt', boots='ashdown-boots', gloves='ashdown-gloves', main='longbow'), '#4f4a34', (.93, .99, .93))

# ================================================================ Mirel Quick, the rogue
def mirel_hair(F, b):
    m = Form('hair', HAIRR); c = ink('hair', '#1f1714'); r = np.random.default_rng(11)
    with headspace(m):
        cap(m, F, [(0, .84), (25, .81), (50, .70), (70, .54), (95, .38), (130, .20), (180, .12)], .018, c, 28, 8, rep=(6, 1))
        for th, s, t2, s2 in ((4, .93, -20, .68), (-10, .94, -40, .62), (16, .93, 8, .70), (26, .92, 36, .64), (40, .88, 60, .48), (-30, .92, -60, .44), (-46, .88, -76, .30)): lock(m, sweep(F, (th, s), (t2, s2), 6, (.006, .024), .022), .044, .016, c * r.uniform(.9, 1.35), soft=8, root=.75, tip=1.5)
        for i in range(11): th = -180 + 360 * i / 11; lock(m, [on_head(F, th, .96, .008), on_head(F, th + 10, .84, .030), on_head(F, th + 24, .66, .034), on_head(F, th + 30, .52, .050)], .050, .018, c * r.uniform(.85, 1.35), soft=7, root=.8, tip=1.5) if abs(th + 18) > 62 else None
        for i in range(9): th = 84 + 192 * i / 8; th = th if th <= 180 else th - 360; lock(m, [on_head(F, th, .56, .012), on_head(F, th * 1.02 if abs(th) < 170 else th, .34, .030), on_head(F, th + r.uniform(-8, 8) if abs(th) < 165 else th, .10 + r.uniform(0, .08), .036)], .048, .018, c * r.uniform(.85, 1.3), soft=7, root=.8, tip=1.5)
    return m
PLUM, PLD = '#452238', '#26152a'
@gear('quick-leathers', 'chest', CHEST, 'rogue', name='Quick Leathers')
def quick(b):
    m = piece('quick-leathers'); l = ink('leather', PLUM); d = ink('leather', PLD); w = ink('wool', '#b0741f'); bodice(m, b, .016, 'leather', l, rep=(3, 2)); T = on_trunk(b, .022, 1.06, 1.52, -44, 20)
    with m.on(R.torso): cloth(m, T, 'leather', 8, 8, ink('leather', '#562c48'), rep=(1, 1.4)); [line(m, T, [(a, t) for t in np.linspace(0, 1, 9)], .016, 'seam', ink('seam', '#8f7088'), lift=.001) for a in (.02, .98)]; [strapped(m, T, .97, t, .022, .075, metal='steel') for t in (.24, .42, .60, .78)]
    S = coatskirt(m, b, 'leather', l, d, ('silk', ink('silk', '#7a4a20')), .50, (.262, .250), (20, 46), 7, .22, .018, nt=5, rep=(4, 2), edge='seam', ecol=ink('seam', '#8f7088'), rag=lambda a: .14 * np.cos(2 * np.pi * np.asarray(a)) - .02)
    arms(m, b, 'linen', ink('linen', '#3c3148'), SL, [.008, .011, .014, .016, .015, .014, .015, .016, .014, .014, .012, .010], fold=.05)
    with m.on(R.arm), m.both(R.SWAP): B.sleeve(m, b, [1.22, 1.22, 1.5, 1.84, 1.84], [.012, .026, .024, .020, .008], 'leather', 12, (1, 1), col=l); [B.sleeve(m, b, [t, t, t - .05, t - .05], [.018, .029, .030, .018], 'strap', 12, (.4, 1), col=ink('strap', PLD)) for t in (1.36, 1.56, 1.76)]
    pauldron(m, 'L', .098, 2, 'leather', l, 'seam', ink('seam', '#8f7088'), drop=.042, n=8, spread=90)
    with m.on(R.mixed('chest', 'neck', .35)):                                  # the scarf
        for z, rr, hh, tl, kk in ((1.520, .118, .040, .012, .92), (1.560, .098, .038, -.010, 1.05)):
            a = np.linspace(0, 2 * np.pi, 19); G = [[V(math.sin(t) * (rr * 1.10 + hh * math.cos(q)), -math.cos(t) * (rr * .92 + hh * math.cos(q)) + .010, z + hh * .95 * math.sin(q) + tl * math.cos(t) + .006 * math.sin(t * 5 + z * 50)) for t in a] for q in np.linspace(-1.9, 1.9, 7)]; m.grid(np.array(G), 'wool', np.linspace(0, 3, 19), np.linspace(0, .8, 7), col=w * kk)
    with m.on(R.cape):
        for s, x0, l_ in ((1, .060, .46), (-1, .020, .36)): P = spline([(x0, .150, 1.52), (x0 + .02, .215, 1.44), (x0 + s * .03, .225, 1.30), (x0 + s * .05, .240, 1.52 - l_)], 8); m.ribbon(P, [.060, .085, .090, .100], .007, 'wool', (0, 1, 0), (1, 2), col=w * (1 if s > 0 else .85), under=True); m.ribbon([P[-1] + V(0, 0, .006), P[-1] + V(s * .004, .004, -.045)], .100, .005, 'fringe', (0, 1, 0), col=ink('fringe', '#8a5a20'), under=True)
    return m
@gear('quick-belt', 'belt', (), 'rogue', name='Quick Belts')
def quick_belt(b):
    m = piece('quick-belt'); S = belt(m, b, 1.116, .036, .038, 'strapstud', ink('strapstud', PLD)); S2 = belt(m, b, 1.075, .036, .046, 'strap', ink('strap', '#4a2c19'), tilt=.030); H = on_skirt(b, .052, 1.10, .3, (.290, .27), (0, 0), k=9, amp=0)
    with m.on(MID), front(m, S): buckle(m, .052, .046, 'steel', t=.006)
    with m.on(MID), front(m, S2, .47): buckle(m, .052, .046, 'gold', t=.006)
    with m.on(R.skirt):
        for a, w in ((.20, .075), (.80, .065), (.70, .06)):
            with front(m, H, a, .09, .006): pouch(m, w, .080, .045, 'leather', '#4a2c19', '#33201c', 'gold')
    return m
gear('quick-boots', 'boots', BOOTS, 'rogue', name='Quick Boots')(soft_boots('quick-boots', 'leather', '#3a2438', '#4a2540', .50, ('strap', '#1f1420'), (.20, .32), 'steel'))
gear('quick-gloves', 'gloves', GLOVES, 'rogue', name='Quick Gloves')(plain_gloves('quick-gloves', 'leather', '#2f1a30', 'seam', '#8f7088'))
rig_('rogue', 'Mirel Quick', 'mirel', 'w', mirel_hair, dict(chest='quick-leathers', belt='quick-belt', boots='quick-boots', gloves='quick-gloves', main='curved-dagger', off='curved-dagger-off'), '#2b2233', (.90, .90, .90))

# ================================================================ Joren Lask, the monk
def joren_beard(F, b):
    m = Form('beard', R.rigid('head')); c = ink('hair', '#f2eee4')
    with headspace(m):
        for sd in (-1, 1): s1 = faces.SM + .060; lock(m, [on_head(F, sd * 1.5, s1, .014), on_head(F, sd * 12, s1 - .006, .022), on_head(F, sd * 25, s1 - .060, .020), on_head(F, sd * 32, s1 - .150, .020), on_head(F, sd * 33, s1 - .190, .022) + V(0, -.004, -.045), on_head(F, sd * 32, s1 - .190, .022) + V(0, .002, -.125)], .026, .013, c, soft=12, root=.85, tip=1.1, up=(0, -1, .2), sh=lambda q: .55 + .6 * math.sin(math.pi * min(1, q * 1.2 + .1)) * (1 - q) + .25 * (1 - q) - .5 * q ** 3)
        for k, x in enumerate((-10, 0, 10)): p = on_head(F, x, .03, .006); lock(m, [p + V(0, 0, .014), p + V(0, -.006, -.030), p + V(-p[0] * .5, .004, -.085 - .02 * (k == 1))], .024, .012, c * .96, soft=6, up=(0, -1, 0), root=.85)
    return m
OCH, OCD, MAR = '#aa7226', '#6e4413', '#6b271d'
@gear('lask-coat', 'chest', CHEST, 'monk', name='Lask Wrap Coat')
def lask(b):
    m = piece('lask-coat'); o = ink('wool', OCH); d = ink('wool', OCD); r_ = ink('linen', MAR); bodice(m, b, .008, 'linen', r_, rep=(4, 3), wrinkle=.002)
    def side(s0, off):                                                      # two fronts that cross over the chest
        def S(a, t): a, t = np.broadcast_arrays(np.asarray(a, float), np.asarray(t, float)); az0 = -24 + 62 * np.minimum(1, t * 1.1); e = 190.; az = az0 * -1 * s0 + (e * s0 + az0 * s0) * a; return trunk(b, 1.550 + (1.05 - 1.550) * t, az, off - (off - .016 - .004 * (s0 > 0)) * smooth(t, .66, .86))
        return S
    with m.on(R.torso):
        for s0, off in ((-1, .027), (1, .037)):
            S = side(s0, off); G = S; A = (lambda S: (lambda a, t: S(1 - np.asarray(a, float), t)))(S) if s0 < 0 else S; cloth(m, A, 'wool', 14, 9, o * (1 if s0 > 0 else .9), rep=(3, 3), edges=True); e = 0. if s0 > 0 else 1.; line(m, A, [(abs(e - .012), t) for t in np.linspace(0, 1 if s0 > 0 else .26, 11 if s0 > 0 else 4)], .034, 'scroll', ink('scroll', MAR), lift=.003)
    coatskirt(m, b, 'linen', r_, r_ * .6, ('linen', r_ * .4), .30, (.252, .238), (0, 0), 8, .24, .008, nt=5, rep=(5, 3)); coatskirt(m, b, 'wool', o, d, ('wool', d * .6), .34, (.285, .268), (4, 26), 8, .30, .020, nt=6, rep=(5, 3), edge='scroll', ecol=ink('scroll', MAR), trim='scroll', tcol=ink('scroll', MAR), tw=.036)
    ts = SL[:-1]; arms(m, b, 'wool', o, ts, [.010, .014, .020, .024, .022, .022, .024, .028, .032, .040, .048], rep=(2, 3), lining=('wool', d), extra=[0] * 7 + [.004, .012, .022, .032], cuff=('scroll', .10, ink('scroll', MAR)), fold=.05)
    with m.on(R.mantle):                                                    # prayer beads
        S = on_shoulders(.030, -180, 180, .60, 9, 0.); n = 30; Z = np.array([S(a, .16 + .72 * (.5 + .5 * math.cos(2 * math.pi * (a - .5))) ** 3) for a in np.linspace(0, 1, 25)]); m.tube(Z, .0055, 'leather', 4, (.2, 4), caps=(False, False), col=ink('leather', '#3a2417'))
        for i in range(n): a = (i + .5) / n; f = .5 + .5 * math.cos(2 * math.pi * (a - .5)); p = S(a, .16 + .72 * f ** 3); m.ball(p, .0190 if i != n // 2 else .026, 'wood', 6, 4, rep=(.3, .3), col=ink('wood', '#5b2e1c' if i % 6 else '#c98a2c'))
    collar(m, b, .045, .020, .012, 'wool', o, d, a0=-140, a1=140); return m
@gear('lask-sash', 'belt', (), 'monk', name='Lask Sash')
def lask_sash(b):
    m = piece('lask-sash'); c = ink('silk', MAR); H = on_skirt(b, .066, 1.10, .2, (.305, .290), (0, 0), k=9, amp=0)
    for i, (z, off, tl) in enumerate(((1.125, .038, .010), (1.095, .043, -.008), (1.064, .039, .006))): S = belt(m, b, z, .044, off, 'silk', c * (1 - .08 * i), tilt=tl)
    with m.on(MID): S = belt(m, b, 1.095, .05, .043, 'silk', c); p, M = spot(S, .585, .5, .010); m.ball(p, (.034, .026, .040), 'silk', 8, 5, col=c)
    with m.on(R.skirt): [line(m, H, [(.090 + q * .016 + k, .02 + l * q) for q in np.linspace(0, 1, 7)], w, 'silk', c * sh, lift=.006, thick=.006, under=True, caps=True) for k, l, w, sh in ((0, .62, .070, 1.), (.024, .48, .060, .85))]
    return m
@gear('lask-boots', 'boots', BOOTS, 'monk', name='Lask Footwraps')
def lask_boots(b):
    m = piece('lask-boots', R.leg); boots(m, b, .24, 'worn', '#5b3a24', flare=.006, shaft=3)
    with m.on(R.leg), m.both(R.SWAP): [B.legtube(m, b, [z, z, z + .042, z + .042], [.012, .030 + .002 * (i % 2), .031, .012], 'bandage', 12, (.4, 1), col=ink('bandage', '#e0cfa6' if i % 2 else '#cdb98a')) for i, z in enumerate((.20, .237, .274, .311, .348, .385))]; [B.legtube(m, b, [z, z, z + .016, z + .016], [.018, .038, .038, .018], 'strap', 12, (.4, 1), col=ink('strap', MAR)) for z in (.24, .41)]
    return m
@gear('lask-wraps', 'gloves', GLOVES, 'monk', name='Lask Fist Wraps')
def lask_wraps(b):
    m = piece('lask-wraps', R.hand); c = ink('linen', '#e0cfa6'); handwear(m, b, 'linen', '#e0cfa6', .004); [cuffs(m, b, [t + .10, t + .10, t, t], [.006, .013 + .002 * (i % 2), .014 + .002 * (i % 2), .006], 'bandage', ink('bandage', '#e0cfa6' if i % 2 else '#cdb98a')) for i, t in enumerate((2.06, 1.98, 1.90, 1.82, 1.74))]
    with m.on(R.hand), m.both(R.SWAP):
        for h in (.030, .052, .074):
            a = np.linspace(0, 2 * np.pi, 13)[:-1]; G = np.array([[B.hp(h + dh, math.cos(q) * (.0445 + o), math.sin(q) * (.0235 + o)) for q in a] for dh, o in ((-.009, .001), (-.008, .0062), (.008, .0062), (.009, .001))]); m.grid(G[::-1], 'bandage', np.linspace(0, .3, 13), [0, .1, .9, 1], close=True, col=ink('bandage', '#cdb98a'), flip=(np.cross(B.A_, B.N_) @ B.H_) < 0)
    return m
rig_('monk', 'Joren Lask', 'joren', 'm', None, dict(chest='lask-coat', belt='lask-sash', boots='lask-boots', gloves='lask-wraps', main='ironshod-staff'), '#6b4a2a', (.96, .97, .96), joren_beard)

# ================================================================ Petra Coil, the engineer
def petra_hair(F, b):
    m = Form('hair', HAIRR); c = ink('hair', '#a59f97'); r = np.random.default_rng(5)
    with headspace(m):
        cap(m, F, [(0, .87), (30, .83), (55, .68), (75, .50), (95, .36), (130, .22), (180, .16)], .022, c * .7, 22, 5, rep=(7, 1))
        for s0, n, sz in ((.96, 5, .038), (.84, 10, .037), (.64, 9, .038), (.45, 8, .037), (.27, 6, .034)):
            for i in range(n):
                th = -180 + 360 * (i + .5 * (round(s0 * 50) % 2)) / n + r.uniform(-7, 7); lim = 0 if s0 > .9 else 34 if s0 > .8 else 66 if s0 > .6 else 84
                if abs(th) < lim: continue
                p = on_head(F, th, s0 + r.uniform(-.03, .03), .024); k = sz * r.uniform(.85, 1.15); m.ball(p, (k, k * .92, k * .88), 'hair', 7, 4, rep=(1, .6), col=c * r.uniform(.85, 1.2), rot=rz(th) @ rx(r.uniform(-60, 60)) @ ry(r.uniform(-60, 60)))
        # goggles pushed up on the forehead
        with m.on(HEAD):
            S = on_helm(.040, lambda d: np.full(np.shape(d), .70), .80); a = np.linspace(0, 1, 23); m.ribbon(np.array([S(q, .5) for q in a]), .034, .005, 'strap', np.array([norm((S(q, .5) - V(0, 0, 1.87)) * V(1, 1, .3)) for q in a]), col=ink('strap', '#4a2f20'), caps=False)
            for s in (-1, 1):
                p = on_head(F, s * 24, .775, .036)
                with m.at(p, rz(s * 24) @ rx(90 - 16)): m.gloss = 1.; m.lathe([(-.022, .038), (.008, .042), (.016, .046), (.024, .044), (.024, .034)], 'gold', 12, (2, .5)); m.gloss = 0.; m.lathe([(.020, .035), (.030, .022), (.033, 0)], 'glass', 12, (1, 1), col=lin('#8fd8e6'))
            p = on_head(F, 0, .785, .050); m.tube([p + V(-.020, .004, 0), p, p + V(.020, .004, 0)], .007, 'gold', 5)
    return m
SHIRT, APR = '#a8b4b8', '#7a4a2a'
@gear('coil-apron', 'chest', ['torso'], 'engineer', name='Coil Works Apron and Boiler')
def coil(b):
    m = piece('coil-apron'); s = ink('linen', SHIRT); l = ink('leather', APR); d = ink('leather', '#4a2c19'); off = lambda z: .016 + .026 * np.exp(-((z - 1.255) / .07) ** 2); az = np.linspace(-180, 180, 25)[:-1]; zs = ZT; P = np.array([trunk(b, z, az, off(z)) for z in zs])
    with m.on(R.torso): m.grid(P, 'linen', np.linspace(0, 4, 25), np.linspace(0, 3, len(zs)), close=True, col=s)
    w = ink('wool', '#4d5866'); coatskirt(m, b, 'wool', w, w * .65, ('wool', w * .4), .28, (.290, .285), (0, 0), 8, .28, .018, nt=6, rep=(6, 3), trim='hem', tcol=ink('hem', '#33404d'), tw=.03)
    F_ = lambda a, t: trunk(b, 1.450 + (1.06 - 1.450) * np.asarray(t, float), (-50 + 100 * np.asarray(a, float)) * (.62 + .38 * smooth(np.asarray(t, float), .25, .75)), .018 + off(1.450 + (1.06 - 1.450) * np.asarray(t, float))); H = on_skirt(b, .032, 1.11, .40, (.315, .315), (0, 0), k=6, amp=.06); Q = lambda a, t: H((np.asarray(a, float) - .5) * .38, t)
    with m.on(R.torso): cloth(m, lambda a, t: F_(*np.broadcast_arrays(a, t)), 'leather', 10, 8, l, lining=('leather', d), rep=(1, 1.2), lrows=2); [line(m, lambda a, t: F_(*np.broadcast_arrays(a, t)), q, .016, 'seam', ink('seam', '#d2a878'), lift=.001) for q in ([(x, .04) for x in np.linspace(.03, .97, 8)], [(.04, t) for t in np.linspace(.04, .98, 8)], [(.96, t) for t in np.linspace(.04, .98, 8)])]
    with m.on(R.skirt): cloth(m, Q, 'leather', 12, 6, np.broadcast_to(grad(l * .7, l, 7), (7, 13, 3)), lining=('leather', d), rep=(1.5, 1.5), lrows=2); [line(m, Q, q, .018, 'seam', ink('seam', '#d2a878'), lift=.001) for q in ([(x, .96) for x in np.linspace(.03, .97, 10)], [(.03, t) for t in np.linspace(.02, .96, 7)], [(.97, t) for t in np.linspace(.02, .96, 7)])]
    with m.on(R.torso):                                                     # tools in the breast pocket and straps over the shoulders
        G = lambda a, t: F_(*np.broadcast_arrays(.27 + .46 * np.asarray(a, float), .28 + .26 * np.asarray(t, float))) + V(0, -.016, 0); cloth(m, G, 'leather', 5, 3, l * .82, lining=('leather', d), rep=(.8, .5), lrows=1); line(m, G, [(x, .10) for x in np.linspace(.02, .98, 6)], .014, 'seam', ink('seam', '#d2a878'), lift=.001)
        for x, mt, hh in ((.2, 'copper', .055), (.45, 'steel', .075), (.75, 'wood', .050)): p = G(x, .1) + V(0, .008, 0); m.tube([p - V(0, 0, .03), p + V(0, -.002, hh)], [(.010, .006), (.008, .006)], mt, 6, (.3, .6)); m.ball(p + V(0, -.002, hh), (.014, .010, .012), mt, 6, 4)
        T2 = on_trunk(b, .034, 1.38, 1.56, -180, 180); [m.ribbon([F_(.5 + s * .46, .04) + V(0, -.006, 0), trunk(b, 1.47, s * 34, .034), V(s * .105, -.060, 1.553), V(s * .110, .030, 1.568), V(s * .108, .110, 1.520), trunk(b, 1.43, 180 - s * 36, .040)], .040, .006, 'strap', [(0, -1, .2), (0, -1, .4), (0, -.4, 1), (0, .2, 1), (0, 1, .5), (0, 1, 0)], soft=12, col=ink('strap', '#4a2c19')) for s in (-1, 1)]
    with m.on(R.arm), m.both(R.SWAP): ts = [-.28, -.18, -.05, .15, .35, .6, .82, .98, .98]; B.sleeve(m, b, ts, [.008, .012, .022, .030, .032, .034, .034, .036, .010], 'linen', 12, (2, 2), col=s, wave=lambda i, a: 1 + .05 * np.sin(a * 5 + i * 1.3)); B.sleeve(m, b, [1.06, 1.06, .96, .90, .90], [.010, .040, .046, .040, .012], 'linen', 12, (2, .4), col=s * 1.1)
    br = lin('#d9b878')
    with m.on(R.rigid('chest')), m.at((0, .262, 1.300)), m.metal():            # the boiler on the back
        m.lathe([(-.20, 0), (-.195, .070), (-.165, .112), (-.10, .124), (.10, .124), (.155, .112), (.185, .070), (.195, .030)], 'gold', 14, (3, 2), col=br); [m.lathe([(z - .013, .118), (z - .012, .133), (z + .012, .133), (z + .013, .118)], 'copper', 14, (2, .2)) for z in (-.105, .0, .105)]; m.box((.20, .05, .26), 'leather', (0, -.095, 0), bevel=.2, col=ink('leather', '#4a2c19'))
        with m.at((.048, .015, .175), ry(8)): m.lathe([(0, .030), (.10, .028), (.12, .028), (.122, .040), (.150, .044), (.152, .030), (.10, .022)], 'copper', 10, (1, 1)); m.lathe([(.168, .0), (.169, .044), (.196, .018), (.200, 0)], 'copper', 10, (1, .6)); [m.tube([(.030 * math.cos(q), .030 * math.sin(q), .148), (.030 * math.cos(q), .030 * math.sin(q), .172)], .004, 'copper', 4) for q in (0, 2.1, 4.2)]
        m.tube([(-.070, .060, .135), (-.100, .085, .175), (-.150, .070, .140), (-.155, .050, .0), (-.140, .040, -.12), (-.105, .040, -.145)], .0155, 'copper', 7, (.5, 3), soft=14)
        with m.at((.0, .126, .050), rx(-90)): m.lathe([(0, .046), (.016, .045), (.020, .036)], 'copper', 12, (2, .3)); m.fan([(.037 * math.cos(a), .037 * math.sin(a), .018) for a in np.linspace(0, 2 * math.pi, 13)[:-1]], 'pages'); m.ribbon([(0, 0, .020), (.018, .020, .020)], .006, .002, 'void', (0, 0, 1))
        with m.at((.0, .122, -.055), rx(-90)): m.lathe([(0, .040), (.010, .039), (.012, .030)], 'steel', 10, (2, .3), col=DARK); m.fan([(.031 * math.cos(a), .031 * math.sin(a), .010) for a in np.linspace(0, 2 * math.pi, 11)[:-1]], 'dot-warm')
    return m
@gear('coil-belt', 'belt', (), 'engineer', name='Tool Belt')
def coil_belt(b):
    m = piece('coil-belt'); S = belt(m, b, 1.100, .060, .046, 'strap', ink('strap', '#4a2c19')); H = on_skirt(b, .060, 1.10, .3, (.325, .31), (0, 0), k=9, amp=0)
    with m.on(MID), front(m, S): buckle(m, .078, .070, 'gold', t=.008)
    with m.on(R.skirt):
        for a, w in ((.21, .095), (.79, .085)):
            with front(m, H, a, .07, .006): pouch(m, w, .100, .055, 'leather', APR, '#4a2c19', 'gold')
        with front(m, H, .31, .05, .016): m.tube([(0, 0, .03), (0, -.004, -.16)], [(.010, .007), (.008, .006)], 'steel', 6, (.3, 1)); m.ring((0, -.004, -.185), .024, .008, 'steel', 9, 5, rep=(1, .2), axis=(0, 1, 0), a0=-240 + 90, a1=60 + 90)
        with front(m, H, .70, .05, .016): m.tube([(0, 0, .03), (0, -.004, -.06)], .013, 'wood', 6, (.3, .6), col=ink('wood', '#b0402c')); m.tube([(0, -.004, -.06), (0, -.006, -.17)], [(.006, .006), (.010, .004)], 'steel', 5, (.2, .6))
    return m
gear('coil-boots', 'boots', BOOTS, 'engineer', name='Coil Boots')(soft_boots('coil-boots', 'leather', '#4a3424', '#6b4a30', .40, ('strap', '#2c1e14'), (.17, .25), 'gold'))
gear('coil-gloves', 'gloves', GLOVES, 'engineer', name='Coil Gloves')(plain_gloves('coil-gloves', 'leather', '#8a5a2c', 'strapstud', '#4a2c19'))
rig_('engineer', 'Petra Coil', 'petra', 'w', petra_hair, dict(chest='coil-apron', belt='coil-belt', boots='coil-boots', gloves='coil-gloves', main='wrench-hammer'), '#3f4854', (1.10, .91, 1.10), tris=dict(hair=1500))

# ================================================================ Cassian Dreve, the warlock
def cassian_hair(F, b):
    m = Form('hair', HAIRR); c = ink('hair', '#17100f')
    with headspace(m):
        cap(m, F, [(0, .83), (18, .84), (34, .82), (48, .72), (62, .60), (84, .46), (100, .40), (135, .28), (180, .24)], .013, c, 28, 8, rep=(7, 1), edge=.1, puff=lambda th, s: .010 * (s > .8))
        mane(m, F, c * 1.1, [(a, .835 + (.01 if abs(a) < 20 else 0)) for a in (-38, -24, -10, 4, 18, 32, 44)], lambda a: (150 if a >= 0 else -150, .74), .046, .015, (.004, .014), .020, seed=9)
    return m
def cassian_beard(F, b):
    m = Form('beard', R.rigid('head')); c = ink('hair', '#140d0c')
    with headspace(m):
        moustache(m, F, c, .036, .006, .030, out=.002); 
        for x in (-7, 0, 7): p = on_head(F, x, .055, .005); lock(m, [p + V(0, .003, .018), p + V(0, -.004, -.010), p + V(-p[0] * .6, .002, -.044)], .020, .009, c * 1.1, soft=6, up=(0, -1, 0), root=.9)
    return m
CRIM, CRD = '#8f1a26', '#4a0e18'
@gear('dreve-coat', 'chest', CHEST, 'warlock', name='Dreve Long Coat')
def dreve(b):
    m = piece('dreve-coat'); k = ink('velvet', '#26202a'); kd = ink('velvet', '#141017'); c = ink('silk', CRIM); br = ink('brocade', '#7a1a26'); bodice(m, b, .012, 'velvet', k, rep=(3, 2)); T = on_trunk(b, .018, 1.06, 1.545, -28, 28)
    with m.on(R.torso): cloth(m, T, 'brocade', 7, 8, br, rep=(1, 1.6)); [button(m, T, .5, t, .010, 'gold') for t in (.22, .36, .50, .64, .78, .92)]
    for s in (-1, 1):                                                       # wide lapels
        L = lambda a, t, s=s: trunk(b, 1.545 - .44 * np.asarray(t, float), s * (20 + 34 * np.asarray(a, float) * np.sin(np.pi * np.clip(np.asarray(t, float) * .88 + .12, 0, 1)) ** .8), .030 + .010 * np.asarray(a, float)); A = (lambda L: lambda a, t: L(*np.broadcast_arrays(a if s > 0 else 1 - np.asarray(a, float), t)))(L)
        with m.on(R.torso): cloth(m, A, 'silk', 4, 8, c, lining=('silk', c * .4), rep=(.6, 1.5), lrows=2); e = .98 if s > 0 else .02; line(m, A, [(e, t) for t in np.linspace(0, 1, 9)], .014, 'goldtrim', lift=.002)
    coatskirt(m, b, 'velvet', k, kd, ('silk', c), .15, (.300, .290), (12, 34), 8, .32, .018, trim='goldtrim', edge='goldtrim', tw=.045, rag=lambda a: .10 * np.cos(2 * np.pi * np.asarray(a)) - .01, rep=(5, 4))
    arms(m, b, 'velvet', k, SL, [.008, .012, .018, .022, .018, .016, .017, .018, .016, .016, .018, .020], fold=.05, rep=(2, 2))
    with m.on(R.arm), m.both(R.SWAP): B.sleeve(m, b, [1.42, 1.42, 1.6, 1.80, 1.94, 1.94], [.014, .028, .032, .042, .050, .016], 'silk', 12, (1, .6), col=c, extra=[0, .002, .006, .014, .020, 0]); B.sleeve(m, b, [1.955, 1.955, 1.90, 1.90], [.034, .054, .052, .034], 'goldtrim', 12, (1, 1), u=np.linspace(0, .3, 13), extra=[.014, .021, .019, .012])
    pauldron(m, 'LR', .104 * PK[b], 2, 'velvet', k, 'goldtrim', drop=.036, n=9, spread=90, tip=.020); collar(m, b, .150, .020, .060, 'velvet', k, c, a0=-138, a1=138, trim='goldtrim', peak=.030)
    with m.on(R.mixed('chest', 'neck', .5)): m.tube([V(-.034, -.088, 1.548), V(0, -.094, 1.552), V(.034, -.088, 1.548)], [(.012, .020), (.014, .022), (.012, .020)], 'linen', 6, (.5, .5), col=ink('linen', '#efe6d8')); [m.tube([(x * .4, -.098, 1.548), (x, -.118 - .004 * i, 1.505), (x * 1.3, -.140, 1.445 - .02 * i)], [(.014, .006), (.022, .008), (.026, .005)], 'linen', 5, (.5, 1), soft=5, col=ink('linen', '#efe6d8')) for i, x in enumerate((-.014, .012))]
    with m.on(R.rigid('chest')), m.at((0, -.112, 1.530), rx(90)): gem(m, .015, '#ff5040', n=8)
    return m
@gear('dreve-belt', 'belt', (), 'warlock', name='Dreve Chain Belt')
def dreve_belt(b):
    m = piece('dreve-belt'); S = belt(m, b, 1.100, .056, .038, 'strapstud', ink('strapstud', '#231a20')); H = on_skirt(b, .048, 1.10, .3, (.300, .29), (0, 0), k=9, amp=0)
    with m.on(MID), front(m, S): buckle(m, .072, .064, 'gold', t=.008)
    with m.on(R.skirt), m.metal():
        for a0, a1, dip in ((.09, .30, .16), (.91, .70, .13)):
            q = np.linspace(0, 1, 12); P = np.array([H(a0 + (a1 - a0) * x, .05 + dip * math.sin(math.pi * x)) for x in q])
            for i in range(11): d = P[i + 1] - P[i]; nn = normal(H, a0 + (a1 - a0) * q[i], .2); m.ring((P[i] + P[i + 1]) / 2 + nn * .008, .0165, .0042, 'gold', 7, 3, rep=(.5, .1), axis=nn if i % 2 else norm(np.cross(d, nn)))
    with m.on(R.skirt), front(m, H, .80, .20, .018): skull(m, .34)
    return m
gear('dreve-boots', 'boots', BOOTS, 'warlock', name='Dreve Boots')(soft_boots('dreve-boots', 'leather', '#231a20', '#8f1a26', .50, ('strap', '#120c10'), (.20, .33), 'gold'))
gear('dreve-gloves', 'gloves', GLOVES, 'warlock', name='Dreve Gloves')(plain_gloves('dreve-gloves', 'leather', '#6b1420', 'goldtrim', None))
rig_('warlock', 'Cassian Dreve', 'cassian', 'm', cassian_hair, dict(chest='dreve-coat', belt='dreve-belt', boots='dreve-boots', gloves='dreve-gloves', main='ritual-dagger', off='chained-book'), '#1f1a22', (.96, 1.01, .97), cassian_beard)
