# PATINA texture test (2026-12-02)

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
