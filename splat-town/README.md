# Splat Town

**Status:** temporary experiment, 2026-11-30 — a town you walk around in, drawn entirely in Pixel Splats. No enemies,
no spells, no saving: it exists to see how the splat look holds up as the graphics of a whole isometric game.
**Play:** http://localhost:8401/splat-town/ (dev) · http://localhost:8400/splat-town/ (stable, once published) · phone on
the LAN: http://192.168.1.111:8400/splat-town/
**Next:** owner looks and decides whether the splat look is worth a real game (and which parts to keep).
**Parked:** see "Not done / parked" below.

Owner, 2026-11-30: *"create a brief prototype using the Pixel Splats system we developed to develop sprites for a game
like diablo 2, using Tabard model system, our new tree and house kits. Just a simple town you can walk around in.
Enemies and spells not needed at this time. It is just a temporary experiment to try using the "Pixel splat" as graphics
in a game."*

## What you see

A small vale town from the House Kit (one main street, a side street, a cobbled market square with a fountain and
stalls, an inn, chapel, smithy and stable), 46 Tree Kit trees and bushes, grass blades, and nine Tabard people: you
(a knight) and eight villagers who wander between doors and the square, stop, and chat. The camera is the classic
fixed 2:1 isometric view and follows you.

Every one of those things is a cloud of **square splats**, each carrying its own colour, surface direction and how
metal / rough it is — the Pixel Splats idea (`avatar-3d/pixelsplat/`) — lit live every frame and snapped to a fixed
pixel grid. Only the ground is an ordinary flat surface (drawn into the same pixel grid, so it matches).

Controls: click or tap the ground (hold to keep walking — the hero runs, finding a way round houses), WASD / arrow
keys, a gamepad's left stick. ☰ Menu: pixel size (3-6 screen pixels per splat), camera distance (near / middle /
far), time of day (or let the day pass — 24 minutes a day, the townsfolk's pace), shadows, wind, small palette, grass blades, and live numbers
(frames a second, splat counts, the size of the pixel picture).

Address options: `?draw=splats|pixel|smooth&pix=3..6&zoom=near|mid|far&hour=0..24&clock=1&shadows=0&grass=0&poster=1`.
Settings are remembered in the browser.

## Townsfolk with whole days (2026-12-04, Schedule Kit K5)

The villagers are no longer eight random wanderers: twelve townsfolk live a day from the **Schedule Kit**
(`shared/schedule.js`, `schedulekit/README.md`). The town's houses, stalls, fountain and bench become lots and anchors
(`housekit settlementFromBuild`), so the inn, the chapel, the smithy, the stable and the baker's have staff on their hours,
three traders work the market stalls on market days (Tue / Fri / Sat — `?day=4` is a Friday), and the rest run errands,
shop, eat at the inn, chat round the fountain, read on the bench, go to the chapel on Sunday and go home to bed. They walk
the town's own A* routes; near you they are Crowd Kit walkers (they step round each other and round you); inside a
building they are hidden. Their clips are Tabard's (hammering at the smithy, eating, reading, praying, chatting — loaded
with `addAnims`). The ☰ menu's **Townsfolk** list says who is doing what. The clock: "Let the day pass" now runs at
24 minutes a day (it was 4) so walking looks like walking; "Hold the time" keeps them within an hour of the chosen hour.
Address: `?day=0..6` (day of the week, Monday first).
**Dressed by job (2026-12-04, Tabard O6):** each townsperson wears the clothes of their job from Tabard's town & trades
wardrobe (`avatar-3d/tabard/js/trades.js dressFor`): the smith a leather apron and hammer, the baker white with a rolling
pin, the priest vestments, the traders a merchant's doublet, the groom shirt and braces with a pitchfork, residents everyday
town clothes — each in one of the outfit's colours (was a handful of armour sets).

## Draw with: splats or 3D models (owner 2026-11-30)

