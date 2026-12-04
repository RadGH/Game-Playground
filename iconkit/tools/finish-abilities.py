"""Icon Kit — finish the painted ability pictures (K7b, 2026-12-04).

Takes each library id's picked raw painting (iconkit/_raw/abilities/<id>[.<pick>].png, from tools/paint-abilities.mjs),
writes the 256 px picture the games show (layers/abilities/<id>.webp), runs the NO-UI-CHROME edge check on it and
stamps the result into data/abilities.json (rows: file, painted {model, seed, pick}, check {ring, where, sha1}).
tests/abilities.test.js checks every stamp is for the file on disk (sha1) and under the ring limit.

  <blender python> -I iconkit/tools/finish-abilities.py [--selftest] [--only id,id]

The edge check (owner: "I don't like icons with UI interfaces in them"): a frame, border, ring, medallion or bevel is a
band of ONE colour running all the way round the picture (square, at the edge) or round its centre (a circle) with a
sharp step to what is inside / outside it. A painted backdrop changes slowly (a vignette) and a subject covers only
part of any ring, so both score low. ring = the strongest step / (spread along the ring + 6), over every square band
in the outer 20% and every circle of radius 25-50% of the width. RING_LIMIT flags it.
"""
import sys, os, json, hashlib, math
from PIL import Image, ImageFilter

KIT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
RAW = os.path.join(KIT, '_raw', 'abilities')
OUT = os.path.join(KIT, 'layers', 'abilities')
RING_LIMIT = 3.0
N = 128


def _stats(px, pts):
    n = len(pts)
    m = [0.0, 0.0, 0.0]
    for (x, y) in pts:
        p = px[x, y]
        m[0] += p[0]; m[1] += p[1]; m[2] += p[2]
    m = [v / n for v in m]
    s = 0.0
    for (x, y) in pts:
        p = px[x, y]
        s += math.sqrt((p[0] - m[0]) ** 2 + (p[1] - m[1]) ** 2 + (p[2] - m[2]) ** 2)
    return m, s / n


def _dist(a, b):
    return math.sqrt(sum((a[i] - b[i]) ** 2 for i in range(3)))


def square_band(d):
    pts = []
    for i in range(d, N - d):
        pts += [(i, d), (i, N - 1 - d), (d, i), (N - 1 - d, i)]
    return pts


def circle_band(r):
    c = (N - 1) / 2
    k = max(90, int(2 * math.pi * r))
    return [(min(N - 1, max(0, int(round(c + r * math.cos(2 * math.pi * a / k))))), min(N - 1, max(0, int(round(c + r * math.sin(2 * math.pi * a / k)))))) for a in range(k)]


def edge_ring(img):
    """-> (score, where): how much the picture looks like it has a frame / ring / border round it."""
    im = img.convert('RGB').resize((N, N), Image.LANCZOS)
    px = im.load()
    best = (0.0, '')
    # square bands from the edge inward (outer 20%)
    sq = [_stats(px, square_band(d)) for d in range(0, 28)]
    for d in range(0, 24):
        m, s = sq[d]
        inner = _dist(m, sq[d + 3][0])
        outer = _dist(m, sq[d - 3][0]) if d >= 3 else None
        sc = min(inner, outer) / (s + 6) if d >= 3 else 0.0   # a thin line d px in
        # a band from the very edge to d px in (a plate, a bevel, a thick border): one colour all the way, then a step
        if _dist(sq[0][0], m) < 24:
            spread = max(sq[k][1] for k in range(0, d + 1))
            sc = max(sc, inner / (spread + 6))
        if sc > best[0]: best = (sc, f'square band {d}px of {N}')
    # circles round the centre (a medallion / ring frame)
    cs = {r: _stats(px, circle_band(r)) for r in range(28, 66)}
    for r in range(31, 63):
        m, s = cs[r]
        sc = min(_dist(m, cs[r - 3][0]), _dist(m, cs[r + 3][0])) / (s + 6)
        # a disc's edge: one colour outside and inside, a step between
        step = _dist(cs[r - 2][0], cs[r + 2][0]) / (max(cs[r - 2][1], cs[r + 2][1]) + 6)
        sc = max(sc, step * 0.8)
        if sc > best[0]: best = (sc, f'circle radius {r}px of {N}')
    return round(best[0], 2), best[1]


