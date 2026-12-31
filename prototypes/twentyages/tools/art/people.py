"""Everyone on two legs with the `human`, `hero`, `brute` or `warlord` skeleton."""
import math
from kitmath import V, norm, rx, ry, rz, aim
from kit import Model, circle
from gear import *
import rigs

B = {b: i for i, b in enumerate(rigs.HB)}
H = rigs.HUMAN
side = lambda k, s: V(s * H[k][0], H[k][1], H[k][2])
HANDR, HANDL = side('ha', -1), side('ha', 1)

def torso(m, tile, front=None, w=1.0, d=1.0, belly=0, tiles=None):
    m.loft([(0, .01, .77, .205 * w, .150 * d), (0, .01 - belly * .3, .92, .222 * w + belly * .5, .155 * d + belly), (0, 0, 1.08, .285 * w, .185 * d), (0, 0, 1.20, .270 * w, .170 * d), (0, 0, 1.285, .13, .115)], tile, n=8, sq=2.7, front=front, caps=(False, True))
def belt(m, tile='l_dark', buckle='gold', w=1.0, belly=0, z=.80):
    m.loft([(0, .01 - belly * .3, z - .045, .222 * w + belly * .5, .168 + belly), (0, .01 - belly * .3, z + .045, .226 * w + belly * .5, .172 + belly)], tile, n=8, sq=2.7, caps=(False, False))
    if buckle: m.box((.10, .035, .09), buckle, (0, -.168 - belly * 1.3, z))
def skirt(m, tile='t_hem', top=.80, bottom=.50, flare=.30, front=None, d=1.0, w=.215):
    m.loft([(0, .01, bottom, flare, flare * d), (0, .01, top, w, .158)], tile, n=8, sq=2.5, front=front, caps=(True, False), capt='void')
def pelvis(m, tile): m.loft([(0, .01, .60, .175, .125), (0, .01, .80, .200, .145)], tile, n=6, sq=2.6, caps=(True, False))
def head(m, face='face_l', skin='skin_l', nose=True, ears=True, wide=1.0):
    m.loft([(0, -.015, 1.275, .10 * wide, .10), (0, -.02, 1.335, .165 * wide, .165), (0, -.02, 1.47, .200 * wide, .195), (0, -.01, 1.62, .195 * wide, .19), (0, 0, 1.735, .10, .10)], skin, n=8, sq=2.35, front=face, caps=(False, True))
    if nose: m.loft([(0, -.205, 1.44, .036, .03), (0, -.215, 1.465, .040, .04), (0, -.205, 1.55, .018, .012)], skin, n=4, caps=(True, True))
    if ears:
        for s in (-1, 1): m.box((.045, .08, .11), skin, (s * .205, .01, 1.50), taper=(.7, 1.2))
def neck(m, tile): m.loft([(0, 0, 1.24, .10), (0, -.01, 1.33, .095)], tile, n=6, caps=(False, False))

def arm(m, s, upper, lower, hand='skin_l', cuff=None, k=1.0):
    S = 'R' if s < 0 else 'L'; a, e, h = side('sh', s), side('el', s), side('ha', s); d = norm(h - e)
    with m.on(B['arm' + S]): m.tube([a + (0, 0, .05), a - (0, 0, .06), e + (0, 0, .02)], [.075 * k, .108 * k, .080 * k], upper, n=6, caps=(True, False), up=(0, 1, 0))
    with m.on(B['fore' + S]):
        m.tube([e + (0, 0, .035), h + d * -.05], [.088 * k, .066 * k], lower, n=6, caps=(True, False))
        if cuff: m.tube([h - d * .16, h - d * .05], [.105 * k, .088 * k], cuff, n=6, caps=(True, True))
        m.loft([(h[0], h[1], h[2] - .085, .052, .062), (h[0], h[1], h[2] - .01, .082, .090), (h[0], h[1], h[2] + .065, .060, .070)], hand, n=5, sq=2.8)
        if k > 1.1: m.box((.045, .06, .09), hand, (h[0] - s * .055, h[1] - .065, h[2] + .01))
def leg(m, s, thigh, boot, foot=None, cuff=None, k=1.0, knee=None):
    S = 'R' if s < 0 else 'L'; a, e, h = side('hip', s), side('kn', s), side('an', s); foot = foot or boot
    with m.on(B['thigh' + S]): m.tube([a, e], [.118 * k, .092 * k], thigh, n=6, caps=(False, True), up=(0, 1, 0))
    with m.on(B['shin' + S]):
        m.tube([e + (0, 0, .04), e - (0, 0, .08), h], [.085 * k, .104 * k, .078 * k], boot, n=6, caps=(True, True), up=(0, 1, 0))
        if cuff: m.loft([(e[0], e[1], e[2] - .10, .108 * k), (e[0], e[1], e[2] - .02, .122 * k)], cuff, n=6)
        if knee: m.ball((e[0], e[1] - .075, e[2] + .01), (.07, .055, .085), knee, n=5, rows=1)
    with m.on(B['foot' + S]): m.loft([(h[0], h[1] - .06, 0, .090 * k, .165 * k), (h[0], h[1] - .025, .145, .074 * k, .115 * k)], foot, n=6, sq=2.8)

def pad(m, s, tile, r=.155, drop=.10, trim=None, z=1.215, layers=1, spike=None, out=.03):
    S = 'R' if s < 0 else 'L'; x = s * (.31 + out)
    with m.on(B['arm' + S]), m.at((x, .01, z), ry(s * 24)):
        for i in range(layers):
            q = 1 + .14 * i; zz = -drop * .85 * i
            m.loft([(0, 0, zz - drop, r * 1.02 * q, r * 1.05 * q), (0, 0, zz - drop * .2, r * q, r * 1.02 * q), (0, 0, zz + r * .55, r * .62, r * .62), (0, 0, zz + r * .75, 0)][:4 if i == 0 else 2], tile, n=6, caps=(not trim and i == layers - 1, False), capt='void')
        if trim: m.loft([(0, 0, zz - drop - .015, r * 1.10 * q, r * 1.13 * q), (0, 0, zz - drop + .035, r * 1.08 * q, r * 1.11 * q)], trim, n=6, caps=(True, False), capt='void')
        if spike:
            for a in (0, 1) if layers > 1 else (0,): m.loft([(s * .03, -.05 + a * .10, r * .55, .035), (s * .05, -.05 + a * .10, r * 1.45, 0)], spike, n=4, caps=(False, False))

