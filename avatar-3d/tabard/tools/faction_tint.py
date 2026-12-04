# Tabard faction armour (F6, 2026-12-03): faction reskins of four guard sets by RECOLOURING their finished paintings —
# no new shapes, no new paintings. data/faction-armour.json says which sets (one per armour type), the colour anchors
# of each set's painting and what each anchor becomes (keep, or a faction colour); data/factions.json gives each
# faction's colours. For every pick x faction it writes:
#   models/<body>/<outfit>_<faction>.webp   the body painting (only the armour boxes change; skin and face kept)
#   models/props/<prop>_<faction>.glb       each prop with its texture recoloured (same mesh, nodes and sizes)
# How a pixel is recoloured: it belongs to its nearest anchors (soft weights in Lab colour space); an anchor with a target
# moves its pixels so the anchor's colour lands on the target while each pixel keeps its painted light and shade
# (its lightness offset from the anchor, scaled, and its own saturation variation).
#   $PY tools/faction_tint.py palette <outfit|prop:<id>> [k]   k-means colours of a painting (to pick anchors)
#   $PY tools/faction_tint.py build [pick…]                     write every reskin (default: all picks)
#   $PY tools/faction_tint.py tints [id…]                      data/prop-tints.json: recoloured copies of single props
#   $PY tools/faction_tint.py recolours [set…]                 data/set-recolours.json: look-alike sets recoloured (P1d)
#   $PY tools/faction_tint.py swatch                            build/faction_swatches.png: anchors -> faction targets
import json, os, sys, struct, io
import numpy as np
from PIL import Image

T = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
J = lambda f: json.load(open(os.path.join(T, f), encoding="utf-8"))
REG = J("data/regions.json")


# ------------------------------------------------------------------ colour space (sRGB <-> Lab, numpy)
def srgb_to_lin(c):
    c = c / 255.0
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def lin_to_srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055) * 255.0


M = np.array([[0.4124, 0.3576, 0.1805], [0.2126, 0.7152, 0.0722], [0.0193, 0.1192, 0.9505]])
WP = np.array([0.95047, 1.0, 1.08883])


def rgb2lab(rgb):
    xyz = srgb_to_lin(np.asarray(rgb, dtype=np.float64)) @ M.T / WP
    f = np.where(xyz > 0.008856, np.cbrt(xyz), 7.787 * xyz + 16 / 116)
    return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], -1)


def lab2rgb(lab):
    fy = (lab[..., 0] + 16) / 116; fx = fy + lab[..., 1] / 500; fz = fy - lab[..., 2] / 200
    f = np.stack([fx, fy, fz], -1)
    xyz = np.where(f ** 3 > 0.008856, f ** 3, (f - 16 / 116) / 7.787) * WP
    return lin_to_srgb(xyz @ np.linalg.inv(M).T)


def hex2rgb(h):
    h = h.lstrip("#"); return [int(h[i:i + 2], 16) for i in (0, 2, 4)]


