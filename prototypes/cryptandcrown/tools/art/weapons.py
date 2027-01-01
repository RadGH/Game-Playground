"""Weapons and off-hand things. Built standing up along +Z with the fist at the origin; the cutting side is local -Y."""
import math
import numpy as np
from gear_sets import *
def arm_(id, slot='main', cls=None, two=False, tier=None, clip=None, name=None): return gear(id, slot, (), cls, False, two, tier, clip, name)
STEEL, DARK, GO = lin('#c6ccd8'), lin('#6a6670'), lin('#fff0d0')
def ferrule(m, z, r, mat='steel', col=None):
    with m.metal(): m.lathe([(z - .07, 0), (z - .05, r * .8), (z, r * 1.35), (z + .03, r * 1.35), (z + .045, r * 1.02)], mat, 9, (1, .5), col=col)
def pommel(m, z, r, mat='gold', col=None):
    with m.metal(): m.ball((0, 0, z), (r, r * .8, r), mat, 8, 6, col=col)
def guard(m, z, w, mat='gold', col=None, droop=0., t=.013):
    """A cross guard along Y (the plane of the blade)."""
    with m.metal(): m.tube([(0, -w, z + droop), (0, -w * .5, z + droop * .2), (0, 0, z), (0, w * .5, z + droop * .2), (0, w, z + droop)], [t * 1.25, t * .8, t * 1.2, t * .8, t * 1.25], mat, 7, (.5, 1), col=col)

# ---------------------------------------------------------------- staffs
@arm_('antler-staff', two=True, name='Antler Staff')
def s1(b):
    m = piece('antler-staff'); w = ink('wood', '#7a5636'); an = ink('bone', '#cdb48a')
    with held(m, 'R'):
        pole(m, -.86, .60, .021, col=w, knots=1.4, bend=.006); grip(m, -.10, .10, .024, col=ink('leather', '#4c5a2c')); grip(m, .40, .50, .023, col=ink('leather', '#4c5a2c')); ferrule(m, -.84, .020, 'copper')
        m.tube([(0, 0, .56), (0, .004, .66), (0, -.004, .74)], [.024, .036, .026], 'wood', 9, (1, 1), soft=6, col=w)
        for s in (-1, 1):
            horn(m, [(s * .010, 0, .68), (s * .085, .010, .745), (s * .150, .0, .860), (s * .140, -.02, 1.0)], .021, .005, 'bone', an, soft=10); horn(m, [(s * .070, .008, .735), (s * .075, -.035, .815), (s * .060, -.050, .90)], .013, .003, 'bone', an, soft=6, n=6); horn(m, [(s * .135, .005, .82), (s * .195, .02, .87), (s * .222, .02, .95)], .012, .003, 'bone', an, soft=6, n=6)
        with m.at((0, 0, .80)): shard(m, .030, .120, 'dot-green', '#ffffff')
        for i in range(7): a = i * 2.4; z = .50 + .035 * i; e = V(math.cos(a), math.sin(a), 0); m.tube([e * .026 + V(0, 0, z), e * .052 + V(0, 0, z + .020), e * .085 + V(0, 0, z + .012)], [(.004, .003), (.020, .003), (.001, .001)], 'leafwork', 5, (.4, .6), soft=4, col=ink('leafwork', '#7fa044'), up=(0, 0, 1))
        for i, (x, l) in enumerate(((.030, .14), (-.028, .18))): m.tube([(x, -.018, .40), (x * 1.3, -.024, .40 - l)], .003, 'leather', 4, col=ink('leather', '#3a2a20')); m.tube([(x * 1.3, -.024, .405 - l), (x * 1.4, -.026, .36 - l), (x * 1.4, -.026, .29 - l)], [(.004, .003), (.016, .003), (.001, .001)], 'feather', 5, (.5, 1), soft=5, col=ink('feather', '#c9733f' if i else '#e6dcc4'))
    return m
@arm_('oak-branch', two=True, tier=1, name='Oak Branch')
def s1a(b):
    m = piece('oak-branch'); w = ink('wood', '#6b4a2c')
    with held(m, 'R'):
        pole(m, -.84, .56, .0225, col=w, knots=2.2, bend=.014); grip(m, -.11, .11, .0245, col=ink('leather', '#5b4a30'))
        horn(m, [(.004, 0, .54), (-.030, .006, .66), (-.085, .004, .76), (-.070, -.01, .88), (-.005, -.02, .93), (.045, -.015, .87)], .027, .007, 'wood', w, soft=14, n=8, rep=(1, 2)); horn(m, [(.006, 0, .52), (.060, -.008, .62), (.085, -.02, .74), (.130, -.018, .82)], .020, .005, 'wood', w, soft=10, rep=(1, 2)); horn(m, [(-.060, .004, .72), (-.130, .012, .77), (-.160, .016, .85)], .012, .003, 'wood', w, soft=7, n=6)
        for i, (x, y, z, a) in enumerate(((.130, -.018, .82, .4), (.088, -.02, .74, -.5), (-.160, .016, .85, 2.4), (-.075, -.01, .88, 2.0), (.045, -.015, .87, -.9), (-.100, .004, .76, 3.4), (.030, .0, .58, .2))):
            d = V(math.cos(a), .25 * (-1) ** i, math.sin(a) * .6 + .35); p = V(x, y, z); m.tube([p, p + d * .035, p + d * .085], [(.004, .003), (.024, .003), (.001, .001)], 'leafwork', 5, (.4, .6), soft=4, col=ink('leafwork', ('#7fa044', '#98b04a', '#c08a34')[i % 3]), up=(0, 1, .2))
        for z in (.30, .36): m.ring((0, 0, z), .027, .006, 'strap', 9, 5, rep=(2, .2))
    return m
@arm_('heart-staff', two=True, tier=5, name='Heartwood Staff')
def s1b(b):
    m = piece('heart-staff'); w = ink('wood', '#4a2f20'); an = ink('bone', '#e2cfa4')
    with held(m, 'R'):
        pole(m, -.86, .50, .0215, col=w, knots=1.2, bend=.005); grip(m, -.12, .12, .0245, col=ink('leather', '#3f5a2c')); ferrule(m, -.84, .020, 'gold')
        for z in (.34, .48):
            with m.metal(): m.ring((0, 0, z), .027, .008, 'gold', 12, 5, rep=(1, .2))
        for k in (0, 2.094, 4.189):   # three stems that hold the burning heart
            c, s = math.cos(k), math.sin(k); horn(m, [(c * .012, s * .012, .46), (c * .060, s * .060, .58), (c * .074, s * .074, .70), (c * .040, s * .040, .82), (c * .012, s * .012, .90)], .019, .006, 'wood', w, soft=12, n=7, rep=(1, 2))
        m.ball((0, 0, .68), (.044, .044, .058), 'dot-green', 12, 9, rep=(1, 1))
        for z, r in ((.56, .018), (.60, .011)): m.ribbon([(.0, -r - .012, z), (.008, -r - .020, z + .05), (.0, -r - .034, z + .10)], .007, .002, 'glow', (0, -1, 0), col=lin('#9cff5a'))
        for s in (-1, 1):
            horn(m, [(s * .030, 0, .84), (s * .120, .012, .88), (s * .200, .0, .99), (s * .205, -.03, 1.14), (s * .165, -.04, 1.23)], .023, .004, 'bone', an, soft=12); horn(m, [(s * .100, .010, .87), (s * .098, -.04, .97), (s * .075, -.06, 1.07)], .014, .003, 'bone', an, soft=7, n=6); horn(m, [(s * .185, .003, .96), (s * .255, .02, 1.01), (s * .285, .02, 1.11)], .014, .003, 'bone', an, soft=7, n=6); horn(m, [(s * .206, -.02, 1.09), (s * .255, -.02, 1.15), (s * .262, -.03, 1.23)], .010, .003, 'bone', an, soft=6, n=6)
        for i in range(8): a = i * 2.4; z = .44 + .022 * i; e = V(math.cos(a), math.sin(a), 0); m.tube([e * .030 + V(0, 0, z), e * .060 + V(0, 0, z + .022), e * .095 + V(0, 0, z + .010)], [(.004, .003), (.022, .003), (.001, .001)], 'leafwork', 5, (.4, .6), soft=4, col=ink('leafwork', '#8fb84a' if i % 3 else '#d8a040'), up=(0, 0, 1))
    return m
