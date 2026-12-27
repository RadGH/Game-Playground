# Road Kit (`roadkit/`) — streets, junctions, highways and traffic

**Status:** new kit, 2026-12-27. R1 done: twelve road kinds with wide US lanes, free-placed curves with a bend handle,
junctions built from whatever meets (any angle, 3-6 legs, roundabouts), stop signs / all-way stops / signals chosen
automatically, grade-fitted profiles with bridges, tunnels and overpasses, street furniture and signs, a demo town with
top-down and drive cameras. Sandbox experiment, not published.
**Play:** `http://localhost:8401/roadkit/` (dev). `?demo=0` starts empty, `?kind=avenue` picks a kind, `?cam=overhead`
or `?cam=chase`, `?at=900,800` looks at a spot, `?time=0.9` (0..1, 0.5 = noon).
**Next:** R2 grade separation and highways (interchanges, ramps, gantries), R3 traffic, R4 the rail network in the
Transit Kit, R5 the look pass and phones — see `D:\playground\agent\roadkit-checklist.md`.
**Parked:** nothing yet.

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

## The three.js part

| Call | What |
|---|---|
| `createRoadLayer(THREE, net)` → `{ group, sync() }` | Road + junction meshes merged per 256 m chunk, one mesh per material; `sync()` rebuilds only what changed. |
| `buildProps(THREE, items, { atlas })` | Furniture models merged per material; signal lenses, walk heads, lamp heads and light pools instanced (`setSignals`, `setNight`). |
| `createSignAtlas(THREE)` | Every sign face painted in code on one growing atlas (stop, all-way, yield, speed, one-way, no left, do not enter, school, bus, route markers, interstate-style shields with invented numbers, street-name blades, guide signs, crossbucks…). |
| `roadMaterial(THREE, name)` | Shared materials: asphalt (grain, cracks, tar snakes; wheel paths darker by vertex colour), concrete panels, sidewalk slabs, curb, grass, gravel, dirt, deck, barrier, paint (worn), decals (patches, cuts, manholes, drains, oil stains). |

## Review page

`index.html` + `js/page.js` + `js/view.js` (renderer, sky and time of day, the demo ground pressed to the roads, water,
top-down and chase cameras) on `js/demo-terrain.js` (1.6 km of farmland, a town rise, a river into a lake, a ridge, a
valley) with `js/demo.js` (the town laid road by road through `net.addRoad`) and `js/town.js` (backdrop houses and shops).

- **Lay** (drag), **Bend** (drag a road's middle), **Junction** (tap: signal → all-way stop → stops on the side road →
  none), **Remove** (tap), **Look**. Kinds along the bottom, lanes − / + for avenues, boulevards, one-ways, freeways, ramps.
- Cameras: **Top** (drag / pinch / twist, wheel, Q E R F, W A S D), **Overhead** (straight down), **Drive** (W A S D or
  the stick). Header: time of day, **Graphics** (quality preset, shadows, road wear, trees, furniture, buildings, light
  pools, draw distance, anti-aliasing, render scale, frame-time readout), Start over.
- `window.__rk` for scripts: `net`, `view`, `lay(from, to, kind, via)`, `setCam(mode)`, `setTime(t)`, `stats()`.

## Tests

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

- **2026-12-27 R1** — the network, junctions, controls, profiles, furniture, the look and the review page (Claude helper).
