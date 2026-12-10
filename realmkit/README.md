# Realm Kit — huge generated worlds, seen to the horizon

**Status:** experiment, round 1 (2026-12-09) + terrain round S1 (2026-12-10: erosion, sun shadows, rivers never on a
wall, no saw-tooth cliffs, the near water built a little a frame) + big rivers S2 (2026-12-10: widths by flow, trunk
rivers 95–130 m+ at the sea, boat routes as data with harbours, pools, bends, lakes and portages; see "Big rivers") + ground detail S2b (2026-12-10: the Biome Kit's painted grass and flowers, rocks in each province's own stone, small props and shrubs near the camera, a sharper ground picture; see "Ground detail") + the owner's look fixes S2c (2026-12-10: far ground keeps its height, no trenches or curtains, clean cliff faces, trees on the drawn ground with top views and a per-tree cross-fade, natural oases, smooth shores, rivers off the grid; see "Owner look fixes") + crisp ground R3 and tree colours / spacing T1 (2026-12-10: the slope rules per pixel, height
blend, no visible tiling, 1024 px painted soils; no black in the trees, trees spaced by crown size; see "Crisp ground")
+ freezes (2026-12-10: a lag recorder with "Send a lag report", shaders built behind the loading screen and kept; see
"Freezes"). A realm of 32 × 32 km by default (a setting: 16, 32, 48
or 64 km) made from a seed in ~2.4 s (64 km: ~5.5 s), drawn to the horizon (and ~1.5 realms past its edge) with levels of detail built in background workers,
the Water Kit's water near you, Tree Kit trees near you and pictures of the same trees further out. Three ways to look:
a **god view** (fly with W A S D), a **map view** from above, and **walk** as a Tabard traveller (always running, jump).
36 Node tests (17 + 6 ground detail + 7 look fixes + 3 R3 + 3 T1); desktop and phone-sized browser checks with 0 console errors.
**Play:** http://localhost:8401/realmkit/ on this PC (a phone on the LAN: http://192.168.1.111:8401/realmkit/).
Another realm: `?seed=N`; size `?size=65536`; lands `?region=7000` (bigger lands); `?view=walk|top`; `?time=17` (sun);
`?shadows=0|1` (default: on for Medium / High, off on Low and phones); `?detail=0` (no grass, rocks or props: before / after); `?erosion=0` (the same realm without erosion, to
compare); `?debug=light|shadow` (the ground's light / the sun's shadow alone); `?warm=0` (no shader warm-up or guard:
before / after for freezes).
**Next:** the owner flies a few seeds and says what reads wrong (erosion strength is one knob: `brief.erosion =
{ K, iterations }`); roads and village flattening (systems queue S3); boats to sail the routes (a game, or a boat kit); the near trees' refill hitch on phones ("Known"); what S2c left ("Known": drained-basin gorges, the near water's
edges and the harbour bed, rounded cliff tops and feet); the world-first redesign (W1).
**Parked:** a world wrapped on a globe (Planet Kit keeps that); flying vehicles; editing a realm by hand (it is generated:
reroll or change the brief); multiplayer.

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
3. **Map view** (2): straight down with a slight tilt; W A S D move (W is north), the wheel zooms 250 m – 70 km, drag pans.
4. **Walk** (3): a Tabard traveller where the middle of the screen meets the ground. Always running (hold Shift to walk),
   Space jumps, drag turns the camera, the wheel zooms. Wades in shallow water, swims in deep water, steps round trunks,
   cannot climb a cliff.
5. **Realm** (M): the side panel — the **Map** (tap to fly there, double-tap to walk there; land names; areas by kind),
   **Places** (every land, escarpment, summit, pass, waterfall, volcano, oasis, salt flat, lake, canyon, big river and harbour, each with
   **Fly to** and **Walk**), **New realm** (seed, size, land size, how many mountain ranges between lands), **Look**
   (time of day, haze, quality, frame numbers).
6. Phone: a stick and buttons (Up / Down when flying, Jump when walking); the panel is a bottom sheet.

## How a realm is made (`js/`)

