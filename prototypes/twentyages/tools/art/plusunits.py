"""The expansion's people and beasts: new soldiers, engines, the war elephant, mounts, companions, wildlife, travellers, and the people of the world with a job you can tell from far away."""
import math
from kitmath import V, norm, rx, ry, rz, aim
from kit import Model, circle
from gear import *
from people import *
from empire import tinted
from heroes import mantle, pole, crystal_staff, crown_band, robed, apron, purse, sash
from sea import flap
import people as P, creatures as C, rigs

Q = {b: i for i, b in enumerate(rigs.QB)}
LEGS = ('FR', 'FL', 'BR', 'BL')
AX = dict(auto=True, up=(0, 0, 1))                                # bodies drawn from back to front

# ---------------------------------------------------------------- small things
def bomb(m, r=.11, lit=True):
    m.ball((0, 0, 0), (r, r, r), 'irondark', n=8, rows=3); m.loft([(0, 0, r * .85, r * .36), (0, 0, r * 1.15, r * .36)], 'bronze', n=6); m.tube([(0, 0, r * 1.1), (.02, 0, r * 1.5), (.05, 0, r * 1.7)], [.016, .014, .012], 'rope', n=4)
    if lit: m.loft([(.05, 0, r * 1.62, 0), (.05, 0, r * 1.9, .05), (.05, 0, r * 2.4, 0)], 'fire', n=5)
def rolled(m, a, b, r, tile, n=7): m.loft([(*a, r), (*b, r)], tile, n=n, auto=True, capt='rings'); d = (V(*b) - V(*a)); [m.loft([(*(V(*a) + d * t), r * 1.08), (*(V(*a) + d * (t + .08)), r * 1.08)], 'l_dark', n=n, auto=True, caps=(False, False)) for t in (.2, .72)]
def pot(m, c, r, tile='bronze'):
    with m.at(c): m.loft([(0, 0, -r * .8, r * .6), (0, 0, -r * .1, r), (0, 0, r * .55, r * .72), (0, 0, r * .75, r * .9)], tile, n=7, capt='void')
def bigflag(m, x, z, W, H, tile='t_banner', y=0, n=3, wave=.05):
    """A banner hanging from a crossbar in the X-Z plane, two-sided."""
    for i in range(n):
        u, v = i / n, (i + 1) / n; f = lambda t: (y + wave * math.sin(t * 5.5)); a, b = z - H * u, z - H * v
        flap(m, [V(x - W / 2, f(v), b), V(x + W / 2, f(v), b), V(x + W / 2, f(u), a), V(x - W / 2, f(u), a)], [(0, 1 - v), (1, 1 - v), (1, 1 - u), (0, 1 - u)], tile)

# ---------------------------------------------------------------- soldiers
def pikeman():
    m = Model('pikeman'); basic(m, 'l', 'face_l2', shirt='l_stud', sleeve='t_cloth', fore='l_brown', pants='c_brown', boots='l_dark', glove='l_dark', cuff='iron', beltt='l_dark', buckle='iron', ears=False)
    with m.on(B['hips']): skirt(m, 't_hem', flare=.30, bottom=.48); [m.box((.17, .04, .20), 'iron', (s * .13, -.225, .68), taper=(.9, 1), shear=(0, .03)) for s in (-1, 1)]
    with m.on(B['chest']): m.loft([(0, -.006, .84, .236, .182), (0, -.014, 1.06, .298, .224), (0, -.004, 1.21, .245, .195)], 'iron', n=8, sq=2.7, caps=(False, False)); m.beam((0, -.19, .86), (0, -.235, 1.16), .045, .03, 'plate', up=(0, -1, 0)); sash(m, 1, -.215)
    for s in (-1, 1): pad(m, s, 'iron', .165, .09, None, layers=2)
    with m.on(B['head']):                                          # the kettle helmet: a dome with a broad sloping brim
        hair(m, 'h_brown', 'none', 'short'); m.loft([(0, .03, 1.36, .212, .175), (0, .02, 1.56, .214, .20)], 'chain', n=8, sq=2.3, caps=(False, False)); m.loft([(0, -.01, 1.60, .315, .32), (0, -.01, 1.615, .315, .32), (0, 0, 1.685, .225, .225), (0, 0, 1.79, .185, .185), (0, 0, 1.87, .07, .07)], 'plate', n=10, capt='plate'); m.loft([(0, 0, 1.675, .235, .235), (0, 0, 1.72, .226, .226)], 't_plain', n=10, caps=(False, False))
    with m.on(B['weaponR']), m.at(HANDR, FWD):
        m.loft([(0, 0, -.80, .034), (0, 0, 2.55, .026)], 'wood', n=5, capt='iron'); m.loft([(0, 0, 2.48, .02, .03), (0, 0, 2.66, .026, .085), (0, 0, 3.02, 0, 0)], 'blade', n=4, phase=0, caps=(False, False), wrap=2); m.loft([(0, 0, 2.36, .045), (0, 0, 2.52, .042)], 'irondark', n=5)
        flap(m, [V(0, .02, 1.95), V(0, .52, 2.12), V(0, .02, 2.36)], [(0, 0), (1, .5), (0, 1)], 't_cloth')
    return m, 'piker', 'attack'

def crossbow(m):
    """Grip in the hand, pointing along +Z; -Y is down."""
    m.loft([(0, .12, -.34, .045, .10), (0, .02, -.02, .042, .060), (0, .01, .62, .046, .058)], 'wood', n=5, sq=3); m.box((.03, .03, .66), 'irondark', (0, .065, .27)); z = .58
    for s in (-1, 1): m.tube([(0, .02, z + .05), (s * .22, .02, z + .03), (s * .42, .02, z - .12), (s * .46, .02, z - .17)], [.045, .042, .030, .020], 'irondark', n=5); m.beam((s * .45, .05, z - .16), (0, .075, .16), .016, tile='white')
    m.loft([(0, .095, .14, .018), (0, .095, .70, .018)], 'wood', n=4); m.loft([(0, .095, .68, .038), (0, .095, .80, 0)], 'blade', n=4); m.tube([(-.05, 0, .64), (-.055, 0, .78), (.055, 0, .78), (.05, 0, .64)], [.018] * 4, 'iron', n=4); m.box((.025, .10, .035), 'iron', (0, -.07, .05))
def crossbowman():
    m = Model('crossbowman'); basic(m, 'd', 'face_d', shirt='t_cloth', sleeve='chain', fore='chain', pants='c_dark', boots='l_brown', glove='l_dark', cuff='l_dark', beltt='l_brown', buckle='gold', ears=False)
    with m.on(B['hips']): skirt(m, 't_hem', flare=.30, bottom=.46, front='t_hem')
    with m.on(B['chest']): m.loft([(0, -.006, .80, .228, .178), (0, -.008, 1.08, .292, .212), (0, 0, 1.22, .24, .19)], 't_cloth', n=8, sq=2.7, caps=(False, False), front='t_tabard'); m.loft([(0, 0, 1.17, .30, .215), (0, .01, 1.31, .185, .17)], 'chain', n=8, sq=2.5, caps=(True, True))
    for s in (-1, 1): pad(m, s, 'l_brown', .155, .08, 'iron')
    with m.on(B['head']): m.loft([(0, .03, 1.32, .222, .19), (0, .02, 1.52, .222, .205)], 'chain', n=8, sq=2.3, caps=(True, False)); helm(m, 'iron', 'gold', 'cap'); m.loft([(0, 0, 1.79, .05), (0, .02, 1.95, .08), (0, .16, 1.98, .06), (0, .26, 1.84, 0)], 't_plume', n=5)
    with m.on(B['back']):                                          # the big standing shield he shoots from behind, carried on his back
        with m.at((0, .265, .98), rz(180)): m.plate([(-.30, -.50), (.30, -.50), (.32, .34), (.20, .50), (-.20, .50), (-.32, .34)], .06, 't_shield', edge='iron', back='planks', uvbox=((-.34, -.42), (.34, .46)))
    with m.on(B['hips']): m.box((.11, .15, .24), 'l_dark', (.28, -.02, .66)); [m.plate([(.235 + .03 * i, .78), (.255 + .03 * i, .78), (.255 + .03 * i, .88), (.235 + .03 * i, .88)], .02, 'white', edge='') for i in range(3)]
    hold(m, HANDR, B['weaponR'], crossbow); return m, 'gunner', 'shoot'

def banner_bearer():
    m = Model('banner-bearer'); basic(m, 'l', 'face_l', shirt='chain', sleeve='chain', fore='l_brown', pants='c_dark', boots='l_dark', glove='l_dark', cuff='gold', beltt='l_dark', buckle='gold', bootcuff='gold', ears=False)
    with m.on(B['hips']): skirt(m, 't_hem', flare=.32, bottom=.42, front='t_hem')
    with m.on(B['chest']): m.loft([(0, -.006, .80, .228, .178), (0, -.008, 1.08, .292, .212), (0, 0, 1.22, .24, .19)], 't_cloth', n=8, sq=2.7, caps=(False, False), front='t_tabard'); mantle(m, 'f_brown', r=.36); [m.beam((s * .15, -.225, 1.16), (s * .15, -.19, .84), .06, .03, 'l_dark', up=(0, -1, 0)) for s in (-1, 1)]
    with m.on(B['head']):                                          # a wolf's head worn over the helmet
        hair(m, 'h_blond', 'none', 'full'); helm(m, 'iron', 'gold', 'cap'); m.loft([(0, .10, 1.30, .22, .13), (0, .08, 1.56, .245, .18), (0, .02, 1.78, .215, .21), (0, -.10, 1.86, .12, .15), (0, -.27, 1.80, .05, .05)], 'f_grey', n=8); [m.loft([(s * .13, .0, 1.86, .05, .03), (s * .15, .02, 2.02, 0, 0)], 'f_grey', n=4) for s in (-1, 1)]
    with m.on(B['back']):                                          # the banner: taller than he is
        m.box((.16, .10, .30), 'l_dark', (0, .22, 1.02)); m.loft([(0, .27, .74, .034), (0, .27, 3.28, .030)], 'wood', n=6, capt='gold'); m.loft([(-.56, .27, 3.08, .032), (.56, .27, 3.08, .032)], 'wood', n=5, auto=True); [m.ball((s * .59, .27, 3.08), .06, 'gold', n=6, rows=1) for s in (-1, 1)]
        bigflag(m, 0, 3.06, 1.02, 1.42, y=.20, n=3, wave=.025); [m.loft([(x, .19, 1.66, .05), (x, .19, 1.54, .02)][::-1], 'gold', n=5) for x in (-.40, 0, .40)]; m.loft([(0, .27, 3.28, .0), (0, .27, 3.40, .09), (0, .27, 3.72, 0)], 'gold', n=4)
    def horn(m): m.tube([(0, -.02, -.26), (0, .02, -.10), (0, .03, .10), (0, -.02, .32), (0, -.14, .50)], [.022, .038, .055, .078, .115], 'bone', n=7, capt='void'); [m.loft([(0, .03, z, r), (0, .03, z + .05, r)], 'gold', n=7, caps=(False, False)) for z, r in ((-.06, .055), (.12, .07))]
    hold(m, HANDR, B['weaponR'], horn); return m, 'human', 'cast'

