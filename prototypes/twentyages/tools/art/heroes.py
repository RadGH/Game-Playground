"""Batch 2: heroes, hired fighters, bone servants, shopkeepers and townsfolk."""
import math
from kitmath import V, norm, rx, ry, rz, aim
from kit import Model, circle
from gear import *
from people import *
import people as P, creatures as C, rigs

BIG = 2.1 / 1.8                                                   # heroes are 2.1 m tall and use the `hero` skeleton

# ---------------------------------------------------------------- shared parts
def robed(m, skin='l', face=None, robe='c_dark', front=None, sleeve=None, glove=None, cuff=None, beltt='gold', buckle='gold', w=1.0, belly=0, bottom=.13, flare=.33, hem=None, boots='l_dark', ears=True, nose=True, headless=False, armk=1.0, chest=None):
    """A person in a long robe with wide sleeves."""
    sk = 'skin_' + skin; sleeve = sleeve or robe
    with m.on(B['chest']): torso(m, chest or robe, front, w, belly=belly); neck(m, sk); belt(m, beltt, buckle, w, belly)
    with m.on(B['hips']):
        m.loft([(0, .02, bottom, flare, flare * .90), (0, .015, .45, flare * .82, flare * .76 + belly * .4), (0, .01, .80, .222 * w + belly * .5, .165 + belly)], robe, n=8, sq=2.4, caps=(True, False), capt='void', front=front)
        if hem: m.loft([(0, .02, bottom - .015, flare * 1.03, flare * .93), (0, .02, bottom + .055, flare * 1.01, flare * .91)], hem, n=8, sq=2.4, caps=(False, False))
    if not headless:
        with m.on(B['head']): head(m, face or 'face_' + skin, sk, ears=ears, nose=nose)
    for s in (-1, 1):
        S = 'R' if s < 0 else 'L'; a, e, h = side('sh', s), side('el', s), side('ha', s); d = norm(h - e)
        with m.on(B['arm' + S]): m.tube([a + (0, 0, .05), a - (0, 0, .06), e + (0, 0, .02)], [.080 * armk, .112 * armk, .088 * armk], sleeve, n=6, caps=(True, False), up=(0, 1, 0))
        with m.on(B['fore' + S]):
            m.tube([e + (0, 0, .035), h - d * .07], [.092 * armk, .132 * armk], sleeve, n=6, caps=(True, True), capt='void')
            if cuff: m.tube([h - d * .115, h - d * .06], [.133 * armk, .142 * armk], cuff, n=6, caps=(False, False))
            m.loft([(h[0], h[1], h[2] - .085, .052, .062), (h[0], h[1], h[2] - .01, .080, .088), (h[0], h[1], h[2] + .065, .060, .070)], glove or sk, n=5, sq=2.8)
        q = side('an', s); k = side('kn', s)
        with m.on(B['shin' + S]): m.tube([k - (0, 0, .10), q], [.090, .075], boots, n=5, caps=(False, True), up=(0, 1, 0))
        with m.on(B['foot' + S]): m.loft([(q[0], q[1] - .06, 0, .088, .160), (q[0], q[1] - .025, .14, .072, .110)], boots, n=6, sq=2.8)

def mantle(m, tile, trim=None, low=1.10, r=.355, n=8, top=.19):
    """A short cloak round the shoulders."""
    m.loft([(0, .01, low, r, r * .66), (0, .015, low + .11, r * .93, r * .62), (0, .02, 1.315, top, top * .87)], tile, n=n, sq=2.5, caps=(True, True), capt=tile)
    if trim: m.loft([(0, .01, low - .02, r * 1.03, r * .69), (0, .01, low + .025, r * 1.02, r * .68)], trim, n=n, sq=2.5, caps=(False, False))

def pole(m, L=1.0, back=.62, tile='wood', r=.030, bands='gold'):
    m.loft([(0, 0, -back, r), (0, 0, L, r * 1.1)], tile, n=5)
    if bands:
        m.loft([(0, 0, -back - .02, r * 1.7), (0, 0, -back + .09, r * 1.4)], bands, n=5); m.loft([(0, 0, L - .14, r * 1.4), (0, 0, L, r * 1.9)], bands, n=5)

def crystal_staff(m, L=.92, gem='magic', tile='wood', metal='gold', r=.105, claws=4):
    pole(m, L, .62, tile, .032, metal)
    m.loft([(0, 0, L + .02, 0), (0, 0, L + .02 + r, r * .92), (0, 0, L + .02 + r * 2.7, 0)], gem, n=6, caps=(False, False))
    for k in range(claws):
        a = 2 * math.pi * k / claws + .4; c, s = math.cos(a), math.sin(a); m.tube([(c * .03, s * .03, L - .02), (c * r * 1.45, s * r * 1.45, L + r * .9), (c * r * .95, s * r * .95, L + r * 2.3)], [.024, .026, 0], metal, n=4)

def skull(m, c=(0, 0, 0), k=1.0, eyes='glowgreen'):
    with m.at(c, scale=k):
        m.loft([(0, -.03, -.13, .055, .05), (0, -.03, -.06, .07, .075), (0, 0, .02, .11, .12), (0, .01, .10, .085, .095), (0, .01, .13, 0)], 'bone', n=7, caps=(True, False))
        for s in (-1, 1): m.box((.050, .03, .045), eyes, (s * .042, -.104, .040), faces='yxXZz')

def beads(m, c, r, n, tile='wood', ball=.035, z=0, a0=-150, a1=-30, dip=.12):
    for i in range(n): t = i / (n - 1); a = math.radians(a0 + (a1 - a0) * t); m.ball((c[0] + math.cos(a) * r[0], c[1] + math.sin(a) * r[1], c[2] - dip * math.sin(math.pi * t)), ball, tile, n=5, rows=1)

def longbow(m, H=.80, tile='gold', limb='wood'):
    with m.on(B['weaponL']), m.at(HANDL):
        for s in (1, -1):
            m.tube([(0, 0, 0), (0, .02, s * H * .32), (0, .13, s * H * .70), (0, .20, s * H * .92), (0, .10, s * H * 1.10)], [.046, .048, .040, .030, 0], limb, n=5); m.loft([(0, .012, s * H * .22, .058), (0, .04, s * H * .36, .055)], tile, n=5, auto=True, caps=(False, False)); m.loft([(0, .17, s * H * .83, .042), (0, .20, s * H * .92, .038)], tile, n=5, auto=True, caps=(False, False))
        m.loft([(0, 0, -.09, .055), (0, 0, .09, .055)], 'l_dark', n=5); m.box((.009, .009, H * 1.84), 'white', (0, .195, 0), faces='xXyY')

def crown_band(m, tile='gold', z=1.60, gem='t_plain', k=1.0):
    m.loft([(0, -.004, z, .232 * k, .226 * k), (0, -.004, z + .06, .232 * k, .226 * k)], tile, n=8, sq=2.3, caps=(False, False))
    if gem: m.ball((0, -.235 * k, z + .03), (.04, .03, .05), gem, n=6, rows=1)

