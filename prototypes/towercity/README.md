# Tower City

**Status:** R0 built 2026-12-26 (not published: the lead publishes; the leaderboard needs rgs-api migration 009 and the `towercity` rule deployed with it). A skyscraper city built from pieces swinging on a crane hook: drop with a tap, Space or A; wind grows with height and comes in gusts, the tower sways, a sloped top lets fresh pieces slide, overloaded joints break and a tower can tip over. Inside it a city: 15 piece kinds, 7 neighbour upgrades, 4 merges (Apartment block, Headquarters, Shopping arcade, Sky garden). A stress view with a part card, six levels, a Daily challenge and shared seeds, a result card with the points breakdown, leaderboards by height / people / score / least damage. Physics is 2D and exact: the same seed and drop log give the same tower on every device (tested twice and in a worker).
**Play:** http://localhost:8401/prototypes/towercity/ on this PC (LAN http://192.168.1.111:8401/prototypes/towercity/); live at https://games.radgh.com/towercity/ once published.
**Next:** deploy rgs-api with migration 009 (`tools/deploy.sh update api`) and publish; a person plays it (difficulty is a guess: see "Guessed" below); a check of a board run by replaying its drop log on the server (the log is stored for that); a real iPhone look.
**Parked:** cloud saves (the shared account is used for the leaderboard only); replaying other players' runs (the drop logs make it possible later); a controller test with a real pad (the pad code is wired, tested only with the keyboard and touch).

A game from the owner's request of 2026-12-26 (word for word in `agent/towercity-checklist.md` and [docs/PLAN.md](docs/PLAN.md)).

## How it plays

- The crane's hook swings over the tower (a swing on top of a slow sweep of the trolley). The piece on it falls straight down when you let go, keeping a tenth of the swing's sideways speed: let go at the end of a swing for a precise drop, mid-swing and it drifts. The crane lets go by itself after 15 s (a countdown ring shows for the last 5).
- A piece that lands and stays still for 0.45 s **sets**: it joins every piece it touches (and a side neighbour across a gap of up to 0.8 m, filled with mortar, a little weaker the wider the gap). It needs 0.6 m of joint to set; on bare ground or on loose debris it never sets and is lost after 2.5 s.
- Fresh pieces are slippery (friction 0.16): on a top tilted past about 9 degrees they slide. The **tilt** meter shows the top's angle; the **balance** bar where the tower's weight sits over its footing.
- **Wind** grows with height (with the square root of the height, as pressure) and comes in gusts. The tower sways (one bending mode shaped like the wind's bend, its speed from the tower's stiffness and mass); **dampers** add damping (more the higher they sit), **cores** and **trusses** are three times as stiff and strong.
- Every joint is checked every step: bending against the weight that holds it down plus the mortar's pull, crushing, and shear (friction helps). The worst one past its limit **breaks** (one a step, so a crack runs). What no longer joins the ground comes off as a loose chunk; a chunk that settles on the tower again sets **cracked** (65 % as strong, three times at most). Losing the foundation, or half the tower at once, is **toppled**: the run ends a few seconds later.
- **Damage**: 25 a storey cell lost (twice for a heavy delivery), 5 a joint broken.
- **Situations** every 6-9 pieces (seeded): Gust storm (4 pieces), A lull (3), Crane fault (2), Heavy delivery (a concrete plinth). (The No-build ledge was dropped 12-26: on the narrow levels it left nowhere to build.)
- A run is 40 pieces on every level. **Finish** (☰) stops the crane early; either way the tower then stands 5 s in the wind before it is measured.

## Pieces (data/pieces.json)

| Piece | Cells (4 m x 3.6 m) | Mass a cell | Strength / stiffness | People / jobs / beauty | Note |
|---|---|---|---|---|---|
| Homes | 2 x 1 | 55 t | 1 / 1 | 14 / 0 / 0 | |
| Small homes | 1 x 1 | 55 t | 1 / 1 | 6 / 0 / 0 | |
| Offices | 2 x 1 | 60 t | 1.1 / 1.1 | 0 / 24 / 0 | |
| Shops | 2 x 1 | 50 t | 1 / 1 | 0 / 8 / 1 | |
| Garden floor | 2 x 1 | 45 t | 0.8 / 0.8 | 0 / 0 / 4 | open storey, shrubs |
| Water tank | 1 x 1 | 120 t | 1.4 / 1.2 | 0 / 1 / 0 | serves 6 homes / offices within 2 storeys |
| Power floor | 1 x 1 | 70 t | 1.2 / 1.1 | 0 / 2 / 0 | serves 6; noisy for homes right beside it |
| Steel truss | 3 x 1 | 30 t | 3 / 3 | — | |
| Outrigger | 4 x 1 | 34 t | 3 / 3.2 | — | 16 m: bridges the Twin Ledges gap |
| Tuned mass damper | 1 x 1 | 160 t | 1.5 / 1.2 | — | +0.05 damping, scaled by height |
| Lift core | 1 x 2 | 90 t | 2.5 / 2.6 | 0 / 1 / 0 | Lift access beside it |
| Concrete plinth | 3 x 1 | 150 t | 2.5 / 2.5 | — | the Heavy delivery |
| Corner homes | L (3 cells) | 55 t | 1 / 1 | 20 / 0 / 1 | awkward |
| Sky lobby | T upside down (4 cells) | 50 t | 1.2 / 1.1 | 0 / 18 / 3 | awkward: wide floor on a narrow stem |
| Stepped offices | Z (4 cells) | 58 t | 1.1 / 1.1 | 0 / 30 / 0 | awkward |

