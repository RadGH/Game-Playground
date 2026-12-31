# Realm Kit — huge generated worlds, seen to the horizon

**Status:** experiment, round 1 (2026-12-09) + terrain round S1 (2026-12-10: erosion, sun shadows, rivers never on a
wall, no saw-tooth cliffs, the near water built a little a frame) + big rivers S2 (2026-12-10: widths by flow, trunk
rivers 95–130 m+ at the sea, boat routes as data with harbours, pools, bends, lakes and portages; see "Big rivers") + ground detail S2b (2026-12-10: the Biome Kit's painted grass and flowers, rocks in each province's own stone, small props and shrubs near the camera, a sharper ground picture; see "Ground detail") + the owner's look fixes S2c (2026-12-10: far ground keeps its height, no trenches or curtains, clean cliff faces, trees on the drawn ground with top views and a per-tree cross-fade, natural oases, smooth shores, rivers off the grid; see "Owner look fixes") + crisp ground R3 and tree colours / spacing T1 (2026-12-10: the slope rules per pixel, height
blend, no visible tiling, 1024 px painted soils; no black in the trees, trees spaced by crown size; see "Crisp ground")
+ freezes (2026-12-10: a lag recorder with "Send a lag report", shaders built behind the loading screen and kept; see
"Freezes") + **the world-first rebuild W1** (2026-12-10: physics first — plates, ranges, tablelands, sea level, wind and
rain shadow, temperature — then provinces from the climate, ONE 2048² world heightfield eroded in physical order, the
water found and carved on it; see "World-first (W1)") + **its tuning W1b** (2026-12-10: mostly land with clean coasts,
superplate ranges tens of km long, huge provinces, few big lakes, boat rivers with floodplains and deltas, real
waterfalls, a realm kept in the browser; see "World-first tuning (W1b)") + **the water rebuild W2** (2026-12-10: one water
surface from the water level — still water drawn by the ground pieces themselves, rivers as ribbons built once, joins by
construction, waterfalls with their pool and mist, the Water Kit's look with no tiling and the real sky in it; see "Water
(W2)") + **tree felling V2** (2026-12-10: chop a tree on foot with F, the jeep and the rover snap small trees and stop at big ones, felled trees gone at every distance with their stumps, kept with the realm; see "Felling") + **maps W4** (2026-12-10: the map view is now a full-screen map in the Realm panel map's look, sharp at every zoom; a region map; a minimap in the corner; few names that never overlap, dark ink on a pale halo; see "Maps (W4)") + **cliffs + waterfalls C1** (2026-12-10: cliffs drawn as faces with a talus apron and a rounded lip, ribs on the faces, rock edges per pixel, no rock on dunes; a plunge pool carved under every fall, the fall's lip as curling water; see "Cliffs + waterfalls (C1)") + **roads, trails + towns W3/S3** (2026-12-10: House Kit towns placed by fit and flattened, roads routed like rivers through valleys and passes with switchbacks, bridges and fords, worn trails, all cut into the one height; on the map and in Places; see "Roads, trails + towns (W3/S3)") + **sky + weather W5** (2026-12-10: a painterly sky by the sun's height, the place's air and the weather — sun, moon, stars, deep blue nights, no black; weather FRONTS made from the realm's own wind, rain shadow and temperature moving across the realm, same seed + time = same weather, `realm.weatherAt(x, z, t)`; a cloud deck with its shadows on the land, rain and snow round you, wet ground and puddles, snow lying, rain rings, valley fog, lightning, the ONE wind from the weather; a weather layer on the map; time of day, a running clock, Live or a picked weather and cloud quality in Look; see "Sky + weather (W5)") + **living ground S3c** (2026-12-11: the Fauna Kit's animals near you where the realm says they live — herds grazing open ground, wolves and elk in the woods, flocks in the sky that land in the crowns, crows on the crown tops and roofs, ducks swimming on lakes, gulls on the shore, rabbits, lizards and butterflies in the grass; seeded per place (`realm.faunaAt(x, z)`), by time of day and weather; herds run from you together and walk in under the trees when it rains; a Wildlife switch in Look; see "Wildlife (S3c)") + **fine grain on gentle ground V3** (2026-12-11: the small bumps
that flipped and stalled the vehicles are gone from gentle ground only — 4 m bumps median 0.20 → 0.04 m — cliffs, faces,
ridges and rims untouched to the millimetre; `?grain=0` the old ground; see "Fine grain on gentle ground (V3)") + **the owner's R5 list** (2026-12-11: rock colliders the size of the rock you
see — knee-high rocks are driven over; a ☰ menu with Report a bug / suggestion; harbour basins at sea level, drawn by the
sea (no stripes); mountain rock hex-tiled, no repeating rows; see "Owner's list (R5)") + **the owner's R6 list** (2026-12-11: harbour basins meet the sea with no ring, mountain rock in sets with bare faces, cracks and ledges, soft snow, more bushes, trunk posts the drawn width, clouds with depth that melt into the mountains, a frame-rate cap and idle rate, more birds; see "Owner's list (R6)") + **the owner's R7 list** (2026-12-11: mountain rock drawn from noise with beds, joints, stains and ledges — no picture of stones, nothing repeats; waterfalls that leave at the lip, reach the cliff at the foot, no spikes over the drop, rapids as broken white water; bridges square to the river and short; see "Owner's list (R7)") + **the player edits layer H4** (2026-12-12, for Farhaul: pads and graded road corridors a game lays into the one height — drawn, walked, driven, trees, grass, rocks and the map all agree; removed cleanly, saved with the realm; `?edit=1` to try it; see "The player edits layer (H4)") + **painted road surfaces H5** (2026-12-12: a game's dirt / gravel / paved roads painted per pixel to a clean edge, `realm.edits.surfaceAt`; see "Painted road surfaces (H5)") + **map layers H13** (2026-12-12, for Farhaul: a game registers its own layers — pins in 8 shapes, shaded areas, lines with a rate — on the full map and the corner map, each a filter chip with its count; a tap or the controller's crosshair opens a pin's card inside the map's box; the player's own pins with a name, shape and colour; roads by surface as built-in chips; Mark route; see "Map layers (H13)") + **volumetric clouds** (2026-12-12: one ray-marched cloud volume from the weather — heaps with flat bases and domed tops, lit toward the sun, slate below, silver edges — that mountains rise into and through and that you can fly through; see "Volumetric clouds (2026-12-12)") + **lag report #319** (2026-12-12: no frame over 100 ms in a 2-minute walk / fly / view switch / every vehicle — tree kinds built from a queue, leaf pictures painted in a worker, bakes compiled off to the side, tiles packed once, ground pieces and vehicle ground a few ms a frame, rivers merged; the idle rate is no longer counted as lag; see "Lag report #319"). A realm of 32 × 32 km by default (a setting: 8 — a game-size realm with rings of provinces, a start town and fantasy lands past 3 km, see "Small realms for games (H0)" —, 16, 32, 48
or 64 km) made from a seed in ~11 s in the page's workers (ready ~20 s the first time, ~7 s opening it again; phones / Low ~11.6 s / 5.4 s on a 1024² grid), drawn to the horizon (and ~1.5 realms past its edge) with levels of detail built in background workers,
the water drawn from the water level at every distance, Tree Kit trees near you and pictures of the same trees further out. Three ways to look:
a **god view** (fly with W A S D), a full-screen **map** (W4), and **walk** as a Tabard traveller (always running, jump), with a minimap in the corner.
91 Node tests (16 + 8 W1 + 5 W1b + 6 W2 water + 6 ground detail + 7 look fixes + 3 R3 + 3 T1 + 7 W4 maps + 7 C1 + 7 W3 + 6 W5 + 6 S3c + 4 V3); desktop and phone-sized browser checks with 0 console errors.
**Play:** http://localhost:8401/realmkit/ on this PC (a phone on the LAN: http://192.168.1.111:8401/realmkit/).
Another realm: `?seed=N`; made afresh (not from this browser's store) `?fresh=1`; size `?size=65536`; a world kind `?preset=continent|coast|archipelago|inland|highlands`; sea share `?sea=0.4`; world grid `?grid=1024`; lands `?region=7000` (bigger lands); `?view=walk|top`; `?time=17` (sun); W5: `?day=3`, `?wx=live|clear|cloudy|fog|rain|storm|snow`, `?clock=0|60|720` (realm seconds a second), `?clouds=low|medium|high`, `?wxmap=1` (the map opens with the weather layer);
`?networks=0` (no towns, roads or trails: before / after); `?fauna=0` (no wildlife: before / after); `?shadows=0|1` (default: on for Medium / High, off on Low and phones); `?detail=0` (no grass, rocks or props: before / after); `?erosion=0` (the same realm without erosion, to
compare); `?debug=light|shadow|weather` (the ground's light / the sun's shadow / wet ground, lying snow and puddles alone); `?warm=0` (no shader warm-up or guard:
before / after for freezes).
**Next:** the lead publishes S3c and the owner walks a meadow, a wood and a lake shore, flies low over a herd and through a shower, and says what reads wrong (S7: perched birds now stand on the crowns); the lead publishes W5 and the owner watches a day go by with the clock running (Live weather), flies into a storm front and through a dawn valley fog, and says what reads wrong; the lead publishes W3/S3 and the owner walks a town, drives a road over a pass and follows a trail (what reads wrong); tunnels or re-routes for the deepest cuttings, town lights at night, terraced towns (S3b); the owner looks at cliffs and falls again (C1); the owner looks at the full map, region map and minimap and says what reads wrong; the owner looks at the water (lakes, mouths, falls) and says what reads wrong; the owner flies a few seeds of the world-first generator and says what reads wrong (erosion strength is one knob: `brief.erosion =
{ K, iterations }`); boats to sail the routes (a game, or a boat kit); the near trees' refill hitch on phones ("Known"); what S2c left ("Known": drained-basin gorges, the harbour bed, rounded cliff tops and feet); what C1 left ("Cliffs + waterfalls (C1)": a cliff-face rock picture or Biome Kit cliff pieces, scree pieces, a falls sound).
**Parked:** a world wrapped on a globe (Planet Kit keeps that); flying vehicles; editing the generated realm by hand (it is
generated: reroll or change the brief — a game's pads and roads are the edits layer, H4); multiplayer.

Owner, 2026-12-09: *"I was not pleased with our planet kit. I want to focus on 2d map generation, no longer wrapping a
globe but having far distance views like Skyrim or World of Warcraft. I want to focus on multiple biomes … more distinct
terrain features … Biomes at different altitudes with different styles of rivers, oasis in the desert, etc. Not a world
of rolling hills but sharp terrain changes with mountains to cross in the distance. … god view and fly around with WASD,
or top down view, or plop down a character and play third person with jump and always-on sprint. This world generation
should be extensible and usable by other games"*, then *"I want a massive world generator with huge biomes … can we go
larger later? … use our far distance LODs like … planet kit, and use our detailed water system"*.

Size for scale: 32 × 32 km is ~1,000 km² (Skyrim's map is usually given as ~37 km²); 64 km is ~4,100 km². Memory does
not grow with the detail: only the plan grid (512² or 768² cells) is kept; the ground is worked out where it is wanted.

## How to try it

1. Open the page. The first view comes up in ~8 s (generating ~2.4 s, then the ground to the horizon).
2. **God view** (key 1): W A S D fly where you look, Q / E (or C / Space) down / up, Shift ×4 faster; drag to look.
   Speed grows with your height above the ground, so crossing the realm takes seconds.
3. **Map** (2): the full-screen map (W4). Drag, W A S D or the left stick move (W is north); the wheel, a pinch, + / −,
   E / Q or LB / RB zoom from the whole realm down to ~½ m a pixel; **World** frames the realm, **Region** the land under
   the middle, **Find me** goes to you. Tap a place: a card with its name, **Fly here** and **Walk here** (Enter or
   controller A for the middle of the map); double-tap walks there. 1 flies and 3 walks at the middle; Esc, B or 2
   again goes back to where you were. The 3D world rests while the map is open.
4. **Walk** (3): a Tabard traveller where the middle of the screen meets the ground. Always running (hold Shift to walk),
   Space jumps, drag turns the camera, the wheel zooms. Wades in shallow water, swims in deep water, steps round trunks,
   cannot climb a cliff.
5. **Realm** (M): the side panel — the **Map** (tap to fly there, double-tap to walk there; land names; areas by kind),
   **Places** (every land, escarpment, summit, pass, waterfall, volcano, oasis, salt flat, lake, canyon, big river, harbour and town, each with
   **Fly to** and **Walk**), **New realm** (seed, size, land size, how many mountain ranges between lands), **Look**
   (time of day, day, clock, weather Live / picked, clouds quality, the weather here, haze, quality, frame numbers).
6. Phone: a stick and buttons (Up / Down when flying, Jump when walking); the panel is a bottom sheet.
7. **Drive** (4, 2026-12-10): Drive Kit (`drivekit/`, Jolt Physics, loaded only now) puts a jeep on the flattest dry
   spot about 7 m in front of the walker, its driver's door toward you; the Drive bar adds a jeep or a rover. E gets in
   and out, X / 1–4 change seats, C the camera, T the Tuning panel. The realm is only its ground source (a 256 m
   heightfield patch from the 2 m lattice, `latticeHeights` in rows) and its trunks and solid rocks are posts. See
   `drivekit/README.md`.

## How a realm is made (`js/`)

W1 (owner 2026-12-10: *"This was supposed to be a generator. It looks like a custom built map when I zoom out … I want to
build dwarf-fortress type of worlds but with better graphics"*): the physics come first and everything is DERIVED, in
physical order, on ONE world heightfield that every part reads (docs/realmkit-research.md §1, §10).

| Stage | What happens | Code |
|---|---|---|
| **Brief** | `fillBrief(brief)`: size, plan cells, the world grid (`grid`: 16 m cells to 2048², 32 m at 64 km; the page uses 1024² on phones / Low), a world kind (`preset`: continent, coast, archipelago, inland, highlands, or random per seed), `sea` share, `mountains`, `tablelands`, `temp`, `wet`, `wind`, `cold` side, `lakes` (budget ×). Opt-in only: `edges` (a side forced to sea / a wall), `must` (provinces forced onto their best region). | `layout.js` |
| **Fields** | Plates on a jittered grid over 4 × 4 realms (the world goes on past the edge: no frame), continental or oceanic, each drifting. Where two push together a **range** rises along their border (set back inland where an ocean plate dives), with 1–2 **passes** (saddles) on the border; pulling apart sinks a **rift**; sliding past leaves nothing. **Tablelands**: a slow noise thresholded into hard caprock steps of 3–5 bands with ledges, the edges wandering in bays and spurs, each riser at least 2.5 grid spacings wide (no teeth). **Sea level** as a share of the realm, settled from the whole base formula, then a **coastal plain** laid along that coast. **Wind** (a direction per seed) carries water off the sea and drops it climbing slopes: wet windward coasts, **rain shadow** behind ranges. **Temperature** by latitude (a cold side per seed) and height. **Volcanoes** over diving plates and hotspots. | `fields.js` |
| **Provinces** | Regions (a warped Voronoi, ~5 km) take the province whose climate and landform fit (a Whittaker-style table read off `data/provinces.json`: temperature, moisture, altitude; alpine only on ranges, plateau / red canyons only on tablelands, marsh only low and wet, volcanic only round a volcano, coasts by the sea), then settle toward their neighbours (huge provinces). A province is the LOOK of a climate: biomes, rock, river styles, relief detail. High ground is zoned by its own temperature whatever the province (tree line, bare rock, snow). | `layout.js`, `surface.js` |
| **World grid G** | Per 16 m cell: the crust + the ranges' crests (warped ridged noise × mass) + the tablelands + volcano cones + each province's relief at this grid's detail (dunes, slot canyons and buttes, karst towers, granite domes: stamped BEFORE erosion). Rock hardness per cell (the caprock hard, range cores harder, the provinces' own erosion share). Built in bands across the page's workers. | `heightfield.js`, `shape.js` `baseAt` |
| **Erosion** | Pits filled (priority flood); the most lake-like basins kept (a budget, ~1 per 45 km² of land, more in kettle and marsh country), the rest filled; stream power (implicit, outlets up, Rho8 receivers) mostly on a 64 m copy (dendritic valleys and spurs), then 32 m and 16 m only where a real channel flows, soil creep on soft ground, scree aprons; hard rock barely wears (escarpments, mesas and canyon walls stay sharp). A final fill: everything drains except the kept lakes. | `heightfield.js` |
| **Water** | ON the world grid: the sea (below 0 and joined to the edge), priority flood → lakes at exactly their spill height (no depth limit), rain from the fields gathered downhill → rivers with widths and depths by flow, styles by province, trunks, boats (S2), oases. Rivers are traced from the cell path, smoothed, and steep ones settle onto their valley's floor (sub-cell); every 6 m+ water step is a recorded fall. | `water.js` `findWater` |
| **Carve + re-fill** | Each river segment's strip of cells gets its valley (the lowest wins), the nearest channel sets the banks, a 1 : 3 shoulder and a two-cell rim keep any dry ground beside a river at or above its water; then a priority flood of the ground with the water surfaces raises every dry hollow left; every lake gets a shore ≥ 3 cells at or above its level (its channels left open). | `water.js` `carveGrid`, `realm.js` |
| **Water level W** | `realm.waterLevel()`: per world cell the water surface (sea 0, lakes at their level, rivers where their water covers the cell; NaN dry) — what the water is drawn from (W2, "Water (W2)"). | `realm.js` |
| **The one height** | `heightAt(x, z, lo)` = Catmull-Rom of G (clamped: no overshoot) + zero-mean detail below the grid (24 m → lo; a dropped octave adds nothing, so far ground sits where near ground does), damped near channels and oases, never digging dry ground under a water level or lifting a lake / sea bed out of it; then the channels cut exactly (bed and banks; the valleys are in G already). Past the edge: the same base formula baked on a 640² grid over 4 × 4 realms. | `shape.js` |
| **Cover** | `surfaceAt(x, z, h, steep, out)`: the biome (Biome Kit ids + Realm Kit's own) by the province's altitude bands and the climate's height zones, the eight ground layers, rock on steep ground, snow, forest stands, the water surface (lakes and sea from the world grid's own cells). | `surface.js` |
| **Networks** (W3 / S3) | Towns (House Kit presets) placed by fit and flattened into G; roads by cost A* (grades, switchbacks, crossings, valleys) cut into G as corridors with embankments; trails worn by walkers. Before anything is planted. See "Roads, trails + towns (W3/S3)". | `network.js` |
| **Places** | Lands (named per province: "The X Range", "X Tableland", "The X Breaks", "The X Dunes"…), escarpments, summits, passes, waterfalls, volcanoes, oases, salt flats, lakes, canyons. Names from Name Forge (display only). | `features.js` |

`generateRealm(brief, seed)` → realm; `realm.data()` → JSON + typed arrays; `realmFromData(data)` → the same realm
(workers, a server). Same brief + seed → the same realm in any process (tested).

### The realm object

| | |
|---|---|
| `realm.heightAt(x, z, minWave = 2)` | ground height (m, sea level 0); x east, z south, the realm spans [0, size] — THE one height (W1) |
| `realm.world` | the world grid `{ N, cell, G, lake, sea }` (Float32 heights, Int16 lake ids, Uint8 sea) |
| `realm.waterLevel()` | the water-level field W on the world grid (Float32, NaN = dry) |
| `realm.fields` | the physics: `lowAt`, `massAt`, `tableAt`, `tempAt(x, z, h)`, `rainAt`, `ranges`, `volcanoes`, `preset`, `wind` |
| `realm.groundAt(x, z)` | the WALKED ground: the finest drawn mesh's own triangles (2 m) — what you stand on is what is drawn |
| `realm.surfaceAt(x, z, h, steep, out)` | biome, province, ground layers + tints, canopy, trees a hectare, water surface (`realm.newSurfaceOut()`) |
| `realm.waterAt(x, z)` | water surface or null (sea, lakes, rivers, oases) |
| `realm.planH(x, z)`, `realm.openness(x, z, h)` | the broad shape (fast); how open the sky is (valleys darker) |
| `realm.L` | the layout: seeds (province, climate, altitude), border pairs, ranges + passes, volcanoes |
| `realm.water` | rivers (points with surface `y` / width `w` / depth `d` / valley `v` / rapids `r`), reaches (how rivers join, trunk rank), turn-around spots, river lakes, lakes (level, outline), oases, falls, the plan grid |
| `realm.boatRoutes(boat)` | where a boat can sail: routes, links, turn-around spots, portages, distance from the sea, a path ("Big rivers and boats") |
| `realm.settlements()`, `realm.roads()`, `realm.trails()`, `realm.bridges()`, `realm.fords()` | W3 / S3: the towns, roads (polylines with heights, classes, flags), trails, every crossing; `realm.deckAt(x, z)`, `realm.netAt(x, z)` ("Roads, trails + towns") |
| `realm.weatherAt(x, z, t, out?)`, `realm.weather` | W5: the weather at a place and time (t = hours of realm time; t % 24 the time of day): kind, cloud, precip / rain / snow, fog, wind + gust + direction, °C, wetness, lying snow, lightning, the front; `realm.weather.systems(t)` the fronts, `.sky(x, z, t)` the cheap part, `.nextPeak(x, z, t, h)` ("Sky + weather (W5)") |
| `realm.features` | named places `{ id, kind, x, z, y, size, about, name? }` |
| `realm.edits` | H4: the player edits layer — pads and road corridors carved last into the one height (`add / remove / list / onChange / toJSON / load`; "The player edits layer (H4)") |
| `realm.faunaAt(x, z, { hours })`, `realm.fauna` | S3c (after `installFauna(realm)`, `js/fauna.js`): what lives at a place (biome, the Fauna Kit matrix row, the kinds out at that hour); `realm.fauna.cellSpawns(i, j, { time, weather })` / `.spawnsNear(x, z, R, opts)` the animal groups, the same for the same place, time and weather ("Wildlife (S3c)") |

### Extending it (other games)

- `registerProvince(id, def)` (`js/provinces.js`) — a new land: climate, altitude, relief kind, rain, rock, altitude bands
  of biomes, river styles, features (oases, volcanoes), snow line. Put it in the brief's `must` to be sure it appears.
  The test "a game adds its own province" does exactly this.
- `registerBiome(id, def)` (`js/surface.js`) — a biome in the Biome Kit's shape (ground colour / surfaces, trees).
- `registerRelief(kind, fn)` (`js/relief.js`) — a new kind of ground shape.
- Data: `data/provinces.json` (13 provinces + ocean), `data/biomes.json` (Realm Kit's own biomes).
- Using the pieces: `js/terrain3d.js` (the LOD ground for any realm, with its still water), `js/water3d.js` (the water: still-water material, river ribbons, waterfalls),
  `js/trees3d.js` (trees), `js/controls.js` (the three views + walker), `js/worker.js` + `js/pool.js` (workers).
- **A game's own page** (R8): `createRealmView` (`js/view.js`) puts the whole realm on a game's canvas the way the review page does — see "For games (R8)".
- **A small realm for a game** (H0): 8 km with rings of provinces from the middle, a start town, fantasy provinces past 3 km — see "Small realms for games (H0)".
- **Pads and roads the player lays** (H4): `realm.edits` — see "The player edits layer (H4)".

## World-first (W1), 2026-12-10

Owner: *"Can our map generator be more like Dwarf Fortress to avoid such issues?"*, *"steep cliffs and edges are a good
thing and shouldn't always be smoothed"*, *"not a world of rolling hills but sharp terrain changes with mountains to cross
in the distance"*, *"some regions mountainous, some you can see far into the distance"*. What the rebuild makes impossible
by construction, and the check for each (`tests/w1.test.mjs`, default 32 km realm, seed 1):

| Problem | How it can't happen now | Measured |
|---|---|---|
| a river perched above a deeper canyon | rivers settle onto their valley's floor; the carve keeps a 1 : 3 shoulder and a two-cell rim; a flood of the ground + water raises every dry hollow beside the water; the fine ground no longer re-cuts valleys over that | river points with dry ground 24 m beside them > 1 m under their water: 3.5% → 0.37% while building it; the test allows 0.5% |
| a lake against a cliff face; lakes not filling their basin | lakes are the grid's own pits at their spill height (priority flood); a ≥ 3-cell shore at or above the level | lake cells whose spill ≠ the level: 0; rim cells under the water: < 0.5%; shore points under the lake: < 1% |
| rivers not meeting lakes or the sea | water found on the same grid; inflow surfaces end at the lake's level (not its bed) | every reach ends in sea / lake / join / the edge; mouths ≤ 0.6 m; lake inflows within 0.6 m of the level |
| grid-shaped rivers | Rho8 drainage, coarse-to-fine erosion, paths smoothed and settled sub-cell | river steps within 3° of 45° multiples 16.6–18% (no grid ~13%; the test allows 21%) |
| noisy mounds with no way up | the ground is eroded (dendritic valleys and spurs); detail below the grid is small and zero on average | far − near ground on average −0.01 m |
| every world the same frame | plates and crust over 4 × 4 realms, sea level as a share, presets per seed | 6 seeds: sea where the plates put it, sea share within 0.12 of the preset, ≥ 4 different edge patterns |
| escarpments smoothed away | caprock hard in erosion; risers ≥ 2.5 spacings | steep (> 45°) share round the escarpments ≥ 0.8 × without erosion |

Numbers (2026-12-10, this PC): Node, one thread — 16 km (1024²) 7.0 s, 32 km (2048²) 18.8 s, 64 km (2048², 32 m) 18.4 s,
32 km at 1024² 6.5 s (stages at 32 km: fields 1.0, provinces 0.2, uplift 9.0, erosion 4.1, far view 0.9, water 2.0,
carve 1.4 s); peak memory 131 / 275 / 382 MB; a realm's data (sent to each worker) 17 MB at 1024², 39 MB at 2048²;
`heightAt` 2.6–6 µs. The page (the uplift in bands across 3 workers): 32 km generated in ~10 s (uplift 3.5, erosion 3.9,
water 1.7, carve 1.2 s), ready 23.8 s, main heap 286 MB; 64 km ready 23.6 s; Low / phone-sized on this PC (1024²) ready
13.3–14.0 s, heap ~190 MB; 0 console errors. Before W1: generated in ~2.4 s, ready ~8 s.
Pictures: `node realmkit/tools/map.mjs --seed N --modes land,provinces,height [--win x0,z0,span,tag]` (six worlds:
`test-results/realmkit/w1/sheet-worlds.png`), `node realmkit/tools/w1-shots.mjs` (SEED, SIZE, ONLY: a tableland edge,
the highest range from 7 km, a canyon, a coast, the biggest lake, a tableland lake, the biggest river, a savanna dome, the
whole realm from above → `test-results/realmkit/w1/shots/`), `node realmkit/tools/w1-time.mjs "?seed=1&size=32768"`.

## World-first tuning (W1b), 2026-12-10

The owner looked at W1 and chose "tune first". The lead's review: every seed its own world (good), but mostly sea with
ragged coasts and dozens of small lakes, small mountain ranges, biome regions not huge, ~24 s to load, boat routes down
from 49 to 24 km. What changed (owner: *"a massive world generator with huge biomes"*, *"mountains to cross in the
distance"*, *"some regions mountainous, some you can see far into the distance"*, *"big rivers … that can fit boats"*):

| Wish | How | Code |
|---|---|---|
| Mostly land, a real coast | Presets: continent sea 0.2 (was 0.3), coast 0.3 (was 0.42); the archipelago is never rolled (ask for it by name). The sea share counts only sea joined to the edge (a shut-in low basin no longer passes for "the sea"). | `fields.js` PRESETS, `heightfield.js`, `realm.js` settleSea |
| Clean coasts, no islet dust | Landmasses are whole SUPERPLATES (below). The sea floor drops to a shelf just off the shore (−6 m at the coast); the provinces' relief fades near the coast and can never turn land into sea or sea into land; land under the preset's `minIsland` (2.5 km² on a continent) sinks, before erosion and again after it; no noise on the shore. | `fields.js` coastPlain, `shape.js` baseAt, `heightfield.js` sinkIslets |
| Long, high ranges | Plates belong to a few superplates (~30 km apart) that drift as one and share their crust: where two superplates push together their whole border — tens of km — rises as ONE range (1.4–4 km high before erosion, 5–9 km wide) with foothills out to 2.2 half-widths and passes along it; a realm asked for mountains gets its longest superplate border pushed together. Temperature falls 0.0003 a metre (was 0.00024): peaks stand well above the tree line. | `fields.js` |
| Huge biome regions | Regions ~6.5 km (was 5.2; the panel's "Huge lands"), four rounds of settling with a stronger pull toward the neighbours' province. | `layout.js` |
| Few, big lakes | About one lake per 150 km² of land (was 45), the broadest basins first (≥ 1 km², 4 m deep), up to three mountain tarns; a basin bigger than a great lake (60 km²) fills as a plain tilted gently to its spill; lake beds 2 m+ deep (no skim of water over specks of ground); islets under 64 cells in a lake go under it. | `heightfield.js` erodeWorld |
| Big boat rivers | A trunk's big tributaries (≥ 1/6 of its water) are boat rivers too (mouth width up to 45% of the trunk's); trunks stay wide further up (Q^0.35); gentle rivers 16 m+ wide are 1.7 m+ deep; trunks meander on broader floodplains. | `water.js` |
| Deltas | At up to three big mouths that open on the sea: a lobed fan of low land (1–2.6 km out) cut by three arms of open water. Listed as places (kind `delta`, `realm.world.deltas`). | `heightfield.js` buildDeltas, `features.js` |
| Real waterfalls | A chain of 3 m+ steps within 200 m (over at most 300 m) is ONE fall at its head, the water below nearly level in the gorge it cut back; each fall records `h` (m), `w` (m) and `q` (its water) for plan step 8. | `water.js` |
| Load time | Ground pieces go first in the worker queue (were behind trees and grass); the slow, smooth noise (tableland edges, the ranges' warp and broad ridges) on a 64 m lattice; ridged sharpness 2 (no power function); each worker keeps its realm context between bands; priority floods through a 5 mm bucket queue with a plain queue for hollows. A made realm is kept in the browser (IndexedDB, newest three, `js/cache.js`): opening it again skips the making; the panel's **Make this realm** makes it afresh (`?fresh=1`). | `pool.js`, `fields.js`, `shape.js`, `heightfield.js`, `cache.js` |

Also: a dry wash running on into wetter country keeps its bed until it meets a river, a lake or the sea; lake outlines
traced with every edge kept (a fifth of a big lake's cells had fallen outside its outline); the near water draws lakes of
any size (a 50 km² lake was left undrawn near); shore water reaches 30 m under a lake's level (steep shores).

Numbers, six worlds (seeds 1–6, 32 km, `tools/w1b-six.sh`), W1 → W1b:

| | W1 | W1b |
|---|---|---|
| land share (no sea, no lakes) | 0.39–0.68 (a rolled archipelago) | 0.63–0.96 |
| islets under 1 km² | 36–78 | 0–11 |
| coastline | 348–480 km | 135–330 km |
| lakes a realm | 10–21 (one of 285 km²) | 5–10 (biggest 11–40 km²) |
| longest range (uplift belt) | — (summits ≤ 2.3 km) | 15–35 km, peaks 2.8–3.8 km |
| land in provinces of 50 km²+ | 0.48–0.94 | 0.64–0.92 |
| seed 1 boat routes / furthest from the sea | 24.5 / 4.1 km | 48.7 / 23.3 km (pre-W1: 49 / 26) |
| seed 1 falls | 136 (6 m steps) | 22 (merged, up to ~300 m) |

Page, this PC, seed 1, 32 km: desktop (2048²) ready 22.5–23.8 → **19.9 s** first visit (generated 11.0 s: uplift 2.8,
erosion 4.0, water 1.7, carve 0.8), **7.0 s** opening it again; phone-sized / Low (1024²) 13.3–14.0 → **11.6 s**, 5.4 s
again; 0 console errors. Node, one thread, 32 km: 18.8 → ~16 s. Pictures: `test-results/realmkit/w1b/` (sheet-before /
sheet-after: the six worlds; sheet-provinces-*; shots/after-N-*: a range from a plain, a delta, a big river, a biome
border, the world). Tools: `node realmkit/tools/w1b-stats.mjs --seed N` (numbers + maps), `realmkit/tools/w1b-six.sh dir`,
`node realmkit/tools/w1b-sheet.mjs out.png cols a.png …`, `node realmkit/tools/w1b-shots.mjs` (SEED, TAG, ONLY, PHONE),
`REPEAT=1 node realmkit/tools/w1-time.mjs` (first + second visit).

## Water (W2), 2026-12-10

Owner (12-10): *"the water isn't filling an area realistically at all"*, a wall of water that *"recedes, leaving a dry
canyon with a floating lid of water on top"*, square shapes on lakes, gaps where a river doesn't meet its lake, a mouth
that doesn't meet the ocean, *"too grid like … more realistic waves, more random tiling, brighter water/reflections.
IDK why it is so dark because the sky is just blue"*, a dry river bed while loading, *"How does KSP do it?"*, and *"a
waterfall system that is scalable by width, height, magnitude"*. All of it came from water drawn by three systems from
three grids (the near window from Water Kit bodies, far water painted on the ground, lakes as outlines). Now there is ONE
water surface (docs/realmkit-research.md §4):

| Part | How | Code |
|---|---|---|
| **Still water** (sea, lakes, oasis pools) | Each ground piece carries the still water's level per vertex next to the ground (`nodebuild.js` `water`: level + its parent's level for the LOD slide, `wlook`: style + swell). Every piece with water on it draws its own triangles a second time at that level with the water material (`terrain3d.js`, the `water` option) and **drops every pixel where the water is under the drawn ground**. The shore is where the flat water meets the ground inside each triangle — the drawn ground's own contour at every distance. A dry vertex beside water carries the level (shore inside the triangle) or a level just under its own ground. It arrives with the ground piece: no window, no wall, no lid, no squares, no dry bed while it loads, nothing rebuilt. | `nodebuild.js`, `terrain3d.js`, `surface.js` (`still`, `stillStyle`), `waterlook.js` |
| **Rivers** | Ribbons along every wet river, built once at load for the whole realm (~160 pieces, ~220 k points, ~0.2 s behind the loading screen): the path smoothed, a row every 3–25 m by width, nine points across to just past where the walker stops wading, at the river's own surface (what `realm.waterAt` gives: the walker and Drive Kit feel exactly that), depth across the channel (flat-bottomed for wide rivers), flow along it (faster where it falls), white water where the surface slopes. On the coarser ground lattices (4–16 m) a point within ¾ spacing of a channel is held 0.3 m under its water, so a river narrower than the triangles is never hidden under them at mid distance; past ~600 m thin rivers are painted on the ground (lit like the water). | `water3d.js` `buildRibbons`, `nodebuild.js` `latticeHeights` |
| **Joins** | By construction, from the same numbers: a river reaching still water runs on under it (its last stretch sinks 0.4 m under the lake / sea level, as far as that water goes) and takes on that water's colours over its last ~150 m (no seam between a light river and a deep blue sea); a tributary runs on into the river it joins just under its surface (the parent draws on top); at a sea mouth the low lip the banks kept between a river still a little above the sea and the sea goes under the sea in the drawn and walked ground (`realm.waterAt` says sea there too). | `water3d.js`, `nodebuild.js`, `realm.js` |
| **Waterfalls** | From W1b's records (`h` drop, `w` width, `q` flow), all 22 of seed 1: a sheet as wide as the river (widening 35% as it falls) following the cascade's own path down the river (a merged fall can be a chain of steps over ~300 m), thrown out from the lip by its flow (v₀ 1–7 m/s), kept 1.5 m clear of the cliff at every row, streaks falling faster as they drop, thin flows split into strands; at its foot a churning disc of foam (6–90 m) and mist cards rising and fading (2–24) by flow × drop; the river below churns white for a few widths; the river ribbon is cut at the fall (the sheet draws the drop). | `water3d.js` `buildFalls` |
| **The look** | The Water Kit's surface (`waterkit/js/surface-glsl.js`, its styles): ripples in three sizes read through a randomly turned triangle grid (no visible tiling), sliding with a river's flow; the REAL sky reflected (the dome's own colours, `groundmat.js` `SKY_GLSL`; plus a sheen of it at every angle) — the old far water was dark because it mixed a dark fixed colour with 55% of the sky light; far away the ripples a pixel can't hold go into the roughness of the sun's glitter (Bruneton's idea, what the KSP ocean mods build on) instead of shrinking into a grid; depth colour, shore foam, surf bands on the sea, white caps; the sea swells near you (three long waves, Medium / High); lakes calmer; rivers flow; the bed under still water darkens. Low / phones: one ripple read per size, no swell. | `water3d.js`, `waterkit/js/surface-glsl.js` |
| **Shaders** | four programs (still water, river, fall sheet, spray), all built behind the loading screen (a stand-in still-water mesh carries its shader from the start) | `water3d.js`, `warm.js` |

Measured (this PC, seed 1, 32 km; before = the published build on 8400): frame median 9.9 → **9.6 ms**, p90 13.3 →
**12.1 ms** (`tools/look.mjs perf`); the old window's rebuild (89 steps over 56 frames each time you moved ~400 m,
worst step 11 ms here, up to 70 ms on High) → **none** (the water is built once at load in 0.14–0.2 s); flight
(`tools/flight.mjs`) 0 frames missing ground before and after, 1 over 50 ms both (the same 133 ms frame at the start),
phone-sized 4× slower 0 missing / 1 over 50 ms (worst 183 ms); the render part over the sea in that flight ~3.5 → ~5 ms
(the water pass); `tools/lag-flight.mjs` stalls 15 → 14–15, over 250 ms 1 → 2 (both ground pieces / worker replies,
no water in them), over 1 s 0 → 0, worst 368 → 373 ms, no water shader held mid-play (before: two); ready 20.0 →
20.3–21.3 s. 0 console errors desktop, phone-sized and phone-sized Low (only the known Canvas2D warning).
Shots (`node realmkit/tools/w2-shots.mjs`, before / after, same cameras): `test-results/realmkit/w2/` —
`sheet-before.jpg`, `sheet-after.jpg`, `sheet-phone.jpg`, `sheet-coast.jpg` (copies of the sheets + the fall, mouth, confluence and loading shots in `shots/w2/`); a lake low and high, the approach to
its shore at 900 / 250 / 40 m, the biggest mouth, a coast at noon and sunset, a confluence, the two biggest falls, a big
river from 6 km, a river 0.3 s after jumping to it.

## Big rivers and boats (S2)

Owner, 2026-12-10: *"Make good use of rivers. … every river I've seen has only been a couple feet wide. We need big rivers
too, that can fit boats in them with routes that can safely turn around."*

- **Width from the water a river carries** (`riverWidth(Q)`, Q = rain-weighted km² upstream): brooks 3–8 m at their
  heads, rivers tens of metres. **Trunk rivers**: up to three per realm, the biggest rivers to the sea, chosen for how far
  a boat can sail up them from the sea; each widens toward a mouth width of 130 / 95 / 70 m (×1.3 on 64 km realms),
  followed up through any lake it drains. The province style shapes it (smoothed along the river): braided ×1.5 and
  shallow (0.5–1.1 m), canyon ×0.6 and deep (to 9 m), lowland meanders ×1.1. Depth per point: big lowland rivers
  0.6 + 0.05 × width (trunks 5–7 m at the sea); a shallow shelf along each bank of rivers 24 m+ (1 : 8, ~10 m of
  wading water).
- **Valleys that fit:** a flat valley is a floodplain about twice the river's width, a terrace step (to 5 m, crisp), a
  terrace, then the banks, so a 130 m river lies on a floor ~700 m across. A trunk cuts its valley up to 60 m deep at a
  0.4% grade; where the land climbs faster its water climbs with it as **rapids** (a fall line: boats stop, a portage).
  Big rivers (> 40 m) are fast water only on mountain grades. Braided rivers spread over most of their gravel bed, the
  bars standing out as islands. Still never on a wall nor in a trench (tested).
- **Turn-around spots**, widened into the channels for the default boat (`DEFAULT_BOAT`: 6 m beam, 1.2 m draft, 25 m
  turning circle): a **harbour** basin (to 340 m) at each navigable mouth, a **pool** (64 m+) at each head of
  navigation, at **confluences** and at least every ~3 km, **wide bends** where the river is already wide enough, and a
  broad **lake** (260–480 m across, ~1.6 km long, level water) on each trunk that does not already run through one.
  Where two channels' water overlaps, the deeper bed wins (a side river never makes a pool shallow).

### Boats (for games)

```js
const net = realm.boatRoutes({ beam: 6, draft: 1.2, turn: 25, margin: 2 });   // cached per boat
net.routes     // [{ id, reach, pts: [{ x, z, y, w, d, clear }], length, up, down, trunk }] upstream → downstream;
               //   clear = width of water ≥ draft; up / down = { kind: sea | join | lake | source | edge | rapids | falls | shallows }
net.links      // joins, lake crossings, the sea
net.spots      // [{ id, kind: harbour | pool | bend | confluence | lake, x, z, y, route, i, room (m radius), fits }]
net.portages   // [{ kind: rapids | falls, x, z, y, to: { x, z, y } | null, drop, length, below, above }]
net.fromSea    // Map route id → { down, up } metres sailed from the sea (Infinity: not by water)
net.furthest   // { route, end, x, z, y, km }
net.path(id, 'up')  // legs from the sea: [{ route, from, to } | { lake, from: [x, z], to: [x, z] }]
net.stats      // { routes, km, kmFromSea, spots, portages, furthestKm }
```

A route point is navigable for a boat when it is not rapids, at least draft + 0.2 m deep, and its deep water is beam +
2 × margin wide; a spot `fits` when its room holds the turning circle plus the beam. A bigger boat gets fewer routes (a
barge with a 14 m beam sails less; tested). Places: each trunk and big river ("The X River"), each harbour ("X Haven"),
each river lake. The map draws rivers at their width, the big ones named along their course, harbours as anchors.

Numbers (2026-12-10, default boat): 32 km seeds 1 / 2 / 3: 1 / 2 / 2 trunks to the sea, 129–130 m near the main mouth,
49 / 55 / 60 km navigable in all, 26 / 29 / 15 km joined to the sea, furthest 26 / 19 / 12 km up from the sea, 20–33
turn-around spots and 3–15 portages each; 64 km seeds 1 / 2: mouths 240 / 163 m, 203 / 228 km navigable, furthest
11 / 51 km from the sea.

## Ground detail (S2b)

Owner, 2026-12-10, on his iPhone: *"missing grass and other details from the biome kit"*, then *"The ground texture is
incredibly fuzzy everywhere, and there is no grass, bushes, or rocks."*

- **Grass and flowers:** the Biome Kit's ground cover (K11: 20 painted plants, three layers round the camera, the ONE
  wind shared with the trees — `createWind` in the page, passed to the Tree Kit trees and the cover). Per lattice point
  of the drawn ground: the biome's grass numbers (density × the cover's thickness, how dry) and its plant mix (16 mixes,
  one row each), softened over ~10 m across a biome border; nothing on water, rock, snow, bare sand or steep ground
  (those are NOT softened). The plants stand on the drawn ground's own triangles (2 m; 4 m on Low): the workers send each
  64 m tile's lattice heights, and the cover reads them from a window texture used round-robin (moving one tile copies
  one tile in). On foot the cover is centred on the camera; flying low it is centred on the ground ahead (up to ~60 m),
  and the plants grow up to 1.6× with height so they read as plants, not stipple. Off above 320 m. The ground under it
  is painted in the same plants' colours (`GC_GROUND_GLSL`), so where the last plant shrinks away it still reads as grass.
- **Rocks, stones, pebbles, small props** (`js/detail.js`, in the workers): each biome's own lists per hectare in clusters
  (Biome Kit `rocks` / `props`; the old blade tufts left out), its K8 rock family (moss, snow), worn in the painted stone
  of the province's rock (granite, sandstone, basalt, limestone, slate, frost granite) so the stones match the cliffs.
  Placed by fit too: scree, fallen stones and the odd boulder at the foot of cliffs; boulders on mountain slopes; river
  stones, pebbles and stones along wet banks and over braided beds; stones down dry washes. Never on water, on a cliff
  face or half on one (the slope under the whole footprint), nothing floats (Biome Kit `seat`). Solid ones are walker
  colliders. Drawn instanced (one draw per kind × look × stone), each shrinking into the ground over the outer 30 % of
  its reach: small things 50 / 70 / 90 m, stones 90 / 120 / 150 m, boulders 170 / 195 / 240 m (Low / Medium / High — never
  past where the ground starts sliding to a coarser piece). Realm Kit's own biomes (oasis, green river banks, river bed,
  dry wash, salt flat) carry their grass, plant mix and rock lists in `data/biomes.json`.
- **Shrubs (understory):** each biome's Tree Kit shrubs per hectare (gorse, holly, heather, juniper, berry bushes, ferns…),
  planted with the trees (`js/plant.js`) on a 4 m lattice, never on water, rock, snow or steep ground; drawn near only
  (kept off the far tree cards), no collider.
- **The ground picture, sharper:** the far scale now shades the near one (averaging two pictures halved their contrast),
  the near scale sampled a little sharper (mip bias −0.5, Low −0.3), a fine third scale and lifted light and dark within
  ~60 m (full to 18 m), anisotropy 16 (8 on Low; the device's limit applies), and the soil layers meet by their own light
  and dark instead of a soft average. Rock the same.
- **Budgets:** Low (phones) uses the Biome Kit's lighter cover layers (~24,000 slots; Medium ~50,000, High ~96,000) and
  drops half of the small things nothing collides with (never a solid one). Tiles are built in the workers (~20–35 ms
  each, two at a time); the instance lists are rebuilt on the main thread when you move 12 m (worst seen 21 ms Medium,
  29 ms High, 16 ms phone-sized), and a rock shape not built yet is made at most ~8 ms a frame.

Numbers (seed 1, 2026-12-10, this PC): rocks and props drawn near you — meadow 188 / 471 / 626, forest floor 144 / 410 /
623, badlands 443 / 939 / 1,406 (Low / Medium / High), in 10 / 30 / 33 draws. Frame time drawn and waited for
(`tools/detail-shots.mjs`): ~8–11 ms desktop Medium and High, ~9–13 ms phone-sized Low, within the noise of
`?detail=0` (~8–11 ms). Flights (`tools/flight.mjs`, 25–30 s): 0 frames with missing ground on desktop and phone-sized ×4 slower, over the
meadow at 30 m and the default run over the sea; the detail's own share of a frame ≤ 0.4 ms desktop, ≤ 1.1 ms phone ×4.
The few frames over 50 ms (2–5 a run) have no script time in them and appear on the published build too (Known).

## Owner look fixes (S2c)

Owner, 2026-12-10 (two batches of screenshots): *"a lot of triangles in the distance … most noticeable on mountains"*,
*"very noticeable around water"*, *"a road … doesn't change elevation. It causes a canyon to form around the road, which
leads nowhere"*, *"the lake is just a circle"*, trees *"load in in this weird circular pattern"*, near trees *"don't look at
all like the far distance LODs"* and *"pop in in batches"*; then: far terrain lower than near (*"a mountain rises out of
the ground"*), trees floating until ~100 m, cliff edges *"spill downward until you get closer"*, cliffs *"a mess of
triangles"*, *"rivers that follow a grid structure"*.

- **Channels follow the land** (`MAX_CUT` in `js/water.js`): a river held to its style's grade used to cut as deep as it
  needed, so the desert wash from the sea sat 220 m under the land 4 km inland (a trench to nowhere), and mountain rivers
  sat up to 1 km down with their banks ending as sheer curtains (the "triangles on mountains"). Now the deepest a channel
  sits below the land is 3 m (washes), 18 (lowland), 6 (braided), 80 (V valleys), 110 (U valleys); canyons and trunks
  keep their own rules. Wash points more than 15 m under the land: 213 / 314 → 4 / 286 (seed 1), 641 / 764 → 65 / 712
  (seed 2).
- **The far ground keeps its height** (`tools/lodgap.mjs`: drawn lattice vs the true ground, seed 1, 150 points per
  province): ridged octaves too fine for the spacing are replaced by their **average** (fading over one octave) instead
  of dropped (ridged noise only adds, so far mountains sank); canyon walls keep their steepness at every distance and
  widen **into** the canyon (rims stay put); rock bands melt into one clean slope where the spacing cannot draw them.
  Mean gap 8 m / 32 m / 128 m spacing: −1.10 / −2.90 / −8.31 m → +0.29 / +0.97 / +2.51 m; worst 748 / 941 / 964 m →
  85 / 159 / 205 m (red canyons); rims and peaks −2.4 / −11.1 / −37.7 → −1.3 / −7.2 / −25.1 m (a 128 m lattice cannot
  hold a sharp peak).
- **Clean faces, not saw-teeth** (`latticeHeights`, `js/nodebuild.js`): every drawn lattice point whose step to a
  neighbour is steeper than ~50° takes the mean of the ground over its own cell (itself + four taps), so a step crossing
  the lattice at a slant is one face, not a picket fence. The ground pieces, `realm.groundAt` (walking), the ground
  detail and the trees all use the same lattice (tested < 1 cm). A ground piece builds ~20–30 % slower in Node.
- **Trees on the drawn ground** (`js/plant.js` `drawn`, `js/trees3d.js` `DRAWN_GLSL`): each tree knows the drawn height
  under it at 4 / 8 / 16 / 32 m spacing and slides between them exactly as the ground pieces morph (the canyon floor's
  floating trees are gone). Planting a tile: ~7 → ~12 ms.
- **Near tree ↔ picture cross-fade per tree**: the near trees fade out and the pictures fade in over the same band
  (0.68–0.95 × the near ring) on ONE screen dither, complementary — every pixel is the tree or its picture, never neither,
  never a tile switching at once. Pictures are made for every tile (inside the band too).
- **Top pictures**: each kind is baked from the side and from straight above; looking down steeper than ~25° the top
  picture (a flat card at crown height, turned with the tree) takes over, fully past ~50° — crowns from above, not
  edge-on lines in rings round the camera.
- **The picture is the same tree**: the same species per spot (it always was), the same Tree Kit tint per tree, lit like
  the near trees (sun share on a leafy crown + sky light over π; the cards were ~4× brighter), no alpha division (the
  pale fringe), the atlas cleared to leaf green (no dark mip edges).
- **Oases** (`oasisRadius` / `oasisShore` / `oasisRing`): lobes and coves from a few smooth harmonics per oasis (radius
  0.45–1.4 × its size), the same shore for the bowl, the water, the biome and the Water Kit pool.
- **Shores** (`js/nodebuild.js`, `js/groundmat.js`): a dry vertex beside water carries the water's level, so the far
  view finds the shore inside each triangle (a smooth line, not the wet triangles' staircase); a lake's water reaches
  ~1.7 cells round its cells by distance (round, not a square window); a channel crossing a lake or the sea never builds
  its banks up out of the water (the straight dyke across the desert lake).
- **Rivers off the grid**: the plan-cell course is averaged over ±3 cells before corner cutting, and every river (not
  only meanders) wanders in bends that grow with its width (0.7 × width + 10 m, to 40 m). River steps within 3° of a
  multiple of 45°: 54 % → 14–16 % (no grid: ~13 %).
- **Ground look**: rock from ~40° on high bare provinces, ~46° elsewhere (was ~33°), its cobble picture drawn small
  (every ~2.2 m) and calmer from above — no more giant paving on gentle slopes; the ground a little less lit and a
  little more coloured (it sat high in the tone curve, where colours bleach).

Checks (2026-12-10, this PC): `tools/flight.mjs` desktop 0 frames with missing ground, 3 over 50 ms (live build: 3);
phone-sized ×4 slower 0 missing, 4 over 50 ms (live: 5); frame time over the savanna 10.3 ms (live 10.3); desktop and
phone-sized 0 console errors. Before / after pictures of the owner's spots: `node realmkit/tools/s2c-shots.mjs`
(`BASE=` the live page for "before") → `test-results/realmkit/s2c/`.

## Crisp ground (R3) and tree colours / spacing (T1), 2026-12-10

Owner: *"The ground texture is incredibly fuzzy everywhere"*, *"grass and dirt textures are just blurry and bad"*, on
cliffs *"textures spill between triangles"*; and, as a painter, *"our trees are too dark … they literally use black in
the textures … Black is bad. Dark colors should still be colors"*, *"big trees spawn too close to each other"*.

- **Slope rules per pixel** (`js/surface.js` `wf` / `r0` / `sand`, `js/nodebuild.js` `rule`, `js/groundmat.js`): a
  ground piece carries the layer weights BEFORE the slope rules, plus where steep rock starts and how much of it is
  sandstone. The shader works out rock (and snow sliding off) from each pixel's own slope (the triangle's real face,
  softened 30 % toward the smooth normal, with a little noise), so a long stretched cliff triangle no longer smears grass
  down the face or rock onto the ledge above. The vertices' own rock share is added past its middle, so the half-wall
  triangles at a cliff's foot turn rock along a wobbly line instead of grass climbing the wall in teeth.
  `surfaceAt`'s own `w` (with the slope rules) is unchanged: grass, rocks, trees and the map still use it.
- **Height blend:** each layer's brightness is its height; where layers meet, the taller wins inside a narrow band
  (6 % near, widening to 50 % by ~900 m, where the pictures are averaged anyway). Grass fills the gaps between stones.
- **No visible tiling:** the main scale is read twice with offsets picked by a smooth noise and blended by their own
  contrast (after Inigo Quilez's "texture repetition"); every read uses explicit gradients (`textureGrad`), so reads
  inside "is this layer here" branches are safe. The big scale is now a gentle **colour** drift (hundreds of metres),
  not a second copy of the picture.
- **Rock:** three projections weighted by the pixel's slope normal (sharpened), lit with its own relief: the picture's
  brightness read at two texture-space offsets along the main projection (Medium / High, fading out 30–120 m). A bump
  from screen derivatives of the picture came out as 2 × 2 pixel noise. The only derivatives left are the world
  position's, taken once in uniform control flow and guarded (the earlier attempt's black dotted seams).
- **New soil paintings:** grass, forest floor, dirt, sand and marsh mud are 1024 px paintings (Codex, free:
  `tools/codex-ground.mjs`, `data/ground-textures.json`, made seamless with no black by `tools/ground-textures.py`
  → `textures/ground_*.webp`); the soft 512 px Oathwild pictures were the "blurry and bad" ones. Each is normalised to
  its biome colour mostly by brightness (a vivid painting divided channel by channel blew its faint blue into teal
  speckles). Low (phones): a 512 px array, one read per scale, no bump, no fine grain (`GROUND_LOW`).
- **Trees (T1):** Tree Kit's colour pass (treekit README "Colours (T1)"): no black, darks as deep hued colours, colour
  padded into the leaf edges. The far pictures are baked from the same trees at load, so they follow (same S2c light
  match, same cross-fade). **Spacing by crown size** (`js/plant.js`): biggest first, a tree stands only where no
  standing crown is closer than `CROWN_GAP` (0.55) × the sum of the two crown radii (Tree Kit crown ÷ height); run
  over a 33 m margin so neighbouring tiles agree. A thick taiga keeps ~96 trees a 128 m tile (was ~138, some inside
  each other); giants keep their room. Planting a tile costs ~2× (the margin), in the workers.

Numbers (2026-12-10, this PC, seed 1): frame time at the five R3 spots 7.6–10.9 ms desktop before, 8.5–11.1 after;
phone-sized Low 8.3–11 ms; `tools/flight.mjs` 0 frames with missing ground (desktop 3 over 50 ms, as before; phone ×4
3). Pictures: `node realmkit/tools/r3-shots.mjs` (`TAG=before|after`, `PHONE=1`, `QUERY=&detail=0` for the bare ground)
→ `test-results/realmkit/r3/` (valley floor under a red cliff, cliff close-up, meadow on foot, forest from a low
flight, tree lineup near + far).

**The grain fix (12-10, owner on Realm 47, 64 km: "a weird grainy film … the grain moves as you move the camera").**
The world runs 0 … 66 km and a 32-bit float steps 4–8 mm out there, so near the camera the per-pixel world position
came in 4–8 mm stairs: the fine grain's texture coordinates jumped several texels, and the screen derivatives (the
pixel's face normal behind the slope rules, the texture gradients) were 0 or one stair, so pixels flipped between
rock, soil and side-view soil at random. The ground shader now takes every fine thing from `vRel` (the position from
the camera, made in the vertex shader): derivatives, face normal, distance, and the texture coordinates = `vRel` ×
scale + `uTexOff` (per scale, the camera × scale wrapped by 1000 repeats, worked out on the CPU in double precision
from the camera as the shader holds it); the no-tile noise is periodic over the same wrap. Steep soils blend into
their side view over a band (no per-pixel switch); the slope rules see the face at 0.5 (was 0.7) with a wider, wobblier
rock band. Measured (`node realmkit/tools/grain-shots.mjs`, `TAG`, `SEED`, `SIZE`, `PHONE=1` → `test-results/realmkit/grain/`;
speckle = mean pixel-to-neighbours difference on the ground, 0–255): seed 47 at 64 km 8.7 → 3.8, the frame-to-frame
change over a 4 cm pan 17.6 → 9.1; seed 1 at 32 km 2.8 → 2.5; frame time unchanged (8–12 ms). Left: rock / sand edges
still follow the triangles on rough slopes (the face decides, by design since R3); a softer rule is a look call.

## Freezes: the lag recorder and shaders built ahead (2026-12-10)

Owner: *"Sometimes the realm kit when flying around or zooming in freezes for 5-10 seconds and snaps back to smooth FPS.
How can we identify that?"*

- **The lag recorder** (`shared/lagmeter.js`, moved from Oathwild; Oathwild and Deepmark use the same file): always on,
  the last two minutes of frame times and every stall with what happened in it (shaders built, uploads, memory, draw
  calls, time outside our code, Chrome's long scripts) and Realm Kit's own marks (`js/lagnote.js` `note()`): ground
  pieces, worker replies, near water steps and swaps, tree picture bakes, detail rebuilds, far shadow redraws, any frame
  part over 8 ms, view switches, shaders held. **Realm → Look → Freezes**: a summary and **Send a lag report** (posted
  like the guest page's feedback: games.radgh.com `/api/report/general`, page `realmkit`, kind `lag`; no account).
  After any freeze over 1 s a toast offers to send it (not in the first 4 s after loading; at most once a minute).
- **Shaders built ahead** (`js/warm.js`): everything in view while the loading screen is up is built in its screen and
  shadow forms (`shared/shader-warm.js`), and the traveller is made then too (its first walk was a ~1 s stop). A mesh
  whose shaders are new waits out of the picture (its layers emptied) while they build, so a new species or rock
  appears a few frames late instead of freezing the page. Built programs are **kept**: three.js deletes a program when
  its last material is disposed, and the near water disposed its old bodies before the new ones were drawn, so every
  window rebuild built the water shaders again.
- **Measured** (`node realmkit/tools/lag-flight.mjs`: a fresh page, then six places, each flown, zoomed out and in on
  the map view, walked, flown up; `?warm=0` = before): desktop stalls 22 → 14, over 250 ms 7 → 2, over 1 s 1 → 0,
  shaders built inside stalls 19 → 1, worst 1113 → 509 ms; phone-sized 18 → 9, 6 → 4, 0 → 0, 13 → 1, worst 974 →
  324 ms. `REPORT=1` also sends the report to a stub (checked: page realmkit, kind lag, ~34 kB).
- Left: one tree-picture bake builds its shaders mid-frame (~150 ms, the bake's own light setup); "outside" stalls of
  200–500 ms around ground pieces and worker replies (uploads / the browser's own work). A real iPhone report will say
  whether its 5–10 s freezes are gone.
- (W2: the near-water window below is gone — the water is drawn by the ground pieces and built once.) **The near water's 46 s freeze** (12-10, lag reports #288 / #289, seed 47, 64 km, nearing a waterfall): a 3.3 × 5 km
  lake was drawn whole on a 4 m grid in one step (a million points, each measured against its 768-point outline); a
  1 km² lake was a 1.3 s step and rivers tumbling down falls 300 ms pieces. Now lakes and the sea are drawn only inside
  the window (+ 200 m) in tiles of 72 × 72 grid points, a lake tile reading its shore from an index of the outline
  (`lakeIndex`: z bands for inside / outside, 64 m cells for the shore distance, exact to 64 m); river pieces are cut
  by rows (≤ 260 rows, ≤ 48 points); the Water Kit's river finds its nearest segments through a cell index (same
  answers, `waterkit/js/bodies.js`); caps of 96 tiles and 220 river pieces a window. Every step is labelled in the lag
  notes. `tests/water-near.test.mjs` (removed in W2 together with the near-water window; `tests/w2.test.mjs` covers the water now) built the reported windows + a coast: worst step 4–13 ms (was 46,225).

## Felling (V2, 2026-12-10)

Trees can be chopped down on foot and knocked down by the vehicles; Tree Kit decides everything (treekit/README.md
"Felling": the world-edits list, the chop and vehicle rules, the fall, leaves, chips, the stump and what lies there).
Realm Kit only plugs it in:

- **Every tile through the edits list** (`js/trees3d.js`). When a tile arrives from a worker, each tree is looked up in
  the list (species + position to 10 cm, matched within 0.5 m) and marked cut; the near trees, the far pictures, the
  colliders and so the sun shadows skip cut trees, so a felled tree is gone at every distance and never comes back —
  also after the tile is forgotten and planted again, and after a reload. An edit hides that one tree **at once by its
  instance index** (its near instance scaled to 0, its far card's size 0) without refilling any tile; the next refill
  simply leaves it out. **Stumps and lying trunks** are their own instanced kinds (`species|stump|season`,
  `species|felled|season`), drawn near only (to the near ring), at the living tree's own scale (the stump is that
  trunk's) on its drawn ground; the lying trunk from the stump's edge along the fall, tipped to the slope. A felled
  tree's stump is a walker collider; vehicles drive over stumps.
- **Chop on foot** (`js/chop.js`): walking within 1.5 m of a trunk shows the tree's name, its hit points and a **Chop**
  button (key **F**; on phones the button). A swing turns the traveller to the trunk, draws the weapon and plays the
  sword swing (any held tool; no axe clip yet), and lands 0.3 s in: chips fly toward you and the tree shudders (more at
  the creak near the end). Hit points by trunk and wood (a 19 m birch 7 swings, a grown oak ~24); one side only → it
  falls away from you; notch from one side and finish from the other → it falls toward the notch.
- **Vehicles** (`drivekit/js/realm-drive.js`): Drive Kit's tree source is these trees — standing trunks with their ids
  (saplings, bushes and anything under 5 m soft: no post, flattened as the car rolls through), rocks as posts that never
  break — and each hit goes to Tree Kit's `impact` (saplings snap, young trees snap at speed and slow the car, grown
  trees stop it). A snapped tree falls along the car's path and stays lying.
- **Saved with the realm** (`js/cache.js`): the list goes to the browser's store with the cached realm 1.2 s after a
  change (`edits` store, dropped with the realm when it is evicted) and comes back when the realm opens again.
  `?edits=0` opens it with every tree standing. `window.realmkit.edits` / `.chop` / `trees.drawnAt(id)` for tests.

Measured (this PC, `node realmkit/tools/fell-look.mjs`, seed 1, a green-lowlands wood): a 19 m birch felled in 7 swings with F; frames through the whole fall 16.7 ms median / 16.8 p95 / 33 ms worst (one dropped frame, none over 50 ms) on desktop and phone-sized; starting a fall 1.4 ms (11–12 ms before the ground along the fall line was sampled once instead of per angle); the effects ~0.1 ms a frame. Before / after from near (22 m), mid (150 m) and far (700 m): the tree cut, no near instance and no far card at any of them, its stump drawn; still so after walking 1.2 km away and back (tiles dropped and planted again) and after a reload (the list saved: 1 tree). Phone-sized: right after the fall the tree was still in the arrays but hidden in place (near scale 0, far card size 0) — the instant hide; after the next refill it is left out. Vehicles (a test driver steering at the trunk, full throttle from 22 m): jeep into a 6.7 m young oak at 31.5 km/h → snapped, drove on at ~31 km/h; jeep into a 20.3 m maple → stopped dead (2.5 m from the trunk's middle), tree standing; rover into a 6.5 m oak at 19.6 km/h → snapped, drove on; rover into a 22.4 m maple → stopped. 0 console errors desktop and phone. Shots: `test-results/realmkit/fell/` (copies in `shots/fell/`: the jeep snapping a young oak, the rover stopped by a maple, chopping, the fall, the stump and trunk).

Not done: the far ground's painted canopy (past ~2 km) does not change for one tree (a cleared-area mask when a game
clears whole stands); an axe swing clip (the sword swing stands in); stumps and lying trunks are drawn only inside the
near ring (~250 m; at mid and far distance they are too small to see); clearing a stump.

## Cliffs + waterfalls (C1), 2026-12-10

Owner: cliffs are *"a mess of triangles"*, he wants *"a flat vertical face with a rounded top and bottom"*, textures
smearing between triangles, rock / sand edges in triangle teeth on seed 47's dune ridge, *"steep is good"* (no rolling
hills), a lake against a cliff face looked wrong; waterfalls: a pale glassy panel over the top ~20% of each fall, wider
than the white column, and no pool carved at the foot. Plan steps 7 + 8 (docs/realmkit-research.md §3, §4).

| Part | How | Code |
|---|---|---|
| **Cliff profile** | The world grid keeps every riser at least 2.5 × its finest wave wide (~80 m at 16 m cells) and erosion's scree softens it again: from close by a cliff was a draped ramp, a dome. Finer than the grid, a STEP is re-shaped across itself from the grid's own numbers: along the grid's slope the lowest and highest ground within ±5 cells (its foot and its top), and the point's place between them put through a cliff profile squeezed 1.6× toward the middle — a talus apron (concave), one straight face, a rounded lip. Only steps: the grid over ~42° AND the climb packed into part of the window (an even or curving mountainside keeps its shape); a point never goes below the ground 20 m downhill of it or above the ground 20 m uphill (no moat at a foot). Fades out between 16 and 32 m detail, so far ground keeps its height (far − near +0.13 m on average, test ≤ 0.3). Reading the grid, not the formulas: the tableland formula's risers sit 15–20 m off the eroded grid's, and differencing the formulas dug 40 m trenches at the feet (tried first). | `shape.js` `cliffAt` |
| **Ribs** | On faces over ~37° a zero-mean push of ±2.4 m along the slope (11 m and 4 m noise, near only): a fraction of a metre sideways on a face — gullies and buttresses instead of a smooth sheet. It is in the height, so it sits on the drawn surface at every distance and the walker / Drive Kit feel exactly what is drawn (a vertex shader push would not). | `shape.js` `ribsAt` |
| **Strata** | Rock bands, canyon walls, mesas and the tableland risers use the same profile (`relief.js` `cliffProfile`: cubic apron, straight face, cubic lip, C1) instead of a smoothstep, in the world grid too. | `relief.js`, `fields.js` |
| **Rock edges per pixel** | The slope rule reads the smooth normal (0.2 of the triangle's own face, was 0.5) with wobble at 25 / 5 / ~1.5 m (the last in camera-safe coordinates): the rock / soil / sand line wanders naturally instead of following the triangles. Dune country: rock only past ~55° (a slip face is loose sand at its angle of repose). | `groundmat.js`, `surface.js` |
| **Plunge pools** | Below every fall the river itself widens and deepens where the water lands (thrown out by its flow, the same throw as the sheet): half-width 0.3 w + 0.55 √(drop × flow) (to 32 m), depth 1 + 0.012 drop √flow, at least a third of the half-width (to 12 m), over ~5 points (~100 m). It is the river's own width and depth, so the carving (the world grid and the fine ground), `realm.waterAt` (wading, swimming), the ribbons and the map all have it. A pool keeps steep sides (deeper than 0.3 × its half-width: no wading shelf; rivers stay ≤ 0.21). Each fall records `pool: { r, d, at }`. | `water.js` |
| **The lip** | The sheet's top is the river's own water curling over: a streaked deep green-teal (a colour, not black), nearly opaque, little sky reflection, turning white within its first ~6 m of drop (it was pale glass by share of the drop: 60 m of glass on a 300 m fall); softer sides (no pale slivers beside the column); the foam disc stays on the pool. | `water3d.js` |
| **Sound** | Not done: Sound Lab (`sfx/`) has no water / falls loop (only `ambience.wind`, splashes and a pour), and Realm Kit plays no sound yet; a falls roar needs a new Sound Lab id (recording or synth) plus a distance mixer — its own small job. | — |

Measured (this PC; seed 7 = escarpments, red canyons, dunes; tests/c1.test.mjs and the tools below):

| | before | after (C1) |
|---|---|---|
| steepest 8 m across seed 7's three tallest escarpments (rise ÷ run) | 4.1 / 1.2 / 6.0 (76° / 49° / 81°) | 8.0 / 1.4 / 10.3 (83° / 54° / 84°); the middle one's bands are wider than the window (left a slope) |
| ground round seed 7's five tallest escarpments over 45° / 60° / 70° (2 m) | 0.267 / 0.165 / 0.083 | 0.200 / 0.126 / 0.096 (faces narrower and steeper, ledges wider; the world grid's own shares are unchanged) |
| far − near ground, 3,000 points of seed 1 (test ≤ 0.3 m) | −0.02 m | +0.13 m (re-shaping every steep slope, alpine walls too, gave +0.45: hence the steps-only gate) |
| plunge pools, seed 1's five tallest falls (water over the bed where it lands) | ~2 m (the river's own) | 6–12 m; pools 36–64 m across |
| a ground piece, Node (64 / 512 / 4096 m) | 11.8 / 10.7 / 9.4 ms | 12.6 / 11.0 / 9.9 ms (in the workers) |
| `heightAt` (seed 1, anywhere) | — | 2.4 µs (README W1: 2.6–6) |
| page ready, seed 1 / 7 desktop · seed 1 / 7 phone-sized | 20.3 / 21.2 · 12.1 / 12.7 s | 20.7 / 21.5 · 12.2 / 12.9 s (generation unchanged: Node seed 1 ~15.5 s, uplift 6.9 s, erosion 3.7 s) |
| frame (shadows + render + read-back, median of each spot's median; noise ±1 ms between runs) | desktop seed 1 / 7: 10.0 / 9.6 ms; phone-sized 10.8 / 10.5 | 9.3 / 9.9 ms; phone-sized 10.1 / 10.1; seed 47's two dune spots 8.4 → 9.6 |
| `tools/flight.mjs` seed 1, 20 s: missing-ground frames / over 50 ms / worst | desktop 0 / 1 / 133 ms; phone-sized ×4 slower 0 / 1 / 200 ms | desktop 0 / 1 / 133 ms; phone ×4 0 / 1 / 200 ms |
| console errors (every shot run, desktop + phone) | 0 | 0 |

Checks: `node --test realmkit/tests/c1.test.mjs` — 7: the profile (apron, one straight face, rounded lip, no kink); seed
7's escarpments drawn steeper than the grid with a lip and an apron within 40 m, no moat (nothing > 6 m under the
grid's lowest ground within 24 m); more ground over 70° than the grid, ≥ 65% of its ground over 45°, ≥ 10% over 45°;
on a cliff the walked ground = the drawn triangles (< 1 cm); every fall has a pool, wet and deep where it lands and
across; rivers never deep enough to pass for a pool; no rock on dune slip faces. Pictures: `node realmkit/tools/c1-shots.mjs`
(SEED, SIZE, TAG, ONLY, PHONE, BASE) — an escarpment near and from 1.6 km, a canyon wall from its floor, a butte, the
steepest alpine face, a dune ridge (seed 47 at 64 km), the two biggest falls close and the biggest from ~900 m, a lake
by its steepest shore → `test-results/realmkit/c1/` (sheets `sheet-*.jpg`; copies in `shots/c1/`).

Left: the cliff faces still wear the same rock picture as any slope (cobbles on granite, bands on sandstone) — a
cliff-face texture or Biome Kit cliff pieces placed along the known lines (research §3) would be the next step; the
apron is ground, not scree pieces; the ±5-cell window leaves very wide escarpment bands (> ~160 m) as smooth slopes
with crisp ends; the share of ground over 45° round escarpments falls to ~0.8 × (faces narrower, ledges wider);
no falls sound (above); no cliff carved back behind a fall.

## Maps (W4), 2026-12-10

Owner, 2026-12-10: *"Map view is pixelated and blurry"*, *"the Realm button map looks wonderful … use it as the full
screen map"*, a minimap, world and region maps, *"not a fan of region names everywhere"* (fewer, no overlaps, readable,
no white text on snow), and the painter's rule for every colour: no black, dark colours stay colours.

**One picture, every zoom.** The map is drawn from the world data itself (docs/realmkit-research.md §6), in square
pieces of 256 pixels at the zoom they are shown at (`js/maptile.js`): the whole realm is one piece, each level down halves
it, down to ~1 m a pixel. A piece reads the one height (`heightAt`, with the fine detail below the world grid as the zoom
closes in) and the cover (`surfaceAt`: the ground layers, rock tints, snow, forest canopy from above, the water by depth),
so it is sharp at any zoom — the old map view was the 3D ground seen from above, which shows its coarse far pieces as
blocks. The look is the Realm panel's map (the owner liked it), with light from three sides (north-west, softer west
and north) and a little ridge-and-valley shading; shadows cool toward slate blue and no colour falls under a coloured
floor (black lava in shadow reads as slate violet). Rivers are lines at a width that stays readable (≥ ½ pixel, a
trunk ~4 pixels) until the river itself is a few pixels wide, then the water shows; the world past the realm's edge is
drawn too, veiled.

**Pieces in the workers, kept.** The page asks the workers for the pieces in view (the middle first, the parent level
too, so a soft picture fills in at once and sharpens), keeps up to 300 (150 on phones / Low) and draws them with
`drawImage` — panning only places pictures. After the loading screen the far levels are drawn ahead, a piece at a
time, so the first open is sharp at once. Opening the map stops the 3D views (no ground, trees or drawing), so the
workers have time for the map. The panel's map and the minimap are the same pictures.

**Names (`js/labels.js`).** The names worth showing: the lands (ranges in letter-spaced capitals along their length),
the named big rivers (along their course), lakes, harbours, volcanoes, summits, oases, salt flats, falls and passes
(small signs from their zoom on). Placed for the whole realm once per zoom step (a quarter of a zoom level; 1–4 ms), so
names do not jump while panning. Mewo2-style: the most important first; each tries a handful of spots (round its
land's middle and its regions' middles, along its river with the bend under the name counted, beside its sign, inside
its lake) and keeps the lowest penalty — over water for a land or over land for a lake, near the edge, over a sign —
never one that overlaps a placed name or leaves the map. A land is named only when its name fits inside it, a river only
when 2½ names' worth of it shows, lakes from 40 m a pixel, summits from 13: the whole realm on a phone shows 2–3 names.
Text is a dark coloured ink (warm brown on land, deep blue on water) over a pale halo 3.5–4 px wide (≥ 7 : 1
contrast), so it reads on snow, sand and dark forest alike. Names keep out from under the page's buttons; the small maps
(panel, minimap) show names a little smaller and only whole ones.

**Region map.** The full map's **Region** button (or `maps.full.region(x, z)`): the land under the middle framed (a big
land: the part ~11 km round that spot), its name and kind in a chip — the same pieces as the world map, finer, with the
lakes, harbours, summits and falls named.

**Minimap** (top left, under the bar). North up: it agrees with the full map, its names stay upright and are placed once
per zoom (a turning minimap would have to place them again every frame), and your arrow shows the way you face. About
1.2 km across walking, a little more driving, growing with your height flying. Tap it for the full map. On / off: Realm →
Look → Minimap (kept in this browser). On a phone it is 116 px, clear of the stick (bottom left) and the buttons (bottom
right).

**For other games:** `createMaps({ realm, pool, host, you, onGo, onClose })` (`js/mapview.js`): `maps.full.open / close /
go({ x, z, mpp }) / region / world / me`, `maps.mini.on`, `maps.drawInto(canvas)`; the pool's worker needs the `tile` op
(`js/worker.js`). `renderTile(realm, { x0, z0, span, px })` and `placeLabels(items, { size, mpp, measure, isWater })` are
pure (Node too).

Measured (this PC, `node realmkit/tools/w4-shots.mjs`, seed 1; desktop 1366 × 860 / phone-sized 390 × 844 at 2×):
- opening the map (key 2 → first picture on screen): 4.4 ms desktop, 3.2–4.2 ms phone; every piece in view sharp
  2.5 s / 2.8 s after opening (the realm framed);
- a piece in a worker: ~0.3 s (296–354 ms; finer zooms are a little slower);
- drawing a frame of the map: 0.1–0.3 ms, the worst while dragging and wheel-zooming 5.1–7.2 ms desktop, 5.8 ms phone
  (pinch); placing the names for a zoom step 0.6–4 ms;
- the deepest zoom (1 m a pixel): drawn in 0.2 ms a frame, sharp 4.5 s desktop / 1.9 s phone after jumping there; a fresh
  area at 10 m a pixel sharp in ~5.5 s;
- main-thread steps over 50 ms while opening, jumping, panning, pinching and zooming: **0** (the browser's long-task
  record); 0 console errors. Page ready unchanged (20.3 s desktop, 12.1 s phone-sized).
Shots: `test-results/realmkit/w4/` — `before-*` the old map view (3D from above at 30 km / 6 km / 900 m), `after-*` the
full map whole (world), at 10 m (mid) and 1 m a pixel (close), the snowy wastes with names (snow), the region map, the
place card, the minimap walking and flying, the panel; `-phone-` the same phone-sized; copies in `shots/w4/`.

Not done: names curved along rivers (they are straight, set along the river's line where it is straightest); hand-drawn
relief signs (Azgaar-style mountains and trees) — a job for the owner's painting; roads and trails (W3 / S3) and towns
on the map; contour lines and a paper texture (cheap later in the piece renderer); a real-phone check.

## Roads, trails + towns (W3/S3), 2026-12-10

Owner, 2026-12-10: *"Ideally roads should be laid out similar to rivers, flowing terrain and choke points and besides
water but only crossing with a bridge when necessary"*; trails *"between biomes that carve through brush and trees, cross
water at low points"* and reach tiered mountains on foot, usually subtle; *"villages should typically be flattened until
we add terrain height variation to the city planner kit"* (stepped plateaus are S3b, later); steep cliffs are good (route
round them or use switchbacks); no black. Plan step 9 (docs/realmkit-research.md §8, §10 step 4).

**One new stage, NETWORKS** (`js/network.js`), at the end of `generateRealm`: after the water is carved and the places
are found, before anything is planted. It reads the world grid, the rivers and the places, writes the towns and the road
corridors INTO the world grid, and leaves plain data. The one height (`shape.heightAt`) then reads the plateaus and the
corridors exactly (`createNetQuery(net).carve`, before the river channels so a ford keeps its bed and a bridge's river is
never filled), so the drawn ground, the walked ground (`groundAt`), Drive Kit's heightfield, the trees, the grass and
the map all agree by construction.

| Part | How | Code |
|---|---|---|
| **Routing grid** | 64 m cells from the world grid: mean height, steepness (and its neighbours'), sea and lakes, every river rasterised with its width, depth and whether it can be waded; distance to water, to big rivers, to still water. The land a track can reach (16 moves, switchbacks allowed) is flooded into pieces; every piece of 60 km²+ gets towns. | `network.js` |
| **Towns** | The House Kit presets placed by fit on a 256 m candidate grid: a **market town** by a harbour (S2 boat spots), a big river or a lake; **farming villages** near water on open land (an oasis counts in the desert); **frontier outposts** within ~3 km of a pass; **farmsteads** 1–5 km round the villages. A site must be dry, clear of rivers and cliffs, flat inside its radius (range ≤ 8–16 m by kind) and gentle in its 80 m blend ring (off the plateau by at most half that range at the edge, then 1 : 6). Then FLATTENED in the world grid: a plateau at the site's mean height, a smoothstep ring out to the ground. Turned so the main street points at the nearest town; its gates are the preset's road ends on its bounds. Counts by land: a market town per ~240 km², a village per ~110, an outpost per ~300 (≤ passes), a farmstead per ~45. Named by Name Forge in the land's language ("Fort X" for an outpost, "X Farm"). | `network.js`, `features.js` |
| **Roads** | Galin-style cost A* on the routing grid, 16 moves: the cost of a step grows with its grade (steeply past ¾ of the class's limit), with a rough side slope, and is closed past a hard limit — beyond which a step can still be climbed by **switchbacks** (the line grows by grade ÷ limit, plus the hairpins' price) up to 22 % (highway), 38 % (road), 45 % (track); sea and lakes closed (and their shores dearer); a river costs one crossing (a ford where shallow and narrow enough for the class, else a bridge priced by width, closed over 160–220 m); running along a river costs six times; valleys beside water 14 % cheaper; an existing road at 45 % (so later roads join it). Hierarchical: **highways** between market towns, **roads** along a relative-neighbourhood graph of the towns (+ joins between what is left apart), **tracks** from each farmstead to the nearest road. The paths' edges are merged into one graph and walked into polylines between junctions; a road may run on THROUGH a town (in at one gate, along its main street, out at another). | `network.js` |
| **Profiles** | Each line smoothed (Chaikin), resampled every 10 m, then: where the ground climbs faster than the class's grade over ~80 m, that stretch is relaid as a **zigzag** (legs ≥ 32 m apart, as wide as the climb needs, hairpins rounded at the corners); the **crossings** found along it (runs of river water): a ford, or a bridge whose kind Net Kit's `chooseCrossing` picks from the span, depth, bank height, class and the nearest town's culture (House Kit's 11 bridge kinds), the deck pinned over the water with the kind's clearance; then the profile: the ground smoothed along the way (80 / 60 / 40 m), kept 0.6 m over any still water and 0.35 m over a river's water beside it, the town's level inside a town, relaxed and clamped to the grade both ways (60 rounds). A fill over ~10 m becomes a **dry viaduct** (or a timber trestle near a timber town, ≤ 60 m) instead of an embankment. | `network.js` |
| **Into the ground** | The world grid: every cell within the road's half-width + a cell takes the profile, an embankment 1 : 1.5 out to the ground (3–30 m), the strongest road per cell, the river banks left alone. The one height: the same corridor exact (flat across, embankments), trails a gentle pull (60 %, 1.5 m shoulder, near detail only), towns their level. | `network.js` `createNetQuery`, `shape.js` |
| **Trails** | Helbing's active walkers: places people go (town gates, passes, summits, the tops of escarpments, lakes, falls, oases, biome borders), trips between pairs weighted size × size ÷ distance (each place's best trip + the heaviest, ~40–70), within the land a walker can cross; three rounds, each step cheaper where earlier walkers wore the ground (×1 / (1 + 0.4 × wear), down to 0.3), the wear fading between rounds; roads cheap to share. The last round's edges worn twice or more are **trails** (2 m), once **footpaths** (1.3 m). Rivers waded where ≤ 1.1 m deep (fords), stepping stones or a footbridge over a narrow deep one, a road's bridge otherwise. Switchbacks up steep slopes (legs ≥ 12 m apart), and a check on the drawn ground: where a trail would climb a face over ~48° (a cliff band the routing grid could not see), those cells close to walkers and the trips through them walk again (up to three times). | `network.js` |
| **Drawn** | Roads and trails painted **per pixel** in the ground shader from their own segments (a 32 m cell index → segment list textures; antialiased by the pixel's footprint, a road thinner than a pixel fades by its share): packed-earth browns in the dirt picture's grain, lighter where wheels wear the middle, trails darker with a wandering edge — no black. Towns: the real House Kit settlement within ~1.6 km (1.1 km Low), laid out in a worker and fetched in batches from that one worker (a market town is ~1.7 MB of parts; one message decoded in ~21 ms), put together 2.5 ms a frame and handed to the picture one 64 m chunk a frame; far: a box + roof block per house in its colours, every town in two instanced draws, hazed like the ground. Bridges: their House Kit bridge within ~3.5 km, the same way. No trees on a road (+4 m), a trail (+1.5 m) or in a town; no shrubs, grass, rocks or props there either. | `groundmat.js`, `towns3d.js`, `townbuild.js`, `surface.js`, `plant.js`, `detail.js` |
| **Walked** | The walker stands on a bridge's deck when its feet are near it (`realm.deckAt`), steps round the towns' houses, walls and props and the bridges' parts (House Kit collider boxes, turned); Drive Kit's heightfield takes the decks too (`drivekit/js/realm-drive.js`). | `controls.js`, `drivekit/js/realm-drive.js` |
| **Map** | Roads as cased lines of constant screen width by class (tracks from ~45 m a pixel), trails dashed (footpaths close in), bridges as decks, the towns' houses from above close in (their footprints in roof colours); a house sign and the name through the label placer (a market town from ~60 m a pixel, a village ~32, an outpost ~26, a farmstead ~9). The Places list has **Towns** (fly to / walk). | `mapview.js`, `labels.js`, `page.js` |

### For games

```js
realm.settlements()  // [{ id, preset, x, z, yaw, level, R, B, culture, pop, gates: [{ x, z, ox, oz }] }]
                     //   the House Kit preset's own frame turned by yaw (townToWorld / worldToTown in js/network.js);
                     //   js/townbuild.js townPlan / townShapes lay it out with the House Kit (planSettlement, seed townSeed(realm, town))
realm.roads()        // [{ id, tier: highway | road | track, width, pts: [x, z, y, flag, …], crossings: [ids], town? }]
realm.trails()       // [{ id, tier: trail | footpath, width, wear, pts: [x, z, y, flag, …] }]   flag 0 ground, 1 deck, 2 ford
realm.bridges()      // [{ id, road | trail, tier, kind, dry?, reasons, at, span, width, depth, surface, culture, spec }]
                     //   spec = a House Kit bridge description (hk.build({ bridges: [spec] }))
realm.fords()        // [{ id, road | trail, tier, at, width, depth, surface }]
realm.deckAt(x, z)   // a deck's walked height or null;  realm.netAt(x, z) → { road, roadTier, trail, town }
```
`brief.networks = false` makes a realm with none (the page: `?networks=0`, for before / after).

Numbers (2026-12-10, this PC):

| | |
|---|---|
| seed 1, 32 km, Node, 1024² grid (the tests) | 19 towns (1 market town, 2 frontier outposts, 5 farming villages, 11 farmsteads; a second market town found no fit), 56 roads 68.6 km (19 road, 37 track), 61 trails 70.1 km, 19 bridges (6 wood, 3 long trestle, 2 covered, 5 dry viaducts, 3 trestles), 10 fords, one network of all the towns; stage 1.8 s (grid 0.09, towns 0.18, roads 0.58, profiles 0.16, trails 0.72, carve 0.02 s); 340 kB of JSON with the realm |
| seed 1, the page's 2048² grid | 12 towns (1 / 1 / 3 / 7), 33 km of roads, 78 km of trails, 16 bridges, 7 fords; stage 1.1–1.2 s in the page's worker (Node 1.2 s) |
| seeds 2 / 3 / 7 (1024²) | 22 / 20 / 19 towns, 108 / 115 / 50 km of roads (seeds 2 and 3 with highways: 3 and 2 market towns), 83 / 81 / 119 km of trails, 51 / 17 / 15 bridges, 20 / 5 / 13 fords; stage 3.7 / 1.2 / 2.4 s |
| grades (profile, 10 m steps) | highway ≤ 0.081 (limit 0.08), road ≤ 0.121 (0.12), track ≤ 0.162 (0.16) on every seed; trails ≤ 45° on 99.9 % of their steps (seed 1: 5 of 7,074 steeper, worst 1.10; seed 7's worst 1.46 — the walker climbs to 1.6) |
| cut / fill | fills over ~10 m become viaducts (fill ≤ 10–20 m); cuttings deeper than 20 m 0 / 1.9 / 2.1 / 0.6 % of road length (seeds 7 / 1 / 2 / 3), deepest 17–115 m (Known) |
| towns | flat within 0.3 m at their level (tested), the blend ring no steeper than the land round it; trees, shrubs, grass, rocks none on roads (+2–4 m), trails or in towns |
| page ready, seed 1, first visit / again (before = `?networks=0`, same build) | desktop 21.5 / 7.7 → **22.6 / 8.1 s**; phone-sized (1024²) 12.7 / – → **14.3 / 6.0 s**; main heap 303 → 332 MB desktop, 220 → 215 MB phone |
| frames | the towns' own work ≤ 8 ms a frame desktop (worst slice; 2.5 ms budget), ≤ 15.5 ms phone-sized at 4× slower (`tools/w3-approach.mjs`: flying in to a market town over 25 s); `tools/flight.mjs` 0 frames with missing ground (desktop 1 over 50 ms, worst 133 ms as before; phone ×4 2, worst 200 ms as before); frame medians unchanged (16.7 ms at vsync in every W3 shot) |
| console errors | 0 (every run, desktop and phone-sized) |

Checks: `node --test realmkit/tests/w3.test.mjs` — 7 (seed 1 at 1024², ~20 s): every town on the road network (a town's
gates joined; at most one network per piece of land; no town alone); highway / road / track never over their grade, the
walked ground on the road's profile (< 15 cm, 99 %), trails ≤ 45° on 99.5 % of their length and never over 1.5; no road
or trail in a lake or the sea, a river crossed only by a bridge or a ford, every bridge over water with dry ends and its
deck over the water (dry viaducts over gullies), fords ≤ 1.1 m; no tree on a road (2 m), a trail or in a town, a road
bare of grass; every town flat within 0.3 m at its level, its blend ring no steeper than the land round it, the House Kit
lays out every preset inside its plateau, a bridge built from House Kit parts; trails reach passes (≥ 40 %), ford
rivers, take only light bridges, both trails and footpaths; the networks survive the data round trip, the same seed
gives the same networks, `networks: false` gives none.
Pictures: `node realmkit/tools/w3-shots.mjs` (`PHONE=1`, `SEED`, `SIZE`, `ONLY`, `QUERY`) — a town on foot, from ~3.4 km and from
above, a road toward a pass, the longest bridge, a ford, a trail in a wood, a trail near an escarpment, the map close
on a town, at ~18 m a pixel and whole → `test-results/realmkit/w3/` (+ `*-numbers.json`, `sheet-desk.jpg`, `sheet-phone.jpg`), copies in
`shots/w3/`. `node realmkit/tools/w3-approach.mjs` (`PHONE=1`, `THROTTLE=4`) — frames flying in to a town while it is built.

Not done / left:
- **Tunnels**: a road between two pinned bridge decks that must cross a ridge with no room for switchbacks cuts
  through it (0–2 % of road length deeper than 20 m; seed 2's worst 115 m). Galin's tunnels for high classes, or a
  re-route when a cutting would pass ~20 m, are the next step.
- **Drive Kit and houses**: vehicles feel roads and bridge decks but do not collide with the towns' houses (the walker
  does); House Kit boxes as Drive Kit posts / walls is its own small job.
- **Towns at night**: no window lights or town glow yet (Planet Kit's `townLights` could be ported); far stand-ins are
  plain blocks + roofs.
- **Terraced towns (S3b)**: towns are flattened plateaus; stepped plateaus with retaining walls wait for the city
  planner's terrain heights.
- **Passes**: trails reach fewer than half of the passes (seed 1: 5 of 12 within 1 km); the rest stand in ground the walkers
  cannot cross (a separate piece of land, or cliff bands all round).
- **Highways**: only between two market towns, so a realm with one (seed 1) has none.
- **House Kit streets on the map**: the map shows the towns' house footprints close in, not their streets.
- **Curvature in the routing**: Galin's curvature limit is not in the search state (64 m cells, 16 moves); lines are
  smoothed afterwards, and hairpins only appear in switchbacks.
- **A real-phone check**.

## Sky + weather (W5), 2026-12-10

Owner (12-10): *a skybox in Realm Kit, a sky that varies by biome and weather, natural simulated weather — fronts that move
across the world, not random switches per place*; painter's rule: *no black — dark colours stay colours (night skies deep
blue / violet)*; *some regions have very long views: keep the far view readable (haze by humidity, not a grey wall)*.
Step 10 (last) of the approved terrain plan (docs/realmkit-research.md §7).

**The weather is a simulation of the whole realm** (`js/weather.js`, pure: the page, workers, Node and a game server get
the same numbers; nothing is stored — it is worked out from the realm's own W1 fields and the seed):

| Part | How |
|---|---|
| **Fronts** | Weather systems are born one after another (every ~8–11 h, more often in wetter worlds), each a front LINE moving across the realm with the world's wind (± 25°) at 7–15 km/h. A **warm front** pushes a cloud shield ~40 km ahead with steady rain in a wide band at its edge; a **cold front** is a wall of cloud with a narrow band of heavy rain (thunder when the air is warm) and showers in cells behind it; a **squall line** is narrower and fiercer. Each line bends and bows and fades along its length, so a front can soak one end of the realm and miss the other. Between fronts: fair-weather cloud from the air's humidity, more in the afternoon, drifting with the wind. |
| **The land** | Rain falls where W1's rain field says the air gives up its water: a front crossing a range rains on the windward side and hardly at all in its **rain shadow**; the lee is clearer too. |
| **Temperature** | W1's field (latitude, height) + the day's swing (warm afternoons, cold dawns, less under cloud) − rain chill. Precipitation is **snow at 0 °C or colder** (mixed to 2 °C): on the peaks and the cold side, where the ground keeps its snow. |
| **Fog** | Still, humid, clear nights → fog at dawn, lifting by late morning, some mornings more than others; mist in rain; damp after rain. |
| **Wet ground, lying snow** | From each front's own motion (the time since its rain band passed a place is a straight line in time): wet ground dries over ~2–5 h (faster warm and windy), snow lies up to ~30 h and melts above freezing — smooth, and the same for the same t whoever asks. |
| **For games** | `realm.weatherAt(x, z, t)` (t = hours of realm time; t % 24 = the time of day) → `{ kind (clear, cloudy, fog, rain, storm, snow), cloud, precip, rain, snow, fog, wind (0 calm … 1.5 storm, the Tree Kit's strength), gust, windDir, tempC, humidity, wet, snowCover, lightning, front }`; `realm.weather.systems(t)` the fronts (type, strength, heading, speed, a point and the line); `.nextPeak(x, z, t, hours)` when it will rain hardest at a place. A game's server and its players agree without sending weather. |

**Drawn** (`js/sky.js`, `js/clouds3d.js`, `js/weather3d.js`), one set of numbers for everything:

| | |
|---|---|
| **Sky** | A painterly gradient model keyed by the **sun's height** (so dawn and dusk match): zenith and horizon colours, the sun's colour; Planet Kit M6's dusk grade (a warm low sky on the sun's side, a rose band above, violet-blue opposite); **deep blue-violet nights** with stars (two layers and a faint band, twinkling, a pixel or two at any screen size) and a near-full **moon** opposite the sun that becomes the light (cool blue) — the land at night is navy and moonlit, never black. The place's air: humid → a paler, whiter horizon and more haze; dry → a deep blue zenith and long clear views; hot + dry → a warm dusty horizon; cold → crisp; high up → a deeper sky. High thin cloud far overhead (Medium / High). |
| **The same sky everywhere** | The sun (or moon) colour lights the ground, trees, water and towns; the haze is the horizon's own colour (the far land melts into the sky); the Water Kit water reflects the same sky function (`SKY_GLSL`, now with dusk, overcast, moon and lightning); the shadows follow the moon at night. |
| **Clouds** | The **weather picture**: a 96² (Low 64²) texture over three realms square — cloud cover, precipitation, wet ground, lying snow — worked out from the model a few rows a frame (≤ 0.6 ms; Low 0.35) whenever the clock has moved ~3 realm minutes, the old one fading into the new over a second. The **clouds** themselves: since 2026-12-12 a ray-marched cloud **volume** over the realm's land + 1.6 km (lower in heavy rain), shaped by the picture's cover — see "Volumetric clouds (2026-12-12)" (the W5 flat deck and R6's slab of slices are gone). **Cloud shadows** move over the land (per pixel; Low uses the picture only). |
| **Weather here** | Sampled at the camera 5 times a second and eased (a jump in time settles in a moment, not a cut): **rain and snow** round you (Tree Kit's streaks leaning with the ONE wind, splashes, veils and ground mist near the ground — flying high only the streaks), **lightning** (Tree Kit's strikes: the sky, the cloud bases and the land flash), the **ONE wind** (Tree Kit `createWind`, shared with the grass) set from the weather's strength, gusts and direction, **wet bark and leaves** and **snow on the crowns**. |
| **Ground** | From the picture: **wet ground** darker with the sky and the sun's glint in it; **puddles** fill the flat spots near you (Tree Kit's puddle field) with the sky in them and **rain rings**; **snow lying** on flat ground (not on rock, steep slopes or under canopy; roads stay darker). The water gets **rain rings** (Water Kit `surface-glsl.js` `WS_RAIN`, new, opt-in). |
| **Valley fog** | A layer lying in the valleys round the camera (its top 30–120 m over the lowest ground within ~1.5 km, thinning fast above): ridges stand out of it, no white wall; rain's mist goes into the haze instead. In every material that reads the air (`AIR_GLSL` `uFog`). |
| **Map** | The full map's **Weather** button (W4): cloud soft white, rain blue, snow pale violet, thunder deep violet, and in Live the fronts as map lines — cold blue with teeth, warm red with bumps, squall violet — pointing the way they move. |
| **Look tab** | Time of day; **Day** ‹ › (the weather goes on day to day); **Clock** Stopped / 1 h a minute / 1 h in 5 s; **Weather** Live / Clear / Cloudy / Fog / Rain / Storm / Snow (a pick is the same everywhere); a line with the weather here ("Rain · 14 °C · wind 23 km/h from the west · rain in about 40 min"); **Clouds** Low / Medium / High; haze. All kept in this browser. |

Shaders: the sky, the cloud deck and the ground's new code are in the scene at load, so `js/warm.js` builds them behind
the loading screen; the rain / snow / splash pieces (hidden until it rains) are built then too (`wx.warm`).

Measured (this PC, seed 1, 32 km; before = the published build on 8400, same tool): **frame median, clear weather**
desktop 9.4 → **9.4 ms** (p90 12.4 → 13.0), phone-sized (Low) 7.2 → **7.5 ms** (p90 8.1 → 8.7) (`tools/look.mjs perf`);
on foot, each weather picked in turn (`tools/w5-shots.mjs PERF=1`): desktop clear 8.6–8.7, rain 8.6, snow 8.2, storm
8.6 ms; phone-sized clear 9.5–9.9, rain 9.5, snow 9.6, storm 8.7 ms — **rain and snow cost nothing measurable**. The
weather step on the main thread: median 0.1 ms (clear) – 0.5 ms (rain: the splashes ask where the water is, cached per
2 m), worst 1.8 ms (the first frames of a shower; 31 ms before the cache); the first weather picture 34 ms once behind the loading screen; later ones in ~41 slices of ≤ 0.9 ms. Flight
(`tools/flight.mjs`, the clock at 1 h in 5 s): desktop 0 frames missing ground, 1 over 50 ms (the same 133 ms first frame
as before); phone-sized 4× slower 0 missing, 2 over 50 ms (one a ground piece), worst 183 ms (W2: 1, 183). The sun
setting no longer switches its shadow off (`shadows.js`: castShadow stays on, the shadow fades to nothing): switching it
rebuilt every lit material's shader, a ~200 ms stop at each dusk and dawn (the time slider had it too). Three.js
shadows (trees, the traveller) soften under cloud. Ready 22.4 → 23.4 s. 0 console
errors desktop and phone-sized. Node: `W.at` 4–11 µs, the picture's `W.sky` ~2.5 µs.
Shots (`node realmkit/tools/w5-shots.mjs`, the same spots found from the realm's own weather every run):
`test-results/realmkit/w5/` — dawn, noon, sunset, dusk, night, a cold front arriving (12 km off, from low down), rain on
foot, valley fog at dawn, a long view in dry clear air (22 km to the highest summit), the map's weather layer, the Look
tab, every picked kind; seed 5 for live snow on its highest peak and a moonlit night; copies + sheets in `shots/w5/`
(`sheet-desktop.jpg`, `sheet-phone.jpg`, `sheet-seed5.jpg`).

Not done (W5): ~~the deck is one flat layer~~ (done 2026-12-12: a ray-marched volume, "Volumetric clouds"); no
scattering tables (a painterly model, as planned for phones); distant storms show as dark cloud bases + haze (no rain curtains drawn kilometres away); lightning is a
flash of sky, clouds and land (no bolt, no thunder sound); the valley fog is the camera's valley (far valleys at other
heights do not get their own band); the grass, flowers and small rocks (Biome Kit cover) do not turn wet or snowy (the
ground under them does); puddles show the sky, not the scene; the clock and the weather pause while the full map is open
(the 3D world rests); no real-phone check.

## Wildlife (S3c), 2026-12-11

The living ground: the Fauna Kit's animals near you, where the realm says they live. (The weather half of S3c was W5.)
Owner context: Dwarf-Fortress-type generated worlds with beautiful graphics, usable by many games; painter's rule, no
black; only our own animals (the Fauna Kit's code-built birds and small animals, its fal.ai large animals).

**Who lives where** (`js/fauna.js`, pure: the page, Node and a game server get the same answers). The realm is cut into
128 m cells (the trees' tiles); each cell is sampled 5 × 5 (biome, water, trees, slope, roads, towns, ~0.4 ms a cell, kept).
The Fauna Kit's matrix row for each biome there (Realm Kit's own biomes read as rows: river banks → riparian, oases and dry
washes → dry desert, salt flats → sand desert) gives the kinds and how common they are; each group is placed by what the
ground is:

| Kind of animal | Where it goes |
|---|---|
| herds and packs (deer, sheep, reindeer, zebra, wolves…) | open ground (few trees, gentle), or under trees for forest kinds (elk, boar, wolves); never on a road (8 m), a trail, in a town, in water or on a cliff (climbers — ibex, goats — on rock up to steep) |
| birds | flocks over the land (sky), in the crowns (crows, owls, parrots), on roof ridges near towns; ducks, geese and swans on lakes and rivers (only where the water is wide enough to swim in — checked all round), herons wading at the edge; gulls on the sea and the shore |
| small animals | rabbits, hares, squirrels, lizards, butterflies… in the ground cover; frogs and dragonflies at the water's edge; fish under deep water; crabs on the shore |

Water has its own row: the cell's main land row if it lists water animals (a marsh), else riparian for fresh water and the
beach row for the sea. The same realm + seed + place + time of day + weather always gives the same groups (a realm rebuilt
from its data too). The time of day picks who is out (the matrix's day / dusk / night: owls, bats, moths and fireflies at
night, no songbirds); the weather thins the same groups, never moves them: fewer birds in rain (0.4), few in a storm
(0.1), hardly any insects in rain or cold, lizards and snakes go in; the large animals stay out and shelter instead.

**For games:** `installFauna(realm)` → `realm.faunaAt(x, z, { hours })` (what lives here: biome, matrix row, the kinds),
`realm.fauna.cellSpawns(i, j, { time, weather })` / `.spawnsNear(x, z, R, opts)` (the groups: kind, count, place, radius,
habitat, temper, water level, the model), `timeOf(hours)`, `weatherOf(realm.weatherAt(…))`, `createGroundCache(realm)`
(the walked ground with its lattice points kept: ~40 µs → 0.35 µs a call).

**Drawn near the camera** (`js/fauna3d.js`):

- **Large animals** — the fal.ai models on the Fauna Kit's four-leg gait (feet planted on the walked ground), one Crowd Kit
  crowd for all of them: each group a herd (wolves and lions a pack), solitary ones wander; they keep off water, cliffs and
  towns (a blocked-ground map, 2 m cells, worked out as they go), step round the tree trunks near them, and run together
  from you on foot, from the camera skimming the ground and from the vehicles (skittish ones from 24 m, tame ones 7 m).
  **In rain they walk in under the nearest stand of trees** (the trunk with most trees round it within 90 m) and go back
  out when it stops.
- **Birds** — sky flocks by the Fauna Kit's flocking (gulls and hawks soaring, songbirds swarming, geese in a V) that land on
  the crowns now and then and **all land in the rain**; perching flocks on the crown tops (the kit's perches sit inside these
  big crowns, where a bird can't be seen) and roof ridges; swimmers as the kit's valley "roam" idle (each bird mostly
  stays on its water, now and then one arc up and down — the kit's swim style took the whole group up every few seconds).
- **Small animals** — the Fauna Kit's groups, not drawn or moved past ~70 m (they are a few centimetres to half a metre).

**Budget** (`WILDLIFE_TIERS` in `js/fauna.js`; phones use Low):

| Tier | Reach | Large animals | Herds | Bird flocks (birds each) | Small groups | Wildlife off above | Animal sun shadows |
|---|---|---|---|---|---|---|---|
| Low (phones) | 150 m | 6 | 2 (≤ 4 each) | 3 (≤ 14) | 4 | 220 m | — |
| Medium | 210 m | 12 | 4 (≤ 5) | 5 (≤ 28) | 7 | 320 m | within 20 m |
| High | 260 m | 18 | 5 (≤ 6) | 7 (≤ 40) | 10 | 400 m | within 40 m |

Nearest first, one group of every kind before any kind gets a second, at most two of a kind. A group comes in only out
of sight (behind you, off screen, or past 70 % of the reach), except for the first two seconds somewhere new (the loading
screen, a jump on the map), when they all come in as fast as ~4 ms a frame allows; it leaves past 1.3 × the reach. The
height counts over water too (a deep lake's bed is far below its ducks). Gaits: every frame within 12 m, every 2nd to
30 m, every 3rd to 70 m, every 5th beyond, staggered; none off screen. Flocks and small groups: every frame near, every
2nd further out, every 6th off screen.

**Nothing heavy on the main thread:** the bodies of birds and small animals are built in a worker
(`js/fauna-worker.js`) and handed to the Fauna Kit (`bodiesFor` / `handBody`, new — the first group of a kind was a 5–35 ms
build); every wild kind's true-size fits and painted materials are made behind the loading screen (`prepareKinds`, new,
~0.4 s); the shaders behind it too (`life.warm`: a bird, a rabbit, a butterfly — the double-sided form — and two fal
animals, one of each of the fal set's two shader forms, with their shadow forms; without the second, the first wolf or
sheep was a ~200 ms stop mid-flight); a fal model's clone is one a frame; a second animal of a kind no longer re-tidies the
model's leg weights (Fauna Kit `models.js`, once per geometry now). The planner is time-sliced (≤ 1.2 ms a frame; 3 ms
arriving).

**Look tab:** a **Wildlife** On / Off switch (kept in this browser) and a line in the frame numbers ("62 animals · 3 herds,
3 flocks, 8 small"; "none up here" when flying high). `?fauna=0` opens without it (before / after).

**Measured** (this PC, seed 1, 32 km; `node realmkit/tools/s3c-shots.mjs PERF=1`: at a meadow sheep herd on foot, the scene
drawn with the wildlife shown and hidden on the same frames + the page's own wildlife step):
| | Desktop (Medium, 1366 × 860) | Phone-sized (Low, 390 × 844) |
|---|---|---|
| Animals near / groups / large | 66 / 11 / 8 (sheep, deer, fox) | 45 / 8 / 5 |
| Drawing, shown vs hidden (median) | 8.3 → 8.4–8.6 ms (+0.1–0.3) | 7.4–7.5 → 7.6 ms (+0.1–0.2) |
| Wildlife step (page's own, last 240 frames) | median 0.1–0.6 ms, p90 ≤ 0.7, worst 0.9 | median 0.1 ms, p90 0.2, worst 0.4 |
| What it adds to a frame | **+0.2 to +0.9 ms** (most when 5 sheep stand on screen within 30 m: their gaits; earlier runs 0.2–0.7) | **+0.2 to +0.3 ms** |

Before the fixes it added 1.3–2.1 ms on desktop: the large animals' sun shadows (~0.13 ms an animal: now only within
20 m on Medium) and the gaits every frame (now by distance). Flights (`tools/flight.mjs`, 30 s low over the meadow at 30 m,
where the wildlife keeps arriving): desktop **0 frames missing ground**, 4 over 50 ms vs 3 with `?fauna=0` (the same ~800 ms
tree + ground stall at the start either way; a ~200 ms stop from the first wolf's shader is gone since the warm-up builds
both fal shader forms and the double-sided bird / butterfly form); phone-sized at a 4× slower main thread **0 missing**, 3
over 50 ms vs 1 (worst 83 vs 67 ms). The wildlife's own worst step: 0.9 ms desktop (it was 97 ms when the first groups of
new kinds built their bodies and true-size fits on the page); arriving somewhere new at 4× slower, 6.6 ms. Ready
24.2–24.6 s (the fits + materials + two models behind the loading screen). Node: a cell's samples ~0.4 ms; the cached
ground 0.35 µs a call (realm.groundAt ~40 µs). 0 console errors, desktop and phone-sized.

Shots (`node realmkit/tools/s3c-shots.mjs`, spots found from the realm's own animals every run; desktop 1366 × 860 and
`PHONE=1` 390 × 844): a sheep herd grazing on a meadow, wolves in a broadleaf wood, gulls over a shore, crows on a wood's
crowns, ducks swimming on a lake, a reindeer herd running from the traveller, sheep that walked in under the trees in the
rain, the Look tab → `test-results/realmkit/s3c/`; copies + `sheet-desktop.jpg` / `sheet-phone.jpg` in `shots/s3c/`.

Not done (S3c): **a perched bird is hard to see** — the crows sit on the crown tops now, but at ~0.5 m among the big
leaves they hardly read (the perched shot frames two crows sitting on a meadow wood's crowns from 7 m: still hard to pick out); no birds on cliff ledges (cliff
kinds use the trees and the ground); the **first sight of each large-animal kind** costs one 17–33 ms frame (the model file
parsed and its picture sent to the graphics card: once per kind per visit; a model worker or compressed textures would
take it off the main thread); a gait update refreshes the model's bones several times (~0.1 ms an animal: stepped less
often by distance here, the Fauna Kit's gait itself is unchanged); seals and monkeys have no model yet (the matrix lists
them; they are left out, not stood in for); no rain-specific bird perching (sky flocks land, perching birds stay perched);
night animals come from the matrix only (owls, bats, moths, foxes, badgers…); no hunting or predators chasing prey; no
sounds; no real-phone check.

## Water Kit / Tree Kit polish (S7), 2026-12-11

| | |
|---|---|
| **Shadows on the water** | The still water and the river ribbons sample the same sun shadow maps as the ground (`groundmat.js` exports `SUN_SHADOW_PARS` / `SUN_SHADOW_FNS`; `water3d.js` defines SUN_SHADOWS when shadows are on): trees, cliffs and the traveller shade the water (the Water Kit's `shade`). Shallow clear rivers already showed the bed's shadow; deep / murky water now shows it on the surface. `shots/s7/shade-before.jpg` / `shade-after.jpg`. |
| **Water sound** | Water Kit `sound.js`: the falls roar (by flow, distance and drop), rivers murmur (wider = louder), the sea breaks within ~90 m; all quieter above ~25 m and gone by ~260 m over the ground. Starts with the first tap / key; Look tab **Water sound** On / Off (kept), `?sound=0`. `realmkit.waterSound.levels()` for tests. |
| **Perched birds** | `trees.perchesNear(x, z, r)` (Tree Kit `crownPerches`): birds stand on the crown's crests, not inside the leaves. `shots/s7/perched-before.jpg` / `perched-after.jpg`. |
| **Wet grass** | Biome Kit ground cover: wet = deeper, richer colour (not grey), blades 10 % lower, drops of water catching the light near the camera. `shots/s7/wet-before.jpg` / `wet-after.jpg` (different meadows: the spot finder picks from the live wildlife). |
| **Sea colours** | The sea's three styles (cold / temperate / tropical) blend by the sea's warmth per vertex instead of switching at a temperature line per triangle (`surface.js` `seaT`, `nodebuild.js` wlook z), and every still-water style's colours are smooth varyings (were a flat per-triangle index). |
| **Not fixed: harbour bands** | The staircase band at seed 1's Applehollow Haven (`shots/s7/harbour-high.jpg`) is NOT the bed and not the sea style: probed along a line, the harbour basin is the river (0.39–0.47 m over the sea, `realm.waterAt`) meeting the sea at 0; the edge where the river ribbon gives way to the sea follows the 16 m sea cells (`stillAt` per ribbon row / `W.sea`). Fix = sink the ribbon by a smooth distance to the sea instead of per cell — next water round. |
| **Not reproduced: plants under harbour edges** | Seed 1's biggest harbour, walked from the middle to dry land and looked at from 22 m: no plant stands in drawn water (W2 draws still water from the ground pieces themselves, which removed the old basin / `waterAt` mismatch). |

Tool: `node realmkit/tools/s7-shots.mjs` (harbour high / low, shade, falls + sound levels, wet) → `test-results/realmkit/s7/`; perched birds with `s3c-shots.mjs ONLY=perched`.

## Fine grain on gentle ground (V3), 2026-12-11

Owner, 2026-12-11: *"Our terrain is rather lumpy and the vehicles can't go far without getting stuck or flipping over."*
Measured first (`tools/roughness.mjs`, the lead's sampler on the realm's middle 80 %, dry, under 30°): the world grid
itself is smooth (4 m bump median 3 mm); every bump a vehicle feels came from the zero-mean detail octaves under it
(`shape.js` `detailAt`: 24 / 12 / 6 / 3 m waves × the province's `relief.fine` + mass), the 12 and 24 m waves as much
as the small ones (a 12 m wave of 1 m height bends 0.5 m over a 4 m wheelbase). Cutting only the 2–8 m waves left the
median at 0.10 m; the target needed the 12 m wave and half of the 24 m wave too.

**The rule** (`shape.js` `FINE_GRAIN`): where the world grid's own slope (32 m central differences, the number C1's
cliffs already use) is under ~20° (`calmLo` tan 0.36), the detail octaves under 16 m keep 10 % of their height (`cut`
0.9), fading back to whole by 32 m (`fineW` / `keepW`: the 24 m wave keeps ~55 %); between ~20° and ~29° (`calmHi`
0.55) it fades out; steeper ground is exactly as before — escarpments, canyon walls, rims, ridges, alpine faces, the C1
cliff profile and the ribs on faces. Everything over 32 m and the world grid itself are unchanged. It is the ONE height
(`heightAt`), so the drawn ground, `groundAt`, the walker and Drive Kit's patches stay the same surface — no separate
physics copy. GEN_VERSION `v3-1` (a cached realm rebuilds). `?grain=0` (brief `fineGrain: 0`) makes the old ground
for before / after; `setFineGrain({ cut })` in tools.

| Ground (seeds 1 / 2 / 3, 8,000 tries) | Before | After |
|---|---|---|
| Gentle ground (grid under 25°, 82–87 % of dry land): 4 m bump median | 0.198 / 0.174 / 0.156 m | 0.042 / 0.037 / 0.033 m |
| … 90th percentile | 0.442 / 0.398 / 0.371 m | 0.106 / 0.092 / 0.085 m |
| All dry ground under 30°: bump median / 90th | 0.213 / 0.517 m (seed 1) | 0.052 / 0.274 m |
| Grade change over 4 m (crests, dips): median | 0.199 / 0.175 / 0.148 | 0.075 / 0.063 / 0.055 |
| Side tilt over a 1.6 m track over 22° | 24 / 20 / 18 % | 14 / 13 / 11 % |

(The lead's first numbers — 0.18 / 0.40 — sampled round (0, 0), the realm's corner: three quarters of the spots were
past its edge. The rest of the "all ground" 90th percentile is the 20–30° hillsides, left as they are on purpose.)
Drive Kit's score on the same routes: drivekit/README.md "Drive score (V3)". Generate time: unchanged (the grain is only
in `heightAt`; the world grid, erosion and water do not read it).

Shots (`shots/v3/`, `before-*` = `?grain=0`, same cameras): `meadow` / `meadowlow` (open savanna near seed 1's middle, eye
height and 7 m: still reads as natural ground, the grass and rocks give the texture), `scarp` / `scarpnear` (seed 1's
tallest escarpment) and `7-scarp` / `7-canyon` (seed 7): **identical** before and after; `jeep` (6 s at full throttle
from the same spot: before 36 km/h, leaning 40°, a wheel off 53 % of the time; after 69 km/h, 10°, 14 %, never on its
stops); `after-1-flip-side` / `-righted` and the phone's (Drive Kit's Flip back). Frame time (median ms, desktop) before →
after: meadow 9.6 → 10.0, from 7 m 10.1 → 9.0, escarpment 10.5 → 9.8, close 10.9 → 10.7, driving 9.2 → 9.8 (noise);
ready 23.7 → 23.5 s; Node generate seed 1 16.8 → 16.8 s. Phone-sized: 0 console errors, the Flip back button shown on
its side and gone once righted.

## Owner's list (R5), 2026-12-11

Four reports from the owner, all done (shots: `shots/r5/`, `before-*` / `after-*`, `-phone` = 390 × 844 on Low).

| Report | Cause | Fix |
|---|---|---|
| *"There are some rocks that have much bigger collision than it seems"* (the rover stopped in open grass by a knee-high boulder) | A solid rock's posts were Biome Kit's measured colliders: the circle round the WIDEST drawn part below body height of the whole model. But a rock is sunk to the lowest ground under it (`seat`), so on a slope a big boulder shows only its top: the post was its buried bulge. Measured on seed 1 (60 tiles): boulders' posts on average 0.43 m too wide, up to **1.75 m**; outcrops (`cliff_chunk`, sunk ~3 m) up to **4.9 m**; 36 of 81 boulders showed under 0.5 m above the ground and still had a full-size post. | **Posts = the rock you see.** `tools/measure-rockfit.mjs` measures every solid rock look at every detail level by height band (~0.2 m at its biggest size) and direction (slices ~0.8 m wide at the rim), keeping the real farthest point of each cell (`data/rockfit.json`, 588 kB, 300 kB gzipped; 3 bytes a cell). `detail.js fitCols` puts each point where the instance draws it (turn, scale, tilt, sink) and keeps those between the ground right under them and `RIDE_H` (1.2 m) above: the post is that wide and knows how high the rock stands (`cols` = x, z, r, **top**). A rock flush with the ground (under 5 cm showing) gets no post. Each tier's posts fit the shape that tier draws (the worker is told the tier's `lod`). **Vehicles roll over rocks under knee height** (Drive Kit `realm-drive.js` `LOW_ROCK` 0.5 m: no post) — 72 of 188 posts on the test tiles. The walker still steps round every solid rock. `detail.colliders` gives no posts while the rocks are hidden (camera high up). |
| *"Realm kit has no bug report tool so I can't report it"* | — | The bar's ◂ is now **☰**: a menu (UI Kit window) with **Report a bug / suggestion** and Back to the Playground. The report is UI Kit's (`uikit/js/report.js`: saved on the device first, 8 s limit, sent next time if offline), posted through the account API to `/api/report/realmkit` → `playground.reports` (`realmkit` is already on the API's `REPORT_GAMES`, rads-game-server 70fc52c). It carries a picture of the view (drawn and taken at once: the canvas keeps no picture) and, to stand in the same spot: seed, size, land size, mountains, view, camera position + look direction, the walker's spot and turn, the vehicle, the quality tier, the URL (`realmkit.reportPreview()` shows it). The ☰ takes the ◂'s place, so the phone bar is as wide as before; the window sits clear of the touch stick and buttons (`shots/r5/*-phone-menu.jpg`, `*-report.jpg`). |
| Harbour water stripes | The basin was the river ribbon 0.05–1 m over the sea, drawn see-through over the sea's still water, which reaches only ~2 world cells (16 m) past the sea cells and ends in steps; where the river sank under it, whole rows of the ribbon hid. | The basin **lies at sea level** (`water.js`: the harbour's points at 0, the river coming down to it over `HARBOUR_RAMP` 20 points ≈ 400 m, never climbing, under 1.5 % a step) and **the sea draws it** (`surface.js`: still water over a river at sea level, so the shore is the ground's own contour), **calm** (no swell in a harbour: `calm` → `nodebuild.js` swell). The ribbon is sunk there and hands over just under the surface (3 cm, not 0.4 m), calming its flow as it turns sea; ribbons draw after the still water (`renderOrder` 3), so a sunk stretch fails the depth test instead of showing through. `realm.waterAt` = the drawn sea (0) over the whole basin (tested); boat routes unchanged (S2 tests). GEN_VERSION `v3-r5` (a cached realm rebuilds). |
| *"Mountains are clearly tiled, any way to randomize the texture so it isn't a repeating texture?"* | Rock was read plainly per projection: the cobble picture every ~2.2 m in level rows (side projections keep the picture upright), plus a 7 m strata sine — R3's no-tile reads were only on the soils. | **Hex tiling** (`groundmat.js hexTex`): the picture laid on a triangle lattice (cells one picture across), each point turning it to its own angle and sliding it; a pixel blends its three by closeness AND by each read's brightness (the taller stone wins: no smeared cross-fade). The lattice is skewed by ½ so it stays whole when the texture offset wraps. The broad 20 m scale reads two ways (a quarter turn apart, in patches: `twoWay`). Strata are uneven beds (noise along the height), waving ±11 m and dipping up to ~15° in a direction that turns across a range; slow lighter / darker patches over ~100 m; the darkest keeps 84 % of the colour (no black). The rock's bump reads the hex-tiled picture. **Low**: `twoWay` (2 reads instead of 3 per projection), same colour variation. |

**Frame time** (median ms, render + read-back of 30 frames, this PC's RTX 3080 Ti, before → after): desktop Medium —
harbour from high 10.3 → 11.0, mountain face mid 9.5 → 9.1; phone-sized (390 × 844 × 2, Low) — harbour 10.0 → 10.0,
mountain 9.5 → 10.5. Runs differ by ~1 ms (rock-mid after: 9.1–11.6 over five runs), so call it +0–1.5 ms on rock-filled
views. Not measured on a real phone.
**Checks:** `tests/r5.test.mjs` — every rock post on 76 tiles (seed 1, incl. mountain slopes) within **0.2 m** of the drawn
rock between the ground and 1.2 m above it at all three detail levels (565 checks, worst 0.143 m); each post's height
within 0.25 m of the drawn top; `rockfit.json` matches the built models; 3 harbour basins at sea level, 210 basin points
drawn as calm sea = `waterAt`. Realm Kit + Drive Kit node tests 108 / 108 (C1, V3, W1–W5, S2c, S3c, detail …). Browser
(`tools/r5-shots.mjs`, desktop + phone): 0 console errors.
**Not done:** a real-phone frame check; Drive Kit has no browser test that a rover rolls over a low rock (the filter is
one line on the posts and the posts are tested).

## Owner's list (R6), 2026-12-11

The owner's second list, the lead's look at the first R6 shots, and the owner's reports realmkit 302–315 (shots:
`shots/r6/`, `before-*` / `after-*`, `-phone` = 390 × 844 on Low; `tools/r6-shots.mjs`, `tools/r6-reports.mjs` for the
reports' own camera spots).

| Report | Cause | Fix |
|---|---|---|
| Harbour basin's round edge shows from high as a lighter ring; the sea's stepped edge at coasts | A basin was the river's channel widened to 150–340 m and dug to its own depth (−7 m on seed 1): a dark round pool with a steep wall; between it and the open sea (−3.5…−4.5 m) the old coast stayed as a −0.6 m lip — the pale ring. The sea's water reached only a 5 × 5 cell window round the sea cells, and land corners carried no water level, so shore triangles were cut in saw teeth. | `water.js harbourBowl`: the basin is a bowl at the open sea's own floor depth just off its mouth (per harbour, 2.5–14 m, `rv.harbourDepth`), rising to meet the natural floor round its rim (24 ways, `rv.harbourRim`), deep to the edge toward the open sea, and the lip lowered into a fan; the river coming in keeps its channel (boats). `surface.js`: the sea reaches any ground under sea level within ~4.5 cells (round), and low shore land (< 2.5 m) carries the sea level (under its ground: dry) so a shore is cut on the true contour. **GEN_VERSION `v3-r6`.** |
| Mountain rock still an even scale pattern up close; (lead) from a few hundred metres one cobble pattern in two brightnesses | The rock picture itself is cobbles: hex tiling (R5) removed the rows, not the stone size. | `groundmat.js`: four sets in slow patches that change with height too — cobbles at 1×, 2.2× and ½, and the other rock picture as bedded slabs (brightness only, little turn); at most two read per pixel (a loop: inlining four cost 40 ms). Big **bare faces** (the picture calmed to a soft shading), **cracks down the fall line** (thin, broken, darker — never black), **scree and soil on ledges**, the broad 20 m scale varied and calmer, the cobble picture fading back with distance. |
| (lead) Snow patches flat paper-white cut-outs with hard jagged edges | Snow and what it lies on met within the narrow height-blend band, on the triangles' own slope. | Snow slides off over a wider band of the smooth slope with a wandering edge; where snow lies every layer shares a wide blend band; snow is a cool white with blue-grey hollows and drifts; lying snow (weather) the same. |
| "There is still a lack of bushes" | `plant.js` capped every biome's understory at ~75 a hectare (4 m lattice × 12 %); open ground asked for 25–40. | Each biome's shrubs × 1.6 (+40 where it has ≥ 20), up to 420 a hectare, a 3 m lattice, thickets and gaps (×0.25–1.75 by slow noise), ×1.35 where the wood thins out (edges, glades). Seed 1: temperate deciduous 68 → 244 a hectare, mediterranean 65 → 295, taiga 29 → 116. Shrubs thin out with distance in the near-tree shader (each at its own distance, 0.24–0.68 of the near ring; past it not drawn). Tree tile 13 → 21 ms (workers). |
| "Vehicles get stuck inside trees" (Drive Kit) | The trunk posts were h × 0.022 — 1.5–7× thinner than Tree Kit draws them (oak 20 m: 0.44 m post, 0.77 m drawn; baobab 3.2 m). | `trees3d.js trunkOf`: posts, the walker's colliders and `find` use the drawn trunk 0.4 m up (Tree Kit `trunkRadiusAt`; kinds not built yet 0.034 × h). The rest is Drive Kit's (its README "Owner's list (R6)"). |
| Volumetric clouds: "it is clear they are 2d when they collide with mountain in the distance" | One flat deck, depth-tested: a peak through it was cut along a level line. | `clouds3d.js`: the deck is a 900 m slab of slices (Medium 5, High 7) — each cloud a heap with a flat-ish base and a domed top, each slice its share of the opacity, lit on top and slate below (seen from below) — and **every slice melts into the ground under it** over 180–650 m (wandering), from a 512² half-float picture of the realm's heights, so a peak passes up through cloud with no cut line. **Low / phones: one deck with the same ground fade** (the cheap path). Not perfect: from below and edge-on the slices still show faint level steps on a peak (a ray-marched slab would remove them; not attempted for its cost). **Replaced 2026-12-12** by a ray-marched volume (owner: "3 identical cloud layers … copy/pasted"), see "Volumetric clouds (2026-12-12)". |
| 302 "Fan spins loudly … Does it need framerate limiter?" | Every frame the screen offers was drawn (120–144 Hz screens twice as often). | Look tab **Frame rate** 30 / 60 / No limit (default 60, `?fps=`), and 20 frames a second once nothing has moved for 4 s (camera, input, vehicle). A hidden tab draws nothing. |
| 309 "I haven't seen any birds" | Few flocks, drawn only within ~210 m and only below 320 m over the ground. | Bird flocks × 2.2 in the plan, 8 drawn at once on Medium (Low 4, High 10), and out while the god view is up to 600 m high (Low 400, High 800). |
| 310 grass roofs in a town | Two cultures (timber village, forest hold) picked sod roofs. | House Kit: no town culture picks sod; the sod roof stays for a hermit's hut (`roofKind`). |
| 313 town roads and bridges too dark and deep | The House Kit atlas under plain lighting reads dark next to the painted ground. | Realm Kit lifts the kit material a little (colour opened up, a little less saturated, a share kept in the shade). Vehicles: Drive Kit. Report spots: `shots/r6/report-<id>-after.jpg`. |
| 314 covered bridge "could be a bit taller" | 2.9 m walls (the rover stands 2.95 m). | House Kit: walls 4.0 m, taller windows, steeper roof. |
| 311 "Road segments are visibly tiling, should be continuous" | Inside two overlapping segments the first kept its "how far into the road", so its rounded end drew a darker arc inside the next one every ~20 m. | `groundmat.js netAt`: the road's middle is the most-inside of the segments at the pixel — one continuous band. |
| 312 railings, 315 stuck on a rock | — | Drive Kit (its README). |

**Frame time** (median ms, render + read-back of 30 frames, this PC, before → after; Medium desktop / phone-sized Low):
harbour from high 10.4 → 10.5 / 10.3 → –; rock face mid 11.5 → 13.1 / 10.0 → 10.4; forest edge on foot 14.7 → 15.8 / 10.9 →
11.0; clouds from the valley 11.9 → 12.2 / 11.3 → 10.5, from 2.8 km 12.5 → 11.5 / 7.6 → 8.3; storm 13.6 → 12.6 / 9.7 → 11.6,
10.2 → 10.8 / 7.1 → 8.7. Runs differ by ~1 ms. Not measured on a real phone.
**Not done (reports):** 305 bridges square to the water (needs the road router to bend each crossing square and short: a
routing change, too big for this round), 306 / 307 / 308 waterfalls (the dry spot behind a fall's foot, water spikes
through the cliff at the top, a "horizontal waterfall" — white-water rapids drawn as a falling sheet — and sheets not
joining: the fall geometry needs its own round).
**Checks:** `tests/r6.test.mjs` (bushes per biome, the shrub flag); Realm Kit node tests 96 / 96 (boats sail through the
new basins); browser desktop + phone 0 console errors.

## Owner's list (R7), 2026-12-11

The R6 leftovers and the owner's reports realmkit 305–308 (shots: `shots/r7/`, `before-*` / `after-*`, `-phone` = 390 × 844
on Low, `report-<id>-owner|before|after.jpg` at each report's own camera; `tools/r7-shots.mjs` (+ `rock-foot`, on foot
10 m from the face), `tools/r7-reports.mjs`, `tools/bridge-stats.mjs`).

| Report | Cause | Fix |
|---|---|---|
| Mountain rock (third time: *"mountains are clearly tiled, any way to randomize the texture so it isn't a repeating texture?"*); from a few hundred metres one cobble pattern in two brightnesses, a scale lattice and near-black speckles at mid distance | The source picture itself: Biome Kit's granite / sandstone are cobbles of one stone size. Hex tiling (R5) and four sets of it (R6) moved the stones about, never changed their size; their dark gaps were the speckles. | **Rock no longer comes from a picture of stones.** `groundmat.js rockTex` draws it: **beds** along the tilted, wavy strata (a lit lip above each, a shaded underside: small ledges), **joints** down the fall line offset from bed to bed, both broken along their length and only near (a long dark line from afar reads as a pen stroke); **stains** down the faces; **ledges** holding scree, grit and soil; colour at ~700 m (mineral drift), the strata, ~100 m and ~30 m patches and the faces' own undulation (lit per pixel out to ~600 m). The fine detail is Realm Kit's **own rock pictures made from noise** (`tools/rock-textures.py` → `textures/rock_granite.webp` — grain, flakes, straight-ish hairline fractures in two families; `rock_sandstone.webp` — laminae of uneven thickness, cross-bedding), read without tiling (two reads at offsets chosen by slow noise) and gone once a picture is ~10 pixels across, so no repeat can show at any height. Each projection is picked on a noisy line, not blended. Every piece is hashed from where it is. Snow: a layer's own height counts only once it has some weight (a trace of snow beat the rock in its hollows). |
| 306 *"Bottom of waterfall has dry spot behind it"* | The river below a fall started at its first point, often its own run 15–20 m out from the cliff; the bed between showed. | `water3d.js buildRibbons`: a run that starts at a fall's foot reaches back to the cliff (while the ground stays under its surface, then a metre into the rock); after a cut, the first row is the foot point itself. |
| 307 *"Top of waterfall has water spikes clipping through the cliff"* | The lake above a fall carried its level 30 m down the cliff past its outlet (W1b's shore rule): still water floating over the drop, its edge cut into spikes by the rock, and the ground's wet-bed darkening in the same panels. | `surface.js`: by a fall's top only the lake's own cells carry its level; the still-water pass drops any surface that slopes (still water is flat); the ground's wet bed only under flat water. |
| 308 *"Appears to be a horizontal waterfall right here. Also segments of the waterfall do not connect seamlessly"* | The sheet slid down the river's path over the cut segment (a slanted chute) and was pushed off the lip until the ground was 1.5 m under it (bed showing between river and sheet); white water was one white sheet over the whole width, streaks sliding down it. | `buildFalls`: the sheet leaves at the **lip** (the last spot where the ground is still the river's bed — the river above now runs on to it) and falls on its throw (v0 · t), clear of the cliff below the lip. Water Kit `surface-glsl.js`: **broken white water** — standing waves across the flow that stay put, foam trailing off them, dark water between (rapids and the churn below every fall; Oathwild's Water Kit rivers too). |
| 305 *"These bridges are nonsensical. Bridges should attempt to align at 90 degrees to the water, and minimize distance"* | The crossing was wherever the grid path met the river, at any angle; a low floodplain let the deck run on (spans 2–4 × the water, up to 295 m). | `network.js squareCrossings`: every road and trail crossing looks along the river (roads ±140 m, highways ±200, trails ±60, 4 × the width on wide rivers) for the crossing **square to the flow** and **as short as the banks allow** (the deck's own dry-bank rule), with a straight lead onto the deck on each bank, the approach bending to meet it (cost: span × 12, 6 on a trail, + the extra length; legs dry, off towns, within the class's slope). The banks are points of the line, so the deck runs bank to bank. `water.near` gives the channel's direction. **GEN_VERSION `v3-r7`.** |

**Bridges** (`tools/bridge-stats.mjs`, water bridges, before → after): seed 1 / 2 / 3 — angle to the flow median 79.9 / 76.6 /
79.4° → 90 / 90 / 90°; within 15° of square 57 / 52 / 80 % → 92 / 84 / 80 %; span over the water's width median 2.0 / 2.5 / 3.6 →
1.4 / 2.0 / 2.8, p90 4.4 / 3.6 / 4.3 → 1.7 / 2.9 / 3.6. The few left at an angle cut across the edge of a bend or a pool, where
the slanted span is the shortest.
**Frame time** (median ms, render + read-back of 30 frames, this PC): rock face mid, desktop Medium 13.1 → 9.4–9.6 (the
picture reads it replaced cost more than the noise); phone-sized Low 10.8 → 11.0 (12.4 on one run; runs differ by ~1.5 ms).
**Checks:** Realm Kit node 96 / 96 (W2: no ribbon row spans a fall, sheets clear of the cliff), Drive Kit 21 / 21, House Kit
102 / 104 (2 skipped), Water Kit 17 / 17; browser desktop + phone 0 console errors.
**Not done:**
- *Cloud level steps* — **done 2026-12-12** (the slices are gone: a ray-marched volume, "Volumetric clouds"). Was (seen level or from below where a peak rises through the slab): tried a per-pixel jittered slice
  height, slices drawn at their slab's near face with a jittered occlusion test, and a fade by the height at which the
  pixel's ray meets the mountain — none removed the lines on `clouds-side` (the steps did not follow the ground-based
  fades; one try left a dither and a bright line at camera height), so the clouds are unchanged. The real fix is a
  ray-marched slab (or the scene's depth for a soft fade), a bigger change than this round.
- *Harbour arc from high*: not the basin's floor (flat −3.5 m to ~230 m, then the natural floor, no ridge), not the river
  ribbons, the sun's shadows or the ground's detail fade (each switched off: the arc stayed); a wider calm round the rim
  did not remove it either. Unchanged; next: the still water's swell / far-ripple terms by distance from the camera.
- Snow on steep rock still shows some straight-sided patches (its slope rule follows the vertex normals of coarse
  triangles).
- A real-phone frame check.

## For games (R8), 2026-12-11

Three hooks asked for by Farhaul (the first game on Realm Kit, `prototypes/farhaul/`). The review page is unchanged: it keeps its own assembly in `js/page.js` and the defaults below.

| Hook | What it does | Where |
|---|---|---|
| **createRealmView** | The realm on a game's own page: made in the kit's workers and kept in its store, ground, water, sky + clouds + weather, towns, Tree Kit trees with felling (the game passes its own felled list, `treeEdits`), Biome Kit grass and rocks, the walker, a Tabard traveller (Planet Kit's hero, any look), the corner map and full map; the ground, trees and grass round the walker built and every shader warmed before `ready` resolves. Options: `brief` (size …), `quality`, `hero: { look }` or `false`, `speeds`, `travel`, `onStage`, `onMapGo` / `onMapClose`. Gives `frame(dt, inp, { walking, mapOpen, riding })` (H8: `riding` — the player sits in a game's Drive Kit vehicle: the walker and traveller are left to Drive Kit, the corner map shows the drive view), `placeWalker`, `addColliders` (the game's own solid things), `swing(x, z)`, `screenshot()`. No god view, panel or Drive bar: a game adds what it needs. | `js/view.js` |
| **Walker speeds** | `createControls({ speeds: { run, walk, swim, jump } })` and `ctl.setSpeeds({ … })` (live, e.g. from a tuning panel); `ctl.speeds` reads them. Defaults `WALKER_SPEEDS`: run 8.5, walk 3.2, swim 2.6, jump 8.2 m/s (what the review page always had). | `js/controls.js` |
| **Map without travel** | `createMaps({ travel: false })`: the place card keeps its name and distance but has no Fly here / Walk here, and a double tap does not walk there (in a game a walk is a walk). The corner map still opens the full map. | `js/mapview.js` |
| **Solids** (H2, Build Kit) | `createControls({ solids })` / `view.addSolids(s)` → a remove function: things the walker stands on and is stopped by, each `{ surfaceAt(x, z, feetY, stepUp), push(x, z, feetY, r, h, stepUp) }` — a Build Kit base's floors, foundations, stairs, ramp and roofs are walked on, its walls stop the walker. | `js/controls.js`, `js/view.js` |

Tests: `tests/r8.test.mjs` (the default walker unchanged; a game's run and walk speeds; setSpeeds live; a bad number ignored). Browser: Farhaul runs on createRealmView with speeds and travel off (desktop 1366 × 860 and phone 390 × 664, 0 console errors); the review page loads and walks as before (same GL driver warnings as before, 0 errors).

## Growing towns (H9), 2026-12-12

For Farhaul's towns that grow (House Kit "Frontier towns that grow"). A small realm's start slot can be the House Kit's
frontier town at a tier: `start: { preset: 'frontier-town', tier: 1 }` (the page: `?size=8192&start=frontier-town&tier=3`);
its place carries `tier`. A growing town's gates are its first tier's road ends (`PRESET_INFO`; older presets unchanged), so
the realm's roads meet the main street and the later streets run to the town's edge. `js/townbuild.js` plans a town at
a tier (`townPlan / townBatch / townShapes` take `tier`, `sites`; a site's house travels with what the House Kit's
`siteState` needs; stand-ins leave sites out). `towns3d`: **`towns.setTier(id, tier, { sites })`** plans it again (near
pieces and far blocks), **`towns.setStage(id, siteId, n)`** draws a site at stage n (uniforms only; cut tags are
`town index × 1000 + house`, unique across towns) and adds that stage's colliders to `towns.colliders` (the walker and
Drive Kit read them); `towns.sites(id)` lists them. Tests `tests/h9.test.mjs` (2); browser `tools/h9-shots.mjs [PHONE=1]`
→ `shots/h9/` (tier 1, tier 3 with the tier-4 sites at the frame stage, tier 5; desk + phone; 0 console errors; frames
with the tier-5 town in view on a phone-sized page, Low: 16.5 ms median / 26.4 ms at the 95th on this PC).

**H10 (2026-12-12, Farhaul): any town slot can be another preset, at a tier.** A brief's `towns` entry may name a House
Kit preset to stand in that kind's slot and the tier it is planned at: `towns: { 'frontier-outpost': { count: 1, zone:
'outer', near: 'crystal-fields', preset: 'frontier-camp', tier: 1 }, 'farming-village': { count: 2, zone: 'middle', tier: 1 } }`
— the placed town's `preset` is the one named (its own footprint and gates), `kind` keeps the slot's kind
(`frontier-outpost`), `tier` its tier (then `towns.setTier` / `setStage` grow it like the start town). Names: a frontier camp is
"<name> Camp"; map labels know `frontier-camp` and `frontier-town`. Briefs without it are unchanged (tests 116 green).

## Small realms for games (H0), 2026-12-11

Asked for by Farhaul (owner: *"the world is 8 km, rare resources 3–4 km out"*, in more fantasy-themed lands further from
spawn; a near-future frontier). A realm of **12 km or less** (`size: 8192`, the review page's `?size=8192` or **8 × 8 km
(game size)** in Make) takes the kit's **small defaults** (`SMALL_REALM` in `js/layout.js`); `small: false` turns them
off, and any one of them can be given in the brief instead. Bigger realms never see them: the 16 / 32 / 64 km realms are
byte-for-byte what they were (heights, layout, towns, roads, places checked against the last commit on three briefs), so
**GEN_VERSION stays `v3-r7`**; the browser store keys a small realm `v3-r7-h0` (an 8 km realm kept before this is made
again once).

| Brief key | Small default | What it does |
|---|---|---|
| `regionSize` | 1000 | ~1 km lands (a 6.5 km land made an 8 km realm two provinces) |
| `preset` | `inland` | mostly land (the coast presets left most of 8 km under the sea) |
| `calm` | `{ r: [1300, 2900] }` | gentle home ground: no mountain range, tableland or volcano within 1.3 km of the middle (`brief.center`), full strength from 2.9 km (`js/fields.js`) |
| `zones` | home < 1.5 km, middle < 3 km, outer past 3 km | rings by distance from the middle; each lists the provinces it may wear (`provinces`). A zone's **`only`** provinces appear only there, each at least once, and only on lands whose whole look — their cell and the 420 m blend over their border, measured on the same lookup the ground uses — lies past the zone's inner edge, so not even a blend of them shows inside 3 km. `bias` pulls them wider. |
| `start` | `{ within: 300, preset: 'farming-village' }` | the **start-town slot**: placed first, the flattest fit within 300 m of `at` (the middle), the plateau's allowed unevenness growing step by step until one fits; `name` names it (Farhaul: "The Landing"). `realm.startTown()`; its place has `start: true`. A start object is merged over the default. |
| `towns` | market 0 · village 2 (middle) · outpost 1 (outer, near the Crystal Fields) · farmstead 4 | counts for 64 km² (`{ kind or short name: n or { count, zone, near } }`); a kind with a `zone` stands in it; an outpost with a `near` province stands as close to it as fits (no pass needed); rougher ground is tried step by step before a town is given up. Towns go to pieces of land of a fifth of the realm (not 60 km²), 400 m from the edge (not 1.4 km). |
| `townGap` | 1400 | towns this far apart (3.5 km on big realms); farmsteads 0.3–2.5 × it from a village |
| `start.always` | off | (2026-12-28, Far Wilds F1) a start town on EVERY seed: when no spot within `within` fits even at 4.5 × the usual unevenness (a hilly middle: ~12 % of Far Wilds' seeds, e.g. 4242), the least uneven dry spot is taken anyway (no range / ring / cliff limit, never in water or a river) and flattened like any town; its blend ring can be steep. `net.stats.sites.start.mult` = 'always'. Briefs without it are unchanged. |
| zone `label` | the id | (2026-12-28) a zone's own name for the full map's ring labels (`zones: [{ id, label, … }]`; Far Wilds: "The Deepwood · 2.8 km"). |

**Two fantasy provinces** (`data/provinces.json`, `zoneOnly: true` — never in a realm without zones, so no old realm
changed): **Crystal Fields** (Biome Kit `crystal_fields` with a fringe of `sky_meadow`: pale stony ground, great blue
crystals, crystal clusters, dead snags; inselberg relief) and **Glowroot Wilds** (Biome Kit `mushroom_forest` 55 %,
`elder_grove` 30 %, `fey_glade` 15 %: giant and glowing mushrooms, elder giants, glades; hills). Land names "The X
Shardlands", "The X Glowroot". Every province now says what it may hold: **`holds`** (wood, stone, iron, copper, oil,
clay, sand, salt, ice, sulphur, water, fish, crystal, glowwood — hints for a game's map; a game maps them to its own goods:
Farhaul's Lumite is `crystal`, Heartwood `glowwood`).

**For games:** `realm.startTown()`, `realm.zoneAt(x, z)` → `{ id, from, to, d }` (null without zones),
`realm.provinceAt(x, z)` → `{ id, label, zone, holds, fantasy }`, `realm.L.zones` (`center`, `list`), each layout seed's
`zone` and `near` (its nearest look to the middle). The full map draws the rings (dashed, "Home · 1.5 km",
"Middle · 3.0 km"; not on the minimap). `createRealmView` and the review page leave `regionSize` to the small defaults.

Found on the way: the Biome Kit's giant mushrooms drew their gill fins **black** (each fin is drawn both ways round; the
rock kit's welded smooth normals cancelled to nothing). `highdef-3d/js/kit/rocks.js smoothNormals` now keeps a corner's
own face normal when its neighbours cancel — the fins take their glow colour (every user of the kit's smooth props).

Numbers (this PC; seeds 1 / 2 / 3, Node): made in 3.7–3.9 s; 8 towns each (the start town 244 / 226 / 136 m from the
middle; the outpost 4.36 / 3.65 / 3.70 km out; two villages in the middle ring; four farmsteads), all on one road
network (13.4 / 10.5 / 8.5 km of road); fantasy land from 3.08 / 3.25 / 3.14 km out (any share of its look, sampled every
48 m). **Page ready, seed 1, first visit / again: 8 km desktop 19.7 / 6.3 s, phone-sized 16.5 / 6.3 s (512² grid,
main heap 211 / 159 MB); 32 km desktop 31.6 / 9.1 s, phone-sized 21.3 / 7.9 s.** The 8 km realm's own making is ~2 s;
the rest of its first visit is the same warm-up every realm has (trees, grass, shaders). Farhaul on 8 km: new world 22.4 s
first / 9.5 s again (desktop), 18.0 / 7.4 s (phone).

Checks: `node --test realmkit/tests/h0.test.mjs` — the small defaults (and none on 16 / 32 / 64 km), the fantasy
provinces registered but zone-only, every province's `holds`; same seed, same realm (heights, provinces, towns, through
`realm.data()`); on seeds 1, 2, 3: the start town ≤ 300 m from the middle, one outpost in the outer ring, two villages
in the middle ring, four farmsteads, no market town; both fantasy provinces present and no share of either within 3 km;
every town on one road network. Pictures: `node realmkit/tools/h0-shots.mjs` (`PHONE=1`, `SEEDS`, `SIZE`, `ONLY`) →
`shots/h0/s<seed>[-phone]-{map,start,crystal,glow}.jpg` + `info*.json`: the whole map with the rings, the start town on
foot, each fantasy province from the ground; desktop and phone 0 console errors.

Not done / left:
- (Fixed in the H2 leftovers, below: the map past the edge, the Crystal Fields ground, the street stub at a gate.)
- **Glow at night**: the fantasy pieces wear the Biome Kit's daylight look; Dungeon Kit's glow paint (for dark caves)
  was not brought to the open world.
- The ring label "Home · 1.5 km" can sit on a land's name on a phone (the label placer does not know the rings).
- A real-phone check.

### H2 leftovers (2026-12-11, Farhaul's lead look at H0)

| Look | Cause | Fix |
|---|---|---|
| "A brown paved square floats above the grass beside the Landing" | Not a floating piece (every town piece measured 4-7 cm over `groundAt` on seed 4242): it was one of the farming village's three streets running out to a **gate no road was laid to**, so a 4 m paved strip stopped dead on the flat grass at the plateau's edge (2 of 3 gates on the Landing, 1-2 per town on seeds 1, 2, 3). | `brief.gateRoads` (a small-realm default, `SMALL_REALM`): after the towns are linked, every gate of a village or outpost that no road reached gets a **track out to the nearest road** (`js/network.js`). 0 open gates on seeds 1, 2, 3, 4242 (was 5, 6, 5, 6). Big realms unchanged (no key); small realms are cached as `-h0b` (made again once). Test `tests/h0.test.mjs` (every gate has a road end within 3 m; the old realm fails it). |
| Crystal Fields ground reads warm sand-brown | Biome Kit `crystal_fields` asks for gravel, drawn with the dirt picture and tinted by brightness only. | `data/biomes.json groundLook`: a Biome Kit biome can be given an exact ground colour, tinted channel by channel (`js/surface.js withLook`); Crystal Fields `#a49eb2`, a pale grey-lilac. |
| Map past the realm's edge shows streaks at 8 km | The veiled world past the edge is the far ground's coarse grid (51 m cells at 8 km). | `js/mapview.js`: a small realm (≤ 12 km) draws no tiles past its edge — a plain blue-grey margin (big realms keep the veiled world). |
| (Farhaul) the start camera faces away from the town | `placeWalker` kept the walk camera's default heading (north). | `view.placeWalker(at, { face: [x, z] })` turns the traveller and the camera to a point. |

Pictures `shots/h2-fixes/s{1,2,3,4242}-{map,start,crystal}.jpg` (`OUT_DIR=… tools/h0-shots.mjs`), 0 console errors.

## The player edits layer (H4), 2026-12-12

Asked for by Farhaul (roads laid and removed as segments that smooth the ground, foundations that flatten pads; plan
`agent/haulroad-checklist.md` H4). **Pads** (flat rectangles at a height) and **road corridors** (a graded profile, flat
across) carved into the one height LAST — after the towns, the generated roads and trails and the river channels — so the
drawn ground, the walker (`groundAt`), Drive Kit's patch rows, the trees, the grass, the rocks and the map all read the
edited ground the same way. Both meet the ground with **1 : 1.5 banks** (rise : run; a cut bank where the ground is above
the core, a fill bank below, out to at most 30 m); a road's profile never cuts or fills more than **6 m** under its
centre line. With no edits nothing changes (an empty list returns the height untouched): **every existing realm is byte
for byte what it was, GEN_VERSION unchanged.**

```js
import { planRoad, planPad } from './js/groundedits.js';
realm.edits                        // every realm has one (js/realm.js; not in realm.data() — the game saves it)
const p = planRoad(realm, { pts: [[x0, z0], [x1, z1], …], w: 4, grade: 0.16 })   // → { rec, ok, reason, cut, fill, grade, length }
if (p.ok) realm.edits.add({ ...p.rec, meta: { surface: 'dirt' } })                // → the record with its id ('e1', or yours)
planPad(realm, { x, z, w, d, yaw, y? })                                            // y: halfway between the lowest and highest ground
realm.edits.remove(id) · .get(id) · .list() · .count · .onChange(fn) → off          // fn({ type: add | remove | load, rec, bounds })
realm.edits.toJSON() / .load(json)  // { format: 'realmkit-ground-edits/1', edits: [rec…] } — a save, a server message
realm.edits.at(x, z, h)             // { on, id, kind, core }: on an edit's core or a bank that cut / filled the ground
realm.edits.suspend(fn)             // fn with every edit off (the ground as generated)
```
Records are small and the same on every client (sync the list, never the ground): `{ id, kind: 'pad', x, z, w, d, yaw, y }`
and `{ id, kind: 'road', w, pts: [x, z, y, …] }` (the profile kept every 4 m; a 120 m road is ~450 bytes), rounded to the
centimetre when added. Later edits lie over earlier ones. `planRoad` reads the ground along the line every 2 m (other
edits included, so a road meets a pad), smooths it over ±12 m, pins the ends to the ground and relaxes the profile to the
grade both ways inside the ±6 m box; `ok: false` with a reason a player can read ("Too steep: 22 % (the most is 16 %)",
"Needs a 7.2 m cutting (the most is 6 m)"). The kit refuses nothing on `add` — the game decides (H5).

| Part | How | Code |
|---|---|---|
| **One height** | `shape.heightAt` → `edits.carve(h, x, z)` last: the core at its height, the banks clamp the ground to y ± d ÷ 1.5. A 64 m grid of the edits, so a point asks only the few near it. | `js/groundedits.js`, `js/shape.js` |
| **Cover** | `surfaceAt`: on an edit (its core, or a bank that moved the ground) no trees, canopy, grass or small things, the ground drawn as dirt (worked earth; a game paints its own surface later), `out.edit` its id. | `js/surface.js` |
| **Trees + rocks** | A tile an edit reaches into is planted (and its rocks laid) **as the ground was made** (`edits.suspend`), then what stands on an edit or too near it (a trunk within 4 m, a shrub within 2 m — the clearance Realm Kit's own roads keep, and as far as the edit's dirt is drawn past it; a rock within its reach) is dropped and the rest stood on the edited ground: **nothing else moves and nothing new grows** (the rocks' random numbers do not shift). What was dropped is listed (`cleared`); on `add` a worker lists everything one edit takes (`editCleared`) and the page puts it into the **felled list** (Tree Kit's world edits: `state 'gone'`, cause `clear`; rocks as `rock.<kind>` records) — so it stays gone when the edit is removed. Rocks in that list are left out of every detail tile (`realm.clearedRocks` in the workers). | `js/plant.js`, `js/detail.js`, `js/worker.js` |
| **Workers + rebuilds** | `js/editlayer.js attachEditLayer`: every change sends the whole list to every worker (`gedits`), then rebuilds over the edit's bounds: the ground pieces with a lattice vertex there (`ground.refresh`: the old piece stays drawn until its new one arrives — no hole; a piece in flight is asked again), the tree tiles, the grass / rock tiles, the map pieces (`maps.refreshArea`) and any Drive Kit ground patch (`drive.refreshGround`: under a vehicle at once, only the part inside the bounds; elsewhere a few rows a frame). `layer.last` says what was rebuilt and how long it took. | `js/editlayer.js`, `js/terrain3d.js`, `js/trees3d.js`, `js/detail3d.js`, `js/mapview.js`, `drivekit/js/drive.js`, `drivekit/js/ground.js` |
| **Map** | The pieces are drawn again from the edited ground (dirt + the cut / fill shading); the edits themselves over the land: roads as worked-earth bands at their width (at least ~2 px), pads as rectangles. | `js/mapview.js` |
| **Saved** | The review page keeps the list with the realm in this browser (`cache.putGround`, 1.2 s after a change; the felled list as before), loaded and sent to the workers before anything is built (`sendEditsFirst`); `?edits=0` opens without either. A game: `createRealmView({ groundEdits })` + `realm.edits.toJSON()` in its own save, `view.setDrive(drive)` for its vehicles. | `js/cache.js`, `js/page.js`, `js/view.js` |
| **Try it** | `?edit=1` (or Realm → Look → Edit ground): a bar — **Road** (R) sets a start, then an end (on foot from where you stood to where you stand; flying, the ground at the middle of the screen), **Pad** (P) a 12 × 12 m pad 10 m ahead, **Undo** (U), **Clear**; the plan's numbers or its reason under it. | `js/page.js` |

Numbers (this PC, seed 1 at 8 km; `node realmkit/tools/h4-shots.mjs`, `PHONE=1` = 390 × 664, touch, Low, CPU × 4):

| | desktop | phone-sized |
|---|---|---|
| a 120 m road over a hill (cut 3.7 m): rebuilt everywhere | 1.2–1.3 s (28 pieces, 9 tree tiles, 16 grass tiles, 3 map pieces, 1 patch; 49 trees + 5 rocks cleared) | 1.4 s (31 pieces, 7 rocks) |
| this thread's own work for it | 15 ms (the jeep's patch under it, 0.3 ms without a vehicle) | 76–80 ms (the patch under the jeep) |
| frames while it rebuilds | median 16.7, p95 16.8, worst 16.8 ms | median 16.7, p95 33, worst 83–100 ms (the one frame the patch is sampled) |
| a 14 × 14 m pad on a slope (cut 2, fill 2 m) | 0.55 s, 0.3 ms this thread, worst frame 16.7 ms | 0.6 s, 1.5 ms, worst 33 ms |
| the jeep put down beside the hill, the road laid under it, then driven over it | 130 m of 120 at up to 77 km/h, body never under its resting height over the ground (−0.21 vs −0.49 m) | the same (−0.21 m) |
| reload | both edits back, the road's middle on its profile to the mm | the same |
| trees DRAWN on or near an edit, any tier (read back from the near instances and the far cards, edit settled; road twice, pad once) | 0 of 259 (249 near, 10 far) on the road, 0 of 86 on the pad | 0 of 260, 0 of 86 |
| console errors | 0 | 0 |

Checks: `node --test realmkit/tests/h4.test.mjs` — 8: the list (add / remove / ids / rounding / JSON / onChange, a road
under 600 bytes); a pad flat at its height, banks exactly 1 : 1.5 where the ground was moved (untouched inside the bank
line), roads on their profile, graded, cut / fill ≤ 6 m; **drawn == walked == driven at every 0.5 m along 20 random edits
on each of 3 seeds** (the finest ground piece built as the workers build it, `groundAt`, and a ray onto Jolt's own
heightfield: worst 0.01 cm drawn-walked, 1.2 cm driven, ~6,000 points a seed); **remove = the old ground exactly** (heights
at every detail, the walked ground, a tree tile, a grass / rock tile byte for byte); **no tree, shrub or grass on an edit**,
no tree within 4 m (a shrub 2 m) of one, no tree added or moved, every tree kept or cleared, no rock or prop on an edit or moved, a cleared rock gone after its edit
is removed; edits survive a reload (JSON into a realm rebuilt from its data); no edits = the same realm; Drive Kit's patch
under a parked jeep follows a road laid under it. Pictures `shots/h4/{desk,phone}-{road,pad}-{before,after}.jpg`, `-road-top.jpg` (straight down: the round birch in the side view stands 8.7 m off the cutting, its crown at the edge),
`-drive.jpg` (the chase camera halfway along the fresh road), `-map.jpg`, `numbers-{desk,phone}.json`.

Not done / left:
- (Done in H5: dirt / gravel / paved painted per pixel — "Painted road surfaces (H5)"; the game refuses water; Build
  Kit foundations lay pads in Farhaul.)
- A real-phone check.
- (Fixed after the lead's look at the first shots: trees stood 1.5–3 m beside the edits, in the edges of the drawn dirt —
  the clearance was 1.5 m from the footprint. Now 4 m / 2 m, and `tools/h4-shots.mjs` reads every drawn tree of every tier
  back from the instance buffers, `trees.drawnIn(x0, z0, x1, z1)`, and fails on one on or near an edit.)

## Painted road surfaces (H5), 2026-12-12

Asked for by Farhaul's road tool (`agent/haulroad-checklist.md` H5). A road edit whose `meta.surface` is **dirt**,
**gravel** or **paved** is painted **per pixel** by the ground shader from its own segments, to the exact edge of its
flat core (antialiased by the pixel's footprint) — no more worked-earth vertex fringe 2 m past it. The banks (cut or
fill) stay worked earth; a road without a surface and every pad look as in H4. Generated roads are unchanged.

| | How | Code |
|---|---|---|
| **Paint** | `look.setEdits(realm.edits.list())` builds a small cell index (16 m cells over the edits' own box; points in line merged into one segment, so a straight 120 m road is one segment) → three float textures; `edAt` finds the most-inside segment at a pixel, `edPaint` draws **dirt** (packed earth, two wheel ruts), **gravel** (warm grey-buff crushed stone, darker and lighter stones near), **paved** (asphalt grey, pale edge lines, a dashed middle line 3 m on / 3 m off, measured along the road). Warm greys and browns, never black. Fades out with the generated roads' distance (2.5 km Low, 6 km otherwise). Rebuilt on every change (`createRealmView` and the review page keep it in step). | `js/groundmat.js`, `js/view.js`, `js/page.js` |
| **Cover** | On a painted core the land's own layers stay under the paint (still no trees, canopy or grass: `bare`); the grass mask is 0 within half a lattice step of any edit's core, so no blade leans over a road's or a pad's edge. | `js/surface.js` (`PAINTED_SURFACES`), `js/detail.js` |
| **Surface at a point** | `realm.edits.surfaceAt(x, z)` → the newest core's `meta.surface` ('dirt' / 'gravel' / 'paved' / a game's own word; 'pad' / 'worked' without one) or null (banks, off every edit). Drive Kit's grip per surface reads it in H6. | `js/groundedits.js` |
| **Map** | Player roads cased and filled by surface (dirt tan, gravel pale grey, paved slate). | `js/mapview.js` |
| **Try it** | `?edit=1`: the bar's surface button (Dirt → Gravel → Paved; `&surface=paved`) lays roads at that surface's width and grade (4 m 18 %, 6 m 14 %, 7 m 10 %). | `js/page.js` |

Numbers (`node realmkit/tools/h5-shots.mjs`, `PHONE=1`; seed 1, 8 km): three 100 m roads side by side, a gravel road
onto a generated road, the jeep along the gravel road: `surfaceAt` under it 'gravel' at every sample (103 desktop,
74 phone), 86 of 100 m at 77 km/h, the body never under its resting height (0.01 m); frames median / p95 16.7 / 16.7 ms
desktop and phone-sized (CPU × 4); 0 console errors. Shots `shots/h5/{desk,phone}-{surfaces,surfaces-top,edge,join,drive,map}.jpg`.
Checks: `node --test realmkit/tests/h5.test.mjs` — surfaceAt (core, bank, crossing, pad, a road without a surface,
suspended), a painted core keeps the land's layers with no grass or trees, its bank and an unpainted road stay worked
earth.

Not done / left: Realm Kit's own roads can't be given a surface yet (the design's "upgrade a generated road" — they are
painted from the network's own segments); bridges (H15); a real-phone check.

## Map layers (H13), 2026-12-12

For Farhaul's map (docs/haulroad.md §11.2: pins, filters, zoom, scan results, creature areas, boss pins). Any game (or
this review page) puts its own things on Realm Kit's full map and corner map; the kit draws them, places their labels,
counts them on filter chips, opens their cards and keeps the clickable spot and the drawing in one box (lessons 69).

| | |
|---|---|
| **Layers** | `maps.layers.add({ id, label, colour, shape, items, group, order, … })` (`js/maplayers.js`). `items` is a list or a function (read live: vehicles that move); each item `{ id, x, z, label?, sub?, card?: { title, lines, actions: [{ id, label, primary }] }, area? (a shaded circle, metres), line? ([x, z, …]: a route; its label as a tag at the middle) }`. Shapes: circle, square, diamond, triangle, star, hex, drop, flag. Options: `always` / `labelMpp` / `subMpp` (when labels show), `noLabel`, `pinR`, `mini` (on the corner map), `miniRange` (only this near on the corner map: foes only when close, lessons 67), `edge` (kept on the corner map's rim as an arrow when off it: home), `chip: false` + `draw(ctx, view, w, h, mini)` (an effect drawn under the pins, no filter), `onAction(id, item)` (a card button the game owns). `set` / `remove` / `show` / `toggle` / `refresh()` (draw again: the game's view changed). |
| **Drawing** | Areas and lines under the realm's names, pins and labels over them; the realm's names keep out of the pins' boxes. Up to 60 pins in view (by layer `order`, then nearest the middle), the rest as small dots. Labels below / right / above / left of their pin, never over another label, a pin or the page's buttons (`planLayers`); tiny marks (under 5 px) never push a name away; an area's name and a route's rate as small tags. |
| **Filters** | The full map's **Filters** button (controller Y): a panel of chips grouped under headings, each with its shape, colour and count (roads: their length), All / None / Done. `maps.layers.hidden()` / `setHidden(ids)` / `onChange(fn)`: the game saves the list. |
| **Roads by surface** | Built in: `roads.paved` · `roads.gravel` · `roads.dirt` · `roads.trail` — the realm's generated roads by their class (`ROAD_SURFACE`: highways gravel, roads and tracks dirt, as Drive Kit grips them) and a game's laid roads by `meta.surface`, one chip per surface. |
| **Cards** | A tap (or Enter / controller A on the crosshair) opens the pin under it, else the place; inside the map's box: the item's lines and buttons, **Mark route** (a dashed line from you that follows a moving item; `maps.setRoute`, `maps.route`, `maps.onRoute`; its end on the corner map's rim when off it), ✕. |
| **Your own pins** | `maps.pins.enable({ list, max: 60, labelMax: 24, onChange(list), actions(pin), onAction })`: **Add pin** on a place card (controller X at the crosshair) opens the editor in the map's box — a name, 8 shapes × 8 colours, Add / Cancel; a pin's card has Edit, Remove, Mark route. The game saves the list it is handed (`createPins` cleans a list the same way for a game's rules core). |
| **The game's buttons** | `maps.full.slot`: an element inside the map's box (Farhaul's Go home and vehicle list); on a phone it hides while a card, the editor or the filters are open. Zoom + / − moved to their own stack (top right; on a phone the right edge's middle) so the tool row stays one line at 390 px. |
| **Controller** | A: the card under the crosshair (shown while the pad is in use; the pin under it ringed). X: a new pin there. Y: the filters. D-pad: walks the buttons of whatever is open, or the map's own buttons (the tools, the game's). A presses; B steps back: editor → filters → card → buttons → closes the map. LB / RB zoom. |
| **For tests** | `maps.full.screenOf(x, z)` (CSS px in the map's box), `maps.full.hit(px, py)`, `maps.full.plan`, `maps.full.focusItem`, `maps.full.openItem(layer, id)`, `maps.full.filters(on)`, `maps.full.addPin(x, z)`, `maps.stats.roadsDrawn / pinsDrawn / miniPins`. |

The review page shows the realm's places as layers (towns, summits and passes, waterfalls, lakes as areas; the realm
already names them, so their names are on the cards), your own pins kept in this browser per seed, the filters too.

Tests: `node --test realmkit/tests/h13.test.mjs` — 6 checks: chips with live counts, every chip hides and shows its
layer, a tap at each pin's drawn centre hits that pin at four window sizes and three zooms (lessons 69), lines and areas
hit, labels never over each other / a pin / the page's buttons, 60 pins then dots with the most important kept, the
corner map's range, rim marks and no labels, the pins' rules (8 × 8, 24 letters, 60, a clean list both ways, an older
`{ at, color }` shape), the roads' surfaces. Browser: `node realmkit/tools/h13-shots.mjs` (PHONE=1) — desktop 26/26,
phone 25/25, 0 console errors: chips with counts, a tap on a town pin opens its card at three window sizes, every chip
hides and shows its layer, a custom pin (name, star, teal) + Mark route, kept after a reload; the controller (Y, d-pad +
A on a chip, B, the crosshair ring, A the card, X the editor, the d-pad onto the buttons, B closes); ✕ and Esc close; no
sideways scroll. Shots `shots/h13/` (map-layers, pin-card, filters, pin-editor, custom-pin, pad-filters, pad-crosshair,
minimap; desk + phone).

## Clear patches (H12), 2026-12-12

For Farhaul's resource nodes (a big rock or a pool standing in grass, trees growing through it). A third kind in the
player edits layer: `{ id, kind: 'clear', x, z, r, meta? }` — a round patch that **moves no ground** (`carve` passes it
by; no banks), **keeps its land's colours** (unless `meta.surface` names one: then it is painted like a pad), and keeps
**trees, shrubs** (the edits' usual 4 m / 2 m clearance), **grass** and **small rocks** off it; `out.road` is untouched (it
is no road) and `edits.surfaceAt` gives null there (vehicles feel the land). Not drawn on the map. Its `bounds` are its
own size + 6 m (a pad's are + 30 m), so adding one rebuilds little. A game that adds many at once should `edits.load`
the whole list (one rebuild; Farhaul's `world.syncEdits` does above four).

Tests: `node --test realmkit/tests/h12.test.mjs` — 2 (no height change at 40 points, land colours kept, no canopy, trees
or road on it, no surface; no tree or shrub on it; on inside / off outside, no banks; bounds; JSON round trip, a bad record
refused, carve untouched). Realm Kit 118/118.

## Puddles only on bare ground (blotch fix), 2026-12-12

**What the blotches were:** W5's rain puddles. After rain (live weather) the ground shader filled the Tree Kit puddle
field on every flat metre within 160 m of the camera, whatever the ground was, and each puddle mirrors the overcast sky
— so green meadows (and the Landing's cleared woodland, whose forest-floor layer is tinted green) wore big pale
blue-white mirror patches that read as snow or frost. Not snow (lying snow was 0 there), not a texture cell, not grass gaps.

**Fix** (`js/groundmat.js`): puddles stand only where rain does — on bare packed ground as drawn after the height blend
(dirt / gravel 1, mud 1, sand 0.25; grass, forest floor, rock and snow 0), under no ground-cover plants, and on roads,
trails and the player's painted roads (their cover). Wet ground still darkens and shines everywhere it rains; river beds,
real snow and rock are untouched; roads still collect puddles.

**Debug:** `?debug=weather` — red wet ground, green lying snow, blue puddles.

Shots (`node realmkit/tools/blotch-shots.mjs [--phone] --tag before|after [--only farhaul,meadow,road,snow,river] [--wx rain] [--seed N]`):
`shots/blotch/{before,after}-{desk,phone}-{farhaul,meadow-rain,road-rain,snow-rain,river-rain}[-debug].jpg` (Farhaul seed
4242's Landing in its own live rain; Realm Kit seed 1 forced rain); seeds 2 and 3 meadow + road after
(`after-desk-{meadow,road}-s2|s3-rain`). 0 console errors. Realm Kit 116/116, Farhaul 120/120.

## Volumetric clouds (2026-12-12)

Owner (12-12): *"For the realm kit I asked for volumetric clouds. What I see today is 3 identical cloud layers, which looks
worse than before. It is obviously the same layer and looks like it was copy/pasted."* (12-11: *"it is clear they are 2d
when they collide with mountain in the distance"*.) R6's slab was 5–7 copies of one thresholded noise picture stacked
900 m deep — the copies showed. Now the clouds are one **ray-marched volume** (`js/clouds3d.js`).

| Part | What it does |
|---|---|
| **Where cloud is** | The weather picture's cover (W5: the live weather or a picked kind, so cloud sits where the weather says and drifts with the ONE wind) → each column's cloud and how deep inside a heap it is (`groundmat.js cloudColumn` — the **same field the cloud shadows on the land use**) → a base and a top per column: flat bases at the cloud height (lower in rain), tops that tower in a heap's middle (domes); rain and storms make a thick, low, tall deck. |
| **The volume's lumps** | Two tiling 3D noise pictures made once at load in a worker (`js/cloudnoise.js`, ~0.4 s desktop, off the page's thread): a billowy **Perlin-Worley 64³** carves each heap into lumps (higher up a lump must be stronger to stay cloud: cauliflower tops), a **Worley 32³** erodes the edges (wispy undersides, firmer tops; Medium / High). Procedural, nothing downloaded. |
| **Light** | Toward the sun: 3 steps (Medium), 5 (High), worked out from the column's height on Low; Beer's law with a little deep light (never black) + powder (a heap's rim facing the sun is darker); a phase with a forward lobe — the **silver lining** looking toward the sun, gold at dusk. Ambient from the sky's own colours: **slate-blue bases** (darker under rain, never black), the sky's blue up top, a rose-violet shade at dusk, blue-grey and **moonlit** at night (the moon is the light then), lightning lights them from inside. Hazed like the land at its distance; the far cloud becomes the sky. |
| **Mountains** | The march stops where the ray meets the ground (the realm's heights, 512² / Low 256², and the far land past the edge), so a peak rises **into and through** the cloud — no cut line, no level steps. |
| **In front / behind** | The cloud picture is laid over the scene at the cloud's own distance (written as its depth), so a tree, a roof or a mountain nearer than the cloud stays in front of it, crisp at full size. |
| **Flying through** | The march starts at the camera: inside a cloud you are in white-out with gaps; out of it, the bank behind you. |
| **Cost** | Marched into a small picture (Medium / High half the screen each way, Low a quarter), the start of each ray jittered by a noise that changes every frame and blended with the last frames moved with the camera (so it holds still); clear columns are skipped in big steps; steps grow with distance (Low 32, Medium 52, High 76). |

**Frame time** (this PC, seed 1, `tools/clouds-vol-shots.mjs`: GPU time of a whole frame by timer query, median of 30;
before = the published build on 8400, same spots; "off" = the clouds hidden):

| Spot | Desktop Medium: off / before / **after** | High: before / **after** | Phone-sized Low: off / before / **after** |
|---|---|---|---|
| valley | 4.6 / 4.6 / **4.6** | 4.7 / **4.7** | 4.3 / 4.5 / **4.5** |
| distant mountain | 4.7 / 4.7 / **4.7** | 4.7 / **4.7** | 3.0 / 3.1 / **3.2** |
| above the clouds | 3.2 / 4.4 / **4.4** | 4.7 / **4.5** | 2.7 / 2.9 / **3.1** |
| at cloud height | 3.2 / 4.2 / **4.3** | 4.6 / **4.6** | 2.6 / 2.7 / **3.0** |
| storm | 3.5–4.8 / 3.9 / **4.3** | 3.9 / **3.8** | 3.1 / 4.3 / **4.2** |

The volume costs what the slices cost on Medium / High desktop (± 0.1 ms; ≤ +1.3 ms over no clouds at all, from above),
and on the phone-sized page (Low) +0.1–0.35 ms over the old single deck on this PC's graphics card. Wall-clock frame
(render + read back) 8–10 ms everywhere, unchanged. **Not measured on a real phone**: a phone's GPU is many times slower;
Low is already the cheap path (a quarter-size picture, 32 steps, no light steps, no fine detail) — if a phone struggles,
the next step is Low at 1/5 size or 24 steps (`Q.low` in `clouds3d.js`).

**Shots** (`realmkit/shots/clouds-vol/`, `before-*` / `after-*`, `-phone` = 390 × 844 on Low; same camera every run,
seed 1, Cloudy unless named): `distant` (the owner's view: a far range from 450 m up), `through-out` (just out of a cloud
bank, the range under its base — before: see-through stacked sheets), `above`, `sunset-above`, `valley`, `sunset`,
`through` (in the bank), `inside`, `storm`, `storm-high`, `dusk`, `dusk-above`, `night`. Measurements in
`gpu-before*-info.json`, `after*-info.json`.

**Checks:** `tests/clouds-vol.test.mjs` (the noise tiles, uses its range, same seed same noise; no slices left) — Realm
Kit node 128 / 128; browser desktop + phone 0 console errors; Farhaul (Realm Kit's view) starts and continues a world,
0 console errors (`prototypes/farhaul/tools/h0-check.mjs`, 5 / 5).
**Not done / known:** where a mountain enters a flat cloud base the base reads as a level edge across it (real cloud
bases are flat; a ragged base would need more noise there); Low's quarter-size picture shows soft, slightly blocky cloud
edges close up and a thin halo where a cloud hole meets trees; the Tree Kit's rain curtains (a near-ground veil) stand
out more against the lit storm cloud than against the old deck; no real-phone check.

## Lag report #319 (2026-12-12)

Owner's lag report (RTX 3090 Ti, a 2560 × 1186 canvas at device pixel ratio 1.5, Medium, seed 47, 64 km realm, on foot
near [36767, 8263] and [24007, 23059]): median frame 24 ms (42 fps), p95 38, p99 49; hitches "trees 1594 ms" with shaders
built for a cypress / fern, "trees 643 ms" + a 621 ms draw on switching to walk, tree picture bakes 120–340 ms, several
ground pieces in one frame, every vehicle spawn 200–450 ms; and 22 "stalls" of exactly 50 ms that were only the idle
rate (R6).

**What was costing the most.** Not the graphics card: this PC (RTX 3080 Ti) draws the same frame in 5.5–10 ms of GPU
time at 2560 × 1186 — 4–6 ms of it the ground's per-pixel look, then trees and water; triangles (2.8 M median, 12.5 M
peak) are cheap for it. The frame is bound by the **page's thread**: ~5–6 ms of JavaScript to hand ~700–850 draws to the
browser (the ground's ~400 pieces, its ~140 shadow draws, 140–180 separate river pieces, ~90 still-water pieces), plus
the work done between frames — and the hitches were all that work landing in one frame:

| Hitch | Cause | Fix |
|---|---|---|
| "trees 0.5–1.6 s", "trees 643 ms" on switching to walk | every tree kind newly near built its Tree Kit shape in the same frame; the first tree of each leaf kind **painted** its four leaf pictures, graded and padded them on the page's thread (50–160 ms each) | `trees3d.js`: a **shape queue** — a kind is queued as soon as a far tile brings it (1–2 km out), ~one built a frame, a kind wanted near now jumps the queue; until built it is just not drawn near. Tree Kit `configureTufts({ worker: true })` (`treekit/js/tuft-worker.js`, opt-in, Oathwild unchanged): a new leaf kind is painted, graded and padded **in a worker** on an OffscreenCanvas, same painters; the picture goes up once per frame however many arrive |
| "tree picture bake …" 120–340 ms | each bake drew its tree as plain meshes into the picture atlas — a shader form built mid-frame — two bakes a frame | bakes compile into the atlas's own target off to the side and draw when `program.isReady()`, up to ~3 ms of bakes a frame, and wait for the leaf pictures; every tree material (4 barks, leaf cards, fronds, tufts) is built behind the loading screen in its screen, shadow and bake forms (stand-ins in the tree group, `trees.dropWarm()` after the warm-up) |
| far / near tree refills | every tile arriving (every 6th frame while flying) recomputed every far card (distance, tint per tree) and every near matrix | each tile **packs once** on arrival (cards: position + size, turn + tint, drawn ground; near: matrices + tints per kind); refills copy — whole tiles at once outside the near ring — and only the cards in use go to the graphics card; refills that only add edge tiles wait ≤ 24 frames and come together |
| ground pieces "update 514 ms", detail rebuild 9–21 ms | worker replies made into meshes as they came; the rocks / props rebuilt every item's matrix every 12 m | `terrain3d.js`: arrivals made into meshes in `update()`, ≤ ~3 ms a frame; `detail3d.js`: each tile packs its items once, a rebuild copies (new prop shapes 4 ms a frame, was 8) |
| vehicle spawns 200–450 ms, "Jolt loaded 1544 ms" | Drive Kit sampled the whole 256 m physics ground patch in one go (~280 ms) and searched for a flat spot in one go (~100 ms); Jolt loaded on the first Drive press | `drivekit/js/ground.js build()` + `drive.preparePatch`: the patch sampled a few rows a frame **before** the vehicle is added (it appears ~0.4–1 s later); the flat-spot search 4 ms a frame; patch batches 2 rows (8 rows were 9–22 ms on Realm Kit ground — also the "drive 50 ms" frames while a vehicle rolls away); Drive Kit + Jolt fetched and compiled at idle after the loading screen (`?drive=0` skips it) |
| a steady ~1 ms a frame | the shader guard (`warm.js`) built material key strings for every drawn mesh each frame; `realm.groundAt` worked out 16 height samples per call (walker, weather, water sound) | the guard remembers each checked mesh (material, version, flags); `realm.groundAt` keeps its 2 m lattice points (same numbers; forgotten on a ground edit or a lattice rule change) |
| draw calls | ~1000 river ribbon pieces, each its own mesh (140–180 drawn on foot) | merged by 2 km cell (same material, world-space points): 173 → 58 draws at B |
| 50 ms "stalls" | the idle rate (20 fps after 4 s still) held frames back and the recorder timed them | `shared/lagmeter.js lag.skip()`: the page calls it for a frame its cap holds back; the next drawn frame is timed from the last held-back tick (a held-back tick that came late still counts). `uikit/tests/lagmeter.test.mjs` |

**Before → after** (`tools/r319-perf.mjs`: a fixed 2-minute tour, uncapped (`?fps=0`, no vsync) so a frame's time is
its real cost — walk at A turning, fly low over A, climb, map, walk at B (a far view switch), spawn all five vehicles,
fly over B; Medium, 2560 × 1186 canvas; numbers from the page's own lag recorder; this PC, RTX 3080 Ti):

| Run | median | p95 | p99 | worst | frames ≥ 50 ms | ≥ 100 ms | triangles (median / max) | draw calls (median / max) |
|---|---|---|---|---|---|---|---|---|
| before | 10 ms | 26 | 45 | 559 | 49 | 10 | 2.81 M / 12.6 M | 852 / 1698 |
| **after** | **8 ms** | **19** | **25** | **91** | **3** | **0** | 2.80 M / 12.5 M | **681 / 1351** |

Per view (GPU time of a frame by timer query / CPU time to hand it over / draws; `breakdown`):

| View | before | after | what changed |
|---|---|---|---|
| walk A (dry upland) | 9.1 / 6.4 ms / 695 | 6.1 / 4.5 ms / 659 | rivers 61 → 27 draws; trees + guard CPU |
| walk B (wooded valley) | 6.4 / 6.1 ms / 834 | 6.5 / 5.3 ms / 724 | rivers 173 → 58 draws |
| fly B 300 m | 6.1 / 5.5 ms / 757 | 5.5 / 4.9 ms / 634 | rivers 173 → 58 |
| fly A 2 km | 9.3 / 3.6 ms / 329 | 9.7 / 2.7 ms / 290 | rivers 63 → 24 |

The ground is the biggest single cost (GPU 4–6 ms; ~400 draws, 2.3 ms CPU) and the shadows' ~190 draws ~1.5 ms CPU;
both kept as they are (fewer ground pieces = a coarser far ground; fewer near-shadow casters = lost mountain shadows at
dusk). Tried and dropped: a reversed depth buffer instead of the logarithmic one (no change: the ground's cost is its
shading, not lost early depth tests). The DPR was **not** lowered on Medium: the GPU is not what holds the owner's frame.
**Shots** (`shots/r319/before-*` / `after-*`, the same four views): identical pictures (fly A, fly B; the far trees
are complete in the after shot because "settled" now waits for the picture bakes; one near tree at walk B's edge was
knocked down by the rolling truck of the earlier run). Numbers in `shots/r319/before-perf.json` / `after-perf.json`.
**Checks:** Realm Kit node 128 / 128, Tree Kit + Drive Kit + UI Kit (with `lagmeter.test.mjs`) green; 0 console errors in
every run; Farhaul (Realm Kit's view) `h0-check` 5 / 5.
**Not done / known:** a vehicle now appears 0.4–1 s after the button (its ground is sampled first); a parked vehicle
spawned on a steep spot still rolls away (Drive Kit's flat-spot search); the first view switch to a new area still
shows ~50–90 ms frames (new near-tree buffers and the leaf picture going up to the graphics card — under 100 ms); the
p99 target (≤ 25 ms) is met only just; not measured on the owner's PC — a new lag report from him will say.

## How it is drawn

- **Ground:** a quadtree (CDLOD) of 64 m – 128 km pieces, 32×32 squares each (16×16 on Low), built in 2–4 workers
  (~4–13 ms a piece), one shared index buffer and one material. Each vertex carries its parent's height and normal, and
  slides onto the parent's surface with distance, so a split or merge never changes the picture; skirts hide hairline
  gaps. A piece splits only when all four children are built. Logarithmic depth (2 m to 100+ km in one frame).
- **Ground look** (`js/groundmat.js`): eight painted ground pictures (Realm Kit's own 1024 px grass, forest floor, dirt,
  sand, marsh; Biome Kit sandstone and granite; snow) in one texture array, each normalised so from afar it is exactly
  its biome's colour; the slope rules, height blend, no-tile reads and rock bump per pixel ("Crisp ground" above); forest canopy painted in past the far trees; far water
  (lakes, sea) and a picture of every river so rivers read to the horizon; sun + sky light with valleys darker; haze by
  height and distance, bluer far away (`AIR_GLSL`, shared with the sky and the far trees).
- **Sun shadows** (`js/shadows.js`, Medium / High; off on Low and phones): two cascades following the camera — near
  ±450 m / ±700 m every frame (trees, the traveller and the ground cast; trees and the traveller receive through three.js),
  far ±6 km / ±9 km redrawn when you move, the sun turns or the ground pieces change (at most every 20 frames), so
  mountains throw shadows across the valleys. The ground casts with the same LOD slide as it is drawn and samples both
  maps itself (slope-scaled bias). Frame cost on this PC (RTX 3080 Ti, medium): within the noise of ~10 ms.
- **Water (W2):** the sea, lakes and oasis pools drawn by the ground pieces themselves at the water's level (discarded
  where the ground is above it); rivers as ribbons built once at load; waterfalls as sheets with their pool and mist;
  the Water Kit's surface look (`waterkit/js/surface-glsl.js`). See "Water (W2)". (The old near-water window is gone.)
- **Trees:** the workers plant 128 m tiles from the biome at each spot (Tree Kit species, 18–27 m grown, giants to 50 m
  in thick woods); Tree Kit trees instanced per kind near you (170–340 m), pictures of the same trees baked once per kind
  on turning cards out to 1–2 km (and from above, on flat cards at crown height, cross-faded by how steeply you look
  down), the ground's canopy paint beyond. Near tree and picture cross-fade per tree on one dither; every tree stands on
  the ground as drawn at its distance (S2c).
- **Traveller:** Planet Kit's Tabard hero (`planetkit/js/hero.js`): walk / run / jump / fall / land / wade / swim clips.

## Tools and tests

- `node --test realmkit/tests/r5.test.mjs` — 4 checks (R5, "Owner's list"): every rock post within 0.2 m of the drawn
  rock at all three detail levels, each post's height, `data/rockfit.json` not stale, harbour basins at sea level drawn
  as calm sea = `waterAt`. ~35 s. `node realmkit/tools/measure-rockfit.mjs` re-measures the rocks (after a Biome Kit rock
  builder changes); `node realmkit/tools/r5-shots.mjs` (TAG=before|after · PHONE=1 · ONLY=…) the harbour from high and
  from a boat, one mountain face near / mid / far, the ☰ menu and report window, frame times → `shots/r5/`.
- `node --test realmkit/tests/v3.test.mjs` — 4 checks (V3, "Fine grain on gentle ground"): gentle ground's 4 m bumps
  median under 6 cm and 90th percentile under 15 cm and 2.5× smoother than `cut: 0`, crests and dips down too; steep
  ground (over the calm limit) the same to the millimetre; the five tallest escarpments keep their share over 45° and 70°;
  the walked ground is the drawn ground at the lattice corners. ~25 s. `node realmkit/tools/roughness.mjs [seed…]` the
  numbers; `node realmkit/tools/v3-shots.mjs` (TAG=before QUERY=&grain=0 · TAG=after · PHONE=1) the meadow close and from
  7 m, the tallest escarpment from its foot and close, a canyon wall, the jeep driving → `shots/v3/`.

- `node --test realmkit/tests/s3c.test.mjs` — 6 checks (S3c, "Wildlife"): the same place gives the same groups (a second planner, a realm rebuilt from its data; another seed differs); every kind is in the matrix row of the ground of its cell (or the water row) and out at that time; nothing on land in water or a town, no herd within 7.5 m of a road, swimmers on water with water all round their area; night has only night / dusk kinds, a storm a quarter of the birds or fewer, rain fewer birds and hardly any insects, the large animals stay (they shelter) and the weather only thins groups; the budget of each tier holds, nearest first, variety; the cached ground = `realm.groundAt` and < 5 µs. ~12 s. `node realmkit/tools/s3c-shots.mjs` (PHONE, SEED, ONLY, TAG, PERF, QUERY) the wildlife at spots found from the realm's own animals → `test-results/realmkit/s3c/`. `flight.mjs` times the wildlife as its own part.
- `node --test realmkit/tests/w5.test.mjs` — 6 checks (W5, "Sky + weather"): same seed + time = the same weather (a realm rebuilt from its data too); fronts head with the wind and move at their speed, their rain reaching downwind later by distance ÷ speed; the lee of a range drier than its windward side, humid lands wetter; snow only at ≤ 2 °C (a cold realm snows, high up more than low), rain never frozen; smooth in space and time (no jumps over 0.7 m or 6 s); every place several kinds, picked kinds complete. ~12 s. `node realmkit/tools/w5-shots.mjs` (SEED, PHONE, ONLY, KINDS, PERF) the sky and weather at the same spots → `test-results/realmkit/w5/`; `node realmkit/tools/w5-debug.mjs "<js>"` (SHOT=file) the weather numbers in the page.
- `node --test realmkit/tests/w3.test.mjs` — 7 checks (W3 / S3, "Roads, trails + towns"), ~20 s; `node realmkit/tools/w3-shots.mjs`, `node realmkit/tools/w3-approach.mjs`.
- `node --test realmkit/tests/w1b.test.mjs` — 5 checks (W1b, see "World-first tuning"): six default worlds mostly land with a
  coast and ≤ 15 islets (no rolled archipelago; one by name is mostly sea); few big lakes (seed 1: 3–14, ≤ 3 under
  0.5 km², none over 75 km²); seed 1 a range 20 km+ long with peaks 2.5 km+ above the tree line, passes, 15%+ open flat
  land, and 4 of 6 worlds a range 15 km+; provinces huge (area-weighted mean ≥ 100 km², 60%+ of the land in regions of
  50 km²+); seed 1 40 km+ of boat routes, 15 km+ up from the sea, 10+ turn spots, a delta (low land and open arms), ≤ 40
  falls each with height / width / flow. ~3 min.
- `node --test realmkit/tests/w1.test.mjs` — 8 checks (W1, see "World-first"): one ground for everything (far detail
  averages to the near ground; same seed, same bytes of G, W, rivers, lakes), rivers downhill with the drawn ground under
  them, every river ending in sea / lake / join / the edge, lakes at their spill with a rim and no dry hollow, no river
  above a lower gully, no 45° staircase, every world its own frame and sea share, escarpments kept steep and ranges worn.
  ~80 s (it makes the 32 km realm twice and six smaller ones).
- `node --test realmkit/tests/r3.test.mjs` — 3 checks (R3): pieces carry the weights before the slope rules (no slope
  rock on a red canyon wall's vertices, the rule numbers match surfaceAt), the per-pixel rule reproduces surfaceAt away
  from its band, the soils are the 1024 px paintings. `node --test realmkit/tests/t1.test.mjs` — 3 checks (T1): no two
  trees closer than their crowns allow (inside tiles and across edges, a temperate wood and a thick taiga), giants
  still grow and a thick wood keeps ~96 trees a tile, the same tile plants the same trees.
- `node --test realmkit/tests/c1.test.mjs` — 7 checks (C1, see "Cliffs + waterfalls (C1)"), ~40 s; `node realmkit/tools/c1-shots.mjs`
  + `node realmkit/tools/c1-sheet.mjs out.jpg -7-` — the cliffs and falls before / after → `test-results/realmkit/c1/`.
- `node --test realmkit/tests/w2.test.mjs` — 6 checks (W2, "Water (W2)"): the still water the pieces draw is W (sea 0, lakes at
  their level) at 64 / 512 / 4096 m pieces; drawn wet = felt wet (walker's wading / swimming depth, < 2% off, depth
  within 0.35 m); ribbons at the felt river surface (< 2% off by 0.35 m) and every river end under its sea / lake or inside
  the river it joins; a mouth has no lip of land across it; falls built from their records (width, drop, clear of the
  cliff at every row, spray grows with flow × drop, the tallest fall's mist and pool big); no ribbon row spans a fall. ~1 min.
- `node realmkit/tools/w2-shots.mjs` (SEED, TAG, ONLY, PHONE, QUERY, BASE) — the water at the same spots every run → `test-results/realmkit/w2/`.
- `node realmkit/tools/r3-shots.mjs`, `node realmkit/tools/lag-flight.mjs` — see "Crisp ground" and "Freezes".
- `node realmkit/tools/r319-perf.mjs [run] [breakdown] [shots]` (`TAG=before|after`) — the owner's lag report #319 set-up (seed 47, 64 km, Medium, 2560 × 1186): a fixed 2-minute uncapped tour read from the lag recorder, what each system costs per view, four shots; see "Lag report #319".
- `node realmkit/tools/fell-look.mjs` (`PHONE=1`, `ONLY=rams`) — V2 felling in a real realm: near / mid / far before and after a chop, walk away and back, reload, the jeep and the rover into small and big trees, frame times → `test-results/realmkit/fell/`; `node realmkit/tools/fell-strip.mjs <prefix> <first> <last> <out>` glues its frames into a strip.
- `node --test realmkit/tests/s2c.test.mjs` — 7 checks (S2c): washes follow the land, the far ground keeps its height
  (mean gap at 8 / 32 m, red canyon rims), the lattice prefilter shared by the pieces and the walked ground, rivers off
  the grid, oases not circles, trees know the drawn ground, far shores found inside the triangles.
- `node realmkit/tools/lodgap.mjs [--seed N]` — drawn vs true ground per spacing and province (`NOFILTER=1`: without the
  prefilter). `node realmkit/tools/nodetime.mjs` — ms per ground piece. `node realmkit/tools/s2c-shots.mjs` — the owner's
  spots, the same cameras every run.
- `node --test realmkit/tests/realm.test.mjs` — 17 checks: big rivers (trunks widen downstream to 90 m+ and 3 m+ deep
  near the sea, river heads under 8 m, depth per point, boat routes rebuilt from data identical); a boat (6 m beam, 25 m
  turning circle) sails from the sea to its furthest point with the draft under its whole beam on the real ground and no
  bend too tight, and turns in a full circle at every spot it fits; a barge gets fewer routes; the ground never missing
  while flying with pieces purged; erosion the same every time, cutting the mountains, leaving
  cliff borders and canyonlands alone, steep share along escarpments not lower than without it; no river on a wall or in
  a trench (< 0.5% on two seeds); same seed same realm; rebuilt from data identical; many
  kinds of land, each ≥ 10 km²; biomes change with altitude; rivers never climb, meet the sea at sea level, the ground is
  under the water every ~20 m along every river (lessons 23); lakes hold water and their
  drawn outline holds every lake cell; walked ground = drawn triangles (< 1 cm); LOD pieces cover the view with no holes,
  no overlaps, one level between neighbours; escarpments are cliffs; passes are saddles; desert oases hold water inside a
  higher ring; a game's own province is used; trees are the same each time, big, never in water.
- `node --test realmkit/tests/w4.test.mjs` — 7 checks (W4, "Maps (W4)"): names never overlap, stay on the map, land names off
  the water, at six zooms (84 → 2 m a pixel); few far out (the whole realm on a phone: 3–16, only lands / rivers / lakes;
  no signs) and more close in; a land named only when the name fits inside it; the same names whatever order they come
  in; ink on halo ≥ 7 : 1 and a colour, not black; a map piece is wet exactly where the water level is over the ground
  (< 1 % of ~20 k+ clear pixels off, round the biggest lake, a river mouth and the middle, three zooms); neighbouring
  pieces join without a seam, repeat byte for byte, no near-black pixel; the zoom level is never coarser than the screen.
  ~8 s (a 1024² world grid).
- `node realmkit/tools/w4-shots.mjs` — the maps in a browser at fixed spots with the numbers (open, sharp, draw, names,
  long steps) → `test-results/realmkit/w4/`; `PHONE=1`; `BEFORE=1 BASE=http://localhost:8400/realmkit/` the old map view.
- `node realmkit/tools/map.mjs --seed N [--size M] [--px N]` — the realm from above as PNG (land / provinces / height)
  + its numbers, no browser. `shots/map/`.
- `node realmkit/tools/look.mjs ["?query"] [start,top,walk,fly,tour,perf]` — the page in a browser (takes the machine-wide
  heavy-job lock); `tour` visits one place of every kind; `PHONE=1` phone-sized; `TOURK=a,b` only those;
  `TOURSAVE=f.json` / `TOURFROM=f.json` revisit the very same spots (before / after, e.g. with `?erosion=0`); `perf`
  prints the median whole-frame time and the water's stats.
- `node realmkit/tools/flight.mjs ["?query"] [seconds]` — a continuous flight (W held in god view), every frame checked: frames with ground missing in view, frames over 50 ms and what took the time; `PHONE=1` phone-sized, `THROTTLE=4` a 4× slower main thread (closer to a phone). 2026-12-10 fix (owner: the ground flickered away on his iPhone): coarse pieces were purged while their children were drawn, so for a few frames nothing could be drawn; now a drawn piece's coarser pieces are never purged, a piece not built is stood in for by its built children, and the purge frees at most 16 a time. Phone-sized, 4× slower: frames with no ground 8 → 0 in 30 s. Phones also draw at 1.5 pixels a point (was 1: blurry).
- `node realmkit/tools/detail-shots.mjs ["?query"]` — the ground detail at a meadow, a forest floor, an alpine slope, a
  desert, a river bank and the taiga: a near shot on foot and a mid shot from a low flight each, the same spots every run
  (`TAG=before` with `?detail=0`); `PHONE=1`, `KINDS=meadow,forest`. `test-results/realmkit/detail/`. `node --test
  realmkit/tests/detail.test.mjs` — 6 checks: lattice = drawn ground, no grass on water / cliffs / bare rock / snow, no rock
  or prop on water or a cliff face and nothing floating, solid rocks with colliders, river stones on big rivers' banks,
  same tile same detail, Low halves the small things only, shrubs never in water. `flight.mjs` takes `AT=x,z` to start over
  a chosen spot (S2b: over the meadow at 30 m).
- `node realmkit/tools/ui.mjs` — the panel's tabs, a walk beside a river, swimming in the middle of the biggest river and
  wading at its edge, the map view; `PHONE=1`.
- `node realmkit/tools/sheet.mjs out.png "dir/pattern*.jpg" [cols]` — a contact sheet of pictures.

## Known

- W5 (sky + weather): see "Sky + weather (W5)" — not done: no rain curtains far away; lightning without a bolt or thunder; the valley fog is the camera's
  valley only; grass and small rocks do not turn wet or snowy; puddles show the sky only; the weather rests while the
  full map is open; no real-phone check.
- W2 (lip and plunge pool fixed by C1): mist is soft cards (no particles, no sound); no cliff carved back behind a fall.
- W2: rivers are ribbons at fixed rows (3–25 m): on a very tight bend of a very wide river the inner edge can fold; far
  (past ~600 m) thin rivers are painted on the ground, not drawn; the water does not take the sun's shadow (the bed under
  it does).
- W2: still water at a big river's harbour where the river sits 0.3–0.6 m above the sea shows the river on top of the
  sea there (both at their own levels) — by design, the walker feels the river.
- W2: detail plants placed by the old water test can stand in the shallow edge of a big river (ground detail reads
  `realm.waterAt` with its own heights).

- W1b: the first visit is still ~20 s on desktop (target was 8–10 s): making the 2048² world takes ~11 s in the page
  (erosion ~4 s and water ~1.7 s run in ONE worker), the ground to the horizon ~5 s more. Opening a realm again is ~7 s
  (the browser's store). Further options: the desktop on a 1024² grid at 32 km (~11.6 s, as phones now; 32 m cells),
  the erosion's finest rounds split across the workers, the province relief's broad octaves on the coarse lattice too.
- W1b: mountains read pale from afar (bare rock and snow over most of a range above the tree line) and their slopes are
  smooth at 16 m; seed 1's own "range from a plain" view is blocked by foothills (seed 4's is clear).
- W1b: deltas are small (1–2.6 km) and mostly shallow water with a little land; their arms are straight-ish cuts; only
  mouths that open on the sea get one (seed 1: one).
- W1b: some worlds still sail little from the sea (seeds 2, 3: 0–3 km; their trunks climb off a coast) though they have
  25–58 km of inland boat water; a merged fall can be ~300 m (a river off a tableland edge) with a notch gorge below it.
- W1b: one big lake can be ~40 km² with islands of relief in its shallows (seed 2 / 4), read as speckle on the map.

- W1: each worker holds the world grid (39 MB of data at 2048²). Idea: G as 16-bit heights.
- W1 (fixed by W1b: seed 1 boats 24 → 49 km, 4 → 23 km from the sea).
- W1 (merged by W1b: seed 1 136 → 22 falls, each with height, width and flow; the waterfall system, plan step 8, draws them).
- W1: lake outlines for the Water Kit are simplified to ~1.2 cells (its shore test is per vertex); W2 draws lakes from W.
- W1: the far view past the edge is a 640² grid (~200 m cells at 32 km): smooth, no erosion or water out there.

- S2c left: some rivers leaving a drained basin still run in a gorge cut far below the land (seed 1: r28 sits at 230 m
  under 500–830 m ground for ~1 km) — a hydrology question for the world-first redesign; (fixed by W2: the receding "wall of water" with a lid, gaps
  between a river and its lake, a dry bed while the river loads, a land line at a mouth, the straight light line on the
  sea at the near-water window) the harbour bed's ridges remain (R5: the bands were the basin river over the sea — fixed, "Owner's list (R5)"); cliffs are clean faces (C1: with a rounded lip and a talus foot; grass and dirt no longer smear down them: R3);
  far pictures are lit by a matched formula, not baked normals; the round white patch in the start view's valley.

- Ground detail: the Water Kit's harbour basins and widened channels reach past what `realm.waterAt` calls water, so a
  few plants and pebbles can stand under the edge of a harbour; the harbour bed has regular ridges that show through the
  sea as light and dark bands with crest foam (ground shape — with the next round's water edges). (R5: the stripes the
  owner saw were the basin river drawn over the sea's stepped edge; a basin is the sea now, "Owner's list (R5)".) The cover's wedge
  culling reports all 8 wedges drawn in these views (the K11 page drew 3–4). One ~230 ms frame ~6 s into a low flight
  happens on the published build too (no script running in it: the graphics side) — not from the detail.
- Big rivers: some realms have no big river with a gentle lower course (their coasts climb off plateaus): seeds 5 and 7
  sail only 4–6 km up from the sea, and their inland stretches are joined by portages. Braided rivers stay rare (only
  where a province braids without glacial U valleys: a braided bed inside a U valley left walls). Lake crossings in
  `path()` are straight lines from inflow to outflow (not checked against the shore). (Fixed S2b: big rivers took their style's dark
  river colours and the sea's crest foam; they now take the matching still water's colours — clear lake, glacial lake,
  lagoon — with no bed light, and the sea and lakes are drawn on a grid twice as fine.)

- Erosion works at the plan-grid scale (64 m cells at 32 km, 85 m at 64 km): gullies are a few hundred metres wide;
  anything finer is still ridged noise. Erosion is deliberately moderate (cliffs first); `brief.erosion.K` raises it.
- Phones: jumping 500 m gives one ~220 ms frame that is not the water (likely the near trees refilling).
- Shadows: the far map moves in steps (redrawn at most every 20 frames); butte feet still show small rock-band teeth at
  mid distance.
- Walk view: one console warning from the traveller's textures (a Canvas2D read-back note), not an error.

## Files

| File | What |
|---|---|
| `js/noise.js` | seeded random numbers, simplex noise, fbm, ridged, Worley |
| `data/rockfit.json`, `tools/measure-rockfit.mjs` | R5: every solid rock look's drawn shape by height band × direction × detail level, for colliders that match the drawn rock (`detail.js fitCols`) |
| `js/provinces.js`, `data/provinces.json` | the province registry |
| `js/layout.js` | brief, regions, provinces from the fields' climate and landform, what lies between regions, region lookup |
| `js/relief.js` | relief kinds (macro / fine split by wavelength) |
| `js/shape.js` | the one height anywhere: the base formula (grid build + far view), the world grid + detail + channels |
| `js/water.js` | sea, lakes, salt flats, oases, rivers by style and width, trunks, falls, boat spots; the carving index |
| `js/boats.js` | `boatRoutes`: navigable routes per boat, links, spots, portages, distance from the sea |
| `js/surface.js`, `data/biomes.json` | biomes, ground layers, tints, canopy, water surface |
| `js/features.js` | named places + Name Forge names |
| `js/realm.js` | `generateRealm`, `realmFromData`, `groundAt` |
| `js/nodebuild.js`, `js/lod.js`, `js/terrain3d.js` | ground pieces, their choice, their meshes |
| `js/groundmat.js`, `js/sky.js` | the ground's look, the air (+ W5 valley fog band), the shared sky / cloud GLSL; the sky, sun, moon, stars (W5) |
| `js/cloudnoise.js`, `js/cloudnoise-worker.js` | 2026-12-12: the clouds' tiling 3D noise (Perlin-Worley 64³ + Worley 32³; pure, made in a worker at load) |
| `js/weather.js`, `js/clouds3d.js`, `js/weather3d.js` | W5: the weather model (fronts from the fields; pure, Node + page); the weather picture + the ray-marched cloud volume (2026-12-12); the clock and the weather drawn round the camera (rain, snow, wind, wet, fog, lightning, the map layer) |
| `tests/w5.test.mjs`, `tools/w5-shots.mjs`, `tools/w5-debug.mjs` | W5 checks, pictures and a look at the numbers in the page |
| `textures/ground_*.webp`, `data/ground-textures.json`, `tools/codex-ground.mjs`, `tools/ground-textures.py` | the soil paintings and how they were made (R3) |
| `js/lagnote.js`, `js/warm.js` | marks for the lag recorder; shaders built ahead, new ones held, built ones kept |
| `js/cache.js` | W1b: made realms kept in the browser (IndexedDB, keyed by generator version + brief + seed; newest three) |
| `js/fields.js` | W1: the physics — superplates (W1b) and plates, ranges + passes, rifts, tablelands, sea level, coastal plains, wind + rain shadow, temperature, volcanoes, presets |
| `js/heightfield.js` | W1: the world grid G — base + uplift + relief, rock hardness, lake budget, multi-level stream-power erosion, priority flood, the grid lookup |
| `js/shadows.js` | the sun's two shadow cascades |
| `js/water3d.js`, `js/waterlook.js` | W2: the water — the still-water material (the ground pieces draw it), river ribbons, waterfalls (sheet, pool, mist); the still-water styles a vertex carries |
| `js/plant.js`, `js/trees3d.js` | planting; trees near and far (V2: through Tree Kit's edits list, stumps and lying trunks, chop / impact) |
| `js/chop.js` | V2: chop the tree in reach on foot (F / the Chop button) |
| `js/view.js` | R8: `createRealmView` — the realm on a game's own page (Farhaul) |
| `js/groundedits.js`, `js/editlayer.js` | H4: the player edits layer — pads + road corridors in the one height, planning (pure); keeping the workers in step and rebuilding what an edit changes (page) |
| `tests/h4.test.mjs`, `tools/h4-shots.mjs` | H4 checks; the browser run (shots, rebuild times, the jeep over a fresh road, reload) |
| `tests/h5.test.mjs`, `tools/h5-shots.mjs` | H5 painted road surfaces: surfaceAt, the cover under a painted road; the browser run (three surfaces, a join onto a generated road, the jeep, the map) |
| `js/detail.js`, `js/detail3d.js` | ground detail: one tile of what grows + rocks / props / colliders (workers); the cover window, instanced rocks, colliders (page) |
| `js/controls.js`, `js/input.js` | god / map / walk views; keys, mouse, touch, controller |
| `js/worker.js`, `js/pool.js`, `js/mapimage.js` | workers; the map picture ("Lands by kind" and the Node tool's pictures) |
| `js/maptile.js`, `js/labels.js`, `js/mapview.js` | W4 maps: one piece of the map at any zoom (pure); the name placer (pure); the full map, region map, minimap and the panel's map on the page |
| `js/maplayers.js` | H13 map layers (pure but the drawing helpers): the registry and its filter chips, the player's pins (`createPins`), where pins and labels land (`planLayers`), what a tap hits (`hitTest`), shapes; roads by surface (`ROAD_SURFACE`, `ROAD_LAYERS`) |
| `js/page.js`, `index.html`, `css/realm.css` | the review page |
| `tests/c1.test.mjs`, `tools/c1-shots.mjs`, `tools/c1-sheet.mjs` | C1: cliffs + plunge pools checked; before / after pictures and sheets |
| `js/network.js` | W3 / S3: the NETWORKS stage (towns by fit, roads, trails, crossings, flattening) and `createNetQuery` (the one height, cover, decks, paint segments) |
| `js/fauna.js`, `js/fauna3d.js`, `js/fauna-worker.js` | S3c: who lives where (pure: cells, the matrix rows, groups by place / time / weather, the tiers' budget, the cached ground); the wildlife near the camera (crowd, gaits, flocks, small animals, shelter, the Look switch); bird and small-animal bodies built off the main thread |
| `tests/s3c.test.mjs`, `tools/s3c-shots.mjs` | S3c checks; the shots and the frame cost |
| `js/townbuild.js`, `js/towns3d.js` | the towns and bridges laid out in the workers (House Kit) and drawn (near pieces a few ms a frame, far blocks) |


### Far Wilds C1 (2026-12-28): more fantasy lands, zones that stand alone, three weather kinds

- **Two more zone-only fantasy provinces** (`data/provinces.json`, `zoneOnly` + `fantasy`, so no realm without zones changes): **Salt Barrens** (`salt_flat` 60 % + `petrified_forest` 40 %, gentle rolling relief, almost no rain, desert washes; holds salt, stone, sand) and **Gloamwood** (`blighted_wood` 50 %, `gloom_hills` 35 %, `haunted_marsh` 15 % with fens in the hollows; hills; holds wood, iron, water). Ground colours for the biomes only they wear (`data/biomes.json` groundLook: petrified forest, bone fields, blighted wood, gloom hills — channel by channel, so the violet and the bleached stone show).
- **`alone` zones** (`js/layout.js` zoneSetup): a zone with `alone: true` wears only its own `provinces` and `only` — the `only` fantasy lands of the zones before it no longer reach into it. Briefs without it are unchanged (`tests/h0.test.mjs`).
- **Weather kinds** `saltwind` (pale glare haze, hard wind), `ashfall` (low dark sky, grey air, no rain) and `gloom` (violet murk) in `KIND_WEATHER` (`js/weather.js`), with their own air colour like dust / blizzard / strange; the game draws its own particles.
- A game realm over 12 km gets none of the small-realm defaults: Far Wilds (20 km) gives `regionSize`, `preset`, `townGap`, `gateRoads` in its brief. Node, one thread, 20 km at a 1024² grid: made in ~9 s (seed 1).

## History

- **2026-12-29 (Far Wilds R1, bridges, haze, town clearings)** — all opt-in, Far Wilds turns them on: `js/decks.js` (walk on the drawn bridge deck, stay under it when you came in underneath; `bridgeRamps`), `js/nearair.js` (`nearAir`: near trees and pieces take the land's haze instead of three.js's own fog, so nothing changes colour at the seam), `js/towngrounds.js` (`townClearing: 'built'`: only what a town builds on is cleared, not the whole circle), `snowMatch` for near trees and far cards. A changed world setting means each world is generated once more.
- **2026-12-29 (Far Wilds R1, first-spell freezes + grass)** — `createRealmView({ standLights: n })` adds n stand-in point lights before anything is warmed, so shaders are built for the light count the game will have; the game calls `view.dropStandLights()` just before its own pool of n lights is made (three.js builds a shader per light count: a pool made after the warm-up rebuilt the whole land in play, 3.7-6.7 s). `detail.setCoverHeight(k)` scales the grass, the same everywhere.
- **2026-12-28 (Far Wilds C5, towns + shore)** — `brief.towns` keys may be `kind#tag` (e.g. `'frontier-outpost#salt'`): one more slot of that kind, placed like it after the four usual kinds in the brief's order, with its own `zone` / `preset` / `tier`; a spec's `culture` is the town's own House Kit culture (record `look`; `js/townbuild.js` plans it with `planSettlement(…, { culture })`), `bare: true` lets a bare land (salt flats, ash) take it (the usual kinds refuse ground more than 40 % bare). POP / ABOUT know the House Kit's new `stockade-fort` and `guild-town`. A brief without these plans exactly as before. `towns.kit()` gives the House Kit the towns are drawn with (one material, one atlas), so a game can build loose pieces on it (Far Wilds' merchant wagon). The shore: `water.setShore({ line, width, floor, depth })` (a steady foam line at the waterline on every quality, the shallows' least opacity, the deep colour sooner — Water Kit `WS_SHORE`; all 0 by default = as before) and `look.setShoreWet({ height, dark, shine, brown })` (the ground up to `height` m above still water darker, browner and shiny: wet sand / mud; `height` 0, the default, = off).
- **2026-12-28 (Far Wilds C4, lake water)** — brief `lakeStyles: { dry, wet, provinces: { id: style } }` (`js/water.js`): a game's own lake looks; without it as before (a lake in dry country was always a tropical lagoon — Far Wilds' temperate meadows got turquoise lagoons; it passes `dry: 'clear_lake'`). `view.water` is exposed and `water.setBody(k)` (0.3-1.5, default 1) scales the water body's own colours (shallow / deep) — a game with a strong sun keeps its lakes from washing out; the sky in the water, the glitter and the foam are unchanged. A new `lakeStyles` changes the realm key (the realm is made again once).
- **2026-12-28 (Far Wilds C4, long sessions)** — `js/trees3d.js` near trees and felled trees, `js/detail3d.js` rocks and props: a kind with nobody in reach is hidden as well as emptied. An empty instanced mesh still went through three.js's list, program, bindings and a zero-instance draw every frame and every shadow pass, and the kinds met on a long journey piled up (Far Wilds' phone frame grew with the distance travelled). Nothing else changes: the same meshes, shown again when someone is in reach.

- **2026-12-28 (Far Wilds C3)** — `js/warm.js`: a transparent two-sided material (three.js draws it in two passes and sets needsUpdate for each, so its version climbs every frame) is keyed without its version — every such mesh in view was warmed again every frame (two `renderer.compile` calls, each walking the scene for lights: ~4 ms a phone frame in Far Wilds' corruption fronts). `js/shadows.js` Low: the ground casts only into the far map (the far map now drawn on frames the near map is not) and `createTrees({ shrubShadows })` (false on Low) — shrubs cast nothing; ~3 ms of a phone fight frame. `sky.setBalance({ sky, sun })`: a game's share of sky fill and sun (shadows that read). `trees.setZones([{ x, z, r, edge, colour, share }])`: up to 4 discs where the near trees take a tint (blighted trees in a corruption front).
- **2026-12-28 (Far Wilds C1)** — Salt Barrens + Gloamwood provinces, `alone` zones, saltwind / ashfall / gloom weather kinds (see "Far Wilds C1" above).

- **2026-12-28 (Far Wilds F3)** — three more picked weather kinds for games (`js/weather.js` KIND_WEATHER `dust`, `blizzard`, `strange`), each with an optional air colour (`tint`, `tintK`: js/sky.js lays it over the haze and a little of the sky light, eased like the rest of the weather); a ground **hand light** (`look.setHandLight(x, y, z, radius, colour, k)`, `js/groundmat.js`: a lantern a game's hero carries lights the ground round them; radius 0 = off, one branch); `view.look` exposed. Nothing changes for a game that does not use them (`tests/w5.test.mjs` 6/6).

- **2026-12-27 Lighting round** — AgX look instead of ACES through the shared lighting (`shared/lighting.js`; the realm's own ground, sky and water shaders get the same look with no wiring). `js/shadows.js` keeps its own two cascades (near ±450 / ±700 m every frame, far ±6 / ±9 km now and then — what CSM would do, but read by the ground shader too); the trees' and traveller's bias now comes from the shared texel rule (`fitShadow`, was a fixed 0.6 m). Phones still have no sun shadows by default. No ambient shade here: the realm's depth is logarithmic, which GTAO cannot read. No height fog either: the realm has its own haze and valley fog. Frame time: unchanged within noise (the probe only reads its slow frames: 90th percentile 3.0 → 2.9 ms desktop). Pictures: `shots/lighting/` (day, dusk).
- **Volumetric clouds (2026-12-12, helper; owner: "3 identical cloud layers … copy/pasted")** — `js/clouds3d.js` ray-marches one cloud volume (weather cover × column heaps × Perlin-Worley / Worley 3D noise from `js/cloudnoise.js` in a worker; light toward the sun; stops at the ground; half / quarter-size picture with jitter + blending; laid over the scene at the cloud's depth); R6's slices removed; `groundmat.js cloudColumn` shared with the cloud shadows; `tests/clouds-vol.test.mjs` (4), `tools/clouds-vol-shots.mjs`, `shots/clouds-vol/`.

- **2026-12-15 (tools overhaul T1)** — the top bar is the shared tool header (`shared/tool-header.js`, overlay look): the back button to the Tools page is visible again (it was inside ☰) and shows on the "Making the realm" card; the view buttons sit on one row (a second row on a phone, the minimap and panel below it); Help lists the keys; ☰ keeps Report a bug and Send a lag report.
- **2026-12-12 (Claude)** — ☰ → **Send a lag report** (UI Kit `openLagReport`: frame graph, four tiles, the device's details) beside Report a bug. Lag reports from the Look tab and the freeze toast now go through the UI Kit reporter too (kept on the device first, sent later when they cannot go now) and carry `diag` (graphics card, WebGL, sizes, draw numbers, memory, frame cap).
- **H13 map layers (2026-12-12, H13 helper, for Farhaul)** — `js/maplayers.js` (registry, chips, pins, planner, hit test, drawing), `mapview.js`: layers on the full map + corner map, the filters panel, cards from items, the pin editor, Mark route, the game slot, controller steps; roads by surface as chips; zoom + / − as a stack; the review page's place layers; `tests/h13.test.mjs` (6), `tools/h13-shots.mjs`, `shots/h13/`.
- **Blotch fix (2026-12-12, helper)** — rain puddles only on bare ground and roads, not meadows; `?debug=weather`; `tools/blotch-shots.mjs`, `shots/blotch/`.
- **H5 painted road surfaces (2026-12-12, H5 helper, for Farhaul)** — `look.setEdits` + per-pixel dirt / gravel /
  paved in `js/groundmat.js`, `realm.edits.surfaceAt`, painted cores keep the land's layers, no grass within half a step
  of a core, map colours by surface, `?edit=1` surface button; `tests/h5.test.mjs` (2), `tools/h5-shots.mjs`, `shots/h5/`.
- **H4 the player edits layer (2026-12-12, H4 helper, for Farhaul)** — `js/groundedits.js` (pads, graded road corridors,
  1 : 1.5 banks, ≤ 6 m cut / fill, carved last in the one height; `realm.edits`), `js/editlayer.js` (workers + rebuilds),
  trees / rocks planted as generated then dropped on an edit (into the felled list), map pieces drawn again, Drive Kit's
  patch follows, saved with the realm, `?edit=1` tool; `tests/h4.test.mjs` (8), `tools/h4-shots.mjs`, `shots/h4/`.
- **V3 fine grain on gentle ground (2026-12-11, V3 helper)** — `shape.js` `FINE_GRAIN` (detail under 16–32 m cut on
  ground the grid holds under ~20–29°), GEN_VERSION v3-1, `?grain=0`, `tools/roughness.mjs`, `tools/v3-shots.mjs`,
  `tests/v3.test.mjs` (4). With Drive Kit's drive score and re-tuned presets.

- **S3c living ground (2026-12-11, Claude helper)** — `js/fauna.js` (who lives where from the Fauna Kit matrix, per 128 m
  cell, by place, time of day and weather; `realm.faunaAt`), `js/fauna3d.js` (herds on the Crowd Kit with the four-leg gait,
  flocks, perching and swimming birds, small animals; budget per tier; shelter in rain; fleeing; arrival out of sight),
  `js/fauna-worker.js`; Fauna Kit `bodiesFor` / `handBody` / `prepareKinds` + leg weights tidied once per geometry; Look tab
  Wildlife switch + count; `tests/s3c.test.mjs` (6), `tools/s3c-shots.mjs`, `shots/s3c`.
- **W5 sky + weather (2026-12-10, Claude helper)** — a painterly sky model by the sun's height, the place's air and the
  weather (sun, moon, stars, dusk grade, deep blue nights; the moon lights the night), `js/weather.js` fronts from the
  realm's own fields (`realm.weatherAt`), `js/clouds3d.js` (weather picture + cloud deck + cloud shadows),
  `js/weather3d.js` (clock, Tree Kit rain / snow / lightning, the ONE wind, wet ground + puddles, lying snow, Water Kit
  rain rings, valley fog, map layer), Look tab controls; tests/w5.test.mjs (6), tools/w5-shots.mjs.

- **W3 + S3 roads, trails + towns (2026-12-10, Claude helper)** — the NETWORKS stage (`js/network.js`): House Kit
  settlement presets placed by fit and flattened into the world grid, Galin-style roads (grades per class, switchbacks,
  Net Kit crossing kinds, dry viaducts, valleys beside water) cut in as corridors, Helbing walker trails (wear, fords,
  switchbacks, re-walked round cliff bands); per-pixel road / trail paint, House Kit towns near + blocks far
  (`js/towns3d.js`, `js/townbuild.js`), bridges, decks and house colliders for the walker, decks for Drive Kit; roads,
  trails, towns on the map and in Places; tests/w3.test.mjs (7), tools/w3-shots.mjs, tools/w3-approach.mjs.

- **C1 cliffs + waterfalls (2026-12-10, Claude helper)** — cliffs re-shaped below the grid from the grid itself (talus
  apron, straight face, rounded lip; steps only), ribs on faces in the height, strata in the cliff profile, rock edges
  from the smooth normal, no rock on dune slip faces; plunge pools as the river's own width + depth where the water
  lands (no wading shelf), the fall's lip as curling green-teal water; tests/c1.test.mjs (7), tools/c1-shots.mjs,
  tools/c1-sheet.mjs. Not done: falls sound (no Sound Lab id), cliff pieces / face texture.

- **W4 maps (2026-12-10, Claude helper)** — the map view became a full-screen map drawn from the world data in pieces at
  the zoom shown (sharp at any zoom), the panel's look with three-sided light and coloured shadows; region map; north-up
  minimap with a setting; a name placer (few, no overlaps, dark ink on a pale halo); tests/w4.test.mjs (7),
  tools/w4-shots.mjs.

- **W2 water rebuild (2026-12-10, Claude helper)** — still water drawn by the ground pieces from the water level (shore =
  the drawn ground's contour, LOD slide, discard where dry), river ribbons built once (troughs held on coarse lattices,
  sunk ends, colour blends, tributaries under their parents, mouth lips under the sea), waterfalls from their records
  (sheet along the cascade, pool, mist, white water), Water Kit's `surface-glsl.js` (hex-tiled ripples, flow, far
  roughness, the real sky), the near-water window and its test removed; `tests/w2.test.mjs`, `tools/w2-shots.mjs`.
- **V2 tree felling (2026-12-10, Claude helper)** — every tree tile through Tree Kit's world-edits list (hide by instance index, stumps and lying trunks near), F / Chop on foot (`js/chop.js`), Drive Kit's trees are Tree Kit's (`trees.near` / `trees.impact`), the list saved with the cached realm (`js/cache.js` store `edits`, `?edits=0`), `tools/fell-look.mjs`.
- **Drive Kit hook (2026-12-10, Claude helper)** — the Drive button (key 4) loads `drivekit/js/realm-drive.js`; while seated the walker's controls and hero step aside for the drive session (`page.js` +33 lines).

- **W1b tuning (2026-12-10, Claude helper)** — superplates (long ranges with foothills), mostly-land presets, coastal
  shelf + relief that never moves the coast, islets sunk, the sea share counted as joined sea, few big lakes (tarns, big
  basins as tilted plains, beds 2 m+), bigger provinces, boat tributaries and floodplains, deltas, merged waterfalls;
  load: ground pieces first, a coarse lattice for the slow noise, bucket-queue floods, realms kept in the browser.

- **W1 world-first rebuild (2026-12-10, Claude helper)** — physics fields first (plates, ranges, tablelands, sea level,
  wind and rain shadow, temperature), provinces derived from climate (no must-list by default), one 2048² world grid built
  in physical order (uplift + relief, multi-level stream-power erosion with hard caprock, lake budget), water found on it,
  channels carved and re-filled, the water-level field, the far view baked; built across the page's workers; W1 tests.

- **R3 + T1 + freezes (2026-12-10, Claude helper)** — the ground's slope rules per pixel, height blend, no-tile reads,
  colour drift, triplanar rock with its own bump, 1024 px soil paintings; Tree Kit's colour pass (no black) and trees
  spaced by crown size; the lag recorder with lag reports and a freeze toast, shaders built behind the loading screen,
  new ones held out of the picture, built ones kept (the near water rebuilt its shaders on every window).

- **S2c owner look fixes (2026-12-10, Claude helper)** — channels follow the land (no trenches, no curtains), the far
  ground keeps its height (ridged averages, rim-keeping canyon walls), a shared lattice prefilter (clean faces), trees on
  the drawn ground with top pictures and a per-tree cross-fade, cards matched to the near trees, natural oases, smooth far
  shores, rivers off the grid, rock at a natural scale, a less bleached ground.

- **S2b ground detail (2026-12-10, Claude helper)** — the Biome Kit's ground cover in one wind with the trees, rocks and
  small props by biome, province stone and fit (cliff feet, slopes, banks, washes), solid rocks as colliders, shrubs as
  understory, a sharper ground picture near the camera, big rivers in still-water colours, a finer sea grid.

- **S2 big rivers (2026-12-10, Claude helper)** — widths by flow (brooks 3–8 m, trunks 95–130 m+ at the sea), depth per
  point with wading shelves, trunk rivers chosen for sailing that cut broad valleys with a fall line, floodplain + terrace
  valleys, harbours / pools / bends / confluences / river lakes widened into the channels, `realm.boatRoutes()`, rivers
  and harbours as named places and on the map, the Water Kit big-river look, braided rivers over their gravel bed. Also
  the phone flicker fix (the ground never missing for a frame; `tools/flight.mjs`).
- **S1 terrain round (2026-12-10, Claude helper)** — erosion on the plan grid (masked off cliffs, canyonlands, inselbergs;
  steep share along escarpments up, not down), drained basins re-routed + no valley digging under a channel (walls
  2–3% → 0–0.2%), valley sides as banks, spacing-aware canyon walls / buttes / rock bands and steep-aware rock mapping
  (no saw-tooth fences), sun shadows (two cascades), the near water a little a frame with its ground from the workers;
  64 km realms ~2× faster to make (the shape sampled once, the oasis search on the region grid).

- **Round 1 (2026-12-09, Claude)** — the generator (13 provinces + ocean, borders, ranges, passes, escarpments, water by
  style, oases, salt flats, volcanoes, named places), the LOD ground to the horizon, Water Kit near water, Tree Kit trees
  near and far, the three views, the review page, tests. Fixed after looking: alpine pits flooding into lakes, one
  province swallowing the map, sheer 400 m cliff walls and their far "picket fences", needle mountains, canal rivers,
  rivers lifted onto 500 m walls, water sheets on dry land, bad lake polygons on phones, washed-out colours.

- **Tools overhaul T2 (2026-12-15)** — the shared tool header's Share puts the realm, the camera's place, height and heading and the view in the address (read back on load); Picture, What's new (`data/changelog.json`); Report a bug and the lag report stay this page's own (slug `realmkit`).

## C2 for Far Wilds (2026-12-28)

- **Ground zones** (`look.setZones([{ x, z, r0, r1, colour, share, glow, glowK, edge, wander, crack }])`, up to 4): rings or discs of land recoloured with glowing cracks drawn by their own light (seen from far off); the ground cover thins out inside (`js/groundmat.js`, `js/detail3d.js`). Far Wilds: the Ashen Reach, corruption fronts.
- **Own biomes** for the Salt Barrens (`salt_pan`, `salt_stone_forest`, `salt_dunes`) and the Gloamwood (`gloam_wood`, `gloam_hills`, `gloam_marsh`); `coverTone` (a multiplier on a ground-cover mix; gloom grey-violet); weather kind `blight`.
- **Shadow levels**: `createRealmView({ shadows: "off" | "low" | "medium" | "high" })` (`SHADOW_LEVELS` in `js/shadows.js`; Low = 1024 map over ±90 m, near map every other frame). No level = as before. `view.sky`, `view.shadows` are returned.