# ---------------------------------------------------------------- heroes
def ranger():
    m = Model('ranger')
    with m.at(scale=BIG):
        basic(m, 't', 'face_t', shirt='l_brown', sleeve='c_green', fore='l_dark', pants='c_brown', boots='l_brown', foot='l_dark', glove='l_dark', cuff='gold', bootcuff='gold', buckle='gold', ears=False, armk=1.06)
        with m.on(B['hips']):
            skirt(m, 'c_green', flare=.29, bottom=.47)
            for s in (-1, 1): m.box((.17, .03, .40), 't_hem', (s * .115, -.235, .60), shear=(0, .07), taper=(.85, 1))
        with m.on(B['chest']): mantle(m, 't_hem'); m.ball((0, -.235, 1.21), (.055, .035, .055), 'gold', n=6, rows=1); m.beam((-.22, -.21, 1.10), (.19, -.195, .84), .06, .03, 'l_dark', up=(0, -1, 0))
        with m.on(B['head']):
            hood(m, 't_cloth', k=1.03); m.loft([(0, -.232, 1.62, .03, .02), (0, -.24, 1.72, .045, .02), (0, -.17, 1.86, 0, 0)], 'gold', n=4)
            for s in (-1, 1):                                      # golden leaves on the hood
                with m.at((s * .21, -.02, 1.64), rz(s * 68) @ rx(-24)): m.plate([(-.05, 0), (.05, 0), (.085, .14), (0, .38), (-.085, .14)], .02, 'gold')
        for s in (-1, 1):
            with m.on(B['armR' if s < 0 else 'armL']):
                for i in range(3):
                    with m.at((s * (.335 + .025 * i), .01, 1.245 - .075 * i), ry(s * (38 + 12 * i))): m.loft([(0, 0, -.05, .155 - .012 * i), (0, 0, .03, .115 - .012 * i), (0, 0, .055, 0)], 'leaf_oak' if i != 1 else 'gold', n=6, caps=(False, False))
        cape(m, 't_hem', .37, 1.04, z=1.28, y=.20, inner='c_green')
        with m.on(B['back']): quiver(m, (-.10, .33, 1.12), ry(-24), 'l_dark', 5)
        longbow(m, .68); hold(m, HANDR, B['weaponR'], arrow, .80)
    return m, 'hero', 'shoot'

def necromancer():
    m = Model('necromancer')
    with m.at(scale=BIG):
        robed(m, 'dead', 'face_dead', robe='c_dark', front='c_dark', sleeve='c_dark', cuff='bone', beltt='bone', buckle='glowgreen', glove='skin_dead', ears=False, bottom=.10, flare=.36, hem='t_plain')
        with m.on(B['hips']): m.box((.25, .035, .58), 't_hem', (0, -.27, .50), shear=(0, .09), taper=(.8, 1))
        with m.on(B['chest']):
            mantle(m, 'f_grey', r=.37)
            for i in range(4): z = 1.05 - .07 * i; [m.tube([(s * .03, -.225 + .01 * i, z), (s * .13, -.215 + .01 * i, z + .02), (s * .22, -.13, z + .045)], [.022, .022, .010], 'bone', n=4) for s in (-1, 1)]    # ribs worn as armour
            for i in range(5):                                      # a fan of bone spikes behind the neck
                a = math.radians(-64 + 32 * i); m.tube([(math.sin(a) * .16, .15, 1.24), (math.sin(a) * .33, .23, 1.36 + .16 * math.cos(a)), (math.sin(a) * .44, .16, 1.46 + .30 * math.cos(a))], [.045, .035, 0], 'bone', n=4)
        with m.on(B['head']):
            hood(m, 'c_dark', k=1.04); m.loft([(0, -.13, 1.62, .205, .115), (0, -.12, 1.74, .165, .115), (0, -.10, 1.80, .06, .06)], 'bone', n=7, sq=2.4); [m.box((.07, .03, .05), 'void', (s * .085, -.232, 1.68)) for s in (-1, 1)]     # half a skull as a mask
            for s in (-1, 1): m.tube([(s * .19, -.02, 1.70), (s * .32, .0, 1.80), (s * .33, -.04, 1.98), (s * .24, -.10, 2.10)], [.055, .045, .032, 0], 'horn', n=5)
        for s in (-1, 1):
            with m.on(B['armR' if s < 0 else 'armL']), m.at((s * .36, 0, 1.27), ry(s * 20)): skull(m, (0, -.02, 0), 1.15)
        cape(m, 't_hem', .39, 1.08, z=1.26, y=.20, flare=1.5, inner='c_purple')
        def st(m):
            pole(m, .95, .62, 'deadbark', .034, 'bone'); skull(m, (0, 0, 1.08), 1.15); [m.tube([(s * .06, .02, 1.12), (s * .20, .0, 1.18), (s * .23, -.03, 1.36)], [.035, .030, 0], 'horn', n=4) for s in (-1, 1)]; m.loft([(0, 0, 1.22, .05), (0, 0, 1.31, .075), (0, .02, 1.50, 0)], 'glowgreen', n=5)
        hold(m, HANDR, B['weaponR'], st)
        with m.on(B['weaponL']), m.at(HANDL + V(0, -.12, .05)): m.box((.24, .09, .30), 'l_dark', (0, 0, 0)); m.box((.21, .10, .26), 'parch', (.015, 0, 0)); m.box((.10, .02, .10), 'bone', (0, -.052, 0))
    return m, 'hero', 'attack'

def monk():
    m = Model('monk')
    with m.at(scale=BIG):
        basic(m, 't', 'face_t', shirt='skin_t', sleeve='skin_t', fore='c_linen', pants='c_linen', boots='c_linen', foot='l_brown', cuff='gold', beltt='gold', buckle=None, armk=1.20, w=1.08, bootcuff='gold')
        with m.on(B['chest']):                                     # one-shouldered wrap in team colours
            m.loft([(0, -.004, .82, .245, .176), (0, -.006, .98, .275, .192)], 't_cloth', n=8, sq=2.7, caps=(False, False)); m.beam((.27, -.175, 1.19), (-.20, -.205, .92), .23, .05, 't_cloth', up=(0, -1, 0)); m.beam((.27, .16, 1.19), (-.20, .19, .92), .23, .05, 't_cloth', up=(0, 1, 0)); m.loft([(.10, .0, 1.20, .13, .215), (.31, .0, 1.18, .10, .19)], 't_cloth', n=6, auto=True)
            for i in range(9): a = math.radians(-172 + 164 * i / 8); m.ball((math.cos(a) * .25, math.sin(a) * .235 - .035, 1.255 - .13 * math.sin(math.pi * i / 8)), .062, 'gold' if i == 4 else 'wood', n=6, rows=1)
        with m.on(B['hips']): skirt(m, 't_hem', flare=.33, bottom=.36, d=.95); m.beam((.10, -.21, .80), (.13, -.31, .42), .09, .03, 'gold', up=(0, -1, 0)); m.beam((.02, -.21, .80), (.0, -.31, .46), .09, .03, 'gold', up=(0, -1, 0))
        with m.on(B['head']):
            m.ball((0, .06, 1.72), (.10, .10, .06), 'h_black', n=6, rows=1); m.tube([(0, .10, 1.75), (0, .26, 1.74), (0, .33, 1.52), (0, .31, 1.24)], [.05, .055, .05, 0], 'h_black', n=5); m.loft([(0, .215, 1.68, .072), (0, .275, 1.70, .072)], 'gold', n=6, auto=True); m.ball((0, -.215, 1.63), .022, 'p_red', n=5, rows=1)
            m.loft([(0, -.16, 1.16, 0, 0), (0, -.19, 1.32, .07, .05), (0, -.185, 1.40, .10, .055)], 'h_black', n=5)
        with m.on(B['back']):                                      # a travelling hat hangs on the back
            with m.at((0, .27, 1.10), rx(-72)): m.loft([(0, 0, 0, .33), (0, 0, .05, .30), (0, 0, .20, .05)], 'hay', n=10, capt='rope')
        def bo(m): pole(m, .98, .66, 'wood', .036, 'gold'); m.ball((0, 0, 1.02), .075, 'gold', n=7, rows=2); [m.loft([(0, 0, z, .05), (0, 0, z + .12, .05)], 't_plain', n=5, caps=(False, False)) for z in (.40, -.45)]
        hold(m, HANDR, B['weaponR'], bo)
    return m, 'hero', 'attack2'

