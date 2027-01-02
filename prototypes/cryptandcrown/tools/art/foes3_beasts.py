"""Act 3: the king's hounds left out in the snow, the white crows of the pass, and the giant of the ice cave."""
import math
import numpy as np
from hk_math import V, norm, rx, ry, rz, aim
from form import Form, lin, smooth, spline
from foes_atlas import FACES
import foes_beasts as BE, foes_people as PE, foes_fenkin as FK
from foes_bones import ink
from foes3_host import white, DEEP, hoop, spike, cluster, icicles, sheet, frosty, shaggy
sin, cos, pi = math.sin, math.cos, math.pi
def icehound(S):
    """Starved, ash-grey, black about the jaws; the frost went in along the spine and came out again as spikes."""
    R = S.R; o = BE.hound(S, ink('fur', '#50565e'), ink('hair', '#5a6068'), '#9fe2ff', True); out = []
    for m, t in o:
        if m.name in ('head', 'jaw', 'front', 'back', 'paws', 'body'):
            P, C = np.array(m.v, float), np.array(m.c, float); k = np.ones(len(P))
            if m.name in ('head', 'body', 'jaw'): k = 1 - .58 * smooth(-P[:, 1], .66, .84)
            if m.name in ('front', 'back', 'paws'): k = 1 - .50 * (1 - smooth(P[:, 2], .12, .55))
            m.c = list(C * k[:, None])
        out.append((m, t))
    i = Form('ice', R.torso); q = np.random.default_rng(5)
    for n, y in enumerate(np.linspace(.50, -.34, 12)):
        z = float(np.interp(y, [-.38, -.29, -.18, -.04, .10, .24, .38, .50, .585], [.967, .945, .937, .920, .903, .885, .895, .895, .865])) - .02; u = 1 - abs(y + .12) / .75; L = (.13 + .22 * u) * (1.12 if n % 2 else .8); spike(i, (0, y, z), (q.uniform(-.22, .22), .55, 1), L, .030 + .018 * u, seed=n); [spike(i, (s * .055, y + .02, z - .03), (s * .75, .55, .8), L * .55, .024, seed=n + 20 * s) for s in (-1, 1) if n % 2]
    sheet(i, (0, -.18, .905), (.105, .17, .050), 3, n=10); sheet(i, (.02, .30, .872), (.080, .12, .035), 7, n=10)
    with i.on(R.rigid('jaw')): icicles(i, [(s * x, y, .925) for s in (-1, 1) for x, y in ((.022, -.86), (.036, -.76), (.048, -.68))], .09, .009, 3)
    i.meta.update(cull=False, dark=.2); out.append((i, 900)); return out
def snowcrow(S):
    """As big as a goose and white as the pass, but for the black beak, the black feet and the black ends of the wings."""
    o = BE.crow(S, ink('feather', '#747d87'), ink('bone', '#1f2126'), '#ff8a3a', ink('leather', '#1f2023'), ink('feather', '#868e97')); dk = ink('feather', '#1d2026')
    for m, t in o:
        if m.name not in ('wings', 'tail', 'body', 'ruff'): continue
        P, C = np.array(m.v, float), np.array(m.c, float)
        if m.name == 'wings': k = np.clip(smooth(np.abs(P[:, 0]), .40, .54) + smooth(P[:, 1], .08, .17) * .95, 0, 1)
        elif m.name == 'tail': k = smooth(P[:, 1], .28, .40)
        else: k = .55 * smooth(-P[:, 1], .24, .31) if m.name == 'body' else np.zeros(len(P))
        m.c = list(C * (1 - k[:, None]) + dk * k[:, None])
    return o
def hound_pool():
    """The hounds' own moves, and a howl that calls the others."""
    P = BE.hound_pool(); S = P.S; J, play = S.J, S.R.play; b = dict(root=[0, 0, -.045, 3, 0, 0], sp=[2, 0, 0], ch=[2, 0, 0], nk=[20, 0, 0], hd=[-20, 0, 0], jaw=[10], tl=[2, 0, -10, 7, 0], **BE.feet(J, .07)); h = dict(root=[0, .06, -.06, -9, 0, 0], sp=[-4, 0, 0], ch=[-4, 0, 0], nk=[-26, 0, 0], hd=[-34, 0, 0], jaw=[34], tl=[-10, 0, -16, 3, 0])
    P.add('hn_howl', play([(0, 's', {}), (9, 's', dict(root=[0, .08, -.10, 4, 0, 0], nk=[30, 0, 0], hd=[-4, 0, 0], jaw=[4])), (20, 's', h), (30, 'l', dict(h, hd=[-37, 0, 7], jaw=[38])), (42, 'l', dict(h, hd=[-37, 0, -7], jaw=[36])), (56, 's', {})], b, 57), hit=20, src='head'); return P
