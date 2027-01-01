"""The ten heroes: who they are, their heads and hair, and the clothes and weapons they start with.

HEROES[class] = person, build, what they wear. GEAR[id] = (slot, build function(b) -> Form, options).
"""
import math
import numpy as np
from hk_math import V, norm, rx, ry, rz, aim
from form import Form, lin, smooth, spline, table, lay
import body as B, champion as R, faces
from body import ink, trunk, headspace, armc, armr, legc, legr
from wear import *
from arms_kit import *
from hair import on_head, sweep, cap, lock, rows, braid, beard, moustache, grad_
J = R.J; GEAR, HEROES = {}, {}
def gear(id, slot, hides=(), cls=None, fit=True, two=False, tier=None, clip=None, name=None):
    def d(f): GEAR[id] = dict(slot=slot, fn=f, hides=list(hides), cls=cls, fit=fit, two=two, tier=tier, clip=clip, name=name); return f
    return d
TRIS = {'dreve-belt': 950, 'chained-book': 1000, 'coil-apron': 3300, 'lask-coat': 3100, 'grave-robe': 3000}      # pieces that may cost more than make.BUDGET
def piece(name, region=None): return Form(name, region or R.torso)
CHEST, GLOVES, BOOTS = ['torso', 'arms'], ['hands'], ['feet']

# ================================================================ Ysra Tamlin, the sorcerer
def ysra_hair(F, b):
    m = Form('hair', R.sides(lambda P, s, S: R.torso(P))); c = ink('hair', '#1d1719') * 1.0
    with headspace(m):
        cap(m, F, [(0, .842), (14, .835), (30, .775), (50, .690), (68, .600), (84, .47), (100, .36), (130, .24), (180, .20)], .013, c, 28, 8, rep=(7, 1), puff=lambda th, s: .012 * math.exp(-((abs(th) - 35) / 30) ** 2) * (s > .7) + .010 * (abs(th) > 90))
        r = np.random.default_rng(4)                                          # locks combed from a side parting, back towards the plait
        for th, s, t2, s2, w in ((10, .86, 62, .60, .050), (20, .90, 88, .50, .055), (32, .94, 118, .40, .055), (-4, .86, -44, .66, .050), (-10, .90, -72, .54, .055), (-18, .94, -100, .42, .058), (-30, .97, -128, .36, .055), (60, .96, 150, .36, .055)):
            pts = [on_head(F, th + (t2 - th) * q, s + (s2 - s) * q ** 1.4 + .05 * math.sin(math.pi * q), .012 + .012 * math.sin(math.pi * q)) for q in np.linspace(0, 1, 5)]; lock(m, pts, w, .013, c * (1.0 + r.uniform(-.1, .15)), soft=8, root=.95, tip=1.3, twist=12)
        for sd in (-1, 1): lock(m, [on_head(F, sd * 46, .745, .008), on_head(F, sd * 64, .56, .014), on_head(F, sd * 70, .38, .014), on_head(F, sd * 62, .20, .018), on_head(F, sd * 60, .05, .020)], .017, .008, c * 1.15, soft=9)                # loose strands in front of the ears
        for th, s in ((-150, .30), (170, .28), (140, .32)): lock(m, [on_head(F, th, s + .25, .016), on_head(F, (th % 360 + 236) / 2 if th > 0 else -138, s + .02, .030), V(-.085, .075, 1.655)], .050, .020, c, soft=6, root=.9)
        braid(m, [(-.078, .088, 1.690), (-.110, .050, 1.630), (-.128, -.030, 1.580), (-.122, -.110, 1.515), (-.108, -.158, 1.430), (-.100, -.172, 1.330), (-.100, -.166, 1.235)], .046, c * 1.08, n=10, rings=(3, 11, 18), ringmat='gold')
    return m
