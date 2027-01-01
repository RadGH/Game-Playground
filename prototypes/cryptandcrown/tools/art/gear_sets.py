"""The gear everybody can wear: five steps of power for every slot, and the weapons and off-hand things.

  1 pilgrim    worn cloth and rope          2 warden   good leather
  3 vigil      mail and quilted battle dress 4 bastion  plate-trimmed dress       5 dawnhold  the splendid one: midnight silk, gold, living light
"""
import math
import numpy as np
from cast import *
from cast import handwear
PK = dict(w=1., m=1.10)                                            # shoulder plates: the man's sleeves are thicker
PF = faces.FACES['plain']; HEAD = R.rigid('head')

# ---------------------------------------------------------------- helms: shells over the head
def on_helm(off, edge, top=1., front=None, peak=0., tail=0.):
    """S(a, t) over the skull: a round the head (0 and 1 at the front), t from the crown (0) to the edge (1). edge(th) = height of the rim; front(s) = half width of the face opening in degrees."""
    def S(a, t):
        a, t = np.broadcast_arrays(np.asarray(a, float), np.asarray(t, float)); th0 = 360 * a; d = np.minimum(th0, 360 - th0); s = top + (edge(d) - top) * t
        if front is None: th = np.where(th0 > 180, th0 - 360, th0)
        else: o = front(s); q = o + (180 - o) * (d / 180); th = np.where(th0 > 180, -q, q)
        w = np.abs(th); o_ = off(w, s) if callable(off) else off; P = on_head(PF, th, np.clip(s, 0, .9995), o_); P[..., 1] += -peak * np.exp(-((d) / 40) ** 2) * t ** 2 + tail * np.exp(-((180 - w) / 40) ** 2) * np.exp(-((s - .80) / .16) ** 2); P[..., 2] += np.where(s < 0, s * HH_, 0); return P
    return S
HH_ = faces.HH
def shell(m, S, mat, col, lining, na=26, nt=7, rep=(4, 1.5), thick=.008):
    return cloth(m, S, mat, na, nt, col, lining=lining, rep=rep, close=True, lrows=3, thick=thick)
def rim(m, S, t0, t1, mat, col=None, na=28, lift=.004): band(m, S, t0, t1, mat, na, col, lift=lift, close=True)
def hood(m, mat, col, lin_, off=.022, peak=.020, tail=.030, trim=None, tcol=None, drape=.5, dmat=None, dcol=None, rag=None, dtrim=None, open_=58, low=.02):
    """A hood with its shoulder piece."""
    fr = lambda s: open_ * smooth(1 - s, .13, .46) ** .7; S = on_helm(lambda w, s: off + .016 * smooth(w, 60, 150) + .012 * (1 - smooth(s, .0, .35)), lambda d: low - .17 * smooth(d, 40, 120), 1., fr, peak, tail)
    with m.on(HEAD), headspace(m):
        a = np.linspace(0, 1, 27); t = np.linspace(0, 1, 9); cloth(m, S, mat, 26, 8, col, lining=(mat, lin_), rep=(4, 2), lrows=5, thick=.010)
        if trim: [line(m, S, [(x, q) for q in np.linspace(.10, .99, 9)], .022, trim, tcol, lift=.003) for x in (.012, .988)]
    if drape: return shouldercape(m, -180, 180, drape, dmat or mat, col if dcol is None else dcol, (mat, lin_), na=26, nt=4, off=.041, k=9, amp=.06, rag=rag, rep=(4, 1), start=-.02, trim=dtrim, tw=.024)
@gear('pilgrim-hood', 'helm', ['hair'], fit=False, tier=1, name='Pilgrim Hood')
def h1(b): m = piece('pilgrim-hood', HEAD); hood(m, 'rags', ink('rags', '#7d6547'), ink('rags', '#3c2f22'), rag=ragged(3, 24, .07), drape=.40); return m
@gear('warden-cap', 'helm', ['hair'], fit=False, tier=2, name='Warden Cap')
def h2(b):
    m = piece('warden-cap', HEAD); c = ink('leather', '#6f4527'); e = lambda d: .66 - .40 * smooth(d, 62, 108) - .10 * smooth(d, 130, 180); S = on_helm(lambda w, s: .018 + .012 * smooth(w, 55, 95) * (1 - smooth(s, .5, .8)), e)
    with headspace(m):
        shell(m, S, 'leather', c, ('leather', c * .4)); rim(m, S, .88, .99, 'strapstud', ink('strapstud', '#4a2c19'))
        for a in (0., .25, .75, .5): line(m, S, [(a, t) for t in np.linspace(.03, .88, 7)], .026, 'strap', ink('strap', '#4a2c19'), lift=.002)
        with m.metal(): p = on_head(PF, 0, .999, .020); m.lathe([(p[2] - .004, .030), (p[2] + .006, .026), (p[2] + .016, .012), (p[2] + .019, 0)], 'copper', 10)
        p, M = spot(S, .0, .80, .004)
        with m.at(p, M @ rx(90)): gem(m, .013, '#8fd06a', setting='copper', n=6)
    return m
