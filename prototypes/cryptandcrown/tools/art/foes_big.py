"""The big ones: the Gravedigger, the necromancer's Bone Golem and the Bell Warden."""
import math
import numpy as np
import foes_shop
from hk_math import V, norm, rx, ry, rz, aim
from form import Form, lin, smooth, spline, table, lay
from foes_atlas import FACES
import foes_bones as BO, foes_people as PE
from foes_bones import ink, bone

def lantern(m, k=1., glass='dot-warm', frame='rust', col=None):
    """A lantern hanging from its ring at the origin."""
    c = np.ones(3) * .8 if col is None else col
    with m.at((0, 0, 0), None, k), m.metal():
        m.ring((0, 0, -.022), .024, .006, frame, 8, 4, rep=(1, .2), axis=(0, 1, 0)); m.lathe([(-.105, .066), (-.085, .060), (-.060, .026), (-.042, .014), (-.040, 0)], frame, 6, (2, 1), col=c); m.lathe([(-.270, 0), (-.269, .058), (-.250, .066), (-.238, .056)], frame, 6, (2, 1), col=c)
        for i in range(6): a = i * math.pi / 3 - math.pi / 2; e = V(math.cos(a), math.sin(a), 0) * .054; m.tube([e + V(0, 0, -.245), e + V(0, 0, -.10)], .0065, frame, 4, (.2, 1), col=c, caps=(False, False))
        m.lathe([(-.242, .040), (-.20, .046), (-.14, .046), (-.102, .038)], glass, 8, (2, 1), caps=(True, True))