@arm_('dawnhold-staff', two=True, tier=5, name='Sceptre-staff of Dawnhold')
def s2(b):
    m = piece('dawnhold-staff')
    with held(m, 'R'):
        pole(m, -.84, .60, .018, 'wood', ink('wood', '#33264a')); grip(m, -.11, .11, .0215, col=ink('leather', '#6b2230')); ferrule(m, -.82, .019, 'gold')
        with m.metal(): [collarring(m, z, .020, .026, 'gold') for z in (-.13, .13, .30, .46)]; m.lathe([(.54, .018), (.56, .034), (.59, .028), (.63, .044), (.66, .030), (.68, 0)], 'gold', 10, (1, .6)); m.ring((0, 0, .83), (.150, .150), .0135, 'gold', 24, 6, rep=(4, .4), axis=(0, 1, 0))
        for k in range(8):
            a = math.radians(45 * k + 90); e = V(math.cos(a), 0, math.sin(a))
            if k != 6:
                with m.metal(), m.edge(25): m.tube([V(0, 0, .83) + e * .150, V(0, 0, .83) + e * .185, V(0, 0, .83) + e * (.262 if k % 2 == 0 else .222)], [(.020, .010), (.014, .009), (.001, .001)], 'gold', 4, (.3, .5), up=(0, 1, 0))
        with m.metal(): [horn(m, [(s * .012, 0, .665), (s * .034, 0, .72), (s * .030, 0, .775)], .011, .004, 'gold', soft=6, n=6) for s in (-1, 1)]; horn(m, [(0, 0, .975), (0, 0, .93), (0, 0, .895)], .010, .003, 'gold', n=6)
        m.ball((0, 0, .832), .064, 'dot-warm', 12, 8, rep=(1, 1))
    return m
@arm_('ironshod-staff', two=True, name='Ironshod Quarterstaff')
def s3(b):
    m = piece('ironshod-staff')
    with held(m, 'R'):
        pole(m, -.88, .88, .0205, col=ink('wood', '#8a6238'), knots=.5); grip(m, -.13, .13, .0235, 'strap', ink('leather', '#8a5a20')); grip(m, .34, .46, .0225, col=ink('leather', '#8a5a20')); grip(m, -.46, -.34, .0225, col=ink('leather', '#8a5a20'))
        for s in (-1, 1):
            with m.metal(): m.tube([(0, 0, s * .76), (0, 0, s * .78), (0, 0, s * .92), (0, 0, s * .945)], [.0245, .029, .029, .018], 'steel', 9, (1, 1), col=lin('#8f95a3')); [m.ring((0, 0, s * z), .027, .0055, 'copper', 10, 4, rep=(1, .2)) for z in (.775, .85, .915)]
    return m
@arm_('walking-pole', two=True, tier=1, name='Walking Pole')
def s4(b):
    m = piece('walking-pole')
    with held(m, 'R'):
        pole(m, -.84, .86, .0195, col=ink('wood', '#a07c50'), knots=1.5, bend=.010); grip(m, -.12, .12, .0225, 'strap', ink('leather', '#6a4a34'))
        for z in (-.78, .66, .76): m.tube([(0, 0, z), (0, 0, z + .055)], .0225, 'strap', 9, (1, .6), col=ink('leather', '#c8b48c'))
        m.tube([(.020, 0, .70), (.040, -.014, .62), (.036, -.016, .50)], [(.012, .003), (.016, .003), (.004, .002)], 'strap', 5, (.4, .8), soft=5, col=ink('leather', '#b0482c'))
    return m
@arm_('peak-staff', two=True, tier=5, name='Staff of the Nine Winds')
def s5(b):
    m = piece('peak-staff')
    with held(m, 'R'):
        pole(m, -.86, .86, .0200, col=ink('wood', '#4a2030'), knots=.2); grip(m, -.14, .14, .0232, 'strap', ink('leather', '#d8a040'))
        for s in (-1, 1):
            with m.metal():
                m.tube([(0, 0, s * .60), (0, 0, s * .64), (0, 0, s * .90), (0, 0, s * .93), (0, 0, s * .955)], [.0235, .030, .027, .036, .014], 'gold', 10, (1, 1.4)); [m.ring((0, 0, s * z), .031, .0065, 'gold', 12, 5, rep=(1, .2)) for z in (.645, .77, .895)]
                [horn(m, [(q * .022, 0, s * .90), (q * .062, 0, s * .915), (q * .078, 0, s * .975), (q * .046, 0, s * 1.03)], .012, .003, 'gold', soft=8, n=7) for q in (-1, 1)]
            m.ball((0, 0, s * .985), .033, 'dot-warm', 10, 7, rep=(1, 1))
            for q in (-1, 1): m.ribbon([(q * .0305, 0, s * .67), (q * .0300, .010, s * .705), (q * .0295, -.006, s * .745)], .008, .002, 'glow', (q, 0, 0), col=lin('#ffc46a'))
    return m
# ---------------------------------------------------------------- wands
@arm_('twig-wand', tier=1, name='Hedge Wand')
def n1(b):
    m = piece('twig-wand')
    with held(m, 'R'):
        m.tube([(0, 0, -.09), (.004, .004, .0), (-.004, -.006, .12), (.008, .004, .24), (-.006, -.010, .35)], [.015, .0155, .014, .011, .007], 'wood', 7, (1, 3), soft=12, col=ink('wood', '#7a5636')); grip(m, -.06, .06, .019); m.tube([(.002, 0, .20), (.030, -.012, .26), (.028, -.016, .32)], [.007, .005, .002], 'wood', 5, (.3, 1), soft=5, col=ink('wood', '#7a5636'))
        for k in (0, 2.1, 4.2): m.tube([(0, 0, .31), (.020 * math.cos(k), .020 * math.sin(k) - .006, .345), (.010 * math.cos(k), .010 * math.sin(k) - .012, .395)], [.006, .005, .002], 'wood', 5, (.3, .6), soft=5, col=ink('wood', '#7a5636'))
        with m.at((-.004, -.011, .362)): shard(m, .017, .060, 'dot-green', '#ffffff')
    return m
