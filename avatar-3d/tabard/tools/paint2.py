"""Tabard paint-sheet v2 (O8, 2026-12-05) — the Python steps between Blender and the painter.

    $PY tools/paint2.py sheet <key> <outfit>      the sheets the painter edits (bodies: front, back, sides, limbs; props: front, rest): every view of
                                                  build/v2/<key>/ (tools/blender/tb_sheet2.py) with the design guide
                                                  (data/guides/<outfit>.json or data/guides/prop_<id>.json) painted on
                                                  the clay, the skin painting on bare skin (bodies)
    $PY tools/paint2.py align <key> <outfit> <sheet> <try>   cut one painted try of a sheet into its views and score each
                                                  (unpainted? guide followed? outline covered?) -> build/v2/<key>/try/
    $PY tools/paint2.py pick <key> <outfit>       per view, the best passing try -> build/v2/<key>/<outfit>_<view>.png +
                                                  _align.json (views no try passed are left out of the bake)
    $PY tools/paint2.py check <key> <outfit>      the view-consistency check: where two views see the same spot of the
                                                  model, compare their colours; heat map + report (works on old
                                                  paintings too: key <body>_classic, the old aligned crops)
    $PY tools/paint2.py hands <body> <atlas.png>  the hand-shadow check: how much the thigh / hip behind the hanging hand
                                                  (as the old side views saw it) differs from the thigh around it

    $PY tools/paint2.py adopt <key> <outfit> [note]  bake this outfit / prop from its v2 views from now on
                                                  (ref/<key>/<outfit>.v2.json; delete it to go back)

<key> = male | female | prop_<id> | <body>_classic. Guides are shared by both bodies (limb coordinates, below).
"""
import json, math, os, sys
import numpy as np
from PIL import Image, ImageFilter, ImageDraw

T = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
B = os.path.join(T, "build")
REG = json.load(open(os.path.join(T, "data", "regions.json")))["regions"]
RNAMES = list(REG)


def load_meta(key):
    return json.load(open(os.path.join(B, "v2", key, "views.json")))


def load_pass(key, v):
    d = np.load(os.path.join(B, "v2", key, f"pass_{v}.npz"))
    return {k: d[k] for k in d.files}


def sheet_names(meta):
    """The sheets of a view set, in painting order: the front first, the others painted to match it."""
    have = {d["sheet"] for d in meta["views"].values()}
    return [s for s in ("front", "back", "sides", "limbs", "rest") if s in have]


def hexrgb(h):
    h = h.lstrip("#"); return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], np.float32)


def region_index(uv):
    """Atlas region per pixel from its uv (0 = none, else 1 + index in regions.json)."""
    x = uv[..., 0] * 1024; y = (1 - uv[..., 1]) * 1024
    out = np.zeros(uv.shape[:2], np.int16)
    for i, (k, r) in enumerate(REG.items()):
        x0, y0, w, h = r["rect"]
        out[(x >= x0) & (x < x0 + w) & (y >= y0) & (y < y0 + h)] = i + 1
    return out


# ---------------------------------------------------------------- body coordinates (shared by both bodies)
# Every point of a limb or the torso gets (t, phi, r) round its part's axis: t = 0 at the joint nearest the body's middle,
# 1 at the far joint; phi in degrees round the axis, 0 = the FRONT, +90 = the OUTER side (limbs; on the torso +90 = the
# character's LEFT), 180 = the back; r = metres from the axis. A guide written once fits the man and the woman.
PARTS = {   # part type -> (axis from, axis to) per side
    "torso": ("pelvis", "neck_01"), "head": ("neck_01", "Head"),
    "arm_upper": ("upperarm_{s}", "lowerarm_{s}"), "arm_lower": ("lowerarm_{s}", "hand_{s}"), "hand": ("hand_{s}", "hand_{s}:tail"),
    "leg_upper": ("thigh_{s}", "calf_{s}"), "leg_lower": ("calf_{s}", "foot_{s}"), "foot": ("foot_{s}", "ball_{s}"),
}


def part_of_region(rn):
    if rn in ("torso_upper", "torso_lower"): return "torso", None
    if rn == "head": return "head", None
    s = rn[-1]; return rn[:-2], s


def bone_pt(bones, name):
    if name.endswith(":tail"): return np.array(bones[name[:-5]][1], np.float32)
    return np.array(bones[name][0], np.float32)


_FRAMES = {}


