"""Cassian Dreve's demons: the imp (small, big head, bat wings) and the bound demon (ram-legged, chained, fire under the skin)."""
import math
import numpy as np
from hk_math import V, norm, rx, ry, rz
from form import Form, lin, spline
import body as _b
ink = _b.ink; sin, cos, pi = math.sin, math.cos, math.pi
FIRE, EYE = lin('#ff7a22'), lin('#ffd23c')
def wing(m, s, root, bones, col, skin, t=.011):
    """A bat wing: an arm bone, three fingers, skin between them drawn on both sides. bones = finger tips, from the top one down."""
    f = lambda p: V(root[0] * s + p[0] * s, root[1] + p[1], root[2] + p[2]); w = f(bones[0]); tips = [f(b) for b in bones[1:]]; r0 = f((0, 0, 0)); low = f((.02, .02, -.13))
    m.tube([r0, r0 * .5 + w * .5 + V(0, .03, .03), w], [(t * 2.4, t * 2.1), (t * 2, t * 1.8), (t * 1.7, t * 1.7)], 'hide', 7, (.5, 2), col=col, soft=7); m.tube([w, w + V(s * .01, -.01, .05), w + V(s * .004, -.035, .09)], [(t * 1.3, t * 1.3), (t, t), (.001, .001)], 'bone', 5, (.3, .5), col=ink('bone', '#4b3c38'))
    for q in tips: m.tube([w, w * .5 + q * .5 + V(0, .035, .02), q], [(t * 1.5, t * 1.3), (t, t * .9), (.002, .002)], 'hide', 5, (.5, 2), col=col * .9, soft=7)
    L = tips + [low]
    for a, b in zip(L, L[1:]):
        G = []
        for i in range(6):
            k = i / 5; pa = w + (a - w) * k + V(0, .035 * sin(k * pi) + .004, .02 * sin(k * pi)); pb = (w + (b - w) * k if b is not low else w + (r0 - w) * min(1, k * 1.0) + (b - r0) * k ** 2) + V(0, .035 * sin(k * pi) * (b is not low) + .004, .02 * sin(k * pi) * (b is not low)); G.append([pa + (pb - pa) * u + (w - (pa + pb) / 2) * .30 * k * sin(u * pi) + V(0, .05 * k * sin(u * pi), 0) for u in np.linspace(0, 1, 6)])
        G = np.array(G); c = np.linspace(1.15, .75, 6)[:, None, None] * skin; m.grid(G, 'hide', np.linspace(0, 1, 6), np.linspace(0, 1.4, 6), col=np.broadcast_to(c, (6, 6, 3)).copy()); m.grid(G[:, ::-1] + V(0, .004, 0), 'hide', np.linspace(0, 1, 6), np.linspace(0, 1.4, 6), col=np.broadcast_to(c * .8, (6, 6, 3)).copy())
def dring(m, c, *a, **k):
    with m.dye(c): m.ring(*a, **k)
def teeth(m, pts, r, L, col, down=-1):
    for i, p in enumerate(pts): m.tube([V(*p), V(*p) + V(0, -.004, down * L * (.7 + .5 * (i % 2)))], [(r, r), (.001, .001)], 'bone', 5, (.2, .3), col=col, caps=(False, False))
def claws(m, P, D, r, L, col):
    for p in P: m.tube([p, p + D * L * .55 + V(0, 0, L * .12), p + D * L], [(r, r), (r * .75, r * .75), (.001, .001)], 'bone', 6, (.3, .5), col=col, soft=5)