@arm_('bone-wand', tier=3, name='Whisperbone Wand')
def n2(b):
    m = piece('bone-wand')
    with held(m, 'R'):
        m.tube([(0, 0, -.10), (0, 0, -.02), (0, 0, .10), (0, -.004, .25)], [.018, .014, .013, .017], 'bone', 8, (1, 2), soft=10, col=ink('bone', '#d3c199')); grip(m, -.06, .07, .0185, col=ink('leather', '#3a2b44')); collarring(m, .085, .018, .022, 'steel', DARK); collarring(m, .235, .021, .018, 'steel', DARK)
        with m.at((0, -.004, .305)): skull(m, .44, eyes='#c58cff')
        for s in (-1, 1): horn(m, [(s * .030, .010, .335), (s * .060, .016, .360), (s * .056, .010, .410)], .010, .003, 'bone', ink('bone', '#8f7d5c'), soft=6, n=6)
    return m
@arm_('star-wand', tier=5, name='Wand of the First Star')
def n3(b):
    m = piece('star-wand')
    with held(m, 'R'):
        m.tube([(0, 0, -.11), (0, 0, .24)], [.013, .0105], 'wood', 8, (1, 2), col=ink('wood', '#33264a')); grip(m, -.07, .07, .0185, col=ink('leather', '#28306e')); pommel(m, -.118, .020)
        with m.metal():
            collarring(m, .082, .017, .020); collarring(m, .225, .0135, .018); m.lathe([(.235, .011), (.255, .022), (.275, .012), (.28, 0)], 'gold', 8)
            for k in range(8): a = math.radians(45 * k + 90); e = V(math.cos(a), 0, math.sin(a)); m.tube([V(0, 0, .345) + e * .022, V(0, 0, .345) + e * (.092 if k % 2 == 0 else .060)], [(.015, .009), (.001, .001)], 'gold', 4, (.2, .4), up=(0, 1, 0))
        m.ball((0, 0, .345), .032, 'dot-blue', 9, 6)
    return m
# ---------------------------------------------------------------- sickles and daggers
def hook(m, pts, mat, back, edge, n=15, t=.011):
    """A hooked blade: pts = (x, y, z, width); sharp on the inside."""
    c = spline(pts, n); mid = c[:, :3].mean(0); G = []
    for i, p in enumerate(c): d = norm(c[min(i + 1, n - 1), :3] - c[max(i - 1, 0), :3]); k = V(0, -d[2], d[1]); k = -k if k @ (mid - p[:3]) < 0 else k; w, q = p[3], p[:3]; tt = t * min(1, w / .03); G.append([q - k * w * .5 + V(-tt * .7, 0, 0), q + k * w * .05 + V(-tt, 0, 0), q + k * w * .55, q + k * w * .05 + V(tt, 0, 0), q - k * w * .5 + V(tt * .7, 0, 0)])
    with m.metal(), m.edge(28): m.grid(np.array(G), mat, np.linspace(0, .5, 6), np.linspace(0, 1.6, n), close=True, col=np.tile(np.array([back, back * 1.05, edge, back * 1.05, back]), (n, 1, 1))); m.fan(G[0][::-1], mat, col=back)
@arm_('iron-sickle', tier=2, name='Iron Sickle')
def k1(b):
    m = piece('iron-sickle')
    with held(m, 'R'):
        m.tube([(0, 0, -.13), (0, 0, .17)], [.019, .017], 'wood', 8, (1, 2), col=ink('wood', '#7a5636')); grip(m, -.09, .08, .0215); pommel(m, -.135, .024, 'copper'); collarring(m, .155, .019, .034, 'copper'); hook(m, [(0, 0, .17, .030), (0, .022, .245, .040), (0, -.015, .345, .050), (0, -.125, .385, .050), (0, -.225, .320, .038), (0, -.262, .225, .006)], 'steel', lin('#8f95a3'), lin('#eef2f8'))
    return m
def dagger(m, side, L=.30, curve=.05, mat='steel', col=None, edge=None, hilt='gold', wrap='#5a2740', stone=None, w=.052, dark=None):
    with held(m, side):
        grip(m, -.075, .065, .0185, col=ink('leather', wrap)); pommel(m, -.090, .022, hilt); guard(m, .075, .052, hilt, droop=.016, t=.010)
        with m.at((0, 0, 0), rz(-90)): blade(m, .08, L, w, .013, mat, col, edge, tip=.32, curve=curve)
        if stone:
            for s in (-1, 1):
                with m.at((s * .011, 0, .076), ry(90 * s)): gem(m, .012, stone, setting=None, n=6)
@arm_('curved-dagger', name='Plum Fang')
def k2(b): m = piece('curved-dagger'); dagger(m, 'R', .31, .075, col=STEEL, stone='#c94a8a'); return m
@arm_('curved-dagger-off', 'off', name='Plum Fang, left')
def k3(b): m = piece('curved-dagger-off'); dagger(m, 'L', .31, .075, col=STEEL, stone='#c94a8a'); return m
def thin(m, side):
    dagger(m, side, .24, .012, col=lin('#b9bfca'), edge=lin('#eef2f8'), hilt='iron' if 'iron' in lay()['cells'] else 'steel', wrap='#6a4a34', w=.036)
@arm_('thin-knife', tier=1, name='Thin Knife')
def k5(b): m = piece('thin-knife'); thin(m, 'R'); return m
@arm_('thin-knife-off', 'off', tier=1, name='Thin Knife, left')
def k6(b): m = piece('thin-knife-off'); thin(m, 'L'); return m
def nightd(m, side):
    dagger(m, side, .40, .045, col=lin('#3a3650'), edge=lin('#b9a8ff'), wrap='#241a38', stone='#8a5aff', w=.060)
    with held(m, side):
        with m.metal(): [horn(m, [(0, s * .012, .082), (0, s * .060, .078), (0, s * .092, .112), (0, s * .078, .160)], .013, .003, 'gold', soft=8, n=7) for s in (-1, 1)]
        [m.ribbon([(s * .0080, 0, z), (s * .0080, .007 * (-1) ** i, z + .020), (s * .0075, 0, z + .040)], .006, .002, 'glow', (s, 0, 0), col=lin('#a884ff')) for s in (-1, 1) for i, z in enumerate((.15, .21, .27, .33))]
@arm_('night-dagger', tier=5, name='Night Dagger')
def k7(b): m = piece('night-dagger'); nightd(m, 'R'); return m
@arm_('night-dagger-off', 'off', tier=5, name='Night Dagger, left')
def k8(b): m = piece('night-dagger-off'); nightd(m, 'L'); return m
@arm_('ritual-dagger', name='Cassian’s Ritual Blade')
def k4(b):
    m = piece('ritual-dagger'); dagger(m, 'R', .36, 0, col=lin('#5a5264'), edge=lin('#ff9a8a'), wrap='#2a1a22', stone='#ff4a3a', w=.060)
    with held(m, 'R'): [m.ribbon([(s * .0085, 0, z), (s * .0085, .008 * (-1) ** i, z + .018), (s * .0080, 0, z + .036)], .007, .002, 'glow', (s, 0, 0), col=lin('#ff5a40')) for s in (-1, 1) for i, z in enumerate((.13, .18, .23, .28))]
    return m
