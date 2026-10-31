# Oddhaven

Working title. A modern life sim with fantasy races: **the town keeps living without you, and you can jump into anyone
in it.** The spec is `docs/PLAN.md` (rules in §0, decisions in §2, milestones in §3); the owner's words are
`docs/OWNER-BRIEF.md`; the reasoning is in `docs/research/`.

Credit: Radley Sustaire (independent). Sandbox. Not listed on games.radgh.com until he says so.

## Where it stands: M1 "The street lives"

300 people in 100 households live in two towns, whether you watch or not. Pick a household, watch from a god camera, tap
anyone, give orders. Jumping into someone's body is M2. "Drive" in town view still hands you the M0 test car.

* Open: `prototypes/oddhaven/` on 8400 (stable) or 8401 (dev). `?play=1` skips the gallery (or `?play=<premade id>`),
  `?tier=low|high` forces the graphics tier, `?touch=1` shows the driving controls on a desktop.
* **Phone speed test:** open `prototypes/oddhaven/?soak=1`, on the https port (8442) if the screen must stay on, because
  browsers only give a page the "keep the screen awake" lock on https. It drives itself for 20 minutes and posts to
  `library/synced/inbox/oddhaven-soak-*.json` on the server that served the page (stable: `~/claude/playground-stable/...`).
  Numbers go out at minute 1 and every 4 minutes after, so a phone that dies still reports. Never blocks anything:
  `?mins=` shortens it, and an unsent result is resent the next time the page opens.
* Reports from the ! button: `library/synced/inbox/oddhaven-report-*.json` on the LAN.

## How it is put together

```
js/world/        pure: no three, no DOM, no clock, no Math.random. Runs in a page, a Worker or Node.
  first-map.js     the hand-written county (plain data)
  build-world.js   map -> the Roverlands world contract, plus towns, buildings, blocks, lamps, trees, bridge
  routes.js        road graph -> lanes and junction links (keep right; every id is a name, never a coordinate)
  rails.js         a sim route laid onto the lanes: metres along a trip -> a point on the road. No traffic rules
  pavement.js      a walk trip -> door, kerb side, across at junctions, door; strolls round a block or a park
  autopilot.js     steers a Rapier car along the rails (soak test, node test)
js/client/       the page
  main.js          boot and the frame: rules -> picture -> draw
  world-view.js    ground chunks (three detail levels), merged roads and buildings per 384 m square, river, instanced trees and lamps
  batch.js         the triangle pile those are merged with
  vehicle-bake.js  a Roverlands model -> near body + far shell + wheel list; the paint material
  town-link.js     the Worker, the mirror of the visible town, promises for inspect / save / health
  rail-cars.js     the sim's trips as cars on rails, smoothed between snapshots; fades when a car arrives or is reset
  traffic-view.js  draws them
  people-view.js   who is outdoors, 10 bodies + 60 stand-ins ranked by the camera's centre; where everyone stands
  standin.js       the shared low-poly body (one draw); mood-marks.js the weather signs (one draw)
  looks.js         person -> Chibi 2.5 avatar, cached; premades use their written look
  god.js           the camera: drag, pinch, wheel, keys, stick; picking.js what a tap hit; orders.js the short list
  god-hud.js       clock, speed, household faces, the person sheet; gallery.js the start screen
  talk.js          Lingo with the Oddhaven pack; chatter.js conversations on screen; bubbles.js
  voice-api.js     createVoice().speak(profile, text); voice-engines/ one file per engine
  saves.js         localStorage + shared cloud save
  drive.js         the Rapier car, the cameras, solid boxes that ride along with the nearest rail cars
  touch.js, shell.js, perf.js, soak.js, gfx-tier.js
js/sim/          the town: pure and seeded (README-sim.md). Runs in the Worker; the page holds only a mirror
data/            sim data, premades.json (the gallery), changelog.json, vehicle-extra.json
../../lingo/data/packs/oddhaven.json   words and 177 lines
```

**Imported from Roverlands, unchanged:** `js/phys/*`, `js/client/models/*`, `js/game/input.js`, `js/game/camera.js`,
`js/client/sounds.js`, `world-data.js`, `wmath.js`. Never edit them for this game (it is live); anything Oddhaven needs goes
in an opt-in option or in `data/vehicle-extra.json`.

### Roads, ground and rails agree

Road heights come first and the ground is cut to fit: ground sits exactly at road height for 5 m past the edge, then fades
back over 26 m. The road ribbon, the wheels and the rails all read the same `pts[][2]` heights. The 4 m grid is too coarse
to carry a road's edge, so `surfaceAt` asks "how far from a road centre?" instead (a distance grid, filled when the world is
built). The bridge is one straight deck box plus two rail boxes; a test proves the deck points lie on it and that it meets
dry ground at both ends.