def part_frames(body, bones):
    """Per part (torso = both torso boxes, each limb box on its own): an axis along the bone's direction through the
    middle of the part's own surface (from the texel position map), and its extent along that axis. t is measured over
    that extent (0..1), so a guide fits the man and the woman alike."""
    if body in _FRAMES: return _FRAMES[body]
    pm = np.load(os.path.join(B, "v2", body, "posmap.npz")); pos, reg = pm["pos"], pm["region"]; names = list(pm["names"])
    fr_ = {}
    groups = {"torso": ["torso_upper", "torso_lower"]}
    for rn in RNAMES:
        if rn in ("torso_upper", "torso_lower", "head"): continue
        groups[rn] = [rn]
    for gname, rns in groups.items():
        m = np.isin(reg, [names.index(x) + 1 for x in rns]); P_ = pos[m]
        pt, s = ("torso", None) if gname == "torso" else part_of_region(gname)
        a_, b_ = PARTS[pt]; a = bone_pt(bones, a_.format(s=s)); b = bone_pt(bones, b_.format(s=s))
        ax = b - a; ax /= np.linalg.norm(ax)
        pr = P_ @ ax; lo, hi = np.percentile(pr, 0.5), np.percentile(pr, 99.5)
        c = P_.mean(0); c = c - ax * (c @ ax)          # the axis line through the part's middle
        fr = np.array([0, 0, 1.0] if pt == "foot" else [0, -1.0, 0], np.float32); fr -= ax * (fr @ ax); fr /= np.linalg.norm(fr)
        ou = np.cross(ax, fr); sg = -1 if s == "r" else 1
        if ou[0] * sg < 0: ou = -ou
        fr_[gname] = (c.astype(np.float32), ax.astype(np.float32), float(lo), float(hi - lo), fr, ou)
    _FRAMES[body] = fr_
    return fr_


def body_coords(pos, reg, bones, body):
    """(part name per pixel, side, t, phi, r, L) arrays; L = the part's length in metres."""
    H, W = reg.shape
    part = np.full((H, W), "", object); side = np.full((H, W), "", object)
    t = np.zeros((H, W), np.float32); phi = np.zeros((H, W), np.float32); r = np.zeros((H, W), np.float32); Lm = np.ones((H, W), np.float32)
    F = part_frames(body, bones)
    for i, rn in enumerate(RNAMES):
        m = reg == i + 1
        if not m.any() or rn == "head": continue
        pt, s = part_of_region(rn)
        c, ax, lo, L, fr, ou = F["torso" if pt == "torso" else rn]
        q = pos[m] - c; tt = q @ ax
        rad = q - tt[:, None] * ax
        phi[m] = np.degrees(np.arctan2(rad @ ou, rad @ fr)); t[m] = (tt - lo) / L; r[m] = np.linalg.norm(rad, axis=1); Lm[m] = L
        part[m] = pt; side[m] = s or ""
    return part, side, t, phi, r, Lm


def wrapd(a): return (a + 180) % 360 - 180


def seg_dist(ps, ys, s0, s1):
    """Distance in metres from points (ps along, ys across) to the segment s0-s1 (endpoints may be per-point arrays)."""
    dx, dy = s1[0] - s0[0], s1[1] - s0[1]; L2 = np.maximum(1e-12, dx * dx + dy * dy)
    u = np.clip(((ps - s0[0]) * dx + (ys - s0[1]) * dy) / L2, 0, 1)
    return np.hypot(ps - (s0[0] + u * dx), ys - (s0[1] + u * dy))


def apply_guide_body(G, pos, reg, bones, alpha, body):
    """Colour (or NaN where the guide says nothing) per pixel for one view of a body."""
    part, side, t, phi, r, Lmap = body_coords(pos, reg, bones, body)
    H, W = reg.shape
    col = np.full((H, W, 3), np.nan, np.float32)
    C = {k: hexrgb(v) for k, v in G["colours"].items()}
    ok = alpha > 0.5
    for z in G["zones"]:
        parts = z.get("parts") or [z["part"]]
        sides = {"l": ["l"], "r": ["r"]}.get(z.get("side"), ["l", "r", ""])
        sel = ok & np.isin(part, parts) & np.isin(side, sides)
        if not sel.any(): continue
        kind = next(k for k in ("fill", "band", "line", "rivets") if k in z)
        c = C[z[kind]]
        if kind == "fill":
            col[sel] = c; continue
        if kind == "band":
            t0, t1 = z["t"]; m = sel & (t >= t0) & (t <= t1)
            if "phi" in z:
                p0, p1 = z["phi"]; mid = (p0 + p1) / 2; half = (p1 - p0) / 2
                m &= np.abs(wrapd(phi - mid)) <= half
            col[m] = c
            tr = z.get("trim")
            if tr:
                w = tr["width"]; ct = C[tr["colour"]]
                # distance to the band's edges in metres (along: t edges; across: phi edges)
                Ls = Lmap
                de = np.minimum(np.abs(t - t0), np.abs(t1 - t)) * Ls
                if "phi" in z and z["phi"][1] - z["phi"][0] < 359:
                    de = np.minimum(de, np.radians(half - np.abs(wrapd(phi - mid))) * r)
                edges = tr.get("edges", "all")
                if edges == "ends": de = np.minimum(np.abs(t - t0), np.abs(t1 - t)) * Ls
                if edges == "sides" and "phi" in z: de = np.radians(half - np.abs(wrapd(phi - mid))) * r
                col[m & (de <= w)] = ct
            continue
        # lines and rivets: a polyline in (t, phi); mirrored copy with phi negated when "mirror"
        polys = [z["points"]]
        if z.get("mirror"): polys.append([[p[0], -p[1]] for p in z["points"]])
        idx = np.nonzero(sel)
        tt, pp, rr = t[idx], phi[idx], r[idx]
        Ls = Lmap[idx]
        hit = np.zeros(len(tt), bool)
        for poly in polys:
            if kind == "line":
                for a, b in zip(poly[:-1], poly[1:]):
                    mid = (a[1] + b[1]) / 2
                    ys = np.radians(wrapd(pp - mid)) * rr
                    s0 = (a[0], np.radians(a[1] - mid)); s1 = (b[0], np.radians(b[1] - mid))
                    # along in metres = t * L; across = phi (rad) * r — the segment is scaled with each point's own r
                    dist = seg_dist(tt * Ls, ys, (s0[0] * Ls, s0[1] * rr), (s1[0] * Ls, s1[1] * rr))
                    hit |= dist <= z["width"] / 2
            else:   # rivets: dots spaced along the polyline
                sp = z.get("spacing", 0.04); rad = z.get("r", 0.008)
                Lm = float(np.median(Ls)) if len(Ls) else 0.3; rm = float(np.median(rr)) if len(rr) else 0.06
                dots = []
                for a, b in zip(poly[:-1], poly[1:]):
                    seg = math.hypot((b[0] - a[0]) * Lm, math.radians(wrapd(b[1] - a[1])) * rm)
                    n = max(1, int(round(seg / sp)))
                    dots += [(a[0] + (b[0] - a[0]) * k / n, a[1] + wrapd(b[1] - a[1]) * k / n) for k in range(n)]
                dots.append(tuple(poly[-1]))
                for dt, dp in dots:
                    dist = np.hypot((tt - dt) * Ls, np.radians(wrapd(pp - dp)) * rr)
                    hit |= dist <= rad
        sub = col[idx]; sub[hit] = c; col[idx] = sub
    return col


