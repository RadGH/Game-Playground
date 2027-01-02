"""Act 3: the king's frozen host. Icebound (three looks), and the things they all wear: surcoats with the broken crown, mail, iron hats, and the ice that grew over them."""
import math
import numpy as np
from hk_math import V, norm, rx, ry, rz, aim
from form import Form, lin, smooth, spline, table
from foes_atlas import FACES
import foes_people as PE, foes_bones as BO, foes_big as BG, foes_town as TO, foes_fen as FE, foes_fenkin as FK
from foes_bones import ink
sin, cos, pi = math.sin, math.cos, math.pi
def white(k=1.): return np.ones(3) * k
DEEP = lambda k=1.: np.array([.56, .69, .79]) * k                                     # ice seen against the sky: bluer than the picture
def hoop(m, *a, col=None, **k):
    n0 = len(m.c); m.ring(*a, **k)
    if col is not None: m.c[n0:] = [np.asarray(col, float)] * (len(m.c) - n0)
# ================================================================ ice
def spike(m, p, d, L, r, col=None, n=5, bend=.06, seed=0, mat='glacier'):
    """One crystal of ice: thick at the foot, edges like glass."""
    p, d = V(*p), norm(V(*d)); q = np.random.default_rng(abs(int(seed))); s = norm(np.cross(d, V(q.normal(), q.normal(), q.normal()))); c = DEEP() if col is None else col
    with m.edge(20): m.tube([p - d * L * .12, p + d * L * .30, p + d * L * .68 + s * L * bend, p + d * L + s * L * bend * 1.4], [(r, r * .85), (r * .95, r * .78), (r * .58, r * .48), (r * .03, r * .03)], mat, n, (.35, .8), (False, False), col=np.array([c * .62, c * .86, c * 1.12, c * 1.5]))
def cluster(m, p, d, L, r, n=5, spread=34, seed=0, col=None):
    """Several crystals out of one root, the longest in the middle."""
    q = np.random.default_rng(abs(int(seed))); F = aim(norm(V(*d)))
    for i in range(n):
        a = 2 * pi * i / max(1, n - 1) + q.uniform(-.3, .3); t = 0 if i == 0 else math.radians(spread * q.uniform(.7, 1.25)); e = F @ V(sin(t) * cos(a), sin(t) * sin(a), cos(t)); k = 1 if i == 0 else q.uniform(.42, .78); spike(m, V(*p) + F @ V(cos(a), sin(a), 0) * r * .55 * (i > 0), e, L * k, r * (1 if i == 0 else .72), col, seed=seed * 7 + i)
def icicles(m, P, L, r=.012, seed=0, k=1., col=None):
    """A row of icicles hanging from the points P."""
    q = np.random.default_rng(abs(int(seed))); c = DEEP(1.05) if col is None else col
    for p in P: l = L * q.uniform(.45, 1.15); m.tube([V(*p) + V(0, 0, .012), V(*p) + V(0, 0, -l * .45), V(*p) + V(0, 0, -l)], [r * 1.25, r * .8, .001], 'glacier', 4, (.2, .6), (False, False), col=np.array([c * .8, c, c * 1.35]))
def sheet(m, c, r, seed, col=None, rot=None, n=12, rows=7, amp=.22): FK.lump(m, c, r, seed, DEEP(.9) if col is None else col, n, rows, amp, 'glacier', (1.2, 1.), rot)
def frozen(S, side=1, big=1., leg=True, seed=1, b='m'):
    """Ice grown over one side: shoulder, upper arm, fist, ribs, thigh."""
    R, J = S.R, S.J; K = 'L' if side > 0 else 'R'; M = lambda x, y, z: V(side * x, y, z); o = []; m = Form('ice', None); sh, el, wr = (J[k] * V(side, 1, 1) for k in ('sh', 'el', 'wr')); x = sh[0] * side
    with m.on(R.rigid('shoulder' + K)): sheet(m, M(x + .005, .0, sh[2] + .030), (.125 * big, .135 * big, .088 * big), seed); cluster(m, M(x + .03, .03, sh[2] + .075), M(.55, .35, 1), .34 * big, .060 * big, 6, 40, seed); cluster(m, M(x - .02, -.05, sh[2] + .07), M(.25, -.55, 1), .20 * big, .045 * big, 4, 40, seed + 3)
    with m.on(R.rigid('arm' + K)): sheet(m, (sh + el) / 2 + M(.022, .0, .02), (.088 * big, .092 * big, .150), seed + 1, n=10); cluster(m, (sh + el) / 2 + M(.06, .03, .0), M(1, .35, .5), .18 * big, .040, 4, 36, seed + 5)
    with m.on(R.rigid('fore' + K)): d = norm(wr - el); sheet(m, el + d * .15, (.082 * big, .085 * big, .130), seed + 2, rot=aim(d), n=10); spike(m, el + M(.02, .05, .0), M(.5, .9, .3), .20 * big, .036, seed=seed + 6); icicles(m, [el + d * t + M(.0, .02, -.05) for t in (.05, .12, .19)], .13, .013, seed)
    with m.on(R.rigid('hand' + K)): g = J['grip'] * V(side, 1, 1); sheet(m, g + M(.0, 0, .01), (.098 * big, .098 * big, .100 * big), seed + 4, n=10); cluster(m, g + M(.03, -.04, -.03), M(.3, -.8, -.5), .15 * big, .042, 5, 46, seed + 8)
    with m.on(R.rigid('chest')): sheet(m, M(.165, -.035, 1.33), (.085, .125, .170), seed + 9, n=10); spike(m, M(.20, .10, 1.44), M(.4, 1, .5), .20 * big, .040, seed=seed + 10); icicles(m, [M(.10 + .035 * i, -.15 + .02 * i, 1.24) for i in range(4)], .12, .012, seed + 2)
    if leg:
        with m.on(R.rigid('thigh' + K)): h, k = J['hip'] * V(side, 1, 1), J['kn'] * V(side, 1, 1); sheet(m, (h * .35 + k * .65) + M(.035, -.03, 0), (.085, .095, .145), seed + 11, n=10)
        with m.on(R.rigid('shin' + K)): a = J['an'] * V(side, 1, 1); sheet(m, (k * .55 + a * .45) + M(.01, -.015, 0), (.080, .088, .150), seed + 12, n=10); cluster(m, k + M(.02, -.07, -.02), M(.3, -1, .5), .13 * big, .034, 3, 34, seed + 13)
    m.meta.update(cull=False, dark=.25); o.append((m, 1500 if leg else 1150)); return o
# ================================================================ clothes of the host
SUR, SUR2, IRON, MAILC = '#3d4b60', '#35404f', '#6c737b', '#50555e'
def frosty(o, names, z0=.30, z1=1.0, k=.55, seed=1, col='#9fb0bd'):
    """Rime climbs up the cloth from the hem, and the dye has run."""
    g = ink('frost', col)
    for f in o:
        m = f[0]
        if m.name not in names or not len(m.v): continue
        P, C = np.array(m.v, float), np.array(m.c, float); r = np.random.default_rng(abs(int(seed))); n = sum(np.sin(P @ r.normal(0, 10, 3) + r.uniform(0, 6)) for _ in range(5)) / 2.2; t = np.clip((1 - smooth(P[:, 2] + .12 * n, z0, z1)) * k, 0, 1)[:, None]; d = np.clip(C.mean(1) / max(1e-6, np.percentile(C.mean(1), 80)), 0, 1)[:, None]; m.c = list((C * (1 - t) + g * d * t) * (1 + .12 * n[:, None]))
    return o
def mail(S, b, arm=(.0, .95), col=MAILC, off=.022, low=None, tris=(280, 220), mat='mail', under='#4a4038'):
    """A mail shirt: trunk, sleeves, and a skirt of rings when low is given."""
    c = ink(mat, col); m = Form('mail', S.R.torso); S.W.bodice(m, b, off, mat, c, n=18, zs=[1.03, 1.10, 1.18, 1.26, 1.34, 1.42, 1.48, 1.525, 1.553], rep=(7, 5)); a = Form('mailsleeves', S.R.arm); t = np.linspace(-.25, arm[1], 6)
    with a.both(S.R.SWAP): q = S.B.sleeve(a, b, [*t, t[-1]], [.018, .030, .030, .032, .036, .040, .018], mat, 9, (3, 3), col=c)
    u = Form('undersleeves', S.R.arm)
    with u.both(S.R.SWAP): S.B.sleeve(u, b, [max(.1, arm[1] - .25), 1.15, 1.45, 1.75, 2.02, 2.02], [.012, .014, .014, .012, .008, .0], 'quilt', 9, (3, 3), col=ink('quilt', under))
    o = [(m, tris[0]), (a, tris[1]), (u, 130)]
    if low: o.append(PE.skirt(S, b, mat, col, low, (.285, .265), k=7, amp=.08, off=.018, tris=300, nt=4, rep=(7, 3), name='mailskirt'))
    return o
