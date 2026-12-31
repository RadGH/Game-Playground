"""Wild monsters: dragons, beetles, bigger spiders and stalkers, coloured slimes, guardians, skeletons, the troll chief and the Devil.
Sizes that are only 'the same but bigger' are done with SCALE (the manifest's scale), so they share a skeleton."""
import math
from kitmath import V, norm, rx, ry, rz
import rigs
from kit import Model, circle
from gear import *
import people as P, creatures as C, heroes as H, fortress as F
from people import B, side, HANDR, HANDL, basic, big, bpad, tusks, bigears, mossy, BHR, BHL, skirt, pad, hood
from heroes import robed, mantle, pole, skull
from fortress import greathelm, horns, breast, pauldron, fan, tassets
from empire import variant, swapped, tinted

# ---------------------------------------------------------------- dragons
DB = {b: i for i, b in enumerate(rigs.DRB)}; D = rigs.DRAGON
def dragon(name, hide, wing, belly='scales', horn='bone', eye='glowyellow', age=0):
    """age 0 whelp, 1 grown, 2 huge, 3 ancient: more horns, plates and spikes, bigger wings and a longer jaw."""
    def make():
        m = Model(name, 50); T = 'scales'; k = (1.32, 1.0, .92, .88)[age]; fat = (1.12, 1.0, 1.05, 1.10)[age]; wk = (.78, 1.0, 1.10, 1.18)[age]
        with tinted(scales=hide, wing=wing):
            with m.on(DB['body']):
                m.loft([(0, -.62, 1.10, .17 * fat, .20), (0, -.40, 1.02, .30 * fat, .34), (0, -.05, .95, .34 * fat, .36), (0, .35, .95, .25 * fat, .27), (0, .68, .97, .16, .17)], T, n=9, auto=True, up=(0, 0, 1))
            with m.on(DB['neck']): m.loft([(0, -.48, 1.12, .20, .23), (0, -.74, 1.30, .155, .17), (0, -.98, 1.50, .13, .14)], T, n=7, auto=True, up=(0, 1, 0))
            with m.on(DB['neck2']): m.loft([(0, -.88, 1.42, .135, .145), (0, -1.08, 1.64, .12, .13), (0, -1.22, 1.80, .12, .12)], T, n=7, auto=True, up=(0, 1, 0))
            with m.on(DB['head']), m.at((0, -1.22, 1.82), scale=k):
                m.loft([(0, .12, .02, .09, .10), (0, -.04, .05, .175, .155), (0, -.20, .035, .160, .125), (0, -.44, -.01, .105, .078), (0, -.60, -.02, .085, .06)], T, n=8, auto=True, up=(0, 0, 1), sq=2.3)
                for s in (-1, 1):
                    m.loft([(s * .10, -.02, .15, .05), (s * .115, -.20, .15, .045), (s * .07, -.33, .08, .0)], T, n=5, auto=True); m.ball((s * .135, -.185, .085), (.035, .055, .035), eye, n=6, rows=1); m.box((.03, .03, .03), 'void', (s * .045, -.62, .02))
            for S, s in (('R', -1), ('L', 1)):
                w = lambda x, y, z: V(s * (.18 + (x - .18) * wk), y * (1 if x < .5 else wk ** .5), z)
                A, W_, E_, T2, T1, R0 = w(.18, -.42, 1.22), w(1.30, -.62, 1.50), w(2.62, .02, 1.36), w(2.05, .72, 1.22), w(1.18, .92, 1.10), w(.16, .42, 1.06); M_ = w(1.72, .52, 1.30); M1 = w(.70, .56, 1.06)
                def web(pts, bone):
                    with m.on(bone):
                        for i in range(1, len(pts) - 1):
                            t = [pts[0], pts[i], pts[i + 1]]; uv = [(.5, 1), ((i - 1) / (len(pts) - 2), 0), (i / (len(pts) - 2), 0)]
                            for q, u, up in ((t, uv, 1), (t[::-1], uv[::-1], -1)):
                                if (np_cross(q[0], q[1], q[2])[2] > 0) != (up > 0): q, u = q[::-1], u[::-1]
                                m.face([m.pt(p + V(0, 0, .006 * up)) for p in q], [m.uvp('wing', *c) for c in u])
                web([W_, A, R0, M1, T1], DB['wing' + S]); web([W_, T1, M_, T2, w(2.42, .30, 1.30), E_], DB['tip' + S])
                with m.on(DB['wing' + S]): m.tube([A + V(-s * .06, .05, -.06), (A + W_) / 2 + V(0, -.02, .10), W_], [.10, .062, .055], T, n=5); m.tube([W_, (W_ + T1) / 2 + V(0, 0, .05), T1], [.04, .028, .008], T, n=4)
                with m.on(DB['tip' + S]): m.tube([W_, (W_ + E_) / 2 + V(0, -.05, .06), E_], [.055, .038, .008], T, n=4); m.tube([W_, (W_ + T2) / 2 + V(0, 0, .05), T2], [.04, .026, .008], T, n=4); m.loft([(*W_, .04), (*(W_ + V(s * .02, -.20, .10)), 0)], horn, n=4, auto=True)
            with m.on(DB['tail1']): m.loft([(0, .58, .97, .18, .19), (0, .95, .92, .125, .13), (0, 1.22, .87, .10, .10)], T, n=7, auto=True, up=(0, 0, 1))
            with m.on(DB['tail2']): m.loft([(0, 1.15, .88, .105, .105), (0, 1.50, .82, .08, .08), (0, 1.78, .80, .06, .06)], T, n=6, auto=True, up=(0, 0, 1))
            with m.on(DB['tail3']): m.loft([(0, 1.70, .805, .065, .065), (0, 2.10, .82, .035, .035), (0, 2.38, .88, .02, .02)], T, n=5, auto=True, up=(0, 0, 1))
            for S, s in (('R', -1), ('L', 1)):
                with m.on(DB['leg' + S]):
                    m.tube([(s * .20, .30, .95), (s * .30, .22, .62), (s * .28, .38, .32), (s * .28, .26, .10)], [.15, .12, .065, .06], T, n=6, up=(0, 1, 0)); [m.loft([(s * .28 + a * .06, .24, .10, .04), (s * .28 + a * .10, .05, .0, 0)], horn, n=4, auto=True) for a in (-1, 0, 1)]
                    m.tube([(s * .20, -.42, .92), (s * .30, -.38, .66), (s * .24, -.62, .50)], [.09, .065, .045], T, n=5, up=(0, 1, 0)); m.loft([(s * .24, -.60, .51, .05), (s * .24, -.76, .40, 0)], horn, n=4, auto=True)
        with tinted(scales=belly):
            with m.on(DB['body']): m.loft([(0, -.66, 1.02, .13 * fat, .10), (0, -.42, .84, .23 * fat, .17), (0, -.05, .73, .26 * fat, .17), (0, .40, .78, .17 * fat, .12)], 'scales', n=7, auto=True, up=(0, 0, 1))
            with m.on(DB['neck']): m.loft([(0, -.62, 1.06, .115, .11), (0, -.86, 1.27, .10, .10), (0, -1.04, 1.46, .085, .08)], 'scales', n=6, auto=True, up=(0, 1, 0))
            with m.on(DB['jaw']), m.at((0, -1.22, 1.82), scale=k): m.loft([(0, -.02, -.07, .12, .05), (0, -.24, -.095, .115, .045), (0, -.50, -.09, .065, .03)], 'scales', n=6, auto=True, up=(0, 0, 1))
        with m.on(DB['jaw']), m.at((0, -1.22, 1.82), scale=k): m.box((.13, .34, .02), 'maw', (0, -.30, -.052)); [m.loft([(s * .06, y, -.06, .018), (s * .06, y, .03, 0)], 'white', n=3) for s in (-1, 1) for y in (-.26, -.46)]
        with m.on(DB['head']), m.at((0, -1.22, 1.82), scale=k):
            L = (.55, 1.0, 1.25, 1.5)[age]; [m.tube([(s * .10, .02, .14), (s * .17, .05 + .16 * L, .20 + .06 * L), (s * .20, .10 + .36 * L, .20 + .16 * L)], [.05, .04, 0], horn, n=5) for s in (-1, 1)]; [m.loft([(s * .07, y, -.03, .018), (s * .07, y, -.12, 0)], 'white', n=3) for s in (-1, 1) for y in (-.38, -.54)]
            if age > 0: [m.tube([(s * .16, -.02, .02), (s * .25, .10, .02), (s * .27, .26, .07)], [.04, .03, 0], horn, n=4) for s in (-1, 1)]; m.loft([(0, -.50, .04, .035), (0, -.55, .19, 0)], horn, n=4)
            if age > 2: m.tube([(0, -.30, -.12), (0, -.32, -.26), (0, -.24, -.44)], [.06, .05, 0], 'h_grey', n=5); [m.tube([(s * .09, -.02, .16), (s * .13, .02, .32), (s * .10, .10, .50)], [.035, .03, 0], horn, n=4) for s in (-1, 1)]
        n = (0, 1, 1, 1)[age]                                       # spikes down the back
        pts = [('neck2', -1.10, 1.76, .10), ('neck2', -.98, 1.60, .11), ('neck', -.78, 1.46, .13), ('neck', -.58, 1.33, .15), ('body', -.30, 1.34, .18), ('body', .0, 1.28, .18), ('body', .30, 1.19, .16), ('tail1', .70, 1.13, .14), ('tail1', 1.0, 1.03, .12), ('tail2', 1.35, .93, .10), ('tail2', 1.62, .88, .09)]
        for b, y, z, h in pts[::1 if n else 2]:
            h *= (.9, 1.1, 1.5, 1.9)[age]
            with m.on(DB[b]): m.loft([(0, y - .02, z - .05, .025, .07), (0, y + h * .55, z + h, 0, 0)], horn, n=4)
        with m.on(DB['tail3']): m.loft([(0, 2.28, .86, .02, .02), (0, 2.42, .90, .03, .12 + .04 * age), (0, 2.68 + .06 * age, .97, 0, 0)], horn, n=4, auto=True, up=(1, 0, 0))
        if age > 1:
            with m.on(DB['body']): [m.loft([(s * .26, y, 1.12, .07, .10), (s * .42, y + .08, 1.24, 0, 0)], horn, n=4, auto=True) for s in (-1, 1) for y in (-.40, .10)]
        return m, 'dragon', 'shoot'
    return make