# ================================================================ the Gravedigger
def brute(S):
    """Huge and slow: leather apron, a small coffin on the back, a lantern on the belt, a shovel made for him."""
    W, R, B, J = S.W, S.R, S.B, S.J; b = 'big'; lc = ink('worn', '#6a4630'); o = [PE.head(S, 'brute', b, 1000), PE.hands(S, None, b, 460, 'worn', '#4d3626', .004), PE.bare_arms(S, 'brute', b, .2, tris=150)]
    o += PE.shirt(S, b, 'rags', '#6e6450', .016, sleeves=(0, .42), rag=.10, soff=(.020, .026), tris=(330, 200), n=20, rep=(5, 3)) + [PE.skirt(S, b, 'rags', '#6e6450', .50, (.345, .305), k=8, amp=.10, rag=.10, tris=380, off=.020, na=26, nt=5)]
    m = Form('apron', R.skirt); T = W.on_skirt(b, .046, 1.16, .36, (.375, .335), (0, 0), 5, .04); F = lambda a, t: T((np.asarray(a) - .5) * (.40 + .06 * np.asarray(t)) + 1., t); W.cloth(m, lambda a, t: F(a, t), 'worn', 10, 6, W.grad(lc, lc * .78, 7), lining=('worn', lc * .4), rep=(2, 2), lrows=2); [W.line(m, F, [(x, t) for t in np.linspace(0, 1, 7)], .030, 'strap', ink('strap', '#3a2619'), lift=.003) for x in (.02, .98)]
    bib = W.on_trunk(b, .040, 1.10, 1.47, -38, 38); G = lambda a, t: bib(.5 + (np.asarray(a) - .5) * (.62 + .38 * np.asarray(t)), t)
    with m.on(R.torso):
        W.cloth(m, G, 'worn', 8, 5, lc, lining=('worn', lc * .4), rep=(2, 1), lrows=2); W.line(m, G, [(x, .03) for x in np.linspace(0, 1, 7)], .034, 'strap', ink('strap', '#3a2619'), lift=.003)
        for s in (-1, 1): m.ribbon([G(np.array([.5 + s * .44]), np.array([.05]))[0], V(s * .175, -.110, 1.535), V(s * .195, .02, 1.585), V(s * .17, .20, 1.50), V(s * .10, .25, 1.30), V(s * .02, .22, 1.14)], .044, .006, 'strap', [V(0, -1, .2), V(0, -.7, .7), V(0, 0, 1), V(0, .8, .6), V(0, 1, 0), V(0, 1, 0)], soft=12, col=ink('strap', '#3a2619'), caps=False); W.button(m, G, .5 + s * .44, .09, .020, 'copper')
    o.append((m, 560)); o.append(PE.belt(S, b, '#3a2619', 1.10, .075, .060, 'copper', tris=170, bw=.10))
    # cowl of sacking round the neck, the coffin, the rope that holds it
    c = Form('cowl', R.mantle); sc = ink('rags', '#4f4a3c')
    with c.at((0, -.03, -.012), None, (1.44, 1.40, 1.)): W.shouldercape(c, -178, 178, .82, 'rags', sc, ('rags', sc * .4), na=20, nt=4, off=.030, k=8, amp=.08, rag=W.ragged(8, 20, .06), rep=(4, 1)); W.collar(c, 'm', .05, .050, .05, 'rags', sc * .9, sc * .4, n=12, z0=1.545)
    c.w = list(R.mantle(np.array(c.v))); o.append((c, 380)); f = Form('coffin', R.rigid('chest')); wd = ink('wood', '#5e4630')
    with f.at((.02, .345, 1.335), rx(5) @ ry(16)):
        out = [(-.10, -.46), (.10, -.46), (.215, .20), (.115, .42), (-.115, .42), (-.215, .20)]
        for y, d, k, c_ in ((.0, .150, 1., 1.), (.088, .034, 1.10, 1.22)):
            with f.at((0, y, 0)): f.plate([(x * k, z * (1 + (k - 1) * .5)) for x, z in out], d, 'wood', bev=.05, col=wd * c_, rep=1.)
        with f.metal(): f.box((.032, .018, .30), 'rust', (0, .112, .06), bevel=.2); f.box((.17, .018, .032), 'rust', (0, .112, .12), bevel=.2); [f.ball((x * .93, .108, z * .93), .012, 'rust', 5, 3) for x, z in out]
    rp = ink('leather', '#9a8458')
    for z in (-.20, .20): f.tube([V(-.20, .27, 1.335 + z), V(-.24, .44, 1.325 + z), V(0, .475, 1.33 + z), V(.27, .44, 1.345 + z), V(.24, .27, 1.345 + z)], .016, 'leather', 5, (.4, 5), col=rp, soft=9, caps=(False, False))
    o.append((f, 360)); l = Form('lantern', R.skirt)
    with l.at((.345, -.145, 1.075), rx(4) @ ry(-8)): lantern(l, 1.25)
    l.w = [np.array([R.B['hips'], R.B['skirtL'], .5])] * len(l.v); o.append((l, 300))
    # legs and boots
    t = Form('trousers', R.leg); tc = ink('rags', '#4a4238')
    with t.both(R.SWAP): B.legtube(t, b, np.linspace(.99, .30, 7), .008, 'rags', 9, (2, 3), col=tc, wave=lambda i, a: 1 + .05 * np.sin(a * 3 + i * 1.7))
    k = Form('boots', R.leg); bc = ink('leather', '#3c2c20')
    with k.both(R.SWAP):
        with k.at((.190 - .125 * 1.42, 0, 0), None, (1.42, 1.25, 1.35)): B.foot(k, [(z + .010, h + .010, t_ - .008, w + .006) for z, h, t_, w in B.FOOT], 'leather', 12, (2, 1), col=bc); B.foot(k, [(0, .086, -.216, .066), (.018, .090, -.222, .070), (.022, .08, -.21, .060)], 'worn', 12, (2, .3), col=ink('worn', '#241a14'))
        zs = np.array([.13, .18, .25, .33, .41, .42]); G_ = B.legtube(k, b, zs, [.018, .016, .016, .022, .032, .018], 'leather', 10, (2, 2), col=bc, wave=lambda i, a: 1 + .05 * np.sin(a * 2 + i * 2)); B.legtube(k, b, [.345, .35, .385, .39], [.018, .040, .040, .02], 'strap', 10, (.3, 1), col=ink('strap', '#2c1e15'))
    o += [(t, 150), (k, 320)]; h = Form('hair', R.rigid('head')); hc = ink('hair', '#3d382e')
    with B.headspace(h): S.H.beard(h, FACES['brute'], lambda a: .10 + .16 * smooth(a, 20, 62) + .10 * smooth(a, 70, 95), lambda a, q: .016 * (1 - .8 * q ** 2), hc, 3, 14, 96); PE.wisps('#45402f', 11, 6, .48, .10, w=.038)(h, FACES['brute'], S.H, S.O)
    o.append((h, 330)); return o + [(shovel(S), 330)]
def shovel(S):
    K = S.K; m = Form('shovel')
    with K.held(m, 'R'):
        K.pole(m, -.62, .88, .026, 'wood', ink('wood', '#6b4e34'), 7, rep=(1, 5)); m.tube([(-.10, 0, -.66), (0, 0, -.60), (.10, 0, -.66)], .022, 'wood', 6, (.3, 1), col=ink('wood', '#5a4029'), up=(0, 1, 0)); m.tube([(-.10, 0, -.66), (.10, 0, -.66)], .019, 'wood', 6, (.3, 1), col=ink('wood', '#5a4029'), up=(0, 1, 0))
        with m.metal(), m.edge(30):
            m.tube([(0, 0, .74), (0, 0, .98)], [(.036, .036), (.060, .030)], 'rust', 7, (1, .6)); W_ = lambda t: .165 * (1 - .10 * t) * (1 if t < .62 else max(.05, math.cos((t - .62) / .38 * math.pi / 2) ** .65)); G = []; I = []
            for t in np.linspace(0, 1, 7): G.append([(x * W_(t), .045 * (1 - x * x) * (1 - .5 * t) - .012 - .05 * t, .93 + .44 * t) for x in np.linspace(-1, 1, 7)]); I.append([(x * W_(t), .045 * (1 - x * x) * (1 - .5 * t) + .012 - .05 * t, .93 + .44 * t) for x in np.linspace(-1, 1, 7)])
            m.grid(np.array(G), 'rust', np.linspace(0, 1, 7), np.linspace(0, 1, 7)); m.grid(np.array(I), 'rust', np.linspace(0, 1, 7), np.linspace(0, 1, 7), flip=True, col=np.ones(3) * .75)
            E = [(np.array(G)[i, j] + np.array(I)[i, j]) / 2 for i, j in [(0, c) for c in range(0, 7)] + [(r, 6) for r in range(1, 7)] + [(6, c) for c in range(5, -1, -1)] + [(r, 0) for r in range(5, -1, -1)]]; m.tube(E, [(.010, .013)] * len(E), 'rust', 4, (.3, 6), caps=(False, False), up=(0, 1, 0), col=np.ones(3) * 1.15)
    return m
