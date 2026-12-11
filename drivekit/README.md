# Drive Kit — vehicles with real suspension (Jolt Physics)

**Status:** experiment, phase 1 + 2 + 3 (2026-12-10, owner approved the plan in `docs/vehicle-physics-research.md`). The
**jeep** (Vehicle Kit) and a new **all-terrain rover** (six 1.1 m balloon tyres on long-travel pillar suspension, front
and rear wheels steer, very high grip; built in Vehicle Kit's Blender path and painted by Codex) drive on Jolt Physics'
own car model: real springs and dampers, tyre grip curves, engine with a torque curve, gearbox, differentials and
anti-roll bars. Four seats each: walk up and get in (the nearest door; the driver's seat while it is free), change seats,
get out on clear ground; Tabard riders sit in the seats (the library's driving and sitting clips, pelvis pinned to the
seat every frame). Chase camera + hood / seat view. Keys, controller and touch (UI Kit). A **Tuning panel** with Jolt's
own settings, live. Runs on its own test track and in **Realm Kit** (its Drive button). 9 Node tests; desktop and
phone-sized browser runs with 0 console errors. **Phase 3 (2026-12-10, V2): trees knock down** — Tree Kit decides
each hit (treekit/README.md "Felling"): saplings and bushes are flattened as the car rolls through, young trees snap at
speed and the car carries on slower by the energy the break took, grown trees stop it dead; the felled tree falls along
the car's path and is gone for good (Realm Kit's edits list). 12 Node tests.
**Play:** http://localhost:8401/drivekit/ (LAN: http://192.168.1.111:8401/drivekit/) — `?v=rover` starts in the rover,
`?walk=1` on foot, `?at=logs|bumps|ramp|slope30|slope50|moguls|rocks` at a place. In Realm Kit:
http://localhost:8401/realmkit/ → **Drive** (key 4) puts a jeep in front of you; the Drive bar adds a jeep or a rover.
**Next:** water (wading drag / floating), ground grip by surface (mud, sand, snow through the ground body's friction), the
rest of the fleet (pickup, hatchback, box truck, tractors with trailers on a hinge, the bicycle on Jolt's motorcycle
controller), a gun mount + gunner seat, get-in / get-out clips.
**Parked:** multiplayer seats (server-owned seats, driver-owned physics — Oathwild later); low gravity for the rover
beyond the gravity slider (the research's grip-gravity fix).

## What you can do

| | Keys | Controller | Touch |
|---|---|---|---|
| Walk to a vehicle, get in | W A S D, **E** | left stick, Y | stick, **Get in** |
| Gas / brake, then reverse | W / S (hold S) | right / left trigger | stick up / down |
| Steer | A D | left stick | stick left / right |
| Handbrake | Space | A | **Handbrake** |
| Get out | E (below ~7 km/h driving, ~11 km/h as a passenger) | Y | **Get out** |
| Next seat / a seat | X / 1–4 | X | **Next seat**, the seat chips |
| Camera (chase ↔ hood / seat) | C | right shoulder | **Camera** |
| Look round | drag | right stick | drag |
| Gears by hand (gearbox set to "by hand") | R / F | d-pad up / down | — |
| Tuning | T | Back / View | **Tuning** |

The readout shows speed, gear (R, N, 1–5) and rpm; the seat chips who sits where. **Passengers** (review page) fill the
free seats with Tabard townsfolk. Getting out picks the rider's own side, then the other side, behind, in front: never
into a trunk, a rock, another vehicle, deep water, a drop or ground too steep to stand on.

## API

```js
import { createDrive } from '<playground>/drivekit/js/drive.js';
const drive = await createDrive({
  ground: { heightAt(x, z), rows?(x0, z0, step, n, j0, j1), waterAt?(x, z) },   // the host's ground
  trees?: { near(x, z, r) → [{ x, z, r, id?, soft? }], impact?(trunk, { mass, speed, dir, energy, vehicle }) → { broken, energyLeft } },
});
const v = drive.addVehicle('jeep' | 'rover', presetOverride?, { at: [x, z] | [x, y, z], yaw });
v.drive({ throttle, steer, handbrake });   // −1..1 (throttle − = brake, then reverse; steer + = right)
drive.step(dt);                            // fixed 60 Hz (≤ 3 steps a frame), ground patches, tree posts
v.pose  → { pos, quat, wheels: [{ y, steer, spin }] }   // blended between steps: draw this (smooth)
v.state → { pos, quat, vel, forward, speed, rpm, gear, contacts, wheels: [{ len, contact, … }] }
drive.enter(v, rider, seat | 'nearest', fromXZ) · drive.swap(rider, seat?) · drive.exit(rider) → { ok, at, reason }
v.def … v.tune()                           // change Jolt settings live (rebuilt in place when the shape changes)
drive.setGravity(g) · drive.nearest(x, z, within) · drive.seatPose(v, i) · drive.addStatic(kind, …) · drive.stats
```

It knows nothing about Realm Kit. A host plugs in a **ground source** and optionally a **tree source**:

- `heightAt(x, z)` — the ground. Drive Kit samples it on a **heightfield patch of 129 × 129 points at 2 m (256 m)**
  around each vehicle, on the world's own 2 m lattice, and rebuilds the patch a band of rows a frame (2 ms) once the
  vehicle is 56 m from its centre (centred a second ahead). Optional `rows(...)`: a batch of rows at once (Realm Kit's
  lattice: a whole patch in 48 ms instead of 580 ms point by point; matches `realm.groundAt` to 7 mm).
- **Local origin**: Jolt sees `world − origin`; the origin follows the focus vehicle's patch (shifting every body), so a
  realm 64 km across drives the same as one at 0 (the tests run 30 km out).
- `trees.near(x, z, r)` — trunks (and rocks) near a vehicle within 40 m: solid ones become static posts (slippery,
  friction 0.15, so tyres slide off a trunk instead of climbing it); `soft` ones (saplings, bushes) get no post.
- `trees.impact(trunk, { mass, speed, dir, energy, vehicle })` — **phase 3 (V2): checked BEFORE each physics step** for
  every trunk in a moving vehicle's path this step (ahead along its velocity, within its half-width; speed counted toward
  the trunk). Tree Kit's `createFelling().impact(trunk.id, …)` answers `{ broken, fallDir, energyLeft }`: broken → the
  post is removed before the step, never comes back, and only the part of the velocity toward the trunk is cut to
  `√(2·energyLeft/m)`; not broken → the post stays, the vehicle stops against it, and the same trunk is not asked again for
  half a second. The older `'break'` / `null` answers still work (60 % of the speed kept). `drive.stats.impacts / broken /
  hits` (the last few: along, side, speed, energy left, speed after). The fall, the leaves, the stump, what lies there, the
  threshold and the edits list are Tree Kit's; `js/realm-drive.js` wires Realm Kit's trees (`trees`) and rocks (`rocks`).

`js/session.js` (`createDriveSession`) is the page glue both pages use: spawn and draw vehicles, get in / swap / out,
riders, cameras, readout, seat chips, prompts, the Tuning panel. `js/realm-drive.js` is the Realm Kit adapter.

## Tuning — Jolt's own settings

Owner, 2026-12-10: *"no not an arcade / realistic slider. that is just a concept. use whatever sliders come with the
engine."* Every control is one Jolt setting (`js/tuning.js`, the Jolt name in each row's `jolt`):

| Group | Controls (Jolt setting) |
|---|---|
| Body | Weight (`mMassPropertiesOverride.mMass`), centre of mass height / forward (`OffsetCenterOfMassShape`), tip-over limit (`mMaxPitchRollAngle`, 180 = off) |
| *Axle* suspension (per axle: front, middle, rear) | Shortest / longest (`mSuspensionMinLength` / `MaxLength`), preload, spring stiffness Hz + damping (`mSuspensionSpring`), anti-roll bar (`VehicleAntiRollBar.mStiffness`) |
| *Axle* tyres and brakes | Forward grip peak / slip at the peak / grip spinning (`mLongitudinalFriction` curve), sideways grip peak / slide angle / grip sliding (`mLateralFriction`), steering lock (`mMaxSteerAngle`; negative steers the other way — the rover's rear axle), brake, handbrake, wheel inertia and spin damping |
| *Axle* differential | Final drive ratio, left / right split, limited slip (1 = locked), share of the engine (`VehicleDifferentialSettings`) |
| Drivetrain | Limited slip between axles (`mDifferentialLimitedSlipRatio`) |
| Engine | Most torque, idle, red line, torque at idle / middle / red line (`mNormalizedTorque`), inertia, damping |
| Gearbox | Automatic / by hand (`mMode`), every gear ratio, reverse, change up / down rpm, change time, clutch release, wait between changes, clutch strength |
| Wheel contact | Cylinder (the tyre's real shape) / ball / line (`VehicleCollisionTester…`), tyre edge rounding |
| World | Gravity (normal / a moon's) |
| Frame numbers | physics ms a frame, steps, one step, Jolt load time, patches rebuilt, trunks as posts, bodies |

Changes apply at once; the body's shape, centre of mass, contact test and gear count rebuild the vehicle in place (same
spot, same speed). **Presets**: Stock, the variants in `data/vehicles.json` (jeep: Soft trail, Rally, Rear drive only;
rover: Crawler, Soft and bouncy, Front steering only) and **My tuning** (kept in this browser per vehicle); **Reset**.
Tyre grip is applied as *tyre × ground* (Jolt's default is the square root of the product): the numbers in the panel are
the real grip, and a ground body's friction (mud, ice) will scale it in proportion.

## The vehicles

| | Jeep | Rover |
|---|---|---|
| Model | Vehicle Kit `jeep` (4 seats, open, roll bars) | Vehicle Kit `rover` (new: 7,169 triangles, 9 draws + 6 pillar legs) |
| Weight, centre of mass | 1,250 kg, 0.62 m | 1,400 kg, 0.6 m (batteries low) |
| Wheels | 4 × r 0.38 m, front steers 34° | 6 × r 0.55 m balloon, front 32°, rear −20° (counter-steer), middle fixed |
| Suspension | 0.12–0.42 m, 1.5–1.6 Hz | 0.15–0.8 m long travel, 1.05 Hz, damping 0.5 |
| Tyre grip (peak) | 1.15 forward, 1.1 sideways, drops when sliding | 1.9 / 1.8, stays high |
| Drive | 4WD, 40 / 60 front / rear, 5-speed automatic | 6WD (three differentials), 4-speed, low ratios |
| Seats | Driver, front passenger, back left, back right | Driver, front passenger, back left, back right |
| Gunner | **none** — no gun mount on the model yet (a roll-bar mount socket to add in Vehicle Kit) | **none** (a mast mount could carry one) |

The rover's pillar legs: each wheel slides on a vertical leg in a housing on the body (the leg is Vehicle Kit's `strut`
mover; Drive Kit clones it onto every wheel's pivot), exactly the straight-line travel Jolt's suspension models.

## Measured (this PC, RTX 3080 Ti; "4× slower" = Chrome's CPU throttle, closer to a phone)

| | Desktop | Phone-sized | Phone-sized, 4× slower CPU |
|---|---|---|---|
| Jolt download + compile | 92–113 ms (cached), ~420 ms first time | 92 ms | ~315 ms |
| Physics a frame (two vehicles, track) | 0.25–0.3 ms | 0.25 ms | 1.3 ms |
| Frame time driving (median / p95) | 16.7 / 16.7 ms | 16.7 / 16.8 ms | 16.7 / 16.8 ms |
| A full ground patch (track source) | 1.6 ms | — | 7.2 ms |
| A full ground patch in Realm Kit (`rows`) | 48 ms (sliced 2 ms a frame when driving; the first one at spawn is whole) | | |
| Review page ready | 2.0 s | 2.0 s | 6.8 s |

Lag recorder notes (Realm Kit, Look → Freezes, and the review page's own recorder): `drive: Jolt loaded N ms`, each
spawn and where, getting in, and any frame where Drive Kit took over 8 ms with its parts (physics, ground, trees).
Stalls with Drive Kit in them, Realm Kit desktop: 144 ms (Jolt load + first patch + the jeep's shaders), 73 ms (a rover
spawned). Shaders: each spawned vehicle is compiled before it shows (`renderer.compileAsync`), passengers too; the
walker is built by Realm Kit's own warm-up.

## Tests and tools

- `node --test drivekit/tests/drive.test.mjs` — 9 checks (~1 s): suspension settles level with every wheel on the drawn
  ground at its sag (`g / (2πf)²`); the rover climbs a 50° slope from rest the jeep can't start up; the rover crosses the
  log pile; seats (door picks, swaps, the driver can't leave at speed, exits clear of a trunk and the vehicle, on the
  ground); the ground patch rebuilt over 400 m with the origin following and no fall-through; same inputs → the same
  result byte for byte; tuning (every control maps to a value in range with a Jolt name, live change raises the ride,
  gear count change rebuilds in place at the same speed, variants); trunks are posts; impacts are reported and a broken
  trunk lets the jeep through.
- `node --test drivekit/tests/felling.test.mjs` — 3 checks with Tree Kit's own rules (V2): a sapling is flattened (no
  post, barely slowed, felled for good); a young pine snaps at speed and slows the jeep by about its break energy, falling
  the way the jeep went (stump_broken); a grown oak stops the jeep dead and stands.
- `node realmkit/tools/fell-look.mjs` — in Realm Kit: chop, then the jeep and the rover into small and big trees (Realm
  Kit README "Felling").
- `node drivekit/tools/look.mjs [steps]` — the review page in a real browser (takes the heavy-job lock): start, jeep,
  bumps, ramp, climbs, rover moguls, logs, passengers + out + back in + seat view, tuning (a live change measured),
  the suspension strip, `perf`; `realm` = Realm Kit's Drive button end to end. `PHONE=1` phone-sized, `THROTTLE=4` a 4×
  slower CPU. → `test-results/drivekit/` (`strip-desk.png`: the rover's wheels riding over the log pile, 10 frames); a copy of the key pictures is kept in `drivekit/shots/`.

## Files

| File | What |
|---|---|
| `js/jolt.js` | Loads `vendor/jolt/jolt-physics.wasm.js` once (single-thread WASM, no cross-origin headers) |
| `js/world.js` | The Jolt world: layers, the local origin, static bodies |
| `js/ground.js` | The heightfield patch that follows a vehicle |
| `js/vehicle.js` | A Jolt wheeled vehicle from a preset + a Vehicle Kit model: build, drive input, readings, live tuning / rebuild |
| `js/seats.js` | Seat roles, door picks, swaps, exit points (pure) |
| `js/drive.js` | `createDrive`: vehicles, fixed steps + blending, patches, tree posts + impacts, seats, statics |
| `js/tuning.js`, `js/panel.js` | Jolt's settings as controls; the Tuning panel |
| `js/view.js`, `js/riders.js`, `js/camera.js`, `js/input.js` | Drawing (Vehicle Kit model, wheels, pillar legs), Tabard riders, cameras, keys / controller / touch |
| `js/session.js`, `js/realm-drive.js` | Page glue (both pages); the Realm Kit adapter |
| `js/track.js`, `js/page.js`, `index.html`, `css/drivekit.css` | The test track and the review page |
| `data/vehicles.json` | The presets (Jolt settings per vehicle), variants, seat roles |

## Licences

- **Jolt Physics / JoltPhysics.js** 1.1.2 — MIT (Jorrit Rouwe), `vendor/jolt/` (`jolt-physics.wasm.js` + `.wasm` +
  `types.d.ts` + `LICENSE`, from `npm pack jolt-physics@1.1.2`). Listed in `vendor/README.md` and `shared/credits.json`.
- The rover model: ours (Vehicle Kit's Blender code, painted by Codex). The riders: Tabard. No fal.ai.

## Known

- Phase 1 stops at the water's edge: vehicles drive along river and lake beds (no drag or floating yet).
- The first ground patch at a spawn is built whole (48 ms in Realm Kit); later ones are sliced.
- No get-in / get-out clips yet (a 0.4 s blend into the seated pose); no gunner seat (no gun mount on either model).
- On a 50° climb the rover is near its limit: it gets up from rest, slower when the frame rate wobbles.
- The rover's texture is coarser than the jeep's on screen (a bigger vehicle in the same 512 px atlas tile).

## History

- **2026-12-10 — phase 3 (V2 helper)**: trees through Tree Kit's felling (pre-step impact check, soft trunks, energy left
  → new speed, slippery posts); Realm Kit's trees as the tree source; 3 tests.
- **2026-12-10 — phase 1 + 2 (Claude helper)**: Jolt vendored; the kit; jeep + rover (new Vehicle Kit model, Blender +
  Codex paint); seats, riders, cameras, inputs; Tuning panel; test track + review page; Realm Kit's Drive button;
  tree source shaped for Tree Kit (owner: felling belongs in Tree Kit); 9 tests; browser runs desktop + phone.