def np_cross(a, b, c):
    u, v = V(*b) - V(*a), V(*c) - V(*a); return V(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0])

# ---------------------------------------------------------------- beetles (on the spider's skeleton)
def beetle(name, shell, rank=0, glow='glowyellow'):
    def make():
        m = Model(name, 50); L = rigs.spider_legs(1.0); bz = .44; S = {b: i for i, b in enumerate(rigs.SPB)}; T = 'scales'; low = tuple(c * .55 for c in shell)
        with tinted(scales=low):
            with m.on(S['body']): m.loft([(0, .10, bz - .04, .24, .12), (0, -.10, bz - .02, .30, .16), (0, -.30, bz, .20, .12)], T, n=9, auto=True, up=(0, 0, 1))
            with m.on(S['belly']): m.loft([(0, .02, bz, .30, .14), (0, .40, bz + .02, .40, .18), (0, .80, bz + .0, .26, .12), (0, .95, bz, 0, 0)], T, n=9, auto=True, up=(0, 0, 1))
            for key, (a, e, f, d) in L.items():
                if key[1] == '1': continue                         # six legs, not eight
                w = 1.5 if key[1] == '0' else 1.25
                with m.on(S['leg' + key]): m.tube([a, a * .45 + e * .55 + V(0, 0, .02), e], [.05 * w, .075 * w, .05 * w], T, n=5, caps=(False, True))
                with m.on(S['foot' + key]): m.tube([e, e * .5 + f * .5 + d * .04, V(f[0], f[1], 0)], [.058 * w, .050 * w, 0], T, n=5, caps=(True, False)); m.loft([(*(e * .75 + f * .25 + d * .02), .03), (*(e * .72 + f * .28 + d * .16 + V(0, 0, .02)), 0)], 'horn', n=3, auto=True)
        with tinted(scales=shell):
            with m.on(S['belly']):
                for s in (-1, 1):                                  # two wing cases, a little apart
                    m.loft([(s * .10, -.06, bz + .16, .16, .12), (s * .16, .10, bz + .22, .235, .23), (s * .19, .42, bz + .20, .245, .27), (s * .155, .74, bz + .13, .19, .20), (s * .09, .98, bz + .06, .05, .05)], T, n=8, auto=True, up=(0, 0, 1))
            with m.on(S['body']): m.loft([(0, .04, bz + .12, .28, .19), (0, -.14, bz + .10, .34, .21), (0, -.32, bz + .05, .22, .14)], T, n=9, auto=True, up=(0, 0, 1))
            with m.on(S['fangs']):
                m.loft([(0, -.28, bz + .02, .17, .12), (0, -.42, bz, .19, .12), (0, -.56, bz - .03, .12, .08)], T, n=8, auto=True, up=(0, 0, 1))
        with m.on(S['fangs']):
            h = (1.0, 1.35, 1.6)[rank]; m.tube([(0, -.46, bz + .08), (0, -.62, bz + .22 * h), (0, -.68, bz + .42 * h), (0, -.60, bz + .60 * h)], [.075, .060, .045, 0], 'horn', n=6)
            for s in (-1, 1):
                m.tube([(s * .09, -.54, bz - .04), (s * .20, -.70, bz - .07), (s * .15, -.84 - .06 * rank, bz - .08), (s * .04, -.90 - .06 * rank, bz - .08)], [.045, .050, .036, 0], 'horn', n=5); m.ball((s * .15, -.44, bz + .06), (.045, .055, .05), glow, n=6, rows=1)
                if rank: m.tube([(s * .10, -.44, bz + .08), (s * .20, -.56, bz + .24), (s * .20, -.64, bz + .40)], [.045, .035, 0], 'horn', n=5)
        with m.on(S['belly']):
            if rank: [m.loft([(s * .20, y, bz + .40 - abs(y - .3) * .15, .055), (s * .27, y + .08, bz + .62, 0)], 'horn', n=4, auto=True) for s in (-1, 1) for y in (.08, .34, .60)]
            if rank > 1: [m.loft([(s * (.18 + .0 * i), .20 + .22 * i, bz + .455 - .03 * i, .075, .10), (s * .18, .20 + .22 * i, bz + .475 - .03 * i, .05, .07)], glow, n=6) for s in (-1, 1) for i in range(3)]
        with m.on(S['body']):
            if rank > 1:                                           # the overlord's crown of horns
                for i in range(5): a = math.radians(-70 + 35 * i); m.tube([(math.sin(a) * .22, -.14, bz + .10 + math.cos(a) * .18), (math.sin(a) * .36, -.16, bz + .20 + math.cos(a) * .30), (math.sin(a) * .44, -.30, bz + .26 + math.cos(a) * .48)], [.06, .05, 0], 'horn', n=5)
            else: [m.loft([(s * .24, -.14, bz + .18, .05), (s * .42, -.24, bz + .30, 0)], 'horn', n=4, auto=True) for s in (-1, 1)]
        return m, 'spider', 'attack'
    return make