BLUE, DEEP, COP = '#254e86', '#14264c', '#c9733f'
@gear('storm-coat', 'chest', CHEST, 'sorcerer', name='Storm Coat')
def storm_coat(b):
    m = piece('storm-coat'); w = ink('wool', BLUE); d = ink('wool', DEEP)
    bodice(m, b, .012, 'wool', w, rep=(4, 3)); T = on_trunk(b, .018, 1.06, 1.545, -30, 24)
    with m.on(R.torso):
        cloth(m, T, 'brocade', 6, 10, ink('brocade', '#25508f'), rep=(.75, 1.5), lining=None); [line(m, T, [(a, t) for t in np.linspace(0, 1, 11)], .020, 'coppertrim', lift=.002) for a in (.015, .985)]
        for t in (.16, .34, .52, .70, .88): button(m, T, .86, t, .0105, 'copper')
    S = on_skirt(b, .016, 1.10, .20, (.285, .265), (6, 25), k=8, amp=.30, rag=lambda a: .10 * np.cos(2 * np.pi * np.asarray(a)) - .02, ph=.25); cg = grad(w, d, 9)[:, :, :]
    with m.on(R.skirt):
        cloth(m, S, 'wool', 33, 8, np.broadcast_to(cg[::-1], (9, 34, 3)), lining=('silk', ink('silk', '#2d3478')), rep=(6, 4), lrows=3); band(m, S, .925, .985, 'coppertrim', 33, lift=.004); [line(m, S, [(a, t) for t in np.linspace(.03, .97, 8)], .026, 'coppertrim', lift=.002, thick=.005) for a in (.014, .986)]
        line(m, S, [(.5, t) for t in np.linspace(.10, .92, 9)], .012, 'seam', w * .72, lift=.001)
    arms(m, b, 'wool', w, [-.28, -.18, -.05, .15, .35, .6, .82, 1.0, 1.18, 1.4, 1.6, 1.80], [.008, .012, .016, .016, .014, .013, .014, .016, .014, .014, .014, .014], rep=(2, 3))
    with m.on(R.arm), m.both(R.SWAP):                                          # turned-back cuffs
        ts = [1.50, 1.50, 1.62, 1.76, 1.90, 1.90]; of = [.012, .022, .026, .033, .042, .012]; B.sleeve(m, b, ts, of, 'brocade', 12, (1, .5), col=ink('brocade', '#25508f'), extra=[0, .0, .004, .010, .016, .0]); B.sleeve(m, b, [1.915, 1.915, 1.855, 1.855], [.030, .046, .043, .030], 'coppertrim', 12, (1, 1), u=np.linspace(0, .3, 13), extra=[.012, .017, .014, .010])
    collar(m, b, .082, .014, .034, 'wool', w, d, trim='coppertrim', peak=.022)
    for i, (low, c1) in enumerate(((1.10, '#1c3f72'), (.84, '#234d86'), (.58, '#2b5b9a'))): shouldercape(m, 12 - i * 3, 172, low, 'wool', ink('wool', c1), ('silk', ink('silk', '#3a3f86')), na=13, nt=5 - i, off=.020 + .010 * i, k=10, amp=.08, trim='coppertrim', rep=(2, 1.2), ph=i * .33, start=.03, tw=.024); Sx = on_shoulders(.020 + .010 * i, 12 - i * 3, 172, low, 10, .08, None, i * .33, .03); m.region = R.mantle; line(m, Sx, [(.02, t) for t in np.linspace(.0, .97, 5)], .020, 'coppertrim', lift=.004); m.region = R.torso
    S2 = on_shoulders(.046, 8, 172, .58, 10, .05, start=.03); p, M = spot(S2, .05, .42, .008)
    with m.on(R.mixed('chest', 'shoulderL', .4)), m.at(p, M @ rx(90)): gem(m, .019, '#57c4ff', setting='copper', n=8)
    pauldron(m, 'R', .102, 2, 'leather', ink('leather', '#5a4262'), 'coppertrim', drop=.042, spread=92, n=8, rise=-.1); return m
