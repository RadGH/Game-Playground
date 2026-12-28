# Tower City

**Status:** R1 built 2026-12-26 (not published: the lead publishes; the leaderboard needs the R1 `towercity` rule, rads-game-server dae7e15, deployed with it). R1 from the owner's first play ("levels are too narrow … the crane arm goes far to the side, then the next part can't go as far … wider towers that can build up taller"): every level about twice as wide plus a new 64 m City Block, a crane trolley the player drives over the whole plot (the hook still swings), wind sheltering so wide towers stand, 60 pieces a run (80 on City Block), height 40 points a metre, fresh `r1-` leaderboards. A skyscraper city built from pieces swinging on a crane hook: drive the trolley (drag sideways, the arrows, A / D, the left stick), drop with a tap, Space or A; wind grows with height and comes in gusts, the tower sways, a sloped top lets fresh pieces slide, overloaded joints break and a tower can tip over. Inside it a city: 15 piece kinds, 7 neighbour upgrades, 4 merges (Apartment block, Headquarters, Shopping arcade, Sky garden). A stress view with a part card, seven levels, a Daily challenge and shared seeds, a result card with the points breakdown, leaderboards by height / people / score / least damage. Physics is 2D and exact: the same seed and drop log give the same tower on every device (tested twice and in a worker).
**Play:** http://localhost:8401/prototypes/towercity/ on this PC (LAN http://192.168.1.111:8401/prototypes/towercity/); live at https://games.radgh.com/towercity/ once published.
**Next:** deploy rgs-api (R1 rule; migration 009 if not yet) and publish; a person plays R1 (is the swing after a trolley stop fun or fiddly? are 60 pieces too long a run?); a real-phone frame check with a 50-piece tower (emulated: see R1 below); a person plays it (difficulty is a guess: see "Guessed" below); a check of a board run by replaying its drop log on the server (the log is stored for that); a real iPhone look.
**Parked:** cloud saves (the shared account is used for the leaderboard only); replaying other players' runs (the drop logs make it possible later); a controller test with a real pad (the pad code is wired, tested only with the keyboard and touch).

## Leaderboard Kit (2026-12-28, helper B of Dig and Haul R1)

The board screen, joining and Settings come from `leaderboardkit/` now (owner 12-28: "an out of the way popup asks if you want to enroll in leaderboard with an accept button to opt in"). Nothing is sent until the player joins (the corner prompt after a finished run, Join on the board, or Settings); runs wait on the device and go up on joining. Players who were on the boards before (a finished board run on this device and a name or an account) count as joined. `js/ui/board.js` is now the game's part of the kit's screen (switcher, measures, columns, This device; `wasOnBoard` for players from before); Settings has the kit's part (`[data-lbset]`). Fonts are served from `shared/fonts/barlow.css` instead of Google Fonts. Needs rads-game-server `POST /api/boards/forget` (3c9fea4) deployed for Remove my scores. Checked: `node leaderboardkit/tests/games-look.mjs --only towercity` (desktop + phone, 9 checks each).

A game from the owner's request of 2026-12-26 (word for word in `agent/towercity-checklist.md` and [docs/PLAN.md](docs/PLAN.md)).

## How it plays

