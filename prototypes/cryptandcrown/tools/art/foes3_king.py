"""Act 3: the captain of the guard, and King Aldred the Second with and without his mended crown; the king's own skeleton and moves (kg_)."""
import math
import numpy as np
from hk_math import V, norm, rx, ry, rz, aim
from form import Form, lin, smooth, spline
from foes_atlas import FACES
import foes_rigs as G, foes_people as PE, foes_town as TO, foes_big as BG
from foes_shop import shop
from foes_bones import ink
from foes_clips import more, add, go, breathe
from foes3_moves import room
from foes3_host import white, hoop, spike, cluster, icicles, sheet, frosty, shaggy, greathelm, platearms, platelegs, GILT, GILT2
sin, cos, pi = math.sin, math.cos, math.pi
BLACK, COLD = '#3b3e47', '#8dffd6'                                          # his armour; the light in the hall
# ================================================================ the captain
def guardcaptain(S):
    """Three metres of black and gold plate that never left its post; a strip of the old banner for a cloak, an axe made for two."""
    W, R, B, K, J = S.W, S.R, S.B, S.K, S.J; b = 'big'; bl = ink('blackplate', BLACK); g = ink('gilt', GILT); o = [greathelm(S, 1.18, '#6a2226', 1100, 'blackplate', BLACK, COLD)] + platearms(S, b, BLACK, 'blackplate', 620, 1.55) + platelegs(S, b, BLACK, 'blackplate', tris=(620, 0), k=1.4, feet=False)
    h = Form('horns', R.rigid('head'))                                       # the two wings of gilt on the helm
    with B.headspace(h), h.at((0, .008, 1.80), None, 1.18), h.metal():
        for s in (-1, 1):
            for i, (a, L) in enumerate(((20, .30), (44, .24), (68, .17))): d = V(s * sin(math.radians(a)) * .75, .30, cos(math.radians(a))); p = V(s * .150, .01, .085 - .035 * i); h.tube([p, p + d * L * .45 + V(s * .035, 0, 0), p + d * L], [(.034, .009), (.028, .008), (.002, .002)], 'gilt', 5, (.3, 1), (False, False), up=(0, 1, 0), col=g * (1.25 - .12 * i))
            h.ball((s * .152, .01, .055), (.022, .036, .036), 'gilt', 8, 5, col=g * 1.2)
    o.append((h, 320)); n = Form('neck', R.sides(lambda P, s, S_: R.torso(P))); W.collar(n, b, .120, .030, .040, 'blackplate', bl, bl * .4, n=16, z0=1.53, trim='goldtrim', tcol=ink('goldtrim', '#94763f')); o.append((n, 260)); m = Form('cuirass', R.torso); W.bodice(m, b, .030, 'blackplate', bl, n=24, zs=[1.04, 1.10, 1.17, 1.25, 1.33, 1.41, 1.48, 1.53, 1.56], rep=(4, 2)); o.append((m, 560)); br = Form('breast', R.torso); W.breast(br, b, .050, 'blackplate', bl * 1.15, z0=1.14, z1=1.50, a=64, trim='goldtrim', tcol=ink('goldtrim', '#94763f'), n=14, rep=(1.6, 1.4)); o.append((br, 760))
    bd = Form('crest', R.torso); T = W.on_trunk(b, .070, 1.12, 1.52, -46, 46); cn = np.linspace(-1, 1, 7); Q = np.array([[T(.5 + x * .28, .40 - t * .30) for x in cn] for t in cn])
    with bd.metal(): W.line(bd, T, [(.5 + .30 * sin(a), .40 + .32 * cos(a)) for a in np.linspace(0, 2 * pi, 17)], .030, 'gilt', g * 1.25, lift=.012); [W.line(bd, T, [(.5 + s * (.33 + .17 * q), .52 - .46 * q ** .8) for q in np.linspace(0, 1, 7)], .030, 'gilt', g * 1.2, lift=.004) for s in (-1, 1)]
    bd.grid(Q + V(0, -.010, 0), 'd-crown', np.linspace(.03, .97, 7), np.linspace(.03, .97, 7), col=white(.95)); o.append((bd, 300))
    ar = Form('sleeves', R.arm)
    with ar.both(R.SWAP): B.sleeve(ar, b, [-.25, -.05, .25, .7, 1.1, 1.6], .012, 'mail', 9, (4, 5), col=ink('mail', '#3c4048'))
    o.append((ar, 130)); p = Form('pauldrons', R.rigid('shoulderL')); W.pauldron(p, 'LR', .205, 4, 'blackplate', bl * 1.1, 'goldtrim', ink('goldtrim', '#a08046'), drop=.080, n=12, follow=.35, rise=.05, trimw=.026, lift=.02); o.append((p, 1100))
    sp = Form('spikes', None)
    for s, k_ in ((1, 'L'), (-1, 'R')):
        with sp.on(R.rigid('shoulder' + k_)), sp.metal(): q = J['sh'] * V(s, 1, 1); sp.ball(q + V(s * .05, -.02, .185), (.062, .062, .034), 'gilt', 9, 5, col=g); [sp.tube([q + V(s * (.05 + .05 * i), .0 + .03 * i, .175 - .035 * i), q + V(s * (.09 + .10 * i), .03 + .05 * i, .36 - .06 * i)], [(.026, .026), (.002, .002)], 'gilt', 6, (.3, .6), (False, False), col=g * 1.25) for i in (-1, 0, 1)]
    o.append((sp, 260)); o.append(PE.skirt(S, b, 'mail', '#3c4048', .50, (.385, .345), k=8, amp=.08, off=.030, tris=420, na=28, nt=4, rep=(9, 4), name='mailskirt')); fl = Form('tassets', R.skirt)
    for i, (z0, z1, hm) in enumerate(((1.13, .98, (.345, .300)), (1.01, .84, (.375, .330)), (.88, .70, (.400, .352)))): U = W.on_skirt(b, .070 - .004 * i, z0, z1, hm, (10 + 4 * i, 14 + 6 * i), 9, .02); W.cloth(fl, U, 'blackplate', 26, 2, W.grad(bl * 1.15, bl * .9, 3), lining=('blackplate', bl * .3), rep=(5, .5), lrows=1); W.line(fl, U, [(a, .93) for a in np.linspace(.01, .99, 22)], .022, 'goldtrim', ink('goldtrim', '#a08046'), lift=.004)
    o += [(fl, 900), PE.belt(S, b, '#2c2320', 1.125, .075, .088, 'gilt', tris=190, bw=.12)]; tb = Form('tabard', R.skirt); U = W.on_skirt(b, .095, 1.10, .30, (.40, .36), (0, 0), 6, .05, rag=W.ragged(4, 9, .14)); F = lambda a, t: U(1. + (np.asarray(a) - .5) * (.15 + .03 * np.asarray(t)), t); W.cloth(tb, F, 'royal', 8, 8, white(.80), lining=('wool', ink('wool', '#2b2228')), rep=(.8, 1.6), lrows=2); [W.line(tb, F, [(x, t) for t in np.linspace(0, .84, 7)], .026, 'goldtrim', ink('goldtrim', '#94763f'), lift=.003) for x in (.05, .95)]; o.append((tb, 340))
    # the banner he would not burn: torn off its pole, pinned under both shoulder plates
    c = Form('cape', R.cape); W.cloak(c, 'royal', white(.84), .10, lining=('wool', ink('wool', '#2b2228')), na=18, nt=11, off=.085, rag=W.ragged(21, 18, .22), wide=(.25, .47), k=6, amp=.07, rep=(3, 4)); o.append((c, 900)); S_ = W.on_back(.100, .10, (.25, .47), 6, .07, None); e = Form('emblem', R.cape); e.grid(np.array([[S_(.5 - x * .24, .46 - z * .19) for x in cn] for z in cn]), 'd-crown', np.linspace(.03, .97, 7), np.linspace(.03, .97, 7), col=white(1.0)); W.line(e, S_, [(a, .085) for a in np.linspace(.04, .96, 9)], .050, 'goldtrim', ink('goldtrim', '#a08046'), lift=.008); o.append((e, 130))
    f = Form('boots', R.leg); k_ = ink('leather', '#1f1b1a')
    with f.both(R.SWAP):
        with f.at((.190 - .125 * 1.42, 0, 0), None, (1.42, 1.25, 1.35)):
            B.foot(f, [(z + .010, h_ + .010, t_ - .008, w + .006) for z, h_, t_, w in B.FOOT], 'leather', 12, (2, 1), col=k_); B.foot(f, [(0, .086, -.216, .066), (.018, .090, -.222, .070), (.022, .08, -.21, .060)], 'worn', 12, (2, .3), col=ink('worn', '#151212'))
            with f.metal(): [f.tube([V(x0, -.04 - .050 * i, .088 - .022 * i), V(.125, -.05 - .050 * i, .125 - .024 * i), V(x1, -.04 - .050 * i, .088 - .022 * i)], [(.026, .007)] * 3, 'blackplate', 5, (.3, .5), soft=5, col=bl * (1.2 - .1 * i)) for i in range(4) for x0, x1 in ((.062, .188),)]; f.tube([V(.125, -.19, .05), V(.125, -.25, .035), V(.125, -.30, .05)], [(.050, .030), (.032, .020), (.002, .002)], 'gilt', 6, (.3, .4), (False, False), col=g)
        B.legtube(f, b, np.array([.13, .20, .30, .40]), [.012] * 4, 'leather', 10, (2, 2), col=k_)
    o.append((f, 640)); ic = Form('ice', None)
    with ic.on(R.rigid('shoulderR')): q = J['sh'] * V(-1, 1, 1); cluster(ic, q + V(.02, .12, .13), (-.2, 1, .8), .26, .050, 5, 42, 3)
    with ic.on(R.rigid('chest')): cluster(ic, (.06, .30, 1.50), (.2, 1, .7), .20, .044, 4, 42, 5)
    ic.meta['cull'] = False; o.append((ic, 260)); return frosty(o, ('cape', 'tabard'), .1, .75, .35, seed=40) + [(greataxe(S), 900)]
