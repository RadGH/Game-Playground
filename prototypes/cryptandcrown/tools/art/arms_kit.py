"""Weapons and things held in the hand. Each is built standing up along +Z with the fist at the origin, front to -Y; `held` lays it into the hand."""
import math
import numpy as np
from hk_math import V, norm, rx, ry, rz, aim
from form import Form, lin, smooth, spline, table, lay
import champion as R
from body import ink
from wear import gem, grad
J = R.J
class held:
    """with held(m, 'R'): ... built along +Z, it ends up in the right fist pointing forward (that is how the clips turn it)."""
    def __init__(s, m, side, up=0): s.m, s.side, s.up = m, side, up
    def __enter__(s): g = R.sd('grip', -1 if s.side == 'R' else 1); s.a = s.m.on(R.rigid('weapon' + s.side)); s.b = s.m.at(g, rx(90) @ rx(s.up)); s.a.__enter__(); s.b.__enter__()
    def __exit__(s, *e): s.b.__exit__(*e); s.a.__exit__(*e)
UP = -45                                                              # held(m, 'L', UP): things that should stand upright on the left fist (orbs, books, skulls)
def grip(m, z0, z1, r=.019, mat='strap', col=None, n=8):
    """Leather wound round a handle."""
    k = max(3, int((z1 - z0) / .022)); m.lathe([(z0 + (z1 - z0) * i / k, r * (1 + (.10 if i % 2 else 0))) for i in range(k + 1)], 'leather' if mat == 'strap' else mat, n, (1, 1), caps=(True, True), col=ink('leather', '#5a3524') if col is None else col)
def pole(m, z0, z1, r=.019, mat='wood', col=None, n=8, knots=0, rep=(1, 4), bend=0.):
    zs = np.linspace(z0, z1, 12 if (knots or bend) else 4); m.tube([(bend * math.sin((z - z0) * 5.2) + .003 * math.sin(z * 17) * bool(knots), bend * .6 * math.cos(z * 4.1) * bool(bend), z) for z in zs], [r * (1 + (knots * .25 * abs(math.sin(z * 11 + 1)) ** 6)) for z in zs], mat, n, rep, col=ink(mat, '#6b4a30') if col is None else col, up=(0, 1, 0))
def collarring(m, z, r, h=.02, mat='gold', col=None, n=10):
    with m.metal(): m.lathe([(z - h / 2, r * .9), (z - h / 2, r * 1.15), (z - h * .2, r * 1.25), (z + h * .2, r * 1.25), (z + h / 2, r * 1.15), (z + h / 2, r * .9)], mat, n, (1, .3), col=col)
def horn(m, pts, r0, r1, mat, col=None, n=7, soft=8, rep=(1, 1), flat=1., up=(0, 1, 0)): m.tube(pts, [(r0 + (r1 - r0) * i / (len(pts) - 1), (r0 + (r1 - r0) * i / (len(pts) - 1)) * flat) for i in range(len(pts))], mat, n, rep, soft=soft, caps=(True, r1 > .002), col=col, up=up)
def shard(m, r, h, mat='crystal', col='#58c8ff', n=6, low=.35, ph=0.):
    """A cut crystal."""
    with m.edge(15): m.lathe([(-h * low, 0), (-h * low * .45, r * .78), (0, r), (h * .45, r * .80), (h * (1 - low), 0)], mat, n, (1, 1), col=lin(col))