# ================================================================ the Bone Golem
def mini_skull(m, c, k, rot, col, eyes=None, n=9):
    """A plain skull for heaps: brain case, sockets, teeth."""
    with m.at(c, rot, k):
        m.lathe([(-.34, .26, .30), (-.18, .36, .40), (.02, .46, .50), (.25, .50, .56), (.44, .40, .46), (.60, 0, 0)], 'bone', n, (2, 1), caps=(True, False), col=col)
        for s in (-1, 1): m.ball((s * .19, -.40, .02), (.14, .13, .14), 'void' if not eyes else 'glow', 6, 4, col=None if not eyes else lin(eyes))
        m.box((.40, .16, .20), 'bone', (0, -.24, -.40), (.9, .9), bevel=.3, rep=(.4, .4), col=col * 1.08); m.ball((0, -.44, -.16), (.05, .05, .07), 'void', 4, 3)
def bundle(m, a, b_, r, n, col, seed, spread=1., rk=1.7):
    """Several long bones side by side from a to b."""
    r_ = np.random.default_rng(seed); a, b_ = V(*a), V(*b_); F = aim(b_ - a); L = np.linalg.norm(b_ - a)
    for i in range(n):
        t = 2 * math.pi * i / n + .4 * seed; e = F[:, 0] * math.cos(t) + F[:, 1] * math.sin(t); d = norm(b_ - a); q = r_.uniform(-.05, .05, 2) * L; bone(m, a + e * r * .62 * spread + d * q[0], b_ + e * r * .55 * spread + d * q[1], r * .42, 'bone', col * r_.uniform(.82, 1.08), k=rk, n=5)
def cord(m, a, b_, t, r, col, turns=2):
    """Rope wound round a bundle."""
    a, b_ = V(*a), V(*b_); F = aim(b_ - a); c = a + (b_ - a) * t; m.tube([c + F @ V(r * math.cos(q), r * math.sin(q), .020 * (q / 6.283 - turns / 2)) for q in np.linspace(0, 2 * math.pi * turns, 7 * turns + 1)], .0135, 'leather', 4, (.3, 5), col=col, up=F[:, 2])