def surcoat(S, b, c=SUR, low=.42, seed=3, gap=(6, 18), rag=.13, off=.040, badge=True, mat='frost', hem=(.315, .295), belt='#3a2b21', tris=(300, 430), open_=0, back=0.):
    """The king's coat without sleeves, torn at the hem, with the broken crown on the breast."""
    W, R = S.W, S.R; col = ink(mat, c); m = Form('surcoat', R.torso); W.bodice(m, b, off, mat, col, n=20, zs=[1.06, 1.12, 1.20, 1.29, 1.37, 1.44, 1.50, 1.535], rep=(4, 2)); W.collar(m, b, .050, off - .004, .018, mat, col, col * .5, n=12); o = [(m, tris[0])]
    o.append(PE.skirt(S, b, mat, c, low, hem, gap, 8, .16, off - .004, rag=rag, tris=tris[1], na=26, nt=6, rep=(5, 2.4), name='surskirt', seed=seed, dark=.66, lining=(mat, col * .45), back=back))
    if badge:
        g = Form('badge', R.torso); T = W.on_trunk(b, off + .004, 1.10, 1.50, -40, 40); r_ = .092; cn = np.linspace(-1, 1, 6)
        U = lambda x, t: T(.5 + np.asarray(x) * .30, .42 + np.asarray(t) * .26); G_ = np.array([[U(x, -t) for x in cn] for t in cn]); N_ = np.array([[S.W.normal(T, .5 + x * .30, .42 - t * .26) for x in cn] for t in cn]); g.grid(G_ + N_ * .006, 'd-crown', np.linspace(.02, .98, 6), np.linspace(.02, .98, 6), col=white(.92)); o.append((g, 60))
    if belt: o.append(PE.belt(S, b, belt, 1.10, .058, off + .014, 'steel', tris=150, sag=.01))
    return o
def ironhat(S, kind='nasal', c=IRON, mat='rime', tris=430, tail=True, tilt=(-4, 0), k=1.):
    """Helms in head space. nasal: round with a nose bar and cheek plates; kettle: broad brim."""
    m = Form('helm', S.R.rigid('head')); st = ink(mat, c)
    with S.B.headspace(m), m.at((0, .010, 1.872), rx(tilt[0]) @ ry(tilt[1]), k), m.metal():
        if kind == 'nasal':
            m.lathe([(-.045, .132, .152), (-.030, .140, .160), (.005, .140, .160), (.060, .130, .148), (.110, .096, .110), (.150, .044, .050), (.185, .008, .008), (.190, 0, 0)], mat, 16, (4, 2), col=st); m.lathe([(-.045, .132, .152), (.0, .120, .138)], mat, 16, (4, 1), col=st * .3, wave=lambda G, a: G[:, ::-1]); m.lathe([(-.046, .140, .160), (-.042, .149, .169), (-.014, .149, .169), (-.010, .140, .160)], mat, 16, (4, .3), col=st * 1.2)
            m.tube([(0, -.166, -.012), (0, -.166, -.070), (0, -.160, -.130)], [(.016, .009), (.013, .009), (.020, .008)], mat, 5, (.3, .6), col=st * 1.2); [m.tube([(sin(a) * .147, -cos(a) * .167, -.02), (sin(a) * .115, -cos(a) * .128, .09), (0, 0, .176)], [(.013, .007)] * 3, mat, 4, (.3, 2), soft=7, col=st * .9) for a in (0, pi / 2, pi, -pi / 2)]
            for s in (-1, 1): m.ribbon([V(s * .138, -.030, -.03), V(s * .132, -.060, -.095), V(s * .100, -.105, -.155)], .075, .008, mat, [V(s, -.2, 0), V(s, -.45, -.1), V(s * .8, -.7, -.3)], (.5, .6), soft=5, col=st * .95)
        if kind == 'kettle': m.lathe([(-.055, .232, .258), (-.046, .240, .266), (-.030, .225, .250), (-.004, .165, .186), (.010, .144, .164), (.070, .138, .156), (.120, .100, .116), (.148, .050, .058), (.158, 0, 0)], mat, 20, (5, 2), col=st); m.lathe([(-.055, .232, .258), (-.020, .140, .158), (.03, .12, .13)], mat, 20, (4, 1), col=st * .3, wave=lambda G, a: G[:, ::-1]); m.tube([(0, -.176, .002), (0, -.120, .112), (0, 0, .164), (0, .120, .112), (0, .176, .002)], [(.018, .010)] * 5, mat, 5, (.3, 3), soft=9, col=st * 1.15, up=(1, 0, 0)); hoop(m, (0, 0, -.050), (.235, .261), .010, mat, 20, 4, rep=(6, .2), col=st * 1.25); [m.ball((sin(a) * .149, -cos(a) * .170, .022), .010, mat, 5, 3, col=st * 1.3) for a in np.arange(8) * pi / 4]
    o = [(m, tris)]
    if tail:                                                                       # rings that hang from the helm over the neck
        c_ = Form('aventail', S.R.sides(lambda P, s, S_: S.R.torso(P))); mc = ink('mail', MAILC); a = np.radians(np.linspace(-148, 148, 15)); G = []
        with S.B.headspace(c_): G = [[V(sin(q) * r, cos(q) * r * 1.12 + y, z + .02 * cos(q * 2) * (z < 1.75)) for q in a] for z, r, y in ((1.63, .195, .012), (1.69, .160, .016), (1.77, .142, .012), (1.86, .138, .010))]; c_.grid(np.array(G), 'mail', np.linspace(0, 5, 15), np.linspace(0, 2, 4), col=mc); c_.grid(np.array(G) * V(.97, .97, 1), 'mail', np.linspace(0, 5, 15), np.linspace(0, 2, 4), col=mc * .4, flip=True)
        c_.meta['cull'] = False; o.append((c_, 170))
    return o
def sword(S, c='#aeb9c4', L=.80, w=.066, mat='rime', guard='rust', ice=True, name='sword'):
    m = BO.rust_sword(S, mat, c, L, w, .045, None, '#2f2620', guard)
    if ice:
        with S.K.held(m, 'R'): [spike(m, V(s * .012, 0, z), V(s * 1, .2, .7), l, .016, seed=i, n=4) for i, (s, z, l) in enumerate(((1, .20, .10), (-1, .30, .08), (1, .42, .07)))]; icicles(m, [(-.06, 0, .06), (.06, 0, .06)], .001)
    m.name = name; return (m, 300)
# ================================================================ the three looks
COATS = ('surcoat', 'surskirt', 'trousers', 'skirt', 'shirt', 'sleeves', 'hood', 'cape')
def icebound(S):
    """Helmet and mail: he stood in line on the lake when it froze."""
    b = 'm'; o = [PE.head(S, 'icebound', b, 900, ears=False), TO.glove(S, '#3a2f28', b), PE.trousers(S, b, 'wool', '#33363f', .20, .014, 150), PE.shoes(S, b, '#2f2722', .44, 260)] + mail(S, b, (0, 1.30)) + surcoat(S, b) + ironhat(S, 'nasal') + frozen(S, 1, 1., seed=1)
    return frosty(o, COATS) + [sword(S)]
def icebound_b(S):
    """A hood, a scarf over the mouth, a longer coat: one of the sledge drivers."""
    b = 'm'; c = '#4a4038'; o = [PE.head(S, 'iceboundb', b, 900, ears=False), TO.glove(S, '#2f2a28', b), PE.trousers(S, b, 'wool', '#2c3038', .20, .014, 150), PE.shoes(S, b, '#3a2e25', .40, 260, cuff=(.09, 'fur', ink('fur', '#6a5c4c'), .022))] + PE.shirt(S, b, 'quilt', '#4b4640', .020, sleeves=(0, 1.9), soff=(.026, .030), tris=(200, 300), rep=(5, 4)) + surcoat(S, b, '#3a4354', .30, 8, (10, 30), .18, badge=False, belt='#4a3626')
    h = Form('hood', S.R.rigid('head')); k = ink('frost', c); S.G.hood(h, 'frost', k, k * .35, rag=S.W.ragged(4, 24, .08), drape=.55, open_=54, off=.040, peak=.045, tail=.07, low=-.05); o.append((h, 760)); s = Form('scarf', S.R.sides(lambda P, s, S_: S.R.torso(P))); rc = ink('wool', '#6b4433')
    with S.B.headspace(s): F = FACES['iceboundb']; th = np.linspace(-100, 100, 15); s.grid(np.array([S.H.on_head(F, th, np.full(15, q), np.full(15, o_)) + V(0, 0, dz) for q, o_, dz in ((.0, .020, -.05), (.10, .034, 0), (.24, .034, 0), (.33, .018, 0))]), 'wool', np.linspace(0, 3, 15), np.linspace(0, .6, 4), col=rc)
    s.meta['cull'] = False; o.append((s, 120)); return frosty(o + frozen(S, 1, .92, seed=21), COATS, seed=4) + [sword(S, '#9aa5b0', .70, .074)]