@arm_('rite-knife', tier=1, name='Rite Knife')
def k9(b):
    m = piece('rite-knife'); dagger(m, 'R', .27, .030, col=lin('#3d3a44'), edge=lin('#b9b3bf'), hilt='copper', wrap='#3a1c22', w=.046)
    with held(m, 'R'):
        for s in (-1, 1): m.ribbon([(s * .0078, 0, .11), (s * .0078, .006, .15), (s * .0076, -.005, .19), (s * .0070, 0, .23)], .005, .002, 'flat', (s, 0, 0), col=lin('#a02030'))
        for i in range(3): m.ribbon([(.014, 0, -.085), (.030 + .006 * i, .012 * (i - 1), -.13), (.026, .020 * (i - 1), -.19 - .02 * i)], .010, .002, 'rags' if 'rags' in lay()['cells'] else 'leather', (1, 0, 0), col=lin('#7d1f2c') * (.8 + .2 * i))
    return m
@arm_('pact-blade', tier=5, name='Blade of the Ninth Clause')
def k10(b):
    m = piece('pact-blade'); dagger(m, 'R', .46, .030, col=lin('#2c2430'), edge=lin('#ff6a50'), wrap='#1c1018', stone='#ff3a2a', w=.074)
    with held(m, 'R'):
        with m.metal():
            for s in (-1, 1): horn(m, [(0, s * .014, .080), (0, s * .070, .070), (0, s * .115, .100), (0, s * .118, .160), (0, s * .092, .195)], .017, .003, 'gold', soft=10, n=8); horn(m, [(0, s * .034, .150), (0, s * .066, .175), (0, s * .070, .215)], .010, .002, 'steel', soft=6, n=6)
            m.ball((0, 0, -.098), (.026, .030, .026), 'bone', 9, 6)
        for s in (-1, 1): m.ball((s * .020, -.010, -.100), (.007, .008, .008), 'glow', 6, 4, col=lin('#ff5a30')); [m.ribbon([(s * .0095, 0, z), (s * .0095, .010 * (-1) ** i, z + .024), (s * .0088, 0, z + .048)], .009, .002, 'glow', (s, 0, 0), col=lin('#ff4a2a')) for i, z in enumerate((.14, .20, .26, .32, .38))]
    return m
# ---------------------------------------------------------------- swords
@arm_('knight-sword', tier=2, name='Oathkeeper Sword')
def d1(b):
    m = piece('knight-sword')
    with held(m, 'R'):
        grip(m, -.095, .075, .0185, col=ink('leather', '#5a2a22')); pommel(m, -.118, .030, 'copper'); guard(m, .088, .105, 'copper', droop=.012)
        with m.at((0, 0, 0), rz(-90)): blade(m, .095, .72, .066, .016, col=STEEL, tip=.14)
    return m
@arm_('moon-sword', tier=5, name='Moonwake')
def d2(b):
    m = piece('moon-sword')
    with held(m, 'R'):
        grip(m, -.095, .075, .0185, col=ink('leather', '#28306e')); pommel(m, -.118, .028, 'gold')
        with m.metal(): [horn(m, [(0, s * .010, .085), (0, s * .060, .080), (0, s * .105, .105), (0, s * .112, .160)], .017, .003, 'gold', soft=8, n=7) for s in (-1, 1)]; m.ball((0, 0, .088), (.022, .026, .022), 'gold', 8, 5)
        for s in (-1, 1):
            with m.at((s * .017, 0, .088), ry(90 * s)): gem(m, .014, '#8fe0ff', 'dot-blue', None, n=8)
        with m.at((0, 0, 0), rz(-90)): blade(m, .100, .78, .070, .018, col=lin('#b4c6ee'), edge=lin('#f2f8ff'), tip=.20, waist=.22, wide=.1)
        for s in (-1, 1): m.ribbon([(s * .0085, 0, z) for z in (.13, .3, .5, .66)], [.012, .012, .010, .004], .0025, 'glow', (s, 0, 0), col=lin('#7fc4ff'))
    return m
# ---------------------------------------------------------------- maces, hammer, axes
@arm_('flanged-mace', tier=3, name='Gatewarden Mace')
def a1(b):
    m = piece('flanged-mace')
    with held(m, 'R'):
        m.tube([(0, 0, -.16), (0, 0, .36)], [.0165, .0165], 'steel', 8, (1, 3), col=lin('#8f95a3')); grip(m, -.10, .09, .0215); pommel(m, -.168, .028, 'copper'); collarring(m, .11, .018, .024, 'copper'); collarring(m, .27, .019, .026, 'copper')
        with m.metal(), m.edge(25):
            m.lathe([(.30, .020), (.33, .036), (.44, .036), (.47, .022), (.52, .012), (.545, 0)], 'steel', 8, (1, 1), col=STEEL)
            for k in range(6):
                with m.at((0, 0, .385), rz(60 * k)): m.plate([(.028, -.085), (.060, -.060), (.092, .004), (.066, .062), (.028, .082)], .013, 'steel', rep=.6, bev=.25, col=STEEL)
    return m
@arm_('old-club', tier=1, name='Old Club')
def a0(b):
    m = piece('old-club')
    with held(m, 'R'):
        m.tube([(0, 0, -.17), (0, .003, .10), (0, -.003, .30), (0, 0, .50)], [.019, .021, .034, .046], 'wood', 9, (1, 3), soft=8, col=ink('wood', '#7a5636')); grip(m, -.12, .09, .0235, col=ink('leather', '#4f3a28')); [collarring(m, z, r, .030, 'steel') for z, r in ((.29, .035), (.44, .043))]
        with m.metal(), m.edge(25):
            m.lathe([(.495, .048), (.515, .040), (.530, 0)], 'steel', 9, (1, 1), col=DARK)
            for k in range(8):
                with m.at((0, 0, .365), rz(45 * k)): m.tube([(.034, 0, 0), (.054, 0, 0), (.074, 0, .004)], [.011, .009, .002], 'steel', 5, (.3, .5), col=DARK)
    return m
@arm_('sun-mace', name='Edda’s Sun Mace')
def a2(b):
    m = piece('sun-mace')
    with held(m, 'R'):
        m.tube([(0, 0, -.16), (0, 0, .36)], .0165, 'steel', 8, (1, 3), col=STEEL); grip(m, -.10, .09, .0215, col=ink('leather', '#2f4f8a')); pommel(m, -.168, .028); [collarring(m, z, .018, .024) for z in (.11, .30)]
        with m.metal(), m.edge(25):
            with m.at((0, 0, .44), rz(90) @ rx(90)): m.lathe([(-.040, 0), (-.036, .050), (-.018, .078), (.018, .078), (.036, .050), (.040, 0)], 'gold', 14, (2, 1))
            for k in range(10):
                a = math.radians(36 * k + 90); e = V(0, math.cos(a), math.sin(a))
                if k != 5: m.tube([V(0, 0, .44) + e * .070, V(0, 0, .44) + e * .095, V(0, 0, .44) + e * (.152 if k % 2 == 0 else .122)], [(.021, .022), (.016, .016), (.002, .002)], 'gold', 4, (.3, .5), up=(1, 0, 0))
        for s in (-1, 1):
            with m.at((s * .041, 0, .44), ry(90 * s)): m.lathe([(-.008, .046), (.003, .044), (.003, .0)], 'dot-warm', 12, (1, 1))
    return m