def hero_cleric():
    m = Model('hero-cleric')
    with m.at(scale=BIG):
        robed(m, 'l', 'face_old', robe='c_white', front='c_white', cuff='gold', glove='iron', beltt='gold', buckle='t_plain', hem='gold', bottom=.12, flare=.345, boots='plate')
        with m.on(B['chest']):
            m.loft([(0, -.012, .93, .245, .180), (0, -.022, 1.09, .305, .224), (0, -.005, 1.22, .25, .197)], 'plate', n=8, sq=2.7, caps=(False, False), front='t_shield'); m.loft([(0, 0, 1.225, .20, .175), (0, .01, 1.36, .225, .21)], 'gold', n=8, caps=(False, False))
        with m.on(B['hips']): m.box((.25, .035, .62), 't_hem', (0, -.265, .485), shear=(0, .085), taper=(.8, 1)); [m.beam((s * .165, -.215, .78), (s * .205, -.285, .20), .055, .03, 'gold', up=(0, -1, 0)) for s in (-1, 1)]
        for s in (-1, 1): pad(m, s, 'plate', .205, .095, 'gold', layers=2, out=.07, z=1.24)
        with m.on(B['head']):
            hair(m, 'h_grey', 'none', 'full'); m.loft([(0, .035, 1.44, .222, .185), (0, .02, 1.58, .226, .205)], 'h_grey', n=8, sq=2.3, caps=(True, False)); crown_band(m, 'gold', 1.585, 't_plain', 1.05)
            m.loft([(0, .0, 1.62, .235, .225), (0, .0, 1.80, .235, .185), (0, .0, 1.98, .12, .10), (0, 0, 2.06, 0)], 'c_white', n=8, sq=2.3, caps=(False, False), front='c_white'); m.beam((0, -.236, 1.67), (0, -.115, 2.0), .05, .035, 'gold', up=(0, -1, 0)); m.beam((-.10, -.196, 1.82), (.10, -.196, 1.82), .05, .05, 'gold', up=(0, -1, 0))
            # a halo of gold rays
            c = [V(math.cos(a) * .36, .20, 1.70 + math.sin(a) * .36) for a in (math.radians(-20 + 22 * i) for i in range(11))]; [m.beam(a, b, .045, .03, 'gold', caps=False) for a, b in zip(c, c[1:])]
            for i in range(1, 10, 2): d = norm(c[i] - V(0, .20, 1.70)); m.loft([(*c[i], .035), (*(c[i] + d * .15), 0)], 'gold', n=4, auto=True)
        cape(m, 't_hem', .39, 1.10, z=1.28, y=.20, inner='c_white')
        def st(m): pole(m, .93, .62, 'white', .034, 'gold'); m.ball((0, 0, 1.0), .105, 'glowyellow', n=7, rows=2); [m.loft([(0, s * .12, 1.0, .04), (0, s * .30, 1.0, 0)], 'gold', n=4, auto=True) for s in (-1, 1)]; m.loft([(0, 0, 1.12, .045), (0, 0, 1.34, 0)], 'gold', n=4)
        hold(m, HANDR, B['weaponR'], st); shield(m, HANDL, B['weaponL'], ROUND(.29, 10), 't_shield', 'gold', .07, None)
    return m, 'hero', 'attack'

def wizard():
    m = Model('wizard')
    with m.at(scale=BIG):
        robed(m, 'l', 'face_old', robe='t_star', front='t_star', cuff='gold', beltt='gold', buckle='magic', hem='gold', bottom=.10, flare=.36)
        with m.on(B['chest']): mantle(m, 't_cloth', 'gold', r=.375); m.ball((0, -.245, 1.17), (.055, .04, .065), 'magic', n=6, rows=1); m.box((.12, .12, .16), 'book', (.27, -.05, .72)); [m.loft([(x, -.215, .66, .032), (x, -.215, .74, .032), (x, -.215, .78, .014)], g, n=5) for x, g in ((-.13, 'glowgreen'), (-.21, 'p_red'))]
        with m.on(B['head']):
            m.loft([(0, .055, 1.30, .225, .165), (0, .040, 1.60, .222, .195)], 'h_grey', n=8, sq=2.3, caps=(True, False)); m.loft([(0, -.27, .78, 0, 0), (0, -.235, .98, .085, .055), (0, -.17, 1.24, .150, .095), (0, -.125, 1.42, .185, .090)], 'h_grey', n=6); [m.tube([(s * .02, -.225, 1.42), (s * .13, -.235, 1.39), (s * .20, -.22, 1.28)], [.035, .032, 0], 'h_grey', n=4) for s in (-1, 1)]
            m.loft([(0, -.01, 1.645, .44, .42), (0, 0, 1.69, .40, .39), (0, 0, 1.71, .235, .23)], 't_star', n=10, caps=(True, False), capt='t_plain'); m.loft([(0, 0, 1.70, .235, .23), (0, .01, 1.90, .175, .17), (.02, .06, 2.12, .105, .10), (.05, .17, 2.28, .055, .055), (.07, .29, 2.27, 0, 0)], 't_star', n=8, caps=(False, False)); m.loft([(0, 0, 1.70, .245, .24), (0, 0, 1.765, .232, .227)], 'gold', n=8, caps=(False, False))
            m.ball((0, -.25, 1.735), (.045, .03, .05), 'magic', n=6, rows=1)
        cape(m, 't_hem', .39, 1.08, z=1.26, y=.20, flare=1.5, inner='c_purple')
        hold(m, HANDR, B['weaponR'], crystal_staff, .96, 'magic', 'wood', 'gold', .125)
        with m.on(B['weaponL']), m.at(HANDL + V(0, -.10, .12)): m.ball((0, 0, 0), .10, 'magic', n=7, rows=2)
    return m, 'hero', 'attack'