def greataxe(S):
    """A double axe as tall as a man, one moon larger than the other."""
    from foes3_host import axehead
    m = Form('staff'); g = ink('gilt', GILT); st = ink('rime', '#9aa5b1'); bl = ink('blackplate', BLACK)
    with S.K.held(m, 'R'):
        [S.K.pole(m, z0, z1, .030, 'wood', ink('wood', '#2e241d'), 8, rep=(1, 1.5)) for z0, z1 in ((-.52, -.13), (.13, .37), (.63, 1.16))]; S.K.grip(m, -.14, .14, .037, col=ink('leather', '#4d2024')); S.K.grip(m, .36, .64, .037, col=ink('leather', '#4d2024'))
        with m.metal():
            m.lathe([(-.60, .004), (-.55, .034), (-.50, .048), (-.46, .034)], 'gilt', 8, (1, .5), col=g); [m.lathe([(z, .030), (z + .01, .044), (z + .035, .044), (z + .045, .030)], 'gilt', 8, (1, .3), col=g) for z in (.16, .30, .68)]
            with m.edge(25):
                axehead(m, .96, 1.85, st, back=.0, hook=False)
                with m.at((0, 0, 0), rz(180)): axehead(m, .96, 1.35, st * .95, back=.0, hook=False)
            m.box((.115, .20, .25), 'blackplate', (0, 0, .96), (.85, .85), bevel=.25, rep=(.5, .5), col=bl * 1.2); [m.ball((s * .060, 0, .96), (.016, .062, .062), 'gilt', 10, 5, col=g * 1.2) for s in (-1, 1)]; [m.ball((s * .074, 0, .96), (.012, .026, .030), 'glow', 7, 4, col=lin(COLD)) for s in (-1, 1)]; S.K.blade(m, 1.10, .30, .085, .030, 'rime', st, edge=st * 1.3, tip=.5, n=5)
        m.ribbon([V(.0, .05, .74), V(.02, .13, .66), V(-.01, .17, .50), V(.03, .15, .34)], .085, .004, 'royal', [V(1, 0, 0)] * 4, (.4, .8), soft=7, caps=False)
    m.meta['cull'] = False; return m