@gear('vigil-coif', 'helm', ['hair'], fit=False, tier=3, name='Vigil Coif')
def h3(b):
    m = piece('vigil-coif', HEAD); hood(m, 'mail', np.ones(3) * .95, np.ones(3) * .35, .016, .004, .004, None, None, .36, open_=54, low=.0, dtrim='coppertrim'); e = lambda d: .715 - .10 * smooth(d, 40, 180); S = on_helm(.043, e)
    with headspace(m), m.metal():
        shell(m, S, 'steel', lin('#aab0bd'), ('leather', ink('leather', '#3a2a20')), rep=(2, 1)); rim(m, S, .84, 1.0, 'coppertrim', lift=.005); [line(m, S, [(a, t) for t in np.linspace(.02, .84, 7)], .030, 'coppertrim', lift=.004, thick=.006) for a in (0., .5)]
        q = [on_head(PF, 0, s, o) for s, o in ((.70, .036), (.60, .034), (.50, .037), (.415, .046))]; m.ribbon(q, [.030, .022, .020, .032], .006, 'steel', (0, -1, 0), under=True, col=lin('#c3c8d2'))
    return m
@gear('bastion-helm', 'helm', ['hair'], fit=False, tier=4, name='Bastion Helm')
def h4(b):
    m = piece('bastion-helm', HEAD); st = lin('#c4cad6'); e = lambda d: .70 - .66 * smooth(d, 50, 74) - .02 * smooth(d, 120, 180); S = on_helm(lambda w, s: .024 + .012 * smooth(w, 50, 90) + .020 * smooth(w, 110, 180) * (1 - smooth(s, .0, .25)), e, peak=.006)
    with headspace(m), m.metal():
        shell(m, S, 'steel', st, ('leather', ink('leather', '#2e2320')), na=32, nt=8, rep=(2, 1)); rim(m, S, .93, 1.0, 'goldtrim', na=34, lift=.005)
        with m.edge(30):                                                     # the comb over the top
            A = [on_head(PF, 0, s, .026) for s in (.80, .90, .97)] + [on_head(PF, 180, s, .030) for s in (.97, .86, .70, .52)]; A = spline(A, 11); H = [.008, .022, .030, .034, .036, .036, .034, .030, .024, .016, .006]; c0 = np.array([0, .01, 1.80]); O = [norm((p - c0) * (0, 1, 1)) for p in A]; G = np.array([[p - o * .006 + V(-.012, 0, 0), p + o * h + V(-.005, 0, 0), p + o * (h + .006), p + o * h + V(.005, 0, 0), p - o * .006 + V(.012, 0, 0)] for p, o, h in zip(A, O, H)]); m.grid(G, 'gold', np.linspace(0, .3, 5), np.linspace(0, 2, 11))
        for sd in (-1, 1):
            p = on_head(PF, sd * 92, .46, .040)
            with m.at(p, rz(sd * 92) @ rx(90)): m.lathe([(-.004, .030), (.006, .028), (.010, .014), (.013, 0)], 'gold', 10)
        q = [on_head(PF, 0, s, o) for s, o in ((.74, .034), (.62, .036), (.50, .038), (.40, .048))]; m.ribbon(q, [.040, .026, .022, .036], .007, 'gold', (0, -1, 0), under=True)
    return m
@gear('dawnhold-crown', 'helm', ['hair'], fit=False, tier=5, name='Crown of Dawnhold')
def h5(b):
    m = piece('dawnhold-crown', HEAD); n_ = ink('stars', '#28306e'); hood(m, 'stars', n_, ink('silk', '#8a2f3c'), .018, .012, .020, 'suntrim', None, .30, dtrim='suntrim', open_=62)
    e = lambda d: .73 - .03 * smooth(d, 30, 180); C = lambda z: [on_head(PF, a, .735 - .02 * abs(a) / 180, .042 + .010 * z) + V(0, 0, z * .05) for a in np.linspace(-180, 180, 29)[:-1]]
    with headspace(m), m.metal():
        r0, r1 = np.array(C(-.35)), np.array(C(.45)); cen = V(0, .01, 0); sh = lambda G, k: (G - G.mean(0)) * (k, k, 1) + G.mean(0); m.grid(np.array([sh(r0, .96), r0, r1, sh(r1, .96)]), 'suntrim', np.linspace(0, .8, 29), [0, .05, .95, 1], close=True)
        for i, a in enumerate((0, 36, -36, 76, -76, 120, -120, 180)):       # the points of the crown
            p = on_head(PF, a, .735 - .02 * abs(a) / 180, .046) + V(0, 0, .020); h = .125 if a == 0 else .085 if i < 3 else .066
            with m.at(p, rz(a) @ rx(-8)): m.plate([(-.019, 0), (.019, 0), (.023, h * .42), (.010, h * .62), (0, h), (-.010, h * .62), (-.023, h * .42)], .009, 'gold', dome=.006, rep=.8)
            with m.at(p, rz(a) @ rx(-8)), m.at((0, -.008, h * .36), rx(90)): gem(m, .0125 if a else .017, '#ffd76a' if i % 2 else '#7fd4ff', 'gem', None, n=6)
    return m