def trader():
    m = Model('trader')
    with m.at(scale=BIG):
        basic(m, 't', 'face_k', shirt='c_white', sleeve='t_cloth', fore='t_cloth', pants='c_purple', boots='l_brown', cuff='gold', glove=None, beltt='gold', buckle='p_red', belly=.07, w=1.10, armk=1.08)
        with m.on(B['chest']): m.loft([(0, .035, .80, .265, .215), (0, .02, .95, .300, .235), (0, .01, 1.10, .320, .215), (0, .01, 1.23, .265, .19)], 't_cloth', n=8, sq=2.7, caps=(False, False), front='c_white'); m.loft([(0, .015, 1.17, .30, .215), (0, .02, 1.32, .18, .165)], 'f_white', n=8, sq=2.5); beads(m, (0, -.03, 1.12), (.17, .20), 5, 'gold', .035)
        with m.on(B['hips']): m.loft([(0, .06, .34, .345, .28), (0, .02, .80, .255, .225)], 't_hem', n=8, sq=2.5, caps=(True, False), capt='void', front='c_purple'); m.loft([(.27, -.10, .55, .08), (.27, -.10, .66, .095), (.27, -.10, .74, .035), (.27, -.10, .78, .055)], 'l_tan', n=6)
        with m.on(B['head']):
            hair(m, 'h_black', 'none', 'short'); [m.tube([(s * .02, -.225, 1.42), (s * .13, -.24, 1.40), (s * .20, -.24, 1.47)], [.03, .028, 0], 'h_black', n=4) for s in (-1, 1)]
            m.loft([(0, .01, 1.58, .245, .24), (0, .01, 1.66, .305, .30), (0, .01, 1.77, .27, .265), (0, .0, 1.88, .13, .13), (0, 0, 1.92, 0)], 't_stripe', n=9, caps=(True, False), wrap=2); m.ball((0, -.29, 1.70), (.055, .035, .065), 'p_red', n=6, rows=1); m.loft([(0, -.27, 1.74, .035, .02), (0, -.24, 1.92, .075, .02), (0, -.17, 2.10, 0, 0)], 'white', n=4)
        with m.on(B['back']):                                      # a pack as big as he is
            m.box((.50, .30, .56), 'l_brown', (0, .37, 1.02), taper=(.94, .9)); m.box((.53, .33, .12), 't_plate', (0, .37, 1.31)); m.loft([(-.36, .36, 1.45, .12), (.36, .36, 1.45, .12)], 't_stripe', n=7, auto=True, capt='canvas'); [m.box((.05, .34, .58), 'l_dark', (s * .15, .37, 1.02), faces='yYxX', taper=(1, .9)) for s in (-1, 1)]
            m.box((.12, .20, .24), 'crate', (.31, .37, .96)); m.loft([(-.31, .36, .80, .055), (-.31, .36, .94, .07), (-.31, .36, 1.0, .03), (-.31, .36, 1.06, .04)], 'glowgreen', n=6); m.beam((.30, .40, .80), (.34, .44, 1.78), .04, tile='wood'); m.loft([(.34, .42, 1.50, .06), (.34, .42, 1.62, .06)], 'fire', n=5); m.loft([(.34, .42, 1.62, .08), (.34, .42, 1.74, 0)], 'gold', n=5)
        with m.on(B['weaponR']), m.at(HANDR + V(0, -.10, 0)): m.ball((0, 0, 0), (.095, .095, .105), 'l_tan', n=6, rows=2); m.loft([(0, 0, .08, .035), (0, 0, .15, .06)], 'l_tan', n=6); m.loft([(0, 0, .085, .048), (0, 0, .11, .048)], 'gold', n=6, caps=(False, False))
    return m, 'hero', 'throw'

# ---------------------------------------------------------------- hired fighters (a purse on the hip, and a broad team sash)
def purse(m, s=1): m.loft([(s * .25, -.06, .60, .05), (s * .25, -.06, .68, .065), (s * .25, -.06, .75, .025), (s * .25, -.06, .78, .04)], 'l_tan', n=5, caps=(True, True))
def sash(m, s=1, y=-.205):
    P = [(s * .25, y + .05, 1.23), (s * .08, y - .025, 1.09), (-s * .20, y - .005, .85)]
    for a, b in zip(P, P[1:]): m.beam(a, b, .12, .04, 't_cloth', up=(0, -1, 0))

def merc_warrior():
    m = Model('mercenary-warrior'); basic(m, 't', 'face_mean', shirt='l_stud', sleeve='c_dark', fore='l_brown', pants='c_dark', boots='l_dark', glove='l_dark', buckle='iron')
    with m.on(B['hips']): skirt(m, 't_hem', flare=.29, bottom=.48); purse(m, -1)
    with m.on(B['chest']): sash(m)
    pad(m, -1, 'iron', .185, .10, None, layers=2, spike='iron', out=.05); pad(m, 1, 'f_brown', .16, .10)
    with m.on(B['head']): hair(m, 'h_black', 'none', 'short'); helm(m, 'irondark', 'bronze', 'nasal')
    hold(m, HANDR, B['weaponR'], axe, .84, .26, 'iron', 'wood'); shield(m, HANDL, B['weaponL'], ROUND(.27, 8), 't_shield', 'irondark', .05, None); return m, 'human', 'attack'

def merc_archer():
    m = Model('mercenary-archer'); basic(m, 'd', 'face_d', shirt='l_dark', sleeve='c_red', fore='l_brown', pants='c_brown', boots='l_brown', glove='l_tan')
    with m.on(B['hips']): skirt(m, 't_hem', flare=.28, bottom=.50); purse(m, -1)
    with m.on(B['chest']): sash(m); m.loft([(0, 0, 1.17, .22, .18), (0, 0, 1.31, .15, .145)], 't_plain', n=7, caps=(False, False))
    pad(m, 1, 'l_brown', .165, .10, 'bronze')
    with m.on(B['head']): m.loft([(0, .01, 1.56, .228, .222), (0, .01, 1.68, .215, .21), (0, .02, 1.78, .12, .12)], 't_cloth', n=8, sq=2.3, caps=(False, True)); m.tube([(.12, .20, 1.60), (.17, .28, 1.48), (.14, .30, 1.30)], [.05, .045, 0], 't_cloth', n=4)
    with m.on(B['back']): quiver(m, (-.08, .26, 1.10), ry(-22), 'l_brown', 4)
    bow(m, HANDL, B['weaponL'], .70, 'horn', None, .044, .22, .10); hold(m, HANDR, B['weaponR'], arrow); return m, 'human', 'shoot'

def merc_breaker():
    m = Model('mercenary-breaker'); basic(m, 'l', 'face_l2', shirt='c_linen', sleeve='skin_l', fore='l_dark', pants='c_brown', boots='l_dark', glove='l_dark', beltt='l_dark', buckle='iron', belly=.05, w=1.08, armk=1.22)
    with m.on(B['chest']): m.loft([(0, -.03, .86, .270, .225), (0, -.02, 1.02, .295, .225), (0, -.01, 1.14, .265, .20)], 'l_brown', n=8, sq=2.7, caps=(False, False)); [m.ball((-.15 + .10 * i, -.262, .90 - .0 * i), (.045, .035, .055), 'coal', n=5, rows=1) for i in range(4)]
    with m.on(B['hips']): skirt(m, 't_hem', flare=.30, bottom=.50, w=.24)
    with m.on(B['head']): hair(m, 'h_blond', 'none', 'full'); m.loft([(0, .0, 1.57, .228, .222), (0, .01, 1.70, .20, .20), (0, .01, 1.79, 0, 0)], 'l_brown', n=8, sq=2.3, caps=(False, False)); m.loft([(0, .0, 1.60, .238, .232), (0, 0, 1.64, .238, .232)], 't_plain', n=8, sq=2.3, caps=(False, False)); [m.ball((s * .09, -.21, 1.66), (.06, .035, .05), 'gold', n=6, rows=1) for s in (-1, 1)]
    with m.on(B['back']): m.loft([(0, .30, .78, .15), (0, .30, 1.00, .175), (0, .30, 1.22, .15)], 'staves', n=8, capt='wood'); m.tube([(0, .30, 1.22), (.04, .30, 1.34), (.10, .28, 1.38)], .014, 'rope', n=3); m.ball((.10, .28, 1.39), .035, 'fire', n=4, rows=1)
    hold(m, HANDR, B['weaponR'], hammer, .72, 'iron'); return m, 'human', 'throw'

def merc_cleric():
    m = Model('mercenary-cleric'); robed(m, 'l', 'face_l', robe='c_white', front='c_white', cuff='t_plain', beltt='l_brown', buckle='gold', hem='t_plain', bottom=.16, flare=.32, boots='l_brown', ears=False)
    with m.on(B['chest']): mantle(m, 't_hem')
    with m.on(B['hips']): m.box((.20, .03, .52), 't_tabard', (0, -.245, .52), shear=(0, .08), taper=(.85, 1)); purse(m, -1)
    with m.on(B['head']): hood(m, 'c_white', tail=False)
    def st(m): pole(m, .80, .60, 'wood', .030, None); m.box((.045, .30, .06), 'gold', (0, 0, .92)); m.box((.05, .065, .34), 'gold', (0, 0, .92)); m.ball((0, 0, .92), .06, 'glowyellow', n=6, rows=1)
    hold(m, HANDR, B['weaponR'], st); return m, 'human', 'cast'