def hair(m, tile, style='short', beard=None):
    if style in ('short', 'long', 'wild'):
        lo = {'short': 1.50, 'long': 1.32, 'wild': 1.42}[style]; k = 1.0 if style != 'wild' else 1.10
        # a cap that sits back from the face
        m.loft([(0, .055, lo, .205 * k, .165 * k), (0, .040, 1.58, .218 * k, .195 * k), (0, .015, 1.70, .185 * k, .185 * k), (0, .02, 1.79 * (1.01 if style == 'wild' else 1), .09, .09)], tile, n=8, sq=2.3, caps=(True, True))
        m.box((.33, .075, .085), tile, (0, -.165, 1.695), taper=(.85, .8))
        for s in (-1, 1): m.box((.045, .10, .16), tile, (s * .205, -.06, 1.60), taper=(1, .8))
        if style == 'wild':
            for a, z in ((-60, 1.70), (0, 1.80), (60, 1.70), (150, 1.62), (-150, 1.62), (90, 1.74), (-100, 1.78)):
                d = norm(V(math.sin(math.radians(a)), .55, .8 if abs(a) < 80 else .1))
                with m.at((d[0] * .15, .03 + d[1] * .12, z - .05), aim(d)): m.loft([(0, 0, 0, .065), (0, 0, .15, 0)], tile, n=4, caps=(False, False))
    if beard == 'full': m.loft([(0, -.13, 1.16, .05, .045), (0, -.145, 1.26, .125, .085), (0, -.13, 1.37, .175, .105), (0, -.12, 1.43, .185, .085)], tile, n=6, caps=(True, True)); m.box((.17, .05, .045), tile, (0, -.215, 1.415))
    if beard == 'short': m.loft([(0, -.13, 1.25, .08, .06), (0, -.13, 1.36, .165, .095), (0, -.12, 1.42, .18, .08)], tile, n=6, caps=(True, True))
    if beard == 'braid':
        m.loft([(0, -.13, 1.24, .09, .07), (0, -.13, 1.37, .178, .105), (0, -.12, 1.43, .185, .085)], tile, n=6); m.box((.18, .05, .05), tile, (0, -.215, 1.415))
        for s in (-1, 0, 1): m.loft([(s * .10, -.17, 1.06 - .05 * (s == 0), .02), (s * .08, -.17, 1.12, .042), (s * .07, -.16, 1.28, .05)], tile, n=5); m.box((.075, .075, .035), 'gold', (s * .092, -.17, 1.10 - .02 * (s == 0)))
    if style == 'topknot': m.loft([(0, .03, 1.69, .10), (0, .05, 1.77, .05), (0, .08, 1.86, .085), (0, .16, 1.88, .02)], tile, n=6)

def basic(m, skin='l', face=None, shirt='c_linen', sleeve=None, fore=None, pants='c_brown', boots='l_brown', glove=None, cuff=None, front=None, w=1.0, belly=0, bootcuff=None, beltt='l_dark', buckle='gold', knee=None, ears=True, nose=True, foot=None, armk=1.0, headless=False):
    sk = 'skin_' + skin; sleeve = sleeve or shirt; fore = fore or sk
    with m.on(B['chest']): torso(m, shirt, front, w, belly=belly); neck(m, sk); belt(m, beltt, buckle, w, belly)
    with m.on(B['hips']): pelvis(m, pants)
    if not headless:
        with m.on(B['head']): head(m, face or 'face_' + skin, sk, ears=ears, nose=nose)
    for s in (-1, 1): arm(m, s, sleeve, fore, glove or sk, cuff, armk); leg(m, s, pants, boots, foot, bootcuff, knee=knee)

def helm(m, tile='iron', trim='gold', kind='nasal', plume=None):
    if kind == 'cap':
        m.loft([(0, .0, 1.56, .228, .225), (0, .0, 1.66, .215, .212), (0, 0, 1.77, .135, .135), (0, 0, 1.82, 0)], tile, n=8, sq=2.3, caps=(True, False), capt='void'); m.loft([(0, 0, 1.55, .240, .237), (0, 0, 1.60, .238, .235)], trim, n=8, sq=2.3, caps=(True, True))
    if kind == 'nasal':
        m.loft([(0, .035, 1.40, .222, .190), (0, .02, 1.56, .226, .212), (0, 0, 1.68, .205, .205), (0, 0, 1.79, .115, .115), (0, 0, 1.86, 0)], tile, n=8, sq=2.3, caps=(True, False), capt='void')
        m.loft([(0, -.002, 1.575, .238, .235), (0, -.002, 1.63, .234, .230)], trim, n=8, sq=2.3, caps=(True, True)); m.box((.055, .05, .20), trim, (0, -.232, 1.53), taper=(1.3, 1))
    if kind == 'full':
        m.loft([(0, 0, 1.285, .165, .175), (0, -.01, 1.36, .222, .225), (0, -.01, 1.58, .230, .235), (0, 0, 1.71, .200, .205), (0, 0, 1.82, .10, .10), (0, 0, 1.85, 0)], tile, n=8, sq=2.4, caps=(True, False), capt='void')
        m.box((.31, .03, .055), 'void', (0, -.232, 1.545), faces='yZ'); m.box((.05, .035, .24), trim, (0, -.236, 1.42), faces='yxX'); m.loft([(0, -.005, 1.60, .240, .245), (0, -.005, 1.65, .232, .238)], trim, n=8, sq=2.4, caps=(True, True))
        for z in (1.40, 1.45): 
            for s in (-1, 1): m.box((.07, .02, .018), 'void', (s * .085, -.232, z), faces='y')
    if plume:
        # a crest that sweeps back over the helmet
        pts = [(0, -.10, 1.80), (0, .0, 1.97), (0, .22, 1.93), (0, .34, 1.66)]
        m.loft([(*p, a, b) for p, a, b in zip(pts, (.03, .055, .055, .02), (.05, .095, .095, .03))], plume, n=5, auto=True, up=(1, 0, 0))

# ---------------------------------------------------------------- ages 1-6

def worker():
    m = Model('worker'); basic(m, shirt='c_linen', pants='c_brown', boots='l_brown', bootcuff='l_tan', cuff='l_tan')
    with m.on(B['chest']):
        m.loft([(0, -.004, .79, .222, .172), (0, -.004, .93, .236, .172), (0, -.006, 1.09, .296, .200), (0, 0, 1.19, .255, .182)], 't_cloth', n=8, sq=2.7, caps=(False, False), front='t_cloth')   # team waistcoat
        belt(m); m.box((.10, .09, .12), 'l_tan', (.23, -.05, .74))
    with m.on(B['hips']): skirt(m, 't_hem', flare=.265, bottom=.56)
    with m.on(B['head']):
        hair(m, 'h_brown', 'short'); m.loft([(0, 0, 1.655, .345, .345), (0, 0, 1.69, .33, .33), (0, 0, 1.705, .195, .195), (0, 0, 1.81, .165, .165), (0, .0, 1.845, .08, .08)], 'hay', n=9, caps=(True, True), capt='hay'); m.loft([(0, 0, 1.70, .205), (0, 0, 1.745, .196)], 't_plain', n=9, caps=(False, False))
    with m.on(B['back']):                                          # a basket of firewood
        m.loft([(0, .27, .92, .125, .095), (0, .28, 1.20, .165, .125)], 'rope', n=6, capt='void')
        for i, (x, t) in enumerate(((-.06, -8), (.06, 10))):
            with m.at((x, .28, 1.24), ry(t)): m.loft([(0, 0, -.12, .042), (0, 0, .16 + .04 * i, .042)], 'bark', n=5, capt='rings')
    hold(m, HANDR, B['weaponR'], pick, .66); return m, 'human', 'work'