# ---------------------------------------------------------------- stalkers and the spider queen
def elder_stalker():
    with swapped(horn='bone'): r = C.spider('elder-stalker', 1.12, 1.28, 1.05, 'chitin2', 'stalkmark', 'stalker', 'bone', 1.25, 'fire', 'bone', fat=1.0)
    m = r[0]; S = {b: i for i, b in enumerate(rigs.SPB)}
    with m.on(S['body']): [m.tube([(s * .14, -.10, .78), (s * .26, -.12, 1.0), (s * .20, -.30, 1.16)], [.05, .04, 0], 'bone', n=5) for s in (-1, 1)]
    return r
def alpha_stalker():
    r = C.spider('stalker-alpha', 1.12, 1.28, 1.05, 'platedark', 'stalkmark', 'stalker', 'magic', 1.35, 'magic', 'magic', fat=1.08); m = r[0]; S = {b: i for i, b in enumerate(rigs.SPB)}
    with m.on(S['body']):
        for i in range(5): a = math.radians(-64 + 32 * i); m.tube([(math.sin(a) * .16, -.06, .70 + math.cos(a) * .12), (math.sin(a) * .34, -.04, .80 + math.cos(a) * .26), (math.sin(a) * .40, -.20, .86 + math.cos(a) * .44)], [.06, .05, 0], 'bone', n=5)
    return r
def spider_queen():
    r = C.spider('spider-queen', 1.0, 1.0, 1.0, 'chitin', 'spidermark', 'spider', 'horn', 1.25, 'p_red', 'horn', None, fat=1.38); m = r[0]; S = {b: i for i, b in enumerate(rigs.SPB)}
    with m.on(S['body']):                                          # a crown of horn, and a pale collar
        m.loft([(0, .02, .47, .25, .19), (0, -.05, .47, .27, .21)], 'f_white', n=9, auto=True, up=(0, 0, 1))
        for i in range(7): a = math.radians(-78 + 26 * i); m.loft([(math.sin(a) * .17, -.12, .47 + math.cos(a) * .13, .045), (math.sin(a) * .34, -.16, .52 + math.cos(a) * .36, 0)], 'gold', n=4, auto=True)
    with m.on(S['belly']): [m.ball((math.sin(a) * .30, .42 + .16 * j, .58 + math.cos(a) * .32), .07, 'c_linen', n=6, rows=2) for j in range(3) for a in (-1.0, 1.0)]
    return r

# ---------------------------------------------------------------- slimes in other colours
def slime(name, col, dark, eye='glowyellow', extra=None):
    def make():
        with swapped(slime='slimegrey', slimedark='slimegrey', glowyellow=eye), tinted(slimegrey=col): r = C.sludge()
        m = r[0]; m.name = name
        if extra: extra(m)
        return r
    return make
def crusts(m, tile='coal', tip='fire', n=6):
    with m.on(1):
        for i in range(n): a = 2 * math.pi * i / n + .3; m.loft([(math.cos(a) * .38, math.sin(a) * .36 - .02, .72, .10), (math.cos(a) * .60, math.sin(a) * .58, .98, 0)], tile, n=5, auto=True)
    with m.on(2): [m.tube([(s * .20, -.02, 1.26), (s * .34, .02, 1.42), (s * .30, -.04, 1.62)], [.07, .05, 0], tip, n=5) for s in (-1, 1)]
def bones(m): crusts(m, 'bone', 'horn', 7)
def spikes(tile, tip, n=7): return lambda m: crusts(m, tile, tip, n)

# ---------------------------------------------------------------- guardians
def water_guardian(name, light, deep, crown=False):
    def make():
        m = Model(name, 60); W = 'slimegrey'
        with tinted(slimegrey=light):
            with m.on(B['hips']):                                  # a twisting column instead of legs
                m.loft([(0, .05, .02, .62, .58), (.02, .05, .16, .42, .40), (.05, .06, .40, .27, .25), (-.03, .05, .66, .24, .22), (0, .05, .92, .32, .27)], W, n=10, sq=2, caps=(False, False))
            with m.on(B['chest']): m.loft([(0, .05, .84, .30, .25), (0, -.02, 1.12, .40, .31), (0, -.03, 1.42, .50, .33), (0, .0, 1.66, .34, .25), (0, -.10, 1.78, .16, .14)], W, n=9, sq=2.3, caps=(False, True))
            with m.on(B['head']): m.loft([(0, -.27, 1.55, .13, .13), (0, -.29, 1.68, .22, .21), (0, -.25, 1.86, .20, .20), (0, -.14, 2.04, .11, .13), (0, .06, 2.16, 0, 0)], W, n=9, caps=(True, False))
            for s, S in ((-1, 'R'), (1, 'L')):
                a, e, h = (V(s * rigs.BRUTE[k][0], *rigs.BRUTE[k][1:]) for k in ('sh', 'el', 'ha'))
                with m.on(B['arm' + S]): m.tube([a + (-s * .06, 0, .10), a - (0, 0, .07), e], [.15, .21, .12], W, n=7, up=(0, 1, 0))
                with m.on(B['fore' + S]): m.tube([e + (0, 0, .05), e - (0, 0, .15), h + (0, 0, .02), h - (0, 0, .14)], [.10, .15, .19, .08], W, n=7)
        with tinted(slimegrey=deep):
            with m.on(B['hips']):
                for k in range(3):                                 # ribbons of darker water wind round it
                    Q = [(math.cos(a) * r, .05 + math.sin(a) * r, z) for a, r, z in ((2.1 * k + t * 2.6, .52 - .24 * t, .06 + .80 * t) for t in (0, .33, .66, 1))]; m.tube(Q, [.10, .09, .08, .02], W, n=5)
            with m.on(B['chest']): m.loft([(0, -.27, 1.05, .16, .10), (0, -.30, 1.30, .24, .10), (0, -.25, 1.48, .12, .08)], W, n=7)
        with m.on(B['hips']): [m.ball((math.cos(a) * .60, .05 + math.sin(a) * .56, .07), (.13, .12, .07), 'white', n=6, rows=1) for a in (i * 2 * math.pi / 8 for i in range(8))]
        with m.on(B['chest']): m.loft([(0, .06, 1.52, .47, .31), (0, .06, 1.66, .36, .27)], 'white', n=9, sq=2.3, caps=(True, True)); m.box((.34, .05, .52), 't_hem', (0, -.36, 1.02), taper=(.9, 1), shear=(0, .03)) if crown else None
        with m.on(B['head']):
            [m.box((.09, .05, .055), 'white', (s * .09, -.475, 1.74), faces='yxXzZ') for s in (-1, 1)]; [m.tube([(s * .16, -.22, 1.84), (s * .30, -.10, 1.96), (s * .30, .06, 2.14)], [.06, .05, 0], 'white', n=5) for s in (-1, 1)]
            if crown: [m.loft([(math.sin(a) * .19, -.24 - math.cos(a) * .18, 1.86, .04), (math.sin(a) * .25, -.25 - math.cos(a) * .24, 2.10 + (.08 if i == 2 else 0), 0)], 'gold', n=4) for i, a in enumerate(math.radians(t) for t in (-80, -40, 0, 40, 80))]
        with m.on(B['weaponR']), m.at(BHR + V(0, -.10, -.02)): m.ball((0, 0, 0), .16, 'water', n=8, rows=2)
        return m, 'brute', 'cast'
    return make
