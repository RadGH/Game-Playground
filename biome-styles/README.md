# Biome Styles — one place, many ways to draw it

**Status:** rendering trial, 2026-11-30 — eight styles (plus the kits' plain look) over any Biome Kit biome or a small
region, switchable live, same camera. Round 2 (same day): a Tabard ranger to walk round in **Third person** and **First
person**, and the biome's animals from the Fauna Kit (Creatures On / Off). **Round 3 (2026-12-01): Weather** — nine kinds
(clear, cloudy, rain, storm, fog, snow, heatwave, drought, windy) laid over any style, changing smoothly or at once, and a
week's forecast for the place and season (tap a day to see its real weather and what it does to a farm). No game uses it yet.
**River card (K8, 2026-12-04):** a river across the place in any of the Biome Kit's seven river styles (or the place's
own): its bank ground, plants and stones, shallows, and the water itself, drawn by the shared Water Kit (`waterkit/`, K9
2026-12-04: flowing, white water round stones, rain rings from the Weather card). `?river=auto|<style>`; pictures in `biomekit/shots/rivers/`.
**Water card (2026-12-08):** the River card became **Water**: None · River · Pond · Lake · Sea shore · Rain puddles —
the Water Kit's water in the place, in the style its biome's water wears (Biome Kit `planWaterScene`), with its shore
ground, plants and stones; the river styles still pick the river's look. **View** gains **Shore** and **Over the water**.
In every style the water keeps its own material (it is skipped by the style's material patch, so its see-through edge
survives) and takes the Water Kit look that suits the style — Plain, Watercolour, PS1, Moonlit: Realistic; Cel, Ink,
Low-poly, Storybook: Cartoon; Pixel art: Pixel — then the style's whole-picture pass (outlines, paint, pixels, dither,
grade) covers it like everything else. What does NOT follow the style (shown on the card for the style picked): Cel's
light bands (the Cartoon bands stand in), Ink's cross-hatching on the surface itself, Low-poly's facets, PS1's corner
jitter, and in Pixel art the water's cells are finer than the picture's pixels far away. Picking Rain puddles in clear
weather turns on rain (the rings show). `?water=river|pond|lake|sea|puddles&view=shore|over`; `?river=<style>` alone
still means a river (old links work, `view=river` = Over the water). A link opens the full Water Kit page on the same kind,
style and look. Pictures: `biomekit/shots/water/`.
**Play:** http://localhost:8401/biome-styles/ (dev) · on a phone on the LAN http://192.168.1.111:8401/biome-styles/
**Next:** the owner walks the ranger through a few styles and picks which are worth keeping. **Pixel art is kept** (owner ruling for
Larkfield, 2026-12-01): it now lives in the shared module `js/shared-style/` that games import (see "Using a style in a game").
**Parked:** see "Not done / parked" at the bottom.

Owner, 2026-11-30: *"I see we now have a section for 'Rendering trials'. Can you generate a few other rendering styles
using our new biome system."*

## What it is

One page. Pick a place (seven favourites — broadleaf wood, meadow, mushroom forest, haunted marsh, crystal fields, autumn
spirit wood, frostwood — a small region of four biomes, or any of the 46), pick a style, turn its knobs. The camera stays
where it is when you switch: orbit with drag / pinch, three preset views (Walk in · Overlook · Close up, plus **River** when a river runs across the place: above the water, looking down and along it) or a slow fly
through. The corner shows what the style costs right now: frames a second, draw calls, triangles, after-passes and the
size of the picture it draws.

Address options: `?style=cel|ink|watercolour|lowpoly|pixel|ps1|storybook|moonlit|plain&biome=<id>|region&seed=<n>
&view=walk|overlook|close&fly=1&cam=third|first&creatures=0&bob=0&k.<knob>=<value>&weather=<kind>&season=<season>` (the page keeps the address in step as you click, so a look can be
shared as a link).

## The ranger, the hero cameras and the animals (round 2, 2026-11-30)

