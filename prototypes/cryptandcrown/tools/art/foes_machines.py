"""Petra Coil's machines: the rivet turret, the storm coil, the great gun and the brass golem.

The first three have a skeleton of their own (Machine): a foot that stands still, a head that turns, a barrel that kicks back, a crank and a ring that go round.
A turning machine is two bodies, `turret` (the head) and `turret-foot`: the game turns the head alone (js/render/actors.js).
"""
import math, types
import numpy as np
import foes_shop
from hk_math import V, norm, rx, ry, rz, aim
from form import Form, lin, smooth, spline
from foes_atlas import FACES
import body as _b
ink = _b.ink; M4, about = foes_shop._R0.M4, foes_shop._R0.about; sin, cos, pi = math.sin, math.cos, math.pi
BRASS, IRON, STEEL = ink('gold', '#b98c4a'), lin('#5d626e'), lin('#aab0bd')
class Machine:
    def __init__(s, pivot, slope=0.):
        s.BONES = ['hips', 'head', 'barrel', 'crank', 'ring']; s.B = {b: i for i, b in enumerate(s.BONES)}; s.play = foes_shop._R0.play; s.J = dict(pivot=V(0, 0, pivot)); s.slope = slope
    def rigid(s, b): i = s.B[b]; return lambda P: np.tile([i, i, 0.], (len(P), 1))
    def pose(s, p):
        W = {}; P = s.J['pivot']; r = p['root']; W['hips'] = about(V(0, 0, 0), rz(r[5]) @ rx(r[3]) @ ry(r[4]), r[:3]); h = p['hd']; W['head'] = W['hips'] @ about(P, rz(h[2]) @ rx(h[0]) @ ry(h[1]), h[3:6]); k = p['gun'][0]; d = V(0, cos(math.radians(s.slope)), -sin(math.radians(s.slope))) * k
        W['barrel'] = W['head'] @ about(P, np.eye(3) * (1 + p['gun'][1]), d); W['crank'] = W['head'] @ about(P + V(0, 0, p['key'][1]), ry(p['key'][0])); W['ring'] = W['head'] @ about(P, rz(p['ring'][0]), V(0, 0, p['ring'][1])); return W
    def cloth(s, Ws, loop, back): return Ws
_s = {}; _POOLS = ('turret', 'cannon', 'coil')
def _shop(n, z, sl=0.): return _s.setdefault(n, types.SimpleNamespace(R=Machine(z, sl), J={}, name=n))
def turret_shop(): return _shop('turret', 1.04)
def cannon_shop(): return _shop('cannon', 1.12, 27.)
def coil_shop(): return _shop('coil', 1.20)
B0 = dict(root=[0, 0, 0, 0, 0, 0], hd=[0, 0, 0, 0, 0, 0], gun=[0, 0], key=[0, 0], ring=[0, 0])
def _pool(n, pre, S, idle, shot, hit, fall, frames=20):
    from foes_rigs import Pool
    P = Pool(n, S); play = S.R.play; loop = lambda k, f: [(lambda p: (f(p, 2 * pi * i / k), p)[1])({a: np.array(b, float) for a, b in B0.items()}) for i in range(k)]
    P.add(pre + '_idle', loop(60, idle), loop=True); P.add(pre + '_walk', loop(30, idle), loop=True, stride=1.); P.add(pre + '_attack', play(shot, B0, frames), hit=hit); P.add(pre + '_death', play(fall, B0, 34)); return P
def turret_pool():
    def idle(p, a): p['hd'][2] += 7 * sin(a); p['hd'][0] += 1.5 * sin(2 * a); p['key'][0] += math.degrees(a)
    shot = [(0, 's', {}), (3, 'i', dict(hd=[2, 0, 0, 0, 0, 0])), (4, 'o', dict(gun=[.17, 0], hd=[-7, 0, 0, 0, .035, .01], ring=[45, .012], key=[60, 0])), (9, 's', dict(gun=[.04, 0], hd=[1.5, 0, 0, 0, 0, 0], ring=[45, 0], key=[160, 0])), (17, 's', dict(ring=[45, 0], key=[180, 0]))]
    fall = [(0, 's', {}), (4, 'o', dict(hd=[-24, 14, 30, 0, .05, .16], root=[0, 0, .04, 0, 6, 0], ring=[60, .25])), (12, 'i', dict(hd=[46, 30, 70, .22, -.30, -.44], root=[0, 0, -.16, 10, 16, 8], ring=[140, -.05], key=[90, -.1])), (15, 'o', dict(hd=[40, 34, 74, .24, -.32, -.36], root=[0, 0, -.14, 9, 14, 8], ring=[150, 0], key=[100, -.1])), (20, 'i', dict(hd=[50, 38, 78, .25, -.34, -.46], root=[0, 0, -.18, 11, 17, 8], ring=[150, -.05], key=[100, -.1]))]; return _pool('turret', 'tu', turret_shop(), idle, shot, 4, fall)
