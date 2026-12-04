"""Tabard art review: picture conversions for tools/review-kit.mjs and tools/review-import.mjs (Pillow only).

Reads one JSON job list on stdin, writes one JSON result list on stdout:
  {"op": "png",  "in": <file>, "out": <file>}                      any picture -> PNG (keeps alpha if it has any)
  {"op": "webp", "in": <file>, "out": <file>, "quality": 88, "size": [w, h] | null, "alpha": true|false}
                                                                   PNG -> WebP like the pipeline writes them
                                                                   (resized to `size` when it differs)
  {"op": "info", "in": <file>}                                     size, mode, has alpha
  {"op": "diff", "a": <file>, "b": <file>, "tol": 8}              share of pixels that differ by more than tol
  {"op": "rect", "in": <file>, "out": <file>, "box": [x, y, w, h], "color": [r, g, b]}   a filled box (test fixtures)
  {"op": "sheet", "paint": <ref paint sheet>, "base": <ref clay sheet>, "mask": <build mask> | null,
   "views": <build views.json> | null, "out": <.jpg>, "outline": <.png>, "quality": 93}
                                                                   a paint sheet for the artist (JPEG, full colour detail)
                                                                   + its clay guide layer: the clay render moved onto
                                                                   where each painted figure stands (the same per-view
                                                                   scale and shift tools/align.py finds), see-through
                                                                   round it, with a dark outline
  {"op": "topng", "in": <file>, "out": <file>}                     any picture -> RGB PNG (a returned sheet into ref/)
Result per job: {"ok": true, ...} or {"ok": false, "error": "..."}.
"""
import json, sys, os
from PIL import Image, ImageFilter, ImageChops


def sheet_outline(paint, base, mask, views):
    """The clay render warped per view onto the painted figures (tools/align.py's box match, run the other way)."""
    import numpy as np
    W, H = paint.size
    P = np.asarray(paint.convert("RGB")).astype(np.int32)
    if mask is None or views is None:       # no build files: the clay sheet as it is, background keyed out
        b = base.convert("RGB"); B = np.asarray(b).astype(np.int32)
        bg = np.median(np.concatenate([B[:12, :12].reshape(-1, 3), B[:12, -12:].reshape(-1, 3)]), axis=0)
        a = ((np.abs(B - bg).sum(axis=2) > 18) * 255).astype(np.uint8)
        layer = b.convert("RGBA"); layer.putalpha(Image.fromarray(a)); return layer, None
    M = np.asarray(mask.convert("L"))
    corners = np.concatenate([P[:12, :12].reshape(-1, 3), P[:12, -12:].reshape(-1, 3), P[-12:, :12].reshape(-1, 3), P[-12:, -12:].reshape(-1, 3)])
    bg = np.median(corners, axis=0)

    def box_of(solid):
        rows = np.nonzero(solid.sum(axis=1) > 2)[0]; cols = np.nonzero(solid.sum(axis=0) > 2)[0]
        return cols[0], rows[0], cols[-1] + 1, rows[-1] + 1
    out = Image.new("RGBA", (W, H), (0, 0, 0, 0)); report = {}
    base_rgba = base.convert("RGB").convert("RGBA"); base_rgba.putalpha(mask.convert("L"))
    for v, d in views["views"].items():
        x0, w = d["x"], d["w"]
        sx0, sx1 = max(0, x0 - 12), min(W, x0 + w + 12)
        solid_p = np.abs(P[:, sx0:sx1] - bg).sum(axis=2) > 40
        solid_m = M[:, x0:x0 + w] > 128
        if solid_p.sum() < 50 or solid_m.sum() < 50: continue
        mx0, my0, mx1, my1 = box_of(solid_m)
        px0, py0, px1, py1 = box_of(solid_p); px0 += sx0 - x0; px1 += sx0 - x0
        k = (py1 - py0) / (my1 - my0)
        if abs(k - 1) > 0.15: k = 1.0                      # a figure that far off: no scaling (the outline then shows it)
        cxm, cxp = (mx0 + mx1) / 2, (px0 + px1) / 2
        strip = base_rgba.crop((x0, 0, x0 + w, H))
        # output pixel (X, Y) of the sheet -> strip pixel: x = cxm + (X - x0 - cxp) / k, y = my1 + (Y - py1) / k
        warped = strip.transform((W, H), Image.AFFINE, (1 / k, 0, cxm - (x0 + cxp) / k, 0, 1 / k, my1 - py1 / k), resample=Image.BILINEAR)
        out = Image.alpha_composite(out, warped)
        report[v] = {"scale": round(float(k), 4), "shift_x": round(float(cxp - cxm), 1), "shift_soles": round(float(py1 - my1), 1)}
    # a dark outline round every figure (2 px), so the silhouette reads on any layer mode
    a = out.getchannel("A").point(lambda x: 255 if x > 100 else 0)
    ring = ImageChops.subtract(a.filter(ImageFilter.MaxFilter(5)), a)
    line = Image.new("RGBA", (W, H), (20, 24, 40, 255)); line.putalpha(ring)
    return Image.alpha_composite(out, line), report


