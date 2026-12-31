"""The Emperor and his court. Everything is drawn at a person's size (1.8 m) and scaled up to its rig."""
import math
from kitmath import V, norm, rx, ry, rz
from kit import Model, circle
from gear import *
from people import *
from heroes import robed, mantle, pole, crystal_staff, skull, longbow, crown_band
BLK, TRIM = 'platedark', 'gold'

def fan(m, n, a0, a1, r0, r1, z0, z1, y, tile, back, wave=.10):
    """A tall collar that fans out behind the head."""
    p = lambda t, r, z: V(math.sin(t) * r, math.cos(t) * r * .85 + y, z)
    for i in range(n):
        a, b = math.radians(a0 + (a1 - a0) * i / n), math.radians(a0 + (a1 - a0) * (i + 1) / n); Q = [p(b, r0, z0), p(a, r0, z0), p(a, r1, z1 + wave * math.cos(a)), p(b, r1, z1 + wave * math.cos(b))]
        m.sheet(Q, tile); m.sheet([q * V(.95, .95, 1) for q in (Q[1], Q[0], Q[3], Q[2])], back)
def breast(m, tile=BLK, trim=TRIM, core=None, front=None):
    m.loft([(0, -.02, .93, .270, .188), (0, -.035, 1.09, .328, .238), (0, -.01, 1.23, .27, .205)], tile, n=10, sq=2.7, caps=(False, False), front=front)
    m.loft([(0, -.005, 1.215, .235, .20), (0, .01, 1.315, .215, .205)], trim, n=8, caps=(False, False)); m.loft([(0, -.018, .90, .262, .192), (0, -.022, .955, .286, .204)], trim, n=10, sq=2.7, caps=(False, False))
    if core: m.ball((0, -.265, 1.08), (.085, .045, .10), trim, n=8, rows=1); m.ball((0, -.295, 1.08), (.055, .04, .07), core, n=8, rows=2)
def tassets(m, tile=BLK, trim=TRIM, n=8, L=.36, r=.30, cloth='t_hem'):
    """Hanging plates round the hips, long cloth panels in front and behind."""
    for i in range(n):
        a = 2 * math.pi * (i + .5) / n
        with m.at((math.sin(a) * .235, math.cos(a) * .19 + .01, .80), rz(-math.degrees(a) + 180) @ rx(-17)): m.box((.19, .045, L * .55), tile, (0, 0, -L * .26)); m.box((.21, .055, L * .5), tile, (0, -.01, -L * .72), taper=(1, 1)); m.box((.22, .065, .045), trim, (0, -.01, -L * .98))
    for y, s in ((-.27, 1), (.27, -1)): m.box((.24, .035, .66), cloth, (0, y, .47), shear=(0, .09 * s), taper=(.8, 1))
def pauldron(m, s, tile=BLK, trim=TRIM, r=.22, spikes=3, tip='bone', layers=3, out=.08, z=1.25):
    S = 'R' if s < 0 else 'L'
    with m.on(B['arm' + S]), m.at((s * (.31 + out), .01, z), ry(s * 24)):
        for i in range(layers):
            q = 1 + .10 * i; zz = -.10 * i; m.loft([(0, 0, zz - .11, r * 1.06 * q, r * 1.10 * q), (0, 0, zz - .02, r * q, r * 1.04 * q), (0, 0, zz + r * .55, r * .62, r * .66), (0, 0, zz + r * .78, 0)][:4 if i == 0 else 2], tile, n=8, caps=(i == layers - 1, False), capt='void')
            m.loft([(0, 0, zz - .125, r * 1.11 * q, r * 1.15 * q), (0, 0, zz - .08, r * 1.09 * q, r * 1.13 * q)], trim, n=8, caps=(False, False))
        for k in range(spikes):
            b = (k - (spikes - 1) / 2) * .13; m.tube([(s * .04, b, r * .45), (s * .16, b * 1.3, r * .95), (s * .17, b * 1.5, r * 1.75)], [.055, .042, 0], tip, n=5)
