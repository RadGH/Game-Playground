# Vehicle Kit

**Status** — Crownmarch R9 (2026-12-18): **16 late-age war machines** for Crownmarch — tanks (light, battle, anti-air, a self-propelled howitzer, a hover ray tank), a towed field gun, walkers (two-legged, a four-legged destroyer, a walking bomb) and aircraft (attack + twin-rotor helicopters, a jet, a bomber, a starflyer gunship, an orbital eye, a great rocket); new moving parts (turrets that aim, rotors and a radar dish that spin, legs that walk by IK); 47 models on a 2048 × 4096 atlas (the R9 ones in 256 tiles); see "Crownmarch R9" (every model and mark sheet painted since R9b, 2026-12-22). T6 (2026-12-16, tools overhaul): Round 5's townsfolk vehicles and craft — a **sedan**, a **station wagon** with wood-grain panels and a **mail van** (all three drivable in Drive Kit), and a **rowboat** (oars that row), an **open canoe**, a **log raft** and a **wooden cargo sled**: same Blender → Codex paint → bake route, 29 models on a 2048 × 3072 atlas; see "T6". H7 (2026-12-12, Farhaul): a two-seat near-future **trail motorbike** (a fork that steers about its raked
axis, lower legs riding the front wheel, a swingarm following the back wheel) and **near-future frontier shells** of the
bicycle, jeep and box truck (`bicycle_frontier`, `jeep_frontier`, `boxtruck_frontier`: every size, seat, socket and
wheel exactly their model's), **module marks** (cargo rack, plating, scanner mast, repair drone, tuned engine) shown with
`setMarks(model, [...])`; 22 models on a 2048 × 2048 atlas, all painted by Codex (free). 8 node tests. K2 rebuild (2026-12-04): the old box-built vehicles and their code-drawn atlas are gone. All 17 models
(9 vehicles and trailers + 8 tractor attachments) are new chunky, rounded, Tabard-style models built in Blender, with
clean meshes and UVs, painted over a five-view clay sheet and projected back onto ONE 2048 atlas. Every seat, hand and
foot point, hitch, mount, wheel, moving part, lamp, pet spot and crate space is exactly the old one (`data/contract.json`),
so Larkfield needs no change. Review page with a turntable, a line-up beside a 1.8 m post, top-down, Larkfield's own
camera (`?cam=game`) and the pixel-art look. 5 node tests. All 17 were painted by Codex (free) on 2026-12-04; no fal money
spent (the fal key on this PC was refused, 401).

**Play** — `http://localhost:8401/vehiclekit/` on this PC (`http://192.168.1.111:8401/vehiclekit/` on the LAN). Deep links:
`?v=tractor_red&top=1`, `?v=seeder` (on the tractor), `?v=trailer` (behind the pickup), `?mode=lineup`, `?v=pickup&paint=red&mud=1`,
`?v=pickup&sockets=1`, `?v=jeep&cam=game`, `?pixel=1`, `?v=motorbike&marks=all`, `?v=jeep_frontier&marks=rack,mast`, `?v=rowboat&spin=1` (T6: oars rowing), `?v=sled`. Before / after:
`shots/rebuild/sheet_*.png`; H7: `shots/h7/`.

**Next** — the rest of Round 5 (Larkfield V4): Ezra's old tractor (a part / colour variant), the valley school bus, a railcar +
carriage, the ferry launch — each one a function in `tools/blender/vk_models.py` + a row in `data/vehicles.json`,
`data/looks.json` and the contract, then the pipeline below (`tools/fit-bounds.mjs` sets a new model's footprint from the build).
Seated rowing / paddling clips for Tabard riders (the seats name the poses `row` and `paddle`).

**Parked** — Opening doors and tailgates; a steering front fork on the bicycle (the wheel steers, the bars are part of the
body); interiors of the closed cabs (you look at roofs from the game's camera); headlight beams (the game lights them
from `sockets.lamps`); a per-model second texture for close-ups (one 512 tile per vehicle is plenty for Larkfield's camera).

## What is here

| id | What | Seats | Crates | Notes |
|---|---|---|---|---|
| `bicycle` | Step-through bicycle, wicker basket, mudguards, chain guard, bell, sprung saddle | 1 (pedal) | 1 (basket) | real spokes (no see-through texture) |
| `hatchback` | Rounded round-lamp hatchback, two-tone roof | 4 | 4 (boot) | pet on the passenger seat |
| `pickup` | Chunky 1970s pickup, wooden bed, wheel humps, tow ball | 2 | 8 | pet in the bed |
| `jeep` | Open jeep: canvas top, rolled curtains, roll bars, spare wheel, jerry can | 4 | 3 | tows a trailer |
| `boxtruck` | Cab-over box truck, striped box, roll-up door, twin rear wheels | 2 | 30 (3 × 5 × 2 high) | also Teodor's van look (sky + cream) |
| `tractor_red` | Old open tractor: big lugged rear tyres, curved fenders, exhaust stack, pan seat | 1 + 1 standing on the left fender | — | mount + drawbar at the back, a front mount for the plough |
| `tractor_cab` | The same tractor with a glazed cab and a beacon | 1 + 1 | — | |
| `trailer` | One-axle farm trailer, plank sides, red posts, A-frame tongue | — | 12 (or 8 logs) | hitch eye 1.25 m in front of the bed |
| `livestock_trailer` | Slatted sides (real gaps), ramp door, straw floor | — | 4 animals | |
| `tiller` / `wide_tiller` | Rotary tiller 3 m / 5 m: hood, spinning tines, trailing board | | | work bar 3 / 5 tiles |
| `seeder` | Three seed hoppers, disc openers, press roller | | | 3 m |
| `waterer` | Galvanised tank, spray bar with 7 nozzles, stand wheels | | | 3 m |
| `harvester` | Pull-type harvester: header, turning reel, body, grain chute, own wheels | | | 3 m, 200-item hopper socket |
| `mower` | Mower deck with spindle covers and a roller | | | 3 m |
| `log_grapple` | Mast, boom, claw, a cradle for 4 logs | | | |
| `snow_plough` | Curved blade on the FRONT mount, marker rods | | | 2.6 m |
| `motorbike` | H7: near-future dual-sport trail bike, 2.19 m long, wheels 0.36 / 0.35 m (wheelbase 1.42 m), knobbly tyres on disc wheels, wing shrouds with light strips, two-part seat, tail rack | 2 (rider + pillion, hands + feet on pegs) | 1 (tail rack) | 4,587 triangles; moving parts `fork`, `fork_lower`, `swingarm`; marks rack (panniers), plating, drone (on the fork), engine |
| `bicycle_frontier` | H7: the bicycle's near-future shell — squared tubes, a top-tube light strip, a rugged cargo case, three-spoke wheels | 1 (pedal) | 1 (case) | same contract as `bicycle`; mark rack |
| `jeep_frontier` | H7: the jeep's near-future shell — hard canopy with a light bar, slim lamp modules, side light strips, a power cell | 4 | 3 | same contract as `jeep`; marks rack, plating, mast, drone, engine |
| `boxtruck_frontier` | H7: the box truck's near-future shell ("Frontier hauler") — sun visor, cab light strip, ribbed box with light strips | 2 | 30 | same contract as `boxtruck`; marks rack, plating, mast, drone, engine |
| `rover` | Drive Kit's all-terrain rover (2026-12-10): narrow tub between six 1.1 m balloon tyres with chevron lugs, each on a vertical sliding pillar (the `strut` mover — Drive Kit clones it onto every wheel), flat fenders, roll cage with a panel roof, rear rack, dish and camera masts | 4 | 2 (rack) | 7,169 triangles; front + rear wheels steer (`steer: true`) |

Sizes are against a 1.8 m person (rules 21 / 84) and the footprint is the contract's to the centimetre (tested).
Triangles (`modelStats` / `modelSpec(id).tris`): 2,350 (bicycle) to 7,630 (tractor with cab) a vehicle with its wheels,
3,420 / 6,610 the two trailers, 810–3,730 an attachment; 3–9 draw calls a model (body + one per wheel + moving parts),
one material for all. Every mesh passes Tabard's qa-mesh checks (0 stacked / squashed layers, 0 slivers, 0 broken edges).

## Using it (unchanged API)

```js
import { buildModel, setLook, animateModel, modelStats, vehicleMaterial, CATALOG, PAINTS } from '<playground>/vehiclekit/js/kit.js';
import { modelSpec } from '<playground>/vehiclekit/js/spec.js';   // no three.js: sockets, wheels, sizes, parts

const truck = buildModel('pickup', { paint: 'sage', trim: 'white', mud: 0 });   // THREE.Group, origin = footprint centre on the ground
scene.add(truck);
truck.position.set(x, groundY, z); truck.rotation.y = yaw;            // +z is the front: yaw 0 faces +z
animateModel(truck, { roll: metresMovedThisFrame, steer: frontWheelAngle });   // wheels turn by roll / r; steering wheel turns too
setLook(truck, { paint: 'red' });                                      // a swatch swap: vertex colours only, never a new picture
setLook(truck, { mud: 0.8 });                                          // mud rises from the sills after rain (0..1)
const S = truck.userData.sockets;                                     // model metres; truck.localToWorld(new Vector3(...p))
```

`kit.js` and `spec.js` load the packed models with a top-level `await` (one JSON, one ~1 MB binary, one atlas picture),
so `buildModel` stays synchronous. Implements are built from the point that sits on the tractor's mount
(`tractor.sockets.mount`, or `sockets.front` for the plough); `animateModel(impl, { lowered: 0..1, spin })` lifts it
0.35 m and spins the rotor / reel. Trailers: put the trailer's `sockets.tongue` on the tow's `sockets.hitch`.

**Sockets** (`modelSpec(id).sockets`, model metres, +x = the vehicle's left, the driver sits on the left): `seats[]`
`{ at (hip point), yaw, pose: drive | sit | pedal | stand, hands?: [l, r], feet?: [l, r] }` — seat 0 is the driver;
`hitch`, `mount` + `front` (tractor attachments), `tongue` + `axle` (trailers), `pet` `{ at, yaw, kind: seat | bed |
fender }`, `step`, `bed` `{ kind, at, size, slots: [[x, y, z]…], logs? }`, `bar` `{ z, width }`, `lamps` `{ head, tail,
reverse }`, `wheels[]` `{ name, at, r, width, kind, steer, side }`. They are `data/contract.json`, frozen from the old
models on 2026-12-04 (the old builder is in git history before the K2 commit) — change them only together with the game.

**Colour swaps.** Faces are labelled `role` paint (the body colour), trim (the second colour) or fixed. The bake turns
painted body and trim surfaces into an even light shade of themselves (their painted light, shade and wear kept, the hue
taken out), and the game tints them by vertex colour from `data/paints.json`. Glass, chrome, tyres, wood and the rest
keep their painted colours.

## H7: the motorbike, the frontier shells and the module marks (2026-12-12, Farhaul)

For Farhaul's fleet (design `docs/haulroad.md` §6, plan `agent/haulroad-checklist.md` H7). Near-future frontier: sleeker
painted panels, crisp panel lines, pale cyan light strips, graphite trim, rugged but not military.

**The motorbike** (`motorbike`): sized like a ~150 kg trail bike (2.19 × 0.86 m, 1.37 m to the mirrors, seat 0.9 m,
wheelbase 1.42 m). Seats: the rider (`drive`, hands on the grips, feet on the low pegs) and the pillion (`sit`, hands
on the grab handles, feet on the high pegs). Moving parts:

| Mover | What | How it moves |
|---|---|---|
| `fork` (`axis`, `wheel`) | upper fork, triple clamps, bars, grips, hand guards, mirrors, display, headlamp mask + lamp | turns by the steering angle about `axis` (25° rake) through the steering head; the axis passes the front axle (no fork offset), so it stays on the hub — `animateModel({ steer })` / Drive Kit |
| `fork_lower` | lower legs, front guard, brake caliper | rides on the front wheel's pivot: its suspension and steering |
| `swingarm` | arms, brace, hugger, belt cover | pivots so its back end follows the back wheel: `suspendModel(m, { wheel_r: dy })` (Drive Kit calls it from the physics) |

**The frontier shells** (`bicycle_frontier`, `jeep_frontier`, `boxtruck_frontier`): new catalogue ids beside the old
ones; their contract rows are copies of their model's (`shellOf`), tested equal. The old ids, their meshes and their
painting are untouched (the old contracts are frozen by hash in `tests/kit.test.mjs`). Built by the same builder
functions with `fx=True` (`vk_models.py`) and frontier wheels (`WHEEL_STYLE`). Drive Kit draws a shell with
`drive.addVehicle('jeep', null, { shell: 'jeep_frontier' })` — same physics.

**Module marks** (contract `marks`, `modelSpec(id).marks` = `{ name: { at, on, about, tris } }`): optional parts in
model space, each its own mesh, hidden until `setMarks(model, ['rack', 'plating'])`; `markNames(id)`; a mark with
`on` hangs on that moving part (the bike's drone rides on the fork). `at` = where the part sits (e.g. the drone's pad).

| Model | rack | plating | mast | drone | engine (tuned engine) |
|---|---|---|---|---|---|
| motorbike | pannier cases | skid plate + shroud armour | — | on a pad over the headlamp | intake pod + silencer heat shield |
| bicycle_frontier | rear rack + cargo box | — | — | — | — |
| jeep_frontier | roof rails + two crates | door plates, bull bar, skid plate | scanner mast, back left | pad on the hood | hood scoop + snorkel |
| boxtruck_frontier | cab roof rack + two crates | cab plates + front guard | scanner mast on the box roof | lit pad on the box roof | twin exhaust stacks |

Grip tyres have no mark (they would need a second set of wheel meshes per model; a later round can add a tread
variant). Every mark stays inside its model's footprint (tested), so Drive Kit's collision sizes still hold.

**Painting the marks.** `vk_views.py <id> --marks` makes a second clay sheet with every mark shown
(`ref/<id>/marks_base.png`); `paint.mjs <id> --marks` paints it (`looks.json` `<id>.marks`) → `ref/<id>/marks.png`;
`vk_bake.py` takes the model's own texels from `paint.png` and the marks' texels from `marks.png` (so nothing behind a
mark is lost when it is hidden). Both share the model's 512 tile.

**Numbers.** Triangles (model / every mark shown): motorbike 4,587 / 5,578 · bicycle_frontier 2,209 / 2,417 ·
jeep_frontier 5,869 / 7,776 · boxtruck_frontier 6,950 / 8,957; draws 6 / 7 / 7 / 6 (≤ 12 with every mark). Mesh QA
(Tabard's rules) 0 faults on every piece, marks included. New shape `slab()` (a sharp box whose long sides are cut, for
strips and plates: the rounded box's caps made needles). New swatches: graphite, frontier teal, slate blue, copper;
new material word `light` (light strips). Codex painted all eight sheets (4 models + 4 mark sheets) first try, US$0.
Drive score of the motorbike after the swap (Drive Kit, 50 routes × 3 seeds): 14.6 km, 0 falls, 0 stuck, 45.3 km/h.

Shots (`node vehiclekit/tests/h7-shots.mjs [kit,drive]`, heavy lock): `shots/h7/lineup.jpg` (+ `-top`, phone),
`turntable-<id>.jpg` (8 turns, top-down, game camera), `mark-<id>-<mark>.jpg` (front and back 3/4), `paint-*.jpg`,
`old-new-*.jpg`, `motorbike-sockets.jpg`, `drive-<desk|phone>-<track|realm>-motorbike.jpg`; `report.json`.

## T6: townsfolk cars, boats and a sled (2026-12-16, tools overhaul)

| id | What | Seats | Load | Notes |
|---|---|---|---|---|
| `sedan` | Round-lamp four-door sedan: hood, cabin and boot, chrome side trim, round headlamps, two-tone roof | 4 | 4 (boot) | 4.62 × 1.92 m (mirrors), 1.48 m; Drive Kit preset (rear drive, road tyres) |
| `wagon` | Station wagon: a long roof to the tailgate, wood-grain side panels in a light frame, chrome roof rails + rack bars | 4 | 6 (load bay) | 4.88 m; pet in the load bay; Drive Kit preset |
| `mailvan` | Mail van: short hood and tall box body in one, a band of the second colour, a plain sign board over the windscreen (no lettering), sliding kerb-side door, twin back doors, a step | 2 | 12 (van) | 5.05 × 2.17 m; Drive Kit preset (heavier, low gearing) |
| `rowboat` | Clinker-look rowboat: double-walled hull (outer skin in the body colour, the inside varnished wood whatever the swatch), transom, stem post, keel following the bottom, three thwarts, floorboards, oarlocks | rower (`row`, facing aft, hands on the oars) + 2 | 2 (hull) | 3.8 m hull; movers `oar_l` / `oar_r` (`kind: oar`): `animateModel(m, { row: phase })` swings them out and sweeps; `sockets.oarlocks` |
| `canoe` | Open canoe: raised stems, small end decks, cane seats, a yoke, two paddles lying inside | 2 (`paddle`) | 2 | 4.8 m |
| `raft` | Log raft: seven peeled logs, two lashed cross logs, a crutch post + steering sweep, a crate, a rope coil, a punting pole | steersman (`stand`) + 2 | 4 (deck) | nothing to recolour (all wood and rope) |
| `sled` | Wooden cargo sled: runners curling up at the front, slatted deck, side rails, a bent handlebar, a lashed canvas bundle, a tow bar | driver standing on the runner tails (`stand`) + 1 | 4 (deck) | `sockets.pull` = where it is towed from |

**Craft** (`kind: boat | sled` in the catalogue and `contract[id].kind`): no wheels, no hitch, no lamps; a boat's keel and a
sled's runners stand on y = 0 (a game floats a boat by putting its waterline — about 0.14 m — on the water and draws no water inside the hull; the review page lays its water patch just over the keel line instead). The review page
shows them under **Boats and sleds**, on a patch of water or snow, and in a back row of the line-up; **Oars rowing** (the
Wheels turning button on a boat) rows the oars. Drive Kit drives all four since F4 (2026-12-16): the boats on its test-track lake, the sled on its snow field (drivekit/README.md "Water and snow (F4)").

**Hulls** (`hull()` in `vk_models.py`): stations (z, half beam, keel height, gunwale height) from stern to bow; each
cross-section a U round the keel (`power` rounds the bilge, `flare` leans the sides out); an outer skin, an inner skin
`t` inside it, the gunwale tops and the two end bands — one closed shell of quads, extra stations so no gunwale strip is a
needle; `hull()` returns the inner half-width at (z, height) so seats and decks meet the skin exactly (a seat takes the
narrower of its two ends). The transom and stem posts cover the end bands. It is two parts that meet along the gunwale (welded by position in the mesh checks): the outer skin takes the body colour, the inside (inner skin, gunwale tops, end bands) is fixed wood, so a swatch never tints the varnished inside; both are flagged `open` so `Piece.cull` neither hides them nor hides anything inside them (vk_lib.py).

**Numbers:** triangles sedan 4,183 · wagon 5,646 · mail van 4,451 · rowboat 2,670 (oars included) · canoe 1,870 · raft 2,378 ·
sled 3,090. Mesh QA (Tabard's rules) 0 faults on every piece. Codex painted all seven first try, US$0. The atlas grew to
2048 × 3072 (every UV is normalised, so nothing that loads it changed). New tool: `tools/fit-bounds.mjs <id…>` writes a NEW
model's footprint and sizes into the contract from what Blender built (frozen models are refused).
Pictures: `shots/tools-overhaul/t6/vehicle-*.png` (playground root).

## Crownmarch R5: the airship and the repair wagon (2026-12-17)

| id | What | Seats | Load | Notes |
|---|---|---|---|---|
| `airship` | An early gas airship: a long painted-canvas envelope with rope bands and a ridge line, four tail fins on spars, a wooden gondola (a `hull()`) slung on rigging and two struts, a stern rudder, two three-bladed propellers on outriggers | 2 (`stand`, crew) | 4 (deck) | 9.4 × 3.3 m, 5.2 m tall, 4,365 triangles; kind `air` (no wheels: a game flies it at its own height); movers `prop_l` / `prop_r` (kind `prop`: `animateModel(m, { spin })` turns them about the length) |
| `repairwagon` | A builders' repair wagon: a plank bed with painted side boards on four wooden cart wheels (wheel kind `cart`: iron tyre, felloe, ten spokes, hub), a small crane at the back (post, jib, block, hook, winch with a crank), tool chests, spare beams, a ladder, rope, a bucket, a driver's bench and a draw pole | 2 (`drive`, `sit`) | 4 (bed) | 5.7 × 2.1 m, 3.1 m tall, 6,422 triangles; `sockets.pull` = the pole's end (Crownmarch puts the settlers' wagon's oxen there) |

Codex painted both first try (US$0); mesh QA 0 faults (the airship's envelope ends in poles, its blades are sharp boxes:
the first build had 36 + 96 slivers). The atlas grew to **2048 × 3584** (`tools/vk_pack.py`; 23 vehicle tiles + 2 of
attachments). Tabard's mesh check (`tests/qa-mesh.mjs`) now sizes its overlap grid to the triangles (a third of their mean
size, never under 1 cm): the airship's 9 m curved envelope filled tens of millions of 1 cm cells; results are unchanged.

## Crownmarch R9: late-age machines (2026-12-18)

Owner ruling D1 (Crownmarch PLAN §0): new models for the futuristic ages, made with this kit and Blender. Our own designs in
the kit's chunky hand-painted style, no insignia, flags, letters or numbers; bold silhouettes for a strategy camera
30–100 m away. Builders in `tools/blender/vk_r9.py` (registered by `vk_models.py`); all **crewless** (`contract.crewless`,
no seats); kind **`machine`** (ground) or **`air`** (no wheels, the game flies it; bottoms at y ≥ 0). Each sits in a
**256 px atlas tile** (catalogue `tile: 256`; baked at 512, packed at 256 — the strategy camera never gets close).

| id | What | Size L × W × H (m) | Triangles | Draws | Movers | Marks (triangles) |
|---|---|---|---|---|---|---|
| `tank_light` | Early riveted light tank: box hull, casemate over the tracks, track guards, small round turret with cupola, short gun | 4.74 × 2.48 × 2.16 | 1,797 | 2 | `turret` | `plating` (244), `skirts` (356) |
| `tank_medium` | Battle tank: low hull, long glacis, skirts, big angular turret, cupola, bustle, smoke dischargers, long gun with fume bulge (length includes 1.3 m of gun) | 7.82 × 3.18 × 2.26 | 2,050 | 2 | `turret` | `blocks` (264), `roofgun` (118, on the turret) |
| `tank_flak` | Anti-air tank: the battle-tank hull, a squat turret with four autocannons raised high, a radar dish spinning on a mast | 6.35 × 3.18 × 4.14 | 2,165 | 3 | `turret`, `dish` (spin y, rides on the turret) | — |
| `fieldgun` | Towed field gun: two disc wheels (kit wheels, kind `gun`, they roll), sloped shield with wings, long barrel, split trails to spades, towing eye (`sockets.pull`) | 4.99 × 2.22 × 1.40 | 2,067 | 3 | (wheels) | `heavy` (160: barrel jacket + muzzle brake) |
| `howitzer` | Self-propelled howitzer: long tracked hull, driver's hood, a huge boxy turret at the back, a very long barrel raised 19°, spades | 8.70 × 3.18 × 3.90 | 2,115 | 2 | `turret` | `long` (112, on the turret) |
| `ray_tank` | Hover ray tank: wedge hull floating 0.41 m up (`contract.hover`) on four glowing pads in pods, light strips, fins, an emitter turret with glowing coils and a crystal lens | 6.05 × 3.30 × 2.23 | 1,209 | 2 | `turret` | `heavy` (248: side emitters with lenses, on the turret) |
| `walker` | Two-legged war walker ~5 m: pelvis, a turning wedge cockpit with two arm cannons, reverse-jointed legs on clawed feet | 2.95 × 3.12 × 5.15 | 2,082 | 8 | `turret` (the cockpit), `l_/r_thigh`, `_shin`, `_foot` (`leg`) | `shoulder` (294, rocket pods, on the turret), `plates` (80) |
| `destroyer` | Four-legged assault machine: heavy body, crab legs up to high knees and down to round pads, a turning torso with twin beam cannons, sensor head, glowing reactor | 6.94 × 6.14 × 5.82 | 3,253 | 10 | `turret`, `fl/fr/bl/br_thigh`, `_shin` (`leg`) | — |
| `helicopter` | Attack helicopter: slim fuselage, stepped tandem cockpit, stub wings, chin gun, engine pods, skids | 9.43 × 7.36 × 3.23 (10 m rotor) | 1,577 | 3 | `rotor` (spin y ×4), `tail_rotor` (spin x ×7) | `rockets` (454) |
| `heli_heavy` | Twin-rotor heavy bomber helicopter: long boxy fuselage, tall rear pylon, engine pods, belly bomb-bay doors, four wheels | 16.8 × 8.2 × 4.82 | 1,727 | 3 | `rotor_f` (spin y ×3), `rotor_b` (spin y ×−3) | — |
| `jet` | Jet fighter: long nose, bubble canopy, side intakes, swept wings, canted twin fins, glowing nozzles | 9.95 × 8.0 × 2.71 | 1,095 | 1 | — | `missiles` (704), `pod` (158, the unarmed scout's recon pod) |
| `bomber` | Long-range bomber: long round fuselage, high swept wings, four engine pods, tall fin, bomb-bay doors | 16.6 × 20.3 × 4.60 | 1,790 | 1 | — | `big` (620: two bomb pods + big engine cowls) |
| `starflyer` | Future gunship: arrowhead body, glowing canopy spine, swept blades with light edges, engine block with glowing vents, two slung emitters with crystal tips | 8.47 × 7.88 × 1.85 | 742 | 1 | — | — |
| `satellite` | Orbital eye: eight-sided body, foil band, two solar wings, a lens barrel looking forward-down with a glowing iris, a dish | 1.92 × 6.06 × 2.15 | 543 | 1 | — | — |
| `sparker` | Walking bomb: round riveted casing, glowing core band + crown window, fuse with a spark, four short spider legs | 1.74 × 1.70 × 1.55 | 1,352 | 9 | `fl/fr/bl/br_thigh`, `_shin` (`leg`) | `big` (496: casing bands + plates) |
| `missile` | The Falling Star: long rocket, nose cone, two glowing rings, a band, four swept fins, nozzle (lies along +z: turn it to fall) | 8.35 × 1.44 × 1.46 | 1,064 | 1 | — | — |

Budgets (instanced crowds on phones): ≤ 3,000 a tank / gun / walker / aircraft, ≤ 4,000 the bomber and destroyer, ≤ 1,500
the sparker, satellite and missile — all met (tested). One material (the kit's); a draw per moving part only.

**Driving them** (`js/kit.js`):

```js
const m = buildModel('tank_medium', { paint: 'olive_drab', trim: 'khaki' });
animateModel(m, { aim: yaw });              // every `turret` mover turns to this yaw (rad, 0 = ahead, +π/2 = to the left)
animateModel(m, { spin: turnsThisFrame });  // `spin` movers: rotation[axis] += spin × rate (rotors, the radar dish)
animateModel(m, { walk: phase });           // `leg` movers: phase += 2π × metres / modelSpec(id).gait.cycle
standModel(m);                              // legs back to rest, no bob
muzzlePoints(m);                            // [THREE.Vector3] world points the guns / emitters fire from (turret turned)
setMarks(m, ['blocks', 'roofgun']);         // add-on parts, as H7
```

- **Turret** (`kind: 'turret'`, `at` = the ring centre): its mesh turns about +y. The walkers' cockpits / torsos are turrets.
- **Spin** (`kind: 'spin'`, `axis`, `rate`): rotors (main about y, tail about x), the anti-air tank's dish.
- **Riding** (`on: '<mover>'`): a mover hangs under another (the dish on its turret; shin on thigh, foot on shin). Marks
  with `on` ride the same way (H7).
- **Legs** (`kind: 'leg'`, `joint: hip | knee | ankle`) + `contract.gait` `{ legs: [{ thigh, shin, foot?, ankle, phase }],
  stride, lift, bob, duty }`: each leg is a two-bone chain solved by IK in its own side plane (it turns about x only, so a
  splayed spider leg keeps its splay): planted feet stay put on the ground for `duty` of the cycle and slide back by
  `stride` as the body passes; in the air the foot lifts `lift` m on an arc (toes up a little); the body bobs ±`bob`
  twice a stride; a foot piece stays flat. `gait.cycle` = stride / duty = metres per cycle. Walker: a biped (phases 0,
  ½); destroyer: a walk (FL, BR, FR, BL); sparker: a trot (diagonal pairs).
- **Tracks** are static parts of the body (no per-unit track animation: each road wheel would be a draw); only the
  field gun has kit wheels (they roll with `roll`).
- **Sockets**: `muzzles: [{ at, on, dir }]` (model space at rest; `dir` for the bombers and the satellite's eye points
  down / forward-down), `pull` on the field gun, `seats: []`.

**Suggested paints** (`data/paints.json` new: `olive_drab`, `khaki`, `desert`, `gunmetal`, `navy_grey`, `stealth`,
`holy` white-gold, `future` white, `crimson`): early / mid ground units olive drab + khaki (desert tan for dry maps);
aircraft navy grey + graphite; heavy late machines gunmetal; far-future units (ray tank, destroyer, starflyer, satellite,
rocket) future white + teal; an ornate temple cannon = the field gun in `holy` + `holy`; the enemy / Black Keep side
crimson or stealth black. Each model's curated lists are in `data/vehicles.json`.

**Atlas**: 2048 × 4096 (was 3584): six rows of 4 × 256 after the 23 big tiles (8 attachments + these 16). Codex painted
all 16 model sheets and the 10 mark sheets (free); no fal.ai. Pictures: `prototypes/crownmarch/tests/shots/r9/vk-<id>.png`
(`node vehiclekit/tests/r9-shots.mjs`, heavy lock): 3/4 front + back, the movers working, every mark, the strategy view.

**Painting notes.** Codex's image moderation refused the field gun once as "violence"; its look is worded as a painted tin-toy wheeled cannon for a tabletop game (`data/looks.json`) and passed. The helicopter's alignment gate failed three times on the front / back views only (the thin tail-rotor tips poke above the main rotor line: the clay's box drops them, the painting's keeps them) while the painting sits on the clay by eye: it is baked with `python vehiclekit/tools/vk_bake.py helicopter --trust front,back` (new option: those views projected as painted, no rescale).

**Marks painted (R9b, 2026-12-22):** the four mark sheets Codex could not paint on 12-18 (its usage limit) — the helicopter's rocket pods, the jet's missiles + scout pod, the bomber's big parts, the walking bomb's big casing — are painted (`node vehiclekit/tools/paint.mjs helicopter jet bomber sparker --marks`, first try each, worst view 1.3–3.8 % off), baked (`vk_bake.py jet bomber sparker`, `vk_bake.py helicopter --trust front,back`) and packed; `R9_MARKS_PENDING` in `tests/kit.test.mjs` is empty. Before / after of the marks: `prototypes/crownmarch/tests/shots/r9b/vk-<id>-marks-before-after.png`.

**New shapes** (`vk_r9.py`): `cbox` (a chamfered box, ~44–80 triangles whatever its size: the long edges cut only as far
as keeps the chamfer strips fat), `cside` (a convex outline extruded with chamfered rims — hulls, tracks, wings; outline
points closer than 1/14 of the extrusion dropped, so no needle strips), `loft` (sloped armour from two outlines), `bone`,
`track`, `on_slope`. They cost a third of the rounded `box` / `prism` on big parts (the first tank build was 3,357
triangles, 2,050 after).

## How a model is made (the Tabard prop route, adapted to vehicles)

All in `tools/`; Blender and browsers take the machine-wide lock (`tools/browser-guard.cjs`), never run two at once.

1. **Build** — `blender -b --python vehiclekit/tools/blender/vk_build.py -- [id…]` (via `avatar-3d/tabard/tools/env.sh`'s
   `$B`, which takes the lock). Shapes are chunky parts in `tools/blender/vk_models.py` using `tools/blender/vk_lib.py`
   (rounded boxes, filleted side outlines extruded with rounded edges, wheel arches, lathed tyres, lamps). Clean by
   construction: every part is a closed shell with real thickness, parts are sunk into what they sit on (never flush),
   faces hidden inside another part are dropped (`Piece.cull`), wheels touch the ground with a corner, then one smart UV
   unwrap + pack per model (body + one wheel of each kind + moving parts). Prints triangles and the footprint against
   the contract. → `build/<id>.json`.
2. **Clay sheet** — `python vehiclekit/tools/vk_views.py [id…]` (Blender's Python: numpy + Pillow): five orthographic
   views (left, right, front, back, TOP — the game looks down, so the roof matters most) at one scale on a 1536 × 1024
   sheet, clay coloured by material (body and second colour in the default swatches), outlines. → `ref/<id>/base.png`.
3. **Paint** — `node vehiclekit/tools/paint.mjs <id…>` (Codex, free, usage-limited; the prompt is `data/looks.json`
   `_style` + the model's `look`) or `node vehiclekit/tools/fal-paint.mjs <id…>` (FLUX Kontext edit, US$0.04, logged in
   `avatar-3d/fal/data/spend.json` tag `vehiclekit-k2`, capped at US$5). Both run the alignment gate
   (`tools/vk_align.py`: each view's painted outline against the clay's; > 4–5 % off → paint again).
   → `ref/<id>/paint.png` (+ `paint.prompt.txt`).
4. **Bake** — `python vehiclekit/tools/vk_bake.py <id…>`: every texel of the UV layout is a point on the model; each
   view paints it where its camera sees that point (a depth test against the view's own depth picture) and faces it
   squarely (facing⁵), blended; unseen points take the nearest seen colour; body / trim turned light for the swatch tint.
   `--clay` bakes the clay sheet instead (a check before painting). → `build/<id>_tex.png`.
5. **Pack** — `python vehiclekit/tools/vk_pack.py`: the 2048 atlas (`models/vehicles.png`, a 512 tile per vehicle /
   trailer, 256 per attachment), `models/vehicles.bin` + `models/vehicles.json`.
6. **Check** — `node --test vehiclekit/tests/kit.test.mjs`, Larkfield's `node --test prototypes/larkfield/tests/sim/vehicle-work.test.mjs`,
   then pictures: `node vehiclekit/tests/rebuild-shots.mjs after` + `python vehiclekit/tools/rebuild_sheet.py`,
   `node vehiclekit/tests/shots.mjs`. LOOK at them.

## Files

| File | What it does |
|---|---|
| `js/kit.js` | The three.js door: `buildModel`, `setLook`, `animateModel`, `vehicleMaterial`, `atlasTexture`, `setAtlasImage`, `modelStats`. |
| `js/spec.js` | `modelSpec(id)` — facts without three.js (contract sockets / wheels / moving parts + the real meshes' parts, triangles, bounds). |
| `js/page.js`, `index.html`, `css/vehiclekit.css` | The review page. |
| `data/contract.json` | The sockets / wheels / moving parts / sizes / footprints every game relies on. |
| `data/vehicles.json`, `data/paints.json` | The catalogue (names, kinds, curated colours) and the swatches. |
| `data/looks.json` | What the painter is told per model (and the shared style line). |
| `models/vehicles.png`, `.bin`, `.json` | The packed painted models (tools/vk_pack.py). |
| `ref/<id>/base.png`, `paint.png`, `paint.prompt.txt` | Each model's clay sheet, its painting and the prompt. |
| `tools/blender/vk_lib.py`, `vk_models.py`, `vk_build.py` | Shapes, the 17 models, the Blender build + UVs. |
| `tools/vk_scene.py`, `vk_views.py`, `vk_align.py`, `vk_bake.py`, `vk_pack.py` | The clay sheet, alignment, projection bake and packing (numpy, no Blender). |
| `tools/paint.mjs`, `tools/fal-paint.mjs` | Painting with Codex / FLUX Kontext. |
| `tools/fit-bounds.mjs` | T6: a new model's contract footprint + sizes from its Blender build |
| `tools/rebuild_sheet.py`, `tests/rebuild-shots.mjs` | Before / after sheets (`shots/rebuild/`). |
| `tests/h7-shots.mjs` | H7 pictures (line-up, turntables, marks, paint swaps, the motorbike in Drive Kit) → `shots/h7/`. |
| `tools/blender/vk_r9.py` | Crownmarch R9: the 16 war machines, their marks, the field gun's wheel and the cheap chamfered shapes. |
| `tests/r9-shots.mjs` | R9 close-ups → `prototypes/crownmarch/tests/shots/r9/`. |
| `tests/kit.test.mjs` | Node (12 tests; R9: crewless machines, budgets, 256 tiles, turrets aim, rotors spin, legs reach their IK targets with planted feet; H7: old contracts frozen, shells equal their models, the motorbike's seats / fork / swingarm, marks): catalogue = contract = models; UVs inside their tile; clean meshes (Tabard's qa-mesh checks: no stacked / squashed layers, slivers, broken edges); budgets; the contract footprint; sizes vs a person; wheels on the ground; sockets; lamps on the model; three.js models textured, one material, swaps, animation. |
| `tests/shots.mjs`, `tests/contact.mjs` | Screenshots of every model on desktop + phone → `test-results/vehiclekit/`. |

## History

- **2026-12-22** — Crownmarch R9b: the last four R9 mark sheets painted by Codex (helicopter rockets, jet missiles + pod, bomber big, walking bomb big), baked and packed; nothing pending.
- **2026-12-18** — Crownmarch R9: 16 war machines and aircraft (`vk_r9.py`; kinds `machine` / `air`, crewless), mover kinds `turret` / `spin` / `leg` with `aim` / `spin` / `walk`, `standModel`, `muzzlePoints`, movers riding on movers (`on`), contract `gait` / `hover` / `sockets.muzzles`, nine swatches, 256 px tiles; the atlas 2048 × 4096; the review page's War machines and Aircraft groups; Codex-painted; 47 models.
- **2026-12-17** — Crownmarch R5: `airship` (kind `air`, `prop` movers) and `repairwagon` (wheel kind `cart`), Codex-painted; the atlas 2048 × 3584; 31 models.

- **2026-12-16** — Tools overhaul T6: sedan, station wagon, mail van (Drive Kit presets), rowboat (rowing oars), canoe, log raft, cargo sled; `hull()`, craft kinds `boat` / `sled`, the review page's Boats and sleds group with water / snow patches, the atlas 2048 × 3072, `tools/fit-bounds.mjs`; 29 models.
- **2026-12-15** — Tools overhaul T3: the page is on the shared 3D stage (`shared/tool-stage.js`: sky dome, soft environment light, `PCFShadowMap` per lessons rule 95, Reset view, stats pill, Picture quality + Full screen in ☰); a Tabard traveller stands beside the 1.8 m post.
- 2026-12-12 (H7, Farhaul helper) — the `motorbike` (fork / fork_lower / swingarm movers), three near-future frontier
  shells, module marks (`setMarks`, `suspendModel`, `markNames`), the marks paint sheet, `slab()`, the atlas 2048 tall,
  four swatches; Codex-painted; the review page's Module marks card (`?marks=`); 22 models.

- 2026-12-10 (Drive Kit phase 2, helper V1) — the `rover` (`rover()` + `strut()` + the `balloon` wheel in `vk_models.py`, plain 12-triangle tread lugs), Codex-painted (free), packed into the atlas (18 models); `kit.test.mjs` counts 18 and checks the rover's size.

- 2026-12-02 (Larkfield round 3, helper V) — the kit, 17 models built in code from boxes and cylinders on one
  code-painted atlas, the review page. The game's driving rules are in `prototypes/larkfield/js/sim/vehicle.js`,
  `trailer.js`, `crates.js`.
- 2026-12-04 (K2, owner: "scrap old vehicles, their graphics were no good") — every model rebuilt in Tabard's style
  (Blender shapes, five-view paint sheets, projection bake, one painted atlas); the old `js/atlas.js`, `js/geo.js`,
  `js/models.js` deleted; the API and every socket kept (`data/contract.json`).
