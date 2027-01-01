# Twenty Ages: art brief

A real-time strategy game seen from above (camera 35-60 degrees down, 25-60 m away). 200 units on screen is normal and
900 player units is the ceiling, so every model is low-poly, one draw call, one shared texture.

**Look:** chunky fantasy RTS. Oversized heads, hands, weapons and shoulders; thick simple shapes; strong silhouettes that
read at 40 px tall; warm painted colours. May feel like classic fantasy RTS games. **Never** copy, trace or import a
model, texture or icon from any other game, and never open the private source folders.
Everything is made by our own Python scripts in Blender. No paid services.

## Scale and axes
- 1 Blender unit = 1 m. 32 source units = 1 m, so one building cell is 1 m and one terrain tile is 4 m.
- Person 1.8 m tall (heroes 2.1 m). Models stand on Z = 0, centred, facing -Y in Blender (so +Z in glTF).
- Building footprints: `cells` in `data/units.json` (2, 4, 6 or 8 m square). Keep walls inside the footprint; roofs may
  overhang 0.3 m. Buildings are RTS-sized, so a barracks is 4 x 4 m and a town hall 8 x 8 m: shrink the building, not the door
  (doors stay about 1.6 m tall so people still look right beside them).
- Walls and gates: 2 x 2 m cells that must join their neighbours. Make four pieces per tier: `post`, `straight` (along X),
  `gate-closed`, `gate-open`. The game picks and rotates pieces; `straight` meets the cell edge exactly.
- Roads: drawn on the ground. The `road` model is only for the build button's picture.
- From the game camera (about 22 pixels to a metre) heads and hand-held weapons get lost, so pack.py makes them bigger (`BOOST`: heads about 1.2x, weapons 1.2-1.3x).

## Budgets (triangles)
Infantry 500-900, cavalry 1200, machines 900-1500, heroes 1500, bosses 3000, small buildings 600-1200, town halls 2500, walls 150-300,
trees 150-300, props 30-150. Soldiers from age 7 on carry more kit: 1200 (riders 1350). Machines, aircraft, robots, towers and factories of the last
ages 1300; laser wall pieces 350; wild monsters and rebels 1250-1500 (ancient dragon 1700, the Devil 3000). The exact limits are in `tools/art/check.py`.

## Texture and colour
- One shared atlas `assets/models/atlas.png`, 1024 x 1024, painted by script (numpy): wood, planks, thatch, tiles, stone, brick, plaster, cloth,
  leather, iron, gold, skin tones, fur, bone, scales, leaves, bark, slime, glow. Visible painted grain and soft gradients, not flat colour
  and not noisy: it must still read when 40 px tall.