def greathelm(m, tile=BLK, trim=TRIM, eyes='fire'):
    m.loft([(0, 0, 1.285, .17, .18), (0, -.01, 1.36, .222, .232), (0, -.01, 1.58, .236, .242), (0, 0, 1.72, .20, .21), (0, 0, 1.81, .10, .11), (0, 0, 1.84, 0)], tile, n=10, sq=2.4, caps=(True, False))
    for s in (-1, 1):
        with m.at((s * .088, -.245, 1.535), ry(s * -14)): m.box((.13, .03, .055), 'void'); m.box((.095, .02, .030), eyes, (0, -.012, 0), faces='yxXzZ')
        m.beam((s * .03, -.258, 1.565), (s * .20, -.225, 1.63), .05, .04, trim, up=(0, -1, 0))
    m.box((.055, .05, .22), trim, (0, -.250, 1.44), taper=(.6, 1)); [m.box((.022, .03, .09), 'void', (s * x, -.232, 1.40)) for s in (-1, 1) for x in (.06, .11)]

def horns(m, L=1.0, tile='horn', z=1.62):
    for s in (-1, 1): m.tube([(s * .20, .01, z), (s * (.24 + .12 * L), .03, z + .03), (s * (.26 + .20 * L), .0, z + .16 * L), (s * (.24 + .16 * L), -.07, z + .38 * L)], [.075, .066, .045, 0], tile, n=6)

def emperor():
    m = Model('emperor-morvane'); k = 3.5
    with m.at(scale=k):
        basic(m, 'dead', 'face_dead', shirt=BLK, sleeve='irondark', fore=BLK, pants='irondark', boots=BLK, foot=BLK, glove=BLK, cuff=TRIM, knee=TRIM, bootcuff=TRIM, w=1.14, armk=1.22, beltt=TRIM, buckle='fire', headless=True)
        with m.on(B['chest']):
            breast(m, core='fire')
            for s in (-1, 1):                                      # ribs of gold curl round the burning heart
                for i in range(3): z = 1.15 - .075 * i; m.tube([(s * .09, -.285 + .012 * i, z), (s * .20, -.245 + .01 * i, z + .035), (s * .29, -.13, z + .06)], [.020, .022, .008], TRIM, n=4)
            fan(m, 8, -112, 112, .21, .47, 1.24, 1.70, .04, 't_cloth', 'c_dark', .22)
            for i in range(9):                                     # gold blades along the collar's edge
                a = math.radians(-112 + 28 * i); x, y, z = math.sin(a) * .47, math.cos(a) * .40 + .04, 1.70 + .22 * math.cos(a); m.loft([(x, y, z - .06, .034), (x * 1.09, y * 1.09, z + .10 + .07 * (i % 2), 0)], TRIM, n=4)
        with m.on(B['hips']): tassets(m, n=8, L=.40); m.loft([(0, .03, .14, .36, .33), (0, .02, .48, .285, .235), (0, .01, .80, .215, .165)], 'c_dark', n=10, sq=2.4, caps=(True, False), capt='void'); m.loft([(0, .03, .125, .372, .342), (0, .03, .19, .358, .325)], TRIM, n=10, sq=2.4, caps=(False, False))
        for s in (-1, 1):
            pauldron(m, s, r=.245, spikes=3, layers=3, out=.11)
            with m.on(B['armR' if s < 0 else 'armL']), m.at((s * .50, -.19, 1.27), rz(s * 38)): skull(m, (0, 0, 0), .95, 'fire')
            with m.on(B['foreR' if s < 0 else 'foreL']):
                e, h = side('el', s), side('ha', s); [m.loft([(*(e + (h - e) * t + V(s * .07, .03, 0)), .032), (*(e + (h - e) * t + V(s * .19, .12, .10)), 0)], TRIM, n=4, auto=True) for t in (.12, .45)]
            with m.on(B['shinR' if s < 0 else 'shinL']): c = side('kn', s); m.loft([(*(c + V(0, -.09, 0)), .05), (*(c + V(0, -.20, .12)), 0)], TRIM, n=5, auto=True)
        with m.on(B['head']):
            greathelm(m); horns(m, 1.35, 'horn')
            m.loft([(0, -.005, 1.655, .250, .255), (0, -.005, 1.735, .240, .245)], TRIM, n=10, sq=2.4, caps=(True, True)); m.ball((0, -.262, 1.70), (.05, .035, .06), 'fire', n=6, rows=1)
            for i in range(9):                                     # the crown
                a = math.radians(-120 + 30 * i); L = .34 if i == 4 else .24 if i % 2 == 0 else .15; m.loft([(math.sin(a) * .235, -math.cos(a) * .24, 1.72, .042), (math.sin(a) * .262, -math.cos(a) * .268, 1.72 + L * .45, .034), (math.sin(a) * .25, -math.cos(a) * .255, 1.74 + L, 0)], TRIM, n=4)
        cape(m, 't_hem', .46, 1.16, z=1.30, y=.22, flare=1.75, inner='c_dark')
        with m.on(B['back']):                                      # a wheel of black blades turns behind him
            c = V(0, .30, 1.52); R = .62; n = 11; P = [c + V(math.sin(a) * R, .02, math.cos(a) * R) for a in (math.radians(-125 + 25 * i) for i in range(n))]
            for a, b in zip(P, P[1:]): m.beam(a, b, .055, .05, TRIM, caps=False, up=(0, 1, 0))
            for i, q in enumerate(P):
                a = -125 + 25 * i; L = .46 if i % 2 else .26
                with m.at(q, ry(a)): m.plate([(-.05, 0), (.05, 0), (.075, L * .35), (0, L), (-.075, L * .35)], .035, 'irondark' if i % 2 else 'fire', edge=TRIM if i % 2 else None)
            for a in (-60, 0, 60): m.beam((0, .24, 1.25), c + V(math.sin(math.radians(a)) * R, .01, math.cos(math.radians(a)) * R), .05, .05, 'irondark')
        def blade(m):                                              # a greatsword with a burning groove
            m.loft([(0, 0, -.34, .035), (0, 0, .10, .035)], 'l_dark', n=6); m.ball((0, 0, -.38), .07, 'fire', n=6, rows=1); m.box((.13, .52, .10), TRIM, (0, 0, .13), taper=(.8, .8))
            for s in (-1, 1): m.loft([(0, s * .24, .13, .05), (0, s * .36, .25, 0)], TRIM, n=4, auto=True)
            with m.at((0, 0, 0), rz(90)): m.plate([(-.10, .16), (.10, .16), (.115, .62), (.17, .72), (.12, .82), (.10, 1.34), (0, 1.62), (-.10, 1.34), (-.12, .82), (-.17, .72), (-.115, .62)], .05, 'irondark', edge='iron'); m.plate([(-.03, .2), (.03, .2), (.03, 1.2), (0, 1.36), (-.03, 1.2)], .075, 'fire', edge='fire')
        hold(m, HANDR, B['weaponR'], blade)
        with m.on(B['weaponL']), m.at(HANDL + V(0, -.12, .16)):    # a captured star over the open hand
            m.ball((0, 0, 0), .115, 'magic', n=8, rows=3)
            for q in range(3):
                with m.at((0, 0, 0), rz(60 * q) @ rx(70)): c = [(math.cos(a) * .19, math.sin(a) * .19, 0) for a in (i * math.pi / 4 for i in range(9))]; [m.beam(a, b, .022, .022, TRIM, caps=False) for a, b in zip(c, c[1:])] if q < 2 else None
    return m, 'emperor', 'attack'