# ------------------------------------------------------------------ the recolour
def recolour(px, anchors, faction, sharp=12.0):
    """px: HxWx3 uint8 (or Nx3). anchors: [{rgb, to, k?}], to = 'keep' | 'primary' | 'secondary' | 'accent' | '#hex' |
    {'mix': [<colour>, share]} (part way); k = how far (0..1, default 1). Returns the recoloured pixels (same shape)."""
    shp = px.shape; P = rgb2lab(px.reshape(-1, 3).astype(np.float64))
    A = rgb2lab(np.array([a["rgb"] for a in anchors], dtype=np.float64))
    d = np.linalg.norm(P[:, None, :] - A[None, :, :], axis=2)                    # N x K distances
    w = np.exp(-(d - d.min(1, keepdims=True)) / sharp); w /= w.sum(1, keepdims=True)
    out = np.zeros_like(P)
    # anchors with the same target form a group; its FIRST anchor is the reference whose colour lands exactly on the
    # target — the group's other anchors (its shadows, its highlights) keep their light / dark offset from it
    ref = {}
    for i, a in enumerate(anchors): ref.setdefault(json.dumps(a.get("to", "keep")), i)
    for i, a in enumerate(anchors):
        tgt = target(anchors[ref[json.dumps(a.get("to", "keep"))]], faction)
        if tgt is None: out += w[:, i:i + 1] * P; continue
        k = a.get("k", 1.0); r = ref[json.dumps(a.get("to", "keep"))]
        tl = rgb2lab(np.array(tgt, dtype=np.float64))
        # lightness: keep the painted light and shade round the anchor, centred on the target's lightness (the offset
        # squeezed when the target is very dark or light, so highlights don't burn out); chroma: the target's hue, the
        # pixel's own colourfulness relative to the anchor
        dl = P[:, 0] - A[r, 0]
        room = min(tl[0], 100 - tl[0]) / max(1.0, min(A[r, 0], 100 - A[r, 0]))
        L = tl[0] + dl * min(1.25, max(0.55, room))
        ca = np.hypot(A[r, 1], A[r, 2]); cp = np.hypot(P[:, 1], P[:, 2])
        s = np.clip((cp + 4) / (ca + 4), 0.4, 1.8)
        ab = tl[1:][None, :] * s[:, None]
        new = np.concatenate([L[:, None], ab], 1)
        out += w[:, i:i + 1] * (P * (1 - k) + new * k)
    return np.clip(lab2rgb(out), 0, 255).astype(np.uint8).reshape(shp)


def target(a, faction):
    to = a.get("to", "keep")
    if to == "keep": return None
    C = faction["colors"]
    def col(x):
        if isinstance(x, list): return x
        return hex2rgb(C[x]) if x in C else hex2rgb(x)
    if isinstance(to, dict) and "mix" in to:
        c, share = to["mix"]; c = np.array(col(c), float); base = np.array(a["rgb"], float)
        return list(base * (1 - share) + c * share)
    return col(to)


# ------------------------------------------------------------------ GLB textures (read / replace an embedded image)
def glb_read(path):
    b = open(path, "rb").read()
    assert b[:4] == b"glTF"
    off = 12; chunks = []
    while off < len(b):
        ln, typ = struct.unpack_from("<I4s", b, off); chunks.append((typ, b[off + 8: off + 8 + ln])); off += 8 + ln
    js = json.loads(chunks[0][1].decode("utf-8").rstrip(" \0")); binc = chunks[1][1] if len(chunks) > 1 else b""
    return js, bytearray(binc)


def glb_write(path, js, binc):
    # rebuild: every bufferView in order, 4-byte aligned
    views = js["bufferViews"]; newbin = bytearray(); old = bytes(binc)
    for v in views:
        data = v.pop("_data", None)
        if data is None: data = old[v.get("byteOffset", 0): v.get("byteOffset", 0) + v["byteLength"]]
        while len(newbin) % 4: newbin += b"\0"
        v["byteOffset"] = len(newbin); v["byteLength"] = len(data); newbin += data
    while len(newbin) % 4: newbin += b"\0"
    js["buffers"] = [{"byteLength": len(newbin)}]
    jb = json.dumps(js, separators=(",", ":")).encode("utf-8")
    while len(jb) % 4: jb += b" "
    out = struct.pack("<4sII", b"glTF", 2, 12 + 8 + len(jb) + 8 + len(newbin))
    out += struct.pack("<I4s", len(jb), b"JSON") + jb + struct.pack("<I4s", len(newbin), b"BIN\0") + bytes(newbin)
    open(path, "wb").write(out)


def glb_images(js, binc):
    for i, im in enumerate(js.get("images", [])):
        v = js["bufferViews"][im["bufferView"]]
        yield i, im, Image.open(io.BytesIO(bytes(binc[v.get("byteOffset", 0): v.get("byteOffset", 0) + v["byteLength"]])))