# ---------------------------------------------------------------- chests
def coatskirt(m, b, mat, c0, c1, lin_, bot=.24, hem=(.295, .275), gap=(5, 22), k=8, amp=.26, off=.016, trim=None, tcol=None, edge=None, ecol=None, na=32, nt=7, rag=None, rep=(6, 4), ph=.2, tw=.055, top=1.10):
    S = on_skirt(b, off, top, bot, hem, gap, k=k, amp=amp, ph=ph, rag=rag); cl = gap == (0, 0)
    with m.on(R.skirt):
        cloth(m, S, mat, na, nt, np.broadcast_to(grad(c1, c0, nt + 1), (nt + 1, na if cl else na + 1, 3)), lining=lin_, rep=rep, lrows=3, close=cl); h = tw / (top - bot)
        if trim: band(m, S, .985 - h, .985, trim, na, tcol, lift=.004, close=cl)
        if edge and not cl: [line(m, S, [(a, t) for t in np.linspace(.03, .97, 8)], .028, edge, ecol, lift=.003, thick=.004) for a in (.014, .986)]
    return S
SL = [-.28, -.18, -.05, .15, .35, .6, .82, 1.0, 1.18, 1.4, 1.65, 1.86]
@gear('pilgrim-tunic', 'chest', CHEST, tier=1, name='Pilgrim Tunic')
def c1(b):
    m = piece('pilgrim-tunic'); c = ink('linen', '#a8895c'); d = ink('rags', '#77603f'); bodice(m, b, .012, 'linen', c, wrinkle=.006); coatskirt(m, b, 'linen', c, c * .72, ('linen', c * .4), .52, (.245, .225), (0, 0), 9, .22, .014, rag=ragged(4, 32, .035), nt=5, rep=(5, 2))
    V_ = on_trunk(b, .020, 1.06, 1.50, -62, 62)
    with m.on(R.torso): cloth(m, V_, 'rags', 10, 8, d, lining=None, rep=(2, 2)); [line(m, V_, [(a, t) for t in np.linspace(0, 1, 9)], .018, 'seam', ink('seam', '#4d3b26'), lift=.001) for a in (.02, .98)]
    S = coatskirt(m, b, 'rags', d, d * .8, ('rags', d * .4), .60, (.262, .242), (26, 30), 7, .2, .020, rag=ragged(9, 28, .05), nt=4, na=26, rep=(4, 1.5))
    F_ = on_trunk(b, .022, 1.34, 1.53, -12, 12)
    with m.on(R.torso): [line(m, F_, p, .008, 'rope', ink('rope', '#c9b384'), lift=.004, thick=.004, n=4) for i in range(3) for p in ([(.2, .2 + i * .24), (.8, .40 + i * .24)], [(.8, .2 + i * .24), (.2, .40 + i * .24)])]
    arms(m, b, 'linen', c, SL[:-1], [.008, .012, .018, .022, .020, .019, .020, .022, .020, .022, .026], lining=('linen', c * .5), cuff=('hem', .08, ink('hem', '#6f5738')), fold=.05)
    shouldercape(m, -170, 170, .48, 'wool', ink('wool', '#6b5138'), ('wool', ink('wool', '#3a2b1e')), na=24, nt=3, off=.026, k=8, amp=.07, rag=ragged(6, 24, .06), rep=(4, 1)); return m
@gear('warden-jerkin', 'chest', CHEST, tier=2, name='Warden Jerkin')
def c2(b):
    m = piece('warden-jerkin'); l = ink('leather', '#7a4a29'); d = ink('leather', '#4f2f1b'); s = ink('linen', '#d2bd93'); bodice(m, b, .018, 'leather', l, rep=(3, 2)); T = on_trunk(b, .024, 1.08, 1.50, -40, 40)
    with m.on(R.torso):
        cloth(m, T, 'leafwork', 8, 8, ink('leafwork', '#8a5a34'), rep=(1, 1)); [line(m, T, [(a, t) for t in np.linspace(0, 1, 9)], .020, 'strapstud', ink('strapstud', '#4f2f1b'), lift=.002) for a in (.01, .99)]; [strapped(m, T, .5, t, .024, .10, metal='copper') for t in (.16, .38, .60, .82)]
        B_ = on_trunk(b, .030, 1.06, 1.52, -180, 180); line(m, B_, [(.36 + .30 * t, .03 + .92 * t) for t in np.linspace(0, 1, 11)], .034, 'strap', d, lift=.002, thick=.005)
    U = coatskirt(m, b, 'linen', s, s * .7, ('linen', s * .4), .46, (.250, .232), (0, 0), 9, .24, .010, nt=5, rep=(5, 2), trim='hem', tcol=ink('hem', '#8a5a34'), tw=.03)
    H = on_skirt(b, .030, 1.10, .58, (.285, .268), (0, 0), k=9, amp=0)
    with m.on(R.skirt):
        for i in range(10): a = (i + .5) / 10; P, N = line(m, H, [(a, t) for t in np.linspace(.02, .96 - .10 * (i % 2), 5)], [.125, .118, .112, .104, .090], 'leather', l * (1 if i % 2 else .8), lift=.003 + .004 * (i % 2), thick=.006, under=True); e = P[-1]; rivets(m, H, [(a, .80 - .10 * (i % 2))], .010, 'copper')
    arms(m, b, 'linen', s, SL, [.006, .010, .014, .018, .020, .022, .022, .022, .022, .024, .022, .014], fold=.06, cuff=('hem', .06, ink('hem', '#8a5a34')))
    with m.on(R.arm), m.both(R.SWAP): B.sleeve(m, b, [1.28, 1.28, 1.5, 1.72, 1.82, 1.82], [.018, .030, .030, .026, .028, .012], 'leather', 12, (1, 1), col=l); [B.sleeve(m, b, [t, t, t - .07, t - .07], [.024, .034, .035, .024], 'strap', 12, (.4, 1), col=d) for t in (1.40, 1.66)]
    pauldron(m, 'LR', .104 * PK[b], 2, 'leather', l, 'strapstud', ink('strapstud', '#4f2f1b'), drop=.044, n=9, spread=92)
    collar(m, b, .050, .020, .020, 'leather', d, d * .5, trim='strapstud', tcol=ink('strapstud', '#4f2f1b')); return m