def cannon_pool():
    def idle(p, a): p['hd'][2] += 4 * sin(a); p['hd'][0] += 1.2 * sin(a + 1); p['key'][0] += math.degrees(a)
    shot = [(0, 's', {}), (7, 'i', dict(hd=[3, 0, 0, 0, 0, -.02], gun=[-.03, 0])), (8, 'o', dict(gun=[.42, 0], hd=[-9, 0, 0, 0, .07, .03], root=[0, .05, .03, -2.5, 0, 0])), (13, 's', dict(gun=[.34, 0], hd=[2, 0, 0, 0, .02, 0], key=[60, 0])), (26, 's', dict(key=[360, 0]))]
    fall = [(0, 's', {}), (5, 'o', dict(hd=[-16, 8, 10, 0, 0, .14], root=[0, 0, .03, 0, 3, 0])), (14, 'i', dict(hd=[30, 14, 26, .10, -.12, -.46], root=[0, 0, -.14, 5, 9, 3], gun=[.1, 0])), (17, 'o', dict(hd=[26, 14, 27, .10, -.12, -.40], root=[0, 0, -.12, 4, 8, 3], gun=[.1, 0])), (22, 'i', dict(hd=[32, 15, 28, .10, -.12, -.48], root=[0, 0, -.15, 5, 10, 3], gun=[.1, 0]))]; return _pool('cannon', 'cn', cannon_shop(), idle, shot, 8, fall, 28)
def coil_pool():
    def idle(p, a): p['ring'][0] += math.degrees(a); p['ring'][1] += .018 * sin(2 * a); p['gun'][1] += .05 * sin(3 * a); p['gun'][0] += 0
    shot = [(0, 's', {}), (5, 'i', dict(ring=[200, -.10], gun=[0, -.14])), (7, 'o', dict(ring=[330, .10], gun=[0, .30], root=[0, 0, 0, 0, 2, 0])), (12, 's', dict(ring=[560, 0], gun=[0, .06])), (19, 's', dict(ring=[720, 0]))]
    fall = [(0, 's', {}), (5, 'o', dict(hd=[-6, 16, 0, 0, 0, .10], ring=[120, .22], gun=[0, .35])), (13, 'i', dict(hd=[16, 62, 20, .34, -.05, -.66], root=[0, 0, -.10, 4, 12, 6], ring=[300, -.10], gun=[0, -.2])), (16, 'o', dict(hd=[14, 58, 22, .34, -.05, -.58], root=[0, 0, -.08, 4, 11, 6], ring=[320, -.05], gun=[0, -.2])), (21, 'i', dict(hd=[18, 66, 24, .35, -.05, -.68], root=[0, 0, -.11, 5, 13, 6], ring=[330, -.10], gun=[0, -.25]))]; return _pool('coil', 'co', coil_shop(), idle, shot, 7, fall)
# ================================================================ parts
def rivets(m, pts, r=.012, col=BRASS, mat='gold'):
    for p in pts: m.ball(p, (r, r, r), mat, 5, 3, col=col)
def hoop(m, z, r, h=.03, mat='gold', col=BRASS, n=12): m.lathe([(z - h / 2, r * .96), (z - h / 2 + .004, r * 1.07), (z + h / 2 - .004, r * 1.07), (z + h / 2, r * .96)], mat, n, (2, .2), col=col)
def gear(m, r, t, teeth=10, mat='gold', col=BRASS, hole=.35):
    """A toothed wheel in the plane y = 0."""
    o = []
    for i in range(teeth):
        for q, k in ((.0, .84), (.18, .84), (.28, 1.), (.62, 1.), (.72, .84)): a = 2 * pi * (i + q) / teeth; o.append((r * k * cos(a), r * k * sin(a)))
    m.plate(o, t, mat, rep=.8, bev=.06, col=col); m.ball((0, 0, 0), (r * hole, t * 1.2, r * hole), 'steel', 8, 4, col=IRON)