def apply_guide_prop(G, pv, alpha, meta):
    piece = pv["piece"]; pos = pv["pos"]
    H, W = piece.shape; col = np.full((H, W, 3), np.nan, np.float32)
    C = {k: hexrgb(v) for k, v in G["colours"].items()}
    ok = alpha > 0.5
    pcs = meta["pieces"]; main_area = pcs[0]["area_cm2"]
    cx = sum(p["c"][0] for p in pcs[:1]); cy = pcs[0]["c"][1]
    phi = np.degrees(np.arctan2(pos[..., 0] - cx, -(pos[..., 1] - cy)))   # 0 = front, +90 = the wearer's left
    z_ = pos[..., 2]

    def pick(spec):
        if spec == "main": return piece == 1
        if spec == "small": return np.isin(piece, [p["id"] for p in pcs if p["area_cm2"] < 0.03 * main_area])
        if spec == "large": return np.isin(piece, [p["id"] for p in pcs[1:] if p["area_cm2"] >= 0.03 * main_area])
        if isinstance(spec, dict) and "phi" in spec:   # pieces whose middle sits in a phi range (degrees)
            a0, a1 = spec["phi"]; ids = [p["id"] for p in pcs[1:] if p["area_cm2"] >= 0.03 * main_area and a0 <= p["phi_deg"] <= a1]
            return np.isin(piece, ids)
        return np.isin(piece, spec)
    for z in G["zones"]:
        kind = next(k for k in ("fill", "band", "edge") if k in z)
        sel = ok & pick(z.get("pieces", "main"))
        if "phi" in z:
            p0, p1 = z["phi"]; mid = (p0 + p1) / 2; sel &= np.abs(wrapd(phi - mid)) <= (p1 - p0) / 2
        if kind == "band":
            z0, z1 = z["z"]; zz = (z_ - meta["zmin"]) / max(1e-6, meta["zmax"] - meta["zmin"]); sel &= (zz >= z0) & (zz <= z1)
        if kind == "edge":   # a trim round each selected piece: its pixels within width of another piece / the background
            w_px = max(1, int(round(z["width"] * meta["ppm"])))
            inside = sel.astype(np.uint8) * 255
            er = np.asarray(Image.fromarray(inside).filter(ImageFilter.MinFilter(2 * w_px + 1))) > 0
            sel = sel & ~er
        col[sel] = C[z[kind]]
    return col


def shade_of(clay):
    lum = clay[..., :3].astype(np.float32).mean(-1); a = clay[..., 3] > 128
    ref = np.percentile(lum[a], 75) if a.any() else 200
    return np.clip(lum / ref, 0.35, 1.15)