# ================================================================ the king
def king_shop():
    return G.headat(shop('king', J=G.WARJ, builds=G.WARB, head=1.10, sub=[('HS = 1.22 ', 'HS = 1.40 '), ('return .165 + .135 * t, .125 + .150 * t', 'return .215 + .125 * t, .165 + .140 * t')], legs=[(.99, .107, .004), (.80, .121, -.004), (.60, .136, -.012), (.535, .140, -.012), (.46, .142, -.004), (.36, .145, .010), (.24, .149, .014), (.10, .150, .016)]))
def crownform(S, reg):
    """The crown of Aldred, broken in three and mended with cold light: the seams shine."""
    m = Form('crown', reg); gd = ink('gold', '#7d642f'); n = 36; r = (.146, .170); hi = np.array([.075 + (  .085 if i % 6 == 0 else .030 if i % 6 == 3 else 0.) for i in range(n)]); a = 2 * pi * np.arange(n) / n; P = lambda t, z, d: V(sin(t) * (r[0] + d + z * .16), -cos(t) * (r[1] + d + z * .16), z)
    with S.B.headspace(m), m.at((0, .012, 1.885), rx(-7)), m.metal():
        m.grid(np.array([[P(t, -.035, .010) for t in a], [P(t, .035, .012) for t in a], [P(t, h, .008) for t, h in zip(a, hi)]]), 'gold', np.linspace(0, 5, n + 1), [0, .5, 1], close=True, col=np.array([gd, gd * 1.05, gd * 1.35])[:, None] * np.ones((3, n, 1))); m.grid(np.array([[P(t, -.035, -.006) for t in a], [P(t, h, -.004) for t, h in zip(a, hi)]]), 'gold', np.linspace(0, 5, n + 1), [0, 1], close=True, flip=True, col=gd * .5); hoop(m, (0, 0, -.030), (r[0] + .012, r[1] + .012), .012, 'gold', 24, 5, rep=(5, .3), col=gd * 1.1); hoop(m, (0, 0, .034), (r[0] + .018, r[1] + .018), .009, 'gold', 24, 5, rep=(5, .3), col=gd * 1.1)
        for i in range(0, n, 6): p = P(a[i], hi[i] + .010, .004); m.ball(p, (.013, .013, .014), 'gold', 7, 5, col=gd * 1.3); m.ball(P(a[i], .002, .020), (.016, .016, .018), 'gem', 7, 5, col=lin('#6e222a' if i % 12 == 0 else '#27465c'))
        for k in (.55, 2.75, 4.55): m.tube([P(k + d, z, .020) for d, z in ((0, -.042), (.05, -.01), (-.03, .025), (.04, .060), (0, .085))], [(.008, .006), (.011, .007), (.009, .006), (.010, .006), (.003, .003)], 'glow', 5, (.2, 1), (False, False), col=lin(COLD))
    m.meta.update(cull=False, dark=.5); return (m, 900)