def nature_guardian(name, leaf='leaf_oak', leaf2='leaf_lime', elder=False):
    def make():
        m = Model(name, 50); big(m, 'bark', 'bark', pants='bark', belly=.03, nose=False)
        with m.on(B['chest']):
            for x, y, z, r in ((-.32, .10, 1.68, .27), (.33, .08, 1.70, .27), (0, .22, 1.62, .30), (0, .14, 1.90, .24)): m.ball((x, y, z), r, leaf, n=7, rows=2)
            m.ball((0, -.30, 1.32), (.10, .06, .13), 'glowgreen', n=7, rows=1); m.tube([(-.20, -.30, 1.05), (-.05, -.36, 1.22), (.18, -.33, 1.46), (.34, -.20, 1.60)], [.03, .035, .03, .02], 'stem', n=4)
        with m.on(B['head']):
            m.loft([(0, -.52, 1.36, 0, 0), (0, -.48, 1.55, .12, .06), (0, -.42, 1.66, .19, .08)], 'f_moss', n=6); [m.box((.095, .05, .05), 'glowgreen', (s * .10, -.52, 1.79), faces='yxXzZ') for s in (-1, 1)]; [m.loft([(s * .02, -.53, 1.83, .03, .04), (s * .19, -.47, 1.90, .035, .05)], 'bark', n=4, auto=True) for s in (-1, 1)]
            for s in (-1, 1): m.tube([(s * .14, -.20, 1.92), (s * .32, -.14, 2.12), (s * .34, -.18, 2.42)], [.065, .05, 0], 'deadbark', n=5); m.tube([(s * .29, -.14, 2.08), (s * .50, -.10, 2.20), (s * .60, -.16, 2.38)], [.045, .035, 0], 'deadbark', n=5)
            m.ball((0, -.18, 2.04), (.24, .23, .17), leaf2, n=7, rows=2)
            if elder: [m.ball((x, y, z), .07, t, n=5, rows=1) for x, y, z, t in ((-.14, -.36, 2.06, 'p_red'), (.12, -.38, 2.08, 'p_yellow'), (0, -.30, 2.20, 'white'), (-.36, -.10, 1.90, 'p_yellow'), (.38, -.10, 1.92, 'p_red'))]
        for s, S, h in ((-1, 'R', BHR), (1, 'L', BHL)):
            with m.on(B['fore' + S]): m.ball((h[0] * .97, h[1] + .10, h[2] + .34), (.20, .20, .13), leaf2, n=6, rows=2)
        with m.on(B['hips']): m.box((.40, .05, .42), 't_hem', (0, -.30, .74), shear=(0, .06), taper=(.85, 1)); m.box((.40, .05, .40), leaf, (0, .34, .74), shear=(0, -.06), taper=(.85, 1))
        with m.on(B['weaponR']), m.at(BHR, FWD, 1.35): m.tube([(0, 0, -.45), (.02, 0, .2), (-.03, .02, .65), (0, 0, 1.0)], [.045, .055, .05, .08], 'deadbark', n=6); m.ball((0, 0, 1.12), .10, 'glowgreen', n=7, rows=2); [m.tube([(math.cos(a) * .05, math.sin(a) * .05, .95), (math.cos(a) * .17, math.sin(a) * .17, 1.10), (math.cos(a) * .10, math.sin(a) * .10, 1.32)], [.035, .03, 0], 'deadbark', n=4) for a in (0, 2.1, 4.2)]
        return m, 'brute', 'attack'
    return make
def golem(name, rock, crack, fist, crown, core, weapon=None):
    """A giant put together from boulders, with something glowing inside."""
    def make():
        m = Model(name, 35); r = m.rng
        def lump(c, q, t, n=6, rows=2): m.ball(c, q, t, n=n, rows=rows, sq=2.8)
        with m.on(B['hips']): lump((0, .05, .84), (.30, .25, .19), rock[0]); m.box((.36, .05, .44), 't_hem', (0, -.27, .68), shear=(0, .05), taper=(.85, 1)); m.box((.36, .05, .40), 't_hem', (0, .36, .70), shear=(0, -.05), taper=(.85, 1))
        with m.on(B['chest']): m.loft([(0, .04, .92, .26, .22), (0, .0, 1.10, .36, .30)], crack, n=8); m.loft([(0, -.02, 1.06, .40, .31), (0, -.04, 1.40, .54, .37), (0, .02, 1.66, .38, .28), (0, .02, 1.76, .16, .14)], rock[0], n=8, sq=3); lump((0, -.36, 1.33), (.13, .08, .15), core, 7, 1); [lump((s * .27, -.24, 1.50), (.22, .16, .17), rock[1]) for s in (-1, 1)]; lump((0, .30, 1.45), (.34, .18, .28), rock[1])
        with m.on(B['head']): m.loft([(0, -.30, 1.56, .15, .14), (0, -.31, 1.68, .23, .21), (0, -.27, 1.86, .22, .21), (0, -.22, 1.98, .10, .12)], rock[0], n=7, sq=3); [m.box((.10, .05, .055), core, (s * .10, -.50, 1.76), faces='yxXzZ') for s in (-1, 1)]; m.box((.44, .10, .09), rock[1], (0, -.48, 1.85)); m.box((.22, .10, .10), rock[1], (0, -.49, 1.62)); crown(m)
        for s, S, k in ((-1, 'R', 0), (1, 'L', 1)):
            a, e, h = (V(s * rigs.BRUTE[q][0], *rigs.BRUTE[q][1:]) for q in ('sh', 'el', 'ha')); hp, kn, an = (V(s * rigs.BRUTE[q][0], *rigs.BRUTE[q][1:]) for q in ('hip', 'kn', 'an'))
            with m.on(B['arm' + S]): lump(a + (s * .06, 0, .06), (.25, .23, .21), rock[k]); m.tube([a - (0, 0, .1), e], [.12, .10], crack, n=6)
            with m.on(B['fore' + S]): lump((e + h) / 2 + (0, 0, .06), (.17, .17, .22), rock[1 - k]); lump(h - (0, 0, .03), (.20, .20, .17), fist[k], 7)
            with m.on(B['thigh' + S]): m.tube([hp, kn], [.17, .13], crack, n=6); lump((hp + kn) / 2, (.19, .19, .16), rock[1])
            with m.on(B['shin' + S]): m.loft([(an[0], an[1], .10, .17), (kn[0], kn[1] - .02, kn[2], .18), (kn[0], kn[1], kn[2] + .10, .10)], rock[0], n=7, sq=2.8)
            with m.on(B['foot' + S]): m.loft([(an[0], an[1] - .08, 0, .19, .25), (an[0], an[1] - .04, .20, .14, .17)], rock[1], n=7, sq=3)
        if weapon: weapon(m)
        return m, 'brute', 'cast' if name == 'elemental-guardian' else 'attack'
    return make