# ================================================================ the ice giant
def icegiant(S):
    """Blue-grey and slow, older than the kingdom: a hide apron, rags of fur, a whole young pine for a club, and a beard he has not broken off for a hundred winters."""
    W, R, B, J = S.W, S.R, S.B, S.J; b = 'big'; f = 'icegiant'; sk = ink('deadskin', '#56687a'); hd = ink('hide', '#51402f'); fur = ink('fur', '#4b4038'); o = [PE.head(S, f, b, 1100), PE.hands(S, f, b, 560, 'deadskin', '#56687a', .002)]
    m = Form('trunk', R.torso); W.bodice(m, b, .002, 'deadskin', sk, n=26, zs=[.98, 1.05, 1.12, 1.20, 1.28, 1.36, 1.43, 1.49, 1.535, 1.57], rep=(5, 3)); P, C = np.array(m.v), np.array(m.c); m.c = list(C * (1 + .30 * (1 - smooth(-P[:, 1], .05, .18)) * 0 + .22 * smooth(P[:, 2], 1.3, 1.5) - .16 * np.exp(-((P[:, 0]) / .03) ** 2) * (P[:, 1] < 0))[:, None]); o.append((m, 620))
    a = Form('arms', R.arm)
    with a.both(R.SWAP): B.sleeve(a, b, np.linspace(-.28, 2.05, 13), .002, 'deadskin', 12, (3, 6), col=sk)
    o.append((a, 520)); l = Form('legs', R.leg)
    with l.both(R.SWAP): B.legtube(l, b, np.linspace(.99, .10, 9), .002, 'deadskin', 11, (3, 4), col=sk * .92); K = [(z * 1.0, h + .004, t - .0, w + .004) for z, h, t, w in B.FOOT]
    o.append((l, 360)); ft = Form('feet', R.leg)
    with ft.both(R.SWAP):
        with ft.at((.190 - .125 * 1.42, 0, 0), None, (1.42, 1.25, 1.35)): B.foot(ft, K, 'deadskin', 12, (2, 1), col=sk * .8)
        for i in range(4): x = .125 + .062 * i; ft.ball((x, -.265 + .022 * abs(i - 1.2), .028), (.036, .050, .030), 'deadskin', 7, 5, col=sk * .85); ft.ball((x, -.305 + .022 * abs(i - 1.2), .036), (.020, .016, .012), 'oldbone', 5, 3, col=ink('oldbone', '#39393d'))
        B.legtube(ft, b, [.40, .395, .30, .18, .175], [.010, .048, .056, .050, .01], 'fur', 11, (2, 1.2), col=fur); [hoop(ft, V(.184, .004, z), (.150, .150), .012, 'leather', 12, 4, rep=(4, .3), col=ink('leather', '#7a6244')) for z in (.24, .33)]
    o.append((ft, 620)); k = PE.skirt(S, b, 'hide', '#51402f', .44, (.405, .360), k=7, amp=.14, off=.030, rag=.16, tris=520, na=30, nt=6, rep=(5, 2.2), name='apron', dark=.6, lining=('hide', hd * .4)); o.append(k); bt = Form('beltfur', R.skirt); U = W.on_skirt(b, .070, 1.17, .98, (.36, .32), (0, 0), 7, .04); W.cloth(bt, U, 'fur', 26, 3, fur, lining=('fur', fur * .4), close=True, rep=(5, .8), lrows=1); shaggy(bt, U, (.55,), .20, .042, 'fur', fur, 5, 24, lift=.03)
    Q = [U(t, .40) + 0 for t in np.linspace(0, 1, 25)]; bt.tube(np.array(Q) * V(.985, .985, 1), [.024] * 25, 'rope', 6, (.5, 16), caps=(False, False), up=(0, 0, 1), col=ink('rope', '#7d6a48')); o.append((bt, 820))
    for i, (x, kk) in enumerate(((-.20, 1.), (.02, 1.2), (.17, .9))):                        # what hangs at the belt: skulls of goats
        p = U((math.degrees(math.atan2(x, 1)) / 360) % 1, .6); s_ = Form('trophy', R.skirt); c = ink('oldbone', '#9a927c')
        with s_.at(p + V(0, -.05, -.06), None, kk): s_.tube([(0, 0, .05), (0, -.025, 0), (0, -.040, -.075), (0, -.035, -.115)], [(.040, .034), (.046, .038), (.026, .024), (.016, .014)], 'oldbone', 7, (1, 1), col=c); [(s_.ball((s * .024, -.050, .0), (.013, .010, .014), 'void', 5, 3), s_.tube([(s * .025, .0, .045), (s * .075, .01, .085), (s * .125, .03, .060), (s * .135, .03, .010)], [.016, .014, .010, .002], 'oldbone', 5, (.4, 1), col=c * .6)) for s in (-1, 1)]
        s_.w = [np.array([R.B['hips'], R.B['hips'], 0.])] * len(s_.v); o.append((s_, 170))
    c = Form('pelt', R.sides(lambda P, s, S_: R.torso(P))); T = W.on_trunk(b, .040, 1.08, 1.545, -180, 180)                 # a pelt over the right shoulder and across the breast
    def sash(a, t): a, t = np.broadcast_arrays(np.asarray(a, float), np.asarray(t, float)); az = a * 360 - 180; mid = .46 + .40 * np.sin(np.radians(az) + .15); return T(np.clip(a, 0, 1), np.clip(mid + (t - .5) * .46, .0, 1.))
    W.cloth(c, sash, 'fur', 30, 3, fur * 1.15, lining=('hide', hd * .4), close=True, rep=(6, 1), lrows=1); shaggy(c, sash, (.35, .95), .17, .040, 'fur', fur * 1.2, 8, 30, lift=.035); o.append((c, 1050)); w = Form('wraps', R.arm)
    with w.both(R.SWAP): [B.sleeve(w, b, [t, t + .02, t + .13, t + .15], [.004, .018, .018, .004], 'leather', 11, (3, .4), col=ink('leather', '#4b3626') * q) for t, q in ((1.28, 1.), (1.46, .85), (1.64, 1.05))]
    o.append((w, 240)); ic = Form('ice', None)
    for s, K_ in ((1, 'L'), (-1, 'R')):
        with ic.on(R.rigid('shoulder' + K_)): sh = J['sh'] * V(s, 1, 1); g = 1. if s > 0 else .72; sheet(ic, sh + V(s * .0, .02, .095), (.165 * g, .165 * g, .075), 3 + s, n=12); cluster(ic, sh + V(s * .04, .05, .125), (s * .5, .45, 1), .40 * g, .066 * g, 6, 40, 11 + s); cluster(ic, sh + V(-s * .05, -.06, .12), (s * .1, -.5, 1), .22 * g, .046, 4, 40, 15 + s)
        with ic.on(R.rigid('fore' + K_)): e, r_ = J['el'] * V(s, 1, 1), J['wr'] * V(s, 1, 1); d = norm(r_ - e); cluster(ic, e + V(s * .04, .06, .02), (s * .6, .9, .2), .20, .042, 4, 40, 21 + s); icicles(ic, [e + d * t + V(0, .05, -.07) for t in (.06, .14, .22)], .17, .016, 2 + s)
    with ic.on(R.rigid('chest')): cluster(ic, (0, .25, 1.45), (0, .8, .9), .34, .060, 6, 46, 31); cluster(ic, (.10, .25, 1.28), (.3, 1, .4), .24, .050, 5, 46, 35); sheet(ic, (.02, .235, 1.38), (.17, .07, .17), 9, n=11)
    ic.meta.update(cull=False, dark=.2); o.append((ic, 1500))
    def hr(m, F, H, O):
        k_ = ink('hair', '#8b99a5'); H.cap(m, F, [(0, .90), (30, .84), (60, .60), (90, .36), (130, .22), (180, .14)], .018, k_ * .8, 24, 7, rep=(6, 1)); r = np.random.default_rng(3)
        for i in range(15): th = 62 + 236 * i / 14; th = th if th <= 180 else th - 360; H.lock(m, [H.on_head(F, th, .62, .014), H.on_head(F, th, .30, .040), H.on_head(F, th, .05, .045) + V(0, .02, -.04 - r.uniform(0, .10))], .070, .020, k_ * r.uniform(.7, 1.15), soft=5, n=5)
        H.beard(m, F, lambda a: .16 + .22 * smooth(abs(a), 30, 75), lambda a, q: .016 + .03 * q, k_ * .7, nt=5, na=14); H.moustache(m, F, k_ * 1.1, .070, .022, .08, out=.018)
        for s in (-1, 1): H.lock(m, [H.on_head(F, s * 8, .60, .018), H.on_head(F, s * 24, .625, .034), H.on_head(F, s * 44, .58, .018)], .034, .020, k_, soft=5, n=5)
    o.append(PE.hair(S, f, hr, 1000)); be = Form('beard', R.rigid('head')); F = FACES[f]; r = np.random.default_rng(6)
    with B.headspace(be):
        for i in range(15): th = -72 + 144 * (i + r.uniform(-.25, .25)) / 14; p = S.H.on_head(F, th, .10 + .12 * abs(th) / 72, .030); e = norm(V(p[0] * .9, p[1] * .9, -.28)); L = (.40 - .24 * (abs(th) / 72) ** 1.3) * r.uniform(.55, 1.15); q = DEEP(r.uniform(.60, .98)); wd = r.uniform(.85, 1.5); be.tube([p + V(0, 0, .03), p + e * L * .42 + V(0, -.01, -.02), p + e * L * .72 + V(0, 0, -L * .32), p + e * L * .78 + V(0, .02, -L * .80)], [(.030 * wd, .026), (.027 * wd, .023), (.017 * wd, .015), (.002, .002)], 'glacier', 5, (.35, .9), (False, False), col=np.array([q * .7, q * .9, q * 1.15, q * 1.5]))
        [spike(be, S.H.on_head(F, th, .86, .004), (sin(math.radians(th)), .15, 1.1), L, .024, seed=i) for i, (th, L) in enumerate(((-62, .15), (-34, .11), (58, .17), (30, .10), (88, .13), (-92, .12)))]
    be.meta.update(cull=False, dark=.2); o.append((be, 560)); return frosty(o, ('apron',), .35, .95, .45, seed=33) + [(club(S), 620), (boulder(S), 420)]