@gear('vigil-gambeson', 'chest', CHEST, tier=3, name='Vigil Battle Dress')
def c3(b):
    m = piece('vigil-gambeson'); q = ink('quilt', '#8f2f35'); cr = ink('wool', '#d8c9a4'); bodice(m, b, .020, 'quilt', q, rep=(4, 3)); S = coatskirt(m, b, 'quilt', q, q * .7, ('linen', ink('linen', '#4a2024')), .40, (.285, .265), (8, 20), 9, .12, .020, 'coppertrim', edge='coppertrim', nt=6, rep=(6, 3)); coatskirt(m, b, 'mail', np.ones(3), np.ones(3) * .8, ('mail', np.ones(3) * .3), .30, (.268, .250), (0, 0), 8, .10, .010, nt=6, rep=(7, 5))
    T = on_trunk(b, .030, 1.05, 1.52, -34, 34); H = on_skirt(b, .052, 1.10, .26, (.318, .300), (0, 0), k=8, amp=.0)
    with m.on(R.torso): cloth(m, T, 'wool', 8, 8, cr, rep=(1.5, 2)); [line(m, T, [(a, t) for t in np.linspace(0, 1, 9)], .020, 'coppertrim', lift=.002) for a in (.015, .985)]; p, M = spot(T, .5, .36, .006)
    with m.on(R.torso), m.at(p, M @ rx(90)), m.metal(): m.lathe([(-.002, .060), (.004, .058), (.008, .044)], 'copper', 14, (2, .3)); m.fan([(.046 * math.cos(a), .046 * math.sin(a), .009) for a in np.linspace(0, 2 * math.pi, 15)[:-1]], 'd-crest')
    with m.on(R.skirt): P = lambda a, t: H((np.asarray(a, float) - .5) * .17, t); cloth(m, P, 'wool', 5, 7, np.broadcast_to(grad(cr * .7, cr, 8), (8, 6, 3)), lining=('wool', cr * .4), rep=(1, 2), lrows=3); [line(m, P, [(a, t) for t in np.linspace(0, .98, 8)], .018, 'coppertrim', lift=.002) for a in (.05, .95)]; band(m, P, .93, .985, 'coppertrim', 5)
    arms(m, b, 'mail', np.ones(3), SL, [.008, .012, .016, .020, .018, .018, .018, .020, .018, .018, .016, .014], rep=(3, 7), cuff=('coppertrim', .07, None), fold=.03)
    with m.on(R.arm), m.both(R.SWAP): B.sleeve(m, b, [-.10, .15, .35, .55, .72, .72], [.018, .030, .030, .030, .034, .016], 'quilt', 12, (2, 1.5), col=q, wave=lambda i, a: 1 + .03 * np.sin(a * 5)); B.sleeve(m, b, [.73, .73, .66, .66], [.024, .040, .038, .026], 'coppertrim', 12, (1, 1), u=np.linspace(0, .4, 13))
    pauldron(m, 'LR', .110 * PK[b], 2, 'steel', lin('#aab0bd'), 'coppertrim', drop=.036, n=9, spread=86); return m