@gear('storm-sash', 'belt', (), 'sorcerer', name='Rune Sash')
def storm_sash(b):
    m = piece('storm-sash'); S = belt(m, b, 1.100, .088, .036, 'runes', tilt=.012, sag=.012); H = on_skirt(b, .050, 1.10, .17, (.300, .285), (0, 0), k=9, amp=.0)
    with m.on(R.torso): [line(m, S, [(a, t) for a in np.linspace(0, 1, 29)], .009, 'copper', lift=.002, thick=.004, caps=False) for t in (.03, .97)]; p, M = spot(S, .615, .5, .006)
    with m.on(R.mixed('hips', 'spine', .5)), m.at(p, M): m.ball((0, 0, 0), (.030, .020, .040), 'velvet', 8, 6, col=ink('velvet', '#22386e')); m.ring((0, -.004, 0), (.018, .034), .008, 'copper', 10, 5, rep=(1, .3), axis=(1, 0, 0))
    with m.on(R.skirt):
        for a0, a1, t1, w in ((.110, .128, .58, .068), (.128, .158, .44, .060)): P, N = line(m, H, [(a0 + (a1 - a0) * q, .03 + t1 * q) for q in np.linspace(0, 1, 8)], w, 'runes', lift=.004, thick=.004); e, n_ = P[-1], N[-1]; d = norm(P[-1] - P[-2]); m.ribbon([e + n_ * .004, e + d * .03 + n_ * .006, e + d * .055 + n_ * .006], w * .95, .004, 'fringe', n_, col=ink('fringe', COP))
    return m
@gear('storm-boots', 'boots', BOOTS, 'sorcerer', name='Storm Boots')
def storm_boots(b):
    m = piece('storm-boots', R.leg); boots(m, b, .46, 'leather', '#4c3244', cuff=(.075, 'leather', ink('leather', '#6a4258'), .012), toe=('leather', ink('leather', '#35232f')))
    with m.both(R.SWAP), m.on(R.leg):
        for z in (.20, .28): B.legtube(m, b, [z, z, z + .026, z + .026], [.022, .032, .032, .022], 'strap', 12, (.4, 1), col=ink('strap', '#2c1d28')); 
        for z in (.213, .293):
            p = B.legc(z) + V(B.legr(b, z) * .75, -B.legr(b, z) * .78 - .020, 0)
            with m.at(p + V(.018, -.014, 0), rz(42)): buckle(m, .034, .034, 'copper', t=.004)
    return m
def handwear(m, b, mat, col, off=.0045, cuff=None): 
    with m.both(R.SWAP): B.hand(m, mat, ink(mat, col) if isinstance(col, str) else col, off)
@gear('storm-gloves', 'gloves', GLOVES, 'sorcerer', name='Spark Gloves')
def storm_gloves(b):
    m = piece('storm-gloves', R.hand); handwear(m, b, 'leather', '#3b2c40')
    with m.on(R.arm), m.both(R.SWAP): B.sleeve(m, b, [2.13, 2.13, 2.02, 1.90, 1.90], [.004, .013, .016, .018, .008], 'coppertrim', 12, (1, 1), u=np.linspace(0, .3, 13))
    with m.both(R.SWAP), m.on(R.rigid('handL')), m.at(B.hp(.052, 0, -.0245), np.stack([B.H_, B.A_, -B.N_], 1) @ np.eye(3)): gem(m, .016, '#57c4ff', setting='copper', n=8)
    return m
@gear('fork-staff', 'main', (), None, False, True, name='Forked Storm Staff')
def fork_staff(b):
    m = piece('fork-staff')
    with held(m, 'R'):
        pole(m, -.86, .62, .0185, col=ink('wood', '#5b3a2c'), knots=1); grip(m, -.10, .10, .0215); grip(m, .26, .36, .0205, col=ink('leather', '#27406e'))
        with m.metal():
            m.lathe([(-.93, 0), (-.90, .016), (-.84, .026), (-.80, .026), (-.785, .019)], 'copper', 9, (1, .5)); [collarring(m, z, .0195, .022, 'copper') for z in (-.115, .115, .245, .375)]; m.lathe([(.55, .019), (.565, .029), (.60, .027), (.635, .035), (.665, .030), (.69, .012), (.70, 0)], 'copper', 10, (1, .6))
            for s in (-1, 1):
                horn(m, [(s * .010, 0, .62), (s * .070, 0, .665), (s * .118, 0, .760), (s * .112, 0, .875), (s * .060, 0, .975), (s * .030, 0, 1.055)], .021, .004, 'copper', soft=12, n=7, rep=(.5, 1), flat=.8); horn(m, [(s * .112, 0, .80), (s * .160, 0, .845), (s * .176, 0, .915)], .012, .003, 'copper', soft=6, n=6, rep=(.4, .5)); [m.ring((s * x, 0, z), .0165, .0042, 'gold', 9, 4, rep=(1, .2), axis=(s * .3, 0, 1)) for x, z in ((.100, .715), (.117, .80))]
        with m.at((0, 0, .835)): shard(m, .046, .205, 'dot-blue', '#ffffff')
        for k, (a, z, s) in enumerate(((20, .79, 1), (200, .875, 1), (110, .74, .8), (290, .92, .8))):            # sparks between stone and fork
            q = math.radians(a); e = V(math.cos(q), math.sin(q), 0); x = V(-math.sin(q), math.cos(q), 0); m.ribbon([V(0, 0, z) + e * .040 * s, V(0, 0, z + .022) + e * .058 * s + x * .012, V(0, 0, z + .006) + e * .066 * s - x * .010, V(0, 0, z + .034) + e * .092 * s], [.010, .008, .007, .002], .0022, 'glow', x, col=lin('#9fe6ff'))
    return m
