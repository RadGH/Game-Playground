# Crowd Kit — creatures that never walk through each other

**Status:** **T5 (2026-12-15, tools overhaul):** the Herd view opens on a clear side. done (2026-11-30); herds through narrow gates (2026-12-01); **the review page in 3D** (2026-12-15, tools overhaul T4: `js/view3d.js` — Fauna Kit boars and deer in a Tree Kit wood whose trunks are the obstacles, townsfolk from `shared/folk3d.js`, a Tabard traveller and companions in a basalt pass, Fauna Kit birds; the top-down view is the From above tab) · **Play:** `crowdkit/` (review page: Herd, Crossing, Doorway, Companions, Birds; In 3D / From above) · **Next:** Splat Town villagers and the Fauna Kit bird flocks on the core when their owners are done · **Parked:** Grimring (already pushes fighters apart; one or two foes), Rogueloot (on hold; has its own good steering), Knockabout (physics bodies)

Owner, 2026-11-30: *"For the Fauna Kit — in a biome I frequently see boars move through each other. Can we fix that for all of these prototypes and in games so that they don't do that? I try to fix it each game. I like to have good AI implemented with flocking systems for groups and proactive following modes where your companions try to stay in front in a formation. We should have a system down that we can reuse so I don't have to explain it every time. Maybe it can also be used for bird flocking system."* And: *"bears walking into trees … make sure trees have proper collisions; the massive trees especially, their trunks are really big."*

## Where it lives and why

- **The module: `shared/crowd.js`.** Pure (no three.js, no DOM, seeded), so the same file runs in a page, in node tests and on a game server. It lives in `shared/` because every game-server release on the droplet already ships `shared/` (the RGS `ALLOW` lists) — Oathwild's and Wyrmroad's servers use it without any change to the production deploy scripts.
- **This folder:** the review page, these notes and the tests (`tests/crowd.test.mjs`, `tests/perf.test.mjs` in the unit-test glob; `tests/look.mjs` = browser pictures).

## Three ways to use it (the 3-line versions)

