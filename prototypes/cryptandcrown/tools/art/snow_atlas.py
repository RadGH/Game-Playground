"""Paints the one texture of act 3, assets/models/snow-atlas.png (2048 x 2048, alpha = glow), and snow-layout.json.

Run:  python -B tools/art/snow_atlas.py [preview.png]
Painting tools come from world_atlas.py and fen_atlas.py. Tiles that play the same part as in acts 1 and 2 keep the same NAME (crypt = the wall strip of the kit, flag_a, wood, door ...),
so the builders of those acts work here too. Where act 1 grows moss, act 3 has snow and hoarfrost (W.MOSS below).
"""
import json, math, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); sys.dont_write_bytecode = True
import world_atlas as W
import fen_atlas as F
from world_atlas import A, N, K, SIZE, CELL, XX, YY, EDGE, P, blur, soft, mix, relief, paintly, mossy, mask, cracks, tiled, masonry, wood, rooftiles, f2, slab, rock, woodcell, metal, cloth, strokes, bark, carved, doorcell, window, hexc, fbm, ramp, grid, star, pic, crown
OUT = os.path.normpath(os.path.join(HERE, '../../assets/models/snow-atlas.png')); LAYOUT = os.path.join(HERE, 'snow-layout.json')

STONE = ['#1b222d', '#36414f', '#566474', '#8090a0', '#b4c1cd']; HALLST = ['#171c26', '#2c3542', '#465261', '#6a7886', '#98a5b0']; CAST = ['#2a323e', '#4a5664', '#6d7a88', '#96a3ae', '#c6d0d8']
TIMBER = ['#120d0b', '#271c16', '#40301f', '#5f4831', '#876a48']; GREY = ['#26272b', '#45474c', '#686a6e', '#8f9193', '#bcc0c2']; IRON = ['#11151b', '#232a33', '#3b4550', '#616d79', '#98a4af']
BRONZE = ['#2a1f10', '#54401e', '#866832', '#b99650', '#ecd190']; GOLD = ['#3a2410', '#6e4c1c', '#a87a30', '#d6ae58', '#f6e2a2']
SNOW = ['#7f9dc4', '#a9c1dc', '#cddcec', '#e8f0f8', '#ffffff']; SHADE = ['#456390', '#6785b0', '#8eaacb', '#b4cae1', '#dae7f3']
ICE = ['#1b3a50', '#33607c', '#5b8ca6', '#93b9cb', '#dcedf3']; DEEP = ['#08131f', '#102334', '#1e3c52', '#375f78', '#7ba3b6']; PALEICE = ['#5d8fb0', '#8ab7cf', '#b6d7e4', '#dbeff4', '#ffffff']
RED = ['#22070a', '#46101a', '#701c20', '#9a3430', '#c46450']; BLUE = ['#10192a', '#1f304a', '#365070', '#5b7c9c', '#98b6cc']
W.MOSS[:] = ['#6f8fb8', '#9db8d6', '#c6d8ea', '#e6eff8', '#ffffff']; W.WOOD[:] = TIMBER; W.IRON[:] = IRON; W.STONE[:] = STONE; F.GREY[:] = GREY
FROST = ('#7f9cc0', '#b9cee2', '#eef5fb'); SEED = dict(crypt=3, field=17, ashlar=23)

# ---------------------------------------------------------------- strips
def s_crypt(w, h): return masonry(w, h, 8, 6, 3, HALLST, wmin=.24, wmax=.40, straddle=(.08, .14), gap=2.8, bev=7, tall=10, rough=6, vary=.6, crack=.7, joint='#0c0f15')
def s_field(w, h): return masonry(w, h, 4, 6, 17, ['#252b36', '#424d5b', '#667382', '#919daa', '#c3cdd6'], wmin=.15, wmax=.28, straddle=(.05, .09), tall=11, bev=10, rough=8, vary=.75, moss=.20, mosscol=FROST, rowh=(.27, .21, .28, .24), joint='#121720')
def s_ashlar(w, h): return masonry(w, h, 3, 6, 23, CAST, wmin=.34, wmax=.52, straddle=(.12, .2), tall=9, bev=8, rough=6, vary=.55, moss=.10, mosscol=FROST, joint='#171c25')
def s_planks(w, h): return W.s_planks(w, h, 4, 12, TIMBER)
def s_logs(w, h):
    """A wall of round logs, four to the metre, with pale clay and frost in the joints."""
    X, Y = grid(w, h); n = 4; q = (Y * n) % 1; k = np.minimum((Y * n).astype(int), n - 1); r = np.sqrt(np.clip(1 - ((q - .5) / .47) ** 2, 0, 1)); g = fbm(w, h, 30, n * 7, 72, 4); fr = fbm(w, h, 110, n * 3, 74, 2); tone = np.random.default_rng(4).uniform(-.10, .10, n)[k]; cr = cracks(w, h, 26, n * 2, 73, .02, .45) * (np.abs(q - .5) < .33)
    img = relief(r * 30 + g * 9 + fr * 3 - cr * 9, .16 + .42 * r + tone + (g - .5) * .5 - cr * .25, ['#171110', '#33261e', '#54402f', '#7b6249', '#aa9071'], .36, 9, .6); img = mix(img, relief(g * 6, .3 + .5 * g, ['#3b4048', '#6c747d', '#a3abb2'], .4, 5, .4), soft(np.abs(q - .5), .455, .485)); return mix(img, mossy(np.ones((h, w)), 75, w, h, 120, 12), soft(1 - q, .80, .96) * soft(fbm(w, h, 40, n, 76, 3), .46, .66) * .7)
