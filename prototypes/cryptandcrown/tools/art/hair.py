"""Hair, beards and brows out of shaped locks. Everything here is in head space: wrap it in `with headspace(m):`."""
import math
import numpy as np
from hk_math import V, norm, rx, ry, rz, aim
from form import Form, lin, smooth, spline, table
import champion as R, faces
from faces import u_of, V0, CHIN, HH
from body import ink, headspace, HEADK, HEADZ

def on_head(F, th, s, off=0.):
    """A point on the skull: th = degrees from the front (+ = left), s = height (0 chin .. 1 crown)."""
    th, s, off = np.broadcast_arrays(np.asarray(th, float), np.asarray(s, float), np.asarray(off, float)); P, _, _ = faces.skull(u_of(np.clip(th, -180, 180)), V0 + (1 - V0) * s, F, False); c = np.array([0, .005, CHIN + .50 * HH]); d = P - c; d = d / (np.linalg.norm(d, axis=-1, keepdims=True) + 1e-9); return P + d * off[..., None]
def sweep(F, a, b, n=6, off=(.006, .014), bow=.010):
    """n points over the head from a = (th, s) to b, the short way round the skull."""
    c = np.array([0, .005, CHIN + .50 * HH]); A, E = on_head(F, *a) - c, on_head(F, *b) - c; u, v = norm(A), norm(E); w = math.acos(max(-1, min(1, u @ v))); out = []
    for q in np.linspace(0, 1, n): d = (math.sin((1 - q) * w) * u + math.sin(q * w) * v) / math.sin(w); r = 1 / math.sqrt((d[0] / .115) ** 2 + (d[1] / .128) ** 2 + (d[2] / .174) ** 2); p = c + d * r; out.append(on_head(F, math.degrees(math.atan2(p[0], -p[1])), min(.999, (p[2] - CHIN) / HH), off[0] + (off[1] - off[0]) * q + bow * math.sin(math.pi * q)))
    return out
def cap(m, F, line, off=.012, col=None, na=24, nt=7, rep=(6, 1), thick=None, puff=None, top=1.0, roots=.55, edge=.25):
    """Hair lying on the head, from the hair line `line` = [(th, s), ...] up to the crown."""
    L = table([(t, s) for t, s in line]); th = np.linspace(-180, 180, na + 1); lo = L(np.abs(th))[..., 0]; G = []
    for i in range(nt + 1):
        q = i / nt; s = lo + (top - lo) * q; o = off * (edge + (1 - edge) * smooth(q, 0, .22)) + (0 if puff is None else np.array([puff(a, b) for a, b in zip(th, s)])) * smooth(q, 0, .2); o = o * (1 - .55 * smooth(q, .80, 1)); G.append(on_head(F, th, s, o + .0016 * np.sin(np.radians(th) * 17) * smooth(q, 0, .3)))
    c = col; C = grad_(c * roots, c, nt + 1); m.grid(np.array(G), 'hair', np.linspace(0, rep[0], na + 1), np.linspace(0, rep[1], nt + 1), col=C)
def grad_(a, b, n): t = np.linspace(0, 1, n)[:, None, None]; return np.asarray(a) * (1 - t) + np.asarray(b) * t
def lock(m, pts, w, t, col, tip=1.25, soft=8, n=6, root=.70, rep=(1, 1), up=None, twist=0, sh=None):
    """One shaped lock through pts: w wide, t thick, swelling and then running to a point."""
    P = np.array(pts, float); k = len(P); x = np.linspace(0, 1, k); sh = sh or (lambda q: (.62 + .9 * q - 1.5 * q ** 2.4) if q < .999 else .04); r = [(w * max(.05, sh(q)), t * max(.06, sh(q))) for q in x]; d = P[1] - P[0]; c0 = np.array([0, .005, CHIN + .50 * HH]); o = norm(P[0] - c0) if up is None else V(*up); q = np.linspace(0, 1, soft)[:, None]; C = col * (root + (tip - root) * q)
    m.tube(P, r, 'hair', n, rep, caps=(False, False), up=o, soft=soft, col=C, twist=twist)
