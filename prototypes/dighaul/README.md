# Dig and Haul

**Status:** 2026-12-30: sound comes back after switching apps on an iPhone (`shared/audio-wake.js`; checked with `tools/sound-wake.mjs`, an imitation of iOS). Before: R2 (2026-12-29): reports #344-#349: a lift has one tipping side (any tile turns the whole lift; building onto it, dragging or driving along it never does), its top tile takes a side belt (not from the side it tips to), its head sweeps lumps off, taking a lift down clears its tile (lumps floated on it), and the relay stands at the back wall so other pieces share its tile (old saves move theirs). `tests/r2.test.mjs`. R1 (2026-12-28): **leaderboards** (helper B, on the Leaderboard Kit: HQ stage races and the deepest dig, joining by choice — see "Leaderboards" below) and, from helper A, the owner's iPhone reports #336-#342 fixed, **not published yet** (the lead publishes). Building and driving are one mode (the stick stays over the build bar; a tap places while another finger drives; **Lay as I drive** lays ladders, lifts, belts, chutes, platforms or tubes along the machine's path); taking a piece down gives its whole price back; a drag that starts on a belt re-points every belt it crosses to the bar's way, free; Climbing rail is now **Ladder** (after the lift in the bar) and the deck is now the **Platform**, a floor across the top of its tile, flush with the ground; an info button on every piece in the bar; belts, chutes and tubes that end against a lift's side feed it at any height. 34 node tests; the R1 browser check passes on a phone-sized page (two-finger CDP touch) and desktop. R0 (2026-12-26) was live 12-27.
**Play:** http://localhost:8401/prototypes/dighaul/ on this PC (dev). LAN: http://192.168.1.111:8401/prototypes/dighaul/. Not live yet (the lead publishes).
**Next:** the owner tries building while driving on the iPhone (is the stick above the bar comfortable, is Lay as I drive the quick way he wanted); a person plays the first hour and says where it drags; then balance of the deep layers from real play (a bot has played only the first two levels); frame time on a physical iPhone.
**Parked:** underground streams that carry lumps away; a second machine or helpers; more than one save; cloud saves; a melody (there is a mood drone per layer, no tunes).

Plan and the reasons for every hauling rule: [docs/PLAN.md](docs/PLAN.md). Checklist and the research: `D:\playground\agent\dighaul-checklist.md`.

## Leaderboards (2026-12-28, helper B)