def engineer():
    m = Model('engineer'); basic(m, 't', 'face_k', shirt='c_linen', fore='skin_t', pants='c_brown', boots='l_dark', glove='l_brown', cuff='l_brown', belly=.05, w=1.06, armk=1.1, buckle='bronze')
    with m.on(B['chest']): m.loft([(0, -.03, .78, .27, .225), (0, -.02, 1.02, .292, .222), (0, -.012, 1.13, .27, .21)], 'l_brown', n=8, sq=2.7, caps=(False, False)); [m.beam((s * .17, -.215, 1.10), (s * .15, -.12, 1.27), .065, .03, 'l_dark', up=(0, -1, 0)) for s in (-1, 1)]; m.box((.17, .04, .13), 'l_dark', (0, -.255, .98)); [m.box((.025, .03, .15), t, (x, -.28, 1.04)) for x, t in ((-.045, 'iron'), (0, 'wood'), (.045, 'bronze'))]
    with m.on(B['hips']): skirt(m, 'l_brown', flare=.315, bottom=.40, w=.25, d=.98); m.box((.20, .03, .07), 't_plain', (0, -.315, .46)); m.box((.12, .12, .15), 'l_tan', (-.29, 0, .70)); m.loft([(-.02, .245, .52, .075), (-.02, .245, .74, .075)], 'chart', n=6)
    pad(m, -1, 'bronze', .165, .09, 'l_dark'); pad(m, 1, 't_hem', .155, .10)
    with m.on(B['head']):
        hair(m, 'h_red', 'short', 'full'); m.loft([(0, 0, 1.58, .232, .228), (0, 0, 1.655, .232, .228)], 'l_dark', n=8, sq=2.3, caps=(False, False))
        for s in (-1, 1):                                          # big brass goggles pushed up on the forehead
            with m.at((s * .095, -.235, 1.645), rx(-78)): m.loft([(0, 0, -.04, .088), (0, 0, .05, .092)], 'bronze', n=8, capt='lens')
    with m.on(B['back']): m.beam((-.20, .22, .86), (.20, .24, 1.38), .05, .03, 'wood'); m.beam((.20, .25, .86), (-.20, .24, 1.38), .05, .03, 'iron'); m.loft([(-.22, .26, 1.10, .075), (.22, .26, 1.10, .075)], 'rope', n=6, auto=True)
    hold(m, HANDR, B['weaponR'], hammer, .56, 'iron')
    with m.on(B['weaponL']), m.at(HANDL + V(0, 0, -.20)): m.box((.16, .40, .19), 'redmetal', full=True); m.box((.17, .41, .035), 'iron', (0, 0, .09)); [m.beam((0, y, .08), (0, y * .6, .20), .03, tile='iron') for y in (-.12, .12)]; m.beam((0, -.09, .20), (0, .09, .20), .04, tile='wood'); m.beam((.04, -.06, .10), (.04, -.24, .20), .035, tile='iron')
    return m, 'human', 'work'

def grenadier():
    m = Model('grenadier'); basic(m, 'l', 'face_l', shirt='t_cloth', sleeve='t_cloth', fore='t_cloth', pants='c_white', boots='l_dark', glove='c_white', cuff='white', beltt='white', buckle='gold', bootcuff='l_dark', armk=1.04, w=1.05)
    with m.on(B['chest']): m.loft([(0, -.004, .80, .234, .180), (0, -.008, 1.10, .30, .214), (0, 0, 1.23, .24, .19)], 't_cloth', n=8, sq=2.7, caps=(False, False), front='c_white'); m.loft([(0, 0, 1.21, .17, .165), (0, 0, 1.31, .185, .185)], 'gold', n=8, caps=(False, False))
    with m.on(B['chest']):                                         # bombs on a broad belt across the chest
        m.beam((.24, -.20, 1.20), (-.22, -.215, .84), .10, .03, 'l_dark', up=(0, -1, 0))
        for t in (.16, .5, .84):
            p = V(.24, -.255, 1.20) * (1 - t) + V(-.22, -.27, .84) * t
            with m.at(p): m.ball((0, 0, 0), .078, 'irondark', n=6, rows=2); m.box((.03, .03, .05), 'rope', (.02, -.01, .085))
    with m.on(B['hips']): m.loft([(0, .05, .40, .30, .26), (0, .01, .80, .226, .168)], 't_hem', n=8, sq=2.5, caps=(True, False), capt='void'); m.box((.16, .17, .22), 'l_dark', (-.31, .02, .64)); m.box((.17, .18, .05), 'gold', (-.31, .02, .76))
    for s in (-1, 1): pad(m, s, 'gold', .15, .05, 'white')
    with m.on(B['head']):                                          # a tall fur cap with a brass plate in front
        hair(m, 'h_black', 'short', None); m.box((.20, .05, .045), 'h_black', (0, -.222, 1.42)); m.loft([(0, 0, 1.60, .222, .218), (0, .01, 1.72, .245, .232), (0, .03, 2.00, .225, .20), (0, .05, 2.16, .15, .14), (0, .06, 2.20, 0)], 'h_black', n=9, sq=2.3, caps=(True, False))
        with m.at((0, -.225, 1.80), rx(-6)): m.plate([(-.17, -.17), (.17, -.17), (.15, .10), (0, .30), (-.15, .10)], .03, 't_star', edge='gold', uvbox=((-.2, -.18), (.2, .22)))
        m.loft([(.20, .02, 1.80, .03), (.24, .03, 2.05, .06), (.23, .04, 2.36, 0)], 't_plume', n=5)
    with m.on(B['weaponR']), m.at(HANDR + V(0, -.10, .04)): bomb(m, .125)
    return m, 'human', 'throw'

# ---------------------------------------------------------------- engines
def battering_ram():
    m = Model('battering-ram'); M = rigs.RAM
    for (_, y, z), b in ((M['wf'], 1), (M['wb'], 2)):
        for s in (-1, 1): C.wheel(m, (s * .82, y, z), M['r'], b, .13)
        with m.on(b): m.loft([(-.96, y, z, .06), (.96, y, z, .06)], 'iron', n=6, auto=True)
    with m.on(0):
        for s in (-1, 1):
            m.beam((s * .62, -1.50, .50), (s * .62, 1.50, .50), .18, .20); [m.beam((s * .62, y, .5), (s * .60, y, 1.78), .14) for y in (-1.25, 0, 1.25)]; m.beam((s * .62, -1.40, 1.76), (s * .62, 1.40, 1.76), .14)
            for k, (y0, y1) in enumerate(((-1.18, -.10), (.10, 1.18))):     # team shields hang along the sides
                with m.at((s * .72, (y0 + y1) / 2, 1.24), rz(s * 90)): m.plate([(-.50, -.36), (.50, -.36), (.50, .36), (-.50, .36)], .06, 't_plain' if k else 't_shield', edge='iron', back='planks', uvbox=((-.5, -.5), (.5, .5)))
        for y in (-1.45, 1.45): m.beam((-.70, y, .50), (.70, y, .50), .16)
        m.gable(0, 0, 1.78, 3.0, 1.45, .82, 'l_dark', axis='y', over=.20, thick=.13, sag=0, gwall=None, rows=1, ridge='beam')
        for y in (-.85, 0, .85):                                   # iron straps and a bright cloth over the hides
            for s in (-1, 1): m.beam((s * .04, y, 2.72), (s * .92, y, 1.76), .12 if y else .62, .05, 'iron' if y else 't_cloth', up=(s, 0, 1))
        for y in (-.9, .9): m.beam((-.60, y, 1.74), (.60, y, 1.74), .13)
    with m.on(3):
        m.loft([(0, 1.55, 1.10, .17), (0, -1.55, 1.10, .20)], 'bark', n=8, auto=True, capt='rings'); [m.loft([(0, y, 1.10, .215), (0, y + .12, 1.10, .215)], 'iron', n=8, auto=True, caps=(False, False)) for y in (-1.2, -.3, .9)]
        for y in (-.9, .9):
            for s in (-1, 1): m.beam((s * .15, y, 1.16), (s * .22, y, 1.72), .04, tile='rope', caps=False)
        m.loft([(0, -1.48, 1.10, .25, .27), (0, -1.70, 1.12, .27, .30), (0, -1.92, 1.08, .20, .23), (0, -2.08, 1.02, .13, .15)], 'iron', n=8, **AX)         # an iron ram's head
        for s in (-1, 1): m.tube([(s * (.24 + .035 * i), -1.60 - math.cos(a) * r, 1.14 + math.sin(a) * r) for i, (a, r) in enumerate(((1.9, .20), (.9, .21), (-.2, .20), (-1.4, .18), (-2.6, .15), (-3.7, .10)))][::-1], [.02, .05, .07, .085, .095, .10], 'bone', n=6); m.box((.04, .07, .06), 'glowyellow', (s * .215, -1.84, 1.20))
    return m, 'ram', 'attack'

def trebuchet():
    m = Model('trebuchet'); M = rigs.TREB; z0 = .50; X, Y, Z = M['arm']
    for (_, y, z), b in ((M['wf'], 1), (M['wb'], 2)):
        for s in (-1, 1): C.wheel(m, (s * .86, y, z), M['r'], b, .13)
        with m.on(b): m.loft([(-.98, y, z, .06), (.98, y, z, .06)], 'iron', n=6, auto=True)
    with m.on(0):
        for s in (-1, 1):
            m.beam((s * .66, -1.65, z0), (s * .66, 1.75, z0), .20, .22); m.beam((s * .64, -1.20, z0), (s * .50, Y - .03, Z + .10), .18); m.beam((s * .64, .95, z0), (s * .50, Y + .03, Z + .10), .18); m.beam((s * .63, -.72, 1.30), (s * .63, .45, 1.30), .12); m.beam((s * .64, Y, z0), (s * .52, Y, Z), .12)
            m.loft([(s * .62, Y, Z, .17), (s * .38, Y, Z, .17)], 'iron', n=8, auto=True)
        for y in (-1.60, 1.70): m.beam((-.76, y, z0), (.76, y, z0), .18)
        m.loft([(-.52, Y, Z, .075), (.52, Y, Z, .075)], 'irondark', n=6, auto=True); m.box((1.2, .9, .06), 'planks', (0, 1.15, .63), full=True)
        with m.at((0, -1.70, .92), rx(-10)): m.plate([(-.62, -.34), (.62, -.34), (.62, .24), (.34, .42), (-.34, .42), (-.62, .24)], .07, 't_shield', edge='beam', back='planks', uvbox=((-.46, -.42), (.46, .46)))
        m.loft([(-.70, 1.42, .84, .09), (.70, 1.42, .84, .09)], 'wood', n=6, auto=True, capt='rings'); m.loft([(-.28, 1.42, .84, .13), (.28, 1.42, .84, .13)], 'rope', n=7, auto=True); [m.beam((s * .74, 1.42 - .2, .84), (s * .74, 1.42 + .2, .84), .05) for s in (-1, 1)]
        for x, y in ((-.38, .95), (.34, 1.0), (-.10, 1.12)): m.ball((x, y, .80), .17, 'rock', n=6, rows=2)
        m.beam((.66, 1.66, .5), (.66, 1.66, 2.5), .06); 
        with m.at((.66, 1.66, 0), rz(82)): m.plate([(.03, 1.85), (.72, 1.95), (.72, 2.25), (.03, 2.48)], .03, 't_banner', uvbox=((.0, 1.85), (.72, 2.48)))
    with m.on(3):
        a, b = V(*M['tip']), V(*M['short']); d = norm(b - a); m.loft([(*(a - d * .12), .06, .07), (0, Y, Z, .105, .125), (*(b + d * .12), .13, .15)], 'wood', n=6, **AX, capt='rings')
        for t in (.25, .5, .78): p = a + (b - a) * t; m.loft([(*p, .125), (*(p + d * .10), .135)], 'rope', n=6, auto=True, caps=(False, False))
        m.loft([(a[0], a[1], a[2] - .10, .06), (a[0], a[1], a[2] + .04, .24), (a[0], a[1], a[2] + .14, .26)], 'l_dark', n=8, capt='l_brown')
    with m.on(4): m.ball((0, M['tip'][1], M['tip'][2] + .24), (.21, .21, .19), 'rock', n=7, rows=2)
    with m.on(5):                                                  # the counterweight: a chest of stone on two irons
        x, y, z = M['short']; [m.beam((s * .20, y, z + .05), (s * .22, y, z - .32), .06, tile='iron') for s in (-1, 1)]; m.loft([(-.26, y, z, .06), (.26, y, z, .06)], 'irondark', n=6, auto=True); m.box((.66, .66, .60), 'planks', (0, y, z - .58), faces='xXyYz', taper=(1.1, 1.1), full=True); m.box((.70, .70, .03), 'void', (0, y, z - .31), faces='Z'); [m.box((.72, .72, .07), 'iron', (0, y, zz), faces='xXyY') for zz in (z - .80, z - .36)]; [m.ball((dx, y + dy, z - .28), .17, 'rock', n=6, rows=1) for dx, dy in ((-.14, -.12), (.15, -.08), (.0, .15))]
    return m, 'trebuchet', 'shoot'