def bone_golem(S):
    """A hill of our bones: ram's skull, fists of knuckles, and the same green light as the servants."""
    R, J, W, B = S.R, S.J, S.W, S.B; col = ink('bone', '#eadfc0'); rp = ink('leather', '#6d5a36'); G = BO.GREEN; r = np.random.default_rng(4); t = Form('torso', R.rigid('chest')); w = J['sh'][0]
    t.ball((0, .0, 1.34), (.17, .125, .17), 'dot-green', 12, 8, (2, 1))
    for i in range(5):                                                        # ribs as thick as arms
        q = i / 4; z = 1.52 - .36 * q; X = .225 + .075 * math.sin(math.pi * (.25 + .6 * q)); Y = .190 + .045 * math.sin(math.pi * (.2 + .7 * q))
        for s in (-1, 1): t.tube([(s * .03, Y * .95, z + .06), (s * X * .72, Y * .88, z + .045), (s * X, .0, z), (s * X * .80, -Y * .80, z - .05), (s * .055, -Y * 1.10, z - .05)], [(.026, .020), (.034, .022), (.037, .024), (.034, .023), (.028, .020)], 'bone', 5, (.6, 3), soft=8, up=(0, 0, 1), col=col * (1.04 if i % 2 else .90))
    t.tube([(0, -.205, 1.52), (0, -.255, 1.38), (0, -.235, 1.16)], [(.060, .026), (.050, .026), (.030, .018)], 'bone', 7, (.5, 2), soft=6, col=col, up=(1, 0, 0)); t.tube([(0, .18, 1.60), (0, .235, 1.42), (0, .205, 1.20)], [(.055, .045), (.062, .05), (.055, .045)], 'bone', 6, (1, 4), soft=9, col=col * np.array([1, .7] * 5)[:9, None], up=(1, 0, 0))
    for s in (-1, 1): bone(t, (s * .03, -.14, 1.575), (s * (w + .02), -.03, 1.585), .036, 'bone', col); bone(t, (s * .05, .17, 1.60), (s * (w + .03), .10, 1.575), .040, 'bone', col * .92); bone(t, (s * .12, .24, 1.20), (s * .24, .21, 1.56), .030, 'bone', col * .86)
    for c, k, a, e in (((-.205, -.215, 1.20), .17, rz(28) @ rx(-10), None), ((.215, -.200, 1.24), .18, rz(-34) @ rx(6) @ ry(14), None), ((.02, .275, 1.50), .18, rz(184) @ rx(-14), None), ((-.20, .225, 1.36), .165, rz(150) @ ry(18), None), ((.215, .215, 1.30), .17, rz(-152), None)): mini_skull(t, c, k, a, col * r.uniform(.86, 1.04), e)
    o = [(t, 1650)]; h = Form('ram', R.rigid('head')); c0 = J['head'] + V(0, -.02, .10); hk = 1.0; hc = ink('bone', '#f1e7cb')
    with h.at(c0, rx(8)):                                                      # a ram's skull: long nose, glowing eyes, curled horns
        h.grid(np.array([[(x * w_, y0 + d_ * (1 - .55 * x * x) * (-1), z0) for x in (-1, -.72, -.3, .3, .72, 1)] for z0, w_, y0, d_ in ((-.24, .050, -.20, .060), (-.20, .066, -.18, .085), (-.10, .070, -.13, .110), (.0, .104, -.075, .125), (.06, .132, -.040, .130), (.12, .128, -.010, .125), (.18, .095, .03, .11), (.21, .05, .07, .09))]), 'bone', np.linspace(0, 1, 6), np.linspace(0, 1.5, 8), col=hc)
        h.grid(np.array([[(x * w_, y0 + d_ * (1 - .6 * x * x), z0) for x in (1, .72, .3, -.3, -.72, -1)] for z0, w_, y0, d_ in ((-.24, .050, -.20, .075), (-.10, .070, -.13, .115), (.0, .104, -.075, .15), (.06, .132, -.040, .17), (.12, .128, -.010, .15), (.18, .095, .03, .10), (.21, .05, .07, .03))]), 'bone', np.linspace(0, 1, 6), np.linspace(0, 1.5, 7), col=hc * .85)
        for s in (-1, 1):
            h.ball((s * .088, -.115, .035), (.040, .044, .036), 'void', 8, 5); h.ball((s * .088, -.140, .033), (.024, .024, .020), 'glow', 7, 4, col=lin(G)); h.ball((s * .030, -.262, -.185), (.016, .020, .030), 'void', 5, 3); h.tube([(s * .04, -.235, -.235), (s * .05, -.17, -.245), (s * .055, -.11, -.215)], [(.014, .020)] * 3, 'bone', 4, (.3, .5), col=hc * 1.05)
            S.K.horn(h, [(s * .060, .020, .165), (s * .165, .055, .235), (s * .270, .045, .170), (s * .290, .0, .040), (s * .225, -.060, -.040), (s * .170, -.120, .0), (s * .200, -.160, .060)], .052, .008, 'bone', ink('bone', '#8d7a58') * np.array([1, .72] * 9)[:17, None], n=7, soft=17, rep=(1, 5))
        h.tube([(-.085, -.02, -.10), (-.055, -.13, -.235), (-.030, -.205, -.295), (.030, -.205, -.295), (.055, -.13, -.235), (.085, -.02, -.10)], [(.024, .016), (.030, .020), (.026, .022), (.026, .022), (.030, .020), (.024, .016)], 'bone', 5, (.5, 2), soft=9, col=hc * .9, up=(0, 1, 0))
    h.meta['keep'] = lambda p: 1 + 6 * ((p[:, 1] < c0[1] - .12) & (np.abs(p[:, 2] - c0[2] - .03) < .06)); o.append((h, 760)); nk = Form('neck', R.rigid('neck')); [nk.ball((0, .055 - .030 * i, 1.53 + .035 * i), (.062, .056, .036), 'bone', 7, 4, col=col * .85) for i in range(5)]; o.append((nk, 120))
    p = Form('hips', R.rigid('hips')); p.ball((0, .03, 1.03), (.19, .15, .11), 'bone', 9, 6, (2, 1), col=col * .7); mini_skull(p, (0, -.150, 1.045), .185, rx(-4), col, None); [bone(p, (s * .04, .15, 1.00), (s * .25, -.02, 1.08), .042, 'bone', col) for s in (-1, 1)]; o.append((p, 330)); sp = Form('spine', R.rigid('spine')); [sp.ball((0, .06 + .012 * i, 1.09 + .045 * i), (.085, .070, .034), 'bone', 8, 4, col=col * (.95 - .1 * (i % 2))) for i in range(4)]; [bone(sp, (s * .12, -.05, 1.06), (s * .15, -.02, 1.24), .026, 'bone', col * .9) for s in (-1, 1)]; o.append((sp, 260))
    a = Form('arms'); sh, el, wr, hp_, kn, an = (J[k] for k in ('sh', 'el', 'wr', 'hip', 'kn', 'an'))
    with a.both(R.SWAP):
        with a.on(R.rigid('armL')): bundle(a, sh, el, .085, 3, col, 1, 1.0, 1.9); cord(a, sh, el, .55, .088, rp); mini_skull(a, sh + V(.045, -.015, .060), .215, rz(-34) @ ry(22), col, None, 10)
        with a.on(R.rigid('foreL')): bundle(a, el, wr, .110, 4, col, 2, 1.0, 1.9); cord(a, el, wr, .34, .115, rp); cord(a, el, wr, .76, .108, rp, 1); S.K.horn(a, [el + V(.03, .05, .01), el + V(.07, .12, .05), el + V(.075, .17, .14)], .034, .004, 'bone', col * .8, soft=5, n=5)
        H = B.hp
        with a.on(R.rigid('handL')): a.ball(H(.045, 0, .008), (.115, .115, .125), 'bone', 8, 6, (2, 1), col=col * .8); a.tube([H(.0, .05, .02), H(.040, .080, .042), H(.085, .070, .070)], [.040, .036, .028], 'bone', 6, (.5, .6), col=col)
        with a.on(R.rigid('gripL')):
            for i, a0 in enumerate((.056, .019, -.019, -.056)): q = [H(.075, a0, -.012), H(.122, a0 * 1.06, .012), H(.118, a0 * 1.04, .052), H(.080, a0 * .95, .070)]; a.tube(q, [(.031, .034), (.036, .040), (.032, .034), (.022, .024)], 'bone', 6, (.5, .9), col=np.array([.9, 1.12, .92, 1.])[:, None] * col, up=B.A_)
    o.append((a, 1620)); l = Form('legs')
    with l.both(R.SWAP):
        with l.on(R.rigid('thighL')): bundle(l, hp_ + V(.02, 0, 0), kn, .085, 3, col, 3, 1., 1.9); cord(l, hp_, kn, .5, .090, rp, 1)
        with l.on(R.rigid('shinL')): bundle(l, kn, an + V(0, 0, .03), .085, 3, col, 4, 1., 1.9); mini_skull(l, kn + V(0, -.075, .01), .165, rx(-6), col, None, 8); cord(l, kn, an, .62, .086, rp, 1)
        with l.on(R.rigid('footL')): l.ball(an + V(0, -.03, -.045), (.085, .125, .055), 'bone', 8, 5, (2, 1), col=col * .8)
        with l.on(R.rigid('toeL')): [l.tube([V(an[0] + x, -.10, .050), V(an[0] + x * 1.25, -.185, .050), V(an[0] + x * 1.35, -.250, .020)], [(.032, .034), (.034, .032), (.012, .012)], 'bone', 5, (.4, .7), col=col) for x in (-.055, 0, .055)]
    o.append((l, 950)); f = Form('tabard', R.skirt); gc = ink('wool', '#2f6a45')
    for mid in (0, 180): T = W.on_skirt('big', .050, 1.03, .50, (.34, .32), (0, 0), 5, .05, mid=mid, rag=W.ragged(4 + mid, 9, .07)); U = lambda a_, t_, T=T: T(1. + (np.asarray(a_) - .5) * .20, t_); W.cloth(f, U, 'wool', 6, 5, W.grad(gc, gc * .75, 6), lining=('wool', gc * .5), rep=(1, 2), lrows=2); [W.line(f, U, [(x, q) for q in np.linspace(0, .9, 6)], .024, 'silvertrim', lift=.002) for x in (.04, .96)]
    o.append((f, 300)); return o
