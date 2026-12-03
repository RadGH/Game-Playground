# Larkfield

**Status:** round 3 live (2026-12-03) — then ON HOLD (owner 2026-12-02: work moves to Tabard). Round 1: farm, crops, shipping, shop, six townsfolk with 3D portraits, TV/radio forecast, day/night. Round 2: forestry, fishing, foraging, cooking, skills, Farm Levels, animals, orders, letters, the painted map, 12 townsfolk. Round 3: vehicles (pickup, jeep, box truck, tractor, trailer, 8 attachments) sold at Pike's and driven with headlights, mud and horn; animals out to yard and pasture by day; valley birds and bees; project before/scaffold/after looks live; giant crops, trellises, placed sprinklers/scarecrows; solid farm buildings. Tests: 390 node; path r3 107/107 on 3 sizes, r2 landscape 55/55.
**Play:** https://games.radgh.com/larkfield/ · dev http://localhost:8401/prototypes/larkfield/ (LAN http://192.168.1.111:8401/prototypes/larkfield/; `?dev=1` = testers' shortcuts, README "Dev hooks").
**Next:** on hold until the owner resumes it. When resumed: round 4 (co-op server, town projects, festivals) per PLAN §7; round 2 wardrobe + driving poses come with the Tabard rounds.
**Parked:** rounds 4-6 (PLAN §7). Known: two birches over garage bay 1 from above, phone farmyard ~10% over the triangle target, placed pieces don't block walking, livestock trailer/horse not on sale yet, calf/kid/foal fal fix awaits owner, summer optimiser ~130% (melon), phone map ferry seal over a shop pin.

A farming life-sim in one inland valley: grow, sell, fish, forage, cook, cut firewood, keep animals and a pet, drive the
valley's old cars and tractor, and help 31 townsfolk wake the town back up one project at a time. Tabard people, our kits
drawn through the Biome Styles pixel-art look, 1–4 player co-op. Owner: Radley Sustaire (independent). Sandbox.

**Read first:** `docs/PLAN.md` (§0 owner rulings and lead decisions, then your track, then your round in §7). Working
checklist: `D:\playground\agent\larkfield-checklist.md`.

## Contracts (round 0) — code against these

| File | What it is |
|---|---|
| `js/sim/world.js` | `createFarmWorld({ seed, save, data, now })` → `step`, `apply`, `snapshot`, `endDay`, `export`, `events` (PLAN §6.2). Round 0 is a working stub with the exact shapes; helper B fills it in (B6). |
| `js/sim/rng.js` | seeded random: `createRng(seed)`, `hashSeed(...parts)`, `daySeed(farmSeed, year, season, day)`. Never `Math.random` in `js/sim` or `js/world`. |
| `js/net/protocol.js` | every message both ways (PLAN §6.3), `validate(dir, msg)`, `parse(raw, dir)`, `createLimiter()` rate buckets (in 30/s, act 12/s, ui 8/s, chat 2/s, misc 4/s), size caps. Anything not listed is dropped. |
| `tests/fixtures/mock-state.json` | a full snapshot as the protocol's down messages: welcome, a full `s` (you, bag, tools, people and animals nearby), `tiles` round the player, two `ui` (a Feed & Seed view + a quote), a `day` summary, `room`. Helper C renders every screen from it before the sim is wired. |
| `data/*.json` | two real example rows each (shapes from PLAN §2); keys starting with `_` are notes, never data. |
| `data/tuning.json` | every PLAN §8 number (`shared/tune.js` format); `tests/tuning-pending.json` lists keys whose reader comes later. |

## Tests

`node --test "prototypes/larkfield/tests/**/*.test.mjs"` (also in the playground's `npm run test:unit`). Round 0:
protocol (unknown / oversize / flood dropped, the mock validates), contract (rng repeats, world stub shapes validate),
data (every file parses, ids match), tuning (format, pending ⊆ keys). Screens: `tests/walk.mjs` (strict). Farm buildings block walking and driving with the House Kit's own boxes: `data/building-boxes.json` is written by `node prototypes/larkfield/tools/building-boxes.mjs` (re-run it after a House Kit farm-yard change; tests/sim/round3-feeds.test.mjs fails when it is out of date).

**The round-1 player path** (PLAN §7 L8) in a real browser: `node prototypes/larkfield/tests/ui/player-path.mjs`
(`LF_SIZES=desktop|phone|landscape`, comma-separated; the dev server on 8401). Porch start → TV + radio → hold along a
row (till, plant, water) → resume point → sleep → growth → a forced rain day → harvest along the row → a gift for Ezra →
ship → paid next morning exactly the bin's quote → the lane to town → buy seeds → talk to all six (portrait drawn) →
every ☰ menu by keyboard and a simulated pad (phones: touch) → night: lamps, windows, the moon on the pond. Screenshots
in `test-results/larkfield/path/`, PASS / FAIL lines in its `report.txt`.

### Dev hooks (testers only)

With `?dev=1` in the address, `window.gameEye.dev(msg)` reaches the solo Worker's `js/sim/world.js` `dev()` (never the
co-op server; nothing is saved by them): `{ op: 'weather', kind: 'rain', when: 'today' | 'tomorrow' }` forces a day's
weather (gone after a reload), `{ op: 'minute', minute }` sets the clock (the bed only takes you from 18:00),
`{ op: 'people' }` lists where all the townsfolk are, `{ op: 'route', from, to }` gives walking waypoints round walls,
fences and trees and through doorways (`js/sim/ground.js` walkRoute — the player path walks these). Round 3: `{ op: 'vehicle', kind, bay?: true, at?: [x, z] | 'me', yaw? }` a vehicle the farm owns (a free garage bay by default), `{ op: 'trailer', kind: 'trailer' }` parked behind the farmer's nearest vehicle, `{ op: 'implement', kind }` an attachment owned, `{ op: 'look', site, look: 'before' | 'scaffold' | 'after' }` a town project's look (drawn live from the snapshot), `{ op: 'vehicles' }` every vehicle and trailer, `{ op: 'giant', i, j, crop }` a ripe giant on the 3 × 3 farm tiles from [i, j]. These change the farm like play does (a later save keeps them); nothing extra is saved for them.

## Rounds

- **Round 0 (2026-12-01, lead):** scaffold, contracts, tuning file, the shared pixel-art module in Biome Styles.