def imp(S):
    R, J, B, K = S.R, S.J, S.B, S.K; c = ink('hide', '#98332c'); dk = ink('hide', '#5a1d28'); lt = ink('hide', '#c9763f'); hn = ink('bone', '#4a3a36') * np.array([1, .75] * 9)[:13, None]; o = []
    t = Form('torso', R.torso); t.lathe([(.955, .070, .065), (1.00, .118, .108), (1.09, .150, .150), (1.18, .152, .150), (1.28, .146, .120), (1.38, .150, .105), (1.46, .125, .085), (1.52, .060, .055), (1.56, .045, .045)], 'hide', 16, (3, 3), (True, True), col=c)
    t.ball((0, -.040, 1.120), (.150, .150, .135), 'hide', 14, 9, (2, 2), col=c); [t.tube([(-.085 + .012 * abs(i - 2), -.135 - .012 * (2 - abs(i - 2)) - .02 * (i < 3), z), (0, -.168 - .012 * (2 - abs(i - 2)) - .012 * (i < 3), z - .012), (.085 - .012 * abs(i - 2), -.135 - .012 * (2 - abs(i - 2)) - .02 * (i < 3), z)], [(.026, .010), (.032, .014), (.026, .010)], 'hide', 6, (.5, 1), col=lt * (.92 if i % 2 else 1.), soft=7, up=(0, 1, 0)) for i, z in enumerate((1.045, 1.095, 1.145, 1.195, 1.245))]; t.tube([(0, .02, 1.46), (0, -.01, 1.60), (0, -.03, 1.72)], [(.085, .080), (.062, .062), (.060, .060)], 'hide', 10, (1, 1), col=c * .9, soft=6); [t.ball((0, .100 - abs(z - 1.25) * .16, z), (.016, .026, .020), 'bone', 6, 4, col=ink('bone', '#4a3a36')) for z in np.linspace(1.06, 1.46, 6)]; o.append((t, 620))
    nk = Form('neck', R.rigid('neck')); nk.tube([(0, .01, 1.52), (0, -.03, 1.74)], [(.066, .066), (.066, .066)], 'hide', 10, (1, 1), col=c * .88); o.append((nk, 60)); w = Form('wings', R.rigid('chest')); [wing(w, s, (.055, .085, 1.42), [(.27, .12, .25), (.60, .17, .12), (.50, .17, -.16), (.27, .14, -.27)], dk, ink('hide', '#8a2f2a')) for s in (-1, 1)]; w.meta['cull'] = False; o.append((w, 620))
    h = Form('head', R.rigid('head')); c0 = J['head'] + V(0, -.03, .10)
    with h.at(c0, rx(4), 1.62):
        h.ball((0, .010, .035), (.128, .126, .108), 'hide', 16, 11, (3, 2), col=c); h.ball((0, -.062, -.045), (.092, .078, .062), 'hide', 14, 8, (2, 1), col=c * 1.08); h.ball((0, -.082, -.088), (.058, .052, .030), 'hide', 10, 6, col=c * .95)
        h.ball((0, -.134, -.050), (.073, .022, .026), 'void', 14, 6); teeth(h, [(x, -.146 + abs(x) * .22, -.030) for x in np.linspace(-.056, .056, 7)], .0085, .020, ink('bone', '#f4e6c0')); teeth(h, [(x, -.146 + abs(x) * .22, -.071) for x in np.linspace(-.046, .046, 5)], .0085, .020, ink('bone', '#f4e6c0'), 1)
        h.ball((0, -.140, -.006), (.018, .024, .020), 'hide', 8, 5, col=c * 1.15); [h.ball((s * .010, -.160, -.010), (.005, .005, .005), 'void', 5, 3) for s in (-1, 1)]
        for s in (-1, 1):
            h.ball((s * .050, -.100, .034), (.034, .028, .030), 'void', 10, 6); h.ball((s * .050, -.110, .034), (.025, .022, .022), 'glow', 10, 6, col=EYE); h.ball((s * .047, -.1315, .033), (.0060, .0035, .0150), 'void', 6, 4)
            h.tube([(s * .012, -.135, .038), (s * .050, -.136, .064), (s * .096, -.095, .080)], [(.011, .012), (.014, .014), (.006, .008)], 'hide', 6, (.3, 1), col=dk, soft=7); h.ball((s * .078, -.075, -.020), (.030, .032, .026), 'hide', 8, 5, col=c * 1.1)
            K.horn(h, [(s * .055, -.030, .120), (s * .085, -.040, .175), (s * .078, -.075, .225), (s * .050, -.105, .245)], .024, .003, 'bone', hn, n=8, soft=13, rep=(1, 3))
            E_ = np.array([[V(s * (.112 + .150 * k), .012 + .05 * k, .030 + .085 * k) + V(s * .01, .008, 1) * ((u - .5) * .085 * (1 - k ** 1.6) * (1 + .6 * sin(k * pi))) for u in np.linspace(0, 1, 4)] for k in np.linspace(0, 1, 6)]); cc = np.linspace(1, .8, 6)[:, None, None] * lt; f = s > 0
            for F_, off, q in ((True, V(0, 0, 0), 1.), (False, V(0, .010, 0), .7)): h.grid((E_ if (F_ == f) else E_[:, ::-1]) + off, 'hide', np.linspace(0, 1, 4), np.linspace(0, 1, 6), col=np.broadcast_to(cc * q, (6, 4, 3)).copy())
        h.tube([(0, -.02, .140), (0, .04, .165), (0, .11, .130), (0, .14, .06)], [(.008, .018), (.010, .030), (.008, .024), (.002, .004)], 'hide', 5, (.4, 2), col=dk, soft=8)
    h.meta['cull'] = False; h.meta['keep'] = lambda p: 1 + 5 * (p[:, 1] < c0[1] - .11); o.append((h, 1100))
    a = Form('arms'); sh, el, wr, hp_, kn, an = (J[k] for k in ('sh', 'el', 'wr', 'hip', 'kn', 'an')); H = B.hp; bl = ink('bone', '#3c302e')
    with a.both(R.SWAP):
        with a.on(R.rigid('armL')): a.ball(sh + V(-.005, 0, -.005), (.060, .056, .058), 'hide', 9, 6, col=c); a.tube([sh, sh * .5 + el * .5, el], [(.046, .046), (.040, .042), (.030, .030)], 'hide', 9, (1, 2), col=c, soft=6)
        with a.on(R.rigid('foreL')): a.ball(el, (.034, .036, .034), 'hide', 8, 5, col=c); a.tube([el, el * .6 + wr * .4, wr], [(.032, .032), (.044, .042), (.028, .026)], 'hide', 9, (1, 2), col=c * .9, soft=6); K.horn(a, [el + V(0, .02, 0), el + V(.01, .055, .015), el + V(.012, .075, .055)], .013, .002, 'bone', bl, n=5, soft=5)
        with a.on(R.rigid('handL')): a.ball(H(.045, 0, .008), (.046, .046, .050), 'hide', 9, 6, col=dk); a.tube([H(.0, .03, .02), H(.040, .052, .035), H(.078, .050, .052)], [(.017, .017), (.015, .015), (.010, .010)], 'hide', 6, col=dk, soft=5)
        with a.on(R.rigid('gripL')):
            for q in (.032, .0, -.032): P = [H(.070, q, .0), H(.120, q * 1.2, .010), H(.150, q * 1.3, .040)]; a.tube(P, [(.016, .016), (.014, .014), (.010, .010)], 'hide', 6, (.4, 1), col=dk, soft=5); a.tube([P[2], H(.172, q * 1.35, .064), H(.176, q * 1.4, .100)], [(.010, .010), (.007, .007), (.001, .001)], 'bone', 5, (.2, .5), col=bl)
    o.append((a, 1000)); l = Form('legs')
    with l.both(R.SWAP):
        with l.on(R.rigid('thighL')): l.tube([hp_ + V(-.01, 0, .05), hp_ * .5 + kn * .5 + V(.01, -.02, 0), kn], [(.072, .076), (.066, .070), (.036, .038)], 'hide', 10, (1, 2), col=c, soft=7)
        with l.on(R.rigid('shinL')): l.ball(kn, (.038, .042, .040), 'hide', 8, 5, col=c); l.tube([kn, kn * .6 + an * .4 + V(0, .035, 0), an + V(0, .005, -.045)], [(.038, .038), (.040, .044), (.032, .034)], 'hide', 9, (1, 2), col=c * .85, soft=7); K.horn(l, [an + V(0, .02, .05), an + V(0, .065, .06), an + V(0, .085, .11)], .012, .002, 'bone', bl, n=5, soft=5)
        with l.on(R.rigid('footL')): l.ball(an + V(0, 0, -.02), (.044, .048, .046), 'hide', 9, 6, col=dk); l.ball(an + V(0, -.05, -.055), (.050, .085, .042), 'hide', 9, 5, col=dk)
        with l.on(R.rigid('toeL')):
            for x in (-.038, 0, .038): q = V(an[0] + x * 1.5, -.165, .022); l.tube([V(an[0] + x * .8, -.055, .035), q], [(.024, .022), (.018, .018)], 'hide', 6, col=dk); claws(l, [q], norm(V(x, -1, -.15)), .014, .055, bl)
    o.append((l, 760)); tl = Form('tail', R.rigid('hips')); tl.tube([(0, .08, 1.00), (0, .20, .90), (.03, .33, .84), (.09, .42, .94), (.10, .45, 1.10)], [(.034, .034), (.024, .024), (.018, .018), (.014, .014), (.010, .010)], 'hide', 7, (1, 5), col=c * .9, soft=16)
    with tl.at((.10, .45, 1.10), ry(8)): [tl.plate([(0, -.01), (.050, .035), (.016, .035), (0, .125), (-.016, .035), (-.050, .035)], .016, 'hide', bev=.3, col=dk * .8)]
    o.append((tl, 260)); lo = Form('cloth', R.skirt); bc = ink('leather', '#3a2a24'); lo.lathe([(.985, .122, .112), (.990, .134, .122), (1.030, .136, .124), (1.035, .124, .114)], 'strap', 16, (1, .5), col=ink('strap', '#3a2a24'))
    for s in (-1, 1): G = np.array([[V(x * (1 - .25 * k), s * (.122 + .03 * k) - s * .25 * x * x * 8 * .1, 1.01 - .25 * k - (.04 * (i % 2) if k == 1 else 0)) for i, x in enumerate(np.linspace(-.085, .085, 7))] for k in np.linspace(0, 1, 4)]); G = G if s < 0 else G[:, ::-1]; lo.grid(G[::-1], 'rags', np.linspace(0, 1, 7), np.linspace(0, 1, 4), col=ink('rags', '#4a3b4e')); lo.grid(G[::-1, ::-1], 'rags', np.linspace(0, 1, 7), np.linspace(0, 1, 4), col=ink('rags', '#4a3b4e') * .6)
    with lo.metal(): lo.ball((0, -.134, 1.01), (.026, .012, .026), 'gold', 9, 5)
    lo.meta['cull'] = False; o.append((lo, 260)); return o
