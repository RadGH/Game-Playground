# Road Kit (`roadkit/`) — streets, junctions, highways and traffic

**Status:** new kit, 2026-12-27, all five rounds done (R1-R5). R1: twelve road kinds with wide US lanes, free-placed curves with a bend handle,
junctions built from whatever meets (any angle, 3-6 legs, roundabouts), stop signs / all-way stops / signals chosen
automatically, grade-fitted profiles, street furniture and signs, a demo town with top-down and drive cameras. R2: roads
pass over and under each other; bridges by span (steel girders, concrete box girders, steel trusses, concrete arches,
suspension bridges); tunnels with portals, lit tubes and jet fans; ramps on flow nodes with added lanes and tapers,
gores with chevrons; six interchanges built in one action (diamond, single-point, partial cloverleaf, full cloverleaf
with collector roads, trumpet, four-level stack); gantries with green guide signs, exit numbers, EXIT ONLY panels, gore
signs, route shields, mile markers, sound walls. R3: real traffic — a lane graph (every lane, every turn, merges,
lane drops, roundabout rings, conflicts), car following (IDM), lane changes (MOBIL), actuated signals with protected
and permitted lefts and walk phases, all-way stops in arrival order, stop signs and yields, right on red, routing by
travel time that follows congestion; eight vehicle kinds with brake lights, indicators and headlights; pedestrians on
the walk signal; a congestion overlay; it runs in a Web Worker. R4: a Transit Kit freight line crosses the demo
country at grade: crossing panels, signal masts with flashing lights and gates, advance warning signs; cars wait while a
train passes (the signalled rail network itself is in the Transit Kit: `../transitkit/network.html`). R5: drive a car
(Drive Kit's arcade car, on the road surface) or walk the sidewalks from a third-person camera; top-down with zoom and
tilt to straight down; day / dusk / night, wet roads; the Graphics menu with a frame-time readout; a look pass at real
sizes (it found bridge abutments and pier caps floating in the sky — a height given twice — now fixed). R6 (look round
before the owner's first look): shaped vehicle bodies with glass, wheels in arches, trim and lamps, believable US
colours; green guide signs with shields, arrows, EXIT tabs and EXIT ONLY panels, lit at night; tunnel portals cut into
the hill (headwall with name plate, wing walls, the ground kept off the opening); street-name sign backs no longer
fly across the map; striped gate arms across their own lanes; Tree Kit street trees; suburban houses, main-street
shops and strip malls with parking lots; darker weathered freeway concrete; full-size signals with glows; brighter
nights (headlights, lamp pools, lit signs). Sandbox experiment, not published.
**Play:** `http://localhost:8401/roadkit/` (dev). `?demo=0` starts empty, `?kind=avenue` picks a kind, `?cam=overhead`
or `?cam=chase`, `?at=900,800` looks at a spot, `?time=0.9` (0..1, 0.5 = noon), `?scene=interchanges` (the gallery: one of each
interchange on open ground; `&ic=stack` starts at one).
**Next:** a real-phone frame check (the phone pictures are a phone-sized desktop browser); lanes for turn bays; reflections on wet roads (today: darker, shinier asphalt and brighter lamp pools); a game wiring it in (Railbloom's road layer, a street-level game).
**Parked:** parking manoeuvres and on-street parked cars, cyclists, a deliberately badly signalled rail junction to show a deadlock (the rule tested is that a well signalled one never deadlocks).

The owner (2026-12-27): *"Create a new Roads kit for use in games like cities skylines or grand theft auto:
Intersections, crosswalks, on ramps, highways, alleys, dirt roads, overpasses, bridges, tunnels, complex exchanges like
diamond and cover leaf. Real traffic simulation. Tend toward Wide roads, don't get too narrow. Should be usable in a
third person game or a top down one. No grid, free placement, bending and flexing, USA style decorations and necessary
signage, traffic signals, train crossings, and anything else that might be useful. … Prioritize visuals and realistic feel"*

## Units and conventions

- **Metres**, y up. x / z on the ground. (Transit Kit works in 16 m tiles; Road Kit hands it tiles where it borrows its
  math and turns the answers back into metres.)
- **Heading:** radians, 0 = +x, increasing toward +z, as in Transit Kit: the direction is `(cos h, sin h)`; the
  driver's **right** is `(−sin h, cos h)` = **+offset**. Traffic drives on the right.
- A road's **cross-section** is a list of bands from its left edge to its right edge (`data/kinds.json`); `dir` +1 =
  traffic along the road, −1 = against it, 0 = both (a centre turn lane).

## The kinds (`data/kinds.json`)

| Kind | Lanes | Width | mph | Max grade | Min radius | Look |
|---|---|---|---|---|---|---|
| Alley | 2 × 2.8 m shared | 6.5 m | 15 | 12% | 8 m | concrete, gutters |
| Dirt road | 2 × 3.4 m | 8.6 m | 25 | 12% | 14 m | packed earth, ruts, grassy edges, fences, mailboxes |
| Gravel road | 2 × 3.6 m | 8.8 m | 35 | 10% | 18 m | gravel, delineators |
| Two-lane street | 2 × 3.6 + parking 2.2 | 19.7 m | 25 | 8% | 14 m | curbs, gutters, tree lawns, sidewalks |
| Collector with parking | 2 × 3.6 + turn lane 3.6 + parking 2.5 | 23.3 m | 30 | 7% | 25 m | bus stops |
| Avenue | 2 + 2 × 3.6 + turn lane 3.6 | 25.2 m | 35 | 6% | 40 m | 3 m sidewalks |
| Boulevard | 2 + 2 × 3.6, 5.4 m median with trees, parking | 44.5 m | 35 | 6% | 45 m | trees in the median and lawns |
| One-way street | 3 × 3.6 + parking both sides | 23.2 m | 30 | 7% | 25 m | one-way signs at junctions |
| Rural highway | 2 × 3.6 + 2.4 m shoulders | 14.4 m | 55 | 6% | 120 m | rumble strips, passing / no-passing centre line |
| Divided highway | 2 + 2 × 3.7, grass median | 35.2 m | 60 | 5% | 200 m | sunken median |
| Freeway | 2-4 + 2-4 × 3.7, barrier median | 35.0 m (3+3) | 65 | 4% | 260 m | concrete panels, jersey barrier, high-mast lights |
| Ramp | 1-2 × 3.7 | 9.8 m | 40 | 6% | 45 m | drawn over what it overlaps |

## The pure API

```js
import { createRoadNetwork } from '../../roadkit/js/network.js';
const net = createRoadNetwork(json?, { groundAt(x, z), waterAt(x, z) /* → water surface or false */ });
net.preview({ from: {x, z}, to: {x, z}, via?: {x, z}, kind, lanes?, cross: 'auto' })   // → { ok, why?, samples, profile, crossings, ends }
net.addRoad({ from, to, via?, kind, lanes?, name?, route?, cross: 'auto' | 'junction' | 'over' | 'under' })   // → { ok, why?, edges, nodes }
net.addRoundabout({ x, z, r })      // legs laid to it later end on its ring
net.removeEdge(id)                  // the two halves of a road join again when a junction goes away
net.setControl(nodeId, 'signal' | 'allstop' | 'stop-minor' | 'none' | null)   // null = automatic again
net.nodes() / net.edges() / net.legs(nodeId) / net.nearest(x, z, maxDist) / net.pointAt(edge, s) / net.toJSON()
```

- **Ends:** an end near a node joins it (a lone road end is continued smoothly, same heading); an end on a road's middle
  splits that road (a T junction, at any angle down to 25°). Where the new road crosses another it makes a junction when
  both are at grade and close in height, else it passes **over** (or **under**) on a bridge with 5 m clearance — always
  for a freeway, which has no level junctions.
- **Curves** (`js/curve.js`): Transit Kit's `planTrack` (arc + straight, Dubins between two headings) at the kind's
  design radius, stepping down to its minimum when the points need it; `via` is a bend handle the road passes through.
- **Profile** (`js/profile.js`): Transit Kit's `trackProfile` fits the ground at the kind's grade (bridges over water
  land on dry banks, tunnels where there's rock over them); pinned ends hold their height and the grade is kept from them;
  overpass / underpass constraints push the heights out in cones at the grade, rounded into a vertical curve. A road more
  than 5.5 m over the ground is a bridge, more than 10 m under it a tunnel.
- **Junctions** (`js/junction.js`, `junctionGeometry(net, node)`): legs sorted round the node; each pair of neighbours gets
  a curb return (fillet radius by kind) where their curb lines meet; each leg is trimmed where its returns end; the road
  surface is the outline (mouths + returns) fanned from the middle; sidewalks follow the returns; crosswalks
  (continental bars), stop bars and turn arrows sit on the legs. Roundabouts: a ring, an island with a truck apron,
  fillets from each leg into the ring, splitter islands.
- **Control** (`js/control.js`): the through road (the best-ranked straight pair) against the best of the rest: local
  streets → all-way stop (4 legs) or a stop on the side street; a busy road over a minor one → stops on the minor;
  two busy roads → signals. Changeable per junction.
- **Furniture** (`js/furniture.js`, `placeFurniture(net, geos, { school })`): street lights (staggered, the arm over the
  road), high masts on freeways, trees on lawns and medians, hydrants at the curb, mailboxes and delineators in the
  country, farm fences, guard rail where the road stands high, speed-limit and route signs past each junction, stop /
  yield / one-way / do-not-enter / no-left-turn / school / bus-stop signs, street-name blades, signal mast arms (span
  wire at country junctions) with a head per approach lane and walk heads at crosswalks.
- **Ground** (`js/shape.js`): `shapeGround(net)` presses the game's ground under the roads (flat bed, slopes 1 : 1.8 out);
  `surfaceQuery(net, groundAt).at(x, z)` → the top surface (deck, sidewalk or ground) for walkers and cars.
- **Geometry** (`js/build.js`): plain arrays per material, so tests can measure what is drawn.

## Grade separation and highways (R2)

- **Crossings:** `cross: 'auto'` makes a level junction only when both roads may have one and their heights are within
  3.5 m; otherwise the new road goes **over** (deck 7.2 m over the other road's surface: 5 m clearance + deck) or **under**.
  `'separate'` always passes over or under; `'over'` / `'under'` force it. The heights spread out at the kind's
  grade in cones, rounded into a vertical curve; a pinned end that can't reach says so ("start further away").
- **Ramps and flow nodes** (`js/interchange.js`): `attachRamp(net, { near, side, mode: 'exit' | 'entrance', aux })`
  splits a road with a **flow** node, gives that carriageway an **added lane** for `aux` metres before an exit / after an
  entrance (`lanes: [against, along]`; the cross-section keeps its centre divider at 0 so the shared lanes line up) and
  returns the pose of the added lane's centre. The ramp is laid from that pose (`from: { node, x, z, heading, off }`) and
  its lane continues the added lane exactly. Where the added lane ends, a **taper** node narrows it out over 90 m. Gores:
  a wide white line and chevrons in the wedge until the roads are 7.5 m apart.
- **Interchanges** (`buildInterchange(net, { type, at, size })`): **diamond** (two signalled terminals), **SPUI** (one
  signalled junction on the bridge deck, ramps sweeping in diagonally), **partial cloverleaf** (diamond exits, 180° loop
  entrances), **full cloverleaf** (collector-distributor roads beside the freeway, four 270° loops, four outer ramps), **trumpet**
  (a road ending near the freeway: two direct ramps, a flyover, a loop passing under its own approach), **four-level
  stack** (four right-turn ramps at ground level, four left-turn flyovers rounding the corner over the middle, each over
  the ones before: 14, 21, 28, 35 m). Every ramp passes over or under what it crosses.
- **Bridges** (`js/structures.js`, `bridgePlan` → `buildBridge`): by span — under 70 m steel girders; over water up to
  260 m a steel through-truss; a deep valley 110-300 m a concrete arch with spandrel columns; 300 m and more over water
  or a deep valley a suspension bridge (towers, main cables, hangers); otherwise a concrete box girder on tall piers. Ramps
  and flyovers: girders or box girders on piers. Changeable per road (`edge.bridge`). Abutments where a bridge meets the
  ground. **Tunnels:** a tiled tube with an arched ceiling, light strips, jet fans in pairs every 110 m, portals (pillars,
  lintel, coping, wing walls). A junction high over the ground gets a deck and piers (a SPUI).
- **Highway signs** (`placeFurniture`): two gantries before each exit (outside tunnels and deep cuts) with the exit's
  guide sign (where it goes, EXIT n tab, EXIT ONLY panel, arrows) and the through route's; an EXIT n gore sign; an
  interstate-style shield with its direction after each entrance (invented numbers only); reference markers every
  0.2 mile; sound walls where a freeway at grade passes within 220 m of town streets; high-mast lights.

## Traffic (R3)

```js
import { buildLaneGraph } from '../../roadkit/js/lanes.js';
import { createTraffic } from '../../roadkit/js/traffic.js';
const G = buildLaneGraph(net, geos);                 // geos: Map(node → junctionGeometry), e.g. layer.geos
const sim = createTraffic(net, G, { seed, target }); // target: how many vehicles (default ≈ one per 110 m of lane)
sim.step(dt); sim.poses() → { data: Float32Array (12 a vehicle), count }; sim.signal(node, leg, left); sim.walk(node, leg)
sim.peds(); sim.stats(); sim.overlay(); sim.check()
```

- **Lane graph** (`js/lanes.js`): a link per lane of every road (from where the junction ends, to its stop bar), a
  connector (a smooth curve) for every movement through a junction — right turns from the kerb lane into the kerb
  lane, lefts from the median lane, straight lanes from the kerb outward; a lane left over (the middle lane at a T) shares
  its neighbour's turns; no lefts where a sign forbids them. Joins, tapers and flow nodes continue lanes by position (a
  ramp's lane IS the added lane); a lane with nothing ahead is a **lane drop**. Roundabouts: one circulating lane
  (island on the left), entries merge into it, exits leave it. Conflicts: every pair of connectors that cross, or merge
  into one lane, with the distance to the crossing point on each.
- **Driving** (`js/traffic.js`): the Intelligent Driver Model; MOBIL lane changes with a must-change toward the lane
  the route needs (harder near the end, harder still at a lane drop); a driver who misses a turn re-plans from where the
  lane leads. A vehicle enters a junction only when its movement is allowed, nobody is on a crossing path short of the
  crossing point, and the far lane has room (don't block the box). Signals: two groups by axis, a protected left phase
  that only runs when someone waits for it, permitted lefts yield to oncoming traffic, gap-out after 7 s, 32 s at most,
  3.5 s yellow, 1.5 s all red, walk on the parallel green, right on red after a full stop. All-way stops in arrival
  order; stop signs yield to the main road; roundabout entries yield to the ring. Routing: quickest by time, the times
  measured from the traffic every 5 s. Sources and sinks: the map's road ends.
- **Drawn** (`js/vehicles.js`): car, SUV, pickup, van, bus, box truck, semi, police car, made in code, one instanced mesh
  each with its paint as the instance colour; brake lights, blinking indicators, headlights (and their pools on the road
  at night) as instanced lamps; pedestrians crossing at signalled crosswalks. **Congestion** (header): every lane
  coloured from green (at the limit) to red (stopped); tap a road for its vehicles, queue and speed.
- **Worker** (`js/traffic-worker.js`): the page sends the network's JSON; the worker builds the lanes and answers each
  step with poses, the signal lights, walk signals and pedestrians (the page runs it itself if workers fail).

## Level crossings (R4, `js/rail.js`)

`layRailLine(graph, net, T, { from, to })` lays a Transit Kit track (metres in, tiles inside) and finds every road it
crosses at grade; the rail is pinned 0.48 m under each road (the rail heads flush) and kept at its grade between.
`crossingActive(crossing, poses)`: a train within 1.4 tiles, or heading for it and under 25 s away. `railStopsFor(G,
crossings)` gives each lane its stop point (6.5 m before the rails); `createTraffic(…, { railStops })` + `sim.setRail(on)`
hold cars there while the lights are on (`sim.railRuns()` counts anyone crossing anyway: 0). Furniture: a mast per
approach (crossbuck, two alternating red flashers, a bell, a striped gate on paved roads, lowered 4 s after the lights
come on), the round RXR advance sign 110 m before. The page runs the trains (`buildDemoRail` in `js/demo.js`) and draws
Transit Kit's track, stations and trains scaled ×16.

## The three.js part

| Call | What |
|---|---|
| `createRoadLayer(THREE, net)` → `{ group, sync() }` | Road + junction meshes merged per 256 m chunk, one mesh per material; `sync()` rebuilds only what changed. |
| `buildProps(THREE, items, { atlas })` | Furniture models merged per material; signal lenses, walk heads, lamp heads and light pools instanced (`setSignals`, `setNight`). |
| `createSignAtlas(THREE)` | Every sign face painted in code on one growing atlas (stop, all-way, yield, speed, one-way, no left, do not enter, school, bus, route markers, interstate-style shields with invented numbers, street-name blades, guide signs, crossbucks…). |
| `roadMaterial(THREE, name)` | Shared materials: asphalt (grain, cracks, tar snakes; wheel paths darker by vertex colour), concrete panels, sidewalk slabs, curb, grass, gravel, dirt, deck, barrier, paint (worn), decals (patches, cuts, manholes, drains, oil stains). |

## The look round (R6)

| Point | What changed | Where |
|---|---|---|
| Vehicles | Lofted bodies (hood, raked windscreen, roof, boot; SUV, van, pickup bed, bus, box truck, semi cab + trailer), separate dark reflective glass, wheels with tyres, rims and hubs under black arch lips, bumpers, grille, plate, mirrors, lamps as shapes, police light bar. Paint weighted like a US car park (white, silver, grey, black, then blue, red, a few others). Three instanced meshes per kind (paint, detail, glass) sharing one matrix buffer; a small sky cube for reflections. | `js/carbody.js`, `js/vehicles.js` |
| Guide signs | Their own 4096 × 2048 picture so dozens fit readable: route shield + direction word, destination lines, lane arrows, EXIT ONLY band with its arrow, aluminium tray, stiffeners and a light bar; signs glow a little at night (retroreflective), guide signs more (lit). | `js/signs.js` `drawGuide`, `js/props.js` `signFace` |
| Tunnels | Headwall with the arched opening cut through it, a raised band, coping, pilasters, stepped wing walls, a bronze name plate; the ground keeps the tube covered (`shape.js` portals + "over" points) and is not drawn inside an opening (a discard volume in the ground shader, `view.js`); the hill casts shadows into the tube; the chase camera stays low under a hill. | `js/structures.js`, `js/shape.js`, `js/view.js`, `js/furniture.js` |
| Floating rectangles | The street-name signs on signal arms cloned their back AFTER `place()` had moved the front, so each back was turned about the world origin and flung up to 45 m high off the map. Cloned first now; a scan of every mesh vertex above the ground / road finds none. | `js/props.js` |
| Crossing gates | The light pools left the shared scratch object scaled 26 × 26, so every crossing flasher drew as a 7 m pink plank: reset. Gate arms: tapered, 45° red / white stripes 0.6 m, three lamps (tip steady, two flashing), counterweight, a mechanism cabinet on the approach side; flashers face both ways and alternate. | `js/props.js` |
| Trees | Street and median trees are Tree Kit trees (maple, oak, beech, birch), planted async through `makeForest`; code trees only if the Tree Kit fails to load. | `js/page.js` |
| Buildings | `town.js` rewritten: suburban houses (lap siding in nine colours, shuttered windows, porch, attached garage + driveway, shingled gables, chimney), main-street buildings (storefront bays, lettered sign band, striped awning, brick or stucco upper floors, cornice, rooftop unit), strip malls behind parking lots with painted stalls. One atlas painted in code + a lit-window twin. | `js/town.js`, `js/paint.js` `paintTownAtlas` |
| Concrete | Panel texture four panels tall (no 5 m repeat), darker base, stains, patches, cracks, dark sealed joints, polished wheel paths, a drip line; lane paint less worn, 16× anisotropic. | `js/paint.js`, `js/meshes.js`, `js/build.js` |
| Rail page | See the Transit Kit README (R6): rolling ground with Tree Kit woodlots, full-size signals with ladders, hooded lenses and glows (red / yellow / green), trucks + couplers + detail on every freight car, a six-axle road diesel, a wider block overlay. | `../transitkit/` |
| Night | Brighter, wider lamp pools; headlight beams and tail lights brighter; lit sign faces; signal glows. | `js/props.js`, `js/vehicles.js` |
| Signals | 12-inch lenses with 26 cm visors, backplates with a 6 cm retroreflective yellow border, glows round lit lenses. | `js/props.js` |
| Poles | Thin round things (poles, masts, posts) cast shadows but no longer receive them: a 12 cm shadow texel shaded them black all over. | `js/props.js` |

Pictures: `shots/r6-before-*.jpg` (earlier rounds' shots of the same things) and `shots/r6-after-*.jpg`.

## Roads from map data and buildings on footprints (R7, 2026-12-27, for Eugene Drive)

A game built on a real place (`prototypes/eugene/`, OpenStreetMap ways) lays its roads through the kit without
re-planning their shape:

| Call | What |
|---|---|
| `kindFromTags(tags, { urban, divided })` (`js/osm.js`) | a way's kit kind and lanes: `motorway` one-way → **motorway1** (new: one freeway carriageway), links → ramp, a one-way primary beside its twin → **carriage** (new: one side of a divided road), else oneway; two-way primaries → avenue / collector in town, **highway4** (new) / rural outside; residential → street; service → alley; tracks → gravel / dirt; foot and cycle ways → **path** (new: a 4 m paved path, rank −1, no signs); `lanes`, `lanes:forward/backward`, `oneway=-1`, bridge / tunnel / layer read |
| `solveHeights(lines, { groundAt, waterAt, report })` | one height solve for every road and rail line of an area: fitted to the ground and smoothed along the network (shared vertices share a height), a line drawn over another (higher layer, or a bridge over road / rail) lifted to clear it (7.2 m over roads, 7.5 m over rail) with the lift spread along everything joined to it at each kind's grade (embankments, ramps), bridge decks at least the straight line between their ends and 5 m over water, tunnels lowered instead; `report` gets every crossing and its clearance |
| `importWays(net, ways)` | polylines with heights → edges + nodes: junctions where ways share a vertex, every bend rounded into a tangent arc (`smoothPolyline`), span kinds from the tags and the ground, a shallow Y of one-way roads (a ramp leaving a freeway) as a **flow** node |
| `controlsFromMap(net, { signals, stops, allStops })` | the map's own signals and stop signs on the junctions (a busy junction with no signal in the data gets stops on the side road, never an invented signal) |
| `placeFurniture(…, { highway: { exitAt, through, routeOf } })` | real exit numbers and destinations on the gantries and gore signs, real places on the through signs, the route on the shields |
| `buildFootprints(list, { groundAt })` (`js/footprints.js`) | US buildings on real outlines: one quad per wall and band (ground floor / upper floors) repeating one bay × one storey of the facade atlas (`paint.js paintFacadeAtlas`: siding, brick, stucco, curtain wall, storefront, ribbon windows, metal, roll-up doors, doors, shingles, flat roof, balconies, stone), gable or hip roofs on near-rectangular houses, sheds, barns and churches, flat roofs with a parapet elsewhere, foundations down to the lowest ground; `footprints3d.js` `footprintMaterial` (one program, lit windows at night with some bays dark) |

Also: `legs()` uses an index rebuilt only when the edges change (a map area has thousands of edges); `surfaceQuery(…).at(x, z, nearY)` picks the level nearest a walker or car where roads cross (under an overpass you stay below); a taper between one-way roads with different lane counts no longer reads lanes that do not exist. Tests: `tests/osm.test.mjs` (6).

## Review page

`index.html` + `js/page.js` + `js/view.js` (renderer, sky and time of day, the demo ground pressed to the roads, water,
top-down and chase cameras) on `js/demo-terrain.js` (1.6 km of farmland, a town rise, a river into a lake, a ridge, a
valley) with `js/demo.js` (the town laid road by road through `net.addRoad`) and `js/town.js` (backdrop houses and shops).

- **Lay** (drag), **Bend** (drag a road's middle), **Junction** (tap: signal → all-way stop → stops on the side road →
  none), **Remove** (tap), **Look**. Kinds along the bottom, lanes − / + for avenues, boulevards, one-ways, freeways, ramps.
- Cameras: **Top** (drag / pinch / twist, wheel, Q E R F, W A S D), **Overhead** (straight down), **Drive** (Drive Kit's
  arcade car in metres on the road surface: W A S D or the stick, Shift for a burst), **Walk** (a person on the
  sidewalks: W S walk, A D turn, Shift runs; can't step up more than 0.6 m or into water). C cycles them. Header: time of day, **Graphics** (quality preset, shadows, road wear, trees, furniture, buildings, light
  pools, wet roads, draw distance, anti-aliasing, render scale, frame-time readout: median + slow frame, draw calls,
  triangles), Traffic on / off, Congestion, Interchanges (the gallery), Start over.
- `window.__rk` for scripts: `net`, `view`, `lay(from, to, kind, via)`, `setCam(mode)`, `setTime(t)`, `stats()`.

## Tests

- R5 look (`tests/look.mjs --only=views,perf`): a person by a house, a car and a street tree; driving; dusk; a wet night;
  the switch-by-switch frame table of §16.4 (on this PC every case runs at the 60 fps cap, 16.9 ms, so no switch shows a
  cost here; measure on a phone).

- R4: the freight line crosses two roads at grade with its rails at road height; lanes get their stop points; trains
  come by for 30 s+ and no car crosses with the lights on (`traffic.test.mjs`); the signalled network's own tests are
  in the Transit Kit.

- R3 (`traffic.test.mjs`): every lane leads on; every turn at a signal junction; the ring closed; **20 minutes of the
  demo town**: arrivals every 5 minutes, no overlaps, nobody through a red light or past a stop sign without stopping,
  at most a few vehicles held 3 minutes, crossing signal groups never green together; protected lefts and walk
  signals run; the interchange gallery flows (merges, weaves, loops; someone on a ramp).

- `node --test "roadkit/tests/*.test.mjs"` — R2 (`highways.test.mjs`): every interchange kind builds in the gallery; no
  level junction on a freeway; **at least 5 m under a 1.2 m deck at every crossing** (the clearance check found two
  cloverleaf ramps meeting at a loop's split point, now fixed); grades kept on every ramp and flyover; the stack's four
  levels, the cloverleaf's loops (270° each) and collector roads; every ramp lane continues an added lane; tapers; bridge
  kinds by span; gantries before every exit and never in a tunnel, gore signs, shields, mile markers; the town freeway's
  tunnel tube, lights and bridges.

- `node --test "roadkit/tests/*.test.mjs"` — R1: kinds (US lane widths, alley and dirt widths, bands add up), curves
  (300 random plans: no kink, no gap, through the bend handle, continuing an end), the network (T at 60°, a crossroads,
  a freeway passing over on a bridge with 7 m clearance, removal heals, JSON round trip, a too-shallow join refused),
  roundabouts, controls, the demo town (every road laid, grades kept, bridges, every control kind), **no gap where a road
  meets its junction** (< 2 cm), built geometry (finite, surfaces face up), furniture (nothing in a lane, every stop
  approach signed, every signal approach has heads), ground shaping.
- `node roadkit/tests/look.mjs [--only=…] [--tag=…]` — pictures in `shots/` (desktop 1366×860, phone 390×844), stats,
  console errors. Takes the machine-wide browser lock.

## Files

| File | What |
|---|---|
| `data/kinds.json` | Road kinds: bands, speeds, grades, radii, corner radii, light spacing, furniture |
| `js/kinds.js` | `KINDS`, `section(kind, lanes)` |
| `js/curve.js` | `planRoad`, `sampleRoad`, `along`, `nearestOn`, `segCross` (on Transit Kit's `track.js`) |
| `js/profile.js` | `roadProfile`, `classify` (on Transit Kit's `trackProfile`) |
| `js/network.js` | `createRoadNetwork` |
| `js/junction.js` | `junctionGeometry`, `legPoint` |
| `js/control.js` | `autoControl`, `approachRule`, `CONTROLS` |
| `js/furniture.js` | `placeFurniture` |
| `js/shape.js` | `shapeGround`, `surfaceQuery` |
| `js/build.js` | `buildEdge`, `buildJunction`, `endsFor`, `markingsPlan` |
| `js/paint.js`, `js/signs.js` | Textures and the sign atlas |
| `js/meshes.js`, `js/props.js` | Road layer and furniture models |
| `js/view.js`, `js/page.js`, `js/town.js`, `js/demo.js`, `js/demo-terrain.js` | The review page |

## History

- **2026-12-27 Lighting round** — on the shared lighting (`shared/lighting.js`): AgX look instead of ACES (darks and mid grey where they were, lamps keep their colour; the sky is drawn exactly as before), sun shadows as cascades (Sharp: 2 maps to 1.1 km, Soft: 3 to 1.8 km; the far maps redrawn every 2nd / 4th frame) with the bias from the texel size, **Ambient shade** (GTAO, on for High) and **Low mist** (height fog, dimmer at dusk and night) in Graphics. Frame time (desktop, High, uncapped, `tools/lighting-shots.mjs`): 2.8 → 4.3 ms (ambient shade ~0.7 ms of it on the GPU, the rest the extra shadow maps); phone Low 1.5 → 1.5 ms. Pictures: `shots/lighting/before-*` vs `after-*` (day, street, dusk, night).
- **2026-12-27 R7** — roads from map data (`js/osm.js`), four kinds, buildings on footprints, the leg index, nearY surfaces, real exits on gantries (Eugene Drive).

- **2026-12-27 R6** — the look round (table above).
- **2026-12-27 R5** — drive (arcade car) and walk cameras, wet roads, the Graphics menu's settings object for tests, the look pass (floating abutments / pier caps fixed, car and tree shapes, phone driving layout).
- **2026-12-27 R4** — level crossings with the Transit Kit's new signalled network.
- **2026-12-27 R3** — the lane graph, IDM + MOBIL traffic, signals, stops, roundabouts, routing, vehicles, pedestrians, congestion overlay, the worker.
- **2026-12-27 R2** — overpasses / underpasses, bridges by span, tunnels, ramps with added lanes and gores, six interchange generators, highway signs and sound walls, the interchange gallery.
- **2026-12-27 R1** — the network, junctions, controls, profiles, furniture, the look and the review page (Claude helper).