def skull(m, k=1., eyes=None, jaw=True, col=None, crack=True):
    """A human skull, 2k x .11 m wide, looking to -Y, centred on the brain case."""
    c = ink('bone', '#e6d9b8') if col is None else col; s_ = .11 * k; n = 14; zs = [-.46, -.36, -.22, -.05, .14, .34, .52, .64, .70]; W = [.22, .34, .40, .47, .50, .48, .38, .22, 0]; F = [.44, .50, .50, .47, .48, .47, .36, .20, 0]; Bk = [.10, .22, .42, .56, .62, .60, .48, .27, 0]; a = 2 * np.pi * np.arange(n) / n; G = np.zeros((9, n, 3))
    for i in range(9):
        sn, cs = np.sin(a), np.cos(a); x = sn * W[i]; y = np.where(cs > 0, -cs * F[i], -cs * Bk[i]); z = np.full(n, zs[i])
        for sd in (-1, 1): d = np.exp(-((x - sd * .19) / .125) ** 2 - ((z - .02) / .15) ** 2) * (cs > 0); y = y + .26 * d
        y = y + .15 * np.exp(-(x / .07) ** 2 - ((z + .21) / .09) ** 2) * (cs > 0) - .05 * np.exp(-((z - .19) / .07) ** 2) * (cs > .3); G[i] = np.stack([x, y, z], 1)
    with m.at((0, 0, 0), None, s_ * 2):
        m.grid(G, 'bone', np.linspace(0, 2, n + 1), np.linspace(0, 1, 9), close=True, col=c); m.fan(G[0][::-1], 'bone', col=c * .6)
        for sd in (-1, 1): m.ball((sd * .185, -.30, .02), (.125, .09, .125), 'void' if eyes is None else 'glow', 8, 5, col=np.ones(3) if eyes is None else lin(eyes)); m.tube([(sd * .28, -.36, -.13), (sd * .38, -.20, -.10), (sd * .43, .02, -.06)], [.05, .05, .03], 'bone', 5, (.3, .5), col=c)
        m.ball((0, -.415, -.19), (.045, .05, .075), 'void', 5, 4)
        for x in (-.16, -.08, 0, .08, .16): m.box((.072, .06, .12), 'bone', (x, -.435 + .5 * x * x, -.47), (.9, .9), rep=(.3, .3), col=c * 1.1)
        if jaw: m.tube([(-.33, .02, -.30), (-.28, -.18, -.54), (-.13, -.40, -.63), (.13, -.40, -.63), (.28, -.18, -.54), (.33, .02, -.30)], [(.05, .03), (.08, .04), (.09, .05), (.09, .05), (.08, .04), (.05, .03)], 'bone', 6, (.5, 1), soft=8, col=c * .94, up=(0, 1, 0)); [m.box((.065, .05, .09), 'bone', (x, -.425 + .5 * x * x, -.56), rep=(.3, .3), col=c * 1.05) for x in (-.15, -.075, 0, .075, .15)]
def blade(m, z0, L, w=.05, t=.012, mat='steel', col=None, edge=None, tip=.16, curve=0., waist=0., wide=0., n=9, fuller=True, serr=0.):
    """A two-edged blade with a middle ridge: z0 = where it starts, L = length, curve bends it to +X."""
    c = np.ones(3) if col is None else col; e = c * 1.1 if edge is None else edge; zs = np.r_[np.linspace(0, 1 - tip, n), 1 - tip * .45, 1]; G = []
    for i, s in enumerate(zs):
        k = 1 if s <= 1 - tip else ((1 - s) / tip) ** .72; h = w / 2 * (1 - waist * math.sin(math.pi * min(1, s * 1.3)) + wide * s ** 2) * k * (1 + serr * (i % 2)); x0 = curve * s * s; z = z0 + L * s; d = norm(V(2 * curve * s, 0, L)); nx = V(d[2], 0, -d[0]); p = V(x0, 0, z); tt = t / 2 * max(.15, k ** .6); G.append([p - nx * h, p - nx * h * .42 + V(0, -tt * .8, 0), p + V(0, -tt * (.55 if fuller else 1.1), 0), p + nx * h * .42 + V(0, -tt * .8, 0), p + nx * h, p + nx * h * .42 + V(0, tt * .8, 0), p + V(0, tt * (.55 if fuller else 1.1), 0), p - nx * h * .42 + V(0, tt * .8, 0)])
    G = np.array(G); C = np.array([[e, c * .92, c * .74, c * .92, e, c * .92, c * .74, c * .92]] * len(G))
    with m.metal(), m.edge(22): m.grid(G, mat, np.array([0, .1, .2, .3, .4, .3, .2, .1, 0]), zs * max(1, round(L * 2)) * .999, close=True, col=C)
    return G