@arm_('wrench-hammer', name='Petra’s Persuader')
def a3(b):
    m = piece('wrench-hammer'); ir = lin('#8f95a3')
    with held(m, 'R'):
        m.tube([(0, 0, -.24), (0, 0, .40)], .018, 'wood', 8, (1, 4), col=ink('wood', '#7a5636')); grip(m, -.12, .10, .0235, col=ink('leather', '#4a2f20')); ferrule(m, -.21, .020, 'copper'); collarring(m, .34, .021, .05, 'copper')
        with m.metal(), m.edge(30):
            m.box((.075, .115, .095), 'steel', (0, 0, .44), bevel=.25, col=ir); m.box((.088, .080, .108), 'steel', (0, -.100, .44), bevel=.3, col=ir * 1.1); m.box((.100, .022, .120), 'copper', (0, -.062, .44), bevel=.3); m.box((.100, .016, .120), 'copper', (0, -.146, .44), bevel=.3)
            with m.at((0, .055, .44), rz(90)): m.plate([(0, -.030), (.055, -.055), (.130, -.060), (.136, -.022), (.072, -.014), (.060, .010), (.072, .034), (.136, .044), (.128, .084), (.050, .074), (0, .034)], .044, 'steel', rep=.8, bev=.10, col=ir)
        for z in (.415, .465): m.at((0, 0, 0)); m.ball((.040, 0, z), .008, 'copper', 6, 4); m.ball((-.040, 0, z), .008, 'copper', 6, 4)
    return m
@arm_('shop-hammer', tier=1, name='Workshop Hammer')
def a4(b):
    m = piece('shop-hammer'); ir = lin('#8a8782')
    with held(m, 'R'):
        m.tube([(0, .003, -.20), (0, -.003, .05), (0, 0, .37)], [.019, .017, .019], 'wood', 8, (1, 3), soft=6, col=ink('wood', '#86603a')); grip(m, -.12, .06, .0225, col=ink('leather', '#5b4130')); collarring(m, .30, .020, .025, 'steel')
        with m.metal(), m.edge(30):
            m.box((.060, .100, .074), 'steel', (0, 0, .40), bevel=.25, col=ir); m.tube([(0, -.045, .40), (0, -.072, .40), (0, -.080, .40), (0, -.118, .40), (0, -.126, .40)], [.026, .024, .041, .043, .036], 'steel', 10, (1, .8), col=ir * 1.15); m.tube([(0, .045, .40), (0, .100, .402), (0, .150, .385)], [(.030, .030), (.032, .020), (.034, .004)], 'steel', 6, (.6, 1), col=ir, up=(1, 0, 0)); m.ball((0, 0, .440), (.015, .018, .010), 'wood', 6, 4, col=ink('wood', '#a87d4e'))
    return m
@arm_('steam-hammer', tier=5, name='The Steam Hammer')
def a5(b):
    m = piece('steam-hammer'); ir = lin('#5f6675'); br = ink('gold', '#c79a50')
    with held(m, 'R'):
        m.tube([(0, 0, -.25), (0, 0, .36)], .0175, 'steel', 8, (1, 4), col=ir); grip(m, -.12, .10, .0235, col=ink('leather', '#6d2a22')); pommel(m, -.262, .030); [collarring(m, z, .020, .030, 'gold') for z in (.125, .28)]
        m.tube([(0, .030, .10), (0, .050, .18), (0, .046, .30), (0, .075, .375)], .010, 'copper', 6, (.5, 3), soft=9)
        with m.metal(), m.edge(30):
            m.tube([(0, .125, .46), (0, .115, .46), (0, -.060, .46), (0, -.072, .46)], [.050, .066, .066, .052], 'gold', 12, (3, 1.5), col=br); [m.tube([(0, y - .012, .46), (0, y + .012, .46)], .073, 'steel', 12, (3, .2), col=ir) for y in (.085, .010, -.050)]
            m.tube([(0, -.070, .46), (0, -.105, .46)], .030, 'steel', 9, (1, .4), col=STEEL); m.box((.135, .070, .135), 'steel', (0, -.140, .46), bevel=.3, col=ir * 1.1); m.box((.145, .018, .145), 'gold', (0, -.170, .46), bevel=.3, col=br); m.box((.120, .018, .120), 'steel', (0, -.184, .46), bevel=.3, col=STEEL)
            m.lathe([(.515, .024), (.560, .021), (.566, .034), (.584, .034), (.585, .018)], 'copper', 9, (1, 1)); m.tube([(0, .125, .46), (0, .165, .46), (0, .200, .46)], [.040, .030, .004], 'gold', 9, (1, 1), col=br)
        for s in (-1, 1):
            for y in (.050, -.022): m.ribbon([(s * .0675, y - .018, .46), (s * .0685, y, .46), (s * .0675, y + .018, .46)], .034, .003, 'glow', (s, 0, 0), col=lin('#ff8a2a'))
    return m
def axe(m, side, k=1., big=True, metal=None, trim='copper', wrap='#5a3524'):
    st = STEEL if metal is None else metal
    with held(m, side):
        m.tube([(0, .004, -.26 * k), (0, -.004, 0), (0, .006, .30 * k), (0, 0, .50 * k)], [.020, .018, .018, .020], 'wood', 8, (1, 3), soft=8, col=ink('wood', '#6b4a30')); grip(m, -.10, .10, .0225, col=ink('leather', wrap)); ferrule(m, -.23 * k, .021, 'steel', DARK); collarring(m, .30 * k, .020, .024, trim); collarring(m, .475 * k, .022, .026, trim)
        o = [(-.018, -.050), (.030, -.040), (.090, -.085), (.150, -.150), (.186, -.085), (.198, 0), (.186, .085), (.150, .140), (.090, .070), (.030, .045), (-.018, .050), (-.060, .030), (-.098, .004), (-.060, -.030)]
        with m.metal(), m.edge(25), m.at((0, 0, .39 * k), rz(-90)):
            O = np.array(o) * k; n = len(O); c = np.array([0, 0.]); ed = np.array([x > .14 * k for x, _ in O])
            for sd in (-1, 1):
                P = [V(x, sd * (.004 if e else .016), z) for (x, z), e in zip(O, ed)]; I = [V(x * (.72 if e else .9), sd * .020, z * (.80 if e else .8)) for (x, z), e in zip(O, ed)]; G = np.array([P, I]); G = np.concatenate([G, G[:, :1]], 1); C = np.array([[st * (1.25 if e else .9) for e in ed] + [st * .9], [st * .78] * (n + 1)]); m.grid(G, 'steel', np.linspace(0, 1.5, n + 1), [0, .3], col=C, flip=sd > 0); m.fan(I if sd < 0 else I[::-1], 'steel', col=st * .82)
            m.grid(np.array([[V(x, .004 if e else .016, z) for (x, z), e in zip(O, ed)] + [V(O[0][0], .016, O[0][1])], [V(x, -.004 if e else -.016, z) for (x, z), e in zip(O, ed)] + [V(O[0][0], -.016, O[0][1])]]), 'steel', np.linspace(0, 2, n + 1), [0, .05], col=st, flip=True)
