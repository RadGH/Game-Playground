# Girderfall

**Status:** R4 built 2026-12-25 (not published: the lead publishes; the API part needs its deploy): **online leaderboards** — one board per job (stars, then least money, then first), public names (typed once on the device, checked for rude words, impersonation, the banned list and account names) and a **verified** mark for signed-in players, a Verified only switch, your own row highlighted, **Watch** any run with a replay over a freshly built site ("this job has changed since" when the site changed); runs that can't be sent wait on the device. **Replays now show the whole run** exactly (every recorded frame in order, a piece's last pose never lost, fast through a machine's drive in and a long tail, never cut while things still fall). Bugs #330 (streets flickering through the Skyline slabs) and #329 (crane turning the wrong way) fixed. Earlier: R3 built 2026-12-25 (not published: the lead publishes): the tracked machines **turn on the spot** at their full rate, on the flat and in rubble (the robot turned at 7 degrees a second before), and the chase camera swings round with a turn; **North Stand** is a big raked stand (seven rows of seats on steel frames, a cantilever roof, two floodlight pylons) for the high-reach excavator's shears or cutters; every machine job audited for the right machine (Gate Crasher gets the bulldozer, the Arena loses the robot, Cold Store and Boiler House lose an idle bulldozer); a job is never judged "Still standing" on the bang or while something is still leaning (Wait and watch on that card). R2: the Customs Shed is replaced by the **Customs House** (seven storeys of brick on a steel frame, a 30 m clock tower, a loading dock; the high-reach excavator's shears or cutters + charges), and **every job with a machine can also be won with explosives only** (22 jobs, the Machine Yard included; both ways are tested, star lines fair to both). R1 stage 5 (2026-12-25): The driven machines are ON (bulldozer, high-reach excavator, demolition robot, ball-and-chain crane on tracks, dump truck): pick one and drive it with a chase camera (touch sticks + Work, keys, controller), hire by the second. 45 jobs in seven chapters (First Jobs 10, Docklands 6, Rail Yards 6, Stadium Quarter 6, Power Station 6, Skyline 5, Machine Yard 6 — machines first, explosives as well). Skyscrapers have a curtain wall (mirror glass, mullions that fade with distance, lit crowns) and the city stays lower round them; a sandbox-only site, Skyscraper Yard. Earlier R1 stages: cutters + Line / Whole floor, rendered job cards, the aimed wrecking ball, five chapters, 50-storey towers, quick replays.
**Play:** http://localhost:8401/prototypes/girderfall/ on this PC (LAN http://192.168.1.111:8401/prototypes/girderfall/); live at https://games.radgh.com/girderfall/ once published.
**Next:** deploy the API (migration 007 + `tools/deploy.sh update api`) with this publish; R1 checks on a real iPhone (the machines on touch, the leaderboard); a pile driver and a cherry picker (not built: see Chapters and machines); then R1b in docs/PLAN.md. Checklist `agent/girderfall-checklist.md`.
**Parked:** cloud saves (the shared account is used for the leaderboard only), ropes that wrap round corners (R2), a physical iPhone check (every browser check was Chromium at phone size on this PC), a real controller on the leaderboard (the window is plain buttons the UI Kit pad navigation walks; not pressed by a real pad).

A 3D demolition game with real physics. Owner request, rulings and the round plan: [docs/PLAN.md](docs/PLAN.md); research:
[docs/BRAINSTORM.md](docs/BRAINSTORM.md); tuning history: [docs/feel-log.md](docs/feel-log.md).

## Online leaderboard and replays (R4)

- **Owner 12-25:** "Can we add an online leaderboard with public names and a verified symbol if you were logged in with an
  account, and an option to show only verified. If possible include replays so you can see how it was done. However I
  have noticed sometimes replays don't match what happened".
- **The board** (`js/ui/board.js`, client `shared/rgs-board.js` + `shared/BOARDS.md`, server rgs-api `/api/boards/*`):
  one per job, from the job card, the result card (Board), the Jobs list (trophy) and the menu; a job switcher; Everyone
  / Verified only; rank, name, verified mark, stars, money, date, Watch. Your row is highlighted (shown under the list
  when below the top 50). Signed out: "On this device you are X", Change name, Sign in. A won job sends its run when
  it beats what this device last sent for that job (`girderfall.board.sent`), after the replay; the name is asked the
  first time (`askName`, the server's check). Money is sent in whole dollars rounded up, so the stars stay the same.
  The server checks the score against the published job (budget, star lines).
- **The packed replay** (`js/rules/replaycodec.js`): the recorded frames → a start snapshot, keyframes at 15/12/9/6/4 a
  second (the most that fits 300 KB; slow-motion windows twice as dense), an end snapshot; positions in centimetres as
  varint differences per body, rotations as smallest-three 10-bit parts (differences when the dropped part is the same),
  three streams (ids, positions, rotations); every event in order (a joint's bend only its last per keyframe, through
  a joint table); machines / ropes / charges / cranes when they change; the plan; the level hash (`levelHash`: job
  site, goals, tools, budget); then gzip (CompressionStream). Meridian Tower by cutters: 291 KB at 15/s; Bus Depot by
  the excavator (3,479 frames): 120 KB at 15/s. Too long: the score goes up without it, and the player is told.
- **Watch** (`app.watchRun`): the replay downloaded, checked against the job's hash, the site built fresh by the worker
  (not stepped), the frames played by the same player as a local replay, then a card: Watch again, Leaderboard, Play
  this job.
- **Why replays did not match** (all fixed): (1) the view's `setPoses` froze a piece that the next message did not move
  at its in-between drawn pose instead of the pose it was sent — when two messages arrived before a frame was drawn
  (every replay at 2x, or a busy phone) a piece's resting pose (sent once, as it falls asleep) was lost: pieces hung in
  the air or half turned; (2) the recording stopped at 26 MB of poses, so the rest of a big collapse was never recorded
  and the replay (and the picture after it) ended on that moment; now past 30 MB the messages are merged into one every
  0.1-0.4 s (newest pose per body, every event), nothing dropped; (3) the replay was cut at 22 s of the job while things
  still fell; now it ends after the last moment with bodies moving and runs fast past 22 s (and through a machine's
  drive in) instead; (4) frames are handed out by `replayCursor` (every frame once, in order, the rest at the end).
  The camera still drifts round on its own during a replay (a camera path is not recorded).
- **Tests**: `tests/r4.test.mjs` — the crane from four camera sides; Meridian Tower and Bus Depot recorded step by step:
  the replay at 1x and 2x hands out every frame once, stands exactly where the run stood every 30 frames and at the end,
  is never cut while moving, shows the drive in; the packed replay round trip within half a centimetre and a tenth of a
  degree at every keyframe and at the end, every event kept, under 300 KB; quaternion packing; the level hash; the board
  client (name once, offline queue keeps the better run, flush, a too-long replay dropped not the score).
  `tests/r4-look.mjs` (phone, real touches, a local API): 16 checks, pictures in `shots/r4/`.

## Chapters and machines (R1, R2, R3)

- **Turning (R3, owner 12-25: "the vehicle can't really turn")**: a tracked machine's turn rate builds up at `turnAccel`
  (default: full turn in a third of a second) and is then held against the drag of the ground and rubble with the torque
  of its tracks (`turnPush` = push x half length / turning inertia; a small trim wins back what the drag takes each step).
  Before, the sim only nudged the spin by 5 rad/s2 a step and the drag ate most of it: turn on the spot, measured in node
  (rad/s, asked → before → after): robot 1.7 → 0.12 (0 in light rubble) → 1.70 (1.66 in rubble); bulldozer 0.95 → 0.89
  → 0.95; excavator 0.7 → 0.64 → 0.70; ball crane 0.6 → 0.55 → 0.60. The dump truck (wheels) turns only while rolling.
  The chase camera now follows the heading while the machine turns on the spot too, not only while it drives.
  `tests/r3.test.mjs` checks every tracked machine on the flat and in light rubble.
- **North Stand (R3)** (`stad-stand`, id kept): eight steel frames 4 m apart, each a stepped raker (one segment per row
  of terracing) on a short column and the tall column; seven rows of precast terrace units with blue and white seats
  (they rest on the rakers, not on each other); a cantilever roof of one-piece girders on two rows of 14 m columns,
  purlins and sheeting, its lip 6.5 m out over the front rows; two lattice floodlight pylons with lit lamp heads (their
  own goals). Machine: the high-reach excavator from behind (shears on the lower lengths of the tall columns and the
  pylon legs; the roof folds forward and takes the upper tier, which hangs between the short and the tall column).
  Explosives: 20 cutters on the same columns and legs. The goal: no more than 45 % of the stand still standing.
- **Machine audit (R3)**: every machine job matched to its building (bulldozers push low sheds and rubble; the dump truck
  clears rubble; the robot works small, low, inside jobs; the high-reach excavator takes tall frames; the ball crane
  masonry and heavy walls). Changed: Gate Crasher (dump truck → bulldozer), the Arena (the robot removed; the ball crane
  stays), Cold Store and Boiler House (the bulldozer that stood by unused removed; their tower crane is the machine way,
  and both ways are tested and shown on the card). The table is in `agent/girderfall-checklist.md` (R3).
- **Judging (R3, owner on Floodlight Masts: "Before it even collapsed I got a game over screen")**: the sim's `quiet`
  is never longer than the time since the last blast, cut or blow; leaning, turning or creeping parts count as moving; a
  job is over unwon only after 6 s of quiet and 8 s since the last action; the Still standing card keeps judging for 20 s
  (Job done if the goals are met after all) and offers Wait and watch.

- **Two ways (R2, owner 2026-12-25: "add some equipment so you can still blow them up the regular way")**: every job with a
  machine on site carries charges / cutters / a blast too. `tests/solutions.mjs` has the machine plan (`MACHINE_SOLUTIONS`,
  the tower crane counts on Cold Store and Boiler House) and an explosives-only plan (`BLAST_SOLUTIONS`) for each;
  `tests/jobs.test.mjs` plays both (the explosives plan never drives; two stars either way, three by one of them);
  `tools/tune-pars.mjs` sets the budget from the dearer plan, two stars within reach of both, three from the cheaper. The
  job card adds a line "Two ways to do it: drive the … in, or use the charges in the kit instead".
- **The Customs House** (`dock-shed`, the id kept so saved stars stay): a steel frame of 5 × 2 bays, seven storeys, a stone band at each floor and a cornice, brick
  skin with windows and lit offices, a loading dock along the back, and a 30 m brick clock tower beside it with four lit dials, a stone cap and a spire (its own goal).
  The high-reach excavator suits it (the bulldozer of the old shed could only push a one-storey shed over): shears on the
  six quay-side columns fold it on to the quay, the breaker takes the tower's foot. Explosives: cutters on the two
  front rows, two charges on the tower.
- The Car Park's robot was replaced by the excavator (the robot kept getting pinned by the first deck that dropped);
  the bridges' machine way is the shears through the middle of the span.

- `data/levels.json` is written by `tools/make-levels.mjs` (chapter 1 kept as it was; chapters 2-6 as code), then
  `tools/tune-pars.mjs` sets budgets and star lines from what the test plans spend (never more than the kit costs), then
  `tools/render-cards.mjs --only <ids>` renders the card pictures (heavy-job lock).
- **The machines** (`js/rules/vehicles.js` data, `js/sim/sim.js` addVehicle / tickVehicles / strike, `js/render/vehicles.js`
  models): each is one heavy Jolt body steered by its speed, its push limited (a wall it cannot move stops it); the
  excavator and robot carry a head the physics moves (breaker: breaks masonry and bends steel; shears: cut steel and wood),
  the ball crane a ball on a rope (the aimed swing), the truck a bed (Load takes the rubble in front of it). Hire per
  second worked. `VEHICLES_ON` is the switch (on since stage 5): with it off, make-levels writes each job's `plain`
  version and leaves out `machinesOnly` jobs. Machine plans: `tests/solutions.mjs` `MACHINE_SOLUTIONS`.
- **Machine models**: shapes made in code and merged per material (about 10-15 draws a machine): extruded side profiles
  (dozer hood and curved blade, counterweights, shear jaws), rounded boxes, tubes, a welded lattice boom; own fleet paint
  (chips, scratches, streaks) with mud rising from the ground in the vertex colour; a decal with the fleet number; track
  shoes that run round the loop (each side at its own speed when it turns); hydraulic rams that follow the boom; tyres
  with tread; lamps, a beacon, a pool of lamplight while it works (not on Low), exhaust that turns black under load, dust.
  The chase camera sits behind and to the left (three-quarter view) and stands further back on an upright phone.
- **Not built**: a pile driver and a cherry picker (the brief said if time allows; left off rather than shipped half-done).
- **Machine Yard** (`mach-*`): six machine jobs (since R2 with explosives as well) — Timber Row (bulldozer), Bus Depot (excavator), Loading Deck
  (robot), Brick Mill (ball crane), Gate Crasher (bulldozer since R3, keep the office), The Whole Fleet (three machines). It is
  the seventh chapter, after Skyline, so no chapter that was open before closes.
- **Skyscraper glass** (`view.js` curtainMesh): tower panes (`curtain: true` from blueprint `tower`) draw with their own
  shader — mirror glass, mullions and transoms drawn per pixel that fade to their average once thinner than a pixel and
  out past ~70-260 m, see-through near and nearly solid far, an opaque spandrel at each floor, a few panes lit at dusk;
  a crown (parapet, corner fins, plant room, a band of light) on towers of 16 storeys or more (`crown: false` to skip).
  Round a tall site the backdrop city is capped at 30-90 % of the tallest tower.
- **Sandbox-only sites**: `book.sandbox` in levels.json (make-levels `SANDBOX`), listed first in the sandbox's site list.
- **High-rises** (`tower` module): the lowest storeys are real parts; above them the tower is rigid segments of four
  storeys that burst into their plates, columns and core when hit hard or blasted, so a 50-storey tower simulates about
  as cheaply as a small one. Sim step in node over each whole test plan: Skyline median 0.9-2.5 ms, 95th percentile
  4.7-6.9 ms, worst 16 ms; the live 12-storey Meridian is 7.4 / 9.3 / 12.7 ms.
- **Replay pacing** (`js/rules/replay.js`): starts 0.7 s before the first break, real speed, 0.35x for about a second round
  the first blast / cut / dropped load and the first hard crash after it, ends 3.5 s after the last big moment, at most
  22 s of the job. 1x / 2x button, Skip, a tap on the view skips (the bar says so on a phone).

## What is in it

- **Buildings from data** (`data/levels.json`): modules (frame, house, stack, loose parts) expand to box parts of steel,
  concrete, brick or wood, plus glass panes and office dressing. Parts that touch are joined; a joint holds what the weaker
  of its two materials holds, by its size (`data/materials.json`).
- **Steel bends**: a steel joint past its yield stops holding its angle and resists with a fixed torque, weakening as it
  bends and tearing at a limit. The girders (H-sections) are drawn curved at the bent joint, and dented where they are hit.
- **Glass shatters**: a pane cracks from where it was hit, in spokes and rings, into shards that tumble, glint and lie on
  the ground. Panes break when their frame racks or jolts, when a blast wave reaches them (window by window, outward), or
  when debris flies through.
- **Concrete, brick and wood** break into chunks when hit hard enough (up to eight a part, chunks break again), with dust
  that rolls and lingers, rubble and splinters.
- **Tools**: Charge, Cutter charge (slices steel), Big blast, Rope and winch (tie anything to anything or to the ground;
  pull in, let out, cut), and the crane with an eight-tonne ball (swing, raise, lower, drop). A fuse per charge.
- **Ten jobs**: Old Cottage (guided), Brickworks Chimney, Glass Office, Wrecking Yard (crane), Three Stacks (one charge,
  three chimneys), The Pair (fell one tower across the other), Good Neighbour (the house must stay), The Swing (cut the
  tie: nine tonnes of steel swing through a kiln), Mill and Stack (drop the chimney on the mill, not on the showroom),
  Meridian Tower (twelve storeys between two buildings that stay). One to three stars by money spent.
- **Sandbox**: any site, every tool, nothing to pay, nothing judged.
- **The picture**: physically based materials with colour, normal and roughness maps painted in code; a real sky with a low
  sun, soft shadows; reflections in the glass and lit offices behind it whose lights flicker and die as the building
  fails; a city on a street grid fading into haze; fire, lit smoke, sparks, scorch marks and dust stains; ambient
  occlusion, bloom and a film grade on Medium / High; camera shake; a slow-motion replay with the camera drifting round.
- **Sound**: all made with Web Audio (`js/audio/engine.js`): blasts that arrive late and dull from far away, glass, steel
  groaning and clanging, crumbling brick, cracking wood, ropes, the winch motor, the site horn, a rumble that follows how
  much is moving.

## How it is built

| Folder | What |
|---|---|
| `js/rules/` | Pure rules, tested in node: `blueprint.js` (modules → parts, joints, panes; joint strength / load / fate), `fracture.js` (how a part breaks up, the cutter's cut), `goals.js` (goals, stars, the kit: counts and money) |
| `js/sim/` | `sim.js`: the physics of one site on Jolt (no DOM: runs in the worker and in node). `worker.js`: the worker around it |
| `js/simlink.js` | The page's side of the worker: load a site, ask for more time, send commands. `?main=1` runs the same sim on the page |
| `js/render/` | `view.js` (scene, instanced parts, glass, interiors, camera, picking, post chain, quality), `fx.js` (smoke, fire, sparks, rubble, shards, decals), `props.js` (city, site, crane, charges, ropes, goal lines, the metre-mapped / bending material), `textures.js` (every texture) |
| `js/audio/engine.js` | Every sound |
| `js/ui/` | `screens.js` (title, jobs, HUD, job card, result), `menu.js` (☰, Settings, How to play, sandbox sites), `icons.js` |
| `js/input.js`, `js/main.js`, `js/save.js` | Touch / mouse / keys / controller; the game around the physics; the save |
| `data/` | `levels.json` (jobs), `materials.json`, `tools.json`, `tuning.json`, `changelog.json` |

The page never simulates: the worker steps Jolt at 60 steps a second (three at most per answer, so a slow device runs the
world slower, never the picture) and sends the poses of what moved plus what happened (spawn, remove, shatter, bend, boom…).
The view is driven only by those messages, so the replay is the same messages again.

Things worth knowing before changing the physics (each cost an hour):
- A locked six-axis joint reports its force in **world axes, as applied to body 2**. Pull is minus the part along the
  joint's facing; pushing is free.
- A joint does **not wake** a sleeping body: a building is woken whole when first touched (`touch()`).
- About 8 microseconds a joint a step when awake: keep joints few (a slab hangs on two beams; skin walls stand on the floor).
- Wide steel frames crumple in place; only slender towers topple like trees. Jobs 6 and 7 use slender towers on purpose.
- A goal line must be well above the rubble: for a low building use `wreck` (share of parts still standing), not `below`.

## Tests

- `node --test prototypes/girderfall/tests/*.test.mjs` — 148 checks since R4 (tests/r4.test.mjs: the crane turns the screen's way, replays match the run, the packed replay, the board client; r3: judging waits for a fall, every tracked machine turns on the spot), about 8 min (every machine job is played both ways): `rules.test.mjs` (blueprints, joint maths,
  breaking up, goals / stars / kit, the save, the job data), `sim.test.mjs` (real Jolt: pushing never breaks a joint and
  hanging does; steel bends and stays bent, concrete snaps; a charge on brick and on steel; fuses; the cutter; glass; rope,
  winch and cut; the crane; the same plan gives the same collapse; knobs are read), `jobs.test.mjs` (every job stands when
  left alone with every part awake, idling never wins, a player's plan from `tests/solutions.mjs` finishes it, felling
  the tower on the house loses).
- `node prototypes/girderfall/tests/r0-look.mjs [--phone | --desktop] [--only flow,windows,rope,crane,shots,frames]` — a real
  browser: the first job by real touches (and by keys and a mocked controller on the desktop), every window, a rope tied,
  winched and cut, the crane, pictures of the big collapses, frame times. Pictures + `report.json` in `shots/r0/`.
- `node prototypes/girderfall/tests/r4-look.mjs [--api http://localhost:8609/api]` — R4 at phone size against a LOCAL rgs-api (start it from `rads-game-server/api` with a Postgres, `RGS_PLAYGROUND_DIR` = this repo; see shared/BOARDS.md): Bus Depot won by touches, the name asked (a rude one refused), the run on the board, the replay again at 2x ends where the run ended, the board window (your row, verified marks, Verified only, Job changed since), Watch and its card, the Jobs list trophy. `tests/r4-zfight.mjs`: steep phone shots of the big sites (#330). Pictures + `report.json` in `shots/r4/`.
- `node prototypes/girderfall/tests/r3-look.mjs` — R3 at phone size by real touches: North Stand's card, the excavator picked, turned on the spot both ways with the left stick (rate, on the spot, the camera swinging round), driven round the back, the shears on a tall column. Pictures + `report.json` in `shots/r3/`.
- `node prototypes/girderfall/tests/r2-look.mjs` — R2 at phone size: the Customs House card (says both ways) and site, Bus
  Depot won by real touches with charges only (no machine driven). Pictures + `report.json` in `shots/r2/`.
- `node prototypes/girderfall/tests/peek.mjs --job pair --do "<js>" --shots 3` — a quick look at anything.
- `node tools/walk-screens.mjs girderfall --strict` — every screen in `tests/walk.mjs`.

## Round 0 hand-back (2026-12-24)

- **Play:** http://localhost:8401/prototypes/girderfall/ (dev). Not on stable or live yet: the lead publishes.
- **Checked:** node tests 48 of 48 (rules 14, physics 11, jobs 23: every job stands idle with every part awake, and a
  player's plan wins it); game-lint clean; every module connected (17); the browser check on a phone (390 x 844, real
  touches) and a desktop (1280 x 800: mouse, keys, a mocked controller): every check passed, zero console errors, no
  browser popups, no sideways scroll, every HUD button on screen; the strict screen walk (21 screens, both sizes).
- **Frame times** (Chromium on this PC with the RTX 3080 Ti, so the drawing is flattered; the 60 a second cap is on):
  - phone size, Medium: at rest and through the collapse of the 12-storey tower (513 parts, 885 joints, 96 panes) the
    median frame is 16.7 ms, 95% 16.8 ms, none over 34 ms; the physics takes about 8.6 ms a step in its worker.
  - desktop size, High (ambient occlusion on): the same: median 16.7 ms, 95% 16.8 ms; physics 8 ms a step.
  - with Chrome's processor slowed 4x the picture still holds 16.7 ms (one frame of 478 over 34 ms) — but that slowing
    does not reach the worker. With the physics moved to the page (`?main=1`) under the same slowing, one physics step
    of that collapse takes about 108 ms: on a processor that slow the picture would stay smooth while the world runs
    at roughly a sixth of real speed during the biggest collapse (smaller jobs are far lighter: the cottage is 0.2 ms
    a step). This is the main thing to watch on cheap phones (R1).
- **Not checked:** how it sounds (the sounds were counted, not heard); how it feels in the hand; a real iPhone (Safari);
  a real controller (a mocked one pressed the buttons).
- **Guessed:** the list in `docs/PLAN.md` §0.
- **Not yet played by a person.**
