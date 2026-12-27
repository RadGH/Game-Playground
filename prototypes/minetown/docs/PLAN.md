# Mine Town: plan

Owner (2026-12-26), verbatim: "Separately make another game using Fable like the old school dig n rig game which evolves
as you progress and mine materials with upgrades and several structures and many unlocks. Make it different and
interesting, no combat just digging and logistics"

## 0. Rulings

- Name **Mine Town**, slug `minetown` (lead: no game with this exact title found, 12-26).
- An ORIGINAL game in the dig-and-build genre. Nothing from any other game: no names, characters, art, levels or look.
- **No combat.** Hazards are things to plan round; nothing kills the miner.
- The heart is **digging and logistics**: a lump of ore is a real thing that has to travel from the face to the town.
- It **evolves**: each era changes how you play, not only the numbers.
- Every texture and sound is made in code or comes from the Sound Lab. No fal.ai, no other games' assets.
- Phone first (portrait and landscape), then mouse + keys and a controller. Saves on the device, export / import.

## 1. Research note: why the genre works, and what this one does differently

What makes dig-and-build games fun (the side-view "dig down, haul up, upgrade" family, and the factory / logistics family
they overlap with):

1. **The pull of depth.** Every metre down is new: a colour change in the rock, a vein you can only half see. The best
   ones make each layer look and behave differently, so "what is under this?" never goes away.
2. **The round trip.** A small bag and a long climb make every load a small decision: one more lump, or turn back?
3. **Upgrades you feel.** A better pick is felt in the hand at once; rock that took four seconds takes one.
4. **Automation as relief.** The chore you have just got tired of (the climb with a full bag) is exactly what the next
   machine removes. Then the machine brings a new, more interesting chore (keeping it fed, powered, dry).
5. **A place that shows your progress.** Going back up to a camp that has become a town is the reward screen.

Where these games usually go flat: the material teleports (a bag that empties into a number), the surface is a shop
menu, upgrades are only bigger numbers, and hazards are health bars.

**What Mine Town does differently**

- **Lumps are real.** Ore breaks out as lumps that fall, heap up, slide down chutes, ride belts, wait in hoppers, go up
  in a bucket and tip out at the depot. Gravity is free haulage: dig so that ore falls toward the hoist.
- **The line is the game.** A good mine is one where nothing is carried twice. Hoist depth, belt power, cart size and
  where the coal for the engine comes from are the real decisions.
- **Four eras, four ways to play.** Camp: you dig and carry by hand. Steam: you build fixed haulage and stop carrying.
  Electric: machines dig; you plan lines, power and sorting. Deep works: heat, long hauls and machines that tunnel.
- **Hazards are plans, not damage.** Soft ground needs props, water needs pumping (and is then useful), gas needs safe
  lamps or a vent, the deep is hot. Every one shows itself before it bites, and none of them kills.
- **The town is the score.** Deliveries build real buildings on the surface: a camp of tents becomes a lit town with a
  clock tower, and the last delivery lights the Beacon.

## 2. The world

- Side view. One tile is 2 m. The world is 144 tiles wide (288 m, so every project has its own plot on the surface) and 232 tiles deep (464 m) under 16 rows of sky.
- The miner is 1.8 m tall and fits a one-tile tunnel. He walks, steps up one tile, climbs ladders, wades and swims.
  He cannot jump: getting back up is something you build (ladders, a lift) or cut (up and sideways together digs a step and climbs it, so he is never stuck in a pit).
- Zones (depth in m): Topsoil and clay 0-36 · Limestone 36-124 · Granite 124-220 · Basalt 220-300 ·
  Hot rock 300-390 · Crystal deep 390-456 · bedrock.
- Rock: soil, clay, gravel, sandstone, shale, limestone, granite, basalt, hot rock, crystal rock, obsidian, rubble.
  Soft kinds (soil, clay, gravel, shale, rubble) fall in when dug too wide without props.
- Materials by depth, each with its own behaviour:
  stone (everywhere, building) · clay (bricks) · coal (fuel; gas pockets sit beside it) · copper · iron ·
  silver · quartz (glows; shatters if it falls far, so it wants chutes and belts) · gold (heavy: 2 bag places) ·
  obsidian (made where water meets lava) · ruby (hot zone) · heartstone (the deepest; heavy; lights the Beacon).
- Pockets: water caves, gas pockets, lava pockets, open caverns. Wet, stained or glowing rock shows them from outside.

## 3. Moving material (the logistics)

Lumps are items in the tile grid: they fall, rest in heaps (8 to a tile, then they spill sideways and pile up), and are
moved by whatever they land in.

