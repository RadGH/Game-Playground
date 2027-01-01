"""The bony ones: skeletons, the necromancer's servants. Every bone is a thing of its own, so that they can fall to pieces.

Each builder returns a list of (Form, most triangles). S = a shop (foes_shop.py).
"""
import math
import numpy as np
import foes_shop
from foes_shop import shop
from hk_math import V, norm, rx, ry, rz, aim
from form import Form, lin, smooth, spline, table, lay

def ink(m, c): import body; return body.ink(m, c)
BONE, DARKB = '#dcc996', '#8d7a52'
def bone(m, a, b, r, mat, col, k=1.75, n=6, bow=(0, 0, 0), flat=1., ends=(1, 1)):
    """One long bone from a to b: thin in the middle, a knob at each end."""
    a, b = V(*a), V(*b); d = b - a; L = np.linalg.norm(d); q = [(-.02, .75 * ends[0]), (.05, 1. * ends[0]), (.16, .68), (.5, .56), (.84, .66), (.95, 1. * ends[1]), (1.02, .72 * ends[1])]; P = [a + d * t + V(*bow) * math.sin(math.pi * min(1, max(0, t))) for t, _ in q]
    m.tube(P, [(r * k * w, r * k * w * flat) for _, w in q], mat, n, (1, max(1, round(L * 4))), col=np.array([col * s for s in (.72, .9, 1., 1.06, 1., .9, .72)]), up=(1, 0, 0) if abs(d[0]) < .8 * L else (0, 1, 0))
def head_bone(m, S, k, mat, col, eyes, teeth=True, brow=0.):
    """The skull, big and readable, with its own jaw (bone `jaw` if the pool has one)."""
    R = S.R; n = 16; zs = [-.50, -.40, -.26, -.12, .02, .14, .30, .48, .62, .70]; Wd = [.25, .33, .385, .45, .475, .49, .50, .42, .25, 0]; F = [.46, .52, .52, .49, .47, .50, .48, .37, .20, 0]; Bk = [.06, .18, .40, .54, .60, .62, .60, .48, .28, 0]; a = 2 * np.pi * np.arange(n) / n; G = np.zeros((10, n, 3)); C = np.ones((10, n, 3)) * col
    for i in range(10):
        sn, cs = np.sin(a), np.cos(a); x = sn * Wd[i] * (1 + .08 * (np.abs(sn) > .5) * (i in (3, 4))); y = np.where(cs > 0, -cs * F[i], -cs * Bk[i]); z = np.full(n, zs[i]); d = np.zeros(n)
        for sd in (-1, 1): d += np.exp(-((x - sd * .205) / .125) ** 2 - ((z - .02) / .13) ** 2) * (cs > 0)
        y = y + .22 * d - (.055 + brow) * np.exp(-((z - .19) / .08) ** 2) * (cs > .25) - .05 * np.exp(-((np.abs(x) - .33) / .08) ** 2 - ((z + .16) / .08) ** 2) * (cs > 0); G[i] = np.stack([x, y, z], 1); C[i] *= (1 - .55 * np.clip(d, 0, 1))[:, None]
    with m.at(S.J['head'] + V(0, -.008, .150 * k), None, .25 * k):
        m.grid(G, mat, np.linspace(0, 2, n + 1), np.linspace(0, 1, 10), close=True, col=C); m.fan(G[0][::-1], mat, col=col * .35)
        for sd in (-1, 1):
            with m.edge(30): m.ball((sd * .205, -.335, .015), (.118, .10, .122), 'void', 9, 5, rot=ry(sd * 10)); (m.ball((sd * .195, -.405, .010), (.058, .045, .062), 'glow', 7, 4, col=lin(eyes)) if eyes else None)
            m.tube([(sd * .28, -.42, -.11), (sd * .42, -.26, -.11), (sd * .445, -.02, -.06)], [(.055, .05), (.055, .05), (.045, .05)], mat, 5, (.3, .5), col=col * .95)
        m.tube([(0, -.490, -.08), (0, -.497, -.21)], [(.018, .012), (.062, .018)], 'void', 5)
        if teeth:
            xs = np.linspace(-.20, .20, 7); up = [(x, -.515 + .62 * x * x) for x in xs]
            for i in range(6): (x0, y0), (x1, y1) = up[i], up[i + 1]; c_ = V((x0 + x1) / 2, (y0 + y1) / 2, 0); m.box((.058, .055, .13), mat, c_ + V(0, .012, -.425), (.8, .9), bevel=.25, rep=(.2, .2), col=col * 1.15)
    o = S.J['head'] + V(0, -.008, .150 * k); u = .25 * k; m.meta['keep'] = lambda p: 1 + 9 * ((np.abs(np.abs(p[:, 0] - o[0]) - .20 * u) < .14 * u) & (np.abs(p[:, 2] - o[2]) < .14 * u) & (p[:, 1] < o[1] - .22 * u))