def king_(S, crowned):
    W, R, B, K, J, X = S.W, S.R, S.B, S.K, S.J, S.X; b = 'bone'; f = 'king'; g = ink('gilt', '#94835f'); gt = ink('goldtrim', '#a08046'); nt = '#2e2933'; nc = ink('velvet', nt); o = [PE.head(S, f, b, 1500), PE.hands(S, f, b, 760, 'deadskin', '#7d7b7a')] + PE.shirt(S, b, 'velvet', nt, .040, sleeves=(0, 1.66), soff=(.040, .040), tris=(420, 420), collar=.055)
    if crowned:                                                           # the eyes are lit
        e = Form('eyes', R.rigid('head'))
        with B.headspace(e):
            F = FACES[f]
            for s in (-1, 1): p = S.H.on_head(F, s * 21, .455, .0); e.ball(p + V(0, .006, 0), (.022, .012, .013), 'glow', 8, 5, col=lin(COLD))
        e.meta['cull'] = False; o.append((e, 90))
    o.append(PE.skirt(S, b, 'velvet', nt, .07, (.345, .315), (4, 20), 9, .14, .034, rag=.07, tris=900, na=32, nt=8, rep=(6, 4), trim='goldtrim', tcol='#a08046', tw=.045, name='robe', lining=('velvet', nc * .5), dark=.70)); tb = Form('tabard', R.skirt); U = W.on_skirt(b, .062, 1.12, .12, (.37, .34), (0, 0), 6, .05, rag=W.ragged(4, 9, .07)); F_ = lambda a, t: U(1. + (np.asarray(a) - .5) * (.19 + .05 * np.asarray(t)), t); W.cloth(tb, F_, 'royal', 9, 9, white(.80), lining=('velvet', nc * .5), rep=(1, 2.2), lrows=3); [W.line(tb, F_, [(x, t) for t in np.linspace(0, .92, 9)], .030, 'goldtrim', gt, lift=.003) for x in (.05, .95)]; o.append((tb, 460))
    br = Form('breast', R.torso); W.breast(br, b, .064, 'gilt', g, z0=1.15, z1=1.48, a=66, trim='goldtrim', tcol=gt, n=16, rep=(1.4, 1.2)); o.append((br, 980)); T = W.on_trunk(b, .088, 1.14, 1.50, -46, 46); r_ = Form('ribs', R.torso)
    with r_.metal(): [W.line(r_, T, [(.5 + s * (.05 + .40 * q), .30 + .17 * i + .14 * q) for q in np.linspace(0, 1, 6)], .022, 'gilt', g * 1.3, lift=.004) for s in (-1, 1) for i in range(4)]; W.line(r_, T, [(.5, t) for t in np.linspace(.06, .96, 7)], .032, 'gilt', g * 1.3, lift=.006)
    o.append((r_, 420)); cn = np.linspace(-1, 1, 7); bd = Form('crest', R.torso); bd.ball(T(.5, .25) + V(0, -.012, 0), (.050, .016, .050), 'gold', 12, 5, col=ink('gold', '#a8863f')); bd.ball(T(.5, .25) + V(0, -.028, 0), (.024, .012, .028), 'gem', 9, 5, col=lin('#7c2430')); o.append((bd, 130)); w_ = Form('waist', R.torso)
    with w_.metal(): [w_.grid(np.array([W.on_trunk(b, off, z0, z1, -180, 180)(np.linspace(0, 1, 23)[:-1], np.full(22, t)) for off, t in ((.052, 0), (.070, .1), (.070, .9), (.052, 1))])[::-1], 'gilt', np.linspace(0, 4, 23), [0, .1, .4, .5], close=True, col=g * q) for z0, z1, q in ((1.185, 1.135, 1.05), (1.150, 1.095, .95))]
    o += [(w_, 320), PE.belt(S, b, '#3a2420', 1.085, .070, .076, 'gold', tris=200, bw=.11)]
    a = Form('vambraces', R.arm)
    with a.both(R.SWAP), a.metal(): B.sleeve(a, b, [1.20, 1.22, 1.45, 1.74, 1.80, 1.80], [.030, .064, .062, .058, .070, .03], 'gilt', 11, (2, 1.4), col=g); B.sleeve(a, b, [.22, .24, .55, .80, .82], [.040, .078, .080, .072, .04], 'gilt', 11, (2, 1.2), col=g * .95); a.ball(J['el'] + V(.01, .025, 0), (.094, .096, .088), 'gilt', 9, 6, (1, 1), col=g * 1.1); a.tube([J['el'] + V(.02, .08, .0), J['el'] + V(.05, .17, .035)], [(.030, .030), (.002, .002)], 'gilt', 5, (.3, .3), (False, False), col=g * 1.1)
    o.append((a, 640)); p = Form('pauldrons', R.rigid('shoulderL')); W.pauldron(p, 'LR', .150, 4, 'gilt', g, 'goldtrim', gt, drop=.062, n=11, follow=.4, rise=.05, tip=.03, trimw=.020, lift=.015); o.append((p, 1050)); o += platelegs(S, b, '#857655', 'gilt', '#221c1c', (420, 420))
    # the fur cloak: white outside, old crimson inside, down to the ground and behind him
    c = Form('cape', R.cape); wf = ink('snowfur', '#b9bcbd'); W.cloak(c, 'snowfur', wf, .03, lining=('royal', white(.62)), na=22, nt=13, off=.075, rag=W.ragged(9, 22, .05), wide=(.25, .56), k=6, amp=.08, rep=(5, 6)); SC = W.on_back(.090, .03, (.25, .56), 6, .08); q = np.random.default_rng(8)
    for s in (0, 1):                                                       # the long hair of the edges
        for i in range(17): t = .08 + .90 * i / 16; p_ = SC(.015 + .97 * s, t); d = V((1 - 2 * s) * .75, -.15, -.75); L = q.uniform(.10, .16); c.tube([p_, p_ + d * L * .5, p_ + d * L + V(0, 0, -.02)], [(.036, .014), (.030, .012), (.003, .002)], 'snowfur', 5, (.4, .6), (False, False), col=wf * q.uniform(.7, 1.1))
    for i in range(22): p_ = SC((i + .5) / 22, .985); L = q.uniform(.08, .14); c.tube([p_ + V(0, 0, .02), p_ + V(0, .03, -L * .2), p_ + V(0, .10, -.035)], [(.036, .014), (.030, .012), (.003, .002)], 'snowfur', 5, (.4, .6), (False, False), col=wf * q.uniform(.65, 1.0))
    for i in range(24): k = (i * .618) % 1; t = .14 + .80 * ((i * .2893 + .1) % 1); p_ = SC(.08 + .84 * k, t); c.tube([p_ + V(0, .004, .03), p_ + V(0, .024, -.005), p_ + V(0, .018, -.065)], [(.010, .006), (.015, .008), (.002, .002)], 'fur', 5, (.3, .4), (False, False), col=ink('fur', '#1d1b1e'))       # ermine tails
    o.append((c, 1800)); mt = Form('furmantle', R.mantle)
    with mt.at((0, 0, 0), None, (1.22, 1.16, 1.)):
        TM = W.on_shoulders(.052, 14, 346, low=.90, k=8, amp=.05); W.cloth(mt, TM, 'snowfur', 26, 5, wf, lining=('snowfur', wf * .4), rep=(5, 1.3), lrows=2); shaggy(mt, TM, (.40, .68, .96), .13, .032, 'snowfur', wf, 4, 22, lift=.03); W.collar(mt, b, .10, .050, .070, 'snowfur', wf * 1.05, wf * .45, n=16, z0=1.53); [mt.tube([TM(k, t) + V(0, 0, .02), TM(k, t) * V(1.07, 1.07, 1), TM(k, t) * V(1.07, 1.07, 1) + V(0, 0, -.07)], [(.010, .007), (.015, .010), (.002, .002)], 'fur', 5, (.3, .4), (False, False), col=ink('fur', '#1d1b1e')) for k, t in zip((np.arange(14) + .5) / 14, [.5, .8] * 7)]
    mt.w = list(R.mantle(np.array(mt.v))); mt.meta['cull'] = False; o.append((mt, 1600)); cl = Form('clasp', R.rigid('chest'))
    with cl.metal():
        for s in (-1, 1): cl.ball((s * .165, -.205, 1.485), (.046, .022, .046), 'gold', 10, 5, col=ink('gold', '#a8863f'))
        PC = spline([(-.165, -.215, 1.475), (0, -.250, 1.42), (.165, -.215, 1.475)], 9)
    for i in range(8): BG.link(cl, (PC[i] + PC[i + 1]) / 2, PC[i + 1] - PC[i], .024, .008, 90 * (i % 2), 'gold', 1.35)
    cl.meta['cull'] = False; o.append((cl, 420))
    def hr(m, F, H, O):
        k = ink('hair', '#8a8d90'); r = np.random.default_rng(2); H.cap(m, F, [(0, .90), (24, .87), (46, .74), (66, .56), (90, .36), (120, .22), (180, .12)], .018, k * .85, 26, 7, rep=(7, 1))
        for i in range(25):
            th = 50 + 260 * i / 24; th = th if th <= 180 else th - 360; s = 1 if th >= 0 else -1; fr_ = abs(th) < 88; L = .40 + .10 * r.uniform() - (.06 if fr_ else 0); e = H.on_head(F, th, .18, .038); n_ = norm(V(e[0], e[1], 0)); H.lock(m, [H.on_head(F, th * .55, .90, .014), H.on_head(F, th, .56, .024), e, e + n_ * .030 + V(0, 0, -L * .42), e + n_ * (.055 if not fr_ else .020) + V(r.uniform(-.02, .02), -.02 * fr_, -L)], .056, .017, k * r.uniform(.70, 1.20), soft=8, n=5)
        H.beard(m, F, lambda a: .14 + .22 * smooth(abs(a), 30, 75), lambda a, q: .012 + .022 * q, k * .9, nt=5, na=14); H.moustache(m, F, k * 1.15, .062, .016, .10, out=.015)
        for i, t in enumerate(np.linspace(-58, 58, 13)): p = H.on_head(F, t, .07 + .09 * abs(t) / 58, .024); n_ = norm(V(p[0], p[1], 0)); L = (.34 - .20 * (abs(t) / 58) ** 1.2) * r.uniform(.85, 1.1); H.lock(m, [p + V(0, 0, .04), p + n_ * .022 + V(0, 0, -L * .4), p + n_ * .020 + V(-p[0] * .25, 0, -L)], .046, .016, k * r.uniform(.8, 1.3), soft=6, n=5)
        for s in (-1, 1): H.lock(m, [H.on_head(F, s * 7, .555, .016), H.on_head(F, s * 22, .580, .028), H.on_head(F, s * 42, .535, .016)], .024, .013, k * 1.1, soft=5, n=5)
    o.append(PE.hair(S, f, hr, 1750)); dn = Form('brow', R.rigid('head')); F = FACES[f]              # the groove the crown has worn
    with B.headspace(dn): a_ = np.linspace(-44, 44, 13); dn.grid(np.array([[S.H.on_head(F, t, q, d) for t in a_] for q, d in ((.700, .0025), (.715, .0035), (.748, .0035), (.762, .0025))]), 'deadskin', np.linspace(0, 2, 13), np.linspace(0, .2, 4), col=np.array([[ink('deadskin', c_)] * 13 for c_ in ('#8a8a88', '#54484a', '#4f4346', '#8a8a88')]).reshape(4, 13, 3))
    dn.meta['cull'] = False; o.append((dn, 80))
    o.append((greatsword(S), 1000)); i_ = X['crown']; o.append(crownform(S, R.rigid('head') if crowned else (lambda P: np.tile([i_, i_, 0.], (len(P), 1))))); return o