def general():
    m = Model('emperors-general'); k = 2.0
    with m.at(scale=k):
        basic(m, 'dead', 'face_dead', shirt=BLK, sleeve='chain', fore=BLK, pants='irondark', boots=BLK, glove='irondark', cuff=TRIM, knee=TRIM, w=1.15, armk=1.22, beltt=TRIM, buckle='p_red', headless=True)
        with m.on(B['chest']): breast(m, front='t_shield')
        with m.on(B['hips']): tassets(m, n=6, L=.38)
        pauldron(m, -1, r=.25, spikes=3, out=.10); pauldron(m, 1, r=.23, spikes=0, out=.09)
        with m.on(B['armL']), m.at((.46, -.17, 1.28), rz(30)): skull(m, (0, 0, 0), 1.1, 'fire')
        with m.on(B['head']):
            greathelm(m); horns(m, .85, 'bone'); m.loft([(0, -.17, 1.80, .035, .05), (0, -.05, 1.98, .05, .13), (0, .16, 2.00, .055, .14), (0, .32, 1.80, .05, .10), (0, .38, 1.45, 0, 0)], 't_plume', n=6, auto=True, up=(1, 0, 0))
        cape(m, 't_hem', .42, 1.10, z=1.28, y=.21, flare=1.6)
        with m.on(B['back']):                                      # two war banners stand on his back
            for s in (-1, 1):
                m.beam((s * .16, .26, .95), (s * .34, .34, 2.30), .045, tile='irondark')
                with m.at((s * .34, .34, 2.26), ry(s * 7)): m.box((.40, .04, .04), TRIM, (s * .12, 0, 0)); m.plate([(s * .12 - .17, -.60), (s * .12, -.72), (s * .12 + .17, -.60), (s * .12 + .17, 0), (s * .12 - .17, 0)], .03, 't_banner', edge='', uvbox=((s * .12 - .17, -.65), (s * .12 + .17, 0)))
        def ax(m):
            pole(m, 1.02, .62, 'irondark', .036, TRIM)
            for s in (0, 180):
                with m.at((0, 0, .80), rz(90 + s)): m.plate([(.03, -.10), (.20, -.20), (.40, -.36), (.50, -.10), (.50, .12), (.40, .34), (.20, .18), (.03, .10)], .055, 'irondark', edge='blade')
            m.ball((0, 0, .80), .09, 'fire', n=6, rows=1); m.loft([(0, 0, 1.02, .05), (0, 0, 1.30, 0)], 'blade', n=4)
        hold(m, HANDR, B['weaponR'], ax)
    return m, 'general', 'attack2'