| Structure | Era | What it does |
|---|---|---|
| Ladder | 1 | The miner climbs |
| Timber prop | 1 | Holds soft roof up |
| Torch · Lantern · Electric lamp | 1 · 2 · 3 | Light. A torch is a flame (gas!), a lantern is safe, a lamp needs power |
| Plank floor | 1 | A floor to stand on; lumps rest on it; you can drop through |
| Chute | 1 | Lumps slide down and sideways. Gentle on quartz |
| Winch · Steam hoist · Electric lift | 1 · 2 · 3 | A bucket in a shaft: fills at the bottom, tips out at the top. The steam hoist and the lift also carry the miner |
| Steam engine · Generator | 2 · 3 | Burn coal, make power. On the surface they take coal from the yard; underground the coal must reach them |
| Drive line | 2 | Carries power from machine to machine |
| Conveyor belt | 2 | Lumps ride sideways. Needs power |
| Hopper | 2 | Holds lumps and lets them out below |
| Rail · Tip stop · Cart | 2 | A cart runs between the far end (loads) and the tip stop (tips over the edge) |
| Pump · Pipe | 2 | Lifts water out; piped to the surface it fills the town's tank |
| Fan | 2 | Clears gas round it |
| Blasting charge | 2 | Breaks a 3 by 3 block of rock |
| Belt lift | 3 | A belt that goes straight up |
| Sorter | 3 | A belt that drops one chosen material through |
| Drill rig | 3 | Bores a shaft straight down and brings up what it cuts |
| Cooler | 4 | Keeps the hot deep workable round it |
| Tunneller | 4 | Drives a tunnel by itself, trailing its own power line |
| Tube | 4 | Shoots lumps straight up to the yard |

Power: machines joined by touching or by drive line share one supply. Short of power, everything on that line slows.

## 4. The town (processing, selling, growing)

- The **Depot** in the mine yard takes every lump that reaches it into the yard's stock.
- **Orders** at the trader ask for goods and pay well; surplus sells at the plain price; auto-sell per good later.
- **Works** turn goods into better goods: Brick kiln (clay + coal → brick), Smelter (ore + coal → bars; later steel,
  glass), Workshop (wire, machine parts), Gem cutter. Each recipe can be switched on or off.
- **Projects** are the long arc: each one costs goods and coins, puts a real building on the surface and unlocks
  structures, recipes or outfitting. Four of them open the next era.
- **Outfitter**: pick, bag, lamp, boots, canary, cooling vest; and machine upgrades (hoist, belt, cart, engine, pump,
  furnace, drill bits).

## 5. Hazards (plan, don't die)

| Hazard | The tell | The answer |
|---|---|---|
| Cave-in | Soft roof wider than it can span cracks, drops dust and creaks for seconds first | Props; narrow headings |
| Gravel | Looks loose; falls the moment it is undercut | Dig it from the side or from above |
| Water | Damp, dripping rock round a water cave | Drain it down a sump, pump it out; the tank is useful later |
| Gas | Stained, hissing rock; a canary warns; the haze is visible | Safe lamps, a vent to the sky, a fan. Flames set it off |
| Heat | A heat bar below 300 m; haze and red rock | Cooling vest, coolers, standing in water |
| Lava | Glowing cracks | Keep clear; pour water on it to make obsidian |
| Hard rock | "Too hard for this pick" | A better pick, a charge, the drill rig |
| Dark | You only see ore where there is light | Lamps along the workings |

Being caught in a fall or a blast knocks the miner down for a moment and spills his bag. Nothing else.

## 6. Controls

- Touch: a stick (left) walks, climbs and digs; **Drop** empties the bag; **Use** rides a lift; **Build** opens the tray.
  In Build: tap or drag to place, two fingers pan and zoom.
- Keys + mouse: A D / arrows walk, W S climb and dig up or down, Space drop, E use, B build, R turn the piece,
  X remove, T town, M map, wheel zooms; click a tile beside the miner to dig it.
- Controller: left stick moves, A use, X drop, Y build (right stick moves the build cursor, LB / RB pick the piece).

## 7. Stages (a commit each)

1. Plan (this file, the checklist).
2. Core: world, miner, digging, lumps, bag, depot, the painted world and its light, save.
3. Logistics: every hauling structure, power, water.
4. Town: stock, orders, selling, works, projects, the surface that grows.
5. Upgrades, unlocks, the four eras, goals.
6. Hazards: cave-ins, gas, heat, lava.
7. Menus (☰, Settings, Graphics, How to play, What's new, Credits, reports), polish, the look pass, tests, shots.

## 7b. What R0 built (2026-12-26)

All seven stages. Differences from the plan above: the claim is 144 tiles wide; processing underground is the sorter and the hopper only (the crusher and washer became the Pump house rule: water in the tank makes every works a quarter quicker); the tunneller trails its own drive line; a lamp shows two or three tiles into the rock.

## 8. Guessed (the owner can overrule any of these)

- One miner, no helpers underground; townsfolk are scenery.
- Building is instant anywhere you have seen, paid from the yard (no carrying timber down by hand).
- No fall damage, no drowning, no deaths.
- Surface works run from the yard's stock (carters are scenery); the underground chain is fully physical.
- One save per device, autosaved; export / import as a file.
- No leaderboard (not asked for; none built).
