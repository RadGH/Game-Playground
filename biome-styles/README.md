# Biome Styles — one place, many ways to draw it

**Status:** rendering trial, 2026-11-30 — eight styles (plus the kits' plain look) over any Biome Kit biome or a small
region, switchable live, same camera. No game uses it yet.
**Play:** http://localhost:8401/biome-styles/ (dev) · on a phone on the LAN http://192.168.1.111:8401/biome-styles/
**Next:** the owner looks and picks which styles are worth keeping; a kept style moves into a shared module a game can
import (see "Using a style in a game").
**Parked:** see "Not done / parked" at the bottom.

Owner, 2026-11-30: *"I see we now have a section for 'Rendering trials'. Can you generate a few other rendering styles
using our new biome system."*

## What it is

One page. Pick a place (seven favourites — broadleaf wood, meadow, mushroom forest, haunted marsh, crystal fields, autumn
spirit wood, frostwood — a small region of four biomes, or any of the 46), pick a style, turn its knobs. The camera stays
where it is when you switch: orbit with drag / pinch, three preset views (Walk in · Overlook · Close up) or a slow fly
through. The corner shows what the style costs right now: frames a second, draw calls, triangles, after-passes and the
size of the picture it draws.

Address options: `?style=cel|ink|watercolour|lowpoly|pixel|ps1|storybook|moonlit|plain&biome=<id>|region&seed=<n>
&view=walk|overlook|close&fly=1&k.<knob>=<value>` (the page keeps the address in step as you click, so a look can be
shared as a link).

## The styles

| Style | What you see | Good for (genre) | Knobs | Cost |
|---|---|---|---|---|
| **Cel / toon** | Every material's light rounded into 2-4 flat bands (cool shade, warm sun) + ink outlines from the depth picture. Grass never gets lines, so the lawn stays calm. | Cartoon action adventures, co-op dungeon crawlers, bright open worlds, younger players | Light steps · Outline · Inner lines · Shade colour | Light: the scene + 1 pass |
| **Ink & wash** | A sketchbook page: cream paper with grain and fibres, a pale blotchy wash of the scene's colour, pen hatching that thickens into shadow (one, two, three directions), sketchy ink lines. | Story-led adventures, journals and maps, mystery, quiet walking games | Hatching · Colour wash · Paper · Lines | Medium: 1 heavy pass |
| **Watercolour** | Generalised Kuwahara filter (8 soft pie slices — rounded strokes, not blocks), colour bleeding along the brush, wet-edge darkening, paper tooth and granulation, a faint pencil line, paler margins. | Cosy and story games, gentle exploration, card / board-game worlds, menus | Brush · Paper · Edge darkening · Bleed | Heavy: draws at ¾ size on desktop, ~½ on phones; 3 passes |
| **Low-poly flat** | The kits' Low-detail models, one flat shade per face, textures flattened to their average colour, brightness in a few steps (hue kept). | Strategy and builder games, mobile adventures, puzzle worlds, anything that must run on any phone | Colours · Textures · Grass | Lightest: ~⅛ of the triangles |
| **Pixel art** | A small picture (screen ÷ pixel size), light in four crisp bands, every colour matched to a palette by how it looks (OKLab), a fixed 4×4 ordered dither, a 1-pixel outline. In the flat view the camera tilts to at least 30° and moves only by whole pixel cells (splat-town's rule) so nothing crawls while you pan. | Top-down / side-on adventures, roguelikes, farming and town sims, retro ARPGs | Pixel size · Palette (Vale 32, Dusk 16, Moss 4 — all original — or full colour) · Dither · Outline · Camera | Light: a 240-340-line picture |
| **Retro PS1** | A 224-360-line picture, every corner snapped to its pixel grid (models jitter as the camera moves), textures stretched without perspective correction (they swim across big faces), nearest-pixel textures, Low-detail models, 15-bit colour with the console's ordered dither, close fog. | Horror and mystery, retro adventures, short atmospheric games | Resolution · Wobble · Texture warp · Fog | Light |
| **Storybook** | A warm picture-book day: golden low sun, painted sky with clouds, soft (72 %) shadows, a warm lift in the shade, rim light where the sun is behind things, a small bloom only above the sky's brightness, soft S-curve, slight vignette, canvas tooth. | Cosy adventures and life sims, family games, fairy-tale RPGs, title scenes | Glow · Warmth · Rim light · Vignette | Medium: bloom (~13 small passes) |
| **Moonlit ink** | Night: a low moon behind the view (silver rims), stars and the moon's disc, the trees' daytime leaf glow turned down, the biome's glowing things (glowcaps, crystals, spirit plants) turned up and blooming, fireflies, dark fog, soft ink lines, night-eye blue shift in the darks. | Stealth and horror, night levels, magical forests, a day-night cycle's night half | Moon · Glow · Fireflies · Ink lines | Medium: bloom |
| Plain | The kits' own look — the yardstick. | Any 3D game using the kits as they are | — | Light |

Pixel splats of the biome (the brief's optional 8th) were not done: the Tree Kit's leaves are camera-facing cards,
which turn into flat squares of splats (splat-town rebuilt its canopies as lumpy balls of splats from the tree plans to
get round that); doing the same for 46 biomes' trees and 62 prop kinds is its own project. Moonlit ink was picked
instead.

### Costs measured (this PC, RTX 3080 Ti, 2026-11-30)

Every style holds **60 frames a second** (the screen's limit) on desktop at 1400 × 820 and in a phone-sized window
(390 × 780 at 2×) on this PC. Draw calls and triangles for the broadleaf wood, walk-in view:

| | Desktop (Medium detail) | Phone-sized (Low detail) |
|---|---|---|
| Cel, ink, watercolour, storybook, moonlit, plain, pixel | ~265 draws, ~0.96 M triangles | ~170 draws, ~0.25 M triangles |
| Low-poly, PS1 (always Low detail) | ~175 draws, ~0.13 M triangles | ~169 draws, ~0.13 M triangles |
| Picture drawn | 1020 × 762 (watercolour 765 × 572, pixel 340 × 254, PS1 321 × 240) | 585 × 678 (ink 497 × 576, storybook / moonlit 468 × 542, watercolour 322 × 373) |

The triangle counts include the sun's shadow pass. A real phone's numbers are NOT measured here (the phone pictures
are this PC's GPU in a small window): expect watercolour to be the one that struggles — it already draws at about half
size on a phone — then storybook / moonlit (bloom). `tests/shots.mjs` writes `shots/costs.json` every run.

## How it works

Nothing in `biomekit/`, `treekit/` or `highdef-3d/` is changed. Everything goes through their doors.

| Piece | File | How |
|---|---|---|
| The place | `js/world.js` | `planBiome` / `planRegion` + `buildBiome` (Biome Kit), the Tree Kit's one wind, the Biome Kit page's rolling ground and moods, a painted sky dome (gradient, clouds, stars, moon) drawn with the perspective camera before the land (so a flat view still has a sky). Each style asks for the detail it wants (Low for low-poly and PS1; Low on phones). |
| Changing every material's light | `js/patch.js` | The kits draw with three.js Standard / Lambert materials that rewrite their own shaders in `onBeforeCompile`. A style **wraps** that: the kit's rewrite runs first, then the style's (cel bands, flat faces + flattened textures, PS1 snapping and affine texturing, rim light, glow). Every patched material also writes an **ink weight** into the picture's alpha (grass 0, leaves 0.4, ground 0.55, rocks / trunks / props 1), read by the outline passes. Kinds come from names the kits already use (`biomekit ground`, `grass field`, cut-out leaves). A style switch recompiles once. |
| After-passes | `js/post.js` | The scene is drawn in linear light into a half-float target with a readable depth picture; each style's last pass does the filmic curve + sRGB itself. Shared GLSL: depth, noise, and **ink edges from depth alone** — the second difference of 1/z is zero across any flat surface, big at a silhouette, small at a crease; the line goes on the nearer side only, fades with distance, and is weighted by the ink weight. |
| Pure maths | `js/maths.js` | Palettes, OKLab nearest colour, Bayer 4×4 dither, cel bands, PS1 / pixel snapping, the small-picture size — each with its GLSL twin in the same file (tested in node). |
| The styles | `js/styles/*.js` | One file each: `{ id, label, about, suits, cost, quality, knobs, patch(), mood(), frame(ctx) }`; `common.js` has the scene draw, the band patch, the rim patch and bloom (three.js's UnrealBloomPass behind a clean-up pass). |
| The page | `js/main.js`, `index.html`, `css/biome-styles.css` | Panel, camera, the flat (orthographic) camera for pixel art, the cost readout, `window.__bs` for tests, What's new. |

Things found while building it (fixed here; worth knowing for any game that adds a look on top of the kits):

- **WebGL2 has no `noperspective`.** PS1 texture warp uses the old trick instead: the vertex shader hands over
  value × w and w, the fragment shader divides — the perspective correction cancels out.
- **The Tree Kit's leaf shader sets its picture coordinates after the projection line**, so anything a style adds to
  the vertex shader goes at the very END of `main()` (`inject.vertEnd`), or the leaves vanish.
- **Some kit models (the mushrooms) have normals facing away from the camera**: a rim-light term must use
  `abs(dot(n, v))` or the whole cap lights up white.
- **A few pixels of a glow-mushroom gill are 64+ times full white** (and the D3D shader compiler may drop `isnan`):
  the bloom clean-up clamps (which also clears NaN on every GPU) and caps brightness at 6 — lessons rule 87. Before
  that, one mushroom forest at night was a white sheet.
- **Posterising per colour channel shifts hues** (green shade went brown, bark went magenta): low-poly steps brightness
  only, and its darkest step is never black.
- **A square-window Kuwahara looks blocky** at game resolutions; the 8-sector polynomial version doesn't. Its weights
  must never all fall to ~0 (busy grass divided down to black specks).

## Using a style in a game

Copy nothing yet — ask first which style is kept. The parts that would move into a shared module: `patch.js`
(material wrapping + ink weight), `post.js` (targets, passes, ink edges), `maths.js`, and the kept style's file. A game
then does `applyStyle(scene, style.patch(knobs))` once after building its world and calls `style.frame(ctx)` instead of
`renderer.render`. Hooks that would make this cleaner in the kits (suggestions, not done):

- **Biome Kit / Tree Kit:** tag each material with what it is (`material.userData.kind = 'leaf' | 'bark' | 'rock' |
  'ground' | 'grass'`) so a style doesn't guess from names and alpha settings.
- **Tree Kit:** keep the leaf UV assignment before `#include <project_vertex>` (or document that it comes after).
- **Biome Kit:** check the mushroom models' winding / normals (they face inward).

## Tests

- `node --test biome-styles/tests/maths.test.mjs` (in `npm run test:unit`): palette sizes and no repeats, every palette
  colour matches itself, OKLab picks a green for a green, dither tiles average to the true value and repeat every 4
  pixels, cel bands are flat and never go down, PS1 / pixel snapping lands on the grid within half a cell and pans by
  less than half a cell don't move the picture, every function has its GLSL twin.
- `node biome-styles/tests/shots.mjs [--styles a,b] [--biomes a,b] [--devices desktop,phone] [--view walk]` — every
  style × broadleaf wood + mushroom forest, desktop + phone → `shots/` (not committed) + `shots/costs.json`; fails on
  any console error, a page wider than the phone, or a `title=` tooltip. Last run: 36 pictures, 0 errors, all looked at.

## Files

| File | What it does |
|---|---|
| `index.html`, `css/biome-styles.css` | the page (picture left, panel right; picture on top on a phone, one scroller) |
| `js/main.js` | state, panel, cameras (orbit, presets, fly-through, the snapped flat camera), frame loop, cost readout |
| `js/world.js` | builds the biome / region, sky dome, moods, light, views |
| `js/patch.js` | wraps the kits' materials for a style; ink weight |
| `js/post.js` | render targets, full-screen passes, shared GLSL (filmic curve, depth, noise, ink edges) |
| `js/maths.js` | pure maths + GLSL twins |
| `js/styles/*.js` | the nine styles and their shared parts |
| `data/changelog.json` | What's new |
| `tests/maths.test.mjs`, `tests/shots.mjs` | node tests, screenshots |

## Not done / parked

- **Pixel splats of the biome** — not done (see above); Moonlit ink is the 8th style instead.
- **Real phone measurements** — only this PC's GPU in a phone-sized window; a real phone may run watercolour slowly.
- **Ink hatching is laid on the page**, not on the land: it slides a little as the view turns (the usual "shower door"
  look of screen-space hatching). Hatching fixed to surfaces would need texture coordinates on every kit model.
- **The flat pixel-art view from Overlook** can show a thin strip past the edge of the land at the very bottom.
- **Low-poly trees are still the kit's leaf cards** (flattened colour, flat faces), not true faceted blob canopies —
  those would need canopy shapes from the Tree Kit's plans.
- A shared module for games (above) — waits for the owner's pick.