def demon(S):
    """The Bound Demon: a wall of muscle, ram horns, hoofs, and the broken chains of whoever had him before."""
    R, J, B, K = S.R, S.J, S.B, S.K; c = ink('hide', '#7e2a2c'); dk = ink('hide', '#3a1c26'); lt = ink('hide', '#b4553a'); bl = ink('bone', '#32282c'); w = J['sh'][0]; o = []; ir = lin('#7b7f8c')
    t = Form('torso', R.torso, 40); t.lathe([(1.06, .190, .150), (1.14, .215, .165), (1.24, .260, .190), (1.36, .320, .225), (1.47, .330, .225), (1.55, .250, .180), (1.62, .130, .120), (1.66, .09, .09)], 'hide', 20, (4, 3), (True, True), col=c)
    for s in (-1, 1):
        t.ball((s * .135, -.165, 1.425), (.145, .075, .100), 'hide', 12, 8, (2, 1), col=c * 1.15); t.ball((s * .17, .125, 1.46), (.140, .100, .130), 'hide', 11, 7, col=dk * 1.3); t.ball((s * .20, -.03, 1.57), (.135, .105, .085), 'hide', 10, 7, col=c * .95)
        for i, z in enumerate((1.295, 1.215, 1.140)): t.ball((s * .062, -.168 + .012 * i, z), (.062, .040, .042), 'hide', 9, 6, col=c * 1.10)
        t.tube([(s * .012, -.232, 1.47), (s * .050, -.228, 1.35), (s * .020, -.214, 1.25), (s * .034, -.200, 1.15)], [(.006, .006), (.011, .009), (.008, .007), (.002, .002)], 'glow', 5, (.3, 2), col=FIRE, soft=10); t.tube([(s * .245, -.178, 1.50), (s * .215, -.240, 1.43), (s * .150, -.232, 1.345), (s * .165, -.200, 1.27)], [(.002, .002), (.008, .007), (.009, .008), (.002, .002)], 'glow', 5, (.3, 2), col=FIRE, soft=10)
        for i, q in enumerate(((.13, .225, 1.58), (.17, .240, 1.46), (.14, .225, 1.34))): K.horn(t, [(s * q[0], q[1] - .05, q[2]), (s * (q[0] + .02), q[1] + .03, q[2] + .03), (s * (q[0] + .03), q[1] + .07, q[2] + .11 - .02 * i)], .032 - .004 * i, .003, 'bone', bl, n=6, soft=7)
    o.append((t, 1700)); h = Form('head', R.rigid('head'), 40); c0 = J['head'] + V(0, -.05, .08); hn = ink('bone', '#54423c') * np.array([1, .70] * 10)[:19, None]
    with h.at(c0, rx(10), 1.22):
        h.ball((0, .01, .035), (.108, .118, .105), 'hide', 14, 9, (2, 2), col=c); h.ball((0, -.085, -.035), (.078, .080, .060), 'hide', 12, 8, col=c * 1.1); h.ball((0, -.062, -.095), (.084, .085, .040), 'hide', 12, 7, col=c * .9)
        h.ball((0, -.128, -.072), (.064, .034, .024), 'glow', 12, 6, col=lin('#ff5a14')); teeth(h, [(x, -.160 + abs(x) * .40, -.052) for x in (-.05, -.026, .0, .026, .05)], .010, .026, ink('bone', '#e9d9b4')); [K.horn(h, [(s * .050, -.120, -.095), (s * .058, -.150, -.070), (s * .056, -.152, -.020)], .013, .002, 'bone', ink('bone', '#e9d9b4'), n=6, soft=6) for s in (-1, 1)]
        h.ball((0, -.150, -.010), (.032, .026, .022), 'hide', 9, 5, col=dk); [h.ball((s * .016, -.172, -.014), (.007, .006, .007), 'glow', 5, 3, col=FIRE) for s in (-1, 1)]; h.ring((0, -.170, -.036), .020, .0045, 'gold', 12, 5, axis=(0, 1, .2))
        for s in (-1, 1):
            h.ball((s * .047, -.098, .032), (.030, .026, .020), 'void', 9, 5); h.ball((s * .047, -.110, .030), (.020, .016, .012), 'glow', 8, 5, col=EYE); h.tube([(s * .008, -.135, .032), (s * .050, -.134, .058), (s * .100, -.080, .074)], [(.018, .018), (.022, .020), (.010, .010)], 'hide', 7, (.3, 1), col=dk, soft=7)
            K.horn(h, [(s * .070, -.01, .105), (s * .165, .035, .165), (s * .255, .030, .110), (s * .280, -.030, .0), (s * .245, -.105, -.050), (s * .215, -.165, .0), (s * .225, -.185, .060)], .052, .004, 'bone', hn, n=9, soft=19, rep=(1, 6)); h.tube([(s * .095, .01, .03), (s * .16, .03, .02), (s * .20, .05, -.01)], [(.018, .010), (.026, .012), (.002, .002)], 'hide', 6, col=c, soft=6)
        h.tube([(0, -.08, .130), (0, .02, .158), (0, .13, .09), (0, .17, -.05)], [(.014, .020), (.018, .036), (.020, .040), (.018, .03)], 'hair', 6, (.5, 3), col=ink('hair', '#1e161a'), soft=9)
    h.meta['keep'] = lambda p: 1 + 4 * (p[:, 1] < c0[1] - .10); o.append((h, 1250)); nk = Form('neck', R.rigid('neck')); nk.tube([(0, .03, 1.50), (0, -.03, 1.66)], [(.125, .125), (.105, .105)], 'hide', 11, (1, 1), col=c * .9)
    with nk.metal(): dring(nk, ir, (0, .0, 1.565), .128, .022, 'steel', 16, 6, (4, .4), axis=(0, -.35, 1)); dring(nk, ir, (0, -.160, 1.515), .030, .009, 'steel', 9, 5, axis=(1, 0, .3)); dring(nk, ir, (0, -.192, 1.465), .028, .009, 'steel', 9, 5, axis=(.2, 1, 0)); dring(nk, ir, (0, -.205, 1.415), .028, .009, 'steel', 9, 5, axis=(1, 0, .2))
    o.append((nk, 420)); a = Form('arms', None, 40); sh, el, wr, hp_, kn, an = (J[k] for k in ('sh', 'el', 'wr', 'hip', 'kn', 'an')); H = B.hp; m2 = lambda a_, b_, k: a_ + (b_ - a_) * k
    with a.both(R.SWAP):
        with a.on(R.rigid('armL')):
            a.ball(sh + V(.0, 0, .0), (.135, .135, .140), 'hide', 12, 8, (2, 1), col=c * 1.05); a.tube([sh, m2(sh, el, .45), el], [(.100, .105), (.112, .118), (.072, .074)], 'hide', 12, (2, 2), col=c, soft=8)
            for i, d in enumerate((V(.05, .01, .12), V(.11, .02, .07))): K.horn(a, [sh + d * .8, sh + d * 1.35 + V(.02, 0, .02), sh + d * 1.5 + V(.02, -.02, .09)], .034, .003, 'bone', bl, n=7, soft=7)
        with a.on(R.rigid('foreL')):
            a.ball(el, (.080, .082, .080), 'hide', 9, 6, col=c); a.tube([el, m2(el, wr, .38), m2(el, wr, .8), wr], [(.078, .080), (.112, .112), (.090, .090), (.070, .070)], 'hide', 12, (2, 2), col=dk * 1.25, soft=9); K.horn(a, [el + V(.0, .05, 0), el + V(.03, .12, .03), el + V(.04, .15, .12)], .032, .003, 'bone', bl, n=6, soft=6)
            with a.metal(): d = norm(wr - el); a.tube([m2(el, wr, .60), m2(el, wr, .84)], [(.112, .112), (.100, .100)], 'steel', 14, (3, .8), col=ir, up=(0, 1, 0)); [dring(a, ir, tuple(m2(el, wr, .9) + V(.07 + .012 * i, -.02, -.045 - .048 * i)), .026, .008, 'steel', 8, 5, axis=(i % 2, 1 - i % 2, .2)) for i in range(3)]
            [a.tube([m2(el, wr, .1) + V(x, -.100, .0), m2(el, wr, .32) + V(x * .3, -.112, 0), m2(el, wr, .55) + V(x, -.098, 0)], [(.002, .002), (.008, .008), (.002, .002)], 'glow', 5, (.3, 1), col=FIRE, soft=7) for x in (-.02, .035)]
        with a.on(R.rigid('handL')): a.ball(H(.045, 0, .008), (.105, .105, .115), 'hide', 10, 7, (2, 1), col=dk); q = [H(.0, .05, .02), H(.040, .092, .042), H(.095, .085, .075)]; a.tube(q, [(.042, .042), (.038, .038), (.026, .026)], 'hide', 7, col=dk, soft=6); claws(a, [q[2]], norm(q[2] - q[1]), .024, .085, bl)
        with a.on(R.rigid('gripL')):
            for a0 in (.060, .020, -.020, -.060): P = [H(.075, a0, -.008), H(.135, a0 * 1.1, .010), H(.155, a0 * 1.15, .060)]; a.tube(P, [(.034, .036), (.034, .036), (.024, .024)], 'hide', 7, (.5, 1), col=dk * (1.1 if a0 in (.060, -.020) else .9), soft=6); a.tube([P[2], H(.150, a0 * 1.2, .100), H(.120, a0 * 1.2, .140)], [(.023, .023), (.016, .016), (.001, .001)], 'bone', 6, (.2, .5), col=bl)
    o.append((a, 2400)); l = Form('legs', None, 40)
    with l.both(R.SWAP):
        with l.on(R.rigid('thighL')): l.tube([hp_ + V(.01, .01, .09), m2(hp_, kn, .45) + V(.01, -.03, 0), kn + V(0, -.02, .01)], [(.130, .140), (.130, .138), (.082, .086)], 'fur', 12, (2, 2), col=ink('fur', '#40262a'), soft=9)
        with l.on(R.rigid('shinL')):
            l.ball(kn + V(0, -.025, 0), (.090, .092, .090), 'fur', 10, 6, col=ink('fur', '#40262a')); l.tube([kn + V(0, -.01, 0), m2(kn, an, .4) + V(0, .055, 0), an + V(0, .035, .04), an + V(0, .0, -.01)], [(.086, .090), (.088, .096), (.058, .060), (.066, .068)], 'fur', 11, (2, 2), col=ink('fur', '#33202a'), soft=9)
            for k in range(9): q = k * 2 * pi / 9; b = an + V(.062 * cos(q), .030 + .062 * sin(q), .06); l.tube([b, b + V(.030 * cos(q), .030 * sin(q), -.05), b + V(.050 * cos(q), .050 * sin(q), -.115)], [(.020, .012), (.024, .012), (.002, .002)], 'fur', 4, (.3, .6), col=ink('fur', '#2c1b24') * (1.1 if k % 2 else .9))
        with l.on(R.rigid('footL')): [l.tube([an + V(x, -.02, -.01), an + V(x * 1.25, -.075, -.055), V(an[0] + x * 1.3, -.125, .035), V(an[0] + x * 1.3, -.130, .0)], [(.046, .060), (.050, .070), (.052, .076), (.056, .082)], 'bone', 9, (1, 1), col=ink('bone', '#2a2026'), soft=7) for x in (-.046, .046)]
    o.append((l, 1700)); tl = Form('tail', R.rigid('hips')); tl.tube([(0, .12, 1.03), (0, .30, .88), (-.04, .46, .70), (-.14, .58, .62), (-.24, .62, .72)], [(.062, .062), (.046, .046), (.034, .034), (.024, .024), (.016, .016)], 'hide', 8, (1, 6), col=c * .85, soft=16); [K.horn(tl, [(x, y - .01, z), (x, y + .025, z + .05), (x, y + .035, z + .09)], .016, .002, 'bone', bl, n=5, soft=5) for x, y, z in ((0, .20, .99), (-.01, .36, .84), (-.07, .50, .69))]
    with tl.at((-.24, .62, .72), ry(-20)): tl.plate([(0, -.02), (.085, .05), (.03, .055), (0, .20), (-.03, .055), (-.085, .05)], .026, 'hide', bev=.3, col=dk)
    o.append((tl, 420)); p = Form('belt', R.skirt); p.lathe([(1.005, .205, .170), (1.010, .232, .192), (1.085, .236, .194), (1.090, .210, .172)], 'strapstud', 18, (2, 1), col=ink('strap', '#33241f'))
    with p.metal(): K.disc(p, (0, -.205, 1.045), .060, 'gold') if hasattr(K, 'disc') else p.ball((0, -.200, 1.045), (.062, .024, .062), 'gold', 12, 6); p.ball((0, -.222, 1.050), (.030, .014, .030), 'glow', 9, 5, col=FIRE)
    for s, y0, L, W_ in ((-1, .192, .52, .17), (1, .180, .46, .18)):
        G = np.array([[V(x * (1 - .15 * k), s * (y0 + .055 * k + .012 * cos(x * 40)) - s * x * x * .9, 1.03 - L * k - (.055 * (i % 2) if k == 1 else 0)) for i, x in enumerate(np.linspace(-W_, W_, 11))] for k in np.linspace(0, 1, 6)]); G = G if s < 0 else G[:, ::-1]; cl = np.linspace(.8, 1.1, 6)[:, None, None] * ink('wool', '#5a1f33'); cl = np.broadcast_to(cl, (6, 11, 3)).copy(); p.grid(G[::-1], 'wool', np.linspace(0, 2, 11), np.linspace(0, 2, 6), col=cl); p.grid(G[::-1, ::-1], 'wool', np.linspace(0, 2, 11), np.linspace(0, 2, 6), col=cl * .55)
        p.ribbon([G[k, 1 if s < 0 else 1] + V(0, s * .006, 0) for k in range(6)], .022, .004, 'goldtrim', (0, s, 0)); p.ribbon([G[k, -2] + V(0, s * .006, 0) for k in range(6)], .022, .004, 'goldtrim', (0, s, 0))
    p.meta['cull'] = False; o.append((p, 620)); return o
