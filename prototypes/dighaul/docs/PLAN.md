# Dig and Haul: the plan

Owner brief (2026-12-26, after Mine Town): "2 seconds in the bag is full. What bag. Dig and rig doesn't work this way and the tiles are bigger. Can you actually research dig and rig and build another game more like that. Mine mats easy, sending them back to HQ is the hard part. The game you made look like terraria."

Research and lead decisions: `D:\playground\agent\dighaul-checklist.md`. This is an original game in that genre: its own names, look, layers and rules. No combat, nothing that attacks or steals.

## 0. How each Mine Town failure is avoided

| Mine Town | Dig and Haul |
|---|---|
| A person carried ore in a bag that filled in seconds | There is no bag, no inventory and no carrying, anywhere in the rules. The machine cannot pick a lump up. Lumps move only by gravity, by the rig, or (after an upgrade) pushed along a floor by the plough blade. |
| Small tiles (2 m, a person 1 tile wide) | One tile is the size of the machine. A phone in portrait shows 8 tiles across and about 15 down; a desktop about 20 × 12. A lump is a third of a tile. |
| Looked like a block platformer | No walking, jumping figure. A tracked drilling machine moves a tile at a time through a cut-away drawing of the earth: rounded cut edges, bands of strata, a dug-out back wall, chunky outlined machinery that moves (belts run, buckets ride and tip, drill heads spin), warm lamps in the dark. |
| Digging was the slow part, hauling was walking | Digging takes a fraction of a second a tile and ore is everywhere. Money only comes from lumps that reach HQ, and every way of getting them there has a limit you have to plan round. |

## 1. The game in short

You drive a digging machine down from HQ. Running into rock drills it out. Every broken ore tile drops its ore as lumps (3 to 6) that fall, heap at 45°, roll off each other and spill over edges. Lumps are worth nothing where they lie. You build a rig (belts, bucket lifts, chutes, hoppers, platforms, later sorters, splitters and tubes) that carries them to the intake at HQ on the surface. HQ pays for every lump that arrives, keeps it in stock for upgrades, and grows as you build it up. Five layers down, each with its own hauling problem, to the starglass at the bottom.

## 2. The machine

- Moves a tile at a time (drawn smoothly between tiles). Sideways and down are free; up needs a ladder in the tile, or the thrusters (the base machine can hop one tile and hang for a moment, so it can always climb a one-tile step).
- Running into rock drills it. Three drill heads: Auger (soil, clay, gravel), Breaker (stone, shale, bluestone), Cutter (basalt, hot rock, crystal rock: nothing else cuts these). The wrong head is slow. A button swaps heads; a later upgrade swaps them for you.
- Blast charges (an upgrade) clear a block of tiles at once and wreck any rig in the blast.
- Heat in hot rock: a heat bar; at full the drill stops until the machine cools. Cooling upgrades.
- It never dies and never carries anything.

## 3. Lumps

- The world of lumps is a grid three times finer than the tiles (a tile holds 9). A lump falls if the place below is free; on top of another lump it rolls off sideways-and-down if that is free. That gives heaps, spills over ledges and columns of ore dropping down a shaft.
- **Plain soil and clay vanish when drilled** (soft overburden: keeping it would bury every tunnel and hide the ore lumps). **Stone, shale, bluestone, basalt and crystal rock drop rubble**, 2 or 3 lumps a tile, worth 1 credit. Rubble is the price of strip-mining: it rides the same belts and lifts as ore and uses up their room, so digging everything in sight chokes a line. Loose gravel turns wholly into rubble.
- A lump counts only when it enters an HQ intake.

## 4. The rig (hauling is the game)