def jaw(m, S, k, mat, col, open_=5):
    o = S.J['head'] + V(0, -.008, .150 * k)
    with m.at(o, None, .25 * k), m.at((0, .02, -.18), rx(open_)), m.at((0, -.02, .18)):
        m.tube([(-.37, .06, -.12), (-.375, .02, -.38), (-.19, -.36, -.57), (.19, -.36, -.57), (.375, .02, -.38), (.37, .06, -.12)], [(.06, .03), (.12, .050), (.11, .07), (.11, .07), (.12, .050), (.06, .03)], mat, 6, (.5, 1), soft=9, col=col * .92, up=(0, 1, 0))
        for i in range(5): x = -.14 + .07 * i; m.box((.056, .05, .10), mat, (x, -.430 + .6 * x * x, -.505), (.8, .9), bevel=.25, rep=(.2, .2), col=col * 1.1)
def ribs(m, S, mat, col, n=5, core='void', corec=None, k=1., seg=7):
    """Ribs, breast bone, collar bones, shoulder blades. core = what is seen between the ribs."""
    R, J = S.R, S.J; w = (J['sh'][0] - .205) * .8
    with m.on(R.rigid('chest')):
        for i in range(n):
            t = i / (n - 1); z = 1.475 - .225 * t; W = (.108 + .070 * math.sin(math.pi * min(1, .25 + t * .62))) * k + w; f = (.090 + .040 * math.sin(math.pi * (.2 + .6 * t))) * k; b_ = .105 * k
            for sd in (-1, 1):
                P = [(sd * .012, .02 + b_ * .95, z + .030), (sd * W * .62, .02 + b_ * 1.0, z + .024), (sd * W, .015, z - .004), (sd * W * .86, -f * .70, z - .036), (sd * .035, -f * 1.05, z - .030 - .010 * t)]; m.tube(P, [(.013, .010), (.0165, .011), (.018, .0115), (.0175, .0115), (.013, .010)], mat, 4, (.5, 2), soft=seg, caps=(False, True), up=(0, 0, 1), col=col * (1 - .10 * (i % 2)))
        m.tube([(0, -.118 * k, 1.478), (0, -.136 * k, 1.38), (0, -.128 * k, 1.245)], [(.032, .014), (.024, .013), (.016, .010)], mat, 6, (.5, 1), soft=5, col=col, up=(1, 0, 0)); m.tube([(0, .105, 1.57), (0, .125, 1.42), (0, .105, 1.25)], [(.032, .026), (.034, .028), (.032, .028)], mat, 6, (1, 3), soft=8, col=col * np.array([1, .7, 1, .7, 1, .7, 1, .7])[:, None], up=(1, 0, 0))
        for sd in (-1, 1): sx = J['sh'][0]; m.tube([(sd * .015, -.095, 1.492), (sd * sx * .55, -.065, 1.525), (sd * sx * .98, .005, J['sh'][2] + .035)], [.014, .0125, .019], mat, 5, (.4, 1), soft=5, col=col); m.tube([(sd * .075, .125, 1.50), (sd * (.145 + w), .120, 1.44), (sd * .100, .130, 1.32)], [(.035, .012), (.058, .014), (.012, .008)], mat, 5, (.5, .5), soft=5, col=col * .9, up=(1, 0, 0))
        if core: m.lathe([(1.225, .04, .03), (1.27, .135 * k + w * .8, .078 * k), (1.38, .145 * k + w * .8, .088 * k), (1.47, .100 * k + w * .5, .070 * k), (1.52, .03, .03)], core, 9, (2, 1), col=corec)