**1. A crowd the kit moves** (animals in a biome, a town's people, a review page):
```js
import { createCrowd } from '<playground>/shared/crowd.js';
const crowd = createCrowd({ seed, obstacles: plan.colliders, bounds: { x: 0, z: 0, r: 60 }, threats: [{ x, z, range }] });
const boar = crowd.add({ x, z, r: 0.55, speed: 4.4 });  crowd.herd([boar, …], { home: [x, z], radius: 14 });
crowd.update(dt);   // every frame (fixed 30 Hz steps inside); draw at a.rx / a.rz, facing a.heading
```
**2. A game with its own brains** (Oathwild's server, Splat Town): move them as usual, then one call
```js
for (const u of units) { u.px = u.x; u.pz = u.z; }   // before the game moves them
steerMoves(units, dt, { avoid: { avoidFixed: false } });   // after: bends moves round each other + pushes bodies apart
```
**3. Companions in formation for any game's movement:**
```js
const f = createFormation({ shape: 'wedge', mode: 'front', spacing: 1.8 });
f.update(hero, dt, companions, (x, z, r) => canStand(x, z));   // → each companion's slotX, slotZ, slotBoost
followVelocity(companion, speed);                              // a velocity toward it (or move there your own way)
```

## What's in it

| Piece | What it does |
|---|---|
| `SpatialHash` / `SpatialHash3` | neighbours for thousands of agents (2D / 3D), no allocation per query |
| `Obstacles` | still things: circles `{ x, z, r }` (a Biome Kit plan's `colliders` as they are), boxes `{ minX, minZ, maxX, maxZ }` / `{ min, max }` / `{ x, z, w, d }`; `hit`, `push` |
| `resolveOverlaps(list)` | the HARD rule: no two bodies overlap (mass shares the push; `fixed: true` or `mass: Infinity` = never moved, e.g. a player hero); out of obstacles, inside bounds, off `blocked(x, z)` ground |
| `avoidVelocity` | time-to-collision sidestep (two walking at each other step aside early, both to their own right so they never dance), a soft push when close, slowing behind a slower one in the same lane (queues at gaps) |
| `steerMoves(list, dt)` | the two above as a post-pass for games that move their own creatures |
| `createCrowd` | the managed crowd: seek / arrive, wander (pauses, graze spots only where it can stand), flee, pursue (predicted), follow a path (any A* result), manual (the game steers, the kit keeps it off others); obstacle look-ahead that turns to the clear side (sticky, no dithering); fixed-step `update(dt)` (same result at any frame rate) with smoothed draw positions |
| `crowd.herd` / `crowd.pack` | groups: graze spread out (sunflower places), move on as one (cohesion: places round a moving centre; alignment: its pace and heading), the centre waits for stragglers and slides round still things; `herd.moveTo(x, z)` or `herd.follow([[x, z], …])` (waypoints — any A* result, e.g. through a gate); **a member cut off from its place by a fence, wall or trunk walks the herd's trail** (the newest point of the centre's path it can walk to in a straight line), so a herd goes through a gate one or two at a time instead of pressing against the fence; **flee together** from `crowd.threats` or `flee(x, z)` then calm down and drift home; `scare: 0` = never runs (cattle) |
| `crowd.formation` / `createFormation` | slots: `line`, `column`, `wedge`, `vee`, `box`, `circle`, `escort`; modes `front` (default — the owner's "companions stay in front"), `flank`, `behind`, `free`. **Proactive:** slots hang off where the leader will be (its velocity × 0.6 s, its smoothed heading), so companions lead the way; a slot in the leader's walking lane is moved further up (never in its way) and a companion about to be walked into steps aside; far from its slot a companion runs up to 1.7× (catch-up; also the regroup after a fight — set `busy` while it fights); a slot that can't be stood on (`isFree`) sends that companion behind, **on the leader's own trail** (narrow passes, doors), until there is room; slot assignment = fewest total metres (exact for parties up to 6, so paths never cross), re-checked often while someone is still finding its place |
| `boids3`, `vSlot`, `circleAt` | birds: classic boids on the 7 nearest (topological), V-formation wake slots, a point on a circle (soaring, orbits) |
| `crowd.canWalk(x0, z0, x1, z1, r)` | can a body of radius r walk straight there (obstacles, blocked ground, bounds)? |
| `formationOffsets`, `followVelocity`, `crowdRng` | the slot layouts, a feed-forward + arrive follow velocity, seeded random |

## Numbers (tests, this PC)

- `tests/crowd.test.mjs` (14): a herd through a gate barely wider than one body (5 sizes: r 0.3–0.6 m in 0.8–1.5 m gaps — everyone through in 17–20 s, 40 s for ten big bodies in 1.4 m; never overlapping, never in the fence) and a gate off to one side through `herd.follow`; head-on boars never touch and get past; head-on rows + a crossing stream (closest ≥ 1.9 r, 85 %+ arrive); a 40-boar herd for a minute in a wood (no overlap, never in a trunk); 20 walkers through a 1.6 m doorway (none in the wall, 18+ through); every shape × front/flank/behind holds its slots (front = ahead 97 %+ of the time, behind = never in front); the leader is never held up by its companions through a 4-leg walk; a 1.4 m corridor makes them fall in behind and they spread out after; regroup with catch-up; a herd flees together (all the same way, one group) and calms down; same seed = same walk, and 60 fps = 25 fps; `steerMoves` head-on + a fixed hero is never moved + a pile of ten comes apart; the grid matches brute force, slot layouts, V slots, boids.
- `tests/perf.test.mjs`: **1,000 wandering agents ≈ 1.5–1.7 ms a step** (budget 2 ms; best median of three rounds).
- Browser (`tests/look.mjs`): every demo 0 overlapping, closest pair ≥ 1.0 × touching, no console errors, no `title=` tooltips, nothing wider than a 390 px phone.

## Used by (2026-11-30)

- **Fauna Kit, In a biome** (`faunakit/js/views/biome.js`): the large animals are one crowd; each group a herd (wolves a pack); the plan's colliders (trunks as drawn, rocks, props) are solid; body radius from each model's size; the camera coming down among them scares the herd.
- **Biome Kit** — tree colliders now match the DRAWN trunk at every age: `data/trunk-ages.json` (`tools/measure-trunk-ages.mjs`: the radius 0.4 m up where the root flare is, never under the radius 1 m up, worst case over the planted heights), `trunkHit(id, h, …ages)`; spacing still uses `trunkOf`, so layouts did not move. Before: an ancient elder oak's collider was 4.6 m against a 7.0 m trunk (9.4 m flare). `tests/trunks.test.mjs` checks every planted tree and stump in four biomes (giants included).
- **Biome Styles** (`biome-styles/js/creatures.js`): animals steer round trunks and rocks on purpose, herd/pack, run from the ranger (the ranger keeps its own collider slide).
- **Oathwild** (server sim, `js/rules/combat.js`): `stepCrowd` after monsters and companions move (heroes never pushed; chasers walk straight at their hero, `avoidFixed: false`); idle companions hold a proactive wedge in front (`data/combat.json pets.formation`, `setCompanionFormation(world, heroId, { mode, shape })` for a future menu; `world.walkable` from the server's ground for the fall-back); `tests/rules/crowd.test.mjs`.
- **Wyrmroad** (`js/sim/foes.js`): the story ally follows proactively (ahead, other depth lane, catch-up) instead of standing still; foes waiting for a turn take their own spots; `tests/sim/crowd.test.mjs`.

- **Schedule Kit** (2026-12-04, `shared/schedule.js createTownLife`): townsfolk near the hero are crowd agents following their planned route (seek a point moving along it, the hero a fixed body); Splat Town's villagers and Oathwild's townsfolk run on it.

## Not on the kit (and why)

- **Grimring** already pushes fighters apart (`separate`) and fights one or two foes — nothing to gain. **Rogueloot** (on hold) has its own good steering (it was one of the sources here). **Knockabout** bodies are physics (Rapier) — they already collide. **Splat Town** villagers: now on the kit through the Schedule Kit (2026-12-04).
- The Fauna Kit's bird flocks (`faunakit/js/flocking*.js`) belong to the bird work; they can call `boids3` / `vSlot` / `circleAt` / `SpatialHash3` without changing their API.

## History

- **2026-12-16 (tools overhaul F3, phone frame check — emulated)** — the 3D Herd on a phone works each animal's gait every other frame (half the herd a frame, with the time it missed): median 19.6 → 11.6 ms, 90th percentile 35.9 → 12.8 ms at 4× slower CPU.

- **2026-12-16 (tools overhaul F2)** — `blocked(x, z, agent)`: the crowd's blocked ground now gets the agent (or a herd's first member) as a third argument, so one kind can keep to the shore and another off the water (Fauna Kit's biome view). Older two-argument functions work as before.

- 2026-12-15 — tools overhaul T5: the Herd view opens from the side with no trunk or rock between the camera and the herd, at the distance the view really uses (`clearView` in `js/place3d.js`: every yaw scored by obstacles in the view's wedge, nearer = worse; closer in when every side is blocked; tested).
- 2026-12-15 — tools overhaul T4: every demo in 3D by default (`js/view3d.js` draws the same simulation `js/review.js` ticks; `js/place3d.js` = its pure half). Herd: Fauna Kit models on their gait, Tree Kit trees picked so `trunkHit(id, h)` = each obstacle's radius (drawn = measured), Biome Kit boulders as big as the rock obstacles, a low camera under the crowns. Crossing / Doorway: `shared/folk3d.js` (one instanced, shader-walked figure for all + Tabard bodies dressed by trade for the nearest), the doorway wall as a House Kit dry-stone wall. Companions: a Trailwarden traveller + three guards (Tabard), slots as rings, the pass as Biome Kit basalt columns, the camera follows. Birds: Fauna Kit crows / geese / hawks, one instanced draw per kind, the camera follows the flock. Phone-size frame (uncapped median, this PC): 0.5 → 3.9 ms (herd). Tests: `tests/view3d.test.mjs`, `tests/folk3d.test.js`; shots `shots/tools-overhaul/t4/`.
- 2026-12-01 — herd + mount check (codex-recommendations "Fauna Kit and Crowd Kit"): herd members whose place lay behind a fence pressed against it for good at a narrow gate (4 of 5 test gates: not everyone through in 90 s); they now walk the herd's trail; `herd.follow(waypoints)`, `crowd.canWalk`. Seen in the Fauna Kit's **Herd + rider** view (sheep through a 1.7 m gate, 0 frames in the fence or a trunk).
- 2026-11-30 — built: survey of every game's steering (Rogueloot separation + flow + unstick + role slots with catch-up; Grimring / Wyrmroad / Splat Town pair push-out; Oathwild's pack spread #167; the Fauna Kit's boids), one module, review page, wired into the Fauna Kit, Biome Styles, Oathwild and Wyrmroad; Biome Kit tree colliders fixed at the source.