Owner, 2026-11-30: *"Add to the Biome Styles page: Camera view Third Person and First Person. Add a human male character
using Tabard system with ranger clothing, and several animals matching the biome from the fauna kit. Add option to toggle
creatures off, they are just decoration."*

| Piece | What it does |
|---|---|
| **The ranger** (`js/hero.js`) | A male Tabard body (`createTabard`, through its door) in the ranger set: trail jerkin, gloves, trousers, boots, cap, pauldrons, horn bow and the wanderer's cape (real cloth). Idle / walk (1.55 m/s) / run (4.2 m/s) from Tabard's clip names, blended. Feet on the Biome Kit ground (`W.groundAt`); slides round trunks and rocks (the plan's `colliders`, circle push-out, all overlaps at once so two rocks squeeze him out sideways); kept inside the planted square. He also stands (idle) in the orbit views. |
| **Camera** row | Orbit · Fly through · **Third person** · **First person** (the view presets still work: picking one goes back to Orbit). |
| **Third person** (`js/play-cam.js`) | Over the right shoulder, 4.6 m back, 16° down. Drag (mouse or finger) swings round him, wheel / pinch zooms (1.6-12 m). The boom (`boomLength`) is cut short at once by a trunk or rock between him and the lens (a ray against each collider cylinder, 0.3 m clear of the bark) or by the ground behind (marched, then a fine search), never below 0.7 m, and eases back out (k 3.5). When it is cut short the lens lifts up to 0.3 m and looks a little ahead, so you see over his head. |
| **First person** | Eyes at 1.65 m, 12 cm ahead of the head (the body is hidden). Mouse look with pointer lock (click the picture; Esc lets go; under automation a fake lock, game-standards §8), drag to look on touch. **Head bob** On / Off (a 3.5 cm dip per step and a little sway, scaled by speed). Near plane 0.1 m here (0.3 elsewhere). |
| **Controls** | WASD / arrows walk (camera-relative: W away from the camera, D screen-right), Shift runs, V swaps third / first. Gamepad (standard mapping): left stick walks, click it to run (until you let go), right stick looks, Y swaps. Touch screens: a stick in the bottom-left corner of the picture (push to the rim to run), drag the picture to look, two fingers pinch to zoom. Forgotten iOS pointers are cleared on a fresh touch (lessons rule 30). |
| **Creatures** (`js/creatures.js`) | `planFauna` on the biome's own plan (the region's too) → birds (`makeFlock`, perching in the plan's tree crowns), small animals (`makeCritter`) and large animals where a model exists: fal.ai wolf / bear / boar / mountain lion, the plain fal camel, the free CC0 stag, doe, fox, wild horse, cow, bull, sheep, pig, walking, trotting and grazing on the four-leg gait (`loadAnimal`). One modelled kind is always placed when the place has one. Large animals wander round a home spot, keep apart (`separate`, about half a body length each) and off the ranger, slide round trunks and rocks, stay on the ground. Skittish birds and small animals flee the ranger in the hero cameras (the camera otherwise). **Creatures: Off** = none built at all. Desktop: up to 26 groups, 7 large; phone: 14 groups, 4 large, fewer per group. The corner shows "Animals". |
| **Every style draws them** | They live in the same scene, so `applyStyle` wraps their materials like the land's. `js/patch.js` reads `userData.bsKind` on their root: the ranger is `actor` (full ink outline), the animals `animal` (ink 0.9); low-poly keeps the ranger's painted regions (texture flattened to mip 4, animals 3) instead of one average colour; pixel art's flat camera is skipped in the hero cameras (always the perspective view, which follows him). |

**Smoothness (the recurring jitter bug).** Each frame: input, then the ranger moves, then the camera is set from his new
position, in that order, in the same frame. Every follow eases with 1 − e^(−k·dt) (`dampK`: the same at 30 / 60 / 144
frames a second, tested). No fixed-step sim, nothing snapped to pixels. Measured by `tests/shots.mjs` from inside the
frame loop (each frame's distance ÷ its own dt): walking straight on, the camera's speed holds at 1.55 m/s within
0.01 m/s in third person and 0.00 in first person (the check fails above 10 %). Low-resolution styles (pixel art, PS1)
re-draw their small picture from a smoothly moving camera: the pixels shimmer as in any moving pixel-art 3D view, but
nothing jumps; PS1's corner wobble is the style (Wobble: Off calms it).

**Cost** (this PC, desktop, Medium detail): broadleaf wood in third person 348 draws / 1.24 M triangles, first person
~320 / 1.22 M (the orbit walk-in view: ~370 / 1.24 M with the animals, ~265 / 0.96 M before); low-poly / PS1 ~264 / 0.27 M;
phone-sized window ~250 / 0.33 M. The ranger is ~10 draws (body, face, hair, each prop); the animals one draw per flock /
group look plus the large ones (~78 animals, 3 large, in the broadleaf wood). Every style held 60 frames a second in both
hero cameras, desktop and phone-sized.

## Weather (round 3, 2026-12-01)

The **Weather** card: the nine kinds of the Biome Kit's weather (`biomekit/js/weather.js`, README "Weather"), **Change**
Smooth (6 s) / Now, a **Season**, and the week ahead for this place and planting — each day the forecast, how sure it
sounded and the temperature; a wrong forecast shows what really came in orange. Tap a day: its real weather rolls in and
the line under it says what it did on a farm ("The rain watered the crops. Soil moisture 62 %, growth 100 %").

How it is wired (`js/world.js`): `W.weather = createSceneWeather(scene, { wind, sun, hemi, heightAt })` — ONE
conditions object each frame drives the Tree Kit wind (bend, gusts, snow on crowns, wet and dry leaves), the Tree Kit's
rain / snowfall / splashes / puddles, the Biome Kit ground, rocks, props and grass (wet, snow cover, drought) and the sun,
sky light, shadows, fog and lightning; the painted sky dome follows its `sky` numbers. The weather sits ON TOP of the
mood (`captureBase()` after every `W.mood`), so switching style keeps the weather, and `W.litRef()` is the clear day's
light — the banded styles (cel, pixel, low-poly) really get darker under cloud instead of stretching their bands.

**Pixel Art:** the flat camera stands far off, so the rain, splashes and puddles are drawn round a stand-in camera 18 m in
front of what it looks at, and each drop is at least one picture pixel wide and five long (`setPixelScale(k, cell)`), so
rain reads in a 340 × 254 picture. In every low-resolution look (pixel, PS1, watercolour) the drops are widened by the
picture's scale. The rain / snow / puddle shaders are built when a style is entered (`W.weather.warm()`), never at the
first storm (lessons rule 29 — the test counts the programs).

`node biome-styles/tests/weather-shots.mjs [--devices desktop,phone]` — ONE seed (broadleaf wood, planting 1) clear and
storm in Plain and Pixel Art on desktop and phone, then each other kind once; fails if the trees' wetness / snow / dryness
differs from the ground's, the storm's wind is not the storm's, the light does not dim or the fog does not close in, the
rain is not drawn, a clear day has rain, a storm builds new shader programs, the change is not smooth, a console error, a
page wider than the phone, or a `title=` tooltip. Pictures: `shots/weather-*.png`.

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
| The ranger + hero cameras | `js/hero.js`, `js/play-cam.js`, `js/play-maths.js` | The Tabard ranger walking with colliders; third / first person and every control; the pure maths (damping, controls mapping, push-out, boom, separation, head bob; tested in node). |
| The animals | `js/creatures.js` | Fauna Kit spawns for the built biome; large animals wandering on the gait. |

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

**The pixel-art pass is a shared module (2026-12-01, Larkfield round 0 step 0.4)** — owner: *"the pixel art filter from
the biome styles page"* for Larkfield. The files moved, unchanged apart from their import paths, into `js/shared-style/`;
this page imports them back from there (one copy), and Larkfield imports the same files.

| File | What it is |
|---|---|
| `js/shared-style/index.js` | the door a game imports: everything below re-exported; `pixelStyle` = the Pixel art style object |
| `js/shared-style/maths.js` | pure maths + GLSL twins (palettes, OKLab match, Bayer dither, bands, snapping, `lowRes`) — was `js/maths.js` |
| `js/shared-style/post.js` | `Post`: render targets, full-screen passes, shared GLSL — was `js/post.js` |
| `js/shared-style/patch.js` | `applyStyle`: wraps the kits' materials; ink weight — was `js/patch.js` |
| `js/shared-style/band.js` | `drawScene`, `sceneTarget`, `BAND_UNIFORMS`, `bandPatch` — moved out of `js/styles/common.js`, which re-exports them (cel uses the same objects) |
| `js/shared-style/pixel.js` | the Pixel art style (knobs, patch, frame) — was `js/styles/pixel.js` |

A game calls `applyStyle(worldRoot, pixelStyle.patch(knobs))` once after building its world (again after adding meshes)
and `pixelStyle.frame(ctx)` instead of `renderer.render`. `ctx` is what `js/main.js` passes: `{ renderer, P: new
Post(renderer), W: { scene, skyScene, litRef() }, cam, pcam, dpr, scale, knobs: { pix, pal, dither, outline, camera },
cost: { calls, triangles }, useOrtho(lowH, lowW) }`. Changes a game needs (Larkfield PLAN §5.3: slide, world-tied dither,
reserved colours, night twins) are made HERE as options that default to today's look, with a before / after screenshot
of this page. The move itself was checked with one before / after screenshot (Pixel art, broadleaf wood, seed 7,
Overlook, no animals, 1280 × 760): the same picture, the same draw calls (324) and triangles (994,904), no console errors.

The other styles stay page-only until a game picks one. Hooks that would make this cleaner in the kits (suggestions, not
done):

- **Biome Kit / Tree Kit:** tag each material with what it is (`material.userData.kind = 'leaf' | 'bark' | 'rock' |
  'ground' | 'grass'`) so a style doesn't guess from names and alpha settings.
- **Tree Kit:** keep the leaf UV assignment before `#include <project_vertex>` (or document that it comes after).
- **Biome Kit:** check the mushroom models' winding / normals (they face inward).

## Tests

- `node --test biome-styles/tests/maths.test.mjs` (in `npm run test:unit`): palette sizes and no repeats, every palette
  colour matches itself, OKLab picks a green for a green, dither tiles average to the true value and repeat every 4
  pixels, cel bands are flat and never go down, PS1 / pixel snapping lands on the grid within half a cell and pans by
  less than half a cell don't move the picture, every function has its GLSL twin.
- `node --test biome-styles/tests/play.test.mjs`: damping lands on the same value at 30 / 60 / 144 fps and with uneven
  frames; angles ease the short way; stick dead zone; keys (W / arrows forward, A / D sideways, a diagonal not faster,
  Shift runs); gamepad mapping; camera-relative moving (D is screen-right at every yaw, lessons rule 55d); push-out
  (between two rocks too); the boom cut by a trunk, not by a low rock it passes over, cut by a hill, not collapsed when
  he brushes a trunk; snaps in, eases out; separation never pushes the ranger; head bob small, and none when off.
- `node biome-styles/tests/shots.mjs [--styles a,b] [--biomes a,b] [--devices desktop,phone] [--view walk]
  [--hero-styles …] [--cams third,first] [--hero-biomes meadow,temperate_deciduous] [--only hero|styles]` — every
  style × broadleaf wood + mushroom forest, desktop + phone → `shots/` (not committed) + `shots/costs.json`; then the
  hero cameras in 7 styles, standing 9 m from a large animal and walking with the REAL keys (W, then D). Fails if he
  didn't walk, the camera is under 0.2 m above the ground or inside a trunk / rock, his feet or any large animal are more
  than 5-10 cm off the ground, the camera's speed jumps while walking (> 10 %), the boom doesn't come in for a trunk right
  behind him, or Creatures Off still builds anything; plus any console error, a page wider than the phone, or a
  `title=` tooltip. Last runs (2026-11-30): 18 orbit pictures (broadleaf wood, desktop + phone), 28 hero pictures desktop
  (meadow + broadleaf wood × 7 styles × 2 cameras), 8 phone, the region (ink, storybook) and the trunk shots — 0 errors,
  all looked at.

## Files

| File | What it does |
|---|---|
| `index.html`, `css/biome-styles.css` | the page (picture left, panel right; picture on top on a phone, one scroller) |
| `js/main.js` | state, panel, cameras (orbit, presets, fly-through, the snapped flat camera), frame loop, cost readout |
| `js/world.js` | builds the biome / region, sky dome, moods, light, views |
| `js/shared-style/*.js` | the shared pixel-art module games import: `patch.js` (material wrapping, ink weight), `post.js` (targets, passes, shared GLSL), `maths.js` (pure maths + GLSL twins), `band.js` (draw the scene, cel bands), `pixel.js` (Pixel art), `index.js` (the door) |
| `js/hero.js` | the Tabard ranger: load, place, walk / run with colliders |
| `js/play-cam.js` | third / first person cameras; keyboard, mouse, pointer lock, touch, pinch, gamepad; the on-screen stick |
| `js/play-maths.js` | pure: damping, controls mapping, push-out, camera boom, separation, head bob |
| `js/creatures.js` | the Fauna Kit animals for the built biome (Creatures On / Off) |
| (weather) | `js/world.js` `W.weather` + the sky; `js/main.js` the Weather card, `?weather=` / `?season=`, `__bs.weather()`; `tests/weather-shots.mjs` |
| `js/styles/*.js` | the other eight styles and their shared parts (`common.js` re-exports `band.js`) |
| `data/changelog.json` | What's new |
| `tests/maths.test.mjs`, `tests/play.test.mjs`, `tests/shots.mjs` | node tests, screenshots |

## Not done / parked

- **Pixel splats of the biome** — not done (see above); Moonlit ink is the 8th style instead.
- **Real phone measurements** — only this PC's GPU in a phone-sized window; a real phone may run watercolour slowly.
- **Ink hatching is laid on the page**, not on the land: it slides a little as the view turns (the usual "shower door"
  look of screen-space hatching). Hatching fixed to surfaces would need texture coordinates on every kit model.
- **The flat pixel-art view from Overlook** can show a thin strip past the edge of the land at the very bottom.
- **Low-poly trees are still the kit's leaf cards** (flattened colour, flat faces), not true faceted blob canopies —
  those would need canopy shapes from the Tree Kit's plans.
- A shared module for the other styles — waits for the owner's pick (Pixel art is shared since 2026-12-01).
- **Weather in the flat pixel view (2026-12-01):** rain falls round a spot 18 m in front of the view, so the far corners of a
  wide flat view stay dry; the ground mist band, rain curtains and the Tree Kit's puddle sheet are hidden there (they are
  made to be seen from eye height and read as pale pools from above) — the Biome Kit ground draws dark puddles instead. A
  small pale spot of splashes can remain under the centre. No heat shimmer (heatwave = warm light + haze), no ash fall.
- **Round 2 (ranger + animals):** the shared crowd / steering kit had not landed (no shared steering module in git), so
  the animals' separation and push-out are this page's own small versions (`js/play-maths.js`); swap to the kit when it
  lands. Animals don't steer AROUND trunks on purpose (they slide round them when pushed). The ranger has no jump, sword
  or swimming (water is just ground here). Walk / run clips play at their own pace (Tabard doesn't expose the clip speed;
  the walking speeds were picked to match). In first person the body is hidden (no arms or feet in view). Only animals
  with a model are drawn (the 14 "needs a paid model" kinds are not — no stand-ins, rule 77). The animals are planned for
  day, so Moonlit ink shows the day crowd, not bats and owls. Touch was checked only in a phone-sized Playwright window,
  not on a real iPhone.

- **Tools overhaul T2 (2026-12-15)** — What's new moved from the page's own button into the shared tool header (same `data/changelog.json`, same seen marker); Share, Picture, Report a bug (slug `tools`); controller menus wait while the ranger walks.