def club_fighter():
    m = Model('club-fighter'); basic(m, 't', 'face_t', shirt='skin_t', pants='skin_t', boots='f_brown', foot='l_tan', beltt='rope', buckle='bone', cuff='l_brown', fore='skin_t', armk=1.08)
    with m.on(B['hips']): skirt(m, 'f_brown', flare=.275, bottom=.52); m.box((.17, .03, .34), 't_hem', (0, -.215, .64), shear=(0, .07))
    with m.on(B['chest']):                                         # team sash from the left shoulder
        for a, b, y in (((.24, 1.23), (-.19, .86), -.205),): m.beam((a[0], y + .04, a[1]), (b[0], y + .012, b[1]), .12, .04, 't_cloth', up=(0, -1, 0)); m.beam((a[0], .16, a[1]), (b[0], .19, b[1]), .12, .04, 't_cloth', up=(0, 1, 0)); m.beam((.25, -.18, 1.225), (.25, .17, 1.225), .12, .05, 't_cloth')
    with m.on(B['head']): hair(m, 'h_brown', 'wild', 'short'); m.loft([(0, .0, 1.60, .222, .212), (0, 0, 1.655, .222, .212)], 't_plain', n=8, sq=2.3, caps=(False, False))
    hold(m, HANDR, B['weaponR'], club, .78, .115); return m, 'human', 'attack'

def improved_club():
    m = Model('improved-club-fighter'); basic(m, 'l', 'face_l2', shirt='l_brown', sleeve='skin_l', pants='c_brown', boots='f_brown', foot='l_brown', cuff='l_dark', beltt='l_dark', buckle='bone', armk=1.05)
    with m.on(B['hips']): skirt(m, 't_hem', flare=.285, bottom=.52)
    pad(m, -1, 'f_brown', .15, .10); pad(m, 1, 't_hem', .165, .16)
    with m.on(B['chest']): m.beam((.22, -.18, 1.20), (-.18, -.195, .88), .08, .03, 'l_dark', up=(0, -1, 0))
    with m.on(B['head']): hair(m, 'h_red', 'short', 'full'); m.loft([(0, .0, 1.61, .226, .218), (0, 0, 1.665, .226, .218)], 't_plain', n=8, sq=2.3, caps=(False, False))
    hold(m, HANDR, B['weaponR'], club, .82, .115, studs='iron'); shield(m, HANDL, B['weaponL'], ROUND(.20, 8), 'planks', 'l_dark', 0, 'iron'); return m, 'human', 'attack'

def stone_club():
    m = Model('stone-club-fighter'); basic(m, 't', 'face_mean', shirt='l_stud', sleeve='skin_t', pants='l_brown', boots='f_grey', foot='l_dark', cuff='f_grey', beltt='l_dark', buckle='bone', armk=1.12, w=1.04)
    with m.on(B['hips']): skirt(m, 't_hem', flare=.29, bottom=.50); 
    with m.on(B['chest']):                                         # grey wolf pelt over the shoulders
        m.loft([(0, .01, 1.12, .36, .235), (0, .015, 1.21, .345, .225), (0, .02, 1.31, .17, .15)], 'f_grey', n=9, sq=2.5, caps=(True, True), capt='f_grey')
        for x in (-.10, -.035, .035, .10): m.loft([(x, -.235, 1.02, 0), (x, -.232, 1.12, .022)], 'bone', n=4)
    with m.on(B['head']): hair(m, 'h_black', 'topknot', 'full'); m.loft([(0, .0, 1.585, .216, .208), (0, 0, 1.635, .216, .208)], 't_plain', n=8, sq=2.3, caps=(False, False))
    hold(m, HANDR, B['weaponR'], stoneclub, .82); shield(m, HANDL, B['weaponL'], ROUND(.23, 8), 't_plain', 'wood', .03, 'bone'); return m, 'human', 'attack'

def mace_fighter():
    m = Model('mace-fighter'); basic(m, 'l', 'face_l', shirt='l_dark', sleeve='c_brown', pants='c_brown', boots='l_dark', glove='l_dark', cuff='iron', beltt='l_tan', buckle='iron')
    with m.on(B['hips']): skirt(m, 't_hem', flare=.29, bottom=.49)
    for s in (-1, 1): pad(m, s, 'l_brown', .155, .09, 'iron', layers=2)
    with m.on(B['head']): hair(m, 'h_brown', 'none', 'full'); m.loft([(0, .03, 1.36, .212, .175), (0, .02, 1.56, .214, .20)], 'chain', n=8, sq=2.3, caps=(False, False)); helm(m, 'iron', 'l_dark', 'cap'); m.loft([(0, 0, 1.80, .03), (0, 0, 1.92, 0)], 'iron', n=4)
    hold(m, HANDR, B['weaponR'], mace, .76, 'iron', .13); shield(m, HANDL, B['weaponL'], ROUND(.25, 9), 't_shield', 'iron', .05, None); return m, 'human', 'attack'

def stone_thrower():
    m = Model('stone-thrower'); basic(m, 't', 'face_t', shirt='t_cloth', sleeve='skin_t', pants='c_rag', boots='skin_t', foot='l_tan', cuff='rope', beltt='rope', buckle=None)
    with m.on(B['hips']): skirt(m, 't_hem', flare=.27, bottom=.53)
    with m.on(B['chest']):
        m.beam((-.20, -.19, 1.21), (.21, -.18, .84), .06, .03, 'l_dark', up=(0, -1, 0)); m.loft([(.27, -.02, .60, .07, .09), (.28, -.02, .70, .11, .13), (.27, -.02, .82, .09, .11)], 'l_tan', n=6, capt='void')   # stone bag
        for p in ((.25, -.06, .84), (.30, .02, .84), (.25, .05, .83)): m.ball(p, .055, 'rock', n=5, rows=1)
        m.loft([(0, 0, 1.17, .20, .165), (0, 0, 1.30, .13, .125)], 'c_linen', n=7, caps=(False, False))
    with m.on(B['head']): hair(m, 'h_black', 'short'); m.loft([(0, .0, 1.60, .224, .216), (0, 0, 1.655, .224, .216)], 'c_linen', n=8, sq=2.3, caps=(False, False)); m.box((.10, .04, .22), 'c_linen', (.07, .225, 1.53), shear=(-.03, -.03))
    with m.on(B['weaponR']), m.at(HANDR + V(0, -.10, 0)): stone(m, .13)
    return m, 'human', 'throw'

def spear_thrower():
    m = Model('spear-thrower'); basic(m, 'd', 'face_d', shirt='l_tan', sleeve='skin_d', pants='c_linen', boots='skin_d', foot='l_brown', cuff='bronze', beltt='l_brown', buckle='bronze')
    with m.on(B['hips']): skirt(m, 't_hem', flare=.27, bottom=.52)
    with m.on(B['chest']): m.loft([(0, .0, 1.02, .335, .225), (0, .01, 1.16, .325, .215), (0, .01, 1.30, .15, .14)], 't_hem', n=8, sq=2.5, caps=(True, True), capt='t_plain')
    with m.on(B['head']):
        hair(m, 'h_black', 'short'); m.loft([(0, .0, 1.60, .224, .216), (0, 0, 1.655, .224, .216)], 'bronze', n=8, sq=2.3, caps=(False, False))
        for i, x in enumerate((-.09, 0, .09)):
            with m.at((x, .19, 1.62), ry(x * 220) @ rx(-14)): m.plate([(-.03, 0), (.03, 0), (.045, .20), (0, .33), (-.045, .20)], .018, 't_plain' if i != 1 else 'white')
    with m.on(B['back']):
        for i, (x, t) in enumerate(((-.08, 14), (0, 20), (.08, 27))):
            with m.at((x, .23 + .02 * i, 1.10), ry(t)): spear(m, 1.25, .60, .20, 'iron', .05, False)
        m.box((.30, .10, .10), 'l_dark', (.0, .22, 1.08))
    hold(m, HANDR, B['weaponR'], spear, 1.42, .55, .28, 'iron', .07); return m, 'human', 'throw'