def spine(m, S, mat, col, r=1.):
    R = S.R
    with m.on(R.rigid('neck')): m.tube([(0, .045, 1.52), (0, .032, 1.60), (0, .02, 1.70)], [.036 * r, .030 * r, .034 * r], mat, 6, (1, 2), soft=6, col=col * np.array([.7, 1, .7, 1, .7, 1])[:, None])
    with m.on(R.rigid('spine')):
        for z, y in ((1.095, .030), (1.145, .036), (1.195, .046), (1.240, .056)): m.ball((0, y, z), (.047 * r, .040 * r, .030), mat, 7, 4, (1, .4), col=col); m.tube([(0, y + .02, z), (0, y + .075, z - .012)], [(.012, .016), (.006, .010)], mat, 4, (.2, .3), col=col * .85)
def pelvis(m, S, mat, col, k=1.):
    R, J = S.R, S.J; h = J['hip'][0] / .105 * k
    with m.on(R.rigid('hips')):
        m.ball((0, .055, .995), (.050, .040, .070), mat, 7, 5, col=col * .9); m.ball((0, .025, 1.045), (.045, .038, .03), mat, 7, 4, col=col)
        for sd in (-1, 1): m.tube([(sd * .030, .065, 1.02), (sd * .100 * h, .060, 1.075), (sd * .158 * h, .0, 1.060), (sd * .135 * h, -.045, .99), (sd * .060 * h, -.070, .925), (sd * .010, -.075, .920)], [(.030, .018), (.048, .018), (.040, .020), (.032, .020), (.022, .018), (.020, .016)], mat, 6, (.6, 2), soft=9, col=col, up=(0, .3, 1))
def limbs(m, S, mat, col, r=1., hand=1., n=6):
    """Arms, hands, legs and feet of bone; the left side is built and mirrored."""
    R, J, B = S.R, S.J, S.B; sh, el, wr, hip, kn, an = (J[k] for k in ('sh', 'el', 'wr', 'hip', 'kn', 'an'))
    with m.both(R.SWAP):
        with m.on(R.rigid('armL')): bone(m, sh, el, .020 * r, mat, col, n=n, ends=(1.15, 1))
        d = norm(wr - el); s = norm(np.cross(d, V(0, 1, 0)))
        with m.on(R.rigid('foreL')): bone(m, el + s * .012 * r - d * .01, wr + s * .014 * r, .0155 * r, mat, col, n=n, bow=s * .010); bone(m, el - s * .014 * r + d * .02, wr - s * .014 * r, .0125 * r, mat, col * .93, n=5, bow=-s * .012)
        H = B.hp; HS = B.HS
        with m.on(R.rigid('handL')):
            m.tube([H(-.004, 0, 0), H(.030, 0, 0), H(.080, 0, .002)], [(.026 * HS * hand, .017 * HS * hand), (.036 * HS * hand, .015 * HS * hand), (.043 * HS * hand, .014 * HS * hand)], mat, 6, (.5, .5), soft=4, col=col * .85, up=B.A_)
            m.tube([H(.012, .024, .008), H(.040, .050, .020), H(.066, .053, .040), H(.088, .042, .056)], [.0155 * r * hand, .012 * r * hand, .013 * r * hand, .007 * r * hand], mat, 5, (.3, .5), col=col, caps=(False, True))
        with m.on(R.rigid('gripL')):
            for a0, k_, _ in B.FING: m.tube([H(.072, a0, 0), H(.102, a0 * 1.04, .003), H(.1215, a0 * 1.04, .020), H(.116, a0, .044), H(.092, a0 * .97, .054)], [.0135 * r * hand, .0155 * r * hand, .0125 * r * hand, .0135 * r * hand, .006 * r * hand], mat, 5, (.3, .7), col=np.array([1, .85, 1, .85, 1])[:, None] * col, caps=(False, True), up=B.A_)
        with m.on(R.rigid('thighL')): bone(m, hip + V(.018, 0, .01), kn + V(0, 0, .012), .027 * r, mat, col, n=n + 1, k=1.7, bow=(.012, -.008, 0)); m.ball(hip + V(-.008, 0, .010), .030 * r, mat, 6, 4, col=col)
        with m.on(R.rigid('shinL')): bone(m, kn + V(0, 0, -.018), an + V(0, 0, .020), .0235 * r, mat, col, n=n, k=1.75, ends=(1.15, .9)); bone(m, kn + V(.030 * r, .012, -.05), an + V(.026 * r, .006, .012), .0105 * r, mat, col * .92, n=4); m.ball(kn + V(0, -.036 * r, .0), (.027 * r, .018 * r, .030 * r), mat, 6, 4, col=col * 1.05)
        with m.on(R.rigid('footL')):
            m.tube([an + V(0, .055, -.072), an + V(0, .020, -.045), V(an[0] + .002, an[1] - .05, .050), V(.135 + an[0] - .125, -.095, .034)], [(.022 * r, .020 * r), (.030 * r, .030 * r), (.038 * r, .024 * r), (.046 * r, .017 * r)], mat, 6, (.5, 1), soft=6, col=col * .9, up=(1, 0, 0))
        with m.on(R.rigid('toeL')):
            for i in range(4): x = an[0] + .010 + (i - 1.5) * .0235; m.tube([(x - .002, -.088, .030), (x + (i - 1.5) * .004, -.140, .034), (x + (i - 1.5) * .006, -.186 + .010 * abs(i - 1), .012)], [.0135 * r, .012 * r, .007 * r], mat, 4, (.3, .5), col=col, caps=(False, True))
