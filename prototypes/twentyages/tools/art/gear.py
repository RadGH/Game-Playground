"""Weapons, shields and small worn things. Weapons are drawn along +Z from the hand; `hold` turns them to point ahead (-Y)."""
import math
from kitmath import V, norm, rx, ry, rz, aim
from kit import circle

FWD = aim((0, -1, 0))                                            # +Z becomes ahead, +Y becomes up

def hold(m, hand, bone, fn, *a, tip=0, **k):
    with m.on(bone), m.at(hand, FWD @ rx(-tip)): fn(m, *a, **k)

def sword(m, L=.92, w=.075, blade='blade', guard='gold', grip='l_dark', hilt=.26, fancy=False, thick=.022):
    m.loft([(0, 0, -.13, .028), (0, 0, .09, .026)], grip, n=5, caps=(False, False))
    m.ball((0, 0, -.16), .045, guard, n=5, rows=1)
    if fancy:
        for s in (-1, 1): m.tube([(0, 0, .09), (0, s * hilt * .55, .12), (0, s * hilt * .72, .20)], [.042, .036, 0], guard, n=4)
    else: m.box((.05, hilt, .055), guard, (0, 0, .11))
    m.loft([(0, 0, .12, thick, w), (0, 0, L * .55, thick * .95, w * .92), (0, 0, L * .86, thick * .8, w * .86), (0, 0, L, 0, 0)], blade, n=4, phase=0, caps=(False, False), wrap=2)

def club(m, L=.72, r=.10, tile='wood', studs=None, wrap=True):
    m.loft([(0, 0, -.14, .035), (0, 0, .16, .042), (0, 0, L * .62, r * .82), (.01, 0, L * .88, r), (0, 0, L, r * .62)], tile, n=6, caps=(True, True), capt='rings')
    if wrap: m.loft([(0, 0, -.06, .050), (0, 0, .08, .052)], 'l_dark', n=6, caps=(False, False))
    if studs:
        for i, z in enumerate((L * .60, L * .74, L * .88)):
            for k in range(3):
                a = k * 2.094 + i * .9; d = V(math.cos(a), math.sin(a), .1); p = V(0, 0, z) + d * r * .75
                with m.at(p, aim(d)): m.loft([(0, 0, 0, .028), (0, 0, .085, 0)], studs, n=3, caps=(False, False))

def stoneclub(m, L=.74):
    m.loft([(0, 0, -.16, .034), (0, 0, L * .85, .042)], 'wood', n=5, capt='rings')
    m.loft([(0, 0, L * .62, .09, .10), (0, .02, L * .72, .135, .165), (0, .02, L * .92, .14, .17), (0, 0, L * 1.05, .08, .09)], 'rock', n=6, phase=.3)
    m.loft([(0, 0, L * .54, .058), (0, 0, L * .66, .075)], 'rope', n=5, caps=(False, False)); m.box((.30, .06, .06), 'rope', (0, .02, L * .82))

def mace(m, L=.70, tile='iron', head=.12, flanges=6):
    m.loft([(0, 0, -.15, .034), (0, 0, L * .78, .030)], 'l_dark', n=5); m.ball((0, 0, -.16), .045, tile, n=5, rows=1)
    m.ball((0, 0, L * .88), (.085, .085, .13), tile, n=6, rows=2)
    for k in range(flanges):
        with m.at((0, 0, L * .88), rz(360 / flanges * k)): m.plate([(.05, -.11), (head + .04, 0), (.05, .12)], .028, tile)

def axe(m, L=.85, head=.24, tile='iron', haft='wood', double=False, gold=False):
    m.loft([(0, 0, -.18, .032), (0, 0, L, .034)], haft, n=5, capt='rings')
    for s in ((1, -1) if double else (-1,)):
        # the cutting edge faces down in the rest pose, so it leads a downward swing
        y = lambda a: s * a
        o = [(.02, L * .80), (head * .55, L * .72), (head * 1.0, L * .60), (head * 1.10, L * .80), (head * 1.0, L * 1.0), (head * .55, L * .90)]
        with m.at((0, 0, 0), rz(90 if s > 0 else -90)): m.plate(o, .05, tile, edge='blade')
    m.loft([(0, 0, L * .74, .055), (0, 0, L * .92, .055)], 'gold' if gold else tile, n=6)
    if not double:
        with m.at((0, .03, L * .82), rx(-90)): m.loft([(0, 0, 0, .035), (0, 0, .10, .03)], tile, n=4)

def hammer(m, L=.62, tile='iron'):
    m.loft([(0, 0, -.15, .030), (0, 0, L, .034)], 'wood', n=5, capt='rings'); m.box((.13, .30, .14), tile, (0, 0, L))

def pick(m, L=.72):
    m.loft([(0, 0, -.18, .030), (0, 0, L, .036)], 'wood', n=5, capt='rings')
    m.tube([(0, -.36, L - .13), (0, -.17, L - .01), (0, 0, L + .02), (0, .17, L - .01), (0, .34, L - .13)], [0, .045, .06, .045, 0], 'iron', n=4)

def spear(m, L=1.5, back=.55, head=.26, tile='iron', w=.065, band=True):
    m.loft([(0, 0, -back, .024), (0, 0, L - back, .028)], 'wood', n=5, capt='rings')
    m.loft([(0, 0, L - back - .03, .02, .03), (0, 0, L - back + head * .35, .024, w), (0, 0, L - back + head, 0, 0)], tile, n=4, phase=0, caps=(False, False), wrap=2)
    if band: m.loft([(0, 0, L - back - .16, .04), (0, 0, L - back - .02, .036)], 't_cloth', n=5, caps=(False, False))

