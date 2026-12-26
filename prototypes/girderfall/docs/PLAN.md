# Girderfall — plan

## §0 The owner's request and rulings

Owner (Radley), 2026-12-24, word for word: "Create a new demolition game where you demolish taller more complex buildings
using different explosives or physical devices. Simulate glass shattering and metal bending, different material, ropes and
winches that can be attached to make things swing and use debris to slam into other buildings. You decide the graphics etc
2d or 3d".

Owner, 2026-12-24 evening, after playing R0, word for word: "Girderfall is cool. Add more levels. Make it easier to cut
multiple at once. When I did it, it only cut some of them but not all and wasted charges. Is it possible to add third person
mode to run around as a little dude and use things like jack hammers in the walls. The wrecking ball is very hard to control
and swings wildly. Add several more chapters just for more content. The begging was a cool proof of concept. What other
vehicles can we add". Then: "I really want to see sky scrapers like 4x as tall".

Changed by him the same evening (through the lead):
- **No third-person worker**: no little dude, no jackhammer. Dropped.
- **Vehicles are the focus**: driven directly as tools (pick one, steer it with the phone stick and buttons, keys or a
  controller, a chase camera on it). High-reach excavator (breaker and shears), bulldozer, the crane, a small demolition
  robot, a tracked ball-and-chain crane, a dump truck that pushes and hauls rubble, a pile driver or cherry picker if there
  is time. Real physics against the building, hire by time, rich models (lights, exhaust, dust). Each chapter brings one.
- **Level mix**: mostly plain, satisfying destruction ("bring it all down"), now and then a puzzle or challenge job (keep
  the neighbour, drop it into a gap, a tight budget, one tool). More levels is the main ask: four or more new chapters
  plus a skyscraper chapter (45-50 storeys, neighbours close by, the camera frames the whole height, a sandbox site).
- **Job card pictures** must be real renders of the site from the game's own renderer (sky, city, golden light, the goal
  line shown subtly), not flat drawn icons; the same style for the chapter picker.
- A charge that fires must do its job; a charge that cannot do anything is not paid for.

Owner, 2026-12-25, after playing R1, word for word: "Replace the job "customs shed" with a bigger building, that level is
boring and the vehicle you get for it is not the right one for the job imo. I like destroying and blowing up the building
but many new missions require driving a vehicle. That's ok but add some equipment so you can still blow them up the
regular way alternatively." Done in the owner round R2 (2026-12-25): the Customs House (six storeys + clock tower, the
high-reach excavator), and explosives in the kit of every machine job, each tested both ways.

Owner, 2026-12-25, after playing R2, word for word: "Stadium quarter > north stand, the vehicle can't really turn and that
vehicle again seems like a poor choice for the building to demolish". And on Floodlight Masts: "Before it even collapsed I
got a game over screen. Even though afterwards the buildings fell completely. Why did it end?" Done in R3 (2026-12-25):
judging waits for the site to really go still (and a card that turns into Job done, Wait and watch); tracked machines turn
on the spot at their full rate (the robot turned at 7 degrees a second); North Stand rebuilt as a big raked stand with a
cantilever roof and floodlight pylons for the high-reach excavator; every machine job audited for the right machine.

Owner, 2026-12-25, after playing R3, word for word: "Demolition game is very good. One bug I reported I wanted to add a
screenshot. Can we add an online leaderboard with public names and a verified symbol if you were logged in with an
account, and an option to show only verified. If possible include replays so you can see how it was done. However I have
noticed sometimes replays don't match what happened". With reports #330 (roads z-fighting under the Skyline slabs; his
screenshot is Crown Tower from above) and #329 (Boiler House: "Crane is inverted. Left arrow rotates to the right etc").
Done in R4 (2026-12-25): both bugs (committed alone first), replays that show exactly the run, the online leaderboard with
verified names, Verified only and Watch (README "Online leaderboard and replays").

Owner, 2026-12-25, after R4, word for word: "Generate more levels for Girderfall. Consider the current content Act 1 and
implement an act 2". During the round, also word for word: "most all the glass breaks instantly. To be realistic it
should travel in a wave"; "Can you also add alternate views to vehicles like the crane so you can orient with the crane
arm or ball"; "In the debris of skyscrapers these flat rectangular pieces seem to be the toughest thing in the game and
don't break ... Can they be made a little more destructible"; "Let's just remove the replay system from the leaderboards.
I didn't consider the size. That could be a massive sink hole for the server. Add a scoring system and show time taken
because money isn't the only thing to compare. Allow toggle local or global scores, rank by score, budget, or time; and
any other features you think make sense"; on the job card: "add a back button to go back to the menu selection screen.
Maybe compact the screen and add a see details button"; and game-standards §16 (the hard look, real sizes, night light,
a Graphics menu). Done in R5 (README "Act 2 and the R5 owner round").

Rulings:
- **3D, real physics** (lead, 2026-12-24): three.js + Jolt Physics, phone first, also good on a desktop.
- **Visuals must be impressive** (owner through the lead, 2026-12-24, mid-round): physically based materials with textures and
  normal maps made in code, a real sky with sun and soft shadows, ambient occlusion, tone mapping and colour grading, window
  reflections and lit interiors behind the glass, rolling dust, glass that catches the light, sparks, fire and smoke, scorch
  marks, lights flickering as a building fails, a detailed city with depth haze, cinematic shake, a slow-motion replay.
  "Keep phones smooth by scaling quality, never by making the whole game plainer."
- The lead publishes; helpers never do. No other games' assets; no fal.ai (no characters in this game).