def advisor():
    m = Model('emperors-royal-advisor'); k = 2.0
    with m.at(scale=k):
        robed(m, 'dead', 'face_dead', robe='c_dark', front='c_dark', sleeve='c_dark', cuff=TRIM, beltt=TRIM, buckle='fire', hem=TRIM, bottom=.06, flare=.38, ears=False, armk=1.1)
        with m.on(B['hips']): m.box((.26, .035, .66), 't_hem', (0, -.275, .47), shear=(0, .10), taper=(.75, 1)); [m.beam((s * .175, -.225, .78), (s * .235, -.315, .12), .05, .03, TRIM, up=(0, -1, 0)) for s in (-1, 1)]; [m.box((.12, .05, .16), 'parch', (s * .30, -.05, .62)) for s in (-1, 1)]
        with m.on(B['chest']): mantle(m, 't_cloth', TRIM, r=.385); fan(m, 6, -105, 105, .20, .42, 1.24, 1.72, .03, 'c_purple', 't_cloth', .16); [m.ball((math.sin(math.radians(a)) * .25, -math.cos(math.radians(a)) * .24, 1.20 - .05 * math.cos(math.radians(a))), .042, 'gold' if i != 3 else 'fire', n=6, rows=1) for i, a in enumerate(range(-66, 67, 22))]
        with m.on(B['head']):
            m.loft([(0, -.15, .92, 0, 0), (0, -.20, 1.12, .055, .045), (0, -.17, 1.36, .10, .06)], 'h_grey', n=5)
            m.loft([(0, .01, 1.60, .235, .232), (0, .01, 1.70, .245, .242), (0, .02, 1.95, .29, .20), (0, .02, 2.18, .20, .10), (0, .02, 2.24, 0)], 'c_dark', n=8, sq=2.4, caps=(True, False), front='t_hem'); crown_band(m, TRIM, 1.60, 'fire', 1.06); [m.beam((s * .19, -.13, 1.72), (s * .24, -.10, 2.10), .05, .04, TRIM, up=(0, -1, 0)) for s in (-1, 1)]; m.loft([(0, -.02, 2.20, .05), (0, -.02, 2.40, 0)], TRIM, n=4)
        cape(m, 't_hem', .38, 1.12, z=1.25, y=.20, flare=1.6)
        def st(m):
            pole(m, 1.06, .62, 'deadbark', .034, TRIM); c = [(0, math.sin(a) * .26, 1.32 - math.cos(a) * .26) for a in (math.radians(20 + 32 * i) for i in range(11))]
            for a, b in zip(c, c[1:]): m.beam(a, b, .05, .05, TRIM, caps=False)
            m.ball((0, 0, 1.32), .13, 'fire', n=8, rows=2); [m.loft([(0, math.sin(a) * .27, 1.32 - math.cos(a) * .27, .035), (0, math.sin(a) * .42, 1.32 - math.cos(a) * .42, 0)], 'blade', n=4, auto=True) for a in (math.radians(t) for t in (84, 180, 276))]
        hold(m, HANDR, B['weaponR'], st)
        with m.on(B['weaponL']), m.at(HANDL + V(0, -.12, .08)): m.box((.30, .10, .36), 'l_dark', (0, 0, 0)); m.box((.27, .11, .32), 'parch', (.015, 0, 0)); m.ball((0, -.06, 0), (.06, .03, .08), 'fire', n=6, rows=1)
    return m, 'general', 'cast'

