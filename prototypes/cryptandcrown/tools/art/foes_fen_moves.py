"""Moves of act 2 (the Drowned Fen). `fen_pool` is the dead pool of foes_rigs.py with the moves of the drowned, the eel spearer, the sedge witch and the lock diver added: one skeleton for all of them."""
import math
import numpy as np
import foes_rigs as G
from hk_math import V, norm, rx, ry, rz
from form import smooth
from foes_clips import more, add, go, breathe, arr, sin, cos, pi
def hide(ps, a, b, side=0):
    """The thing in the hand is gone from frame a up to frame b (thrown, then a new one is taken)."""
    for f, p in enumerate(ps): p['arr'] = np.array(p['arr'], float); p['arr'][side] = 0. if a <= f < b else 1.
    return ps
def facedown(play, b, yaw=6, n=38, **hold):
    """Staggers, goes to the knees, falls on the face."""
    flat = dict(root=[.02, -.62, -.835, 88, 0, yaw], sp=[-3, 0, 0], ch=[-6, 0, 3], hd=[-14, 0, 56], hR=[-.52, -.10, 1.72, .2, -.2, 1, 0], hL=[.50, -.06, 1.16, -.1, -.1, -1, 0], eR=[-1, .2, 0], eL=[1, .3, 0], fR=[-.17, .36, .07, 84, -8], fL=[.20, .34, .07, 82, 10], g=[.8, .8], w=[0, 0], up=[0, 0], **hold); kn = dict(root=[0, .0, -.46, 14, 3, 4], sp=[12, 0, 0], ch=[16, 2, 2], hd=[20, 6, 4], hR=[-.36, -.34, .92, 0, -1, -.3, 0], hL=[.34, -.36, .96, 0, -1, -.3, 0], g=[.6, .6], w=[0, 0], fR=[-.15, .42, .02, 62, -8], fL=[.15, .38, .02, 62, 8])
    return play([(0, 's', {}), (6, 'o', dict(root=[0, .07, -.10, -7, -4, 8], sp=[-4, 0, 0], ch=[-10, -4, 6], hd=[16, -12, 4], hR=[-.50, -.20, 1.22, -.3, -.8, .3, 0], hL=[.46, -.22, 1.26, .3, -.8, .3, 0])), (16, 'i', kn), (20, 's', dict(kn, root=[0, -.04, -.48, 20, 3, 5], hd=[24, 8, 6])), (28, 'i', dict(flat, hd=[10, 0, 40])), (30, 'o', dict(flat, root=[.02, -.62, -.80, 84, 0, yaw], hd=[-6, 0, 50])), (33, 's', flat)], b, n)
def wetcloth(a, b_):
    """While the body is under the ground its clothes keep to it (the cloth has a floor and would be pushed up through it)."""
    def run(Ws):
        for f, W in enumerate(Ws):
            k = float(smooth(f, a, b_))
            for n in W:
                if n[:4] in ('skir', 'cape') or n[:3] == 'hem': W[n] = W['chest' if n[:4] == 'cape' else 'hips'] * (1 - k) + W[n] * k
        return Ws
    return run