# ------------------------------------------------------------------ commands
def armour_mask(size):
    """The texture boxes the armour slots paint (chest, legs, hands, feet): only these change on a body painting."""
    m = np.zeros((size, size), bool); s = size / REG["size"]
    for slot in ("chest", "legs", "hands", "feet"):
        for r in REG["slots"][slot]:
            x, y, w, h = [int(round(v * s)) for v in REG["regions"][r]["rect"]]; m[y:y + h, x:x + w] = True
    for g in REG.get("geosets", {}).values():
        x, y, w, h = [int(round(v * s)) for v in g["rect"]]; m[y:y + h, x:x + w] = True
    return m


def load_paint(spec):
    if spec.startswith("prop:"):
        js, binc = glb_read(os.path.join(T, "models", "props", spec[5:] + ".glb"))
        return [np.asarray(im.convert("RGB")) for _, _, im in glb_images(js, binc)]
    out = []
    for body in ("male", "female"):
        im = np.asarray(Image.open(os.path.join(T, "models", body, spec + ".webp")).convert("RGB"))
        out.append(im[armour_mask(im.shape[0])])
    return out


def cmd_palette(spec, k=8):
    from scipy.cluster.vq import kmeans2
    px = np.concatenate([p.reshape(-1, 3) for p in load_paint(spec)]).astype(np.float64)
    px = px[(px.max(1) - px.min(1) > 2) | (px.mean(1) < 150)]                     # drop the flat grey background
    rng = np.random.default_rng(1); sel = px[rng.choice(len(px), min(len(px), 60000), replace=False)]
    lab = rgb2lab(sel); cen, lab_ = kmeans2(lab, int(k), seed=1, minit="++")
    for i in np.argsort(-np.bincount(lab_, minlength=int(k))):
        c = lab2rgb(cen[i]).round().astype(int); n = (lab_ == i).mean()
        print(f"  [{c[0]:3d}, {c[1]:3d}, {c[2]:3d}]  #{c[0]:02x}{c[1]:02x}{c[2]:02x}  {100 * n:4.1f}%")


def cmd_build(picks=None):
    FA = J("data/faction-armour.json"); F = J("data/factions.json")["factions"]
    for pick, P in FA["picks"].items():
        if picks and pick not in picks and P["set"] not in picks: continue
        for fid, fac in F.items():
            # the body paintings
            for outfit in ([] if os.environ.get("FT_PROPS_ONLY") else P["outfits"]):   # FT_PROPS_ONLY=1: only the props (a prop was re-baked)
                for body in ("male", "female"):
                    src = os.path.join(T, "models", body, outfit + ".webp")
                    im = np.asarray(Image.open(src).convert("RGB")).copy(); m = armour_mask(im.shape[0])
                    im[m] = recolour(im[m], P["anchors"], fac)
                    Image.fromarray(im).save(os.path.join(T, "models", body, f"{outfit}_{fid}.webp"), quality=90, method=6)
            # the props
            for pid in P["props"]:
                js, binc = glb_read(os.path.join(T, "models", "props", pid + ".glb"))
                for i, im_, pic in glb_images(js, binc):
                    mode = pic.mode; a = np.asarray(pic.convert("RGBA")).copy()
                    a[..., :3] = recolour(a[..., :3], P.get("propAnchors", {}).get(pid, P["anchors"]), fac)
                    buf = io.BytesIO(); Image.fromarray(a if "A" in mode else a[..., :3]).save(buf, "WEBP", quality=90, method=6)
                    js["bufferViews"][im_["bufferView"]]["_data"] = buf.getvalue(); im_["mimeType"] = "image/webp"
                glb_write(os.path.join(T, "models", "props", f"{pid}_{fid}.glb"), js, binc)
            print("RES faction", pick, P["set"], fid)


