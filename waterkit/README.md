# Water Kit (`waterkit/`) — lakes, ponds, rivers, seas and puddles

**Status:** round 1 (K9, 2026-12-04). One kind of water for every game: five kinds of water (river, lake, pond, sea,
puddle), 21 styles (the Biome Kit's 7 river styles read as they are + 14 of its own), four shader styles switchable live
(Realistic, Cartoon, Pixel, Clear) with reflection (off / sky / mirror) and wave (calm / ripples / rolling) switches,
rivers as one seamless ribbon each (a test walks every river for holes and steps), the questions a game asks (height, depth, "am I wading or swimming", which way the river pushes me),
splashes and floating things, three quality tiers, and a review page. **In use:** the Biome Kit / Biome Styles rivers
(the flat green stand-in is gone) and Oathwild's rivers (now continuous ribbons — the grid squares are gone) and marsh pools.
**Play:** http://localhost:8401/waterkit/ (dev; on a phone http://192.168.1.111:8401/waterkit/). Any water in a biome
(2026-12-08): http://localhost:8401/biome-styles/?water=lake&view=shore (Water card: river, pond, lake, sea shore, puddles)
or the Biome Kit page http://localhost:8401/biomekit/?water=sea&wview=shore
**Next:** the owner looks at the styles and says which look right; then the other games (see "Adoption" below:
Roverlands, Lodestar, Larkfield — none changed yet); Net Kit rivers drawn with it.
**Parked:** screen-space reflections (the mirror is planar, one water level at a time); painted foam / caustic pictures (all maps are made in code for now, $0 spent); boats you can steer; water
that flows over a waterfall drop; ice. See "Weak spots".

Owner (2026-12-04, job K9): one shared water kit for the four games that each had their own water (Larkfield,
Oathwild, Roverlands, Lodestar), starting with the Biome Kit rivers.

## What it does

| | |
|---|---|
| **Kinds** | **River** (flows along a path, first point upstream; width and surface per point or a function), **lake** and **pond** (a level and a shape: a polygon or a round wobbly edge), **sea** (a level over a box, waves rolling one way), **puddle** (a few cm over the lowest ground of a dip). |
| **Look** | Depth-tinted colour (shallow → deep over the style's `clarity` metres), the edge fades to nothing (no hard line where water meets bank), foam at the shore (surf lines rolling in on a sea, white caps on crests), gentle ripples that slide downstream with the flow (two copies cross-fading: no stretching), white-water streaks in fast shallow stretches, foam round rocks and at fords, scum and duckweed in slack water, glacial milk, a fake sky reflection (the sky colour, more of it the flatter you look — no second picture), sun glints (Medium / High), the dancing light on a clear shallow bed (High), fantasy glow. |
| **Weather** | Rain rings over all water (two crossing sets on Medium / High) from a rain number 0..1; wind makes the ripples choppier. Hooked to the Tree Kit's ONE weather on the review page, to the Biome Kit weather in Biome Styles, and to Oathwild's weather. |
| **Questions** | `waterAt(x, z, t)` → surface (waves included), depth, metres from the shore, flow (m/s, x and z); `inWater(x, y, z)` → wet, wading, swimming, how far under; `surfaceAt`. The same numbers draw the water (lessons rule 22). |
| **Hooks** | `splash(x, z, strength)` (droplets + a ring on the water), `float(object, { size, drift })` (bobs on the waves, tilts with them, drifts with a river and stops at the bank), `setFlow(on)`, `setQuality(q)`, `warm(renderer, camera)`. |
| **Cost** | One mesh and one material per style in a place; **every style shares one shader per quality** (a style is only numbers), so switching style never builds a shader, and one warm-up covers all water. Low = Lambert lighting (no glints), one ripple layer, one rain layer; Medium = sun glints, two layers; High = + caustics. No mirror pass on any tier. |

## The surface look for big worlds (`js/surface-glsl.js`, W2 2026-12-10)

For a kit or game that draws its OWN water geometry in its own ShaderMaterial (Realm Kit: still water drawn by its
ground pieces, rivers as ribbons — realmkit/README.md "Water (W2)"), the kit's look as plain GLSL functions:
`wsSurface(WsIn) → { col, alpha, n, foam }`. The caller passes its own sky function (`wsSky(dir)`), the camera-relative
position, depth, flow, swell, the style's colours and numbers (clarity, murk, foam, shore foam) and extra white water.

| | |
|---|---|
| **No visible tiling** | the ripple picture (`rippleNormals()`, the same one) is read through a triangle grid of randomly shifted and turned copies (hex tiling, after Mikkelsen 2022 / Heitz & Neyret 2018), blended so the ripples keep their strength; three sizes (26 m wind waves, 9 m, 2.6 m) crossing at angles; `WS_LOW` (phones) reads each size twice without the grid |
| **Flow** | rivers slide their ripples along their flow (two copies half a cycle apart, cross-faded: no stretching), foam streaks in fast water |
| **Far water as roughness** | the ripples a pixel can't hold are averaged by the picture's own mips and their slope variance goes into the roughness of the sun's glitter (a Beckmann highlight) and of the sky's reflection — far water is a bright sheet with a broad sun path, never a dark grid (Bruneton, Neyret, Holzschuch 2010; the idea behind the KSP ocean mods) |
| **The real sky** | the reflection is the caller's own sky colour in the reflected direction (Fresnel, Schlick 0.02) plus a sheen of it at every angle, so blue sky gives blue water |
| **Depth colour, foam** | shallow → deep over the style's clarity; shore foam in a narrow band, surf bands on a sea, white caps far out on a swell, white water where the caller says (rapids, a waterfall's pool); the edge fades to nothing |
| **Rain rings** (opt-in, Realm Kit W5 2026-12-10) | `#define WS_RAIN 1` before the chunk: it declares `uniform float uWsRain` (0 dry … 1 a downpour) and rings ripple out where the drops land (`shader.js` wkRing's sum: one drop per 0.4 m cell, two crossing sets), within ~140 m of the camera (a far pixel cannot hold them). Without the define nothing changes. Realm Kit sets it from its weather (`water.setRain`). |

## Shader styles and switches (owner 2026-12-04)

All live: a uniform per surface, never a shader rebuild, so a game can change them mid-play.
`view.setLook(look, which?)`, `view.setReflections(mode, which?)`, `view.setWaves(mode, which?)` — `which` = a kind
(`'sea'`) or a body id for one surface, nothing for all water. A game with its own geometry:
`material.userData.setMode({ style, reflections })`.

| Look | What you see |
|---|---|
| **Realistic** | colour by depth, Fresnel sky at a low angle, a sharp sun glint, finer ripples |
| **Cartoon** | three flat bands of colour, hard white foam with a darker outline, light in three steps, little white sparkles |
| **Pixel** | everything snapped to 20 cm cells, motion in steps (6 a second), few colours and see-through steps — sits with Biome Styles' pixel art |
| **Clear** | very see-through; the bed and the dancing light on it show (Medium and High) |

| Switch | Options |
|---|---|
| Reflections | **Off**; **Sky** (the sky colour, Fresnel — every tier, the default); **Mirror** — the scene drawn upside down at the level of the water nearest the camera, half size (`view.renderMirror` once a frame), desktop **High only**: on Low / Medium it shows the sky |
| Waves | **As styled** (each style's own swell); **Calm** (no swell, faint ripples); **Ripples** (no swell); **Rolling** (a swell on lakes, ponds and seas too). The vertices move on Medium / High, the crests lean toward each other (Gerstner-style); Low shades the waves without moving them. The height queries follow the switch. |
| Flow | rivers flowing or still (`setFlow`) |

## Rivers: one seamless ribbon

Each river is ONE ribbon down its whole path: the path's corners are rounded (two rounds of corner cutting, widths and
heights carried along), rows every 1.3 m and more where the water falls fast (never over 6 cm a row), columns from bank
to bank and a little under each bank (the edge fades to nothing where the ground comes up), `uv` = (across, metres
along), the flow running along it. On the inside of a bend the surface blends the nearest segments, so there is no
crease. `chunk: 128` cuts it into pieces for a game's tiles; the pieces share their cut row (identical points), so a
tile border never shows a gap, a step or a square. Water writes depth, so where a stream joins a river or a river
meets the sea the overlap draws once, never as a darker doubled patch.

## Styles

Every style, river or not, comes out of `waterStyle(id)` as the same numbers:

| Number | Meaning |
|---|---|
| `shallow`, `deep` | colour at the edge and in deep water |
| `murk` 0..1 | how cloudy (0 = see the bed) |
| `clarity` m | how deep before it shows its deep colour |
| `milk` 0..1 | glacial rock flour: pale, opaque blue |
| `foam`, `shoreFoam` 0..1 | white water (rivers: over stones and riffles; seas: breaking crests) and the white line at the shore |
| `flow` m/s | surface speed (0 = still) |
| `ripple` 0..1, `waves` m, `wavelength` m | small ripples; the swell (half the trough-to-crest height) |
| `scum` 0..1 | duckweed and scum in slack water |
| `reflect`, `caustics`, `glow` 0..1 | sky mirrored at a low angle; light on a shallow bed; fantasy water lighting itself |

- **Rivers** (Biome Kit `data/rivers.json`, read as they are): clear mountain stream, woodland brook, muddy lowland,
  swamp, glacial, desert wash, jungle river. The kit adds only what a river drawer needs (no swell, clarity from murk,
  riffles from the shallows).
- **Lakes and ponds** (`data/styles.json`): clear mountain lake, glacial lake, lowland lake, peat tarn, lily pond, murky
  pond, swamp water, marsh pool, spirit pool (fantasy glow).
- **Seas**: tropical lagoon, temperate sea, cold northern sea. **Puddles**: rain puddle, clear puddle.
- **Lava is not water** and has no style here.
- `styleFor(kind, biome)` picks the style for any of the Biome Kit's 46 biomes (rivers by the Biome Kit's own table).

## Use it

```js
import { createWaterWorld, createWaterView, styleFor } from '../waterkit/js/kit.js';
const world = createWaterWorld({ groundAt });                     // groundAt(x, z) = your ground height
world.add({ kind: 'lake', style: 'clear_lake', level: 2.1, shape: { x: -50, z: -30, r: 24 } });
world.add({ kind: 'river', style: styleFor('river', 'hills').id, path, width: 10, surface: (x, z) => riverY(x, z), obstacles: rocks });
world.add({ kind: 'sea', style: 'temperate_sea', level: 0, bounds: [80, -400, 500, 400], dir: Math.PI });
const water = createWaterView(world, { quality: 'medium' });
scene.add(water.group);
await water.warm(renderer, camera, { scene, into: ['screen'] });  // or ['target'] when drawing through post effects
// every frame
water.update(dt, { rain, wind, sky: fogColour });
// game rules (server too — bodies.js is pure)
const w = world.inWater(hero.x, hero.feetY, hero.z);  if (w.swim) …; if (w.wade) …; push hero by w.flow
```

**A game with its own water geometry** (a terrain grid, like Oathwild): keep your mesh, give it the kit's material and
two attributes — `waterMaterial(waterStyle(id), { quality })`, `waterAttributes(geometry, [depth, shore, flowX, flowZ per
vertex])` — use `gridWater(grid)` to get shore distance and downhill flow from a NaN-for-dry height grid, and call
`tickWater(t, { rain, wind, sky, shine })` once a frame.

## Adoption

| Game / kit | State | What it took / would take |
|---|---|---|
| **Biome Kit / Biome Styles** | **Done.** | `biomekit/js/river-draw.js`: the stand-in material is gone; the river is a kit river body on the same surface the bank plan floats things on, with the planner's stones as white-water obstacles. `biome-styles/js/world.js` passes the weather's rain, wind and horizon colour. The water is marked `bsSkip` so the page's styles keep its see-through edge. |
| **Biome Kit / Biome Styles water scenes** (2026-12-08) | **Done.** | `biomekit/js/water-scenes.js` + `water-draw.js`: a pond, lake, sea shore (beach + surf) or rain puddles on a track (and the river) in any biome, each kind in `styleFor(kind, biome)`; both pages have a **Water** card (Shore / Over the water cameras, a link back here: `?view=<kind>&<kind>=<style>&look=<look>`). Biome Styles sets this kit's look per style (Realistic / Cartoon / Pixel). |
| **Oathwild** | **Done** (`render/ground.js` + one line in `render/weather.js`; play.js and dungeon files untouched). | Rivers: one kit ribbon each from `T.rivers` (the line and surface its swim grid is made from; `riverFromLine`), cut at 128 m into its tiles — the grid's river squares are gone; they wear `mountain_stream`. Marsh pools keep the grid mesh with `marsh_pool` (`gridWater` for shore distance); the Look's water shine drives the kit's extra shine; rain and wind from its weather. `?oldwater=1` = the old water (before / after). Note the Look's "Classic" water is no longer bit-for-bit the old water. |
| **Roverlands** (on hold — not changed) | To do. | `js/client/world-view/water.js` builds one mesh from `world.water` (NaN dry) with its own depth / flow attributes and a sky cube reflection. Swap: keep the mesh, `waterAttributes` with its depth + flow (it already has a per-vertex flow), `waterMaterial(styleFor('river', …))` for the river and `lowland_lake` / `marsh_pool` for the lake and fen pools; `tickWater` each frame. Its sky-cube reflection would be lost (the kit mirrors the sky colour only) unless the scene's environment map is set. ~1 hour + its own browser check. |
| **Lodestar** (not changed) | Palette only. | A 2D pixel-cell world: water is shaded per cell in `js/render/cells.glsl.js` (SH_SHALLOW / SH_DEEP, glints). The 3D kit does not fit; it could read `waterStyle(id).shallow / deep / foam` for its colours and copy the rain-ring and flow-streak maths into its cell shader. Small, but a look change to a live game — owner's call. |
| **Realm Kit** (W2, 2026-12-10) | **Done.** | Its own geometry: the sea / lakes / oasis pools on its CDLOD ground pieces, rivers as ribbons, waterfalls; the kit's styles (`waterStyle`) and `surface-glsl.js` in Realm Kit's own shader (its sky and haze). The Water Kit bodies / views are no longer used there. |
| **Larkfield** (on hold — not changed) | To do after the hold. | `js/client/render/water.js` is a ShaderMaterial with its own sky model (moon glints, stars) for a fixed pixel-art camera. The kit's water would need its moon-path glints first (a `moon` uniform) or Larkfield keeps its reflection and takes only the kit's colours, flow and rain rings. |

## Files

| File | What it does |
|---|---|
| `js/styles.js` | Styles as data (pure): `waterStyles`, `waterStyle`, `styleFor`, `KINDS`. |
| `js/bodies.js` | Bodies and questions (pure, server-safe): `createWaterWorld` (+ `setWaves`), `waveHG`, `gridWater`, `roundPath`, `riverFromLine`, `wobblyRing`, `polyDistance`. |
| `js/shader.js` | The water material (Standard / Lambert + one shader rewrite), the shared numbers `WK`, the ripple normal map made in code, `waterAttributes`. |
| `js/draw.js` | `createWaterView`: one merged mesh per style, splashes, floating things, warm-up. |
| `js/surface-glsl.js` | W2: the surface look as GLSL functions for a caller's own geometry and shader (hex-tiled ripples, flow, far roughness, the caller's sky). |
| `js/kit.js` | The door (everything above + `tickWater`, `waterRing`). |
| `data/styles.json` | Lake / pond / sea / puddle styles and the per-biome tables. |
| `index.html`, `css/waterkit.css`, `js/page.js` | The review page. |

