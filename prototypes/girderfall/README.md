# Girderfall

**Status:** R10 (2026-12-30, owner: a floating headframe, flailing wheels, sound lost after switching apps): see "R10" below. R9 (owner: Hull on the Slip had loose bars and was "too rigid and plain"): see "R9" below. R8 (less smoke, smaller crane bar on phones): see "R8" below. R7 built 2026-12-30 (owner: crash sounds, vehicle button, wrecking balls, glass first job, more content, speed): see "R7" below. R6 fixes built 2026-12-26 (owner #332, #333; not published): labels over every goal building in the job's words, outlines that meet at shared walls, the site edge painted on the ground, a one-line goal strip on phones (tap for the list), and bug report pictures that show the game (they were black). R5 built 2026-12-25 (not published: the lead publishes; the API part needs migration 008 deployed with it): **Act 2, "New Ground"** — 36 new jobs in six chapters (Old Town, Shipyard, Flyovers, Quarry and Mine, Downtown, Night Strip), 12 of them puzzles or challenges, each chapter ending in a finale and the last in a five-building strip at night; the Jobs list has an Act 1 / Act 2 switch (Act 2 opens after 10 Act 1 jobs). **Points and time** on every won job (stars, money left, speed against a par time, clean-up bonuses), a new leaderboard ranked by Score / Money / Time with This device and act totals, no board replays. **Camera views** for every machine and the tower crane (along the arm or jib, on the tool, cab, from above). A compact **job card** with Back and See details. **Graphics** settings (a preset and one switch per costly feature, a frame time readout). High-rise glass now breaks in a **wave**, and floor plates **break up** when a tower lands. Before: R4 (online leaderboards, replays that match), R3 (machines turn on the spot, North Stand), R2 (Customs House, explosives on every machine job), R1 (machines, chapters, skyscrapers).
**Play:** http://localhost:8401/prototypes/girderfall/ on this PC (LAN http://192.168.1.111:8401/prototypes/girderfall/); live at https://games.radgh.com/girderfall/ once published.
**Next:** deploy rgs-api migration 008 with this publish (`tools/deploy.sh update api`; the old board rows are converted, replays dropped); a real iPhone look at Act 2 and the Graphics switches; a new machine (a winch tractor that pulls walls and stacks over the way you want: Old Town and the Quarry suit it — see R5 below for why it is not in this round); the pile driver and cherry picker are still not built; then R1b in docs/PLAN.md. Checklist `agent/girderfall-checklist.md`.
**Parked:** cloud saves (the shared account is used for the leaderboard only), ropes that wrap round corners (R2), a physical iPhone check (every browser check was Chromium at phone size on this PC), a real controller on the leaderboard (the window is plain buttons the UI Kit pad navigation walks; not pressed by a real pad).

## R10: nothing floats (2026-12-30)

- **The floating headframe:** a long slanted part was anchored to the ground under its MIDDLE, so a cut near the foot left the top half bolted to the ground through the air (`blueprint.js footOf`: now at its low end; the Goliath cranes had it too). It was also joined to every storey of the tower by its upright bounding box: no joint is made across a real gap over 1.1 m now (`gap`, moved from tools/check-gaps.mjs).
- **Cut halves keep their share of a `light` part's mass** (they became solid steel).
- **Wheels:** rim pieces are thicker, full weight and have room between them; thin light ones in a closed ring pushed each other to the engine's top spin.
- **Sound after switching apps:** `shared/audio-wake.js` (`keepAudioAwake`): resume inside a finished tap (iOS refuses pointerdown), and build a new context when the old one is dead or its clock stands still (`audio.revive`, same recordings). Checked with an imitation of iOS, not on a real iPhone.
- Tests: `tests/r7.test.mjs` (no ties through the air; the headframe falls in any order), `tests/audio-wake.test.mjs`.

## R9: a ship to wreck (2026-12-30)

- **The ship** (`tools/act2.mjs ship()`, jobs `ship-hull` and `ship-launch`; ids kept for saves and boards): plating, bow, transom, wood deck, glass wheelhouse, funnel, containers, on four keel blocks (tag `crib`) with timber shores. Three or four charges on the block tops drop her; so do four cannon shots.
- **`rusty: 0.08` on a building** (`sim.js checkRust`): holds while it stands; once a quarter of it falls faster than 2 m/s its joints keep that share of their strength. Weak joints from the start could not carry the ship at rest; strong ones let her land in one piece.
- **`paint: [r, g, b]` on a part** (rings: `paint`, `paintTop`): one extra instanced group in `view.js`; a look only.
- **Shores must not be fixed to the ground:** a joint to the ground, or a steep one-piece shore, held the whole ship up. They are spliced in the middle.
- **Loose bars:** joints are found from upright boxes, so a bar turned the wrong way still got its joints. `tools/check-gaps.mjs` measures the real gap; a test in `tests/r7.test.mjs` runs it on every job.
- **Budgets kept** ($8,000 and $13,900) so old board scores stay comparable; only the star prices and par times moved.

## R8: a clear view (2026-12-30)

- **Smoke** (`js/render/fx.js`): dust lives 1.4-3.2 s (was 4-8), explosion smoke about half as long; past `CLEAR` puffs each one thins; puffs near the eye fade (`NEAR`); the cannon's puff is four small wisps. Dust clouds Off draws none (it drew one a hit). `tests/smoke-look.mjs` measures how much of the debris shows through: brick stack at 6 s 0.07 -> 0.89, cannon at 2 s 0.23 -> 0.99.
- **Crane bar on phones** (`.gf-ctx.ball`): two rows, 101 px high (about 240 before), for the tower crane and the ball crane. The tower crane's button scales like the vehicles'.

## R7: crash, glass, balls, cannon (2026-12-30)

- **Sounds:** real CC0 recordings in `audio/` (freesound.org, credits in shared/credits.json), played by `js/audio/engine.js` (`CLIPS`, `audio.slam` for masonry landing, `audio.tickPour` for the roar of rubble still falling). They load after the first tap; the made sounds stand in until then. `tools/measure-audio.mjs` prints each one in numbers.
- **Balls:** `sim.js smash()` breaks what a fast ball is about to reach and takes the price out of its energy, so it goes through (tuning `smashSpeed`, `smashCost`, `smashSteel`, `ballFall`). Tap a target, tap again to send it; the ball crane drives itself there (`goTo`). A pull-back through the crane's own mast turns aside (`rules/crane.js`).
- **Cannon:** tool `cannon` (`sim.js fire()`, key 5): a 1.5 t ball at 45 m/s from where the player looks, gone after 7 s.
- **Jobs:** chapter 1 starts on Glass Tower (new order; `after` keeps open what old saves had open), Glass Dominoes, and the bonus chapter Glass Quarter (`bonus: true`: opens after two jobs, never holds up the next chapter). All in `tools/make-levels.mjs`.
- **Speed:** only the changed slots of each instanced mesh go to the graphics card, shadows are redrawn only when something moves (`view.js flushSlots`): 1,275 -> 334 KB a frame while Meridian falls, 399 -> 279 draws on The Whole Fleet at rest.
- **Tools:** `tests/run-jobs.mjs` (every job test, several at once), `tools/tune.mjs` (pars and times, several at once), `tools/bench-ball.mjs`, `tools/bench-step.mjs`, `tools/bench-draw.mjs`, `tests/r7.test.mjs`, `tests/r7-look.mjs`.

## Leaderboard Kit (2026-12-28, helper B of Dig and Haul R1)

The board screen, joining and Settings come from `leaderboardkit/` now (owner 12-28: "an out of the way popup asks if you want to enroll in leaderboard with an accept button to opt in"). Nothing is sent until the player joins (the corner prompt after a finished run, Join on the board, or Settings); runs wait on the device and go up on joining. Players who were on the boards before (a finished job on this device and a name or an account) count as joined. `js/ui/board.js` is now the game's part of the kit's screen (switcher, measures, columns, This device; `wasOnBoard` for players from before); Settings has the kit's part (`[data-lbset]`). Fonts are served from `shared/fonts/barlow.css` instead of Google Fonts. Needs rads-game-server `POST /api/boards/forget` (3c9fea4) deployed for Remove my scores. Checked: `node leaderboardkit/tests/games-look.mjs --only girderfall` (desktop + phone, 9 checks each).

A 3D demolition game with real physics. Owner request, rulings and the round plan: [docs/PLAN.md](docs/PLAN.md); research:
[docs/BRAINSTORM.md](docs/BRAINSTORM.md); tuning history: [docs/feel-log.md](docs/feel-log.md).

## R6: owner bug reports #332, #333 (2026-12-26)

- **#332 Party Wall:** "not clear which building is the middle building or where boundaries are". Every goal building has a
  floating label in the job's words (`js/ui/screens.js S.tags`): "Middle house · bring down", "West house · keep safe"; amber
  goes, green stays; name only on jobs with many targets and no keep-safe (Market Square). Labels never overlap (a later
  one steps up, with a stem to its building), stay under the top bar, never take a tap, go quiet after the first bang /
  once something falls / with the camera close, and a target that is down loses its label. Frames
  (`render/props.js keepFrame / goalFrame`) got corner posts and a top rim; a side that touches another building is drawn
  just inside the shared wall (`view.js sideMargins`), so neighbours' frames meet there. The site edge
  (`props.js siteEdge`): yellow and black tape just inside the kerb and SITE EDGE painted beside it, turned to read from
  the camera. Audit: the 25 jobs (Act 1 + 2) whose briefs say middle / first / last / either side / between / beside /
  next door / west / east name only goal buildings, so the labels (from the buildings' own names) match the words. No
  level data changed.
- **R6b (lead review):** with more than 3 goal buildings only the next target and the keep-safe ones float a label (at most
  3); the open goal list shows them all; a row in the list (or a tap on the building) lights that building for 5 s; labels
  keep off the machine and side buttons.
- **#333 Market Square:** "so many objectives they cover the screen". On a phone (narrower than 700 px or shorter than
  560 px) a job with 3+ goals shows one line, "0 of 8 down › Church's tower" (+ shield and how many to keep), and the
  full list opens under the bar on a tap.
- **Black report pictures:** the WebGL canvas was read after the browser had cleared it. Girderfall's reporter now
  captures with `view.shot()` (render a frame and copy it at once, ≤ 1100 px JPEG); the UI Kit's report
  (`uikit/js/report.js`) takes a `capture`, skips a canvas that reads blank and tries the next frames.
- Checks: `tests/r6-look.mjs` (402×538, 390×844, 844×390, desktop, WebKit iPhone 13; pictures in `shots/r6/`).

## Act 2 and the R5 owner round (2026-12-25)

- **Owner 12-25:** "Generate more levels for Girderfall. Consider the current content Act 1 and implement an act 2". The 45
  jobs before are **Act 1, "The City"** (ids, saves and boards unchanged); **Act 2, "New Ground"** opens after 10 Act 1
  jobs (`save.js ACT_OPENS`). The Jobs list has an Act 1 / Act 2 switch at the top (sticky, phone first) and each act's
  banner; chapters are numbered within their act. Data: `tools/act2.mjs` (chapters, buildings, jobs; merged by
  `tools/make-levels.mjs`), plans `tests/solutions-act2.mjs`, quick checks `tools/check-act2.mjs` (stands idle, nothing
  overlaps) and `tools/try-act2.mjs` (plays every plan).
- **The chapters** (36 jobs; *puzzle* = a challenge: a neighbour to keep, a way to fall, a tight kit):

  | Chapter | Jobs (finale last) | New kinds of building | Machines |
  |---|---|---|---|
  | Old Town | Row Houses, Spire and Nave, Market Hall, *Party Wall*, *The Town Gate*, Market Square | brick terraces with chimneys and doors, a church with a stone spire, an oak market hall, a gate with a room over the road | ball crane, excavator (shears for oak), robot |
  | Shipyard | Slipway Shed, *Goliath*, Hull on the Slip, Plate Store, *Into the Dock*, Last Launch | portal-framed shed with its overhead crane, a Goliath gantry crane on A-frame legs, a ship's hull in its frames on keel blocks and shores | excavator (shears) |
  | Flyovers | Slip Road, Double Deck, *Cable Stays*, Toll Plaza, *Beside the Signal Box*, The Junction | hammerhead piers and decks with lamps, a double-deck road, a cable-stayed bridge (stays are ropes), a toll canopy and booths, two crossing flyovers | excavator, bulldozer, dump truck |
  | Quarry and Mine | Headframe, *Ore Bins*, Conveyor Gallery, Crusher House, *Domino Trestles*, Pit Top | a headframe with winding wheels and a back leg, bins on legs, a conveyor gallery on trestles, a crusher house with a hopper | excavator, bulldozer, dump truck |
  | Downtown | *Twin Towers*, On Stilts, The Setbacks, The Slab, *Mind the Station*, Supertall | twin towers with a sky bridge, a tower on an open lobby, a wedding-cake tower, a slab block, a 60-storey supertall | (explosives: high-rises) |
  | Night Strip | Motel Row, The Casino, *Implosion*, *Mind the Boulevard*, Parking Tower, The Whole Strip | at night (a new look: moonlight, lit windows, neon), a motel and its sign, a casino, a hotel, a sign pylon, a parking tower | excavator, two on the strip |

  Every job with a machine has a machine plan and an explosives-only plan, both tested (`tests/jobs-suite.mjs`); a few
  machine plans set a charge or a cutter too where a machine can't reach (the Goliath's high cuts, the junction's tall
  piers). Budgets and star lines from both plans (`tools/tune-pars.mjs`), par times from both (`tools/tune-times.mjs`).