def merc_defender():
    m = Model('mercenary-defender'); basic(m, 'l', 'face_l', shirt='iron', sleeve='chain', fore='iron', pants='chain', boots='iron', glove='l_dark', buckle='bronze', w=1.06, armk=1.05, nose=False, ears=False)
    with m.on(B['hips']): skirt(m, 't_hem', flare=.30, bottom=.45); purse(m, -1)
    with m.on(B['chest']): sash(m)
    for s in (-1, 1): pad(m, s, 'iron', .185, .10, 'bronze', out=.05)
    with m.on(B['head']): helm(m, 'irondark', 'bronze', 'full')
    hold(m, HANDR, B['weaponR'], spear, 1.45, .55, .32, 'iron', .075)
    T = [(-.27, -.46), (.27, -.46), (.30, .0), (.27, .46), (0, .54), (-.27, .46), (-.30, 0)]; shield(m, HANDL, B['weaponL'], T, 't_shield', 'bronze', .07, None, rimw=1.09); return m, 'human', 'attack'

def merc_berserker():
    m = Model('mercenary-berserker'); basic(m, 'l', 'face_mean', shirt='skin_l', sleeve='skin_l', fore='skin_l', pants='f_brown', boots='l_dark', cuff='irondark', beltt='l_dark', buckle='bone', w=1.10, armk=1.25)
    with m.on(B['hips']): skirt(m, 't_hem', flare=.29, bottom=.54, w=.235); purse(m, -1)
    with m.on(B['chest']): m.beam((.24, -.18, 1.21), (-.20, -.20, .88), .07, .035, 'l_dark', up=(0, -1, 0)); m.beam((-.24, -.18, 1.21), (.20, -.20, .88), .07, .035, 'l_dark', up=(0, -1, 0)); m.ball((0, -.225, 1.05), (.06, .035, .06), 'iron', n=6, rows=1); m.loft([(0, .03, 1.17, .345, .215), (0, .03, 1.31, .19, .165)], 'f_white', n=8, sq=2.5, caps=(True, True), capt='f_white')
    with m.on(B['head']):
        m.loft([(0, -.13, 1.25, .08, .06), (0, -.13, 1.36, .165, .095), (0, -.12, 1.42, .18, .08)], 'h_red', n=6)
        for i, (y, z) in enumerate(((-.13, 1.70), (0, 1.73), (.12, 1.69))):
            with m.at((0, y, z - .03), rx(20 - 28 * i)): m.loft([(0, 0, 0, .045, .075), (0, 0, .25, .015, .045)], 'h_red', n=4)
        [m.box((.05, .02, .17), 't_plain', (s * .10, -.222, 1.47)) for s in (-1, 1)]
    hold(m, HANDR, B['weaponR'], axe, .74, .25, 'iron', 'l_dark'); hold(m, HANDL, B['weaponL'], axe, .74, .25, 'iron', 'l_dark'); return m, 'human', 'attack'

def merc_ranger():
    m = Model('mercenary-ranger'); basic(m, 't', 'face_f', shirt='l_tan', sleeve='c_brown', fore='l_dark', pants='c_green', boots='f_brown', foot='l_brown', glove='l_dark', w=.94)
    with m.on(B['hips']): skirt(m, 't_hem', flare=.27, bottom=.50); purse(m, -1)
    with m.on(B['chest']): mantle(m, 'f_brown', r=.335); sash(m, 1, -.20)
    with m.on(B['head']):
        hair(m, 'h_red', 'long'); m.tube([(0, .18, 1.55), (0, .28, 1.42), (0, .27, 1.12)], [.08, .075, 0], 'h_red', n=5); crown_band(m, 't_plain', 1.60, None)
        with m.at((.20, .05, 1.64), rx(-30) @ ry(20)): m.plate([(-.03, 0), (.03, 0), (.05, .20), (0, .36), (-.05, .20)], .018, 't_plain')
    with m.on(B['back']): quiver(m, (-.08, .27, 1.10), ry(-22), 'l_dark', 3)
    bow(m, HANDL, B['weaponL'], .74, 'wood', None, .040, .20, .12); hold(m, HANDR, B['weaponR'], arrow); return m, 'human', 'shoot'

def merc_rogue():
    m = Model('mercenary-rogue'); basic(m, 'l', 'face_mean', shirt='l_dark', sleeve='c_dark', fore='l_dark', pants='c_dark', boots='l_dark', glove='l_dark', beltt='l_brown', buckle='iron', w=.95, ears=False)
    with m.on(B['hips']): skirt(m, 'c_dark', flare=.27, bottom=.52); m.box((.18, .03, .36), 't_hem', (0, -.222, .62), shear=(0, .07)); purse(m, -1)
    with m.on(B['chest']): mantle(m, 'c_dark', r=.34); [m.box((.035, .03, .13), 'blade', (-.09 + .09 * i, -.205, .97 - .035 * i)) for i in range(3)]
    with m.on(B['head']): hood(m, 'c_dark'); m.loft([(0, -.03, 1.29, .19, .185), (0, -.03, 1.43, .216, .216)], 't_cloth', n=8, sq=2.35, caps=(True, False)); m.tube([(.10, .20, 1.36), (.18, .30, 1.30), (.24, .42, 1.12)], [.045, .05, 0], 't_cloth', n=4)
    cape(m, 't_hem', .25, .60, flare=1.3)
    for h, b in ((HANDR, 'weaponR'), (HANDL, 'weaponL')): hold(m, h, B[b], sword, .56, .065, 'blade', 'iron', hilt=.18)
    return m, 'human', 'attack'

def merc_enchanter():
    m = Model('mercenary-enchanter'); robed(m, 'd', 'face_f_d', robe='c_purple', front='c_purple', cuff='gold', beltt='gold', buckle='magic', hem='gold', bottom=.14, flare=.33, w=.94, boots='l_dark')
    with m.on(B['hips']): m.box((.20, .03, .54), 't_hem', (0, -.25, .51), shear=(0, .08), taper=(.85, 1)); purse(m, -1)
    with m.on(B['chest']): mantle(m, 't_cloth', 'gold', r=.335)
    with m.on(B['head']): hair(m, 'h_black', 'long'); m.tube([(0, .12, 1.72), (0, .16, 1.88), (0, .20, 2.0), (0, .30, 2.02)], [.09, .075, .06, 0], 'h_black', n=5); crown_band(m, 'gold', 1.60, 'magic')
    hold(m, HANDR, B['weaponR'], crystal_staff, .74, 'magic', 'wood', 'gold', .085, 3)
    with m.on(B['weaponL']), m.at(HANDL + V(0, -.10, .10)): m.ball((0, 0, 0), .075, 'magic', n=6, rows=1)
    return m, 'human', 'cast'

