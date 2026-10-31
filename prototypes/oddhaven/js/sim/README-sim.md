# Oddhaven sim

The town, pure and seeded. No clock, randomness, DOM, three, Rapier or sockets; every import is a relative file, so it runs
in a module Worker, a Node room and `node --test` unchanged (`tests/sim/purity.test.js` enforces all of it). Time and
speed come from outside: `tick()` is one more quarter second and nothing else.

Tests: `node --test prototypes/oddhaven/tests/sim/*.test.js` (about 30 seconds). Town interface: `town-api.md`.
Tuning: `data/balance.json` (a test fails if any number in it is read by nothing).

## Use

```js
import { createSim } from './js/sim/index.js';
const sim = createSim({ seed, data, town });        // new world; data = fetchData(url) or the five data/*.json
const sim = createSim({ data, town, save });        // from sim.save() text
sim.tick([commands]);                               // one tick, 4 a second at 1x
sim.drainEvents();                                  // what happened since last asked
sim.state; sim.t; sim.clock; sim.hash();
sim.save(nowMs); sim.catchUp(realMsAway);           // catch-up is background only, capped at saves.catchUpDays
sim.positionOf(id); sim.needsOf(id); sim.routeById(routeId);  // reading never changes the state
```

`audit.js` has `problems(sim)` and `createStuckWatch(sim)`: the same health check in node tests and in the Worker (`health` message).

Speeds are 0, 1, 2 and 4 (`driver.js`); `setTestSpeed` is any multiple, for tests. Premades (`data/premades.json`) take the first households in town. In the page, use the Worker (`worker.js`, protocol at the top of the file); `driver.js` is what a Node room would use.
`snapshot.js` has `createMirror()`, the client half of the delta protocol, plus `rosterOf` and `inspectPerson`.

## Commands

| kind | fields | |
|---|---|---|
| `focus` | `points: [{x,z}], party: [ids]` | camera centre(s) and who is always L0 |
| `order` | `who, order` | Direct, queue of 3: `{kind:'go',place}` `{kind:'use',action,place?}` `{kind:'chat',person}` `{kind:'home'}` `{kind:'work'}` |
| `cancelOrders` | `who` | |
| `autonomy` | `household, level` | `off`, `essentials`, `full` |
| `flipCar` / `clearCar` | `trip` | client reports a car on its roof / righted before the timer ran out |
| `placeObstacle` | `edge, pos?, len?, dir?` | a parked truck; `dir` 0 both ways, 1 a to b, -1 b to a |
| `clearObstacle` | `id` | ids count from 1 in order placed |

A bad command never throws; it emits `cmd.refused`.

## Events

From `drainEvents()`, each `{ kind, t, ... }`. `act` (L0 only), `talk {a,b,tone}`, `car.reset {trip,reason,s}`, `order.done`,
`order.failed`, `obstacle`, `cmd.refused`. These also go in the saved, capped log `state.log`: `tow`, `bills`, `late`,
`promoted`, `mishap`, `quarrel`, `friends`, `hardship`.

## How it works

- **One record, three cadences.** A person holds where they are (`at` place, or a `trip`), what they do (`act`) and when they
  next need attention (`wake`). Position is worked out from the trip, never stored. A level is one number that decides how
  often someone is looked at and how the next thing is picked: L0 and L1 score actions (`people.js` `pickUtility`) and can
  be pulled out by a critical need; L2 reads the day's blocks (`pickSchedule`). So a level change has nothing to copy.
- **Needs are lazy** (`needs.js`): worked out in closed form when somebody looks, so background people cost nothing in between.
- **Traffic** (`traffic.js`): every drive at every level is a trip with `route, s, v`. Gaps on each directed road, one car at a
  time through a junction, and the reset rule: flipped or not moving for 20 s means reappear past whatever stopped it, keep
  going, tow invoice. That rule is also what makes gridlock impossible.
- **Money** (`economy.js`): only `earn` and `charge` move it, and both write a ledger, so the books are testable. A household
  cannot go below zero; a charge it cannot meet is a logged hardship grant. Rent is capped against income when the household
  is made, and the autopilot test asserts no grant is ever needed.
- **Speed** lives only in `driver.js`. It runs more ticks, and it holds 1x while someone has control.

## Not here yet

Taking control (M2 adds it; `driver.setControlled` is ready), passengers (one person a car), buses, mechanisms, interiors,
memories, relations beyond the six numbers. `job.physical` is data only until M4.
