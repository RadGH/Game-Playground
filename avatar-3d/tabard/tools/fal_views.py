"""O20 (2026-12-08): did the painter repaint EVERY view? The cheap fal image model sometimes hands back one of the four
figures as it was (bare skin + the base shorts) while the other three wear the outfit; the size gate cannot see that.
Per view, the share of the figure (alpha of build/<body>_<outfit>_<view>.png, after align.py) whose colour moved more than
dE 18 (OKLab x100) from the skin painting's same view (build/<body>_skin_<view>.png). Prints JSON; exit 1 when a view's
share is under 0.1 or under 0.45 x the views' median (a view left as skin scores ~0.001; undyed cloth near the skin's own
colours scores ~0.25 on every view, so the test is against the other views).
    $PY tools/fal_views.py <body> <outfit>
"""
import json, os, sys
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import dye_test as D
T = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
body, outfit = sys.argv[1], sys.argv[2]
out = {}; halves = {}
for v in ("front", "left", "back", "right"):
    a = np.asarray(Image.open(os.path.join(T, "build", f"{body}_{outfit}_{v}.png")).convert("RGBA")).astype(np.float64)
    s = np.asarray(Image.open(os.path.join(T, "build", f"{body}_skin_{v}.png")).convert("RGBA")).astype(np.float64)
    m = (a[..., 3] > 128) & (s[..., 3] > 128)
    d = np.linalg.norm(D.oklab(a[m][:, :3]) - D.oklab(s[m][:, :3]), axis=1) * 100
    out[v] = round(float((d > 18).mean()), 3)
    # the same per half of the figure (head to hips / hips to feet): a view painted below the waist only (bare chest) fails too
    ys = np.nonzero(m)[0]; cut = ys.min() + 0.5 * (ys.max() - ys.min()); top = ys < cut
    halves[v] = (round(float((d[top] > 18).mean()), 3), round(float((d[~top] > 18).mean()), 3))
print(json.dumps({**out, "halves": halves}))
bad = False
for k in (0, 1):
    vals = sorted(h[k] for h in halves.values()); med = (vals[1] + vals[2]) / 2
    if vals[0] < 0.02 or vals[0] < 0.35 * med: bad = True
vals = sorted(out.values()); med = (vals[1] + vals[2]) / 2
sys.exit(1 if bad or vals[0] < 0.1 or vals[0] < 0.45 * med else 0)