def merc_night_rider():
    m = Model('mercenary-night-rider'); C.horse(m, 'coal_hide', 'h_black', 'irondark', 't_hem', 'l_brown'); C.rider_legs(m, 'c_dark', 'l_dark')
    with C.riding(), m.at((0, rigs.RDY, rigs.RDZ)):
        with m.on(P.B['chest']): torso(m, 'l_dark'); belt(m, 'l_brown', 'iron'); m.loft([(0, .01, 1.10, .345, .23), (0, .02, 1.32, .19, .165)], 'c_dark', n=8, sq=2.5, caps=(False, False)); m.beam((.24, -.18, 1.21), (-.20, -.195, .86), .11, .035, 't_cloth', up=(0, -1, 0))
        with m.on(P.B['hips']): m.loft([(0, .01, .60, .27, .27), (0, .01, .80, .215, .158)], 't_hem', n=8, sq=2.5, caps=(False, False))
        with m.on(P.B['head']): head(m, 'face_mean', 'skin_l', ears=False); hood(m, 'c_dark'); m.loft([(0, -.03, 1.29, .19, .185), (0, -.03, 1.43, .216, .216)], 't_cloth', n=8, sq=2.35, caps=(True, False))
        for s in (-1, 1): arm(m, s, 'c_dark', 'l_dark', 'l_dark', None)
        def glaive(m):                                             # a three-bladed throwing star
            m.loft([(0, 0, -.12, .032), (0, 0, .12, .032)], 'l_dark', n=5); m.ball((0, 0, .20), (.05, .09, .09), 'iron', n=6, rows=1)
            for k in range(3):
                with m.at((0, 0, .20), rz(90) @ ry(120 * k)): m.plate([(-.05, .04), (.05, .04), (.13, .22), (.05, .44), (.03, .24)], .025, 'blade')
        hold(m, P.HANDR, P.B['weaponR'], glaive)
    m2 = m; cape_bone = C.R['back']
    with m.at((0, rigs.RDY, rigs.RDZ)): cape(m2, 't_hem', .30, .66, z=1.24, y=.18, bone=cape_bone, flare=1.35)
    return m, 'horse', 'attack'

def merc_warlord():
    m = Model('mercenary-warlord'); basic(m, 't', 'face_mean', shirt='platedark', sleeve='chain', fore='irondark', pants='c_dark', boots='irondark', glove='l_dark', beltt='gold', buckle='gold', w=1.10, armk=1.12)
    with m.on(B['hips']): skirt(m, 'l_stud', flare=.30, bottom=.50, w=.235); m.box((.22, .03, .44), 't_tabard', (0, -.24, .59), shear=(0, .07), taper=(.85, 1))
    with m.on(B['chest']): m.loft([(0, .02, 1.14, .365, .235), (0, .03, 1.34, .20, .18)], 'f_grey', n=9, sq=2.5, capt='f_grey'); m.ball((0, -.205, 1.04), (.07, .035, .07), 'gold', n=6, rows=1)
    pad(m, -1, 'platedark', .20, .10, 'gold', spike='iron', out=.07); pad(m, 1, 'platedark', .18, .10, 'gold', out=.06)
    with m.on(B['head']): hair(m, 'h_black', 'none', 'full'); m.loft([(0, .035, 1.43, .222, .185), (0, .01, 1.60, .228, .215), (0, .0, 1.72, .19, .19), (0, 0, 1.80, .08, .08)], 'platedark', n=8, sq=2.3, caps=(True, True)); crown_band(m, 'gold', 1.58, 't_plain', 1.05); m.loft([(0, -.06, 1.78, .03, .05), (0, .02, 1.98, .055, .12), (0, .24, 1.92, .05, .10), (0, .34, 1.60, 0, 0)], 't_plume', n=5, auto=True, up=(1, 0, 0))
    cape(m, 't_hem', .33, .98)
    hold(m, HANDR, B['weaponR'], sword, 1.18, .11, 'blade', 'gold', hilt=.32); return m, 'human', 'attack2'

# ---------------------------------------------------------------- the necromancer's bone servant
def bone_servant():
    m = Model('bone-servant-1'); T = 'bone'
    with m.on(B['hips']): m.loft([(0, .01, .62, .06, .05), (0, .01, .70, .16, .10), (0, .01, .78, .13, .08)], T, n=7); m.box((.20, .03, .34), 't_hem', (0, -.12, .60), shear=(0, .04), taper=(1.1, 1)); m.box((.20, .03, .30), 't_hem', (0, .13, .62), shear=(0, -.04), taper=(1.1, 1)); m.loft([(0, .01, .755, .165, .115), (0, .01, .80, .16, .11)], 'rope', n=7, caps=(False, False))
    with m.on(B['chest']):
        m.tube([(0, .06, .76), (0, .085, .98), (0, .05, 1.26), (0, .0, 1.33)], [.045, .042, .040, .035], T, n=5)
        for i, (z, w) in enumerate(((.93, .165), (1.03, .200), (1.13, .205))):
            for s in (-1, 1): m.tube([(s * .02, .09, z + .03), (s * w, .03, z + .02), (s * w * .80, -.12, z - .01), (s * .025, -.155, z - .03)], [.026, .028, .026, .020], T, n=4, caps=(False, False))
        m.box((.06, .03, .28), T, (0, -.155, 1.03)); m.beam((-.30, .02, 1.215), (.30, .02, 1.215), .055, .05, T)
    with m.on(B['head']):
        m.loft([(0, -.06, 1.30, .095, .085), (0, -.06, 1.40, .125, .125), (0, -.03, 1.50, .185, .18), (0, -.01, 1.64, .185, .185), (0, 0, 1.74, .10, .10), (0, 0, 1.765, 0)], T, n=8, sq=2.3, front='face_skull', caps=(True, False))
        m.loft([(0, .01, 1.60, .205, .20), (0, .01, 1.71, .17, .17), (0, .01, 1.80, 0, 0)], 'irondark', n=8, sq=2.3, caps=(False, False)); m.loft([(0, .005, 1.585, .218, .212), (0, .005, 1.625, .216, .21)], 't_plain', n=8, sq=2.3, caps=(False, False))
    for s in (-1, 1):
        S = 'R' if s < 0 else 'L'; a, e, h = side('sh', s), side('el', s), side('ha', s)
        with m.on(B['arm' + S]): m.ball((a[0], a[1], a[2] + .01), .065, T, n=5, rows=1); m.tube([a, (a + e) / 2, e], [.040, .030, .044], T, n=5)
        with m.on(B['fore' + S]): m.tube([e + (0, 0, .02), (e + h) / 2, h + (0, 0, .05)], [.042, .030, .034], T, n=5); m.loft([(h[0], h[1], h[2] - .08, .042, .055), (h[0], h[1], h[2] + .05, .055, .07)], T, n=5, sq=2.8)
        a, e, h = side('hip', s), side('kn', s), side('an', s)
        with m.on(B['thigh' + S]): m.tube([a, (a + e) / 2, e], [.055, .036, .050], T, n=5)
        with m.on(B['shin' + S]): m.ball((e[0], e[1] - .02, e[2]), .062, T, n=5, rows=1); m.tube([e, (e + h) / 2, h], [.048, .034, .040], T, n=5)
        with m.on(B['foot' + S]): m.loft([(h[0], h[1] - .07, 0, .065, .145), (h[0], h[1] - .03, .10, .042, .065)], T, n=6, sq=2.6)
    pad(m, -1, 'irondark', .135, .06, 'redmetal')
    hold(m, HANDR, B['weaponR'], sword, .94, .085, 'irondark', 'redmetal'); shield(m, HANDL, B['weaponL'], ROUND(.22, 8), 't_plain', 'irondark', .04, 'bone'); return m, 'human', 'attack'

# ---------------------------------------------------------------- shopkeepers
def apron(m, tile='l_brown', w=.30):
    m.box((w, .03, .30), tile, (0, -.215, .98), taper=(.75, 1), shear=(0, .015))