def icebound_c(S):
    """Nothing left above the collar but a skull, and the beard that froze."""
    b = 'm'; bc = '#827f76'; h = Form('skull', S.R.rigid('head')); tb = h.tube; h.tube = lambda p, r_, mat, *a_, **k_: None if mat == 'oldbone' and abs(p[0][0]) == .28 else tb(p, r_, mat, *a_, **k_); BO.head_bone(h, S, 1.14, 'oldbone', ink('oldbone', bc), '#9fe6ff'); h.tube = tb; j = Form('jawbone', S.R.rigid('head')); BO.jaw(j, S, 1.14, 'oldbone', ink('oldbone', bc)); o = [(h, 640), (j, 170), TO.glove(S, '#35302d', b), PE.trousers(S, b, 'wool', '#3b352f', .24, .014, 170, rag=.06), PE.shoes(S, b, '#2b2624', .30, 240)] + mail(S, b, (0, 1.05), '#4b4744', mat='rustmail') + surcoat(S, b, '#46434f', .50, 12, (4, 12), .20, belt='#33261e')
    p = Form('plate', S.R.rigid('shoulderR')); S.W.pauldron(p, 'R', .100, 3, 'rime', ink('rime', IRON), None, drop=.05, n=8, follow=.3); o.append((p, 240)); be = Form('beard', S.R.rigid('head')); c0 = S.J['head'] + V(0, -.008, .17)
    for i in range(17):
        a = math.radians(-82 + 164 * i / 16); q = V(sin(a) * .098, -cos(a) * .118 - .012, -.105 + .045 * (abs(a) / 1.43) ** 2); L = (.30 - .17 * abs(a) / 1.43) * (.80 + .34 * ((i * 5) % 7) / 6); e = V(sin(a) * .25, -cos(a) * .35, -1); be.tube([c0 + q + V(0, 0, .03), c0 + q + norm(e) * L * .45 + V(0, -.012, 0), c0 + q + norm(e + V(0, .25, 0)) * L], [(.019, .015), (.016, .013), (.002, .002)], 'glacier', 5, (.3, .8), (False, False), col=np.array([DEEP(.70), DEEP(.9), DEEP(1.25)]) * (.82 + .30 * ((i * 7) % 5) / 4))
    ci = Form('circle', S.R.rigid('head'))                                          # what is left of a helm: a rusted band
    with ci.at(c0 + V(0, .008, .060), rx(-6)), ci.metal(): hoop(ci, (0, 0, 0), (.143, .163), .014, 'rust', 16, 4, rep=(3, .3), flat=1.8, col=ink('rust', '#5f564f')); ci.tube([(0, -.165, -.01), (0, -.168, .035), (0, -.130, .085)], [(.018, .008), (.016, .008), (.006, .004)], 'rust', 4, (.3, .5), col=ink('rust', '#5f564f'))
    return frosty(o + [(be, 340), (ci, 120)] + frozen(S, 1, 1.06, seed=41), COATS, seed=7) + [sword(S, '#a7aeb2', .78, .060)]
# ================================================================ the pikeman
def bone_rig(S, b): i = S.X[b]; return lambda P: np.tile([i, i, 0.], (len(P), 1))
def pikeman(S):
    """An old sergeant under a wide iron hat full of icicles; three metres of ash with a scrap of yellow on it."""
    W, R, K = S.W, S.R, S.K; b = 'broad'; c = '#3c4038'; o = [PE.head(S, 'pikeman', b, 900, ears=False), TO.glove(S, '#3a2d24', b), PE.trousers(S, b, 'wool', '#2e2d31', .20, .012, 150), PE.shoes(S, b, '#33281f', .46, 270, cuff=(.08, 'fur', ink('fur', '#5d5146'), .020))] + PE.shirt(S, b, 'quilt', c, .028, sleeves=(0, 1.92), soff=(.030, .030), tris=(320, 320), rep=(5, 4), collar=.06)
    o.append(PE.skirt(S, b, 'quilt', c, .52, (.325, .30), (4, 14), 8, .13, .034, rag=.07, tris=400, na=26, nt=5, rep=(6, 2.4), trim='strap', tcol='#2e241c')); p = Form('breastplate', R.torso); T = W.on_trunk(b, .046, 1.14, 1.50, -74, 74); st = ink('rime', IRON); W.cloth(p, lambda a, t: T(a, t) + np.stack([0 * np.asarray(a * np.ones_like(t)), -.020 * np.exp(-((np.asarray(a) - .5) / .10) ** 2) * np.ones_like(t), 0 * np.asarray(a * np.ones_like(t))], -1), 'rime', 14, 6, st, lining=('rime', st * .4), rep=(2, 1.2), lrows=2)
    with p.metal(): [W.line(p, T, [(a, t) for a in np.linspace(.03, .97, 11)], .020, 'rime', st * 1.3, lift=.006) for t in (.04, .97)]
    for s in (-1, 1): p.ribbon([T(.5 + s * .36, .06), V(s * .165, -.05, 1.585), V(s * .17, .06, 1.58), V(s * .15, .17, 1.48)], .045, .006, 'strap', [V(0, -1, .3), V(0, -.2, 1), V(0, .2, 1), V(0, 1, .3)], soft=8, col=ink('strap', '#3a2a1e'), caps=False)
    o.append((p, 330)); pa = Form('pauldrons', R.rigid('shoulderL')); W.pauldron(pa, 'LR', .112, 2, 'rime', st, None, drop=.055, n=8, follow=.3); o += [(pa, 300), PE.belt(S, b, '#3a2a1e', 1.10, .062, .050, 'steel', tris=150)] + ironhat(S, 'kettle', tris=430, tail=False)
    sc = Form('scarf', R.mantle); y = ink('wool', '#93712f'); W.collar(sc, b, .070, .040, .020, 'wool', y, y * .5, n=14, z0=1.525); T2 = W.on_trunk(b, .060, 1.10, 1.52, -60, 60)
    with sc.on(R.torso): [W.line(sc, T2, [(.40 + .03 * i, .0), (.42 + .05 * i, .25), (.40 + .07 * i, .50 + .1 * i)], .075, 'wool', y * (1 - .15 * i), lift=.012, thick=.006, under=True, caps=True) for i in range(2)]
    o.append((sc, 170)); i = Form('icicles', R.rigid('head'))
    with S.B.headspace(i), i.at((0, .010, 1.872), rx(-4)): icicles(i, [(sin(a) * .236, -cos(a) * .262, -.052) for a in np.radians([-150, -128, -104, -84, -62, -40, 46, 66, 82, 100, 122, 140, 165])], .11, .012, 3)
    h = PE.hair(S, 'pikeman', lambda m, F, H, O: (H.beard(m, F, lambda a: .16 + .22 * smooth(abs(a), 30, 75), lambda a, q: .012 + .022 * q, ink('hair', '#aab4bb') * .8, nt=5, na=14), H.moustache(m, F, ink('hair', '#c3ccd2'), .060, .016, .06, out=.014), [H.lock(m, [H.on_head(F, t, .10, .024), H.on_head(F, t, .02, .030) + V(0, -.01, -.06), H.on_head(F, t, .0, .018) + V(0, 0, -.17 + .05 * abs(t) / 40)], .050, .016, ink('hair', '#aab4bb') * k, soft=5, n=5) for t, k in ((-40, .8), (-20, 1.0), (0, .9), (20, 1.05), (40, .8))]), 420); o += [(i, 110), h]
    ic = Form('ice', None)
    with ic.on(R.rigid('shoulderR')): x = -S.J['sh'][0]; sheet(ic, (x, .03, 1.60), (.10, .11, .06), 5, n=10); cluster(ic, (x - .02, .05, 1.63), (-.5, .5, 1), .22, .045, 5, 40, 6)
    for s, kk in (('L', 1), ('R', 2)):
        with ic.on(R.rigid('shin' + s)): q = (1 if s == 'L' else -1); sheet(ic, (q * .135, -.02, .30), (.085, .095, .12), 7 + kk, n=10); cluster(ic, (q * .15, -.06, .32), (q * .5, -1, .5), .12, .032, 4, 40, 8 + kk)
    ic.meta.update(cull=False, dark=.25); o.append((ic, 620)); k = Form('staff'); wd = ink('wood', '#5b4430')
    with K.held(k, 'R'):
        K.pole(k, -.80, 2.12, .022, 'wood', wd, 6, rep=(1, 9)); K.grip(k, -.10, .10, .027, col=ink('leather', '#33261d')); K.grip(k, .48, .72, .027, col=ink('leather', '#33261d'))
        with k.metal():
            k.lathe([(2.02, .024), (2.04, .034), (2.16, .034), (2.20, .022)], 'rime', 7, (1, .5), col=st); [k.ribbon([V(s * .026, 0, 1.66), V(s * .027, 0, 2.05)], .018, .006, 'rime', V(s, 0, 0), (.2, 1), col=st) for s in (-1, 1)]; K.blade(k, 2.18, .36, .085, .022, 'rime', ink('rime', '#9aa5b0'), edge=ink('rime', '#d5dee6'), tip=.30, n=6); k.tube([(-.085, 0, 2.17), (0, 0, 2.14), (.085, 0, 2.17)], [(.004, .004), (.018, .016), (.004, .004)], 'rime', 5, (.3, .6), up=(0, 1, 0), col=st)
            k.lathe([(-.92, .002), (-.80, .026), (-.74, .024)], 'rime', 6, (1, .4), col=st)
        k.ribbon([V(0, .02, 1.98), V(.02, .10, 1.95), V(-.01, .22, 1.99), V(.03, .36, 1.93), V(.0, .48, 1.95)], .17, .004, 'wool', [V(1, 0, 0)] * 5, (1, .5), soft=9, col=y * 1.1, caps=False, taper=None); icicles(k, [(0, 0, .30), (0, 0, .36), (0, .01, 1.2)], .001)
    o.append((k, 420)); return frosty(o, ('shirt', 'sleeves', 'skirt', 'trousers'), seed=11) 