def selftest():
    """Synthetic pictures: a framed one must score over the limit, a soft vignette under it."""
    from PIL import ImageDraw
    def painting():
        im = Image.new('RGB', (512, 512))
        d = ImageDraw.Draw(im)
        for r in range(362, 0, -4):   # a radial vignette
            v = int(30 + 90 * (1 - r / 362))
            d.ellipse([256 - r, 256 - r, 256 + r, 256 + r], fill=(v, v // 2, v // 3))
        d.polygon([(256, 90), (330, 300), (256, 420), (180, 300)], fill=(250, 200, 80))   # a subject
        return im.filter(ImageFilter.GaussianBlur(3))
    base = painting()
    framed_sq = base.copy(); ImageDraw.Draw(framed_sq).rectangle([10, 10, 501, 501], outline=(200, 170, 90), width=14)
    framed_c = base.copy(); ImageDraw.Draw(framed_c).ellipse([40, 40, 472, 472], outline=(210, 180, 100), width=16)
    plate = Image.new('RGB', (512, 512), (90, 90, 95)); ImageDraw.Draw(plate).rectangle([28, 28, 483, 483], fill=(40, 30, 25)); plate.paste(base.crop((28, 28, 484, 484)), (28, 28))
    m2 =Image.new('L', (512, 512), 0); ImageDraw.Draw(m2).ellipse([56, 56, 456, 456], fill=255); medal = Image.composite(base, Image.new('RGB', (512, 512), (20, 20, 22)), m2)
    res = {k: edge_ring(v) for k, v in [('plain', base), ('square frame', framed_sq), ('circle ring', framed_c), ('stone plate', plate), ('medallion', medal)]}
    ok = res['plain'][0] < RING_LIMIT and all(res[k][0] >= RING_LIMIT for k in res if k != 'plain')
    for k, v in res.items(): print(f'  selftest {k}: {v[0]} ({v[1]})')
    if not ok: raise SystemExit('edge check selftest FAILED')
    print('  selftest ok')


def sha1(p):
    return hashlib.sha1(open(p, 'rb').read()).hexdigest()


def main():
    selftest()
    if '--selftest' in sys.argv: return
    only = None
    if '--only' in sys.argv: only = set(sys.argv[sys.argv.index('--only') + 1].split(','))
    lib_p = os.path.join(KIT, 'data', 'abilities.json')
    lib = json.load(open(lib_p, encoding='utf-8'))
    prompts = json.load(open(os.path.join(KIT, 'data', 'ability-prompts.json'), encoding='utf-8'))
    picks = prompts.get('picks', {})
    os.makedirs(OUT, exist_ok=True)
    flagged = []
    for row in lib['icons']:
        i = row['id']
        if only and i not in only: continue
        pick = picks.get(i)
        src = os.path.join(RAW, f'{i}.{pick}.png' if pick else f'{i}.png')
        if not os.path.exists(src):
            print('  no painting yet:', i); continue
        meta_p = src[:-4] + '.json'
        meta = json.load(open(meta_p, encoding='utf-8')) if os.path.exists(meta_p) else {}
        im = Image.open(src).convert('RGB')
        small = im.resize((256, 256), Image.LANCZOS).filter(ImageFilter.UnsharpMask(radius=1.2, percent=60, threshold=2))
        out = os.path.join(OUT, f'{i}.webp')
        small.save(out, 'WEBP', quality=84, method=6)
        ring, where = edge_ring(small)
        row['file'] = f'layers/abilities/{i}.webp'
        row['painted'] = {'model': meta.get('model'), 'seed': meta.get('seed'), 'pick': pick}
        row['check'] = {'ring': ring, 'where': where, 'sha1': sha1(out)}
        if ring >= RING_LIMIT: flagged.append((i, ring, where))
    lib['_doc'] = ("Icon Kit ability library (painted round K7b, 2026-12-04): one PAINTED picture per ability CONCEPT, named "
                   "generically (fire bolt, frost nova, bone spear) so any game can use it. Painted by a cheap fal.ai image "
                   "model (tools/paint-abilities.mjs, prompts in data/ability-prompts.json, rules in docs/icon-style.md): one "
                   "bold subject on a soft painted backdrop that fills the square, NO frame / ring / plate / badge. "
                   "tools/finish-abilities.py writes layers/abilities/<id>.webp (256 px) and stamps `check` (the no-ring edge "
                   "check, limit %.1f). A game maps its own ability ids onto these in data/ability-maps/<game>.json and asks "
                   "kit.iconFor(row, cls, { game }) or kit.abilityPicture(game, id). Rows are rewritten by the finisher." % RING_LIMIT)
    lib['ringLimit'] = RING_LIMIT
    with open(lib_p, 'w', encoding='utf-8', newline='\n') as f:
        f.write(json.dumps(lib, indent=1, ensure_ascii=False) + '\n')
    print(f'finished {sum(1 for r in lib["icons"] if r["file"].endswith(".webp"))} of {len(lib["icons"])}; flagged {len(flagged)}')
    for f in flagged: print('  RING', f)


if __name__ == '__main__':
    main()