def crystals(m): [m.loft([(math.sin(a) * .13, -.24 - math.cos(a) * .05, 1.90, .06), (math.sin(a) * .30, -.22, 2.02 + .34 * math.cos(a), 0)], t, n=5, auto=True) for a, t in ((-1.0, 'water'), (-.5, 'glowgreen'), (0, 'magic'), (.5, 'glowyellow'), (1.0, 'fire'))]
def hellhorns(m): [m.tube([(s * .17, -.24, 1.88), (s * .36, -.24, 1.98), (s * .42, -.34, 2.20), (s * .34, -.42, 2.38)], [.075, .065, .045, 0], 'horn', n=6) for s in (-1, 1)]; m.loft([(0, -.18, 1.92, .13), (0, -.10, 2.08, .15), (0, .0, 2.42, 0)], 'fire', n=6)
def hellblade(m):
    with m.on(B['weaponR']), m.at(BHR, FWD, 1.7): m.loft([(0, 0, -.16, .035), (0, 0, .12, .035)], 'l_dark', n=5); m.box((.10, .40, .08), 'irondark', (0, 0, .14)); m.loft([(0, 0, .16, .035, .10), (0, -.03, .55, .035, .13), (0, .05, .90, .03, .10), (0, -.06, 1.25, 0, 0)], 'fire', n=4)

def ghost_tail(m, tile, glow, r=.30, z=.80, n=6):
    """The bottom half of someone who floats: a tail of smoke that thins to a point."""
    with m.on(B['hips']):
        m.loft([(.08, .30, .04, 0, 0), (.02, .16, .22, .12, .11), (-.03, .06, .48, .22, .20), (0, .01, z, r * .80, r * .62)], tile, n=8, caps=(False, False))
        for i in range(n): a = 2 * math.pi * i / n; m.loft([(math.sin(a) * .20, .05 - math.cos(a) * .17, .60, .06), (math.sin(a) * .28, .12 - math.cos(a) * .20, .34, .05), (math.sin(a) * .22, .26 - math.cos(a) * .10, .12, 0)], glow if i % 2 else tile, n=4, auto=True)
def spectre(name, metal, trim, glow, weapon, rank=0):
    """A suit of armour with nobody in it."""
    def make():
        m = Model(name)
        with m.on(B['chest']):
            m.loft([(0, 0, .84, .19, .14), (0, -.01, .94, .24, .17)], glow, n=8, caps=(True, False)); breast(m, metal, trim, core=glow); 
            if rank: fan(m, 6, -100, 100, .20, .38, 1.24, 1.62, .03, 't_cloth', metal, .14)
        ghost_tail(m, 'c_dark', glow)
        with m.on(B['hips']): m.box((.24, .035, .50), 't_hem', (0, -.22, .60), shear=(0, .05), taper=(.8, 1)); [m.box((.17, .045, .24), metal, (s * .20, -.10, .70), taper=(.9, 1)) for s in (-1, 1)]
        for s, S in ((-1, 'R'), (1, 'L')):
            pauldron(m, s, metal, trim, r=.20, spikes=1 + rank, layers=2, out=.06); e, h = side('el', s), side('ha', s)
            with m.on(B['arm' + S]): m.tube([side('sh', s), e], [.07, .05], glow, n=5)
            with m.on(B['fore' + S]): m.tube([e + (0, 0, .03), h + (0, 0, .07)], [.10, .075], metal, n=6); m.loft([(h[0], h[1], h[2] - .08, .055, .065), (h[0], h[1], h[2] + .06, .08, .09)], metal, n=5, sq=2.8)
        with m.on(B['head']): greathelm(m, metal, trim, glow); m.loft([(0, 0, 1.24, .12), (0, 0, 1.32, .12)], glow, n=6); (horns(m, 1.0, trim) if rank else [m.plate([(s * .19, 1.60), (s * .32, 1.72), (s * .30, 2.02), (s * .17, 1.80)][::s], .03, trim) for s in (-1, 1)])
        cape(m, 't_hem', .34, .80, z=1.27, y=.20); hold(m, HANDR, B['weaponR'], weapon); shield(m, HANDL, B['weaponL'], HEATER(.25, .34), 't_shield', trim, .06, None); return m, 'human', 'attack'
    return make
def scythe(m):
    pole(m, 1.15, .60, 'deadbark', .032, 'iron'); m.loft([(0, .05, 1.08, .03, .06), (0, -.22, 1.16, .026, .10), (0, -.52, 1.05, .02, .085), (0, -.78, .78, 0, 0)], 'blade', n=4, auto=True, up=(1, 0, 0))
def reaper():
    m = Model('guardian-of-death')
    with m.on(B['chest']): P.torso(m, 'c_dark', w=.98); mantle(m, 'c_dark', 'bone', r=.37); [m.tube([(s * .03, -.225, z), (s * .13, -.215, z + .02), (s * .21, -.14, z + .04)], [.02, .02, .008], 'bone', n=4) for s in (-1, 1) for z in (1.05, .97, .89)]
    with m.on(B['hips']): m.loft([(0, .04, .34, .32, .29), (0, .01, .82, .215, .16)], 'c_dark', n=8, caps=(True, False), capt='void'); m.box((.22, .03, .46), 't_hem', (0, -.235, .60), shear=(0, .08), taper=(.8, 1)); [m.loft([(math.sin(a) * .27, .04 - math.cos(a) * .25, .38, .11, .05), (math.sin(a) * .30, .10 - math.cos(a) * .27, .20, .07, .03), (math.sin(a) * .27, .20 - math.cos(a) * .24, .02 + .10 * (i % 2), 0, 0)], 'c_dark', n=4, auto=True, up=(0, 0, 1)) for i, a in enumerate(2 * math.pi * k / 9 for k in range(9))]
    for s, S in ((-1, 'R'), (1, 'L')):
        e, h = side('el', s), side('ha', s)
        with m.on(B['arm' + S]): m.tube([side('sh', s) + (0, 0, .05), e], [.11, .10], 'c_dark', n=6)
        with m.on(B['fore' + S]): m.tube([e + (0, 0, .05), h + (0, 0, .10)], [.09, .14], 'c_dark', n=6, caps=(True, True)); m.loft([(h[0], h[1], h[2] - .08, .042, .055), (h[0], h[1], h[2] + .10, .05, .06)], 'bone', n=5)
    with m.on(B['head']): skull(m, (0, -.06, 1.50), 1.45, 'water'); hood(m, 'c_dark', k=1.12)
    cape(m, 'c_dark', .34, .80, z=1.27, y=.19, inner='void'); hold(m, HANDR, B['weaponR'], scythe); return m, 'human', 'attack'