# ================================================================ the frost archer
def icearrow(m, a, b, k=1.):
    a, b = V(*a), V(*b); m.tube([a, b], .0065, 'wood', 4, (.2, 1), col=ink('wood', '#6b7782')); spike(m, b, b - a, .10 * k, .016 * k, white(1.1), n=4, bend=0)
def frostarcher(S):
    """A lean shape in an ash-coloured cloak; the arrows in the quiver are ice and shine through it."""
    W, R, K = S.W, S.R, S.K; b = 'w'; ash = '#47525f'; dk = '#2f2c2f'; o = [PE.head(S, 'iceboundb', b, 900, ears=False), TO.glove(S, '#2c2624', b), PE.trousers(S, b, 'leather', '#2d2b30', .20, .012, 170), PE.shoes(S, b, '#33291f', .50, 270, cuff=(.07, 'fur', ink('fur', '#7b7f86'), .018))] + PE.shirt(S, b, 'wool', '#33404f', .016, sleeves=(0, 1.9), soff=(.018, .024), tris=(250, 280)) + [TO.vest(S, b, 'leather', dk, .032, trim=('silvertrim', '#87919c'))]
    o += [PE.skirt(S, b, 'leather', dk, .58, (.275, .255), (8, 26), 7, .12, .030, rag=.06, tris=300, nt=4, rep=(4, 1.5)), PE.belt(S, b, '#4a3a2c', 1.10, .05, .046, 'steel', tris=130), PE.wraps(S, b, (1.52, 1.68, 1.84), '#8f8b82')]
    c = Form('cape', R.cape); k = ink('frost', ash); W.cloak(c, 'frost', k, .30, lining=('wool', ink('wool', '#2b3340')), na=14, nt=8, off=.03, rag=W.ragged(4, 14, .14), wide=(.17, .36), amp=.05, rep=(4, 4)); o.append((c, 430)); h = Form('hood', R.rigid('head')); S.G.hood(h, 'frost', k, ink('wool', '#232a35'), rag=W.ragged(6, 26, .08), drape=.72, open_=56, off=.036, peak=.05, tail=.06, low=-.05); o.append((h, 820))
    s = Form('scarf', S.R.sides(lambda P, s, S_: S.R.torso(P))); rc = ink('wool', '#31455e')
    with S.B.headspace(s): F = FACES['iceboundb']; th = np.linspace(-100, 100, 15); s.grid(np.array([S.H.on_head(F, th, np.full(15, q), np.full(15, o_)) + V(0, 0, dz) for q, o_, dz in ((.0, .018, -.05), (.10, .030, 0), (.26, .030, 0), (.36, .014, 0))]), 'wool', np.linspace(0, 3, 15), np.linspace(0, .6, 4), col=rc)
    s.meta['cull'] = False; o.append((s, 110)); q = Form('quiver', R.rigid('chest')); l = ink('leather', '#4b3a2d')
    with q.at((.07, .215, 1.33), ry(-24) @ rx(-4)):
        q.lathe([(-.28, .030), (-.27, .050), (.0, .058), (.17, .068), (.185, .074), (.19, .056), (.10, .050)], 'leather', 9, (2, 2), caps=(True, False), col=l); [hoop(q, (0, 0, z), r_, .009, 'rime', 9, 4, rep=(2, .2), col=ink('rime', '#9aa5b0')) for z, r_ in ((.175, .072), (-.17, .058))]
        for i in range(6): a = i * 2.4; x, y = .034 * cos(a), .034 * sin(a); q.tube([(x, y, .05), (x * 1.5, y * 1.5, .30 + .03 * (i % 3))], .006, 'wood', 4, (.2, 1), col=ink('wood', '#6b7782')); cluster(q, (x * 1.5, y * 1.5, .29 + .03 * (i % 3)), (x * 2, y * 2, 1), .17, .024, 3, 16, i, white(1.05))
        sheet(q, (0, 0, .19), (.064, .064, .035), 3, white(.9), n=9, rows=5)
    o.append((q, 520)); st = Form('strap', R.rigid('chest')); P = [(.135, .010, 1.56), (.070, -.120, 1.475), (-.060, -.165, 1.34), (-.175, -.060, 1.225), (-.120, .125, 1.225), (.040, .165, 1.38), (.130, .100, 1.535), (.135, .010, 1.56)]; st.ribbon([V(*p) for p in P], .040, .005, 'strap', [norm(V(p[0], p[1] - .01, .25 * (p[2] > 1.5))) for p in P], col=ink('strap', '#3b2c21'), soft=16, caps=False, under=False); o.append((st, 60))
    bw = Form('bow')
    with K.held(bw, 'L'), bw.at((0, 0, 0), None, 1.14):
        pts = [(0, .175, -.76), (0, .070, -.64), (0, -.040, -.42), (0, -.030, -.14), (0, 0, 0), (0, -.030, .14), (0, -.040, .42), (0, .070, .64), (0, .175, .76)]; bw.tube(pts, [(.011, .009), (.020, .016), (.026, .020), (.028, .024), (.022, .024), (.028, .024), (.026, .020), (.020, .016), (.011, .009)], 'oldbone', 6, (1, 6), soft=17, col=ink('oldbone', '#7d7768'), up=(1, 0, 0)); K.grip(bw, -.075, .075, .028, col=ink('leather', '#2c231e'))
        for s_ in (-1, 1): cluster(bw, (0, -.045, s_ * .40), (0, -.6, s_ * 1), .17, .026, 4, 30, 3 + s_); spike(bw, (0, .165, s_ * .74), (0, .6, s_), .15, .018)
        bw.tube([(0, .172, -.76), (0, .172, .76)], .005, 'glow', 4, (.1, 4), col=lin('#a9e4ff'))
    o.append((bw, 420)); return frosty(o, ('cape', 'hood', 'trousers'), .3, .9, seed=12, k=.35)
# ================================================================ the banner bearer
def banner(S, rest_top, drop=1.08, w=.84):
    """The royal banner on its three hanging bones, torn along the bottom."""
    m = Form('banner'); q = np.random.default_rng(5); nx, nz = 11, 13; X = np.linspace(-1, 1, nx); Z = np.linspace(0, 1, nz); cut = np.array([.96, .80, 1.06, .92, .70, 1.0, .88, 1.10, .74, .97, .84]); G = np.zeros((nz, nx, 3)); W_ = []
    for i, z in enumerate(Z):
        for j, x in enumerate(X): zz = z * drop * (1 + (cut[j] - 1) * smooth(z, .55, 1)); G[i, j] = V(*rest_top) + V(x * w / 2 * (1 - .05 * z), .030 * sin(x * 7 + z * 2) * smooth(z, .0, .5), -zz)
    def reg(P):
        d = (rest_top[2] - P[:, 2]) / .36; i = np.clip(np.floor(d - .5), 0, 2); k = np.clip(d - .5 - i, 0, 1) * (i < 2); n0 = S.X['flag1']; k = smooth(k, .1, .9); return np.stack([n0 + i, n0 + np.minimum(i + 1, 2), k], 1)
    with m.on(reg):
        c = np.ones((nz, nx, 3)) * (1 - .30 * smooth(Z, .5, 1.))[:, None, None] * (1 + .22 * np.sin(X * 7 + 1.4)[None, :, None]); m.grid(G[::-1], 'royal', np.linspace(0, 1.5, nx), np.linspace(2., 0, nz), col=c[::-1]); m.grid(G[::-1] + V(0, .012, 0), 'royal', np.linspace(0, 1.5, nx), np.linspace(2., 0, nz), col=c[::-1] * .7, flip=True)
        for x in (-1, 1): m.ribbon([G[i, 0 if x < 0 else -1] + V(0, -.006, 0) for i in range(0, 11, 2)], .040, .006, 'goldtrim', V(0, -1, 0), (1, .1), col=ink('goldtrim', '#9a7a44'), caps=False)
        e = .25; y = lambda u, t: V(*rest_top) + V(u * e, -.014, -.50 - t * e); cn = np.linspace(-1, 1, 7); m.grid(np.array([[V(*rest_top) + V(x * e, -.016 + .030 * sin(x * e * 2 / w * 7 + .9) * .8, -.50 + z * e) for x in cn] for z in cn]), 'd-crown', np.linspace(.03, .97, 7), np.linspace(.03, .97, 7), col=white(1.05))
    m.meta.update(cull=False, dark=.2); return (m, 720)
