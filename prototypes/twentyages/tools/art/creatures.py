"""Horsemen, spiders, sludge, and the machines on wheels."""
import math
from kitmath import V, norm, rx, ry, rz, aim
from kit import Model, circle
from gear import *
import people as P, rigs

# ---------------------------------------------------------------- horse
R = {b: i for i, b in enumerate(rigs.RB)}
MAP = dict(hips='body', chest='chest', head='rhead', armR='armR', foreR='foreR', weaponR='weaponR', armL='armL', foreL='foreL', weaponL='weaponL', back='back', thighR='body', shinR='body', footR='body', thighL='body', shinL='body', footL='body')
class riding:
    """Inside this block the people parts go on the rider's bones."""
    def __enter__(s): s.o = dict(P.B); P.B.update({k: R[v] for k, v in MAP.items()})
    def __exit__(s, *a): P.B.update(s.o)

def horse(m, hide='horse', mane='h_black', sock='h_grey', blanket='t_hem', bridle='l_dark'):
    H = rigs.HORSE
    with m.on(R['body']):
        m.loft([(0, .80, 1.10, .09, .12), (0, .68, 1.09, .215, .25), (0, .34, 1.05, .240, .265), (0, -.08, 1.04, .228, .262), (0, -.42, 1.08, .240, .295), (0, -.64, 1.13, .14, .19)], hide, n=8, auto=True, up=(0, 0, 1), sq=2.3)
        for s in (-1, 1):                                          # saddle cloth
            Q = [V(s * .305, .50, .76), V(s * .305, -.18, .76), V(s * .262, -.18, 1.14), V(s * .262, .50, 1.14)]; T = [V(s * .262, .50, 1.14), V(s * .262, -.18, 1.14), V(s * .10, -.18, 1.325), V(s * .10, .50, 1.335)]
            if s < 0: Q, T = [Q[1], Q[0], Q[3], Q[2]], [T[1], T[0], T[3], T[2]]
            Q, T = [Q[1], Q[0], Q[3], Q[2]], [T[1], T[0], T[3], T[2]]
            m.sheet(Q, blanket); m.sheet(T, 't_plain')
        m.loft([(0, .42, 1.44, .16, .05), (0, .32, 1.36, .19, .10), (0, -.12, 1.37, .15, .10), (0, -.20, 1.48, .06, .035)], 'l_brown', n=5, auto=True, up=(0, 0, 1))
        m.loft([(0, -.42, 1.08, .252, .307), (0, -.50, 1.10, .222, .275)], bridle, n=8, auto=True, up=(0, 0, 1), sq=2.3, caps=(False, False))
    with m.on(R['neck']):
        m.loft([(0, -.42, 1.17, .145, .26), (0, -.64, 1.45, .115, .19), (0, -.82, 1.72, .092, .13)], hide, n=6, auto=True, up=(0, 1, 0), caps=(False, True))
        m.loft([(0, -.30, 1.40, .03, .05), (0, -.44, 1.58, .055, .12), (0, -.62, 1.78, .055, .13), (0, -.76, 1.92, .035, .05)], mane, n=5, auto=True, up=(1, 0, 0))
    with m.on(R['head']):
        m.loft([(0, -.70, 1.80, .085, .10), (0, -.85, 1.78, .115, .140), (0, -1.06, 1.60, .080, .098), (0, -1.21, 1.47, .068, .075)], hide, n=7, auto=True, up=(0, 0, 1))
        for s in (-1, 1): m.loft([(s * .065, -.74, 1.86, .035, .025), (s * .085, -.72, 2.01, 0)], hide, n=4); m.box((.025, .06, .055), 'void', (s * .105, -.90, 1.765))
        m.loft([(0, -.76, 1.95, .03), (0, -.90, 1.90, .05), (0, -.98, 1.80, .012)], mane, n=4, auto=True); m.box((.165, .03, .035), bridle, (0, -1.105, 1.60))
    with m.on(R['tail']): m.loft([(0, .74, 1.28, .05), (0, .92, 1.22, .085), (0, 1.02, .92, .095), (0, 1.0, .58, .02)], mane, n=5, auto=True)
    for k in ('FR', 'FL', 'BR', 'BL'):
        s = -1 if k[1] == 'R' else 1; a, e, h = (V(s * q[0], q[1], q[2]) for q in H[k[0]]); b = k[0] == 'B'
        with m.on(R['leg' + k]): m.tube([a + (0, .02 if b else 0, .06), e], [.17 if b else .125, .075], hide, n=5, caps=(False, True), up=(0, 1, 0))
        with m.on(R['hoof' + k]): m.tube([e + (0, 0, .05), V(h[0], h[1], .20)], [.080, .052], hide, n=5, caps=(True, False), up=(0, 1, 0)); m.loft([(h[0], h[1] - .02, 0, .085, .098), (h[0], h[1], .22, .064, .066)], sock, n=5, caps=(False, False))