## Tests

- `node --test waterkit/tests/` — styles in range, river styles read unchanged, every biome × kind has a style of that
  kind, wave slopes are the real slopes, lake / river / sea / puddle depth and flow, wading vs swimming, a game grid's
  shore and flow, and every mesh vertex on its body's surface carrying its depth.
- `node --test waterkit/tests/rivers.test.mjs` — no gaps or squares: walks every river every 25 cm at 11 places
  across (a winding river with tight bends, one cut into 40 m chunks, a stream joining a river, and Oathwild's two
  rivers cut at 128 m) and fails on any hole, any point off the river's surface, or any step (the drawn surface
  jumping more than the river itself falls); Oathwild's drawn rivers agree with its swim grid within 10 cm on the play
  area (outside it, the map frame's source cascade is steeper than the 2 m grid can follow).
- `node waterkit/tests/review-shots.mjs` — the review page on desktop + phone: every view, every style, rain, still
  water, a tap splash, each quality; 0 errors, no shader built after showing, frame times → `shots/frames/review.json`.
- `node waterkit/tests/frames-biome-styles.mjs --tag before|after` — Biome Styles River view frame time.
- `node prototypes/oathwild/tests/ui/water-look.mjs` — Oathwild before / after at three water spots, desktop + phone.

## Weak spots

- The sky "reflection" is a colour, not a picture: trees and hills on the far bank are not mirrored.
- The mirror is one flat plane: water at other levels (a river falling past) shows the sky colour while it is on.
- Pixel look snaps the water to 20 cm cells in the world, not to screen pixels; inside Biome Styles' pixel-art post
  pass the two grids differ (the water's cells are finer than the picture's pixels far away).
- Foam round rocks comes from the mesh's points (about 1.3 m apart on rivers), so small stones get round blobs of foam
  rather than a tight wake.
- Waves move the drawn surface but the server sees them only if it asks `waterAt(x, z, t)` with the same clock; Oathwild
  has no waves (its styles have none), so nothing to agree on there.
- One set of shared numbers per page (`WK`): two water views on one page share rain, time and sky.