@arm_('war-axe', name='Hale’s Axe')
def x1(b): m = piece('war-axe'); axe(m, 'R'); return m
@arm_('war-axe-off', 'off', name='Hale’s Other Axe')
def x2(b): m = piece('war-axe-off'); axe(m, 'L'); return m
def lesser(m, side): axe(m, side, .80, metal=lin('#9a9791'), trim='steel', wrap='#6b5138')
def crowned(m, side):
    axe(m, side, 1.10, metal=lin('#5a5f78'), trim='gold', wrap='#6d1f26')
    with held(m, side), m.metal():
        m.ball((0, 0, .429), (.030, .030, .030), 'gold', 8, 6)
        for k in range(5):
            a = (k - 2) * .42; m.tube([V(0, math.sin(a) * .020, .548), V(0, math.sin(a) * .050, .575), V(0, math.sin(a) * .062, .640 - abs(k - 2) * .016)], [(.013, .013), (.009, .009), (.002, .002)], 'gold', 5, (.3, .5))
@arm_('hand-axe', tier=1, name='Hand Axe')
def x3(b): m = piece('hand-axe'); lesser(m, 'R'); return m
@arm_('hand-axe-off', 'off', tier=1, name='Hatchet')
def x4(b): m = piece('hand-axe-off'); lesser(m, 'L'); return m
@arm_('crown-axe', tier=5, name='Royal Axe')
def x5(b): m = piece('crown-axe'); crowned(m, 'R'); return m
@arm_('crown-axe-off', 'off', tier=5, name='Second Royal Axe')
def x6(b): m = piece('crown-axe-off'); crowned(m, 'L'); return m
# ---------------------------------------------------------------- the bow (left hand; the arrow sits in the right and only shows in `shoot`)
@arm_('longbow', two=True, clip='shoot', name='Ashdown Longbow')
def bow(b):
    m = piece('longbow'); w = ink('wood', '#8a5a34')
    with held(m, 'L'):
        pts = [(0, .150, -.74), (0, .060, -.62), (0, -.035, -.40), (0, -.030, -.14), (0, 0, 0), (0, -.030, .14), (0, -.035, .40), (0, .060, .62), (0, .150, .74)]; m.tube(pts, [(.008, .006), (.014, .011), (.019, .014), (.021, .018), (.019, .020), (.021, .018), (.019, .014), (.014, .011), (.008, .006)], 'wood', 7, (1, 6), soft=21, col=w, up=(1, 0, 0)); grip(m, -.075, .075, .0235, col=ink('leather', '#8f3f25'))
        for s in (-1, 1): m.tube([(0, .150, s * .735), (0, .178, s * .772), (0, .165, s * .80)], [.010, .008, .003], 'bone', 6, (.3, .5), soft=5, col=ink('bone', BONE)); [collarring(m, s * z, .021, .012, 'copper') for z in (.10,)]
        m.tube([(0, .158, -.755), (0, .158, 0), (0, .158, .755)], .0032, 'bandage' if 'bandage' in lay()['cells'] else 'linen', 4, (.1, 4), col=ink('linen', '#e6dcc4'))
    return m
@arm_('short-bow', two=True, clip='shoot', tier=1, name='Short Bow')
def bow1(b):
    m = piece('short-bow'); w = ink('wood', '#a8774a')
    with held(m, 'L'):
        pts = [(0, .135, -.56), (0, .050, -.44), (0, .002, -.24), (0, 0, 0), (0, .002, .24), (0, .050, .44), (0, .135, .56)]; m.tube(pts, [(.008, .007), (.014, .012), (.018, .016), (.018, .020), (.018, .016), (.014, .012), (.008, .007)], 'wood', 7, (1, 5), soft=17, col=w, up=(1, 0, 0)); grip(m, -.065, .065, .0225, col=ink('linen', '#9c8a66'))
        m.tube([(0, .138, -.57), (0, .138, 0), (0, .138, .57)], .0032, 'bandage' if 'bandage' in lay()['cells'] else 'linen', 4, (.1, 4), col=ink('linen', '#e6dcc4'))
    return m
@arm_('horn-bow', two=True, clip='shoot', tier=5, name='Horn Bow')
def bow3(b):
    m = piece('horn-bow'); h = ink('bone', '#d9c296'); d = ink('leather', '#3a2620')
    with held(m, 'L'):
        for s in (-1, 1):
            m.tube([(0, 0, s * .07), (0, -.050, s * .20), (0, -.085, s * .36), (0, -.030, s * .54), (0, .075, s * .68)], [(.022, .024), (.024, .022), (.022, .019), (.019, .016), (.014, .012)], 'bone', 8, (1, 3), soft=15, col=h, up=(1, 0, 0)); m.tube([(0, .070, s * .67), (0, .150, s * .76), (0, .145, s * .86), (0, .060, s * .93), (0, .010, s * .91)], [.015, .014, .012, .008, .002], 'bone', 7, (.5, 1), soft=9, col=ink('bone', '#8a5b3a'))
            for z, r in ((.115, .029), (.37, .025), (.60, .020)): 
                with m.metal(): m.ring((0, -.018 if z < .2 else -.085 if z < .5 else .008, s * z), r, .0075, 'gold', 12, 5, rep=(2, .4), axis=(0, .2 * s, 1))
            m.tube([(0, .012, s * .10), (0, -.030, s * .24), (0, -.060, s * .38), (0, -.008, s * .54)], [(.011, .008), (.012, .008), (.010, .007), (.003, .003)], 'leather', 5, (1, 3), soft=11, col=ink('leather', '#8f2f2a'), up=(1, 0, 0))
        grip(m, -.075, .075, .0255, col=d); m.tube([(0, .150, -.775), (0, .150, 0), (0, .150, .775)], .0034, 'bandage' if 'bandage' in lay()['cells'] else 'linen', 4, (.1, 4), col=ink('linen', '#f2e6c8'))
    return m
# ---------------------------------------------------------------- orbs, books, skulls
def claw(m, r, mat, col, n=4, z=.11):
    with m.metal():
        m.tube([(0, 0, -.06), (0, 0, .055)], .014, mat, 7, (.4, 1), col=col); pommel(m, -.065, .020, mat, col)
    return z