def resource_trader():
    m = Model('resource-trader'); basic(m, 't', 'face_k', shirt='c_green', pants='c_brown', boots='l_dark', cuff='l_tan', belly=.05, w=1.05)
    with m.on(B['hips']): skirt(m, 't_hem', flare=.29, bottom=.50, w=.24)
    with m.on(B['chest']): mantle(m, 'f_brown')
    with m.on(B['head']): hair(m, 'h_brown', 'short', 'full'); m.loft([(0, 0, 1.63, .235, .23), (0, .02, 1.74, .22, .22), (0, .04, 1.84, .10, .12)], 'f_brown', n=8, caps=(True, True)); m.tube([(0, .20, 1.70), (0, .32, 1.60), (0, .36, 1.36)], [.06, .07, 0], 'f_grey', n=5)
    with m.on(B['back']):                                          # a frame with wood, ore and a gem
        for s in (-1, 1): m.beam((s * .20, .24, .74), (s * .20, .26, 1.62), .045)
        for i, (x, z) in enumerate(((-.12, .86), (.02, .86), (-.05, .98))): m.loft([(x - .28, .36, z, .07), (x + .30, .36, z, .07)], 'bark', n=6, auto=True, capt='rings')
        m.box((.42, .24, .05), 'planks', (0, .36, .77)); m.box((.42, .24, .05), 'planks', (0, .36, 1.12)); m.box((.16, .16, .10), 'iron', (-.12, .36, 1.19), taper=(.8, .8)); m.loft([(.10, .36, 1.15, .05), (.10, .36, 1.23, .085), (.10, .36, 1.38, 0)], 'magic', n=6)
    hold(m, HANDR, B['weaponR'], pole, .72, .66, 'wood', .028, None); return m, 'human', None

def weapon_smith():
    m = Model('weapon-smith'); basic(m, 'd', 'face_d', shirt='c_linen', sleeve='skin_d', fore='skin_d', pants='c_dark', boots='l_dark', cuff='l_dark', beltt='l_dark', buckle='iron', w=1.10, armk=1.25)
    with m.on(B['chest']): apron(m, 'l_brown'); m.beam((-.12, -.17, 1.24), (-.11, -.21, 1.10), .05, .02, 'l_dark', up=(0, -1, 0)); m.beam((.12, -.17, 1.24), (.11, -.21, 1.10), .05, .02, 'l_dark', up=(0, -1, 0))
    with m.on(B['hips']): skirt(m, 'c_dark', flare=.27, bottom=.56, w=.235); m.box((.36, .03, .42), 'l_brown', (0, -.235, .59), shear=(0, .06), taper=(.85, 1)); m.box((.20, .02, .06), 't_plain', (0, -.262, .46))
    with m.on(B['head']): hair(m, 'h_black', 'none', 'full'); m.loft([(0, 0, 1.60, .222, .214), (0, 0, 1.665, .222, .214)], 't_plain', n=8, sq=2.3, caps=(False, False))
    with m.on(B['back']):
        with m.at((0, .21, 1.05), ry(38)): m.at((0, 0, -.35)).__enter__(); sword(m, .95, .085); m.R, m.T = m.stack.pop()
        with m.at((0, .25, 1.05), ry(-38)): m.at((0, 0, -.35)).__enter__(); sword(m, .95, .085); m.R, m.T = m.stack.pop()
    hold(m, HANDR, B['weaponR'], hammer, .50); return m, 'human', None

def armor_smith():
    m = Model('armor-smith'); basic(m, 'l', 'face_old', shirt='c_grey', sleeve='c_grey', fore='l_dark', pants='c_brown', boots='l_dark', glove='l_dark', beltt='l_dark', buckle='gold', w=1.08, belly=.04, armk=1.12)
    with m.on(B['chest']): apron(m, 'l_dark')
    with m.on(B['hips']): skirt(m, 't_hem', flare=.29, bottom=.52, w=.24)
    for s in (-1, 1): pad(m, s, 'plate', .185, .10, 'gold', layers=2, out=.05)
    with m.on(B['head']): hair(m, 'h_grey', 'none', 'full'); m.loft([(0, .04, 1.44, .218, .18), (0, .03, 1.60, .218, .195)], 'h_grey', n=8, sq=2.3, caps=(True, False)); m.loft([(0, -.03, 1.62, .235, .23), (0, -.03, 1.69, .235, .23)], 'l_brown', n=8, sq=2.3, caps=(False, False)); [m.ball((s * .09, -.25, 1.655), (.065, .04, .05), 'lens', n=6, rows=1) for s in (-1, 1)]
    hold(m, HANDR, B['weaponR'], hammer, .46); shield(m, HANDL, B['weaponL'], HEATER(.23, .31), 't_shield', 'gold', .06, None); return m, 'human', None

def priestess():
    m = Model('priestess'); robed(m, 't', 'face_f', robe='c_white', front='c_white', cuff='gold', beltt='gold', buckle='magic', hem='gold', bottom=.12, flare=.33, w=.92, boots='gold')
    with m.on(B['hips']): m.box((.18, .03, .58), 't_hem', (0, -.25, .49), shear=(0, .08), taper=(.85, 1))
    with m.on(B['chest']): mantle(m, 't_cloth', 'gold', r=.325); m.ball((0, -.215, 1.20), (.045, .03, .05), 'p_blue', n=6, rows=1)
    with m.on(B['head']):
        hair(m, 'h_black', 'long'); m.loft([(0, .06, 1.10, .22, .13), (0, .07, 1.34, .235, .16)], 'h_black', n=7, sq=2.3, caps=(True, False)); crown_band(m, 'gold', 1.62, 'p_blue')
        for i in range(3): a = math.radians(-40 + 40 * i); m.loft([(math.sin(a) * .225, -math.cos(a) * .22, 1.67, .035), (math.sin(a) * .25, -math.cos(a) * .24, 1.85 if i == 1 else 1.79, 0)], 'gold', n=4)
    cape(m, 't_hem', .33, 1.0, inner='c_white')
    with m.on(B['weaponL']), m.at(HANDL + V(0, -.12, .02)): m.loft([(0, 0, -.10, .055), (0, 0, .02, .085), (0, 0, .09, .03), (0, 0, .15, .045)], 'p_red', n=7)
    hold(m, HANDR, B['weaponR'], crystal_staff, .80, 'water', 'white', 'gold', .085, 3); return m, 'human', None

def merchant():
    m = Model('merchant'); basic(m, 'd', 'face_k_d', shirt='c_purple', sleeve='c_purple', fore='c_purple', pants='c_linen', boots='l_brown', cuff='gold', beltt='gold', buckle='gold', belly=.09, w=1.12, armk=1.1)
    with m.on(B['hips']): m.loft([(0, .04, .36, .34, .30), (0, .01, .80, .265, .245)], 'c_purple', n=8, sq=2.4, caps=(True, False), capt='void', front='t_hem'); purse(m, -1); purse(m, 1)
    with m.on(B['chest']): beads(m, (0, -.05, 1.16), (.17, .19), 6, 'gold', .035); mantle(m, 't_cloth', 'gold', low=1.15)
    with m.on(B['head']): m.loft([(0, 0, 1.60, .25, .245), (0, 0, 1.68, .285, .28), (0, 0, 1.78, .20, .20), (0, 0, 1.84, 0)], 't_cloth', n=8, caps=(True, False)); m.ball((0, -.275, 1.68), (.045, .03, .05), 'gold', n=6, rows=1); hair(m, 'h_grey', 'none', 'short')
    with m.on(B['weaponL']), m.at(HANDL + V(0, -.14, .05)): m.box((.34, .20, .16), 'crate'); m.box((.36, .22, .05), 'gold', (0, 0, .10)); [m.ball((x, -.02, .14), .05, 'gold', n=5, rows=1) for x in (-.08, .06)]
    return m, 'human', None