# ---------------------------------------------------------------- beasts on four legs
def wolf(m, fur='f_grey', back='h_black', eye='glowyellow', muzzle='f_white'):
    K = rigs.WOLF
    with m.on(Q['body']):
        m.loft([(0, .52, .76, .06, .08), (0, .42, .745, .145, .165), (0, .12, .73, .140, .155), (0, -.18, .725, .185, .215), (0, -.38, .765, .170, .205), (0, -.50, .82, .10, .13)], fur, n=8, **AX); m.loft([(0, .46, .87, .05, .03), (0, .10, .865, .085, .035), (0, -.25, .925, .10, .045), (0, -.42, .97, .07, .05)], back, n=6, **AX)
        for s in (-1, 1): m.loft([(s * .13, -.36, .70, .075, .13), (s * .125, -.30, .88, .06, .11)], fur, n=6)
    with m.on(Q['neck']):
        m.loft([(0, -.30, .84, .185, .225), (0, -.48, .95, .165, .195), (0, -.62, 1.04, .115, .13)], fur, n=8, auto=True, up=(0, 1, 0)); m.loft([(0, -.26, 1.00, .10, .05), (0, -.46, 1.13, .10, .07), (0, -.56, 1.19, .05, .04)], back, n=5, **AX); m.loft([(0, -.44, .62, .02, .02), (0, -.50, .74, .11, .07), (0, -.58, .90, .10, .06)], muzzle, n=6)
    with m.on(Q['head']):
        m.loft([(0, -.52, 1.055, .08, .09), (0, -.62, 1.08, .145, .130), (0, -.73, 1.06, .125, .108), (0, -.80, 1.03, .070, .068)], fur, n=8, **AX); m.loft([(0, -.78, 1.035, .066, .060), (0, -.99, 1.005, .044, .040)], muzzle, n=6, **AX); m.ball((0, -1.0, 1.025), (.032, .03, .026), 'void', n=5, rows=1)
        for s in (-1, 1): m.loft([(s * .09, -.60, 1.16, .058, .032), (s * .115, -.58, 1.345, 0, 0)], back, n=4); m.box((.028, .030, .022), eye, (s * .078, -.782, 1.083)); m.loft([(s * .12, -.60, 1.02, .05, .07), (s * .17, -.54, .96, 0, 0)], fur, n=4)
        for s in (-1, 1): m.loft([(s * .034, -.955, .985, .014), (s * .034, -.96, .925, 0)], 'bone', n=3, caps=(False, False))
    with m.on(Q['jaw']): m.loft([(0, -.74, .985, .055, .032), (0, -.94, .960, .034, .022)], muzzle, n=6, **AX)
    with m.on(Q['tail']): m.tube([(0, .46, .80), (0, .62, .76), (0, .80, .60), (0, .94, .40)], [.045, .085, .095, 0], fur, n=6, up=(0, 0, 1)); m.loft([(0, .82, .575, .088), (0, .95, .385, 0)], back, n=6, auto=True)
    for k in LEGS:
        s = -1 if k[1] == 'R' else 1; a, e, h = (V(s * q[0], q[1], q[2]) for q in K[k[0]]); b = k[0] == 'B'
        with m.on(Q['leg' + k]): m.tube([a + (0, 0, .05), e], [.115 if b else .085, .050], fur, n=6, caps=(True, True), up=(0, 1, 0))
        with m.on(Q['hoof' + k]): m.tube([e + (0, .005, .03), V(h[0], h[1], .07)], [.055, .040], fur, n=5, caps=(True, False), up=(0, 1, 0)); m.loft([(h[0], h[1] - .03, 0, .052, .078), (h[0], h[1] - .01, .085, .042, .052)], muzzle, n=6, sq=2.6)

def companion_wolf():
    m = Model('companion-wolf'); wolf(m)
    with m.on(Q['neck']): m.loft([(0, -.42, .905, .190, .222), (0, -.50, .955, .176, .205)], 't_plain', n=8, auto=True, up=(0, 1, 0), caps=(False, False)); m.ball((0, -.66, .77), .05, 'gold', n=6, rows=1)
    return m, 'wolf', 'attack'

def mount_wolf():
    m = Model('mount-wolf')
    with tinted(f_grey=(.78, .80, .92)): wolf(m)
    with m.on(Q['body']):                                          # saddle, cloth and girth
        for s in (-1, 1): flap(m, [V(s * .215, .26, .56), V(s * .215, -.16, .56), V(s * .195, -.16, .84), V(s * .165, .26, .84)][::s], [(0, 0), (1, 0), (1, 1), (0, 1)][::s], 't_hem', .02); m.sheet([V(s * .165, .26, .84), V(s * .195, -.16, .84), V(s * .05, -.16, .985), V(s * .05, .26, .93)][::s], 't_plain')
        m.loft([(0, .24, 1.01, .11, .035), (0, .18, .94, .13, .06), (0, -.06, .97, .11, .05), (0, -.13, 1.06, .045, .03)], 'l_brown', n=6, **AX); m.loft([(0, -.17, .725, .195, .228), (0, -.24, .735, .195, .226)], 'l_dark', n=8, caps=(False, False), **AX)
        for s in (-1, 1): m.beam((s * .20, .02, .84), (s * .235, .02, .52), .035, tile='l_dark'); m.box((.03, .11, .03), 'iron', (s * .24, .02, .49)); m.loft([(s * .21, .30, .70, .05, .09), (s * .21, .30, .84, .05, .08)], 'l_tan', n=6)
    with m.on(Q['neck']): m.loft([(0, -.44, .92, .186, .216), (0, -.53, .97, .165, .195)], 'l_dark', n=8, auto=True, up=(0, 1, 0), caps=(False, False)); [m.loft([(math.sin(a) * .18, -.49 - math.cos(a) * .10, .95 + math.cos(a) * .17, .03), (math.sin(a) * .27, -.50 - math.cos(a) * .12, .95 + math.cos(a) * .27, 0)], 'iron', n=4, auto=True) for a in (-1.3, -.65, 0, .65, 1.3)]
    with m.on(Q['head']): m.loft([(0, -.86, 1.03, .062, .056), (0, -.90, 1.025, .060, .054)], 'l_dark', n=6, caps=(False, False), **AX); m.loft([(0, -.66, 1.185, .07, .02), (0, -.80, 1.095, .05, .02)], 'plate', n=5, **AX)
    return m, 'wolf', 'attack'

def bear(m, fur='f_brown', dark='h_brown', muzzle='l_tan'):
    K = rigs.BEAR
    with m.on(Q['body']): m.loft([(0, .82, .82, .10, .12), (0, .68, .82, .28, .30), (0, .25, .79, .35, .34), (0, -.15, .84, .35, .36), (0, -.45, .92, .32, .36), (0, -.64, .95, .20, .23)], fur, n=9, **AX); m.loft([(0, -.10, 1.14, .15, .05), (0, -.38, 1.22, .18, .09), (0, -.60, 1.18, .10, .05)], dark, n=6, **AX); m.ball((0, .84, .88), .07, fur, n=5, rows=1)
    with m.on(Q['neck']): m.loft([(0, -.44, .96, .27, .30), (0, -.66, 1.02, .24, .26), (0, -.84, 1.05, .18, .19)], fur, n=8, **AX)
    with m.on(Q['head']):
        m.loft([(0, -.70, 1.07, .16, .17), (0, -.86, 1.09, .225, .205), (0, -1.02, 1.05, .175, .155), (0, -1.10, 1.02, .10, .095)], fur, n=8, **AX); m.loft([(0, -1.06, 1.02, .10, .085), (0, -1.25, .99, .075, .062)], muzzle, n=6, **AX); m.ball((0, -1.265, 1.02), (.05, .035, .04), 'void', n=6, rows=1)
        for s in (-1, 1): m.ball((s * .165, -.80, 1.26), (.075, .045, .08), dark, n=6, rows=1); m.box((.04, .035, .04), 'void', (s * .105, -1.045, 1.115)); m.loft([(s * .045, -1.20, .955, .018), (s * .045, -1.21, .885, 0)], 'bone', n=3, caps=(False, False))
    with m.on(Q['jaw']): m.loft([(0, -1.0, .955, .09, .045), (0, -1.20, .935, .055, .032)], muzzle, n=6, **AX)
    for k in LEGS:
        s = -1 if k[1] == 'R' else 1; a, e, h = (V(s * q[0], q[1], q[2]) for q in K[k[0]]); b = k[0] == 'B'
        with m.on(Q['leg' + k]): m.tube([a + (0, 0, .08), e], [.20 if b else .175, .125], fur, n=6, caps=(True, True), up=(0, 1, 0))
        with m.on(Q['hoof' + k]):
            m.tube([e + (0, 0, .05), V(h[0], h[1], .10)], [.130, .110], dark, n=6, caps=(True, False), up=(0, 1, 0)); m.loft([(h[0], h[1] - .05, 0, .125, .165), (h[0], h[1] - .02, .13, .105, .125)], dark, n=6, sq=2.6); [m.loft([(h[0] + d, h[1] - .19, .05, .018), (h[0] + d * 1.1, h[1] - .27, .0, 0)], 'bone', n=3, auto=True) for d in (-.07, 0, .07)]