def royal_guard():
    m = Model('emperors-royal-guards'); k = 1.75
    with m.at(scale=k):
        basic(m, 'dead', 'face_dead', shirt=BLK, sleeve='chain', fore=BLK, pants='irondark', boots=BLK, glove='irondark', cuff=TRIM, w=1.10, armk=1.12, beltt=TRIM, buckle=TRIM, headless=True)
        with m.on(B['chest']): breast(m)
        with m.on(B['hips']): tassets(m, n=6, L=.36)
        for s in (-1, 1): pauldron(m, s, r=.215, spikes=1, out=.07, layers=2)
        with m.on(B['head']): greathelm(m); m.loft([(0, -.10, 1.80, .035, .05), (0, 0, 1.96, .045, .10), (0, .18, 1.94, .045, .10), (0, .30, 1.62, 0, 0)], 't_plume', n=5, auto=True, up=(1, 0, 0))
        cape(m, 't_hem', .34, .98, z=1.27, y=.20)
        def halberd(m):
            pole(m, 1.25, .60, 'irondark', .032, None); m.loft([(0, 0, 1.22, .045, .06), (0, 0, 1.36, .02, .075), (0, 0, 1.72, 0, 0)], 'blade', n=4)
            with m.at((0, 0, 1.08), rz(90)): m.plate([(.02, -.10), (.16, -.20), (.34, -.24), (.40, .02), (.34, .22), (.16, .12), (.02, .10)], .045, 'irondark', edge='blade')
            m.loft([(0, -.02, 1.08, .045), (0, -.26, 1.02, 0)], 'blade', n=4, auto=True)
        hold(m, HANDR, B['weaponR'], halberd); T = [(-.26, -.50), (0, -.62), (.26, -.50), (.31, .10), (.24, .46), (0, .56), (-.24, .46), (-.31, .10)]; shield(m, HANDL, B['weaponL'], T, 't_shield', TRIM, .08, None, rimw=1.10)
    return m, 'guard', 'attack'

def emperors_guard():
    m = Model('emperors-guard'); k = 1.5
    with m.at(scale=k):
        basic(m, 'dead', 'face_dead', shirt=BLK, sleeve='chain', fore=BLK, pants='c_dark', boots=BLK, glove='irondark', cuff='redmetal', w=1.04, armk=1.05, beltt='redmetal', buckle='bone', headless=True)
        with m.on(B['chest']): breast(m, trim='redmetal')
        with m.on(B['hips']): skirt(m, 't_hem', flare=.31, bottom=.44)
        pauldron(m, -1, trim='redmetal', r=.19, spikes=1, layers=2, out=.06); pauldron(m, 1, trim='redmetal', r=.21, spikes=2, layers=2, out=.07)
        with m.on(B['head']): greathelm(m, trim='redmetal'); [m.plate([(s * .18, 1.62), (s * .30, 1.70), (s * .36, 1.98), (s * .20, 1.80)][::s], .03, 'redmetal') for s in (-1, 1)]
        cape(m, 't_hem', .32, .92, z=1.27, y=.20)
        with m.on(B['back']): quiver(m, (-.10, .33, 1.12), ry(-24), 'l_dark', 4)
        longbow(m, .70, 'redmetal', 'irondark'); hold(m, HANDR, B['weaponR'], arrow, .86)
    return m, 'sentinel', 'shoot'