HEROES['sorcerer'] = dict(name='Ysra Tamlin', face='ysra', body='w', hair=ysra_hair, wears=dict(chest='storm-coat', belt='storm-sash', boots='storm-boots', gloves='storm-gloves', main='fork-staff'), legs='#2b2c48', scale=(.97, .97, .97))

# ================================================================ Osk Varren, the necromancer
GREYH = '#a9a49c'
def osk_hair(F, b):
    m = Form('hair', R.torso); c = ink('hair', GREYH); d = ink('hair', '#6f6a66')
    with headspace(m):
        cap(m, F, [(0, .800), (20, .815), (36, .80), (52, .80), (75, .78), (100, .72), (130, .62), (155, .50), (180, .46)], .011, c, 22, 6, rep=(6, 1), puff=lambda th, s: .006, roots=.9, edge=.05)
        for th, s, w in ((0, .80, .044), (12, .815, .044), (-12, .815, .044), (25, .815, .044), (-25, .815, .044), (39, .80, .042), (-39, .80, .042), (54, .79, .042), (-54, .79, .042), (74, .76, .040), (-74, .76, .040), (100, .70, .038), (-100, .70, .038)):
            P = sweep(F, (th, s), (180 - .10 * th if th > 0 else -180 - .10 * th, .58), 6, (.003, .020), .014); lock(m, P, w, .012, c * (1 + .10 * math.sin(th * 3)), soft=9, root=.9, tip=1.05, sh=lambda q: .30 + .78 * math.sin(math.pi * min(1, .12 + q * .88)) ** .7)
        m.ring((0, .150, 1.800), .024, .010, 'leather', 9, 5, rep=(1, .4), axis=(0, 1, .2), flat=1.6)
        for k, (x, l) in enumerate(((0, 0), (.022, .05), (-.022, .03), (.011, -.05), (-.012, .09))): lock(m, [(x * .4, .135, 1.802), (x * .8, .180, 1.780), (x * 1.3, .196, 1.690), (x * 1.5, .205, 1.56), (x * 1.5, .222, 1.43 + l), (x * 1.0, .228, 1.33 + l)], .038, .020, c * (1.0 + .08 * (k % 3 - 1)), soft=10, up=(0, 1, 0), root=.75, tip=1.2)
    return m
def osk_beard(F, b):
    m = Form('beard', R.rigid('head')); c = ink('hair', '#9a958d')
    with headspace(m):
        beard(m, F, lambda a: .165 + .19 * smooth(a, 22, 62) + .10 * smooth(a, 70, 95), lambda a, q: (.013 if a < 40 else .008) * (1 - .8 * q ** 2), c, 4, 30, 96); moustache(m, F, c * 1.05, .046, .009, .055, out=.004)
        for k, (th, s, L, w) in enumerate(((-26, .07, .040, .030), (26, .07, .040, .030), (-13, .035, .062, .030), (13, .035, .062, .030), (0, .02, .085, .032), (-40, .10, .022, .026), (40, .10, .022, .026), (0, .125, .050, .026))): p = on_head(F, th, s, .008 if k < 7 else .016); lock(m, [p + V(0, .004, .012), p + V(0, -.007, -L * .4), p + V(-p[0] * .25, .006, -L)], w, .012, c * (1.06 if k % 2 else .95), soft=6, up=(0, -1, 0), root=.85)
    return m