### Traffic: one model

The sim owns traffic: every drive is a trip `{ route, s, v }`, with gaps on each road, one car at a time through a junction,
and the one reset rule (flipped or not moving for 20 s: reappear past what stopped it, tow invoice). `rails.js` lays a route's
steps onto lanes and links, so the page only walks a car to where the sim says. M0's second traffic model and its own
20 s fade-through are deleted. If you stand still in a lane with the test car, the page tells the sim there is an obstacle there.
**Pass test:** a truck across the bridge (`gameEye.parkOnBridge()`): traffic keeps flowing.

### People

The sim sends people near the camera: L0 at 4 Hz, L1 at 1 Hz, L2 not at all. The page draws only who is outdoors: walking
(on the pavement, `pavement.js`), strolling, in the park, chatting or on the phone on the step, sitting out, having a coffee
on the terrace, and half of shop staff. In a car, a body sits in the driver's seat (a stand-in does not). The rest are indoors,
and indoors is not drawn until M3. A body is built by one queue, sliced, never inside a frame; until it is ready that person
is a stand-in.

### Vehicles and the budget

A sedan is 17 draw calls as built, so traffic never draws one. `bakeVehicle` builds each type once at load and flattens it
into one geometry, with the wheels off. Near cars (the nearest 8 within 45 m, a hard ceiling so a jam can never break the
budget) are every triangle; the rest are a shell of about 100 triangles lofted from the body. All wheels are one instanced
mesh. `aPaint` marks which vertices take the car's own colour, so bumpers stay black when a sedan is resprayed.
Five types are baked (the ones in `people.json` `cars`); the fire engine, police car and ambulance wait for their jobs.

## Numbers (2026-10-30, this VM, software rendering; a real phone's speed comes from the soak)

| | Budget | Low tier (phone) | High tier |
|---|---|---|---|
| Worst of 80 junction views, draw calls | 180 | 34 | 63 |
| Worst of 80 junction views, triangles | 350k | 52k | 91k |
| 40 cars, 10 bodies, 60 stand-ins in one view, draw calls | 180 | 44 | |
| The same, triangles | 350k | 196k | |

10 days in a real browser at 4x (39 minutes), sim in its Worker: nobody stuck, audit clean, 3,186 trips, peak 38 draws / 94k
triangles in normal play, worst tick 3.9 ms (with the unit tests running beside it; 0.6 ms alone), 0 console errors. Save 37 KB
(gzip) at day 10, 44 KB at day 60. A week of catch-up: 0.35 s here.

## Tests

* `node --test prototypes/oddhaven/tests/*.test.js prototypes/oddhaven/tests/sim/*.test.js` (also part of `npm run test:unit`).
  `traffic.test.js` is the join (every route lands on the lanes, 5 days on the real map, the truck, pavements), `client.test.js`
  the short lists, tapping, voices, looks and premades, `talk.test.js` the line pack (no stray `{`) and the opt-in rng.
* `npx playwright test prototypes/oddhaven/tests/game.spec.js`: phone (402x780) and desktop, zero console errors. It prints the
  budget numbers. Never two Playwright suites at once on this VM.
* `tests/long.spec.js`: the M1 pass test, 10 days. 40x by default (4 minutes); `ODDHAVEN_SPEED=4` is the top speed a player can
  pick (40 minutes). Run it alone.
* `window.gameEye`: `state()` (with `sim`, `god`, `talk`), `health()` (the sim's audit), `begin(id)`, `speed(x)`, `turbo(x)` (tests
  only), `select(id, go)`, `goTo(x, z, dist)`, `who()`, `mirror()`, `roster()`, `screenOf(id)`, `tapThing(x, y)`, `save()`, `bark(id, intent)`,
  `say(id, text, opts)`, `parkOnBridge()`, `toDrive()`, `toGod()`, `pile(on)`, `sweep()`, `perf()`, `teleport`, `view`, `autopilot`.

## Not in M1

Taking control and hand-back (M2). Passengers: one person a car (M2). Doors and rule 5 ("a door you can see is a door you can
use"): shells have painted doors until M3, so people vanish at the door and a parked car is not drawn; a car fades in at the
junction by the house. Stir, the Phone, Moments (M4, M5). The player's test car only stops traffic when it is standing still;
a moving one is pushed by rail cars and a rail car it hits is not knocked (M2, M11). Co-op lines would need Lingo in the room (M8).
Gallery faces are the 2D paper doll of the same avatar; bodies in town are real Chibi 2.5.