def swordsman():
    m = Model('swordsman'); basic(m, 'l', 'face_l', shirt='chain', sleeve='chain', fore='chain', pants='c_brown', boots='l_brown', glove='l_brown', cuff='l_tan', bootcuff='l_tan')
    with m.on(B['chest']): m.loft([(0, -.004, .82, .218, .172), (0, -.004, .93, .234, .174), (0, -.006, 1.09, .272, .202), (0, 0, 1.21, .225, .186)], 't_cloth', n=8, sq=2.7, caps=(False, False), front='t_tabard'); belt(m)
    with m.on(B['hips']): skirt(m, 't_hem', flare=.295, bottom=.46)
    for s in (-1, 1): pad(m, s, 'iron', .15, .085, None)
    with m.on(B['head']): m.loft([(0, .03, 1.30, .205, .19), (0, .03, 1.45, .222, .19)], 'chain', n=8, sq=2.3, caps=(True, False), capt='chain'); helm(m, 'iron', 'bronze', 'nasal')
    hold(m, HANDR, B['weaponR'], sword, .95, .075); shield(m, HANDL, B['weaponL'], HEATER(.225, .30), 't_shield', 'iron', .05, None); return m, 'human', 'attack'

def fine_swordsman():
    m = Model('fine-swordsman'); basic(m, 'l', 'face_l2', shirt='chain', sleeve='chain', fore='iron', pants='chain', boots='iron', glove='l_dark', cuff='iron', knee='iron', nose=False, ears=False)
    with m.on(B['chest']): m.loft([(0, -.004, .82, .222, .174), (0, -.006, .95, .242, .182), (0, -.012, 1.10, .284, .214), (0, 0, 1.225, .235, .19)], 'plate', n=8, sq=2.7, caps=(False, False), front='t_tabard'); belt(m)
    with m.on(B['hips']): skirt(m, 't_hem', flare=.30, bottom=.45)
    for s in (-1, 1): pad(m, s, 'plate', .165, .085, 'gold', layers=2)
    with m.on(B['head']): helm(m, 'iron', 'gold', 'full', 't_plume')
    hold(m, HANDR, B['weaponR'], sword, 1.02, .085, fancy=True); shield(m, HANDL, B['weaponL'], HEATER(.25, .34), 't_shield', 'gold', .06, None); return m, 'human', 'attack'

def master_swordsman():
    m = Model('master-swordsman'); basic(m, 'l', 'face_old', shirt='plate', sleeve='iron', fore='iron', pants='iron', boots='plate', glove='iron', cuff='gold', w=1.05, beltt='gold', buckle=None, ears=False)
    with m.on(B['chest']): m.loft([(0, -.01, .95, .245, .178), (0, -.02, 1.09, .300, .222), (0, -.005, 1.22, .245, .195)], 'plate', n=8, sq=2.7, caps=(False, False), front='t_shield')
    with m.on(B['hips']): skirt(m, 'iron', flare=.29, bottom=.60, d=.80); m.box((.22, .03, .42), 't_hem', (0, -.235, .60), shear=(0, .07), taper=(.85, 1))
    for s in (-1, 1): pad(m, s, 'plate', .195, .095, 'gold', out=.06)
    with m.on(B['head']):
        hair(m, 'h_grey', 'none', 'full'); m.loft([(0, .035, 1.42, .224, .190), (0, .02, 1.57, .228, .214), (0, 0, 1.69, .205, .205), (0, 0, 1.80, .11, .11), (0, 0, 1.86, 0)], 'plate', n=8, sq=2.3, caps=(True, False), capt='void'); m.loft([(0, -.004, 1.59, .243, .24), (0, -.004, 1.655, .236, .233)], 'gold', n=8, sq=2.3)
        for s in (-1, 1):                                          # wings on the helmet
            with m.at((s * .225, .02, 1.66), rz(s * 62) @ rx(0)): m.plate([(-.05, -.05), (.06, -.05), (.14, .10), (.24, .30), (.10, .24), (.02, .27), (-.02, .14)] if s > 0 else [(.05, -.05), (.02, .14), (-.02, .27), (-.10, .24), (-.24, .30), (-.14, .10), (-.06, -.05)], .035, 'white', edge='')
    cape(m, 't_hem', .33, .98)
    hold(m, HANDR, B['weaponR'], sword, 1.16, .10, hilt=.32); shield(m, HANDL, B['weaponL'], KITE(.26, .43), 't_shield', 'gold', .07, None); return m, 'human', 'attack'

def hood(m, tile, inner='void', k=1.0, tail=True):
    """A pointed hood; the face looks out of the front."""
    m.loft([(0, .045, 1.30, .235 * k, .185 * k), (0, .055, 1.46, .243 * k, .195 * k), (0, .045, 1.62, .232 * k, .205 * k), (0, .02, 1.74, .165 * k, .19 * k), (0, .10, 1.83, .06, .08), (0, .24 if tail else .14, 1.80 if tail else 1.86, 0)], tile, n=8, sq=2.4, caps=(True, False), capt=inner)
    m.loft([(0, -.075, 1.645, .225 * k, .150 * k), (0, -.07, 1.72, .185 * k, .150 * k)], tile, n=8, sq=2.6)

def archer():
    m = Model('archer'); basic(m, 'l', 'face_l', shirt='l_brown', sleeve='c_green', fore='c_green', pants='c_brown', boots='l_dark', glove='l_tan', cuff='l_tan', bootcuff='l_brown', ears=False)
    with m.on(B['hips']): skirt(m, 't_hem', flare=.27, bottom=.52)
    with m.on(B['chest']): m.loft([(0, .01, 1.09, .355, .235), (0, .015, 1.20, .325, .215), (0, .02, 1.31, .19, .165)], 't_hem', n=8, sq=2.5, caps=(True, True), capt='t_plain'); m.beam((-.21, -.205, 1.10), (.18, -.19, .84), .055, .03, 'l_dark', up=(0, -1, 0))
    with m.on(B['head']): hood(m, 't_cloth')
    with m.on(B['back']): quiver(m, (-.08, .255, 1.10), ry(-22))
    bow(m, HANDL, B['weaponL'], .62); hold(m, HANDR, B['weaponR'], arrow); return m, 'human', 'shoot'