def s_boardup(w, h):
    """Upright boards with a cover strip over every joint: the walls of the hall and the upper floors of the town."""
    X, Y = grid(w, h); n = 50; u = X * n; i = np.minimum(u.astype(int), n - 1); q = u % 1; r = np.random.default_rng(41); tone = r.uniform(-.14, .14, n)[i]; g = fbm(w, h, n * 5, 5, 42, 4); big = fbm(w, h, 18, 3, 43, 3); slat = soft(.5 - np.abs(q - .5), .13, .10); e = np.abs(.5 - np.abs(q - .5) - .115) * w / n
    hh = slat * 11 + g * 8 + big * 3; img = relief(hh, .40 + tone * (1 - slat) + .10 * slat + (g - .5) * .55 + (big - .5) * .25, TIMBER, .36, 7, .6); img = mix(img, '#0a0706', np.clip(1 - e / 2.6, 0, 1) * .8); return img * (1 - .18 * soft(Y, .8, 1))[..., None]
def s_slate(w, h): return rooftiles(w, h, 4, 44, 51, ['#191e27', '#2e3643', '#4a5463', '#727d8b', '#a7b1bb'], '#0b0e15', .10, moss=.22, chip=.35)
def s_shingle(w, h): return rooftiles(w, h, 4, 50, 52, ['#1d1716', '#382c28', '#57473e', '#7d6a5b', '#ab9885'], '#0e0b0b', .12, True, moss=.20, chip=.4)
def s_plaster(w, h):
    """Lime plaster gone grey, cracked by frost, with a cold blue stain creeping up from below."""
    X, Y = grid(w, h); n = fbm(w, h, 16, 3, 21, 4); s = fbm(w, h, 200, 20, 22, 2); cr = cracks(w, h, 30, 5, 40, .012, .5); img = relief(n * 14 + s * 1.5 - cr * 6, .36 + .5 * n + .05 * s - .12 * soft(Y, .7, 1), ['#6b665f', '#948d80', '#b9b1a0', '#d8d0bd', '#efe9d9'], .4, 6, .5); img = mix(img, '#4e5258', cr * .6); return mix(img, img * .66 + hexc('#7b93b4') * .32, soft(fbm(w, h, 12, 2, 49, 4) + .25 * (Y - .5), .50, .76) * .8)
def s_beam(w, h): hh, t = wood(w, h, 61, None, 16, 8); X, Y = grid(w, h); e = np.minimum(Y, 1 - Y) * h; return relief(hh * 1.1 + 9 * soft(e, 0, 9), t - .03 - cracks(w, h, 14, 2, 62, .02, .4) * .4, ['#140e0c', '#2a1d17', '#433122', '#624b34', '#8c7050'], .36, 6, .5)
def s_frieze(w, h):
    """A band of carved dark wood: two ribbons that twist round each other, dull gold on the high parts, between two gold lines."""
    X, Y = grid(w, h); n = 24; a = np.sin(X * n * np.pi) * .24; rib = lambda s: np.exp(-(((Y - .5 - s * a) * (1 / np.sqrt(1 + (a * 0 + np.cos(X * n * np.pi) * .24 * n * np.pi * h / w) ** 2))) / .070) ** 4); over = np.sign(np.sin(X * n * np.pi + np.pi / 2) * np.sin(X * n * np.pi / 2 + .01) + 1e-9); r1, r2 = rib(1), rib(-1); g = tiled(w, h, 6, 9, 3, 71, 4); hi = np.maximum(r1 * (1 + .25 * over), r2 * (1 - .25 * over)); eye = np.exp(-((((X * n) % 1 - .5) * w / n) ** 2 + ((Y - .5) * h) ** 2) / (h * .085) ** 2)
    ln = np.maximum(np.exp(-((Y - .08) / .045) ** 4), np.exp(-((Y - .92) / .045) ** 4)); base = relief(hi * 12 + eye * 9 + ln * 9 + g * 6, .18 + .25 * g + .15 * hi, TIMBER, .42, 6, .7); go = relief(hi * 12 + eye * 9 + ln * 9 + g * 7, .30 + .35 * hi + .3 * (g - .5) + .2 * ln, GOLD, .42, 5, .6); return mix(base, go, np.clip(soft(hi, .55, .9) * .85 + eye + ln * .9, 0, 1) * (.55 + .45 * soft(g, .35, .55)))