def leg3(m, top, foot, r, wood=None):
    d = V(*foot) - V(*top); m.tube([V(*top), V(*top) + d * .5 + V(0, 0, .03), V(*foot)], [r * 1.15, r * 1.2, r * .8], 'wood' if wood is not None else 'steel', 7, (1, 2), soft=5, col=wood if wood is not None else STEEL)
    for q in (.16, .62): c = V(*top) + d * q + V(0, 0, .03 * (1 - abs(q - .5) * 2)); u = norm(d); m.tube([c - u * .022, c + u * .022], r * 1.42, 'gold', 8, (1, .2), col=BRASS)
    m.lathe([(0, .075), (.020, .078), (.034, .050), (.060, .030)], 'steel', 8, (1, .5), (True, True), col=IRON) if False else None
    with m.at((foot[0], foot[1], 0)): m.lathe([(.0, .080), (.022, .082), (.036, .052), (.075, .026)], 'steel', 8, (1, .6), (True, True), col=IRON)
# ================================================================ the rivet turret
def turret_foot(S):
    m = Form('foot', S.R.rigid('hips'), 30)
    with m.metal():
        for k in range(3): a = math.radians(90 + 120 * k); e = V(cos(a), sin(a), 0); leg3(m, e * .09 + V(0, 0, .80), e * .50, .032); m.tube([e * .34 + V(0, 0, .30), V(0, 0, .44)], .014, 'copper', 5, (.4, 1))
        m.lathe([(.40, 0), (.405, .060), (.46, .070), (.66, .070), (.70, .105), (.80, .125), (.86, .125), (.90, .085), (.94, .085), (.945, 0)], 'steel', 12, (2, 2), col=IRON); hoop(m, .83, .125, .05); hoop(m, .50, .070, .03); rivets(m, [(.136 * cos(a), .136 * sin(a), .83) for a in np.linspace(0, 2 * pi, 9)[:-1]])
        with m.at((.0, -.10, .60)): gear(m, .085, .026, 9)
        with m.at((.075, -.085, .70), rz(35)): gear(m, .050, .022, 7, 'copper', None)
    return [(m, 1300)]
def turret(S):
    R = S.R; z = S.J.get('z', 1.04); m = Form('body', R.rigid('head'), 30); o = []
    with m.at((0, 0, 1.04)), m.metal():
        m.lathe([(-.12, .095), (-.085, .120), (-.06, .120), (-.05, .06)], 'gold', 12, (2, .4), (True, True), col=BRASS)
        for s in (-1, 1): m.box((.034, .20, .26), 'gold', (s * .165, .02, .02), (1, .7), .3, (.5, .5), col=BRASS); m.ball((s * .186, .01, .06), (.030, .045, .045), 'steel', 8, 5, col=STEEL)
        m.box((.27, .46, .23), 'steel', (0, .06, .07), (.92, 1), .22, (1, .8), col=IRON)
        for y in (-.13, .25): m.box((.286, .034, .246), 'gold', (0, y, .07), (.92, 1), .22, (1, .2), col=BRASS)
        rivets(m, [(s * .146, y, zz) for s in (-1, 1) for y in (-.13, .25) for zz in (.0, .13)], .011, STEEL, 'steel')
        # shield plates in front
        for s in (-1, 1):
            with m.at((s * .175, -.215, .06), rz(s * 24)): m.plate([(-.115, -.16), (.10, -.13), (.125, .05), (.09, .19), (-.03, .23), (-.115, .20)] if s > 0 else [(.115, -.16), (.115, .20), (.03, .23), (-.09, .19), (-.125, .05), (-.10, -.13)], .024, 'gold', 'steel', rep=.9, bev=.12, col=BRASS * .9); rivets(m, [(s * .08, -.016, zz) for zz in (-.09, .03, .14)], .012, STEEL, 'steel')
        with m.at((-.085, -.235, .235), rx(90)): m.lathe([(-.03, .030), (.05, .046), (.075, .050), (.078, .038)], 'gold', 10, (2, 1), (True, False), col=BRASS); m.fan([(.040 * cos(a), .040 * sin(a), .070) for a in np.linspace(0, 2 * pi, 11)[:-1]], 'dot-warm')
        with m.at((0, .29, .07), rx(-90)): m.lathe([(0, .085), (.03, .080), (.05, .050), (.10, .026), (.13, .026)], 'copper', 10, (2, 1), (False, True))
    o.append((m, 1500)); b = Form('barrel', R.rigid('barrel'), 30)
    with b.at((0, -.10, 1.10), rx(90)), b.metal():
        b.lathe([(0, .062), (.10, .070), (.12, .070), (.14, .056), (.52, .050), (.54, .066), (.60, .080), (.655, .084), (.66, .058), (.60, .044)], 'steel', 12, (2, 4), col=STEEL); b.fan([(.046 * cos(a), .046 * sin(a), .605) for a in np.linspace(0, 2 * pi, 13)[:-1]], 'void')
        for zz in (.20, .29, .38, .47): hoop(b, zz, .056, .034)
        hoop(b, .63, .080, .035); b.tube([(.075, 0, .08), (.085, 0, .20), (.085, 0, .42), (.055, 0, .50)], .014, 'copper', 6, (.4, 3), soft=8); b.tube([(-.075, 0, .08), (-.085, 0, .20), (-.085, 0, .42), (-.055, 0, .50)], .014, 'copper', 6, (.4, 3), soft=8)
    o.append((b, 760)); d = Form('drum', R.rigid('ring'), 30)
    with d.at((0, .06, 1.04 + .215)), d.metal():
        d.lathe([(-.005, .05), (0, .155), (.014, .170), (.070, .170), (.084, .155), (.090, .06), (.115, .045), (.125, 0)], 'steel', 14, (3, 1.5), (True, False), col=STEEL * .8); hoop(d, .042, .168, .022, n=14)
        for k in range(8): a = k * pi / 4; d.ball((.112 * cos(a), .112 * sin(a), .088), (.024, .024, .020), 'copper', 6, 4)
    o.append((d, 420)); k = Form('key', R.rigid('crank'), 30)
    with k.metal():   # turns round y through the pivot, so it sits on that line
        k.tube([(0, .36, 1.04), (0, .48, 1.04)], .020, 'steel', 7, (.5, 1), col=STEEL)
        for s in (-1, 1): k.ring((s * .070, .47, 1.04), .052, .016, 'gold', 12, 5, (2, .3), (0, 1, 0))
    o.append((k, 260)); return o