def body(S, mat='oldbone', c=BONE, eyes='#ff8a3a', core='soot', corec=None, r=1., skull=1.12, rn=5, tris=(700, 1480)):
    col = ink(mat, c); a = Form('skull', S.R.rigid('head')); head_bone(a, S, skull, mat, col, eyes)
    j = Form('jawbone', lambda P: np.tile([S.X['jaw']] * 2 + [0.], (len(P), 1)) if 'jaw' in S.X else S.R.rigid('head')(P)); jaw(j, S, skull, mat, col); t = Form('bones'); ribs(t, S, mat, col, rn, core, corec); spine(t, S, mat, col, r); pelvis(t, S, mat, col); limbs(t, S, mat, col, r)
    return [(a, tris[0]), (j, 170), (t, tris[1])]

# ---------------------------------------------------------------- what they still wear
def lid(m, S, mat, col, z=1.088, off=.026):
    """Closes a kilt at the top: cloth drawn in to the backbone."""
    az = np.linspace(-180, 180, 13)[:-1]; T = S.B.trunk('bone', z, az, off, bust=0); c = V(0, .035, z + .035)
    with m.on(S.R.rigid('hips')): m.grid(np.array([T, c + (T - c) * (.55, .55, .35), c + (T - c) * (.22, .22, .1)]), mat, np.linspace(0, 3, 13), [0, .3, .5], close=True, col=np.array([col * .8, col * .5, col * .28])[:, None])

def loin(S, mat, c, low=.55, seed=3, trim=None, k=7, rag=.10, gap=(0, 0), hem=(.235, .205), belt=True, strap='rope', sc='#8b7446', tris=(420, 130), nt=5, back=0., extra=None):
    """A torn kilt, a rope or belt over it."""
    W, R = S.W, S.R; m = Form('loin', R.skirt); col = ink(mat, c); T = W.on_skirt('bone', .020, 1.075, low, hem, gap, k, .16, rag=W.ragged(seed, 18, rag) if rag else None, back=back); W.cloth(m, T, mat, 22, nt, W.grad(col, col * .72, nt + 1), lining=(mat, col * .42), rep=(4, 2), close=gap[0] == 0, lrows=2)
    if trim: W.band(m, T, .86, .97, trim, 22, lift=.004, close=gap[0] == 0)
    lid(m, S, mat, col); o = [(m, tris[0] + 20)]
    if belt: b = Form('belt', R.rigid('hips')); S.beltS = W.belt(b, 'bone', 1.070, .050, .030, strap, ink(strap, sc), n=16, sag=.01); b.w = [np.array([R.B['hips'], R.B['hips'], 0.])] * len(b.v); o.append((b, tris[1]))
    return o