def improved_archer():
    m = Model('improved-archer'); basic(m, 't', 'face_t', shirt='chain', sleeve='t_cloth', fore='l_brown', pants='c_dark', boots='l_brown', glove='l_dark')
    with m.on(B['chest']): m.loft([(0, -.004, .82, .220, .172), (0, -.004, .93, .236, .176), (0, -.008, 1.09, .280, .204), (0, 0, 1.21, .23, .186)], 'l_brown', n=8, sq=2.7, caps=(False, False), front='t_tabard'); belt(m)
    with m.on(B['hips']): skirt(m, 't_hem', flare=.285, bottom=.48)
    pad(m, 1, 'iron', .17, .09)
    with m.on(B['head']):
        m.loft([(0, .055, 1.50, .205, .165), (0, .02, 1.68, .205, .19)], 'h_brown', n=8, sq=2.3, caps=(True, False)); m.loft([(0, -.01, 1.665, .31, .33), (0, .0, 1.70, .30, .32), (0, .01, 1.715, .205, .21), (0, .02, 1.83, .15, .17), (0, .03, 1.86, .07, .09)], 't_cloth', n=8, capt='t_plain'); m.loft([(0, .01, 1.705, .216, .22), (0, .01, 1.75, .205, .21)], 'gold', n=8, caps=(False, False))
        with m.at((.20, .06, 1.74), rx(-38) @ ry(18)): m.plate([(-.03, 0), (.03, 0), (.05, .24), (-.01, .42)], .02, 'white')
    cape(m, 't_hem', .26, .62)
    with m.on(B['back']): quiver(m, (-.08, .30, 1.12), ry(-22), 'l_dark', 2)
    bow(m, HANDL, B['weaponL'], .66, 'wood', None, .042, .20, .10); hold(m, HANDR, B['weaponR'], arrow); return m, 'human', 'shoot'

def warrior():
    """The first hero: a chieftain's champion in a lion pelt, with a two-handed axe."""
    m = Model('warrior')
    with m.at(scale=2.1 / 1.8):
        basic(m, 't', 'face_l2', shirt='skin_t', sleeve='skin_t', fore='l_dark', pants='l_brown', boots='f_brown', foot='l_dark', glove='skin_t', cuff='gold', knee='gold', beltt='l_dark', buckle='gold', w=1.12, armk=1.22, bootcuff='f_white')
        with m.on(B['chest']):
            m.loft([(0, -.004, .84, .252, .178), (0, -.006, .95, .265, .182)], 'l_tan', n=8, sq=2.7, caps=(False, False))
            for s in (-1, 1): m.beam((s * .20, -.185, 1.22), (-s * .17, -.205, .92), .085, .035, 'l_dark', up=(0, -1, 0))
            m.ball((0, -.225, 1.06), (.085, .045, .085), 'gold', n=8, rows=1); m.ball((0, -.26, 1.06), (.045, .03, .045), 't_plain', n=6, rows=1)
            m.loft([(0, .02, 1.16, .37, .235), (0, .02, 1.25, .35, .225), (0, .03, 1.36, .20, .18)], 'f_brown', n=10, sq=2.5, caps=(True, True), capt='f_brown')
        with m.on(B['hips']):
            skirt(m, 'l_tan', flare=.30, bottom=.55, w=.235); m.box((.24, .035, .46), 't_tabard', (0, -.245, .58), shear=(0, .08), taper=(.85, 1)); m.box((.24, .035, .42), 't_hem', (0, .245, .60), shear=(0, -.08), taper=(.85, 1))
        pad(m, -1, 't_plate', .205, .10, 'gold', layers=2, spike='bone', out=.07, z=1.24); pad(m, 1, 't_plate', .185, .10, 'gold', layers=1, out=.06, z=1.24)
        with m.on(B['head']):
            hair(m, 'h_red', 'long', 'braid'); m.loft([(0, -.004, 1.60, .232, .226), (0, -.004, 1.66, .232, .226)], 'gold', n=8, sq=2.3, caps=(False, False)); m.ball((0, -.235, 1.635), (.04, .03, .05), 't_plain', n=6, rows=1)
            for s in (-1, 1): m.tube([(s * .20, .0, 1.66), (s * .32, -.01, 1.71), (s * .37, -.05, 1.83), (s * .33, -.10, 1.95)], [.062, .055, .038, 0], 'horn', n=6)
        cape(m, 't_hem', .36, 1.02, z=1.28, y=.20)
        hold(m, HANDR, B['weaponR'], axe, 1.08, .34, 'iron', 'l_dark', True, True)
    return m, 'hero', 'attack2'

# ---------------------------------------------------------------- rebels and dark lords

def rebel_slave():
    m = Model('rebel-slave'); basic(m, 't', 'face_mean', shirt='c_rag', sleeve='skin_t', pants='c_rag', boots='skin_t', foot='skin_t', cuff='irondark', beltt='rope', buckle=None, w=.94)
    with m.on(B['hips']): skirt(m, 'c_rag', flare=.25, bottom=.55)
    with m.on(B['chest']): m.loft([(0, -.005, 1.19, .225, .185), (0, -.02, 1.31, .185, .19)], 't_cloth', n=8, capt='t_plain')
    with m.on(B['head']): m.loft([(0, -.03, 1.30, .19, .19), (0, -.03, 1.43, .213, .212)], 't_cloth', n=8, sq=2.35, caps=(True, False)); m.loft([(0, .02, 1.63, .20, .20), (0, .02, 1.715, .13, .13)], 'h_black', n=8, sq=2.3); m.box((.10, .05, .16), 't_cloth', (0, .215, 1.36), shear=(.03, -.02))
    for S, s in (('foreR', -1), ('foreL', 1)):                      # broken chain on each wrist
        with m.on(B[S]):
            for i in range(3): h = side('ha', s); m.box((.05 if i % 2 else .02, .02 if i % 2 else .05, .075), 'iron', (h[0] + s * .085, h[1] + .03, h[2] + .03 - i * .065))
    def cleaver(m): m.loft([(0, 0, -.13, .03), (0, 0, .14, .032)], 'wood', n=5); m.box((.03, .17, .46), 'redmetal', (0, -.045, .36), taper=(1, 1.25))
    hold(m, HANDR, B['weaponR'], cleaver); return m, 'human', 'attack'

def rebel_poacher():
    m = Model('rebel-poacher'); basic(m, 't', 'face_mean', shirt='l_dark', sleeve='c_green', fore='l_brown', pants='c_dark', boots='f_grey', foot='l_dark', glove='l_dark', cuff='l_tan', ears=False)
    with m.on(B['hips']): skirt(m, 'c_green', flare=.27, bottom=.52); m.ball((.24, -.08, .66), (.06, .06, .10), 'f_white', n=5, rows=2)
    with m.on(B['chest']): m.loft([(0, .01, 1.10, .36, .24), (0, .015, 1.21, .335, .225), (0, .02, 1.32, .19, .165)], 'f_grey', n=9, sq=2.5, capt='f_grey')
    with m.on(B['head']):
        hood(m, 'c_green'); m.loft([(0, -.03, 1.29, .20, .195), (0, -.03, 1.43, .214, .214)], 't_cloth', n=8, sq=2.35, caps=(True, False))
        for s in (-1, 1): m.tube([(s * .13, .03, 1.76), (s * .23, .05, 1.90), (s * .22, .02, 2.04)], [.035, .028, 0], 'horn', n=4); m.tube([(s * .21, .045, 1.88), (s * .33, .0, 1.96)], [.024, 0], 'horn', n=4)
    with m.on(B['back']): quiver(m, (-.08, .27, 1.10), ry(-22), 'l_dark')
    bow(m, HANDL, B['weaponL'], .66, 'horn', None, .045, .22, .08); hold(m, HANDR, B['weaponR'], arrow); return m, 'human', 'shoot'