def tint_prop(src, dst, anchors, fac=None):
    """models/props/<src>.glb -> models/props/<dst>.glb with its texture recoloured (same mesh and nodes)."""
    js, binc = glb_read(os.path.join(T, "models", "props", src + ".glb"))
    for i, im_, pic in glb_images(js, binc):
        mode = pic.mode; a = np.asarray(pic.convert("RGBA")).copy()
        a[..., :3] = recolour(a[..., :3], anchors, fac or {"colors": {}})
        buf = io.BytesIO(); Image.fromarray(a if "A" in mode else a[..., :3]).save(buf, "WEBP", quality=90, method=6)
        js["bufferViews"][im_["bufferView"]]["_data"] = buf.getvalue(); im_["mimeType"] = "image/webp"
    glb_write(os.path.join(T, "models", "props", dst + ".glb"), js, binc)


def cmd_tints(ids=None):
    """data/prop-tints.json: recoloured copies of single props (F11: the Nightjar head in red / black)."""
    for dst, t in J("data/prop-tints.json").items():
        if dst.startswith("_") or (ids and dst not in ids): continue
        tint_prop(t["from"], dst, t["anchors"]); print("RES tint", dst)


def cmd_recolours(ids=None):
    """data/set-recolours.json (P1d): a set's body paintings -> models/<body>/<outfit>_<suffix>.webp (armour boxes only)
    and its props -> models/props/<prop>_<suffix>.glb. Always from the original files, so re-running is safe."""
    nofac = {"colors": {}}
    for sid, R in J("data/set-recolours.json").items():
        if sid.startswith("_") or (ids and sid not in ids): continue
        sfx = R["suffix"]
        for outfit in R["outfits"]:
            for body in ("male", "female"):
                im = np.asarray(Image.open(os.path.join(T, "models", body, outfit + ".webp")).convert("RGB")).copy(); m = armour_mask(im.shape[0])
                im[m] = recolour(im[m], R["anchors"], nofac)
                Image.fromarray(im).save(os.path.join(T, "models", body, f"{outfit}_{sfx}.webp"), quality=90, method=6)
        for pid in R["props"]:
            tint_prop(pid, f"{pid}_{sfx}", R.get("propAnchors", {}).get(pid, R["anchors"]), nofac)
        # the copies sit where their sources sit (same mesh): their rows in sockets.json, written as tb_prop.py writes it
        sp = os.path.join(T, "models", "props", "sockets.json"); S = json.load(open(sp))
        for body in ("male", "female"):
            for pid in R["props"]:
                if pid in S.get(body, {}): S[body][f"{pid}_{sfx}"] = S[body][pid]
        json.dump(S, open(sp, "w"), indent=1)
        print("RES recolour", sid, sfx)


def cmd_swatch():
    FA = J("data/faction-armour.json"); F = J("data/factions.json")["factions"]
    rows = []
    for pick, P in FA["picks"].items():
        for a in P["anchors"]:
            row = [a["rgb"]] + [target(a, f) or a["rgb"] for f in F.values()]
            rows.append(row)
    S = 28; im = Image.new("RGB", (S * (len(F) + 1), S * len(rows)), (30, 30, 30)); g = np.asarray(im).copy()
    for r, row in enumerate(rows):
        for c, col in enumerate(row): g[r * S:(r + 1) * S - 2, c * S:(c + 1) * S - 2] = np.array(col, float).round()
    Image.fromarray(g).save(os.path.join(T, "build", "faction_swatches.png")); print("RES build/faction_swatches.png")


if __name__ == "__main__":
    a = sys.argv[1:]
    if a[0] == "palette": cmd_palette(a[1], *(a[2:3]))
    elif a[0] == "build": cmd_build(a[1:] or None)
    elif a[0] == "swatch": cmd_swatch()
    elif a[0] == "tints": cmd_tints(a[1:] or None)
    elif a[0] == "recolours": cmd_recolours(a[1:] or None)