BLACK, MOSS, BONE = '#2f2d35', '#4a5332', '#e6d9b8'
@gear('grave-robe', 'chest', CHEST, 'necromancer', name='Gravewalker Robe')
def grave_robe(b):
    m = piece('grave-robe'); k = ink('linen', BLACK); g_ = ink('wool', MOSS); gd = ink('wool', '#333d20')
    bodice(m, b, .010, 'linen', k, rep=(4, 3)); S0 = on_skirt(b, .010, 1.10, .13, (.262, .250), (0, 0), k=8, amp=.24, ph=.1)
    with m.on(R.skirt): cloth(m, S0, 'linen', 32, 6, k, lining=('linen', k * .7), rep=(5, 4), close=True, lrows=2); band(m, S0, .93, .99, 'bonerunes', 32, lift=.003, close=True)
    for sd, (a0, a1) in enumerate(((26, 180), (-180, -26))):                        # the moss coat: two halves that meet at the back
        T = on_trunk(b, .022, 1.05, 1.545, a0, a1)
        with m.on(R.torso): cloth(m, T, 'wool', 8, 7, g_, rep=(2, 2), thick=.006); e = .03 if sd == 0 else .97; line(m, T, [(e, t) for t in np.linspace(0, 1, 10)], .022, 'hem', ink('hem', '#2f3a20'), lift=.002)
    S1 = on_skirt(b, .024, 1.10, .24, (.300, .285), (26, 46), k=7, amp=.30, ph=.6, rag=ragged(3, 28, .055))
    with m.on(R.skirt): cloth(m, S1, 'wool', 28, 6, np.broadcast_to(grad(gd, g_, 7), (7, 29, 3)), lining=('wool', gd), rep=(5, 3), lrows=2); [line(m, S1, [(a, t) for t in np.linspace(.02, .97, 9)], .022, 'hem', ink('hem', '#2f3a20'), lift=.002) for a in (.014, .986)]
    F_ = on_trunk(b, .016, 1.10, 1.53, -26, 26)
    with m.on(R.torso):
        for t in (.36, .56, .76): toggle(m, F_, .5, t, col=ink('bone', BONE), l=.062)
    ts = [-.28, -.18, -.05, .15, .35, .6, .82, 1.0, 1.18, 1.4, 1.65, 1.90, 2.08]; arms(m, b, 'wool', g_, ts, [.010, .014, .020, .020, .018, .017, .018, .021, .026, .036, .050, .066, .080], rep=(2, 3), lining=('wool', gd), cuff=('hem', .09, ink('hem', '#2f3a20')), extra=[0] * 8 + [.006, .016, .034, .056, .074], fold=.035)
    with m.on(R.arm), m.both(R.SWAP): B.sleeve(m, b, [1.3, 1.5, 1.7, 1.95], [.008, .009, .010, .010], 'linen', 10, (1, 1), col=k)
    shouldercape(m, -172, 172, .68, 'rags', ink('rags', '#45413f'), ('rags', ink('rags', '#262322')), na=26, nt=5, off=.024, k=11, amp=.09, rag=ragged(8, 26, .10), rep=(5, 1.5), start=.02)
    shouldercape(m, -168, 168, .42, 'wool', ink('wool', '#3c4528'), ('wool', gd), na=22, nt=3, off=.038, k=9, amp=.06, rag=ragged(5, 22, .06), rep=(4, .8), start=.0)
    collar(m, b, .070, .026, .040, 'wool', ink('wool', '#3c4528'), gd, a0=-140, a1=140, n=14)
    cloak(m, 'rags', ink('rags', '#45413f'), .30, ('rags', ink('rags', '#211f1e')), 15, 7, off=.030, rag=ragged(12, 15, .10), wide=(.150, .33), k=4, amp=.06)
    O = on_shoulders(.050, -14, 14, .42)
    with m.on(R.rigid('chest')), m.at((0, -.150, 1.478), rx(-18)): skull(m, .50)
    return m