# ================================================================ the great gun
def cannon_foot(S):
    m = Form('foot', S.R.rigid('hips'), 30); w = ink('wood', '#7c4f2c')
    for s in (-1, 1):
        with m.at((s * .56, .0, .46), rz(90)):
            m.tube([(.385 * cos(a), 0, .385 * sin(a)) for a in np.linspace(0, 2 * pi, 21)], [(.052, .046)] * 21, 'wood', 6, (.6, 8), (False, False), up=(0, 1, 0), col=w * 1.15)
            with m.metal(): m.tube([(.440 * cos(a), 0, .440 * sin(a)) for a in np.linspace(0, 2 * pi, 21)], [(.016, .054)] * 21, 'steel', 6, (.5, 8), (False, False), up=(0, 1, 0), sq=4, col=IRON); m.ball((0, 0, 0), (.095, .085, .095), 'gold', 10, 6, col=BRASS); m.ball((0, -s * .08, 0), (.045, .05, .045), 'steel', 8, 5, col=IRON)
            for k in range(8): a = k * pi / 4 + .2; m.tube([(.07 * cos(a), 0, .07 * sin(a)), (.37 * cos(a), 0, .37 * sin(a))], [(.030, .026), (.024, .022)], 'wood', 6, (.5, 1.5), col=w, up=(0, 1, 0))
    with m.metal(): m.tube([(-.60, 0, .46), (.60, 0, .46)], .045, 'steel', 8, (1, 4), col=IRON)
    for s in (-1, 1): m.tube([(s * .20, -.30, .58), (s * .22, .15, .60), (s * .20, .62, .36), (s * .14, 1.02, .07)], [(.050, .085), (.055, .10), (.050, .085), (.045, .065)], 'wood', 6, (1, 5), soft=10, sq=5, col=w, up=(1, 0, 0))
    with m.metal():
        for y, z, x in ((-.22, .59, .30), (.34, .52, .30), (.80, .22, .24)): m.box((x * 2, .060, .16), 'gold', (0, y, z), bevel=.3, rep=(2, .3), col=BRASS); rivets(m, [(s * (x - .02), y - .034, z + q) for s in (-1, 1) for q in (-.04, .04)], .014, STEEL, 'steel')
        m.box((.34, .05, .10), 'steel', (0, 1.03, .06), bevel=.3, col=IRON); m.lathe([(.62, .10), (.64, .285), (.72, .30), (.76, .285), (.79, .16), (.86, .15), (.90, .12)], 'steel', 16, (4, 1), (False, True), col=IRON); hoop(m, .70, .292, .05, n=16); rivets(m, [(.305 * cos(a), .305 * sin(a), .70) for a in np.linspace(0, 2 * pi, 13)[:-1]], .016, STEEL, 'steel')
        for s in (-1, 1): m.tube([(s * .42, -.32, .30), (s * .48, -.55, .0)], .030, 'steel', 6, (.5, 1), col=IRON); m.box((.16, .14, .03), 'steel', (s * .49, -.56, .015), bevel=.3, col=IRON)
    return [(m, 2900)]