def wild_bear(): m = Model('bear'); bear(m); return m, 'bear', 'attack'
def companion_bear():
    m = Model('companion-bear')
    with tinted(f_brown=(.80, .70, .62)): bear(m, muzzle='l_tan')
    with m.on(Q['neck']): m.loft([(0, -.58, 1.0, .262, .288), (0, -.69, 1.025, .245, .268)], 't_plain', n=8, caps=(False, False), **AX); m.ball((0, -.72, .76), .07, 'gold', n=6, rows=1)
    with m.on(Q['body']):                                          # an armoured back cloth
        m.loft([(0, .34, .80, .36, .355), (0, -.02, .825, .365, .375)], 't_cloth', n=9, caps=(False, False), **AX); [m.loft([(0, y, .80 + dz, .368, .366 + dz), (0, y - .06, .80 + dz, .368, .366 + dz)], 'gold', n=9, caps=(False, False), **AX) for y, dz in ((.36, 0), (.02, .02))]
    with m.on(Q['head']): m.loft([(0, -.80, 1.29, .10, .03), (0, -1.0, 1.215, .09, .03), (0, -1.12, 1.12, .05, .02)], 'plate', n=6, **AX)
    return m, 'bear', 'attack'

def boar():
    """Modelled at the bear's size; registry.SCALE makes it a boar."""
    m = Model('boar'); K = rigs.BEAR; fur, dark = 'h_brown', 'h_black'
    with m.on(Q['body']):
        m.loft([(0, .80, .90, .10, .12), (0, .64, .88, .25, .27), (0, .20, .84, .31, .33), (0, -.22, .90, .34, .40), (0, -.50, .96, .28, .36), (0, -.66, .96, .18, .22)], fur, n=8, **AX)
        for i in range(6): y = .45 - .18 * i; z = (1.13, 1.16, 1.20, 1.28, 1.31, 1.30)[i]; m.loft([(0, y, z - .06, .05, .10), (0, y + .09, z + .13, 0, 0)], dark, n=4)
        m.tube([(0, .80, .98), (.03, .92, .92), (-.02, .96, .78), (0, .94, .66)], [.03, .025, .025, .05], dark, n=4)
    with m.on(Q['neck']): m.loft([(0, -.46, .98, .25, .31), (0, -.84, .98, .19, .22)], fur, n=8, **AX); m.loft([(0, -.60, 1.24, .05, .10), (0, -.52, 1.42, 0, 0)], dark, n=4)
    with m.on(Q['head']):
        m.loft([(0, -.74, 1.00, .19, .21), (0, -.92, .96, .195, .20), (0, -1.14, .86, .125, .13), (0, -1.36, .79, .085, .088)], fur, n=8, **AX); m.loft([(0, -1.34, .795, .098, .092), (0, -1.40, .785, .098, .092)], 'skin_l', n=8, **AX); [m.box((.03, .02, .04), 'void', (s * .04, -1.402, .785)) for s in (-1, 1)]
        for s in (-1, 1): m.loft([(s * .15, -.80, 1.13, .075, .04), (s * .24, -.74, 1.33, 0, 0)], dark, n=4); m.box((.035, .04, .04), 'redmetal', (s * .165, -1.03, 1.00)); m.tube([(s * .08, -1.24, .78), (s * .19, -1.32, .80), (s * .22, -1.30, .98)], [.045, .038, 0], 'bone', n=5)
    with m.on(Q['jaw']): m.loft([(0, -1.0, .80, .10, .05), (0, -1.30, .715, .065, .035)], dark, n=6, **AX)
    for k in LEGS:
        s = -1 if k[1] == 'R' else 1; a, e, h = (V(s * q[0] * .85, q[1], q[2]) for q in K[k[0]])
        with m.on(Q['leg' + k]): m.tube([a + (0, 0, .10), e], [.17, .075], fur, n=6, caps=(True, True), up=(0, 1, 0))
        with m.on(Q['hoof' + k]): m.tube([e + (0, 0, .04), V(h[0], h[1], .09)], [.078, .055], dark, n=5, caps=(True, False), up=(0, 1, 0)); m.loft([(h[0], h[1] - .03, 0, .070, .090), (h[0], h[1], .11, .056, .060)], 'horn', n=5)
    return m, 'bear', 'attack'

def war_elephant():
    m = Model('war-elephant'); K = rigs.ELEPHANT; H = 'c_grey'
    with tinted(f_grey=(.80, .80, .86), c_grey=(.86, .84, .88)):
        with m.on(Q['body']): m.loft([(0, 1.30, 1.78, .22, .28), (0, 1.12, 1.76, .60, .68), (0, .45, 1.66, .78, .82), (0, -.35, 1.70, .78, .82), (0, -.90, 1.86, .62, .68), (0, -1.12, 1.95, .38, .44)], H, n=10, **AX)
        with m.on(Q['tail']): m.tube([(0, 1.26, 1.98), (0, 1.42, 1.62), (0, 1.44, 1.15)], [.06, .04, .03], H, n=4); m.loft([(0, 1.44, 1.18, .03), (0, 1.45, 1.02, .07), (0, 1.45, .86, 0)][::-1], 'h_black', n=4)
        with m.on(Q['neck']): m.loft([(0, -.90, 1.95, .46, .52), (0, -1.20, 2.12, .44, .48)], H, n=8, **AX)
        with m.on(Q['head']):
            m.loft([(0, -1.02, 2.18, .40, .42), (0, -1.28, 2.34, .48, .50), (0, -1.58, 2.24, .42, .44), (0, -1.80, 2.02, .27, .29)], H, n=9, **AX)
            for s in (-1, 1):                                      # wide ears
                with m.at((s * .42, -1.22, 2.36), rz(s * -28)): E = [(0, .20), (s * .34, .30), (s * .66, .08), (s * .60, -.34), (s * .30, -.66), (0, -.36)]; flap(m, [V(x, 0, z) for x, z in E], [(.5 + x * .6 * s * .8, .6 + z * .6) for x, z in E], H, .05, True)
                m.ball((s * .40, -1.62, 2.24), (.05, .07, .06), 'void', n=6, rows=1)
        with m.on(Q['jaw']): m.tube([(0, -1.70, 2.04), (0, -1.96, 1.72), (0, -2.06, 1.28), (0, -2.02, .84), (0, -2.14, .52), (0, -2.34, .46)], [.25, .205, .165, .135, .11, .085], H, n=7)
        for k in LEGS:
            s = -1 if k[1] == 'R' else 1; a, e, h = (V(s * q[0], q[1], q[2]) for q in K[k[0]])
            with m.on(Q['leg' + k]): m.tube([a + (0, 0, .20), e], [.34, .25], H, n=7, caps=(True, True), up=(0, 1, 0))
            with m.on(Q['hoof' + k]):
                m.tube([e + (0, 0, .08), V(h[0], h[1], .16)], [.255, .235], H, n=7, caps=(True, False), up=(0, 1, 0)); m.loft([(h[0], h[1] - .02, 0, .275, .285), (h[0], h[1], .18, .235, .24)], H, n=7); [m.ball((h[0] + d, h[1] - .25, .06), (.065, .05, .065), 'bone', n=5, rows=1) for d in (-.13, 0, .13)]
                m.loft([(h[0], h[1], .42, .262), (h[0], h[1], .56, .268)], 'gold', n=7, caps=(False, False))
    with m.on(Q['head']):
        for s in (-1, 1): m.tube([(s * .24, -1.70, 1.94), (s * .33, -2.02, 1.62), (s * .34, -2.42, 1.58), (s * .24, -2.74, 1.82)], [.105, .095, .075, 0], 'bone', n=6); [m.loft([(*p, .108), (*q, .104)], 'gold', n=6, auto=True, caps=(False, False)) for p, q in (((s * .31, -1.95, 1.69), (s * .33, -2.05, 1.61)), ((s * .338, -2.28, 1.59), (s * .338, -2.38, 1.585)))]
        # armoured forehead
        m.loft([(0, -1.14, 2.845, .24, .05), (0, -1.42, 2.80, .33, .07), (0, -1.66, 2.60, .30, .06), (0, -1.84, 2.28, .17, .05)], 'plate', n=7, **AX); m.loft([(0, -1.36, 2.84, .05, .05), (0, -1.58, 2.74, .07, .06), (0, -1.78, 2.46, .05, .05)], 'gold', n=5, **AX); m.ball((0, -1.66, 2.68), (.10, .08, .10), 't_plain', n=6, rows=1); m.loft([(0, -1.34, 2.84, .05), (0, -1.28, 3.08, .10), (0, -1.10, 3.30, 0)], 't_plume', n=5)
    with m.on(Q['body']):
        # the cloth: over the back and far down both sides
        rows = [(.30, 2.50), (.70, 2.18), (.86, 1.72), (.90, 1.02)]
        for s in (-1, 1):
            for (x0, z0), (x1, z1), t in zip(rows, rows[1:], ('t_plain', 't_cloth', 't_banner')):
                for y0, y1 in ((.78, .05), (.05, -.68)): P4 = [V(s * x1, y0, z1), V(s * x1, y1, z1), V(s * x0, y1, z0), V(s * x0, y0, z0)]; flap(m, P4[::s], [(0, 0), (1, 0), (1, 1), (0, 1)][::s], t, .03)
            m.beam((s * .905, .80, 1.02), (s * .905, -.70, 1.02), .07, .06, 'gold')
        m.loft([(0, -.74, 1.80, .70, .76), (0, -.84, 1.83, .67, .735)], 'l_dark', n=10, caps=(False, False), **AX); m.ball((0, -1.16, 1.52), (.15, .08, .17), 'gold', n=8, rows=1)
        # the howdah: a small wooden fort
        zf = 2.54; m.box((1.20, 1.30, .14), 'beam', (0, .15, zf), full=True)
        for s in (-1, 1):
            m.box((.09, 1.30, .42), 'planks', (s * .58, .15, zf + .26), full=True); m.box((1.08, .09, .42), 'planks', (0, .15 + s * .61, zf + .26), full=True); [m.beam((s * .58, .15 + t * .61, zf), (s * .58, .15 + t * .61, zf + (1.0 if t > 0 else .66)), .12) for t in (-1, 1)]
            for y in (-.14, .44):
                with m.at((s * .64, y, zf + .24), rz(s * 90)): m.plate(circle(.21, 8), .05, 'gold'); m.plate(circle(.16, 8), .09, 't_plain', edge='')
            m.beam((s * .58, .76, zf + .9), (s * .58, .76, zf + 1.75), .06)
            with m.at((s * .58, .76, 0), rz(74)): m.plate([(.02, zf + 1.15), (.44, zf + 1.28), (.44, zf + 1.46), (.02, zf + 1.72)], .03, 't_hem')
        with m.at((0, -.53, zf + .26)): m.plate([(-.34, -.16), (.34, -.16), (.34, .20), (-.34, .20)], .05, 't_shield', uvbox=((-.34, -.34), (.34, .34)))
    with m.on(Q['top']), m.at((0, .18, 2.60), scale=1.12):         # the archer inside it
        m.loft([(0, 0, 0, .20, .16), (0, 0, .34, .21, .155), (0, 0, .56, .27, .18), (0, 0, .70, .24, .16), (0, 0, .78, .11, .10)], 't_cloth', n=8, sq=2.6, front='t_tabard'); m.loft([(0, 0, .58, .32, .21), (0, 0, .70, .28, .19), (0, 0, .80, .15, .13)], 'l_brown', n=8, sq=2.5)
        with m.at((0, 0, -.52), scale=1.0): head(m, 'face_t', 'skin_t', ears=False); helm(m, 'iron', 'gold', 'cap'); m.loft([(0, 0, 1.79, .035), (0, .04, 1.98, .065), (0, .16, 2.0, 0)], 't_plume', n=5)
        m.tube([(.27, 0, .66), (.38, -.26, .62), (.34, -.54, .66)], [.10, .085, .07], 'c_green', n=6); m.tube([(-.27, 0, .66), (-.42, -.06, .58), (-.08, -.20, .66)], [.10, .085, .07], 'c_green', n=6)
        with m.at((.34, -.58, .66), scale=1.25):
            for s in (-1, 1): m.tube([(0, 0, 0), (0, .01, s * .20), (0, .09, s * .44), (0, .17, s * .60)], [.042, .042, .034, .02], 'wood', n=5)
            m.box((.012, .012, 1.16), 'white', (0, .17, 0), faces='xXyY')
        m.beam((-.06, -.20, .68), (.36, -.82, .68), .03, tile='wood'); m.loft([(.34, -.79, .68, .035), (.41, -.90, .68, 0)], 'blade', n=4, auto=True)
    return m, 'elephant', 'attack'