def cmd_sheet(key, outfit):
    meta = load_meta(key); W, H = meta["W"], meta["H"]; bg = tuple(meta["bg"])
    gfile = os.path.join(T, "data", "guides", (outfit if meta["kind"] == "body" else key) + ".json")
    G = json.load(open(gfile)) if os.path.exists(gfile) else None
    skin = None
    if meta["kind"] == "body":
        sk = os.path.join(T, "models", meta["body"], "skin.webp")
        skin = np.asarray(Image.open(sk).convert("RGB")).astype(np.float32)
    if meta["kind"] == "prop":
        zs = []
        for v in meta["views"]:
            pv = load_pass(key, v); zs.append(pv["pos"][(pv["alpha"].astype(np.float32) > 0.5) & (pv["piece"] == 1)][:, 2])   # the main piece's height (band zones)
        zz = np.concatenate(zs); meta["zmin"], meta["zmax"] = float(zz.min()), float(zz.max())
    outd = os.path.join(T, "ref", key, "v2", outfit); os.makedirs(outd, exist_ok=True)
    SH = sheet_names(meta)
    sheets = {s: Image.new("RGB", (W, H), bg) for s in SH}
    masks = {s: Image.new("L", (W, H), 0) for s in SH}
    guide_only = {s: Image.new("RGB", (W, H), bg) for s in SH}
    for v, d in meta["views"].items():
        clay = np.asarray(Image.open(os.path.join(B, "v2", key, d["file"])).convert("RGBA"))
        pv = load_pass(key, v); al = pv["alpha"].astype(np.float32)
        sh = shade_of(clay)
        rgb = clay[..., :3].astype(np.float32)
        if skin is not None:   # bare skin = the skin painting itself, looked up through the uv pass
            S = skin.shape[0]; u = np.clip((pv["uv"][..., 0] * S).astype(int), 0, S - 1); vv = np.clip(((1 - pv["uv"][..., 1]) * S).astype(int), 0, S - 1)
            rgb = np.where((al > 0.5)[..., None], skin[vv, u], rgb)
        gcol = None
        if G is not None:
            if meta["kind"] == "body":
                gcol = apply_guide_body(G, pv["pos"], region_index(pv["uv"]), meta["bones"], al, meta["body"])
            else:
                gcol = apply_guide_prop(G, pv, al, meta)
            has = ~np.isnan(gcol[..., 0])
            rgb = np.where(has[..., None], np.nan_to_num(gcol) * (sh[..., None] ** 0.8), rgb)
        out = np.dstack([np.clip(rgb, 0, 255).astype(np.uint8), clay[..., 3]])
        im = Image.fromarray(out, "RGBA"); x, y = d["at"]
        im.save(os.path.join(B, "v2", key, f"{outfit}_clay_{v}.png"))
        if gcol is not None:   # which guide colour each pixel asked for (-1 = none), for the align step's guide score
            names_ = list(G["colours"]); pal = np.stack([hexrgb(G["colours"][k]) for k in names_])
            lab_ = np.full(gcol.shape[:2], -1, np.int8); hz = ~np.isnan(gcol[..., 0])
            lab_[hz] = np.argmin(np.abs(gcol[hz][:, None, :] - pal[None]).sum(-1), axis=1)
            np.savez_compressed(os.path.join(B, "v2", key, f"{outfit}_guide_{v}.npz"), label=lab_, palette=pal)
        sheets[d["sheet"]].paste(im, (x, y), im); masks[d["sheet"]].paste(Image.fromarray(clay[..., 3]), (x, y))
        if gcol is not None:
            go = np.dstack([np.where(np.isnan(gcol), 200, gcol).astype(np.uint8), clay[..., 3]]); gi = Image.fromarray(go, "RGBA")
            guide_only[d["sheet"]].paste(gi, (x, y), gi)
    for s in sheets:
        sheets[s].save(os.path.join(outd, f"clay_{s}.png")); masks[s].save(os.path.join(B, "v2", key, f"mask_{s}.png"))
        if G is not None: guide_only[s].save(os.path.join(outd, f"guide_{s}.png"))
    print("sheet", key, outfit, "guide" if G else "no guide", outd)


# ---------------------------------------------------------------- align
def solid_of(P, bg, thr=40):
    return np.abs(P - bg).sum(axis=2) > thr


def box_of(solid, share=0.0):
    """Box of the solid pixels: rows / columns with more than `share` of the fullest row's / column's count (0 = any).
    Props use 0.35: a painted ornament drawn bigger than its piece (a gryphon head over the buckle) then does not set the
    size — the band does."""
    rs, cs = solid.sum(axis=1), solid.sum(axis=0)
    rows = np.nonzero(rs > max(1, share * rs.max()))[0]; cols = np.nonzero(cs > max(1, share * cs.max()))[0]
    if not len(rows) or not len(cols): return None
    return cols[0], rows[0], cols[-1] + 1, rows[-1] + 1