@gear('jar-belt', 'belt', (), 'necromancer', name='Belt of Jars')
def jar_belt(b):
    m = piece('jar-belt'); S = belt(m, b, 1.100, .056, .038, 'strap', ink('strap', '#4a3426'), sag=.010); p, M = spot(S, .5, .5, .004)
    with m.on(R.mixed('hips', 'spine', .5)), m.at(p, M): buckle(m, .075, .066, 'bone', ink('bone', BONE), .008)
    H = on_skirt(b, .060, 1.10, .17, (.315, .30), (0, 0), k=9, amp=.0); R_ = np.random.default_rng(2)
    for a, col, l in ((.135, '#8fe06a', .0), (.195, '#d8a24a', .01), (.845, '#7fd0c8', .0)):                       # small jars
        p, M = spot(H, a, .075 + l, .046)
        with m.on(R.skirt), m.at(p, rz(360 * a)):
            with m.edge(40): m.lathe([(-.052, .0), (-.050, .024), (-.040, .030), (.004, .030), (.014, .020), (.022, .020)], 'glass', 9, (1, 1), col=lin(col)); m.lathe([(.016, .023), (.020, .024), (.036, .020), (.038, 0)], 'cork', 8, (1, 1)); m.ball((0, 0, -.022), (.020, .020, .022), 'glow', 6, 4, col=lin(col) * .75); m.tube([(0, .010, .030), (0, .032, .055), (0, .030, .072)], .005, 'leather', 5, (.2, .4), col=ink('leather', '#3a2a20'))
    p, M = spot(H, .775, .16, .050)                                                 # the lantern on the left hip
    with m.on(R.skirt), m.at(p, rz(-82)):
        with m.metal(): m.lathe([(-.100, 0), (-.099, .050), (-.084, .052), (-.080, .040)], 'steel', 6, (1, .4), col=lin('#5e5a62')); m.lathe([(.026, .040), (.030, .054), (.040, .050), (.066, .020), (.074, .010), (.076, 0)], 'steel', 6, (1, .5), col=lin('#5e5a62')); [m.tube([(.043 * math.cos(q), .043 * math.sin(q), -.084), (.043 * math.cos(q), .043 * math.sin(q), .030)], .0045, 'steel', 4, (.2, 1), col=lin('#5e5a62')) for q in np.radians(np.arange(6) * 60)]; m.ring((0, 0, .092), .018, .0045, 'steel', 9, 4, rep=(1, .2), axis=(0, 1, 0), )
        m.ball((0, 0, -.030), (.026, .026, .040), 'dot-green', 7, 6); m.tube([(0, .0, .105), (0, .030, .125), (0, .060, .130)], .006, 'leather', 5, (.2, .4), col=ink('leather', '#3a2a20'))
    for a in (.33, .62):
        p, M = spot(S, a, .9, .012)
        with m.on(R.mixed('hips', 'spine', .3)), m.at(p, rz(360 * a - 180)): pouch(m, .070, .078, .042, 'leather', '#5b4130', '#493224', 'bone')
    return m
@gear('grave-boots', 'boots', BOOTS, 'necromancer', name='Gravewalker Boots')
def grave_boots(b):
    m = piece('grave-boots', R.leg); boots(m, b, .38, 'worn', '#4d4440', cuff=(.05, 'rags', ink('rags', '#55524e'), .010))
    with m.on(R.leg), m.both(R.SWAP): [B.legtube(m, b, [z, z, z + .024, z + .024], [.020, .037, .038, .021], 'bandage', 12, (.4, 1), col=ink('bandage', '#9a927c')) for z in (.155, .20, .245, .29)]
    return m
@gear('grave-gloves', 'gloves', GLOVES, 'necromancer', name='Bone-stitched Wraps')
def grave_gloves(b):
    m = piece('grave-gloves', R.hand); handwear(m, b, 'leather', '#4b443f')
    with m.on(R.arm), m.both(R.SWAP): [B.sleeve(m, b, [t + .09, t + .09, t, t], [.004, .013 + .002 * i, .013 + .002 * i, .004], 'bandage', 10, (1, 1), u=np.linspace(0, .25, 11), col=ink('bandage', '#a79d84')) for i, t in enumerate((2.05, 1.97, 1.89, 1.81))]
    with m.both(R.SWAP), m.on(R.rigid('handL')):
        for a in (-.032, -.011, .011, .032): m.tube([B.hp(.040, a * .8, -.024), B.hp(.070, a, -.027), B.hp(.092, a, -.024)], [.0045, .0065, .0075], 'bone', 5, (.2, .4), col=ink('bone', BONE))
    return m