On `leaderboardkit/` (owner 12-28: "Add a leaderboard like we did for other recent games ... an out of the way popup asks if you want to enroll"). `js/ui/board.js`:
- Boards `stage-2` … `stage-6`: the quickest play time (the claim's own ticks, so the title and a hidden tab don't count) to raise HQ to Depot … Crown station, ranked by **Fastest** or **Fewest lost** (lumps sunk, burnt or crushed so far). `deepest`: the deepest the machine has been, then the quickest.
- A run goes up when HQ rises a stage (that stage's board and the deepest board) and when the machine first reaches a deeper layer. This device keeps its own bests (`dighaul.bests`) whatever the player chose.
- Joining: the kit's corner card asks once, after the first HQ stage (it waits until no window or banner is up, and sits under the top bar in play); a controller in play sees "join any time from ☰ → Settings". Nothing is sent before joining. Played with changed tuning numbers: device only.
- The board from the title (Leaderboards) and ☰; Settings has the kit's part. Fonts from `shared/fonts/barlow.css`.
- Server rule `dighaul` (rads-game-server 916e825, not deployed): refuses impossible runs against the published HQ prices and materials (see its docs/API.md).
- Checked: `node leaderboardkit/tests/games-look.mjs --only dighaul` (desktop + phone, 9 checks each); pictures `leaderboardkit/shots/games/dighaul-*`.

## Why this game exists

The owner played Mine Town and said: "2 seconds in the bag is full. What bag. Dig and rig doesn't work this way and the tiles are bigger. ... Mine mats easy, sending them back to HQ is the hard part. The game you made look like terraria". So here:

- **No bag.** The machine cannot pick anything up. A lump moves by gravity, by the rig, or pushed by the plough blade (an upgrade). A test reads the machine's state and its save for any such word.
- **Big tiles.** A tile is the size of the machine: 8 across on a phone in portrait (about 17 down), 20 × 12 on a desktop. A lump is a third of a tile.
- **Not a block platformer.** No walking, jumping figure: a tracked drilling machine that moves a tile at a time through a cut-away drawing of the earth (rounded cut edges, a dug-out back wall, bands of strata, chunky outlined machinery that moves).
- **Digging is easy, hauling is the game.** Soil drills in a fifth of a second and ore is everywhere. Credits come only from lumps that reach an HQ intake.

## The game in a paragraph

You drive a digging machine down from HQ. Running into rock drills it. Ore tiles drop 3 to 6 lumps that fall, heap at 45°, roll off each other and spill over edges. You build a rig that carries them to the yellow intakes at HQ: belts, bucket lifts, chutes, hoppers, decks, then sorters, splitters and tubes. HQ pays for every lump, keeps it in stock for upgrades, and grows through six stages. A signal from HQ limits where the machine can go and where anything runs; relays carry it deeper. Five layers down, each with its own hauling trouble, to the starglass at the bottom.

## What is in it

| | |
|---|---|
| Rock (9 + bedrock) | soil, stone, loose gravel, shale, wet clay, bluestone, basalt, hot rock, crystal rock. Soil and clay vanish when drilled; the hard kinds drop rubble (worth 1, and it takes room on a line). |
| Lumps (10) | rubble, coal, copper, iron, quartz, silver, gold, lodestone (heavy), ruby, starglass (heavy). |
| Layers (5) | The Loam (0 m), The Gravel Beds (69 m: gravel falls when undercut and buries a line), The Wet Clay (147 m: lumps left on clay sink in 20 s), The Hot Rock (231 m: belts burn out near hot rock, the machine overheats), The Hollows (315 m: great caves, ore falls into pits; starglass at the bottom). |
| Rig pieces (11) | Belt, Bucket lift, Ladder, Platform, Chute, Hopper, Relay, Lamp, Sorter, Splitter, Tube (that is the bar's order). Ladder and Lamp go on the back wall. The Platform's save id is still `deck`. |
| The hard parts | Pieces cost credits and give the whole price back when taken down (R1, report #336). A belt carries 5 lumps a second, a lift 2; more piles up and spills. A lift can be any height (owner 12-27: the height limit and its Taller lifts upgrade are gone), but it carries only 2 a second. Nothing runs outside the signal. Heavy lumps need heavy buckets. Each layer's own trouble. |
| The machine | Three drill heads (Auger, Breaker, Cutter), a one-tile hop, thrusters, a plough blade, blast charges, a heat bar. It never dies. A winch brings it home (free when it has lost the signal). |
| Upgrades | 23 lines, 44 steps, in Machine, Rig and Range; HQ in six stages (Field station to Crown station) that open the tiers. |

## How it is built

- `js/sim/`: the whole game, pure and fixed-step (30 a second, seeded; node tests play it). `sim.js` the state, the machine and the lumps; `rig.js` every piece and the signal; `hq.js` credits, stock, upgrades; `world.js` the ground from a seed; `defs.js` sizes and lookups.
- `js/render/`: one 2D canvas. `paint.js` paints every rock (one seamless picture per kind), the ore in it and the lumps; `draw.js` the machinery, the machine, HQ and the trees as outlined shapes in tile units; `view.js` the camera, the earth in 8 × 8 tile blocks redrawn only when they change, the light map (darker with depth, never black, warm lamps), glows, the signal's edge, the build ghost.
- `js/ui/`: `hud.js` the HUD, build tray and tile card; `hqui.js` HQ and the map; `menu.js` ☰, Settings, Graphics, How to play; `goals.js` the "what next" line.
- `data/`: `materials.json` (rock, lumps, layers), `pieces.json`, `upgrades.json` (HQ stages and upgrade lines), `tuning.json` (the ` key opens the panel), `changelog.json`.
- Saves: localStorage (`dighaul.game`, `dighaul.settings`), autosave every 20 s and when the page is hidden; ☰ → Save to a file / Load a file.

## Tests

- `node --test "prototypes/dighaul/tests/*.test.mjs"`: 34 (`r1.test.mjs`: #338 drag re-points belts free, #342 a belt / chute against a lift's side feeds it (heavy lumps refused, top and bottom tiles not side-fed), #340 the platform crossing, drop-through and the old-save move, #337 Lay as I drive; #336 is in sim.test.mjs). The ground from a seed; digging; no bag; heaps and spills; each piece delivering (belt, lift, transfer between lifts, chute, hopper, sorter, splitter, tube); a belt's capacity and its spill; a lift with no height limit, its rate and stall; the signal (machine stopped, building refused, relays, a line going dark); price and half back; gravel, clay, hot rock, heat, heavy lumps; plough; hop, rails, thrusters; charges; drill heads; every upgrade read by the game; save round trip; a bot that drills the first seam and builds a line that brings it home, then goes a level deeper with a transfer between two lifts (two seeds).
- `node prototypes/dighaul/tests/r1-look.mjs [--only phone|desktop]`: R1 in a browser. Phone: the stick shows over the open build bar, one finger holds it while a second finger's tap places a ladder, Lay as I drive ladders a whole shaft, Ladder after the lift, a real drag re-points belts, the info card (clear of the bar, does not pick the piece, its Pick button does), a platform crossing and a belt feeding a lift's side. Desktop: S drives with the bar open, L, I, a click places. Pictures in `shots/r1/`.
- `node prototypes/dighaul/tests/look.mjs [--only desktop|phone|webkit]`: the real page: title, a new claim, driving with the real key / touch stick, the first line built with a real drag and taps, lumps riding home, a refused place saying why, a piece's card, every HQ tab (rows not squashed, no sideways scroll), buying an upgrade and an HQ stage with the real buttons, map, menu, Settings, Graphics, How to play, a controller, save and reload. Pictures in `shots/r0/`.
- `node prototypes/dighaul/tests/showcase.mjs`: staged scenes of every layer and the last HQ stage for the look pass (`shots/r0/scene-*.jpg`).
- `node prototypes/dighaul/tests/perf.mjs [--engine webkit]`: what each Graphics switch costs, each case twice, the frame cap off.
- `node prototypes/dighaul/tools/bot.mjs --seed 1`: the first-line bot, printing what it did.
- `tests/walk.mjs`: the screens for `tools/walk-screens.mjs dighaul --strict`.

## Round 0 hand-back

- **Checked:** 29 node tests; look on desktop 1366 × 800, phone 390 × 844 and WebKit iPhone 13 (30, 28 and 28 checks, 0 page errors); strict walk 18 screens × 2, clean; game-lint clean; every module reached. Frame time with a GPU canvas (Chromium, phone size at 3× pixels, processor slowed 4×): 3.7 ms usual, 5.1 ms slow at High.
- **Not checked:** a physical iPhone (Playwright's WebKit on this PC draws the canvas without the graphics card: 70 ms a frame at High, 40 at Low, which says nothing about a real phone); sound by ear; a controller in the hand (only a mocked one); the deep layers in real play.
- **Still to do / rough:** see "Rough" below.
- **Guessed (overrule any in one line):** soil and clay vanish, hard rock drops rubble; pieces cost credits only, upgrades cost credits and stock; half back on removal (R1: the whole price, report #336); the machine moves a tile at a time and can pass through rig pieces; it cannot be hurt; building is instant, anywhere in the signal; on a phone the machine does not drive while Build is open (R1: it does now, report #337); the winch home costs 20 credits (free without signal); one save per device; no day and night; no leaderboard.

## Rough

- Balance past the first seam is from arithmetic, not play: prices, ore amounts and the later HQ stages may be too slow or too fast.
- A bot plays the first line and one level below it (a lift transfer). Nothing plays a deep line with relays through the later layers (those rules are each tested alone).
- Hot rock and unseen rock show as square tiles; the seen / unseen edge is blocky.
- Pieces can hang in mid-air (they bolt to the back wall); a platform or chute with nothing under it looks odd.
- The tube draws straight from behind to ahead: a tube fed from the side shows no bend where a belt drops into it.
- The map is a small picture with labels: no tap to jump, no legend beyond one line.
- Not added to `tools/qa-passed.json`, `docs/projects.md` or `docs/playground.md` (outside this helper's paths): the lead's call at publish.

## History

- **R1 (2026-12-28)**: owner reports #336-#342: build while driving + Lay as I drive, 100% back (Careful salvage removed: 23 upgrade lines, 44 steps), drags re-point belts free, Ladder / Platform names and order, the platform flush with the top of its tile (saves v2 move old decks down a tile), info cards, lifts fed from the side.
- **R0 (2026-12-26)**: everything above.
