# Roverlands

A co-op vehicle game prototype: a big, varied landscape, vehicles that feel good to drive, and a goal to drive for.
**Flag Run** — pick a vehicle at home base, cross the country, get out, grab the flag, get back in and bring it home
(fastest time wins; drive together: one at the wheel, one on the gun, one riding along). **Sandbox** — every vehicle
parked around a big area, no goal. Built to be the vehicle layer for a later travel-and-discovery game (or a mechanic
game, or transport for fishing and hunting).

Players are Chibi 2.5 people, built exactly like Thousandvale's (`createTvBody`), and every vehicle is sized to them:
low seats, controls pulled in close to short arms, tall roofs and cages for big heads. Third-person camera.

**Read `docs/PLAN.md` first** — the contracts between the parts (world, physics, network, screens), the ports, the
authority model and who owns which file. This README is what each part does and how to work on it.

| | |
|---|---|
| Play (LAN, stable) | `http://<LAN-IP>:8550/prototypes/roverlands/` (https `:8552` for controllers) |
| Play (LAN, dev) | `:8551` (https `:8553`) — the working tree, user unit `roverlands-dev` |
| Public | https://roverlands.games.radgh.com/ (RGS droplet, `rgs update roverlands`) |
| Garage (every model with riders) | `garage.html?v=trail_jeep&cam=side` |
| Test drive (solo, no menus) | `drive.html?seed=7&mode=sandbox` (`&online=1`, `&code=ABCD` to join, `&view=full`) |
| World preview (fly around) | `world.html` |

## Vehicles (demo: 2 of the planned 21)

| id | name | seats | notes |
|---|---|---|---|
| `trail_jeep` | Trail Jeep | driver, passenger, gunner (standing, twin-barrel turret on a riser) | open: a hard crash or rolling it throws everyone out |
| `dirtbike` | Dirtbike | rider | balances itself while ridden, leans into turns, Shift = lean back (wheelie), you fall off if it goes over |

The rest (bicycle, motorcycle, quad, sedan with a physics trunk, army truck with a standing bed, tank, helicopter,
airplane, jetpack, dune buggy, forklift, fire truck, ambulance, patrol car, semi + trailers, harvester + wheat, hover
tank, rocket car) come in batches — see `~/claude/agent/roverlands-checklist.md`. Codex reference sheets for all of them
are in `assets/ref/` (README there).

**Adding a vehicle** = one entry in `data/vehicles.json` (numbers, wheels, seats) + `js/client/models/<id>.js`
(`build(THREE, def, { enhance }) -> { group, wheels, steer?, turret?, update(st) }`) + its id in the world's pad list.
Check it in `garage.html?v=<id>` against `assets/ref/<id>.webp`, then drive it in `drive.html`.

## The physics (`js/phys/`, Rapier 0.21, fixed 1/60 s)

* **`physics.js`** — the Rapier world from the world data: the heightfield (Rapier stores it column-major, the world
  row-major — `heightfieldArray()` transposes, and a test proves the ground under a ray is the world's `heightAt`),
  one collider per placed object, collision groups, and **smashing**: a solver stops a car dead on a fixed collider
  in the same tick it reports the contact, so breaking the object afterwards still costs the car all its speed.
  Instead every fast local body sweeps its box forward each tick; a breakable object in that space is judged on the
  momentum carried into it (`mass x closing speed >= breakAt`) and removed BEFORE the solver sees it, the body paying
  part of `breakAt` as a slowdown. Not enough momentum and it stays a wall. (Never change the world inside a Rapier
  query or event callback — collect, then act; that was the first version's bug.)
* **`vehicle.js`** — wheels are shape casts, not colliders: a sphere the size of the tyre swept down from the top of
  its suspension travel, so a tyre climbs onto a log with its front edge. Springs + dampers + anti-roll bars + bump
  stops; a tyre model with load-scaled grip, a slip curve that falls to `tyre.slide` once sliding (that fall is what
  makes a drift hold), a friction circle shared by drive and cornering (power oversteer), handbrake that locks and
  loosens the rear, surface grip/sink/drag (mud sits you 12 cm lower and holds you to ~20 m/s against 26 on grass),
  air control (pitch/yaw/roll in the air), downforce, flip-back (hold jump when upside down), crash detection (a tick's
  velocity change beyond gravity → `onImpact(dv)`). Bikes: a lean controller that holds the lean a real bike needs for
  the turn (`tan(lean) = v x yawRate / g`) and a fork-trail yaw hold so braking can't swap the ends.
* **`walker.js`** — people on foot: Rapier's character controller plus **riding moving platforms** (stand on a jeep's
  deck: next tick you start where the jeep carried your spot, turned with it — no friction tricks, so it holds at
  speed), **thrown out** (the capsule becomes a dynamic tumbling body, then stands up), and swimming.
* Tests: `node --test tests/phys-*.test.js` — settle, top speed, brake, steer, drift, mud, ramp jump, bike balance,
  smash a fence but not a boulder, crash impact vs a gentle bump, platform riding, thrown out.

## The game (`js/game/`)

* **`session.js`** — one drive: bodies from the room's `ents` list (dynamic here when I own them, kinematic at the
  owner's pose 120 ms in the past otherwise), seats (E = nearest free seat, the driver seat slightly favoured; F swaps),
  driving (look-to-steer when no steering key is held, the old jeep-shooter way; Settings can turn it off), the gunner's
  turret (aims at what the crosshair is over; pellets push bodies and break small things), crashes (the owner sends
  `crash`, every rider throws themselves out), breaking (local smash → `break` → everyone removes it, a falling piece
  for trees and fences), bumps between machines' bodies, the flag (walk onto it to take it; the room decides), tyre
  tracks + dust + splash through the world view, engine sounds, and what the HUD/minimap read.
* **`input.js`** — keyboard + mouse (pointer lock), controller, the phone controls (from the UI) → one state.
* **`camera.js`** — third person; swings in behind the vehicle when you stop looking; never through the ground.

## Client (`js/client/`)

* `main.js` boot + frame loop + the glue to the screens; `riders.js` Chibi 2.5 bodies seated with hands on the wheel /
  bars / turret handles (Knockabout's two-bone arm solve); `models/*` the vehicles (`kit.js`: chunky tyres, tubes,
  bevelled panels, struts — static parts merge into one matte + one shiny vertex-coloured mesh per vehicle, struts and
  small bits hide past 45 m; a jeep is 6.6k triangles / ~25 meshes, the bike 4k / 12); `sounds.js` engine voices
  (two oscillators through a low-pass, fake gear changes, skid noise) + one-shots through the playground's Sfx;
  `simple-view.js` the plain world renderer (fallback, `?view=simple`, and the "Simple" graphics setting).
* `world-view/` (world agent) — the full highdef-style world view; `ui/` (net/UI agent) — every screen and the HUD.

## Online + screens

(written by the net/UI agent — server, protocol, rooms, screens, publishing)