# ================================================================ the Bell Warden
def bell(m, top, H, r, mat='bronze', crack='cracks', n=24):
    """A great bell hanging from `top`: broken rim, blue light in the cracks and inside."""
    prof = [(-1.0, 1.0), (-.965, 1.015), (-.90, .93), (-.78, .80), (-.60, .665), (-.40, .585), (-.22, .54), (-.12, .47), (-.055, .30), (-.03, .0)]; miss = lambda i, k: (i == 0 and k in (3, 4, 5, 6)) or (i == 1 and k in (3, 4, 5)) or (i == 2 and k in (4, 5)) or (i == 3 and k == 4); z0 = -.10 * H
    with m.at(V(*top) + V(0, 0, z0)), m.metal():
        a = 2 * np.pi * np.arange(n) / n; P = np.array([[(math.cos(q) * p[1] * r, math.sin(q) * p[1] * r, p[0] * H * .9) for q in a] for p in prof]); m.grid(P, mat, np.linspace(0, 4, n + 1), np.linspace(0, 3, 10), close=True, mats=lambda i, k: crack if (k in (1, 2, 3, 4, 5, 6, 7, 8) and i < 7) or (13 <= k <= 19 and 1 <= i < 6) else mat, skip=miss)
        I = np.array([[(math.cos(q) * p[1] * r * .88, math.sin(q) * p[1] * r * .88, (p[0] * .97 + .0) * H * .9) for q in a] for p in prof[:-1]]); m.grid(I, 'bronze', np.linspace(0, 4, n + 1), np.linspace(0, 3, 9), close=True, flip=True, col=np.ones(3) * .5, skip=miss); m.fan(I[-1], 'bronze', flip=True, col=np.ones(3) * .3)
        for k in range(n):                                                      # the thickness of the rim, and of the break (that one shines)
            k2 = (k + 1) % n; e = lambda A, B_, C, D, mt, cc: m.grid(np.array([[A, B_], [C, D]]), mt, [0, .2], [0, .2], col=cc)
            if not miss(0, k): e(I[0, k], I[0, k2], P[0, k], P[0, k2], 'bronze', np.ones(3))
            for i in range(4):
                if miss(i, k):
                    if not miss(i, k - 1): m.grid(np.array([[P[i, k], I[i, k]], [P[i + 1, k], I[i + 1, k]]]), 'ice', [0, 1], [0, 1], flip=True)
                    if not miss(i, k2): m.grid(np.array([[P[i, k2], I[i, k2]], [P[i + 1, k2], I[i + 1, k2]]]), 'ice', [0, 1], [0, 1])
                    if not miss(i + 1, k): m.grid(np.array([[P[i + 1, k], P[i + 1, k2]], [I[i + 1, k], I[i + 1, k2]]]), 'ice', [0, 1], [0, 1], flip=True)
        for z, rr in ((-.245, .555), (-.66, .74)): m.ring((0, 0, z * H * .9), r * rr, .012, mat, n, 4, rep=(4, .3))
        m.tube([(0, 0, -.10), (0, 0, -H * .74)], .016, 'rust', 5); m.ball((0, 0, -H * .78), (.066, .066, .075), 'ice', 9, 6)
    with m.metal(): m.tube([V(*top) + V(-.085, 0, z0 - .03), V(*top) + V(-.080, 0, -.02), V(*top) + V(0, 0, .012), V(*top) + V(.080, 0, -.02), V(*top) + V(.085, 0, z0 - .03)], [(.024, .030)] * 5, mat, 6, (.5, 2), soft=9, up=(0, 1, 0))