def king(S):
    """Aldred the Second: three hundred years on one chair. Gaunt, the cloak too big for him, and on his brow the dent where the crown sat."""
    return king_(S, False)
def king_crowned(S):
    """The same, with his crown mended and back where it belongs."""
    return king_(S, True)
def greatsword(S):
    m = Form('sword'); g = ink('gilt', '#a08e66'); st = ink('steel', '#a9b4bf')
    with S.K.held(m, 'R'):
        S.K.grip(m, -.30, .05, .024, col=ink('leather', '#3b2023'))
        with m.metal():
            S.K.blade(m, .07, 1.10, .130, .030, 'steel', st, edge=st * 1.3, tip=.17, n=12); m.box((.070, .058, .075), 'gilt', (0, 0, .075), (.9, .9), bevel=.25, rep=(.3, .3), col=g)
            for s in (-1, 1): m.tube([(s * .02, 0, .075), (s * .12, 0, .070), (s * .215, 0, .105), (s * .250, 0, .165)], [(.026, .024), (.022, .020), (.022, .020), (.004, .004)], 'gilt', 7, (.4, 1), up=(0, 1, 0), soft=8, col=g); m.ball((s * .215, 0, .105), (.030, .026, .030), 'gold', 8, 5, col=ink('gold', '#a8863f'))
            m.lathe([(-.40, .004), (-.395, .030), (-.36, .046), (-.325, .030), (-.30, .024)], 'gilt', 9, (1, .5), col=g); m.ball((0, -.034, .085), (.018, .010, .020), 'gem', 7, 4, col=lin('#7c2430')); m.ball((0, .034, .085), (.018, .010, .020), 'gem', 7, 4, col=lin('#7c2430'))
        for s in (-1, 1): m.ribbon([V(0, s * .0165, z) for z in (.16, .32, .48, .63, .78)], [.020, .024, .018, .022, .004], .003, 'glow', V(0, s, 0), (.3, 3), col=lin(COLD) * .8, caps=False)
    m.meta['cull'] = False; return m
