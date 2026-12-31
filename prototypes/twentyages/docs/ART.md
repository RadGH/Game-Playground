# Twenty Ages: art brief

A real-time strategy game seen from above (camera 35-60 degrees down, 25-60 m away). 200 units on screen is normal and
900 player units is the ceiling, so every model is low-poly, one draw call, one shared texture.

**Look:** chunky fantasy RTS. Oversized heads, hands, weapons and shoulders; thick simple shapes; strong silhouettes that
read at 40 px tall; warm painted colours. May feel like classic fantasy RTS games. **Never** copy, trace or import a
Blizzard (or any other game's) model, texture or icon, and never open `D:\battle.net` or `references/`.
Everything is made by our own Python scripts in Blender. No paid services.

## Scale and axes
- 1 Blender unit = 1 m. 32 source units = 1 m, so one building cell is 1 m and one terrain tile is 4 m.
- Person 1.8 m tall (heroes 2.1 m). Models stand on Z = 0, centred, facing -Y in Blender (so +Z in glTF).
- Building footprints: `cells` in `data/units.json` (2, 4, 6 or 8 m square). Keep walls inside the footprint; roofs may
  overhang 0.3 m. Buildings are RTS-sized, so a barracks is 4 x 4 m and a town hall 8 x 8 m: shrink the building, not the door
  (doors stay about 1.6 m tall so people still look right beside them).
- Walls and gates: 2 x 2 m cells that must join their neighbours. Make four pieces per tier: `post`, `straight` (along X),
  `gate-closed`, `gate-open`. The game picks and rotates pieces; `straight` meets the cell edge exactly.
- Roads: not models (drawn on the ground).

## Budgets (triangles)
Infantry 500-900, cavalry 1200, machines 900-1500, heroes 1500, bosses 3000, small buildings 600-1200, town halls 2500, walls 150-300,
trees 150-300, props 30-150.

## Texture and colour
- One shared atlas `assets/models/atlas.png`, 1024 x 1024, painted by script (numpy): wood, planks, thatch, tiles, stone, brick, plaster, cloth,
  leather, iron, gold, skin tones, fur, bone, scales, leaves, bark, slime, glow. Visible painted grain and soft gradients, not flat colour
  and not noisy: it must still read when 40 px tall.
- Atlas alpha = team colour mask (0 = normal, 255 = fully the player's colour). Every soldier and building shows team colour on
  a big obvious part (shield, tabard, roof, banner).
- Vertex colour (COLOR_0) = baked soft shading (darker low down and in creases), white elsewhere.

## Animation: rigid parts
No skinning weights. Every vertex belongs to exactly one bone, so the game can draw hundreds of copies in one call.
- Vertex attribute `_BONE` (float, bone index).
- `assets/models/rigs.json`: `{ "<rig>": { bones: [..], fps: 15, clips: { "<clip>": { start, frames, loop, hit } }, frames: <total> } }`, where `hit`
  is the frame a blow lands or a shot leaves.
- `assets/models/rigs.bin`: Float32, little-endian, for each rig in file order, each frame, each bone: 12 numbers (a 3 x 4 matrix by rows) that move
  a rest-pose vertex to its posed place, already in glTF axes (Y up). rigs.json holds each rig's `offset` in floats.
- Rigs: `human` (about 14 bones, one for each hand's weapon), `hero`, `child`, `brute`, `warlord` (the same 16 bones as `human` at other
  sizes), `horse` (horse + rider), `spider`, `spiderling`, `stalker`, `blob`, `machine` (body, wheels, arm), `wagon` (cart + ox). Not made yet: `beast`, `dragon`. Clips: `idle walk attack attack2 shoot throw cast work death` for humans; the ones that make sense for the others. Walks have weight; attacks have a clear wind-up.

## Files
`assets/models/<pack>.glb` with one mesh node per model, named by its id in `data/units.json`, plus `assets/models/manifest.json`:
`{ "<id>": { pack, node, rig, tris, height, attack: "<clip>" } }`. Scripts live in `tools/art/` and rebuild everything with one command.
Several ids may share a model through `{ "same": "<id>", "tint": [r,g,b], "scale": 1.2 }` when they are tiers of one creature.

### Notes for the game's loader
- **Rebuild:** `python tools/art/build.py` (about 4 minutes), or `--only <pack>` for one pack. Preview sheets: `python tools/art/sheets.py <names>`. Both take turns
  with other heavy jobs through `tools/browser-guard.cjs`. If a texture tile moves, `--only` rebuilds every pack by itself.
- **Sizes are final.** Models are made at the size they should appear. Do not also apply `scale` from units.json; only `scale` in the manifest counts.
- **Texture:** load atlas.png without premultiplied alpha (alpha is the team mask, not see-through) and with `flipY = false`. U repeats on wide strips.
- **One-sided:** faces are drawn from one side only; nothing needs double-sided drawing.
- **manifest.json:** `rig: null` = a building or prop that never moves (`_BONE` is 0). `prop: true` = the id is not in units.json. `attack` is null for people who don't fight.
- **rigs.json:** `offset` counts floats, not bytes. `hit: -1` = nothing lands in this clip. Walk clips have `stride`, the metres covered by one loop: play the walk at
  speed / stride so feet don't slide.
- **rigs.bin:** a matrix can have scale 0 (hides a thrown stone or a loosed arrow) or stretch (the slime), so normalise normals after posing.
- **Walls:** `wooden-wall` and `strong-wall` ids point to the `-straight` piece; the pieces are `<tier>-post`, `-straight`, `-gate-closed`, `-gate-open`.
- **Building sites:** props `scaffold-2`, `scaffold-4`, `scaffold-8`, by building size.
- **Things on the ground:** props `item-rock`, `item-wood`, `item-iron`, `item-herb`, `item-firestone`, `item-gem`, `item-chest`, `item-bag` (bag for anything else).
- **Tiers that share a model:** bone-servant-2..10, tower-level (looks at 1, 4 and 7), the bigger slimes, two more rebel towers.

## Batches
1. **Ages 1-6 (done).** People: worker, club-fighter, improved-club-fighter, stone-club-fighter, mace-fighter, stone-thrower, spear-thrower, swordsman, fine-swordsman,
   master-swordsman, archer, improved-archer, settler-wagon, catapult, horseman, warrior (hero). Buildings: wooden-town-hall, stone-town-hall, hut, small-house, house,
   large-house, farm, woodcutters-house, campfire, fire-pit, watch-tower, guard-tower, stone-shooting-tower, foundation, wooden-barracks, improved-barracks, archery-range,
   stables, siege-workshop, science-laboratory, wooden and strong wall and gate pieces, a scaffold for building sites.
   Enemies: troll, troll-berserker, troll-warlord, young-spider, spider, stalker, sludge-minion (3 sizes), rebel-slave, rebel-brute, rebel-poacher, rebel-duelist, dread-captain, night-lord.
   Nature: 4 leafy trees, 2 pines, 1 dead tree, stump, 3 rocks, bush, mushrooms, flowers, lily pads, bones, brazier, crates, ruin column, ruin arch.
2. **Done:** ranger, necromancer, monk, hero-cleric, wizard, trader, 11 mercenaries, bone servants, shopkeepers, townsfolk, quest-giver, child, cargo-wagon; hideout, forge,
   library, temple, storage-crate, traps, healing-ward, tower levels, gold-factory, equipment-camp, obelisk-of-power, rebel guard tower and barracks; ground items.
   **Still to make:** the remaining creeps and rebels, the fortress and the Emperor.
3. Ages 7-13.   4. Ages 14-20.

## Checks before a batch is done
- `tools/art/check.py`: budgets, one bone per vertex, footprints, feet on the ground, every manifest id exists in `data/units.json` (or is listed as a prop), pieces
  of a wall meet with no gap.
- Contact sheets rendered from the game's camera angle at game size AND close up, for every model and one frame of each clip. **Look at them** and fix what is
  floating, clipping, thin, unreadable or the wrong size. Save them in `shots/art/`.