Every piece is one tile, placed in an open tile inside the signal. Pieces cost credits; taking one down gives back the whole price (owner report #336, R1; it was half).

| Piece | What it does | Limit |
|---|---|---|
| Belt | Lumps on it ride sideways. Drag to lay a run; the drag sets the direction. | One lump per third of a tile; speed by upgrade (1.7 → 5 tiles a second). More than that piles up on the belt and spills off its ends. Burns out in hot rock until Steel belts. Heavy lumps ride at half speed. |
| Bucket lift | A run of lift tiles in one column. The bottom tile is the boot (open: lumps go in from the sides), the top tile tips into the tile beside it. | One lump a bucket, 2 tiles a second, **at most 6 tiles tall** (upgrades: bigger buckets, faster, taller). A taller stack splits into separate lifts, so going up a long way needs transfer points. Stops while its top is blocked. Cannot lift heavy lumps until Heavy buckets. |
| Chute | A slope: lumps slide down and sideways for free. Catches spills. | Only downhill. |
| Hopper | Catches what falls in, holds 12, lets lumps out of the bottom at a set rate (hold / slow / fast). | Overflows over its sides when full. |
| Platform (id `deck`) | A thin floor across the TOP of its tile, flush with the ground (report #340): a crossing over a shaft, a bridge, a floor clay cannot reach. Down drops through it. | |
| Ladder (id `rail`) | The machine climbs it. | |
| Lamp | Light. | |
| Relay | Extends the signal. Must itself stand inside the signal. | Range by upgrade. |
| Sorter (unlock) | A belt with a trapdoor: the kinds you tick drop through, the rest ride on. Rubble by default. | |
| Splitter (unlock) | A belt that drops every second lump: two lines from one. | |
| Tube (unlock) | A closed pipe that carries lumps any way, also up, with no height limit. Its open end sucks lumps from the tile behind it. | One lump a tile; dear. |

**Why these rules** (the reviewers' complaints about the old game were: too easy, no penalty for moving the rig, one shaft with a moving platform does everything, strip-mining skips the rigging):

1. ~~Half back on removal.~~ Owner report #336 (R1): removal returns 100%. Moving a line costs only the time to rebuild it.
2. **Throughput.** A lift carries 2 lumps a second, a belt about 5; drilling drops 10 a second. Lines back up and spill, so hoppers, second lifts and upgrades matter.
3. **Lift height.** Six tiles a lift: a deep line is a zigzag of transfers, each one a place where spills happen.
4. **Signal.** The machine cannot drive, and nothing runs, outside the signal from HQ and its relays. Going deeper means building relays, and losing one stops everything beyond it.
5. **Rubble.** Digging everything floods the line with 1-credit lumps (see 3).
6. **Each layer adds a problem** (see 5): gravel that flows, mud that swallows lumps left on the floor, hot rock that burns belts, hollows that ore falls into.
7. **Heavy lumps** (lodestone, starglass) need better lifts and ride belts at half speed.
8. **Distance.** The best ore is 100 tiles below HQ; the line has to be that long and stay fed.

Not used, and why: power as a separate network (one network, the signal, is enough to learn and to read on a phone); lumps rotting everywhere on a timer (punishes learning; mud does it where it is drawn).

## 5. The layers (a tile is about 3 m)

| Layer | Rows | Rock | Ore | Hauling problem | Mood |
|---|---|---|---|---|---|
| The Loam | 0-21 | soil, stone | coal, copper | The basics: the first belt, the first lift, the lift's height limit, the first relay. | warm brown, day sounds, a low open drone |
| The Gravel Beds | 22-47 | shale, gravel, stone | copper, iron, quartz | Gravel falls when undercut and buries a line in rubble. Sorters, a dump. Needs the Breaker. | grey-blue, dripping cave air |
| The Wet Clay | 48-75 | clay, bluestone | iron, quartz, silver | Lumps left on a clay floor sink and are lost in 20 s. Rig first, then dig: platforms, chutes, hoppers under the ore. | green-ochre, wet |
| The Hot Rock | 76-103 | basalt, hot rock | silver, gold, lodestone, ruby | Belts burn out near hot rock; the machine overheats. Chutes, platforms and tubes do not burn. Heavy lodestone. Needs the Cutter. | black and orange glow |
| The Hollows | 104-135 | crystal rock, great caves | gold, lodestone, ruby, starglass | Open caverns: ore falls into pits, floors are far apart. Thrusters, platforms, long chutes. Starglass at the very bottom. | teal crystal light |

Deep goal: bring home 30 starglass and build HQ up to its last stage.

## 6. HQ, money and upgrades

- Every delivered lump pays its price in credits and goes into HQ's stock of that kind. Pieces cost credits. Upgrades cost credits and stock.
- HQ has six stages (Field station → Depot → Works → Foundry → Deep command → Crown station), each drawn bigger on the surface; a stage opens the next tier of upgrades.
- Upgrades (23 lines, 44 steps since R1; 25 at R0) in three branches. Machine: drill motor, Breaker head, Cutter head, auto head, tracks, thrusters, plough blade, blast charges, cooling, headlamp, scanner. Rig: belt drives, lift motors, bigger buckets, taller lifts, heavy buckets, steel belts, deep hoppers, and the sorter, splitter and tube. Range: HQ aerial, relay power, better prices.
- Upgrades that change how you play: thrusters (rails stop being needed for short climbs), plough (push heaps to a belt), charges, auto head, sorter / splitter / tube, taller lifts.

## 7. Controls

R1 (reports #337-#341): building and driving are one mode. The build bar never stops the machine: on a phone the stick and the head / charge buttons sit above the bar, a tap on the picture places (taken at the tile under the finger as it landed), the stick's finger is not on the picture so it never places. **Lay as I drive** (bar button; L; controller L3) lays the picked piece along the machine's path (pieces.json `lay` / `under`). A drag that starts on a piece of the same kind keeps the bar's direction and turns every piece it crosses (free); one that starts elsewhere takes the drag's way. Each piece in the bar has an info button (I; R3) that opens its card.


- Touch: a stick drives; buttons for Build, Head, Charge. In Build: a tray of pieces; tap a tile to place, drag to lay a run (belts take the drag's direction, lifts go up), Flip, Remove, Move (pan with one finger), two fingers pan and zoom. A ghost shows the price and why a place is refused.
- Keys and mouse: WASD / arrows drive, B build, R flip, X remove, Q head, F charge, H HQ, M map, wheel zoom.
- Controller: stick drives, Y build, A place, X remove (head when driving), LB / RB piece, right stick the build cursor, Select HQ, Start menu.
- Tap any piece for its card: what it is doing, why it has stopped, its switches, Remove.

## 8. How it is built

`js/sim` is the whole game as a pure fixed-step simulation (30 a second, seeded) that node tests play. `js/render` draws it on one 2D canvas: rock painted in code per kind, a light map that darkens with depth, lamps, machinery as outlined shapes. `js/ui` is the HUD, build tray, HQ window, map and menus (UI Kit windows, shared What's new, Credits, reports). Numbers live in `data/` (`materials.json`, `pieces.json`, `upgrades.json`, `tuning.json`).

## 9. Stages

1. Plan (this file). 2. Machine, digging, lump physics. 3. Rig pieces and delivery. 4. HQ, money, upgrades. 5. Range, layers, hazards. 6. Menus, polish, look pass, tests, listings.