def wraith(name, cloth, glow, armour=None):
    def make():
        m = Model(name)
        with m.on(B['chest']): P.torso(m, cloth); m.loft([(0, .01, 1.06, .37, .25), (0, .02, 1.32, .18, .17)], cloth, n=9, sq=2.5); m.ball((0, -.22, 1.08), (.07, .04, .08), glow, n=6, rows=1); (breast(m, armour, glow) if armour else None)
        ghost_tail(m, cloth, glow, .32, .82, 8)
        for s, S in ((-1, 'R'), (1, 'L')):
            e, h = side('el', s), side('ha', s)
            with m.on(B['arm' + S]): m.tube([side('sh', s) + (0, 0, .05), e], [.11, .09], cloth, n=6)
            with m.on(B['fore' + S]):
                m.tube([e + (0, 0, .05), h + (0, 0, .12)], [.09, .15], cloth, n=6); m.loft([(h[0], h[1], h[2] - .02, .05, .06), (h[0], h[1], h[2] + .12, .05, .06)], glow, n=5); [m.loft([(h[0] + a * .04, h[1] - .03, h[2] - .01, .022), (h[0] + a * .07, h[1] - .10, h[2] - .22, 0)], glow, n=3, auto=True) for a in (-1, 0, 1)]
            with m.on(B['back']):                                  # tattered wings of cloth
                for q in ([(s * .10, .22, 1.24), (s * .66, .40, 1.74), (s * 1.02, .50, 1.22), (s * .52, .36, 1.02)], [(s * .10, .22, 1.10), (s * .52, .36, 1.02), (s * .78, .46, .56), (s * .20, .28, .86)]):
                    q = [V(*p) for p in q]; m.sheet(q if s < 0 else [q[1], q[0], q[3], q[2]], 't_cloth'); q = [p + V(0, .014, 0) for p in q]; m.sheet([q[1], q[0], q[3], q[2]] if s < 0 else q, cloth)
        with m.on(B['head']): m.loft([(0, -.06, 1.32, .13, .13), (0, -.08, 1.62, .15, .14)], 'void', n=7, caps=(True, True)); hood(m, cloth, k=1.10); [m.box((.075, .05, .045), glow, (s * .07, -.215, 1.53), faces='yxXzZ') for s in (-1, 1)]
        return m, 'human', 'cast'
    return make

# ---------------------------------------------------------------- skeletons, the troll chief, the Devil
def skeleton_guard(m):
    cape(m, 't_hem', .32, .92, z=1.26, y=.18); pad(m, 1, 'irondark', .16, .08, 'gold', spike='bone'); pad(m, -1, 'irondark', .17, .08, 'gold', spike='bone')
    with m.on(B['chest']): m.loft([(0, -.01, .98, .245, .185), (0, -.01, 1.18, .27, .20)], 'irondark', n=8, sq=2.7, caps=(False, False)); m.loft([(0, -.01, .96, .255, .195), (0, -.01, 1.01, .258, .198)], 'gold', n=8, sq=2.7, caps=(False, False))
    with m.on(B['head']): horns(m, 1.0, 'horn', 1.66)
def troll_chief():
    m = Model('troll-chief'); big(m, 'skin_troll', 'face_trollw', pants='f_brown', belly=.10)
    with m.on(B['chest']):
        m.loft([(0, .06, 1.42, .46, .32), (0, .08, 1.62, .42, .30), (0, .06, 1.80, .22, .20)], 'f_white', n=9, sq=2.4, capt='f_white'); m.loft([(0, -.01, .88, .355, .345), (0, -.01, 1.0, .395, .372)], 't_cloth', n=8, sq=2.7, caps=(False, False)); m.box((.20, .05, .16), 'gold', (0, -.42, .94))
        for a in (-50, -17, 17, 50): r = math.radians(a); skull(m, (math.sin(r) * .42, -math.cos(r) * .38, 1.42 - .06 * math.cos(r)), .95, 'void')
    with m.on(B['hips']): m.box((.44, .05, .54), 't_tabard', (0, -.33, .68), shear=(0, .07), taper=(.85, 1)); m.box((.44, .05, .48), 'f_brown', (0, .36, .72), shear=(0, -.07), taper=(.85, 1))
    with m.on(B['head']):
        tusks(m, 'bone', .20); bigears(m); m.loft([(0, -.23, 1.85, .255, .25), (0, -.23, 1.93, .25, .245)], 'gold', n=8, sq=2.4, caps=(True, True))
        for i in range(9):                                         # a great fan of feathers
            a = math.radians(-80 + 20 * i); L = .62 - .12 * abs(i - 4) / 4
            with m.at((math.sin(a) * .17, -.12, 1.90 + math.cos(a) * .06), ry(math.degrees(a)) @ rx(-14)): m.plate([(-.035, 0), (.035, 0), (.075, L * .6), (.0, L), (-.075, L * .6)], .02, ('t_plume', 'white', 'p_yellow')[i % 3], edge='')
    for s in (-1, 1): bpad(m, s, 'f_brown', .27, 'bone', 'bone')
    for S, h in (('foreR', BHR), ('foreL', BHL)):
        with m.on(B[S]): m.loft([(h[0] * .985, h[1] + .02, h[2] + .10, .13), (h[0] * .975, h[1] + .05, h[2] + .28, .165)], 'gold', n=7)
    with m.on(B['weaponR']), m.at(BHR, FWD, 1.5): spear(m, 1.55, .52, .40, 'irondark', .13); m.loft([(0, 0, .80, .05), (0, 0, .92, .06)], 'p_red', n=6)
    return m, 'brute', 'throw'