def mount_horse():
    m = Model('mount-horse'); C.horse(m, hide='horse', mane='h_black', sock='white'); R = C.R
    with m.on(R['body']):                                          # a tall saddle with stirrups, bedroll and bags
        m.loft([(0, .40, 1.60, .15, .045), (0, .32, 1.46, .19, .09), (0, .05, 1.40, .17, .08), (0, -.16, 1.45, .13, .07), (0, -.23, 1.60, .055, .04)], 'l_dark', n=6, **AX); m.ball((0, -.24, 1.63), .05, 'gold', n=6, rows=1); m.loft([(-.34, .58, 1.40, .10), (.34, .58, 1.40, .10)], 't_cloth', n=7, auto=True, capt='rings')
        for s in (-1, 1): m.beam((s * .26, .04, 1.34), (s * .345, .0, .78), .05, .03, 'l_dark'); m.box((.05, .16, .04), 'iron', (s * .35, 0, .72)); m.loft([(s * .33, .56, .92, .07, .14), (s * .33, .56, 1.14, .075, .13)], 'l_tan', n=6, sq=2.8); m.box((.05, .22, .09), 'l_dark', (s * .385, .56, 1.13))
    with m.on(R['neck']): [m.beam((s * .13, -.40, 1.50), (s * .11, -.80, 1.60), .03, tile='l_dark') for s in (-1, 1)]
    with m.on(R['head']): m.loft([(0, -1.02, 1.63, .093, .112), (0, -1.07, 1.59, .088, .106)], 'l_dark', n=7, caps=(False, False), **AX); [m.ball((s * .10, -1.05, 1.60), .03, 'gold', n=5, rows=1) for s in (-1, 1)]; m.loft([(0, -.80, 1.93, .05, .02), (0, -.96, 1.80, .045, .02)], 't_plain', n=5, **AX)
    return m, 'horse', None

def deer():
    """Modelled at a horse's size on its skeleton; registry.SCALE makes it a deer."""
    m = Model('deer'); R = C.R; K = rigs.HORSE; F, W = 'f_brown', 'f_white'
    with tinted(f_brown=(1.0, .82, .62)):
        with m.on(R['body']): m.loft([(0, .78, 1.14, .08, .10), (0, .66, 1.12, .19, .22), (0, .30, 1.06, .205, .235), (0, -.10, 1.05, .20, .235), (0, -.42, 1.10, .205, .26), (0, -.62, 1.16, .12, .16)], F, n=8, **AX); m.loft([(0, .30, .845, .11, .03), (0, -.20, .835, .11, .03)], W, n=6, **AX); m.loft([(0, .80, 1.14, .10, .13), (0, .74, 1.13, .13, .16)][::-1], W, n=6, **AX)
        with m.on(R['neck']): m.loft([(0, -.44, 1.18, .125, .21), (0, -.64, 1.48, .095, .14), (0, -.80, 1.76, .08, .10)], F, n=6, auto=True, up=(0, 1, 0), caps=(False, True))
        with m.on(R['head']):
            m.loft([(0, -.70, 1.80, .075, .09), (0, -.84, 1.80, .105, .120), (0, -1.02, 1.68, .072, .080), (0, -1.16, 1.60, .050, .052)], F, n=7, **AX); m.ball((0, -1.17, 1.605), (.045, .03, .04), 'void', n=6, rows=1)
            for s in (-1, 1):
                m.loft([(s * .09, -.74, 1.86, .05, .03), (s * .24, -.70, 1.94, .055, .03), (s * .33, -.68, 1.95, 0, 0)], F, n=5, auto=True); m.box((.03, .05, .05), 'void', (s * .095, -.90, 1.79))
                m.tube([(s * .05, -.76, 1.90), (s * .16, -.68, 2.12), (s * .36, -.62, 2.34), (s * .40, -.74, 2.66)], [.040, .036, .032, 0], 'bone', n=5)       # antlers
                for a, b in (((s * .15, -.69, 2.10), (s * .17, -.94, 2.26)), ((s * .28, -.645, 2.25), (s * .24, -.84, 2.50)), ((s * .36, -.62, 2.34), (s * .54, -.54, 2.52))): m.loft([(*a, .030), (*b, 0)], 'bone', n=4, auto=True)
        with m.on(R['tail']): m.loft([(0, .78, 1.28, .05), (0, .92, 1.22, .07), (0, .98, 1.06, 0)], W, n=5, auto=True)
        for k in LEGS:
            s = -1 if k[1] == 'R' else 1; a, e, h = (V(s * q[0] * .85, q[1], q[2]) for q in K[k[0]]); b = k[0] == 'B'
            with m.on(R['leg' + k]): m.tube([a + (0, .02 if b else 0, .06), e], [.145 if b else .105, .052], F, n=5, caps=(False, True), up=(0, 1, 0))
            with m.on(R['hoof' + k]): m.tube([e + (0, 0, .04), V(h[0], h[1], .14)], [.056, .036], F, n=5, caps=(True, False), up=(0, 1, 0)); m.loft([(h[0], h[1] - .02, 0, .058, .070), (h[0], h[1], .15, .042, .044)], 'horn', n=5)
    return m, 'horse', None

def companion_hawk():
    m = Model('companion-hawk', 50); K = {b: i for i, b in enumerate(rigs.HKB)}; F = 'f_brown'
    with m.on(K['body']): m.loft([(0, .28, 1.74, .05, .05), (0, .12, 1.745, .105, .10), (0, -.08, 1.765, .125, .125), (0, -.20, 1.80, .085, .09)], F, n=7, **AX); m.loft([(0, .12, 1.665, .07, .03), (0, -.10, 1.655, .085, .035), (0, -.19, 1.72, .06, .04)], 'f_white', n=6, **AX); m.loft([(0, -.13, 1.785, .125, .125), (0, -.17, 1.79, .112, .112)], 't_plain', n=7, caps=(False, False), **AX)
    with m.on(K['head']): m.loft([(0, -.17, 1.82, .07, .07), (0, -.26, 1.86, .092, .088), (0, -.34, 1.855, .06, .058)], 'f_white', n=7, **AX); m.loft([(0, -.33, 1.86, .045, .045), (0, -.42, 1.845, .028, .032), (0, -.445, 1.79, 0, 0)], 'gold', n=5, **AX); [m.box((.025, .035, .03), 'void', (s * .070, -.305, 1.875)) for s in (-1, 1)]
    with m.on(K['tail']):
        for a in (-20, 0, 20):
            with m.at((0, .22, 1.745), rz(a)): flap(m, [V(-.05, 0, 0), V(.05, 0, 0), V(.075, .36, -.01), V(-.075, .36, -.01)], [(0, 1), (1, 1), (1, 0), (0, 0)], F if a else 'f_white', .010)
    with m.on(K['feet']): [(m.tube([(s * .05, .05, 1.68), (s * .05, .04, 1.57)], [.035, .018], 'gold', n=4), [m.loft([(s * .05 + d, .03, 1.575, .016), (s * .05 + d * 2, -.03, 1.53, 0)], 'horn', n=3, auto=True) for d in (-.02, .02)]) for s in (-1, 1)]
    for S, s in (('R', -1), ('L', 1)):
        w, t = V(s * .09, -.06, 1.80), V(s * .52, -.10, 1.84); e = [V(s * .07, .14, 1.775), V(s * .30, .20, 1.80), V(s * .52, .20, 1.825)]
        with m.on(K['wing' + S]): flap(m, [w + V(0, -.05, 0), t + V(0, -.06, 0), e[2], e[1], e[0]][::s], [(0, 1), (1, 1), (1, 0), (.5, 0), (0, 0)][::s], F, .010); m.tube([w + V(0, -.04, 0), t + V(0, -.05, 0)], [.045, .032], F, n=5)
        with m.on(K['tip' + S]):
            m.tube([t + V(0, -.05, 0), V(s * .80, -.10, 1.85)], [.032, .018], F, n=5); flap(m, [t + V(0, -.06, 0), V(s * .82, -.11, 1.85), V(s * .80, .10, 1.84), e[2]][::s], [(0, 1), (1, 1), (1, 0), (0, 0)][::s], F, .010)
            for (x, y), (u, v) in (((.80, -.10), (1.08, -.08)), ((.80, -.03), (1.06, .06)), ((.77, .04), (.98, .18)), ((.70, .08), (.84, .27))): d = norm(V(s * (u - x), v - y, 0)); n_ = V(-d[1], d[0], 0) * .036 * s; flap(m, [V(s * x, y, 1.845) - n_, V(s * u, v, 1.85) - n_ * .6, V(s * u, v, 1.85) + n_ * .6, V(s * x, y, 1.845) + n_][::s], [(0, 0), (1, 0), (1, 1), (0, 1)][::s], 'h_black', .010)
    return m, 'hawk', 'attack'

# ---------------------------------------------------------------- travellers
def drop(m, bones):
    """Take away everything that hangs on these bones."""
    k = [i for i, f in enumerate(m.f) if m.b[f[0]] not in bones]; m.f, m.uv, m.tint = ([a[i] for i in k] for a in (m.f, m.uv, m.tint))