def cmd_align(key, outfit, sheet, attempt):
    """Cut one painted try of one sheet (ref/<key>/v2/<outfit>/painted_<sheet>_<attempt>.png) into its views and score
    each: uncovered (share of the outline left as background), changed (did the painter paint it at all: colour change
    from the guided clay), guide (share of guided pixels whose painted colour is nearest their own zone's colour). A view
    counts when uncovered <= TB_V2_GATE (8) %, changed >= 6 and guide >= TB_V2_GUIDE (45) %. Out: build/v2/<key>/try/<outfit>/."""
    meta = load_meta(key); bgk = int(os.environ.get("TB_BGKEY", 14)); gate = float(os.environ.get("TB_V2_GATE", 8))
    d0 = os.path.join(T, "ref", key, "v2", outfit); td = os.path.join(B, "v2", key, "try", outfit); os.makedirs(td, exist_ok=True)
    Pim = Image.open(os.path.join(d0, f"painted_{sheet}_{attempt}.png")).convert("RGB")
    if Pim.size != (meta["W"], meta["H"]): Pim = Pim.resize((meta["W"], meta["H"]), Image.LANCZOS)
    P = np.asarray(Pim).astype(np.int32)
    corners = np.concatenate([P[:12, :12].reshape(-1, 3), P[:12, -12:].reshape(-1, 3), P[-12:, :12].reshape(-1, 3), P[-12:, -12:].reshape(-1, 3)])
    bg = np.median(corners, axis=0)
    M = np.asarray(Image.open(os.path.join(B, "v2", key, f"mask_{sheet}.png"))) > 128
    # 1. the whole sheet: the painter may have zoomed / moved everything a little — undo that first (box to box)
    sp = solid_of(P, bg); sp = np.asarray(Image.fromarray(sp.astype(np.uint8) * 255).filter(ImageFilter.MedianFilter(5))) > 0
    bp, bm = box_of(sp), box_of(M)
    gx = (bp[2] - bp[0]) / (bm[2] - bm[0]); gy = (bp[3] - bp[1]) / (bm[3] - bm[1])
    ox, oy = bp[0] - bm[0] * gx, bp[1] - bm[1] * gy        # sheet pixel (clay) -> painting pixel: x*g + o
    rep = {}
    for v, d in meta["views"].items():
        if d["sheet"] != sheet: continue
        x, y, w, h = d["at"][0], d["at"][1], d["w"], d["h"]
        clay = np.asarray(Image.open(os.path.join(B, "v2", key, f"{outfit}_clay_{v}.png")).convert("RGBA"))
        clay_a = clay[..., 3]
        share = 0.35 if meta["kind"] == "prop" else 0.0
        mb = box_of(clay_a > 128, share)                        # the view's figure box inside its own frame
        # 2. the view itself: inside a window round where the sheet fit puts it, fit the painted box to the clay box
        m = 14
        wx0, wy0 = int(max(0, (x - m) * gx + ox)), int(max(0, (y - m) * gy + oy))
        wx1, wy1 = int(min(P.shape[1], (x + w + m) * gx + ox)), int(min(P.shape[0], (y + h + m) * gy + oy))
        pb = box_of(sp[wy0:wy1, wx0:wx1], share)
        if pb is None:
            rep[v] = {"ok": False, "uncovered_pct": 100.0, "why": "missing"}; continue
        px0, py0, px1, py1 = pb[0] + wx0, pb[1] + wy0, pb[2] + wx0, pb[3] + wy0
        kx = (px1 - px0) / (mb[2] - mb[0]); ky = (py1 - py0) / (mb[3] - mb[1])
        xs = np.arange(w); ys = np.arange(h)
        src_x = np.clip(np.round(px0 + (xs - mb[0]) * kx).astype(int), 0, P.shape[1] - 1)
        src_y = np.clip(np.round(py0 + (ys - mb[1]) * ky).astype(int), 0, P.shape[0] - 1)
        rgb = P[src_y][:, src_x].astype(np.uint8)
        alpha = np.asarray(Image.fromarray(clay_a).filter(ImageFilter.MinFilter(5)))
        # openings inside a piece (the torso's arm holes seen from the side): the painter likes to rim them with a trim
        # that is not on the model — keep 12 px round every enclosed hole out of the bake
        from scipy.ndimage import binary_fill_holes
        sil = clay_a > 128; holes = binary_fill_holes(sil) & ~sil
        if holes.any():
            near_h = np.asarray(Image.fromarray(holes.astype(np.uint8) * 255).filter(ImageFilter.MaxFilter(25))) > 0
            alpha = np.where(near_h, 0, alpha).astype(np.uint8)
        near = np.abs(rgb.astype(np.int32) - bg).sum(axis=2)
        key_ = near < bgk
        key_ = np.asarray(Image.fromarray(key_.astype(np.uint8) * 255).filter(ImageFilter.MaxFilter(5))) > 0
        key_ = (near < bgk) | (key_ & (near < bgk * 2.2))
        inside = alpha > 128
        unc = round(float((key_ & inside).sum()) / max(1, inside.sum()) * 100, 2)
        alpha = np.where(key_, 0, alpha).astype(np.uint8)
        Image.fromarray(np.dstack([rgb, alpha]), "RGBA").save(os.path.join(td, f"{v}.{sheet}-{attempt}.png"))
        # scores: changed from the clay, guide followed
        lp = rgb2lab(np.asarray(Image.fromarray(rgb).filter(ImageFilter.GaussianBlur(2))).astype(np.float32))
        lc = rgb2lab(clay[..., :3].astype(np.float32))
        ins = inside & ~key_
        changed = float(np.linalg.norm(lp[ins] - lc[ins], axis=1).mean()) if ins.any() else 0.0
        guide = None
        gf = os.path.join(B, "v2", key, f"{outfit}_guide_{v}.npz")
        if os.path.exists(gf):
            g = np.load(gf); lab_ = g["label"]; pal = rgb2lab(g["palette"].astype(np.float32))
            gm = ins & (lab_ >= 0)
            if gm.sum() > 100:
                q = lp[gm]; dd = q[:, None, :] - pal[None]; dd[..., 0] *= 0.5
                guide = round(float((np.argmin(np.linalg.norm(dd, axis=2), axis=1) == lab_[gm]).mean() * 100), 1)
        gmin = float(os.environ.get("TB_V2_GUIDE", 45))
        ok = bool(unc <= gate and changed >= 6 and (guide is None or guide >= gmin))
        why = [] if ok else [k for k, bad in (("uncovered", unc > gate), ("unpainted", changed < 6), ("off-guide", guide is not None and guide < gmin)) if bad]
        rep[v] = {"ok": ok, "uncovered_pct": unc, "changed_dE": round(changed, 1), "guide_pct": guide, "why": ",".join(why),
                  "scale": [round(float(kx), 3), round(float(ky), 3)], "shift": [int(px0 - (x * gx + ox) - mb[0]), int(py0 - (y * gy + oy) - mb[1])]}
    rep["_sheet"] = {"zoom": [round(gx, 4), round(gy, 4)], "offset": [round(float(ox), 1), round(float(oy), 1)]}
    json.dump(rep, open(os.path.join(td, f"{sheet}-{attempt}.json"), "w"), indent=1)
    good = [v for v, r in rep.items() if not v.startswith("_") and r["ok"]]
    print(json.dumps({"sheet": sheet, "attempt": attempt, "good": good, "bad": {v: r["why"] for v, r in rep.items() if not v.startswith("_") and not r["ok"]}}))
    return rep


