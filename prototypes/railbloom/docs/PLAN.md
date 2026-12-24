# Railbloom — plan

A region of cities, tied together by rails. Start in today's world with streets, buses and diesel trains; link
your towns and they grow into a neon future of maglevs, hyperloops and sky towers. Top-down, phone first.

Independent project by Radley Sustaire. Sandbox (playground prototype). Folder `playground/prototypes/railbloom/`.

## §0 Owner request (2026-12-22, verbatim) — this section overrides everything below

> Create a new game like Arcline except no combat. Better rails and transports. I want to also as a mini game be able
> to drive a car or helicopter to do missions like simcity 4 or 2000. It can stay top down. It should start off modern
> era and evolve to the futuristic type we have over time, and after enough either research points or time era
> progression. I want you to plan it out and surprise me with the game, so you take the lead and polish up all the
> ideas. It should work mobile first. I want there to be better reasons to build multiple cities. connect rails and
> other transport networks, in order to build big cities. If you focus on just one city it should take longer to reach
> that point, so many benefits for building neighboring cities. Add a few npcs like old simcity had a board where the
> electric person talked about power. Add a fake twitter feed where citizens complain about issues and let you click
> to see where they're at. I want water, bridges, tunnels. Rails should have slight angles not 90 degree turns. Make
> everything available to our kits as needed. Enable multiplayer from the beginning and allow host to choose if
> players share money or not and allow each player to build on different tiles or the same time. First player to
> purchase a tile owns it but can share building access with other players, or gift money to each other. Multiplayer
> is totally secondary

### Owner items (audited at the end of every round)

| # | Item | Where it lands |
|---|---|---|
| O1 | A city builder like Arcline, **no combat** (no walls, turrets, creatures, nests) | whole game |
| O2 | **Better rails and transport** than Arcline | §4 |
| O3 | **Drive a car or helicopter on missions** (SimCity 4 / 2000 style), as a mini game | §7 |
| O4 | **Top down** is fine | §9 camera |
| O5 | Starts **modern**, evolves to Arcline's **futuristic** look | §5 eras |
| O6 | Eras advance by **research points OR time**, whichever first | §5 |
| O7 | Plan it, take the lead, polish the ideas — a surprise | this file; Guessed list |
| O8 | **Phone first** | §9, every screen tested at 390×664 |
| O9 | **Real reasons to build several cities**; rails/transport links make big cities; one lonely city gets there slower | §3 Reach |
| O10 | An **advisor board** of NPCs (the power person talks about power…) | §6 |
| O11 | A **citizen feed** (our own, not a real brand) with complaints; tap to see where they are | §6 |
| O12 | **Water, bridges, tunnels** | §2, §4 |
| O13 | **Rails turn in gentle curves**, never 90° | §4 |
| O14 | **Everything reusable goes into the kits** | §10 |
| O15 | **Multiplayer from day one**: host picks shared or separate money | §8 |
| O16 | Players build on **different tiles or the same ones** | §8 |
| O17 | **First to buy a tile owns it**; can **share build access**; players can **gift money** | §8 |
| O18 | Multiplayer is **secondary** (solo must be complete on its own) | §8 |

## 1. The pitch in one breath

