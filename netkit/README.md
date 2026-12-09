# Net Kit (`netkit/`) — rivers, roads, bridges, fords and gates

**Status:** new kit, 2026-11-30. The network layer works end to end: 26 seeds in a row keep every rule (below); 20 node
tests + 12 House Kit bridge tests pass. Sandbox experiment, not published.
**Play:** `http://localhost:8401/netkit/` (dev) — Map / 3D / Bridge kinds tabs; tap a crossing to read why it was chosen.
`?seed=22&size=768&towns=5&rivers=3&view=3d&dress=1`.
**Next:** owner looks at the map, the fly view and the bridge kinds and says what to change; then the coming map
generator (or World Build) calls `planNetwork` per region instead of its own road stage (section "How the map
generator uses it").
**Parked:** a water gate where a town wall meets its river (the wall now stops on the bank instead); bridges that
curve with a bending road (a deck is always straight, the road runs straight over it); towns that straddle a river
(a town keeps to one bank; its far-bank suburb would need a bridge street); roads routed through a walled town
(they go round; only roads that END there get a gate); stone-paved road ribbons that match each town's culture.

The owner (2026-11-30): *"Can we also accommodate for rivers around towns? I would like our future map generator to
include rivers that create bridges and gates automatically. We should incorporate this into one of the new prototype
pages or add another one for networks. I want to use the bridges from the House Kit, but add more varieties of similar
style."* And earlier: *"My goal is to make our reusable assets better: House Kit, tree kit, and eventually world
building, biomes, road networks, etc. … We should continue updating our old systems rather than reinventing them all
the time."*

![The map, seed 7](shots/s7-map-desktop.webp)
![The fly view](shots/s7-3d-overview.webp)
![The walled town on its river bend](shots/s7-place-town-town1.webp)
![Biome Kit dressing kept off roads, rivers and towns](shots/s7-dressed.webp)

## What it does

One call plans a whole region, pure and seeded (node, a worker or a page; same seed = the same network, byte for byte):

1. **Ground** — `makeTerrain({ seed, size })` (hills tilted toward one side so water has somewhere to go), or
   `terrainFrom({ groundAt, bounds })` for any game's own ground. A 2 m grid (walked + drawn, World Build's GRID SPLIT)
   and an 8 m grid (drainage, routing).
2. **Rivers** — World Build's drainage (`worldbuild/js/water.js`: priority flood, rain gathered, streams traced) picks
   where water runs; Net Kit smooths each line, lets it **meander** where the land is flat, makes it **wider downstream
   and wider again where a stream joins**, and keeps the surface **never rising** downstream. `carveRivers` cuts the
   bed and banks into the ground (the shore meets the water at its edge; low land beside is banked up so the water
   never spills).
3. **Places** — the walled town on flat ground by the water, **on a river bend** when there is one (the river wraps a
   side of it); a castle on higher ground; villages, hamlets, a mill on a bank, a shrine on a rise; ways out at the
   edges.
4. **Roads** — four tiers (`ROAD.tiers`): **highway** (7 m, 7%: the trade route town ↔ castle ↔ the first way out),
   **road** (5 m, 10%: the other links + one loop), **track** (3.5 m, 14%: hamlets, other ways out), **path** (2 m,
   22%: mill, shrine). Routed World Build's way: 16 move directions so a slope is climbed by slants and switchbacks,
   each water cell costs a crossing (narrow, square crossings are cheapest), an old road is cheap to share and a new
   road that joins it ends ON it (lessons rule 65), never beside a bridge.
5. **The castle** — a keep in a bailey (House Kit `castle.js`), its gate facing the road that comes in; a **moat** dug
   round the bailey, joined by a channel to the nearest river (water falls along the channel).
6. **Crossings** — every place a road line meets water becomes one, chosen by `chooseCrossing` (see the table), spanning
   bank to bank; deck ends sit on the banks or, where the water needs clearance, above them — then the road **ramps
   up** to the deck. The road runs straight over each deck.