def s_coping(w, h): X, Y = grid(w, h); g = tiled(w, h, 6, 8, 3, 81, 4); x = (X * 12 + .5) % 1; e = np.minimum(np.minimum(x, 1 - x) * w / 12, np.minimum(Y, 1 - Y) * h); return mix(relief(11 * soft(e, 0, 10) + g * 9, .3 + .5 * g, CAST, .36, 6, .6), '#14181f', np.clip(1 - e / 2.5, 0, 1) * .8)
def s_iron(w, h): X, Y = grid(w, h); g = fbm(w, h, 60, 4, 91, 3); img = relief(10 * soft(np.minimum(Y, 1 - Y) * h, 0, 8) + g * 4, .3 + .45 * g + .1 * (.5 - Y), IRON, .4, 5, .6); return mix(img, '#5b4034', soft(fbm(w, h, 50, 3, 93, 3), .62, .74) * .5)
def s_lead(w, h): X, Y = grid(w, h); n = 20; q = (X * n) % 1; seam = np.exp(-((np.minimum(q, 1 - q)) * w / n / 7) ** 2); g = fbm(w, h, 30, 3, 85, 4); lap = np.exp(-((Y - .96) * h / 5) ** 2); img = relief(seam * 16 + lap * 8 + g * 8, .24 + .5 * g + .2 * seam, ['#1a2029', '#313b48', '#4e5b6a', '#77858f', '#aebac2'], .38, 6, .6); m = soft(fbm(w, h, 24, 2, 88, 4), .56, .72); return mix(img, mossy(m, 89, w, h, 60, 4), m * .7)
def s_snowroof(w, h):
    """Deep snow on a slope: long soft ripples laid by the wind, a blue shadow under every lip."""
    X, Y = grid(w, h); a = fbm(w, h, 14, 4, 101, 4); b = fbm(w, h, 60, 9, 102, 3); c = fbm(w, h, 220, 24, 103, 2); rip = np.sin((Y * 5 + a * 2.6) * 2 * np.pi) * soft(fbm(w, h, 10, 2, 104, 3), .4, .7); return F.calm(relief(a * 26 + b * 5 + rip * 2.2 + c * .8, .60 + (a - .5) * .45 + (b - .5) * .12 + rip * .05 + (.5 - Y) * .16, SNOW, .22, 11, .4), .85)
STRIPS = [('crypt', 208, 12.0, 1.6, s_crypt), ('field', 112, 12.0, 1.0, s_field), ('ashlar', 128, 12.0, 1.2, s_ashlar), ('planks', 96, 10.0, 1.0, s_planks), ('clap', 104, 10.0, 1.0, s_logs), ('boardup', 136, 10.0, 1.6, s_boardup), ('slate', 112, 10.0, 1.0, s_slate), ('shingle', 104, 10.0, 1.0, s_shingle),
          ('plaster', 104, 12.0, 1.2, s_plaster), ('beam', 40, 8.0, .25, s_beam), ('frieze', 56, 12.0, .33, s_frieze), ('coping', 40, 12.0, .22, s_coping), ('ironbar', 24, 6.0, .1, s_iron), ('copper', 64, 10.0, 1.0, s_lead), ('snowroof', 80, 10.0, 1.0, s_snowroof)]
MODULE = ('crypt', 'field', 'ashlar', 'frieze', 'coping', 'plaster')
def paint_strip(name, fn, w, h): img = paintly(fn(w, h), 2); return img, W.BLOCKS.get(SEED.get(name))

# ---------------------------------------------------------------- cells
def snowcell(cols, seed, lump=3): a, b, c = f2(lump, lump, seed, 2), f2(8, 8, seed + 1, 2), f2(40, 40, seed + 2, 2); return relief(a * 15 + b * 5 + c * 1.1, .60 + (a - .5) * .26 + (b - .5) * .12, cols, .20, 12, .35)
def icecell(cols, seed, cr=.5, tone=.40, white=0.):
    """Ice with depth: clouds inside, white cracks that fork, a few bubbles."""
    g, k = f2(3, 3, seed, 4), f2(8, 8, seed + 1, 3); a, b = cracks(N, N, 3, 3, seed + 2, .012, 1 - cr), cracks(N, N, 7, 7, seed + 3, .007, 1 - cr * .6); img = relief(g * 20 + k * 5 - a * 5, tone + (g - .5) * .7 + (k - .5) * .25, cols, .34, 9, .55); img = mix(img, cols[4], np.clip(a * .85 + b * .45, 0, 1)); return mix(img, '#ffffff', soft(f2(4, 4, seed + 5, 4), .60, .78) * white)
def needles(seed, snow):
    """Pine boughs, tips at the bottom; with `snow` the upper part carries a load of it."""
    img = strokes(['#07161a', '#112b2e', '#21443f', '#3c6458', '#7fa093'], seed, 2000, (34, 80), (3, 7), 16)
    if snow: m = soft(1 - YY + (f2(9, 3, seed + 1, 3) - .5) * 1.1, .26, .42); edge = soft(m, .02, .5) * (1 - soft(m, .5, .98)); img = mix(img, snowcell(SNOW, seed + 2, 4), m); img = mix(img, '#5f80ad', edge * .55)
    return img