def bannerman(S):
    """Carries the king's colours, and has not been told that he may put them down."""
    import foes3_moves as M; W, R, K, J = S.W, S.R, S.K, S.J; b = 'broad'; o = [PE.head(S, 'bannerman', b, 900, ears=False), TO.glove(S, '#35291f', b), PE.trousers(S, b, 'wool', '#2f3038', .20, .012, 150), PE.shoes(S, b, '#2f2620', .48, 270)] + mail(S, b, (0, 1.35)) + surcoat(S, b, '#36435a', .34, 15, (6, 16), .10) 
    c = Form('coif', S.R.sides(lambda P, s, S_: S.R.torso(P))); mc = ink('mail', '#656b75'); S.G.hood(c, 'mail', mc, mc * .4, drape=.62, open_=50, off=.016, peak=.0, tail=.0, low=-.03); o.append((c, 620)); cp = Form('cape', R.cape); W.cloak(cp, 'royal', white(.80), .50, lining=('wool', ink('wool', '#2b2228')), na=12, nt=7, off=.03, rag=W.ragged(8, 12, .16), wide=(.15, .31), amp=.05, rep=(2, 2.4)); o.append((cp, 330)); p = Form('pauldrons', R.rigid('shoulderL')); W.pauldron(p, 'LR', .112, 3, 'rime', ink('rime', IRON), None, drop=.055, n=8, follow=.3); o.append((p, 380))
    hb = Form('band', R.rigid('head'))
    with S.B.headspace(hb), hb.at((0, .010, 1.895), rx(-6)), hb.metal(): hb.lathe([(-.022, .138, .160), (-.018, .146, .168), (.018, .143, .165), (.022, .135, .156)], 'gilt', 16, (4, .4), col=ink('gilt', '#a98c56')); hb.tube([(0, -.168, -.02), (0, -.170, .04), (0, -.150, .085)], [(.022, .008), (.020, .008), (.003, .003)], 'gilt', 5, (.3, .5))
    o.append((hb, 130)); ic = Form('ice', None); x = J['sh'][0]
    with ic.on(R.rigid('shoulderL')): sheet(ic, (x, .05, 1.60), (.10, .10, .06), 15, n=10); cluster(ic, (x, .09, 1.62), (.5, .8, 1), .24, .046, 5, 40, 16)
    with ic.on(R.rigid('foreL')): d = norm(J['wr'] - J['el']); sheet(ic, J['el'] + d * .18, (.072, .075, .12), 17, rot=aim(d), n=10); icicles(ic, [J['el'] + d * t + V(0, .03, -.04) for t in (.06, .12, .18, .24)], .12, .012, 5)
    ic.meta.update(cull=False, dark=.25); o.append((ic, 480)); pl = Form('staff'); g = ink('gilt', '#b59a62')
    with K.held(pl, 'L'):
        K.pole(pl, -1.16, 1.78, .024, 'wood', ink('wood', '#4d3b2c'), 7, rep=(1, 9)); K.grip(pl, -.10, .10, .029, col=ink('leather', '#33261d'))
        with pl.metal(): pl.lathe([(-1.24, .002), (-1.14, .028), (-1.08, .026)], 'rime', 6, (1, .4)); K.blade(pl, 1.84, .24, .10, .020, 'gilt', g, edge=g * 1.2, tip=.5, n=5, fuller=False); pl.ball((0, 0, 1.80), (.046, .046, .046), 'gilt', 8, 6, col=g); [pl.ball((s * .46, M.FLAG[1], M.FLAG[2]), (.032, .032, .032), 'gilt', 7, 5, col=g) for s in (-1, 1)]
        pl.tube([(-.45, M.FLAG[1], M.FLAG[2]), (.45, M.FLAG[1], M.FLAG[2])], .017, 'wood', 6, (.3, 2), col=ink('wood', '#4d3b2c'), up=(0, 0, 1)); pl.tube([(-.40, M.FLAG[1], M.FLAG[2]), (0, -.01, 1.79), (.40, M.FLAG[1], M.FLAG[2])], .007, 'leather', 4, (.2, 3), col=ink('leather', '#8a7348')); icicles(pl, [(x_, M.FLAG[1], M.FLAG[2]) for x_ in (-.44, -.38, .41, .45)], .001)
    o.append((pl, 380)); o.append(banner(S, R.sd('grip', 1) + rx(90) @ V(*M.FLAG) + V(0, 0, .012))); ax = Form('mace'); st = ink('rime', '#8f9aa5')
    with K.held(ax, 'R'):
        K.pole(ax, -.16, .56, .019, 'wood', ink('wood', '#54402e'), 6); K.grip(ax, -.10, .10, .024, col=ink('leather', '#33261d'))
        with ax.metal(), ax.edge(25): axehead(ax, .47, 1., st)
    o.append((ax, 240)); return frosty(o, COATS, seed=14)
def axehead(m, z, k, col, mat='rime', back=.05, hook=True):
    """A bearded axe blade towards -Y, flat across X."""
    o = [(-.02, .050), (-.06, .060), (-.15, .115), (-.20, .135), (-.235, .05), (-.235, -.04), (-.205, -.125), (-.165, -.15), (-.13, -.07), (-.06, -.045), (-.02, -.045)]; th = lambda y: .018 * (1 - min(1, abs(y) / .235)) + .002
    for s in (-1, 1): P = [V(s * th(y) * k, y * k, z + h * k) for y, h in o]; c = V(s * .012 * k, -.11 * k, z); G = np.array([P, [c + (p - c) * .55 + V(s * .003, 0, 0) for p in P], [c] * len(P)]); m.grid(G, mat, np.linspace(0, 1, len(P)), [0, .5, 1], flip=s < 0, col=np.array([[col * (1.35 if y < -.16 else 1.) for y, h in o], [col * .95] * len(P), [col * .85] * len(P)]))
    m.box((.050 * k, .07 * k, .12 * k), mat, (0, 0, z), (.9, .9), bevel=.2, rep=(.4, .4), col=col * .9)
    if hook: m.tube([(0, .03 * k, z), (0, .09 * k, z + .005), (0, (.10 + back) * k, z - .03 * k)], [(.030 * k, .016 * k), (.022 * k, .012 * k), (.002, .002)], mat, 5, (.3, .5), up=(0, 0, 1), col=col)
# ================================================================ the house servant
def houseservant(S):
    """In livery, hair combed, a hundred years late with the second course."""
    W, R, K = S.W, S.R, S.K; b = 'm'; pl = '#3c2d40'; f = 'houseman'; sv = '#9aa0a8'; o = [PE.head(S, f, b, 980), PE.hands(S, None, b, 420, 'linen', '#b9b6ac', .004), PE.trousers(S, b, 'velvet', '#26242b', .44, .014, 170), PE.shoes(S, b, '#1f1c20', .12, 230, mat='leather')] + PE.shirt(S, b, 'velvet', pl, .020, sleeves=(0, 1.86), soff=(.020, .022), tris=(300, 280), cuff=('silvertrim', .07, sv), collar=.050)
    sk = Form('stockings', R.leg); wc = ink('linen', '#a5a298')
    with sk.both(R.SWAP): S.B.legtube(sk, b, [.47, .46, .36, .24, .12, .10], [.010, .006, .004, .004, .004, .004], 'linen', 9, (2, 3), col=wc); S.B.legtube(sk, b, [.475, .47, .435, .43], [.008, .020, .020, .008], 'silvertrim', 9, (.4, 1), col=ink('silvertrim', sv))
    o.append((sk, 180)); o.append(PE.skirt(S, b, 'velvet', pl, .44, (.285, .285), (24, 62), 6, .12, .026, rag=.05, tris=380, na=20, nt=5, rep=(4, 2), trim='silvertrim', tcol=sv, tw=.03, lining=('velvet', ink('velvet', '#5f2f35')), name='coat', back=.05)); v = Form('waistcoat', R.torso); T = W.on_trunk(b, .030, 1.06, 1.53, -24, 24); rc = ink('brocade', '#7d6a4a'); W.cloth(v, lambda a, t: T(.5 + (np.asarray(a) - .5) * (.55 + .45 * np.asarray(t)), t), 'brocade', 7, 7, rc, rep=(1, 1.4)); [W.button(v, T, .5, t, .011, 'gilt') for t in np.linspace(.22, .95, 6)]
    for s in (-1, 1): W.line(v, T, [(.5 + s * (.29 + .22 * t), t) for t in np.linspace(0, 1, 8)], .032, 'silvertrim', ink('silvertrim', sv), lift=.006, thick=.006)
    o.append((v, 230)); j = Form('jabot', R.torso); lc = ink('linen', '#c4c1b6')                     # the neckcloth, its frill still white
    for i, t in enumerate((.02, .12, .22)): p = T(.5, t); [j.ribbon([p + V(0, -.012 - .006 * i, .02), p + V(x * .030, -.032, -.02), p + V(x * .050, -.024, -.075)], .050, .004, 'linen', [V(0, -1, .3)] * 3, soft=5, col=lc * (1.05 - .1 * i), caps=False) for x in (-1, 0, 1)]
    W.collar(j, b, .060, .020, .004, 'linen', lc, lc * .5, n=12, z0=1.545); o.append((j, 220)); e = Form('epaulettes', R.rigid('shoulderL'))
    for s, KK in ((1, 'L'), (-1, 'R')):
        with e.on(R.rigid('shoulder' + KK)): q = S.J['sh'] * V(s, 1, 1) + V(0, 0, .078); e.ball(q, (.075, .060, .018), 'silvertrim', 9, 4, (1, .4), col=ink('silvertrim', sv)); [e.tube([q + V(s * .05, y, 0), q + V(s * .085, y * 1.15, -.02), q + V(s * .088, y * 1.15, -.065)], .010, 'rope', 4, (.3, .6), col=ink('rope', '#a7a39a')) for y in (-.045, -.015, .015, .045)]
    o.append((e, 210)); hc = ink('hair', '#2d2c31')
    def hr(m, F, H, O):
        H.cap(m, F, [(0, .84), (26, .80), (44, .62), (70, .46), (100, .26), (180, .06)], .012, hc, 24, 7, rep=(7, 1)); [H.lock(m, H.sweep(F, (x, .84), (x * 1.9 + 60 * (1 if x >= 0 else -1), .52), 6, (.006, .018), .012), .036, .009, hc * k, soft=7, n=5) for x, k in ((-26, 1.2), (-12, .9), (-2, 1.3), (12, 1.0), (26, 1.25))]; p = H.on_head(F, 180, .16, .020); m.ball(p, (.030, .022, .026), 'velvet', 7, 5, col=ink('velvet', '#5f2f35')); H.lock(m, [p, p + V(0, .03, -.07), p + V(0, .012, -.20)], .050, .030, hc, soft=7, n=6); [m.ribbon([p, p + V(s * .05, .01, .025), p + V(s * .075, .01, -.02)], .030, .004, 'velvet', V(0, 1, 0), soft=4, col=ink('velvet', '#6a343a'), caps=False) for s in (-1, 1)]
    o.append(PE.hair(S, f, hr, 420)); ic = Form('ice', None)
    with ic.on(R.rigid('shoulderR')): cluster(ic, (-S.J['sh'][0] + .02, .05, 1.57), (-.3, 1, .8), .15, .034, 4, 40, 31)
    with ic.on(R.rigid('head')), S.B.headspace(ic): icicles(ic, [S.H.on_head(FACES[f], a, .03, .004) for a in (-14, -4, 7, 16)], .05, .007, 4)
    ic.meta['cull'] = False; o.append((ic, 150)); st = Form('shield'); q = np.random.default_rng(3)
    with K.held(st, 'L'):
        z = .045
        for i in range(8): r_ = (.150, .150, .145, .120, .120, .115, .085, .085)[i]; plate(st, (q.uniform(-.014, .014), q.uniform(-.014, .014), z), r_, rx(q.uniform(-4, 4)) @ ry(q.uniform(-4, 4)), 11); z += .026 + .006 * (i % 2)
        st.lathe([(z - .01, .030), (z, .050), (z + .05, .060), (z + .055, .052), (z + .02, .03)], 'bone', 9, (1, .5), col=ink('bone', '#b8b4a6'))
    o.append((st, 620)); one = Form('mace')
    with K.held(one, 'R'): plate(one, (0, 0, .10), .150, rx(90), 14, back=True)
    o.append((one, 150)); return frosty(o, ('coat', 'shirt', 'sleeves'), .3, .9, .45, seed=16)