def rider_legs(m, pants, boots):
    with m.on(R['body']):
        for s in (-1, 1):
            m.tube([(s * .10, .06, 1.46), (s * .33, -.16, 1.20)], [.125, .10], pants, n=6, caps=(False, True)); m.tube([(s * .335, -.17, 1.26), (s * .35, -.10, .84)], [.105, .080], boots, n=5, up=(0, 1, 0))
            m.loft([(s * .355, -.16, .70, .07, .15), (s * .352, -.10, .85, .055, .07)], boots, n=6, sq=2.8)

def horseman():
    m = Model('horseman'); horse(m)
    rider_legs(m, 'c_brown', 'l_dark'); from people import torso, neck, belt, skirt, head, helm, arm, pad
    with riding(), m.at((0, rigs.RDY, rigs.RDZ)):
        with m.on(P.B['chest']): torso(m, 'chain'); m.loft([(0, -.004, .82, .218, .172), (0, -.004, .93, .234, .174), (0, -.006, 1.09, .272, .202), (0, 0, 1.21, .225, .186)], 't_cloth', n=8, sq=2.7, caps=(False, False), front='t_tabard'); belt(m)
        with m.on(P.B['hips']): m.loft([(0, .01, .60, .27, .27), (0, .01, .80, .215, .158)], 't_hem', n=8, sq=2.5, caps=(False, False))
        with m.on(P.B['head']): head(m, 'face_l', 'skin_l', ears=False); m.loft([(0, .03, 1.30, .205, .19), (0, .03, 1.45, .222, .19)], 'chain', n=8, sq=2.3, caps=(True, False)); helm(m, 'iron', 'bronze', 'cap', None); m.loft([(0, .0, 1.80, .035), (0, .10, 1.98, .06), (0, .26, 1.90, .05), (0, .34, 1.72, 0)], 't_plume', n=5, auto=True)
        for s in (-1, 1): arm(m, s, 'chain', 'chain', 'l_brown', None); pad(m, s, 'iron', .15, .085)
        hold(m, P.HANDR, P.B['weaponR'], sword, 1.05, .08); shield(m, P.HANDL, P.B['weaponL'], ROUND(.25, 8), 't_shield', 'iron', .05, None)
    return m, 'horse', 'attack'