# ================================================================ his moves
def king_pool():
    S = king_shop(); R, J = S.R, S.J; play = R.play; gl = R.sd('grip', 1); cc = J['head'] + V(0, .0, .33)
    def crown(W, p, f):
        """Not there (cs 0), in the left hand (ch 0), on the head (ch 1)."""
        k = max(1e-3, float(p['cs'][0])) if 'cs' in p else 1e-3; h = float(smooth(float(p['ch_'][0]), 0, 1)) if 'ch_' in p else 1.; A = W['head']; a = A[:3, :3] @ cc + A[:3, 3]; c = (R.P3(W['handL'], gl) + V(0, -.02, .09)) * (1 - h) + a * h; M = A[:3, :3] if h > .98 else np.linalg.qr(A[:3, :3] * h + np.eye(3) * (1 - h))[0]
        if h <= .98: M = M * np.sign(np.diag(M))[None, :]
        return R.M4(M * k, c - M @ cc * k)
    P = G.Pool('king', S, dict(crown=crown)); b = dict(root=[0, .02, -.040, 3, 0, -4], sp=[3, 0, 0], ch=[5, 0, 0], hd=[-8, 0, 6], hR=[-.4, -.3, 1, 0, -1, 0, 0], hL=[.4, -.3, 1, 0, -1, 0, 0], eR=[-1, .3, -.2], eL=[1, .3, -.2], fR=[-.17, .02, 0, 0, -26], fL=[.17, -.08, 0, 0, 22], g=[0, 0], w=[0, 0], up=[0, 0], arr=[1, 1], cs=[0], ch_=[1]); W = room(R, b)
    b = W(b, (-.03, -.47, 1.16, .02, -.02, -1), None, -.17); W = room(R, b); DR = (-.52, -.02, .93, -.22, .74, -.62); LF = (.44, -.20, .98, .1, -1, -.2); GR = -.18
    P.add('kg_idle', breathe(96, b, 1.3, 1.5, 6), loop=True)
    wk = W(more(b, root=[0, 0, -.05, 5, 0, 0], g=[0, .4]), DR, LF); P.add('kg_walk', go(44, wk, .42, .38, .62, .11, .026, 4, .8, -.06, wide=.14, roll=4, swing=.45), loop=True, stride=.80 / .62); rn = W(more(b, root=[0, 0, 0, 14, 0, 0], hd=[-16, 0, 4], g=[0, .3]), (-.56, .10, 1.02, -.25, .85, -.40), LF); P.add('kg_run', go(24, rn, .60, .48, .39, .21, .045, 9, .9, -.10, wide=.12, swing=.7), loop=True, stride=1.08 / .39)
    # the cut: over the right shoulder, down and across
    a1 = W(dict(root=[0, .12, -.08, -5, 0, -36], sp=[-4, 0, -12], ch=[-7, 4, -30], hd=[2, 0, 66], up=[10, 0], fR=[-.21, .20, 0, 0, -46], fL=[.20, -.24, 0, 0, 6]), (-.42, .14, 1.66, -.20, .62, .76), None, GR); a2 = W(dict(root=[0, -.22, -.20, 17, 0, 10], sp=[10, 0, 8], ch=[14, -3, 16], hd=[-26, 0, -24], eR=[-.8, .2, -.5], fR=[-.21, .22, 0, 36, -22], fL=[.20, -.46, 0, 0, 8]), (-.12, -.82, 1.10, .16, -1, -.06), None, GR); a3 = W(dict(a2, root=[0, -.22, -.22, 18, 0, 26], ch=[14, -3, 32], hd=[-22, 0, -50]), (.30, -.66, .86, .92, -.55, -.24), None, GR)
    P.add('kg_attack', play([(0, 's', {}), (15, 's', a1), (20, 'l', dict(a1, root=[0, .13, -.08, -6, 0, -39])), (25, 'i', a2), (29, 'o', a3), (34, 's', a3), (52, 's', {})], b, 53), hit=25)
    b1 = W(dict(root=[0, .12, -.10, 0, 0, 30], sp=[0, 0, 12], ch=[0, 0, 28], hd=[-2, 0, -56], eR=[-.5, -.1, -.5], fR=[-.21, -.18, 0, 0, -8], fL=[.20, .22, 0, 0, 40]), (.30, -.16, 1.18, .10, -1, .04), None, GR); b2 = W(dict(root=[0, -.30, -.21, 16, 0, -12], sp=[8, 0, -6], ch=[11, 0, -16], hd=[-22, 0, 28], fR=[-.20, -.52, 0, 0, -6], fL=[.20, .24, 0, 38, 24]), (-.06, -.98, 1.16, .0, -1, -.02), None, GR); P.add('kg_attack2', play([(0, 's', {}), (13, 's', b1), (17, 'l', dict(b1, root=[0, .14, -.10, -1, 0, 32])), (22, 'i', b2), (27, 'l', b2), (44, 's', {})], b, 45), hit=22)
    # the sweep: a whole turn, the cloak flying
    w1 = W(dict(root=[0, .04, -.13, 7, 0, -30], sp=[5, 0, -12], ch=[6, 0, -30], hd=[-10, 0, 52], fR=[-.23, .06, 0, 0, -36], fL=[.22, -.08, 0, 0, 24]), (-.60, .26, 1.02, -.66, .76, -.02), None, GR); w2 = W(dict(root=[0, -.06, -.17, 9, 0, 0], sp=[5, 0, 2], ch=[7, 0, 6], hd=[-14, 0, -6], eR=[-.8, .2, -.5], fR=[-.24, .12, 0, 16, -28], fL=[.23, -.20, 0, 0, 22]), (-.06, -.84, 1.00, .08, -1, -.04), None, GR)
    fr = play([(0, 's', {}), (16, 's', w1), (21, 'l', dict(w1, root=[0, .04, -.14, 7, 0, -34]))], b, 22); A0 = fr[-1]; full = {k: np.array(v, float) for k, v in {**b, **w2}.items()}
    for f in range(22, 43): t = (f - 21) / 21; e = .30 * t * t * (3 - 2 * t) + .70 * t; k = float(smooth(f, 21, 26)); q = {a: np.array(A0[a], float) * (1 - k) + full[a] * k for a in full}; q['whirl'] = np.array([360 * e]); fr.append(q)
    last = {a: v for a, v in fr[-1].items() if a != 'whirl'}; fr += play([(0, 's', last), (6, 'o', W(dict(w2, root=[0, -.06, -.17, 9, 0, 16], ch=[7, 0, 26], hd=[-12, 0, -36]), (.28, -.74, .98, .9, -.6, -.10), None, GR)), (24, 's', {})], b, 25)[1:]
    def whirl(Ws):
        for W_, p in zip(Ws, fr):
            if 'whirl' in p: T = R.about((0, 0, 0), rz(float(p['whirl'][0]))); [W_.__setitem__(k, T @ M) for k, M in list(W_.items())]
        return Ws
    P.add('kg_sweep', fr, hit=28, after=whirl)
    # the slam: rings of ice run out from where the point goes in
    u = W(dict(root=[0, .12, .02, -9, 0, 0], sp=[-8, 0, 0], ch=[-13, 0, 0], hd=[4, 0, 0], eR=[-1, -.1, .2], eL=[1, -.1, .2], up=[14, 14], fR=[-.22, .10, 0, 8, -24], fL=[.21, -.14, 0, 0, 20]), (-.02, -.20, 2.16, .0, -.20, -1), None, GR); d = W(dict(root=[0, -.10, -.34, 22, 0, 0], sp=[14, 0, 0], ch=[17, 0, 0], hd=[-36, 0, 0], eR=[-1, .2, .0], eL=[1, .2, .0], fR=[-.24, .24, 0, 34, -22], fL=[.23, -.34, 0, 0, 16]), (-.02, -.70, .84, .0, -.02, -1), None, GR)
    P.add('kg_slam', play([(0, 's', {}), (19, 's', u), (26, 'l', dict(u, root=[0, .13, .04, -11, 0, 0])), (31, 'i', d), (35, 'o', dict(d, root=[0, -.10, -.36, 23, 0, 0])), (46, 's', dict(d, root=[0, -.10, -.35, 22, 0, 0])), (62, 's', {})], b, 63), hit=31)
    # the leap: gone at 14, in the air until 34, comes down with the sword. The game carries him; here he only goes up
    l0 = W(dict(root=[0, .06, -.36, 26, 0, -8], sp=[12, 0, 0], ch=[14, 0, 0], hd=[-34, 0, 6], fR=[-.20, .16, 0, 20, -24], fL=[.20, -.14, 0, 8, 18]), (-.56, .14, .74, -.20, .90, -.12), (.46, -.42, .74, .1, -1, -.3)); l1 = W(dict(root=[0, -.06, .62, 10, 0, -10], sp=[2, 0, 0], ch=[0, 0, -4], hd=[-16, 0, 10], up=[12, 8], fR=[-.18, .34, .56, 62, -12], fL=[.18, .10, .74, 30, 12]), (-.30, .16, 2.60, -.10, .80, .55), None, GR); l2 = W(dict(root=[0, -.04, .80, 16, 0, 0], sp=[8, 0, 0], ch=[6, 0, 0], hd=[-30, 0, 0], eR=[-1, -.1, .2], eL=[1, -.1, .2], up=[14, 14], fR=[-.19, .26, .86, 50, -12], fL=[.19, -.10, .96, 20, 12]), (-.03, -.16, 2.86, 0, .35, 1), None, GR); l3 = W(dict(root=[0, -.20, -.36, 26, 0, 0], sp=[15, 0, 0], ch=[20, 0, 0], hd=[-42, 0, 0], eR=[-.9, .2, -.4], eL=[.9, .2, -.4], fR=[-.23, .24, 0, 38, -22], fL=[.22, -.38, 0, 0, 14]), (-.03, -.98, .64, 0, -1, -.34), None, GR)
    P.add('kg_leap', play([(0, 's', {}), (11, 's', l0), (14, 'l', l0), (20, 'o', l1), (27, 's', l2), (30, 'l', l2), (34, 'i', l3), (38, 'o', dict(l3, root=[0, -.20, -.40, 27, 0, 0])), (46, 's', dict(l3, root=[0, -.19, -.37, 26, 0, 0])), (62, 's', {})], b, 63), hit=34)
    r1 = W(dict(root=[0, .0, -.15, 16, 0, 0], sp=[10, 0, 0], ch=[14, 0, 0], hd=[10, 0, 0], g=[0, .2]), (-.50, -.30, .96, -.15, .55, -.72), (.34, -.50, 1.10, -.4, -1, .2)); r2 = W(dict(root=[0, .08, -.03, -11, 0, 0], sp=[-9, 0, 0], ch=[-15, 0, 0], hd=[-22, 0, 0], eL=[1, .3, -.2], eR=[-1, .2, 0], up=[12, 12], g=[0, 1], w=[0, -30], fR=[-.24, .12, 0, 0, -32], fL=[.23, -.14, 0, 0, 24]), (-.74, -.12, 1.62, -.50, .10, .86), (.80, -.18, 1.66, .5, -.3, .9))
    P.add('kg_roar', play([(0, 's', {}), (13, 's', r1), (22, 'i', r2)] + [(22 + 5 * i, 'l', dict(r2, hd=[-22, 0, 7 * (-1) ** i], ch=[-15 - i % 2, 0, 2 * (-1) ** i])) for i in range(1, 7)] + [(68, 's', {})], b, 69), hit=22, src='head')
    P.add('kg_hit', play([(0, 's', {}), (4, 'o', dict(root=[0, .08, -.07, -4, -3, 6], sp=[-3, 0, 4], ch=[-6, -3, 8], hd=[-2, -8, -8])), (8, 'l', dict(root=[0, .07, -.08, -3, -2, 4], ch=[-4, -2, 6])), (20, 's', {})], b, 21))
    # ------------------------------------------------------------ the throne. Seat .50 and arm rests .70 of these metres high (times his scale: 1.0 m and 1.45 m)
    SE = lambda q=None, R_=(-.44, -.34, .86, -.06, -.70, -.72), L=(.38, -.30, .775, .05, -1, -.10): W({**dict(root=[0, .16, -.405, -7, 2, 0], sp=[7, 0, 0], ch=[10, 3, 0], hd=[9, 7, 4], fR=[-.19, -.30, 0, 0, -16], fL=[.20, -.40, 0, 0, 14], g=[0, .25], up=[2, 6], eR=[-1, .5, -.2], eL=[1, .6, -.1]), **(q or {})}, R_, L)
    sb = {**b, **SE()}; P.add('kg_seated', breathe(110, sb, 1.2, 1.3, 7), loop=True)
    p1 = SE(dict(root=[0, .14, -.405, 2, 0, 6], ch=[4, 0, 12], hd=[-10, 0, -14], g=[0, .1], up=[2, 12]), L=(.42, -.14, 1.46, -.3, .2, 1)); p2 = SE(dict(root=[0, .10, -.40, 12, 0, -10], sp=[10, 0, -6], ch=[10, 0, -18], hd=[-24, 0, 26], eL=[.8, .2, -.5], g=[0, .55], w=[0, 0]), L=(.16, -.92, 1.34, -.10, -1, .06)); P.add('kg_point', play([(0, 's', {}), (12, 's', p1), (16, 'l', p1), (21, 'i', p2), (32, 'l', dict(p2, root=[0, .10, -.40, 13, 0, -11])), (50, 's', {})], sb, 51), hit=21, src='handL', back=False)
    z1 = SE(dict(root=[0, .06, -.39, 24, 0, 0], sp=[12, 0, 0], ch=[14, 0, 0], hd=[-38, 0, 0], g=[0, .1], fR=[-.19, -.10, 0, 0, -18], fL=[.20, -.24, 0, 0, 14]), (-.34, -.60, .96, -.02, -.55, -.80), (.40, -.36, .80, .05, -1, .1)); z2 = W(dict(root=[0, -.02, -.22, 20, 0, 0], sp=[11, 0, 0], ch=[13, 0, 0], hd=[-34, 0, 0], g=[0, .2], fR=[-.18, .0, 0, 0, -22], fL=[.18, -.16, 0, 0, 18]), (-.20, -.66, 1.11, .0, -.32, -1), (.42, -.30, .96, .05, -1, -.2)); z3 = W(dict(root=[0, .04, .0, -5, 0, 0], sp=[-4, 0, 0], ch=[-7, 0, 0], hd=[-8, 0, 0], up=[6, 6]), (-.05, -.44, 1.42, .0, -.02, -1), None, -.17)
    P.add('kg_wake', play([(0, 's', SE()), (14, 's', SE(dict(hd=[-16, 0, 0], ch=[6, 0, 0]))), (24, 'l', SE(dict(hd=[-18, 0, 4], ch=[6, 0, 0]))), (40, 's', z1), (58, 's', z2), (72, 's', z3), (77, 'i', {}), (90, 's', {})], b, 91), hit=77, src='head', back=False)
    # crowned: the pieces come to his open hand (18), he looks at it, puts it on (52), and the hall goes dark
    sw = (-.52, -.20, 1.15, -.10, -.18, -1); c1 = W(dict(root=[0, -.02, -.05, 6, 0, -6], sp=[4, 0, -2], ch=[4, 0, -8], hd=[0, 0, 4], g=[0, 1], w=[0, -62]), sw, (.24, -.74, 1.40, 0, -.1, 1)); c2 = W(dict(c1, root=[0, .0, -.04, 4, 0, 0], ch=[5, 0, 0], hd=[14, 0, -6]), sw, (.10, -.56, 1.44, 0, -.1, 1)); c3 = W(dict(root=[0, .03, -.02, 0, 0, 2], sp=[0, 0, 2], ch=[-2, 0, 6], hd=[12, 0, -8], g=[0, .8], w=[0, -62], up=[0, 18], eL=[1, -.2, -.1]), sw, (.16, -.20, 2.02, -.2, -.1, 1)); c4 = W(dict(root=[0, .07, -.01, -9, 0, 0], sp=[-7, 0, 0], ch=[-13, 0, 0], hd=[-16, 0, 0], g=[0, 1], w=[0, -40], up=[8, 12], eL=[1, .2, -.2]), (-.66, -.14, 1.34, -.28, -.05, -1), (.74, -.16, 1.60, .45, -.3, .9))
    ps = play([(0, 's', {}), (13, 's', c1), (24, 'l', dict(c1, root=[0, -.02, -.055, 7, 0, -6])), (34, 's', c2), (40, 'l', c2), (52, 's', c3), (57, 'l', dict(c3, hd=[10, 0, -6])), (68, 's', c4), (84, 'l', dict(c4, hd=[-18, 0, 5])), (100, 's', {})], b, 101)
    for f, p in enumerate(ps): p['cs'] = np.array([float(smooth(f, 12, 22))]); p['ch_'] = np.array([float(smooth(f, 46, 53))])
    P.add('kg_crowned', ps, hit=53, src='head')
    # kneel: to one knee, both hands on the sword. The death begins where this ends
    KN = W(dict(root=[0, .06, -.47, 16, 0, 0], sp=[10, 0, 0], ch=[13, 0, 0], hd=[24, 0, 4], fR=[-.17, .44, .03, 62, -8], fL=[.20, -.24, 0, 0, 12], eR=[-1, .3, -.1], eL=[1, .3, -.1]), (-.02, -.64, 1.10, .0, -.38, -.93), None, -.17); ks = W(dict(root=[0, .08, -.12, 2, 4, 4], sp=[4, 0, 0], ch=[6, 4, 0], hd=[6, 8, 6], fR=[-.17, .14, 0, 20, -18], fL=[.18, -.18, 0, 0, 14]), (-.02, -.56, 1.24, 0, -.10, -1), None, -.17)
    P.add('kg_kneel', play([(0, 's', {}), (12, 's', ks), (30, 's', KN), (34, 'o', dict(KN, root=[0, .06, -.455, 14, 0, 0])), (46, 's', dict(KN, root=[0, .06, -.475, 18, 0, 0], hd=[30, 0, 4])), (60, 'l', dict(KN, root=[0, .06, -.475, 18, 0, 0], hd=[30, 0, 4]))], b, 61), hit=30, back=False); K0 = {**dict(KN, root=[0, .06, -.475, 18, 0, 0], hd=[30, 0, 4])}
    sit = dict(root=[0, .30, -.80, -14, 0, 2], sp=[10, 0, 0], ch=[10, 0, 0], hd=[-6, 0, 0], fR=[-.18, -.30, .02, -30, -12], fL=[.18, -.34, .02, -30, 12], hR=[-.05, -.34, 1.18, .02, -.50, -1, 0], hL=[.05, -.33, 1.33, -.02, -.3, 1, 0], eR=[-1, .2, -.3], eL=[1, .2, -.3], g=[0, 0]); ly = dict(root=[0, .86, -.865, -89, 0, 0], sp=[0, 0, 0], ch=[3, 0, 0], hd=[6, 0, 0], fR=[-.12, .0, .09, -76, -14], fL=[.12, .0, .09, -76, 14], hR=[-.035, -.235, 1.26, .012, -.03, -1, 0], hL=[.045, -.250, 1.36, -.012, -.02, -1, 0], eR=[-1, .1, -.35], eL=[1, .1, -.35], g=[0, 0])
    P.add('kg_death', play([(0, 's', K0), (16, 's', dict(K0, hd=[-16, 0, 0], ch=[6, 0, 0])), (30, 'l', dict(K0, hd=[-20, 0, 0], ch=[6, 0, 0])), (52, 's', sit), (60, 'l', dict(sit, root=[0, .31, -.80, -16, 0, 2])), (84, 's', ly), (94, 's', dict(ly, ch=[5, 0, 0])), (108, 's', ly)], b, 116), back=False); return P