@gear('bastion-dress', 'chest', CHEST, tier=4, name='Bastion Plate Dress')
def c4(b):
    m = piece('bastion-dress'); w = ink('wool', '#2f5a52'); d = ink('wool', '#1c3a36'); st = lin('#c6ccd8'); bodice(m, b, .012, 'wool', w); coatskirt(m, b, 'wool', w, d, ('silk', ink('silk', '#b89a5a')), .20, (.295, .275), (5, 24), 8, .28, .016, 'goldtrim', edge='goldtrim', tw=.05)
    Sx = breast(m, b, .034, 'steel', st, 1.17, 1.475, 74, ridge=.016, back=.020); p, M = spot(Sx, .5, .40, .006)
    with m.on(R.torso), m.at(p, M @ rx(90)): gem(m, .024, '#7dffb0', n=8)
    with m.on(R.torso), m.metal():
        for i in range(2): z = 1.165 - .034 * i; S = on_trunk(b, .034 + .004 * i, z - .030, z + .012, -78, 78); cloth(m, S, 'steel', 12, 1, st * .9, lining=('steel', st * .3), rep=(1, .3), lrows=1)
    H = on_skirt(b, .040, 1.10, .66, (.290, .272), (0, 0), k=8, amp=0)
    with m.on(R.skirt), m.metal(), m.edge(40):                                # tassets: three hanging plates on either hip
        for a0 in (.165, .285, .715, .835):
            for j in range(2): P = lambda a, t, a0=a0, j=j: H(a0 + (np.asarray(a, float) - .5) * .125, .06 + .34 * j + (.42 + .0 * j) * np.asarray(t, float) + .10 * j * (1 - (2 * np.asarray(a, float) - 1) ** 2) * np.asarray(t, float)) + normal(H, np.full(np.shape(a), a0), np.full(np.shape(a), .4)) * (.014 - .006 * j); cloth(m, P, 'steel', 5, 2, st * (1 - .1 * (1 - j)), lining=('steel', st * .3), rep=(.5, .5), lrows=1, thick=.006); line(m, P, [(x, .93) for x in np.linspace(.02, .98, 6)], .016, 'goldtrim', lift=.0, thick=.004)
    arms(m, b, 'wool', w, SL, [.008, .012, .016, .018, .016, .016, .017, .018, .016, .015, .014, .013], fold=.04)
    with m.on(R.arm), m.both(R.SWAP), m.metal(): B.sleeve(m, b, [.42, .42, .6, .78, .78], [.014, .030, .032, .029, .014], 'steel', 12, (1, .6), col=st); B.sleeve(m, b, [1.25, 1.25, 1.5, 1.8, 1.8], [.014, .034, .032, .026, .012], 'steel', 12, (1, .8), col=st); B.sleeve(m, b, [1.32, 1.32, 1.24, 1.24], [.026, .039, .040, .026], 'goldtrim', 12, (1, 1), u=np.linspace(0, .4, 13))
    pauldron(m, 'LR', .122 * PK[b], 3, 'steel', st, 'goldtrim', drop=.046, n=10, spread=98, tip=.014); collar(m, b, .060, .030, .026, 'steel', st, st * .35, trim='goldtrim'); cloak(m, 'wool', w, .30, ('silk', ink('silk', '#b89a5a')), 14, 7, .034, 'goldtrim', wide=(.150, .33), k=4, amp=.05); return m
@gear('dawnhold-regalia', 'chest', CHEST, tier=5, name='Dawnhold Regalia')
def c5(b):
    m = piece('dawnhold-regalia'); n_ = ink('stars', '#2a3274'); nd = ink('stars', '#171b45'); cr = ink('silk', '#a5303f'); iv = ink('brocade', '#efe2c0'); bodice(m, b, .012, 'stars', n_, rep=(3, 2))
    coatskirt(m, b, 'brocade', iv, iv * .75, ('silk', cr * .6), .16, (.262, .248), (0, 0), 8, .2, .008, 'runes', rep=(5, 4), tw=.06, na=28, nt=6); coatskirt(m, b, 'stars', n_, nd, ('silk', cr), .17, (.315, .300), (14, 34), 8, .30, .022, 'suntrim', edge='suntrim', tw=.06, rep=(5, 3), rag=lambda a: .07 * np.cos(2 * np.pi * np.asarray(a)))
    T = on_trunk(b, .018, 1.06, 1.545, -26, 26)
    with m.on(R.torso): cloth(m, T, 'brocade', 6, 8, iv, rep=(.8, 1.5)); [line(m, T, [(a, t) for t in np.linspace(0, 1, 9)], .024, 'suntrim', lift=.002) for a in (.01, .99)]
    Sx = breast(m, b, .036, 'gold', lin('#fff0d0'), 1.255, 1.475, 70, trim='suntrim', ridge=.014, dip=.050, rep=(1, .8), back=.018); p, M = spot(Sx, .5, .46, .008)
    with m.on(R.torso), m.at(p, M @ rx(90)), m.metal(): m.lathe([(-.004, .056), (.006, .054), (.012, .042), (.008, .038)], 'gold', 14, (2, .3)); gem(m, .030, '#8fe0ff', 'dot-blue', None, n=10)
    for k_ in range(8):
        a = math.radians(k_ * 45 + 22.5)
        with m.on(R.torso), m.at(p, M @ ry(math.degrees(a))), m.metal(), m.edge(20): m.tube([(0, 0, .050), (0, -.002, .070), (0, .004, .098)], [(.011, .006), (.008, .005), (.001, .001)], 'gold', 4, (.2, .3))
    arms(m, b, 'stars', n_, SL + [2.02], [.008, .012, .016, .020, .020, .020, .020, .022, .026, .034, .046, .056, .062], lining=('silk', cr), extra=[0] * 8 + [.006, .016, .034, .050, .062], cuff=('suntrim', .12, None), fold=.05, rep=(2, 2)); 
    with m.on(R.arm), m.both(R.SWAP): B.sleeve(m, b, [1.3, 1.55, 1.95], [.010, .010, .010], 'brocade', 10, (1, 1), col=iv)
    shouldercape(m, -180, 180, .36, 'silk', cr, ('silk', cr * .5), na=22, nt=3, off=.024, k=9, amp=.06, trim='suntrim', rep=(4, 1), tw=.028); pauldron(m, 'LR', .130 * PK[b], 3, 'gold', lin('#ffeecb'), 'suntrim', lift=.016, drop=.044, n=10, spread=92, tip=.040, rise=.1); collar(m, b, .105, .026, .050, 'stars', n_, cr, trim='suntrim', peak=.04); cloak(m, 'stars', n_, .20, ('silk', cr), 16, 8, .040, 'suntrim', wide=(.155, .37), k=5, amp=.06, rep=(3, 4)); return m