def trade_caravan():
    m = C.settler_wagon(True)[0]; drop(m, (0, 13)); m.name = 'trade-caravan'      # the ox and the wheels of the goods wagon, with a new wagon on top
    with m.on(0):
        m.box((1.20, 2.5, .40), 'planks', (0, .52, .84), taper=(1.10, 1.05), full=True); m.box((1.26, 2.58, .08), 'redmetal', (0, .52, .62)); m.beam((0, -.70, .62), (0, -2.05, .78), .10); [m.beam((s * .68, -.78, 1.06), (s * .68, 1.84, 1.06), .09, .09, 'gold') for s in (-1, 1)]
        for s in (-1, 1): [m.beam((s * .62, y, 1.0), (s * .62, y, 2.15), .08) for y in (-.45, 1.68)]
        n, W, L0, L1 = 4, .86, -.66, 1.92                          # a striped awning, sagging between its poles, with a scalloped edge
        for i in range(n):
            y0, y1 = L0 + (L1 - L0) * i / n, L0 + (L1 - L0) * (i + 1) / n; z = lambda y: 2.58 + .10 * abs(y - .63) / 1.3; t = 't_plain' if i % 2 == 0 else 'canvas'
            for s in (-1, 1): flap(m, [V(s * W, y0, z(y0) - .44), V(s * W, y1, z(y1) - .44), V(0, y1, z(y1)), V(0, y0, z(y0))][::s], [(0, 0), (1, 0), (1, 1), (0, 1)][::s], t, .010); flap(m, [V(s * (W + .02), (y0 + y1) / 2, z(y0) - .74), V(s * W, y1, z(y1) - .44), V(s * W, y0, z(y0) - .44)][::s], [(.5, 0), (1, 1), (0, 1)][::s], t, .010)
        m.loft([(0, L0 - .05, 2.69, .045), (0, .63, 2.59, .045), (0, L1 + .05, 2.69, .045)], 'wood', n=5, auto=True, capt='gold'); [m.ball((0, y, 2.70), .08, 'gold', n=6, rows=1) for y in (L0 - .06, L1 + .06)]
        for x, y, z, k, t in ((-.28, .10, 1.30, .52, 4), (.32, 1.34, 1.30, .52, 6)):
            with m.at((x, y, z), rz(t)): m.box((k, k, k), 'crate')
        for i, (x, z, t) in enumerate(((-.42, 1.14, 'c_red'), (-.16, 1.14, 'c_green'), (-.29, 1.36, 'c_purple'))): m.loft([(x, .62, z, .13), (x, 1.72, z, .13)], t, n=7, auto=True, capt='rings')       # bolts of cloth
        for x, y, tl in ((.34, .12, 'staves'), (.36, .66, 'staves')): m.loft([(x, y, 1.04, .18), (x, y, 1.32, .22), (x, y, 1.60, .18)], tl, n=8, capt='p_yellow' if y > .5 else 'p_red')
        pot(m, (.34, 1.34, 1.66), .15, 'gold'); pot(m, (-.30, .10, 1.68), .14, 'bronze'); m.box((.95, .34, .08), 'planks', (0, -.86, 1.12)); m.box((1.0, .06, .36), 'planks', (0, -.72, .98))
        for s, y, t in ((-1, .10, 'bronze'), (-1, 1.15, 'iron'), (1, .55, 'bronze'), (1, 1.35, 'gold')): pot(m, (s * .84, y, 1.42), .13, t); m.beam((s * .84, y, 1.50), (s * .80, y, 1.90), .025, tile='rope')
        # the driver
        with m.at((0, -.84, .36)):
            m.loft([(0, 0, .80, .24, .20), (0, 0, 1.0, .235, .18), (0, 0, 1.20, .25, .165), (0, 0, 1.29, .11, .10)], 't_cloth', n=8, sq=2.5); [m.tube([(s * .11, -.05, .88), (s * .13, -.34, .84), (s * .13, -.38, .52)], [.10, .09, .07], 'c_brown', n=5) for s in (-1, 1)]; [m.tube([(s * .25, 0, 1.17), (s * .30, -.16, 1.0), (s * .12, -.34, 1.02)], [.085, .075, .055], 't_cloth', n=5) for s in (-1, 1)]
            with m.at((0, 0, -.19), scale=1.14): head(m, 'face_k', 'skin_t', ears=False); hair(m, 'h_black', 'none', 'short'); m.loft([(0, 0, 1.63, .36, .36), (0, 0, 1.66, .35, .35), (0, 0, 1.70, .20, .20), (0, 0, 1.86, .10, .10)], 'hay', n=9); m.loft([(0, 0, 1.68, .215), (0, 0, 1.73, .20)], 'p_red', n=9, caps=(False, False))
        m.beam((0, -1.18, 1.38), (0, -2.2, 1.28), .025, tile='l_dark')
    with m.on(13): m.loft([(.66, -.52, 1.56, .07), (.66, -.52, 1.72, .085)], 'glowyellow', n=6); m.loft([(.66, -.52, 1.72, .11), (.66, -.52, 1.86, .02)], 'bronze', n=6); m.beam((.66, -.52, 1.84), (.66, -.52, 2.0), .03, tile='iron')
    return m, 'wagon', None

def refugee():
    m = Model('refugee'); basic(m, 'l', 'face_old', shirt='c_rag', sleeve='c_rag', pants='c_rag', boots='c_linen', foot='l_brown', beltt='rope', buckle=None, cuff='c_linen', armk=.95)
    with m.on(B['hips']): skirt(m, 'c_grey', flare=.27, bottom=.46); m.box((.14, .03, .16), 'c_linen', (.10, -.235, .62), shear=(0, .02))
    with m.on(B['chest']): mantle(m, 'c_brown', r=.37, low=1.0); m.box((.15, .03, .15), 'c_linen', (-.15, -.245, 1.10))
    with m.on(B['head']): hair(m, 'h_grey', 'none', 'short'); hood(m, 'c_brown', k=1.02)
    cape(m, 'c_brown', .30, .62, z=1.20, y=.17, inner='c_rag')
    with m.on(B['back']):                                          # all that is left, tied in a bed sheet
        m.loft([(0, .34, .78, .16, .12), (0, .38, .92, .27, .20), (0, .38, 1.12, .29, .21), (0, .35, 1.30, .17, .13), (0, .34, 1.36, .06, .06), (0, .36, 1.48, .13, .10)], 'c_linen', n=8); [m.beam((s * .20, -.02, 1.27), (s * .05, .32, 1.35), .05, .04, 'c_linen') for s in (-1, 1)]; rolled(m, (-.34, .34, .72), (.34, .34, .72), .085, 'c_brown'); pot(m, (.33, .42, .98), .09, 'irondark'); m.box((.14, .15, .14), 'c_green', (-.20, .44, 1.28))
    with m.on(B['weaponR']), m.at(HANDR): m.tube([(0, .05, -.62), (0, 0, 0), (.01, -.05, .46), (0, .03, .62)], [.024, .028, .030, .034], 'wood', n=5)
    return m, 'human', None

def king():
    m = Model('king'); robed(m, 'l', 'face_old', robe='c_purple', front='c_purple', sleeve='c_purple', cuff='f_white', beltt='gold', buckle='p_red', hem='gold', bottom=.08, flare=.40, belly=.06, w=1.05, boots='gold', ears=False)
    with m.on(B['hips']): m.box((.25, .035, .62), 't_plain', (0, -.285, .47), shear=(0, .10), taper=(.8, 1)); [m.beam((s * .13, -.225, .78), (s * .165, -.345, .15), .045, .03, 'gold', up=(0, -1, 0)) for s in (-1, 1)]
    # the cloak in the team's colour, wide and long, with white fur down both edges and along the hem
    z, L, W, y, fl = 1.30, 1.18, .50, .33, 1.50; cape(m, 't_plain', W, L, z=z, y=y, flare=fl, inner='c_white')
    with m.on(B['back']):
        R = [(z, W * .62, y - .02), (z - L * .22, W * .95, y + .045), (z - L * .62, W * 1.12, y + .10), (z - L, W * fl, y + .17)]
        for s in (-1, 1): [m.beam((s * w1, y1 - .06, z1), (s * w0, y0 - .06, z0), .11, .07, 'f_white', up=(0, 1, 0)) for (z1, w1, y1), (z0, w0, y0) in zip(R, R[1:])]; m.beam((s * W * fl, y + .11, z - L + .03), (0, y + .21, z - L + .01), .09, .13, 'f_white', up=(0, 1, 0))
        m.ball((0, y + .125, .92), (.15, .03, .17), 'gold', n=8, rows=1)
    with m.on(B['chest']):                                         # a broad fur collar with dark tails, and a chain of office
        m.loft([(0, .01, 1.06, .42, .29), (0, .015, 1.18, .40, .28), (0, .03, 1.33, .22, .20)], 'f_white', n=10, sq=2.3, capt='f_white')
        for a in (-150, -125, -90, -55, -30, 30, 90, 150): c, q = math.cos(math.radians(a)), math.sin(math.radians(a)); m.loft([(c * .425, .01 + q * .295, 1.07, 0), (c * .415, .012 + q * .29, 1.16, .028)], 'h_black', n=4, caps=(False, True))
        m.tube([(-.20, -.24, 1.20), (-.10, -.31, 1.05), (.10, -.31, 1.05), (.20, -.24, 1.20)], [.03] * 4, 'gold', n=5); m.ball((0, -.335, 1.01), (.08, .04, .09), 'p_red', n=8, rows=1)
    with m.on(B['head']):                                          # long white hair and beard under a tall golden crown
        hair(m, 'f_white', 'long', 'full'); m.loft([(0, -.19, .98, 0, 0), (0, -.19, 1.16, .09, .05), (0, -.165, 1.30, .14, .08)], 'f_white', n=6)
        m.loft([(0, 0, 1.63, .262, .256), (0, 0, 1.72, .268, .262)], 'gold', n=12, caps=(True, False)); m.loft([(0, 0, 1.70, .215), (0, 0, 1.86, .235), (0, 0, 1.95, .12)], 't_plain', n=8, caps=(False, True))
        for i in range(8): a = math.pi / 4 * i - math.pi / 2; c, q = math.cos(a), math.sin(a); big = i % 2 == 0; h = 2.10 if big else 1.96; m.loft([(c * .255, q * .25, 1.70, .085, .085), (c * .275, q * .27, 1.80, .07, .07), (c * .31, q * .305, h, 0, 0)], 'gold', n=4, caps=(False, False)); big and m.ball((c * .31, q * .305, h), .038, 'p_white', n=5, rows=1); m.ball((c * .27, q * .264, 1.675), .036, 'p_red' if big else 'glowgreen', n=5, rows=1)
        m.ball((0, 0, 1.98), .07, 'gold', n=6, rows=1)
    def sceptre(m):
        m.loft([(0, 0, -.30, .030), (0, 0, .62, .034)], 'gold', n=6); [m.loft([(0, 0, q, .055), (0, 0, q + .06, .055)], 'gold', n=6) for q in (-.32, .12, .56)]; m.loft([(0, 0, .60, .05), (0, 0, .72, .12), (0, 0, .80, .10)], 'gold', n=8); m.ball((0, 0, .88), (.115, .115, .125), 'p_red', n=8, rows=2)
        for k in range(4): a = math.pi / 2 * k; c, q = math.cos(a), math.sin(a); m.tube([(c * .09, q * .09, .74), (c * .15, q * .15, .88), (c * .05, q * .05, 1.04)], [.026, .026, .018], 'gold', n=4)
        m.loft([(0, 0, 1.00, .05), (0, 0, 1.08, .065), (0, 0, 1.20, 0)], 'gold', n=5)
    hold(m, HANDR, B['weaponR'], sceptre); return m, 'human', 'attack'

UNITS = {'king': king, 'pikeman': pikeman, 'crossbowman': crossbowman, 'banner-bearer': banner_bearer, 'engineer': engineer, 'battering-ram': battering_ram, 'trebuchet': trebuchet, 'war-elephant': war_elephant, 'grenadier': grenadier, 'mount-horse': mount_horse, 'mount-wolf': mount_wolf,
         'companion-wolf': companion_wolf, 'companion-bear': companion_bear, 'companion-hawk': companion_hawk, 'deer': deer, 'boar': boar, 'bear': wild_bear, 'trade-caravan': trade_caravan, 'refugee': refugee}
SCALE = {'king': 1.20, 'mount-wolf': 1.55, 'deer': .74, 'boar': .68, 'companion-bear': 1.05, 'bear': 1.12}

