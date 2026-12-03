# Tabard: move the painted mouth onto the head's real lips (round G, G8, 2026-12-03).
#
#   python tools/mouth_fit.py <male|female|all> [--show out.png]      (edits models/<body>/face.webp; safe to run again)
#
# Why: the man's painting put the line between the lips ~1.2 cm too high — on the front of the upper lip, right under
# the nose. Seen from the side that dark line sat on the lip's bulge and read as a moustache (owner, round G ref g-11),
# and the beard's lip gap (face.js) cut a bare band under the nose. The head's geometry has the lips lower: measured in
# the face layer's own layout (tools/blender: the face_layer mesh lit and drawn into its uv square), the place the
# upper lip's underside meets the lower lip is at v 0.736 in the middle, 0.752 at the corners.
#
# How: per column of the face texture, in the mouth band only (v 0.682 .. 0.780; the nose above and the chin below stay
# put): the painted mouth (upper lip edge, the line between the lips at its own width, the lower lip) is moved down
# onto the real lips, the lower lip pressed into its real height; the strip it leaves under the nose is bare skin, a
# blend of the skin just under the nose and just under the lips (smoothed sideways: a stretch of the painting there
# smeared the nose's shadow into streaks). The move fades out past the mouth corners, so the cheeks don't move.
#
# head_clean.py calls fit() before it writes face.webp, so a rebuild keeps the fix. A written face.webp carries the
# EXIF note "tabard mouth-fit 1", and a second run leaves it alone.
#
# The woman's painting already matches her lips (painted line v 0.711 vs her real 0.715, corners within 1 mm), so
# she has no entry (checked in round G: shots/face-fix/).
import os, sys
import numpy as np
from PIL import Image

T = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
MARK = "tabard mouth-fit 1"

# v (0 = top of the face texture), as a function of d = |u - 0.5| (0 at the middle, 0.1 at the mouth corners)
MOUTH = {
    "male": {
        "top": 0.682, "bottom": 0.780,                                   # the band that moves (subnasale 0.679, chin 0.794)
        "painted": lambda d: 0.698 + 0.010 * np.clip(d / 0.1, 0, 1) ** 1.5,   # the painting's dark line between the lips
        "real": lambda d: 0.736 + 0.016 * np.clip(d / 0.1, 0, 1) ** 2.5,      # where the lips meet on the head
        "band": (0.004, 0.003),                                          # the painted line's half-height above / below
        "upper": 0.011,                                                  # the painted upper lip above the line (3 mm)
        "fade": (0.095, 0.16),                                           # full warp inside d0, none past d1
    },
}


def fit(face, body):
    """face: H x W x 3 float array (0..1) in the face layer's layout. Returns the warped copy (or face as it is)."""
    M = MOUTH.get(body)
    if M is None: return face
    from scipy import ndimage as ndi
    H, W = face.shape[:2]
    out = face.copy()
    top, bot, up = M["top"], M["bottom"], M["upper"]
    a, b = M["band"]
    d0, d1 = M["fade"]
    r0, r1 = int(np.floor(top * H)), int(np.ceil(bot * H))
    ys = (np.arange(r0, r1) + 0.5) / H                                     # target rows (v)
    # bare skin for the strip the mouth leaves (between the nose and the moved upper lip): per column a blend from the
    # skin just under the nose to the skin just under the lower lip, both rows smoothed sideways (no streaks)
    sk_top = ndi.gaussian_filter1d(face[int(top * H) - 1], 6, axis=0)
    sk_bot = ndi.gaussian_filter1d(face[min(H - 1, int((bot + 0.006) * H))], 6, axis=0)
    for x in range(W):
        u = (x + 0.5) / W; d = abs(u - 0.5)
        w = 1.0 if d <= d0 else 0.0 if d >= d1 else 0.5 + 0.5 * np.cos(np.pi * (d - d0) / (d1 - d0))
        if w <= 0: continue
        p, r = float(M["painted"](d)), float(M["real"](d))
        # the mouth block: from the upper lip's top edge to the band's bottom, its line kept thin
        src = np.interp(ys, [r - up, r - a, r + b, bot], [p - up, p - a, p + b, bot])
        mouth = np.stack([ndi.map_coordinates(face[:, x, c], [src * H - 0.5], order=1, mode="nearest") for c in range(3)], -1)
        t = np.clip((ys - top) / (bot - top), 0, 1)[:, None]
        skin = sk_top[x] * (1 - t) + sk_bot[x] * t
        k = np.clip((ys - (r - up - 0.005)) / 0.005, 0, 1)[:, None]      # 0 = skin above the upper lip, 1 = the mouth
        k = k * k * (3 - 2 * k)
        new = skin * (1 - k) + mouth * k
        out[r0:r1, x] = face[r0:r1, x] * (1 - w) + new * w
    return out


def exif_mark():
    e = Image.Exif(); e[270] = MARK; return e.tobytes()


def main():
    args = sys.argv[1:]
    bodies = ["male", "female"] if not args or args[0] == "all" else [args[0]]
    show = args[args.index("--show") + 1] if "--show" in args else None
    for body in bodies:
        p = os.path.join(T, "models", body, "face.webp")
        im = Image.open(p)
        if im.getexif().get(270) == MARK: print(f"RES {body}: already fitted"); continue
        if body not in MOUTH: print(f"RES {body}: nothing to move"); continue
        face = np.asarray(im.convert("RGB")).astype(np.float32) / 255
        new = fit(face, body)
        Image.fromarray((np.clip(new, 0, 1) * 255 + 0.5).astype(np.uint8)).save(p, "WEBP", quality=90, method=6, exif=exif_mark())
        if show:
            S = face.shape[0]; box = (int(S * .36), int(S * .62), int(S * .64), int(S * .82))
            a_ = Image.fromarray((face * 255).astype(np.uint8)).crop(box); b_ = Image.fromarray((new * 255).astype(np.uint8)).crop(box)
            m = Image.new("RGB", (a_.width * 2 + 8, a_.height), (20, 20, 20)); m.paste(a_, (0, 0)); m.paste(b_, (a_.width + 8, 0))
            m.resize((m.width * 2, m.height * 2)).save(show.replace(".png", f"_{body}.png"))
        print(f"RES {body}: mouth moved onto the lips -> models/{body}/face.webp")


if __name__ == "__main__":
    main()