def rebel_duelist():
    m = Model('rebel-duelist'); basic(m, 'l', 'face_mean', shirt='c_dark', sleeve='c_red', fore='c_red', pants='c_dark', boots='l_dark', glove='l_tan', buckle='gold')
    with m.on(B['chest']): m.loft([(0, -.004, .84, .224, .174), (0, -.004, .95, .238, .176), (0, -.008, 1.10, .286, .204), (0, 0, 1.22, .23, .188)], 'c_red', n=8, sq=2.7, caps=(False, False), front='l_stud'); m.loft([(0, 0, 1.20, .19, .16), (0, 0, 1.31, .20, .19)], 'white', n=8, caps=(False, False)); m.beam((.23, -.20, 1.18), (-.19, -.20, .84), .10, .03, 't_cloth', up=(0, -1, 0))
    with m.on(B['hips']): m.loft([(0, .05, .42, .29, .25), (0, .01, .80, .215, .16)], 'c_red', n=8, sq=2.5, caps=(True, False), capt='void')
    with m.on(B['head']):
        hair(m, 'h_black', 'long', 'short'); m.loft([(0, -.01, 1.66, .37, .37), (0, 0, 1.70, .36, .36), (0, 0, 1.715, .21, .21), (0, 0, 1.86, .165, .165)], 'l_dark', n=8, capt='l_dark'); m.loft([(0, 0, 1.71, .222), (0, 0, 1.765, .212)], 't_plain', n=8, caps=(False, False))
        m.tube([(.18, .02, 1.74), (.26, .14, 1.90), (.22, .32, 1.92), (.16, .44, 1.78)], [.03, .065, .06, 0], 't_plume', n=5)
        m.box((.36, .03, .075), 'void', (0, -.205, 1.53), faces='y')
    cape(m, 't_hem', .22, .70, flare=1.2)
    def rapier(m): sword(m, 1.10, .036, 'blade', 'gold', thick=.02, hilt=.14); m.loft([(0, 0, .03, .11), (0, 0, .12, .055)], 'gold', n=6, caps=(True, False))
    hold(m, HANDR, B['weaponR'], rapier); hold(m, HANDL, B['weaponL'], sword, .48, .05, 'blade', 'iron', hilt=.17); return m, 'human', 'attack'

def dread_captain():
    m = Model('dread-captain')
    with m.at(scale=2.1 / 1.8):
        basic(m, 'dead', 'face_dead', shirt='platedark', sleeve='irondark', fore='platedark', pants='irondark', boots='platedark', glove='irondark', cuff='redmetal', knee='redmetal', w=1.12, armk=1.15, beltt='redmetal', buckle='bone', headless=True)
        with m.on(B['chest']): m.loft([(0, -.02, .95, .272, .185), (0, -.03, 1.10, .325, .232), (0, -.01, 1.23, .265, .20)], 'platedark', n=8, sq=2.7, caps=(False, False)); m.ball((0, -.255, 1.09), (.075, .035, .09), 'bone', n=6, rows=2); [m.ball((s * .03, -.285, 1.10), .018, 'void', n=4, rows=1) for s in (-1, 1)]
        with m.on(B['hips']): skirt(m, 'irondark', flare=.30, bottom=.56, w=.235); m.box((.24, .035, .48), 't_hem', (0, -.245, .56), shear=(0, .08), taper=(.85, 1)); m.box((.24, .035, .48), 't_hem', (0, .245, .56), shear=(0, -.08), taper=(.85, 1))
        for s in (-1, 1): pad(m, s, 'platedark', .215, .10, 'redmetal', layers=2, spike='redmetal', out=.08, z=1.24)
        with m.on(B['head']):
            m.loft([(0, 0, 1.285, .17, .18), (0, -.01, 1.36, .222, .23), (0, -.01, 1.58, .235, .24), (0, 0, 1.72, .195, .205), (0, 0, 1.81, .09, .09)], 'platedark', n=8, sq=2.5)
            m.box((.33, .035, .075), 'void', (0, -.235, 1.535)); [m.box((.085, .02, .035), 'fire', (s * .085, -.258, 1.535)) for s in (-1, 1)]
            m.box((.07, .04, .20), 'redmetal', (0, -.243, 1.39))
            for i in range(5):                                     # crown of iron spikes
                a = math.radians(-72 + 36 * i); m.loft([(math.sin(a) * .20, -math.cos(a) * .20, 1.66, .035), (math.sin(a) * .235, -math.cos(a) * .235, 1.83 + (.09 if i == 2 else 0), 0)], 'redmetal', n=4)
            for s in (-1, 1): m.tube([(s * .21, .02, 1.62), (s * .34, .03, 1.66), (s * .42, .0, 1.80), (s * .36, -.06, 1.99)], [.07, .062, .042, 0], 'horn', n=6)
        cape(m, 't_hem', .37, 1.05, z=1.28, y=.20)
        hold(m, HANDR, B['weaponR'], sword, 1.34, .135, 'irondark', 'redmetal', 'l_dark', .40, True, .035)
        with m.on(B['weaponR']), m.at(HANDR, FWD): m.loft([(0, 0, .16, .038, .045), (0, 0, .95, .030, .030), (0, 0, 1.1, 0, 0)], 'fire', n=4, phase=0, caps=(False, False))
    return m, 'hero', 'attack2'

def night_lord():
    m = Model('night-lord')
    with m.at(scale=2.1 / 1.8):
        basic(m, 'dead', 'face_dead', shirt='c_dark', sleeve='c_purple', fore='platedark', pants='c_dark', boots='platedark', glove='skin_dead', cuff='gold', beltt='gold', buckle='magic', w=1.02, ears=False)
        with m.on(B['chest']):
            m.loft([(0, -.006, .85, .226, .176), (0, -.012, 1.10, .292, .212), (0, 0, 1.23, .235, .19)], 'c_purple', n=8, sq=2.7, caps=(False, False), front='platedark'); m.ball((0, -.235, 1.12), (.05, .035, .065), 'magic', n=6, rows=1)
            # a tall collar that fans out behind the head
            for i in range(5):
                a = math.radians(-100 + 50 * i); b = math.radians(-100 + 50 * (i + 1))
                if i == 4: break
                p = lambda t, r, z: V(math.sin(t) * r, math.cos(t) * r * .85, z)
                Q = [p(b, .19, 1.24), p(a, .19, 1.24), p(a, .36, 1.62 + .10 * math.cos(a)), p(b, .36, 1.62 + .10 * math.cos(b))]; m.sheet(Q, 't_cloth'); m.sheet([q * V(.95, .95, 1) for q in (Q[1], Q[0], Q[3], Q[2])], 'c_purple')
        with m.on(B['hips']): m.loft([(0, .02, .16, .33, .29), (0, .015, .45, .275, .22), (0, .01, .80, .218, .16)], 'c_dark', n=8, sq=2.4, caps=(True, False), capt='void', front='t_hem')
        for s in (-1, 1): pad(m, s, 'platedark', .175, .09, 'gold', layers=2, spike='magic', out=.05)
        with m.on(B['head']):
            hair(m, 'h_grey', 'long'); m.loft([(0, -.004, 1.62, .232, .226), (0, -.004, 1.675, .232, .226)], 'gold', n=8, sq=2.3, caps=(False, False))
            for i in range(7): a = math.radians(-120 + 40 * i); m.loft([(math.sin(a) * .225, -math.cos(a) * .22, 1.66, .032), (math.sin(a) * .25, -math.cos(a) * .245, 1.80 + (.08 if i % 2 else 0), 0)], 'gold', n=4)
        cape(m, 't_hem', .40, 1.08, z=1.26, y=.18, flare=1.5)
        def scythe(m):
            m.loft([(0, 0, -.62, .028), (0, 0, 1.02, .034)], 'deadbark', n=5); m.ball((0, 0, 1.03), .06, 'gold', n=5, rows=1)
            with m.at((0, 0, 0), rz(-90)): m.plate([(0, .92), (.24, .96), (.50, .84), (.70, .56), (.60, .98), (.34, 1.16), (0, 1.12)], .035, 'blade', edge='magic')
        hold(m, HANDR, B['weaponR'], scythe)
    return m, 'hero', 'attack'