def rust_sword(S, mat='rust', c=None, L=.74, w=.072, notch=.055, glow=None, grip='#4a3526', guard='rust'):
    K = S.K; m = Form('sword')
    with K.held(m, 'R'):
        col = np.ones(3) if c is None else ink(mat, c); K.grip(m, -.085, .075, .018, col=ink('leather', grip)); K.blade(m, .095, L, w, .018, mat, col, edge=col * 1.25 if glow is None else col * 1.2, tip=.20, curve=.05 if notch else 0., n=8, serr=notch)
        with m.metal():
            m.tube([(-.095, 0, .070), (-.045, 0, .088), (.045, 0, .088), (.095, 0, .070)], [(.011, .012), (.015, .015), (.015, .015), (.011, .012)], guard, 6, (.3, .8), up=(0, 1, 0)); m.ball((0, 0, -.105), .024, guard, 7, 5)
        if glow: [m.tube([(x, -.008 * s, .14), (x, -.007 * s, .14 + L * .68)], [(.006, .0025), (.003, .002)], 'glow', 4, col=lin(glow), up=(1, 0, 0)) for x in (0,) for s in (-1, 1)]
    return m
def skeleton(S):
    """Dug out of the yard: yellow bones, a red rag, one rusted shoulder plate, a notched blade."""
    W, R = S.W, S.R; o = body(S) + loin(S, 'grave', '#70402f'); p = Form('plate', R.rigid('shoulderL')); W.pauldron(p, 'L', .092, 2, 'rust', np.ones(3) * .95, None, drop=.05, n=7, follow=.3); p.w = [np.array([R.B['shoulderL'], R.B['armL'], .35])] * len(p.v)
    s = Form('strap', R.rigid('chest')); a = ink('strap', '#5b3d26'); P = [(.135, .010, 1.545), (.070, -.100, 1.475), (-.060, -.150, 1.34), (-.170, -.060, 1.235), (-.120, .100, 1.235), (.040, .150, 1.38), (.130, .090, 1.520), (.135, .010, 1.545)]; N = [norm(V(q[0], q[1] - .01, .0) + V(0, 0, .25 * (q[2] > 1.5))) for q in P]; s.ribbon(P, .040, .005, 'strap', N, col=a, soft=16, caps=False, under=False)
    return o + [(p, 200), (s, 60), (rust_sword(S), 240)]
GREEN = '#7dff6a'
def soul(S, c=GREEN, tile='dot-green'):
    """The light the necromancer puts between the ribs."""
    m = Form('soul', S.R.rigid('chest')); m.ball((0, .0, 1.375), (.098, .066, .115), tile, 10, 7, (2, 1)); return (m, 110)
def sash(S, c, trim='silvertrim', low=.42):
    """A clean narrow tabard in front and behind."""
    W, R = S.W, S.R; m = Form('tabard', R.skirt); col = ink('wool', c)
    for mid in (0, 180):
        T = W.on_skirt('bone', .030, 1.085, low, (.245, .225), (0, 0), 5, .05, mid=mid); U = lambda a, t, T=T: T(.5 + (np.asarray(a) - .5) * (.24 + .05 * np.asarray(t)) + .5, t); W.cloth(m, U, 'wool', 6, 5, W.grad(col, col * .8, 6), lining=('wool', col * .5), rep=(1, 2), lrows=2); W.band(m, U, .88, .98, trim, 6)
        (lid(m, S, 'wool', col) if mid == 0 else None); [W.line(m, U, [(x, t) for t in np.linspace(.0, .9, 6)], .018, trim, lift=.002) for x in (.03, .97)]
    return (m, 420)
def servant_body(S, rn=5, skull=1.12):
    W, R = S.W, S.R; o = body(S, 'bone', '#f3ecd6', GREEN, None, rn=rn, skull=skull); o.append(soul(S)); b = Form('belt', R.rigid('hips')); W.belt(b, 'bone', 1.075, .056, .034, 'strap', ink('strap', '#2e2a30'), n=16); b.w = [np.array([R.B['hips'], R.B['hips'], 0.])] * len(b.v); o.append((b, 110)); o.append(sash(S, '#2f6a45'))
    return o