# ---------------------------------------------------------------- people of the world: each has one big shape of its own
def npc_trader():
    m = Model('npc-trader'); basic(m, 't', 'face_k', shirt='c_green', sleeve='c_linen', pants='c_brown', boots='l_dark', cuff='l_tan', beltt='c_red', buckle='gold', belly=.03, bootcuff='l_tan')
    with m.on(B['hips']): skirt(m, 'c_green', flare=.29, bottom=.48); purse(m, -1); purse(m, 1)
    with m.on(B['chest']): mantle(m, 'c_red', 'gold', r=.34); [m.beam((s * .17, -.225, 1.20), (s * .17, -.19, .86), .07, .03, 'l_dark', up=(0, -1, 0)) for s in (-1, 1)]
    with m.on(B['head']): hair(m, 'h_black', 'none', 'full'); m.loft([(0, .0, 1.58, .235, .23), (0, .01, 1.70, .262, .255), (0, .03, 1.80, .215, .21), (0, .04, 1.86, .09, .09)], 'c_purple', n=9); m.loft([(0, 0, 1.575, .245, .24), (0, 0, 1.64, .252, .247)], 'p_yellow', n=9, caps=(False, False)); m.ball((0, -.25, 1.66), (.05, .035, .06), 'glowgreen', n=6, rows=1)
    with m.on(B['back']):                                          # a pack taller than he is, hung with everything he sells
        for s in (-1, 1): m.beam((s * .27, .24, .58), (s * .27, .30, 2.42), .055)
        for z in (.62, 1.40, 2.05): m.beam((-.30, .26 + .03 * (z - .6), z), (.30, .26 + .03 * (z - .6), z), .05)
        m.box((.62, .36, .58), 'crate', (0, .46, .92)); m.box((.56, .34, .40), 'l_brown', (0, .46, 1.43)); m.box((.58, .05, .10), 'l_dark', (0, .64, 1.42)); m.box((.09, .03, .10), 'gold', (0, .67, 1.42))
        for z, t, x in ((1.74, 'c_red', .42), (1.97, 'p_yellow', .38), (2.18, 'c_purple', .34)): rolled(m, (-x, .46, z), (x, .46, z), .125, t)
        m.loft([(-.02, .46, 2.28, .15), (0, .46, 2.40, .22), (.02, .46, 2.56, .15), (.02, .46, 2.62, .07), (.03, .46, 2.72, .11)], 'c_linen', n=7)
        for s, z, t, r in ((-1, 1.52, 'bronze', .13), (-1, 1.10, 'iron', .11), (1, 1.58, 'gold', .12), (1, 1.12, 'bronze', .13)): pot(m, (s * .44, .42, z), r, t); m.beam((s * .44, .42, z + .08), (s * .34, .42, z + .34), .022, tile='rope')
        with m.at((0, .68, .92), rz(180)): m.plate(circle(.19, 9), .04, 'irondark'); m.beam((0, -.02, -.18), (0, -.02, -.44), .045, tile='irondark')
    with m.on(B['weaponR']), m.at(HANDR): m.tube([(0, .03, -.60), (0, 0, 0), (0, -.02, .70), (0, -.10, .84), (0, -.20, .80)], [.028, .032, .032, .030, .026], 'wood', n=5)
    return m, 'human', None

def npc_weaponsmith():
    m = Model('npc-weaponsmith'); basic(m, 't', 'face_mean', shirt='c_linen', sleeve='skin_t', fore='skin_t', pants='c_dark', boots='l_dark', cuff='l_dark', beltt='l_dark', buckle='iron', armk=1.38, w=1.14, glove='skin_t')
    with m.on(B['chest']): m.loft([(0, -.03, .78, .275, .205), (0, -.03, 1.02, .305, .222), (0, -.02, 1.15, .24, .205)], 'l_dark', n=8, sq=2.7, caps=(False, False)); [m.beam((s * .15, -.20, 1.13), (s * .16, -.10, 1.285), .07, .04, 'l_dark', up=(0, -1, 0)) for s in (-1, 1)]; m.box((.16, .03, .12), 'l_brown', (0, -.26, 1.0))
    with m.on(B['hips']): skirt(m, 'l_dark', flare=.33, bottom=.38, w=.255, d=.95); m.box((.20, .03, .08), 'redmetal', (0, -.315, .45)); [m.beam((.27, y, .80), (.31, y, .48), .035, tile='iron') for y in (-.04, .04)]
    with m.on(B['head']): hair(m, 'h_red', 'none', 'braid'); m.loft([(0, 0, 1.60, .222, .214), (0, 0, 1.67, .222, .214)], 'c_red', n=8, sq=2.3, caps=(False, False)); m.loft([(.10, .18, 1.66, .05), (.18, .30, 1.56, .05), (.20, .34, 1.38, 0)], 'c_red', n=4)
    with m.on(B['back']):                                          # a great hammer and a great sword crossed on his back, a third blade between them
        with m.at((0, .24, 1.16), ry(-40)):
            m.loft([(0, 0, -.72, .045), (0, 0, .66, .045)], 'wood', n=6, capt='rings'); m.box((.62, .34, .36), 'irondark', (0, 0, .80), taper=(.94, .94)); m.box((.70, .39, .08), 'gold', (0, 0, .80)); [m.box((.05, .30, .30), 'plate', (s * .32, 0, .80)) for s in (-1, 1)]
        with m.at((0, .35, 1.16), ry(40)): 
            with m.at((0, 0, .62), rx(180) @ rz(90)): sword(m, 1.52, .155, 'blade', 'gold', 'l_dark', hilt=.46, thick=.032)
        m.loft([(0, .24, 1.02, .12, .07), (0, .24, 1.30, .12, .07)], 'l_brown', n=6)
    hold(m, HANDR, B['weaponR'], hammer, .50, 'iron'); return m, 'human', None

def npc_armorsmith():
    m = Model('npc-armorsmith'); basic(m, 'l', 'face_old', shirt='c_grey', sleeve='chain', fore='plate', pants='l_brown', boots='iron', glove='iron', cuff='gold', knee='gold', w=1.08, armk=1.15, belly=.03, beltt='l_dark', buckle='gold')
    with m.on(B['chest']): m.loft([(0, -.02, .84, .26, .205), (0, -.03, 1.06, .32, .245), (0, -.01, 1.22, .26, .20)], 'plate', n=8, sq=2.7, caps=(False, False)); m.loft([(0, -.022, .82, .268, .212), (0, -.022, .88, .27, .218)], 'gold', n=8, sq=2.7, caps=(False, False)); m.ball((0, -.27, 1.08), (.07, .04, .09), 'redmetal', n=8, rows=1)
    with m.on(B['hips']): skirt(m, 'l_brown', flare=.32, bottom=.42, w=.25); [m.box((.19, .06, .30), 'plate', (s * .25, -.12, .66), taper=(.85, 1), shear=(0, .03)) for s in (-1, 1)]
    for s in (-1, 1):                                              # shoulder plates as wide as barrels
        with m.on(B['armR' if s < 0 else 'armL']), m.at((s * .42, .01, 1.24), ry(s * 20)):
            for i in range(3): z, r = -.15 * i, .25 + .03 * i; m.loft([(0, 0, z - .13, r * 1.06), (0, 0, z, r), (0, 0, z + .13, r * .70), (0, 0, z + .19, 0)][:4 if i == 0 else 2], 'plate' if i % 2 == 0 else 'platedark', n=8, caps=(False, False)); m.loft([(0, 0, z - .145, r * 1.12), (0, 0, z - .095, r * 1.09)], 'gold', n=8, caps=(True, False), capt='void')
            m.loft([(s * .06, 0, .13, .06), (s * .12, 0, .42, 0)], 'gold', n=5)
    with m.on(B['head']): hair(m, 'h_grey', 'none', 'full'); m.loft([(0, .05, 1.42, .218, .18), (0, .04, 1.60, .22, .195), (0, .02, 1.72, .17, .17)], 'h_grey', n=8, sq=2.3); m.loft([(0, 0, 1.60, .232, .226), (0, 0, 1.66, .232, .226)], 'l_dark', n=8, sq=2.3, caps=(False, False)); m.loft([(0, -.10, 1.68, .20, .15), (0, -.16, 1.84, .18, .10), (0, -.12, 1.94, .08, .06)], 'irondark', n=8); m.box((.24, .03, .05), 'fire', (0, -.262, 1.80))
    shield(m, HANDL, B['weaponL'], [(x * 1.05, z * 1.05) for x, z in KITE(.30, .50)], 'redmetal', 'gold', .09, 'gold', off=.14)
    with m.on(B['weaponL']), m.at(HANDL + V(0, -.262, 0)): [m.beam((0, .01, z), (s * .22, .045, z - .17), .075, .03, 'gold', up=(0, -1, 0)) for s in (-1, 1) for z in (.34, -.08)]
    hold(m, HANDR, B['weaponR'], hammer, .46, 'bronze'); return m, 'human', None

def npc_priestess():
    m = Model('npc-priestess'); robed(m, 'd', 'face_f_d', robe='c_white', front='c_white', sleeve='c_white', cuff='gold', beltt='gold', buckle='magic', hem='gold', bottom=.06, flare=.43, w=.92, boots='gold')
    with m.on(B['hips']): m.box((.20, .035, .66), 'c_purple', (0, -.285, .46), shear=(0, .12), taper=(.8, 1)); [m.beam((s * .15, -.19, .78), (s * .235, -.335, .12), .05, .03, 'gold', up=(0, -1, 0)) for s in (-1, 1)]
    with m.on(B['chest']): mantle(m, 'gold', 'c_purple', r=.36, low=1.12); m.ball((0, -.24, 1.13), (.07, .04, .07), 'magic', n=8, rows=1)
    with m.on(B['head']):                                          # a headdress twice as tall as her face, with a sun disc
        m.loft([(0, .07, 1.22, .20, .13), (0, .05, 1.45, .225, .18), (0, .02, 1.66, .215, .20)], 'h_black', n=8, sq=2.3); m.loft([(0, 0, 1.60, .236, .230), (0, 0, 1.69, .240, .234)], 'gold', n=10, caps=(False, False)); m.loft([(0, .01, 1.68, .225, .220), (0, .04, 1.95, .255, .235), (0, .08, 2.20, .285, .25), (0, .09, 2.24, .20, .18)], 'c_white', n=10, caps=(False, True)); m.loft([(0, .077, 2.17, .296, .262), (0, .084, 2.25, .302, .266)], 'gold', n=10, caps=(True, False))
        m.beam((0, -.235, 1.70), (0, -.185, 2.16), .06, .04, 'gold', up=(0, -1, 0)); m.ball((0, -.255, 1.68), (.055, .04, .07), 'magic', n=6, rows=1)
        with m.at((0, .02, 2.44)): m.plate(circle(.20, 12), .05, 'gold'); m.plate(circle(.13, 10), .09, 'glowyellow', edge=''); [m.loft([(math.sin(a) * .18, 0, math.cos(a) * .18, .035), (math.sin(a) * .31, 0, math.cos(a) * .31, 0)], 'gold', n=4, auto=True) for a in (math.radians(-105 + 35 * i) for i in range(7))]
        for s in (-1, 1): m.beam((s * .235, .03, 1.66), (s * .27, .06, 1.20), .07, .03, 'c_purple', up=(s, 0, 0)); m.ball((s * .27, .06, 1.17), .04, 'gold', n=5, rows=1)
    cape(m, 'c_purple', .34, 1.06, z=1.28, y=.28, flare=1.55, inner='c_white')
    hold(m, HANDR, B['weaponR'], crystal_staff, 1.25, 'magic', 'gold', 'gold', .19, 5); return m, 'piker', None