# ---------------------------------------------------------------- big folk (long arms, stooped)

BR = rigs.BRUTE
def big(m, skin, face, chest=None, pants='l_brown', belly=.05, boots=None, nose=True, jaw=None):
    """A stooped giant: huge shoulders, long arms, short legs."""
    sk = skin; q = lambda k, s: V(s * BR[k][0], BR[k][1], BR[k][2])
    with m.on(B['hips']): m.loft([(0, .06, .72, .27, .22), (0, .06, .95, .315, .26)], pants, n=8, sq=2.6, caps=(True, False))
    with m.on(B['chest']):
        m.loft([(0, .05, .88, .315, .265), (0, .0 - belly, 1.08, .37 + belly * .5, .30 + belly), (0, -.02, 1.32, .44, .31), (0, -.02, 1.52, .47, .30), (0, .0, 1.70, .31, .24), (0, -.06, 1.80, .14, .13)], chest or sk, n=8, sq=2.7, caps=(False, True))
    with m.on(B['head']):
        m.loft([(0, -.28, 1.545, .14, .13), (0, -.30, 1.60, .225, .20), (0, -.29, 1.74, .235, .225), (0, -.26, 1.90, .20, .205), (0, -.22, 1.99, .11, .12), (0, -.22, 2.01, 0)], sk, n=8, sq=2.4, front=face, caps=(True, False))
        if nose: m.loft([(0, -.545, 1.69, .06, .05), (0, -.56, 1.73, .068, .075), (0, -.505, 1.85, .032, .02)], sk, n=5)
    for s, S in ((-1, 'R'), (1, 'L')):
        a, e, h = q('sh', s), q('el', s), q('ha', s); d = norm(h - e)
        with m.on(B['arm' + S]): m.tube([a + (-s * .06, 0, .10), a - (0, 0, .07), e], [.13, .185, .125], sk, n=7, caps=(True, False), up=(0, 1, 0))
        with m.on(B['fore' + S]):
            m.tube([e + (0, 0, .05), e - (0, 0, .11), h - d * .06], [.11, .155, .105], sk, n=7)
            m.loft([(h[0], h[1], h[2] - .15, .08, .095), (h[0], h[1], h[2] - .04, .125, .145), (h[0], h[1], h[2] + .10, .09, .105)], sk, n=6, sq=2.8); m.box((.075, .10, .15), sk, (h[0] - s * .09, h[1] - .11, h[2] + .02))
        a, e, h = q('hip', s), q('kn', s), q('an', s)
        with m.on(B['thigh' + S]): m.tube([a + (0, 0, .04), a - (0, 0, .10), e], [.16, .195, .14], pants, n=7, caps=(False, True), up=(0, 1, 0))
        with m.on(B['shin' + S]): m.tube([e + (0, 0, .05), e - (0, 0, .10), h], [.125, .155, .115], boots or sk, n=7, up=(0, 1, 0))
        with m.on(B['foot' + S]):
            m.loft([(h[0], h[1] - .08, 0, .15, .23), (h[0], h[1] - .07, .09, .148, .22), (h[0], h[1] + .01, .20, .11, .13)], boots or sk, n=8, sq=2.9)
            if not boots:
                for t in (-1, 0, 1): m.box((.075, .07, .065), 'horn', (h[0] + t * .085, h[1] - .30, .035), taper=(.8, .8))
BHR, BHL = V(-BR['ha'][0], *BR['ha'][1:]), V(*BR['ha'])
def bpad(m, s, tile, r=.25, trim=None, spike=None, z=1.63):
    with m.on(B['armR' if s < 0 else 'armL']), m.at((s * .55, -.03, z), ry(s * 26)):
        m.loft([(0, 0, -.15, r * 1.02), (0, 0, -.03, r), (0, 0, .14, r * .6), (0, 0, .18, 0)], tile, n=8, caps=(True, False), capt='void')
        if trim: m.loft([(0, 0, -.17, r * 1.09), (0, 0, -.10, r * 1.08)], trim, n=8, capt='void')
        if spike:
            for a in (-1, 0, 1): m.loft([(s * .03, a * .12, .08, .05), (s * .09, a * .16, .32, 0)], spike, n=4, caps=(False, False))
def tusks(m, tile='bone', L=.12):
    for s in (-1, 1): m.tube([(s * .11, -.475, 1.625), (s * .135, -.53, 1.67), (s * .14, -.53, 1.67 + L)], [.034, .032, 0], tile, n=5)

def rebel_brute():
    m = Model('rebel-brute'); big(m, 'skin_l', 'face_mean', pants='c_dark', belly=.09, boots='l_dark')
    with m.on(B['chest']):
        m.loft([(0, -.01, .90, .345, .33), (0, -.02, 1.02, .385, .37)], 'l_stud', n=8, sq=2.7, caps=(False, False)); m.box((.17, .04, .15), 'irondark', (0, -.40, .97))
        for a, b in (((-.36, -.27, 1.62), (.27, -.385, 1.02)),): m.beam(a, b, .12, .05, 'l_dark', up=(0, -1, 0)); m.beam((-.36, .27, 1.62), (.27, .33, 1.02), .12, .05, 'l_dark', up=(0, 1, 0))
    with m.on(B['hips']): m.box((.34, .05, .46), 't_hem', (0, -.33, .72), shear=(0, .08), taper=(.85, 1)); m.box((.34, .05, .42), 't_hem', (0, .36, .74), shear=(0, -.08), taper=(.85, 1))
    with m.on(B['head']): m.loft([(0, -.23, 1.88, .225, .225), (0, -.215, 1.975, .165, .17), (0, -.21, 2.04, .0)], 't_cloth', n=8, sq=2.4, caps=(False, False)); m.box((.09, .05, .24), 't_cloth', (.06, .03, 1.80), shear=(-.03, -.05)); m.loft([(0, -.42, 1.50, .11, .09), (0, -.42, 1.63, .21, .115), (0, -.40, 1.68, .215, .10)], 'h_black', n=6)
    bpad(m, -1, 'irondark', .26, 'redmetal', 'iron')
    for S, h in (('foreR', BHR), ('foreL', BHL)):
        with m.on(B[S]): m.loft([(h[0] * .985, h[1] + .02, h[2] + .10, .125), (h[0] * .975, h[1] + .05, h[2] + .27, .155)], 'l_dark', n=7)
    with m.on(B['weaponR']), m.at(BHR, FWD, 1.42): club(m, .92, .125, 'wood', 'iron')
    return m, 'brute', 'attack'