def icicle(): g = f2(14, 2, 301, 3); t = .25 + .55 * (1 - YY) + (g - .5) * .5; return relief(g * 14, t, ['#2f6f92', '#5fa3c0', '#a3d3e2', '#dff3f8', '#ffffff'], .4, 6, .6)
def fur(cols, seed): return strokes(cols, seed, 2200, (18, 44), (2, 5), 9, .25)
def frozen(kind):
    """A dead soldier seen through a metre of ice, lying on his back: 256 x 512 px, cut into two cells. Blue, unsharp, with cracks and frost over him."""
    H = 2 * N; im = Image.new('RGB', (N, H)); X, Y = np.meshgrid((np.arange(N) + .5) / N, (np.arange(H) + .5) / N); g = fbm(N, H, 3, 6, 310 + kind, 4); base = ramp(.30 + (g - .5) * .6, DEEP); im = pic(base); d = ImageDraw.Draw(im); Q = lambda *q: [(x * N, y * N) for x, y in q]; r = np.random.default_rng(kind)
    cloak, steel, lit, skin_, cloth_, dark = (34, 62, 92), (104, 138, 156), (164, 196, 206), (150, 182, 178), (62, 96, 124), (12, 28, 42); el = lambda x, y, a, b, c: d.ellipse([(x - a) * N, (y - b) * N, (x + a) * N, (y + b) * N], fill=c); ln = lambda q, c, w: (d.line(Q(*q), fill=c, width=int(w * N), joint='curve'), [el(x, y, w / 2, w / 2, c) for x, y in q])
    d.polygon(Q((.20, .46), (.80, .46), (.92, 1.1), (.86, 1.62), (.62, 1.50), (.46, 1.66), (.18, 1.52), (.10, 1.05)), fill=cloak)                                   # cloak spread out
    for s, a, b in ((-1, .03, 1.90), (1, .06, 1.84)): ln([(.5 + s * .10, 1.06), (.5 + s * (.13 + a), 1.45), (.5 + s * (.15 + a), b - .06)], cloth_, .125); ln([(.5 + s * (.13 + a), 1.50), (.5 + s * (.15 + a), b - .08)], steel, .10); el(.5 + s * (.16 + a), b - .02, .055, .09, dark); el(.5 + s * (.13 + a), 1.45, .06, .06, lit)
    d.polygon(Q((.27, .50), (.73, .50), (.68, .86), (.76, 1.26), (.56, 1.20), (.50, 1.30), (.42, 1.20), (.25, 1.26), (.32, .86)), fill=cloth_); d.polygon(Q((.31, .50), (.69, .50), (.65, .84), (.35, .84)), fill=steel); d.rectangle([.32 * N, .84 * N, .68 * N, .89 * N], fill=dark); d.polygon(Q((.40, .55), (.60, .55), (.56, .74), (.50, .80), (.44, .74)), fill=lit)
    if kind == 0:                                                  # hands folded on a sword
        d.polygon(Q((.465, .74), (.535, .74), (.525, 1.52), (.50, 1.60), (.475, 1.52)), fill=lit); d.rectangle([.36 * N, .70 * N, .64 * N, .745 * N], fill=steel); [ln([(.5 + s * .24, .56), (.5 + s * .30, .78), (.5 + s * .05, .68)], steel, .10) for s in (-1, 1)]; [el(.5 + s * .045, .67, .055, .045, skin_) for s in (-1, 1)]
    if kind == 1:                                                  # a hand flat against the ice, the other on a round shield
        ln([(.74, .56), (.86, .40), (.80, .20)], steel, .10); [ln([(.80, .18), (.80 + a, .06 + abs(a) * .5)], skin_, .030) for a in (-.07, -.025, .02, .065)]; el(.80, .17, .060, .055, skin_); ln([(.26, .56), (.17, .80), (.25, .98)], steel, .10); el(.24, 1.04, .22, .22, dark); el(.24, 1.04, .195, .195, cloth_); el(.24, 1.04, .06, .06, lit); d.line(Q((.24, .85), (.24, 1.23)), fill=steel, width=9); d.line(Q((.05, 1.04), (.43, 1.04)), fill=steel, width=9)
    if kind == 2:                                                  # a spear across him, one arm thrown up
        ln([(.26, .56), (.12, .42), (.14, .18)], steel, .10); el(.14, .15, .055, .06, skin_); ln([(.74, .56), (.84, .80), (.66, .96)], steel, .10); d.line(Q((.96, .46), (.22, 1.66)), fill=(112, 120, 116), width=13); d.polygon(Q((.98, .40), (.88, .52), (1.04, .30), (1.02, .56)), fill=lit); el(.68, .93, .055, .05, skin_)
    [el(.5 + s * .215, .56, .085, .07, steel) for s in (-1, 1)]; el(.5, .30, .135, .165, dark); el(.5, .33, .092, .125, skin_); [el(.5 + s * .038, .325, .020, .013, dark) for s in (-1, 1)]; el(.5, .415, .030 if kind != 1 else .022, .008 if kind != 1 else .024, dark)
    d.polygon(Q((.355, .30), (.37, .17), (.44, .10), (.56, .10), (.63, .17), (.645, .30), (.56, .265), (.52, .27), (.515, .36), (.485, .36), (.48, .27), (.44, .265)), fill=steel); d.line(Q((.5, .10), (.5, .26)), fill=lit, width=9)
    if kind == 2: d.polygon(Q((.42, .40), (.58, .40), (.55, .60), (.50, .68), (.45, .60)), fill=(150, 172, 180))
    img = np.array(im.filter(ImageFilter.GaussianBlur(3.2)), float); lum = img.mean(-1); img = img + relief(lum * .22, np.full(lum.shape, .5), ['#808080', '#808080'], .5, 5, .8, False) - hexc('#808080'); img = img * .56 + base * .52; dd = np.minimum(np.minimum(X, 1 - X), np.minimum(Y, 2 - Y)); c1, c2 = cracks(N, H, 3, 6, 320 + kind, .010, .45), cracks(N, H, 7, 14, 330 + kind, .006, .5); img = mix(img, '#cfeaf2', np.clip(c1 * .8 + c2 * .3, 0, 1)); fr = soft(fbm(N, H, 4, 8, 340 + kind, 4) + .55 * (1 - soft(dd, 0, .30)), .80, 1.10); return mix(img, ramp(.36 + .4 * fbm(N, H, 9, 18, 350 + kind, 3), ICE), fr * .85)