def royal_wizard():
    m = Model('emperors-royal-wizard'); k = 1.5
    with m.at(scale=k):
        robed(m, 'dead', 'face_dead', robe='c_purple', front='c_purple', sleeve='c_purple', cuff=TRIM, beltt=TRIM, buckle='magic', hem=TRIM, bottom=.08, flare=.36, ears=False)
        with m.on(B['hips']): m.box((.22, .035, .60), 't_hem', (0, -.268, .47), shear=(0, .09), taper=(.8, 1))
        with m.on(B['chest']): mantle(m, 't_cloth', TRIM, r=.375); fan(m, 4, -80, 80, .20, .36, 1.24, 1.60, .03, 'c_purple', 'c_dark', .12); m.ball((0, -.25, 1.17), (.06, .04, .075), 'magic', n=6, rows=1)
        for s in (-1, 1):
            with m.on(B['armR' if s < 0 else 'armL']): [m.loft([(s * (.36 + .05 * i), .02, 1.26 - .02 * i, .055), (s * (.42 + .10 * i), .03, 1.40 - .04 * i, .07), (s * (.47 + .15 * i), .03, 1.64 - .12 * i, 0)], 'magic', n=5, auto=True) for i in range(2)]
        with m.on(B['head']):
            hood(m, 'c_dark', k=1.04, tail=False); crown_band(m, TRIM, 1.63, 'magic', 1.12); horns(m, .9, TRIM, 1.68); m.loft([(0, -.05, 1.88, .06), (0, -.05, 1.98, .085), (0, -.05, 2.20, 0)], 'magic', n=6)
        cape(m, 't_hem', .37, 1.08, z=1.25, y=.20, flare=1.55, inner='c_purple'); hold(m, HANDR, B['weaponR'], crystal_staff, .98, 'magic', 'deadbark', TRIM, .14)
        with m.on(B['weaponL']), m.at(HANDL + V(0, -.12, .16)): m.ball((0, 0, 0), .10, 'magic', n=7, rows=2)
    return m, 'sentinel', 'cast'

def demolisher():
    """A giant in blast armour who hurls lit kegs."""
    m = Model('demolisher'); big(m, 'skin_l', 'face_mean', pants='irondark', belly=.08, boots=BLK)
    with m.on(B['chest']):
        m.loft([(0, -.01, .90, .355, .345), (0, -.05, 1.12, .43, .405), (0, -.03, 1.34, .475, .35)], BLK, n=10, sq=2.7, caps=(False, False), front='t_plate'); m.loft([(0, -.01, .88, .365, .355), (0, -.02, .97, .392, .375)], 'hazard', n=10, sq=2.7, caps=(False, False), wrap=5)
        for y in (.44,):                                           # three kegs of powder on his back
            for x, z in ((-.26, 1.18), (.26, 1.18), (0, 1.60)): m.loft([(x, y, z - .22, .15), (x, y, z, .19), (x, y, z + .22, .15)], 'redmetal', n=8, capt='irondark'); m.loft([(x, y, z - .05, .195), (x, y, z + .05, .195)], 'hazard', n=8, caps=(False, False), wrap=3)
        m.box((.80, .10, .12), 'l_dark', (0, .27, 1.38))
    with m.on(B['hips']): m.box((.40, .05, .48), 't_hem', (0, -.32, .71), shear=(0, .07), taper=(.85, 1)); m.box((.40, .05, .44), 't_hem', (0, .34, .73), shear=(0, -.06), taper=(.85, 1))
    with m.on(B['head']):                                          # a riveted helmet with a slit
        m.loft([(0, -.28, 1.56, .25, .235), (0, -.28, 1.76, .275, .27), (0, -.25, 1.94, .235, .235), (0, -.22, 2.06, .10, .11)], BLK, n=8, sq=2.5, caps=(False, True)); m.box((.36, .05, .09), 'void', (0, -.545, 1.78)); m.box((.26, .03, .04), 'fire', (0, -.565, 1.78), faces='yxX'); m.loft([(0, -.28, 1.55, .265, .25), (0, -.28, 1.62, .275, .262)], 'gold', n=8, sq=2.5, caps=(False, False)); m.tube([(0, -.24, 2.02), (0, -.20, 2.14), (0, .02, 2.12)], [.05, .05, .0], 't_plume', n=5)
    for s in (-1, 1): bpad(m, s, 't_plate', .27, 'gold', None); 
    for S, h in (('foreR', BHR), ('foreL', BHL)):
        with m.on(B[S]): m.loft([(h[0] * .985, h[1] + .02, h[2] + .08, .135), (h[0] * .97, h[1] + .06, h[2] + .32, .180)], BLK, n=7, caps=(True, False))
    with m.on(B['weaponR']), m.at(BHR + V(0, -.16, -.04), rx(20)): m.loft([(0, 0, -.27, .17), (0, 0, 0, .225), (0, 0, .27, .17)], 'redmetal', n=9, capt='irondark'); m.loft([(0, 0, -.06, .232), (0, 0, .06, .232)], 'hazard', n=9, caps=(False, False), wrap=4); m.tube([(0, 0, .27), (.04, 0, .38), (.11, 0, .42)], .025, 'rope', n=4); m.loft([(.11, 0, .37, .035), (.13, 0, .46, .085), (.14, 0, .62, 0)], 'fire', n=5)
    return m, 'brute', 'throw'