def fen_pool():
    P = G.dead_pool(); S = P.S; R = S.R; play = R.play; B = R.READY; w = {k: v.copy() for k, v in P.poses['wr_idle'][0].items()}
    # --- the drowned come up out of the water: the head first, slowly, then they haul themselves out. Frame 0 is wholly under the ground
    d = -2.35; und = dict(root=[0, .10, d, 4, 0, 0], sp=[4, 0, 0], ch=[4, 0, 0], hd=[-24, 6, 0], hR=[-.34, -.24, 2.16 + d, 0, -.3, 1, 0], hL=[.30, -.20, 1.20 + d, 0, -.6, 1, 0], eR=[-1, -.1, .2], g=[1, 1], w=[0, 0], fR=[-.15, .10, d, 20, -8], fL=[.15, .06, d, 20, 8])
    def up(z, **k): q = {a: list(v) for a, v in und.items()}; [q[a].__setitem__(2, und[a][2] + z) for a in ('root', 'hR', 'hL', 'fR', 'fL')]; q.update(k); return q
    P.add('dr_rise', play([(0, 's', und), (9, 'o', up(.62)), (15, 's', up(.66, w=[-50, 0], hR=[-.24, -.42, .10, 0, -1, .1, 0], g=[1, 1])), (25, 'o', up(1.45, hR=[-.34, -.52, .06, 0, -1, -.2, 0], hL=[.34, -.50, .06, 0, -1, -.2, 0], w=[-50, -50], ch=[14, 0, 0], sp=[8, 0, 0], hd=[-34, 10, 0])), (36, 's', dict(root=[0, .10, -.52, 34, 0, 0], sp=[16, 0, 0], ch=[18, 0, 0], hd=[-46, 8, 0], hR=[-.34, -.56, .10, 0, -1, -.2, 0], hL=[.34, -.54, .10, 0, -1, -.2, 0], w=[-50, -50], g=[1, 1], fR=[-.17, .34, .0, 46, -8], fL=[.17, -.06, 0, 0, 12])), (54, 's', {})], w, 55), hit=9, back=False, after=wetcloth(28, 44))
    # --- the eel spearer: the spear goes back over the shoulder, flies at 14, a new one comes off the back
    s_ = more(B, root=[0, 0, -.06, 7, 0, -12], sp=[6, 0, -3], ch=[8, 0, -4], hd=[-14, 4, 18], hR=[-.38, -.34, 1.16, .03, -.10, 1, 0], hL=[.34, -.24, 1.02, -.1, -1, -.1, 0], eR=[-1, .5, -.1], eL=[1, .5, .1], g=[0, .5], w=[0, -10], fR=[-.17, .08, 0, 0, -34], fL=[.17, -.20, 0, 0, 20]); P.add('sf_idle', breathe(64, s_, 1.1, 1.4, 8), loop=True)
    P.add('sf_walk', go(32, more(s_, hR=[-.36, -.22, 1.06, .0, -.55, .85, 0]), .32, .28, .61, .09, .020, 4, .8, -.07, wide=.115, swing=.5), loop=True, stride=.60 / .61); P.add('sf_run', go(20, more(s_, hR=[-.36, -.10, 1.10, .0, -.9, .45, 0]), .46, .36, .38, .18, .034, 8, 1., -.09, wide=.10, swing=.8), loop=True, stride=.82 / .38)
    aim_ = (0, -1, .06, 0); w1 = dict(root=[0, .12, -.10, -6, 0, -34], sp=[-5, 0, -12], ch=[-8, 4, -26], hd=[0, 0, 62], hR=[-.36, .22, 1.70, *aim_], hL=[.16, -.66, 1.48, 0, -1, .1, 0], eR=[-1, .1, -.2], eL=[1, .2, -.4], up=[12, 4], g=[0, .8], fR=[-.19, .22, 0, 0, -50], fL=[.15, -.30, 0, 0, 6]); rel = dict(root=[0, -.20, -.13, 13, 0, 18], sp=[8, 0, 8], ch=[12, -3, 24], hd=[-18, 0, -36], hR=[-.16, -.56, 1.90, 0, -1, .2, 0], hL=[.46, .0, 1.06, .1, -1, 0, 0], eR=[-.8, .1, -.5], g=[0, .6], fR=[-.18, .18, 0, 40, -24], fL=[.16, -.38, 0, 0, 8])
    P.add('sf_shoot', hide(play([(0, 's', {}), (8, 's', w1), (11, 'l', dict(w1, root=[0, .14, -.11, -8, 0, -36], hR=[-.35, .27, 1.71, *aim_])), (14, 'i', rel), (17, 'o', dict(rel, root=[0, -.20, -.15, 16, 0, 22], hR=[.02, -.62, 1.34, .2, -1, -.2, 0], g=[.6, .6])), (26, 's', dict(root=[0, .02, -.06, 2, 0, -14], ch=[2, 0, -10], hd=[-8, 6, 24], hR=[-.20, .20, 1.72, .1, .3, 1, 0], eR=[-1, -.1, .1], up=[14, 0], g=[.3, .5])), (30, 's', dict(ch=[4, 0, -6], hR=[-.30, .02, 1.66, .05, -.1, 1, 0], eR=[-1, .1, -.1], up=[8, 0])), (40, 's', {})], s_, 41), 14, 27), hit=14, src='weaponR')
    P.add('sf_death', hide(facedown(play, s_), 9, 999), back=False)
    # --- the sedge witch: bent over her staff; `cast` throws the light of the lantern forward (18), `cast2` stamps the staff down and pulls the reeds up (16)
    h = more(B, root=[0, .04, -.07, 11, 0, -8], sp=[9, 0, -2], ch=[14, 0, -4], hd=[-24, 4, 14], hR=[-.36, -.50, 1.16, .02, -.06, 1, 0], hL=[.30, -.52, 1.16, -.2, -1, -.1, 0], eR=[-1, .5, -.1], eL=[1, .4, .1], g=[0, .8], w=[0, -34], fR=[-.14, .06, 0, 0, -24], fL=[.14, -.12, 0, 0, 16])
    def knead(p, t, c, s): p['hL'][2] += .05 * s; p['hL'][0] += .03 * c; p['hd'][1] += 5 * s; p['hd'][2] += 6 * sin(4 * pi * t); p['w'][1] += 10 * c
    P.add('sw_idle', breathe(76, h, 1.3, 1.6, 6, knead), loop=True); P.add('sw_walk', go(36, h, .26, .24, .62, .06, .018, 2, .6, -.075, wide=.10, swing=.35, roll=4), loop=True, stride=.50 / .62)
    c1 = dict(root=[0, .10, -.02, -2, 0, -20], sp=[-2, 0, -8], ch=[-4, 4, -18], hd=[-6, 0, 40], hR=[-.42, -.16, 1.52, -.05, .22, 1, 0], hL=[.42, -.10, 1.60, .3, -.3, 1, 0], eL=[1, .3, -.3], g=[0, 1], w=[0, -40], up=[12, 10]); c2 = dict(root=[0, -.14, -.12, 16, 0, 10], sp=[10, 0, 6], ch=[14, 0, 14], hd=[-30, 0, -22], hR=[-.16, -.70, 1.34, .05, -.62, .85, 0], hL=[.34, -.62, 1.40, 0, -1, .5, 0], eR=[-.8, .3, -.5], g=[0, 1], w=[0, -50], fL=[.15, -.32, 0, 0, 10], fR=[-.15, .12, 0, 26, -20])
    P.add('sw_cast', play([(0, 's', {}), (11, 's', c1), (14, 'l', dict(c1, root=[0, .11, -.01, -3, 0, -21])), (18, 'i', c2), (24, 'l', dict(c2, root=[0, -.14, -.13, 16, 0, 12], hL=[.40, -.56, 1.46, 0, -1, .7, 0])), (37, 's', {})], h, 38), hit=18, src='weaponR')
    k1 = dict(root=[0, .06, .0, -2, 0, 0], sp=[0, 0, 0], ch=[0, 0, 0], hd=[-10, 0, 0], hR=[-.22, -.44, 1.58, 0, -.02, 1, 0], hL=[.24, -.46, 1.02, -.2, -1, -.5, 0], g=[0, 1], w=[0, 0], up=[12, 0]); k2 = dict(root=[0, -.04, -.22, 20, 0, 0], sp=[12, 0, 0], ch=[16, 0, 0], hd=[-34, 0, 0], hR=[-.22, -.56, 1.02, 0, -.02, 1, 0], hL=[.32, -.62, .70, 0, -1, -.3, 0], g=[0, 1], w=[0, -50], fR=[-.17, .16, 0, 26, -22], fL=[.17, -.20, 0, 0, 18]); k3 = dict(k2, root=[0, .04, -.05, 4, 0, 0], sp=[2, 0, 0], ch=[2, 0, 0], hd=[-16, 0, 0], hL=[.40, -.48, 1.66, 0, -.6, 1, 0], up=[0, 10], w=[0, -70])
    P.add('sw_cast2', play([(0, 's', {}), (11, 's', k1), (16, 'i', k2), (19, 'l', k2), (28, 'o', k3), (33, 'l', dict(k3, hL=[.41, -.47, 1.69, 0, -.6, 1, 0])), (45, 's', {})], h, 46), hit=16, src='weaponR')
    P.add('sw_death', facedown(play, h, 4, 40), back=False)
    # --- the lock diver: every step weighs, the lid always in front
    d_ = more(B, root=[0, 0, -.075, 4, 0, -20], sp=[3, 0, -5], ch=[4, 0, -8], hd=[-3, 0, 30], hL=[.10, -.46, 1.14, .0, -.06, 1, 0], eL=[1, .1, -.5], hR=[-.46, -.10, 1.16, -.20, -.10, 1, 0], eR=[-1, .5, -.1], g=[0, 0], fR=[-.21, .14, 0, 0, -44], fL=[.18, -.24, 0, 0, 8])
    def lumber(p, ph, c, s): p['root'][4] += 3 * sin(2 * pi * (ph - .05)); p['hd'][0] += 1.5 * cos(4 * pi * ph)
    P.add('dv_idle', breathe(76, d_, 1.3, 1.1, 5), loop=True); P.add('dv_walk', go(42, more(d_, root=[0, 0, -.06, 3, 0, 0]), .25, .23, .66, .10, .030, 4, .6, -.07, toe=30, wide=.155, roll=6, swing=.2, fix=lumber), loop=True, stride=.48 / .66)
    bk = dict(root=[0, .10, -.05, -7, 0, -32], sp=[-4, 0, -11], ch=[-8, 4, -26], hd=[2, 0, 62], hR=[-.44, .12, 1.72, -.15, .70, .75, 0], hL=[.16, -.44, 1.18, 0, -.1, 1, 0], up=[12, 0]); dn = dict(root=[0, -.18, -.16, 15, 0, 14], sp=[10, 0, 8], ch=[17, -4, 20], hd=[-20, 0, -30], hR=[-.08, -.62, 1.16, .12, -1, .42, 0], hL=[.36, -.24, 1.08, .15, 0, 1, 0], fR=[-.20, .16, 0, 30, -20], fL=[.20, -.40, 0, 0, 8])
    P.add('dv_attack', play([(0, 's', {}), (13, 's', bk), (17, 'l', dict(bk, root=[0, .11, -.045, -8, 0, -33])), (22, 'i', dn), (26, 'o', dict(dn, root=[0, -.18, -.18, 17, 0, 18], hR=[.02, -.60, 1.06, .2, -1, .30, 0])), (41, 's', {})], d_, 42), hit=22)
    P.add('dv_attack2', play([(0, 's', {}), (11, 's', dict(root=[0, .12, -.11, -3, 0, 18], sp=[0, 0, 8], ch=[0, 0, 26], hd=[0, 0, -38], hL=[.24, -.30, 1.16, 0, 0, 1, 0])), (17, 'i', dict(root=[0, -.28, -.15, 13, 0, -26], sp=[6, 0, -8], ch=[10, 0, -20], hd=[-12, 0, 42], hL=[.06, -.62, 1.26, 0, -.1, 1, 0], hR=[-.52, .06, 1.08, -.3, .1, 1, 0], fR=[-.20, .16, 0, 30, -30], fL=[.19, -.44, 0, 0, 6])), (22, 'o', dict(root=[0, -.28, -.15, 13, 0, -26], sp=[6, 0, -8], ch=[10, 0, -20], hd=[-12, 0, 42], hL=[.06, -.60, 1.24, 0, -.1, 1, 0], hR=[-.52, .06, 1.08, -.3, .1, 1, 0], fR=[-.20, .16, 0, 30, -30], fL=[.19, -.44, 0, 0, 6])), (38, 's', {})], d_, 39), hit=17)
    kn = dict(root=[0, .02, -.45, 8, 3, 4], sp=[9, 0, 0], ch=[14, 2, 2], hd=[26, 8, 6], hR=[-.44, -.36, .86, -.2, -1, -.1, 0], hL=[.36, -.42, .72, .2, -.5, 1, 0], fR=[-.18, .42, .03, 62, -8], fL=[.18, .38, .03, 62, 8]); sd_ = dict(root=[-.30, -.02, -.72, 6, -80, 10], sp=[4, 0, 0], ch=[6, -3, 0], hd=[6, -6, 10], hR=[.16, -.58, 1.22, .1, -.5, -1, 0], hL=[-.30, -.66, .50, .2, -.7, .5, 0], eR=[-.3, .5, 1], eL=[0, -1, 1], g=[.5, .1], fR=[-.22, .10, .12, 30, -60], fL=[-.10, .42, .22, 50, -50])
    P.add('dv_death', play([(0, 's', {}), (7, 'o', dict(root=[0, .08, -.10, -8, 4, 8], sp=[-5, 0, 0], ch=[-9, 4, 6], hd=[8, 10, 4], hR=[-.56, -.18, 1.16, -.3, -.8, .5, 0], hL=[.44, -.28, 1.10, .2, -.2, 1, 0])), (18, 'i', kn), (26, 's', dict(kn, root=[0, .02, -.47, 14, 0, 4], hd=[32, 4, 6])), (36, 'i', sd_), (39, 'o', dict(sd_, root=[-.30, -.02, -.69, 6, -76, 10])), (43, 's', sd_)], d_, 48), back=False)
    return P