def banner(part, cols=RED):
    """The king's banner, 1 x 2 m in two cells: a split crown over a sword in dull gold on deep red."""
    def f(d):
        d.rectangle([.05 * N, 0, .085 * N, N], fill=255); d.rectangle([.915 * N, 0, .95 * N, N], fill=255)
        if part == 0: d.rectangle([0, .03 * N, N, .07 * N], fill=255); crown(d, .5, .56, .56); d.polygon(P((.47, .20), (.53, .36), (.47, .52), (.53, .70), (.48, .88), (.515, .88), (.565, .70), (.505, .52), (.565, .36), (.505, .20)), fill=0)
        else: d.polygon(P((.455, .12), (.545, .12), (.535, .78), (.5, .92), (.465, .78)), fill=255); d.rectangle([.30 * N, .07 * N, .70 * N, .13 * N], fill=255); d.rectangle([.475 * N, -4, .525 * N, .08 * N], fill=255); [star(d, x, .46, .085, 4, .45) for x in (.25, .75)]
    m = mask(f, 1); w = f2(60, 60, 4, 2); fo = np.cos(XX * 2 * np.pi * 3) * .5 + (f2(4, 2, 6) - .5); worn = soft(f2(3, 4, 5 + part, 4), .56, .74); base = relief(fo * 9 + w * 4, .44 + fo * .17 + (w - .5) * .25, cols, .4, 7, .5); g = relief(fo * 9 + w * 4 + m * 4, .46 + fo * .18 + (w - .5) * .35, GOLD, .4, 5, .5); img = mix(base, g, m * (1 - .75 * worn)); return mix(img, img * .55 + hexc('#3b3a46') * .25, worn * .5)
def shield(cols, kind):
    """A round shield from the front: boards, iron rim and boss, a painted sign."""
    b = woodcell(360 + kind, cols, 5); r = np.hypot(XX - .5, YY - .5)
    def f(d):
        if kind == 0: crown(d, .5, .5, .62)
        else: [d.polygon(P((.5, .5), (.5 + .46 * math.cos(a - .22), .5 + .46 * math.sin(a - .22)), (.5 + .46 * math.cos(a + .22), .5 + .46 * math.sin(a + .22))), fill=255) for a in np.arange(4) * math.pi / 2 + math.pi / 4]
    m = mask(f, 1); img = mix(b, relief(f2(9, 9, 3) * 6, .45 + .5 * (f2(5, 5, 4) - .5), GOLD if kind == 0 else ['#77746a', '#a5a193', '#cfcaba', '#f0ecde'], .4, 6, .6), m * (1 - .6 * soft(f2(5, 5, 9, 4), .5, .7)) * .92); ir = metal(361, IRON); hh = np.exp(-(r / .10) ** 4); img = mix(img, relief(hh * 22, .35 + .35 * hh, IRON, .5, 5, .6, False), soft(.13 - r, 0, .01)); img = mix(img, ir, soft(r, .425, .435)); return img * (1 - .35 * soft(np.abs(r - .415), .015, 0))[..., None]
def bluewindow():
    """The hall's window: old leaded glass with the blue of the snow outside behind it."""
    im, a = window(True, 6, True); t = np.clip(im.mean(-1) / 255, 0, 1); gl = ramp(1.12 - 1.1 * np.hypot((XX - .5) * .8, YY - .40) + .25 * (f2(5, 5, 8) - .5), ['#1d3c66', '#3a6a9c', '#77a8cc', '#bcdcec', '#f2fbff']); b = soft(a, 60, 200); return mix(metal(362, IRON), gl, b), b * 120
def sign_inn():
    b = woodcell(83, ['#1c1512', '#33261f', '#4e3b2e', '#6f5743', '#97795e'], 3, edge=10); fl = mask(lambda d: (d.polygon(P((.5, .12), (.66, .36), (.62, .46), (.70, .40), (.74, .58), (.62, .72), (.38, .72), (.26, .58), (.34, .36), (.42, .46)), fill=255)), 1); lg = mask(lambda d: (d.line(P((.20, .88), (.80, .72)), fill=255, width=26), d.line(P((.20, .72), (.80, .88)), fill=255, width=26)), 1); img = mix(b, relief(blur(lg, 3) * 14, .55 + .3 * (f2(5, 5, 3) - .5), ['#6d4a2c', '#a87a4c', '#dbb27c', '#f6dcae'], .4, 6, .6, False), lg); return mix(img, ramp(.15 + .9 * YY + .2 * (f2(5, 5, 4) - .5), ['#ffe9a0', '#ffc04e', '#ee7c24', '#b83a14']), fl)
def furface(): return fur(['#3b3530', '#6d655c', '#a1988c', '#cfc8bc', '#f4f0e8'], 371)
def timbercrown(): m = mask(W.d_crown, .8); return mix(woodcell(151, TIMBER, 4, edge=8), relief(mask(W.d_crown, 3) * 16 + f2(9, 9, 3) * 5, .45 + .3 * f2(5, 5, 3), GOLD, .4, 6, .6, False), m * (.55 + .45 * soft(f2(6, 6, 372), .35, .5)))
def gilt(fn, seed):
    """A carved panel of dark wood with worn gold on the high parts."""
    b = carved(fn, seed, TIMBER, tall=17); m = mask(fn, 1.5); return mix(b, relief(mask(fn, 3) * 15 + f2(9, 9, seed) * 6, .34 + .4 * f2(6, 6, seed + 1), GOLD, .42, 6, .6, False), m * .8 * (.5 + .5 * soft(f2(5, 5, seed + 2), .36, .52)))