# ---------------------------------------------------------------- spiders
def spider(id, k, tall, reach, body, mark, rig, joint, legr=1.0, eyes='eye', spikes=None, hairy=None, fat=1.0):
    m = Model(id, 50); L = rigs.spider_legs(k, tall, reach); bz = .44 * k * tall; S = {b: i for i, b in enumerate(rigs.SPB)}
    with m.on(S['body']): m.loft([(0, .16 * k, bz, .07 * k, .07 * k), (0, .06 * k, bz + .015 * k, .185 * k, .13 * k), (0, -.12 * k, bz + .02 * k, .195 * k, .14 * k), (0, -.27 * k, bz + .01 * k, .12 * k, .10 * k)], body, n=8, auto=True, up=(0, 0, 1))
    with m.on(S['belly']):
        f = fat; m.loft([(0, .12 * k, bz + .02 * k, .05 * k, .05 * k), (0, .24 * k, bz + .08 * k, .20 * k * f, .19 * k * f), (0, .48 * k, bz + .15 * k, .29 * k * f, .27 * k * f), (0, .74 * k, bz + .10 * k, .21 * k * f, .20 * k * f), (0, .90 * k, bz + .02 * k, .05 * k, .05 * k)], mark, n=9, auto=True, up=(0, 0, 1))
        m.loft([(0, .86 * k, bz + .03 * k, .04 * k), (0, 1.0 * k, bz + .06 * k, 0)], joint, n=4, auto=True)
        if spikes:
            for i, (y, z) in enumerate(((.28, .27), (.44, .42), (.62, .40), (.78, .28))):
                with m.at((0, y * k, bz + (z - .02) * k), rx(-20 - 14 * i)): m.loft([(0, 0, 0, .05 * k), (0, 0, .24 * k, 0)], spikes, n=4, caps=(False, False))
            for s in (-1, 1):
                for y in (.40, .62):
                    with m.at((s * .20 * k, y * k, bz + .28 * k), ry(s * 42)): m.loft([(0, 0, 0, .045 * k), (0, 0, .20 * k, 0)], spikes, n=4, caps=(False, False))
        if hairy:
            for i in range(9):
                a = -1.2 + 2.4 * (i % 3) / 2; y = .32 + .17 * (i // 3)
                with m.at((math.sin(a) * .24 * k, y * k, bz + .14 * k + math.cos(a) * .22 * k), ry(math.degrees(a)) @ rx(-35)): m.loft([(0, 0, 0, .035 * k), (0, 0, .13 * k, 0)], hairy, n=3, caps=(False, False))
    with m.on(S['fangs']):
        m.loft([(0, -.20 * k, bz + .01 * k, .10 * k, .10 * k), (0, -.33 * k, bz, .115 * k, .10 * k), (0, -.40 * k, bz - .01 * k, .07 * k, .06 * k)], body, n=7, auto=True, up=(0, 0, 1))
        for s in (-1, 1):
            m.tube([(s * .06 * k, -.36 * k, bz - .03 * k), (s * .085 * k, -.46 * k, bz - .10 * k), (s * .04 * k, -.48 * k, bz - .24 * k)], [.045 * k, .038 * k, 0], joint, n=5)
            for x, z, r, y in ((.045, .065, .034, -.385), (.095, .085, .026, -.32), (.05, .115, .022, -.30)): m.ball((s * x * k, y * k, bz + z * k), r * k, eyes, n=5, rows=1)
    for key, (a, e, f, d) in L.items():
        with m.on(S['leg' + key]): m.tube([a, a * .45 + e * .55 + V(0, 0, .015 * k), e], [.038 * k * legr, .060 * k * legr, .040 * k * legr], body, n=5, caps=(False, True))
        with m.on(S['foot' + key]):
            m.tube([e, e * .62 + f * .38 + d * .03 * k, V(f[0], f[1], 0)], [.048 * k * legr, .040 * k * legr, 0], joint if spikes else body, n=5, caps=(True, False))
    return m, rig, 'attack'
def young_spider(): return spider('young-spider', .62, .92, 1.0, 'youngspider', 'youngspider', 'spiderling', 'horn', 1.35, hairy='f_brown', fat=.92)
def grown_spider(): return spider('spider', 1.0, 1.0, 1.0, 'chitin', 'spidermark', 'spider', 'horn', 1.15, hairy='h_black')
def stalker(): return spider('stalker', 1.12, 1.28, 1.05, 'chitin2', 'stalkmark', 'stalker', 'bone', 1.05, 'glowgreen', 'bone', fat=.86)

# ---------------------------------------------------------------- sludge
def sludge():
    m = Model('sludge-minion', 60); T = 'slime'; r = m.rng
    def ring(z, rad, n, wob, y=0, sq=1.0): return [(math.cos(2 * math.pi * k / n) * rad * w, math.sin(2 * math.pi * k / n) * rad * w * sq + y, z) for k, w in zip(range(n), 1 + wob * r.uniform(-1, 1, n))]
    def skin(rows, tile, top=True, t=(0, 1)):
        ids = [[m.pt(p) for p in q] for q in rows]; n = len(rows[0]); N = len(rows) - 1
        for i in range(N):
            for k in range(n):
                k2 = (k + 1) % n; a, b = t[0] + (t[1] - t[0]) * i / N, t[0] + (t[1] - t[0]) * (i + 1) / N; s0, s1 = (k / n * 2) % 1, (k / n * 2) % 1 + 2 / n
                m.face([ids[i][k], ids[i][k2], ids[i + 1][k2], ids[i + 1][k]], [m.uvp(tile, s0, a), m.uvp(tile, s1, a), m.uvp(tile, s1, b), m.uvp(tile, s0, b)])
        if top:
            c = m.pt(V(*[sum(p[j] for p in rows[-1]) / n for j in range(3)]) + V(0, 0, .03))
            for k in range(n): m.face([ids[-1][k], ids[-1][(k + 1) % n], c], [m.uvp(tile, k / n, t[1] * .9), m.uvp(tile, (k + 1) / n, t[1] * .9), m.uvp(tile, .5, t[1])])
    with m.on(0):
        skin([ring(0, .80, 12, .13), ring(.09, .70, 12, .10), ring(.20, .55, 12, .05), ring(.50, .46, 12, .03)], T, False, (0, .6))
        for a, d, q in ((.5, .86, .10), (2.4, .92, .085), (4.4, .88, .11)): m.ball((math.cos(a) * d, math.sin(a) * d, .06), (q * 1.4, q * 1.3, q * .7), T, n=6, rows=1)
        for x, y, z, t, L in ((-.42, -.32, .18, 50, .30), (.50, .12, .16, -48, .26)):                       # half-swallowed bones
            with m.at((x, y, z), ry(-t)): m.loft([(0, 0, -.05, .035), (0, 0, L, .03), (0, 0, L + .05, .06), (0, 0, L + .10, .03)], 'bone', n=5)
    with m.on(1):
        skin([ring(.40, .48, 12, .03), ring(.60, .46, 12, .05, -.02), ring(.85, .40, 12, .04, -.03), ring(.98, .30, 12, .03, -.04)], T, True, (.25, .9))
        m.loft([(.30, .20, .72, .16, .15), (.31, .21, .84, .15, .14), (.33, .24, .94, .06, .06)], 'iron', n=7)    # a swallowed helmet
    with m.on(2):
        skin([ring(.86, .33, 10, .03, -.06), ring(1.02, .36, 10, .04, -.10), ring(1.20, .30, 10, .04, -.10), ring(1.33, .16, 10, .05, -.06)], T, True, (.4, 1))
        m.loft([(0, -.06, 1.32, .07), (-.03, .0, 1.44, .045), (-.02, .06, 1.50, 0)], T, n=6, tr=(.7, 1))
        for s, rr in ((-1, .085), (1, .110)): m.ball((s * .150, -.36, 1.165 + .02 * s), rr, 'glowyellow', n=7, rows=2, tr=(0, .45)); m.box((.035, .03, .10), 'void', (s * .145, -.36 - rr * .90, 1.15 + .02 * s)); m.loft([(s * .03, -.44, 1.225, .025, .045), (s * .15, -.425, 1.275, .035, .06), (s * .28, -.34, 1.36, .015, .03)], T, n=5, auto=True)
        m.loft([(0, -.33, .90, .13, .09), (0, -.37, .985, .19, .09), (0, -.35, 1.035, .14, .07)], 'maw', n=7)
        for x, t in ((-.11, 1), (.02, 1), (.12, 1)): m.loft([(x, -.445, .93, .022), (x, -.45, 1.0, 0)], 'bone', n=4)
    for S, s in ((3, -1), (4, 1)):
        with m.on(S): m.tube([(s * .34, -.02, .78), (s * .56, -.10, .70), (s * .64, -.24, .46), (s * .62, -.32, .30)], [.15, .13, .125, .17], T, n=7); m.ball((s * .62, -.34, .22), (.17, .18, .13), T, n=7, rows=2)
    with m.on(5): m.ball((0, 0, 0), (.17, .20, .17), 'slimedark', n=6, rows=2)
    return m, 'blob', 'attack'

# ---------------------------------------------------------------- machines
def wheel(m, c, r, bone, w=.10):
    """A spoked wheel standing in the Y-Z plane."""
    with m.on(bone), m.at(c, rz(90)): m.plate(circle(r, 12), w, 'wheel', edge='irondark', uvbox=((-r, -r), (r, r)))

def catapult():
    m = Model('catapult'); M = rigs.MACH
    for y, b in ((-.72, 1), (.72, 2)):
        for s in (-1, 1): wheel(m, (s * .60, y, .36), .36, b, .11); 
        with m.on(b): m.loft([(-.72, y, .36, .055), (.72, y, .36, .055)], 'iron', n=6, auto=True)
    with m.on(0):
        for s in (-1, 1):
            m.beam((s * .42, -1.10, .46), (s * .42, 1.10, .46), .17, .20); m.beam((s * .42, -.22, .5), (s * .40, -.32, 1.52), .16, .20); m.beam((s * .42, -.98, .52), (s * .41, -.34, 1.24), .12, .13); m.beam((s * .42, .40, .52), (s * .41, -.20, 1.16), .12, .13)
            m.loft([(s * .52, -.12, .78, .11), (s * .30, -.12, .78, .11)], 'iron', n=7, auto=True)
        for y, z, w in ((-1.0, .46, .16), (1.0, .46, .16), (-.34, 1.50, .19)): m.beam((-.52, y, z), (.52, y, z), w, w)
        m.loft([(-.24, -.33, 1.50, .15), (.24, -.33, 1.50, .15)], 'l_tan', n=7, auto=True); m.loft([(-.36, -.12, .78, .13), (.36, -.12, .78, .13)], 'rope', n=7, auto=True)
        m.box((.62, .62, .06), 'planks', (0, .70, .53), full=True)
        # team coloured shield boards in front, and a pennant
        with m.at((0, -1.12, .74), rx(-12)): m.plate([(-.44, -.24), (.44, -.24), (.44, .16), (.24, .30), (-.24, .30), (-.44, .16)], .06, 't_shield', edge='beam', back='planks', uvbox=((-.36, -.32), (.36, .36)))
        m.beam((.42, 1.04, .5), (.42, 1.04, 1.72), .05); 
        with m.at((.42, 1.04, 0), rz(78)): m.plate([(.02, 1.30), (.56, 1.42), (.56, 1.52), (.02, 1.68)], .025, 't_hem')
        for x, y, r in ((-.17, .84, .12), (.06, .80, .13), (-.05, .60, .11)): m.ball((x, y, .64), r, 'rock', n=6, rows=2)
    with m.on(3):
        m.loft([(0, -.30, .78, .075, .09), (0, .30, .79, .085, .10), (0, .88, .80, .055, .065)], 'wood', n=6, auto=True, up=(0, 0, 1)); m.loft([(0, 1.02, .74, .10), (0, 1.02, .81, .21), (0, 1.02, .90, .235)], 'wood', n=8, capt='l_dark')
        for y in (.18, .50): m.loft([(0, y, .79, .112), (0, y + .09, .79, .108)], 'rope', n=6, auto=True, caps=(False, False))
    with m.on(4): m.ball((0, 1.02, .97), (.18, .18, .165), 'rock', n=7, rows=2)
    with m.on(5):
        m.loft([(-.58, .62, .66, .06), (.58, .62, .66, .06)], 'wood', n=6, auto=True, capt='rings')
        for s in (-1, 1): m.beam((s * .60, .62 - .22, .66), (s * .60, .62 + .22, .66), .05); m.beam((s * .60, .62, .44), (s * .60, .62, .88), .05)
    return m, 'machine', 'shoot'

def settler_wagon(cargo=False):
    m = Model('cargo-wagon' if cargo else 'settler-wagon'); G = rigs.WAG
    for (c, r, b) in ((G['wf'], G['rf'], 1), (G['wb'], G['rb'], 2)):
        for s in (-1, 1): wheel(m, (s * .70, c[1], c[2]), r, b, .11)
        with m.on(b): m.loft([(-.82, c[1], c[2], .06), (.82, c[1], c[2], .06)], 'iron', n=6, auto=True)
    with m.on(0):
        m.box((1.16, 2.5, .46), 'planks', (0, .52, .86), taper=(1.10, 1.06), full=True); m.box((1.22, 2.56, .07), 'beam', (0, .52, .62))
        for s in (-1, 1): m.beam((s * .65, -.80, 1.10), (s * .65, 1.84, 1.10), .08, .10)
        if not cargo:
            # canvas on hoops: a big arch, open at the front
            prof = [(-.64, 1.08), (-.70, 1.52), (-.46, 1.98), (0, 2.16), (.46, 1.98), (.70, 1.52), (.64, 1.08)]
            ys = [-.62, .0, .62, 1.24, 1.72]; bulge = [1.05, .97, 1.03, .97, 1.03]
            for i in range(4):
                for k in range(6):
                    (x0, z0), (x1, z1) = prof[k], prof[k + 1]; f = lambda x, z, b: V(x * b, 0, 1.08 + (z - 1.08) * b)
                    Q = [f(x1, z1, bulge[i]) + V(0, ys[i], 0), f(x0, z0, bulge[i]) + V(0, ys[i], 0), f(x0, z0, bulge[i + 1]) + V(0, ys[i + 1], 0), f(x1, z1, bulge[i + 1]) + V(0, ys[i + 1], 0)];                 t = 't_cloth' if i in (0, 3) else 'canvas'; m.sheet(Q[::-1], t)
                    if i == 0: m.sheet([q * V(.98, 1, .995) for q in Q], 'canvas')
            O = [(x * 1.03, z) for x, z in prof]
            with m.at((0, 1.72, 0), rz(180)): m.plate([(p[0], p[1]) for p in O][::-1], .03, 'canvas', back='void')
            with m.at((0, -.40, 0)): m.plate([(p[0] * .97, p[1]) for p in O][::-1], .02, 'void', back='')
            for i in (0,): 
                for k in range(6): (x0, z0), (x1, z1) = prof[k], prof[k + 1]; m.beam((x0 * 1.06, -.64, z0 + .02), (x1 * 1.06, -.64, z1 + .02), .07, .07, 'trim', caps=False)
        else:                                                      # goods under a rope, with a team cloth thrown over them
            for x, y, z, k, t in ((-.28, .02, 1.40, .58, 4), (.32, .05, 1.36, .50, -8), (.30, 1.40, 1.38, .54, 6)):
                with m.at((x, y, z), rz(t)): m.box((k, k, k), 'crate')
            for x, y in ((-.36, 1.35), (-.34, .70)): m.loft([(x, y, 1.10, .19), (x, y, 1.42, .235), (x, y, 1.74, .19)], 'staves', n=8, capt='wood')
            for x, y, r in ((.20, .72, .22), (.42, .82, .18)): m.loft([(x, y, 1.09, r * .8), (x, y, 1.09 + r * .7, r), (x, y, 1.09 + r * 1.6, r * .55), (x, y, 1.09 + r * 1.8, r * .28), (x, y, 1.09 + r * 2.1, r * .42)], 'c_linen', n=7)
            m.box((.72, 1.15, .10), 't_cloth', (.05, .62, 1.80), taper=(.85, .9)); [m.sheet(P if s > 0 else [P[1], P[0], P[3], P[2]], 't_hem') for s, P in ((s, [V(s * .50, .02, 1.42), V(s * .50, 1.22, 1.42), V(s * .37, 1.20, 1.78), V(s * .37, .04, 1.78)]) for s in (1,))]
            for s in (-1, 1): m.box((.07, 2.5, .28), 'planks', (s * .62, .52, 1.26), full=True)
        m.box((.95, .34, .08), 'planks', (0, -.86, 1.12)); m.box((1.0, .06, .5), 'planks', (0, -.72, .98)); m.beam((0, -.70, .62), (0, -2.05, .78), .10)
        m.ball((-.70, 1.25, .92), (.16, .20, .24), 'c_linen', n=6, rows=2); m.loft([(.76, 1.15, .72, .13), (.76, 1.15, .92, .155), (.76, 1.15, 1.12, .13)], 'staves', n=7, capt='wood'); m.box((.10, .42, .36), 'crate', (.72, .45, .88))
        m.beam((.52, -.70, 1.10), (.52, -.70, 1.98), .06); m.beam((.52, -.70, 1.94), (.66, -.52, 1.94), .05)
        m.beam((-.55, 1.80, 1.0), (-.55, 1.80, 2.75), .06)
        with m.at((-.55, 1.80, 0), rz(66)): m.plate([(.02, 2.15), (.40, 2.18), (.78, 2.12), (.78, 2.62), (.40, 2.70), (.02, 2.68)], .03, 't_banner', uvbox=((.02, 2.10), (.78, 2.72)))
    with m.on(13): m.loft([(.66, -.52, 1.58, .07), (.66, -.52, 1.72, .085), (.66, -.52, 1.80, .03)], 'fire', n=5); m.loft([(.66, -.52, 1.74, .10), (.66, -.52, 1.86, .02)], 'iron', n=5)
    with m.on(3):                                                  # the ox
        m.loft([(0, -1.04, .98, .10, .12), (0, -1.16, .98, .235, .25), (0, -1.50, .95, .27, .28), (0, -1.90, .98, .265, .30), (0, -2.14, 1.06, .235, .29), (0, -2.30, 1.08, .15, .20)], 'ox', n=8, auto=True, up=(0, 0, 1), sq=2.4)
        m.tube([(0, -1.06, 1.10), (0, -.97, .90), (0, -.96, .60)], [.03, .025, .05], 'f_brown', n=4); m.beam((-.44, -2.02, 1.38), (.44, -2.02, 1.38), .13, .13); m.loft([(0, -1.98, 1.02, .275, .33), (0, -2.08, 1.04, .262, .325)], 'l_dark', n=8, auto=True, up=(0, 0, 1), sq=2.4, caps=(False, False))
        for s in (-1, 1):
            m.beam((s * .36, -2.0, 1.10), (s * .40, -.80, .72), .07); Q = [V(s * .30, -1.22, .74), V(s * .30, -1.78, .74), V(s * .275, -1.78, 1.05), V(s * .275, -1.22, 1.05)]; T = [Q[3], Q[2], V(0, -1.78, 1.285), V(0, -1.22, 1.26)]
            if s > 0: Q, T = [Q[1], Q[0], Q[3], Q[2]], [T[1], T[0], T[3], T[2]]
            m.sheet(Q, 't_hem'); m.sheet(T, 't_plain')
    with m.on(4):
        m.loft([(0, -2.20, 1.14, .15, .18), (0, -2.38, 1.20, .175, .19), (0, -2.62, 1.06, .12, .135), (0, -2.76, .98, .115, .11)], 'ox', n=8, auto=True, up=(0, 0, 1), sq=2.4); m.loft([(0, -2.70, 1.00, .125, .12), (0, -2.80, .95, .11, .095)], 'skin_l', n=6, auto=True, up=(0, 0, 1))
        for s in (-1, 1): m.tube([(s * .12, -2.36, 1.32), (s * .30, -2.38, 1.36), (s * .40, -2.44, 1.52)], [.05, .042, 0], 'bone', n=5); m.loft([(s * .15, -2.33, 1.22, .05, .03), (s * .32, -2.30, 1.17, 0, 0)], 'ox', n=4, auto=True); m.box((.03, .05, .05), 'void', (s * .155, -2.52, 1.185))
    for k in ('FR', 'FL', 'BR', 'BL'):
        s = -1 if k[1] == 'R' else 1; a, e, h = (V(s * q[0], q[1], q[2]) for q in G[k[0]]); i = 5 + ('FR', 'FL', 'BR', 'BL').index(k) * 2
        with m.on(i): m.tube([a + (0, 0, .06), e], [.15, .085], 'ox', n=6, caps=(False, True), up=(0, 1, 0))
        with m.on(i + 1): m.tube([e + (0, 0, .04), V(h[0], h[1], .10)], [.088, .068], 'ox', n=6, caps=(True, False), up=(0, 1, 0)); m.loft([(h[0], h[1] - .02, 0, .092, .105), (h[0], h[1], .12, .076, .080)], 'horn', n=6)
    return m, 'wagon', None
