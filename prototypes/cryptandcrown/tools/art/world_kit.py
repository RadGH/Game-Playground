"""Shape kit of the world packs: a copy of twentyages/tools/art/kit.py that reads world-layout.json, keeps textures at one scale on any size of part
(MAT below) and adds bevelled blocks. Small helpers that build chunky low-poly models out of rings, boxes, plates and roofs.

A Model collects points and faces. Every face knows its texture tile, and every point its bone (m.bone).
Units are metres, Z is up, models face -Y. The model's right hand is at -X.
"""
import json, math, os
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
LAY = json.load(open(os.path.join(HERE, os.environ.get('ART_SET', 'world') + '-layout.json')))   # act 2 sets ART_SET=fen (fen_kit.py) and gets its own picture
SIZE = LAY['size']
PAD = 2.5                                                        # px kept clear at a cell's edge

import sys; sys.path.insert(0, os.path.normpath(os.path.join(HERE, '../../../twentyages/tools/art'))); sys.dont_write_bytecode = True
from kitmath import V, norm, rx, ry, rz, aim
# plain materials: how many metres one tile covers. Parts show a piece of the tile at that scale; every other cell is a picture and is shown whole.
MAT = dict(rock=1.1, mossrock=1.1, pale=1.1, palemoss=1.1, gstone=1.1, cstone=1.1, flag_a=1.0, flag_b=1.0, flag_c=1.0, flag_d=1.0, flag_moss=1.0, flag_crack=1.0, flag_blood=.95, bstone=1.1, wallfill=1.1, bone=.7, wax=.25, iron=.7, irondark=.7, rust=.7, bronze=.7, verdigris=1.0, gold=.4, clay=.8, wood=.9, woodgrey=.9, boards=1.0, boardsgrey=1.0, coffin=1.0, bark=1.0, deadbark=1.0, barkmoss=1.0, birch=1.0,
           strata=2.0, turf=1.1, drygrass=1.1, hay=1.0, soil=1.2, moss=.9, leather=.6, canvas=1.3, ropewood=.9, web=.5, void=1, rugdark=1, brick=1.0, rope=.35, feather=.4)
def fold(t):
    """Runs up and down between 0 and 1, so a texture can go on for ever without a jump."""
    t = t % 2; return t if t <= 1 else 2 - t