def club(S):
    m = Form('staff'); bk = ink('bark', '#4d4136'); wd = ink('wood', '#9a7a52'); q = np.random.default_rng(4)
    with S.K.held(m, 'R'):
        m.tube([(0, 0, -.34), (0, 0, -.30), (.005, 0, 0), (-.008, .008, .35), (.012, 0, .72), (0, -.010, 1.05), (.006, 0, 1.24), (.0, 0, 1.30)], [(.034, .034), (.048, .046), (.052, .050), (.070, .066), (.098, .092), (.125, .120), (.118, .112), (.07, .07)], 'bark', 10, (2, 5), col=bk * np.array([1, .8, .75, .9, 1, 1.1, 1.15, 1.2])[:, None]); S.K.grip(m, -.16, .14, .057, col=ink('leather', '#3a2b20')); m.tube([(0, 0, -.355), (0, 0, -.33)], [(.030, .030), (.036, .034)], 'wood', 8, (.5, .5), col=wd)
        for i in range(9):                                                     # stumps of boughs
            a = i * 2.4; z = .42 + .095 * i; r0 = .062 + .07 * (z - .35); d = V(cos(a), sin(a), .55); p = V(cos(a) * r0, sin(a) * r0, z); m.tube([p, p + d * .07, p + d * q.uniform(.10, .16)], [(.030, .028), (.022, .020), (.014, .013)], 'bark', 6, (.5, .6), col=bk * 1.15)
        sheet(m, (-.03, -.02, 1.16), (.140, .135, .14), 8, n=11); cluster(m, (-.02, -.02, 1.27), (0, 0, 1), .26, .055, 6, 52, 9); [cluster(m, (cos(a) * .12, sin(a) * .12, z), (cos(a), sin(a), .25), .17, .042, 3, 36, int(z * 50)) for a, z in ((.3, 1.05), (2.4, .98), (4.2, 1.12), (5.3, .88))]
    m.meta.update(cull=False, dark=.25); return m
def boulder(S):
    """A block of the glacier as big as his own head and shoulders; only there while he throws."""
    i = S.X['boulder']; m = Form('boulder', lambda P: np.tile([i, i, 0.], (len(P), 1))); g = S.R.sd('grip', 1)
    with m.at(g): sheet(m, (0, 0, 0), (.27, .25, .23), 12, DEEP(.95), n=12, rows=8, amp=.30); [cluster(m, V(*d) * .17, d, .17, .060, 3, 40, k) for k, d in enumerate(((1, .2, .4), (-.8, .5, .5), (.1, -1, .2), (-.2, .3, -1), (0, .2, 1)))]
    m.meta.update(cull=False, dark=.3); return m