def camp_leader():
    m = Model('camp-leader'); basic(m, 'l', 'face_l2', shirt='l_dark', sleeve='c_brown', fore='l_dark', pants='c_dark', boots='l_brown', glove='l_dark', bootcuff='l_tan', buckle='gold', w=1.05)
    with m.on(B['chest']): m.loft([(0, -.004, .84, .230, .176), (0, -.008, 1.09, .286, .204), (0, 0, 1.22, .24, .188)], 't_cloth', n=8, sq=2.7, caps=(False, False), front='l_brown'); m.beam((-.23, -.19, 1.19), (.19, -.20, .84), .07, .03, 'l_dark', up=(0, -1, 0))
    with m.on(B['hips']): m.loft([(0, .05, .38, .315, .27), (0, .01, .80, .225, .165)], 't_hem', n=8, sq=2.5, caps=(True, False), capt='void', front='l_dark')
    with m.on(B['head']): hair(m, 'h_brown', 'long', 'short'); m.loft([(0, -.01, 1.655, .37, .33), (0, 0, 1.69, .36, .32), (0, 0, 1.71, .215, .21), (0, 0, 1.86, .17, .16)], 'l_brown', n=8, capt='l_brown'); m.loft([(0, 0, 1.70, .225, .22), (0, 0, 1.755, .215, .21)], 'gold', n=8, caps=(False, False)); m.loft([(.21, .02, 1.74, .025, .03), (.26, .14, 1.95, .035, .06), (.24, .30, 1.98, 0, 0)], 't_plume', n=4)
    pad(m, 1, 'iron', .165, .10, 'gold')
    with m.on(B['weaponL']), m.at(HANDL + V(0, -.12, .02)): m.loft([(-.17, 0, 0, .045), (.17, 0, 0, .045)], 'parch', n=6, auto=True); m.box((.03, .10, .10), 'p_red', (0, 0, 0))
    cape(m, 't_hem', .30, .80)
    return m, 'human', None

def townsfolk():
    m = Model('townsfolk'); basic(m, 'l', 'face_k_l', shirt='c_linen', pants='c_brown', boots='l_brown', beltt='l_brown', buckle='bronze', bootcuff='l_tan')
    with m.on(B['chest']): m.loft([(0, -.004, .82, .226, .174), (0, -.008, 1.09, .290, .202), (0, 0, 1.20, .25, .185)], 'c_green', n=8, sq=2.7, caps=(False, False), front='c_linen'); m.loft([(0, 0, 1.18, .20, .165), (0, 0, 1.30, .14, .135)], 't_plain', n=7, caps=(False, False))
    with m.on(B['hips']): skirt(m, 'c_green', flare=.265, bottom=.58)
    with m.on(B['head']): hair(m, 'h_brown', 'short'); m.loft([(0, -.03, 1.68, .245, .27), (0, .0, 1.73, .235, .24), (.02, .03, 1.82, .15, .15)], 'c_brown', n=8, caps=(True, True)); m.loft([(0, 0, 1.70, .25, .255), (0, 0, 1.735, .24, .243)], 't_plain', n=8, caps=(False, False))
    with m.on(B['weaponL']), m.at(HANDL + V(-.02, -.06, -.16)):
        m.loft([(0, 0, -.10, .12, .10), (0, 0, .05, .16, .13)], 'rope', n=7, capt='l_dark'); m.tube([(-.14, 0, .04), (0, 0, .20), (.14, 0, .04)], .015, 'rope', n=3); [m.ball((x, y, .07), .055, t, n=5, rows=1) for x, y, t in ((-.05, .02, 'p_red'), (.05, .03, 'cabbage'), (0, -.05, 'p_yellow'))]
    return m, 'human', None

def quest_giver():
    m = Model('quest-giver'); robed(m, 't', 'face_k', robe='c_brown', front='c_brown', cuff='l_tan', beltt='rope', buckle=None, hem='t_plain', bottom=.14, flare=.33, boots='l_brown', ears=False)
    with m.on(B['chest']): mantle(m, 't_hem')
    with m.on(B['head']): hood(m, 'c_brown', tail=True); hair(m, 'h_grey', 'none', 'full')
    def lamp(m): pole(m, .78, .62, 'wood', .030, None); m.beam((0, 0, .76), (0, -.16, .84), .035, tile='iron'); m.loft([(0, -.16, .60, .055), (0, -.16, .74, .065)], 'glowyellow', n=6); m.loft([(0, -.16, .74, .085), (0, -.16, .83, 0)], 'iron', n=6)
    hold(m, HANDR, B['weaponR'], lamp)
    with m.on(B['weaponL']), m.at(HANDL + V(0, -.12, .05)): m.box((.24, .02, .32), 'parch'); [m.loft([(-.14, 0, z, .028), (.14, 0, z, .028)], 'wood', n=5, auto=True) for z in (-.17, .17)]; m.box((.06, .015, .06), 'p_red', (.06, -.015, -.09))
    return m, 'human', None

def child():
    m = Model('child')
    with m.at(scale=.62):
        basic(m, 'l', 'face_c', shirt='t_cloth', sleeve='c_linen', fore='skin_l', pants='c_brown', boots='skin_l', foot='l_brown', beltt='rope', buckle=None, w=.92)
        with m.on(B['hips']): skirt(m, 't_hem', flare=.26, bottom=.58)
        with m.on(B['chest']): m.loft([(0, 0, 1.17, .21, .175), (0, 0, 1.30, .14, .135)], 'p_yellow', n=7, caps=(False, False))
        with m.on(B['head']):                                      # children have bigger heads
            with m.at((0, 0, 1.28), scale=1.18), m.at((0, 0, -1.28)): head(m, 'face_c', 'skin_l'); hair(m, 'h_blond', 'wild')
        def toy(m): m.loft([(0, 0, -.12, .035), (0, 0, .12, .035)], 'wood', n=4); m.box((.05, .26, .05), 'wood', (0, 0, .12)); m.box((.03, .08, .50), 'planks', (0, 0, .38), taper=(1, .6))
        hold(m, HANDR, B['weaponR'], toy)
    return m, 'child', None

# ---------------------------------------------------------------- lists for registry.py
PEOPLE2 = {'ranger': ranger, 'necromancer': necromancer, 'monk': monk, 'hero-cleric': hero_cleric, 'wizard': wizard, 'trader': trader, 'bone-servant-1': bone_servant}
for i in range(2, 11): PEOPLE2[f'bone-servant-{i}'] = {'same': 'bone-servant-1', 'scale': round(1 + .055 * (i - 1), 3), **({'tint': [1, .90 - .02 * i, .78 - .03 * i]} if i > 6 else {})}
MERCS = {'mercenary-warrior': merc_warrior, 'mercenary-archer': merc_archer, 'mercenary-breaker': merc_breaker, 'mercenary-cleric': merc_cleric, 'mercenary-defender': merc_defender, 'mercenary-berserker': merc_berserker, 'mercenary-night-rider': merc_night_rider,
         'mercenary-ranger': merc_ranger, 'mercenary-rogue': merc_rogue, 'mercenary-enchanter': merc_enchanter, 'mercenary-warlord': merc_warlord}
TOWN = {'resource-trader': resource_trader, 'weapon-smith': weapon_smith, 'armor-smith': armor_smith, 'priestess': priestess, 'merchant': merchant, 'camp-leader': camp_leader, 'townsfolk': townsfolk, 'quest-giver': quest_giver, 'child': child, 'cargo-wagon': lambda: C.settler_wagon(True)}