def plate(m, c, r, rot, n=12, back=False):
    """A dinner plate lying at c: the painted face on top."""
    a = 2 * pi * np.arange(n) / n
    with m.at(c, rot):
        I0 = m.pts(np.array([V(cos(t) * r, sin(t) * r, .016) for t in a])); I1 = m.pts(np.array([V(0, 0, .004)])); [m.face([I0 + j, I0 + (j + 1) % n, I1], [m.uvat('plate', .5 + .49 * cos(a[j]), .5 + .49 * sin(a[j])), m.uvat('plate', .5 + .49 * cos(a[(j + 1) % n]), .5 + .49 * sin(a[(j + 1) % n])), m.uvat('plate', .5, .5)]) for j in range(n)]; m.lathe([(-.010, r * .55), (-.006, r * .60), (.016, r)], 'bone', n, (2, .5), caps=(True, False), col=ink('bone', '#c2beb0'))
# ================================================================ the royal guard
GILT, GILT2 = '#80704f', '#695b41'
def greathelm(S, k=1., plume='#5c2428', tris=620, gm='gilt', col=GILT, eye='#9fdcff'):
    """A closed helm with one cold line of light, a low crown of its own and a red crest."""
    m = Form('helm', S.R.rigid('head')); g = ink(gm, col); gt = ink('gilt', GILT)
    with S.B.headspace(m), m.at((0, .008, 1.80), None, k), m.metal():
        fr = lambda G, a: G + np.stack([0 * G[..., 0], -.030 * np.exp(-((np.abs(np.arctan2(G[..., 0], -G[..., 1]))) / .35) ** 2) * (G[..., 2] < .14), 0 * G[..., 0]], -1)
        m.lathe([(-.215, .128, .140), (-.205, .140, .155), (-.12, .142, .160), (.0, .146, .164), (.10, .142, .160), (.155, .112, .128), (.190, .060, .070), (.200, 0, 0)], gm, 18, (4, 3), col=g, wave=fr); m.lathe([(-.215, .128, .140), (-.10, .120, .135)], gm, 18, (4, 1), col=g * .2, wave=lambda G, a: fr(G, a)[:, ::-1]); m.lathe([(.060, .146, .166), (.064, .157, .177), (.095, .156, .176), (.100, .146, .164)], gm, 18, (4, .4), col=g * 1.25, wave=fr)
        for a in np.radians([0, 40, -40, 84, -84, 130, -130, 180]): q = V(sin(a) * .152, -cos(a) * .172 - .028 * math.exp(-(a / .35) ** 2), .09); m.tube([q, q * V(1.04, 1.04, 1) + V(0, 0, .035), q * V(1.07, 1.07, 1) + V(0, 0, .085 if abs(a) < .1 else .06)], [(.026, .007), (.020, .007), (.002, .002)], 'gilt', 4, (.3, .3), up=(cos(a), sin(a), 0), col=gt * 1.2)
        P = [V(sin(a) * .1455, -cos(a) * .1635 - .030 * math.exp(-(abs(a) / .35) ** 2) - .003, .020) for a in np.linspace(-.95, .95, 13)]; m.ribbon(P, .046, .004, 'void', [V(p[0], p[1], 0) for p in P], col=None, caps=False); m.ribbon([p * V(1.02, 1.02, 1) for p in P[1:-1]], .017, .003, 'glow', [V(p[0], p[1], 0) for p in P[1:-1]], col=lin(eye), caps=False)
        m.tube([(0, -.196, .055), (0, -.200, -.05), (0, -.190, -.20)], [(.014, .008), (.012, .008), (.018, .008)], 'gilt', 5, (.3, 1), col=gt * 1.25, up=(1, 0, 0))
        for s in (-1, 1): [m.ball((s * sin(a) * .149, -cos(a) * .168 - .016, z), .008, 'void', 5, 3) for a in (.35, .55, .75) for z in (-.055, -.09, -.125)]
    if plume:
        h = ink('hair', plume); q = np.random.default_rng(3)
        with S.B.headspace(m), m.at((0, .008, 1.80), None, k):
            m.tube([(0, -.10, .165), (0, .0, .205), (0, .10, .175)], [(.016, .012)] * 3, 'gilt', 5, (.3, 1), col=gt, up=(1, 0, 0))
            for i in range(13): t = i / 12; y = -.11 + .23 * t; z = .180 + .030 * sin(pi * t); S.H.lock(m, [V(0, y, z), V(q.uniform(-.02, .02), y + .02, z + .10 - .04 * t), V(q.uniform(-.03, .03), y + .12 + .05 * t, z + .10 - .16 * t), V(q.uniform(-.04, .04), y + .19 + .06 * t, z - .03 - .26 * t)], .050, .024, h * q.uniform(.75, 1.25), soft=6, n=5, up=(1, 0, 0))
    m.meta['cull'] = False; return (m, tris)
def platearms(S, b, col, mat='gilt', tris=420, k=1.):
    """Plates on upper arm, elbow and forearm, gauntlets with flared cuffs."""
    R, B, J = S.R, S.B, S.J; m = Form('armplates', R.arm); c = ink(mat, col) if isinstance(col, str) else col
    with m.both(R.SWAP), m.metal(): B.sleeve(m, b, [.16, .18, .55, .78, .80], [.018, .030, .034, .030, .016], mat, 9, (2, 1), col=c); B.sleeve(m, b, [1.16, 1.18, 1.45, 1.70, 1.72], [.016, .030, .032, .028, .014], mat, 9, (2, 1), col=c * .95); m.ball(J['el'] + V(.01, .025, 0), (.070 * k, .072 * k, .066 * k), mat, 8, 6, (1, 1), col=c * 1.1); m.tube([J['el'] + V(.02, .06, .0), J['el'] + V(.04, .115 * k, .02)], [(.030, .030), (.002, .002)], mat, 5, (.3, .3), (False, False), col=c * 1.1)
    g = Form('hands', R.hand)
    with g.both(R.SWAP): B.hand(g, 'leather', ink('leather', '#26211f'), .006); B.sleeve(g, b, [2.16, 2.08, 1.95, 1.72, 1.72], [.012, .020, .028, .050, .020], mat, 10, (1, 1), col=c)
    return [(m, tris), (g, 520)]