You are the regional planner. The map is a whole valley — coast, river, lakes, hills and a mountain range — cut into
land tiles you buy. Found a town, zone it, power it, and watch it grow. It stalls: a lone town only draws people and
trade from itself. Lay a curving rail line over the river on a bridge, through the ridge in a tunnel, to a second town,
and both jump: commuters fill each other's jobs, shoppers fill each other's shops, and every passenger who rides
between towns brings ideas home (research). Research pulls the calendar forward — the Smart Age, the Green Age, the
Neon Age — and the towns rebuild themselves in each age's look until the valley is the glowing future skyline Arcline
started in. Your advisors argue about it at the council table; your citizens complain about it on the city feed (tap
a post to fly to the street it's about). When the city needs a hand, take the wheel: drive the city car or fly the
rescue helicopter on missions in the very streets you built.

## 2. The region (world)

- One continuous map, **256 × 256 tiles, a tile = 16 m** (4.1 km square). Seen whole from above, or down at street
  level: one smooth zoom, no loading between "region view" and "city view" — the surprise against SimCity 4's
  separate tiles.
- **Land tiles** (the owner's "tiles"): the map is cut into **8 × 8 = 64 land tiles of 32 × 32 map squares** (512 m).
  You buy land tiles; you build only on land you own or have been given access to (§8). Price grows with how many
  you own and the land's value (flat river land costs more than mountain).
- **Map kinds** (title → New region): River Valley (default), Coast & Islands, Lake District, Mountain Pass. Seeded:
  same seed = same map.
- **Water**: sea along one or two edges with a coastline, one or two **rivers** (World Build's drainage: priority
  flood, flow gathered, streams traced — `worldbuild/js/water.js`), lakes in hollows. Water is drawn with the
  **Water Kit** shader.
- **Height**: real relief (hills, a ridge, mountains). Tracks keep a gentle grade, so hills mean **tunnels** and
  valleys/water mean **bridges** (§4) — decided by one profile function, drawn and charged from the same data.
- **Land kinds per tile** (shown on the land map): farmland, forest, ore, beach, river port, hills (wind), so towns
  specialise (§3). Forests are real trees (Tree Kit style: big trees, big leaf clumps — lessons 74/77).
- **Outside links**: two map edges have a highway and a railway to the "rest of the country" — a small trade outlet
  so the first town isn't sealed in, but capped low.

## 3. Cities and why you want several (O9)

A **town** is founded by placing its **Town Hall** on land you own. Land tiles next to it join it; a land tile
further away can found a new town. Each town has a name (generated, editable), its own demand, services and budget
lines; money is one purse per player (or shared, §8).

### Reach — the one number that says "link your towns"

Every town has a **Reach**: how many people it can draw on.

```
Reach = own population × 0.6  +  Σ linked town's population × link quality (0..1)
```

- **Link quality** comes from how well two towns are connected: none (0), road only (≤ 0.35, falls as the road
  jams), regional rail (0.7), high-speed / maglev / hyperloop (0.9–1.0), ferry 0.4, air 0.5. Travel time counts:
  beyond 30 game-minutes the link fades.
- **Density and big buildings unlock by Reach**, not by own population: medium density at 1,500, high at 9,000,
  towers at 30,000, arcology blocks (Neon Age) at 90,000; the stadium, university campus, airport and expo center
  need Reach too.
- So a lone town of 20,000 has Reach 12,000 (high density, no towers); the same town linked by rail to two towns of
  10,000 has Reach 26,000 — and a third link takes it to towers. **Alone is possible, just slower** (O9).
- The HUD shows Reach with the next unlock ("Reach 18,400 · Towers at 30,000"), and the Links advisor says which link
  would add the most.

### Other benefits of neighbours (each one visible in the game)

1. **Shared workers and shoppers** — a town's spare workers fill the jobs of linked towns, its shops sell to linked
   towns' people. Demand bars show the share coming over each link.
2. **Research from travel** — every passenger who rides between towns adds research (§5). A lone town only has its
   labs.
3. **Specialties** — each town earns a specialty from what it has: Industry (ore/forest), Farm town, Port, Resort
   (beach), Campus, Market town, Suburb. Linked towns with complementary specialties get demand boosts (a Suburb
   linked to an Industry town: +homes there, +jobs here), and some goods only sell if a freight link carries them.
4. **Shared grids** — power and water flow along links (a hydro dam in one town powers three).
5. **New-town grant** — the first land tile of a new town is half price and its first year pays a grant, so starting
   town #2 early is the efficient move.
6. **Crowding** — a town's land value growth slows past 30,000 people unless a good share of trips go by transit;
   links and rail let big towns keep growing.
7. **Regional landmarks** (milestones of the whole region, not one town) unlock the Expo, the Space Elevator (Neon
   Age) etc.

## 4. Transport (O2, O12, O13)

### Roads
Street (2 lanes), Avenue (4 lanes, trams can run in the middle), Highway (no frontage, on-ramps made by themselves
where a road meets it). Drawn by dragging; 8 directions (straight and 45°); corners rounded when drawn. Over water a
road becomes a **bridge**, under steep ground a **tunnel** (same profile function as rails, steeper grade allowed).

### Rails — curves, never 90° (O13)
- Track is laid as **smooth curves**: from a start point (or from the end of a track, keeping its direction) you drag
  to a target; the tool plans **an arc of at least the minimum radius, then a straight** (a Dubins path) — always
  tangent, so a train never turns a corner. To join two track ends, the tool solves the full curve between them.
  A branch from the middle of a track makes a **switch**.
- Minimum radius by kind: tram 3 tiles, metro 5, regional rail 7, high-speed 16, maglev 22, hyperloop 32. A drag
  that asks for a sharper curve shows the curve it can do, in amber, and says why.
- **Grade + profile**: the track's height follows the ground smoothed to its maximum grade (rail 3 %, high-speed 2.5 %,
  maglev 4 %, road 8 %). Where the ground is more than 4 m above the profile: **tunnel** (portals drawn at each end);
  more than 4 m below or water: **bridge / viaduct** (piers; trusses over wide water; a raised span over shipping
  rivers). Drawn, walked and charged from the same profile (lessons 22–24). The ghost shows the price split:
  "Track 2.4 km · Bridge 180 m · Tunnel 600 m · ₡1.2M".
- **Stations** sit on straight track (regional 6 tiles, metro 4, tram stop 2). **Freight depots** take goods.
- **Lines**: a line is an ordered list of stations; trains are bought per line and spaced evenly. Track is double
  (one track each way), so trains never meet head-on; trains keep their distance on shared track. Each line shows
  riders per month, crowding, income and cost.
- Trains **run on the curves**, slow for tight radii, tilt into curves (high-speed), disappear into tunnels and come
  out the far side on time; bridges carry them. Wagons follow the curve, each its own position on the track.
- **Metro** is underground: built in the "below ground" view; stations show at the surface.

### Other transport (by age)
| Age | Passengers | Freight | Water | Air |
|---|---|---|---|---|
| Today | bus stops (cover 6 tiles), tram, metro, regional rail | freight rail, trucks | ferry | regional airport |
| Smart | self-driving shuttles, high-speed rail | rail freight hubs | hydrofoil | — |
| Green | maglev, monorail (elevated over avenues) | cargo tram | — | air-taxi vertiports |
| Neon | hyperloop (near-straight tubes), sky cabins | drone freight | — | orbital port (landmark) |

### How trips are counted (the sim)
Monthly, per **district** (8 × 8 tiles): homes → jobs and shops, within the town and over links. Each trip chooses
car or transit by travel time (walk to stop + wait + ride). Car trips load the roads (jams shown in colour, cars
drawn in proportion), transit trips load stations and lines (riders drawn on platforms and in trains). Over-full
lines and jammed roads lower link quality → lower Reach: the player sees the problem and fixes it.

## 5. Ages (O5, O6)

| Age | Starts by calendar | …or by research | Look | Unlocks (examples) |
|---|---|---|---|---|
| **Today** | 2026 | — | brick, concrete, glass offices, suburbs | streets, avenues, highways, buses, trams, metro, regional rail, coal / gas / wind / hydro, clinics, schools |
| **Smart Age** | 2045 | 6,000 | glass + timber, solar roofs, green terraces | high-speed rail, shuttles, solar farms, battery, smart roads, data centers |
| **Green Age** | 2068 | 60,000 (R10; was 20,000) | vertical gardens, curved towers, white + green | maglev, monorail, vertiports, fusion test plant, vertical farms |
| **Neon Age** | 2092 | 160,000 (R10; was 48,000) | Arcline's cyber skyline: neon, holo signs, arcologies | hyperloop, sky cabins, fusion plants, arcologies, space elevator landmark |

- **Research** per month = labs + universities + **inter-town riders ÷ 40** + missions. A lone town researches
  only from its labs — it reaches the next age mostly by the calendar (slow); a linked region gets there much sooner.
- The calendar runs: a day ≈ 0.5 s at normal speed (a year ≈ 3 minutes; ×1 / ×2 / ×4 speeds). All numbers in
  `data/tuning.json`.
- **The skyline changes**: when an age begins, a banner, an advisor speech and a slow wave of rebuilding — a building
  older than the town's age has a chance each month to be rebuilt in the new look (a short construction frame), so
  the city transforms over a few years, not in one frame. Roads, rail and vehicles get the age's look too.

## 6. People: advisors and the city feed (O10, O11)

### The council (advisors)
A council table screen with seven advisors, each a **portrait rendered from a real 3D Tabard body** (lessons 19),
dressed for the job (hard hat + hi-vis for power, a conductor's cap for transit…). Each has a mood (calm / worried /
alarmed) from their numbers and one headline + two tips that name places and numbers, e.g. Rosa: "Power use is 92 %
of supply in Millford. Brownouts start at 100 %. A gas plant (₡40k, +300 MW) or a link to Eastbrook's spare 120 MW
would cover it." Tap a tip → camera flies to the place. Advisors also speak in a small bubble by the council button
when something new and important happens (once, never repeated — lessons 42).

| Advisor | Area |
|---|---|
| Rosa Whitlock | Power & water |
| Teo Marsh | Rail & transit |
| Harold Penn | Treasury |
| June Okafor | Fire & health |
| Mei Lindqvist | Planning & housing |
| Arjun Sato | Science & ages |
| Kip Rowan | Parks & pollution |

### The city feed ("Citywire")
A social feed of short posts by citizens (generated names + handles, a coloured initial badge — no 2D faces).
Every complaint is **about a real problem at a real place**: blackouts, dry taps, jams, no bus stop, a train too full,
noise from a new line, no jobs, fire with no station near, smog… Praise too ("New tram cut my trip to 12 min"). Tap
the pin → the camera flies to the exact street, the spot pulses, and the matching data view opens. Tabs: All /
Complaints / Praise / Nearby. Likes count up as more citizens share the same problem (one post per problem, bumped
— not spam). Advisors and the town account reply sometimes. An unread count on the feed button; nothing pops over
play (lessons 42).

## 7. Take the wheel — the driving mini game (O3)

From the tool dock: **Drive**. Pick the city car (from a garage / Town Hall), the rescue helicopter (from a
helipad / fire station), later ages add the hover car and the survey drone. The camera drops to the vehicle,
heading-up (W = forward = screen north, lessons 26). The city you built is the level: buildings are solid, water
stops cars, traffic cars drive the roads, the helicopter flies over everything with its shadow on the ground.

Missions come from the city itself (a board lists 3 at a time, refreshed monthly):

| Mission | Vehicle | Goal |
|---|---|---|
| Inspect a complaint | car | drive to a feed post's spot within the time, hold 3 s; it raises that area's mood |
| Rush delivery | car | parts from an industry building to a factory across town, checkpoints, a timer |
| Mayor's ride | car | drive the mayor to a ribbon cutting at a new station; smooth driving scores |
| Firefighting | helicopter | scoop water from the river / lake, drop it on a burning block (fires are real events) |
| Traffic report | helicopter | hover over the 3 worst jams for 4 s each |
| Line survey | helicopter / drone | fly a planned rail route, photographing its bridge and tunnel sites |
| Rescue | helicopter | lift a stranded hiker from a mountain ledge or a flooded farm, fly to the hospital |

Rewards: money, research, a mood boost where it happened, and medals (bronze/silver/gold by time). Missions never
fail the city — failing only loses the reward.

## 8. Playing together (O15–O18)

- **Same sim, two hosts**: the solo game runs the sim in a Web Worker ("local host"); online, the room server runs
  the very same sim in Node. The page speaks one protocol to either: commands up, a full snapshot on join, then
  small changes every sim step. So multiplayer exists from the first build, and solo needs no server.
- **Host options**: Money — **shared purse** or **separate purses**; Speed — host only or anyone; Room — public /
  invite only; seats up to 6.
- **Land**: the first player to buy a land tile owns it. The owner can **share build access** per tile or for all
  their land, with one player or everyone. Players with access can build there at the same time; their changes appear
  for everyone at once. Towns belong to the owner of their Town Hall's tile.
- **Gift money** (separate purses): ☰ → Players → Gift, with an amount; the gift shows in both purses' history.
- Joining: room code (4 letters, no look-alikes), invite link `?join=CODE`, QR code, Find a game list. A dropped
  phone keeps its seat; the region is saved on the server every 30 s and when the last player leaves.
- Others' cursors / tool ghosts shown faintly with their name colour; their drive-mode vehicle shown on the map.
- Secondary: no voice, no chat beyond quick pings and the feed; no competitive mode.

## 9. Screens, camera and controls (O4, O8)

- **Camera**: top-down, tilted ~55° (tilt between 35° and 80° by two-finger drag up/down or R/F), turn by two-finger
  twist or Q/E, pinch / wheel zoom from 40 m to the whole region. W A S D / arrows pan (W = screen north).
  Controller: left stick pans, right stick turns/zooms, A uses the tool, B backs out, d-pad moves through menus.
- **Phone layout (390 × 664 usable)**: a slim top bar (town ▾, ₡ money with payday bar, date + age, Reach); the
  **tool dock** at the bottom (Roads, Rail, Zones, Power & Water, Services, Transit, Land, Bulldoze — big icons,
  a second row for the picked tool's options); a right-edge column of round buttons (Council, Citywire with unread
  count, Views, Drive, speed). ☰ top-left. Nothing covers the touch area's buttons (lessons 15).
- **Title**: New region (map kind, seed, start money), Continue, Load, Play together (Host / Join / Find), What's
  new, Credits, account pill (rgs sign-in + cloud saves).
- **Data views**: traffic, power, water, land value, pollution, coverage (fire, health, schools, transit walking
  distance), Reach & links, land ownership.
- **Icons**: one set — Lucide (vendored), drawn as SVG; no emoji in UI (lessons 17).
- **Look**: day/night cycle (lit windows from the City Kit facade light maps), weather (rain, fog by distance),
  season-free.

## 10. Kits (O14) — what goes where

| Kit | New in it for Railbloom |
|---|---|
| **City Kit** (`citykit/`) | `kit/eras.js`: modern → Smart → Green → Neon building recipes for every zone, density and footprint, civic buildings, power plants; textured facades made in code; a review tab "Ages". Usable in 3D directly (instanced) as well as baked. |
| **Transit Kit** (new, `transitkit/`) | Track curves (Dubins arc + straight, joins, switches), grade profile → bridge / tunnel / embankment decision, rasterising a curve onto a tile grid, a track graph, trains that run lines along curves with wagons following, track / bridge / tunnel / portal meshes for three.js, a review page. Pure parts run in node. |
| **City Voice** (`shared/cityvoice.js` + UI Kit `feed.js`) | The feed post generator (issues → posts with places, bumping, replies) and the feed list UI; the advisor board data shape. |
| **Drive Kit** (`drivekit/js/arcade.js`) | Light top-down arcade car + helicopter (no Jolt): grip, drift, collisions with boxes and water, altitude + shadow. |
| **Vehicle / City Kit models** | Trains (regional, high-speed, maglev, hyperloop pod, tram, metro), bus, ferry, civil helicopter (from the twin-rotor body, rescue paint) — textured. |

## 11. Numbers (first pass — all in `data/tuning.json`, tuned by play)

- Start money ₡500,000 (separate purses: each player ₡500,000; shared: ₡700,000).
- Land tile: ₡40,000 first, ×1.25 per tile owned; mountain ×0.6, river/coast ×1.3. New town's first tile half price.
- Street ₡100/tile, avenue ₡250, highway ₡600; regional rail ₡900/tile, bridge ×6, tunnel ×9; station ₡25,000.
- Tax 9 % default (R, C, I sliders 0–20 %).
- (R10) City services: a town's first 8,000 people free, then ₡0.30 a head a month × (1 + age), up to 35 % more a head
  in a city of 150,000 (G41). Water Works ₡220,000 (9,000 kL), Fire Headquarters ₡160,000, Space Elevator ₡12,000,000.
- A month = 30 days; payday monthly, with a bar to the next.

## 12. Rounds

Every round ends with a hand-back card (game-standards §12.4). Quality over speed: a round is shipped only when its
screens are designed, not first passes.

- **R0 — plan** (this file), names, the checklist `agent/railbloom-checklist.md`, ports reserved.
- **R1 — the region and a town**: map generator (relief, rivers, lakes, coast, forests, land kinds, land tiles),
  the 3D top-down renderer (terrain chunks, Water Kit water, trees, day/night, the camera on touch/keys/pad), the
  sim core in a worker (time, zones + growth, power + water along roads, services + coverage, demand, budget),
  roads with bridges/tunnels, the tool dock + HUD (phone first), land buying, town founding, saves (local + cloud),
  title, ☰, What's new, Report a bug + lag report, Credits, tuning panel.
- **R2 — rails and the region**: Transit Kit (curves, profile → bridges/tunnels, stations, lines, trains running),
  buses/trams/metro/ferry, trips per district (car vs transit), traffic drawn, Reach + links + specialties +
  shared grids + grants, research and the four ages, rebuilding in each age's look (City Kit eras).
- **R3 — people**: the council (Tabard portraits, moods, tips that fly the camera), Citywire (issues → posts → tap
  to fly), fires and other events, milestones and landmarks, sound + music.
- **R4 — take the wheel**: Drive Kit arcade car + helicopter, the mission board, the seven missions, medals.
- **R5 — together**: the room server (Node, same sim), lobby (host/join/find, QR), host options, land ownership +
  shared access + gifts, others' cursors and vehicles; deploy to games.radgh.com.
- **R6 — polish + publish**: strict screen walk, phone checks in WebKit, perf tiers (frame cap, render scale),
  balance bots (a lone-town bot vs a linked-region bot: the linked one reaches the Smart Age clearly sooner), card
  screenshot, games.json, go-live.

## 13. Risks

- **Phone frame time** with a whole region in 3D: chunked terrain, instanced buildings per chunk, far chunks as
  simple blocks, a frame cap and render scale (lessons 99). Measure from R1.
- **Sim cost**: trips per district monthly in the worker, spread over days; never on the main thread.
- **Two hosts drifting**: the server is the authority online; clients never simulate, they apply changes.
- **Scope**: the rounds are ordered so each one is a complete, better game; nothing from §0 is dropped — if
  anything has to wait, it is named in the hand-back card.

## 14. Guessed — decisions the lead made that the owner didn't specify (overrule any in one line)

| # | Decision | Where |
|---|---|---|
| G1 | Name **Railbloom** (rails make towns bloom) | everywhere |
| G2 | Real 3D seen from above (not Arcline's baked 2D pictures): one smooth zoom from street to the whole region | js/render |
| G3 | Region 256 × 256 tiles of 16 m (4.1 km); 64 land tiles of 32 × 32 (512 m); four map kinds | js/sim/worldgen.js |
| G4 | Land: first land tile ₡40,000, ×1.22 per tile you own; land away from your towns half price (a new town); mountain ×0.6, shore ×1.3 | tuning |
| G5 | Roads and rails may cross land **nobody** owns (a right of way) — never another player's without access; buildings and zones need your own land | build.js netWhy |
| G6 | **Reach** = own people × 0.6 + linked towns' people × link quality (+ outside links); medium density at 600, high at 4,000, towers at 25,000, arcologies at 80,000 | towns.js, tuning |
| G7 | Link quality: road ≤ 0.35 (fades with distance and jams), regional rail 0.7, high-speed / maglev 0.9, hyperloop 1.0, tram 0.35, metro 0.42, ferry 0.4, air 0.5 | tuning, data/transit.json |
| G8 | Ages: Smart 2045 or 6,000 research, Green 2068 or 20,000, Neon 2092 or 48,000 (R10: 60,000 and 160,000 — G40); a game day = 0.5 s at ×1 (a year ≈ 3 min) | data/ages.json, tuning |
| G9 | Research: labs 30/mo, universities 90/mo, 25/mo per linked pair of towns, + inter-town riders ÷ 40 | tuning |
| G10 | Power and water run along roads, rails and zoned land (no pylons or pipes to draw); towns joined by road or rail share a grid | utilities.js |
| G11 | Advisors: Rosa Whitlock (power & water), Teo Marsh (rail & transit), Harold Penn (treasury), June Okafor (fire & health), Mei Lindqvist (planning), Arjun Sato (science & ages), Kip Rowan (parks & clean air) | data/advisors.json |
| G12 | The feed is called **Citywire**; avatars are coloured initials (no 2D faces) | js/ui/feed.js |
| G13 | Taxes 9 % default (0–20 %); ₡1.5 a resident, ₡2.1 a shop job, ₡1.9 an industry job a month at 10 % | tuning, feel-log |
| G14 | Start money ₡500,000 each (₡700,000 shared purse) | tuning |
| G15 | Day and night on a real-time 8-minute clock (game days are too short to light one by one) | view.js |
| G16 | Track prices from the Transit Kit (regional ≈ ₡900 a tile, bridges and tunnels much more); a train ₡45,000 (regional) | transitkit data, data/transit.json |
| G17 | Fires: ~1.5 a year per 10,000 people, mostly where no fire station covers; a covered fire goes out by itself | growth.js |
| G18 | Touch: a finished drag waits for Build / Cancel (no accidental roads); mouse builds on release | tools.js |
| G19 | (R7) **A placed building reaches 3 tiles** to a street, zone, rail or another building for power and water (it runs its own short line), and power crosses diagonal streets. Before, a plant had to touch a street exactly — the playtest's first town never grew | utilities.js `SERVICE_REACH` |
| G20 | (R7) **A grant of ₡100,000 for the first line** that joins two towns by more than a road (rail, ferry, air). Track + two stations + two trains is about ₡250,000 of a ₡500,000 start | tuning `firstLineGrant`, towns.js |
| G21 | (R7) **Freight is a train, not a track**: goods trains run between **Freight depots** (₡18,000) on regional rail. A goods line sells one town's industry to the other's shops: 0.3 loads a month per matched industry job / shop job, ₡5 a load, × 1.5 when an industry, farm or port town trades with a market town; +0.2 industry demand (+0.1 shops) in the towns it serves. It is not a passenger link (no Reach, no research). The old "Freight" track option did nothing and is gone from the menu (tracks of it in old saves still take depots) | rail.js `railMonth`, tuning `freight*`, data/transit.json |
| G22 | (R7) **Streets follow gentle land**: steepest road 10 % (was 8 %); a dry bridge or tunnel on a road needs the ground 12 m off the line for 4 tiles or more, else the street is laid on the ground; streets it crosses are fixed points of its line | build.js `planRoad`, tuning `roadCutClear`, `roadStubTiles`, `maxGradeRoad` |
| G23 | (R7) **Rails**: a cutting or embankment up to about 7 m before a tunnel or a dry bridge, none shorter than 3 tiles; a track end that would finish under a hill is set on the ground when the line can make the climb; a station slides up to 10 tiles along the track to the nearest stretch that takes it | rail.js `RAIL_PROFILE`, `planStation` |
| G24 | (R7) **The clock waits for the first Town Hall** in a new solo region (it starts by itself when the town is founded) | main.js `play` |
| G25 | (R7) **Nights are moonlit**, bright enough to build in; rivers wear the lake's clear blue | view.js, water.js |
| G26 | (R7) **"Towns linked" card** the month a rail, ferry or air link opens: both towns' Reach before and after, what density that opened, the research it adds, the grant. A road link is one line of text | main.js `linkCard`, towns.js `linked` event |
| G27 | (R7) **Traffic is solid when you drive** a car: cars in your lane brake behind you, a car you hit stops for 1.6 s, and a hit is a bump on the mayor's ride (3 s) like any other. The helicopter flies over them | traffic.js, drive/world.js |
| G28 | (R7) **Random fires never start in a power plant or the water works** (nor the Town Hall, as before): losing the only plant to one fire emptied a whole town in the playtest | growth.js `growDay` |
| G29 | (R8) **The road to the next age**: the Ages window, Arjun and the tip line show when the next age comes by research and by the calendar, and a list of moves with what each adds a month and how much sooner the age would start (a rail link between two towns, a Research Lab, a University, one more train on a full line, the month's missions). No threshold, tax or research number changed — it reads the same tuning the sim pays from | js/sim/ageplan.js, js/ui/ageplan.js |
| G30 | (R8) The plan's guesses: a new rail link is counted as the link itself (quality × 25 a month) plus the riders the smaller town alone would send (its people × 0.21 ÷ 40) — shown as "about"; the scripted two towns: plan +49, real +51. The mission board counts once (gold on each of the month's missions), not as a monthly rate. The tip line only names a move that is open now and saves 3 months or more | js/sim/ageplan.js |
| G31 | (R8) **A new goods line starts with one train** (a passenger line with two): one goods train carries far more than a young trade, a second is only running cost. The Lines window hides "Full" for a goods line under half full and says which town's shops or industry set the size of the trade | js/ui/rail.js `goodsNote` |
| G32 | (R8) **Trees between the camera and your vehicle are cut away** when you drive (a cone 0.62 tiles wide at the car, a seventh of the leaves left as dots so a wood still reads as solid) | js/render/trees.js `setClear` |
| G33 | (R9) **An open end of a rail line keeps room for a station**: when the first or last stretch of a new line would have no room for a platform (it dives into a cutting and a tunnel, or runs out onto a viaduct, to get down to a bridge), that end stays on the ground for a platform's length + 3 tiles and the rest of the line makes up the height — a longer ramp, a higher bridge. A line that cannot be laid that way is laid as before and the ghost says "no room for a station at the start / the far end". Lines on easy ground are laid exactly as before | rail.js `RUN_OUT`, `stationRoom`, Transit Kit `levelStart` / `levelEnd` |
| G34 | (R9) **Traffic follows people**: a job makes car trips only when somebody holds it (a town's trips from jobs × people ÷ jobs, at most 1), and a road with no trips draws no cars. A town with as many people as jobs is unchanged | maps.js, consts.js `carsOn`, traffic.js |
| G35 | (R9) **The Land view has a map key**, open by default (the ✕ folds it to a button, kept on the device): each ground colour, what a land tile of it is, and × its price — Rock (mountains) × 0.6, Sand (beach) × 1.3, River or sea (harbour) × 1.3, the rest × 1; under it what × 1 costs now. A land tile's card says its × too | hud.js `landKey`, worldgen.js `LAND_KEY`, `TRAIT_PRICE` |
| G36 | (R9) **A goods line's result is forecast before you pay**: the depot tool's ghost, the new-line bar and a line's first month say about how many loads and ₡ a month the trade would be, what a train costs to run, which town's shops or industry hold it back and from how many jobs it pays (one train's ₡500 ÷ ₡5 a load ÷ 0.3 loads a job ≈ 340 jobs). The partner of a new depot is a town that already has one, else your town with the biggest trade. Prices unchanged | rail.js `goodsForecast`, `goodsPartner`, ui/goods.js |
| G37 | (R9) **Alarms are said once**: an advisor's bubble comes for a new alarm and again only after three years if it still stands (not when its number moves). A fire that a station will reach (fire cover over 40 where it burns) makes no toast; a fire nobody will reach makes one toast a year (the town it is in, with that town's losses this year). A town's buildings lost to fire in the last 12 months are counted (June's page, the guide line) | council.js `alarmKey`, main.js `fireNews`, growth.js `FIRE_SAVED`, `burntLastYear` |
| G38 | (R9) **A new age opens a card** (not a toast): the date, how much sooner research brought it than the calendar, every building and track kind the age opens with its numbers (a tap picks the tool), and the road to the next age. It waits while another window is open. What an age opened is marked "New" and comes first in its tool row | main.js `ageCard`, hud.js `buildingOpts` |
| G39 | (R9) **The guide line names the shortfall and its cure**: a grid that uses more than it makes is said as "X is N MW / kL short — add n of the building", the cheapest set of at most six buildings open in this age (and to the town's Reach) that covers the use + 15 %; a building that needs a shore or a river comes with one that stands anywhere. It speaks at 3 % short (before: only when half the zoned land was dark or dry). After that: a town that lost 3 or more buildings to fire in a year; then a goal — a landmark you can afford, the next density and its Reach, a landmark still out of reach, the region's next name | ui/short.js, hud.js `guideStep` |
| G40 | (R10) **The Green Age needs 60,000 research and the Neon Age 160,000** (were 20,000 and 48,000; the Smart Age stays 6,000 and the calendar dates stay 2045 / 2068 / 2092). The fastest scripted region had one year of Smart Age and three of Green; now four and four, a middling region seven to nine. A save already in a later age keeps it | data/ages.json, feel-log R10 |
| G41 | (R10) **Towns cost money to run — "City services"**, paid each payday by the town's owner: (people − 8,000) × ₡0.30 × (1 + age) × (1 + 0.35 × min(1, people ÷ 150,000)) a month. Free for a town's first 8,000 people; ₡0.30 a head Today, ₡0.60 Smart, ₡0.90 Green, ₡1.20 Neon; up to 35 % more a head in a big city. A megaregion's costs go from 6 % to 79 % of its taxes, an early town's money is 3 % lower after six years. Shown in the budget, the town card, Harold's page and the age card | towns.js `servicesCost`, tuning `services*` |
| G42 | (R10) **The Space Elevator costs ₡12,000,000** (was ₡4,000,000) — the one late landmark is about two years of a megaregion's money, not four months | data/buildings.json |
| G43 | (R10) **Fire cover reaches farther in each age**: 15 % of its first radius more per age (a Fire Station 14 / 16 / 18 / 20 tiles). **Fire Headquarters**: Smart Age, Reach 6,000, 3 × 2 tiles, ₡160,000, ₡2,400 a month, 30 tiles (4.6 stations' ground), a helipad | maps.js `fireRadius`, tuning `fireReachPerAge`, data/buildings.json, City Kit `fire_hq` |
| G44 | (R10) **The sim counts what no fire station reaches** — per town, once a month: buildings with fire cover of 40 or less, and how many more stations would leave 5 % or fewer (greedy: the spot that reaches the most, again and again, at most 12), for each station kind open now. The guide line says it when a quarter of a town is out of reach, or it lost 3 buildings in a year with 5 % out of reach; June lists every town with a tenth out of reach. A tap flies to the spot with the Fire view and the building in hand | growth.js `fireGaps`, ui/short.js `fireText`, hud.js, council.js |
| G45 | (R10) **Water Works**: Smart Age, on a shore, 2 × 2 tiles, 9,000 kL a day (150,000 people at 0.06 kL each), ₡220,000, ₡1,800 a month. Dearer a kL than Water Pumps (₡24 against ₡13) — it buys one building in place of ten. The guide picks it when the gap would take more than six pumps | data/buildings.json, City Kit `water_works` |
| G46 | (R10) **`maxAge` is a rule**: a Coal Plant is not built once the Green Age begins, a Gas Plant once the Neon Age begins (command and ghost: "No longer built since the Green Age began"). The kind stays in its tool row, greyed and last, with that line; the ones standing keep running and old saves keep theirs; the age card lists what an age retired | build.js `retiredWhy`, hud.js `buildingOpts` |
| G47 | (R10) **A building that must stand on a shore or a river bank stands on the water's level** (+0.4 m), not on its lot's lowest corner — that corner is on the bed, and the Water Works' tanks were under the bank. New buildings only | build.js `addBuilding` |
| G48 | (R10) **The Land view's map key makes room for an advisor's bubble** on a phone: while the bubble is up the key drops its notes, then its foot line, and on a short phone folds to its heading; the bubble stands under it (also under the folded "Map key" button, and when the key opens after the bubble) | hud.js `layout`, council.js `place`, css `.rb-key-yield` |