Guessed (owner did not say; overrule any in a line):
- The name **Girderfall**. Money in dollars as the score: stars for money left over.
- Golden-hour and dusk light on most jobs (interiors and the city glow; long shadows).
- A fuse per charge (tap its tag) rather than a timeline. Ropes do not wrap round corners yet.
- Glass panes are not bodies: they ride their frame and shatter by rule (racking, a jolt, a blast wave, debris flying through).
  This keeps a 12-storey tower at 300 bodies instead of 400.
- Sandbox opens every site from the start (it is a toy, not a reward).
- Generated sound (Web Audio) rather than the shared recordings: asked for by the lead for this game.

## Design in one page

- **Buildings are data** (`data/levels.json` → `js/rules/blueprint.js`): modules (frame, house, stack, loose parts) expand to box
  parts of one material each (steel, concrete, brick, wood) plus glass panes and office dressing. Parts that touch are joined;
  what a joint holds comes from the weaker material and the joint's size (`data/materials.json`).
- **Physics** (`js/sim/sim.js`, in a worker): one Jolt body per part, a locked six-axis constraint per joint. After every step
  each awake joint's load is read; over the limit it lets go; steel past its yield bends (friction hinge) and tears when bent
  too far. Hard knocks break concrete / brick / wood into chunks. Rubble that has settled on the ground turns static; past a
  count the smallest chunks crumble to dust.
- **Tools** (`data/tools.json`): Charge (breaks what it is stuck to, bends steel), Cutter charge (slices one part, even steel),
  Big blast (wide push, glass for 26 m), Rope and winch (tie two things or a thing to the ground; pull in, let out, cut),
  the crane with a wrecking ball (swing, raise, lower, drop; crane time costs money).
- **Jobs**: goals "bring it below the line" (share of the building's mass above a height), "knock it down" (low buildings: share
  of parts still standing) and "keep it standing" (a neighbour). One to three stars by money spent (`par` per job).
- **The picture** (`js/render/`): instanced parts with code-made PBR textures, girders drawn bent, glass with reflections, lit
  offices, a city on a street grid, sun shadows, AO + bloom + grade on Medium / High. The view is driven only by the worker's
  messages, so the **replay is the same messages again**, slower, with the camera drifting round.

## Rounds

| Round | What | State |
|---|---|---|
| **R0** | Engine, ten jobs, sandbox, all five tools, glass / steel / masonry / wood behaviour, sound, replay, phone + desktop + controller, tests. | built 2026-12-24 |
| **R1 — the owner's first plays** (this round, 2026-12-24 evening) | Cutters that always cut and are never paid for nothing; charges placed many at a time (a line, a whole floor) as one group; a wrecking ball that is aimed, not fought; job cards with real renders; chapters (R0's ten jobs are chapter 1) with four or more new ones and a skyscraper chapter; vehicles driven directly (excavator, bulldozer, crane, demolition robot, ball-and-chain crane, dump truck). Built 2026-12-25: five machines driven, the Machine Yard chapter (45 jobs in seven chapters), glass curtain walls on the towers. More machines for later: a pile driver, a cherry picker, a long-reach material handler with a grab, a wheel loader that scoops rubble into the truck, a mobile crusher. | built (the lead publishes) |
| **R2 (owner round, 2026-12-25)** | The Customs House replaces the Customs Shed; every machine job can be won with explosives only too (22 jobs, two plans each, fair star lines). (Not the "more to break" round below, which is still to come.) | built (the lead publishes) |
| **R3 (owner round, 2026-12-25)** | Never judged on the bang (masts); machines turn on the spot; North Stand rebuilt for the high-reach excavator; the machine audit (Gate Crasher → bulldozer, idle machines removed). (Not "the city answers" below, still to come.) | built (the lead publishes) |
| **R5 (owner round, 2026-12-25)** | Act 2 "New Ground": 36 jobs in six chapters (Old Town, Shipyard, Flyovers, Quarry and Mine, Downtown, Night Strip), Act 1 / Act 2 on the Jobs list; points and time, the leaderboard by Score / Money / Time with totals and This device, no board replays (rgs-api migration 008); camera views for every machine and the tower crane; a compact job card; a Graphics menu; glass that breaks in a wave; floor plates that break up. No new machine (a winch tractor is the next candidate). | built (the lead publishes) |
| **R1b — feel and fairness** | Left from the old R1: tune strengths and prices through the tuning panel; a stress view (joints coloured by load); a "what happened" line on a failed job; undo for the last placed tool; haptics. |
| **R2 — more to break** | Ten more jobs across three districts (docklands warehouses, a stadium stand, a bridge, a water tower, a silo row, a car park, a cooling tower). New parts: curved walls and arches, trusses, cables as structure (suspension), reinforced concrete that hangs on its bars. New tools: thermite (slow cut), hydraulic jack (pushes), a second crane with a magnet. Ropes that wrap round corners. |
| **R3 — the city answers** | The neighbours matter: cars, street lamps and bus shelters as breakable scenery with a damage bill; dust drifting with wind; fire in wood; a clean-up bonus for a tight pile; contracts with a client's wish ("leave the facade"). Three more times of day and weather (rain darkens concrete, fog). |
| **R4 — make and share** | A site editor on top of the sandbox (blueprints are data already): place modules, set goals, play, share by link; a daily job from a seed with a best-spend board through the shared account; cloud saves. Photo mode in the replay (free camera, depth of field, save picture). |

## Parked (written down so it is not lost)

- Cloud saves and the shared account (R4): progress is on the device only.
- Credits for the fonts are listed; no other outside work is used besides three.js and Jolt.
- A physical iPhone check: every browser check was Chromium at phone size on this PC.
- Wrapping ropes, chains, people on site, cars: R2 / R3.