def devil():
    m = Model('devil', 45); SK = 'scales'; red, dark = (1.0, .26, .16), (.46, .10, .10)
    with tinted(scales=red): big(m, SK, 'face_devil', pants='coal_hide', belly=.03, nose=False)
    q = lambda k, s: V(s * rigs.BRUTE[k][0], *rigs.BRUTE[k][1:])
    with m.on(B['chest']):
        with tinted(scales=red): [m.loft([(s * .17, -.24, 1.24, .15, .10), (s * .19, -.29, 1.42, .20, .12), (s * .22, -.22, 1.56, .15, .10)], SK, n=7) for s in (-1, 1)]
        for i in range(3): [m.box((.13, .06, .085), 'coal_hide', (s * .085, -.31 + .01 * i, 1.13 - .10 * i)) for s in (-1, 1)]
        m.loft([(0, -.30, 1.30, .05, .06), (0, -.37, 1.36, .07, .05), (0, -.32, 1.46, .02, .03)], 'fire', n=6)
        m.loft([(0, .06, 1.58, .46, .30), (0, .08, 1.74, .36, .26), (0, .04, 1.88, .20, .18)], 'coal', n=9, sq=2.5); [m.loft([(math.sin(a) * .34, .10 + math.cos(a) * .20, 1.68, .07), (math.sin(a) * .52, .16 + math.cos(a) * .34, 2.0, 0)], 'horn', n=5, auto=True) for a in (math.radians(t) for t in (-70, -35, 0, 35, 70))]
    with m.on(B['hips']):
        m.loft([(0, .05, .86, .33, .28), (0, .05, .97, .335, .285)], 'gold', n=9, sq=2.6); skull(m, (0, -.32, .93), 1.15, 'fire'); m.box((.42, .05, .58), 't_hem', (0, -.30, .60), shear=(0, .05), taper=(.8, 1)); m.box((.42, .05, .54), 't_hem', (0, .38, .62), shear=(0, -.07), taper=(.8, 1))
        with tinted(scales=red): m.tube([(0, .28, .86), (0, .62, .62), (.10, .95, .46), (.28, 1.18, .62), (.36, 1.22, .92)], [.12, .10, .075, .05, .035], SK, n=6)
        m.loft([(.36, 1.22, .90, .03, .03), (.37, 1.22, 1.02, .16, .04), (.38, 1.22, 1.24, 0, 0)], 'horn', n=4)
    with m.on(B['head']):
        for s in (-1, 1):
            m.tube([(s * .15, -.24, 1.90), (s * .38, -.18, 2.02), (s * .52, -.24, 2.24), (s * .44, -.40, 2.48), (s * .34, -.50, 2.56)], [.095, .088, .068, .04, 0], 'horn', n=7); m.loft([(s * .27, -.21, 1.965, .10), (s * .33, -.19, 2.0, .10)], 'gold', n=7, auto=True)
            with tinted(scales=red): m.loft([(s * .20, -.22, 1.74, .035, .08), (s * .36, -.14, 1.86, 0, 0)], SK, n=4, auto=True)
            with tinted(scales=red):
                m.loft([(s * .02, -.53, 1.845, .030, .040), (s * .13, -.51, 1.895, .036, .045), (s * .25, -.40, 1.985, .015, .02)], SK, n=5, auto=True)   # brow
                m.loft([(s * .14, -.44, 1.62, .05, .05), (s * .18, -.43, 1.70, .065, .06), (s * .21, -.34, 1.80, .02, .03)], SK, n=5, auto=True)      # cheekbone
            m.box((.10, .05, .055), 'glowyellow', (s * .105, -.505, 1.80), faces='yxXzZ'); m.loft([(s * .075, -.555, 1.60, .028), (s * .085, -.585, 1.485, 0)], 'white', n=4); m.tube([(s * .11, -.50, 1.52), (s * .15, -.56, 1.56), (s * .15, -.56, 1.68)], [.035, .03, 0], 'white', n=4)
        with tinted(scales=red): m.loft([(0, -.50, 1.84, .035, .04), (0, -.57, 1.75, .045, .045), (0, -.585, 1.68, .075, .04), (0, -.54, 1.635, .05, .03)], SK, n=6); m.loft([(0, -.44, 1.42, .06, .06), (0, -.46, 1.48, .13, .10), (0, -.45, 1.545, .15, .10)], SK, n=7, sq=2.5)
        m.box((.22, .06, .075), 'maw', (0, -.515, 1.572)); [m.box((.028, .02, .03), 'white', (x, -.553, 1.595)) for x in (-.03, .03)]
        m.loft([(0, -.46, 1.24, 0, 0), (0, -.47, 1.40, .07, .05), (0, -.45, 1.46, .10, .07)], 'coal', n=6)
        m.loft([(0, -.12, 1.98, .11, .11), (0, -.04, 2.12, .13, .13), (0, .14, 2.46, 0, 0)], 'fire', n=7)
    for s, S in ((-1, 'R'), (1, 'L')):
        with m.on(B['arm' + S]), m.at((s * .56, -.03, 1.64), ry(s * 26)):
            for i in range(2): z = -.12 * i; g = 1 + .10 * i; m.loft([(0, 0, z - .13, .29 * g), (0, 0, z - .02, .28 * g), (0, 0, z + .16, .17), (0, 0, z + .20, 0)][:4 if not i else 2], 'platedark', n=8, caps=(i == 1, False), capt='void'); m.loft([(0, 0, z - .15, .31 * g), (0, 0, z - .09, .305 * g)], 'gold', n=8, caps=(False, False))
            for a in (-1, 0, 1): m.tube([(s * .04, a * .14, .10), (s * .16, a * .20, .28), (s * .15, a * .22, .52)], [.06, .05, 0], 'horn', n=5)
        h = q('ha', s)
        with m.on(B['fore' + S]): m.loft([(h[0] * .985, h[1] + .02, h[2] + .10, .14), (h[0] * .975, h[1] + .05, h[2] + .32, .185)], 'platedark', n=8); m.loft([(h[0] * .985, h[1] + .02, h[2] + .08, .15), (h[0] * .983, h[1] + .025, h[2] + .14, .152)], 'gold', n=8); [m.loft([(h[0] + a * .06, h[1] - .08, h[2] - .10, .03), (h[0] + a * .08, h[1] - .16, h[2] - .25, 0)], 'horn', n=4, auto=True) for a in (-1, 0, 1)]
        with m.on(B['back']):                                      # wide wings of flame-lit skin
            A, W_, E_, T2, T1, R0 = (V(s * x, y, z) for x, y, z in ((.12, .30, 1.62), (.95, .62, 2.46), (2.05, .78, 1.98), (1.62, .80, 1.12), (.98, .70, .72), (.12, .36, 1.05)))
            with tinted(wing=(.86, .20, .12)):
                for t in ([W_, A, R0], [W_, R0, T1], [W_, T1, (T1 + T2) / 2 + V(0, .0, .26)], [W_, (T1 + T2) / 2 + V(0, 0, .26), T2], [W_, T2, (T2 + E_) / 2 + V(-s * .12, 0, .10)], [W_, (T2 + E_) / 2 + V(-s * .12, 0, .10), E_]):
                    for f in (1, -1): g = t if f > 0 else t[::-1]; m.face([m.pt(p + V(0, .008 * f * -s, 0)) for p in g], [m.uvp('wing', *u) for u in ([(.5, 1), (0, 0), (1, 0)][::f])])
            with tinted(scales=dark): m.tube([A, (A + W_) / 2 + V(s * .10, 0, -.05), W_], [.12, .085, .075], SK, n=6); m.tube([W_, E_], [.07, .015], SK, n=5); m.tube([W_, T2], [.05, .012], SK, n=4); m.tube([W_, T1], [.05, .012], SK, n=4)
            m.loft([(*W_, .06), (*(W_ + V(s * .04, -.10, .30)), 0)], 'horn', n=5, auto=True)
    def trident(m):
        m.loft([(0, 0, -.55, .035), (0, 0, 1.02, .035)], 'irondark', n=6); [m.loft([(0, 0, z, .055), (0, 0, z + .08, .055)], 'gold', n=6) for z in (-.55, -.1, .40, .92)]; m.loft([(0, 0, .98, .05, .07), (0, 0, 1.24, .04, .07), (0, 0, 1.62, 0, 0)], 'fire', n=4)
        for s in (-1, 1): m.tube([(0, 0, .98), (0, s * .22, 1.06), (0, s * .25, 1.26), (0, s * .20, 1.50)], [.045, .05, .045, 0], 'irondark', n=5)
    with m.on(B['weaponR']), m.at(BHR, FWD, 1.45): trident(m)
    with m.on(B['weaponL']), m.at(BHL + V(0, -.14, .06)): m.loft([(0, 0, -.10, .08), (0, 0, .06, .17), (.02, 0, .24, .12), (.05, 0, .50, 0)], 'fire', n=7)
    return m, 'brute', 'attack'

def fire_prop(name, k):
    def make():
        m = Model(name); m.loft([(0, 0, 0, .62 * k), (0, 0, .05, .50 * k)], 'coal', n=9); r = m.rng
        for i in range(5): a = 2 * math.pi * i / 5; m.beam((math.cos(a) * .48 * k, math.sin(a) * .48 * k, .05), (math.cos(a + 2.7) * .22 * k, math.sin(a + 2.7) * .22 * k, .22 * k), .10 * k, tile='deadbark') if k < 1.5 else m.ball((math.cos(a) * .42 * k, math.sin(a) * .42 * k, .10), .17 * k, 'coal', n=6, rows=1)
        for x, y, h, q in ((0, 0, 1.0, .22), (.18, .06, .66, .15), (-.17, .05, .72, .15), (.02, -.19, .58, .14), (-.04, .20, .62, .14)): m.loft([(x * k, y * k, .06, q * k * .8), (x * k * 1.05, y * k, h * .32 * k, q * k), (x * k * .8, y * k + .02, h * k, 0)], 'fire', n=6, caps=(False, False))
        return m
    return make
