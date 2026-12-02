# PATINA texture test (2026-12-02)

> Round 2 (bold cloth patterns, 16 swatches, US$0.66) is at the end of this file.

**Status:** done. 8 seamless textures, each made once (owner: "let's try it and generate some cloth and other textures"; NO REDOS). **Spent US$0.33 of the US$1.50 cap.**
**Play:** `avatar-3d/fal/patina/index.html` on the dev server (8401). Picture: `comparison.png`.
**Next:** the owner judges the picture. Nothing here is used by Tabard, the House Kit or any game.
**Parked:** a real cloth-pattern layer in Tabard (see "Using it for real").

Endpoint `fal-ai/patina/material` (text to material). Price on the fal page 2026-12-02: US$0.01 a request + US$0.02 per
megapixel + US$0.01 per megapixel per map. Asked for `image_size: square_hd` (1024²), `maps: ["basecolor"]`,
`enable_prompt_expansion: false`, `tiling_mode: both`, PNG → **US$0.042 each**. Spend rows: `../data/spend.json` (tag
`patina-test`, plus a round entry with the owner's quote); request ids: `../data/jobs/patina-*.json`; fal's answer:
`../models/patina-*/result.json`. fal also returned a lit preview picture per job; it was near-identical to the base
colour and was not kept.

Every prompt ends with the shared style line (`prompts.json`): *hand-painted stylised game texture, soft painted
shading, low detail, broad brush strokes, clean readable shapes, classic fantasy MMO painted look, no photo realism, no
noise, even lighting, seamless tiling*

| Swatch | File | Cost | Prompt |
|---|---|---|---|
| Red plaid flannel | `plaid-flannel.png` | US$0.042 | red and dark red plaid flannel shirt fabric with black and thin cream check lines |
| Blue denim | `denim.png` | US$0.042 | blue denim fabric with a soft diagonal twill weave and gentle faded highlights |
| Brown tweed | `tweed.png` | US$0.042 | brown tweed wool fabric with a small herringbone weave and flecks of rust and oatmeal |
| Cream cable knit | `cable-knit.png` | US$0.042 | cream wool cable knit sweater fabric with rows of chunky twisted cables |
| Green wool | `green-wool.png` | US$0.042 | plain mossy green woven wool cloth with a soft fuzzy texture |
| Faded calico print | `calico.png` | US$0.042 | faded calico cotton print fabric, small scattered flowers in muted rose and blue on a warm off-white ground |
| Weathered wood planks | `wood-planks.png` | US$0.042 | weathered vertical wooden wall boards, grey-brown planks with dark gaps, painted wood grain and a few knots |
| Whitewashed plaster | `plaster.png` | US$0.042 | whitewashed lime plaster wall, warm white with soft uneven patches and a few thin hairline cracks |

## The comparison page

`index.html` + `patina.js` draw everything in the browser; nothing is written back:

1. The swatches tiled 2 × 2.
2. The Tabard woman (wanderer outfit) and man (mossgrove robe), before and with three fabrics each, plus the painting
   sheets. The fabric replaces the outfit's main colour and is multiplied by the painting's brightness, so its folds
   and shading stay. **Rough mask:** cloth is picked by colour (the blue or the green) and the head box is skipped.
   The pattern scale per box is a guess (`PX_PER_CM`; one swatch = 28 cm of cloth).
3. The two wall swatches next to the House Kit atlas squares `plaster` and `planks`, both shown as a 4 m patch at
   their world repeat. The PATINA repeats (2.4 m and 2 m) are assumed.

## What came out

- Denim and red plaid read clearly on the body and sit well with the painted look. Plaid lines don't line up across
  the body-part boxes, because each box is unrolled separately.
- Tweed and green wool came back with animal shapes printed on them (deer, blobby creatures). Not usable as they are.
- Cable knit and calico: the detail is too fine to read at character size. On a light fabric, the painting's dark
  stitch lines show up as grimy streaks.
- Plaster is almost blank white and the cracks we asked for are missing; the kit's Codex plaster has more character.
  The planks are grey and close to a photo, less painted than the kit's warm planks.

## Using it for real

**Tabard fabric layer:**

- a cloth mask for each outfit painting (a second small picture, or a colour key stored with the outfit);
- a `fabric` field on items;
- `tabard.js` `paint()` laying the pattern into the masked pixels at each box's real scale and direction, taken from
  the UV layout so patterns meet at the seams, and cached like the skin recolour;
- swatches cut down to 256² for phones.

**House Kit:** a new square would only need `tools/build-atlas.mjs`, but these two aren't better than what the kit
already has. The 2026-11-30 rule also says fal.ai is for characters only.

## Round 2: bold cloth patterns (2026-12-02)

**Status:** done. 16 seamless cloth swatches, each made once, NO REDOS. **Spent US$0.66 of the US$1.00 cap** (spend tag
`patina-bold-2`, round entry with the owner's quote in `../data/spend.json`). 13 keep, 3 drop.
**Play:** section "Round 2" of `index.html` (8401). Picture: `comparison-2.png`.
**Next:** the owner picks; the kept ones wait for the Tabard fabric layer ("Using it for real" above).

Owner 2026-12-02: PATINA ONLY for **bold** cloth patterns (plaid, denim, big stripes and checks) on Tabard clothing — fine
patterns vanish at character size; "You can generate some more patterns". Same option as round 1 (`square_hd`, base
colour only, `tiling_mode: both`, no prompt expansion, PNG, US$0.0415 each). Prompts are plain words about the fabric
only (`prompts-2.json`): no fantasy / game / MMO style line, and every prompt says *no animals, no figures, no pictures,
pattern only*. **Result: no creatures in any of the 16** (round 1's tweed and green wool had them).

The page shows each swatch tiled 2 × 2 and laid onto the woman's wanderer outfit and the man's mossgrove robe with the
round-1 method (rough colour mask, fabric × painting light, one swatch = 28 cm). Verdicts are also in `prompts-2.json`.

| Swatch | File | Cost | Prompt | Verdict |
|---|---|---|---|---|
| Blue-black buffalo check | `buffalo-check.png` | US$0.042 | seamless fabric texture, blue and black buffalo check flannel, large even squares, bold large pattern, flat even lighting, simple painted look, no animals, no figures, no pictures, pattern only | **keep** — big clean squares, reads at a glance on both bodies; no creatures, seams clean |
| Green-yellow tartan | `tartan-green.png` | US$0.042 | seamless fabric texture, green and yellow tartan plaid with dark green bands and thin yellow lines, bold large pattern, flat even lighting, simple painted look, no animals, no figures, no pictures, pattern only | **keep** — reads clearly; very loud lime and yellow, tone down saturation before a game uses it |
| Brown-orange flannel plaid | `flannel-brown.png` | US$0.042 | seamless fabric texture, brown and orange flannel plaid with cream lines, bold large pattern, flat even lighting, simple painted look, no animals, no figures, no pictures, pattern only | **keep** — warm farm-shirt flannel, reads on both; seams clean |
| Grey-red tartan | `tartan-grey.png` | US$0.042 | seamless fabric texture, grey and red tartan plaid with charcoal bands and thin red lines, bold large pattern, flat even lighting, simple painted look, no animals, no figures, no pictures, pattern only | **keep** — grey checks with red lines read on both; quieter, good for a work coat |
| Dark indigo denim | `denim-dark.png` | US$0.042 | seamless fabric texture, dark indigo blue denim with a visible diagonal twill weave, bold large pattern, flat even lighting, simple painted look, no animals, no figures, no pictures, pattern only | **keep** — reads as jeans blue with a grain; twill lines vanish at size but the colour carries it (like round 1 denim) |
| Faded light denim | `denim-faded.png` | US$0.042 | seamless fabric texture, faded light blue washed denim with a visible diagonal twill weave, bold large pattern, flat even lighting, simple painted look, no animals, no figures, no pictures, pattern only | **drop** — too bright sky-blue; reads as plain cyan cloth, not worn denim |
| Brown canvas duck cloth | `duck-canvas.png` | US$0.042 | seamless fabric texture, tan brown heavy canvas duck cloth work fabric with a coarse plain weave, bold large pattern, flat even lighting, simple painted look, no animals, no figures, no pictures, pattern only | **drop** — reads as plain tan, no pattern at character size; a flat paint does the same for free |
| Blue-white ticking stripe | `ticking.png` | US$0.042 | seamless fabric texture, blue and white ticking stripe cotton, wide vertical stripes, bold large pattern, flat even lighting, simple painted look, no animals, no figures, no pictures, pattern only | **keep** — bold blue-white stripes read on both; seams clean |
| Red-white bold stripe | `stripe-red.png` | US$0.042 | seamless fabric texture, red and white bold wide vertical stripes cotton, bold large pattern, flat even lighting, simple painted look, no animals, no figures, no pictures, pattern only | **keep** — boldest of all, reads instantly; candy-stripe loud, best for aprons, awnings, jesters |
| Green-cream awning stripe | `awning-green.png` | US$0.042 | seamless fabric texture, green and cream awning stripe canvas, wide even vertical stripes, bold large pattern, flat even lighting, simple painted look, no animals, no figures, no pictures, pattern only | **keep** — green-cream stripes read clearly; seams clean |
| Navy pinstripe (fine test) | `pinstripe.png` | US$0.042 | seamless fabric texture, navy blue wool with narrow white pinstripes, bold large pattern, flat even lighting, simple painted look, no animals, no figures, no pictures, pattern only | **keep** — came back as a navy grid check, not a pinstripe; not too fine, reads well as a check |
| Red-white gingham | `gingham.png` | US$0.042 | seamless fabric texture, red and white gingham check cotton, large squares, bold large pattern, flat even lighting, simple painted look, no animals, no figures, no pictures, pattern only | **keep** — classic red-white check reads on both; a faint thin line at the tile seam, hardly visible |
| Black-white houndstooth | `houndstooth.png` | US$0.042 | seamless fabric texture, black and white houndstooth wool, large houndstooth shapes, bold large pattern, flat even lighting, simple painted look, no animals, no figures, no pictures, pattern only | **keep** — bold black-white reads, a bit broken in shape up close; fine at character size |
| Mustard-brown windowpane | `windowpane.png` | US$0.042 | seamless fabric texture, mustard yellow wool with a large brown windowpane check, bold large pattern, flat even lighting, simple painted look, no animals, no figures, no pictures, pattern only | **keep** — reads more like a mustard plaid than a windowpane; bold and warm |
| Patchwork quilt | `patchwork.png` | US$0.042 | seamless fabric texture, patchwork quilt of sewn square cotton patches in red, blue, cream and brown with stitched seams, bold large pattern, flat even lighting, simple painted look, no animals, no figures, no pictures, pattern only | **keep** — big patches read; blocks shift slightly at the tile seam, patchwork hides it |
| Large herringbone weave | `herringbone.png` | US$0.042 | seamless fabric texture, large chevron herringbone weave wool in brown and cream, bold large pattern, flat even lighting, simple painted look, no animals, no figures, no pictures, pattern only | **drop** — zigzag melts into plain oatmeal speckle at character size |

Notes: the "pinstripe" came back as a navy grid check (kept as a check, not too fine); the green tartan and red stripe
are loud and want their saturation turned down before use; seams are clean on all 16 (gingham has a faint line,
patchwork shifts a little at the edge).