def link(m, c, d, r, t, turn, mat='rust', long=1.5, col=None):
    F = aim(d, (0, 1, 0)) @ rz(turn)
    with m.at(c, F), m.metal(): m.tube([V(math.cos(q) * r, 0, math.sin(q) * r * long) for q in np.linspace(0, 2 * math.pi, 11)], t, mat, 5, (.4, 3), caps=(False, False), up=(0, 1, 0), col=col)
def small_bell(m, top, k=1.):
    with m.at(top, None, k), m.metal(): m.lathe([(-.150, .085), (-.142, .088), (-.105, .062), (-.050, .050), (-.018, .034), (0, 0)], 'bronze', 9, (2, 1)); m.lathe([(-.05, .04), (-.148, .078)][::-1], 'bronze', 9, (1, 1), col=np.ones(3) * .35, ) ; m.ball((0, 0, -.150), .024, 'rust', 6, 4); m.ring((0, 0, .012), .018, .006, 'rust', 7, 4, rep=(1, .2), axis=(0, 1, 0))
def bell_warden(S):
    """He rang the bell of the drowned king, and never stopped: mail and rust, a yoke of bells, the great bell chained to his fist, a piece of the crown at his throat."""
    import foes_rigs as RG
    W, R, B, J, G, X = S.W, S.R, S.B, S.J, S.G, S.X; BL = '#7fd4ff'; c = '#b6ab8c'; o = BO.body(S, 'oldbone', c, BL, None, r=1.42, skull=1.04, rn=3, tris=(980, 2080)); o[1] = (o[1][0], 300)
    m = Form('mail', R.torso); W.bodice(m, 'bone', .034, 'rustmail', np.ones(3) * .9, n=22, rep=(7, 5), zs=[1.00, 1.05, 1.11, 1.18, 1.26, 1.34, 1.42, 1.48, 1.525, 1.55]); o.append((m, 520)); a = Form('sleeves', R.arm)
    with a.both(R.SWAP): Gs = B.sleeve(a, 'bone', [-.20, -.05, .15, .35, .6, .85, 1.05, 1.3], [.022, .024, .026, .030, .036, .040, .040, .052], 'rustmail', 10, (3, 4), col=np.ones(3) * .9); a.grid(np.array([Gs[-1].mean(0) + (Gs[-1] - Gs[-1].mean(0)) * .66, Gs[-1]]), 'rustmail', close=True, col=np.ones(3) * .35)
    o.append((a, 400)); navy = '#39465e'; o.append(PE.skirt(S, 'bone', 'rustmail', '#8f867c', .50, (.315, .285), k=8, amp=.10, rag=.05, tris=620, off=.036, na=30, nt=6, rep=(9, 5), name='mailskirt'))
    s = Form('surcoat', R.skirt); nc = ink('grave', navy)
    for mid, lo, ww in ((0, .20, .25), (180, .14, .36)):
        T = W.on_skirt('bone', .056, 1.12, lo, (.345, .325), (0, 0), 6, .07, mid=mid, rag=W.ragged(9 + mid, 12, .11)); U = lambda a_, t_, T=T, ww=ww: T(1. + (np.asarray(a_) - .5) * (ww + .04 * np.asarray(t_)), t_); W.cloth(s, U, 'grave', 10, 8, W.grad(nc, nc * .7, 9), lining=('grave', nc * .45), rep=(2, 3), lrows=3); [W.line(s, U, [(x, q) for q in np.linspace(0, .86, 7)], .030, 'coppertrim', np.ones(3) * .75, lift=.003) for x in (.05, .95)]
    o.append((s, 700)); bt = PE.belt(S, 'bone', '#3a2c22', 1.085, .080, .056, 'rust', tris=220, bw=.13); o.append(bt); sb = Form('beltbells', R.skirt); H_ = W.on_skirt('bone', .085, 1.06, .5, (.36, .34), (0, 0), 6, 0)
    for q in (.16, .24, .76, .84, .36, .64): p, _ = W.spot(H_, q, .02, .0); small_bell(sb, p + V(0, 0, -.02), .62)
    o.append((sb, 620))
    br = Form('breast', R.torso); W.breast(br, 'bone', .052, 'cracks', np.ones(3) * .95, z0=1.17, z1=1.47, a=58, trim='coppertrim', tcol=np.ones(3) * .8, n=12, rep=(1.6, 1.4)); o.append((br, 760))
    cp = Form('cape', R.cape); cc = ink('grave', '#2f3a52'); W.cloak(cp, 'grave', cc, .16, ('grave', cc * .45), 16, 9, .050, rag=W.ragged(14, 16, .13), wide=(.19, .42), k=6, amp=.06, rep=(4, 5)); o.append((cp, 800))
    hd = Form('coif', R.rigid('head')); G.hood(hd, 'rustmail', np.ones(3) * .85, np.ones(3) * .3, drape=None, off=.056, peak=.030, tail=.03, open_=64, low=-.02); o.append((hd, 620))
    mt = Form('mantle', R.mantle); wc = ink('grave', '#4a566e')
    with mt.at((0, 0, .0), None, (1.20, 1.12, 1.)): W.shouldercape(mt, -178, 178, .86, 'rustmail', np.ones(3) * .8, ('rustmail', np.ones(3) * .3), na=24, nt=5, off=.030, k=9, amp=.06, rag=W.ragged(12, 24, .05), rep=(7, 2)); W.collar(mt, 'bone', .11, .040, .045, 'rust', np.ones(3) * .9, np.ones(3) * .4, n=14, z0=1.53, trim='coppertrim')
    mt.w = list(R.mantle(np.array(mt.v))); o.append((mt, 640)); pl = Form('plates', R.rigid('shoulderL')); W.pauldron(pl, 'L', .155, 4, 'rust', np.ones(3) * .95, 'coppertrim', np.ones(3) * .8, drop=.062, n=10, follow=.4, tip=.05, trimw=.022, lift=.03); W.pauldron(pl, 'R', .125, 2, 'rust', np.ones(3) * .85, None, drop=.055, n=8, follow=.4, lift=.02); o.append((pl, 640))
    # the yoke: an oak beam from the bell frame, tied across the shoulders
    y = Form('yoke', R.rigid('chest')); wd = ink('wood', '#4f3d2c')
    with y.at((0, .215, 1.60), ry(-5)):
        with y.at((0, 0, 0), ry(90)): y.box((.105, .105, 1.34), 'wood', bevel=.16, rep=(1, 1), col=wd)
        for x in (-.60, -.20, .20, .60):
            with y.metal(): y.box((.050, .122, .122), 'rust', (x, 0, 0), bevel=.14, rep=(.3, .3))
        for x, k in ((-.52, 1.25), (-.38, .95), (.38, 1.05), (.52, 1.4)): y.tube([(x, 0, -.05), (x, 0, -.11 - .03 * k)], .012, 'rust', 5); small_bell(y, (x, 0, -.125 - .03 * k), k)
    for s_ in (-1, 1): y.tube([(s_ * .16, .22, 1.67), (s_ * .19, .06, 1.64), (s_ * .20, -.12, 1.53), (s_ * .15, -.215, 1.36), (s_ * .04, -.235, 1.22)], .019, 'leather', 5, (.4, 7), soft=10, col=ink('leather', '#8a7650'))
    o.append((y, 1150)); cr = Form('crown', R.rigid('chest'))                       # the piece of the crown, on a chain
    with cr.at((0, -.262, 1.420), rx(6)), cr.metal():
        r0 = .165; q = lambda t, z, d=0.: (math.sin(t) * (r0 + d), (1 - math.cos(t)) * (r0 + d) - d, z); ts = np.linspace(-.80, .80, 9); hi = [.060, .145, .070, .080, .200, .080, .070, .130, .040]
        cr.grid(np.array([[q(t, -.055, .012) for t in ts], [q(t, .012, .016) for t in ts], [q(t, h, .010) for t, h in zip(ts, hi)]]), 'gold', np.linspace(0, 2, 9), [0, .4, 1]); cr.grid(np.array([[q(t, -.055, -.012) for t in ts], [q(t, h, -.010) for t, h in zip(ts, hi)]]), 'gold', np.linspace(0, 2, 9), [0, 1], flip=True, col=np.ones(3) * .6); cr.grid(np.array([[q(t, -.055, -.012) for t in ts], [q(t, -.055, .012) for t in ts]]), 'gold', np.linspace(0, 2, 9), [0, .1])
        cr.tube([q(t, -.040, .022) for t in ts], .014, 'gold', 5, (.3, 2), up=(0, 0, 1)); cr.tube([q(t, .010, .020) for t in ts], .010, 'gold', 5, (.3, 2), up=(0, 0, 1)); cr.ball(q(0, .060, .020), (.024, .016, .030), 'glow', 8, 5, col=lin('#ffb64a')); [cr.ball(q(t, h + .012, 0), .017, 'gold', 6, 4) for t, h in ((ts[1], .145), (ts[4], .200), (ts[7], .130))]; [cr.ball(q(t, -.015, .018), (.015, .010, .015), 'gem', 6, 4, col=lin('#c8343c')) for t in (-.42, .42)]
    for s_ in (-1, 1):
        P = spline([(s_ * .115, -.235, 1.425), (s_ * .150, -.180, 1.52), (s_ * .140, -.060, 1.590)], 6)
        for i in range(5): link(cr, (P[i] + P[i + 1]) / 2, P[i + 1] - P[i], .019, .007, 90 * (i % 2), 'gold', 1.25)
    cr.meta['dark'] = .62; o.append((cr, 820))
    lg = Form('boots', R.leg)
    with lg.both(R.SWAP): W_ = B.legtube(lg, 'bone', [.17, .18, .30, .42, .50, .505], [.010, .030, .036, .040, .050, .03], 'rust', 10, (1.5, 2), col=np.ones(3) * .8); lg.grid(np.array([W_[-1], W_[-1].mean(0) + (W_[-1] - W_[-1].mean(0)) * .7 - V(0, 0, .05)]), 'rust', close=True, col=np.ones(3) * .3)
    o.append((lg, 240))
    # shackle, chain, bell
    grip_ = R.sd('grip', -1); wr, el = R.sd('wr', -1), R.sd('el', -1); d = norm(wr - el); k = Form('shackle', R.rigid('foreR'))
    with k.metal(): k.tube([wr - d * .115, wr - d * .11, wr - d * .03, wr - d * .025], [.050, .066, .066, .050], 'rust', 11, (2, 1)); [k.tube([wr - d * .07 + aim(d) @ V(.066 * math.cos(q), .066 * math.sin(q), 0), wr - d * .07 + aim(d) @ V(.084 * math.cos(q), .084 * math.sin(q), 0)], [.014, .010], 'rust', 5) for q in np.arange(5) * 1.257]
    hh = Form('handchain', R.rigid('handR')); [link(hh, grip_ + V(0, y_, .0), (0, 1, 0), .034, .0135, 90 * i + 20, 'rust', 1.35) for i, y_ in enumerate((-.075, -.03, .03, .075))]; P_ = [wr - d * .07 + V(-.03, -.06, -.02), (wr + grip_) / 2 + V(-.06, -.09, 0), grip_ + V(0, -.08, .01)]; [link(hh, (V(*P_[i]) + V(*P_[i + 1])) / 2, V(*P_[i + 1]) - V(*P_[i]), .030, .012, 90 * i, 'rust', 1.6) for i in range(2)]
    o += [(k, 190), (hh, 420)]; ln = RG.CHAIN / 3; ch = Form('chain')
    for i, nm in enumerate(RG.LINKS):
        with ch.on(lambda P, j=X[nm]: np.tile([j, j, 0.], (len(P), 1))): [link(ch, grip_ - V(0, 0, ln * (i + .25 + .5 * j)), (0, 0, 1), .036, .0145, 90 * j + 30, 'rust', 1.55) for j in (0, 1)]
    o.append((ch, 560)); bl = Form('bell', lambda P: np.tile([X['bell']] * 2 + [0.], (len(P), 1))); bell(bl, grip_ - V(0, 0, RG.CHAIN), RG.BELLH, .335); bl.meta.update(dark=.5, cull=False); o.append((bl, 1500)); return o