def cmd_pick(key, outfit):
    """Per view, the best passing try (most of the guide followed, least left unpainted) -> build/v2/<key>/<outfit>_<view>.png;
    a view no try passed is left out (the bake paints that part from the other views). Also copies the sheet try that won
    most views to ref/<key>/v2/<outfit>/painted_<sheet>.png (the reference for the next sheets). -> <outfit>_align.json"""
    meta = load_meta(key); td = os.path.join(B, "v2", key, "try", outfit); d0 = os.path.join(T, "ref", key, "v2", outfit)
    tries = {}
    for f in sorted(os.listdir(td)) if os.path.isdir(td) else []:
        if f.endswith(".json"):
            sh, at = f[:-5].rsplit("-", 1); tries[(sh, int(at))] = json.load(open(os.path.join(td, f)))
    out = {"views": {}, "left_out": []}
    wins = {}
    for v, d in meta["views"].items():
        cands = [(at, r[v]) for (sh, at), r in tries.items() if sh == d["sheet"] and v in r and r[v]["ok"]]
        fn = os.path.join(B, "v2", key, f"{outfit}_{v}.png")
        if not cands:
            out["left_out"].append(v)
            if os.path.exists(fn): os.remove(fn)
            continue
        at, r = max(cands, key=lambda c: ((c[1]["guide_pct"] or 100) - c[1]["uncovered_pct"], -c[0]))
        Image.open(os.path.join(td, f"{v}.{d['sheet']}-{at}.png")).save(fn)
        out["views"][v] = {"try": at, **r}; wins.setdefault(d["sheet"], {}).setdefault(at, 0); wins[d["sheet"]][at] += 1
    for sh, w in wins.items():
        best = max(w, key=lambda a: (w[a], -a))
        Image.open(os.path.join(d0, f"painted_{sh}_{best}.png")).save(os.path.join(d0, f"painted_{sh}.png"))
    json.dump(out, open(os.path.join(B, "v2", key, f"{outfit}_align.json"), "w"), indent=1)
    print("pick", key, outfit, len(out["views"]), "views kept", ("left out: " + ", ".join(out["left_out"])) if out["left_out"] else "")
    return out


# ---------------------------------------------------------------- view-consistency check
def rgb2lab(rgb):
    c = rgb / 255.0; c = np.where(c > 0.04045, ((c + 0.055) / 1.055) ** 2.4, c / 12.92)
    M = np.array([[0.4124, 0.3576, 0.1805], [0.2126, 0.7152, 0.0722], [0.0193, 0.1192, 0.9505]])
    xyz = c @ M.T / np.array([0.9505, 1.0, 1.089])
    f = np.where(xyz > 0.008856, np.cbrt(xyz), 7.787 * xyz + 16 / 116)
    return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], -1)


def crop_path(key, outfit, v):
    if key.endswith("_classic"):
        body = key[:-8]; return os.path.join(B, f"{body}_{outfit}_{v}.png")
    return os.path.join(B, "v2", key, f"{outfit}_{v}.png")