def stone(m, r=.115, tile='rock'):
    m.loft([(0, 0, -r, r * .45), (.02, 0, -r * .4, r * .95), (0, .02, r * .45, r), (-.01, 0, r * 1.0, r * .5)], tile, n=6)

def bow(m, hand, bone, H=.62, tile='wood', tips=None, thick=.034, curve=.17, recurve=0):
    """Rest pose: limbs stand up and down, belly of the bow towards the archer."""
    with m.on(bone), m.at(hand):
        for s in (1, -1):
            pts = [(0, 0, 0), (0, .015, s * H * .30), (0, curve * .45, s * H * .68), (0, curve, s * H)]
            if recurve: pts[-1] = (0, curve * .95, s * H * .90); pts.append((0, curve * .95 - recurve, s * H * 1.05))
            rs = [thick * 1.15, thick * 1.2, thick, thick * .55] + ([thick * .4] if recurve else [])
            m.tube(pts, rs, tile, n=4)
            if tips: m.ball((0, pts[-1][1], pts[-1][2]), .035, tips, n=4, rows=1)
        m.loft([(0, 0, -.09, .046), (0, 0, .09, .046)], 'l_dark', n=5)
        y = curve * (1 if not recurve else .95)
        m.box((.008, .008, H * 2 * (.9 if recurve else 1)), 'white', (0, y, 0), faces='xXyY')

def arrow(m, L=.72):
    m.loft([(0, 0, -.02, .013), (0, 0, L, .013)], 'wood', n=3, caps=(False, False)); m.loft([(0, 0, L - .02, .028), (0, 0, L + .10, 0)], 'blade', n=4)
    for k in (0, 90):
        with m.at((0, 0, .05), rz(k)): m.plate([(-.045, -.06), (.045, -.06), (.03, .08), (-.03, .08)], .008, 't_plain', edge='')

def quiver(m, c, rot, tile='l_brown', n=3):
    with m.at(c, rot):
        m.loft([(0, 0, -.26, .062), (0, 0, .22, .082)], tile, n=6, capt='void'); m.loft([(0, 0, .16, .092), (0, 0, .235, .092)], 't_plain', n=6, caps=(False, False))
        for i in range(n):
            a = i * 6.28 / n; x, y = .04 * math.cos(a), .04 * math.sin(a)
            m.plate([(x - .032, .27), (x + .032, .27), (x + .026, .41), (x - .026, .41)], .012, 't_plain' if i % 2 else 'white', edge='')

def shield(m, hand, bone, outline, tile='t_shield', rim='iron', dome=.05, boss='iron', off=.10, rimw=1.10, thick=.035, back='planks'):
    with m.on(bone), m.at((hand[0], hand[1] - off, hand[2])):
        m.plate([(x * rimw, z * rimw) for x, z in outline], thick, rim, back='wood')
        with m.at((0, -thick * .8, 0)): m.plate(outline, thick * .6, tile, edge='', dome=dome, back='')
        if boss: m.ball((0, -thick - dome, 0), (.055, .05, .055), boss, n=6, rows=1)
ROUND = lambda r, n=9: circle(r, n, ph=math.pi / 2)
HEATER = lambda w=.23, h=.31: [(-w, h * .92), (0, h * 1.02), (w, h * .92), (w * .98, h * .05), (w * .60, -h * .62), (0, -h * 1.05), (-w * .60, -h * .62), (-w * .98, h * .05)][::-1]
KITE = lambda w=.25, h=.42: [(-w * .72, h * .88), (0, h), (w * .72, h * .88), (w, h * .42), (w * .62, -h * .45), (0, -h * 1.02), (-w * .62, -h * .45), (-w, h * .42)][::-1]

def cape(m, tile='t_cloth', w=.30, L=.92, z=1.24, y=.17, bone=15, flare=1.45, n=2, inner='c_dark', trim=None):
    """A cloak: an inner and an outer face in panels, hanging a little away from the back."""
    rows = [(z, w * .62, y - .02), (z - L * .22, w * .95, y + .045), (z - L * .62, w * 1.12, y + .10), (z - L, w * flare, y + .17)]
    with m.on(bone):
        for i in range(3):
            (z1, w1, y1), (z0, w0, y0) = rows[i], rows[i + 1]
            for s in (-1, 1):
                t1, t0 = 1 - i / 3, 1 - (i + 1) / 3; e = .06
                O = [(0, y0 + .04, z0 - (.03 if i == 2 else 0)), (s * w0, y0 - e, z0), (s * w1, y1 - e, z1), (0, y1 + .04, z1)]
                U = [(.5, t0), (.5 - s * .5, t0), (.5 - s * .5, t1), (.5, t1)]
                if s < 0: O, U = [O[1], O[0], O[3], O[2]], [U[1], U[0], U[3], U[2]]
                # seen from behind, +X is on the left
                O2, U2 = O[::-1], U[::-1]; m.face([m.pt(p) for p in O2], [m.uvp(tile, *u) for u in U2])
                I = [(p[0], p[1] - .02, p[2]) for p in O]; m.face([m.pt(p) for p in I], [m.uvp(inner, *u) for u in U])