*"Can we have a toggle that switches to real 3d models instead of splats, to swap between splat mode and regular?"* —
☰ Menu → **Draw with**: **Splats** · **3D models, pixelated** (the ordinary models drawn into the same small picture and
blown up — the usual "pixel filter") · **3D models, smooth** (full size, edge smoothing). Same town, same people (the
Tabard meshes the splats follow), same time of day and hero light. `js/models.js` builds it the first time it is asked
for (a few seconds): the House Kit's own meshes for the same description + seed, `treekit makeTree()` for every tree
with the splat tree's species, seed, height, place and turn (so the models show the kit's real leaf tufts, bark
pictures and wind), and a painted ground picture of the splat ground's grass, dry patches and cobbles. Light: a three.js
sun with its shadow map, a sky/ground fill and a point light on the hero, all copied from the splat lighting every frame
(× π, as three.js's Lambert divides by π); the models are drawn in linear light and the screen pass gives them the same
filmic curve, gamma and small palette as the splats. Measured on the same spot: day within ~5 % brightness, night about
equal. About 335 k triangles in ~280 draw calls, 60 fps here.

Comparing the two found one splat bug, fixed: the House Kit's tints are vertex colours, which three.js multiplies in
linear light; the sampler multiplied them in sRGB, so every tinted wall came out darker than the kit draws it.

## How it works

| Piece | File | How |
|---|---|---|
| Sampler | `js/splats.js` | Splats over triangles by area (a running remainder, so small triangles get their share) and spread inside each triangle by the R2 low-discrepancy pattern, not at random: ~2.2 splats per pixel cell cover ~98 % of cells (the demo's random sampling needed ~4× the cells). Positions in floats, normal / colour / metal / rough / wind in bytes — ~22 bytes a splat. |
| Back faces | `js/splats.js keep` | The camera never turns, so a splat facing away from it can never be seen: dropped while sampling (about half of every house and tree). |
| Houses | `js/world.js` | `createHouseKit().build()` with streets, landmarks and props; each 20 m chunk mesh becomes one splat cloud. The kit's painted atlas is read back and every splat takes the colour under it with the kit's own tile + repeat rule, times the part's tint. |
| Trees | `js/world.js treeSplats` | `buildStoryTree()` — the bark mesh becomes splats; the plan's leaf clumps become lumpy balls of splats in the species' leaf colours (`treekit/data/leaves.json` palettes) with the kit's canopy shade (darker inside and under, lighter on the rim). Splats inside another clump are never made. The kit's leaf tufts are camera-facing cards, which would give flat squares of splats — so they are not used. |
| Grass | `js/world.js grassPatch` | Little columns of splats, dark at the root, bright at the tip; tips sway in the wind. Not on lanes, the square, houses or trunks. |
| People | `js/actor.js` | A Tabard character (`createTabard`, a set from `items.json`) is sampled once; each splat keeps the bone weights of its triangle's nearest corner, and the vertex shader moves it with the skeleton every frame — the same formula a skinned mesh uses. Props on bones (helm, sword, shield, hair) are rigid "bones" of their own. **This removes the original post's main limit (everything static).** |
| Light | `js/shade.js` | One lighting function for everything (the demo's: GGX highlight, sky/ground fill, sky reflection) + the sun's shadow + the hero's light radius (it matters at night) + wind. |
| Shadows | `js/main.js` | A 2048² depth map from the sun around the hero, with every splat drawn into it as a small square — splats shadow splats. Moved by whole texels so shadow edges don't crawl. |
| Pixel grid | `js/main.js` | Everything is drawn into a small picture (screen ÷ pixel size) where one splat = one point = one pixel, then blown up with hard edges. The camera only moves by whole pixel cells, so a still house keeps exactly its pixels while you walk past it. |
| Walking | `js/world.js walkMap` | A 0.5 m grid from the kit's collision boxes and the tree trunks; A* with corners cut; walkers slide out of walls. |
| Through walls | `js/actor.js xray` | The hero is drawn a second time where something is in front of them, as a flat gold shape. |

Numbers (this PC, RTX 3080 Ti, 1280×760): middle distance, 4 px → **8.4 M town splats**, 60 frames a second, about
10 s to build. Near + 3 px → 27 M splats (still 60 fps here, but heavy on memory). A phone (390×780, 3-4 px, the camera
keeps at least 1.2 × its height across) → ~1.7-3 M splats. Each villager is 2-8 k splats.

Tests: `node --test splat-town/tests/splats.test.mjs` (cover, back faces, colours / see-through, same seed, matrix,
skin hook, leaf balls, material guess, walk map). Pictures: `node splat-town/tests/shots.mjs [--phone] [--quick]` →
`shots/` (day, a walk, the 3D models pixelated + smooth, dusk, night, near 3 px, far 6 px).

## What it shows about the look

- Houses read beautifully: the painted atlas turns into hand-placed-looking pixels, roof tiles and timber stay crisp,
  and nothing crawls while you walk (the camera moves by whole cells).
- People are small at Diablo-like distances (30-50 pixels tall); the gear's colours and the steel highlights still
  read. Near distance shows them best.
- Live light is the big win over baked sprites: time of day, shadows that fall across splats, and the hero's light at
  night all come for free — a sprite game would need every frame drawn for each light.
- The cost is memory: millions of splats for a small town. A real game would stream chunks around the player and pick
  a fixed pixel size and distance.

## Not done / parked

- **Capes and tabards are left off** the outfits: they are real cloth that bends every frame, and splats taken once
  would freeze them stiff. Hair physics and face expressions are frozen for the same reason.
- No enemies, spells, inventory, NPC talk, sound, saving, What's new — not asked for (a temporary experiment).
- Changing pixel size or distance samples the whole town again (a few seconds); a game would choose one.
- No splat streaming: the whole town is in memory at once.
- About 2 % of pixel cells can be empty on a surface square to the camera (2.2 splats per cell); not visible in the
  pictures, and closing them costs ~40 % more splats.