def cmd_check(key, outfit, thr=None):
    """For every pixel of view A that a second view B also sees (same spot of the model within 1.2 cm, both facing it at
    least ~70° on), compare the two paintings' colours (blurred 2 px; lightness counts half, so painted light and shade
    differ less than a colour change). Disagreement = colour difference over `thr` (Lab ΔE, default 24)."""
    thr = float(thr or os.environ.get("TB_CHECK_DE", 24))
    meta = load_meta(key); vs = [v for v in meta["views"] if os.path.exists(crop_path(key, outfit, v))]   # views left out are skipped
    cams, pas, imgs, labs = {}, {}, {}, {}
    for v in vs:
        d = meta["views"][v]; c = d["cam"]
        cams[v] = {k: np.array(c[k], np.float32) for k in ("x", "y", "d", "c")}
        pas[v] = load_pass(key, v)
        p = crop_path(key, outfit, v)
        im = np.asarray(Image.open(p).convert("RGBA")).astype(np.float32)
        imgs[v] = im
        bl = np.asarray(Image.fromarray(im[..., :3].astype(np.uint8)).filter(ImageFilter.GaussianBlur(2))).astype(np.float32)
        labs[v] = rgb2lab(bl)
    ppm = meta["ppm"]
    heat = {v: np.zeros(pas[v]["alpha"].shape, np.float32) for v in vs}
    pairs = []; regsum = {}
    for a in vs:
        pa = pas[a]; ok = (pa["alpha"].astype(np.float32) > 0.5) & (imgs[a][..., 3] > 128)
        fa = (pa["nrm"] @ cams[a]["d"]); ok &= fa > 0.34
        ya, xa = np.nonzero(ok)
        if not len(ya): continue
        P = pa["pos"][ya, xa]
        rega = region_index(pa["uv"][ya, xa][None])[0]
        for b in vs:
            if b == a: continue
            cb = cams[b]; db = meta["views"][b]
            q = P - cb["c"]
            col = np.round(db["w"] / 2 + (q @ cb["x"]) * ppm - 0.5).astype(int); row = np.round(db["h"] / 2 - (q @ cb["y"]) * ppm - 0.5).astype(int)
            inb = (col >= 0) & (col < db["w"]) & (row >= 0) & (row < db["h"])
            idx = np.nonzero(inb)[0]
            if not len(idx): continue
            pb = pas[b]; r_, c_ = row[idx], col[idx]
            vis = (pb["alpha"][r_, c_].astype(np.float32) > 0.5) & (imgs[b][r_, c_, 3] > 128)
            vis &= np.linalg.norm(pb["pos"][r_, c_] - P[idx], axis=1) < 0.012
            vis &= (P[idx] * 0 + pb["nrm"][r_, c_]) @ cb["d"] > 0.34
            idx = idx[vis]; r_, c_ = r_[vis], c_[vis]
            if len(idx) < 50: continue
            la = labs[a][ya[idx], xa[idx]]; lb = labs[b][r_, c_]
            dl = la - lb; dl[:, 0] *= 0.5
            de = np.linalg.norm(dl, axis=1)
            np.maximum.at(heat[a], (ya[idx], xa[idx]), de)
            bad = de > thr
            pairs.append({"a": a, "b": b, "overlap_px": int(len(idx)), "mean_dE": round(float(de.mean()), 1), "disagree_pct": round(float(bad.mean() * 100), 1)})
            for ri in np.unique(rega[idx]):
                if ri <= 0: continue
                mm = rega[idx] == ri; rn = RNAMES[ri - 1]
                s_ = regsum.setdefault(rn, [0, 0]); s_[0] += int(mm.sum()); s_[1] += int((bad & mm).sum())
    tot = sum(p["overlap_px"] for p in pairs); badtot = sum(p["overlap_px"] * p["disagree_pct"] / 100 for p in pairs)
    rep = {"key": key, "outfit": outfit, "threshold_dE": thr, "overlap_px": tot,
           "disagree_pct": round(100 * badtot / max(1, tot), 1),
           "regions": {k: round(100 * v[1] / max(1, v[0]), 1) for k, v in sorted(regsum.items())},
           "pairs": sorted(pairs, key=lambda p: -p["disagree_pct"] * p["overlap_px"])}
    # heat map sheet: every view's painting, greyed, with disagreement in red (ΔE thr → 2 thr)
    tiles = []
    for v in vs:
        im = imgs[v]; g = im[..., :3].mean(-1, keepdims=True) * 0.55 + 60
        h_ = np.clip((heat[v] - thr) / thr, 0, 1)[..., None]
        rgb = g * (1 - h_) + np.array([255, 30, 30]) * h_
        seen = (heat[v] > 0)[..., None]
        rgb = np.where(seen, rgb, g * 0.75 + np.array([20, 40, 70]) * 0.25)
        a = im[..., 3:4] > 128
        rgb = np.where(a, rgb, 40)
        tiles.append(Image.fromarray(rgb.astype(np.uint8)))
    Wt = sum(t.width for t in tiles) + 8 * (len(tiles) + 1); Ht = max(t.height for t in tiles) + 16
    sheet = Image.new("RGB", (Wt, Ht), (40, 40, 40)); x = 8
    for t in tiles: sheet.paste(t, (x, 8)); x += t.width + 8
    if sheet.width > 3000: sheet = sheet.resize((3000, int(sheet.height * 3000 / sheet.width)), Image.LANCZOS)
    outd = os.path.join(B, "v2", key); os.makedirs(outd, exist_ok=True)
    sheet.save(os.path.join(outd, f"{outfit}_check.png"))
    json.dump(rep, open(os.path.join(outd, f"{outfit}_check.json"), "w"), indent=1)
    print("check", key, outfit, "disagree %.1f%% of %d overlapping px" % (rep["disagree_pct"], tot),
          "worst:", ", ".join(f"{p['a']}~{p['b']} {p['disagree_pct']}%" for p in rep["pairs"][:3]))
    return rep