def gold_pile():
    m = Model('gold'); m.loft([(0, 0, 0, .46), (0, 0, .12, .36), (0, 0, .26, .16), (0, 0, .32, 0)], 'gold', n=9, caps=(False, False)); r = m.rng
    for i in range(9):
        a = r.uniform(0, 6.28); d = r.uniform(.18, .44)
        with m.at((math.cos(a) * d, math.sin(a) * d, .30 - d * .52), rx(r.uniform(-30, 30)) @ ry(r.uniform(-30, 30))): m.loft([(0, 0, 0, .085), (0, 0, .035, .085)], 'gold', n=7)
    m.loft([(.12, -.10, .22, .07), (.12, -.10, .40, .09), (.12, -.10, .44, .05)], 'gold', n=7, capt='p_red'); return m
def divine_shield():
    m = Model('shield-of-divinity'); O = [(-.42, .55), (0, .70), (.42, .55), (.44, .05), (.26, -.42), (0, -.70), (-.26, -.42), (-.44, .05)][::-1]
    with m.at((0, 0, 1.0)):
        m.plate([(x * 1.12, z * 1.12) for x, z in O], .10, 'gold'); 
        for f in (0, 180):
            with m.at((0, 0, 0), rz(f)), m.at((0, -.05, 0)): m.plate(O, .05, 't_shield', edge='gold', dome=.06, uvbox=((-.44, -.6), (.44, .6)))
        for i in range(10): a = 2 * math.pi * i / 10; m.loft([(math.sin(a) * .62, 0, math.cos(a) * .84, .05), (math.sin(a) * .86, 0, math.cos(a) * 1.10, 0)], 'glowyellow', n=4, auto=True)
    m.loft([(0, 0, 0, .40), (0, 0, .06, .34)], 'glowyellow', n=10); return m

WILD = {
    'dragon-whelp': dragon('dragon-whelp', (1.0, .72, .26), (1.0, .50, .22), (1.0, .95, .74), eye='glowgreen', age=0), 'dragon': dragon('dragon', (.92, .27, .17), (1.0, .55, .24), (1.0, .80, .48), age=1),
    'huge-dragon': dragon('huge-dragon', (.26, .48, .88), (.52, .78, 1.0), (.82, .90, 1.0), 'horn', 'water', 2), 'ancient-dragon': dragon('ancient-dragon', (.34, .24, .42), (.70, .30, .85), (.94, .76, .34), 'bone', 'magic', 3),
    'beetle': beetle('beetle', (.30, .62, .42)), 'beetle-warrior': beetle('beetle-warrior', (.86, .34, .18), 1), 'beetle-overlord': beetle('beetle-overlord', (.44, .30, .78), 2, 'fire'),
    'young-stalker': {'same': 'stalker', 'scale': .6}, 'elder-stalker': elder_stalker, 'stalker-alpha': alpha_stalker, 'spider-queen': spider_queen,
    'hells-sludge-minion': slime('hells-sludge-minion', (1.0, .42, .14), None, 'glowyellow'), 'demonic-sludge-minion': slime('demonic-sludge-minion', (.90, .20, .22), None, 'fire'), 'devils-sludge-minion': slime('devils-sludge-minion', (.72, .10, .12), None, 'fire', spikes('coal', 'horn')),
    'dark-sludge-minion': slime('dark-sludge-minion', (.40, .36, .52), None, 'glowgreen'), 'eternal-sludge-minion': slime('eternal-sludge-minion', (.36, .82, 1.0), None, 'white', spikes('water', 'water')), 'evil-filled-sludge-minion': slime('evil-filled-sludge-minion', (.66, .34, .95), None, 'glowgreen', bones),
    'minion-of-darkness': slime('minion-of-darkness', (.23, .19, .30), None, 'fire', spikes('platedark', 'fire', 9)),
    'lesser-water-guardian': water_guardian('lesser-water-guardian', (.56, .86, 1.0), (.28, .60, .92)), 'water-guardian': water_guardian('water-guardian', (.26, .60, .98), (.12, .30, .70), True), 'guardian-of-nature': nature_guardian('guardian-of-nature'), 'keeper-of-nature': nature_guardian('keeper-of-nature', 'leaf_teal', 'leaf_gold', True),
    'elemental-guardian': golem('elemental-guardian', ('rock', 'mossrock'), 'magic', ('fire', 'water'), crystals, 'magic'), 'guardian-of-hell': golem('guardian-of-hell', ('coal', 'coal_hide'), 'fire', ('coal_hide', 'coal'), hellhorns, 'glowyellow', hellblade),
    'guardian-of-death': reaper, 'guardian-of-the-emperor': spectre('guardian-of-the-emperor', 'platedark', 'gold', 'fire', lambda m: sword(m, 1.12, .10, 'irondark', 'gold', fancy=True)), 'guardian-of-the-general': spectre('guardian-of-the-general', 'irondark', 'gold', 'magic', lambda m: axe(m, 1.0, .34, 'irondark', 'deadbark'), 1),
    'minion-of-the-emperor': variant(P.dread_captain, 'minion-of-the-emperor', None, redmetal='gold'), 'wraith': wraith('wraith', 'c_dark', 'magic'), 'stealth-wraith': wraith('stealth-wraith', 'platedark', 'water', 'irondark'),
    'skeleton': variant(H.bone_servant, 'skeleton', None, t_plain='c_rag'), 'skeleton-guardian': variant(H.bone_servant, 'skeleton-guardian', skeleton_guard, redmetal='gold', irondark='platedark'), 'troll-chief': troll_chief, 'devil': devil,
    'fire': fire_prop('fire', .85), 'meteor-fire': fire_prop('meteor-fire', 1.9), 'gold': gold_pile, 'shield-of-divinity': divine_shield,
}
SCALE = {'dragon-whelp': .72, 'dragon': 1.15, 'huge-dragon': 1.55, 'ancient-dragon': 2.0, 'beetle': 1.15, 'beetle-warrior': 1.6, 'beetle-overlord': 2.7, 'elder-stalker': 1.25, 'stalker-alpha': 1.65, 'spider-queen': 1.9,
         'hells-sludge-minion': 1.05, 'demonic-sludge-minion': 1.15, 'devils-sludge-minion': 1.25, 'dark-sludge-minion': 1.35, 'eternal-sludge-minion': 1.45, 'evil-filled-sludge-minion': 1.55, 'minion-of-darkness': 1.8,
         'lesser-water-guardian': .85, 'water-guardian': 1.25, 'guardian-of-nature': .95, 'keeper-of-nature': 1.25, 'elemental-guardian': 1.4, 'guardian-of-hell': 1.35, 'guardian-of-death': 1.05, 'guardian-of-the-emperor': 1.2, 'guardian-of-the-general': 1.7, 'wraith': 1.0, 'stealth-wraith': 1.1,
         'skeleton': 1.5, 'skeleton-guardian': 2.0, 'troll-chief': 1.3, 'devil': 2.4}