# ---------------------------------------------------------------- gloves
def cuffs(m, b, ts, of, mat, col=None, rep=(1, 1), u=None, n=12):
    with m.on(R.arm), m.both(R.SWAP): B.sleeve(m, b, ts, of, mat, n, rep, col=col, **({'u': np.linspace(0, .3, n + 1)} if mat in lay()['strips'] else {}))
def knuckles(m, mat, col=None, r=.0125, gemcol=None):
    with m.both(R.SWAP), m.on(R.rigid('handL')), m.metal():
        for a in (-.033, -.011, .011, .033): m.ball(B.hp(.088, a, -.021), (r, r, r * .8), mat, 6, 4, col=col)
        if gemcol:
            with m.at(B.hp(.045, 0, -.0265), np.stack([B.H_, B.A_, -B.N_], 1)): gem(m, .018, gemcol, n=8)
@gear('pilgrim-wraps', 'gloves', GLOVES, tier=1, name='Pilgrim Wraps')
def g1(b): m = piece('pilgrim-wraps', R.hand); handwear(m, b, 'linen', '#b09a72', .003); [cuffs(m, b, [t + .10, t + .10, t, t], [.004, .010 + .002 * i, .011 + .002 * i, .004], 'bandage', ink('bandage', '#b09a72')) for i, t in enumerate((2.06, 1.98, 1.90))]; return m
@gear('warden-gloves', 'gloves', GLOVES, tier=2, name='Warden Gloves')
def g2(b): m = piece('warden-gloves', R.hand); l = ink('leather', '#6b4024'); handwear(m, b, 'leather', '#6b4024'); cuffs(m, b, [2.12, 2.04, 1.94, 1.84, 1.84], [.010, .014, .020, .027, .014], 'leather', l); cuffs(m, b, [2.06, 2.06, 1.98, 1.98], [.010, .020, .022, .012], 'strapstud', ink('strapstud', '#3f2615')); knuckles(m, 'copper', None, .008); return m
@gear('vigil-mitts', 'gloves', GLOVES, tier=3, name='Vigil Gauntlets')
def g3(b): m = piece('vigil-mitts', R.hand); handwear(m, b, 'leather', '#4a2a26'); cuffs(m, b, [2.14, 2.04, 1.94, 1.80, 1.80], [.008, .015, .020, .030, .014], 'quilt', ink('quilt', '#8f2f35')); cuffs(m, b, [1.86, 1.86, 1.79, 1.79], [.018, .033, .036, .020], 'coppertrim'); plates(m, 'steel', lin('#aab0bd')); return m
def plates(m, mat, col, trim=None):
    """Small overlapping plates on the back of the hand."""
    with m.both(R.SWAP), m.on(R.rigid('handL')), m.metal(), m.edge(30):
        for i, (h0, h1, w) in enumerate(((.058, .094, .046), (.030, .064, .043), (.000, .036, .038))): G = np.array([[B.hp(h, a * w, -(q + .0015 * i) + .010 * abs(a) ** 2.5) for a in (-1, -.5, 0, .5, 1)] for h, q in ((h0, .0262), (h1, .0225))]); m.grid(G, mat, np.linspace(0, .5, 5), [0, .3], col=col, flip=(np.cross(G[0, 4] - G[0, 0], G[1, 0] - G[0, 0]) @ B.N_) > 0)
@gear('bastion-gauntlets', 'gloves', GLOVES, tier=4, name='Bastion Gauntlets')
def g4(b): m = piece('bastion-gauntlets', R.hand); handwear(m, b, 'leather', '#2e3a3a'); st = lin('#c6ccd8'); cuffs(m, b, [2.15, 2.05, 1.94, 1.78, 1.78], [.010, .016, .024, .042, .018], 'steel', st); cuffs(m, b, [1.85, 1.85, 1.77, 1.77], [.024, .042, .047, .026], 'goldtrim'); plates(m, 'steel', st); knuckles(m, 'gold', None, .009); return m
@gear('dawnhold-grasps', 'gloves', GLOVES, tier=5, name='Dawnhold Grasps')
def g5(b): m = piece('dawnhold-grasps', R.hand); handwear(m, b, 'stars', '#2a3274'); go = lin('#ffeecb'); cuffs(m, b, [2.15, 2.05, 1.94, 1.84, 1.84], [.010, .014, .018, .024, .012], 'gold', go); cuffs(m, b, [1.92, 1.92, 1.84, 1.84], [.014, .024, .028, .014], 'suntrim'); plates(m, 'gold', go); knuckles(m, 'gold', go, .009, '#8fe0ff'); return m