def troll():
    m = Model('troll'); big(m, 'skin_troll', 'face_troll', pants='l_brown', belly=.06)
    with m.on(B['chest']): m.loft([(0, .06, 1.42, .43, .30), (0, .08, 1.60, .40, .29), (0, .06, 1.79, .22, .20)], 'f_moss', n=9, sq=2.4, capt='f_moss'); m.loft([(0, -.01, .90, .345, .325), (0, -.01, 1.00, .375, .345)], 'rope', n=8, sq=2.7, caps=(False, False))
    with m.on(B['hips']): m.box((.40, .05, .44), 't_hem', (0, -.30, .72), shear=(0, .06), taper=(.85, 1)); m.box((.40, .05, .40), 'f_moss', (0, .34, .74), shear=(0, -.06), taper=(.85, 1))
    with m.on(B['head']): mossy(m); tusks(m); bigears(m)
    with m.on(B['weaponR']), m.at(BHR + V(0, -.19, .0), scale=2.1): stone(m, .12, 'mossrock')
    return m, 'brute', 'throw'
def bigears(m, skin='skin_troll'):
    for s in (-1, 1): m.loft([(s * .22, -.24, 1.72, .035, .075), (s * .33, -.20, 1.80, .03, .08), (s * .47, -.12, 1.90, 0, 0)], skin, n=5, auto=True)
def mossy(m, tile='f_moss'):
    m.loft([(0, -.17, 1.78, .245, .185), (0, -.20, 1.92, .225, .21), (0, -.20, 2.05, .10, .12)], tile, n=8, caps=(True, True))
    for i, (y, z) in enumerate(((-.33, 2.03), (-.18, 2.09), (-.02, 2.02), (.08, 1.90))):
        with m.at((0, y, z - .06), rx(-(-24 + 30 * i))): m.loft([(0, 0, 0, .09, .07), (0, 0, .20, 0)], tile, n=5, caps=(False, False))

def troll_berserker():
    m = Model('troll-berserker'); big(m, 'skin_troll', 'face_trollw', pants='f_brown', belly=.03)
    with m.on(B['chest']):
        m.loft([(0, -.01, .90, .335, .305), (0, -.01, 1.02, .365, .325)], 'l_dark', n=8, sq=2.7, caps=(False, False)); m.ball((0, -.35, .96), (.09, .05, .10), 'bone', n=6, rows=1)
        for i in range(4): a = math.radians(-54 + 36 * i); m.loft([(math.sin(a) * .36, -.03 - math.cos(a) * .325, 1.43 - .10 * math.cos(a), 0), (math.sin(a) * .34, -.03 - math.cos(a) * .305, 1.60 - .10 * math.cos(a), .04)], 'bone', n=4)
        for s in (-1, 1):                                          # painted slashes on the ribs
            for k in range(1 if s > 0 else 2): m.beam((s * .16, -.375 + .01 * k, 1.36 - .13 * k), (s * .33, -.30, 1.30 - .13 * k), .055, .03, 'p_red', up=(0, -1, 0), caps=False)
    with m.on(B['hips']): m.box((.40, .05, .46), 't_hem', (0, -.30, .71), shear=(0, .06), taper=(.85, 1)); m.box((.40, .05, .42), 't_hem', (0, .34, .73), shear=(0, -.06), taper=(.85, 1))
    with m.on(B['head']):
        tusks(m, L=.17); bigears(m)
        for i, (y, z) in enumerate(((-.39, 2.0), (-.25, 2.06), (-.10, 2.01), (.02, 1.88))):
            with m.at((0, y, z - .06), rx(-(-22 + 24 * i))): m.loft([(0, 0, 0, .065, .095), (0, 0, .36, .02, .06)], 'h_red', n=4)
    for s in (-1, 1): bpad(m, s, 'f_brown', .235, None, 'bone')
    for S, h in (('foreR', BHR), ('foreL', BHL)):
        with m.on(B[S]): m.loft([(h[0] * .985, h[1] + .02, h[2] + .10, .125), (h[0] * .975, h[1] + .05, h[2] + .27, .160)], 'l_stud', n=6, caps=(True, False))
    for S, h in (('weaponR', BHR), ('weaponL', BHL)):
        with m.on(B[S]), m.at(h, FWD, 1.45): axe(m, .62, .23, 'iron')
    return m, 'brute', 'throw'

def troll_warlord():
    m = Model('troll-warlord')
    with m.at(scale=1.18):
        big(m, 'skin_troll', 'face_trollw', pants='l_dark', belly=.05, boots='irondark')
        with m.on(B['chest']):
            m.loft([(0, -.01, .98, .375, .335), (0, -.025, 1.30, .455, .345), (0, -.02, 1.50, .475, .325)], 'platedark', n=8, sq=2.7, caps=(False, False)); m.loft([(0, -.01, .90, .345, .325), (0, -.01, 1.02, .385, .355)], 'gold', n=8, sq=2.7, caps=(False, False)); m.ball((0, -.375, 1.30), (.12, .05, .13), 'bone', n=6, rows=2)
            m.loft([(0, .06, 1.52, .47, .33), (0, .07, 1.67, .43, .31), (0, .04, 1.84, .24, .22)], 'f_white', n=10, sq=2.4, capt='f_white')
        with m.on(B['hips']): m.box((.44, .05, .54), 't_tabard', (0, -.32, .68), shear=(0, .07), taper=(.85, 1)); m.box((.44, .05, .50), 't_hem', (0, .35, .70), shear=(0, -.07), taper=(.85, 1))
        with m.on(B['head']):
            tusks(m, 'gold', .19); bigears(m); m.loft([(0, -.23, 1.86, .250, .245), (0, -.23, 1.96, .235, .235), (0, -.22, 2.06, .12, .13)], 'irondark', n=8, sq=2.4, capt='irondark'); m.loft([(0, -.235, 1.85, .262, .257), (0, -.235, 1.905, .260, .255)], 'gold', n=8, sq=2.4)
            for s in (-1, 1):                                      # antlers
                m.tube([(s * .17, -.18, 1.98), (s * .34, -.12, 2.12), (s * .43, -.14, 2.32), (s * .38, -.20, 2.50)], [.06, .052, .04, 0], 'horn', n=5); m.tube([(s * .36, -.12, 2.15), (s * .56, -.18, 2.28)], [.04, 0], 'horn', n=4)
        for s in (-1, 1): bpad(m, s, 'platedark', .275, 'gold', 'bone')
        for S, h in (('foreR', BHR), ('foreL', BHL)):
            with m.on(B[S]): m.loft([(h[0] * .985, h[1] + .02, h[2] + .10, .130), (h[0] * .975, h[1] + .05, h[2] + .29, .168)], 'gold', n=7)
        with m.at((0, .02, 0), scale=(1.42, 1.25, 1.36)): cape(m, 't_hem', .34, 1.0, z=1.25, y=.22)
        with m.on(B['weaponR']), m.at(BHR, FWD, 1.5): spear(m, 1.75, .56, .42, 'iron', .13); m.loft([(0, 0, .86, .05), (0, 0, .97, .06)], 'gold', n=6)
    return m, 'warlord', 'throw'