def dark_sorcerer():
    m = Model('dark-sorcerer')
    with m.at(scale=2.1 / 1.8):
        robed(m, 'dead', 'face_dead', robe='c_dark', front='c_dark', cuff='magic', beltt='bone', buckle='magic', hem=None, bottom=.22, flare=.31, ears=False, glove='skin_dead')
        with m.on(B['hips']):                                      # his robe trails off in ragged strips; he drifts
            for i in range(9): a = 2 * math.pi * i / 9; c, s = math.cos(a), math.sin(a); L = .0 if i % 2 else .07; m.loft([(c * .25, s * .23, .26, .12, .05), (c * .30, s * .28, .13 + L, .075, .035), (c * .36, s * .34, .0 + L, 0, 0)], 'c_dark', n=4, auto=True, up=(0, 0, 1))
            m.box((.22, .035, .54), 't_hem', (0, -.265, .52), shear=(0, .08), taper=(.8, 1))
        with m.on(B['chest']): mantle(m, 't_cloth', 'bone', r=.36); m.ball((0, -.24, 1.15), (.05, .035, .07), 'magic', n=6, rows=1)
        with m.on(B['head']): hood(m, 'c_dark', k=1.08); horns(m, .8, 'horn', 1.66); m.loft([(0, -.10, 1.65, .20, .12), (0, -.08, 1.71, .19, .12)], 'bone', n=7, caps=(True, True))
        for s in (-1, 1):
            with m.on(B['armR' if s < 0 else 'armL']), m.at((s * .37, 0, 1.25), ry(s * 24)): skull(m, (0, -.02, 0), 1.0, 'magic')
        cape(m, 't_hem', .38, .92, z=1.26, y=.20, flare=1.5, inner='c_purple')
        def st(m): pole(m, .92, .60, 'deadbark', .033, 'bone'); [m.tube([(0, 0, .90), (math.cos(a) * .17, math.sin(a) * .17, 1.02), (math.cos(a) * .13, math.sin(a) * .13, 1.30)], [.04, .035, 0], 'horn', n=4) for a in (0, 2.1, 4.2)]; m.ball((0, 0, 1.12), .10, 'magic', n=7, rows=2)
        hold(m, HANDR, B['weaponR'], st)
        with m.on(B['weaponL']), m.at(HANDL + V(0, -.10, .12)): m.loft([(0, 0, -.10, .05), (0, 0, .0, .10), (.03, 0, .20, 0)], 'magic', n=6)
    return m, 'hero', 'cast'