## Neighbours and merges

| Upgrade | Who | When | Effect |
|---|---|---|---|
| Garden homes | homes | beside a garden floor | people +50 %, beauty +1 |
| Shops downstairs | homes | beside shops | people +15 %, beauty +1 |
| Lift access | homes, offices | beside a lift core | people / jobs +25 % |
| Busy street | shops | beside offices | jobs +30 % |
| Noisy neighbour | homes | right beside a power floor | people −20 %, beauty −1 |
| Water on tap | homes, offices | a water tank within 2 storeys (it serves 6, nearest first) | +15 % |
| Powered | homes, offices | a power floor within 2 storeys (it serves 6) | +15 % |

| Merge | Pattern | Effect | Joints between them |
|---|---|---|---|
| Apartment block | 3 homes side by side on one storey | people x1.6, beauty +2 | 3x as strong |
| Headquarters | 2 x 2 offices | jobs x1.8, beauty +2 | 3x |
| Shopping arcade | 3 shops side by side | jobs x1.5, beauty +5 | 3x |
| Sky garden | 2 garden floors, one on the other | beauty +6 | 2x |

Neighbours: side by side with a gap of 0.9 m or less (overlapping 1.8 m up and down), or one on the other (0.5 m or less, overlapping 1.5 m across). A merge stays while all its members stand; a merged part wears a cornice and a lit sign.

## Levels (data/levels.json)

| Level | Ground | Foundation | Wind at 10 m | Look |
|---|---|---|---|---|
| Flat Plain | firm earth | 24 m slab | 6.5 m/s | golden hour, a street in front |
| Hillside | an 8 degree slope | two pads half a storey apart | 7.5 m/s from the right | golden hour |
| Soft Riverbank | soft silt that keeps settling under load (an off-centre tower leans) | 24 m slab, the river to the right | 6 m/s | day |
| Twin Ledges | rock with a 12 m gap | two 8 m pads; the first pieces are an outrigger and a truss | 8.5 m/s | golden hour |
| Island Pier | piles in the bay | a 16 m deck on three piles | 8 m/s from the sea | day |
| Old Foundations | earth | four old stumps at different heights, weaker than new concrete | 7 m/s | dusk, lit windows |

Seeds: **Free play** (a random seed, no board), a **typed seed** (letters and numbers, up to 12: the same level and seed give everyone the same pieces, situations and gusts; board `<level>-<seed>`), and the **Daily challenge** (a level and seed from the UTC date, the same for everyone that day; board `daily-YYYYMMDD`).

## Score (js/rules/score.js, weights in levels.json `scoring`)

points = height (m) x 25 + people x 2 + jobs x 2 + beauty x 15 + merged parts x 200 − damage (never below 0). The height is the top of what still stands after the final 5 s in the wind.

## Leaderboards

`shared/rgs-board.js` with the server rule `towercity` in rads-game-server `api/src/boards.js` (commit 48a98da, not deployed): ranked by **Height** (headline), **People**, **Score** or **Least damage**; Everyone / Verified only; Global / This device. The server checks a run is possible against the published data (pieces, height, people / jobs / beauty caps, merges, the exact points, time, a well-formed drop log) and keeps the **drop log** with it (migration 009) for a later replay check. A run played with changed tuning numbers stays on the device.

## Files

| | |
|---|---|
| `js/sim/fmath.js` | exact sine / cosine, seeded generator, noise, bit hash: why the sim is the same everywhere |
| `js/sim/rigid.js` | loose pieces and chunks: a Box2D-Lite port (zlib) with bodies of several boxes |
| `js/sim/frame.js` | the set tower: stiffness method, envelope Cholesky, joint forces |
| `js/sim/sim.js` | a run: crane, drop, set, sway, joints, breaks, ground settling, situations, the result; `replay(opts, log)` |
| `js/sim/queue.js` | the seeded piece queue and situations, the Daily challenge, typed seeds |
| `js/rules/city.js`, `score.js`, `autobuild.js` | neighbours, upgrades, merges; points; the builder that plays the title's tower and the checks |
| `js/render/*` | three.js: sky by height, the level's ground and water, the street, the low town and the city, the crane, pieces, dust, the stress view |
| `js/ui/*`, `js/main.js` | screens, windows, the board client; start-up and the frame loop |
| `tests/sim.test.mjs`, `rules.test.mjs` | 18 node tests (`node --test prototypes/towercity/tests/*.test.mjs`) |
| `tests/look.mjs`, `walk.mjs` | the browser look (desktop + phone, shots in `shots/`), the strict screen walk |
| `tools/bot.mjs`, `tools/level-shots.mjs` | a bot run in node; the level card pictures |

## R0 hand-back (game-standards §12)

- **Play:** http://localhost:8401/prototypes/towercity/
- **Checked:** 18 node tests; the browser look on desktop 1366x800 and phone 390x844 (title, levels, a run built up, looking down and back, the stress view and a part card, menu, Graphics, the result, the board, help: 0 page errors); game-lint clean; every module reached; API board tests 12/12 on a local Postgres.
- **Not checked:** sound by ear; a real controller; a real iPhone; the live API (local only).
- **Still broken:** see the end of docs/PLAN.md "Known".
- **Guessed:** every number in tuning.json and levels.json (wind, joint strengths, friction, swing, crane timer); the 3.6 m storey for every kind (offices' own 3.6-4.2 range, homes a little tall); 40 pieces a run; situations every 6-9 pieces; a toppled run scores what stands; free play has no board; the name Tower City.
- **Not yet played by a person.**