def orb(m, r, tile, mat, col, n=4, spikes=False, halo=False):
    with held(m, 'L', UP):
        with m.metal():
            m.lathe([(-.055, 0), (-.050, .018), (-.020, .015), (.035, .016), (.055, .032), (.066, .036), (.072, .024)], mat, 9, (1, 1), col=col); z = .066 + r * .92
            for k in range(n): a = 2 * math.pi * k / n + .4; e = V(math.cos(a), math.sin(a), 0); horn(m, [e * .024 + V(0, 0, .055), e * (r * 1.04) + V(0, 0, .066 + r * .35), e * (r * 1.14) + V(0, 0, z + r * .15), e * (r * (1.02 if not spikes else 1.35)) + V(0, 0, z + r * (.72 if not spikes else .95))], .011, .003, mat, col, soft=7, n=6)
            if halo: m.ring((0, 0, z), r * 1.34, .0062, mat, 20, 5, rep=(3, .3), axis=(.35, -.2, 1)); [m.ball(V(0, 0, z) + aim((.35, -.2, 1)) @ V(math.cos(q) * r * 1.34, math.sin(q) * r * 1.34, 0), .013, 'dot-warm', 7, 5) for q in (.5, 2.6, 4.7)]
        m.ball((0, 0, z), r, tile, 14, 10, rep=(1, 1))
@arm_('storm-orb', 'off', tier=3, name='Storm Orb')
def o1(b): m = piece('storm-orb'); orb(m, .074, 'dot-blue', 'copper', None); return m
@arm_('dawn-orb', 'off', tier=5, name='Orb of the Last Dawn')
def o2(b): m = piece('dawn-orb'); orb(m, .080, 'dot-warm', 'gold', None, 5, halo=True); return m
def book(m, cover, mat, badge, clasp, chain=False, corner=True, eye=None):
    """A thick closed book carried on the left forearm side: cover to the outside (local +X away from the body)."""
    with held(m, 'L'), m.at((.030, 0, .060), rz(0)):
        w, h, d = .165, .235, .058
        for s in (-1, 1): m.box((.011, w, h), mat, (s * d / 2, 0, 0), bevel=.3, rep=(.25, .9), col=cover)
        m.box((d * .92, w * .92, h * .94), 'pages', (0, -.004, 0), bevel=.1, rep=(.3, .8)); m.tube([(0, w / 2, -h / 2), (0, w / 2, h / 2)], (.014, d / 2 + .004), mat, 8, (.5, 1), col=cover * .85, up=(0, 1, 0))
        with m.metal():
            [m.tube([(0, w / 2 + .002, z), (0, w / 2 + .002, z + .012)], (.018, d / 2 + .008), clasp, 8, (.5, .1), up=(0, 1, 0)) for z in (-.085, 0, .075)]
            if corner: [m.box((.016, .036, .036), clasp, (s * (d / 2 + .001), y, z), bevel=.35, rep=(.2, .2)) for s in (-1, 1) for y in (-w / 2 + .014, w / 2 - .020) for z in (-h / 2 + .014, h / 2 - .014)]
            for z in (-.055, .055): m.ribbon([(d / 2 + .004, -w / 2 + .035, z), (d / 2 + .006, -w / 2 - .006, z), (0, -w / 2 - .010, z), (-d / 2 - .006, -w / 2 - .006, z), (-d / 2 - .004, -w / 2 + .035, z)], .020, .003, clasp, [(1, 0, 0), (.7, -.7, 0), (0, -1, 0), (-.7, -.7, 0), (-1, 0, 0)])
            with m.at((d / 2 + .006, .004, 0), rz(90)): m.plate([(.050 * math.cos(a), .050 * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 17)[:-1]], .008, badge, clasp, uvbox=((-.05, -.05), (.05, .05)))
            if chain:
                P = [V(d / 2 + .012, y, z) for y, z in ((-.085, .100), (-.04, .060), (.03, .005), (.075, -.05), (.085, -.10))] ; Q = [V(d / 2 + .013, y, z) for y, z in ((.085, .100), (.04, .065), (-.03, -.015), (-.075, -.06), (-.085, -.105))]
                for L in (P, Q):
                    A = spline(L, 10)
                    for i in range(9): m.ring((A[i] + A[i + 1]) / 2, .0135, .0042, 'steel', 7, 3, rep=(.5, .1), axis=V(1, 0, 0) if i % 2 == 0 else norm(np.cross(A[i + 1] - A[i], V(1, 0, 0))))
                m.box((.020, .034, .040), 'steel', (d / 2 + .016, 0, -.004), bevel=.3, col=DARK)
@arm_('chained-book', 'off', name='The Chained Ledger')
def q1(b): m = piece('chained-book'); book(m, ink('leather', '#2a2026'), 'leather', 'd-runes', 'steel', chain=True); return m
@arm_('star-book', 'off', tier=4, name='Book of Small Hours')
def q2(b): m = piece('star-book'); book(m, ink('leather', '#274a86'), 'leather', 'd-moon', 'gold'); return m
@arm_('grave-book', 'off', tier=3, name='Gravedigger’s Psalter')
def q3(b): m = piece('grave-book'); book(m, ink('worn', '#4d5a34'), 'worn', 'd-skull', 'copper'); return m
@arm_('horned-skull', 'off', tier=5, name='Skull of the Pale Ram')
def q4(b):
    m = piece('horned-skull')
    with held(m, 'L', UP):
        with m.metal(): m.lathe([(-.06, 0), (-.055, .019), (-.02, .015), (.030, .016), (.045, .040), (.056, .042), (.060, .020)], 'gold', 9, (1, 1))
        with m.at((0, -.020, .140)):
            skull(m, .78, eyes='#ff6a4a', col=ink('bone', '#cfc0a2'))
            for s in (-1, 1): horn(m, [(s * .058, .015, .060), (s * .115, .050, .090), (s * .150, .070, .030), (s * .135, .030, -.040), (s * .100, -.030, -.050), (s * .110, -.075, -.015)], .027, .004, 'bone', ink('bone', '#6b5a44'), soft=16, n=8, rep=(1, 3)); m.metal(); m.ring((s * .088, .033, .078), .029, .006, 'gold', 9, 4, rep=(1, .2), axis=(s * .8, .5, .3))
    return m
@arm_('windup-box', 'off', tier=2, name='Wind-up Box')
def q5(b):
    m = piece('windup-box'); br = ink('gold', '#c08f48')
    with held(m, 'L', UP):
        m.box((.125, .125, .115), 'wood', (0, -.010, .085), bevel=.2, rep=(.6, .8), col=ink('wood', '#7c4f2c'))
        with m.metal(), m.edge(30):
            [m.box((.135, .135, .016), 'gold', (0, -.010, z), bevel=.25, rep=(1, .2), col=br) for z in (.028, .142)]; [m.box((.022, .022, .125), 'gold', (sx * .058, -.010 + sy * .058, .085), bevel=.3, rep=(.2, 1), col=br) for sx in (-1, 1) for sy in (-1, 1)]
            with m.at((.0, -.075, .085)): m.plate([(r * math.cos(a), r * math.sin(a)) for i in range(9) for r, a in ((.030, i * .698), (.042, i * .698 + .16), (.042, i * .698 + .40), (.030, i * .698 + .55))], .012, 'copper', rep=.6, bev=.08); m.ball((0, -.006, 0), (.012, .010, .012), 'steel', 7, 4)
            m.tube([(.060, -.01, .085), (.105, -.01, .085)], .008, 'steel', 6, (.4, .5)); [m.ring((.108, -.010, .085 + s * .024), .019, .006, 'gold', 9, 4, rep=(1, .2), axis=(0, 1, 0)) for s in (-1, 1)]
            m.tube([(0, -.01, .148), (0, -.01, .185)], .012, 'copper', 7, (.5, .4))
        m.ball((0, -.010, .200), (.024, .024, .024), 'dot-warm', 9, 6)
    return m
