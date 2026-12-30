# House Kit — modular houses, villages and bridges for any game

**Status:** **T5 (2026-12-15, tools overhaul):** Day / Dusk / Night and ground to the horizon. prototype, in the game — every Oathwild town building, bridge and farm is drawn by this kit; round 2
(2026-11-28) made it a kit any game can use: one entry point (`js/housekit.js`), a JSON description + a seed → a
village, its collision boxes and its numbers. Round 3 (2026-11-29): the landmarks are the game's real town buildings
(inn, smithy, tower, chapel, stable, water mill…), one-storey cottages / workshops / long houses, farms (fence, open
gate, track to the road, hay store), six cultures — one per Oathwild town. **Round 4 (2026-11-30):** front yards (fence,
gate, path, garden) before every home, alleys a cart wide, detached houses at the ends, signs on brackets that reach
1.15 m out in each trade's shape and paint, shop fronts (counters with goods, striped awnings), market streets and
market squares (paving, kerb, market cross / well / fountain, stall rows, shops facing in) — see "Round 4".
**Walls (2026-11-30):** town walls that hug the town instead of a circle, towers at the corners, a gatehouse on every
road, a wall walk with steps up, keeps in their own walled bailey; timber palisade, stone town wall, castle, ruin — see
"Walls, keeps and castles" and the page's **Walls & castles** tab. **Stone styles (2026-11-30):** eight stones (grey ashlar,
dark slate stone, mossy old stone, rough fieldstone, river cobble, warm sandstone, whitewashed limestone, dark basalt) for
houses, town walls and castles — see "Stone styles".
**Play:** http://192.168.1.34:8401/housekit/ (dev) · stable: http://192.168.1.34:8400/housekit/ once published.
**Oathwild (2026-11-30):** its towns are now planned by the kit — `planStreet` along its curved streets, `planMarket` for
Larkford's square, `describeCastle` for Thornwatch's wall (see "Oathwild on the kit's planner" below).
**Roads, roofs, whole towns (2026-11-30):** no stray roads (every end meets a street, a square, a bridge, a gate or the edge; T / crossing pieces, turning circles, square ways), road tiers (market strip → main → street → lane → alley), terraces with party walls and no roof clipping, `planTown` + the **City** tab (8× the Market demo), decoration slots filled from the Biome Kit, roads under every gate — see "Roads, roofs and whole towns".
**Roof styles, trades & farm (2026-11-30):** barrel tiles (new and old, slipping off the eaves), sod, lead-ridged slate; low gables / hips, flat roofs with patios, mansards, saltboxes, cross gables, corner turrets; a Southern coast culture; 38 trade and farm pieces (open forge, charcoal kiln, butcher's rack and smokehouse, tannery, saw pit, kilns, vats, troughs, pens, byre…) and 17 workyards a planner can place — see "Roof styles, trades and farm pieces" and the **Trades & farm** tab.
**Settlements (2026-12-01):** four ready-made places from a preset + a seed — **farming village** (general store, seed shop, garage / smithy, clinic, saloon and inn, town hall, market square with stalls, fuel station, feed store with a truck dock, nine homes with yards, driveways and mailboxes, roads for cars and a truck), **farmstead** (farmhouse, barn, silo, coop and hen run, tractor shed, two open fenced fields, well, woodpile, shipping crate, a gated drive), **market town** and **frontier outpost** — each with typed, named **activity anchors** (doors, work spots, stalls, benches, wells, pumps, docks, parking bays, field gates, patrols) and opening hours a game schedules its people on; checked: every anchor reachable from a road and outside buildings, vehicles fit — see "Settlement presets" and the **Settlements** tab. New pieces: silo, chicken coop, fuel pump, fuel canopy, mailbox, drive gate, shipping bin, loading dock, notice board; landmarks barn, garage, town hall. House Kit tests now run in `npm run test:unit` (~9 s).
**Frontier towns that grow (H9, 2026-12-12, Farhaul):** a near-future **frontier culture** (prefab panels on a steel frame, metal roofs, pale cyan light strips, pictogram signs; `js/frontier.js`), service buildings (workshop, garage, fuel stop, survey office, haulers' depot, clinic, armory, truck yard, refinery, exchange), towers of 6-8 storeys, water tower, masts, canopies; **growth tiers** in every settlement preset (`opens`, `paved`, `planSettlement({ tier, sites })`) and **the Landing** (`frontier-town`, tiers 1-5); **staged construction** (stakes → foundation → frame + scaffold → walls → roof by a clip height in the one material, `setStage`); Realm Kit plans a placed town at a tier — see "Frontier towns that grow" and the **Frontier** tab.
**Forts and guild towns (2026-12-28, Far Wilds C5):** `stockade-fort` and `guild-town` grow in three tiers with every hall (inn, smithy, store, combat hall, mage tower, chapel / shrine, notice board) from tier 1; training dummy, weapon rack, archery target, merchant wagon; five ring cultures (red rock, highland, salt pan, ashen, gloam) and a `culture` option for any preset — see "Far Wilds C5".
**Coast, camp & siege (2026-12-17, Wyrmroad R6b):** a harbour lighthouse, a moored ship, a marsh stilt house, tents (ridge / bell / pavilion) and a cook fire, a counterweight trebuchet, a mantlet, a stake barrier and a pile of shot — every one a reusable placed piece (`js/camp-pieces.js`), on Trades & farm → **Coast, camp & siege** (`?mode=trades&tgroup=camp`, `&tfocus=<n>` opens close on one piece) — see "Coast, camp and siege pieces".
**Late ages (2026-12-18, Crownmarch R9):** thirteen late-age buildings from a brick factory to the Rift Engine (each a building site too), fifteen weapon tops for grid towers, steel and energy wall tiers above the castle, parts that glow in their own colour, brick and block-of-flats era looks — see "Crownmarch R9" and the **Late ages** tab.
**Walls and roads on a grid (2026-12-17, Crownmarch R2):** walls, gates, watch towers and roads a player lays cell by cell — one run per straight chain of wall cells (diagonals too), posts at the corners, a one-cell gate with leaves the game swings, a tower fitted to its cell, roads paved cell by cell with no overlapping pieces (`build({ grid })`, `describeGridFort`, `gridGateLeaf`, `describeGridRoads`); a settlers' `wagon` camp piece — see "Walls and roads on a grid".
**Next:** owner look at the **Frontier** tab (the Landing tier by tier, a building by stage — H10 puts it in Farhaul); owner look at the **Settlements** tab (farming village and farmstead first: are the lots, hours and anchors what the farming game needs?); owner look at the roof styles (One house → Roof shape, Village → Southern coast) and the Trades & farm tab; owner review of the City tab and the road / roof rules on Street, Village, Market and Walls & castles; owner review of the Walls & castles tab (styles, plan view) and of round 4 on the page (Street, Village and the new Market tab) and in Oathwild;
Codex paintings from "Paintings wanted" below (net, rope, brick, dirt lane, clapboard); owner look at the **stone styles** (Stone chips on One house and Walls & castles).
**Parked:** see "Parked / not done" at the bottom.

## The rule: changes land in the kit (owner 2026-11-29)

Unless a request names something very specific to one game, every building / town / street change is made HERE as a reusable piece, with its data, a documented call and a spot on the review page. Games only pass data (a culture, a house record, a village description). Signage, fences, gates, sheds, hay stores, wells, lamps, market stalls, bridges and landmarks are all kit pieces. The one allowed exception: decoration special to a region that doesn't belong to its town's style (a cursed shrine, ruins, a battlefield); that can live in the game. If a game needs a variant, add a knob to the kit instead of forking.

## Use it in another game

Any page that has three.js in its import map (`"three"` and `"three/addons/"`, like every playground page) can build a
whole village with one call. Same description + same seed = the same place on every machine.

```js
import { createHouseKit } from '../../housekit/js/housekit.js';          // path from your game's folder

const hk = await createHouseKit({ quality: 'medium' });                   // 'low' on phones: half the decorations, 1024 px atlas
const town = hk.build({
  seed: 7, culture: 'fishing-hamlet',                                     // timber-village | stone-town | fishing-hamlet | market-town
  streets: [{ from: [-30, 0], to: [30, 0], width: 5 }],                   // houses down both sides, yards, props, lamps, the lane
  houses:  [{ at: [0, 24], facing: Math.PI, cells: [3, 2], storeys: 2, style: 'stonetimber', shop: true, trade: 'baker' }],
  props:   [{ kind: 'well', at: [8, 9] }],
  bridges: [{ a: [32, 0], b: [46, 0], y: 0.6, kind: 'stone', base: -2.5 }],
}, { groundAt: (x, z) => myTerrain.heightAt(x, z), chunk: 48 });          // both optional (flat ground, one mesh)

scene.add(town.group);                 // one mesh per chunk, ONE material (the painted atlas) for everything
for (const b of town.boxes) addCollider(b);   // { kind, id?, at:[x,z], w, d, yaw, y0, y1 } — w across, d along, turned by yaw
town.stats;                            // { houses, parts, triangles, drawCalls, boxes }
town.smoke;                            // chimney tops [[x,y,z]] for your smoke
town.bridges;                          // [{ deck: [[x,y,z]…], width, length }] — the walked deck line
town.dispose();                        // frees the geometry
```

**Walking over a bridge (2026-12-09, Deepmark D10):** every collider under a deck (abutments, piers, pile rows, bents)
carries `under: true`; `bodyMeets(box, footY)` (`js/bridges.js`) is the one rule — a box meets a body only if its top is
more than a step above the feet and its bottom under the head; on a deck the feet are at the deck line's height. A 2D
walker skips `under` boxes on deck cells and keeps them everywhere else (Deepmark `js/rules/townwalk.js`). Before, a walker
that read boxes against the ground met the flat-timber / flat-stone / long-trestle / covered abutments and the long
trestle's pile rows as walls across the deck. `tests/bridges.test.mjs` walks every kind (spans 6-60 m, three widths, built
both ways) along the centre and both lanes every 0.5 m by the height rule and the 2D rule, and proves the old rule fails.

Shortcuts: `hk.house(spec)`, `hk.street(spec)`, `hk.bridge(spec)`; `hk.names()` lists every culture, style, roof, prop,
trade and landmark name. **No three.js (a server, a bot, a test):** `describeLayout(desc, styles, { groundAt })` from
`js/layout.js` gives the same houses, parts and boxes as plain data — so the server's colliders are exactly what the
browser draws (lessons rule 22). `insideBox(box, x, z)` is a quick point test.

| Field | What |
|---|---|
| `seed`, `culture`, `quality` | the whole description; a house or street can override `culture` / `seed` |
| `streets[]` | `from`, `to`, `width` (5.5; a market street 8), `sides` ('both' / 'left' / 'right'), `yards` / `props` / `lamps` (false to leave out), `market` (shops with shop fronts, stalls down the middle), `core` (share that is terraced) — homes get front yards (round 4) |
| `markets[]` (or `squares[]`) | `at`, `size` [w, d], `yaw`, `surface` (flagstone / cobbles), `centre` (cross / well / fountain), `shops` (edges), `stalls`, `culture`, `seed` — a market square (round 4) |
| `houses[]` | `at`, `facing` (door looks along −sin, −cos), `cells` [wide, deep] in 3 m cells, `storeys`, `style`, `roof` (0-3) or `roofKind`, `plaster` (0-3), `seed`, `shop`, `trade`, `jetty`, `chimney`, `door` (cell), `kind` (a landmark: inn / tower / smithy / chapel / mill / stable / shed / haystore), `type` (one storey: cottage / workshop / longhouse), `wheelSide` (a mill: left / right), `yard` (metres of back yard) |
| `farms[]` | `at`, `size` [wide, deep], `yaw`, `fence` (wood / hedge / stone), `store` (a house spec for the barn, default `{ kind: 'haystore' }`; false = none) — see "Town buildings and farms" |
| `props[]` | `kind` (any of `hk.names().props`), `at`, `facing` |
| `fences[]` | `a`, `b`, `kind` (wood / hedge / stone) |
| `bridges[]` | `a`, `b`, `y` or `ya` / `yb` (deck height at each end), `kind` (wood / stone, or one of the nine more kinds below: covered / trestle / footbridge / stepping / ford / viaduct / humpback / drawbridge / culvert), `width`, `arch` (hump), `base` (water or ground under it), `spans` (stone arches), `rails` (false = a jetty / bare deck), `water` (the surface: stepping stones, fords), `raised` (drawbridge), `road` (false = no road is laid on from a loose end: the game has its own path there — Wyrmroad's Fenmere footbridges start on its causeway, 2026-12-17) |

**Outside the playground:** copy `housekit/` (js, data, textures) and `assets/kenney/fantasy-town/` + `assets/kenney/survival/`
(CC0; the kit finds them at `../assets/kenney/` from `housekit/`), and give the page an import map for three.js r16x.
Your own styles or a second atlas: `createHouseKit({ styles, atlas })` with your own copies of `data/styles.json` /
`data/atlas.json`.

Owner, 2026-11-26: *"Can the modular building system be created and synced to an experiment page so that we can review
and extend it there? It's a good start but could use more decorations and textures."* Textures: *"Codex painted in a
[classic MMO painted] type of style. Big wood regions, borders, panels."*

## Era pieces, cutaway and night windows (2026-12-01, for Larkfield)

Larkfield (a farming life-sim "somewhat modern but before cell phones", buildings open by cutaway in place, lit windows
at night) needed these in the kit, usable by any game:

- **Era pieces** (`js/trades.js`, colliders = drawn like every trade piece): `phone-box` (red, glazed, a sign crown with
  blank pictogram panels), `bus-stop` (timber shelter + bench + a round sign plate), `bandstand` (8.4 m octagon, 0.8 m
  stage, steps at the front), `flower-clock` (round bed, hour stones, iron hands; `look: 'planted'` fills it with
  flowers), `chalkboard` (A-frame, chalk lines, no words), `lamp-post` (cast iron, glass lantern). The cork notice board
  is the existing `notice-board`.
- **Before looks for town projects:** `fallen-trees` (three big trunks + a root plate across a road; blocks 7 m),
  `road-washout` (broken slabs, mud gully, striped barrier), `ferry-beached`, `boarded` (planks over a front; `w` = the
  front's width), `radio-mast` (`look: 'old'` rusty with a snapped top / `'new'` 18 m with aerial and lamp),
  `glasshouse-ruin`. A leaky roof is the existing `roofKind: 'barrel-worn'`. **Broken bridge:** any bridge description
  with `broken: true` (or the gap's share) draws two stubs, rubble in the water and a barrier on each open end, and
  returns `open: false`, `gap`, `decks`; the same description without `broken` is the mended bridge.
- **Cutaway + doors:** `build()` gives every building a **cut tag** and returns it on `houses[]` with `w, d, floorY,
  door, doorFacing, lights`; every vertex carries `hkCut` = (tag, flags, floor y, lights seed). `town.cutaway(tag)` (or
  `setCutaway(material, tag)`) sinks that house above floor + 1.1 m (its north wall band to 2.6 m) in the vertex shader —
  uniforms only, no rebuild, the chunk stays one mesh. Tags are unique across every `build()` / `settlement()` of one kit (they share the one material and its cutaway
  uniform); `desc.tagBase` (or `settlement(id, { tagBase })`) sets them yourself.
- **Night windows:** window glass triangles are flagged; `town.night(n, hour)` (`setNight`) lifts lit windows to the
  reserved window warm `#ffd890` × n. Each house's seed (`lightSeed(seed, id)`) gives its lights-on time (17:30-19:00),
  bedtime (21:00-00:30) and about 12 % dark houses; `lightsSchedule(seed)` / `windowsLit(seed, h)` are the same numbers in
  JS; `town.lit(tag)` keeps one house lit (someone is in). The atlas material carries `userData.kind = 'building'`.
- **Page:** Trades & farm → **Era & projects** (`?mode=trades&tgroup=era`): every piece above, both mast and clock looks,
  a broken and a mended stone bridge. **Tests:** `tests/era.test.mjs` (6: pieces listed and person-sized, barriers span a
  road, broken / mended bridge, every house vertex tagged with glass and the back wall flagged, uniforms-only material,
  the lights schedule) + `tests/trades.test.mjs` runs colliders = drawn on every new piece.

## Farm, town and project pieces (2026-12-02, Larkfield round 3)

Three new piece files, merged into `TRADE_PROPS` like the trades (so `describeProp`, `tradePropBoxes`, `hk.build({ props })`
and the review page take them; colliders = drawn is checked on every one by `tests/trades.test.mjs`). The little drawing
kit they share moved to `js/pen.js` (pen, rail / hurdle runs, barrel, log, furniture sizes). Lot and preset `props` rows
now take a 4th element — the piece's own knobs: `["shop-sign", [2.4, -0.05], 0, { "icon": "envelope" }]`.

- **`js/farm-pieces.js`** — watering (`sprinkler`, `sprinkler-ring`, `sprinkler-big`, `drip-line`), field (`cloche`, `trellis`,
  `lightning-rod`, `mushroom-log` look bare / growing / ripe, `maple-tap`), path tiles (`path-gravel`, `path-flagstone`),
  gates (`gate-rail` / `gate-picket` / `gate-wire`, look `open`), the yard (`chest`, `chopping-block`, `woodpile-shed` and
  `stone-pile` with `fill` 0..10, `packing-shed`), animals (`coop-big`, `coop-deluxe`, `rabbit-hutch`, `dog-house`,
  `bee-hive`, `feed-hopper`, `water-tank`, `manure-bin`, `incubator`, `pet-bed`), goods (`produce-crate` with goods
  empty / roots / greens / fruit / eggs / fish / flowers and `n` stacked, `milk-churn`, `egg-basket`, `grain-sack`,
  `hay-bale`, `log-bundle` green / seasoned). `WALK_ON` lists the pieces with no collider.
- **`js/town-pieces.js`** — 31 furniture pieces (desk, bookshelf (`fill` 0..1: a sparse shelf), pew, lectern, school desk, blackboard, diner booth, bar,
  round and chess tables, piano, fireplace, dart board, work bench, clinic cot, medicine cabinet, mail sorter, display
  case, baker's oven, dress form, sewing table, rod rack, radio desk, filing cabinet, chair row, stage, cream vat,
  printing press old / new, plant bench, sofa, waiting bench); era shop fronts — `shop-sign` (a hanging board with a
  pictogram on both faces: `SIGN_ICONS`, 22 of them, never letters), `awning`, `window-display` (`WINDOW_GOODS`, 13);
  town extras — `glasshouse` (1 or 2 bays), `dye-shed`, `pier` (`len`, `deck` height so a game can walk it level with
  the shore), `lookout-tower`, `timber-pile`.
  **2026-12-06 (Deepmark's Millbridge):** `cellar-door` — a fieldstone kerb round two sloping iron-banded plank doors
  rising to a stone hump, ring handles, a lantern post; −z is the side you walk up to; `look: 'open'` flings the right leaf
  back and shows the dark stair (2.8 × 3 m) — and `waystone`, a dressed standing stone with pale blue rune grooves on a
  round step (2.4 m across, 2.6 m tall). Both on Trades & farm → Town & rooms; colliders = drawn (tests/trades.test.mjs).
  **2026-12-17 (Wyrmroad's Gallows Moor; any moor or march road):** `gibbet` — a tall tarred post on a stone footing, an arm
  braced out over the road (+x) and an EMPTY iron cage on a short chain (a warning, never a body; 1.5 m footing, 4.5 m tall,
  walk under the arm); `beacon` — three tarred poles leaning together over a round stone step, an iron fire basket with
  glowing coals at the top (1.9 m across, 3.7 m tall). Both on Trades & farm → Town & rooms; colliders = drawn.
  **2026-12-06 (Deepmark D3):** `strongbox` — a heavy plank chest with a rounded lid, iron bands and corner caps, hasp and
  padlock on its front (−z), on two skids (1.2 × 0.75 m, 0.9 m tall; a hero's stash); `enchanting-table` — a
  cloth-draped table with a stone bowl and its pale glow, an open book, candles and a row of jars at the back (+z, where
  the enchanter stands; 1.6 × 0.9 m).
- **`js/project-pieces.js`** — what town projects leave and the build days: `scaffold` (`w`, `d`, `h` of what it wraps),
  `log-pile`, `road-mended`, `ferry-moored`, `halt-platform`, `square-lamps` (bare / lit; leaves the long sides' middles
  open for streets), `market-tables` (stacked / set), `kitchen-annex`, `animal-annex`, `valley-sign`, `bunting`.
- **styles.json** — fence kind `wire`; landmarks `barn-deluxe` (stone-and-timber, slate), `sawmill` (open bay + water
  wheel), `ranger-hut`; workyards `farm-coop` / `-big` / `-deluxe`, `farm-barn` / `-big` / `-deluxe`, `farm-stable`,
  `farm-silo` (the upgrade lines of a farm game's animal buildings, each a different look) and review rows `farm-yard`,
  `farm-field`, `farm-goods`.
- **Page:** Trades & farm → **Farm** (the coop / barn lines, yard, field and goods pieces), **Era & projects** (every project
  before → after, the scaffold), **Town & rooms** (`?mode=trades&tgroup=town`: every furniture piece, a sign per pictogram,
  a window per goods kind).
- **Tests:** `tests/farm.test.mjs` (6: sizes against a person, fill steps, gates open / shut, the upgrade lines, the wire
  fence); `tests/trades.test.mjs` covers every new piece (a building's own parts no longer count as standing in each other).

## Coast, camp and siege pieces (2026-12-17, Wyrmroad R6b; any game)

Wyrmroad's streets drew these in their own code (a lighthouse of three cylinders, stilt houses of boxes, a trebuchet of
six beams, cone tents). They are kit pieces now (owner 2026-11-29: town pieces go in the House Kit), in
**`js/camp-pieces.js`** (`CAMP_PIECES`), merged into `TRADE_PROPS` like the town and farm pieces — so `hk.build({ props })`,
`describeProp`, `tradePropBoxes` and the review page take them and `tests/trades.test.mjs` checks colliders = drawn on
every one. −z is the side you walk up to (a door, a tent's flap), sizes against a 1.8 m person, one atlas material.

| Piece | Knobs | What it is |
|---|---|---|
| `lighthouse` | `look` 'banded' (default) / 'plain', `h` tower (15 m) | a whitewashed stone tower tapering up from a fieldstone plinth (6.8 m), red bands, small windows up the front, a stone gallery with an iron rail, the glazed lantern room (window glass: it lights with `town.night()`) under an iron cap; ~20 m to the top |
| `ship-moored` | `len` 9–18 m (13), `look` 'furled' / 'sail' | a merchant ship riding at a quay or at anchor: a clinker hull in five strakes (two plank tones, a tarred wale), a planked deck behind a bulwark, a stern castle with a lit lantern, one mast with a crow's nest, the yard with its sail furled (or set), stays and shrouds, a bowsprit, cargo, the anchor cable. **Origin on the water line** (the hull goes 1.2 m under it): pass `y` = the water's height; bow +x |
| `stilt-house` | `deck` floor height (1.8), `bed` how far the piles go down (1.6), `w` × `d` the hut (4.4 × 3.6) | a thatched timber hut on a plank deck raised on six piles over water or mud; the deck is 1.6 m wider and 1.4 m deeper than the hut, a porch rail with nets drying, a ladder down from the front, a lit window and a lantern by the door. Origin on the water line; a game can walk the deck (Wyrmroad's Rookhaven hangs rope bridges between decks) |
| `tent` | `look` 'ridge' (default) / 'bell' / 'pavilion', `colour`, `stripe`, `banner` | a ridge tent (2.6 × 3 m, 2.1 m high, door at −z with its flap tied back, poles, guy ropes, pegs); a round bell tent 4.4 m across with a pennant; a striped square command pavilion 4.6 m a side, pyramid roof, scalloped valance, a banner pole. Colliders include the guy ropes' reach |
| `cookfire` | — | a ring of stones round crossed logs on glowing coals, an iron tripod with a pot (1.7 m) |
| `trebuchet` | `look` 'cocked' (default) / 'loosed' | a counterweight trebuchet on a wheeled base: two A-frames, the axle, the throwing arm (cocked: its long end down in a trough with the sling and a stone shot; loosed: thrown up over the front), an iron-bound counterweight box, a windlass. Throws toward +x; 10.6 × 3.6 m, 7.6 m tall |
| `mantlet` | — | a wheeled wall of planks an archer shelters behind, leaning back, a shooting slit, battens and braces behind (+z); 3 × 2.3 m; −z faces the enemy |
| `stake-barrier` | `len` 2–8 m (4) | a cheval-de-frise: a log bristling with crossed sharpened stakes, points out both ways; 1.6 m tall, 2.2 m deep |
| `shot-pile` | — | dressed stone balls stacked in a pyramid on a pallet, a crate beside it |
| `wagon` | `look` 'loaded' (default) / 'empty', `colour` (the tilt) | a settlers' wagon (2026-12-17, Crownmarch's start wagon; a caravan, a camp): a plank bed on four iron-shod wheels (big ones behind), a canvas tilt over three hoops, a barrel and a sack at the tail, a draw shaft with a cross bar at the front (−z, where the team or the people pulling it walk); 1.9 × 4.9 m with the shaft, 2.6 m tall |
| `water-wheel` | — | an overshot mill wheel's frame (2026-12-25, Cairnhollow; any mill): two fieldstone footings 1.44 m apart, an A-frame trestle on each with an iron bearing at axle height (`WHEEL.axle` 1.85 m), a plank flume on two posts coming in from −z over the wheel's top with water in it; the wheel itself hangs over +z (the water side) |
| `water-wheel-rotor` | — | the wheel alone, to turn (`WHEEL` in `js/camp-pieces.js`: radius 1.6 m, 0.8 m wide): an iron axle, a timber hub, two rims of 16 planks on 8 spokes each, 16 paddles. Build it on the frame's spot as its own group and spin it about the line y = `WHEEL.axle`, z = 0 (along x): put the group in a pivot at that height, offset by −axle, and turn the pivot's x |
| `battering-ram` | — | a battering ram under a wheeled shed (2026-12-25, Cairnhollow's sieges): four solid wheels, a timber chassis, a ridged plank roof under wet hides, the trunk hung on chains with an iron head toward −z (the gate); 2.2 × 4.8 m, 3.1 m tall |
| `ballista` | — | a ballista on a turntable (2026-12-25, Cairnhollow's defences): square base, braced post and swivel, the stock pointing −z with two bow arms, the string, a loaded bolt and a winch; 1.9 × 2.9 m, 1.5 m tall |

```js
town = hk.build({ seed: 3, culture: 'fishing-hamlet', props: [
  { kind: 'lighthouse', at: [40, -70], facing: Math.PI, y: -0.7 },                    // on a skerry in the bay
  { kind: 'ship-moored', at: [12, -30], facing: Math.PI, y: -0.7, len: 14 },           // y = the water's height
  { kind: 'stilt-house', at: [0, -8], facing: Math.PI, deck: 1.6, bed: 1.6, w: 4, d: 3.2 },
  { kind: 'tent', at: [20, 6], look: 'pavilion', colour: '#e8e0c8', stripe: '#3a6a3a' },
  { kind: 'trebuchet', at: [30, 12], facing: 0.6, look: 'loosed' },
] });
```

**Page:** Trades & farm → **Coast, camp & siege** (`?mode=trades&tgroup=camp`): both lighthouses, both ship looks, two stilt
houses (the ship and the stilt houses lifted so their hull and piles show), the three tents, the cook fire, both trebuchet
looks, mantlet, stake barrier, shot pile. **`&tfocus=<n>`** (any Trades group) opens the camera close on the n-th piece
(from 0) — a link straight to one piece. Used by Wyrmroad (Saltmere's lighthouse and ships, Rookhaven's stilt village, the
Siege of Halvenhold's camp, Millbrook's barricades use the kit's cart / crates). Shots: `prototypes/wyrmroad/tests/shots/
r3-r6b/*-housekit-camp*.png` (`node prototypes/wyrmroad/tests/r6b-shots.mjs --part housekit`).

## Interior furniture (2026-12-02, for Larkfield's cutaway interiors)

Sixteen furniture pieces in `js/trades.js` (`FURNITURE`, merged into `TRADE_PROPS`, so `describeProp`, `tradePropBoxes`,
`hk.build({ props })` and the review page take them like any trade piece; `FURNITURE_KINDS` lists them). Era: "somewhat
modern but before cell phones". Each takes its footprint from the placement — `{ kind, at, facing, size: [w along its
front, d deep], h, y }` (y = the house floor) — with a default size; local −z is its front (the side you use it from);
one collider = the footprint at the drawn height (`tests/trades.test.mjs` colliders = drawn, both turns).

| Piece | What |
|---|---|
| `bed` | timber frame on legs, headboard at the back, mattress, patchwork quilt, two pillows |
| `dresser` | chest of three drawers with knobs, runner, lamp, framed photo |
| `kitchen-stove` · `fridge` · `worktop` | enamel range with hob rings and oven door · rounded cream fridge, chrome handles · cupboards, stone top, sink and tap, bread bin, jars |
| `dining-table` | table with a checked cloth and a jug of flowers, a chair at each end (the footprint holds the chairs: table = size − 1 m) |
| `armchair` | cloth seat, back and arms, cushion, antimacassar |
| `tv-set` · `radio-set` | boxy wood-cased television with a grey screen, dials and rabbit-ear aerials on a cabinet · valve radio (grille, lit dial, knobs) on a side table |
| `shop-counter` | panelled front, polished top, till, bell, sweet jar, ledger |
| `shop-shelf` · `radio-rack` · `seed-rack` | uprights and boards filled with tins, boxes and bottles · stepped stand of radios · ledges of seed packets with crop-colour pictures, price card |
| `feed-scale` · `hay-bales` · `feed-sacks` | platform scale with dial and a sack · stacked straw bales with twine · hessian sacks on a pallet |

**Cutaway fix (same day):** an open house used to squash everything above the cut line DOWN to it, so a roof became a
flat lid at floor + 1.1 m that hid the room. Now the vertex shader still lowers what crosses the line, and a face whose
corners were ALL above it (roof, wall tops, ceiling) is dropped in the fragment shader (`vHkCutOff`; program key
`housekit-atlas-v4`). Uniforms only, as before.

## Frontier towns that grow (H9, 2026-12-12, for Farhaul)

Farhaul (a near-future frontier hauling game, `docs/haulroad.md` §4.2 and §12.1-12.2) needs towns that grow: a shopping
list fills, building sites appear on the town's planned lots, each goes up in visible stages, and a service opens. All of it
is kit work any game can use: a **frontier culture**, **growth tiers** in the settlement presets, **staged construction**,
new **service buildings**, **towers** and the **Landing** preset.

**The frontier look (`js/frontier.js`, style `prefab`, culture `frontier`).** Rugged and sleek, not military, not chrome:
a concrete slab, a graphite steel frame (columns at every 3 m cell and ring beams at every storey, standing proud of the
walls), prefab panel walls with strip windows, glazed shop fronts and curtain walls, roller doors, slit windows (the
armory), metal roofs (flat with a parapet and coping, mono-pitch, low gable), pale cyan light strips (the colour of Vehicle
Kit's frontier shells) that glow a little by day and fully at night, backlit pictogram signs (no letters: Town pieces'
`SIGN_ICONS`), roof units, solar rows, lattice masts, dishes, water tanks, beacons, balconies with glass rails on blocks
and towers. No Kenney pieces: the buildings are boxes, prisms and quads on the one atlas, so they cost one draw call per
chunk like every kit building. A plain `style: 'prefab'` house (and the `frontier` culture's street planner) is a home or a
shop; `frontier: <id>` picks a building from `styles.json frontier.buildings`:

| Id | What | Cells, storeys | Roof |
|---|---|---|---|
| `home`, `home-2` | prefab homes | 3 × 2, 1 / 2 | mono / flat + solar |
| `trading-post`, `outfitter` | shops: glazed fronts, an awning with a light strip | 4 × 2 / 3 × 2, 1 | mono |
| `landing-office` | the Landing's office, a comms mast | 2 × 2, 2 | flat |
| `workshop` | two roller-door bays | 4 × 3, 1 | low gable (sign on the gable end) |
| `mill-shed` | the sawmill yard's shed, one bay | 3 × 2, 1 | mono |
| `garage` | three roller-door bays, a repair bay in front | 4 × 3, 1 | flat |
| `fuel-stop` | the kiosk (the canopy and pumps are pieces) | 2 × 2, 1 | flat |
| `survey-office` | mast + dish on the roof | 3 × 2, 2 | flat |
| `haulers-depot` | three dock bays | 5 × 3, 1 | mono |
| `clinic` | (a teal-green plus on its sign) | 3 × 2, 2 | flat + solar |
| `armory` | concrete walls, slit windows, one roller door, a beacon | 3 × 3, 1 | flat |
| `yard-office`, `control-hut` | the truck yard's office, the refinery's control hut | 2 × 2, 1 | flat |
| `block` | a three-storey block with balconies | 4 × 2, 3 | flat |
| `tower` | 6-8 storeys (`storeys` on the lot), balconies, roof tank, mast, beacon | 3 × 3, 7 | flat |
| `exchange` | glazed ground floor under a deep portico, 3 storeys | 5 × 4, 3 | flat |

**Pieces** (`FRONTIER_PIECES`, merged into `TRADE_PROPS`: `describeProp`, `tradePropBoxes`, colliders = drawn in
`tests/trades.test.mjs`): `strip-lamp` (the frontier street lamp; the culture's `lamp` knob puts it on planned streets),
`water-tower` (16 m), `comms-mast`, `frontier-canopy` (`w`, `d`, `h`; 5.2 m clear: a truck fits under), `frontier-pump`,
`bike-rack`, `storage-tank`, `cargo-container` (`colour`), `truck-shelter` (5.4 m clear), `monument` (three steel ribs to a
beacon). The atlas grew a row (**2048 × 4096**, Low 1024 × 2048): `panel`, `metalroof`, `concrete`, `steel`, `rollerdoor`,
`solar`, `strip` — painted in code by `tools/paint-frontier.mjs` (no Codex, no fal), then `tools/build-atlas.mjs`. Looks:
`panel`, `metalroof`, `concrete`, `steel`, `rollerdoor`, `solar`, `strip`, `pane` (clear glass; lit at night like `glass`).
A **metal roof kind** (`roofKind: 'metal'`, standing seam) works on any house.

**Growth tiers (any preset).** Every row of a preset (road, pad, drive, lot, a prop's knobs, anchor, patrol, market,
workyard, farm, fence) may say `opens: n`: it is there from tier n. A road's `paved: n` paves it from tier n
(`preset.surfaces.paved`, else `.dirt`). `planSettlement(id, S, PRESETS, { tier, sites })` — `tier` defaults to the
preset's `defaultTier`, else its top tier `tiers`; `sites: true` adds the lots of tier + 1 as **building sites** and lays
tier + 1's roads ("new streets are laid as the tier starts"). The plan says `tier`, `tiers` and `sites: [{ lot, label,
house, opens }]`. A lot keeps its looks at every tier (its seed is its place in the preset). The four older presets have no
`opens`: they are exactly what they were.

**The Landing (`frontier-town`, 200 × 160 m, tiers 1-5 — design §12.2).**

| Tier | What stands up | Streets |
|---|---|---|
| 1 Landing | trading post, outfitter, landing office, 3 homes, bike rack, street lamps | the main street (10 m: two trucks pass), dirt |
| 2 Camp | workshop, sawmill yard (shed, lumber, logs, a log-truck stand), 2 homes | yard lane (turning circle) |
| 3 Settlement | garage (repair bay), fuel stop (canopy, two pump islands: truck lane + outer lane), survey office, haulers' depot (two truck dock bays), comms mast, 4 homes, night round | depot road, south road |
| 4 Town | clinic, armory, truck yard (office, truck shelter, truck stand), refinery yard (control hut, two tanks, tanker stand), water tower, three-storey block, 6 homes | west street, east street; every street paved (concrete) |
| 5 Hub | two towers (7 and 8 storeys), the exchange (plaza), the monument | — |

**Staged construction.** A building site is its finished building with stakes and a scaffold added (parts flagged
`site`), in the same chunk mesh; the stage is a per-house clip height and two switches in the ONE material — moving a stage
rebuilds nothing (`build.js` `setSite`, up to `HK_SITES` = 24 sites at once; shader `housekit-atlas-v5`).

| Stage | Drawn | Colliders |
|---|---|---|
| 0 lot | nothing | none |
| 1 stakes | corner + side stakes with orange flags, the survey line | none (stepped over) |
| 2 foundation | + the slab | the slab |
| 3 frame + scaffold | the slab, the whole steel frame (a Kenney house: its walls to 1.2 m), the scaffold (teal tarpaulin) | slab, columns, scaffold |
| 4 walls | the walls to the eaves, frame, scaffold | walls to the eaves, the frame above them, scaffold |
| 5 roof | the finished building (signs, roof, extras) | the building's own |

```js
const town = await hk.settlement('frontier-town', { seed, tier: 3, sites: true });
town.settlement.sites;                     // [{ lot: 'clinic', label: 'Clinic', house: 'clinic', opens: 4 }, …]
const boxes = town.setStage('clinic', 3);  // draw the clinic's site at "frame and scaffold" → that stage's colliders
// no three.js: siteState(house, n, S), siteParts(house, S), siteBoxes(house, n, S, houseBoxes), partShown(part, ys, house, n, S)
```

**Realm Kit.** A small realm's start slot can be the frontier town at a tier (`start: { preset: 'frontier-town', tier }`,
the review page's `?start=frontier-town&tier=3`); `towns.setTier(id, tier, { sites })` plans it again (near pieces and far
blocks), `towns.setStage(id, siteId, n)` draws a site and adds its colliders to the walker's; a growing town's gates are
its first tier's road ends. Farhaul's Landing is still a farming village until the game switches (H10).

**Checks** (`tests/frontier.test.mjs`, 8): every frontier building at 3 seeds × 3 qualities on the atlas, nothing low in
the street, colliders = drawn; a site's stages: the steps drawn are the stage's and the highest is the stage number, each
stage's colliders = what it draws (a Kenney house as a site too); the shader's site table; the pieces (a truck fits under
the canopy and the shelter); **the Landing at every tier 1-5 × seeds 1-4: every settlement check passes (anchors reachable
and outside buildings, a 2.55 m truck through every street, drive and bay), no stray road, nothing on a road, no
overlaps, the next tier's scaffolds off the roads**; each tier keeps the last and adds the design's list; paving from tier
4; older presets unchanged. Realm Kit `tests/h9.test.mjs` (2). Pictures + frame time: `node housekit/tests/h9-shots.mjs`
→ `shots/h9/` (desk + phone: the Landing at tiers 1-5 from one spot, a tier-3 town with its tier-4 sites at the frame
stage, the five stages of the survey office, the garage's frame stage with its colliders, every service building and the
towers close up, every building + piece in a grid), `node realmkit/tools/h9-shots.mjs [PHONE=1]` → `realmkit/shots/h9/`.

**Page:** **Frontier** tab (`js/page-frontier.js`, `?mode=frontier`): *Town by tier* (tier slider 1-5, the next tier's
building sites with a stage slider; `&ftier=3&fsites=1&fstage=3`, `&flot=<lot>` flies to a lot), *One building, by stage*
(every frontier building, stage slider 0-5, colliders as outlines; `&fview=building&fb=garage&fstage=3&fboxes=1`), *Every
building* (`&fview=lineup`).

**Cost and frame time** (`shots/h9/report.json`, measured on this PC — RTX 3080 Ti — not a real phone): the tier-5 Landing is 32 buildings, 5,534 parts, **146k triangles in 35 draw calls** for the whole view (the town in 48 m chunks; one material); a full turn round it on a phone-sized page (390 × 844 at 2x, Low): render call 0.1 ms median / 0.2 ms at the 95th, frames 16.9 ms median / 17.2 ms (the 60 fps cap) — desktop the same. In the Realm Kit (8 km realm, Low, phone-sized, the tier-5 Landing in view with everything else the realm draws): frames 16.5 ms median / 26.4 ms at the 95th, 163 draws. A real phone is still to be measured (H21 plans the base + town test). Sites add the scaffold: a tier-3 town with its 11 tier-4 sites is 121k triangles (57k parts drawn) against 107k for the finished tier 4.

## The hearth village: an old-world village that grows (2026-12-28, for Far Wilds F5)

`hearth-village` (data/settlements.json, 180 × 140 m, tiers 1-5, `defaultTier` 5): the farming village's streets and lots — the ones its tests already prove — dressed as an old-world village with no fuel station, garage or clinic, growing in five tiers with the same `opens` / `sites` rules as the Landing (any game: `planSettlement('hearth-village', S, PRESETS, { tier, sites: true })`, Realm Kit `towns.setTier` / `setStage`).

(2026-12-28, Far Wilds C1) Tier 5 no longer leaves the mage tower and the chapel alone on the grass behind the shops: each stands at the end of its own lane off the main street (`tower-lane` x 40, `chapel-lane` x -41.5, 5 m wide, `opens: 5`), with a house beside it (`home-10`, `home-11`, built with them) and lamps down the lanes; `tests/frontier.test.mjs` checks the tier adds all four and nothing stands on a road.

| Tier | What stands up |
|---|---|
| 1 Hamlet | town hall (notice board, bench), the inn (porch, hitching rail), provisioner, seed shop, smithy (anvil, quench trough on a flagstone yard), three homes, the square with its well |
| 2 Village | apothecary (plaster, the alchemist's sign), two homes |
| 3 Craft village | tannery (hide racks, gravel yard), carpenter's workshop (timber pile, work bench, a gravel timber yard where the forecourt was), the orchard lane, two homes |
| 4 Market village | stable (east of the farm road), two homes, market tables and bunting on the square |
| 5 Town | the tower and the chapel north of the main street (flagstone steps), lamps round the square |

Checks: `tests/frontier.test.mjs` (every tier × 3 seeds: every settlement check, nothing on a road, no overlaps, the next tier's scaffolds clear, each tier keeps the last and adds its list; the hamlet has a notice board, an anvil and an inn), `tests/settlement.test.mjs` (seeds 1-3). Far Wilds' Hearthstead grows through it; the Deepwood villages stand at tier 3.

## Far Wilds C5: forts and guild towns that grow, ring cultures (2026-12-28)

Far Wilds needs towns in its outer rings that already hold every hall a hero uses (inn, smith, store, a combat trainer, a
mage trainer, a faith hall, a notice board) at their first tier, and that look like the land they stand in. All kit work,
any game can use it: two growing presets, four new pieces, three hall signs, five cultures and a `culture` option.

**`stockade-fort`** (180 × 120 m, R ≈ 108, `forest-hold`, tiers 1-3, `defaultTier` 3): a 6 m trail through a timber
palisade (`walls: [{ style: 'palisade' }]`: the wall hugs what stands, a gate on the trail each way; a `signpost` on the
trail outside each gate at every tier), a parade square (24 × 16 m, cobbles, a well, two stalls) with the notice board
on its north edge. **`guild-town`** (180 × 140 m, R ≈ 114, `market-town`, tiers 1-3, `defaultTier` 3): a 9 m main street
both ways, a 30 × 22 m flagstone square (a fountain, six stalls) with the town hall behind it, every hall an explicit lot
(no street-planner houses), the south street from tier 2.

| Tier | `stockade-fort` lots | `guild-town` lots |
|---|---|---|
| 1 | `store` (General store, grocer, shop front), `inn`, `smithy` (anvil + quench trough beside it), `combat-hall` (drill yard), `mage-tower`, `chapel` (label "Shrine"), `watch-tower`, `barracks`; lanterns on the trail | `town-hall` (notice board, bench), `inn`, `store` (grocer, shop front, bench), `smithy` (anvil + quench trough), `combat-hall`, `mage-tower`, `chapel` ("Chapel"), `home-1`…`home-4`; lanterns |
| 2 | `stable`, `armourer` (shop front), `home-1`, `home-2`; more lanterns | the south street; `stable`, `alchemist`, `armourer` (shop fronts), `bakery`, `home-5`…`home-7`; two stalls by the town hall; lanterns down the street |
| 3 | `watch-tower-2`, `home-3`, `home-4`; two more stalls and bunting on the square | `market-hall`, `bathhouse`, `home-8`…`home-10`; bunting and square lamps |

Lot kinds a game can find its trainers by: `inn` = landmark `inn` (role `inn`), `smithy` = `smithy` (role `trade`),
`store` = trade `grocer` (role `shop`), `combat-hall` = `drillyard` (label "Combat hall", sign `weaponsmaster`, two
`training-dummy`, a `weapon-rack` and an `archery-target` on a gravel yard in front), `mage-tower` = `tower` (label "Mage
tower", sign `arcanist`), `chapel` = `chapel` (sign `shrine`), `town-hall` = `townhall`. Every lot's door looks onto the
road or the square (tested). Anchors (`lot.slug`):

| | `stockade-fort` | `guild-town` |
|---|---|---|
| doors | `inn.inn-door`, `smithy.smithy-door`, `store.general-store-door`, `combat-hall.combat-hall-door`, `mage-tower.mage-tower-door`, `chapel.shrine-door` | the same, `chapel.chapel-door`, `town-hall.town-hall-door` |
| work spots | `smithy.anvil` (work), `combat-hall.training-ground` (work), `mage-tower.tower-step` (work), `chapel.shrine-steps` (sit), `inn.inn-porch` (chat), `store.store-porch` (work) | the same, `chapel.chapel-steps`, `store.store-porch-bench`, `town-hall.hall-bench` |
| notice | `fort-notice-board` | `town-hall.town-notice-board` |
| square | `parade-square-stall-1/2`, `parade-square-well`, `parade-ground` (chat), tier 3 `square-stall-west-1/2`; `gate-1-watch`, `gate-2-watch`, `wall-walk`, `trail-patrol` | `town-square-stall-1`…`6`, `town-square-fountain`, `by-the-fountain`, tier 2 `hall-stall-west/east`; `watch-round` |

**New pieces** (`js/fort-pieces.js`, merged into `TRADE_PROPS`, so `hk.names().props`, `describeProp`, `tradePropBoxes`
and the colliders = drawn test take them): `training-dummy` (straw on a post with a crossbar, sack head, crossed plank
feet; 1.3 × 0.95 m, 1.9 m), `weapon-rack` (two uprights, pegs, two swords, a spear, an axe, a mace; 2.0 × 0.7 m),
`archery-target` (a ringed straw butt on a three-legged stand, two arrows; 1.4 × 1.2 m, 1.8 m), `merchant-wagon` (a
covered trader's wagon: four iron-shod wheels, canvas hood over hoops, crates, sacks and a barrel, a lantern on a hook
pole, a counter folded down on its −z side with goods; 5.0 m long with the shaft at −x, 2.2 m wide (2.5 m with the
counter down), 2.7 m tall; knob `colour` = the canvas). One piece on its own, as a three.js group, and its colliders:

```js
const w = hk.build({ props: [{ kind: 'merchant-wagon', at: [0, 0], facing: 0, colour: '#3f6f9a' }] });
scene.add(w.group); w.boxes;   // [{ kind: 'merchant-wagon', at, w, d, yaw, y0, y1 }] — the body (wheels, hood, counter) + the shaft
// no three.js: tradePropBoxes({ kind: 'merchant-wagon', at: [x, z], facing }, groundY) (js/trades.js), describeProp(p, S) for the parts
```
Facing as everywhere: the counter side (−z) looks along (−sin f, −cos f), and the wagon lies along its own x — `facing: 0`
on an east–west road parks it along the road with the counter to the north verge. On the review page: Trades & farm →
Coast, camp & siege (the last five; not yet looked at in a browser).

**Hall signs** (`styles.json trades`, `random: false`: only a house that names one gets it): `weaponsmaster` (the sword
on a shield board, goods shields), `arcanist` (the flame on a deep blue round board), `shrine` (the flame on a gold arch
board). The sign sheets have no crossed swords, star, orb or sun painted: these use the painted sword and flame (new
emblems would be new art — "Paintings wanted").

**Ring cultures** (`styles.json cultures`, existing looks, stones, roofs, plasters only; `tests/fort-town.test.mjs` checks
every key they name exists):

| Id | Look |
|---|---|
| `redrock` | canyon country: ochre / terracotta plaster over warm sandstone, flat and shallow clay roofs with barrel tiles, sun-faded shutters, few flowers; drill yard and market hall in stone |
| `highland` | cold uplands: grey granite, stone-footed dark-timber lodges, steep slate (some lead-ridged), stout chimneys, woodpiles |
| `saltpan` | salt flats: white plaster over pale limestone, flat roofs, weathered blue shutters, almost no plants; drill yard and market hall in stone |
| `ashen` | volcanic: dark basalt block, soot-grey infill, dark wood, slate and lead-ridged slate, ox-red shutters, no flowers |
| `gloam` | a haunted wood: dark stained wood, grey-violet plaster, mossy stone, shingles, ivy, a lantern at nearly every door; drill yard in wood |

**The `culture` option.** `planSettlement(id, S, PRESETS, { seed, tier, sites, culture })` (and `hk.settlement(id, {
culture })`): the culture replaces the preset's for that plan — streets, markets, workyards, every house's roofs,
plasters, shutters, decorations and stone. A plan **restyles its lots** when `culture` is given, or when the preset says
`cultureStyles: true` (both new presets): a lot whose building names no `style`, `kind` or `frontier` picks its style from
the culture's `styles` weights (seeded by the lot's own seed, so a tier never changes another lot's looks); a landmark
keeps its own style unless the culture's new `landmarkStyles: { kind: style }` names one; the five ring cultures put the inn in their own walls (redrock and saltpan plaster, highland, ashen and gloam stone-and-timber in their own colours; ashen's drill yard in stone — the Far Wilds C5 lead's look pass: a black-ash fort had the stock timber-and-white inn); a lot with its own `style`
keeps it. Lots, roads and anchors are the same with any culture (tested). With no `culture` option the older presets (no
`cultureStyles`) plan byte for byte as before — the test plans every one of them with commit e83214154's code and data
and with today's.

Checks: `tests/fort-town.test.mjs` (5, ~12 s): both presets at every tier 1-3 × seeds 1-4 pass every settlement check
(anchors reachable and outside buildings, a cart down every road and drive, patrols), no stray road, nothing on a road, no
two buildings overlapping, no piece standing in a building or the wall, the next tier's scaffolds off roads and buildings,
each tier keeps the last and adds its list; tier 1's halls, door anchors, notice board, anvil, training pieces and hall
signs; doors onto a road or the square; the fort's signposts outside its gates at every tier; the five cultures plan both
presets and the hearth village with every check passing (one seed each in the test; every seed and tier passed by hand
on 2026-12-28); the culture option; the older presets unchanged. `tests/trades.test.mjs`: the four pieces (sizes, the
counter side, the colour knob; colliders = drawn with the rest). `tests/settlement.test.mjs` lists both presets.

## Settlement presets (2026-12-01)

Codex backlog: *"House Kit settlement presets: add reusable market-town and frontier-outpost data with activity anchors
for stalls, workyards, stables, and patrols."* Plus, for the owner's next game (a top-down pixel-art farming game, a big
world, townsfolk with daily schedules, cars / jeeps / trucks): a **farming village** and a **farmstead**.

```js
// three.js page
const town = await hk.settlement('farming-village', { seed: 3, groundAt });   // build() + settlement
scene.add(town.group); town.boxes; town.settlement.anchors; town.settlement.lots;
// no three.js (a server, a 2D game, a test)
import { planSettlement, checkSettlement, isOpen } from '<path>/housekit/js/settlement.js';
const P = planSettlement('farmstead', STYLES, PRESETS, { seed: 3 });   // STYLES = data/styles.json, PRESETS = data/settlements.json
checkSettlement(P, STYLES).issues;    // [] = every anchor reachable, nothing in a building, vehicles fit
isOpen(P.lots.find(l => l.id === 'saloon').hours, 23.5, 'fri');   // true (11:00–01:00)
```

**What a plan holds** (`js/settlement.js`):

| Field | What |
|---|---|
| `desc` | an `hk.build()` description: roads (tiered, joined by the road rule), **drives** and **pads** (new `describeLayout` fields: gravel / concrete / flagstone / earth strips and rectangles nothing is built on; 2026-12-09: also `pebble` (grey river gravel), `dirt` and `peat` (packed earth, light and dark) for country roads that should not read as warm cobbles from above, or any `[atlas look, tint]` pair — `layout.js PAVING` / `pavingOf`; a castle spec's `track: [look, tint]` lays its approach the same way), houses, workyards, fields (`farms`), props, fences, walls |
| `layout` | `describeLayout(desc)` + walls: houses, parts, **boxes** (colliders), roads — what the 3D page draws; a 2D game reads footprints from `boxes` (kind `house…`) and roads from `layout.roads.streets` |
| `lots` | `{ id, label, role (shop / service / inn / civic / trade / farm / home), house, at, facing, hours, staff, anchors: [ids] }` — plus one per street-planned house (`auto`) |
| `anchors` | `{ id, type, name, lot?, at:[x,z], facing, hours?, vehicle?, plot?, route?, elevated? }` — `facing` like a house's (looks along −sin, −cos); `id` = `lot.slug` (`general-store.store-porch`) |
| `patrols` | `{ id, name, pts, hours, elevated? }` (the wall walk of a walled place is one, elevated) |
| `vehicles` | `sizes` ([long, wide]: car 4.4 × 1.85, jeep 4.2 × 1.95, pickup 5.4 × 2.05, tractor 4.0 × 2.3, truck 8.5 × 2.55, cart 3.4 × 1.7) and `ways` (each road / drive with the biggest vehicle it must take, `twoWay` when two fit side by side) |

**Anchor types** (`settlements.json anchorTypes`): `door` (the way in — a game's interior starts here), `home` (a
resident's door), `work` (a worker outdoors: porch, anvil, pump, dock, garden, woodpile), `stall` (behind a market
stall), `deliver` (a truck / cart stop), `parking`, `fuel`, `sit`, `chat`, `water`, `animals`, `field` (a field's
gate + its open `plot`), `ship` (the shipping crate), `mail`, `notice`, `stable`, `watch`, `patrol`. Doors come
from every building's real door; stalls from the market's stall list; work spots beside every worked piece of a workyard
(anvil, saw pit, trough, hay rack…), placed on the first free side; field gates from `planFarm`; watch posts inside every
wall gate. Hours: `{ open, close, days }` (0-24, close < open = past midnight, days mon…sun, none = every day).

**The presets** (`data/settlements.json` — a fixed map in metres, x east, z south; the seed picks the looks, and the
street planner's houses in the market town):

| Preset | Size | What is in it |
|---|---|---|
| `farming-village` | 180 × 140 m | 9 m main street (two trucks pass), 7.5 m farm road, 6 m side lane with a turning circle; market square (6 stalls, well, Sat–Sun 7-13); town hall with notice board and bench; general store, seed shop, clinic, saloon and inn (11:00–01:00, hitching rail); fuel station (canopy 4.6 m up, two pump islands, three truck lanes); garage and smithy (anvil, quench trough, repair bay); feed store with a loading dock and a truck bay; nine homes (front yard fence with a gap, path, garden, mailbox, driveway, parking bay); lamps, planters; the sheriff's round |
| `farmstead` | 120 × 117 m | county road, a 4.4 m drive through a stone-pillared gate and the gravel farmyard to a turning circle; farmhouse facing the drive (porch bench, woodpile, kitchen garden, parking); barn (open bay, hay); silo (chute); tractor shed; chicken coop + hen run; water trough; well; haycart; shipping crate; mailbox; two 26 × 20 m fenced fields left open (gate on the track side, a scarecrow); evening rounds |
| `market-town` | 180 × 140 m | market strip + square (8 stalls, market cross, Tue / Fri / Sat), main street both ways, two side streets — houses from the kit's street planner; forge, carpenter's yard, stable yard; day and night watch |
| `frontier-outpost` | 160 × 120 m | a trail through a timber palisade (a gate each way, watch posts), watch tower, barracks, captain's house, trading yard (2 stalls, well), stable yard, forge; trail patrol, inner round, the wall walk |
| `frontier-town` | 200 × 160 m | H9: the Landing — a near-future frontier town that grows in five tiers (see "Frontier towns that grow") |
| `stockade-fort` | 180 × 120 m | C5 (Far Wilds): a palisade fort on a trail, three tiers, every hall from tier 1 (see "Far Wilds C5") |
| `guild-town` | 180 × 140 m | C5 (Far Wilds): a market town with every hall as its own lot, three tiers (see "Far Wilds C5") |
| `frontier-camp` | 144 × 104 m | H10: a small near-future camp far out (Farhaul's outer-ring outpost), frontier culture, three tiers: 1 trading post, outfitter, camp office (notice board), two homes, a dirt main street; 2 workshop, fuel stop (canopy, two pumps), a home; 3 survey office, armory, haulers' depot on a new depot lane, a comms mast. `defaultTier` 3 = the whole camp |

**H10 (2026-12-12, Farhaul): the farming village grows too.** `farming-village` has `tiers: 3`, `defaultTier: 3`: with no
tier it is exactly the village it always was (a test plans every older preset against the last commit's file); at tier 1
the general store, seed shop, town hall, fuel station, saloon and three homes stand; the feed store, clinic and two homes
open at tier 2; the garage, the orchard lane and its four homes at tier 3. `tests/frontier.test.mjs`: the village and the
camp at every tier × seeds 1-3 pass every settlement check, their next tier's scaffolds keep off roads and buildings, each
tier keeps the last one's buildings.

Your own preset: the same shape as one of these (roads, pads, drives, lots with `recipe: 'home'`, workyards, farms,
props, anchors, patrols, walls) — pass the object instead of an id. Lot anchors and props are in the lot's **front frame**:
`[x along the building's front from its middle, z metres from the front wall (negative = out toward the road)]`.

**New pieces** (`js/trades.js`, colliders = drawn, `tests/trades.test.mjs`): `silo` (5 m drum, 9.6 m to the vent, hoops,
ladder, chute), `chicken-coop` (walk-in plank coop on legs, nest box, ramp), `fuel-pump` (island, two pumps, bollards),
`fuel-canopy` (12 × 8 m roof 4.6 m up, only the posts block), `mailbox`, `drive-gate` (stone pillars, 4.8 m clear,
leaves swung in), `shipping-bin`, `loading-dock` (truck-bed height, steps), `notice-board`. **Landmarks:** `barn`
(4 × 3 cells, two storeys, open hay bay, gable to the yard), `garage` (vehicle shed / mechanic, open two-cell bay — no
rail, so a vehicle can drive in; `tests/layout.test.mjs` now accepts walk-in bays), `townhall` (stone, bell cote,
balcony). **Trades** (sign + goods on the shop front): `grocer` (General store), `seeds`, `feed`, `clinic`,
`mechanic` — `random: false`, so a house only gets one by name (Oathwild's Larkford keeps its trades).

**Checks** (`checkSettlement`, `tests/settlement.test.mjs`, every preset × 2-3 seeds, ~2 s): a 0.5 m walk grid with
every collider grown by a person's 0.3 m, flooded from the road centre lines — every anchor reached, none inside a building
or a collider; patrol lines walkable; every road / drive with a vehicle wide enough (two lanes + 1 m on a two-way road)
and that vehicle's footprint swept along it (in each lane) hits nothing; every parking / fuel / deliver bay holds its
vehicle clear of colliders, on paving. Also: no house or yard piece on a road, no two buildings overlapping, the fields
left empty, the owner's lists present, same seed = same place, and the checks themselves catch a crate on the main
street, an anchor in a house, one fenced in and a drive too narrow for its truck.

**Review page:** **Settlements** tab (`js/page-settle.js`, `?mode=settle&preset=farmstead&sseed=2&lot=barn`): pick a
preset and seed; pins by anchor type (three draw calls), patrol lines, vehicle outlines on their bays, the checks, a
legend with counts, the lots with role, hours and staff — tap one to fly to it and label its anchors. Pictures:
`node housekit/tests/settle-shots.mjs` → `test-results/housekit/settle-*.png`.

### Any town, not just the presets: `settlementFromBuild` (2026-12-04, K5 Schedule Kit)

```js
import { settlementFromBuild } from '<path>/housekit/js/settlement.js';
const P = settlementFromBuild(desc, hk.build(desc), PRESETS, { id: 'splat', label: 'Splat Town', bounds, patrols });   // or describeLayout(desc, S)
```
Lots + anchors (the same shape as `planSettlement`) for a town that is not a preset — Splat Town, a game's own streets,
Oathwild's towns (its house records work too: `door` as `[x, z]` or `{ at }`, `shop` a trade or `true`, `name`). Every
building's door with a role, label, hours and staff from `settlements.json fromBuild` (landmark kind → inn / smithy /
chapel / stable / tower / mill / town hall / garage / barn; a trade → a shop; else a home; sheds and hay stores are nobody's);
the market squares' stalls and well / fountain; props people use (a trader behind a stall, in front of a bench, round a well
or fountain, a notice board, a mailbox), each spot clear of every box and round collider (`built.circles`). `hk.build()`'s
`houses` now also carry `kind`. Who goes where hour by hour: the **Schedule Kit** (`schedulekit/README.md`,
`shared/schedule.js`) — it reads a plan from either function.

## Roof styles, trades and farm pieces (2026-11-30)

Owner, 2026-11-30: *"For houses, can we add a few more roof styles? What about some cylindrical tile styles like from
Jurassic Park when he's hanging from tiles and they're falling off. Or roofs with shallower slopes, or flat roofs with a
patio on top. Just more variety especially when viewed from above. Let us add more industry and profession shops.
Blacksmith forge, charcoal hut, butcher stuff, farm stuff, things for the new farm models like troughs. Mostly for the
house kit."*

A roof is now two choices: what it is **made of** (`roofs`, the roof kind — `roofKind` on a house) and its **shape**
(`roofShapes`, new — `roofShape` on a house). `js/roofs.js` (pure) draws the shapes and lays the modelled tiles.

**Roof kinds (new):**

| Id | What |
|---|---|
| `barrel` | curved half-round terracotta tiles in rows down every slope — real modelled half-rounds (closed prisms, their flat side sunk in the slab) over a new Codex painting of barrel tiles; low pitch (0.4-0.55) |
| `barrel-worn` | the same, old: the last three tiles at the eave of every row are single tiles, some **missing** (the bare channel shows) and some **slipped** down over the eave, more of them nearer the eave — the "hanging from the falling tiles" roof |
| `sod` | a turf roof (new Codex painting) with grass tufts and a few flowers on it, a thick turf ridge, plank edges |
| `leadslate` | slate with a lead-capped ridge and lead hips (new Codex lead painting) |

**Roof shapes:**

| Id | What | Terrace house (party walls) |
|---|---|---|
| `classic` | the style's own gable / hip / pyramid (what every house had) | — |
| `shallow` | a low gable (pitch 0.32-0.46) with wide eaves (0.78 m) | yes |
| `shallow-hip` | a low hipped roof, wide eaves | becomes `shallow` |
| `flat` | a paved deck with a parapet (cap, rain spouts) and a **patio**: a stair house (the hatch up), a pergola with a vine or a striped awning over a table and chairs, planters along the front, clay pots in the corners, a washing line — all placed clear of the chimney and of each other | yes (one parapet on the shared wall) |
| `mansard` | steep lower slopes all round with dormer windows, a lead kerb at the break, a low hipped top | classic |
| `saltbox` | the ridge a third of the way back, a short steep front and a long low back slope | yes |
| `cross` | a gabled wing over the door crossing the main roof (a T / cross from above), a window in its gable | yes |
| `turret` | a round corner turret on a corbel (from the first floor, or above head height on a one-storey house) with a cone roof and finial | yes (on the open side) |

**Who gets what:** a house's own `roofShape` → its landmark's / type's → its culture's `roofShapes` weights (picked from
the house's own seed, so nothing else reshuffles) → classic. **New culture `southern-coast`** (whitewashed plaster and
pale limestone, blue / green shutters, flowers): barrel and old barrel tiles, flat patio roofs 3, low gables 3, low hips 2,
classic 1, a turret now and then. The others got a little variety: timber village (cross gables, saltboxes, sod on
cabins), stone town (mansards, turrets, cross gables, lead-ridged slate), fishing hamlet (saltboxes, low gables), market
town (cross gables, mansards, a few flat roofs and turrets), forest hold (sod roofs, saltboxes, low gables). **Vale town
(Oathwild's Larkford) is unchanged.** Once published, Oathwild's other towns (they pass these cultures) show the new
shapes and roofs.

**Trades & farm (`js/trades.js`, `styles.json industry`):** 38 new pieces drawn from the kit's own shapes on the one
atlas, each with colliders laid from the same numbers that draw it:

- **Blacksmith:** `forge-hearth` (an open forge: stone hearth with glowing coals, hood, tall chimney with a glowing mouth,
  leather bellows, a lean-to shingle roof on posts you walk in under), `anvil` (on its stump, a hammer), `quench-trough`,
  `tool-rack`, `coal-heap`.
- **Charcoal burner:** `charcoal-hut` (a turf-covered cone of poles), `charcoal-kiln` (the earth mound over the stack,
  vents, a smoke hole — tag `kiln smoke`), `log-stack`.
- **Butcher:** `meat-rack` (hooks, sides of meat), `chop-block` (a cleaver bitten in), `smokehouse`.
- **Tanner:** `hide-rack` (hides on frames, new hide painting), `tan-vats`. **Carpenter:** `sawpit`, `lumber-stack`
  (with a sawhorse). **Cooper:** `barrel-stack`. **Potter:** `pottery-kiln` (bottle kiln, fire mouth), `potters-wheel`,
  `pot-shelf`. **Weaver / dyer:** `dye-vats`, `cloth-lines`. **Baker:** `bread-oven`. **Brewer:** `mash-tun`, `brew-barrels`.
- **Farm** (sized for the Fauna Kit animals — cow / ox / horse ~2.3-2.4 m, pig 1.4, sheep / goat 1.2): `trough-water` and
  `trough-feed` (2.2 m), `pigsty` (stone shelter, a 5 × 4 m railed pen of mud, trough), `sheepfold` (7 × 6 m of woven
  hurdles, the gate hurdle swung open), `hen-run` (hen house on legs with a ramp, a wire run), `hay-rack`, `dung-heap`,
  `well-sweep` (well with bucket and a sweep pole), `haycart`, `plough`, `scarecrow`, `beehives` (straw skeps),
  `veg-plot` (raised bed), `hurdle-stack`.

**Trade buildings (new landmarks):** `butcher` (open counter bay with the meat rack and chopping block), `tannery`,
`carpenter` (gable to the street, bench + lumber in the bay), `cooper`, `pottery` (potter's wheel in the bay), `weaver`,
`bakery`, `brewery` (4 × 3, wide doors), `byre` (cattle byre: three open bays with stall partitions and hay); the
**stable** now has stall partitions too. What stands in a bay is data (`bayKit: [kind, share across, share deep, yaw]`).
**New trades and signs:** butcher (cleaver), tanner (hide), carpenter (saw), cooper (barrel), potter (jug), weaver and
dyer (spool), brewer (barley sheaf), charcoal burner (flame) — a second Codex sign sheet (`signs2`,
`signCells.more`); the old eight are untouched.

**Workyards — how a planner places trades.** `styles.json industry` lists 17 plots (10 trades: forge, charcoal, butcher,
tannery, carpenter, cooper, potter, weaver, baker, brewer; 7 farm: pigsty, sheepfold, byre, stableyard, henyard, garden,
farmyard): each a `size` [w, d], its `group` ('trade' / 'farm'), `trade`, an optional building (`building` + `buildingAt`)
and its yard pieces. The front of a plot (local −z) meets the road; facing as a house's.

```js
hk.names().workyards;     // [{ id, label, group, trade, size: [w, d], building, props }] — the planner's list
const town = hk.build({ ..., workyards: [{ kind: 'forge', at: [x, z], facing }] });   // or hk.workyard(spec)
town.workyards;           // [{ id, label, trade, at, facing, size }] — where the smith works
// no three.js: import { industryList, planWorkyard, tradePropBoxes } from 'housekit/js/trades.js'
//   planWorkyard(spec, S) → { houses: [house specs], props: [{ kind, at, facing }], box (the plot), info }
//   describeLayout({ workyards }) plans them before the streets: the plot is kept clear of street plots
```

The town planner (another helper's `layout.js` / `town.js`) can place them as plots off a street (trades) or beside a
farm's field (farm); the kit already keeps street plots off a workyard. Colliders: `describeLayout` gives each piece its
own boxes (a pen is its rails — the animals' space inside stays open; the forge is its posts, hearth and bellows — you walk
in under the roof).

**Textures (Codex, same "classic fantasy MMO" line):** `barrel`, `sod`, `signs2` (8 trade emblems), and quarter squares
`lead`, `hide`, `mud`, `charcoal` (`node housekit/tools/codex-textures.mjs barrel lead hide`, … three batches at once;
prompts / logs in `ref/<id>/`). The atlas grew one row: **2048 × 3584** (`atlas.webp` 1.2 MB, ~40 MB on the graphics card
with mipmaps) and **1024 × 1792** for Low (404 KB). Every old square kept its place.

**Page:** One house has a **Roof shape** row under Roof (the Roof row lists the new kinds), the Building chips list the new
trade buildings and the byre; a new **Trades & farm** tab shows every workyard on one field, labelled (All / Trades /
Farm, seed) — `?mode=trades&tgroup=farm`; `?mode=one&roofshape=flat`. The Village tab with **Southern coast** shows the
new roofs from above.

**Tests:** `tests/roofs.test.mjs` (7): every roof part of every shape × kind × size (and terrace houses) is a closed solid
(welded, no open edge); from above the roof covers the whole house; from inside the roof space every look outward hits
the roof or a gable (no open gable or eave); terrace houses keep everything inside their party walls; barrel rows on every
slope, loose tiles only near eaves; the patio stays on the deck inside the parapet; culture picks (vale town unchanged).
`tests/trades.test.mjs` (5): every piece drawn and listed; **colliders = drawn** (every solid part's real triangles inside
its colliders, every collider on something drawn and no taller); every workyard stays on its plot with nothing standing in
anything else, both turns; trade buildings show their sign from the right sheet and keep their bay pieces inside one
footprint collider; the sign sheet is on the atlas. `tests/describe.test.mjs` moves every new knob (roofs, roofShapes,
cultures' roofShapes, landmarks, trades, industry). Pictures: `node housekit/tests/roofs-shots.mjs` → `shots/roofs-*.png`,
`shots/trades-*.png` (GPU Chromium, desktop + phone).

**Cost** (a 3 × 2 two-storey plaster house's roof and dressings, without the wall pieces): clay 846 triangles (Low 640);
barrel 2,382 (Low 1,168: wider rows); old barrel 5,950 (the single eave tiles; Low 1,144 — no loose tiles); sod 3,102
(tufts; Low 1,488); flat with patio 1,578; mansard 946; turret 1,182. A southern-coast Village tab ≈ 156k triangles
(Medium), one draw call per chunk as always.

## Roads, roofs and whole towns (2026-11-30)

Owner, 2026-11-30, on a picture of the Market tab: *"For house kit we should find a way to solve the stray roads problem.
No stray roads. There should be a connection made. Also there is potential clipping between houses, especially the
corners of the roofs, in this photo."* And the same day: *"Roads should have road hierarchy. Our town planning system
should plan a downtown/market strip (in most cases) and branch of smaller roads and even smaller alleyways, depending on
density. Our city generator should be able to build much larger scale cities like 8x bigger than the Market demo, is
that feasible? We should incorporate places where decoration can be placed, and tie that into our new biome/tree kit
system so they can automatically fit the biome. I think in the Market demo there are a lot of stalls … for a general city
that is too many stalls."* On Walls & castles: *"The dirt road does not actually connect under the gate. On the inside
wall, it also does not pass the inside gate. It also does not connect to the tower in the gate. This city also has a
stray road … more spacing around the buildings and walls. There are some parts where the road touches the walls."*

**The road rule (`js/roads.js`, `styles.json roads`).** `describeLayout` now lays the roads FIRST (`connectRoads`) and
plans houses, yards and props after, off every lane, junction and connector. Every street end must:
- meet another street — a **T or crossing piece**: the lower street's lane stops at the other's edge, a paved patch fills
  the angle, two small fillets round the corners (no gap, no slab over another; an end that overshoots a crossing by a
  short stub is trimmed back to a T); where two streets both end at a corner, the higher one runs on past the corner;
- or end in a **market square / square** (every square gets a paved connector from its open edge to the nearest street),
  a **bridge** end (a loose bridge end gets a road on), a **gate**, or a game's **stop** (`stops`: a mill, a cabin door);
  a street end that meets a bridge is **moved onto the deck's end** when it comes in along the deck (≤ 30°; the join says
  `snapped: <m>`), so the road leads straight onto the bridge — Deepmark #285, 2026-12-08: an end 1.5 m short left grass
  between road and deck. A **drive** the description lays up to a bridge end counts as that end's road (no lane is laid
  over it), and a loose end's road on never turns back across its own deck (tests: `roads-roofs.test.mjs`);
- or **run on to the plot's edge** as an exit road (`bounds` [x0, z0, x1, z1] in the description or the build options;
  `exits` points; with neither, `exitMargin` 10 m past everything) — the run-on is a road of its own, with no houses;
- or be flagged **`deadEnd: true`** ('start' / 'both'): it ends in a paved **turning circle**, never abruptly.
- A stray end with nothing ahead gets a **connector lane** to the nearest street ahead of it (never back along itself).

Road **tiers** (`roads.tiers`, in rank order — the earlier wins at a crossing): market strip (8 m flagstones), main street
(7 m flagstones), street (5.5 m, the culture's lane), lane (4.2 m packed earth), alley (2.8 m). A street takes `tier`.
`build()` returns `roads: { streets, joins, bounds, issues }`; `roadIssues(layout | network)` lists every stray end, cut-off
square and loose bridge end (`[]` = connected). A game that passes its own road graph opts a street out with
`connect: false` and checks its network with `roadIssues({ streets, squares, bridges, gates, stops, exits, bounds })`.
Exports from `js/housekit.js`: `connectRoads`, `roadIssues`, `roadParts`, `roadKeepOut`, `endKind`, `planTown`,
`townDecor`, `roofClashes`, `houseReach`, `reachBox`; `hk.town(spec, opts)`; `hk.names().roadTiers`.

**The roof rule (`js/envelope.js`).** A house's walls are its collider, but its eaves, gable overhangs, bargeboards,
jetty, chimney, dormers, sign and trims reach past them. `houseReach` / `reachBox` compute a house's REAL footprint from
the parts `describeHouse` draws; `roofClashes(houses)` checks every pair's 3D solids (separating axes):
- **Terraces share party walls** (`house.party`: the local x sides, −1 / 1, set by planStreet and planMarket). A terrace is
  one depth, one height, one jetty line and one roof pitch (`streetPlan.terracePitch`); its roofs are gables along the
  street that stop flush at each party wall — no overhang, bargeboard, finial, corner post, beam end, plinth lip, ivy,
  gutter, net or window past it; the party side wall is plain. Roof shapes (js/roofs.js) that cannot meet a neighbour
  are swapped; a cross-gable wing slides off the party side (or is left off on a narrow house).
- **A row ends on a bend** (on a curved street the next house would turn — no flat party wall); an alley follows.
- **No two other houses' real reaches meet**: planStreet / planMarket keep every planned house's reach box (shared across
  streets and squares through the `reach` option) and move a plot on a metre — or try a narrower shop — when a new one's
  eaves, sign or awning would touch another's (a corner of a market square, round a bend, across a T).
- Plots of one street keep off another street's plots and lanes (keepOut), so corner houses at junctions get space.

**Whole towns (`js/town.js planTown`, `hk.town()`, the page's City tab).** `planTown({ size, density, seed, culture,
centre, yaw, market, exits })` → a description: the main street through the middle (its middle stretch the market strip,
the market square on its north side), streets branching off it square every 40-64 m (denser = shorter blocks), back
lanes tying them together every 38-46 m, alleys through the downtown blocks above 45 % density (more above 75 %), the
middle street each way and the main street running on out of the town as exit roads. `core` = the downtown circle
(terraces); streets near the middle get 2-3 storeys and more shops, the edge 1-2 storeys, more one-storey types,
detached. `size` = area in Market demos (100 × 84 m): 8 = a town about 283 × 238 m.
**Measured (desktop, RTX 3080 Ti, Chromium/ANGLE d3d11, size 8, density 0.6, market town):** planned + built in ~1.4 s;
221 houses; 1.04 M triangles in 40 meshes (48 m chunks); the planting (222 trees, 186 bushes, 233 rocks / small props)
~1.6 s and 0.17 M triangles in 150 instanced meshes; on screen ~310 draw calls and 2.4 M triangles a frame (shadow pass
included). Node: describeLayout of the 8× town ~0.4 s. Feasible as is; distance LOD for houses is parked (below).

**Stalls:** only on market squares and market strips; general streets no longer roll a stall (market-town's street props
lost `stall`); planTown caps the square's stalls (6-12 by density) and spaces the strip's stalls 16-24 m (`stallEvery`
on a street). The Market demo keeps its busy square.

**Decoration slots (`js/decor.js townDecor`, `js/decor-biome.js`).** `build(desc, { decor: true })` → `decor`: slots
`{ kind, at, r (room on the ground), canopy (room before a roof) }` — `yard tree` (a back yard's far corner), `street tree`
(verges in the gaps between plots, along exit roads), `planter` (outside a square's corners), `green` (open patches inside
the town), `copse` (open ground out to the plot's edge), `wall foot` (outside a town wall, clear of gates) — never on a
lane or a collider. `fillDecor(slots, { biome, seed, groundAt, quality })` plants them from the Biome Kit (`planBiome`)
and Tree Kit (`makeForest`): the biome's own trees sized to the room, its bushes in planters and at the wall foot, a light
planting in greens and its full planting in copses — a desert town gets its cacti and palms, a taiga town spruces.
`planDecor` gives the same as plain data. The City tab has a biome picker (10 biomes).

**Walls & castles (`js/castle.js`, `castle.json outline.roadClear / approach`).** Streets run on to the plot's edge, so each
one leaves through its own gatehouse with its road **under the arch**, end to end; gates are as wide as their road + 0.8 m;
the town's inner streets get no gate; the wall keeps `roadClear` 3 m off every lane edge of a street with houses (it
crosses roads only at gates) and the houses' `slack` 7.5 m; the keep's track runs **from its door, through the bailey
gate's passage, out to the nearest street** it can reach in a straight line past no house, and stops at that street's
edge. The Walls tab's streets are joined by a lane; its separately drawn roads are gone (they lay over the streets).

**Oathwild:** its planner call passes one shared `reach` list to planMarket and every planStreet (no roofs meeting across
streets or round a bend; rows end on bends). `tests/world/town-roads.test.mjs` checks its own road graph with
`roadIssues` (stops = landmarks, cabins, the mill): three town lanes stopped in the grass and were joined up in
`data/map.json` — Brook Lane (Crossbrook) loops back to the Lark Road, Crossbrook's back lane runs on to the hideout
trail, Sawyer's Lane (Fernstead) loops back to the Lark Road.

**Tests:** `tests/roads-roofs.test.mjs` — Street, Village, Market, Walls town × every culture × 2 seeds and the City at
1×, 4×, 8× (sparse and dense): no stray road, no two houses' volumes meeting (roof slabs, eaves, overhangs, bargeboards,
chimneys, dormers, jetties, signs, walls) except flush along a declared party wall, no house box over another; the city
has every tier, a taller downtown, stalls only on the market, decoration slots; the rule itself (T trim, run-on, turning
circle, square way, junction pieces, no lane slab over another); walls: a road through every gate passage, the keep's
track door → bailey gate → street, the wall a lane off every house and `roadClear` off lane edges. `tests/describe.test.mjs`
reads every new knob (`roads.*`, `streetPlan.terracePitch`). `tests/views.mjs` = the page's views as descriptions.
Pictures: `shots/rr-*.png` (`tests/round4-shots.mjs`).

## Stone styles (2026-11-30)

Owner, 2026-11-30: *"yes please more stone styles would be useful"* — after castles and town walls all read as warm pale
sandstone (the kit had one cut-stone painting).

| Id | Name | Painting | Default for |
|---|---|---|---|
| `sandstone` | Warm sandstone | the original `stone` square (unchanged) | any house / wall that picks nothing; the vale town (Larkford) |
| `ashlar-grey` | Grey ashlar | new: cool grey cut blocks, thin dark joints, a few stained blocks | **castle**, stone town |
| `granite` | Dark slate stone | new: dark blue-grey split-faced slate blocks | (pick it) |
| `mossy-stone` | Mossy old stone | new: worn grey-brown blocks, moss in the joints, lichen | **ruined castle**, forest hold |
| `fieldstone` | Rough fieldstone | the original rubble square, as the whole wall | timber village |
| `cobble-river` | River cobble | new: round river stones in pale mortar | fishing hamlet |
| `limestone` | Whitewashed limestone | new: pale cream soft-cornered blocks | market town |
| `basalt-block` | Dark basalt block | new: massive near-black volcanic blocks, crisp pale edges (dwarven) | (pick it) |

Two more new squares go with them: `dressed` (smooth light-grey cut stone, tinted per stone: the **trim** — quoins,
lintels, a keep's pilasters and string courses) and `flagstones` (paving; now the walk on top of stone town walls and
castle walls).

**How to pick a stone** (data: `data/styles.json stones`, code: `js/stones.js`):

- a house: `stone` on its record (`hk.house({ …, stone: 'granite' })`, `houses: [{ …, stone }]`) → else its culture's
  `stone` → else its style's `stone` → else sandstone;
- a wall / castle: `walls: [{ style, stone }]`, `hk.castle({ style, stone })` → else the castle.json style's `stone`
  (castle grey ashlar, ruin mossy) → else the description's culture's (a town wall) → else sandstone; the bailey's
  buildings are built in the same stone; `town.walls[i].stone` says which one was used;
- the page: the **Stone** chips on One house (`?stone=`) and Walls & castles (`?wstone=`); "Style's own" = the rule above.

How a stone repaints: every part already described with the cut-stone look (`stone`) or the rubble look (`fieldstone`)
— wall pieces, towers, keeps, plinths, chimneys, steps, battlements, the bailey well — takes the stone's look (`swap`),
and each tint keeps its own light / dark and warm / cool shift (tint ÷ the look's usual tint × the stone's tint), so a
dark base course stays darker than the wall above it. Quoins and lintels move to the stone's `trim`. The sandstone has no
`swap`: those houses are exactly what they were (Oathwild's Larkford test still holds). Adding a stone = one `stones` row
(+ a painting if it needs a new square).

**How the textures were made:** Codex painted the eight new squares (`node housekit/tools/codex-textures.mjs ashlar-grey
granite mossy-stone cobble-river limestone basalt-block dressed flagstones`, three batches at once, about a minute each;
prompts and logs in `ref/<id>/`, pictures kept as `painted.webp`) in the same "classic fantasy MMO" style line as the
first seventeen, so they read as one family. `tools/textures.json` calms some down (`sat`) and lifts the dark ones
(`gain`: slate × 1.4, basalt × 1.5, mossy × 1.15, grey ashlar × 1.12) so each sits near the sandstone on the page (average
brightness in the atlas: sandstone 132, grey ashlar 144, slate 84, mossy 103, river cobble 109, limestone 223, basalt 72).
Remake one: edit its row's `what` / `sat` / `gain`, `node housekit/tools/codex-textures.mjs <id> --again` (the builder
reads painted.png or painted.webp), then `node housekit/tools/build-atlas.mjs`.

**The atlas grew:** 4 × 6 squares of 512 px (was 4 × 4): `textures/atlas.webp` 2048 × 3072 (980 KB file, about 34 MB on
the graphics card with mipmaps, was 22 MB) and `atlas-1024.webp` 1024 × 1536 for Low (338 KB, about 8 MB, was 5.6 MB).
Every old square keeps its column and row; `data/atlas.json` rects are fractions of the width and of the height (new
`width` / `height`; `size` = the width, for older readers). `atlasMaterial(tex, size, A)` works the mip level out per
axis (`size` = the width, or [width, height]). Oathwild's dungeon has its own copy of that shader with one number for the
size: it still draws right; only its mip level is a touch sharp up and down on the taller atlas.

Pictures looked at (GPU Chromium, desktop + phone): the castle in all eight stones from above, at the gatehouse and at
the keep; the ruin (mossy, its default) and the stone town wall (grey ashlar from its culture); a palisade; a stone house
in every stone, from afar and close up. **Parked:** stone fences, market crosses and street wells keep the sandstone
(props outside a house / castle are not repainted yet). **Note for Oathwild:** its towns pass cultures, so once
published its stone towns' stone houses draw in grey ashlar, its timber village's stone ground floors in fieldstone and
its forest hold's in mossy stone (Larkford and anything without a culture stone are unchanged).

## Walls, keeps and castles (2026-11-30)

Owner, 2026-11-30: *"Also missing: Keeps and castles and walls. We built this for Thousandvale (walls around villages)
which was OK except they were always a boring circle. I would rather have a dwarf-fortress type of generator."* (His two
pictures: an irregular curtain wall hugging the town with many round towers, inner walled compounds, gate towers with
long roads out; a walled town in its fields.) Thousandvale's walls were a ring of stakes at one radius
(`prototypes/thousandvale/js/client/camp.js`, `site-view.js`); nothing of the circle is kept.

`js/castle.js` (pure, no three.js) + `data/castle.json` → parts on the kit's atlas (ONE material, like every house),
colliders, gates, the wall walk, towers, stairs and footprints. How it is laid out:

- **The line** hugs what it encloses: every house (with its back yard) grown by `outline.slack` (7.5 m); one corner per
  6 m round the middle at the farthest point that way, pushed out at random (`jitter`), slid up to 8 m outward onto
  higher ground when there is a `groundAt` (`highGround`, `highPull`), smoothed, straight runs merged (`simplify`; two
  towers never closer than half the style's tower spacing), then pushed out again until nothing is outside.
- **Gates:** every road that crosses the line gets a gatehouse square to the road (a street that stops short inside is
  carried on out); it slides out along its road until nothing is under it. Stone: two flank towers (a touch taller), an
  arched passage block with battlements, open leaves, a raised portcullis, a banner. Timber: two timber towers, a
  fighting deck over the gap, plank leaves. The opening is walkable; the jambs and towers are solid.
- **Towers** at every corner and every `tower.spacing` (20-40 m): stone round (batter at the foot, corbel ring,
  battlements or a cone roof, arrow slits facing out) or square (pyramid roof); timber towers with a plank base, an
  overhanging platform with a rail, a roof on corner posts.
- **The wall** between two towers is one piece per stretch that **steps with the slope** (`wall.stepLen` pieces, tops
  rounded up to `stepQ`, feet `down` into the ground): body, base course, a parapet flush with the outer face, merlons
  (never astride a step), a walk on top (`walkTop`). Palisades: pointed stakes each on its own ground, two rails, a plank
  walkway on posts behind. **Steps up** inside beside every gate and on every `stairs.every`-th stretch.
- **Keep and bailey:** the keep takes the highest spot whose bailey stays `place.clear` m from every house and road (or
  `keep.at`); the bailey is an irregular 5-7 sided curtain in the keep's style (a town wall's keep is a **castle**) with
  its own gate toward the nearest road and a track to it. The keep: square (plinth, pilasters, string courses, corbelled
  parapet, merlons, bartizans with cone roofs on a castle, glazed top storey, a raised door up an outside stair) or round
  (a forebuilding with the way in); roof flat with a stair turret / pyramid / gabled (round: a cone on a drum). In the
  yard, backs to the curtain and doors to the yard: kit houses from `castle.json buildings` (great hall, chapel,
  barracks, stable; a palisade's lodge, stable, store) and a well — whatever fits clear of the keep, the towers, the
  stairs and the way from the gate to the keep.
- **Styles:** `palisade` (timber village), `town` (stone town wall; its keep is a castle), `castle` (heavy stone: higher,
  thicker, bigger towers), `ruin` (the castle with breaches and rubble — no collider in a breach, so you can climb
  through — broken jagged tops, lost merlons and roofs, ivy, missing gate leaves).

```js
// with the kit's streets: one call; the wall goes round the streets' houses and yards, a gate where each street leaves
const town = hk.build({ seed: 7, culture: 'stone-town', streets: [...],
  walls: [{ style: 'town', keep: {}, roads: [{ pts: [[-120, 0], [120, 0]], width: 4.4, draw: true }] }] }, { groundAt });
town.walls[0];   // { gates, walkTop, towers, stairs, footprint, keep, rings, stats } (town.boxes has every collider)
// a lone castle on a hill, or a wall round your own town (your houses' boxes / points / a polygon)
hk.castle({ style: 'castle', seed: 3, keep: { at: [x, z] }, roads }, { groundAt });
hk.castle({ wall: true, style: 'palisade', seed: 3, enclose: { boxes: myHouseBoxes }, roads }, { groundAt });
// no three.js (a server): the same parts and colliders
import { describeCastle, CASTLE } from '.../housekit/js/castle.js';
const c = describeCastle({ style, seed, enclose, roads, keep }, CASTLE, styles, { groundAt });
```

| Field (spec) | What |
|---|---|
| `style` | `palisade` / `town` / `castle` / `ruin` (`castleStyles()` lists them with labels) |
| `stone` | a `data/styles.json stones` id (see "Stone styles"); else the style's, else `culture`'s |
| `seed` | same seed + same input = the same walls |
| `enclose` | `{ boxes: [kit colliders], points: [[x, z]] }` — what the wall goes round (`polygon: [[x, z]…]` also works); `build({ walls })` passes every house with its back yard |
| `roads` | `[{ pts: [[x, z]…], width, draw }]` — every crossing gets a gatehouse; `draw: true` lays a track from the gate out along it; `build()` adds its streets |
| `keep` | `false` / `{}` / `{ at, shape: 'square' or 'round', roof: 'flat' / 'pyramid' / 'gable', buildings: ['hall', …], toward, approach: false, scale }` |
| `wall` | `false` = only the keep and its bailey (`castles: [...]` in `build()`, the default of `hk.castle`) |
| `outline` | override any `castle.json outline` number for this wall |

| Result | What |
|---|---|
| `parts` / `houses` | world-frame parts / the bailey's kit houses (`build()` draws both as part of the place, one material) |
| `boxes` | colliders `{ kind, at, w, d, yaw, y0, y1 }`: `wall` per stepped piece, `tower` (round ones also carry `r` for a game with circle colliders), `gate` jambs, `gate leaf`, `post`, `keep`, `forebuilding`, `bailey <building>`, `well`. Gate openings, stairs and breaches are walkable |
| `gates` | `[{ at, facing, ring, width, centre, opening }]` — `at` is 2.5 m outside, `facing` the way out (x += sin, z += cos), `opening` the passage box |
| `walkTop` | the wall walk: one `[[x, y, z]…]` line per stretch between towers (y steps with the wall) |
| `stairs` | `[{ pts: [foot, top], width }]` up to the walk and to the keep's door — a game makes them a ramp |
| `towers` | `[{ at, r, round, y0, y1, ring: 'town' or 'bailey', roofed, broken }]` |
| `footprint` | `{ line, outer, inner }` — the wall's centre line and its outside / inside edges; a town planner keeps houses in `inner` |
| `keep` | `{ at, facing, shape, roof, top, radius, door: { at, y, facing, raised }, bailey: [[x, z]…], centre, buildings, approach }` |

Every number in `castle.json` has a reader (`tests/castle.test.mjs` moves each one; pick weights are taken out).
Tests (`node --test housekit/tests/castle.test.mjs`, 10 tests, about 40 s): the wall is a closed loop round every house —
a flood fill from the main street can't get out with the gates shut and can with them open; no wall, tower, gate or step
in a house; every road gets a gate and its opening is walked straight through (both jambs solid); towers on the wall
line, the walk on a wall; every collider stands on a drawn piece and every solid piece has a collider; wall feet in the
ground and tops above it every 0.5 m along each stretch; the keep in its bailey, its buildings not overlapping anything;
`build({ streets, walls })` encloses a real kit street with a gate at each end; same seed = same castle; ruins have
breaches. Pictures: `node housekit/tests/walls-shots.mjs --close` (GPU Chromium; desktop + phone, plan view, close-ups
of a gate, the bailey gate, the keep and a tower) → `shots/walls-*.png`.

Cost (walls only, a 100 × 70 m town with two roads through it, Medium; the same one draw call as the houses): stone town
wall 11k triangles (400 m, 22 towers, 110 colliders), castle 12.7k, ruin 11.8k, palisade 42k (every stake is its own
log); keep + bailey + its buildings add 13-15k (palisade 25k). Built in 10-70 ms.

## Walls and roads on a grid (2026-12-17, for Crownmarch; any builder or strategy game)

A player lays walls, gates, watch towers and roads cell by cell on a square grid (Crownmarch's 4 m build grid: a wall
dragged as a line, a gate set into it, a road dragged from the town hall). The kit draws them with the same pieces as a
town wall — the palisade or stone runs, towers, posts, the atlas — joined by the grid, and paves the roads cell by cell.

```js
const town = hk.build({ grid: {
  cell: 4, origin: [minX, minZ], style: 'palisade',            // or 'town' / 'castle' (data/castle.json styles)
  walls: [[i, j], …], gates: [{ i, j, axis: 'z' }], towers: [[i, j], …],   // axis = the way through (north–south: 'z')
  roads: [[i, j], …], surface: 'earth',                          // layout.js PAVING key, or [atlas look, tint]
} }, { groundAt });
town.grid.gates   // [{ i, j, at, axis, y, top, leaves: [{ hinge: [x, z], side, w, h, y, closed, open }] }]
// a gate's leaves are the game's to swing: gridGateLeaf(style, w, h) → their parts (hinge at the origin, the leaf along +x)
const sink = hk.kit.sink(); hk.kit.addParts(sink, gridGateLeaf('palisade', L.w, L.h));
const leaf = new THREE.Mesh(sink.geometry(), hk.material); leaf.position.set(L.hinge[0], L.y, L.hinge[1]); leaf.rotation.y = L.closed;   // … L.open
// no three.js (a server): describeGridFort(spec, CASTLE, styles, { groundAt }) → { parts, boxes, runs, posts, gates, towers };
// describeGridRoads({ cells, cell, origin, surface }, groundAt) → parts
```

| Piece | How it is laid |
|---|---|
| Wall runs | every straight chain of wall cells (east–west, north–south or either diagonal) is ONE run from cell middle to cell middle; a free end reaches its cell's outer edge; a diagonal only where no square step joins the two cells (a diagonal wall has no gap at its corners) |
| Posts | where runs meet at an angle (a corner, a T, a crossing): a thicker stake (palisade) or a pier with merlons (stone), so no run's cut end shows |
| Gates | one cell: two posts at the cell's edges across the way, a beam over it, two leaves hinged at the posts that meet in the middle when shut and swing a right angle open; the runs stop at the posts; only the posts are solid |
| Towers | the style's tower made to fit the cell (palisade: a timber tower on corner posts with a roof; stone: a round tower) |
| Roads | every road cell paved its whole width with as few pieces as possible: each run along x is one strip, the cells left over are strips along z, so no two pieces overlap (no flicker); a strip's top follows the ground along it and stands on the higher side across it (never buried on a slope), a kerb going down into the ground |

A game that splits its town into chunks builds each chunk's cells on their own: a run cut at a chunk's edge ends at the
cell's edge on both sides, so the two meet without a seam. Tests: `tests/grid-fort.test.mjs` (6: one run per chain, free
ends, corner posts, the sealed diagonal, the gate's posts and leaves, a tower in its cell, both styles, same input = same
parts, every road cell paved exactly once and never under the ground). The Crownmarch town (`prototypes/crownmarch/js/client/town-view.js`)
is the worked example; pictures in `prototypes/crownmarch/tests/shots/r2/`.

**Tiers in one grid (2026-12-17, Crownmarch R5):** `describeGridFortMixed(spec, CASTLE, styles, { groundAt })` (and
`build({ grid })`, which now calls it) takes a style per piece — a wall or tower entry `[i, j, 'town']`, a gate `{ i, j, axis,
style }`; the rest take `spec.style`. Each style's cells are laid by `describeGridFort` on their own (runs join only their
own style; a run meeting another style ends at the shared edge, a lone cell lies along the other style's wall), and where
two styles meet a pier of the stronger stands on the edge (castle over town over palisade). One style: exactly
`describeGridFort`. A gate's leaves come back with their own `style` (`gridGateLeaf(gt.style, …)`). Crownmarch draws its
wooden, strong and reinforced walls / gates this way (picture: `prototypes/crownmarch/tests/shots/r5/*-23-walls-three-tiers.png`).

**Landmarks for later ages (2026-12-17, Crownmarch R5)** — data only (`data/styles.json` `landmarks`): `theatre` (plaster,
pyramid roof, rose window, balcony), `hospital` (plaster, a clinic sign), `markethall` (an open-fronted covered market),
`bathhouse` (stone, lead roof), `lab` (stone with a corner turret and an alchemist's sign), `cloister` (stone, bell cote),
`drillyard` (an open-fronted timber yard with benches), `powerhouse` (stone, metal roof). Any game: `{ kind: 'theatre', … }`.

## Crownmarch R9: late buildings, tower tops, wall tiers 4–5 (2026-12-18)

Crownmarch's ages 13–20 (Steam, Foundry, Rail, Spark, Lightning, Skyship, Star, Bright: an industrial age to a bright
future) need buildings, tower weapons and walls past the castle. All of it is kit work any game can use: chunky, read
from a strategy camera 30–100 m away, no letters or insignia, every piece code-built on the one atlas (one draw per chunk).

**Late-age landmarks (`js/late.js`).** A `styles.json` landmark with `late: '<id>'` is drawn by `describeLate` (describe.js
sends it there); colliders = what is drawn (`lateBoxes`, used by `houseBoxes`). Every one is a house spec like any
landmark — `{ kind, at, facing, seed, id, site }` — on a lot of `cells` × 3 m (4 × 4 = 12 m: three 4 m Crownmarch cells;
the landmark's own cells win over a spec's). `site: true` makes it a building site (stakes → slab → frame + scaffold →
walls → finished, `setStage`; steel frames, gantries and lattice legs are flagged `site: 'frame'` and stand whole from
stage 3; a stack or dome rises with the clip). Smoke points come back on `town.smoke`.

| kind | cells | storeys (site) | What | Triangles |
|---|---|---|---|---|
| `factory` | 4 × 4 | 2 | brick hall (stone base, pilasters, steel-framed windows, clerestory), sawtooth roof with glazed north lights to the back, a roller door, a boiler house, two brick smokestacks (17.5 / 15 m, smoke) | 1,776 |
| `advlab` | 4 × 4 | 2 | white two-storey lab, steel frame, strip windows, cyan strips, glass entrance under a canopy; observatory drum + dome with its slit and telescope, an antenna mast, dishes; a lightning coil in a fenced yard behind | 2,442 |
| `sparkworks` | 4 × 4 | 2 | the walking-bomb works: a squat chamfered concrete bunker, a wide yard door in a hazard-striped frame, a striped apron line, roof vents, a stack, an amber beacon | 544 |
| `bombworks` | 4 × 4 | 2 | a bigger bunker under a grass mound, a concrete face, a ribbed blast door in hazard stripes, two battered blast walls flanking the apron, vent towers, red warning lamps | 468 |
| `helipad` | 4 × 4 | 1 | a raised concrete pad on legs, painted ring + dot + corner marks + edge lines (no letters), green edge lights, steps up, a glazed control hut, a windsock | 1,064 |
| `robotworks` | 4 × 4 | 2 | a barrel-vaulted hangar, a wide door, a yellow gantry crane over the apron lifting a robot's torso onto its legs, parts crates | 720 |
| `lighttower` | 1 × 1 | 3 | the Lantern's late upgrade (fits a 4 m cell: 2.6 m plinth): a tapering 12.5 m lattice pylon with a light strip, a glowing orb in a ring cage, a cap and a lightning rod | 1,426 |
| `atomplant` | 4 × 4 | 2 | a waisted cooling tower (14 m, steam), a domed containment with a glowing band, a turbine hall, pipes | 1,310 |
| `sunplant` | 4 × 4 | 1 | four rows of tilted solar panels on posts over gravel, an inverter shed, battery cabinets | 684 |
| `starfurnace` | 4 × 4 | 2 | a fusion dome on a drum, a gold glowing waist band and crown, three tilted rings with glowing linings on six pylons | 2,224 |
| `startower` | 4 × 4 | 2 | the missile silo wonder: a raised chamfered pad, the shaft open (two leaves swung up), a striped ring, a rocket rising out of it, a 19 m red service gantry with arms and red lights, amber corner lights | 1,804 |
| `riftengine` | 4 × 4 | 2 | the Rift Engine (on the silo's pad, hatch shut): a great upright ring with clamps on two buttress pylons, a dark glowing violet core, an inner glowing ring, floating shards | 1,588 |
| `plantyard` | 4 × 4 | 1 | a power plant yard: a fenced pad (gap for the way in), two transformers, a lattice pylon, cable drums, a switch cabinet | 1,488 |

**Glow (build.js flag 128, shader `housekit-atlas-v6`).** A part with look `glow` lights in its OWN tint (orbs, lamps,
cores; `0.7 + 1.3 × night`), where `strip` (64) adds the one frontier cyan. New generated shapes: `sphere` (`rad`, `n`,
`rings`, `half` = a dome) and `torus` (`R`, `rad`, `n`, `seg`; flat in x-z) — build.js, envelope.js and `partTris` know them.

**Weapon tops on grid towers (`js/tower-tops.js`).** A grid tower entry may carry a top: `towers: [[i, j, style, top, yaw]]`
(`yaw` turns it, default 0 = aiming +z). Works on every body: a modern deck, a timber tower's platform (roof left off), a
stone tower's battlements (roof left off). Tops are drawn at `grid.topScale` (default 1.5). The tower record gets `top` and
`head: { at, yaw, scale, muzzle, h }`. With `grid.heads: 'apart'` the turning part is left out of the chunk: the game draws
`towerTop(top).head` itself (a mesh at `head.at`, `scale`, `rotation.y = yaw`, turned toward a target with
`atan2(dx, dz)`), as it does gate leaves. A 'tower top' collider covers it.

| top | What (unscaled tris) |
|---|---|
| `gatling` | squat housing on a ring, six barrels round a spindle, an ammo drum (336) |
| `machinegun` | pintle post, twin barrels, a slanted shield with a sight slot, an ammo box (164) |
| `whirlwind` | a dome on a drum with a glowing ring, a block of six short barrels, fins (430) |
| `cannon` | an armoured casemate, its front sloped back, one thick barrel through a mantlet, a muzzle brake (140) |
| `rocket` | two olive pods tipped up, six tube mouths each, red noses (588) |
| `laser` | a long tapering tube with cooling fins, a big glowing cyan lens, a power box (372) |
| `implosion` / `concussion` / `concussion2` | emitter dishes growing: 0.8 / 1.05 / 1.3 m dish, violet / amber / gold glowing ball, 0 / 2 / 3 prongs, the last with a glowing halo (288 / 328 / 432) |
| `coil1` / `coil2` / `coil3` | lightning coils growing: 2 / 2.8 / 3.6 m windings, a torus and a glowing ball; coil2 a second torus, coil3 two and four struts (536 / 756 / 1,056) |
| `flak1` / `flak2` / `flak3` | anti-air: twin / four barrels pitched steeply up between side plates; flak3 adds a radar dish (204 / 300 / 344) |

A tower with its top stays under 1,500 triangles on every body (`tests/late.test.mjs`; energy body 204 + coil3 1,056).

**Wall tiers 4–5 (`data/castle.json` `steel`, `energy`; kind `modern`, `gridOnly`).** In `describeGridFort` /
`describeGridFortMixed` / `build({ grid })` and `gridGateLeaf` exactly like palisade / town / castle: `walls: [[i, j,
'steel']]`, `gates: [{ i, j, axis, style: 'energy' }]`, `towers: [[i, j, 'energy', 'laser']]`. Ranked above the castle where
tiers meet (palisade < town < castle < steel < energy: the stronger tier's pier stands on the shared edge).
- `steel` (tier 4): concrete stepping with the slope on a sloped glacis base, grey steel plates between ribs on both faces,
  a steel cap; square concrete tower on a battered foot, steel deck with a rail; gate piers with yellow guards; leaves of
  steel plate with ribs and a striped kick band. 146 triangles a 4 m cell.
- `energy` (tier 5): dark blue alloy on a sloped base, dark plates, two glowing cyan strips along each face and one along
  the cap; a six-sided alloy tower with glowing corner strips; gate leaves = an alloy frame round six glowing bars (a gate
  of light). 206 triangles a cell.
- Grid only: `describeCastle` (town walls round a town) refuses them; `castleStyles()` leaves them out (`castleStyles(C,
  { grid: true })` lists them).

**Era looks for the late bands** (house-spec fields; `ERA_LOOKS` in `js/late.js`):

| Band / tier | Fields |
|---|---|
| Steam Age plain building (13–16) | `{ style: 'stone', stone: 'brick', roofKind: 'metal', chimney: true }` (+ the building's own `cells` / `storeys`) |
| Steam Age town hall | `{ kind: 'townhall', style: 'stone', stone: 'brick', roofKind: 'metal', storeys: 3 }` |
| Villa (age 13) | `{ cells: [2, 2], storeys: 4, style: 'stone', stone: 'brick', roofKind: 'leadslate', roofShape: 'mansard', chimney: true }` |
| Lightning Age plain building (17–20) | `{ style: 'prefab', roofShape: 'flat' }` (the frontier look: panels, steel frame, light strips) |
| Lightning Age town hall | `{ frontier: 'civic-hall' }` (5 × 4 cells, 3 storeys, glazed hall under a portico, mast, beacon, solar) |
| Mansion (age 18) | `{ cells: [2, 2], storeys: 5, frontier: 'flats' }` (a tall block of flats: balconies, roof solar, beacon) |

New data: stone `brick` (the ashlar coursing in brick red, pale stone dressings), frontier buildings `flats` and
`civic-hall`, look `glow`. Landmarks keep their own walls (the era's `stone` / `style` go on plain buildings only).

**Page:** **Late ages** tab (`js/page-late.js`, `?mode=late`): `lview=lineup` (every building + the era looks), `building`
(`&lb=<kind>&lstage=0..5&lboxes=1`), `towers` (`&lbody=steel|energy|castle|town|palisade`), `walls` (tiers 1–5 side by side
with their gates and towers, and one wall through all five tiers). **Tests:** `tests/late.test.mjs` (8). **Pictures:**
`node housekit/tests/late-shots.mjs [--only buildings,stages,night,tops,walls,era]` → `prototypes/crownmarch/tests/shots/r9/hk-*.png`.

## Round 4 (2026-11-30): front yards, signs that reach out, market squares

Owner, 2026-11-30: *"Our house kit and town planner makes cramped alleyways with no front yards, houses right up next to
the road, signs are present but they don't reach out from the house very far. And there is not a good indicator between
houses and marketplaces. I fixed some of this in Oathwild but it must not have made it into the main house kit. Please
update the house kit."*

Oathwild's roomier-towns rules (commit 2846a7c9: wider lanes, a front strip, a yard kept for every house beyond the core,
detached edges) lived only in the game's planner. They are now kit data (`styles.json streetPlan` + each culture), pushed
further, so every game that lays a street with the kit gets them.

**Streets (`planStreet`, `streetPlan`):**
- Every home stands behind a **front yard** 2-5 m deep (`front` per culture: timber village 3-4.5, stone town 2.2-3,
  fishing hamlet 3-5, market town 2-3, forest hold 3.5-5, vale town the default 2.6-3.6; never under `frontMin` 2 m).
  A terrace shares one front line. On the lane edge: a **picket fence** (new fence kind), hedge, low stone wall or rail
  fence (`frontFence` weights per culture) with an **open garden gate** (`yardgate` prop: capped posts, the leaf swung
  back into the yard), a **flagstone path** from the gate to the door steps, and a garden bed / planter / bench / barrel
  against the side fences (`frontYard` weights), never on the path.
- Lanes default to 5.5 m (`lane`). The middle `core` (40 %) of a street is terraces of 2-3 houses; between terraces the
  alley is at least `alleyMin` 3.2 m (a cart). Beyond the core houses stand detached, 3.2-5 m apart. Every house keeps a
  fenced back yard 4-7 m deep. Two neighbours share ONE side fence (it used to be two, 20 cm apart).
- Lamps stand on the lane edge, never in front of a gate. Farms are planned before streets: no house is laid over a
  field, its track or its hay store (`keepOut`).
- **`market: true`** on a street: 8 m wide, its houses are shops (85 %) at least two storeys, with **shop fronts** right
  behind a paved apron (0.8 m), and striped market stalls down the middle every 11 m with 2.4 m+ of lane either side.

**Shop fronts (`shopFront` on a house record; `styles.json shopFront`):** every ground-floor front cell but the door gets
an open counter under its window with the trade's goods laid out (bread, bottles, tools, boots, mugs, bows, shields —
`market.goods`, per trade `goods`) and a striped cloth awning on iron brackets, above head height. The door keeps the
shop's timber overhang. Counters stay within the 0.45 m street rule.

**Signs that reach out (`decoSizes.sign`, `trades`):** a wrought-iron bracket — wall plate, an arm reaching **1.15 m**
out (was 0.95 with the board 0.2-0.8 m out; now the board hangs 0.33-1.05 m out), a diagonal brace, a scroll and a gilt
knob — and the board on a bar and two chains. Each trade has its own board shape and paint (`board`: square / round /
shield / arch; `paint`): smith square slate-blue, alchemist round purple, baker arched wheat, inn square red, bowyer
arched green, armourer shield red, cobbler round brown, tavern round teal; the emblem is painted on both faces. On a
house of two storeys or more the arm comes off the upper wall (3.45 m, above an awning and a jetty beam). A one-storey
house's eaves come down too low: with a front yard (`front` on its record, from the kit planner) the sign hangs from a
**sign post** 1.45 m out — the post is a collider (`houseBoxes` → `'sign post'`); without one (a game planner's record,
e.g. Oathwild) it stays on a wall bracket with the board made small enough to clear heads.

**Market squares (`markets[]` / `squares[]`, `planMarket`, `styles.json market`):** a paved square (flagstones or
cobbles: one sheet on a 1 m grid following the ground) with a **stone kerb** round it, a **market cross** (new prop:
stepped base, shaft, cross head), a well or a fountain in the middle, **rows of market stalls** (new prop `marketstall`:
four posts, a counter with goods, a back table with a crate, a striped canopy with a valance; colliders = what is drawn)
on all four sides with a way in left open at the front, crates / sacks / barrels between stalls, a lamp at each corner,
and rows of **shop houses** along the chosen edges (`shops`: back / left / right / front) behind a paved apron, their
shop fronts to the square. Streets keep their plots off it. `build()` returns `markets: [{ id, at, size, yaw, centre,
stalls, shops }]` so a game knows where its traders go.

| New field | Where | What |
|---|---|---|
| `markets[]` / `squares[]` | description | `at`, `size` [w, d] (26 × 20), `yaw` (its front, local −z, meets the street), `surface` (flagstone / cobbles), `centre` (cross / well / fountain), `shops` (edges, default ['back']), `stalls` (a cap), `culture`, `seed` |
| `streets[].market` | description | a market street (shops, shop fronts, apron, stalls down the middle) |
| `streets[].core` | description | share of the street's length that is terraced (default `streetPlan.core`) |
| `houses[].shopFront` | description / house record | counters with goods and striped awnings on the ground floor |
| `houses[].front` | description / house record | metres of front yard before it (the kit planner sets it; a one-storey shop then hangs its sign from a post) |
| `hk.market(spec)` | entry point | one market square |
| `hk.names()` | entry point | + `fences`, `marketCentres`, `marketSurfaces`, `marketGoods` |
| `colliderOf(kind, S)`, `fenceBox(f, S, groundAt)`, `boxesOverlap(a, b)`, `planMarket(m, S, opts)` | `js/layout.js` | a prop's collider (stalls / cross from their own sizes; street lamps since 2026-12-04), a fence run's collision box (every kind solid — for a game that lays out its own fences), box overlap, the square on its own |
| `goodsParts`, `signX`, `signPost` | `js/describe.js` | goods on a counter; where a sign hangs; does it hang from a post |

New knobs (all read — `tests/describe.test.mjs` moves each one): `streetPlan` (lane, front, frontMin, path, pathWidth,
gate, frontProps, alleyMin, core, terrace, detached, backYard, sizes, marketStreet), `shopFront` (counter, awning),
`market` (size, lift, strip, surface(s), kerb, centre(s), rows, clutter, lamps, apron, shops, stall, cross, goods),
`fences.picket`, `decoSizes.sign` (arm, side, y, yUpper, brace, curl, w, h, thick, inset, post, postH, postW), per
trade `board` / `paint` / `goods`, per culture `front` / `frontFence` / `frontYard` (culture `setback` is gone; alley
lows raised to the cart rule).

**Tests** (`tests/layout.test.mjs`, round 4 block): no home within its front yard of the lane edge and every door
reachable from the lane through its gate (three walking lines through every collider), every home has a path and a gate;
gaps between houses are 0 (terrace) or ≥ 3.2 m, every house keeps a back yard; market street shops sit on the apron line
with counters and awnings, stalls leave 2.4 m+ of lane; market squares have paving, a kerb, a centre piece, stalls that
overlap nothing, shops facing in, no street house on the square; a stall's and a cross's colliders hold every part below
head height and are no bigger than what is drawn; signs on every trade × storeys × jetty × shop front × front yard reach
≥ 1 m out, hang ≥ 2 m up, never cut an awning, and a sign post is drawn exactly where its collider is.

**Page:** the **Street** tab is now the kit's own planner (it was the round-1 hand-strung street); **Village** has a
market square off the street with shops round three sides; a new **Market** tab (a square with its shop rows, a market
street along its front, a street of homes behind — market cross / well / fountain, flagstones / cobbles, culture, seed).
Pictures: `shots/before-r4-*.png` and `shots/after-r4-*.png` (`tests/round4-shots.mjs`; `tests/look.mjs` = one view from
chosen cameras).

**Cost:** a 84 m street (timber village, Medium): ~70k triangles for 15 houses with their front and back yards (the
picket palings are most of what the front yards add); the Village tab 55k → 62k triangles with a market square and its seven
shops; the Market tab ~100k triangles (21 houses, 14 stalls on the square and 7 down the market street). Still one draw call per chunk.

**Oathwild (first, same morning):** it used its own planner and only took the new signs — superseded the same day by
"Oathwild on the kit's planner" below. What it saw then: every hanging shop sign is the new one (longer bracket, trade-shaped board, on the upper
wall of a two-storey shop); one-storey shops (and the smithy) keep a wall bracket with a smaller board, so no new
collider appears in the game. Its tests pass unchanged (`tests/world/town-kit`, `ground`, `town`, `bridges`,
`kit-props`, `chimney`, `arena-gate`, `placements`, `bridge-walk`). Splat Town builds its streets through the kit, so
its houses now get front yards too (not checked there — that experiment was left alone).

## Oathwild on the kit's planner (2026-11-30)

Owner: *"yes to updating oathwild"*. Oathwild's `js/world/town.js` no longer lays out houses itself: it calls
`planStreet` for every street of a town, `planMarket` for a market square and `describeCastle` for a town wall, and only
answers "may I build here?" for its own map (curved roads, hills, the river, fields, landmarks, people's spots, quest
things). What the kit gained for it — every knob optional, a plain straight street plans exactly as before:

| Knob | Where | What |
|---|---|---|
| `st.pts` | planStreet | a curved street `[[x, z]…]` instead of `from` / `to`: each house fronts the chord under it; a curved lane is drawn one strip a stretch |
| `st.cells` | planStreet | per-street `{ wide, deep, storeys, front, yard, shop, oneStorey }` over the culture / `streetPlan.backYard` — a range or a weighted table `[[value, weight]…]` |
| `st.lane: false`, `st.startAt` | planStreet | the game draws its own road; where along the street the first plot may start |
| `opts.fit(box, info)` | planStreet, planMarket | → false refuses a plot (`info.what` 'plot' with `house` / `front` / `back` boxes), a market shop ('shop') or a prop ('prop': lamps, street props, stalls, clutter). A refused plot moves on a metre |
| `opts.coreAt(x, z)` | planStreet | where houses stand in terraces (the game's town middle) instead of the street's middle share |
| `m.centreAt` | planMarket | the centre piece off the middle (a crossroads square keeps its roads through the middle) |
| `rec.plot` | planStreet result | per house `{ street, side, front, yard, gate, path }` — a game routes walkers street → gate → door |
| `info.stallList`, `info.centreAt` | planMarket result | every stall `{ at, facing, behind }` — `behind` = where a trader stands |

Rule changes that every caller sees: a house that rolls one storey always takes a one-storey type (Oathwild's rule, #182);
after a refused plot the next one starts at least `alleyMin` (a cart) from the last house (it could start a metre
after it); a market shop row tries narrower houses before it gives up on what is left of an edge. Walls: Oathwild passes
a copy of `castle.json` with each gate's passage as wide as its widest road + 0.8 m (data, no kit change) and checks
the result against its world (water, fields, roads, camps) — a wall that does not fit is left off. Tests: kit
`node --test housekit/tests/*.test.mjs` (unchanged), Oathwild `tests/world/town-r4.test.mjs`. `tools/snap-town.mjs`
now runs on Windows too (it compared `file://` + a Windows path).

## Town buildings and farms (round 3, 2026-11-29)

Owner, 2026-11-29 (Oathwild): *"Swap Larkford's landmarks for the House Kit versions"*, *"A House Kit culture per town"*,
#182 *"The game could use some single story houses"*, #183 *"this premade building looks terrible, unsymmetrical, and has
holes in it. Just remove it. our procedural buildings will suffice"*, #179 *"farm is still cut off from the road and a
tent inside the farm isn't right"*. Everything below is kit data + pure calls; Oathwild only passes data.

**Landmarks** (`styles.json landmarks`, `kind` on a house): inn (double doors, balcony, two lanterns, the bed sign),
watch tower (battlements, pyramid roof), smithy (open forge bay closed by a stone counter, forge, anvil, trough, chimney),
chapel (bell cote, rose window, steep gable to the street), **water mill** (wide doors, a water wheel with spokes, rims
and paddles on a side wall dipping into a stone race at the foot of the plinth — on a river bank the plinth is its
undercroft), **stable** (open bays behind a wooden rail, hay bales and a manger), **farm shed** (one open bay with a
workbench, crate, barrel), **hay store** (two open bays of hay behind a rail, thatch). A landmark's style and roof are
defaults — `style: 'wood', roofKind: 'shingles'` on a tower makes a wooden lookout. Open bays: `openFront` cells, and
`bayRail` ('stone' counter / 'wood' rails, `styles.json bayRails`) closes them so the whole footprint is honestly solid.

**One-storey types** (`styles.json types`, `type` on a house): cottage (steep roof, window boxes, door pots, dormers),
workshop (gable to the street, an open bench bay beside the door), long house (low wide roof, double doors, two
lanterns, woodpile). The house keeps its own size, style and colours. `oneStoreyType(wide, seed, share)` is the town
rule (cottage 2 cells wide, workshop 3, long house 4+, about `share` of houses, from each house's own seed so picking
never reshuffles the rest); a culture's `oneStorey` is its share (vale-town 0.3, forest-hold 0.45…).

**Cultures:** six — timber village, stone town, fishing hamlet, market town, **vale town** (each style's own roll: exactly
the look Oathwild's Larkford always had) and **forest hold** (dark-stained log cabins, shingles, stout chimneys,
woodpiles). A game with its own planner passes `culture` on each house record; it may also take the culture's
`styles`, `fences`, `yard` and `oneStorey` weights (Oathwild's `js/world/town.js` does).

```js
import { houseRecord, houseBoxes, oneStoreyType, planFarm } from '.../housekit/js/layout.js';
import { fitForm } from '.../housekit/js/describe.js';
const { house } = houseRecord({ kind: 'inn', at, facing, door: 2, culture: 'vale-town' }, S, { groundAt });  // floor on the highest ground under the whole footprint
const boxes = houseBoxes(house, S);       // what blocks walking = what is drawn: the footprint (+ a mill's wheel and race; an
                                          // open bay WITHOUT a rail gives its walls, posts, forge / hay / bench instead)
const t = oneStoreyType(wc, house.seed, 0.3); if (t) house2 = fitForm({ ...plannedHouse, type: t }, S);   // one storey, door out of the bay
const F = planFarm({ at, size: [w, d], yaw }, { roads: [{ pts: [[x, z]…], width }], skip(x, z), clear(at, facing, w, d) }, S);
// F.fences [{ a, b, kind }] — all round, a 3.2 m gap where the fence comes nearest a road; F.gate { at, facing } → a
// 'farmgate' prop (posts + an open five-bar gate); F.track { pts, width } from the gate to the road; F.store { spec, ok }:
// a hay store outside the fence beside the gate, its open front to the track (never in the field, never on the track)
```

Tests: `tests/layout.test.mjs` (every landmark and type: colliders match the drawn walls, door never in a bay, the rail
is drawn; walkable open bays; the one-storey share; farms at four turns: gate nearest the road, track ends on it, store
outside the field and off the track), `tests/describe.test.mjs` (every new knob has a reader). Oathwild:
`prototypes/oathwild/tests/world/town-kit.test.mjs` (walk at every wall of every kit building, NPCs at their doors,
cultures per town) and `tests/world/ground.test.mjs` (every field: fence, open gate, track to a road).

## One copy, two users

The house builder used to live inside Oathwild (`render/town-draw.js`). It now lives here, in two steps:

| Step | File | What it does |
|---|---|---|
| Describe | `js/describe.js` | Pure (no DOM, no three.js). A house record — the same one Oathwild's planner `js/world/town.js` makes — plus `data/styles.json` → a flat list of **parts**: Kenney wall pieces, boxes, triangles, cylinders, quads, each with a place in the house's own frame, a **look** (which painted texture) and a **tint**. Also fences, yard/street props, terrace walls. |
| Build | `js/build.js` | three.js. Parts → painted triangles in one growable list → one `BufferGeometry` → one mesh, ONE material for everything. |

Oathwild's `render/town-draw.js` is now a thin walk over the town plan that calls `houseInput()` → `describeHouse()` →
`kit.addParts()` per house and merges each 48 m chunk into one mesh. The review page calls the very same functions.
`tests/same-house.test.mjs` walks every Larkford house through the game's path (the live planner) and the page's path
(the snapshot file the page opens, `data/larkford.json`) at all three qualities and compares every part; it also fails
if `town-draw.js` or `js/page.js` grows its own copy of the kit. Like Farhold importing proctown's planner, there is no
second copy to drift.

```js
import { loadHouseKit } from '.../housekit/js/build.js';
import { describeHouse, houseInput } from '.../housekit/js/describe.js';
const kit = await loadHouseKit({ quality });                    // styles + atlas + Kenney pieces, once
const sink = kit.sink();
const { house, ctx } = houseInput(planHouse, { yards: plan.yards, heightAt: T.heightAt, quality });
const d = describeHouse(house, kit.S, ctx);                     // d.parts, d.look (what was rolled), d.smoke (chimney tops)
kit.addParts(sink, d.parts, { at: house.at, facing: house.facing, y0: house.floorY });
scene.add(new THREE.Mesh(sink.geometry(), kit.material));
```

A **house record**: `{ at:[x,z], w, d, facing, cells:[wide,deep], storeys, floorY, baseY, style, roof (0-3), plaster (0-3),
door:{cell, at}, shop, jetty, chimney, seed }` + optional `trade`, `kind` (inn / tower / smithy / chapel), `roofKind`,
`ridge`, `pitch`. Front = local −z; one kit cell = 3 m wide and one storey tall.

## Styles as data (`data/styles.json`)

Every knob has a reader: `tests/describe.test.mjs` moves each one to an odd value and checks the houses change (rule 32)
— it found and removed six dead knobs while this was built.

- **families** — the Kenney Fantasy Town wall pieces per storey (picked by seed) and which palette square of a piece is
  which **role**: `wall` (the panel), `frame` (the beams round it), `door`, `quoin` (stone dressings), `trim`
  (anything standing out of the wall: shutters, sills).
- **styles** — Half-timbered, Stone, Plastered, Wooden cabin: the look of each role, wall colours (a plan house's
  `plaster` 0-3 picks one), door and shutter paints, base course, its roof kinds (a plan house's `roof` 0-3), and the
  chance of every decoration.
- **roofs** — clay tiles, slate, wood shingles, thatch: thickness, eaves, overhang, pitch range, ridge (roll / board /
  thick thatch roll), finials.
- **decoSizes**, **jetty**, **trades** (the sign each shop shows), **signCells** (which emblem sits where on the atlas),
  **quality** (Low halves decorations and swaps fancy windows, High adds more side windows and flowers),
  **kitCells** (palette square → look for props), **props**, **fences**, **landmarks** (inn, watch tower, smithy with an
  open forge front, chapel with a bell cote and a rose window).
- **looks** — atlas texture per look and how it is laid on: `wrap` (repeats both ways, in metres), `band` (one beam
  across the face: its painted borders run along the beam's edges, the grain along its length — posts too), `fit`
  (a whole picture, the shop signs). Read by `js/build.js`.

## Round 2 (2026-11-28): reusable kit, more variety

Owner, 2026-11-28: *"Continue improving the building kit … I would like to use these for other games too."*

- **Public entry point** `js/housekit.js` (above) over a new pure planner `js/layout.js`: streets laid out the way a
  town does it (terraces, alleys, fenced yards with the culture's clutter, props in the alleys, lamps, the lane as ONE
  piece following the ground), a house record from a short spec, collision boxes for houses, fences, solid props and
  bridge rails/posts. Nothing in `housekit/js` imports a game (`tests/layout.test.mjs` checks).
- **Two new styles:** *Stone & timber* (stone ground floor with lintels, half-timbered plaster storeys above — the
  `upper` knob: a style can build its upper storeys in another style) and *Fisher's cottage* (painted boards in sea
  colours, thatch, nets drying on a blank side wall, crossed oars).
- **Four cultures** (`cultures` in styles.json) a game picks for a village: *Timber village* (thatch, hedges, hay
  stacks, hen coops), *Stone town* (slate, hipped roofs, stone walls, lamps, planters), *Fishing hamlet* (fisher
  cottages, a boardwalk lane, net racks, fish racks, boats on trestles, lobster pots, rope), *Market town* (shops, stalls,
  jetties, balconies, gablets). A culture weights the styles and roofs, recolours walls and shutters, makes decorations
  commoner or rarer, and picks the fences, yard and street props, the lane and the lamps. A single house can take a
  culture too (`culture` on a house; the page's "Culture" row).
- **Roofs:** hipped roofs (four slabs down to the eaves, rolls over the hips; a square house gets a pyramid), gablets
  (a little gable standing on the front eave over the door, with an attic window), chunky **bargeboards** along every
  gable edge (chunky painted borders), weather vanes on ridge ends.
- **Walls:** stone **lintels** with a keystone over plain windows on stone / plaster storeys, clay **door pots** with
  flowers at street level, fishing nets and oars on blank side walls.
- **New props:** well (with winch, bucket and a little roof), haystack, net rack, fish rack, upturned boat on trestles,
  lobster pots, rope coil, stone planter, signpost.
- **Bridges** (`describeBridge`, README Next of round 1): wooden (one planked deck piece on stringers, trestle bents with
  braces down to the water, post-and-rail railing) and stone (one arched body with 1-4 arches cut out, parapets with a
  cap, newel posts with lanterns). Deck, parapets and rails each follow the hump as ONE piece, so there are no joints to
  flicker. **Oathwild's bridges** now use this atlas too: `render/bridge-draw.js` hands its unchanged bridge plans to the
  kit's builder (`bridgeParts()`), one mesh and the town's one material per bridge instead of four canvas-painted
  materials (the walked deck is the same plan, so nothing about walking changed).
- **Fix:** Kenney's plain wood wall (and its shutter / cross pieces) paints its panel with the palette's DOOR square, so
  wooden cabins showed big dark door-plank walls; `families.pieceCells` now paints that square as wall for those pieces.
- **Builder:** a `prism` shape (any outline stood up: hip slabs, arched bridge bodies, curved rails, lanes); `top` /
  `down` looks by which way a face points; flat faces now lay their boards along the part's own turn (a house at 30°
  keeps its porch planks square to it).

## Decorations (1d)

Window boxes with flowers · shutters in the house's own paint · hanging shop signs on iron arms showing the trade
(anvil, bottle, loaf, bed, bow, sword, boot, mug) · recessed porches with posts (inside the footprint, so the house's
collider still matches) · balconies with brackets and railings · dormer windows in long front roofs · jettied upper
floors with a bressumer beam and corbels · corner beams (timber; stone quoins on stone houses) and floor beams · gable
tie beam, king post and braces on timber gables · ivy climbing stone walls on the cell seams (never over a window) ·
lanterns on brackets by the door · rain barrels with down pipes and gutters, woodpiles under a lean-to (only where the
house has a back yard) · chimney stacks with caps and clay pots · ridge rolls / boards, iron finials · door frames, door
canopies on brackets, door steps · a stone base course round the walls · thatch as a roof kind · leaded glass in every
window · landmark bases. Yards: wood fences, hedges, low stone walls, gardens, washing lines, hen coops, woodpiles,
barrels, crates, carts, stalls, benches, the fountain, street lamps. Every one is laid on the painted atlas (rule 77).

**Nothing stands in the street:** below 2 m, nothing but steps, the base course, door frames and window boxes reaches more
than 0.45 m past a house front (`tests/describe.test.mjs`); porches are cut INTO the house; signs, lanterns, balconies
and jetties hang above head height. The server's colliders (town.js `boxes`) are unchanged.

## Textures (1e)

`tools/textures.json` lists 25 textures (17 + the 8 stone-style paintings of 2026-11-30, see "Stone styles"). **Codex paints every one** (art only — Codex writes no code here):

```
node housekit/tools/codex-textures.mjs [id…] [--again]      # → ref/<id>/painted.png (kept in git as painted.webp) (+ prompt, log); at most ~3 batches at once
node housekit/tools/build-atlas.mjs                         # → textures/atlas.webp (2048 × 3072), atlas-1024.webp (1024 × 1536), data/atlas.json — about 4 s
```

`build-atlas.mjs` (Node + Playwright's Chromium for the picture work; it replaced the Python `build-atlas.py` on 2026-11-30 — the Windows PC has no Python — with the same steps, checked to within 2/255 per square) crops each painting square, makes it repeat without a seam (a half-offset blend only where its own
edges don't already meet), evens out plaster and cloth so a tint reads as one colour, and wraps a 32 px gutter of its own
pixels round each square so mipmaps never bleed. `paintwood` is made from the planks painting (greyed, lightened) so
shutters and window boxes take their own paint colour. A texture Codex has not painted yet gets a flat stand-in and is
listed as MISSING (never shipped as art).

| Square | Painted | Square | Painted |
|---|---|---|---|
| plaster | Codex | thatch | Codex |
| timber (beam band) | Codex | cobbles | Codex |
| planks | Codex | door planks | Codex |
| stone blocks | Codex | leaded window | Codex |
| field stone | Codex | ivy | Codex |
| shingles | Codex | flowers | Codex |
| slate | Codex | shop signs (8 emblems) | Codex |
| clay tiles | Codex | iron, cloth | Codex |

**One material, one draw call a chunk.** The atlas squares can't repeat on their own with normal texture coordinates,
so `atlasMaterial()` adds a few lines to three's Lambert shader: each vertex carries its square (`tile` attribute) and
the fragment wraps the coordinates inside that square, picking the mip level from the unwrapped coordinates (no seams).
Texture coordinates are laid in metres from the house's floor line, so plaster and stone courses run on across
neighbouring pieces. Per-house colour = texture × vertex tint; the lowest 1.6 m of a house is painted a touch darker.

## The review page (1c)

- **One house** — Building (house, the one-storey cottage / long house / workshop, every landmark), or any of Larkford's houses straight from the
  game; style, wall colour, roof kind, wide / deep / storeys, slope of the ground, seed, shop trade, jetty, chimney.
  "This house rolled" lists every decoration and each chip switches it on or off.
- **Gallery** — every style with three seeds, plus the landmarks; step the seeds.
- **Street** — a street on a hill laid out by the kit's own planner through the public entry point (round 4; it was a
  hand-strung round-1 street): homes behind front yards, terraces with alleys a cart wide, detached ends, back yards,
  lamps; the description is shown under it.
- **Village** — a street built through the public entry point (`createHouseKit().build()`) from a description shown
  under it (copyable JSON): pick a culture, step the seed; houses, yards, props, lamps, the lane and a bridge over a brook;
  round 4: a market square off the street with shops round three sides.
- **Market** (round 4) — a market square with shop rows on three sides, a market street along its front and a street of
  homes behind it; market cross / well / fountain, flagstones / cobbles, culture, seed.
- **Bridge** — wooden or arched stone; length, width, hump, arches, rails / parapets on or off.
- **Walls & castles** (2026-11-30) — a walled hamlet / village / town on a hill built through `build({ streets, walls })`:
  pick the style (palisade, stone town wall, castle, ruin), size, seed; keep and bailey on / off; **Plan view** looks
  straight down and draws the wall line, the bailey, towers, gates and every house box (like a fortress-sim map). The
  tab's code is `js/page-walls.js`; `?mode=walls&wstyle=castle&wseed=5&wsize=town&wplan=1` opens a given one.
- **Pieces** — every wall piece of every style and every decoration and prop, one by one, labelled (labels are drawn over
  the 3D view; no browser tooltips).
- Quality Low / Medium / High, draw calls and triangles on screen and in the panel. Phone: 3D view on top, the panel below,
  the page is the one scroller (360 × 640 checked by `tests/shots.mjs`).

## Cost (1f)

Measured with `prototypes/oathwild/tests/ui/town-shots.mjs` (Larkford + Thornwatch, all 76 planned houses, their
yards, props and terrace walls; the town's own meshes only — trees, ground and people are not in these numbers):

| | Draw calls | Triangles | Materials | Texture memory |
|---|---|---|---|---|
| Before (Kenney palette, 2026-11-25 town round) | 41 (2 per 48 m chunk: town kit + clutter kit) | 217,430 | 2 | two 512² palettes |
| After, Medium | **23** (1 per chunk) | 264,968 (+22%: decorations, glass, roof undersides) | 1 | one 2048² atlas (~21 MB on the GPU with mips) |
| After, Low (phones on Low) | **23** | 205,822 (−5% on before) | 1 | the 1024² atlas (~5 MB) |

Draw calls nearly halve because every surface — walls, roofs, decorations, yard clutter, fences, lamps — is on one
material. The extra triangles are mostly window glass, roof undersides and the decorations; Low rolls half as many
decorations and uses the small atlas. On the page, every mode shows its own draw calls and triangles live.

### Round 2 cost (2026-11-28, `tests/cost.mjs`)

Houses only (no ground, trees, people), averaged over seeds 1-3 of a 72 m street; every place is ONE draw call (one mesh,
the one atlas material) — or one per chunk when the game asks for chunks.

| | Low | Medium | High |
|---|---|---|---|
| Larkford's 43 houses, round 1 → round 2 | 92,700 → 94,576 (+2%) | 136,566 → 140,816 (+3%) | 143,850 → 148,676 (+3%) |
| Timber village (~14 houses) | 35k (2,460 a house) | 48k (3,353) | 50k (3,504) |
| Stone town (~12 houses, 2-3 storeys) | 43k (3,668) | 61k (5,257) | 65k (5,555) |
| Fishing hamlet (~15 houses) | 37k (2,494) | 48k (3,243) | 50k (3,396) |
| Market town (~15 houses, 2-3 storeys) | 55k (3,587) | 76k (4,927) | 79k (5,170) |
| Bridge, 18 m | wood 1,856 · stone 860 triangles, 1 draw call each (same at every quality) | | |

Oathwild's bridges: 4 materials and up to 4 meshes a bridge before (canvas-painted wood / stone / paving + the Kenney
palette) → 1 mesh with the town's one material (the three bridges: 9 meshes → 3, the same 6,592 triangles; `tests/ui/bridge-shots.mjs`). Bridge stone is tinted a touch cooler than house stone.

## The arena (landmark piece, 2026-11-29)

Oathwild report #186: the arena became a building by the starting town instead of its own game mode, and the House Kit
stays the building kit for every game — so the arena is a kit piece. `js/arena.js` (pure, no three.js) turns
`data/arena.json` + a spot into parts on the kit's atlas and oriented colliders; `hk.arena(spec)` draws it as ONE mesh
on the towns' one material.

```js
const a = hk.arena({ at: [x, z], facing, y: groundY, radius: 22, height: 9 });   // all but `at` optional
scene.add(a.group);  a.boxes;   // ring wall segments, two gate towers, the closed gate: { kind, at, w, d, yaw, y0, y1 }
a.gate;              // { at, facing } — the spot in front of the gate, facing out: put your door / travel point here
// no three.js (a server): import { describeArena } from 'housekit/js/arena.js' → the same parts, boxes and gate
```

Outside: a stone ring on a field-stone base course (`wall.base.down` reaches into a slope), buttresses, blind arches,
battlements, a timber gallery with striped awnings round the top, and the gate between two towers (slate cone roofs,
banners, a raised portcullis, the dark passage behind). From above: stepped stone stands down to a sand floor. Every
number in `data/arena.json` has a reader and the ring is shut but for the gate (`tests/arena.test.mjs`). Oathwild
places it by Larkford through `js/world/arena-gate.js` (data only: the map place `larkford_arena`).

## Files

| Path | What |
|---|---|
| `js/housekit.js` | **the public entry point**: createHouseKit → build / house / street / bridge / names |
| `js/layout.js` | pure: describeLayout, planStreet (+ curved streets, fit, cells, coreAt for a game's own map), **planMarket**, houseRecord, houseBox, **houseBoxes**, **oneStoreyType**, **planFarm**, **colliderOf**, **fenceBox**, **boxesOverlap**, insideBox, toWorld |
| `js/describe.js` | pure: houseLook, **houseForm**, **fitForm**, describeHouse, describeFence, describeProp (+ propKinds), describeBridge, describeTerraceWall, houseFromKnobs, houseInput, familyCells, wheelBox |
| `js/roofs.js` | pure: **roof shapes** (shallow, flat + patio, mansard, saltbox, cross, turret) and the dressings (barrel tiles, sod tufts) — describeRoofShape, roofShapeOf, pickRoofShape, roofDressing, slopeSlab |
| `js/camp-pieces.js` | pure: **coast, camp and siege pieces** (CAMP_PIECES: lighthouse, ship-moored, stilt-house, tent, cookfire, trebuchet, mantlet, stake-barrier, shot-pile — 2026-12-17), merged into TRADE_PROPS |
| `js/fort-pieces.js` | pure: **fort and guild-town pieces** (FORT_PIECES: training-dummy, weapon-rack, archery-target, merchant-wagon — 2026-12-28, Far Wilds C5), merged into TRADE_PROPS |
| `js/trades.js` | pure: **trades & farm pieces** (TRADE_PROPS, their colliders tradePropBoxes) and **workyards** (industryList, planWorkyard) with `data/styles.json industry` |
| `js/page-trades.js` | the review page's Trades & farm tab |
| `js/settlement.js`, `data/settlements.json` | pure: **settlement presets** — planSettlement, checkSettlement, settlementList, isOpen, **settlementFromBuild** (any town's lots + anchors; `fromBuild` table); the four presets, anchor types, vehicle sizes |
| `js/page-settle.js` | the review page's Settlements tab |
| `js/frontier.js`, `js/page-frontier.js` | H9: the frontier buildings (describePrefab, prefabBoxes), building sites (siteState, siteParts, siteBoxes, partShown, STAGES), FRONTIER_PIECES; the review page's Frontier tab |
| `tools/paint-frontier.mjs` | H9: the frontier atlas squares painted in code (panel, metal roof, concrete, steel, roller door, solar, light strip) |
| `js/stones.js` | pure: **stone styles** — houseStone, stoneDef, restoneParts, stoneStyles, stoneIds (with `data/styles.json stones`) |
| `js/castle.js` | pure: **describeCastle**, describeWalls (the `build({ walls, castles })` step), outlineRing, castleStyle(s), insidePoly, offsetPoly, boxCorners, boxesOverlap — with `data/castle.json` |
| `js/build.js` | three.js: loadHouseKit, atlasMaterial, kitPiece, the triangle sink, houseMesh |
| `js/kenney-palette.js` | the old repainted Kenney palette + loader, kept for Oathwild's bridge posts |
| `js/page.js`, `index.html`, `housekit.css` | the review page (`js/page-walls.js`: the Walls & castles tab) |
| `data/styles.json` | every knob |
| `data/castle.json` | walls, towers, gates, keeps, baileys: every knob per style |
| `data/atlas.json`, `textures/atlas*.webp` | written by `tools/build-atlas.mjs` |
| `data/larkford.json` | Larkford's houses as the game hands them to the kit (`tools/snap-town.mjs`) |
| `tools/` | `textures.json` + `codex-textures.mjs` (Codex), `build-atlas.mjs`, `snap-town.mjs` |
| `ref/<id>/` | Codex's paintings, prompts and logs |
| `js/roads.js`, `js/envelope.js`, `js/town.js`, `js/decor.js`, `js/decor-biome.js` | the road network rule + tiers + junction pieces; a house's real reach + party walls + roofClashes; planTown; decoration slots; filling them from the Biome Kit (browser) |
| `js/page-city.js` | the review page's City tab |
| `tests/` | `roads-roofs.test.mjs` (no stray road, no roof clipping, city, walls' gates), `views.mjs` (the page's views as descriptions), `describe.test.mjs`, `same-house.test.mjs`, `layout.test.mjs` (node), `shots.mjs` (page pictures, desktop + phone), `coplanar.mjs` (no two faces in one plane), `round4-shots.mjs` (round 4 pictures on the GPU: street, village, market, signs), `look.mjs` (one view from chosen cameras) |
| `shots/` | before / after pictures of the page for each round |

Tests: `node --test housekit/tests/*.test.mjs` (~9 s; part of the root `npm run test:unit`) — the two knob sweeps ("every knob in styles.json has a reader" ~9 min, "every number in castle.json" ~36 s) run only with `HOUSEKIT_FULL=1`: run them after adding knobs · settlements: `tests/settlement.test.mjs`, pictures `tests/settle-shots.mjs` · pictures: `flock /tmp/oathwild-browser.lock node housekit/tests/shots.mjs`
· faces in one plane: `flock /tmp/oathwild-browser.lock node housekit/tests/coplanar.mjs larkford` (and `arena_court`, `kit`)
· the game: `prototypes/oathwild/tests/ui/town-shots.mjs`.

Credits: Kenney Fantasy Town Kit and Survival Kit (CC0, already in `shared/credits.json`). The textures are Codex's.

## Paintings wanted (Codex, later — art only)

- **settlement sign emblems** (2026-12-01) — the new shops borrow emblems: general store a barrel, seed shop and feed store
  a sheaf, clinic a bottle, garage an anvil. A third sign sheet (`signs3`) with a shopping basket, a seed packet, a feed
  sack, a mortar and leaf (clinic), a wrench and a fuel drop would make them read at a glance.

The new pieces use the existing atlas squares; these would lift them further (add to `tools/textures.json`, then
`tools/codex-textures.mjs` + `tools/build-atlas.mjs`):

- **net** — knotted fishing net, diamond mesh of tan cord on transparent-looking dark gaps, a cork float row; classic MMO painted style, big
  readable knots (nets on walls and racks use tinted `cloth` cords today).
- **rope** — a coil seen from above and coiled rope along a band (rope coils use `cloth`).
- **brick** — warm red brick courses with pale mortar and a few darker headers, for a brick-town culture.
- **dirt lane** — packed earth with wheel ruts, pebbles and grass at the edges (lanes are cobbles or planks today).
- **painted boards** — horizontal clapboard (shiplap) with strong shadow lines under each board; the fisher cottages use
  the greyed planks (`paintwood`) and would read better as clapboard.

## More bridge kinds (2026-11-30, for Net Kit)

Owner: *"I want to use the bridges from the House Kit, but add more varieties of similar style."* Nine more kinds on the
same atlas, through the same call (`describeBridge(b, S)` hands them to `js/bridges.js`; numbers in `js/bridge-data.js`,
a game overrides any of them under its own `styles.bridges.<kind>`). Wood and stone are untouched.

| `kind` | What is drawn |
|---|---|
| `covered` | planked deck under a shingled gable roof, board sides with a window strip, stone abutments (+ a pier every 9 m) |
| `trestle` | tall narrow deck on battered timber bents, a tie and an X brace per tier, stone footings |
| `footbridge` | sagging plank walk on two logs, four end posts, two rope hand-lines each side with rope hangers |
| `stepping` | flat-topped stones a stride apart; their tops are the walked line, ramped to the banks |
| `ford` | a paved bed dipping under the water (the walked line), marker stakes both sides |
| `viaduct` | many tall arches, pointed cutwaters with cap stones on every pier, parapets |
| `humpback` | one steep arch (hump at most 12% of the span, so it stays walkable), voussoir ring on both faces, low parapets |
| `drawbridge` | plank leaf with iron straps hinged at `b` between two stone pillars, chains, a landing at `a`; `raised: true` stands it up (a collider shuts the way, the walked line stops at the landing) |
| `culvert` | the road over a small stream on a stone fill with one low arch (`hole` m) and kerb stones |

Every kind returns what `describeBridge` always returned (`parts`, `boxes`, `deck` = the walked line, `width`,
`length`, `clear`) plus `kind` and `label`. `tests/bridges.test.mjs`: deck continuous and on the banks, the deck line
IS the drawn top (no gap or seam), rails / parapets / kerbs end to end, colliders round drawn parts. Seen side by side
on Net Kit's Bridge kinds tab (`netkit/`), which also picks the kind for every road / water crossing by itself.

## Flat-deck and wide-span bridges (2026-12-08)

Owner: *"I also want to create a few more bridge styles: rectangular, and wider styles for wide spans."* Five more kinds,
same atlas, same call (`describeBridge(b, S)` → `js/bridges.js`, numbers in `js/bridge-data.js`). Sizes follow the
span (piers / arches per metre) and `width` (a game passes its road's width + a margin; Net Kit passes tier width + 0.6 m).
The deck's ends are exactly `ya` / `yb` at `a` / `b` (rule 24), the deck line is the drawn top, rails / parapets
run end to end, every collider is round something drawn. `lod: 1` leaves out small parts (braces, knee braces, ties,
arch rings, cutwater caps, lamps, mid rails, footings, pillar caps — `BRIDGE_DETAIL`); colliders and the deck never
change, so a far-away copy can use it.

| `kind` | What is drawn | Sizes |
|---|---|---|
| `flat-timber` | level plank deck on two stringers, square timber bents (two posts + cap beam, a brace when tall), stone sills at the ends, square-sawn rails with a mid rail | a bent every 3.6 m; 3.2 m wide by default |
| `flat-stone` | level slab deck (flagstone top) on square ashlar piers with flat caps, abutments, a straight parapet with a cap, square end pillars a little taller | a pier every 5 m; 4.2 m |
| `multi-arch` | 3-5 round arches (more on a longer span, never an opening under 2.2 m), voussoir rings both faces, pointed cutwaters with caps on every pier, a gentle hump (≤ 0.6 m, 2.5 % of the span), parapets | `archCount(L, B)`; 5.2 m |
| `long-trestle` | level deck on two heavy side girders + a middle stringer, pile piers of four square posts with a cap beam, X braces across, knee braces up to the girders, a tie when tall, stone footings and abutments, square rails | a pier every 6 m; 4.2 m |
| `wide-road` | two carts wide: low segmental arches (1-4 by span), rings, cutwaters, broad parapets, raised flagstone footways inside them, lamps at both ends and over every pier, cobbled middle | an arch per ~11 m; 8 m |

Triangles (one mesh, one material each), measured on the page at a 30 m span, 7.6 m wide (the flat kinds at their
longest: flat timber 16 m, flat stone 24 m): flat timber 1,356, flat stone 1,196, multi-arch 2,240, long timber 3,080,
wide road 2,400; with `lod: 1` 1,056 / 1,148 / 1,392 / 2,112 / 1,712.
**Tests** (`tests/bridges.test.mjs`, 19 in all): the nine-kind checks now cover these five too; every new kind builds
for spans 6-60 m at road widths 3.5-7.6 m with the deck's ends on the road (± 2 cm), points ≤ 1 m apart and never
steeper than 1 in 6, flat kinds level; multi-arch 3 → 5 arches as the span grows, wide road more arches and segmental
(rise under ¾ of the half opening), footways + lamps; pier rows grow with the span; `lod: 1` keeps every collider and
the deck. **Page:** the **All bridges** tab — every kind (16) side by side over its own water at one span (slider
6-60 m; each kind keeps to the spans it is built for), Road (track / road / highway → width), Detail (near / far), a road
strip on both banks at the deck's ends, tap a kind to fly to it (its size, arches, triangles and when the Net Kit picks
it). `?mode=bridges&bspan=30&btier=highway&bfocus=wide-road`. Pictures: `shots/bridges/` (`node housekit/tests/bridges-shots.mjs`).

## Parked / not done

- **Settlements (2026-12-01):** the presets are fixed maps (the seed changes the looks, not the layout; the market town's
  houses come from the street planner) — a generator that grows a farming village of any size is the next step. Vehicles
  are checked driving straight along roads and drives and standing in their bays; turning at junctions and into drives
  (swept turns) is the game's own. Anchor schedules are opening hours per lot; who goes where hour by hour (an NPC's day)
  is the Schedule Kit's (2026-12-04, `schedulekit/`). The 3D buildings are the kit's medieval-styled ones (a top-down pixel game draws its own art from the
  footprints, roads and anchors). Interior anchors (counter, bed, table) are not given: a door anchor is where a game's
  interior starts.

- **Roof styles / trades (2026-11-30):** the town planner does not place workyards on its own yet (it has the list:
  `hk.names().workyards`; the planner helper owns that). Workyard plots are flat-ground plots (the building takes the
  ground under it; yard pieces sit on `groundAt` at their centre). Old barrel tiles cost ~6k triangles a house on Medium.
  The charcoal kiln and forge chimney give no smoke points yet (`town.smoke` is chimneys only; the kiln's tag is
  `kiln smoke`). Mansard and saltbox roofs take no gablets / weather vanes.

- **Roads / towns (2026-11-30):** planTown lays a straight grid (main street, square branches, parallel back lanes) with
  a little jitter — no winding or radial old-town streets yet (curved streets work in planStreet: a game passes `pts`).
  Junction pieces assume straight stretches where streets meet; two curved kit streets meeting on a bend are not pieced.
  No distance LOD for houses at city scale (48 m chunks only; the 8× town draws ~310 calls with its planting). The planted
  trees' colliders are in `planDecor().colliders`, not in `build().boxes`. "A rare stall at a junction" was not added:
  general streets simply have none. Oathwild draws its own worn-in roads, so its town lanes were joined up instead of
  ending in turning circles.
- **Walls:** a game still has to make the wall walk and the stairs walkable (`walkTop` and `stairs` are given; the kit's
  colliders only block). Towers and the keep are solid (no rooms inside). A round tower's collider is one box 0.8 × its
  diameter (plus `r` for a game with circle colliders). The wall's line is star-shaped round the town's middle, so a
  crescent or L-shaped town gets a fatter wall than it needs; a river or cliff edge does not stop a wall yet (no `skip`
  area). Two roads that leave close together (a junction just outside) get ONE gate and the other is walled off —
  Oathwild works round it by putting the junction inside (`junction` in its data); a kit fix would bend the line out
  past where the roads part. The keep picks the highest free ground anywhere, even 90 m off (Oathwild's Thornwatch), and
  drags the wall with it — a `keep.reach` limit is wanted. Gates take the style's width; a game with wider roads widens
  it in a copy of castle.json (a per-road width is wanted).
- `js/kenney-palette.js` is no longer used by anything that draws (bridges moved to the atlas 2026-11-28); kept because
  `town-draw.js` still re-exports it — remove both once nothing imports them.
- Splat Town builds its streets through the kit and so picked up front yards; it was not looked at (left alone on purpose).
- Front-yard hedges are the culture's full 1.3 m hedge; a low clipped hedge would be a new fence kind.
- Open bays are closed by a rail or counter in every landmark that has one (so the footprint is one honest collider).
  Walk-in bays work in the kit (`houseBoxes` gives the bay's walls) but a game must then raise its walked floor to the
  bay floor (the plinth top); Oathwild's ground does not do that yet, so its bays keep their rails.
- Kenney's wall pieces stay the base shapes (windows, doors, frames). If the owner wants chunkier classic-MMO-style shapes
  (thicker beams, bigger overhangs) the next step is our own wall pieces from data, replacing the `families` lists.

## History

- **2026-12-29 (Far Wilds R1, #343 + #366)** — `js/pieces.js` lists every wall piece a building family can ask for (the wide-doorway wall was never loaded, so inns, stables, mills, breweries and theatres had a door with no wall round it; `tests/doors.test.mjs`). Raised bridge ends can carry a ramp down to the bank (slope 0.3), switched on by the realm's `bridgeRamps`.

- **2026-12-28** — Far Wilds C5: growing presets `stockade-fort` and `guild-town` (every hall from tier 1, stable lot ids), pieces `training-dummy`, `weapon-rack`, `archery-target`, `merchant-wagon` (`js/fort-pieces.js`), hall signs `weaponsmaster` / `arcanist` / `shrine`, ring cultures `redrock`, `highland`, `saltpan`, `ashen`, `gloam` (+ `landmarkStyles`), `planSettlement({ culture })` and `cultureStyles`; `tests/fort-town.test.mjs`.
- **2026-12-25** — Cairnhollow R4a: siege pieces `battering-ram` and `ballista`.
- **2026-12-25** — Cairnhollow: a water mill wheel — `water-wheel` (frame, bearings, flume) and `water-wheel-rotor` (the turning wheel, `WHEEL` numbers shared), camp pieces, colliders = drawn.
- **2026-12-18** — Crownmarch R9: late-age landmarks (`js/late.js`: factory, advlab, sparkworks, bombworks, helipad, robotworks, lighttower, atomplant, sunplant, starfurnace, startower, riftengine, plantyard — each a building site too), fifteen weapon tops on grid towers (`js/tower-tops.js`, `[i, j, style, top, yaw]`, heads apart), wall tiers 4-5 (`steel`, `energy`, grid only), the `glow` look (flag 128, shader v6), `sphere` / `torus` shapes, stone `brick`, frontier `flats` + `civic-hall`, the Late ages tab, `tests/late.test.mjs`.
- **2026-12-17** — Crownmarch R2: walls, gates, watch towers and roads laid on a grid (`describeGridFort`, `gridGateLeaf`, `describeGridRoads`, `build({ grid })`, section "Walls and roads on a grid", `tests/grid-fort.test.mjs`); a settlers' `wagon` camp piece.
- **2026-12-17** — Wyrmroad R6b: **coast, camp and siege pieces** (`js/camp-pieces.js`: lighthouse, ship-moored, stilt-house, tent ridge / bell / pavilion, cookfire, trebuchet cocked / loosed, mantlet, stake-barrier, shot-pile; colliders = drawn), the review page's **Coast, camp & siege** group and the `&tfocus=<n>` close-up link on every Trades group.
- **2026-12-15** — Tools overhaul T5: **Day / Dusk / Night** in the header (☰ on a phone; `js/light.js`: sky, fill, sun and the kit's own night windows through `setNight`; `?light=`, kept per device); the ground no longer ends at each tab's patch: an apron from the patch's exact edge out under the haze (only outside the patch, so never through a brook, moat or hill). `tests/light.test.mjs`.
- **2026-12-15** — Tools overhaul T3: the page is on the shared 3D stage (`shared/tool-stage.js`: sky dome, soft environment light, `PCFShadowMap` per lessons rule 95, Reset view, stats pill, Picture quality + Full screen in ☰); softer grass on the review page.
- 2026-11-26 — round 1: the house builder moved out of Oathwild into the kit; Codex-painted atlas, one material.
- 2026-11-28 — round 2: public entry point, two styles, four cultures, hipped roofs, gablets, bridges on the atlas.
- 2026-11-29 — round 3: the landmarks became Oathwild's real town buildings (inn, smithy, tower, chapel, stable, water
  mill, lodges, cabins; #183 the premade models are gone), new landmarks (water mill, stable, farm shed, hay store) with
  rails / counters across open bays, one-storey cottage / workshop / long house types (#182), farms with an open gate,
  a track to the road and a hay store (#179), cultures vale town + forest hold, one culture per Oathwild town;
  houseBoxes / oneStoreyType / planFarm / fitForm for any game.
- 2026-11-29 — `bridgeGroundClear()` (and `describeBridge().clear`) tells a game where its ground must stay 15 cm under a
  bridge deck, so road ends graded to the deck no longer flicker through the planks (Oathwild #178).
- 2026-11-30 — round 4: front yards (picket fence / hedge / wall, open gate, flagstone path, garden beds) before every
  home, 5.5 m lanes, alleys a cart wide, detached ends, shared side fences, farms kept clear; shop signs on brackets 1.15 m
  out with a board per trade (shape + paint), sign posts for one-storey shops with a front yard; shop fronts; market
  streets; market squares (`markets[]`, `planMarket`, market stall + market cross props); page: Street on the kit planner,
  Village with a square, a Market tab.
- 2026-11-30 — Oathwild's towns moved onto the kit's planner: planStreet learnt curved streets, `fit()`, per-street
  `cells`, `coreAt`, `lane: false`; planMarket `fit()`, `centreAt`, the stall list; one-storey houses always typed; a
  cart-wide gap after a refused plot; narrower shops before giving up an edge.
- 2026-11-30 — walls, keeps and castles (`js/castle.js`, `data/castle.json`): a town wall that hugs the town (not a circle),
  towers, gatehouses on every road, wall walk, steps, slope steps; keeps in their own bailey with kit buildings; palisade /
  stone town / castle / ruin; `build({ walls, castles })`, `hk.castle()`; the page's Walls & castles tab with a plan view.
- 2026-11-30 — roads, roofs and whole towns: js/roads.js (connectRoads, junction pieces, turning circles, roadIssues), road tiers, js/envelope.js (real roof reach, party walls, roofClashes), js/town.js planTown + the City tab, js/decor.js + js/decor-biome.js (decoration slots from the Biome Kit), roads through every gate and the keep's track; Oathwild's stray lanes joined up.
- 2026-11-30 — roof styles (barrel / old barrel / sod / lead-ridged slate; shallow, low hip, flat + patio, mansard, saltbox,
  cross gable, turret), Southern coast culture, trades & farm pieces, trade buildings, workyards, `signs2`; atlas 2048 × 3584;
  page: Roof shape row, Trades & farm tab; tests/roofs.test.mjs, tests/trades.test.mjs.
- 2026-11-30 — stone styles: eight stones (six new Codex paintings + trim and flagstone squares) as data (`stones`),
  picked per house / culture / style / castle; the atlas grew to 2048 × 3072; `tools/build-atlas.mjs` replaced the Python
  builder; Stone chips on the page.
- 2026-12-01 — settlement presets (`js/settlement.js`, `data/settlements.json`, `hk.settlement()`): farming village,
  farmstead, market town, frontier outpost with typed activity anchors, opening hours, patrols and vehicle checks; drives
  and pads in `describeLayout`; pieces silo, chicken coop, fuel pump, fuel canopy, mailbox, drive gate, shipping bin,
  loading dock, notice board; landmarks barn, garage, town hall; trades general store, seeds, feed, clinic, garage
  (`random: false`); the Settlements tab; tests/settlement.test.mjs. House Kit tests joined `npm run test:unit` (the two
  knob sweeps behind `HOUSEKIT_FULL=1`).
- 2026-12-12 — H10 (Farhaul): `frontier-camp` preset (the outer-ring outpost, three tiers); the farming village grows in three tiers (default = the whole village, unchanged); tests.
- 2026-12-12 — H9 (Farhaul): the frontier culture (prefab style, 18 frontier buildings incl. towers, 10 pieces), metal roofs, 7 code-painted atlas squares (atlas 2048 × 4096), growth tiers in the presets + the Landing (`frontier-town`), building sites in five stages (per-house clip in the one material, shader v5, light strips that glow), the Frontier tab, tests/frontier.test.mjs; Realm Kit grows a placed town.
