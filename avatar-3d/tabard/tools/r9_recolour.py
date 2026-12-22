# R9 (2026-12-18, Crownmarch's future soldiers): recolour parts of a Codex painting by hue, in place, when Codex cannot be
# asked again (its image check refused muted colours on the carbine; it was out of uses when the Shadeweave pieces came
# back with brown leather and brass trims). Pixels whose hue lies in [h0, h1] and saturation >= s_min take a new hue and
# saturation and their brightness times v_k (shading kept). The original is kept as build/r9_<prop>_paint_orig.png.
#   $PY tools/r9_recolour.py <prop | body/outfit> <h0> <h1> <s_min> <hue> <sat> <v_k> [s_max] [v_min] [sat_dark]
#   then (a prop): $PY tools/align.py prop_<prop> paint [--fit-width]; tools/bake-props.sh <prop>
#        (a body painting, e.g. male/vanguard): OUTFITS="<outfit>" tools/rebuild-body.sh <body…>
# s_max / v_min (R9b): only pixels with saturation <= s_max (skin is more saturated than tan armour) and brightness
# >= v_min (dark undersuit edges stay). sat_dark: the saturation at brightness <= 0.6, easing to <sat> at >= 0.85 — a near-
# white must keep its shadows off the painting's grey background, or tools/align.py keys them out as background (holes).
# Used: wpn_gun_carbine 15 60 0.25 48 0.22 0.78 (toy gold -> khaki grey);
#       belt / pauldrons_shadeweave 10 55 0.3 230 0.1 0.55, bracers_shadeweave 0 60 0.25 230 0.1 0.55 (brown leather + brass -> dark gunmetal)
#       R9b (2026-12-22, lead: "the power armour reads bone / tan"): male/vanguard, female/vanguard and the vanguard
#       pauldrons / belt / bracers / glove cuff / greave top 28 55 0.08 42 0.05 0.97 0.52 0.35 0.16 (tan -> off-white, the
#       helm's white, warm grey shadows; skin, hair and the black undersuit untouched)
import os, shutil, sys
import numpy as np
from PIL import Image

T = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
pid = sys.argv[1]; h0, h1, smin, hue, sat, vk = map(float, sys.argv[2:8])
smax = float(sys.argv[8]) if len(sys.argv) > 8 else 1.0; vmin = float(sys.argv[9]) if len(sys.argv) > 9 else 0.0
sdark = float(sys.argv[10]) if len(sys.argv) > 10 else sat
if "/" in pid:   # a body painting: ref/<body>/<outfit>.png
    src = os.path.join(T, "ref", pid + ".png"); keep = os.path.join(T, "build", "r9_" + pid.replace("/", "_") + "_paint_orig.png")
else:
    src = os.path.join(T, "ref", f"prop_{pid}", "paint.png"); keep = os.path.join(T, "build", f"r9_{pid}_paint_orig.png")
if not os.path.exists(keep): shutil.copy(src, keep)
im = Image.open(keep).convert("RGBA"); a = np.asarray(im).astype(np.float32) / 255
rgb = a[..., :3]; mx = rgb.max(-1); mn = rgb.min(-1); d = np.maximum(mx - mn, 1e-6)
s = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1e-6), 0)
r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
h = np.where(mx == r, ((g - b) / d) % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) * 60
m = (h >= h0) & (h <= h1) & (s >= smin) & (s <= smax) & (mx >= vmin)
v = np.clip(mx * vk, 0, 1); u = np.clip((v - 0.6) / 0.25, 0, 1); c = v * (sdark + (sat - sdark) * u); hp = hue / 60.0; x = c * (1 - abs(hp % 2 - 1)); base = v - c
i = int(hp) % 6
order = [(c, x, 0), (x, c, 0), (0, c, x), (0, x, c), (x, 0, c), (c, 0, x)][i]
for k in range(3):
    ch = order[k]; val = (ch if not np.isscalar(ch) else np.full_like(v, ch)) + base
    rgb[..., k] = np.where(m, val, rgb[..., k])
a[..., :3] = rgb
Image.fromarray((a * 255).clip(0, 255).astype(np.uint8)).save(src)
print(f"RES {pid}: {m.mean() * 100:.1f}% of the sheet recoloured")