- **You drive the crane's trolley** along the jib (drag sideways on the picture and it follows your finger; or hold the arrows at the sides, A / D, Left / Right, the left stick or the d-pad). It reaches the whole plot for every piece and stays where you left it for the next one. Top speed 6 m/s, it speeds up and stops at 6 m/s². The hook hangs under it like a pendulum and keeps swinging at the level's own width (3-3.4 m each way); a quick start or stop swings it harder, the wind leans it, and it settles back within a few swings. A faint plumb line marks the middle of the swing. (R0 had no steering: the hook was a slow 2.5 m sweep plus the swing, and the sweep carried from one piece to the next, so a piece that arrived while the sweep was on the right could not reach the left: the owner's "the next part can't go as far".)
- The piece on the hook falls straight down when you let go, keeping a tenth of the swing's sideways speed: let go at the end of a swing for a precise drop, mid-swing and it drifts. The crane lets go by itself after 15 s (a countdown ring shows for the last 5).
- A piece that lands and stays still for 0.45 s **sets**: it joins every piece it touches (and a side neighbour across a gap of up to 0.8 m, filled with mortar, a little weaker the wider the gap). It needs 0.6 m of joint to set; on bare ground or on loose debris it never sets and is lost after 2.5 s.
- Fresh pieces are slippery (friction 0.16): on a top tilted past about 9 degrees they slide. The **tilt** meter shows the top's angle; the **balance** bar where the tower's weight sits over its footing.
- **Wind** grows with height (with the square root of the height, as pressure) and comes in gusts. The tower sways (one bending mode shaped like the wind's bend, its speed from the tower's stiffness and mass); **dampers** add damping (more the higher they sit), **cores** and **trusses** are three times as stiff and strong. **Width pays** (R1): a piece standing right behind another on the same storey (a gap of 1.2 m or less, overlapping up and down) is in its lee and catches a quarter of the wind, so a storey three pieces wide catches 1.5 pieces' worth, not 3, while its mass and stiffness keep growing.
- Every joint is checked every step: bending against the weight that holds it down plus the mortar's pull, crushing, and shear (friction helps). The worst one past its limit **breaks** (one a step, so a crack runs). What no longer joins the ground comes off as a loose chunk; a chunk that settles on the tower again sets **cracked** (65 % as strong, three times at most). Losing the foundation, or half the tower at once, is **toppled**: the run ends a few seconds later.
- **Damage**: 25 a storey cell lost (twice for a heavy delivery), 5 a joint broken.
- **Situations** every 6-9 pieces (seeded): Gust storm (4 pieces), A lull (3), Crane fault (2), Heavy delivery (a concrete plinth). (The No-build ledge was dropped 12-26: on the narrow levels it left nowhere to build.)
- A run is 60 pieces (80 on City Block). **Finish** (☰) stops the crane early; either way the tower then stands 5 s in the wind before it is measured.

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
| Outrigger | 5 x 1 | 34 t | 3 / 3.2 | — | a 20 m girder: bridges the Twin Ledges gap |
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
| Flat Plain | firm earth | 48 m slab | 6.5 m/s | golden hour, a street in front |
| Hillside | an 8 degree slope | 42 m in three 14 m pads, each half a storey above the last | 7.5 m/s from the right | golden hour |
| Soft Riverbank | soft silt that keeps settling under load (an off-centre tower leans) | 40 m slab, the river to the right | 6 m/s | day |
| Twin Ledges | rock with a 16 m gap | two 16 m pads; the first pieces are two 20 m outriggers and a truss | 8.5 m/s | golden hour |
| Island Pier | piles in the bay | a 40 m deck on five piles | 8 m/s from the sea | day |
| Old Foundations | earth over old deep footings (a stump's joint to the ground holds 700 kN a metre pulling) | six old stumps over 48 m at different heights (0.9-3.2 m), half a metre apart so they join each other with mortar; weaker than new concrete | 7 m/s | dusk, lit windows |
| City Block (R1) | firm earth | 64 m slab, 80 pieces, more homes / shops / gardens in the queue | 7 m/s, stronger gusts | day, a street in front |

The crane's reach (`crane.reach`) is the plot plus 2 m each side; the jib is drawn to cover it.

Seeds: **Free play** (a random seed, no board), a **typed seed** (letters and numbers, up to 12: the same level and seed give everyone the same pieces, situations and gusts; board `r1-<level>-<seed>`), and the **Daily challenge** (a level and seed from the UTC date, the same for everyone that day; board `r1-daily-YYYYMMDD`).

## Score (js/rules/score.js, weights in levels.json `scoring`)

points = height (m) x 40 (R1; R0 was 25: wide towers hold far more people and jobs, and height should still lead) + people x 2 + jobs x 2 + beauty x 15 + merged parts x 200 − damage (never below 0). The height is the top of what still stands after the final 5 s in the wind.

## Leaderboards

`shared/rgs-board.js` with the server rule `towercity` in rads-game-server `api/src/boards.js` (R0 48a98da; R1 dae7e15: boards `r1-…`, R0 ids refused, drop log codes d / t / f + l / r / s for the trolley; not deployed): ranked by **Height** (headline), **People**, **Score** or **Least damage**; Everyone / Verified only; Global / This device. The server checks a run is possible against the published data (pieces, height, people / jobs / beauty caps, merges, the exact points, time, a well-formed drop log) and keeps the **drop log** with it (migration 009) for a later replay check. A run played with changed tuning numbers stays on the device.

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
| `tests/sim.test.mjs`, `rules.test.mjs` | 21 node tests (`node --test prototypes/towercity/tests/*.test.mjs`) |
| `tests/look.mjs`, `walk.mjs` | the browser look (desktop + phone, shots in `shots/`), the strict screen walk |
| `tools/bot.mjs`, `tools/bot-batch.mjs`, `tools/level-shots.mjs`, `tools/frame-check.mjs` | a bot run in node; the builder on many seeds of every level (topples, height, width); the level card pictures; frame time with a big tower, phone-sized, CPU slowed 4x |

## R1 hand-back (2026-12-26)

- **Plots** (foundation width): plain 24 → 48 m, hill 24 → 42 m, riverbank 24 → 40 m, ledges 2 × 8 m over 12 m → 2 × 16 m over 16 m, pier 16 → 40 m, ruins 28 → 48 m, City Block 64 m (new). Pieces a run 40 → 60 (City Block 80).
- **Builder** (`node tools/bot-batch.mjs --seeds=8`, toppled of 8 / average height standing at the end):

  | Level | skill 0.6 | skill 0.9 |
  |---|---|---|
  | Flat Plain | 0 / 54.9 m (R0: 4 of 8 toppled) | 0 / 56.2 m |
  | Hillside | 1 / 54.6 m | 0 / 54.8 m |
  | Soft Riverbank | 0 / 49.0 m | 0 / 59.7 m |
  | Twin Ledges | 0 / 61.4 m | 0 / 62.5 m |
  | Island Pier | 1 / 45.4 m (R0: 8 of 8 toppled) | 0 / 58.7 m |
  | Old Foundations | 2 / 43.4 m | 2 / 53.1 m |
  | City Block | 3 / 46.8 m | 3 / 51.3 m |

  Width is what saves it: on the plain at skill 0.6 a builder keeping to 16 m toppled 6 of 6, to 28 m 3 of 6, to 40 m 0 of 6 (53.6 m average). The builder now steers the trolley like a player, keeps to a 40 m band, fills a storey before the next, avoids hollows under it, gaps no piece can fill and loose debris.
- **Frame time** (`tools/frame-check.mjs`: phone-sized, Chrome CPU slowed 4×, desktop GPU, City Block with 53 pieces standing, 43 m wide, 55 m tall): median 16.7 ms (the 60 Hz cap) on High / Medium / Low, 90th percentile 33 ms; about 650 draw calls. Browser look (no slowdown, ~22 pieces): 16.7 ms median, ~530-540 draws. Not measured: a real phone.
- **Checked:** 21 node tests (new: the trolley reaches both ends for every piece and the swing settles; wind shelter; width pays); game-lint clean; browser look desktop + phone (`tests/look.mjs`, shots/r1: keys / drag / held arrow drive the trolley, 7 level cards, a 43-44 m wide tower, result, board, help; 0 page errors). The server rule checked against three real bot runs (plain, City Block, ledges: accepted; R0 ids refused); the API's database tests were not run (no Postgres on this PC).
- **Not changed:** the storey stays 3.6 m (every facade texture is painted to it; 16.2 allows 3.6 for offices, homes are a little tall); the draw calls per piece (instancing per kind is the next step if a real phone is slow with 50+ pieces).
- **Guessed:** trolley 6 m/s and 6 m/s², the swing coming back to normal (0.2), the shelter share (a quarter), 60 / 80 pieces, height 40 points a metre.

## R0 hand-back (game-standards §12)

- **Play:** http://localhost:8401/prototypes/towercity/
- **Checked:** 18 node tests; the browser look on desktop 1366x800 and phone 390x844 (title, levels, a run built up, looking down and back, the stress view and a part card, menu, Graphics, the result, the board, help: 0 page errors); game-lint clean; every module reached; API board tests 12/12 on a local Postgres.
- **Not checked:** sound by ear; a real controller; a real iPhone; the live API (local only).
- **Still broken:** see the end of docs/PLAN.md "Known".
- **Guessed:** every number in tuning.json and levels.json (wind, joint strengths, friction, swing, crane timer); the 3.6 m storey for every kind (offices' own 3.6-4.2 range, homes a little tall); 40 pieces a run; situations every 6-9 pieces; a toppled run scores what stands; free play has no board; the name Tower City.
- **Not yet played by a person.**