def cannon(S):
    R = S.R; z = 1.12; m = Form('body', R.rigid('head'), 30); o = []; T = rx(-27)
    with m.metal():
        m.lathe([(.86, .16), (.90, .20), (.94, .20), (.96, .12)], 'gold', 14, (3, .4), (True, True), col=BRASS)
        for s in (-1, 1): m.box((.055, .36, .44), 'gold', (s * .285, .02, 1.08), (1, .6), .3, (.6, .9), col=BRASS); m.ball((s * .325, .0, 1.16), (.045, .085, .085), 'steel', 10, 6, col=STEEL); rivets(m, [(s * .318, y, zz) for y, zz in ((-.13, .92), (.17, .92), (-.07, 1.24), (.11, 1.24))], .016, STEEL, 'steel')
    o.append((m, 620)); b = Form('barrel', R.rigid('barrel'), 30)
    with b.at((0, 0, z + .04), T @ rx(90)), b.metal():
        b.lathe([(-.66, 0), (-.655, .055), (-.62, .070), (-.585, .055), (-.56, .080), (-.52, .190), (-.44, .250), (-.20, .262), (.10, .245), (.40, .215), (.85, .190), (.92, .200), (1.00, .245), (1.08, .262), (1.13, .255), (1.14, .17), (1.02, .150)], 'bronze', 18, (3, 6), col=lin('#e6b072') * 1.05)
        b.fan([(.155 * cos(a), .155 * sin(a), 1.03) for a in np.linspace(0, 2 * pi, 19)[:-1]], 'void')
        for zz, r, h in ((-.40, .256, .07), (-.02, .254, .055), (.42, .216, .055), (.84, .192, .05)): hoop(b, zz, r, h, 'steel', IRON, 18)
        rivets(b, [(.276 * cos(a), .276 * sin(a), -.40) for a in np.linspace(0, 2 * pi, 15)[:-1]], .017)
        for k in range(5):   # the fire in the breech, seen through slots
            a = math.radians(-90 + 34 * (k - 2) + 180); e = V(cos(a), sin(a), 0); b.ribbon([e * .262 + V(0, 0, -.33), e * .268 + V(0, 0, -.21), e * .266 + V(0, 0, -.09)], .036, .006, 'glow', e, col=lin('#ff8a2a'))
        for s in (-1, 1): b.tube([(s * .20, .17, -.30), (s * .25, .18, -.10), (s * .235, .15, .30), (s * .18, .12, .62)], .026, 'copper', 7, (.5, 4), soft=10)
        with b.at((0, .22, -.30), rx(-90)): b.lathe([(0, .07), (.10, .060), (.20, .055), (.22, .085), (.26, .080), (.262, .050)], 'copper', 10, (2, 1)); b.fan([(.052 * cos(a), .052 * sin(a), .235) for a in np.linspace(0, 2 * pi, 11)[:-1]], 'void')
    o.append((b, 1900)); k = Form('key', R.rigid('crank'), 30)
    with k.metal(): k.ring((0, .46, z), .150, .020, 'steel', 14, 5, (3, .3), (0, 1, 0)); [k.tube([(0, .46, z), (.15 * cos(a), .46, z + .15 * sin(a))], .012, 'gold', 5, (.4, .6), col=BRASS) for a in (0, 2.094, 4.189)]; k.tube([(0, .30, z), (0, .47, z)], .024, 'steel', 7, (.5, .6), col=IRON)
    o.append((k, 300)); return o