def npc_merchant():
    m = Model('npc-merchant'); basic(m, 'l', 'face_l2', shirt='c_purple', sleeve='c_purple', fore='c_purple', pants='c_dark', boots='l_dark', cuff='f_white', beltt='gold', buckle='p_red', belly=.17, w=1.16, armk=1.18, bootcuff='gold')
    with m.on(B['hips']): m.loft([(0, -.01, .36, .40, .37), (0, -.03, .62, .385, .36), (0, -.04, .80, .345, .335)], 'c_purple', n=9, caps=(True, False), capt='void'); m.loft([(0, -.01, .34, .412, .382), (0, -.01, .41, .408, .378)], 'f_white', n=9, caps=(False, False)); m.loft([(-.34, -.06, .46, .06), (-.34, -.06, .58, .095), (-.34, -.06, .68, .035), (-.34, -.06, .73, .06)], 'l_tan', n=6)
    with m.on(B['chest']): m.loft([(0, .0, 1.06, .41, .30), (0, .0, 1.17, .43, .32), (0, .01, 1.30, .31, .26), (0, .02, 1.36, .17, .16)], 'f_white', n=9, sq=2.3, capt='f_white'); [m.ball((0, -.35 + .01 * i, .88 + .075 * i), .028, 'gold', n=5, rows=1) for i in range(3)]; m.tube([(-.20, -.31, 1.14), (-.10, -.36, 1.00), (.10, -.36, 1.00), (.20, -.31, 1.14)], [.03] * 4, 'gold', n=5); m.ball((0, -.385, .97), (.07, .035, .07), 'p_red', n=8, rows=1)
    with m.on(B['head']):                                          # a hat as wide as his shoulders with a feather as long as his arm
        hair(m, 'h_brown', 'long', 'short'); m.tube([(-.10, -.235, 1.44), (0, -.245, 1.455), (.10, -.235, 1.44)], [.01, .028, .01], 'h_brown', n=4)
        with m.at((0, 0, 1.67), ry(-9) @ rx(-5)): m.loft([(0, 0, -.015, .44, .42), (0, 0, .03, .45, .43), (0, 0, .045, .25, .25), (0, 0, .19, .27, .27), (0, 0, .25, .19, .19)], 'c_red', n=11); m.loft([(0, 0, .045, .262, .262), (0, 0, .105, .268, .268)], 'gold', n=11, caps=(False, False)); m.tube([(.22, -.10, .09), (.34, .02, .40), (.34, .26, .62), (.24, .54, .60), (.18, .70, .44)], [.035, .085, .115, .10, 0], 'p_yellow', n=6, up=(0, 1, 0)); m.ball((.24, -.14, .08), .055, 'glowgreen', n=6, rows=1)
    with m.on(B['back']):                                          # the scroll case across his back
        with m.at((0, .33, 1.02), ry(58)): m.loft([(0, 0, -.44, .105), (0, 0, .40, .105)], 'l_dark', n=8); [m.loft([(0, 0, z, .122), (0, 0, z + .08, .122)], 'gold', n=8) for z in (-.46, -.06, .36)]; [m.loft([(x, y, .40, .034), (x, y, .60, .034)], 'parch', n=6) for x, y in ((-.045, 0), (.04, .03), (.02, -.045))]
    with m.on(B['weaponL']), m.at(HANDL + V(0, -.08, .05), rx(20)): m.box((.24, .07, .32), 'redmetal'); m.box((.22, .08, .29), 'parch', (.012, 0, 0)); m.box((.10, .085, .10), 'gold')
    with m.on(B['weaponR']), m.at(HANDR): m.loft([(0, 0, -.62, .025), (0, 0, .16, .030)], 'wood', n=5); m.ball((0, 0, .21), .07, 'gold', n=7, rows=2)
    return m, 'human', None

def npc_captain():
    m = Model('npc-captain'); basic(m, 'l', 'face_mean', shirt='chain', sleeve='chain', fore='plate', pants='c_dark', boots='platedark', glove='iron', cuff='gold', knee='gold', w=1.10, armk=1.12, beltt='l_dark', buckle='gold', ears=False)
    with m.on(B['chest']): m.loft([(0, -.012, .84, .252, .192), (0, -.022, 1.07, .315, .238), (0, -.005, 1.22, .255, .20)], 'plate', n=8, sq=2.7, caps=(False, False)); m.beam((-.15, -.24, 1.02), (0, -.262, 1.14), .05, .03, 'gold', up=(0, -1, 0)); m.beam((.15, -.24, 1.02), (0, -.262, 1.14), .05, .03, 'gold', up=(0, -1, 0)); m.beam((.24, -.215, 1.19), (-.22, -.215, .88), .11, .03, 'c_red', up=(0, -1, 0)); m.loft([(0, 0, 1.22, .20, .18), (0, .02, 1.34, .215, .20)], 'gold', n=8, caps=(False, False))
    with m.on(B['hips']): skirt(m, 'c_red', flare=.33, bottom=.42, w=.24); [m.beam((x, -.23, .80), (x * 1.35, -.315, .48), .07, .04, 'l_stud', up=(0, -1, 0)) for x in (-.18, -.06, .06, .18)]
    for s in (-1, 1): pad(m, s, 'plate', .205, .10, 'gold', layers=2, out=.05)
    with m.on(B['head']):                                          # a tall red crest from front to back
        hair(m, 'h_brown', 'none', 'short'); helm(m, 'plate', 'gold', 'nasal'); m.loft([(0, .0, 1.84, .05, .22), (0, .0, 1.92, .035, .20)], 'gold', n=6); S = [V(0, math.cos(a) * -.36, 1.74 + math.sin(a) * .42) for a in (math.radians(28 + 30 * i) for i in range(6))]; I = [V(0, math.cos(a) * -.17, 1.74 + math.sin(a) * .15) for a in (math.radians(28 + 30 * i) for i in range(6))]
        for i in range(5):
            for s in (-1, 1): F = [I[i] + V(s * .055, 0, 0), I[i + 1] + V(s * .055, 0, 0), S[i + 1] + V(s * .03, 0, 0), S[i] + V(s * .03, 0, 0)]; m.sheet(F if s > 0 else F[::-1], 'redmetal')
            m.sheet([S[i] + V(.03, 0, 0), S[i + 1] + V(.03, 0, 0), S[i + 1] + V(-.03, 0, 0), S[i] + V(-.03, 0, 0)], 'redmetal')
        for k in (0, 5): a, b = I[k], S[k]; f = [a + V(-.055, 0, 0), a + V(.055, 0, 0), b + V(.03, 0, 0), b + V(-.03, 0, 0)]; m.sheet(f if k == 0 else [f[1], f[0], f[3], f[2]], 'redmetal')
    cape(m, 'c_red', .36, 1.10, z=1.28, y=.20, flare=1.65, inner='c_dark', trim='gold')
    with m.on(B['back']):                                          # the recruiting banner, on a pole behind his left shoulder
        m.loft([(.20, .26, .72, .034), (.34, .30, 3.18, .028)], 'wood', n=6, **AX, capt='gold'); m.loft([(.02, .30, 2.98, .03), (.86, .30, 2.98, .03)], 'wood', n=5, auto=True, capt='gold'); bigflag(m, .45, 2.96, .76, 1.30, 'c_red', y=.25, n=3, wave=.02); m.loft([(.34, .30, 3.16, 0), (.34, .30, 3.26, .08), (.34, .30, 3.52, 0)], 'gold', n=4)
    with m.on(B['back']), m.at((.45, .195, 2.34)):                 # crossed swords on the banner, so it reads as "join us"
        for s in (-1, 1): m.beam((s * .22, 0, -.26), (-s * .20, 0, .30), .065, .02, 'white', up=(0, -1, 0)); m.beam((s * .22, -.005, -.08), (s * .05, -.005, -.20), .06, .03, 'gold', up=(0, -1, 0))
    hold(m, HANDR, B['weaponR'], sword, 1.05, .09, 'blade', 'gold', fancy=True); return m, 'human', 'attack'

def npc_quest():
    m = Model('npc-quest'); robed(m, 't', 'face_t', robe='c_dark', front='c_dark', sleeve='c_green', cuff='l_tan', beltt='l_brown', buckle='gold', hem='c_green', bottom=.20, flare=.33, ears=False, boots='l_brown')
    with m.on(B['chest']): mantle(m, 'c_green', 'gold', r=.40, low=.98); m.ball((0, -.265, 1.12), (.06, .035, .06), 'glowyellow', n=8, rows=1); m.beam((-.24, -.21, 1.20), (.26, -.20, .82), .06, .03, 'l_tan', up=(0, -1, 0))
    with m.on(B['hips']): m.box((.13, .22, .24), 'l_tan', (.31, .0, .68)); m.box((.14, .23, .07), 'l_brown', (.31, 0, .80)); m.loft([(-.30, -.12, .58, .05), (-.30, -.12, .84, .05)], 'chart', n=6, capt='parch')
    with m.on(B['head']): hair(m, 'h_grey', 'none', 'short'); hood(m, 'c_green', k=1.10); m.loft([(0, -.19, 1.66, .20, .07), (0, -.16, 1.72, .18, .08)], 'gold', n=8, sq=2.6, caps=(False, False))
    cape(m, 'c_green', .36, 1.02, z=1.24, y=.19, flare=1.6, inner='c_dark')
    with m.on(B['back']):                                          # bedroll and a bundle of maps sticking up
        rolled(m, (-.36, .34, .92), (.36, .34, .92), .115, 'c_red'); [m.loft([(x, .30, 1.0, .05), (x * 1.5, .34, z, .05)], 'chart', n=6, auto=True, capt='parch') for x, z in ((-.16, 1.66), (-.02, 1.84), (.13, 1.60))]
    def staff(m):
        """Held like a weapon (+Z ahead, +Y up when levelled): the crook at the far end carries the lantern."""
        m.loft([(0, 0, -.62, .032), (0, 0, 1.05, .034)], 'wood', n=6); m.tube([(0, 0, 1.02), (0, .06, 1.22), (0, -.02, 1.38), (0, -.18, 1.42), (0, -.30, 1.34)], [.036, .038, .036, .032, .020], 'wood', n=5); z, y = 1.08, -.30
        m.beam((0, y, 1.33), (0, y, z + .18), .022, tile='irondark'); m.loft([(0, y, z - .17, .11), (0, y, z - .13, .125)], 'bronze', n=6); m.loft([(0, y, z - .13, .095), (0, y, z, .115), (0, y, z + .09, .095)], 'glowyellow', n=6, caps=(False, False)); [m.beam((math.cos(a) * .11, y + math.sin(a) * .11, z - .14), (math.cos(a) * .10, y + math.sin(a) * .10, z + .10), .022, tile='irondark') for a in (math.pi / 3 * i for i in range(6))]; m.loft([(0, y, z + .08, .135), (0, y, z + .20, .03)], 'bronze', n=6)
    with m.on(B['weaponR']), m.at(HANDR, FWD, 1.28): staff(m)
    return m, 'piker', None

PEOPLE = {'npc-trader': npc_trader, 'npc-weaponsmith': npc_weaponsmith, 'npc-armorsmith': npc_armorsmith, 'npc-priestess': npc_priestess, 'npc-merchant': npc_merchant, 'npc-captain': npc_captain, 'npc-quest': npc_quest}
SCALE.update({k: 1.12 for k in PEOPLE})