def run(job):
    op = job["op"]
    if op == "sheet":
        paint = Image.open(job["paint"]); paint.load(); paint = paint.convert("RGB")
        base = Image.open(job["base"]); base.load()
        if base.size != paint.size: base = base.resize(paint.size, Image.LANCZOS)
        mask = Image.open(job["mask"]) if job.get("mask") and os.path.exists(job["mask"]) else None
        if mask is not None and mask.size != paint.size: mask = mask.resize(paint.size, Image.NEAREST)
        views = json.load(open(job["views"])) if job.get("views") and os.path.exists(job["views"]) else None
        os.makedirs(os.path.dirname(job["out"]) or ".", exist_ok=True)
        paint.save(job["out"], "JPEG", quality=job.get("quality", 93), subsampling=0, optimize=True)
        layer, rep = sheet_outline(paint, base, mask, views)
        layer.convert("LA").save(job["outline"], "PNG", optimize=True)   # grey clay + see-through: half the size of RGBA
        return {"size": list(paint.size), "bytes": os.path.getsize(job["out"]), "outlineBytes": os.path.getsize(job["outline"]), "views": rep, "warped": rep is not None}
    if op == "topng":
        im = Image.open(job["in"]); im.load(); im = im.convert("RGB")
        os.makedirs(os.path.dirname(job["out"]) or ".", exist_ok=True)
        im.save(job["out"], "PNG", optimize=True)
        return {"size": list(im.size), "bytes": os.path.getsize(job["out"])}
    return run_basic(job)

def has_alpha(im):
    if im.mode in ("RGBA", "LA") or (im.mode == "P" and "transparency" in im.info):
        a = im.convert("RGBA").getchannel("A")
        return a.getextrema()[0] < 255
    return False

def run_basic(job):
    op = job["op"]
    if op == "info":
        im = Image.open(job["in"]); return {"size": list(im.size), "mode": im.mode, "alpha": has_alpha(im)}
    if op == "png":
        im = Image.open(job["in"]); im.load()
        im = im.convert("RGBA") if has_alpha(im) else im.convert("RGB")
        os.makedirs(os.path.dirname(job["out"]) or ".", exist_ok=True)
        im.save(job["out"], "PNG", optimize=True)
        return {"size": list(im.size), "alpha": im.mode == "RGBA", "bytes": os.path.getsize(job["out"])}
    if op == "webp":
        im = Image.open(job["in"]); im.load()
        alpha = job.get("alpha")
        if alpha is None: alpha = has_alpha(im)
        im = im.convert("RGBA") if alpha else im.convert("RGB")
        resized = False
        if job.get("size") and list(im.size) != list(job["size"]):
            im = im.resize(tuple(job["size"]), Image.LANCZOS); resized = True
        os.makedirs(os.path.dirname(job["out"]) or ".", exist_ok=True)
        im.save(job["out"], "WEBP", quality=job.get("quality", 88), method=6)
        return {"size": list(im.size), "alpha": alpha, "resized": resized, "bytes": os.path.getsize(job["out"])}
    if op == "diff":
        import numpy as np
        a = np.asarray(Image.open(job["a"]).convert("RGBA"), dtype=np.int16)
        b = Image.open(job["b"]).convert("RGBA")
        if b.size != (a.shape[1], a.shape[0]): b = b.resize((a.shape[1], a.shape[0]), Image.LANCZOS)
        b = np.asarray(b, dtype=np.int16)
        d = (np.abs(a - b).max(axis=2) > job.get("tol", 8))
        return {"changed": float(d.mean()), "pixels": int(d.sum())}
    if op == "rect":
        # "only": a picture whose alpha limits the box (a sheet's outline: paint only on the figures); .jpg out = JPEG
        from PIL import ImageDraw
        im = Image.open(job["in"]); im.load(); x, y, w, h = job["box"]
        if im.mode not in ("RGB", "RGBA"): im = im.convert("RGB")
        fill = tuple(job["color"]) + ((255,) if im.mode == "RGBA" else ())
        if job.get("only"):
            lay = im.copy(); ImageDraw.Draw(lay).rectangle([x, y, x + w - 1, y + h - 1], fill=fill)
            m = Image.open(job["only"]).convert("RGBA").getchannel("A").point(lambda v: 255 if v > 128 else 0)
            box = Image.new("L", im.size, 0); ImageDraw.Draw(box).rectangle([x, y, x + w - 1, y + h - 1], fill=255)
            im = Image.composite(lay, im, ImageChops.multiply(m, box))
        else: ImageDraw.Draw(im).rectangle([x, y, x + w - 1, y + h - 1], fill=fill)
        if job["out"].lower().endswith((".jpg", ".jpeg")): im.convert("RGB").save(job["out"], "JPEG", quality=93, subsampling=0)
        else: im.save(job["out"], "PNG")
        return {"size": list(im.size)}
    raise ValueError("unknown op " + op)

out = []
for job in json.load(sys.stdin):
    try: out.append({"ok": True, **run(job)})
    except Exception as e: out.append({"ok": False, "error": str(e)})
json.dump(out, sys.stdout)
