# Farhaul

**Status:** H1a (2026-12-11) — the game rules only, run and tested in Node (56 tests passing). Not playable yet: no page, no walking, no drawing.
**Play:** nothing to play yet. H1b adds the page at `http://localhost:8401/prototypes/farhaul/` (dev); not on games.radgh.com.
**Next:** H1b — the page and the "server in a worker" on these rules, the title and New world screens (seed + "Drop carried goods on death", off by default), walking the realm, chopping and rock piles in 3D, the bag window, save / load in IndexedDB with Export / Import, `tests/walk.mjs` (strict), the tuning panel, the ☰ menu and What's new.
**Parked:** everything after H1 in `agent/haulroad-checklist.md` (bases, vehicles, roads, towns, routes, creatures, co-op).

A frontier hauling game on Realm Kit + Drive Kit: start on foot with an axe and a pick, build a base, refine goods, grow
towns, lay roads and run trade routes between outposts, alone or in co-op. Design: `docs/haulroad.md` (the working name
there is Haulroad); build plan: `agent/haulroad-checklist.md`. Sandbox, independent (Radley Sustaire).

## The rules core (`js/sim/`)

Pure modules: no clocks, storage, sockets or `Math.random`. Time comes in on every command and random numbers come from
the world's seed, so the browser worker (solo) and the Node server (co-op, H19) run the same code and always agree.

```js
import { createSim } from './js/sim/sim.js';
const sim = createSim({ items, tuning });               // data/items.json + data/tuning.json (or shared/tune.js's live object)
let state = sim.newWorld({ seed: 1234, settings: { dropGoodsOnDeath: false } });
const { state: next, events } = sim.apply(state, { type: 'chop', player: 'p1', now: 900, tree: 't-17', hp: 7, at: [1.5, 0, 0] });
```

`apply(state, command) → { state, events }` returns a new state and never changes the one it was given;
`applyInPlace` is the same rules for the hot path. A command that can't run changes nothing and answers
`{ type: 'refused', reason }`; `reasonText(reason)` (`text.js`) gives the words to show.

| File | What it does |
|---|---|
| `sim.js` | The command interface: join, tick, move, chop, mine, pickup, bagMove / bagSplit / bagQuickMove / bagSort / bagDrop, beltSelect / beltSwap, useBed, openSack, hurt, die, returnHome / cancelReturn, grant (debug worlds only). Full list in its header. |
| `world.js` | A new world, a new player, the world settings, storage containers; the state's shape in its header. |
| `items.js` | Items from `data/items.json`, display names (singular / plural), stack limits by kind. |
| `bag.js` | Slot containers: add, remove (all-or-nothing), split, move / merge / swap, quick move, sort. |
| `drops.js` | Goods on the ground; giving goods to a player (tools to an empty belt slot first); a full bag's overflow lands at your feet. |
| `gather.js` | Felling yield (logs = ceil(HP ÷ 2.5)), tool stats, rock piles (24–48 units, 2 a swing with the hand pick, empty, regrow). |
| `life.js` | Health, death and the world setting, waking at the bed or the Landing, Return to bed / base. |
| `save.js` | Versioned save (`farhaul-save` v1), migration hooks, export / import as JSON. |
| `tuning.js`, `rng.js`, `text.js` | Reading `data/tuning.json`, seeded random, refusal sentences. |

Rules as built:
- **Bag:** 20 slots; stacks raw / refined 50, parts / rare 20, ammo 100, tools, weapons, outfits and chips 1. A pick-up
  that doesn't fit leaves the rest lying on the ground; anything else that doesn't fit drops at your feet.
- **Tool belt:** axe, pick, scanner, builder, repair kit. Tools never take bag slots unless that belt slot is taken;
  swapping puts the old tool where the new one was.
- **Chopping:** the axe's damage a swing (hand axe 1, steel 1.6, chainsaw 4) against the tree's HP from Realm Kit;
  at 0 the logs land round the stump as separate drops. A 7 HP birch: 7 hand-axe swings, 3 logs.
- **Rock piles:** stone or iron rubble, 24–48 units fixed by the world seed and the pile's id, 2 a swing (steel pick 3);
  an emptied pile comes back full in the same place after 20 minutes of play.
- **Death:** nothing is lost by default. In a world made with "Drop carried goods on death" on, raw, refined, parts and
  rare goods go into a sack where you fell (solo: kept for good; online: 60 minutes); tools, weapons, ammo, outfits and
  chips stay. You wake after 8 s at your bed, else at the Landing.
- **Return to bed / base:** free; 3 s wind-up that moving (over 0.5 m) or a hit cancels at no cost; then a 2 minute
  cooldown.
- **Swings** are refused when they land before the tool's swing time (0.1 s grace), out of reach (2 m + the thing's
  radius) or without the tool on the belt.

Every number is in `data/tuning.json` and read on each use (the tuning panel arrives with the page in H1b).

## Tests

`node --test "tests/*.test.mjs"` from this folder (or `npm test`) — 56 tests: items and stack sizes, bag operations and
their edge cases, the belt, full-bag overflow, felling yields, piles and regrowth, death with the setting off and on
(solo and online sacks), waking, the Return wind-up / cancel / cooldown, a save round trip of every field (a "busy world"
fixture with every field away from its fresh value), the first real save (`tests/fixtures/save-v1.json`, never
regenerated), migration hooks, bad imports, same seed = same world over a 700-command session, `apply` never changing its
input, every refusal having words, every tuning number having a reader.

## History

- **H1a (2026-12-11, Claude helper)** — the pure rules core, data, save format and tests. No browser work this round
  (another helper held the machine's heavy-job lock).