# ================================================================ the storm coil
def coil(S):
    R = S.R; f = Form('foot', R.rigid('hips'), 30); o = []; w = ink('wood', '#74492a')
    for k in range(4): a = math.radians(45 + 90 * k); e = V(cos(a), sin(a), 0); leg3(f, e * .15 + V(0, 0, .46), e * .44, .038, w)
    with f.metal():
        f.lathe([(.34, 0), (.345, .16), (.38, .215), (.50, .235), (.56, .225), (.60, .15), (.605, 0)], 'copper', 14, (4, 2)); hoop(f, .44, .228, .05, n=14); rivets(f, [(.246 * cos(a), .246 * sin(a), .44) for a in np.linspace(0, 2 * pi, 11)[:-1]], .014, STEEL, 'steel')
        with f.at((0, -.215, .50), rx(68)): f.lathe([(0, .070), (.030, .066), (.036, .052)], 'gold', 12, (2, .3), col=BRASS); f.fan([(.053 * cos(a), .053 * sin(a), .032) for a in np.linspace(0, 2 * pi, 13)[:-1]], 'dot-blue')
    o.append((f, 1500)); m = Form('body', R.rigid('head'), 30); m.lathe([(.58, .085), (1.36, .060), (1.38, 0)], 'bone', 10, (2, 3), col=ink('bone', '#e9e2d2'))
    with m.metal():
        n = 92; m.tube([((.168 - .068 * i / n) * cos(i * pi / 6), (.168 - .068 * i / n) * sin(i * pi / 6), .62 + .66 * i / n) for i in range(n)], .0225, 'copper', 5, (.4, 26))
        m.lathe([(1.30, .07), (1.32, .150), (1.345, .165), (1.37, .150), (1.385, .06)], 'gold', 14, (3, .6), col=BRASS)
        for k in range(3): a = math.radians(90 + 120 * k); e = V(cos(a), sin(a), 0); m.tube([e * .13 + V(0, 0, 1.34), e * .255 + V(0, 0, 1.43), e * .265 + V(0, 0, 1.58), e * .175 + V(0, 0, 1.70)], [.020, .019, .015, .005], 'steel', 6, (.5, 2), soft=9, col=STEEL)
    o.append((m, 1350)); b = Form('ball', R.rigid('barrel'), 40); b.ball((0, 0, 1.53), (.128, .128, .128), 'dot-blue', 14, 9, (1, 1)); o.append((b, 240)); g = Form('ring', R.rigid('ring'), 30)
    with g.metal():
        g.ring((0, 0, 1.00), .262, .017, 'gold', 20, 5, (4, .3))
        for k in range(3): a = math.radians(120 * k); e = V(cos(a), sin(a), 0); g.ball(e * .262 + V(0, 0, 1.00), (.044, .044, .044), 'steel', 8, 6, col=STEEL); g.ball(e * .262 + V(0, 0, 1.00) + e * .032, (.020, .020, .020), 'glow', 6, 4, col=lin('#7fc4ff'))
    o.append((g, 420)); return o
