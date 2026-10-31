# Oddhaven

Working title. A modern life sim with fantasy races: **the town keeps living without you, and you can jump into anyone
in it.** The spec is `docs/PLAN.md` (rules in §0, decisions in §2, milestones in §3); the owner's words are
`docs/OWNER-BRIEF.md`; the reasoning is in `docs/research/`.

Credit: Radley Sustaire (independent). Sandbox. Not listed on games.radgh.com until he says so.

## Where it stands: M0 "Keys and a road"

Drive one car round a small county. Traffic and people are placeholders until the sim (js/sim/, a separate stream) takes
them over at M1.

* Open: `prototypes/oddhaven/` on 8400 (stable) or 8401 (dev). `?play=1` skips the title, `?tier=low|high` forces the
  graphics tier, `?touch=1` shows the phone controls on a desktop.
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
  traffic.js       cars on rails: following, junctions, fade-through
  walkers.js       placeholder people on pavement loops
  autopilot.js     steers a Rapier car along the rails (soak test, node test)
js/client/       the page
  main.js          boot and the frame: rules -> picture -> draw
  world-view.js    ground chunks (three detail levels), merged roads and buildings per 384 m square, river, instanced trees and lamps
  batch.js         the triangle pile those are merged with
  vehicle-bake.js  a Roverlands model -> near body + far shell + wheel list; the paint material
  traffic-view.js  draws the rail cars
  crowd-view.js    10 full bodies + 60 stand-ins, ranked by what the camera is centred on
  drive.js         the Rapier car, the cameras, solid boxes that ride along with the nearest rail cars
  touch.js, shell.js, perf.js, soak.js, gfx-tier.js
js/sim/          the town (another stream)
data/            changelog.json, vehicle-extra.json (Oddhaven's facts about Roverlands vehicles)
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

### Traffic

A car is `{ lane, s, v }` and a plan of the next lanes. Links through a junction clash if their rails come within 2.3 m of
each other. A car may enter a link when no clashing link is in use, nobody ahead in the queue wants one that clashes, and
the road beyond has room. Blocked for 20 s: it fades through, drawn as a stipple (no blending, no extra draw), and comes back
solid once clear. That is the "truck on the bridge" rule in M1's pass test, already here.

### Vehicles and the budget

A sedan is 17 draw calls as built, so traffic never draws one. `bakeVehicle` builds each type once at load and flattens it
into one geometry, with the wheels off. Near cars (the nearest 8 within 45 m, a hard ceiling so a jam can never break the
budget) are every triangle; the rest are a shell of about 100 triangles lofted from the body. All wheels are one instanced
mesh. `aPaint` marks which vertices take the car's own colour, so bumpers stay black when a sedan is resprayed.

## Numbers (2026-10-30, this VM, software rendering; a real phone's speed comes from the soak)

| | Budget | Low tier (phone) | High tier |
|---|---|---|---|
| Worst of 80 junction views, draw calls | 180 | 54 | 103 |
| Worst of 80 junction views, triangles | 350k | 98k | 213k |
| All 40 cars, 10 bodies, 60 stand-ins in one view, draw calls | 180 | 50 | |
| The same, triangles | 350k | 138k | |

High spends the difference on the sun's shadow pass. Frame rate here says nothing about a phone: only the soak can.

## Tests

* `node --test prototypes/oddhaven/tests/world.test.js prototypes/oddhaven/tests/traffic.test.js prototypes/oddhaven/tests/drive.test.js prototypes/oddhaven/tests/soak.test.js`
  (also part of `npm run test:unit`). `drive.test.js` runs a real Rapier sedan from one town to the other, over the bridge,
  on the same autopilot the soak uses.
* `npx playwright test prototypes/oddhaven/tests/game.spec.js`: phone (402x780) and desktop, zero console errors, all
  controls, the budget sweep, a short soak. It prints the draw counts. Never two Playwright suites at once on this VM.
* `window.gameEye`: `state()`, `start()`, `teleport(x, z, yaw, y)`, `view('top'|'chase')`, `autopilot(on)`, `tier(t)`,
  `sweep()` (draws and triangles at every junction, four ways), `pile(on)` (all 40 cars in front of the camera), `perf()`.

## Not in M0

Doors and rule 5 ("a door you can see is a door you can use"): the box shells have painted doors until M3. Getting out of
the car, any crash damage to rail cars (a car you hit is solid but does not get knocked: M2/M11), the real town plan (M3).
The modern `planTown` culture replaces the hand-laid blocks then.