def servant(S):
    """Scrubbed white, a green light in the ribs, steel on both shoulders, a straight bright sword: one of ours."""
    W, R = S.W, S.R; o = servant_body(S); p = Form('plates', R.rigid('shoulderL')); W.pauldron(p, 'LR', .094, 2, 'steel', ink('steel', '#8c98a8'), 'silvertrim', drop=.05, n=7, follow=.3, trimw=.016); h = Form('circlet', R.rigid('head')); c = S.J['head'] + V(0, -.008, .168)
    with h.metal(): h.ring(c + V(0, .008, .050), (.146, .167), .012, 'steel', 16, 4, rep=(3, .3), flat=1.6); [h.tube([c + V(math.sin(a) * .146, .008 - math.cos(a) * .167, .058), c + V(math.sin(a) * .152, .008 - math.cos(a) * .175, .058 + l)], [(.019, .008), (.002, .002)], 'steel', 4, (.3, .3), up=(math.cos(a), math.sin(a), 0)) for a, l in ((0, .085), (.55, .058), (-.55, .058), (1.1, .046), (-1.1, .046))]
    h.ball(c + V(0, -.170, .060), (.016, .012, .022), 'glow', 6, 4, col=lin(GREEN))
    return o + [(p, 340), (h, 130), (rust_sword(S, 'steel', '#dfe7ec', .78, .062, 0., GREEN, '#2c3a30', 'steel'), 230)]
def torn_hood(S, mat, c, drape=.42, seed=5, rag=.06, tris=700, open_=62, trim=None, off=.042):
    G, R = S.G, S.R; m = Form('hood', R.rigid('head')); col = ink(mat, c); G.hood(m, mat, col, col * .35, rag=S.W.ragged(seed, 24, rag) if rag else None, drape=drape, open_=open_, off=off, peak=.030, tail=.05, trim=trim, dtrim=trim, low=-.05); return (m, tris)
def quiver(S, c='#5a3b26', fl='#8c3a2c', n=5):
    m = Form('quiver', S.R.rigid('chest')); l = ink('leather', c)
    with m.at((.055, .190, 1.33), ry(-24) @ rx(-4)):
        m.lathe([(-.27, .030), (-.26, .046), (.0, .052), (.17, .060), (.185, .066), (.19, .050), (.10, .045)], 'leather', 9, (2, 2), caps=(True, False), col=l); m.ring((0, 0, .175), .064, .009, 'rust', 9, 4, rep=(2, .2)); m.ring((0, 0, -.17), .054, .007, 'rust', 9, 4, rep=(2, .2))
        for i in range(n):
            a = i * 2.4; x, y = .030 * math.cos(a), .030 * math.sin(a); h = .30 + .025 * (i % 3); m.tube([(x, y, .05), (x * 1.3, y * 1.3, h)], .0065, 'wood', 4, (.2, 1), col=ink('wood', '#8a6a48'))
            for q in range(3): b = q * 2.09 + i; e = V(math.cos(b), math.sin(b), 0); m.ribbon([V(x * 1.25, y * 1.25, h - .085) + e * .012, V(x * 1.3, y * 1.3, h) + e * .015], .024, .0015, 'feather', V(-e[1], e[0], 0), (.3, .4), col=ink('feather', fl), caps=False)
    return (m, 320)
def longbow(S, mat='wood', c='#5c4330', string='#d8ccb0', glow=None, tip='oldbone', k=1.):
    K = S.K; m = Form('bow')
    with K.held(m, 'L'), m.at((0, 0, 0), None, k):
        pts = [(0, .165, -.74), (0, .060, -.62), (0, -.040, -.40), (0, -.030, -.14), (0, 0, 0), (0, -.030, .14), (0, -.040, .40), (0, .060, .62), (0, .165, .74)]; m.tube(pts, [(.011, .009), (.018, .014), (.024, .018), (.026, .022), (.022, .024), (.026, .022), (.024, .018), (.018, .014), (.011, .009)], mat, 6, (1, 6), soft=17, col=ink(mat, c), up=(1, 0, 0)); K.grip(m, -.075, .075, .028, col=ink('leather', '#3c2b20'))
        for s in (-1, 1): m.tube([(0, .155, s * .735), (0, .190, s * .775), (0, .165, s * .82)], [.016, .012, .003], tip, 5, (.3, .5), soft=4); [m.ring((0, -.038, s * z), .027, .007, 'rope' if False else 'leather', 7, 4, rep=(1, .2), axis=(0, -.05, 1)) for z in (.36, .42)]
        m.tube([(0, .168, -.755), (0, .168, .755)], .0055, 'glow' if glow else 'linen', 4, (.1, 4), col=lin(glow) if glow else ink('linen', string))
    return (m, 260)