def rows(m, F, starts, flow, w, t, col, seed=1, jit=.1, off=(.010, .022), soft=7, n=6, tip=1.25):
    """A row of locks: starts = [(th, s)], flow(th, s, q) -> (th, s, extra off) along the lock."""
    r = np.random.default_rng(seed)
    for th, s in starts:
        k = 1 + r.normal(0, jit); q = np.linspace(0, 1, 5); pts = [on_head(F, a, b, off[0] + (off[1] - off[0]) * x + e) for x in q for a, b, e in [flow(th, s, x)]]; lock(m, pts, w * k, t, col * (1 + r.normal(0, .07)), soft=soft, n=n, tip=tip)
def braid(m, pts, w, col, n=9, rings=None, ringmat='gold', k=5, flat=.8, end=True, tw=1.):
    """A thick plait along pts: lobes that cross left and right."""
    P = spline(pts, n * 2 + 1); 
    for i in range(n * 2):
        p = P[i]; d = norm(P[i + 1] - P[i]); f = norm(V(0, -1, 0) - (V(0, -1, 0) @ d) * d); x = np.cross(d, f); s = 1 if i % 2 else -1; q = i / (n * 2); ww = w * (1 - .45 * q ** 1.5); L = np.linalg.norm(P[i + 1] - P[i]); a = p + x * s * ww * .62 - d * L * .9; b_ = p - x * s * ww * .30 + d * L * 1.5; mid = (a + b_) / 2 + x * s * ww * .30 + f * ww * .24
        m.tube([a, mid, b_], [(ww * .30, ww * .30), (ww * .56, ww * .50 * flat), (ww * .22, ww * .24)], 'hair', k, (.5, .5), caps=(True, True), soft=5, up=f, col=col * (1.05 if s > 0 else .90) * np.linspace(.78, 1.12, 5)[:, None])
        if rings and i in rings: m.gloss = 1.; m.ring(p + d * L * .3, ww * .80, ww * .15, ringmat, 9, 5, rep=(1, .3), axis=d, flat=1.9); m.gloss = 0.
    if end: e = P[-1]; d = norm(P[-1] - P[-2]); m.tube([e - d * .01, e + d * w * .9, e + d * w * 2.3], [(w * .28, w * .25), (w * .52, w * .42), (w * .06, w * .05)], 'hair', 6, (.6, .5), soft=5, caps=(True, False), col=col * 1.05)
def beard(m, F, top, off, col, nt=6, na=16, span=98, rep=(4, 1), rag=.22):
    """Beard as a shell along the jaw: top(th) = upper edge height, off(th, q) = thickness, q = 0 at the lower edge."""
    th = np.linspace(-span, span, na + 1); G = []
    for i in range(nt + 1): q = i / nt; s = np.array([top(abs(a)) * (1 + (rag * (.5 - (j % 2)) if q > .99 else 0)) for j, a in enumerate(th)]) * q; G.append(on_head(F, th, s, np.array([off(abs(a), q) for a in th])))
    un = on_head(F, th, np.zeros(na + 1), 0) + np.array([0, .035, .012]); m.grid(np.array([un] + G), 'hair', np.linspace(0, rep[0], na + 1), np.linspace(0, rep[1], nt + 2), col=grad_(col * 1.0, col * .80, nt + 2))
def moustache(m, F, col, w=.045, t=.011, drop=.05, out=.012, soft=8, curl=0., s0=None, up=0.):
    for sd in (-1, 1):
        s1 = faces.SM + .062 if s0 is None else s0; P = [on_head(F, sd * 1.5, s1, out + .012), on_head(F, sd * 10, s1 - .010, out + .016), on_head(F, sd * 19, s1 - .035, out + .012), on_head(F, sd * 25, s1 - .035 - drop, out + .008) + V(sd * curl, 0, up)]; lock(m, P, w * .28, t, col, soft=soft, root=.9, tip=1.15, up=(0, -1, .2))
