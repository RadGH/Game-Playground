# Larkfield

**Status:** round 0 (2026-12-01) — scaffold and contracts only, nothing playable yet: the page shows a title card. The
sim contract (`js/sim/world.js`), the protocol (`js/net/protocol.js` + validator + rate limits), seeded random
(`js/sim/rng.js`), example rows in every data file, the tuning file and a full mock snapshot
(`tests/fixtures/mock-state.json`) are in place for round 1's three helpers. The Biome Styles pixel-art pass is now a
shared module (`biome-styles/js/shared-style/`) for this game to import.
**Play:** not yet — dev page http://localhost:8401/prototypes/larkfield/ (LAN http://192.168.1.111:8401/prototypes/larkfield/) shows only the title card.
**Next:** round 1, the first playable game (PLAN §7): helpers A (world + spring crops), B (the sim), C (screens + six
people) and the lead (renderer, input, sound, app) — then live on games.radgh.com.
**Parked:** co-op server (round 4), the wardrobe (round 2, after the Tabard helper), animals / pets / vehicles (round 3),
festivals (round 4) — every round's list is in `docs/PLAN.md` §7; nothing is dropped.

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
data (every file parses, ids match), tuning (format, pending ⊆ keys). Screens: `tests/walk.mjs` (strict).

## Rounds

- **Round 0 (2026-12-01, lead):** scaffold, contracts, tuning file, the shared pixel-art module in Biome Styles.
