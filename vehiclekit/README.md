# Vehicle Kit

**Status** — Round 3 of Larkfield (2026-12-02, helper V): 9 vehicles + 8 tractor attachments, code-built from part lists on
ONE code-painted atlas (never untextured — lessons rule 77), curated paint swaps, mud, rolling / steering wheels, moving
rotors, and the sockets a game needs (seats with hand and foot points for the Tabard driving poses, tow hitch, attachment
mount, pet spot, crate spaces, lamps). Review page with a turntable, a line-up beside a 1.8 m post, a top-down view (the
game's camera) and Larkfield's pixel-art look. 6 node tests.

**Play** — `http://localhost:8401/vehiclekit/` on this PC (`http://192.168.1.111:8401/vehiclekit/` on the LAN). Deep links:
`?v=tractor_red&top=1`, `?v=seeder` (on the tractor), `?v=trailer` (behind the pickup), `?mode=lineup`, `?v=pickup&paint=red&mud=1`,
`?v=pickup&sockets=1`, `?pixel=1`.

**Next** — Codex paint-over of the atlas (list below). Round 5 (Larkfield V4): townsfolk vehicles (sedan, station wagon
with wood panels, mail van, Ezra's old tractor as part / colour variants), the valley school bus, a railcar + carriage,
ferry launch, rowboat, canoe, raft, sled.

**Parked** — Opening doors and tailgates; a steering front fork on the bicycle (the wheel steers, the bars are part of the
body); interior detail of the closed cabs (you look at roofs from the game's camera); headlight beams (the game lights
them from `sockets.lamps`).

## What is here

| id | What | Seats | Crates | Notes |
|---|---|---|---|---|
| `bicycle` | Bicycle with a front basket, mudguards, chain guard, bell | 1 (pedal) | 1 (basket) | spoked wheels are see-through (alpha cell) |
| `hatchback` | Round-lamp hatchback, two-tone roof, chrome bumpers | 4 | 4 (boot) | pet on the passenger seat |
| `pickup` | 1970s-style round-lamp pickup, wooden bed, tow ball | 2 | 8 | pet in the bed (head over the side) |
| `jeep` | Jeep: canvas top, roll bars, spare wheel, open sides | 4 | 3 | tows a trailer |
| `boxtruck` | Box truck: short hood cab, box with roll-up door, dual rear wheels | 2 | 30 (3 × 5 × 2 high) | also Teodor's van look (sky + cream) |
| `tractor_red` | Old open tractor: big lugged rear wheels, spoked rims, exhaust stack, pan seat | 1 + 1 standing on the left fender step | — | mount + drawbar at the back, a front mount for the plough |
| `tractor_cab` | The same tractor with a glazed cab and a beacon | 1 + 1 | — | |
| `trailer` | One-axle farm trailer, wooden sides, A-frame tongue | — | 12 (or 8 logs) | hitch eye 1.25 m in front of the bed |
| `livestock_trailer` | Slatted sides, ramp door, straw floor | — | 4 animals | |
| `tiller` / `wide_tiller` | Rotary tiller 3 m / 5 m: hood, spinning tines, trailing board | | | work bar 3 / 5 tiles |
| `seeder` | Three seed hoppers, disc openers, press roller | | | 3 m |
| `waterer` | Galvanised tank, spray bar with 7 nozzles, stand wheels | | | 3 m |
| `harvester` | Pull-type harvester: header with a turning reel, body, grain chute, own wheels | | | 3 m, 200-item hopper socket |
| `mower` | Mower deck with spindle covers and a roller | | | 3 m |
| `log_grapple` | Mast, boom, claw, a cradle for 4 logs | | | |
| `snow_plough` | Angled blade on the FRONT mount, marker rods | | | 2.6 m |

Sizes are against a 1.8 m person (rules 21 / 84; the test checks length and height per vehicle). Triangles: 840–1,640 a
vehicle with its wheels, 450–540 a trailer, 120–510 an attachment; 3–9 draw calls a model (body + wheels + moving parts).

## Using it

```js
import { buildModel, setLook, animateModel, modelStats, vehicleMaterial, CATALOG, PAINTS } from '<playground>/vehiclekit/js/kit.js';
import { modelSpec } from '<playground>/vehiclekit/js/spec.js';   // pure: sockets, wheels, sizes, parts (no three.js)

const truck = buildModel('pickup', { paint: 'sage', trim: 'white', mud: 0 });   // THREE.Group, origin = footprint centre on the ground
scene.add(truck);
truck.position.set(x, groundY, z); truck.rotation.y = yaw;            // +z is the front: yaw 0 faces +z
animateModel(truck, { roll: metresMovedThisFrame, steer: frontWheelAngle });   // wheels turn by roll / r; steering wheel turns too
setLook(truck, { paint: 'red' });                                      // a swatch swap: vertex colours only, never a new picture
setLook(truck, { mud: 0.8 });                                          // mud rises from the sills after rain (0..1)
const S = truck.userData.sockets;                                     // model metres; truck.localToWorld(new Vector3(...p))
```

Implements are built from the point that sits on the tractor's mount (`tractor.sockets.mount`, or `sockets.front` for the
plough): place them at that point in the tractor's group; `animateModel(impl, { lowered: 0..1, spin })` lifts it 0.35 m
and spins the rotor / reel. Trailers: put the trailer's `sockets.tongue` on the tow's `sockets.hitch` and turn it about
that point (the game's trailer sim gives the angle).

**Sockets** (`modelSpec(id).sockets`, all in model metres, +x = the vehicle's left, the driver sits on the left):
`seats[]` `{ at (hip point), yaw, pose: drive | sit | pedal | stand, hands?: [l, r], feet?: [l, r] }` — seat 0 is the
driver; `hitch` (tow ball / drawbar), `mount` + `front` (tractor attachments), `tongue` + `axle` (trailers), `pet` `{ at,
yaw, kind: seat | bed | fender }`, `step` (where you climb on), `bed` `{ kind, at, size, slots: [[x, y, z]…], logs? }`,
`bar` `{ z, width }` (implements: the strip they work), `lamps` `{ head, tail, reverse }`, `wheels[]` `{ name, at, r, width,
kind, steer, side }`.

## The atlas and the Codex paint-over list

`js/atlas.js paintAtlas(512)` paints one 512 × 512 picture in code: 8 × 8 cells of 64 px (row 0 = the bottom, v = 0). Every
model samples it; each triangle stays inside one cell (tested). Body paint cells are near-white and are tinted per vehicle
(vertex colours), so a paint-over keeps them light and neutral. A painted picture can replace it cell for cell at any size
that is a multiple of 8 (`setAtlasImage(img)`).

| cell | name | paint over with |
|---|---|---|
| 0 | paint | glossy near-white body paint, a soft top highlight, faint orange-peel, 2–3 tiny chips (stays light: it is tinted) |
| 1 | paint_worn | the same, a little faded with fine scratches and a few rust freckles, EVEN over the cell (it is stretched over panels in any direction) |
| 2 | chrome | horizon-band chrome (sky, dark line, warm floor), one bright streak |
| 3 | glass | dark blue-grey glass, lighter at the top, two diagonal reflections |
| 4 | tread | car tyre tread wrapping round (u = round the tyre): blocks and grooves |
| 5 | sidewall | a tyre sidewall disc: rubber, a raised ring |
| 6 | rim | a painted steel wheel disc: chrome hub cap, five nuts, oval holes |
| 7 | wood | four planks along u, grain, dark gaps, nails at the ends |
| 8 | canvas | woven khaki canvas with a seam |
| 9 | rust | rust |
| 10 | mud | dried mud splatter |
| 11 | headlamp | a round headlamp: chrome ring, ribbed lens, warm centre |
| 12 | taillamp | a round red tail lamp with a chrome ring |
| 13 | grille | chrome vertical-bar grille in a frame |
| 14 | seat | oxblood vinyl bench seat, tuck-and-roll ribs |
| 15 | dash | dark dashboard with two round dials |
| 16 | steel | dark chassis steel, blotchy, a little rust |
| 17 | lug | tractor tyre: big chevron lugs |
| 18 | plate | a cream number plate with a dark border and NO letters (no text in models) |
| 19 | galv | galvanised steel spangle |
| 20 | slats | horizontal wooden slats with see-through gaps (alpha) |
| 21 | wicker | woven wicker |
| 22 | spokes | a bicycle wheel disc: thin tyre, rim, 18 spokes, see-through between (alpha) |
| 23 | rubber | matt black rubber |
| 24 | amber | a round amber indicator |
| 25 | blade | worn implement steel with a bright cutting edge along the bottom |
| 26 | tines | curved bright tines / reel bats on dark |
| 27 | radiator | tractor radiator honeycomb |
| 28 | engine | engine castings with bolts (stays light: it is tinted the body colour) |
| 29 | panel | body paint with a door seam each side and a chrome handle (stays light) |
| 30 | hopper | painted hopper with a window showing seed (stays light around the window) |
| 31 | bars | brushed dark tube steel |
| 32 | spoke_rim | a tractor's big spoked rim disc (stays light: tinted by the second colour) |
| 33 | check | a bold two-tone check cloth |
| 34 | tarp | heavy ribbed cloth (the box truck's roll-up door) |
| 35 | reverse | a round white reversing lamp |

## Files

| File | What it does |
|---|---|
| `js/atlas.js` | The code-painted atlas (pure), `cellUV`, `cellOf`. |
| `js/geo.js` | A tiny pure mesh builder: box, bevelled prism, cylinder / cone, tube, disc, quad, flat polygon, torus — box-projected into one cell, faces turned outward automatically, a part list. |
| `js/models.js` | The vehicles and attachments as part lists + sockets + wheels + moving parts (pure). |
| `js/spec.js` | `modelSpec(id)` — facts without three.js (sockets, wheels, bounds, parts, triangles). |
| `js/kit.js` | The three.js door: `buildModel`, `setLook`, `animateModel`, `vehicleMaterial`, `atlasTexture`, `setAtlasImage`, `modelStats`. |
| `js/page.js`, `index.html`, `css/vehiclekit.css` | The review page. |
| `data/vehicles.json`, `data/paints.json` | The catalogue (names, kinds, curated colours) and the swatches. |
| `tests/kit.test.mjs` | Node: atlas, catalogue, one cell per triangle, budgets, sizes vs a person, wheels on the ground, sockets, three.js models textured, paint swaps, animation. |
| `tests/shots.mjs`, `tests/contact.mjs` | Screenshots of every model (side + top-down) on desktop + phone → `test-results/vehiclekit/`, and a contact sheet of them. LOOK at them. |

## History

- 2026-12-02 (Larkfield round 3, helper V) — the kit, 17 models, the review page. The game's driving rules (arcade model,
  point-and-go, trailers, implements through the farm's tile verbs, crates, never hurting anyone) are in
  `prototypes/larkfield/js/sim/vehicle.js`, `trailer.js`, `crates.js`.