def rift_mage():
    m = Model('rift-mage')
    with m.at(scale=2.1 / 1.8):
        robed(m, 'dead', 'face_dead', robe='rune', front='rune', sleeve='c_purple', cuff='iron', beltt='iron', buckle='water', hem='t_plain', bottom=.14, flare=.33, ears=False)
        with m.on(B['hips']): m.box((.22, .035, .50), 't_hem', (0, -.258, .53), shear=(0, .08), taper=(.8, 1))
        with m.on(B['chest']): mantle(m, 't_cloth', 'iron', r=.35); m.ball((0, -.24, 1.14), (.07, .04, .09), 'water', n=6, rows=1)
        with m.on(B['head']): m.loft([(0, 0, 1.285, .17, .18), (0, -.005, 1.38, .222, .228), (0, -.005, 1.60, .235, .238), (0, .02, 1.78, .17, .18), (0, .10, 1.96, 0, 0)], 'iron', n=8, sq=2.4, caps=(True, False), front='face_dead'); crown_band(m, 'gold', 1.60, 'water', 1.04)
        for s in (-1, 1):                                          # crystals burst out of the shoulders
            with m.on(B['armR' if s < 0 else 'armL']): [m.loft([(s * .34, y, 1.22, .06), (s * (.40 + .05 * i), y * 1.6, 1.38 + .03 * i, .075), (s * (.50 + .09 * i), y * 2.4, 1.58 + .10 * i, 0)], 'water', n=5, auto=True) for i, y in enumerate((-.07, .07, .0))]
            def shard(m): m.loft([(0, 0, -.10, .03), (0, 0, .10, .032)], 'l_dark', n=5); m.box((.09, .20, .06), 'gold', (0, 0, .12)); m.loft([(0, 0, .14, .035, .07), (0, 0, .34, .05, .115), (0, 0, .92, 0, 0)], 'water', n=5)
            hold(m, HANDR if s < 0 else HANDL, B['weaponR' if s < 0 else 'weaponL'], shard)
        with m.on(B['back']): [m.loft([(x, .28, z, 0), (x * 1.06, .34, z + .13, .06), (x * 1.12, .34, z + .44, 0)], 'water', n=5) for x, z in ((-.36, 1.34), (.36, 1.34), (0, 1.62))]
        cape(m, 't_hem', .36, 1.02, z=1.26, y=.20, inner='c_purple')
    return m, 'hero', 'attack'

def rebel_warlord():
    m = Model('rebel-warlord')
    with m.at(scale=2.1 / 1.8):
        basic(m, 't', 'face_mean', shirt='l_stud', sleeve='skin_t', fore='irondark', pants='c_dark', boots='f_brown', foot='l_dark', glove='l_dark', cuff='bone', knee='bone', beltt='l_dark', buckle='bone', w=1.14, armk=1.24, bootcuff='f_white')
        with m.on(B['hips']): skirt(m, 't_hem', flare=.32, bottom=.48, w=.24); [m.ball((x, -.265, .70), (.05, .04, .06), 'bone', n=5, rows=1) for x in (-.15, .15)]
        with m.on(B['chest']): m.loft([(0, -.01, .93, .268, .19), (0, -.02, 1.08, .318, .226)], 'irondark', n=8, sq=2.7, caps=(False, False)); m.loft([(0, .02, 1.14, .375, .245), (0, .03, 1.34, .20, .18)], 'f_brown', n=9, sq=2.5, capt='f_brown'); [m.loft([(math.sin(a) * .22, -.02 - math.cos(a) * .20, 1.17, .032), (math.sin(a) * .25, -.03 - math.cos(a) * .235, 1.04, 0)], 'bone', n=4) for a in (math.radians(t) for t in range(-60, 61, 30))]
        pauldron(m, -1, 'irondark', 'bone', r=.21, spikes=3, layers=2, out=.08); pauldron(m, 1, 'irondark', 'bone', r=.21, spikes=3, layers=2, out=.08)
        with m.on(B['head']): hair(m, 'h_black', 'none', 'full'); helm(m, 'irondark', 'bone', 'nasal'); horns(m, 1.15, 'horn', 1.64); m.loft([(0, .16, 1.80, .06), (0, .30, 1.66, .07), (0, .36, 1.30, 0)], 't_plume', n=5)
        cape(m, 't_hem', .37, 1.0, z=1.27, y=.20)
        with m.on(B['back']):                                      # spare throwing axes
            for s in (-1, 1):
                with m.at((s * .12, .30, .92), ry(s * 30)): axe(m, .52, .18, 'iron')
        hold(m, HANDR, B['weaponR'], axe, .86, .32, 'irondark', 'wood'); hold(m, HANDL, B['weaponL'], axe, .70, .24, 'irondark', 'wood')
    return m, 'hero', 'throw'

FORTRESS = {'emperor-morvane': emperor, 'emperors-general': general, 'emperors-royal-advisor': advisor, 'emperors-royal-guards': royal_guard, 'emperors-guard': emperors_guard, 'emperors-royal-wizard': royal_wizard, 'demolisher': demolisher, 'dark-sorcerer': dark_sorcerer, 'rift-mage': rift_mage, 'rebel-warlord': rebel_warlord}