def d_beast(d):
    """Three ribbons in a plait, running up a post."""
    T = np.linspace(0, 1, 90); [d.line([((.5 + .30 * math.sin(2 * math.pi * (t * 2 + k / 3))) * N, t * N) for t in T], fill=(255, 205, 160)[k], width=(30, 26, 22)[k], joint='curve') for k in range(3)]; return
def cells():
    c = {}
    def Q(n, v, r=2): im, a = v if isinstance(v, tuple) else (v, np.zeros((N, N))); c[n] = (paintly(im, r), a)
    # stone
    for i, k in enumerate('abcd'): Q('flag_' + k, slab(300 + i * 20, HALLST, crack=(.5, 1, .2, .8)[i], tone=(.05, -.04, .10, .02)[i]), 3)
    Q('flag_worn', slab(395, ['#222832', '#404b58', '#64717d', '#8d99a2', '#bac4ca'], crack=.9, worn=1.9), 3); Q('flag_crack', slab(400, HALLST, crack=1.4, worn=1.6, tone=-.02), 3); Q('cstone', slab(430, CAST, edge=3, crack=.5, tone=.0), 3); Q('wallfill', relief(f2(7, 7, 420, 3) * 24 + f2(24, 24, 421, 2) * 8, .12 + .45 * f2(7, 7, 420, 3) + .2 * f2(24, 24, 421, 2), ['#0b0e14', '#181d26', '#2b323d', '#454e59'], .3, 8, .6), 3)
    Q('rock', rock(220, STONE), 3); m = soft(f2(3, 3, 223, 4) + .45 * (.5 - YY), .46, .58); Q('snowrock', mix(rock(222, STONE), snowcell(SNOW, 224, 4), m), 3); Q('gstone', slab(256, ['#252b35', '#434d59', '#697581', '#939fa8', '#c2ccd2'], edge=3, moss=.34), 3); Q('pale', rock(225, ['#5b6470', '#7f8994', '#a2acb5', '#c5cdd3', '#e6ebee']), 3); Q('strata', W.strata(260, ['#161c27', '#2e3846', '#4b5869', '#74828f', '#adb9c3']), 3)
    Q('crownstone', carved(W.d_crown, 236, CAST)); Q('knot', gilt(W.d_knot, 234)); Q('beast', gilt(d_beast, 238)); Q('arches', carved(W.d_arches, 232, CAST)); Q('brick', masonry(N, N, 6, 1, 33, ['#241e20', '#40322f', '#614a42', '#84685b', '#ab8f7f'], .24, .34, (.1, .16), 2.5, 5, 7, 4, crack=0))
    Q('bone', relief(f2(4, 4, 190, 4) * 16 + f2(24, 24, 191, 2) * 4, .5 + .5 * (f2(4, 4, 190, 4) - .5) + .2 * (.5 - YY), ['#4d5054', '#807f7a', '#b0aca0', '#d8d3c4', '#f5f1e4'], .36, 8, .6), 3); Q('skull', W.skullcell())
    Q('runes', W.runes(False)); Q('runes_on', W.runes(True))
    # snow and ice
    Q('snow', snowcell(SNOW, 380), 3); Q('snowblue', snowcell(SHADE, 384), 3); Q('ice', icecell(ICE, 388, .55, .46)); Q('icewhite', icecell(PALEICE, 394, .4, .5, .5)); Q('icedeep', icecell(DEEP, 400, .40, .36)); Q('icicle', icicle()); m = soft(f2(6, 6, 406, 4), .40, .62); Q('frost', mix(icecell(ICE, 408, .5, .5), snowcell(SNOW, 410, 6), m))
    for k in range(3): im = frozen(k); Q(f'frozen_{k + 1}a', im[:N]); Q(f'frozen_{k + 1}b', im[N:])
    m = soft(f2(4, 4, 412, 4), .42, .58); Q('dirtsnow', mix(snowcell(['#6c7684', '#929ba6', '#b6bdc4', '#d5d9dc', '#eef0f0'], 413), F.mudcell(['#1f1d1d', '#373331', '#544e49', '#77706a', '#9c958d'], 414), m * .75), 3); Q('mud', F.mudcell(['#17161a', '#2b292c', '#454144', '#645e5f', '#8a8483'], 415), 3)
    # wood
    Q('wood', woodcell(180, TIMBER), 3); q = woodcell(181, GREY); Q('woodgrey', F.calm(np.asarray(q, float), .6), 3); Q('boards', woodcell(183, ['#1c1512', '#362820', '#553f30', '#7b5f48', '#a78a6b'], 4, edge=5), 3); Q('boardsgrey', woodcell(182, GREY, 4, edge=5), 3); Q('crate', W.crate()); Q('staves', W.staves()); Q('rings', W.rings()); Q('wheel', W.wheel()); Q('door', doorcell(['#1c1410', '#38281e', '#58402f', '#7f6047', '#ab8a68'], IRON, 185)); Q('doorgreen', doorcell(['#131c2b', '#243650', '#3c5678', '#6481a0', '#9ab3c8'], IRON, 186)); Q('doorred', doorcell(['#25090b', '#4a161a', '#752827', '#a04a3e', '#cb7d68'], ['#3a2812', '#6b4c20', '#a27a38', '#cfaa60', '#f2dca0'], 187)); Q('ropewood', woodcell(188, TIMBER)); Q('coffin', woodcell(150, TIMBER, 4, edge=8)); Q('coffinlid', timbercrown())
    Q('bark', bark(216, ['#14110f', '#2c2521', '#4a3e36', '#6c5e52', '#988a7b'], 6), 3); Q('deadbark', F.calm(bark(217, ['#2c3038', '#484d56', '#686e76', '#8c939a', '#b7bdc2']), .55), 3); Q('barksnow', bark(218, ['#14110f', '#2c2521', '#4a3e36', '#6c5e52', '#988a7b'], 6, moss=1), 3)
    Q('needles', needles(226, 0)); Q('needlesnow', needles(228, 1)); Q('drygrass', strokes(['#3c3a35', '#686253', '#9a9176', '#c6bd9c', '#ece5cb'], 230)); Q('hay', strokes(['#3c3018', '#6d582c', '#a08748', '#cdb372', '#eddba6'], 231, slant=34)); Q('fur', furface()); Q('furdark', fur(['#15100e', '#2f2520', '#4e4038', '#746356', '#a39282'], 372))
    # metal
    Q('iron', metal(160, ['#1c222b', '#37414c', '#5b6874', '#8a98a3', '#ccd6dc'])); Q('irondark', metal(161, IRON)); Q('rust', metal(162, IRON, .45, hammer=.5)); Q('bronze', metal(163, BRONZE, hammer=.6)); Q('gold', metal(169, ['#4a2c0c', '#875a1a', '#c2902f', '#ebc65e', '#fff3be'])); Q('dullgold', metal(170, GOLD, hammer=.7)); Q('coins', coins())
    # cloth
    for n, cs, s in (('c_red', RED, 1), ('c_blue', BLUE, 2), ('c_linen', ['#54565a', '#83847f', '#b0aea3', '#d6d3c6', '#f4f2ea'], 3), ('c_ochre', ['#33240e', '#5f4719', '#94722c', '#c49d4c', '#e8cb82'], 6), ('c_dark', ['#0c0e13', '#191d26', '#2b313c', '#454d59', '#6a737e'], 5), ('c_green', ['#101c18', '#20352d', '#375347', '#5b7868', '#90a898'], 4)): Q(n, cloth(cs, 140 + s, GOLD if n == 'c_red' else None, rag=n == 'c_dark'))
    Q('canvas', cloth(['#5a5d5c', '#85857a', '#aaa797', '#cdc8b4', '#ebe7d5'], 152, folds=1)); Q('stripe_red', W.stripes(['#45121a', '#742226', '#a34038', '#cf7460'], ['#84837b', '#b2b0a4', '#d8d5c8', '#f4f2e8'], 150)); Q('stripe_blue', W.stripes(['#16263f', '#2a4568', '#48709a', '#82a6c6'], ['#84837b', '#b2b0a4', '#d8d5c8', '#f4f2e8'], 151)); Q('banner_a', banner(0)); Q('banner_b', banner(1)); Q('carpet', W.carpet(False)); Q('carpet_edge', W.carpet(True)); Q('sack', cloth(['#3a331f', '#675c3b', '#96875a', '#bfb07e', '#e2d6a8'], 155, folds=1)); Q('leather', relief(f2(12, 12, 153, 3) * 14 + 9 * soft(EDGE, 0, 9), .4 + .5 * (f2(4, 4, 154) - .5), ['#1b130d', '#38291b', '#5c4630', '#85694a', '#b09470'], .4, 7, .5, False)); Q('rope', F.calm(np.asarray(W.rope(), float), .6)); Q('pages', W.pages()); Q('notices', W.notices()); Q('shield_a', shield(RED, 0)); Q('shield_b', shield(BLUE, 1)); [Q('flag_' + n, cloth(cs, s, folds=1)) for n, cs, s in (('red', ['#5d1418', '#96282a', '#c44a40', '#e88a74'], 156), ('blue', ['#1d3a68', '#34629a', '#5f92c4', '#a4c8e4'], 157), ('yellow', ['#7d5816', '#b98a2c', '#e4ba54', '#fae49c'], 158))]
    Q('clay', relief(f2(3, 4, 170) * 12 + np.sin(YY * 2 * np.pi * 9) * .5, .45 + .5 * (f2(3, 4, 171, 4) - .5) + .15 * (.5 - YY), ['#2b2428', '#4c4042', '#72625f', '#9c8a82', '#c9bab0'], .36, 8, .5)); z = soft(np.abs(((XX * 6 + np.where(YY < .5, 0, .5)) % 1) - .5) * 2 - np.abs(((YY - .25) * 2) % 1 - .5) * 2 + .35, .30, .36) * ((np.abs(YY - .5) < .34) * 1.); Q('clayband', mix(np.asarray(c['clay'][0], float), ramp(.35 + .4 * f2(9, 9, 172), BLUE), np.maximum(z, ((np.abs(YY - .12) < .03) | (np.abs(YY - .88) < .03)) * 1.) * .85)); Q('food', W.veg(['#3e1c10', '#74361c', '#a9602e', '#dba05c'], 8, 4))
    # windows, lights
    Q('windowlit', window()); Q('windowlead', window(True, 6, True)); Q('windowdark', window(False)); Q('windowblue', bluewindow()); Q('stained', W.stained()); Q('lantern', F.lantern(F.WARML)); [Q('sign_' + k, F.sign(k)) for k in ('smith', 'merchant', 'mercenary')]; Q('sign_inn', sign_inn())
    Q('fire', W.glow(['#b8260a', '#ee6414', '#ffa828', '#ffe27a', '#fffbe0'], 240)); Q('coal', W.coal()); Q('marsh', W.glow(['#2f8a72', '#7ed8b8', '#cdfbe6', '#fbfffd'], 242)); Q('ash', relief(f2(9, 9, 243, 3) * 14, .2 + .6 * f2(7, 7, 244, 3), ['#15161a', '#2b2c31', '#4b4d52', '#7d8084'], .4, 6, .6)); Q('runeglow', W.glow(['#154c86', '#3b8fd0', '#9fdcf6', '#f2fcff'], 245)); Q('daylight', (ramp(1.15 - 1.2 * np.hypot(XX - .5, (YY - .45) * .9) + .15 * (f2(3, 3, 9) - .5), ['#4f6f9c', '#8fb0d2', '#cfe2f0', '#f8fcff']), np.full((N, N), 130.))); Q('wax', relief(f2(7, 2, 193) * 16, .55 + .4 * (.5 - YY) + .3 * (f2(7, 2, 193) - .5), ['#7c7560', '#b9b196', '#e2dbc2', '#fdf9e8'], .4, 8, .5))
    Q('void', A.base(['#05070b', '#0c1017'], 252)); Q('web', W.webcell()); Q('rugdark', A.base(['#16151a', '#26242a', '#39363d'], 253)); Q('moss', mossy(np.ones((N, N)), 254), 3)
    return c