# ---------------------------------------------------------------- boots
@gear('pilgrim-footwraps', 'boots', BOOTS, tier=1, name='Pilgrim Footwraps')
def b1(b):
    m = piece('pilgrim-footwraps', R.leg); boots(m, b, .26, 'worn', '#6f5840', flare=.006, shaft=4)
    with m.on(R.leg), m.both(R.SWAP): [B.legtube(m, b, [z, z, z + .045, z + .045], [.012, .031 + .002 * (i % 2), .032, .012], 'bandage', 12, (.4, 1), col=ink('bandage', '#a8936a' if i % 2 else '#94805a')) for i, z in enumerate((.20, .24, .28, .32, .36, .40))]; [B.legtube(m, b, [z, z, z + .014, z + .014], [.020, .039, .039, .020], 'rope', 12, (.4, 1), col=ink('rope', '#6b5336')) for z in (.25, .385)]
    return m
@gear('warden-boots', 'boots', BOOTS, tier=2, name='Warden Boots')
def b2(b):
    m = piece('warden-boots', R.leg); boots(m, b, .44, 'leather', '#6b4024', cuff=(.085, 'leather', ink('leather', '#8a5a34'), .014))
    with m.on(R.leg), m.both(R.SWAP):
        for z in (.17, .27): B.legtube(m, b, [z, z, z + .026, z + .026], [.020, .032, .032, .020], 'strapstud', 12, (.4, 1), col=ink('strapstud', '#3f2615')); p = B.legc(z + .013) + V(B.legr(b, z) * .2, -B.legr(b, z) - .036, 0); buckle_at(m, p, .036, 'copper')
    return m
def buckle_at(m, p, s, mat):
    with m.at(p): buckle(m, s, s, mat, t=.004)
@gear('vigil-boots', 'boots', BOOTS, tier=3, name='Vigil Boots')
def b3(b): m = piece('vigil-boots', R.leg); boots(m, b, .47, 'leather', '#4a2a26', cuff=(.10, 'quilt', ink('quilt', '#8f2f35'), .014), toe=('steel', lin('#7d8390'))); shinplate(m, b, .17, .40, .036, 'steel', lin('#aab0bd'), 'coppertrim', knee=False, spread=66); return m
@gear('bastion-greaves', 'boots', BOOTS, tier=4, name='Bastion Greaves')
def b4(b): m = piece('bastion-greaves', R.leg); boots(m, b, .46, 'leather', '#2e3a3a', toe=('steel', lin('#858b98'))); shinplate(m, b, .15, .46, .036, 'steel', lin('#c6ccd8'), 'goldtrim', spread=92); return m
@gear('dawnhold-sabatons', 'boots', BOOTS, tier=5, name='Dawnhold Sabatons')
def b5(b):
    m = piece('dawnhold-sabatons', R.leg); go = lin('#ffeecb'); boots(m, b, .47, 'stars', '#2a3274', cuff=(.06, 'suntrim', None, .012), toe=('gold', go * .75)); shinplate(m, b, .15, .42, .038, 'gold', go, 'suntrim', knee=False, spread=80)
    with m.on(R.leg), m.both(R.SWAP):
        p = V(*B.legc(.30)) + V(0, -B.legr(b, .30) - .046, .03)
        with m.at(p, rx(90)): gem(m, .019, '#8fe0ff', n=8)
        for s in (-1, 1):                                                   # little wings at the ankle
            for j in range(3): q = V(*B.legc(.14)) + V(s * (B.legr(b, .14) + .016), .01, .02); m.tube([q + V(0, .01 * j, -.008 * j), q + V(s * .010, .050 - .006 * j, .034 - .020 * j), q + V(s * .014, .098 - .016 * j, .082 - .034 * j)], [(.004, .012), (.005, .015), (.002, .003)], 'gold', 4, (.3, .6), soft=4, up=(1, 0, 0), col=go)
    return m