@arm_('brass-heart', 'off', tier=5, name='The Brass Heart')
def q6(b):
    m = piece('brass-heart'); br = ink('gold', '#c79a50')
    with held(m, 'L', UP), m.at((0, -.015, .125)):
        m.ball((0, 0, 0), (.056, .056, .062), 'dot-warm', 12, 8)
        with m.metal():
            for k in range(3): m.ring((0, 0, 0), .078, .0085, 'gold', 18, 5, rep=(3, .2), axis=(math.cos(k * 1.047), math.sin(k * 1.047), .25))
            m.ring((0, 0, 0), .096, .010, 'copper', 20, 5, rep=(3, .2)); [m.ball((.096 * math.cos(k * 1.571), .096 * math.sin(k * 1.571), 0), (.017, .017, .017), 'steel', 7, 5) for k in range(4)]
            for s, h in ((-1, .070), (1, .095), (0, .060)): m.tube([(s * .030, .012, .058), (s * .040, .016, .058 + h * .6), (s * .052, .010, .058 + h)], [.014, .013, .017], 'copper', 8, (.6, 1), soft=6)
            m.lathe([(-.115, 0), (-.110, .026), (-.090, .020), (-.070, .030), (-.058, .046)], 'gold', 10, (2, 1), col=br)
    return m
# ---------------------------------------------------------------- shields: face to local +X (out to the left)
def shield(m, out, mat, face, col, trim='steel', tcol=None, bulge=.050, rimw=.030, badge=None, boss=None, rep=1.):
    """out = outline (y, z), anticlockwise seen from outside; a curved board with a thick metal rim, strap and grip behind."""
    O = np.array(out, float); n = len(O); c = np.array([0., (O[:, 1].max() + O[:, 1].min()) / 2]); ry_ = np.abs(O[:, 0]).max(); X = lambda p, k=1.: .098 - bulge * (np.asarray(p)[..., 0] / ry_) ** 2
    with held(m, 'L'):
        ks = [.02, .35, .68, 1.0]; box = lambda p: (.5 + p[0] / (2 * ry_) * .96, .5 + (p[1] - c[1]) / (O[:, 1].max() - O[:, 1].min()) * .96)
        def ringat(k, d): Q = c + (O - c) * k; return np.column_stack([X(Q) + d + .016 * (1 - k * k), Q[:, 0], Q[:, 1]])
        for d, mt, cc, fl in ((.011, mat, col, False), (-.011, 'wood', ink('wood', '#5b4028'), True)):
            G = [ringat(k, d) for k in ks]; I = [m.pts(g_, np.ones(3) * cc * (1 if not fl else .7)) for g_ in G]
            for r_ in range(3):
                for j in range(n): j2 = (j + 1) % n; f = [I[r_] + j, I[r_ + 1] + j, I[r_ + 1] + j2, I[r_] + j2]; u = [m.uvat(mt, *(np.array(box(G[a][b_][1:])) * (rep if not fl else 1))) for a, b_ in ((r_, j), (r_ + 1, j), (r_ + 1, j2), (r_, j2))]; m.face(f if not fl else f[::-1], u if not fl else u[::-1])
        G = ringat(1., 0); G = np.vstack([G, G[:1]])
        with m.metal(): m.tube(G, [(rimw * .5, .017)] * (n + 1), trim, 6, (1, 8), caps=(False, False), up=(0, 1, 0), col=tcol)
        if badge:
            tile, r, z0 = badge; a = np.linspace(0, 2 * math.pi, 21)[:-1]; g_ = lambda k, d: np.array([V(float(X(np.array([r * k * math.cos(q), 0]))) + .016 + d, r * k * math.cos(q), z0 + r * k * math.sin(q)) for q in a])
            with m.metal(): m.grid(np.array([g_(1.0, .002), g_(.98, .014), g_(.88, .016), g_(.84, .011)]), 'gold' if trim != 'steel' or tcol is None else 'steel', np.linspace(0, 3, 21)[:-1].tolist() + [3], [0, .1, .2, .3], close=True)
            I = m.pts(g_(.86, .012)); k0 = m.pts(np.array([[float(X(np.zeros(2))) + .030, 0, z0]])); [m.face([I + j, I + (j + 1) % 20, k0], [m.uvat(tile, .5 + .47 * math.cos(a[j]), .5 + .47 * math.sin(a[j])), m.uvat(tile, .5 + .47 * math.cos(a[(j + 1) % 20]), .5 + .47 * math.sin(a[(j + 1) % 20])), m.uvat(tile, .5, .5)]) for j in range(20)]
        if boss is not None:
            with m.at((.080, 0, boss), ry(90)), m.metal(): m.lathe([(0, .080), (.008, .078), (.012, .058), (.040, .040), (.052, .018), (.054, 0)], trim, 12, (2, 1), col=tcol)
            for k in range(8): q = math.radians(45 * k + 22); p = np.array([math.cos(q) * ry_ * .78, boss + math.sin(q) * ry_ * .78]); m.ball((float(X(p)) + .020, p[0], p[1]), .012, trim, 6, 4)
        grip(m, -.065, .065, .017); m.tube([(.045, 0, .085), (.012, 0, .070), (0, 0, .05)], .010, 'leather', 5, col=ink('leather', '#4a2f20')); m.tube([(.045, 0, -.085), (.012, 0, -.070), (0, 0, -.05)], .010, 'leather', 5, col=ink('leather', '#4a2f20'))
@arm_('round-shield', 'off', tier=1, name='Ferryman’s Round Shield')
def e1(b): m = piece('round-shield'); shield(m, [(.27 * math.cos(a), .27 * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 23)[:-1]], 'wood', 1, ink('wood', '#9a6b3e'), 'steel', lin('#8f95a3'), boss=0., rep=.98); return m
def kite(w, h1_, h2_): 
    top = [(w * x, h1_ - .030 * (1 - abs(x)) * 0 + .035 * (1 - x * x)) for x in np.linspace(1, -1, 7)]; side = [(-w * k, z) for k, z in ((1.0, h1_ * .45), (.97, -h2_ * .15), (.84, -h2_ * .48), (.55, -h2_ * .78))]; return top + side + [(0, -h2_)] + [(-y, z) for y, z in side[::-1]]
@arm_('crest-shield', 'off', tier=3, name='Crownroad Shield')
def e2(b): m = piece('crest-shield'); shield(m, kite(.235, .25, .40), 'leather', 1, ink('leather', '#8f2f35'), 'copper', badge=('d-crest', .125, .03)); return m
@arm_('sun-shield', 'off', name='Edda’s Tall Shield')
def e3(b): m = piece('sun-shield'); shield(m, kite(.27, .38, .50), 'silk', 1, ink('wool', '#dfe3ea') * 1.0, 'gold', badge=('d-sun', .165, .06), bulge=.07); return m