def platelegs(S, b, col, mat='gilt', boots='#26211f', tris=(420, 300), k=1., feet=True):
    R, J = S.R, S.J; c = ink(mat, col) if isinstance(col, str) else col; m = Form('legplates', R.leg)
    with m.both(R.SWAP), m.metal(): S.B.legtube(m, b, [.86, .85, .70, .60, .59], [.014, .026, .028, .030, .016], mat, 10, (2, 1), col=c); S.B.legtube(m, b, [.50, .49, .36, .20, .13, .12], [.016, .030, .034, .030, .040, .020], mat, 10, (2, 1.2), col=c); m.ball(J['kn'] + V(0, -.040, .005), (.068 * k, .060 * k, .072 * k), mat, 8, 6, (1, 1), col=c * 1.15); m.tube([J['kn'] + V(0, -.085 * k, .0), J['kn'] + V(0, -.125 * k, .02)], [(.030, .034), (.003, .003)], mat, 5, (.3, .3), (False, False), col=c * 1.15)
    if not feet: return [(m, tris[0])]
    f = Form('boots', R.leg); S.W.boots(f, b, .30, 'leather', boots, '#161313', .018, toe=(mat, c), shaft=3, n=12)
    with f.both(R.SWAP), f.metal(): [f.tube([V(x0, -.06 - .045 * i, .098 - .020 * i), V(.125 + S.J['an'][0] - .125, -.065 - .045 * i, .118 - .022 * i), V(x1, -.06 - .045 * i, .098 - .020 * i)], [(.020, .006)] * 3, mat, 4, (.3, .5), soft=5, col=c * 1.05) for i in range(3) for x0, x1 in ((S.J['an'][0] - .052, S.J['an'][0] + .052),)]
    return [(m, tris[0]), (f, tris[1])]
def royalguard(S):
    """The king's own: gilded from head to foot, gone brown, and nobody home behind the slit."""
    W, R, K, J = S.W, S.R, S.K, S.J; b = 'broad'; g = ink('gilt', GILT); blue = '#232c42'; o = [greathelm(S)] + platearms(S, b, GILT2) + platelegs(S, b, GILT2); n = Form('neck', R.sides(lambda P, s, S_: R.torso(P))); W.collar(n, b, .085, .010, .012, 'mail', ink('mail', '#50555e'), lin('#222222'), n=12, z0=1.515); o.append((n, 90)); m = Form('cuirass', R.torso); W.bodice(m, b, .040, 'gilt', g, n=20, zs=[1.06, 1.11, 1.17, 1.24, 1.32, 1.40, 1.47, 1.52, 1.545], rep=(3, 2)); T = W.on_trunk(b, .050, 1.10, 1.50, -70, 70)
    with m.metal(): W.line(m, T, [(.5, t) for t in np.linspace(.02, .98, 8)], .030, 'gilt', g * 1.3, lift=.006); [W.line(m, T, [(.5 + s * (.02 + .40 * q), .86 - .62 * q ** .8) for q in np.linspace(0, 1, 7)], .026, 'gilt', g * 1.25, lift=.004) for s in (-1, 1)]; [W.line(m, T, [(a, t) for a in np.linspace(.0, 1, 12)], .020, 'gilt', g * 1.25, lift=.004) for t in (.015, .985)]
    o.append((m, 420)); ar = Form('sleeves', R.arm)
    with ar.both(R.SWAP): S.B.sleeve(ar, b, [-.25, -.05, .25, .7, 1.1, 1.6], .016, 'mail', 8, (3, 4), col=ink('mail', '#50555e'))
    o.append((ar, 110)); p = Form('pauldrons', R.rigid('shoulderL')); W.pauldron(p, 'LR', .135, 3, 'gilt', g, 'goldtrim', ink('goldtrim', '#94763f'), drop=.060, n=10, follow=.35, rise=.03); o.append((p, 560)); o.append(PE.skirt(S, b, 'wool', blue, .32, (.325, .30), (6, 18), 8, .14, .034, rag=.10, tris=430, na=26, nt=6, rep=(5, 2.4), trim='goldtrim', tcol='#94763f', name='surskirt')); fl = Form('tassets', R.skirt)
    for i, (z0, z1, hm) in enumerate(((1.12, .99, (.262, .225)), (1.02, .88, (.292, .255)))): U = W.on_skirt(b, .062 - .006 * i, z0, z1, hm, (8 + 4 * i, 12 + 5 * i), 8, .03); W.cloth(fl, U, 'gilt', 22, 2, W.grad(g * 1.1, g * .8, 3), lining=('gilt', g * .3), rep=(4, .5), lrows=1)
    o += [(fl, 330), PE.belt(S, b, '#2c2320', 1.115, .060, .072, 'gilt', tris=150)]; c = Form('cape', R.cape); W.cloak(c, 'wool', ink('wool', blue), .40, lining=('wool', ink('wool', '#4d2024')), na=12, nt=7, off=.045, rag=W.ragged(4, 12, .12), wide=(.17, .33), amp=.05, rep=(4, 4)); o.append((c, 330))
    sh = Form('shield'); w, h = .30, 1.05; xs = np.linspace(-1, 1, 9)
    with K.held(sh, 'L'), sh.at((0, 0, -.06)):
        X = lambda u: .105 - .095 * u * u; top = lambda u: h * .5 + .055 * (1 - abs(u)); bot = lambda u: -h * .5 - .10 * (1 - abs(u) ** 1.5); P = lambda u, t, d: V(X(u) + d, u * w, bot(u) + (top(u) - bot(u)) * t); r = np.random.default_rng(2); G_ = np.array([[P(u, t, .014) for u in xs] for t in np.linspace(0, 1, 9)]); I = np.array([[P(u, t, -.012) for u in xs] for t in np.linspace(0, 1, 9)])
        with sh.metal(): sh.grid(G_, 'blackplate', np.linspace(0, 1.2, 9), np.linspace(0, 2, 9), col=white(1.)); sh.grid(I, 'wood', np.linspace(0, 1.2, 9), np.linspace(0, 2, 9), col=ink('wood', '#33261c'), flip=True)
        rim = [P(u, 0, 0) for u in xs] + [P(1, t, 0) for t in np.linspace(.12, .88, 6)] + [P(u, 1, 0) for u in xs[::-1]] + [P(-1, t, 0) for t in np.linspace(.88, .12, 6)]
        with sh.metal():
            sh.tube(np.array(rim + rim[:1]), [(.026, .026)] * (len(rim) + 1), 'gilt', 5, (1, 9), caps=(False, False), up=(1, 0, 0), col=g * 1.15); sh.tube([P(0, t, .022) for t in np.linspace(.02, .98, 7)], [(.030, .012)] * 7, 'gilt', 5, (.4, 4), up=(1, 0, 0), col=g); [sh.tube([P(u, t, .018) for u in np.linspace(-.97, .97, 9)], [(.022, .009)] * 9, 'gilt', 4, (.4, 3), up=(0, 0, 1), col=g) for t in (.20, .80)]; [sh.ball(P(u, t, .026), .017, 'gilt', 6, 4, col=g * 1.3) for t in (.20, .80) for u in (-.72, -.36, .36, .72)]
            sh.ball(P(0, .5, .0), (.055, .155, .155), 'gilt', 14, 8, (2, 1), col=g); a = np.linspace(0, 2 * pi, 15)[:-1]; I0 = sh.pts(np.array([V(.150 - .10 * .0, cos(t) * .11, .018 * 0 + sin(t) * .11 + P(0, .5, 0)[2]) for t in a])); I1 = sh.pts(np.array([V(.172, 0, P(0, .5, 0)[2])])); [sh.face([I0 + j, I0 + (j + 1) % 14, I1], [sh.uvat('d-crown', .5 + .48 * cos(a[q_]), .5 + .48 * sin(a[q_])) for q_ in (j, (j + 1) % 14)] + [sh.uvat('d-crown', .5, .5)]) for j in range(14)]; hoop(sh, V(.150, 0, P(0, .5, 0)[2]), .112, .014, 'gilt', 14, 4, rep=(2, .3), axis=(1, 0, 0), col=g * 1.3)
    o.append((sh, 820)); hb = Form('staff'); st = ink('rime', '#a7b2bd')
    with K.held(hb, 'R'):
        K.pole(hb, -1.02, 1.12, .024, 'wood', ink('wood', '#33261c'), 7, rep=(1, 7)); K.grip(hb, -.12, .12, .029, col=ink('leather', '#4d2024'))
        with hb.metal():
            hb.lathe([(-1.10, .004), (-1.0, .030), (-.94, .026)], 'gilt', 7, (1, .4), col=g); hb.lathe([(.96, .026), (.98, .038), (1.20, .038), (1.24, .024)], 'gilt', 8, (1, .6), col=g)
            with hb.edge(25): axehead(hb, 1.10, 1.30, st, back=.09)
            K.blade(hb, 1.22, .40, .070, .022, 'rime', st, edge=st * 1.3, tip=.30, n=6)
        [hb.ribbon([V(0, .03, .95), V(x, .06, .88), V(x * 1.5, .05, .68)], .045, .004, 'royal', V(0, 1, 0), (.3, .4), soft=5, caps=False) for x in (-.03, .035)]
    o.append((hb, 420)); return frosty(o, ('surskirt', 'cape'), .3, .9, .35, seed=17)