# ---------------------------------------------------------------- hand-shadow check
def cmd_hands(body, atlas_path, out_png=None):
    """The thigh / hip texels that the OLD side views could only see behind the hanging hand (the classic passes): how
    different they are from the thigh texels around them at the same height. A painted hand on the thigh (artist
    2026-12-05) shows as a high score; clean paint scores low."""
    pm = np.load(os.path.join(B, "v2", body, "posmap.npz")); pos, reg = pm["pos"], pm["region"]
    names = list(pm["names"])
    atlas = np.asarray(Image.open(atlas_path).convert("RGB").resize((1024, 1024), Image.LANCZOS)).astype(np.float32)
    cm = load_meta(body + "_classic"); ppm = cm["ppm"]
    tgt = [names.index(n) + 1 for n in ("leg_upper_l", "leg_upper_r", "torso_lower")]
    handr = [RNAMES.index(n) + 1 for n in ("hand_l", "hand_r")]
    zone = np.zeros(reg.shape, bool); cand = np.isin(reg, tgt)
    ys, xs = np.nonzero(cand); P = pos[ys, xs]
    for v in ("left", "right"):
        d = cm["views"][v]; c = {k: np.array(d["cam"][k], np.float32) for k in ("x", "y", "d", "c")}
        pv = load_pass(body + "_classic", v); rp = region_index(pv["uv"])
        q = P - c["c"]
        col = np.round(d["w"] / 2 + (q @ c["x"]) * ppm - 0.5).astype(int); row = np.round(d["h"] / 2 - (q @ c["y"]) * ppm - 0.5).astype(int)
        inb = (col >= 0) & (col < d["w"]) & (row >= 0) & (row < d["h"]); i = np.nonzero(inb)[0]
        hit = np.isin(rp[row[i], col[i]], handr) & (pv["alpha"][row[i], col[i]].astype(np.float32) > 0.5)
        # the hand is in front of the texel (nearer the camera by > 1 cm)
        hit &= (pv["pos"][row[i], col[i]] @ c["d"]) > (P[i] @ c["d"]) + 0.01
        zone[ys[i[hit]], xs[i[hit]]] = True
    lab = rgb2lab(np.asarray(Image.fromarray(atlas.astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.5))).astype(np.float32))
    # the ring round the zone: same regions, 6..30 texels out
    zi = Image.fromarray(zone.astype(np.uint8) * 255)
    near = np.asarray(zi.filter(ImageFilter.MaxFilter(13))) > 0; far = np.asarray(zi.filter(ImageFilter.MaxFilter(61))) > 0
    ring = far & ~near & cand
    res = {"zone_texels": int(zone.sum()), "ring_texels": int(ring.sum())}
    if zone.sum() and ring.sum():
        zl, rl = lab[zone], lab[ring]
        med = np.median(rl, axis=0)
        dz = np.linalg.norm(zl - med, axis=1); dr = np.linalg.norm(rl - med, axis=1)
        res.update({"zone_vs_ring_dE": round(float(np.linalg.norm(zl.mean(0) - rl.mean(0))), 1),
                    "zone_odd_pct": round(float((dz > max(20.0, np.percentile(dr, 90))).mean() * 100), 1),
                    "zone_L": round(float(zl[:, 0].mean()), 1), "ring_L": round(float(rl[:, 0].mean()), 1)})
    if out_png:
        # the thighs + hips of the atlas, the zone outlined
        vis = atlas.copy(); edge = np.asarray(zi.filter(ImageFilter.FIND_EDGES)) > 0
        edge = np.asarray(Image.fromarray(edge.astype(np.uint8) * 255).filter(ImageFilter.MaxFilter(3))) > 0
        vis[edge] = [255, 40, 200]
        im_ = Image.fromarray(vis.astype(np.uint8)); crop = Image.new("RGB", (512, 352))
        crop.paste(im_.crop((0, 288, 512, 448)), (0, 0)); crop.paste(im_.crop((0, 608, 512, 800)), (0, 160))
        crop.resize((1024, 704), Image.NEAREST).save(out_png)
    return res


def cmd_adopt(key, outfit, note=""):
    """Switch an outfit / prop to its v2 painting: ref/<key>/<outfit>.v2.json (the bakes look for it: tb_bake.py,
    tb_prop.py bake; tools/align.py then leaves the old sheet alone). Remove the file to go back to the old painting."""
    al = json.load(open(os.path.join(B, "v2", key, f"{outfit}_align.json")))
    ck = os.path.join(B, "v2", key, f"{outfit}_check.json"); ck = json.load(open(ck)) if os.path.exists(ck) else {}
    meta = load_meta(key)
    gf = os.path.join("data", "guides", (outfit if meta["kind"] == "body" else key) + ".json")
    rec = {"_doc": "Paint-sheet v2 (O8): this painting is baked from the separated-part / zoomed views in build/v2/" + key +
                   " (tools/paint2.py). Delete this file to bake the old sheet again.",
           "adopted": __import__("datetime").date.today().isoformat(), "guide": gf.replace(os.sep, "/") if os.path.exists(os.path.join(T, gf)) else None,
           "views": {v: r["try"] for v, r in al["views"].items()}, "leftOut": al["left_out"],
           "check": {"disagree_pct": ck.get("disagree_pct"), "threshold_dE": ck.get("threshold_dE")}, "note": note}
    json.dump(rec, open(os.path.join(T, "ref", key, f"{outfit}.v2.json"), "w"), indent=1)
    print("adopted", key, outfit)


if __name__ == "__main__":
    cmd, *rest = sys.argv[1:]
    if cmd == "sheet": cmd_sheet(*rest)
    elif cmd == "align": cmd_align(rest[0], rest[1], rest[2], int(rest[3]))
    elif cmd == "pick": cmd_pick(*rest)
    elif cmd == "check": cmd_check(*rest)
    elif cmd == "adopt": cmd_adopt(*rest)
    elif cmd == "hands":
        r = cmd_hands(rest[0], rest[1], rest[2] if len(rest) > 2 else None); print(json.dumps(r))
    else: print(__doc__); sys.exit(2)
