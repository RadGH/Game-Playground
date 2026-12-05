"""Paint-sheet v2 (O8, 2026-12-05): lay views of different sizes out on a 1536 x 1024 sheet at one shared scale.

Pure Python (no numpy), imported by tools/blender/tb_sheet2.py (Blender's Python) and tools/paint2.py.

pack(sizes, W, H, gap) -> {name: (x, y)} or None
    sizes: [(name, w_px, h_px)] — placed tallest first, each at the lowest free spot (a "skyline" packer), then the
    whole block is centred on the sheet. None when they do not fit.
best_scale(groups, W, H, gap) -> ppm
    groups: [[(name, w_m, h_m)]] — one list per sheet; the largest pixels-per-metre at which every sheet fits.
"""


def pack(sizes, W=1536, H=1024, gap=32):
    sky = [(0, W, 0)]          # segments (x, width, top-y) — y grows downward
    out = {}
    for name, w, h in sorted(sizes, key=lambda s: (-s[2], -s[1], s[0])):
        best = None
        for i in range(len(sky)):
            x = sky[i][0]
            if x + w > W: break
            # the item spans segments i.. until its width is covered; it sits at the highest top among them
            y, cov, j = 0, 0, i
            while cov < w + (gap if x + w + gap <= W else 0) and j < len(sky):
                y = max(y, sky[j][2]); cov += sky[j][1]; j += 1
            if cov < w: continue
            if y + h > H: continue
            if best is None or (y, x) < (best[1], best[0]): best = (x, y)
        if best is None: return None
        x, y = best; out[name] = (x, y)
        # raise the skyline under the item (plus the gap on its right and below)
        x1 = min(W, x + w + gap); top = y + h + gap; ns = []
        for sx, sw, sy in sky:
            ex = sx + sw
            if ex <= x or sx >= x1: ns.append((sx, sw, sy)); continue
            if sx < x: ns.append((sx, x - sx, sy))
            if ex > x1: ns.append((x1, ex - x1, sy))
        ns.append((x, x1 - x, top)); sky = sorted(ns)
    # centre the block
    if not out: return out
    sz = {n: (w, h) for n, w, h in sizes}
    x0 = min(out[n][0] for n in out); x1 = max(out[n][0] + sz[n][0] for n in out)
    y0 = min(out[n][1] for n in out); y1 = max(out[n][1] + sz[n][1] for n in out)
    dx, dy = (W - (x1 - x0)) // 2 - x0, (H - (y1 - y0)) // 2 - y0
    return {n: (x + dx, y + dy) for n, (x, y) in out.items()}


def px(m, ppm, pad=24):
    v = int(m * ppm) + pad
    return v + v % 2


def best_scale(groups, W=1536, H=1024, gap=32, lo=50.0, hi=6000.0, pad=24):
    for _ in range(40):
        mid = (lo + hi) / 2
        ok = all(pack([(n, px(w, mid, pad), px(h, mid, pad)) for n, w, h in g], W, H, gap) is not None for g in groups)
        lo, hi = (mid, hi) if ok else (lo, mid)
    return lo