- Atlas alpha = team colour mask (0 = normal, 255 = fully the player's colour). Every soldier and building shows team colour on
  a big obvious part (shield, tabard, roof, banner).
- Vertex colour (COLOR_0) = baked soft shading (darker low down and in creases), white elsewhere. Some parts also carry a **colour** there: grey textures
  (`scales`, `slimegrey`, `wing`, `panel`, `camo`) are coloured per model this way, so one texture makes a red and a blue dragon. In a script: `with tinted(panel=(r, g, b)):`.

## Animation: rigid parts
No skinning weights. Every vertex belongs to exactly one bone, so the game can draw hundreds of copies in one call.
- Vertex attribute `_BONE` (float, bone index).
- `assets/models/rigs.json`: `{ "<rig>": { bones: [..], fps: 15, clips: { "<clip>": { start, frames, loop, hit } }, frames: <total> } }`, where `hit`
  is the frame a blow lands or a shot leaves.
- `assets/models/rigs.bin`: Float32, little-endian, for each rig in file order, each frame, each bone: 12 numbers (a 3 x 4 matrix by rows) that move
  a rest-pose vertex to its posed place, already in glTF axes (Y up). rigs.json holds each rig's `offset` in floats.
- Rigs: `human` (about 14 bones, one for each hand's weapon), `hero`, `child`, `brute`, `warlord` (the same 16 bones as `human` at other
  sizes), `horse` (horse + rider), `spider`, `spiderling`, `stalker`, `blob`, `machine` (body, wheels, arm), `wagon` (cart + ox), `sentinel`, `guard`, `general`, `emperor`
  (`human` 1.5, 1.75, 2 and 3.5 times bigger), `gunner` (a soldier with a long gun; robots use it too), `horsebow` (a rider who shoots), `fieldgun` (a wheeled gun that kicks back), `dragon` (hovers and flaps, breathes),
  `tank` (three axles, turret, gun: also the trucks and the motorbike), `copter`, `jet`, `airship`. Clips: `idle walk attack attack2 shoot throw cast work death` for humans; the ones that make sense for the others. Walks have weight; attacks have a clear wind-up.

## Files
`assets/models/<pack>.glb` with one mesh node per model, named by its id in `data/units.json`, plus `assets/models/manifest.json`:
`{ "<id>": { pack, node, rig, tris, height, attack: "<clip>" } }`. Scripts live in `tools/art/` and rebuild everything with one command.
Several ids may share a model through `{ "same": "<id>", "tint": [r,g,b], "scale": 1.2 }` when they are tiers of one creature.

### Notes for the game's loader
- **Rebuild:** `python tools/art/build.py` (about 6 minutes), or `--only <pack>` for one pack (add `check` to check just those packs). Preview sheets: `python tools/art/sheets.py <names>`. Both take turns
  with other heavy jobs through `tools/browser-guard.cjs`. If a texture tile moves, `--only` rebuilds every pack by itself.
- **Sizes are final.** Models are made at the size they should appear. Do not also apply `scale` from units.json; only `scale` in the manifest counts, and
  **any** entry can have one (its own model or a shared one): dragons, beetles, tanks, robots and rebels use it so that one skeleton fits many sizes. `height` is before scaling;
  a scaled walker covers `stride` x `scale` metres per loop.
- **Flying things** are modelled near the ground (lowest point about z = 0) and lifted by the game; their death clips end lying on the ground.
- **Texture:** load atlas.png without premultiplied alpha (alpha is the team mask, not see-through) and with `flipY = false`. U repeats on wide strips.
- **One-sided:** faces are drawn from one side only; nothing needs double-sided drawing.
- **manifest.json:** `rig: null` = a building or prop that never moves (`_BONE` is 0). `prop: true` = the id is not in units.json. `attack` is null for people who don't fight.
- **rigs.json:** `offset` counts floats, not bytes. `hit: -1` = nothing lands in this clip. Walk clips have `stride`, the metres covered by one loop: play the walk at
  speed / stride so feet don't slide.
- **rigs.bin:** a matrix can have scale 0 (hides a thrown stone or a loosed arrow) or stretch (the slime), so normalise normals after posing.
- **New texture tiles** go at the end of `cells()` in atlas.py and into `SMALL`: then no older tile moves and no older pack is rebuilt. One half-size place is left.
- **Team colour:** the packs `biomes`, `keep` and `camp` have none, so they look the same for every player.
- **Ground:** `python tools/ground.py` paints `assets/ground/ground.webp` (the first 16 grounds); `python tools/ground.py 2` paints `ground-2.webp` + `ground-2.json` (16 more, same layout: 4 x 4 tiles of 512 px).
  `ice-rock`, `red-rock`, `basalt`, `sand-rock` and `moss-rock` have level layers for cliffs: keep the picture's up direction pointing up the slope.
- **Walls:** `wooden-wall`, `strong-wall`, `reinforced-wall`, `steel-wall` and `laser-wall` ids point to the `-straight` piece; the pieces are `<tier>-post`, `-straight`, `-gate-closed`, `-gate-open`.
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
3. **Done, ages 7-20 and the enemies:**
   - The fortress: Emperor Morvane, the general, the advisor, royal guards, the emperor's guard, royal wizard, demolisher, dark sorcerer, rift mage, rebel warlord. (`fortress.py`)
   - Towns: theatre, church, tavern, marketplace, apartment, villa, mansion, fire department, steel town hall, better towers and walls, later soldiers, riders and guns. (`empire.py`, `power.py`)
   - Wild: 4 dragons, 3 beetles, stalkers, spider queen, 7 more sludge colours, guardians, wraiths, skeletons, troll chief, the Devil. (`wild.py`) The rebel line, 19 kinds. (`rebels.py`)
   - Modern to future: tanks, guns, vehicles, aircraft, soldiers, robots, towers, coils, laser walls, factories. (`modern.py`)
4. **Done, random maps** (all props, no skeleton; scripts `biomes.py` and `keep.py`; limits in `check.py`):
   - Pack `biomes`. Snow: `snow-pine-1/2`, `snow-tree`, `snow-rock-1/2`, `ice-crystal`. Autumn: `maple-1/2`, `fallen-log`. Desert: `cactus-1/2`, `palm-1/2`, `dry-bush`, `sand-rock-1/2`.
     Savanna: `acacia-1/2`, `red-rock-1/2`, `termite-mound`. Marsh: `willow`, `mangrove`, `reeds`, `swamp-stump`. Jungle: `jungle-tree-1/2`, `banana-plant`, `fern`. Ashland: `ash-tree-1/2`, `basalt-1/2`, `ash-vent`.
   - Pack `keep`, the Emperor's fortress: `keep-wall` (x = -2 to +2), `keep-gate` (x = -4 to +4, way through 5 m wide and 4 m high), `keep-tower` (covers wall ends and corners), `keep-hall`,
     `keep-banner`, `keep-spikes` (x = -2 to +2, points lean to the front), `keep-brazier`, `keep-statue`. Fronts face -Y. The sheet `keep-built` shows a whole fortress put together.
   - Pack `camp`, the refugee camp: `camp-tent-1/2`, `camp-well`, `camp-cart`, `camp-fence` (x = -2 to +2).
5. **The expansion** (`sea.py`; ids are props until they are in units.json):
   - Pack `sea`, no skeletons: the water's surface is Z = 0 and hulls go 0.3-1 m below it (ids in `SUNK` in registry.py may). `fishing-boat`, `transport-ship`, `trade-ship`, `war-galley`, `war-cog`, `pirate-ship`, `galleon`, `ironclad`, `destroyer`,
     `battleship`, `missile-cruiser`, `sea-serpent`. Bows face -Y. `harbour`, `harbour-stone`, `harbour-steel`: 4 x 4 m on land, a jetty 5 m beyond it to the front at Z = 0.35, piles down to -1.5. Sheets: `boats`, `warships`, `harbours` (each also `-back`), `sea-game`.
   - Pack `plus` (`plus.py`), no skeletons: `wonder` and `lair` (8 x 8 m), `granary`, `bank`, `school`, `sawmill`, `park`, `gold-mine`, `lumber-camp`, `old-shrine`, `village-hall` (4 x 4), `well`, `statue`, `beacon`, `portal` (2 x 2), `flag-post` (2 x 2 base, its flag reaches 2.3 m out),
     `treasure-chest`, `relic`, `supply-crate`, `rift` (the hostile `portal`), `felled-stump` (chips round it; `stump` in `nature` is the mossy one of the marshes), and the neutral homes `village-hut-a`, `village-hut-b` (4 x 4, no team colour). Footprints for ids that are not in units.json are in `CELLS`. Sheets: `plus-big`, `plus-town`, `plus-small` (each also `-back`), `plus-game`.
   - Pack `plus-units` (`plusunits.py`). Clip for hitting in brackets: `king` (attack; sheets `king`, `king-game`), `pikeman` (attack), `crossbowman` (shoot), `banner-bearer` (cast), `engineer` (work), `grenadier` (throw), `battering-ram` (attack), `trebuchet` (shoot), `war-elephant`, `mount-wolf`, `companion-wolf`, `companion-bear`, `companion-hawk`, `boar`, `bear` (attack);
     without one: `mount-horse`, `deer`, `trade-caravan`, `refugee`. New skeletons: `wolf`, `bear` (the boar too) and `elephant` from one `quad_rig`, `hawk` (its flying height, 1.75 m, is in the clips), `piker` (a person with an upright pole that is levelled to thrust), `trebuchet`, `ram`.
   - Pack `plus-people`, people of the world known by their outline: `npc-trader`, `npc-weaponsmith`, `npc-armorsmith`, `npc-merchant`, `npc-captain` (attack) on `human`; `npc-priestess`, `npc-quest` on `piker`, so the staff stands upright. Their colours are their own, not the team's.
     Sheets: `plus-soldiers`, `plus-engines`, `plus-beasts`, `plus-people` (each also `-back`), `clips-plus`, `clips-plus-big`, `plus-people-clips`, `plus-units-game`, `plus-people-game`.
6. **No model on purpose:** `spawner`, `hero-start` and the `helper-*` ids are invisible helpers.

## Checks before a batch is done
- `tools/art/check.py`: budgets, one bone per vertex, footprints, feet on the ground, every manifest id exists in `data/units.json` (or is listed as a prop), pieces
  of a wall meet with no gap.
- Contact sheets rendered from the game's camera angle at game size AND close up, for every model and one frame of each clip. **Look at them** and fix what is
  floating, clipping, thin, unreadable or the wrong size. Save them in `shots/art/`.