@gear('bone-sickle', 'main', (), None, False, name='Bone Sickle')
def bone_sickle(b):
    m = piece('bone-sickle')
    with held(m, 'R'):
        m.tube([(0, .004, -.17), (0, -.002, -.06), (0, .003, .06), (0, .010, .15), (0, .004, .24)], [.016, .0165, .0175, .019, .023], 'bone', 8, (1, 2), soft=9, col=ink('bone', '#cdbb92')); grip(m, -.09, .09, .0205, col=ink('leather', '#3a3036')); m.ball((0, .004, -.185), (.027, .027, .024), 'bone', 7, 5, col=ink('bone', BONE)); collarring(m, .105, .0185, .020, 'steel', lin('#6a6670')); collarring(m, .225, .022, .028, 'steel', lin('#6a6670'))
        c = spline([(0, .030, .235, .050), (0, -.005, .345, .068), (0, -.105, .430, .080), (0, -.235, .425, .074), (0, -.335, .325, .050), (0, -.358, .185, .006)], 15); G = []                                           # the blade: a hooked tooth, sharp on the inside
        for i, p in enumerate(c): d = norm(c[min(i + 1, 14), :3] - c[max(i - 1, 0), :3]); n_ = V(0, -d[2], d[1]); n_ = -n_ if n_ @ (V(0, -.13, .24) - p[:3]) < 0 else n_; w = p[3]; q = p[:3]; G.append([q - n_ * w * .55 + V(-.008, 0, 0), q + n_ * w * .05 + V(-.011, 0, 0), q + n_ * w * (.52 + .05 * (i % 2)), q + n_ * w * .05 + V(.011, 0, 0), q - n_ * w * .55 + V(.008, 0, 0)])
        G = np.array(G); C = np.tile(np.array([ink('bone', '#b9a57c'), ink('bone', '#d9caa2'), ink('bone', '#fff6dc') * 1.1, ink('bone', '#d9caa2'), ink('bone', '#b9a57c')]), (15, 1, 1))
        with m.metal(.8), m.edge(30): m.grid(G, 'bone', np.linspace(0, .6, 6), np.linspace(0, 2, 15), close=True, col=C); m.fan(G[0][::-1], 'bone')
        for i in (3, 6, 9): p = c[i]; [m.tube([p[:3] + V(s * .009, 0, 0), p[:3] + V(s * .0155, 0, 0)], [.009, .004], 'glow', 5, (.2, .2), col=lin('#a6f07a')) for s in (-1, 1)]
    return m
@gear('skull-lantern', 'off', (), None, False, name='Skull Lantern')
def skull_lantern(b):
    m = piece('skull-lantern')
    with held(m, 'L'):
        with m.metal(): m.tube([(0, 0, -.06), (0, 0, .065)], .014, 'steel', 7, (.4, 1), col=lin('#6a6670')); m.ball((0, 0, .075), .019, 'steel', 7, 4, col=lin('#7d7984')); [horn(m, [(0, 0, .07), (s * .030, .02, .085), (s * .045, .045, .115)], .010, .005, 'steel', lin('#6a6670'), soft=4, n=5) for s in (-1, 1)]
    with held(m, 'L', UP), m.at((0, -.035, .050)):
        with m.at((0, -.004, .100)): skull(m, .80, eyes='#a6ff7a')
        with m.metal(): m.ring((0, .006, .155), (.064, .074), .0055, 'steel', 12, 4, rep=(2, .2))
        for k in range(5): a = math.radians(k * 72 + 18); e = V(math.cos(a), math.sin(a), 0); m.tube([V(0, .006, .155) + e * .066, V(0, .006, .19) + e * .072, V(0, .006, .222) + e * .060], [.010, .008, .001], 'bone', 5, (.3, .4), soft=4, col=ink('bone', BONE))
    return m
HEROES['necromancer'] = dict(name='Osk Varren', face='osk', body='m', hair=osk_hair, beard=osk_beard, wears=dict(chest='grave-robe', belt='jar-belt', boots='grave-boots', gloves='grave-gloves', main='bone-sickle', off='skull-lantern'), legs='#2c2a30', scale=(.95, 1.03, .95))

import gear_sets, weapons, others