def skeleton_archer(S):
    """A poacher's hood and quiver over grey bones."""
    return body(S, c='#cdbb90', skull=.98) + loin(S, 'grave', '#5d5a3a', .62, 8, strap='strap', sc='#4b3322') + [torn_hood(S, 'grave', '#66603f'), quiver(S), longbow(S)]
def servant_archer(S):
    return servant_body(S, skull=.98) + [torn_hood(S, 'wool', '#2f6a45', .34, rag=0, trim='silvertrim', tris=800), quiver(S, '#2f2c33', '#7fd08a'), longbow(S, 'bone', '#e9dfc2', glow='#9dff8a', tip='steel')]
def tower_shield(S, c='#4d5766', badge='d-bell', w=.27, h=.86, dz=-.10):
    """A tall curved board: face to the left of the fist."""
    K = S.K; m = Form('shield'); n, k = 7, 7; xs = np.linspace(-1, 1, n)
    with K.held(m, 'L'), m.at((0, 0, dz)):
        X = lambda u: .085 - .075 * u * u; top = lambda u: h * .5 + .05 * (1 - u * u); bot = lambda u: -h * .5 - .06 * (1 - abs(u)); P = lambda u, t, d: (X(u) + d, u * w, bot(u) + (top(u) - bot(u)) * t); G = np.array([[P(u, t, .012) for u in xs] for t in np.linspace(0, 1, k)]); I = np.array([[P(u, t, -.012) for u in xs] for t in np.linspace(0, 1, k)]); col = ink('wood', c)
        r = np.random.default_rng(2); C = np.ones((k, n, 3)) * col * r.uniform(.75, 1.1, (1, n, 1)); m.grid(G, 'wood', np.linspace(0, 1.5, n), np.linspace(0, 2, k), col=C); m.grid(I, 'wood', np.linspace(0, 1.5, n), np.linspace(0, 2, k), col=ink('wood', '#4a3826'), flip=True)
        rim = [P(u, 0, 0) for u in xs] + [P(1, t, 0) for t in np.linspace(.15, .85, 5)] + [P(u, 1, 0) for u in xs[::-1]] + [P(-1, t, 0) for t in np.linspace(.85, .15, 5)]; rim = np.array(rim + rim[:1])
        with m.metal(): m.tube(rim, [(.020, .022)] * len(rim), 'rust', 5, (1, 9), caps=(False, False), up=(1, 0, 0)); [m.tube([P(u, t, .016) for u in np.linspace(-.98, .98, 7)], [(.026, .007)] * 7, 'rust', 4, (.4, 2), up=(0, 0, 1)) for t in (.16, .84)]; [m.ball(P(u, t, .024), .016, 'rust', 6, 4) for t in (.16, .84) for u in (-.75, -.25, .25, .75)]
        a = np.linspace(0, 2 * math.pi, 15)[:-1]; z0, rr = .02, .165; q = lambda s, d: np.array([V(X(s * rr * math.cos(t) / w) + .016 + d, s * rr * math.cos(t), z0 + s * rr * math.sin(t)) for t in a]); I0 = m.pts(q(1, .004)); I1 = m.pts(np.array([[X(0) + .030, 0, z0]])); [m.face([I0 + j, I0 + (j + 1) % 14, I1], [m.uvat(badge, .5 + .48 * math.cos(a[j]), .5 + .48 * math.sin(a[j])), m.uvat(badge, .5 + .48 * math.cos(a[(j + 1) % 14]), .5 + .48 * math.sin(a[(j + 1) % 14])), m.uvat(badge, .5, .5)]) for j in range(14)]
        with m.metal(): m.tube(np.vstack([q(1.03, .008), q(1.03, .008)[:1]]), [(.014, .012)] * 15, 'rust', 4, (.5, 5), caps=(False, False), up=(1, 0, 0))
    return m