# ================================================================ the frost witch
def antler(m, s, k=1., col='#8d7d62', root=(.050, .045, .175)):
    """One half of a stag's antlers, used as a comb."""
    c = ink('oldbone', col); x, y, z = root; B_ = [V(s * x, y, z), V(s * (x + .09 * k), y + .05 * k, z + .11 * k), V(s * (x + .20 * k), y + .05 * k, z + .24 * k), V(s * (x + .24 * k), y + .0, z + .40 * k), V(s * (x + .20 * k), y - .05 * k, z + .54 * k)]; P = spline(B_, 12); m.tube(P, [.021 * k * (1 - .8 * (i / 11) ** 1.5) + .003 for i in range(12)], 'oldbone', 6, (1, 4), col=c * np.linspace(.75, 1.25, 12)[:, None])
    for i, d, L in ((2, (.2, -.8, .6), .15), (5, (.9, -.3, .5), .17), (7, (.95, .1, .6), .18), (9, (.8, -.2, .9), .13)): p = P[i]; e = norm(V(s * d[0], d[1], d[2])); m.tube([p, p + e * L * .5 * k + V(0, 0, -.006), p + e * L * k + V(0, 0, .03 * k)], [.014 * k, .010 * k, .002], 'oldbone', 5, (.4, 1), (False, False), col=np.array([c * .95, c * 1.1, c * 1.35]))
def shaggy(m, T, rows, L, w, mat, col, seed=1, n=18, a0=0., a1=1., lift=.02):
    """Tufts of long fur in rows over a surface T(a, t)."""
    q = np.random.default_rng(abs(int(seed)))
    for t in rows:
        for i in range(n): a = a0 + (a1 - a0) * (i + .5 + q.uniform(-.3, .3)) / n; p = T(a, t); N_ = norm(V(p[0], p[1], 0)); d = norm(V(N_[0] * .45, N_[1] * .45, -1)); l = L * q.uniform(.7, 1.2); m.tube([p + N_ * lift * .2 + V(0, 0, .02), p + N_ * lift + d * l * .4, p + N_ * lift * .5 + d * l], [(w, w * .45), (w * .85, w * .4), (.003, .003)], mat, 5, (.5, .7), (False, False), up=N_, col=np.array([col * .8, col, col * 1.3]) * q.uniform(.8, 1.25))
def frostwitch(S):
    """An old woman of the mountains who stayed when the king's folk went: furs, white braids, antlers for a comb, the winter in a lantern."""
    W, R, K, J = S.W, S.R, S.K, S.J; b = 'stout'; f = 'frostwitch'; fur = ink('fur', '#54473d'); fur2 = ink('fur', '#6b6057'); wn = '#453243'; o = [PE.head(S, f, b, 980), PE.hands(S, f, b, 420), PE.wraps(S, b, (1.56, 1.72, 1.88), '#6f6863'), PE.shoes(S, b, '#3a2d25', .34, 250, cuff=(.09, 'fur', fur, .024))] + PE.shirt(S, b, 'wool', wn, .018, sleeves=(0, 1.66), rag=.07, soff=(.026, .060), tris=(200, 260))
    o.append(PE.skirt(S, b, 'hide', '#4f433a', .12, (.36, .345), k=9, amp=.15, off=.022, rag=.10, tris=480, nt=7, rep=(5, 4), dark=.62)); ov = PE.skirt(S, b, 'wool', wn, .46, (.345, .325), (10, 34), 8, .14, .036, rag=.12, tris=380, nt=5, rep=(5, 2.5), name='overskirt', trim=None); o.append(ov); o.append(PE.belt(S, b, '#3a2c24', z=1.09, h=.060, off=.046, buckle='oldbone', tris=140, sag=.02))
    c = Form('furcape', R.mantle); T = W.on_shoulders(.050, -176, 176, low=1.04, k=8, amp=.05); W.cloth(c, T, 'fur', 24, 5, fur, lining=('hide', fur * .4), rep=(5, 1.4), lrows=2); shaggy(c, T, (.42, .70, .97), .17, .034, 'fur', fur, 4, 19, lift=.03); W.collar(c, b, .07, .050, .045, 'fur', fur2, fur * .4, n=14, z0=1.53); shaggy(c, W.on_shoulders(.075, -165, 165, low=.30, k=6, amp=.0), (.62,), .10, .030, 'fur', fur2 * 1.25, 6, 17, lift=.03); o.append((c, 1300))
    def hr(m, F, H, O):
        k = ink('hair', '#b4bcc2'); H.cap(m, F, [(0, .86), (24, .82), (48, .64), (72, .42), (100, .18), (180, .06)], .024, k, 24, 7, rep=(7, 1)); [H.lock(m, [H.on_head(F, s * 12, .90, .018), H.on_head(F, s * 46, .72, .034), H.on_head(F, s * 74, .40, .034), H.on_head(F, s * 84, .12, .030)], .060, .018, k * q, soft=8, n=6) for s, q in ((-1, .9), (1, 1.05))]
        for s in (-1, 1): p = H.on_head(F, s * 84, .14, .030); H.braid(m, [p, p + V(s * .022, -.045, -.10), p + V(s * .022, -.085, -.24), p + V(s * .004, -.095, -.42)], .050, k, 7, rings=(3, 9), ringmat='oldbone')
        q = np.random.default_rng(2); [H.lock(m, [H.on_head(F, t, .30, .030), H.on_head(F, t, .05, .036) + V(0, .02, -.04), H.on_head(F, t, .0, .05) + V(0, .03, -.22 - q.uniform(0, .1))], .060, .014, k * q.uniform(.75, 1.1), soft=6, n=5) for t in (130, 155, 180, -155, -130)]
    o.append(PE.hair(S, f, hr, 900)); cm = Form('comb', R.rigid('head'))
    with S.B.headspace(cm), cm.at((0, .010, 1.80), rx(-8)): [antler(cm, s, .92) for s in (-1, 1)]; ob = ink('oldbone', '#9a8a6c'); cm.tube([(-.095, .03, .150), (-.05, .042, .186), (0, .046, .196), (.05, .042, .186), (.095, .03, .150)], [(.016, .020)] * 5, 'oldbone', 6, (.4, 2), soft=9, col=ob); icicles(cm, [(s * x, y, z) for s in (-1, 1) for x, y, z in ((.19, .08, .33), (.25, .08, .42), (.33, .04, .45), (.28, .04, .53))], .10, .010, 9); [cm.ball((s * .085, -.01, .165), (.018, .016, .018), 'glow', 6, 4, col=lin('#8fd0ff')) for s in (-1, 1)]
    o.append((cm, 620)); nk = Form('beads', R.torso); T3 = W.on_trunk(b, .070, 1.24, 1.52, -60, 60)
    for i in range(9): a = .5 + (i - 4) * .085; p = T3(a, .95 - .70 * ((i - 4) / 4) ** 2); (nk.ball(p, (.017, .015, .017), 'oldbone', 6, 4, col=ink('oldbone', '#a3957a')) if i % 2 else spike(nk, p + V(0, 0, .02), (0, -.1, -1), .075, .013, ink('oldbone', '#b3a68a'), mat='oldbone', n=5))
    o.append((nk, 180)); l = Form('lamp', bone_rig(S, 'lamp')); g = R.sd('grip', 1) + V(0, 0, -.03)
    with l.at(g): l.tube([(0, 0, .03), (0, 0, -.045)], .006, 'rust', 4, (.2, .5)); lamp_(l)
    l.meta.update(dark=.15, cull=False); o.append((l, 420)); return frosty(o, ('skirt', 'overskirt'), .1, .8, .6, seed=19)
def lamp_(m):
    """A cage of iron and antler round a lump of ice that shines."""
    fr = ink('rime', '#59626c')
    with m.at((0, 0, -.045)):
        with m.metal(): hoop(m, (0, 0, -.02), .026, .007, 'rime', 8, 4, rep=(1, .2), axis=(0, 1, 0), col=fr); m.lathe([(-.120, .095), (-.100, .088), (-.065, .035), (-.045, .016), (-.042, 0)], 'rime', 7, (2, 1), col=fr); m.lathe([(-.360, 0), (-.358, .078), (-.335, .092), (-.318, .080)], 'rime', 7, (2, 1), col=fr); [m.tube([V(cos(a) * .080, sin(a) * .080, -.33), V(cos(a) * .100, sin(a) * .100, -.22), V(cos(a) * .080, sin(a) * .080, -.11)], .009, 'rime', 4, (.2, 1), (False, False), soft=5, col=fr) for a in np.arange(5) * 2 * pi / 5]
        m.ball((0, 0, -.235), (.055, .055, .075), 'dot-blue', 9, 6, (2, 1), col=white(1.1)); cluster(m, (0, 0, -.325), (0, 0, 1), .17, .034, 6, 30, 5, white(1.2)); icicles(m, [(cos(a) * .070, sin(a) * .070, -.35) for a in np.arange(6) * 1.05], .10, .011, 2)