# ================================================================ the brass golem
def brass_golem(S):
    """A boiler that learned to walk: furnace in the chest, two lamps for eyes, a chimney on each shoulder."""
    R, J, W, B = S.R, S.J, S.W, S.B; bc = BRASS * .95; ir = IRON; o = []; t = Form('torso', R.rigid('chest'), 30); w = J['sh'][0]
    with t.at((0, .0, 0)), t.metal():
        t.lathe([(1.12, .18, .15), (1.15, .235, .195), (1.24, .285, .235), (1.38, .315, .255), (1.52, .300, .240), (1.60, .235, .190), (1.645, .140, .120), (1.66, .09, .08)], 'gold', 18, (5, 3), (True, True), col=bc)
        for z, a, b in ((1.19, .262, .215), (1.505, .306, .246)): t.lathe([(z - .024, a, b), (z - .020, a + .020, b + .020), (z + .020, a + .020, b + .020), (z + .024, a, b)], 'steel', 18, (5, .3), col=ir); rivets(t, [((a + .026) * cos(q), (b + .026) * sin(q), z) for q in np.linspace(0, 2 * pi, 17)[:-1]], .014)
        # the furnace door: a round iron mouth with bars, fire behind
        with t.at((0, -.235, 1.345), rx(90)): t.lathe([(-.02, .150), (.035, .148), (.048, .130), (.046, .108), (.020, .104)], 'steel', 18, (4, .6), col=STEEL * .7); t.fan([(.106 * cos(a), .106 * sin(a), .022) for a in np.linspace(0, 2 * pi, 19)[:-1]], 'flame'); [t.tube([(x, -.105 * math.sqrt(1 - (x / .108) ** 2), .040), (x, .105 * math.sqrt(1 - (x / .108) ** 2), .040)], .0105, 'steel', 5, (.3, 1), col=ir) for x in (-.06, -.02, .02, .06)]; rivets(t, [(.138 * cos(a), .138 * sin(a), .046) for a in np.linspace(0, 2 * pi, 11)[:-1]], .012)
        for s in (-1, 1):
            with t.at((s * .145, .205, 1.50), rx(-10) @ ry(s * 8)): t.lathe([(0, .068), (.30, .060), (.31, .082), (.36, .086), (.37, .060), (.33, .050)], 'copper', 12, (2, 2)); t.fan([(.056 * cos(a), .056 * sin(a), .335) for a in np.linspace(0, 2 * pi, 13)[:-1]], 'void'); hoop(t, .12, .066, .035)
            t.tube([(s * .10, .24, 1.20), (s * .23, .26, 1.24), (s * .27, .22, 1.40), (s * .20, .22, 1.52)], .030, 'copper', 8, (.6, 4), soft=12); t.ball((s * (w - .01), .0, J['sh'][2] + .01), (.125, .125, .125), 'steel', 12, 8, (2, 1), col=ir)
        with t.at((.185, -.190, 1.44), rz(42) @ rx(90)): t.lathe([(0, .050), (.020, .048), (.024, .038)], 'copper', 12, (2, .3)); t.fan([(.039 * cos(a), .039 * sin(a), .021) for a in np.linspace(0, 2 * pi, 13)[:-1]], 'pages'); t.ribbon([(0, 0, .024), (.016, .020, .024)], .007, .002, 'void', (0, 0, 1))
    o.append((t, 2300)); h = Form('helm', R.rigid('head'), 30); c0 = J['head'] + V(0, -.02, .07)
    with h.at(c0, rx(6), 1.12), h.metal():
        h.lathe([(-.115, .100, .105), (-.10, .122, .128), (.02, .128, .134), (.08, .115, .120), (.125, .070, .074), (.14, 0, 0)], 'gold', 14, (4, 1.6), (True, False), col=bc); h.lathe([(-.018, .130, .136), (-.014, .142, .150), (.012, .142, .150), (.016, .130, .136)], 'steel', 14, (4, .2), col=ir)
        for s in (-1, 1):
            with h.at((s * .056, -.118, .028), rz(s * 14) @ rx(90)): h.lathe([(-.02, .050), (.030, .050), (.040, .044), (.036, .034)], 'steel', 12, (2, .5), col=STEEL * .8); h.fan([(.038 * cos(a), .038 * sin(a), .034) for a in np.linspace(0, 2 * pi, 13)[:-1]], 'glow', col=lin('#ffb040'))
        with h.at((0, -.135, -.072)): h.box((.115, .060, .062), 'steel', bevel=.3, col=ir); [h.box((.012, .010, .046), 'void', (x, -.030, 0)) for x in (-.036, -.012, .012, .036)]
        h.tube([(0, .03, .12), (0, .035, .205)], [.030, .024], 'copper', 8, (1, 1)); h.ball((0, .035, .215), (.034, .034, .026), 'gold', 8, 5, col=bc)
    h.meta['keep'] = lambda p: 1 + 3 * (p[:, 1] < c0[1] - .10); o.append((h, 900)); nk = Form('neck', R.rigid('neck'))
    with nk.metal(): [nk.ring((0, .03 - .018 * i, 1.585 + .032 * i), .080 - .004 * i, .019, 'copper', 12, 4, (2, .3)) for i in range(4)]
    o.append((nk, 190)); p = Form('hips', R.rigid('hips'), 30)
    with p.metal():
        p.lathe([(.90, .10, .09), (.93, .195, .155), (1.00, .225, .175), (1.06, .190, .150), (1.10, .13, .11)], 'steel', 14, (4, 1), (True, True), col=ir); p.lathe([(.985, .225, .175), (.988, .240, .190), (1.022, .240, .190), (1.025, .222, .172)], 'gold', 14, (4, .2), col=bc)
        with p.at((0, -.190, .985)): gear(p, .085, .030, 9)
        with p.at((.115, -.165, .955), rz(30)): gear(p, .055, .026, 7, 'copper', None)
    o.append((p, 800)); sp = Form('spine', R.rigid('spine'), 30)
    with sp.metal(): [sp.ring((0, .01, 1.075 + .032 * i), .135 - .004 * (i % 2), .021, 'copper', 14, 4, (3, .3)) for i in range(4)]
    o.append((sp, 260)); a = Form('arms', None, 30); sh, el, wr, hp_, kn, an = (J[k] for k in ('sh', 'el', 'wr', 'hip', 'kn', 'an')); u = norm(el - sh); f = norm(wr - el); X = V(1, 0, 0)
    with a.both(R.SWAP), a.metal():
        with a.on(R.rigid('armL')):
            with a.at(sh + V(.035, 0, .030), ry(38)): a.lathe([(-.06, .195), (-.03, .205), (.05, .180), (.105, .115), (.122, .050), (.126, .046)], 'gold', 14, (1, .3), (True, True), col=bc); a.lathe([(.118, .060), (.132, .056), (.150, .030), (.156, 0)], 'steel', 10, (1, .2), (False, False), col=ir); a.lathe([(-.065, .196), (-.060, .214), (-.030, .214), (-.026, .200)], 'steel', 14, (4, .3), col=ir); rivets(a, [(.216 * cos(q), .216 * sin(q), -.045) for q in np.linspace(0, 2 * pi, 13)[:-1]], .014)
            a.tube([sh + u * .08, el - u * .02], [.058, .052], 'steel', 10, (1.5, 2), col=STEEL * .85); a.tube([sh + u * .10 + V(.0, .07, 0), el + V(0, .065, 0) - u * .03], .024, 'copper', 7, (.5, 2)); a.ball(el, (.088, .088, .088), 'gold', 10, 7, (2, 1), col=bc)
        with a.on(R.rigid('foreL')):
            a.tube([el + f * .06, el + f * .10, el + (wr - el) * .55, wr - f * .07, wr - f * .03], [.080, .112, .126, .130, .100], 'gold', 12, (3, 2), col=bc)
            for q in (.24, .82): c = el + (wr - el) * q; a.tube([c - f * .022, c + f * .022], .138 if q > .5 else .124, 'steel', 12, (3, .3), col=ir); B_ = aim(f); rivets(a, [c + B_ @ V((.142 if q > .5 else .128) * cos(k), (.142 if q > .5 else .128) * sin(k), 0) for k in np.linspace(0, 2 * pi, 9)[:-1]], .013)
            a.tube([el + f * .10 + V(.10, .05, 0), el + (wr - el) * .5 + V(.155, .05, 0), wr - f * .08 + V(.13, .03, 0)], .020, 'copper', 6, (.5, 3), soft=8)
        H = B.hp
        with a.on(R.rigid('handL')): a.ball(H(.045, 0, .008), (.110, .110, .120), 'steel', 10, 7, (2, 1), col=ir); a.tube([H(.0, .05, .02), H(.040, .082, .042), H(.090, .070, .070)], [.042, .040, .034], 'gold', 7, (.5, .6), col=bc)
        with a.on(R.rigid('gripL')):
            for a0 in (.060, .020, -.020, -.060): a.tube([H(.075, a0, -.012), H(.126, a0 * 1.06, .010), H(.124, a0 * 1.04, .054), H(.080, a0 * .95, .074)], [(.030, .034), (.036, .042), (.034, .036), (.026, .028)], 'gold', 7, (.5, .9), col=bc * (1.05 if a0 in (.060, -.020) else .9), up=B.A_)
    o.append((a, 2600)); l = Form('legs', None, 30)
    with l.both(R.SWAP), l.metal():
        q = norm(kn - hp_); g_ = norm(an - kn)
        with l.on(R.rigid('thighL')): l.ball(hp_ + V(.02, 0, .0), (.105, .105, .105), 'steel', 10, 7, (2, 1), col=ir); l.tube([hp_ + q * .08, kn - q * .04], [.070, .060], 'steel', 10, (1.5, 2), col=STEEL * .85); l.tube([hp_ + q * .06, hp_ + q * .10, kn - q * .16, kn - q * .12], [.090, .120, .105, .080], 'gold', 12, (3, 1.5), col=bc)
        with l.on(R.rigid('shinL')):
            l.ball(kn, (.095, .095, .095), 'copper', 10, 7, (2, 1)); l.ball(kn + V(0, -.07, .01), (.070, .045, .075), 'gold', 10, 6, col=bc); l.tube([kn + g_ * .07, kn + g_ * .11, an - g_ * .12, an - g_ * .03], [.080, .112, .135, .128], 'gold', 12, (3, 2), col=bc)
            for k in (.34, .80): c = kn + (an - kn) * k; r_ = .122 if k < .5 else .140; l.tube([c - g_ * .020, c + g_ * .020], r_, 'steel', 12, (3, .3), col=ir)
            l.tube([kn + V(0, .10, -.04), an + V(0, .13, .10)], .024, 'copper', 6, (.5, 2))
        with l.on(R.rigid('footL')): l.box((.24, .30, .11), 'steel', an + V(0, -.02, -.050), (.72, .8), .3, (1, .5), col=ir); l.box((.255, .05, .05), 'gold', an + V(0, -.10, -.06), bevel=.3, rep=(1, .2), col=bc)
        with l.on(R.rigid('toeL')): [l.box((.072, .13, .080), 'gold', (an[0] + x, -.215, .045), (.9, .6), .3, (.5, .4), col=bc) for x in (-.082, 0, .082)]
    o.append((l, 2100)); return o