# ---------------------------------------------------------------- belts
def front(m, S, a=.5, t=.5, lift=.005): p, M = spot(S, a, t, lift); return m.at(p, M)
def face_(m, S, a=.5, t=.5, lift=.005): p, M = spot(S, a, t, lift); return m.at(p, M @ rx(90))      # +Z looks out of the surface: for gems, bosses
MID = R.mixed('hips', 'spine', .5)
@gear('pilgrim-rope', 'belt', (), tier=1, name='Pilgrim Rope')
def w1(b):
    m = piece('pilgrim-rope'); c = ink('rope', '#c0a873'); S = belt(m, b, 1.112, .030, .050, 'rope', c, tilt=.006); belt(m, b, 1.084, .030, .053, 'rope', c * .9, tilt=-.006); H = on_skirt(b, .050, 1.10, .3, (.290, .270), (0, 0), k=9, amp=0)
    with m.on(MID), front(m, S, .56, .8, .010): m.ball((0, 0, 0), (.026, .020, .028), 'leather', 7, 5, col=ink('leather', '#b59c68'))
    with m.on(R.skirt): [line(m, H, [(.07 + d * t, .02 + l * t) for t in np.linspace(0, 1, 6)], .020, 'rope', c, lift=.006, thick=.008, under=True, caps=True) for d, l in ((.010, .42), (.030, .34))]
    with m.on(R.skirt), front(m, H, .28, .10, .002): pouch(m, .085, .10, .05, 'rags', '#7d6547', '#5f4b33', 'bone')
    return m
@gear('warden-belt', 'belt', (), tier=2, name='Warden Belt')
def w2(b):
    m = piece('warden-belt'); S = belt(m, b, 1.100, .060, .040, 'strapstud', ink('strapstud', '#4f2f1b'), sag=.008); H = on_skirt(b, .052, 1.10, .3, (.300, .28), (0, 0), k=9, amp=0)
    with m.on(MID), front(m, S): buckle(m, .080, .070, 'copper', t=.008)
    for a in (.24, .34, .74):
        with m.on(R.skirt), front(m, H, a, .065, .006): pouch(m, .078 - .01 * (a > .5), .088, .048, 'leather', '#7a4a29', '#4f2f1b', 'copper')
    return m
@gear('vigil-girdle', 'belt', (), tier=3, name='Vigil Girdle')
def w3(b):
    m = piece('vigil-girdle'); S = belt(m, b, 1.100, .075, .042, 'strap', ink('strap', '#3a211d')); H = on_skirt(b, .056, 1.10, .3, (.300, .28), (0, 0), k=9, amp=0)
    with m.on(R.torso), m.metal():
        for a in np.linspace(0, 1, 13)[:-1]:
            if abs(a - .5) > .05:
                with front(m, S, a, .5, .003): m.box((.040, .009, .052), 'copper', bevel=.3, rep=(.2, .2))
    with m.on(MID), face_(m, S), m.metal(): m.lathe([(-.002, .050), (.008, .048), (.014, .034), (.011, .030)], 'copper', 12, (2, .3)); m.fan([(.032 * math.cos(a), .032 * math.sin(a), .011) for a in np.linspace(0, 2 * math.pi, 13)[:-1]], 'd-crest')
    with m.on(R.skirt), front(m, H, .76, .07, .006): pouch(m, .080, .092, .05, 'leather', '#4a2a26', '#33201c', 'copper')
    return m
@gear('bastion-girdle', 'belt', (), tier=4, name='Bastion Girdle')
def w4(b):
    m = piece('bastion-girdle'); S = belt(m, b, 1.100, .084, .046, 'steel', lin('#c6ccd8'), sag=.014)
    with m.on(R.torso): [line(m, S, [(a, t) for a in np.linspace(0, 1, 27)], .018, 'goldtrim', lift=.001, thick=.005) for t in (.10, .90)]
    with m.on(MID), front(m, S, .5, .5, .008), m.metal(): m.plate([(0, -.066), (.040, -.020), (.050, .030), (.020, .050), (-.020, .050), (-.050, .030), (-.040, -.020)], .012, 'gold', dome=.010)
    with m.on(MID), face_(m, S, .5, .5, .024): gem(m, .018, '#7dffb0', setting=None, n=8)
    return m
@gear('dawnhold-cincture', 'belt', (), tier=5, name='Dawnhold Cincture')
def w5(b):
    m = piece('dawnhold-cincture'); S = belt(m, b, 1.100, .086, .046, 'suntrim', sag=.016); H = on_skirt(b, .060, 1.10, .17, (.318, .305), (0, 0), k=9, amp=0)
    with m.on(R.skirt):
        P = lambda a, t: H((np.asarray(a, float) - .5) * .085, t); cloth(m, P, 'stars', 3, 6, ink('stars', '#a5303f'), lining=('silk', ink('silk', '#5a1a26')), rep=(.5, 2), lrows=2, ts=np.linspace(.02, .62, 7)); [line(m, P, [(a, t) for t in np.linspace(.02, .61, 6)], .014, 'suntrim', lift=.002) for a in (.05, .95)]; line(m, P, [(a, .635) for a in np.linspace(0, 1, 4)], .050, 'fringe', ink('fringe', '#f0c860'), lift=.0, under=True)
    with m.on(MID), face_(m, S, .5, .5, .008), m.metal():
        m.lathe([(-.004, .058), (.008, .056), (.016, .042), (.012, .036)], 'gold', 14, (2, .3)); gem(m, .030, '#8fe0ff', 'dot-blue', None, n=10)
    with m.on(R.torso):
        for a in (.34, .42, .58, .66, .16, .84):
            with face_(m, S, a, .5, .004): gem(m, .014, '#d8404c', n=6)
    return m