7. **Grading** — each road's heights are pinned at every deck end and junction, smoothed, and kept under the tier's
   grade; a stretch that cannot meet both its pins at that grade becomes one even slope; a road skirting a shore stays
   over the water as a low causeway. Roads are then pressed into the ground, and the ground is kept 15 cm under every
   deck (House Kit `bridgeGroundClear`, the Oathwild #178 rule).
8. **Towns** — through the House Kit's own planner (`describeLayout`): the roads inside a place ARE its streets
   (houses line them), stopping 28 m short of the water; the walled town gets a market square at its middle and a town
   wall round its houses and road lines that **runs along the river bank** where the river wraps it (it never stands
   in the water) with **a gatehouse on every road** (roads come in straight, so each meets the wall at its own gate).
9. **Checks** (`js/checks.js`) — a readable list, `[]` when all hold (every rule also fails when broken on purpose).

| Rule | What fails it |
|---|---|
| reach | a place or way out with no road; roads in more than one piece; a road ending on a road that is gone |
| crossing | a road line meeting water anywhere off a bridge / ford span |
| deck | a deck end not at its road's height or not on its bank; a dry deck under 40 cm over the water |
| downhill | a river, stream or channel whose surface rises downstream |
| wall | a road through a town or bailey wall with no gate there |
| wet | a place, house, wall or road point (off a deck) in water |
| grade | a road steeper than 1.6 × its tier's grade (the even-slope fallback may run a little over) |

## Era road surfaces (2026-12-01, for Larkfield)

`js/surfaces.js` (pure): `SURFACES` (tarmac with a painted centre line, gravel, dirt track with a grass strip, footpath,
cobbles), `surfaceFor(tier, { inTown, era })` (highway → tarmac; road → tarmac in town, gravel outside; track → dirt;
path → footpath; `era: 'medieval'` → cobbles), `paintSurface(id, size)` (a seamless code-painted RGBA picture of one
repeat, so no road is drawn untextured — lessons rule 77), `roadRibbon(pts, width, { heightAt })` (positions + uv: u
across, v metres along / repeat) and `centreDashes(pts)`. Roads planned by `planNetwork` now carry `surface`. Test:
`tests/surfaces.test.mjs` (4).

## Bridge kinds (House Kit) and how the kit picks one

Nine new kinds in the House Kit, same painted atlas and style as its wooden and stone bridges (`housekit/js/bridges.js`
+ `bridge-data.js`, through the one call `describeBridge(b, S)`; README "Bridges" in housekit). All on the
**Bridge kinds** tab, each over the water it is for:

![Every kind](shots/kinds-overview.webp)

| Kind | When `chooseCrossing` picks it |
|---|---|
| Stepping stones | a path over a stream ≤ 6 m wide and ≤ 0.8 m deep |
| Ford | a track over water ≤ 0.75 m deep, ≤ 12 m wide, low banks (carts wade a paved bed; marker stakes) |
| Plank footbridge | a path over water too deep to step across, span ≤ 18 m (rope hand-lines, sags a little) |
| Culvert | any road or track over a stream ≤ 3.2 m wide (one low arch through a stone fill, kerbs) |
| Flat timber bridge (`flat-timber`, 2026-12-08) | a track over a short span (≤ 12 m) too deep to ford |
| Timber bridge (`wood`) | a track over a 12-30 m span too deep to ford; a path over a wide river |
| Long timber bridge (`long-trestle`, 2026-12-08) | a track, or a road near a timber town, over 30-64 m (low banks) |
| Timber trestle | a track with banks ≥ 4 m over the water; a road over a gully near a timber town |
| Covered timber bridge | a road near a timber-building town (timber village, forest hold, fishing hamlet), up to 30 m |
| Humpback arch | a road near a stone town, span ≤ 16 m, low banks |
| Flat stone bridge (`flat-stone`, 2026-12-08) | a road near a stone town, span ≤ 16 m, banks already ≥ 1.5 m over the water (no hump needed) |
| Arched stone bridge (`stone`) | a road near a stone town over 16-22 m |
| Multi-arch stone bridge (`multi-arch`, 2026-12-08) | a road near a stone town over 22-64 m (3-5 arches by span) |
| Wide road bridge (`wide-road`, 2026-12-08) | every highway up to 64 m — two carts abreast, in stone even in timber country |
| Stone viaduct | a span over 64 m (was 34 m before the wide-span kinds), or high banks over a wide gap (many arches, cutwaters on every pier) |
| Drawbridge | a castle moat (hinged by the gate, chains to its pillars; `raised: true` stands it up and shuts the way) |

![Covered timber bridge](shots/kind-05.webp) ![Viaduct](shots/kind-09.webp) ![Trestle](shots/kind-08.webp)
![Plank footbridge](shots/kind-02.webp) ![Drawbridge by the castle gate](shots/s7-bridge-drawbridge.webp)

The thresholds are data: `CROSS.span` in `js/crossings.js` (flatTimber 12, longTimber 30, multiArch 22, wideMax 64,
flatStoneRise 1.5), the deck heights over the water in `CROSS.clear` (the multi-arch and the wide road are given the end
heights the viaduct / stone bridge had, so their arches stay tall and a road that skirts a shore never ends a deck under the water).

**What changed in existing worlds (2026-12-08):** Net Kit seeds 1, 7, 22: every highway bridge (arched stone → wide road);
seed 1 also a 23 m road crossing near a market town (arched stone → multi-arch); seed 31 unchanged. The pinned-mode
fingerprints for seeds 7 and 22 were re-recorded (only the highway bridge and the road graded round it differ; the old
chooser still matched the old prints). **Planet Kit:** 48 of its 210 crossings changed (42 viaduct → long timber, 2 viaduct
→ multi-arch, 2 arched stone → multi-arch, 1 viaduct → wide road, 1 timber → long timber); none gained a network issue, one
lost one. **Fellhost:** no change on its ten test seeds (its overworld now also draws flat stone / multi-arch / wide road as
stone). **Oathwild, Deepmark, Splat Town:** untouched — they place wood / stone bridges themselves, and those two kinds did not change.

Pick any crossing on the map or in the list: the page shows the water's width and depth, how high the banks stand, the
road's tier, the nearest town's culture and the rule that chose the kind.

## API

```js
import { planNetwork, walkAt } from '<path>/netkit/js/network.js';
const net = planNetwork({ seed: 7, size: 1024, towns: 4, rivers: 2, tributaries: 3, S: hk.styles /* node reads it */, terrain: null, layouts: true });
net.T.heightAt(x, z)        // the ground (rivers carved, roads pressed); net.waterAt(x, z) → { surface, depth } | null
net.rivers / net.waters     // [{ id, kind: river|stream|moat|channel, pts, surface[], width[], depth[], mouth, joins }]
net.places / net.exits      // [{ id, kind, name, at, y, radius, culture, walled, moat, bend, river }]
net.roads                   // [{ id, tier, width, pts, y[] (graded), deckSeg[], ends: [{ place } | { road, at }] }]
net.crossings               // [{ id, road, river, kind, reasons[], spec (House Kit bridge description), deck (walked line), length, surface, … }]
net.towns                   // [{ place, desc (House Kit description), houses, world, boxes, wallParts, wallHouses, wallBoxes, walls }]
net.issues                  // [] = every rule holds
walkAt(net, x, z)           // → { y, on: deck | road | ground | water | swim }
```

Pieces, each usable alone: `terrain.js` (makeTerrain, terrainFrom), `rivers.js` (planRivers, carveRivers, riverAt,
nearestOn, RIVER), `places.js` (planPlaces, bendAround), `roads.js` (planRoads, straightEntries, ROAD),
`crossings.js` (findCrossings, chooseCrossing, resolveCrossings, CROSS, CULTURE_BUILD), `towns.js` (townStreets,
townDescription, planCastle, describeTown), `checks.js` (checkNetwork). Draw a crossing: `hk.bridge(c.spec)` or
`describeBridge(c.spec, S)` → parts on the kit's atlas.

## Pinned (planet) mode (2026-12-04, for Planet Kit)

A bigger map that already knows where its rivers, places and roads run (Planet Kit's planet pass) hands them in, and
the kit does the rest for one region: carves the rivers into the ground, routes or keeps the roads, picks and fits
every crossing (`chooseCrossing` + `describeBridge`), grades and presses the roads, checks the network.

```js
planNetwork({ terrain: terrainFrom({ groundAt, bounds, cell }), layouts: false, pinned: {
  rivers,                 // Net Kit rivers ({ id, kind, pts, surface, width, depth, s, … }): kept exactly, still carved
  places, exits,          // kept exactly (no planPlaces); either may be []
  roads,                  // optional [{ id, tier, pts, width?, ends? }]: road lines kept as given (no routing); an end
                          //   with no `ends` names the place / exit standing there
  links,                  // without roads: [{ from, to, tier }] place / exit ids routed instead of the usual links
                          //   (to: null = the nearest road)
  culture,                // building culture for crossings with no place of a culture near (e.g. 'timber-village')
} });
```

Without `pinned` nothing changes: `tests/pinned.test.mjs` compares seeds 7 and 22 (the ground and water grids, every
river, place, road, crossing and issue) with fingerprints recorded before the hook was added. The same file checks
that pinned rivers come back exactly (the caller's objects untouched), a road routed between two pinned ways out over
a pinned river gets a bridge, no road meets water without a deck, pinned road lines are kept, a culture changes the
kind, and the same input gives the same network. Planet Kit's `js/crossings.js` is the first user (one ~640 m region
per road-river crossing on the planet).

## How the map generator uses it

Per region (a map tile or a whole small map): hand it the ground (`terrainFrom({ groundAt, bounds })`) — or let it make
one — and the number of places; it returns rivers, the carved + pressed ground, roads with heights, every crossing as a
House Kit bridge spec, and the towns as House Kit descriptions. A game draws the ground from `net.T.fine` (same GRID
SPLIT), water from `net.water`, roads from `pts` + `y`, bridges and towns through the House Kit, and walks with
`walkAt` (or its own deck test from `crossing.deck`). Dressing: Biome Kit `planRegion({ biomeAt, avoid })` with avoid =
roads, decks, water and towns (the page does exactly this).

## What it reuses, what it replaces

- **Reuses** World Build's drainage (`worldbuild/js/water.js`), its grid sampler, heap and line helpers
  (`worldbuild/js/core.js`, which carry World Forge's noise and Oathwild's `smoothLine`); its routing idea (16 moves,
  junctions ON roads); the House Kit's bridges, planner (`describeLayout`), walls and castles (`castle.js`) and
  `bridgeGroundClear`; the Biome Kit's `planRegion` for dressing.
- **Replaces, for new work**: World Build's stage-5 crossing step (`worldbuild/js/roads.js`: every crossing a timber or
  stone bridge or a trail ford, picked by width alone) and World Forge's map-scale road lines for anything you walk on.
  Neither experiment is deprecated — World Build is still the 4 × 4 km Oathwild pipeline and its own roads stay — but a
  new map generator should call Net Kit for rivers, roads and crossings. `proctown/` (streets from cuts) was already
  superseded by the House Kit planner; it stays for Oathwild.
- The House Kit planner helper is adding a road hierarchy and `connectRoads` / `roadIssues` inside towns
  (`housekit/js/roads.js`, in progress 2026-11-30). Net Kit passes its town streets with `connect: false` (the network
  is already joined) and checks its own network; when that lands, town streets can use its tiers.

## Tests

- `tests/pinned.test.mjs` (node, 5): pinned mode (section above) and the "nothing changes without it" fingerprints.
- `tests/network.test.mjs` (node, 20): on seeds 1, 7, 22, 31 — the whole network keeps every rule; every road reaches
  its ends (place ends at the place, junction ends ON the other road); no road meets water without a deck; every deck
  ends on its banks at its road's height, clears the water, and a walker on it stands on the deck line; rivers only run
  downhill and never narrow downstream; no place, house or wall in water; every road through a wall has a gate; the
  moat is closed and joined; same seed = same network, another seed = another; every check fails when broken; the
  chooser reaches every kind; `terrainFrom` on a game's own ground.
- `tests/network.test.mjs` also checks the chooser by span and tier (2026-12-08): flat on short spans, the wide kinds on wide ones, viaducts only past them.
- `housekit/tests/bridges.test.mjs` (node, 19): every new kind on flat, sloped and humped spans — deck continuous and
  on the banks, the deck line IS the drawn top (no gap or seam a to b), rails / parapets / kerbs run end to end,
  colliders round drawn parts, known looks, same input = same bridge; raised drawbridge blocks the way; humpback arch
  under its hump; a cutwater on every viaduct pier; game overrides from styles.json win.
- Pictures (not a gate): `node netkit/tests/shots.mjs 7 22` (map, 3D, every crossing, every kind; desktop + phone) and
  `node netkit/tests/look.mjs 7` (each town close, biome dressing).

## Numbers (seed 7, 1 km, this PC)

Planning 1.1–2.4 s in node (terrain 0.2, rivers 0.1, places 0.2, roads 0.3, crossings 0.1, towns 0.3). 3D view about
0.9 M triangles on desktop (the 2 m ground is most of it; phones get every 2nd vertex and a 768 m region). Biome
dressing 4.5 s for 1,382 trees, 2,134 shrubs, 880 rocks, 7,756 props.

## Files

| File | What |
|---|---|
| `js/network.js` | `planNetwork` (the steps above), grading, pressing, `walkAt`, `NET` |
| `js/terrain.js` | ground grids: `makeTerrain`, `terrainFrom` |
| `js/rivers.js` | `planRivers`, `carveRivers`, `riverAt`, `nearestOn`, `RIVER` |
| `js/places.js` | `planPlaces`, `bendAround`, `PLACE` |
| `js/roads.js` | `planRoads`, `straightEntries`, `ROAD` |
| `js/crossings.js` | `findCrossings`, `chooseCrossing`, `resolveCrossings`, `CROSS`, `CULTURE_BUILD` |
| `js/towns.js` | town streets, castle + moat + channel, House Kit descriptions and layouts, walls kept off the water |
| `js/checks.js` | `checkNetwork` |
| `index.html`, `css/netkit.css`, `js/page.js`, `js/map2d.js`, `js/view3d.js`, `js/gallery.js` | the page |
| `tests/` | node tests, picture scripts |

## History

- 2026-11-30 — built: network layer, nine House Kit bridge kinds, page (map, 3D with Biome Kit dressing, bridge
  kinds), tests. Looked at the map, 3D overview, each town, every kind and every crossing of seeds 7 and 22 on desktop
  and phone; fixed from the pictures: drawbridge hinged on the castle side (was the far bank), covered-bridge boards
  read as brick (now planks), viaduct cutwater caps, river banks that dipped under the water line, the castle redrawn
  on different ground than its moat was dug for.