def iron_mace(S, mat='rust', L=.62, r=.085):
    K = S.K; m = Form('mace')
    with K.held(m, 'R'):
        K.pole(m, -.16, L, .019, 'wood', ink('wood', '#4d3a2a')); K.grip(m, -.09, .09, .0235)
        with m.metal():
            m.lathe([(L - .12, .022), (L - .10, .042), (L + .08, .046), (L + .11, .030), (L + .16, 0)], mat, 8, (1, 1)); [m.plate([(.03, L - .10), (r * 1.15, L - .045), (r * 1.3, L + .02), (r * .95, L + .075), (.03, L + .09)], .020, mat, bev=.2) if False else m.tube([V(math.cos(a), math.sin(a), 0) * .035 + V(0, 0, L - .085), V(math.cos(a), math.sin(a), 0) * r * 1.25 + V(0, 0, L), V(math.cos(a), math.sin(a), 0) * .035 + V(0, 0, L + .09)], [(.016, .010), (.040, .012), (.016, .010)], mat, 4, (.4, .5), up=(-math.sin(a), math.cos(a), 0) if False else (0, 0, 1)) for a in np.arange(7) * 2 * math.pi / 7]; m.ball((0, 0, -.175), .026, mat, 6, 4)
    return m
def helm(S, k=1.12, mat='rust', col=None, plume=None):
    """An open-faced kettle of a helm with a nose bar."""
    m = Form('helm', S.R.rigid('head')); c = S.J['head'] + V(0, .002, .150 * k); u = .25 * k; co = np.ones(3) if col is None else col
    with m.at(c, rx(-4), u), m.metal():
        m.lathe([(.10, .80, .84), (.12, .84, .88), (.17, .60, .66), (.30, .60, .68), (.48, .53, .60), (.66, .34, .38), (.76, .10, .11), (.90, .05, .05), (.94, 0, 0)], mat, 14, (4, 2), col=co); m.lathe([(.28, .55, .62), (.10, .57, .64), (.09, .78, .82), (.10, .80, .84)][::-1], mat, 14, (4, 1), col=co * .4)
        m.tube([(0, -.70, .22), (0, -.68, .05), (0, -.62, -.12)], [(.075, .035), (.060, .035), (.085, .035)], mat, 5, (.3, .6), col=co); m.tube([(0, -.62, .32), (0, -.56, .56), (0, 0, .80), (0, .56, .56), (0, .62, .32)], [(.05, .035)] * 5, mat, 5, (.3, 2), soft=9, col=co * .8, up=(1, 0, 0)); [m.ball((math.sin(a) * .70, -math.cos(a) * .75, .155), .045, mat, 5, 4, col=co * 1.1) for a in np.arange(10) * .628]
    return (m, 420)
def skeleton_guard(S):
    """The crypt's old watch: mail to the thighs, kettle helm, a shield as tall as a child."""
    W, R = S.W, S.R; o = body(S, c='#cfc098', core=None, rn=3, tris=(560, 1150)); m = Form('mail', R.torso); W.bodice(m, 'bone', .030, 'rustmail', np.ones(3), n=16, zs=[1.03, 1.10, 1.18, 1.28, 1.38, 1.46, 1.52, 1.55], rep=(6, 4)); s = Form('sleeves', R.arm)
    with s.both(R.SWAP): G = S.B.sleeve(s, 'bone', [-.20, -.05, .2, .45, .70], [.022, .022, .026, .032, .038], 'rustmail', 9, (3, 2)); s.grid(np.array([G[-1].mean(0) + (G[-1] - G[-1].mean(0)) * .7, G[-1]]), 'rustmail', close=True, col=np.ones(3) * .4)
    sk = loin(S, 'rustmail', '#8c8580', .60, 6, rag=.05, k=5, hem=(.25, .22), strap='strap', sc='#4b3322', tris=(440, 120)); p = Form('plates', R.rigid('shoulderL')); W.pauldron(p, 'LR', .108, 2, 'rust', np.ones(3) * .9, None, drop=.055, n=8, follow=.4); c = Form('cape', R.cape); col = ink('grave', '#3f4a5c'); W.cloak(c, 'grave', col, .62, na=9, nt=6, off=.02, rag=W.ragged(4, 9, .08), wide=(.13, .25), amp=.05, rep=(3, 3))
    return o + [(m, 300), (s, 260)] + sk + [(p, 300), (c, 300), helm(S), (tower_shield(S), 620), (iron_mace(S), 300)]
