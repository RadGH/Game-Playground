# Drive Kit — vehicles with real suspension (Jolt Physics)

**Status:** **Arcade (2026-12-22, for Railbloom): a top-down car and helicopter without Jolt** (`js/arcade.js`, pure, see "Arcade"). **F4 (2026-12-16, tools overhaul follow-up): water and snow** — a lake with a House Kit jetty and a snow field on the track; Vehicle Kit's **rowboat, canoe and log raft float and are rowed / paddled / poled** (buoyancy at float points, keel drag, strokes, beaching) and the **cargo sled is kicked along on snow** (runners: glide, bite, grind off the snow), all on Jolt (`js/craft.js`, `data/craft.json`); riders row, paddle, pole and kick (arm IK to the oars / paddle / handlebar on the sitting and idle clips). See "Water and snow (F4)". **T6 (2026-12-16, tools overhaul):** three townsfolk road cars from Vehicle Kit — **sedan**, **station wagon**, **mail van** — with their own presets (rear-wheel drive, road tyres, four-speed automatic; the van heavier, firmer and low-geared), parked beside the fleet on the test track and in the vehicle row. **T5 (2026-12-15, tools overhaul):** on foot the dressing is solid. T4 (2026-12-15, tools overhaul): **the test track is dressed** — the Biome Kit's painted ground with worn verges, woods of 18-27 m trees, boulders, fences, a garage, fuel stop, workshop, barn and hay store, all off the lanes and solid (`js/dress.js`). Experiment, phase 1 + 2 + 3 (2026-12-10, owner approved the plan in `docs/vehicle-physics-research.md`). The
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
the car's path and is gone for good (Realm Kit's edits list). 12 Node tests. **V3 (2026-12-11; owner: "the vehicles can't
go far without getting stuck or flipping over"): a drive score** (headless, 50 routes over 3 realm seeds, km per flip /
per stuck), Realm Kit's gentle ground smoothed at a vehicle's size, **stock presets re-tuned by a search over Jolt's own
settings** against the score, and a **Flip back upright** action (Q · controller B · a touch button, shown only while the
vehicle lies on its side or roof). See "Drive score (V3)". 13 Node tests. **R6 (2026-12-11, the owner's list): vehicles never end up inside trees (posts the drawn width, wheel guards, posts off the wheels' test, whole-footprint checks), feet rest on the floor (leg IK), railings and walls are solid, rocks up to 1 m are humps to climb, vehicles no longer near-black; see "Owner's list (R6)". 21 Node tests.** **H6 (2026-12-12, Farhaul's fleet): the bicycle and a motorbike on Jolt's motorcycle controller (lean, pedal power), the box truck, ground grip by surface (paved / gravel / dirt / grass / mud), health and crash damage, cargo mass, modules (each a named set of Jolt settings with a before → after reader), Build Kit bases as statics, Recover to the nearest road or the last safe spot; a Fleet panel and a vehicle picker on the review page. See "The fleet (H6)". 29 Node tests.** **R320 (2026-12-12, owner report): the bicycle and motorbike were far too weak (bicycle slower than running, 5 km/h up 10°; motorbike stuck on 25° grass) — re-geared pedals and knobby motorbike tyres; see "R320" under the fleet. 31 Node tests.**
**Play:** http://localhost:8401/drivekit/ (LAN: http://192.168.1.111:8401/drivekit/) — `?v=bicycle|motorbike|jeep|rover|boxtruck|sedan|wagon|mailvan|rowboat|canoe|raft|sled` starts
in that vehicle, `?walk=1` on foot, `?at=logs|bumps|ramp|slope30|slope50|moguls|rocks|surfaces|grade14|jetty|snow` at a place. **Fleet**
(M) opens the fleet hooks (modules, cargo, health, Recover, the grip table). In Realm Kit: http://localhost:8401/realmkit/ →
**Drive** (key 4) puts a jeep in front of you; the Drive bar adds a bicycle, motorbike, jeep, rover or truck.
**H7 (2026-12-12):** the motorbike is Vehicle Kit's own two-seat model (rider + pillion; its fork turns about the raked
axis, its swingarm follows the back wheel), `addVehicle(id, null, { shell: 'jeep_frontier' })` draws a near-future shell
with the same physics, `view.setMarks([...])` shows module marks; on a phone in Realm Kit the readout sits beside the
minimap. See "The fleet (H6)" → "H7".
**Next:** a pedalling clip for
the bicycle rider (the sitting clip with the feet on the pedals today); wading drag for wheeled vehicles in water; craft in Realm Kit's rivers and lakes; the pickup,
hatchback and tractors with trailers on a hinge; a gun mount + gunner seat; get-in / get-out clips.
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
| Flip back upright (only on its side or roof, nearly still) | Q | B | **Flip back** (shown only then) |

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
drive.setGravity(g) · drive.nearest(x, z, within) · drive.seatPose(v, i) · drive.addStatic(kind, …) · drive.removeStatic(o) · drive.stats
```

It knows nothing about Realm Kit. A host plugs in a **ground source** and optionally a **tree source**:

- `heightAt(x, z)` — the ground. Drive Kit samples it on a **heightfield patch of 129 × 129 points at 2 m (256 m)**
  around each vehicle, on the world's own 2 m lattice, and rebuilds the patch a band of rows a frame (2 ms) once the
  vehicle is 56 m from its centre (centred a second ahead). Optional `rows(...)`: a batch of rows at once (Realm Kit's
  lattice: a whole patch in 48 ms instead of 580 ms point by point; matches `realm.groundAt` to 7 mm).
- **The ground changed** (H4, Realm Kit's edits layer): `drive.refreshGround(x0, z0, x1, z1)` samples every patch over
  that rectangle again — under a vehicle (within 12 m) at once and only the part inside the rectangle (`patch.refresh(true,
  rect)`: a 120 m road under a parked jeep 15 ms desktop, ~76 ms phone-sized ×4), elsewhere a few rows a frame through
  the usual follow. `drive.groundY(v, x, z)` / `patch.rayY(x, z)`: the height Jolt itself has there (a ray onto the
  heightfield; Realm Kit's tests check it against the drawn ground: within 1.2 cm along 60 edits).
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
  threshold and the edits list are Tree Kit's; `js/realm-drive.js` wires Realm Kit's trees (`trees`) and rocks (`rocks`). R5 (2026-12-11): Realm Kit's rock posts are the drawn rock where it meets the ground (realmkit README "Owner's list (R5)"), and a rock standing under `LOW_ROCK` (0.5 m, its post's 4th number) gets no post — the tyres roll over it.

`js/session.js` (`createDriveSession`) is the page glue both pages use: spawn and draw vehicles, get in / swap / out,
riders, cameras, readout, seat chips, prompts, the Tuning panel. `js/realm-drive.js` is the Realm Kit adapter.

## The fleet (H6), 2026-12-12

For Farhaul (design `docs/haulroad.md` §5.5, §6, §13; plan `agent/haulroad-checklist.md` H6). Kit hooks only: repair costs,
recall, slots, fuel and prices are the game's (H8).

### The new vehicles

| | Bicycle | Motorbike | Box truck |
|---|---|---|---|
| Model | Vehicle Kit `bicycle` (cranks turn with the back wheel, handlebars with the front) | Vehicle Kit `motorbike` (H7; until then a stand-in: the bicycle at 1.3×): two seats, rider + pillion | Vehicle Kit `boxtruck` (two seats) |
| Physics | Jolt **MotorcycleController**: its lean controller leans into turns and holds the bike up; fork rake 20°; steering lock halves at 6 m/s | the same, fork rake 25°, halves at 9 m/s | WheeledVehicleController, **four-wheel drive** 40 / 60, six gears |
| "Engine" | the rider's pedalling: crank torque 130 N·m, 25–130 turns a minute, ten close gears (1.8 … 0.34) (R320; was 80 N·m, 25–110, seven gears 2.4 … 0.5) | 38 N·m single, 1,300–8,500 rpm, five gears | diesel 700 N·m flat, 700–2,800 rpm |
| Weight | 95 kg (bike + rider), centre of mass 0.95 m | 230 kg, 0.8 m, forward 0.15 m (no wheelies, no stoppies; H7 checked a lower 0.68 m: it leaned 37° and fell braking out of a turn, so it stays) | 4,200 kg empty, 1.05 m |
| Top speed (grass, measured) | 40.4 km/h (R320; was 27.6 — Farhaul still governs it to its design 28) | 85.8 km/h (design 85) | 79.2 km/h (design 80) |
| Health | 80 | 200 | 900 (jeep 450, rover 600) |

Measured while tuning: the motorbike first wheelied over backwards on a 17 % bank (centre of mass moved forward and lower),
then went over its front wheel braking hard from top speed (front brake 600 → 350 N·m); the bicycle could not climb steep
grass in its old six gears (a 2.4 bottom gear and more crank torque); the truck stalled in 4th on an 18 % grade with two
wheels on the ground — rear drive only got stuck 4 times in the score, four-wheel drive (now stock, rear drive is a variant)
2, with the tuning search's first step (damping 0.5 → 0.675). Jolt keeps an engine's torque at its rev limit, so top speed
comes from gearing and torque at the red line against the body's own speed damping; the clutch strength was raised where
a low-rpm "engine" (pedals) slipped.

**The 14 % grade** (`tests/h6.test.mjs`, also the track's **Gravel grade: 14 %**): the truck with 1.3 t of cargo (5.5 t)
climbs 200 m of 14 % gravel from rest, never below ~11 km/h, in 4th; empty it is faster. The bicycle climbs it at ~5.5 km/h
in its bottom gear (R320: 14.4 km/h).

### H7: the motorbike's own model, shells, marks (2026-12-12)

The motorbike preset now drives Vehicle Kit's `motorbike` (wheels 0.36 / 0.35 m instead of the stand-in's 0.442, wheelbase
1.42 m): final drive 13.5 → 10.7 and brakes 350 / 300 → 285 / 238 N·m (the same road speed and stopping force through the
smaller wheels), hull boxes moved down to the new seat (0.9 m), two seats (Rider, Pillion). Measured: top speed on grass
89.5 km/h (h6 test 80–92), a 37° lean in the test turn, brakes to a stop upright; **drive score 14.61 km, 0 falls, 0 stuck,
45.3 km/h, a wheel off 16.9 %** (stand-in: 14.6 km, 0 / 0, 44.7 km/h, 18 %). The view turns the fork about its raked axis
by the front wheel's steer angle and swings the swingarm with the back wheel's suspension (Vehicle Kit `suspendModel`).
`addVehicle(model, preset, { shell })` draws a Vehicle Kit shell whose contract is this model's (`shellOf`), e.g.
`'jeep_frontier'`; `createVehicleView({ marks })` / `view.setMarks(['rack', 'mast'])` show module marks.
Phone fix (lead's look): inside a host page (Realm Kit) on a phone the readout sits right of the 116 px minimap, a little
smaller (`drivekit.css`, `body:not(.dk-page)`); checked at 390 × 844: no overlap. Shots: `vehiclekit/shots/h7/drive-*`.

### H8: hooks for a game (Farhaul, 2026-12-12)

A game that owns its vehicles' rules drives the kit's session with: `createDriveSession({ governor(veh, input) → input,
actions(name, veh) → true when the host handled it, hide: ['tuning', …] })` — the governor changes the driver's input every
frame (Farhaul: its design top speed × the modules' share, and no drive on an empty tank), `actions` takes Recover
through the game's own cooldown and turns off Tuning and hand gears, `hide` removes dash / touch buttons;
`S.spawn(model, at, yaw, { shell, marks })`. `createRealmDrive({ spawnBar: false, governor, actions, hide })` passes them
through; `rd.place(model, [x, z], yaw, { shell, paint, marks })` puts a game's vehicle at its own spot, set down clear
(recover's placement) when something stands there. Nothing changes for the review page or Realm Kit's Drive button.

### R320: two-wheelers too weak (owner report #320, 2026-12-12)

*"The dirtbike and bicycle are super weak. Dirtbikes can go up steep hills but in this game they struggle at just 10 degree
incline. I can walk faster than the bicycle."* (Realm 47, ~1900 m up — nothing models thin air; checked.) Causes, measured
with `tools/climb.mjs` (straight slopes with a rounded toe, full throttle): **bicycle** — the pedal "engine" sat at its red
line almost all the time (a 110 turns-a-minute band, seven wide gears, 0.45 s per change), where its torque curve fell to
0.38; in bottom gear (2.4) its red line is ~6 km/h, and on a slope the auto box would not change up (back wheel slipping),
so it crawled up 10° at 5 km/h; flat top 27.6 km/h, below Realm Kit's run (8.5 m/s = 30.6 km/h). **Motorbike** — plenty
of torque, but the back tyre lost grip once spinning (0.88 past full slip), so on grass it spun at the red line in 1st:
20° at 13 km/h, 25° and 30° not at all. Fix (presets only, `data/vehicles.json`; jeep / truck / rover untouched):
bicycle 130 N·m, 25–130 turns a minute, torque flat to 0.6 then falling, ten close gears 1.8 … 0.34, quick changes
(0.08 s, 0.1 s apart), change up at 88 / down at 58, tyres [0.15 → 1.1, full slip 1.0]; motorbike tyres keep the H7 curve
up to a locked wheel (slip 1: braking and handling unchanged) and a **spinning** wheel digs in (slip 1.6 → 1.15, knobby
tyres). A first try with grip 1.15 at slip 1 made the bike swap ends braking hard in a lean (the h6 test caught it).

| (grass unless said) | Bicycle before → after | Motorbike before → after |
|---|---|---|
| Top speed, flat | 27.6 → 40.4 km/h (0–25 in 12.9 → 5.8 s; passes a runner's 30.6 at ~7 s in Realm Kit) | 89.6 → 89.6 km/h (0–60 5.8 → 5.5 s) |
| 5° (8.7 %), from rest | 11.5 → 16.8 km/h | — |
| 10° (17.6 %), from rest | 5.0 → 14.4 km/h | 46.1 → 47.4 km/h |
| 15° (26.8 %), from rest | stuck at 31 m (1.8 km/h) → 11.0 km/h | — |
| 20° (36 %), from rest | stuck at 17 m → 5.0 km/h | 13.1 → 20.1 km/h (dirt 35.3 → 38.5) |
| 25° (47 %), from rest | — | stuck → 17.7 km/h |
| 30° (58 %), from rest / 30 m run-up | — | stuck / stuck → 16.1 / 27.7 km/h (dirt 17.8 / 39.1) |
| 35° (70 %), 30 m run-up | — | stuck → 12.7 km/h (dirt 28.0) |
| Drive score (50 routes × 3 seeds) | 0 falls, **7 stuck**, 15.5 km/h → 0 falls, **0 stuck**, 19.2 km/h | 0 / 0, 45.3 km/h → 0 / 0, 45.3 km/h |

Realm Kit, seed 47, in the browser (`tools/r320-shots.mjs`, desktop): the walker runs 30.6 km/h; the bicycle on a dirt road
30 km/h at 7 s, 37.7 at 16 s, passing a second traveller running beside it at 30.6; up a 9.9° slope (sand) 11–15 km/h
from rest; the motorbike up a 19.7° slope (grass) from rest 18.7 km/h after 6 s; 0 console errors. Shots
`shots/r320/desk-*.jpg`, numbers `report-desk.json`, `before.json` / `after.json` (climb.mjs), `score-after.json`.
Farhaul still governs them (its `h8-drive` test): bicycle 27.3, motorbike 84.9 km/h (design 28 / 85).
Test: `tests/r320.test.mjs` (2: the bicycle's top speed vs a runner, spin-up, 10° ≥ 10 km/h, 15° ≥ 4; the motorbike's top
speed, 20° ≥ 15 km/h from rest on dirt and grass, no wheelie, 30° from a 20 m run-up never under 10 km/h and from rest).

### Ground grip by surface

`createDrive({ surface(x, z) })` names the ground under each wheel (sampled 10× a second where it touches); that tyre's
grip × `GRIP[surface]` (design §13): **paved 1.15 · gravel 1.05 · dirt 1.0 · grass 0.9 · mud 0.7** (kit defaults: sand 0.8,
snow 0.6, rock / bare earth / pad 1.0). In Realm Kit (`js/realm-ground.js realmSurface`): a player road or pad from the
edits layer (`realm.edits.surfaceAt`, H5), else a generated road (drawn as bare earth: highways gravel, roads and tracks
dirt; a trail dirt), else the land's strongest ground layer (grass and forest floor = grass, dirt,
sand, mud, rock, snow; water over the ground = mud). On the test track: five lanes side by side (`?at=surfaces`).

Measured (jeep braking from 50 km/h to a stop, `tests/h6.test.mjs`): **paved 9.6 m · gravel 10.4 · dirt 10.9 · grass 12.0 ·
mud 15.2** — against paved +8 / +14 / +25 / +58 % (the grip ratios say +10 / +15 / +28 / +64 %). The dash shows the ground
and its grip under the wheels.

### Health, crashes, outside hits

`veh.health` / `maxHealth` (preset `health`), `veh.wrecked`. A **crash** = the flat velocity changing faster than 35 m/s²
while slowing; its whole speed change counts: damage = (km/h − 25) × mass (cargo included) ÷ 400 (design §6.4). A tree that
snaps takes what the break cost the same way. `drive.damage(v, amount, from)` is the outside hit (a creature); plating's
armour takes its share off. `drive.on('damage' | 'wrecked' | 'crash', fn)`. At 0 the vehicle is wrecked: brakes on, no
drive until `drive.setHealth(v, hp)` (the game's repair) lifts it above 0. Measured: the jeep into a wall at 70 km/h lost
63 km/h → 120 damage (450 → 330); under 25 km/h, none.

### Cargo and modules

`drive.setCargo(v, kg)` adds Jolt mass live (design §6.5: a full truck ~1.3 t). Modules (`data/modules.json`, design §6.3)
are named sets of changes to the preset (`[path, mul | add | set, value]`): **tuned engine** (final drive taller, torque up
by the same share: top speed +8 / +15 / +22 %), **low gearing** (pull in first +15 / +30 / +45 %, top speed −5 / −8 / −10 %),
**cargo rack** (+40 kg a tier), **plating** (+120 kg a tier, damage taken −20 / −35 / −45 %), **long travel** (droop +0.06 /
0.10 / 0.14 m, centre of mass −0.03 / 0.04 / 0.05 m), **grip tyres** (tyre curves × 1.10 / 1.18 / 1.25); fuel tank, scanner
mast and repair drone change no physics (the game's). `drive.setModules(v, [{ id, tier }])` applies them over the
vehicle's settings without modules (off = the preset exactly); `drive.moduleReport(v, id, tier)` (pure: `fleet.js
moduleReport`) is the reader: before → after lines (top speed, pull in first gear, weight, droop, centre of mass, grip,
damage taken), e.g. "Top speed 83 → 76 km/h (−8 %) · Pull in first gear 57.82 → 75.17 kN (+30 %)". Checked: every
physical module has numbers on every vehicle; the truck's measured top speed with tuned engine II went 80.6 → 91.7 km/h
(+14 %, the reader says +15 %).

### Statics: House Kit and Build Kit

House Kit (and bridge railings) come in through `boxes` (R6). Build Kit bases come in through
`createDrive({ statics: base.driveStatics })` or `drive.addStaticSource(fn)` → remove() (one per base; tilted ramps
included), kept as Jolt statics near the moving vehicles; `drive.refreshStatics()` after a piece is placed or taken away.
Spawn, flip back, recover and getting out now keep the footprint clear of walls too (`footClear` → 'a wall'). Checked: a
Build Kit-style wall stops the jeep; taken away, it drives on. In the browser the bicycle stopped against a town's picket
fence in Realm Kit.

### Recover and the last safe spot

Every 5 s while driven, `veh.safe` is set if the vehicle stands upright (under 25°) with every wheel down, the ground
under 20°, dry, and on a road or with a way out (`reachable(x, z)`; Realm Kit: a road or trail within 150 m). `drive.recover(v)`
lifts it to the nearest road point within 400 m (`roads.nearest`; Realm Kit: generated roads and the player's road edits),
else the last safe spot, else upright where it is — with flip back's placement (dry, not steep, clear of trunks, rocks,
walls and vehicles), facing along the road the way it was heading. The pick is a pure function for the game's tests:
`pickRecoverSpot({ at, road, safe, within = 400 })`. Keys: G, controller d-pad left, the dash button, the Fleet panel.
Checked: dropped into a steep pit, the pit never becomes the safe spot; recover lands on the road (clear of a trunk standing
on the road point) or, with no road, back at the safe spot, upright and safe.

### Drive score (V3 harness, H6)

`node drivekit/tools/score.mjs --models bicycle,motorbike,boxtruck,jeep,rover` — 50 routes × 3 seeds (~15 km), each wheel's
grip from the realm's ground (`--surface realm`, the default on the command line now; `off` = V3's grip 1). A two-wheeler
**falls** when it leans over 65° for a second (it leans up to ~45° in a turn).

| Vehicle | km per fall / flip | km per stuck | km/h | a wheel off |
|---|---|---|---|---|
| Bicycle (cruise 23 km/h) | none in 14.5 km | 2.1 (7, all on 26–32 % climbs where a rider walks) | 15.5 | 0.6 % |
| Motorbike (54 km/h) | none in 14.6 km | none | 44.7 | 18 % |
| Box truck (47 km/h) | none | 7.3 (2) | 35.7 | 28 % |
| Jeep, rover (surface grip on) | none | none | 46.5, 38.3 | 16, 28 % |

The tuning search (`tools/tune-search.mjs boxtruck`, knobs added) was stopped after its first pass: its cost is dominated
by the old pre-V3 ground (143 stucks in 4 km there), which no game uses; its one kept step (damping 0.675) was checked on
the real score routes instead (4 → 2 stuck).

### The review page

The picker has all five; the dash shows health (a bar with numbers), the ground under the wheels with its grip, and pedal
turns a minute on the bicycle; **Recover** (G); **Fleet** (M): health (a test hit, repair), cargo weight, each module
Off / I / II / III with its before → after lines, the numbers now, the grip table with what is under the wheels. The Tuning
panel shows each vehicle's own settings (a two-wheeler's **Leaning** group: Jolt's lean controller; the fork rake; ranges
widen to the vehicle's own values). Track additions: five surface lanes (`?at=surfaces`) and a 14 % gravel grade
(`?at=grade14`); its roads for Recover.

Browser (`tools/h6-shots.mjs`, desktop 1366 × 800 and phone 390 × 844): each vehicle driven on the track and in a realm
(shots `shots/h6/<desk|phone>-<track|realm>-<vehicle>.jpg`, the Fleet panel, the bicycle's Leaning settings, a recover on
each), no sideways scroll; console: no errors — warnings only (Canvas2D's "willReadFrequently" hint on both pages, and
one WebGL texture-format warning from Realm Kit's page on desktop).

## Water and snow (F4), 2026-12-16

Owner: "add water and snow so the T6 rowboat, canoe and log raft can be driven on water and the cargo sled on snow".

| | |
|---|---|
| **The place** | `js/track.js`: a lake south-west of the pad (~70 m across, 3.5 m deep, a wobbly shore cut into the ground: `T.waterAt` = its level, `T.lakeDist`), a jetty 13 m out from the shore facing the pad (`T.deckAt` = its deck; drawn with House Kit `describeBridge`, solid to boats as a static box), the boats moored beside it (`T.lake.moor`); a snow field on the rising ground north-west (`T.snowAt`, surface `snow`). The lake is the Biome Kit's water scene (`buildWaterScene`: Water Kit water in the biome's lake style, the sand / reed / stone shore) built in the track's frame; the ground is painted with a sand / mud bed and snow; snow drifts and ice chunks round the field. Go to: **The lake** (boats back to the jetty), **The snow field**. On foot you wade and swim (Realm Kit walker over `waterAt`) and stand on the jetty (`deckAt`). |
| **Boats** (`data/craft.json` rowboat / canoe / raft) | A Jolt body (hull boxes, centre of mass, mass + 75 kg a rider) with Drive Kit's own forces each step: **buoyancy** at a grid of float points over the bottom (ρ·g·area·depth, at the point: sits level at its draft, rights itself), each damped by its own vertical speed; **drag** along the hull (small) and across it (the keel: large) — it goes where it points; turning drag; roll / pitch damping. **Strokes**: the push pulses at the stroke rate (rowboat 26 / min, canoe 40, raft 14), its average the preset's thrust; S backs water (weaker). **Turning**: a yaw torque growing with speed. **Beaching**: the push fades as the hull leaves the water, the hull is a solid box on the lake bed — it grounds at the shore and stops; reverse while its stern floats. The **raft's pole needs the bottom**: deeper than 3 m it sculls with the sweep at 35 %. Top speed on still water: rowboat ~9 km/h, canoe ~12, raft ~5. No stepping out in deep water ("row to the shore or the jetty"); onto the jetty deck yes. Recover puts a boat back on open water (its last safe spot afloat, else where it was moored). |
| **The sled** | A kick-sled (Vehicle Kit's design: the driver stands on the runner tails, hands on the bent handlebar): almost no contact friction, the runners' rules instead — **glide** 0.03 × weight on snow, **bite** sideways up to 0.65 × weight (it carves where it points), **kick** 2.3 m/s² pulses up to 6 m/s (faster downhill), S drags a foot (brake) then walks it back, Space digs in; off the snow (grass, gravel, dirt) it **grinds** (0.5 × weight): stops within a few metres. |
| **Riders** | The rower faces the stern (seat yaw applied: every seat faces its own way now), hands on the oars' handles (found from each oar's mesh, following `animateModel({ row })`), leaning back on the pull; the canoe paddler holds a code-built paddle (shaft, T-grip, blade) that sweeps along the side and lifts on the way forward; the raft's steersman stands on the deck (feet on the deck, Idle clip), hands on the sweep; the sled driver stands on the runners, hands on the handlebar, one foot kicking back along the snow. Two-bone IK on the arms (elbows out and down) over the sitting / idle clips (`riders.js` `place(…, crew)`): Tabard has no rowing or paddling clips, so this is the stand-in. |
| **No water in the hull** | A depth-only cover at the gunwale-low water line (drawn after the hull and riders, before the water) hides the lake inside the rowboat and the canoe. |
| **Readout** | km/h, F / N / B, strokes / pole pushes / kicks a minute, "Afloat · 2.3 m deep" or "Aground: back it off the shore", "Snow · gliding" / "grinding: no snow". Tuning shows each craft's own settings (buoyancy, drag, push, strokes, turning; runners' glide / bite / grind, kick); Fleet: health, cargo, numbers (top speed, how deep it sits). |
| **Tests** | `node --test drivekit/tests/craft.test.mjs` — 6: presets on the Vehicle Kit models; every boat floats level at its draft (within 4 cm) and stops drifting; rowing 6-11 km/h, turns right, sits lower with the rower in; beaching (grounds by the shore, never far up it); no getting out in deep water, onto the jetty yes; the raft's pole slower over deep water; the sled kicks to 12-23 km/h, glides on, doesn't slide sideways, stops within 8 m of the snow's end. Browser: `shots/tools-overhaul/f/f-shots.mjs drive*` (rowing, paddling, poling, beaching, kicking; afloat / moving / aground checked). |

## Owner's list (R6), 2026-12-11

| Report | Cause | Fix |
|---|---|---|
| "Vehicles get stuck inside trees" | Five ways: (1) Realm Kit's trunk posts were 1.5–7× thinner than the drawn trunks (`tools/trunk-fit.mjs`); (2) Jolt's wheels only touch the ground under them, so a trunk between the rover's 1.28 m hull and its 2.48 m tyres went through a tyre (`tools/tree-stuck.mjs`: past a thin trunk at 96 km/h); (3) the wheels' ground test saw the posts and climbed them (the rover reared up a trunk); (4) spawn and flip-back checked a circle of the half-width round the middle, so a trunk under the bonnet passed; (5) a trunk whose tile arrived after the vehicle stopped there became a post through the body. | (1) posts the drawn width (realmkit `trees3d.js trunkOf`); (2) `vehicle.js wheelGuards`: a guard over every tyre that sticks out of the hull, strips between them and bumper plates to the drawn nose — all above the ground with the springs fully squeezed; (3) posts on their own layer (`LAYER_POST`) the wheels' test (`LAYER_WHEEL`) does not see; (4) `drive.footClear` checks the whole footprint (flip back, Realm Kit spawn spots); (5) a new post inside a vehicle moves the vehicle out first; and swept (linear-cast) body collision. |
| "Feet stick out of the jeep" | The sit / drive clips are for a chair; the jeep's seat is 13 cm over its floor (rover 10 cm), so the feet sank 0.45 m through it — and a sword sheathed at the hip hung under the jeep. | `seats.js` gives every seat its foot spots (Vehicle Kit's driver feet; the others the same floor and reach); `riders.js twoBoneIK` bends each leg every frame so the soles rest there (knees forward and up, the foot keeps its turn); hip weapons hidden while seated. Jeep feet lowest 0.26 → 0.66–0.72 m (floor 0.72), rover 0.81 → 1.28–1.32 (floor 1.29). Shots `shots/r6/before|after-desk|phone-<vehicle>-<view>.jpg`, `sheet-seats-desk.jpg`. |
| 312 "Bridge railing has no physics, can clip through and fall off" | Only trunks and rocks reached the physics. | `createDrive({ boxes })`: the host's boxes near a vehicle (bridge railings, walls, houses: `{ x, z, w, d, yaw, y0, y1 }`) become static boxes; Realm Kit passes its town and bridge colliders. |
| 313 "Jeep and rover are too dark" | Vehicle Kit paints by vertex colour over its atlas: olive came out ~8 % bright, plain Lambert went black in shade. | `view.js`: the vehicles' material copy opens the painted colour (gamma 0.72), lifts it (×1.3) and keeps a share in the shade (no black). |
| 315 "Stuck on a rock that should be no issue to drive over the top of" | A 0.8 m boulder (seed 1 at the report's spot: 0.77 / 0.86 m) was a post. | `realm-drive.js`: rocks between `LOW_ROCK` (0.5 m) and `CLIMB_ROCK` (1 m) are humps in the drive ground (`rockHump`: a dome of the rock's reach and height) — the tyres climb them; taller ones stay posts. |

Drive score after (`tools/score.mjs`, 50 routes × 3 seeds): new ground unchanged (0 flips, 0 stuck for both; rover a wheel
off 24 → 27 %); old rough ground jeep 27 → 34 flips, rover 5 → 6, stuck 1 → 0 (within the run-to-run spread).
Tests `tests/r6.test.mjs` (8): rams at offsets and speeds never put a trunk in the body, guards above the squeezed
ground, a trunk appearing inside a parked jeep moves it out, flip back clears a trunk under the bonnet, feet on the floor
for every seat, the leg IK, a host railing stops the jeep straight and at an angle, rock humps.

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
spot, same speed). **Presets**: Stock (V3: from the drive score search), the variants in `data/vehicles.json` (jeep: Soft trail, Rally, Rear
drive only, Old stock (V2); rover: Crawler, Soft and bouncy, Front steering only, Old stock (V2)) and **My tuning** (kept in this browser per vehicle); **Reset**.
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

## Drive score (V3), 2026-12-11

Owner, 2026-12-11: *"Our terrain is rather lumpy and the vehicles can't go far without getting stuck or flipping over.
How can we improve that? Is it a matter of smoothing terrain more or can we improve the car physics?"* Both — measured.

**The score** (`tools/score.mjs`, Node only, ~1.5 min for both vehicles): 50 routes of 300 m over realm seeds 1, 2, 3
(dry land, no ground over ~30° along or across the line; picked on the old ground so before and after drive the same
lines). An autopilot holds a cruise speed (jeep 54 km/h, rover 43 km/h; `--speed 1.5` for 1.5×) and steers at a point
25 m on along the line. A **flip** = leaning over 80° for a second (the car is then righted with `drive.right` and drives
on); **stuck** = under 1 m of progress in 5 s while trying (lifted 6 m on). Also the share of time with any wheel off the
ground, and the ground's own roughness (`realmkit/tools/roughness.mjs`: 4 m wheelbase bump, grade change, side tilt).
No trees in the score (it measures the ground and the car). It takes the heavy-job lock.

Same 50 routes (~15 km a run), seeds 1 / 2 / 3, cruise speed unless marked; "none" = none in the whole run.

| Run | Jeep: km per flip | per stuck | km/h | a wheel off | Rover: km per flip | per stuck | km/h | a wheel off |
|---|---|---|---|---|---|---|---|---|
| **Before** (old ground, old settings) | 0.27 (56 flips) | none | 26.3 | 85 % | 0.51 (29) | 7.4 (2) | 28.4 | 91 % |
| Tuning alone (old ground, new settings) | 0.55 (27) | none | 28.9 | 77 % | 2.9 (5) | 14.7 (1) | 29.3 | 93 % |
| Terrain alone (new ground, old settings) | none | none | 46.3 | 21 % | none | none | 38.2 | 22 % |
| **Both** (new ground, new settings) | none | none | 46.5 | 15 % | none | none | 38.3 | 24 % |
| Harder: new ground at 1.5× speed, old settings | 14.6 (1) | none | 59.1 | 43 % | none | none | 52.6 | 42 % |
| Harder: new ground at 1.5× speed, new settings | none | none | 59.7 | 39 % | none | none | 52.8 | 44 % |

The terrain did most of it: the score cannot tell the two settings apart on the new ground at cruise speed, and the
tuning still halves the jeep's flips and cuts the rover's to a sixth on the old, rougher kind of ground (still found on
20–30° hillsides, which V3 leaves as they are). (The first BEFORE run, on the realm before GEN_VERSION changed: jeep 74
flips in 15.0 km, rover 31 + 3 stuck — the same picture.)

The flips that were left came from the ground: the 4 m bumps (median ~0.2 m, 0.12–0.42 m of travel on the old jeep) kept
the suspension on its stops. Realm Kit V3 cuts the fine bumps on gentle ground only (its README "Fine grain on gentle
ground (V3)"), cliffs untouched.

**The search** (`tools/tune-search.mjs`, ~25 min a vehicle): coordinate search from the old stock over six Jolt settings,
each the same on every axle — spring frequency, damping, longest suspension length, anti-roll bar, centre-of-mass height,
sideways grip peak — on 24 OTHER routes (so it does not fit the routes it is judged on), cost = (flips + stucks) per km on
the old ground + the same on the new ground at 1.5× speed − a little for speed. What it found, now the stock presets:

| | Jeep (old → stock) | Rover (old → stock) |
|---|---|---|
| Spring frequency | 1.6 / 1.5 Hz → 1.38 Hz | 1.05 → 1.21 Hz |
| Damping | 0.45 (kept) | 0.5 → 0.68 |
| Longest suspension (full droop) | 0.42 → 0.48 m | 0.8 → 0.88 m |
| Anti-roll bars | 900 / 600 → none | 500 → none |
| Centre of mass height | 0.62 → 0.56 m | 0.6 → 0.53 m |
| Sideways grip peak | 1.1 (kept) | 1.8 (kept: the search picked 1.9 on its routes; on the score routes 1.9 flipped 9 times, 1.8 five) |

Why it works: more droop keeps the wheels on the ground over dips; no anti-roll bar lets each side follow the ground
(off-road cars disconnect them for that reason) instead of lifting the inside wheel and levering the body over; a lower
centre of mass needs more side tilt to tip. The old settings are the **Old stock (V2)** variant in the Tuning panel.
No fake forces: every number is one Jolt setting (`mMaxPitchRollAngle` stays off).

**Flip back upright** — `drive.canRight(v)` (on its side or roof: leaning over ~55°, under 1.5 m/s) and
`drive.right(v)`: lifts it onto its wheels facing the way it faced, where it lies or the nearest spot within ~10 m that is
dry, not steep (the least rise under its footprint) and clear of trunks, rocks and other vehicles. `drive.tilt(v)` in
degrees. The session shows the button (and a "press Q" message) only while `canRight` holds; Q, controller B, the touch
**Flip back** button.

## Arcade (top-down, no Jolt), 2026-12-22 — for Railbloom

`js/arcade.js` is a second, much lighter way to drive: a top-down arcade **car** and **helicopter** with no physics
engine, pure and deterministic (same start + same inputs = the same path, byte for byte, in Node or a page). Made for
Railbloom's "Take the wheel" missions (`prototypes/railbloom/js/drive/`), where the city seen from above is the level
and Jolt's suspension would be wasted. The Jolt part of the kit is untouched.

```js
import { createCar, createHeli, cameraYawFor } from '<playground>/drivekit/js/arcade.js';
const car = createCar({ length, width, maxSpeed, offroadSpeed, hover });    // sizes in YOUR units
car.place(world, x, z, yaw);                                                // moved out of anything it lands in
car.step(1 / 60, { throttle, steer, boost }, world);                        // fixed steps; draw between two of them
const heli = createHeli({ maxSpeed, radius });
heli.place(world, x, z, yaw, clear); heli.step(1 / 60, { throttle, steer, lift, boost }, world);
rig.yaw = cameraYawFor(car.yaw);     // a heading-up camera: W / stick up = the nose = up the screen
```

| | Car | Helicopter |
|---|---|---|
| Input | throttle −1..1 (gas / brake, then reverse), steer −1..1 (+1 = right as seen from above), boost | the same, plus lift −1..1 (climb / descend; it holds the height it is left at) |
| Ground | faster on roads (`roadAt` → a speed factor: Railbloom 1 street, 1.2 avenue, 1.5 highway), slower off road and in rough ground (`roughAt`), grips on the road, drifts a little when boosting through a turn | hovers `clear` above the tallest thing under its disc (ground, water, roofs) and climbs early for what lies ahead; `low` = at hover height (scoop, pick up, drop) |
| Solid things | `solidAt(x, z)` = height above the surface: the footprint (samples every ≤ its width) is only ever moved or turned to a clear pose; a blocked move slides along the free axis, else bumps back (`hit`, `bumps` count them); a car found inside something is moved to the nearest clear spot | anything taller than its belly walls it sideways (it climbs over next step) |
| Water | `waterAt` blocks a car at the edge (no bounce); `hover: true` floats over it | flies over; scoops when `low` over water (the game's rule) |
| Looks | `steerAngle`, `speed`, `slip` | `bank` (into turns), `pitch` (nose down to go), `rotor`, `shadowY` (where its shadow falls) |

**Units** are the caller's: Railbloom passes tiles of 16 m across and its draw units up (a ~7 m car drawn 1.5×, ~110 km/h
on a street = 1.9 tiles a second). Defaults (`CAR_DEFAULTS`, `HELI_DEFAULTS`) are in those units; override any of them.
Tests: `node --test drivekit/tests/arcade.test.mjs` — 11 checks: never inside a box from 24 angles × steering × boost (and
a thin wall), stops before a box and counts the bump, slides along a wall met at 45°, moved out when something grows under
it, never into water from any angle (a hover car floats over), heading-up (forward, right turn, `cameraYawFor` against
Railbloom's view), roads faster, the helicopter over roofs and a tower, descend + hold + climb, banking, determinism.

## Tests and tools

- `node --test drivekit/tests/r320.test.mjs` — 2 checks (R320, a few seconds): the two-wheelers' climb and speed targets.
  `node drivekit/tools/climb.mjs [--models bicycle,motorbike] [--over '<preset json>'] [--json out.json]` — the climb bench
  (Node, no lock); `node drivekit/tools/r320-shots.mjs` — the Realm Kit browser check (seed 47; heavy-job lock).
- `node --test drivekit/tests/h6.test.mjs` — 8 checks (H6, ~1.5 min): the bicycle and motorbike stand at rest, reach their
  top speeds on grass, lean into a turn and brake to a stop upright; the truck's top speed and the loaded 14 % gravel climb;
  grip per surface (stopping distances in order, mud > 1.25 × paved); crash damage (none under 25 km/h, the formula at
  70 km/h), outside hits, plating, wrecked will not drive, repair; every module has a reader on every vehicle, tuned engine
  and low gearing move the numbers by their shares, the measured top speed follows, off = the preset exactly; a host static
  wall stops the jeep and goes away; recover (the pure pick, the safe spot never in a pit, road else safe spot, upright, clear
  of a trunk); the track's lanes and grade.
- `node drivekit/tools/h6-shots.mjs [track,realm]` (`PHONE=1`) — the fleet in a browser, shots and `report-<tag>.json` in
  `shots/h6/` (takes the heavy-job lock).
- `node --test drivekit/tests/drive.test.mjs` — 10 checks (V3: flip back upright — not offered upright, offered on its
  side, righted clear of a trunk beside it, every wheel down, at rest) (~1 s): suspension settles level with every wheel on the drawn
  ground at its sag (`g / (2πf)²`); the rover climbs a 50° slope from rest the jeep can't start up; the rover crosses the
  log pile; seats (door picks, swaps, the driver can't leave at speed, exits clear of a trunk and the vehicle, on the
  ground); the ground patch rebuilt over 400 m with the origin following and no fall-through; same inputs → the same
  result byte for byte; tuning (every control maps to a value in range with a Jolt name, live change raises the ride,
  gear count change rebuilds in place at the same speed, variants); trunks are posts; impacts are reported and a broken
  trunk lets the jeep through.
- `node drivekit/tools/score.mjs [--seeds 1,2,3] [--routes 50] [--grain old|new] [--preset stock|<variant>] [--speed 1]
  [--json out.json]` — the drive score (V3, above); `node drivekit/tools/tune-search.mjs [jeep|rover]` the search.
  Realms are kept in the temp folder between runs (`realmkit-score-cache`, by GEN_VERSION + seed).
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

Arcade (2026-12-22): `js/arcade.js` (the top-down car + helicopter, pure), `tests/arcade.test.mjs`.

H6: `js/fleet.js` (grip, crash damage, recover pick, modules + readers, stand-in spec — pure), `js/realm-ground.js` (Realm
Kit surface / roads / way out, Node-safe), `js/fleetpanel.js` (the Fleet panel), `data/modules.json`, `tools/h6-shots.mjs`,
`tests/h6.test.mjs`.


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
| `js/snow.js` | F4 polish: the snow field's look (surface, edge, tracks, capped rocks / logs) |
| `js/craft.js`, `data/craft.json` | F4: boats and the sled on a Jolt body: buoyancy, drag, strokes, beaching; runners on snow |

## Licences

- **Jolt Physics / JoltPhysics.js** 1.1.2 — MIT (Jorrit Rouwe), `vendor/jolt/` (`jolt-physics.wasm.js` + `.wasm` +
  `types.d.ts` + `LICENSE`, from `npm pack jolt-physics@1.1.2`). Listed in `vendor/README.md` and `shared/credits.json`.
- The rover model: ours (Vehicle Kit's Blender code, painted by Codex). The riders: Tabard. No fal.ai.

## Known

- The bicycle rider uses the sitting clip with the feet on the pedals (no pedalling clip yet); the motorbike rider uses
  the driving clip (hands forward to the grips, feet on the pegs by leg IK). The jeep reaches ~137 km/h on the flat (the design says 100) —
  not changed here, so V3's jeep numbers stand; a later round can gear it down. (Fixed in H7: on a phone the Realm Kit
  dash covered the minimap.)

- Wheeled vehicles still drive along river and lake beds (no wading drag). Craft float (F4) but only on the test track's lake: Realm Kit's Drive bar has no boats yet.
- The rowing / paddling / poling / kicking poses are arm and leg IK over the sitting and idle clips (Tabard has no such clips); the canoe's two spare paddles stay lying in it while one is in use.
- The first ground patch at a spawn is built whole (48 ms in Realm Kit); later ones are sliced. (Realm Kit lag report #319: on the owner's 64 km realm a whole patch was ~280 ms. `realm-drive.js spawn` now samples it a few rows a frame first — `drive.preparePatch(x, z, budgetMs)` → `addVehicle(…, { patch })`, `patch.build()` — and searches the flat spot 4 ms a frame, so a vehicle appears 0.4–1 s after the button with no stop; batches are 2 rows, not 8.)
- No get-in / get-out clips yet (a 0.4 s blend into the seated pose); no gunner seat (no gun mount on either model).
- On a 50° climb the rover is near its limit: it gets up from rest, slower when the frame rate wobbles.
- The rover's texture is coarser than the jeep's on screen (a bigger vehicle in the same 512 px atlas tile).

## History

- **2026-12-27 Lighting round** — on the shared lighting (`shared/lighting.js`): AgX look instead of ACES, the sun shadow's bias from its texel size, **Ambient shade** (GTAO, on for desktop) and **Low mist** in ☰. Frame time 2.3 → 2.4 ms (desktop, ambient shade on), 1.5 → 1.5 ms (phone). Pictures: `shots/lighting/`.
- **2026-12-22 (Railbloom "Take the wheel")** — `js/arcade.js`: a top-down arcade car and helicopter with no Jolt (pure, deterministic, world adapter of ground / solid / water / road / rough), 11 node checks; see "Arcade".
- **2026-12-16 (F4 polish, lead review: "a flat grey slab with a hard edge")** — `js/snow.js`: the snow field drawn as snow over the unchanged physics ground — soft drifts (to ~0.12 m), wind ripples and bumps as a bend in the normal, blue in shade and hollows, glitter (not on Low), a patchy melting edge (noise against `T.snowAt`, which is now noisy too: the grip follows the visible edge), damp grass under the fringe; runner tracks laid as the sled moves on snow; snow-capped rocks (solid) and fallen logs (a snow-on-upward-faces material); the pines round the field under a full snow wind; the flat Biome Kit drift discs removed; the sled starts 16 m into the field. Phone cost unchanged (17.2 ms median, emulated).
- **2026-12-16 (tools overhaul F3, phone frame check — emulated: phone-sized view, Chrome CPU 4× slower, desktop GPU)** — a phone plants 60 % of the dressing's trees and rocks; the lake's shore test is skipped far from the lake (the ground patches ask it thousands of times); a resting boat or sled sleeps (its forces no longer wake it). Median frame 19.9 → 17.4 ms on the pad, 21.6 → 18.3 ms rowing.
- **2026-12-16 (tools overhaul F1 + F4)** — F1: the header title keeps its whole name beside the vehicle tabs (shared header: an overlay page's title never shrinks), the old key-hint line is gone (Help has every key), the Go to picker capped at 210 px. F4: water and snow — `js/craft.js` + `data/craft.json` (rowboat, canoe, raft, sled), the lake / jetty / snow field (`js/track.js`, `js/dress.js`), craft in `drive.js` (spawn on the water, rider weight, recover / safe spots / getting out for boats, a jetty deck), rider IK (`riders.js`), oars / paddles / kick / hull water cover (`view.js`), x

- **2026-12-16 (tools overhaul T6)** — presets `sedan`, `wagon`, `mailvan` (`data/vehicles.json`; variants: Sports springs / Snow tyres, Loaded for a trip, Full of parcels / Four-wheel drive), parked beside the fleet on the test track and in the vehicle row. Vehicle Kit's rowboat, canoe, raft and sled are not drivable here (no water or snow physics yet).
- **2026-12-15 (tools overhaul T5)** — on foot the dressing is solid: `walkSolids(D, boxes)` (`js/dress.js`) gives the walker (Realm Kit controls) every trunk and boulder as a circle and every House Kit building / fence box; tested by walking into each.
- **2026-12-15 (tools overhaul T4)** — the test track dressed (`js/dress.js`, pure; `tests/dress.test.mjs`): `planDressing(T)` keeps everything 9 m off every zone, 26 m off the pad and off the straight runs from the pad to every spot and zone (`clearance`), on footprints the ground does not tilt across; trees (`makeForest`) are the Drive Kit tree source (posts), boulders are spheres, House Kit buildings (frontier garage / fuel stop / workshop, barn, hay store) and wood fences hand their collision boxes to the `statics` source; the rock garden is drawn as Biome Kit boulders over its own spheres; the ground is the Biome Kit's painted ground material repainted per zone (`groundPaint`: paved / gravel / dirt / grass / mud, a dirt verge 0-3.5 m round every zone and the pad). `?dress=0` = the bare track. Phone-size frame (uncapped median): 1.7 → 1.9 ms. Left: the walker on foot still passes through the buildings and fences (its own collider list only knows vehicles).
- **2026-12-15 (tools overhaul T1)** — the top bar is the shared tool header (`shared/tool-header.js`, overlay look): a visible back button to the Tools page (also on the loading card), the vehicles as one sideways row on a phone, Go to / Passengers / Fleet / Tuning in ☰ on a phone, Help with every key; ☰ keeps Report a bug and Send a lag report.
- **2026-12-12 (Claude)** — a ☰ menu on the review page (top bar): **Report a bug / suggestion** and **Send a lag report** (UI Kit `createReporter` + `openReport` / `openLagReport`, posted to /api/report/drivekit through the account API, kept on the device first). The page's lag recorder was already running; the lag report sends its last two minutes plus the device's details (`uikit/js/lagreport.js` `diagnostics`).
- **2026-12-12 — H7 (H7 helper, Farhaul)**: the motorbike on Vehicle Kit's own model (two seats, fork + swingarm drawn
  from the physics), `shell` option, module marks in the view, the phone readout beside Realm Kit's minimap; score
  re-run (0 falls, 0 stuck).

- **2026-12-12 — H6 (H6 helper, Farhaul)**: bicycle + motorbike stand-in on Jolt's motorcycle controller, the box truck,
  surface grip, health / crash damage / outside hits, cargo mass, modules with readers, host statics (Build Kit), recover +
  the last safe spot, Fleet panel, five-vehicle picker, track surface lanes + 14 % grade; score for the new three.

- **2026-12-11 — V3 (V3 helper)**: drive score + tune search tools, re-tuned stock presets (old ones kept as a variant),
  flip back upright (Q / B / touch), `place` keeps its ground patch when it can; Realm Kit's fine grain on gentle ground.

- **2026-12-10 — phase 3 (V2 helper)**: trees through Tree Kit's felling (pre-step impact check, soft trunks, energy left
  → new speed, slippery posts); Realm Kit's trees as the tree source; 3 tests.
- **2026-12-10 — phase 1 + 2 (Claude helper)**: Jolt vendored; the kit; jeep + rover (new Vehicle Kit model, Blender +
  Codex paint); seats, riders, cameras, inputs; Tuning panel; test track + review page; Realm Kit's Drive button;
  tree source shaped for Tree Kit (owner: felling belongs in Tree Kit); 9 tests; browser runs desktop + phone.

- **Tools overhaul T2 (2026-12-15)** — Share puts the vehicle, the spot and on foot / seated in the address; Picture, What's new (`data/changelog.json`); controller menus now come from the shared tool header (its own `createPadNav` call removed); Report a bug and the lag report stay this page's own (slug `drivekit`).