def coins():
    """A heap of coins and cups, every one with its own rim."""
    r = np.random.default_rng(37); im = pic(np.zeros((N, N, 3)) + hexc('#3a220c')); d = ImageDraw.Draw(im)
    for i in range(520):
        x, y, s, k = r.uniform(0, N), r.uniform(0, N), r.uniform(9, 15), r.uniform(.45, 1); t = r.uniform(.45, .95); C = ramp(np.array([t * .45, t, min(1, t + .25)]), ['#3a220a', '#8a5a18', '#d09a34', '#f6d470', '#fff8d0'])
        for ox in (-N, 0, N):
            for oy in (-N, 0, N):
                if -20 < x + ox < N + 20 and -20 < y + oy < N + 20: X, Y = x + ox, y + oy; d.ellipse([X - s, Y - s * k + 4, X + s, Y + s * k + 4], fill=tuple(int(v) for v in C[0])); d.ellipse([X - s, Y - s * k, X + s, Y + s * k], fill=tuple(int(v) for v in C[2])); d.ellipse([X - s + 2, Y - s * k + 2, X + s - 2, Y + s * k - 1.5], fill=tuple(int(v) for v in C[1]))
    return np.array(im.filter(ImageFilter.GaussianBlur(.7)), float)
SMALL = '''arches brick skull bone icicle frost mud ropewood rings drygrass hay barksnow bronze gold rust c_blue c_linen c_ochre c_dark c_green stripe_blue sack leather rope pages flag_red flag_blue flag_yellow clay clayband food windowdark sign_mercenary lantern fire coal marsh ash runeglow daylight wax void web rugdark moss furdark needles'''.split()
def main():
    from concurrent.futures import ProcessPoolExecutor
    R = SIZE * K; out = np.zeros((R, R, 4), 'f4'); pool = ProcessPoolExecutor(10); jobs = {n: pool.submit(paint_strip, n, fn, R, h * K) for n, h, l, t, fn in STRIPS}; layout = {'size': SIZE, 'strips': {}, 'cells': {}, 'module': list(MODULE)}; y = 0
    for name, h, ln, high, fn in STRIPS: out[y * K:(y + h) * K, :, :3], b = jobs[name].result(); layout['strips'][name] = {'y': y, 'h': h, 'len': ln, 'high': high, **({'blocks': b} if b else {})}; y += h
    y = (y + 63) // 64 * 64; cs = cells(); cols = SIZE // CELL; half = (SIZE - y) % CELL; big = [k for k in cs if k not in SMALL]; small = [k for k in cs if k in SMALL]; slots = []
    if half: slots += [(i * 64, y) for i in range(cols * 2)]; y += 64
    room = (SIZE - y) // CELL * cols; print(f'strips to {y}, {len(big)} big cells, room for {room}; {len(small)} small'); assert room >= len(big)
    for i in range(len(big), room): slots += [((i % cols) * CELL + a * 64, y + i // cols * CELL + b * 64) for b in (0, 1) for a in (0, 1)]
    print(f'{len(slots)} small places'); assert len(small) <= len(slots)
    def put(name, x0, y0, half):
        img, a = cs[name]; n = N
        if half: n = N // 2; img, a = img.reshape(n, 2, n, 2, 3).mean((1, 3)), a.reshape(n, 2, n, 2).mean((1, 3))
        out[y0 * K:y0 * K + n, x0 * K:x0 * K + n, :3] = img; out[y0 * K:y0 * K + n, x0 * K:x0 * K + n, 3] = a; layout['cells'][name] = {'x': x0, 'y': y0, 'w': n // K, 'h': n // K}
    for i, name in enumerate(big): put(name, (i % cols) * CELL, y + i // cols * CELL, False)
    for name, (a, b) in zip(small, slots): put(name, a, b, True)
    out = np.clip(out, 0, 255).reshape(SIZE, K, SIZE, K, 4).mean((1, 3)); Image.fromarray(np.round(out).astype('uint8'), 'RGBA').save(OUT, optimize=True); json.dump(layout, open(LAYOUT, 'w'), indent=1); print(os.path.getsize(OUT) // 1024, 'KB')
    if len(sys.argv) > 1: Image.fromarray(np.round(out[..., :3]).astype('uint8')).save(sys.argv[1])
if __name__ == '__main__': main()