| Stage | What happens | Code |
|---|---|---|
| **Brief** | `fillBrief(brief)`: size, plan cells, land size, which sides are sea / a great mountain wall, the cold and wet sides, the share of borders that become ranges, the provinces that must appear. | `layout.js` |
| **Lands** | Seeds on a jittered grid that runs 3 rings past the edge (the far view keeps going); a warped Voronoi cuts regions ~5 km across. Each seed gets a climate (cold side → warm side, wet side → dry, noise); provinces are chosen by fit, the must-list first, with a strong pull toward a neighbour's province (lands of several regions) and a cap per province. | `layout.js`, `provinces.js` |
| **Borders** | Every pair of touching regions: **soft** blend, **cliff** (an escarpment as wide as the height it climbs, in 3–5 rock bands with ledges, its line wandering in bays and spurs), **range** (peak 0.9–2.2 km, 1.7–3.2 km wide, one or two **passes** placed on the real border), **coast**, **sea cliff**. The brief's "wall" sides get a great range nobody crosses. | `layout.js`, `shape.js` |
| **Shape** | `heightAt(x, z, minWave)` anywhere: the region altitudes blended by border kind + the ranges (a blurred mass grid × warped ridged noise, so ranges branch into spurs) + volcano cones with craters + each province's own relief. Detail smaller than the sampling spacing is left out, so far ground never aliases into needles or picket fences. | `shape.js`, `relief.js` |
| **Relief kinds** | rolling, hills, marsh (pools), **dunes** (slip faces, bending crests, big swells), **canyonlands** (a plateau cut by a maze of slot canyons, buttes and mesas in rock strata), **inselbergs** (granite domes), **plateau** (tors), **alpine** (ridged mountains over glacial valleys), **kettles** (lake-pocked hills), **lava** (ropey flows), **karst** (tower jungle). `registerRelief(kind, fn)` adds one. | `relief.js` |
| **Erosion** | The broad shape (wavelengths ≥ 4 plan cells) sampled once on the plan grid, then worn by rain: stream-power erosion (the implicit form, 20 rounds, from the outlets up: big valleys cut deep and flat, ridges barely move, so ranges grow dendritic gullies with spurs between) and deposit-only scree aprons at the foot of steep walls. Only where there is relief, times the province's own `erosion` share (canyonlands, dunes, marsh, karst, inselbergs 0; high plateau 0.3), and never within ~700 m of a cliff or sea-cliff border: escarpments, plateau rims, mesas and canyon walls keep their sheer steps (tested: the share of > 45° ground along escarpments does not drop). Kept as a correction grid added back through a cubic B-spline, so `heightAt` stays a function of (x, z) that every worker answers from the same grid; eroded valley floors lose most of the fine ridged noise (calm floors, crisp ridges). The water is then found on the eroded shape, so valleys line up with the rivers. | `erosion.js`, `shape.js` |
| **Water** | On the plan grid: the sea from the edge; a priority flood (noisy, so flats are crossed by wandering paths, not canals); rain per province gathered downhill (deserts add none and drink some of what passes, so small rivers die into **dry washes** and big ones cross as **green ribbons**); **lakes** in pits, no deeper than the province allows (the rest drains through a gorge cut in the rim; a drained basin is re-routed along its lowest ground, so its river never runs along an inner ridge), **salt flats** where a desert pit gets no river; **oases** in desert hollows (every desert that wants one gets one). Rivers are traced, corner-cut and resampled every 20 m, given a width from their water and a style per stretch from the province: **meanders** in flat lowlands, **braided** gravel beds in glacial valleys, **canyons** where a river crosses a plateau (its surface is held to a gentle grade, so it cuts down), **waterfalls** where highland and mountain rivers drop more than 15 m in one step, **V valleys** for torrents, **U valleys** for glacial rivers. A river's water never climbs downstream, never stands above the ground it crosses, never drops below the sea. | `water.js` |
| **Carving** | Each river's channel and valley is cut into the fine ground (every valley near a point, the lowest wins, so meeting valleys stay continuous); past a valley's reach its sides rise as steepening banks until they meet the land (no sheer wall where the valley stopped); another river's valley never digs under a channel's banks (a 1:3 shoulder; so no river stands on a wall); the nearest channel and its banks are exact; oasis bowls; salt flats dead flat. Canyon walls, buttes and rock bands get at least ~1.5 sample spacings of width at the detail they are drawn at (sharp up close, no saw-tooth "picket fences" further out). | `water.js` `waterIndex`, `relief.js` |
| **Cover** | `surfaceAt(x, z, h, steep, out)`: the biome (Biome Kit ids + Realm Kit's own: oasis, green river banks, salt flat, river bed, dry wash, sea floor) by the province's **altitude bands** (alpine: taiga → tree line → bare rock → snow peaks), the eight ground layers, rock on steep ground, snow above the snow line where it can lie, forest stands with clearings, the water surface. | `surface.js` |
| **Places** | Lands (named per province: "The X Range", "X Tableland", "The X Breaks", "The X Dunes"…), escarpments, summits, passes, waterfalls, volcanoes, oases, salt flats, lakes, canyons. Names from Name Forge (display only). | `features.js` |

`generateRealm(brief, seed)` → realm; `realm.data()` → JSON + typed arrays; `realmFromData(data)` → the same realm
(workers, a server). Same brief + seed → the same realm in any process (tested).

### The realm object

| | |
|---|---|
| `realm.heightAt(x, z, minWave = 2)` | ground height (m, sea level 0); x east, z south, the realm spans [0, size] |
| `realm.groundAt(x, z)` | the WALKED ground: the finest drawn mesh's own triangles (2 m) — what you stand on is what is drawn |
| `realm.surfaceAt(x, z, h, steep, out)` | biome, province, ground layers + tints, canopy, trees a hectare, water surface (`realm.newSurfaceOut()`) |
| `realm.waterAt(x, z)` | water surface or null (sea, lakes, rivers, oases) |
| `realm.planH(x, z)`, `realm.openness(x, z, h)` | the broad shape (fast); how open the sky is (valleys darker) |
| `realm.L` | the layout: seeds (province, climate, altitude), border pairs, ranges + passes, volcanoes |
| `realm.water` | rivers (points with surface `y` / width `w` / depth `d` / valley `v` / rapids `r`), reaches (how rivers join, trunk rank), turn-around spots, river lakes, lakes (level, outline), oases, falls, the plan grid |
| `realm.boatRoutes(boat)` | where a boat can sail: routes, links, turn-around spots, portages, distance from the sea, a path ("Big rivers and boats") |
| `realm.features` | named places `{ id, kind, x, z, y, size, about, name? }` |

### Extending it (other games)

- `registerProvince(id, def)` (`js/provinces.js`) — a new land: climate, altitude, relief kind, rain, rock, altitude bands
  of biomes, river styles, features (oases, volcanoes), snow line. Put it in the brief's `must` to be sure it appears.
  The test "a game adds its own province" does exactly this.
- `registerBiome(id, def)` (`js/surface.js`) — a biome in the Biome Kit's shape (ground colour / surfaces, trees).
- `registerRelief(kind, fn)` (`js/relief.js`) — a new kind of ground shape.
- Data: `data/provinces.json` (13 provinces + ocean), `data/biomes.json` (Realm Kit's own biomes).
- Using the pieces: `js/terrain3d.js` (the LOD ground for any realm), `js/water3d.js` (Water Kit near water),
  `js/trees3d.js` (trees), `js/controls.js` (the three views + walker), `js/worker.js` + `js/pool.js` (workers).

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
- **The near water's 46 s freeze** (12-10, lag reports #288 / #289, seed 47, 64 km, nearing a waterfall): a 3.3 × 5 km
  lake was drawn whole on a 4 m grid in one step (a million points, each measured against its 768-point outline); a
  1 km² lake was a 1.3 s step and rivers tumbling down falls 300 ms pieces. Now lakes and the sea are drawn only inside
  the window (+ 200 m) in tiles of 72 × 72 grid points, a lake tile reading its shore from an index of the outline
  (`lakeIndex`: z bands for inside / outside, 64 m cells for the shore distance, exact to 64 m); river pieces are cut
  by rows (≤ 260 rows, ≤ 48 points); the Water Kit's river finds its nearest segments through a cell index (same
  answers, `waterkit/js/bodies.js`); caps of 96 tiles and 220 river pieces a window. Every step is labelled in the lag
  notes. `tests/water-near.test.mjs` builds the reported windows + a coast: worst step 4–13 ms (was 46,225).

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
- **Near water:** the Water Kit in a window that follows you (650–1200 m by quality), built a little a frame (the
  ground under it as a height grid in the workers, then one Water Kit body a step, long rivers cut into ~1 km pieces;
  the old window stays until the new one is whole): each river stretch a ribbon in its
  own style (Biome Kit river styles: mountain stream, forest brook, lowland, swamp, glacial, desert wash, tropical),
  lakes by their outline, oasis pools, the sea; waterfalls as falling sheets.
- **Trees:** the workers plant 128 m tiles from the biome at each spot (Tree Kit species, 18–27 m grown, giants to 50 m
  in thick woods); Tree Kit trees instanced per kind near you (170–340 m), pictures of the same trees baked once per kind
  on turning cards out to 1–2 km (and from above, on flat cards at crown height, cross-faded by how steeply you look
  down), the ground's canopy paint beyond. Near tree and picture cross-fade per tree on one dither; every tree stands on
  the ground as drawn at its distance (S2c).
- **Traveller:** Planet Kit's Tabard hero (`planetkit/js/hero.js`): walk / run / jump / fall / land / wade / swim clips.

## Tools and tests

- `node --test realmkit/tests/r3.test.mjs` — 3 checks (R3): pieces carry the weights before the slope rules (no slope
  rock on a red canyon wall's vertices, the rule numbers match surfaceAt), the per-pixel rule reproduces surfaceAt away
  from its band, the soils are the 1024 px paintings. `node --test realmkit/tests/t1.test.mjs` — 3 checks (T1): no two
  trees closer than their crowns allow (inside tiles and across edges, a temperate wood and a thick taiga), giants
  still grow and a thick wood keeps ~96 trees a tile, the same tile plants the same trees.
- `node realmkit/tools/r3-shots.mjs`, `node realmkit/tools/lag-flight.mjs` — see "Crisp ground" and "Freezes".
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
- `node realmkit/tools/map.mjs --seed N [--size M] [--px N]` — the realm from above as PNG (land / provinces / height)
  + its numbers, no browser. `shots/map/`.
- `node realmkit/tools/look.mjs ["?query"] [start,top,walk,fly,tour,perf]` — the page in a browser (takes the machine-wide
  heavy-job lock); `tour` visits one place of every kind; `PHONE=1` phone-sized; `TOURK=a,b` only those;
  `TOURSAVE=f.json` / `TOURFROM=f.json` revisit the very same spots (before / after, e.g. with `?erosion=0`); `perf`
  prints the median whole-frame time and the near water rebuild's steps after a 500 m move.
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

- S2c left: some rivers leaving a drained basin still run in a gorge cut far below the land (seed 1: r28 sits at 230 m
  under 500–830 m ground for ~1 km) — a hydrology question for the world-first redesign; the near water's own edges (the
  receding "wall of water" with a lid, gaps between a river and its lake, a dry bed while the river loads, a land line at
  a mouth, the straight light line on the sea at the near-water window, the harbour bed's ridges) wait for the water
  redesign; cliffs are clean faces but not yet rounded at the top and foot (grass and dirt no longer smear down them: R3);
  far pictures are lit by a matched formula, not baked normals; the round white patch in the start view's valley.

- Ground detail: the Water Kit's harbour basins and widened channels reach past what `realm.waterAt` calls water, so a
  few plants and pebbles can stand under the edge of a harbour; the harbour bed has regular ridges that show through the
  sea as light and dark bands with crest foam (ground shape — with the next round's water edges). The cover's wedge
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
- The near water: one Water Kit body still takes up to ~70 ms in one frame on High (a ~1 km river piece); Medium ~30 ms.
- Phones: jumping 500 m gives one ~220 ms frame that is not the water (likely the near trees refilling).
- Shadows: the far map moves in steps (redrawn at most every 20 frames); butte feet still show small rock-band teeth at
  mid distance.
- Walk view: one console warning from the traveller's textures (a Canvas2D read-back note), not an error.

## Files

| File | What |
|---|---|
| `js/noise.js` | seeded random numbers, simplex noise, fbm, ridged, Worley |
| `js/provinces.js`, `data/provinces.json` | the province registry |
| `js/layout.js` | brief, seeds, climate, provinces, border kinds, ranges, passes, volcanoes, region lookup |
| `js/relief.js` | relief kinds (macro / fine split by wavelength) |
| `js/shape.js` | the height anywhere (altitudes, escarpments, ranges, volcanoes, relief, carving) |
| `js/water.js` | sea, lakes, salt flats, oases, rivers by style and width, trunks, falls, boat spots; the carving index |
| `js/boats.js` | `boatRoutes`: navigable routes per boat, links, spots, portages, distance from the sea |
| `js/surface.js`, `data/biomes.json` | biomes, ground layers, tints, canopy, water surface |
| `js/features.js` | named places + Name Forge names |
| `js/realm.js` | `generateRealm`, `realmFromData`, `groundAt` |
| `js/nodebuild.js`, `js/lod.js`, `js/terrain3d.js` | ground pieces, their choice, their meshes |
| `js/groundmat.js`, `js/sky.js` | the ground's look, the air, the sky and sun |
| `textures/ground_*.webp`, `data/ground-textures.json`, `tools/codex-ground.mjs`, `tools/ground-textures.py` | the soil paintings and how they were made (R3) |
| `js/lagnote.js`, `js/warm.js` | marks for the lag recorder; shaders built ahead, new ones held, built ones kept |
| `js/erosion.js` | stream-power erosion + scree aprons on the plan grid; the smooth correction lookup |
| `js/shadows.js` | the sun's two shadow cascades |
| `js/water3d.js`, `js/plant.js`, `js/trees3d.js` | near water + waterfalls; planting; trees near and far |
| `js/detail.js`, `js/detail3d.js` | ground detail: one tile of what grows + rocks / props / colliders (workers); the cover window, instanced rocks, colliders (page) |
| `js/controls.js`, `js/input.js` | god / map / walk views; keys, mouse, touch, controller |
| `js/worker.js`, `js/pool.js`, `js/mapimage.js` | workers; the map picture |
| `js/page.js`, `index.html`, `css/realm.css` | the review page |

## History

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