- **No new machine this round:** the six chapters were laid out round the five machines and the tower crane (each
  building has a machine that fits it, R3's rule), and the round grew by six owner items (glass wave, slabs, scores,
  views, job card, graphics). A machine built properly (sim, model, touch / keys / controller, tests) is a round of its
  own: the best candidate is a **winch tractor** (hook a wall or a stack, drive off and pull it over the way you want).
- **Points** (`js/rules/score.js`, weights in `levels.json scoring`, the server checks the same): stars 1000 each, money
  left up to 2000, speed up to 1500 (all of it at half the par time, 1000 at par, none at twice par), clean-up up to
  1000 (nothing else hurt 300, debris on the site 300, few explosives 200, all in one go 200). Time is the job's own
  clock from Start to the job judged done (it stops while a card or menu is open; chosen over "from the first bang":
  planning quickly is part of a quick run, and the sim clock can't be beaten by a slow phone). The result card shows
  the breakdown, New best marks, the rank and "Beat X by N points to move up".
- **Leaderboard** (`js/ui/board.js`, `shared/rgs-board.js`, rgs-api migration 008): Jobs / Totals (Act 1, Act 2, every
  job: each player's best scores added up), Global / This device (your best on each measure and the last runs, kept on
  the device), Score / Money / Time, Everyone / Verified only; columns rank, name, verified, stars, score, money, time,
  date. Each player keeps a best run per measure. Replays are no longer sent (owner: "That could be a massive sink hole
  for the server"); the replay right after your own job stays.
- **Camera views** (owner: "add alternate views to vehicles like the crane so you can orient with the crane arm or
  ball"): View button, V, the right stick's click; boom machines chase / along the arm / on the tool / cab, the dozer and
  truck chase / cab / from above, the tower crane free / along the jib / on the ball; remembered per machine; the
  camera's boom shortens before a building (`view.js boomClear`).
- **Job card** (owner: "add a back button ... compact the screen and add a see details button"): picture, one line,
  chips (goals, machine, budget, star lines, par time, your best), Back / Esc / B, See details for the full text.
- **Graphics** (game-standards §16.4): Settings → Graphics: Auto / Low / Medium / High / Custom and switches for shadows,
  contact shade, glow, colour grade, smooth edges, debris amount, dust, glass shards, draw distance, render scale, the
  frame rate limit, and Show frame time. What each costs during a tower collapse: `tests/r5-graphics.mjs` →
  `shots/r5/graphics.json` (table in the checklist).
- **Glass wave and breaking slabs** (owner: "most all the glass breaks instantly" / "these flat rectangular pieces seem to
  be the toughest thing in the game"): a pane breaks where its frame bends against the storey under it, racks, jolts
  (the crack runs out from where the body landed at 26 m/s), touches the ground or is hit; a bursting segment's panes
  ride on with their storey's plate and crack outward from the hit. Thin wide slabs break by bending (thickness squared
  times span), not by their volume. Busiest tenth of a second 72-90 % of the panes before, 10-19 % after; whole floor
  plates left in the rubble 13-53 before, 1-6 after (`tests/r5.test.mjs`, `tests/glass-wave.mjs`, shots/r5/glass-*).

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
  `tests/jobs-suite.mjs` plays both (the explosives plan never drives; two stars either way, three by one of them);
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
  winch and cut; the crane; the same plan gives the same collapse; knobs are read), `jobs-suite.mjs` (every job stands when
  left alone with every part awake, idling never wins, a player's plan from `tests/solutions.mjs` finishes it, felling
  the tower on the house loses).
- `node prototypes/girderfall/tests/r0-look.mjs [--phone | --desktop] [--only flow,windows,rope,crane,shots,frames]` — a real
  browser: the first job by real touches (and by keys and a mocked controller on the desktop), every window, a rope tied,
  winched and cut, the crane, pictures of the big collapses, frame times. Pictures + `report.json` in `shots/r0/`.
- R5: `tests/r5.test.mjs` (the glass wave and the floor plates on Harbour House and Crown Tower; thin slabs break by bending; scores fair to fast-cheap-clean and to slow-careful runs on every job; the device's own best runs; the server's points formula the same as the game's; #331 nothing stands on air). `tools/check-act2.mjs` (Act 2 sites stand idle, nothing overlaps), `tools/try-act2.mjs` (plays every Act 2 plan, both ways). Browser: `tests/r5-look.mjs [--api …]` (Act 1 / Act 2 on the Jobs list, the compact card, a won job's points, the board window; never the live API), `tests/r5-views.mjs` (every machine's and the crane's views, camera never inside a part, Left = screen left), `tests/r5-graphics.mjs` (the Graphics menu by taps and its cost table), `tests/r5-glass-look.mjs` (the glass wave frame by frame, before on 8400 / after on 8401), `tests/r5-scale.mjs` (the scale shot). `tools/card-sheet.mjs` makes a sheet of card pictures. Pictures in `shots/r5/`.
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
