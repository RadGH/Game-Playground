"""Tabard art review: picture conversions for tools/review-kit.mjs and tools/review-import.mjs (Pillow only).

Reads one JSON job list on stdin, writes one JSON result list on stdout:
  {"op": "png",  "in": <file>, "out": <file>}                      any picture -> PNG (keeps alpha if it has any)
  {"op": "webp", "in": <file>, "out": <file>, "quality": 88, "size": [w, h] | null, "alpha": true|false}
                                                                   PNG -> WebP like the pipeline writes them
                                                                   (resized to `size` when it differs)
  {"op": "info", "in": <file>}                                     size, mode, has alpha
  {"op": "diff", "a": <file>, "b": <file>, "tol": 8}              share of pixels that differ by more than tol
  {"op": "rect", "in": <file>, "out": <file>, "box": [x, y, w, h], "color": [r, g, b]}   a filled box (test fixtures)
Result per job: {"ok": true, ...} or {"ok": false, "error": "..."}.
"""
import json, sys, os
from PIL import Image

def has_alpha(im):
    if im.mode in ("RGBA", "LA") or (im.mode == "P" and "transparency" in im.info):
        a = im.convert("RGBA").getchannel("A")
        return a.getextrema()[0] < 255
    return False

def run(job):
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
        from PIL import ImageDraw
        im = Image.open(job["in"]); im.load(); x, y, w, h = job["box"]
        ImageDraw.Draw(im).rectangle([x, y, x + w - 1, y + h - 1], fill=tuple(job["color"]) + ((255,) if im.mode == "RGBA" else ()))
        im.save(job["out"], "PNG"); return {"size": list(im.size)}
    raise ValueError("unknown op " + op)

out = []
for job in json.load(sys.stdin):
    try: out.append({"ok": True, **run(job)})
    except Exception as e: out.append({"ok": False, "error": str(e)})
json.dump(out, sys.stdout)
