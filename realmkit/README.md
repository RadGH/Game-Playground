# Realm Kit — huge generated worlds, seen to the horizon

**Status:** experiment, round 1 (2026-12-09). A realm of 32 × 32 km by default (a setting: 16, 32, 48 or 64 km) made from a
seed in ~1.5 s, drawn to the horizon (and ~1.5 realms past its edge) with levels of detail built in background workers,
the Water Kit's water near you, Tree Kit trees near you and pictures of the same trees further out. Three ways to look:
a **god view** (fly with W A S D), a **map view** from above, and **walk** as a Tabard traveller (always running, jump).
13 Node tests; desktop and phone-sized browser checks with 0 console errors.
**Play:** http://localhost:8401/realmkit/ on this PC (a phone on the LAN: http://192.168.1.111:8401/realmkit/).
Another realm: `?seed=N`; size `?size=65536`; lands `?region=7000` (bigger lands); `?view=walk|top`.
**Next:** the owner flies a few seeds and says what reads wrong; drained basins re-routed (the ~2% of river points that
cut a trench along an old basin's inner ridge, "Known"); real erosion-style gullies on the big ranges; shadows from
the sun over the mountains; grass and rocks near the walker (Biome Kit ground cover); towns and roads (Net Kit, the
Planet Kit road router) once the land is right.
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

1. Open the page. The first view comes up in ~6–7 s (generating ~1.5 s, then the ground to the horizon).
2. **God view** (key 1): W A S D fly where you look, Q / E (or C / Space) down / up, Shift ×4 faster; drag to look.
   Speed grows with your height above the ground, so crossing the realm takes seconds.
3. **Map view** (2): straight down with a slight tilt; W A S D move (W is north), the wheel zooms 250 m – 70 km, drag pans.
4. **Walk** (3): a Tabard traveller where the middle of the screen meets the ground. Always running (hold Shift to walk),
   Space jumps, drag turns the camera, the wheel zooms. Wades in shallow water, swims in deep water, steps round trunks,
   cannot climb a cliff.
5. **Realm** (M): the side panel — the **Map** (tap to fly there, double-tap to walk there; land names; areas by kind),
   **Places** (every land, escarpment, summit, pass, waterfall, volcano, oasis, salt flat, lake and canyon, each with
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
| **Water** | On the plan grid: the sea from the edge; a priority flood (noisy, so flats are crossed by wandering paths, not canals); rain per province gathered downhill (deserts add none and drink some of what passes, so small rivers die into **dry washes** and big ones cross as **green ribbons**); **lakes** in pits, no deeper than the province allows (the rest drains through a gorge cut in the rim), **salt flats** where a desert pit gets no river; **oases** in desert hollows (every desert that wants one gets one). Rivers are traced, corner-cut and resampled every 20 m, given a width from their water and a style per stretch from the province: **meanders** in flat lowlands, **braided** gravel beds in glacial valleys, **canyons** where a river crosses a plateau (its surface is held to a gentle grade, so it cuts down), **waterfalls** where highland and mountain rivers drop more than 15 m in one step, **V valleys** for torrents, **U valleys** for glacial rivers. A river's water never climbs downstream, never stands above the ground it crosses, never drops below the sea. | `water.js` |
| **Carving** | Each river's channel and valley is cut into the fine ground (every valley near a point, the lowest wins, so meeting valleys stay continuous); the nearest channel and its banks are exact; oasis bowls; salt flats dead flat. | `water.js` `waterIndex` |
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
| `realm.water` | rivers (points with surface / width / depth / valley), lakes (level, outline), oases, falls, the plan grid |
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

## How it is drawn

- **Ground:** a quadtree (CDLOD) of 64 m – 128 km pieces, 32×32 squares each (16×16 on Low), built in 2–4 workers
  (~4–13 ms a piece), one shared index buffer and one material. Each vertex carries its parent's height and normal, and
  slides onto the parent's surface with distance, so a split or merge never changes the picture; skirts hide hairline
  gaps. A piece splits only when all four children are built. Logarithmic depth (2 m to 100+ km in one frame).
- **Ground look** (`js/groundmat.js`): eight painted ground pictures (Oathwild grass, forest floor, dirt, sand, marsh;
  Biome Kit sandstone and granite; snow) in one texture array, two scales mixed, each normalised so from afar it is
  exactly its biome's colour; rock seen from three sides; forest canopy painted in past the far trees; far water
  (lakes, sea) and a picture of every river so rivers read to the horizon; sun + sky light with valleys darker; haze by
  height and distance, bluer far away (`AIR_GLSL`, shared with the sky and the far trees).
- **Near water:** the Water Kit in a window that follows you (650–1200 m by quality): each river stretch a ribbon in its
  own style (Biome Kit river styles: mountain stream, forest brook, lowland, swamp, glacial, desert wash, tropical),
  lakes by their outline, oasis pools, the sea; waterfalls as falling sheets.
- **Trees:** the workers plant 128 m tiles from the biome at each spot (Tree Kit species, 18–27 m grown, giants to 50 m
  in thick woods); Tree Kit trees instanced per kind near you (170–340 m), pictures of the same trees baked once per kind
  on turning cards out to 1–2 km, the ground's canopy paint beyond.
- **Traveller:** Planet Kit's Tabard hero (`planetkit/js/hero.js`): walk / run / jump / fall / land / wade / swim clips.

## Tools and tests

- `node --test realmkit/tests/realm.test.mjs` — 13 checks: same seed same realm; rebuilt from data identical; many
  kinds of land, each ≥ 10 km²; biomes change with altitude; rivers never climb, meet the sea at sea level, the ground is
  under the water every ~20 m along every river (lessons 23); no river carried on a wall; lakes hold water and their
  drawn outline holds every lake cell; walked ground = drawn triangles (< 1 cm); LOD pieces cover the view with no holes,
  no overlaps, one level between neighbours; escarpments are cliffs; passes are saddles; desert oases hold water inside a
  higher ring; a game's own province is used; trees are the same each time, big, never in water.
- `node realmkit/tools/map.mjs --seed N [--size M] [--px N]` — the realm from above as PNG (land / provinces / height)
  + its numbers, no browser. `shots/map/`.
- `node realmkit/tools/look.mjs ["?query"] [start,top,walk,fly,tour]` — the page in a browser (takes the machine-wide
  heavy-job lock); `tour` visits one place of every kind; `PHONE=1` phone-sized; `TOURK=a,b` only those.
- `node realmkit/tools/ui.mjs` — the panel's tabs, a walk beside a river, the map view; `PHONE=1`.
- `node realmkit/tools/sheet.mjs out.png "dir/pattern*.jpg" [cols]` — a contact sheet of pictures.

## Known

- ~2% of river points run in a trench along an inner ridge of a basin that was drained (the old flood path crossed
  the lake floor); the test allows up to 3%. Fix: re-route drained basins (Next).
- No sun shadows yet: mountains are shaded by their slope only.
- The near water window is rebuilt on the main thread when you move ~300 m (a short hitch on a phone).
- Mountains are ridged noise over a range mass, not eroded: no dendritic gullies yet.

## Files

| File | What |
|---|---|
| `js/noise.js` | seeded random numbers, simplex noise, fbm, ridged, Worley |
| `js/provinces.js`, `data/provinces.json` | the province registry |
| `js/layout.js` | brief, seeds, climate, provinces, border kinds, ranges, passes, volcanoes, region lookup |
| `js/relief.js` | relief kinds (macro / fine split by wavelength) |
| `js/shape.js` | the height anywhere (altitudes, escarpments, ranges, volcanoes, relief, carving) |
| `js/water.js` | sea, lakes, salt flats, oases, rivers by style, falls; the carving index |
| `js/surface.js`, `data/biomes.json` | biomes, ground layers, tints, canopy, water surface |
| `js/features.js` | named places + Name Forge names |
| `js/realm.js` | `generateRealm`, `realmFromData`, `groundAt` |
| `js/nodebuild.js`, `js/lod.js`, `js/terrain3d.js` | ground pieces, their choice, their meshes |
| `js/groundmat.js`, `js/sky.js` | the ground's look, the air, the sky and sun |
| `js/water3d.js`, `js/plant.js`, `js/trees3d.js` | near water + waterfalls; planting; trees near and far |
| `js/controls.js`, `js/input.js` | god / map / walk views; keys, mouse, touch, controller |
| `js/worker.js`, `js/pool.js`, `js/mapimage.js` | workers; the map picture |
| `js/page.js`, `index.html`, `css/realm.css` | the review page |

## History

- **Round 1 (2026-12-09, Claude)** — the generator (13 provinces + ocean, borders, ranges, passes, escarpments, water by
  style, oases, salt flats, volcanoes, named places), the LOD ground to the horizon, Water Kit near water, Tree Kit trees
  near and far, the three views, the review page, tests. Fixed after looking: alpine pits flooding into lakes, one
  province swallowing the map, sheer 400 m cliff walls and their far "picket fences", needle mountains, canal rivers,
  rivers lifted onto 500 m walls, water sheets on dry land, bad lake polygons on phones, washed-out colours.
