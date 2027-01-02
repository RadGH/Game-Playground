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
    return P