GRAIN = ('wood', 'woodgrey', 'boards', 'boardsgrey', 'coffin', 'ropewood')                # the grain runs along the longer side
class Model:
    TINT = {}                                                    # texture name -> colour baked into the corners (for greyish textures)
    SWAP = {}                                                    # texture names to replace while a variant of a model is being built
    def __init__(self, name, smooth=42):
        self.name, self.smooth = name, smooth
        self.v, self.b, self.f, self.uv, self.tint, self._tile = [], [], [], [], [], None
        self.bone = 0
        self.R, self.T = np.eye(3), np.zeros(3)
        self.stack = []
        self.rng = np.random.default_rng(abs(hash_name(name)))
        self.minao = .5; self.info = {}                            # info: extra lines for the manifest (light, solid, footprint, blocks, bits, open ...)

    # ------------------------------------------------ placing: `with m.at(pos, rot, scale):`
    def at(self, pos=(0, 0, 0), rot=None, scale=1.0):
        m = self
        class C:
            def __enter__(s):
                m.stack.append((m.R, m.T))
                S = np.diag(np.ones(3) * scale) if np.isscalar(scale) else np.diag(V(*scale))
                m.T = m.R @ V(*pos) + m.T
                m.R = m.R @ (rot if rot is not None else np.eye(3)) @ S
            def __exit__(s, *a): m.R, m.T = m.stack.pop()
        return C()
    def on(self, bone):
        m = self
        class C:
            def __enter__(s): s.o = m.bone; m.bone = bone
            def __exit__(s, *a): m.bone = s.o
        return C()

    def pt(self, p):
        self.v.append(self.R @ np.asarray(p, float) + self.T); self.b.append(self.bone); return len(self.v) - 1
    def back(self, i):
        """A second point in the same place, for the back of a thin leaf or blade (two faces may not share all their points)."""
        self.v.append(self.v[i].copy()); self.b.append(self.bone); return len(self.v) - 1
    def face(self, idx, uv):
        if np.linalg.det(self.R) < 0: idx, uv = idx[::-1], uv[::-1]
        # drop repeated points (a ring shrunk to a tip)
        i2, u2 = [], []
        for i, u in zip(idx, uv):
            if not i2 or i != i2[-1]: i2.append(i); u2.append(u)
        if len(i2) > 1 and i2[0] == i2[-1]: i2.pop(); u2.pop()
        if len(i2) < 3: return
        self.f.append(tuple(i2)); self.uv.append([tuple(u) for u in u2]); self.tint.append(self.TINT.get(self._tile))

    # ------------------------------------------------ texture places
    def uvp(self, tile, s, t):
        """s, t in 0..1 (t = 1 at the top). For strips, s is in metres along the wall."""
        tile = self._tile = self.SWAP.get(tile, tile)
        if tile in LAY['strips']:
            k = LAY['strips'][tile]
            y = k['y'] + 1.5 + (k['h'] - 3) * (1 - t)
            return (s / k['len'], 1 - y / SIZE)
        k = LAY['cells'][tile]
        s, t = min(1, max(0, s)), min(1, max(0, t))
        return ((k['x'] + PAD + (k['w'] - 2 * PAD) * s) / SIZE, 1 - (k['y'] + PAD + (k['h'] - 2 * PAD) * (1 - t)) / SIZE)

    # ------------------------------------------------ rings along a path
    def loft(self, rings, tile, n=8, sq=2.0, caps=(True, True), auto=False, phase=None, wrap=1.0, front=None, capt=None, tr=(0, 1), up=(0, 1, 0), tiles=None):
        """rings: list of (x, y, z, rx, ry) or (x, y, z, r). sq: 2 = round, 4+ = boxy. A radius of 0 makes a tip.
        auto: rings stand square to the path (tubes, limbs); otherwise they lie flat.
        front: tile for the front (-Y) faces, laid on flat (used for painted faces)."""
        self._o = float(self.rng.uniform(0, 4)) if n else 0
        R = [(r[0], r[1], r[2], r[3], r[4] if len(r) > 4 else r[3]) for r in rings]
        ph = math.pi / n if phase is None else phase
        P = np.array([r[:3] for r in R], float)
        ang = [ph + 2 * math.pi * k / n - math.pi / 2 for k in range(n + 1)]
        def shape(a):
            c, s = math.cos(a), math.sin(a)
            k = 1 / (abs(c) ** sq + abs(s) ** sq) ** (1 / sq); return c * k, s * k
        ids, loc = [], []
        for i, r in enumerate(R):
            if auto:
                d = norm(P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]); F = aim(d, up)
            else: F = np.eye(3)
            if r[3] == 0 and r[4] == 0:
                q = self.pt(P[i]); ids.append([q] * n); loc.append([P[i]] * n)
            else:
                row, lr = [], []
                for k in range(n):
                    c, s = shape(ang[k]); p = P[i] + F @ V(c * r[3], s * r[4], 0); lr.append(p); row.append(self.pt(p))
                ids.append(row); loc.append(lr)
        d = [0]
        for i in range(1, len(P)): d.append(d[-1] + np.linalg.norm(P[i] - P[i - 1]) + .6 * abs(R[i][3] - R[i - 1][3]))
        L = d[-1] or 1
        strip = tile in LAY['strips']
        per = 2 * math.pi * max((r[3] + r[4]) / 2 for r in R)
        allp = np.array([p for l in loc for p in l]); lo, hi = allp.min(0), allp.max(0)
        span = []; pos = 0.0; up_ = True                           # places along the length for plain materials: go up, turn round at the end of the tile
        for i in range(len(R) - 1):
            tl = self.SWAP.get(tiles[i] if tiles else tile, tiles[i] if tiles else tile); q = min(1, (d[i + 1] - d[i]) / MAT[tl]) if tl in MAT else 0
            if up_ and pos + q > 1.0001: up_ = False
            if not up_ and pos - q < -.0001: up_ = True
            if up_ and pos + q > 1.0001: pos = 0.0
            e = pos + q if up_ else pos - q; span.append((pos, e)); pos = e
        for i in range(len(R) - 1):
            tl = tiles[i] if tiles else tile; mt = MAT.get(self.SWAP.get(tl, tl))
            for k in range(n):
                k2 = (k + 1) % n
                idx = [ids[i][k], ids[i][k2], ids[i + 1][k2], ids[i + 1][k]]
                mid = (ang[k] + ang[k + 1]) / 2
                if front and math.sin(mid) < -.35:
                    # planar: lo..hi of the front rings
                    uv = [self.uvp(front, (p[0] - lo[0]) / (hi[0] - lo[0]), (p[2] - lo[2]) / (hi[2] - lo[2])) for p in (loc[i][k], loc[i][k2], loc[i + 1][k2], loc[i + 1][k])]
                else:
                    if strip: s0, s1 = per * k / n, per * (k + 1) / n
                    else:
                        s0, s1 = (k / n * wrap) % 1.0, 0; s1 = s0 + wrap / n
                    t0, t1 = tr[0] + (tr[1] - tr[0]) * d[i] / L, tr[0] + (tr[1] - tr[0]) * d[i + 1] / L
                    if tiles: t0, t1 = 0, 1
                    if mt:
                        t0, t1 = span[i]; wr = per / mt; wr = 1.0 if .7 < wr < 1.5 else wr; a, b = (self._o + k / n) * wr, (self._o + (k + 1) / n) * wr
                        if wr <= 1: s0, s1 = fold(a) if wr < 1 else k / n, fold(b) if wr < 1 else (k + 1) / n
                        else: s0, s1 = fold(a), fold(b)
                        if abs(s1 - s0) < .4 * wr / n: s1 = s0 + wr / n if s0 + wr / n <= 1 else s0 - wr / n
                    if R[i + 1][3] == 0: uv = [self.uvp(tl, s0, t0), self.uvp(tl, s1, t0), self.uvp(tl, (s0 + s1) / 2, t1), self.uvp(tl, (s0 + s1) / 2, t1)]
                    elif R[i][3] == 0: uv = [self.uvp(tl, (s0 + s1) / 2, t0), self.uvp(tl, (s0 + s1) / 2, t0), self.uvp(tl, s1, t1), self.uvp(tl, s0, t1)]
                    else: uv = [self.uvp(tl, s0, t0), self.uvp(tl, s1, t0), self.uvp(tl, s1, t1), self.uvp(tl, s0, t1)]
                self.face(idx, uv)
        for end, on in ((0, caps[0]), (-1, caps[1])):
            if not on or R[end][3] == 0: continue
            ct = capt or (tiles[end] if tiles else tile)
            row = ids[end] if end else ids[end][::-1]
            if ct in LAY['strips']: uv = [self.uvp(ct, .15 * math.cos(ang[k]), .5 + .4 * math.sin(ang[k])) for k in range(n)]
            else:
                z = min(.48, max(R[end][3], R[end][4]) / MAT[ct]) if ct in MAT else .48; ox, oy = (self.rng.uniform(z, 1 - z), self.rng.uniform(z, 1 - z)) if ct in MAT else (.5, .5)
                uv = [self.uvp(ct, ox + z * math.cos(ang[k]), oy + z * math.sin(ang[k])) for k in range(n)]
            self.face(list(row), uv if end else uv[::-1])
        return ids

    def tube(self, pts, r, tile, n=6, caps=(True, True), **k):
        """Round bar through points; r is one radius or one per point."""
        rs = r if hasattr(r, '__len__') else [r] * len(pts)
        return self.loft([(*p, q) for p, q in zip(pts, rs)], tile, n=n, auto=True, caps=caps, **k)

    def ball(self, c, r, tile, n=8, rows=3, sq=2.0, **k):
        r = V(*r) if hasattr(r, '__len__') else V(r, r, r)
        rg = [(c[0], c[1], c[2] - r[2], 0, 0)]
        for i in range(1, rows + 1):
            a = -math.pi / 2 + math.pi * i / (rows + 1); rg.append((c[0], c[1], c[2] + r[2] * math.sin(a), r[0] * math.cos(a), r[1] * math.cos(a)))
        rg.append((c[0], c[1], c[2] + r[2], 0, 0))
        return self.loft(rg, tile, n=n, sq=sq, **k)

    # ------------------------------------------------ boxes
    def box(self, size, tile, c=(0, 0, 0), taper=(1, 1), faces='xXyYzZ', shear=(0, 0), top=None, tiles=None, full=None):
        """A box centred on c. taper = top size compared with the bottom; faces: which sides to make (x = -X, X = +X ...)."""
        sx, sy, sz = (s / 2 for s in size); tx, ty = taper; c = V(*c)
        L = [(-sx, -sy, -sz), (sx, -sy, -sz), (sx, sy, -sz), (-sx, sy, -sz), (-sx * tx + shear[0], -sy * ty + shear[1], sz), (sx * tx + shear[0], -sy * ty + shear[1], sz), (sx * tx + shear[0], sy * ty + shear[1], sz), (-sx * tx + shear[0], sy * ty + shear[1], sz)]
        L = [V(*p) + c for p in L]; I = [self.pt(p) for p in L]
        Q = {'y': (0, 1, 5, 4), 'X': (1, 2, 6, 5), 'Y': (2, 3, 7, 6), 'x': (3, 0, 4, 7), 'Z': (4, 5, 6, 7), 'z': (3, 2, 1, 0)}
        for k in faces:
            q = Q[k]; t = (tiles or {}).get(k) or (top if (k == 'Z' and top) else tile)
            self.quad([I[i] for i in q], [L[i] for i in q], t, full=full)
    def quad(self, I, P, tile, full=None, s0=None):
        """One four-sided face. On strips the grain runs along the longer side (beam) or level (walls)."""
        tile = self.SWAP.get(tile, tile)
        w = np.linalg.norm(P[1] - P[0]); h = np.linalg.norm(P[3] - P[0])
        if tile in LAY['strips']:
            k = LAY['strips'][tile]; o = float(self.rng.uniform(0, k['len'])) if s0 is None else s0
            if h > w and tile in ('beam', 'trim', 'planks'):
                tt = 1 if (full or tile in ('beam', 'trim')) else min(1, w / k['high']); uv = [(o, tt), (o, 0), (o + h, 0), (o + h, tt)]
            else:
                tt = 1 if (full or tile in ('beam', 'trim')) else min(1, h / k['high']); uv = [(o, 0), (o + w, 0), (o + w, tt), (o, tt)]
        elif tile in MAT and not full:
            a, b = (h, w) if (h > w and tile in GRAIN) else (w, h); a, b = min(1, a / MAT[tile]), min(1, b / MAT[tile]); o, q = float(self.rng.uniform(0, 1 - a)), float(self.rng.uniform(0, 1 - b)); uv = [(o, q), (o + a, q), (o + a, q + b), (o, q + b)]
            if h > w and tile in GRAIN: uv = [uv[1], uv[2], uv[3], uv[0]]
        else: uv = [(0, 0), (1, 0), (1, 1), (0, 1)]
        self.face(list(I), [self.uvp(tile, *u) for u in uv])
    def block(self, size, tile, c=(0, 0, 0), bev=.03, top=None, faces='xXyYZ', rough=0., taper=1., side=None):
        """A block with cut edges, standing on c (centre of its foot). rough: how far its corners wander, in metres. side: tile for the narrow bevel faces."""
        sx, sy, h = size[0] / 2, size[1] / 2, size[2]; c = V(*c); g = self.rng; J = lambda: V(*(g.uniform(-rough, rough, 3))) if rough else 0; b = min(bev, sx * .45, sy * .45, h * .45)
        ring = [(-sx + b, -sy), (sx - b, -sy), (sx, -sy + b), (sx, sy - b), (sx - b, sy), (-sx + b, sy), (-sx, sy - b), (-sx, -sy + b)]; jj = [J() for _ in range(8)]
        L = [V(x, y, 0) + c + (j * V(1, 1, 0) if rough else 0) for (x, y), j in zip(ring, jj)]; M = [V(x * taper, y * taper, h - b) + c + j for (x, y), j in zip(ring, jj)]
        T = [V(x * taper, y * taper, h) + c + (jj[i] if rough else 0) for (x, y), i in (((-sx + b, -sy + b), 0), ((sx - b, -sy + b), 1), ((sx - b, sy - b), 4), ((-sx + b, sy - b), 5))]
        l, m_, t = [self.pt(p) for p in L], [self.pt(p) for p in M], [self.pt(p) for p in T]; e = side or tile
        for k, i in (('y', 0), ('X', 2), ('Y', 4), ('x', 6)):
            if k in faces: self.quad([l[i], l[i + 1], m_[i + 1], m_[i]], [L[i], L[i + 1], M[i + 1], M[i]], tile)
        for i, (a_, b_) in ((1, 'yX'), (3, 'XY'), (5, 'Yx'), (7, 'xy')):
            if a_ in faces or b_ in faces: j = (i + 1) % 8; self.quad([l[i], l[j], m_[j], m_[i]], [L[i], L[j], M[j], M[i]], e)
        if 'z' in faces or (self.R @ c + self.T)[2] > 1.25: k_ = MAT.get(tile, 1.2); w_ = max(1, size[0] / k_, size[1] / k_); self.face([self.pt(p) for p in L[::-1]], [self.uvp(tile, .5 + (p - c)[0] / k_ / w_, .5 + (p - c)[1] / k_ / w_) for p in L[::-1]])   # underside of what hangs over our heads
        if 'Z' not in faces: return
        for k, i, a_, b_ in (('y', 0, 0, 1), ('X', 2, 1, 2), ('Y', 4, 2, 3), ('x', 6, 3, 0)): self.quad([m_[i], m_[i + 1], t[b_], t[a_]], [M[i], M[i + 1], T[b_], T[a_]], e)
        for i, a_ in ((1, 1), (3, 2), (5, 3), (7, 0)): self.face([m_[i], m_[(i + 1) % 8], t[a_]], [self.uvp(e, *u) for u in ((.45, .45), (.5, .45), (.48, .5))])
        self.quad(t, T, top or tile)
    def sheet(self, P, tile, two=False, **k):
        """A flat four-sided face from corner points (bottom left, bottom right, top right, top left as seen from outside)."""
        P = [V(*p) for p in P]; self.quad([self.pt(p) for p in P], P, tile, **k)
        if two:
            Q = [P[1], P[0], P[3], P[2]]; self.quad([self.pt(p) for p in Q], Q, tile, **k)
    def wall(self, a, b, z0, z1, tile, top=None):
        """An upright wall face from a to b (2D points, seen left to right from outside), repeated upwards as needed."""
        tile = self.SWAP.get(tile, tile)
        high = LAY['strips'][tile]['high'] if tile in LAY['strips'] else 99
        rows = max(1, int(round((z1 - z0) / high))) ; o = float(self.rng.uniform(0, 6)); ln = math.hypot(b[0] - a[0], b[1] - a[1])
        prev = None
        for r in range(rows):
            lo, hi = z0 + (z1 - z0) * r / rows, z0 + (z1 - z0) * (r + 1) / rows
            P = [V(a[0], a[1], lo), V(b[0], b[1], lo), V(b[0], b[1], hi), V(a[0], a[1], hi)]
            self.quad([self.pt(p) for p in P], P, tile, full=(hi - lo) > high * .8, s0=o + r * 1.7)
    def walls(self, x0, x1, y0, y1, z0, z1, tile, sides='xXyY'):
        if 'y' in sides: self.wall((x0, y0), (x1, y0), z0, z1, tile)
        if 'X' in sides: self.wall((x1, y0), (x1, y1), z0, z1, tile)
        if 'Y' in sides: self.wall((x1, y1), (x0, y1), z0, z1, tile)
        if 'x' in sides: self.wall((x0, y1), (x0, y0), z0, z1, tile)
    def beam(self, a, b, w=.14, h=None, tile='beam', caps=True, up=(0, 0, 1)):
        """A square timber from a to b."""
        a, b = V(*a), V(*b); L = np.linalg.norm(b - a)
        if abs(norm(b - a) @ V(*up)) > .98: up = (0, 1, 0)
        with self.at((a + b) / 2, aim(b - a, up)): self.box((w, h or w, L), tile, faces='xXyYzZ' if caps else 'xXyY')

    # ------------------------------------------------ flat cut-outs with thickness
    def plate(self, outline, thick, tile, edge=None, dome=0, uvbox=None, back=None, z=0):
        """Outline = 2D points (x, z) anticlockwise seen from the front (-Y). dome pushes the middle forward (shields)."""
        O = [V(*p) for p in outline]; n = len(O)
        A = np.array(O); lo, hi = (A.min(0), A.max(0)) if uvbox is None else (V(*uvbox[0]), V(*uvbox[1]))
        fr = [self.pt((p[0], -thick / 2, p[1])) for p in O]; bk = [self.pt((p[0], thick / 2, p[1])) for p in O]
        ms = A.max(0) - A.min(0); oo = self.rng.uniform(0, 1, 2)
        def U(p, t):
            if t in MAT: f = [min(1, ms[q] / MAT[t]) for q in (0, 1)]; return self.uvp(t, *[oo[q] * (1 - f[q]) + f[q] * (p[q] - A.min(0)[q]) / max(ms[q], 1e-6) for q in (0, 1)])
            return self.uvp(t, (p[0] - lo[0]) / (hi[0] - lo[0]), (p[1] - lo[1]) / (hi[1] - lo[1])) if t in LAY['cells'] else self.uvp(t, p[0], (p[1] - lo[1]) / (hi[1] - lo[1]))
        if dome:
            c2 = A.mean(0); c = self.pt((c2[0], -thick / 2 - dome, c2[1]))
            for i in range(n): self.face([fr[i], fr[(i + 1) % n], c], [U(O[i], tile), U(O[(i + 1) % n], tile), U(c2, tile)])
        else: self.face(fr, [U(p, tile) for p in O])
        if back != '': self.face(bk[::-1], [U(p, back or tile) for p in O][::-1])
        if edge == '': return
        e = edge or tile
        for i in range(n):
            j = (i + 1) % n
            le = float(np.linalg.norm(O[j] - O[i])); self.quad([bk[j], fr[j], fr[i], bk[i]][::1], [V(0, 0, 0), V(thick, 0, 0), V(thick, 0, le), V(0, 0, le)], e)

    # ------------------------------------------------ roofs
    def gable(self, cx, cy, z, length, width, rise, tile, axis='x', over=.3, thick=.14, sag=.12, gwall=None, ends='beam', rows=2, ridge='beam', kick=.0, gz=None, ridgeup=0.0, inset=0.0):
        """A pitched roof. The ridge runs along `axis`; width is wall to wall across it. Slopes curve in a little (sag)."""
        rot = np.eye(3) if axis == 'x' else rz(90)
        with self.at((cx, cy, z), rot):
            hw = width / 2; k = rise / hw; X = length / 2 + over
            prof = []; tw = over / (hw + over); lift = max(0, thick * .9 + .10 - thick * .5 + max(0, sag) * math.sin(math.pi * tw))   # clears the wall tops
            for i in range(rows + 1):
                t = i / rows; y = (hw + over) * (1 - t); zz = rise + thick * .5 - (hw + over) * k * (1 - t) - sag * math.sin(math.pi * t) + kick * (1 - t) ** 3 + lift
                prof.append((y, zz))
            for s in (-1, 1):
                for i in range(rows):
                    (y0, z0), (y1, z1) = prof[i], prof[i + 1]
                    e0, e1 = X, X - (inset * i / rows); 
                    P = [V(-e0, -y0, z0), V(e0, -y0, z0), V(e0, -y1, z1 + (ridgeup if i == rows - 1 else 0)), V(-e0, -y1, z1 + (ridgeup if i == rows - 1 else 0))]
                    if s > 0: P = [V(-p[0], -p[1], p[2]) for p in P]
                    high = LAY['strips'][tile]['high'] if tile in LAY['strips'] else 9
                    ln = np.linalg.norm(P[3] - P[0]); sub = max(1, int(round(ln / high)))
                    for q in range(sub):
                        a, b = q / sub, (q + 1) / sub
                        Q = [P[0] + (P[3] - P[0]) * a, P[1] + (P[2] - P[1]) * a, P[1] + (P[2] - P[1]) * b, P[0] + (P[3] - P[0]) * b]
                        self.quad([self.pt(p) for p in Q], Q, tile, full=True)
                # underside and eave edge
                y0, z0 = prof[0]; y1, z1 = prof[-1]
                y1, z1 = prof[1]
                P = [V(X, -y0, z0 - thick), V(-X, -y0, z0 - thick), V(-X, -y1, z1 - thick), V(X, -y1, z1 - thick)]
                Q = [V(-X, -y0, z0 - thick), V(X, -y0, z0 - thick), V(X, -y0, z0), V(-X, -y0, z0)]
                if s > 0: P, Q = [V(-p[0], -p[1], p[2]) for p in P], [V(-p[0], -p[1], p[2]) for p in Q]
                self.sheet(P, 'planks'); self.sheet(Q, 'beam')
                # barge boards on both ends
                for e in (-1, 1):
                    for i in range(rows):
                        (a0, b0), (a1, b1) = prof[i], prof[i + 1]
                        self.beam((e * X, s * a0, b0 - thick * .4), (e * X, s * a1, b1 - thick * .4), .10, thick * 1.7, ends, caps=(i == 0))
            if ridge: self.beam((-X - .12, 0, prof[-1][1] + .03 + ridgeup), (X + .12, 0, prof[-1][1] + .03 + ridgeup), .22, .18, ridge)
            if gwall:
                for e in (-1, 1):
                    # the end wall follows the curve of the roof, just under it
                    x = e * length / 2; ys = [hw] + [p[0] for p in prof if 0 < p[0] < hw] + [0]; pz = lambda y: float(np.interp(-y, [-p[0] for p in prof], [p[1] for p in prof])) - thick * .7; top = pz(0)
                    col = [(-y, pz(y)) for y in ys] + [(y, pz(y)) for y in ys[-2::-1]]
                    for (ya, za), (yb, zb) in zip(col, col[1:]):
                        hg = LAY['strips'][gwall]['high'] if gwall in LAY['strips'] else 9; z0 = -.05; r = 0
                        while z0 < max(za, zb) - .01:              # rows of the same height as on the walls below
                            z1 = (r + 1) * hg; lo = lambda q: min(q, z1); P = [(ya, min(z0, za)), (yb, min(z0, zb)), (yb, lo(zb)), (ya, lo(za))]
                            if za < z0 < zb: t = (z0 - za) / (zb - za); P = [(ya + (yb - ya) * t, z0), P[1], P[2]]
                            elif zb < z0 < za: t = (z0 - zb) / (za - zb); P = [P[0], (yb + (ya - yb) * t, z0), P[3]]
                            if len(P) == 4 and min(za, zb) < z1 < max(za, zb):    # the slope leaves this row through its top
                                t = (z1 - za) / (zb - za); c = (ya + (yb - ya) * t, z1); P = [P[0], P[1], P[2], c, P[3]]
                            elif len(P) == 3 and max(za, zb) > z1: t = (z1 - za) / (zb - za); c = (ya + (yb - ya) * t, z1); P = [P[0], P[1], P[2], c] if zb > za else [P[0], P[1], c, P[2]]
                            if e < 0: P = P[::-1]
                            self.face([self.pt(V(x, *p)) for p in P], [self.uvp(gwall, e * p[0] + hw + r * 2.3, min(1, max(0, p[1] / hg - r))) for p in P]); z0 = z1; r += 1

    def spire(self, c, rings, tile, n=8, sq=2.0, eave='beam', phase=None, under='planks', lip=.1):
        """A pointed roof (tower tops, round huts). rings: (z, radius) from the eave up."""
        x, y = c[0], c[1]
        for i in range(len(rings) - 1):
            (z0, r0), (z1, r1) = rings[i], rings[i + 1]
            self.loft([(x, y, z0, r0), (x, y, z1, r1)], tile, n=n, sq=sq, caps=(False, False), phase=phase)
        z0, r0 = rings[0]
        self.loft([(x, y, z0 - lip, r0 * .97), (x, y, z0, r0)], eave, n=n, sq=sq, caps=(True, False), phase=phase, capt=under)

    def tris(self): return sum(len(f) - 2 for f in self.f)
    def height(self): return float(max(p[2] for p in self.v))

def hash_name(s):
    h = 2166136261
    for ch in s: h = ((h ^ ord(ch)) * 16777619) & 0xffffffff
    return h

def circle(r, n, cx=0, cz=0, ph=0): return [(cx + r * math.cos(ph + 2 * math.pi * i / n), cz + r * math.sin(ph + 2 * math.pi * i / n)) for i in range(n)]
